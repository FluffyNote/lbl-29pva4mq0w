//go:build windows

// League Build Lab companion: a small tray app. It reads the League client on this PC to learn the
// signed-in Riot ID and region, then opens the site with them filled in: "My games" the first time an
// account is seen, and "Find my game" when a game's loading screen starts. No typing, no Riot key.
package main

import (
	_ "embed"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"sync"
	"syscall"
	"time"

	"fyne.io/systray"
	"golang.org/x/sys/windows"
	"golang.org/x/sys/windows/registry"
)

//go:embed tray.ico
var trayIcon []byte

const (
	appName     = "League Build Lab"
	exeName     = "LeagueBuildLab.exe"
	defaultSite = "https://fluffynote.github.io/lbl-29pva4mq0w/"
	runKey      = `Software\Microsoft\Windows\CurrentVersion\Run`
	runValue    = "LeagueBuildLabCompanion"
	idYes       = 6 // MessageBox answer for Yes
)

type Settings struct {
	AutoOpen         bool     `json:"autoOpen"`
	AutoPick         *bool    `json:"autoPick,omitempty"` // nil = on (older settings files)
	StartWithWindows bool     `json:"startWithWindows"`
	Linked           []string `json:"linked"`
	Site             string   `json:"site,omitempty"` // only to point at a test copy of the site
	PhoneOn          bool     `json:"phoneOn,omitempty"`
	AutoImport       *bool    `json:"autoImport,omitempty"` // nil = on
	PhoneToken       string   `json:"phoneToken,omitempty"`
}

var (
	installDir   = filepath.Join(os.Getenv("LOCALAPPDATA"), "LeagueBuildLab")
	settingsPath = filepath.Join(installDir, "settings.json")
	mu           sync.Mutex
	settings     = Settings{AutoOpen: true, StartWithWindows: true}
	current      Account
	currentPhase string
	version      = "0.5.0" // set from the release tag when built by the workflow
	mutex        windows.Handle
	hub          = NewHub()
	liveClient   *Client
	phoneStarted bool
	currentPick  *ChampSelect
)

func autoPick() bool   { return settings.AutoPick == nil || *settings.AutoPick }
func autoImport() bool { return settings.AutoImport == nil || *settings.AutoImport }

var (
	metaCache   [2]string
	metaFetched time.Time
	lastImport  string
)

// planFor asks the open site tab for this draft's plan; with no tab, it uses the site's high-rank data.
func planFor(cs ChampSelect) (SitePlan, bool) {
	q := PlanRequest{Champion: cs.Mine, Role: cs.Role, Allies: cs.Allies, Enemies: cs.Enemies}
	if p, ok := hub.AskPlan(q, 5*time.Second); ok {
		return p, true
	}
	if time.Since(metaFetched) > 6*time.Hour || metaCache[0] == "" {
		m, err1 := fetchText(site() + "data/meta_builds.js")
		k, err2 := fetchText(site() + "data/champion_keys.js")
		if err1 != nil || err2 != nil {
			return SitePlan{}, false
		}
		metaCache, metaFetched = [2]string{m, k}, time.Now()
	}
	return MetaPlan(metaCache[0], metaCache[1], cs.Mine, cs.Role)
}

func runImport(c *Client, cs ChampSelect) {
	p, ok := planFor(cs)
	if !ok {
		log.Print("import: no plan for this champion")
		return
	}
	res := Import(c, p, cs, true)
	mu.Lock()
	lastImport = res.Summary()
	mu.Unlock()
	log.Print("import: " + res.Summary())
}

func loadSettings() {
	b, err := os.ReadFile(settingsPath)
	if err == nil {
		_ = json.Unmarshal(b, &settings)
	}
}

func saveSettings() {
	_ = os.MkdirAll(installDir, 0o755)
	b, _ := json.MarshalIndent(settings, "", "  ")
	_ = os.WriteFile(settingsPath, b, 0o644)
}

func site() string {
	if strings.HasPrefix(settings.Site, "https://") {
		return settings.Site
	}
	return defaultSite
}

func openURL(u string) {
	log.Printf("open %s", strings.SplitN(u, "#", 2)[0])
	if f := os.Getenv("LBL_TEST_OPEN_LOG"); f != "" { // tests: record the link instead of opening a browser
		if w, err := os.OpenFile(f, os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0o644); err == nil {
			fmt.Fprintln(w, u)
			w.Close()
		}
		return
	}
	_ = windows.ShellExecute(0, windows.StringToUTF16Ptr("open"), windows.StringToUTF16Ptr(u), nil, nil, windows.SW_SHOWNORMAL)
}

// openAuto is for links the app opens by itself (a new game, your pick turn): when a site tab is
// already open and listening, that tab updates; otherwise the browser opens a new one.
func openAuto(u string) {
	if hub.Publish(HashOf(u)) {
		log.Print("sent to the open tab")
		return
	}
	openURL(u)
}

// startPhone serves the phone page on the home network (Windows asks once whether to allow it).
func startPhone() {
	mu.Lock()
	if phoneStarted {
		mu.Unlock()
		return
	}
	phoneStarted = true
	if settings.PhoneToken == "" {
		settings.PhoneToken = NewPhoneToken()
		saveSettings()
	}
	p := &Phone{Token: settings.PhoneToken, Site: site, Client: func() *Client { mu.Lock(); defer mu.Unlock(); return liveClient }}
	mu.Unlock()
	go func() {
		srv := &http.Server{Addr: fmt.Sprintf(":%d", phonePort), Handler: p, ReadHeaderTimeout: 5 * time.Second}
		if err := srv.ListenAndServe(); err != nil {
			log.Printf("phone page off: %v", err)
			mu.Lock()
			phoneStarted = false
			mu.Unlock()
		}
	}()
}

func autoImportOn() bool {
	mu.Lock()
	defer mu.Unlock()
	return autoImport()
}

func startHub() {
	srv := &http.Server{Addr: hubAddr, Handler: hub, ReadHeaderTimeout: 5 * time.Second}
	if err := srv.ListenAndServe(); err != nil {
		log.Printf("tab link off: %v", err) // port busy: links open new tabs as before
	}
}

func messageBox(text string, flags uint32) int32 {
	r, _ := windows.MessageBox(0, windows.StringToUTF16Ptr(text), windows.StringToUTF16Ptr(appName), flags|windows.MB_SETFOREGROUND)
	return r
}

func setStartWithWindows(on bool, exe string) {
	k, _, err := registry.CreateKey(registry.CURRENT_USER, runKey, registry.SET_VALUE)
	if err != nil {
		return
	}
	defer k.Close()
	if on {
		_ = k.SetStringValue(runValue, `"`+exe+`" --background`)
	} else {
		_ = k.DeleteValue(runValue)
	}
}

// install copies this program into %LOCALAPPDATA%\LeagueBuildLab the first time it runs from
// somewhere else (such as Downloads), starts that copy, and says where to find it.
// It returns true when this process should exit.
func install() bool {
	self, err := os.Executable()
	if err != nil {
		return false
	}
	target := filepath.Join(installDir, exeName)
	if strings.EqualFold(filepath.Clean(self), filepath.Clean(target)) {
		return false
	}
	if err := os.MkdirAll(installDir, 0o755); err != nil {
		return false
	}
	// An older copy may be running (installed before): move it aside (Windows allows renaming a
	// running program), then close it so the new one takes over.
	if _, err := os.Stat(target); err == nil {
		os.Remove(target + ".old")
		if os.Rename(target, target+".old") == nil {
			stopOtherCopies()
		}
	}
	if err := copyFile(self, target); err != nil {
		log.Printf("install copy failed: %v", err)
		return false // run from where it is
	}
	loadSettings()
	setStartWithWindows(settings.StartWithWindows, target)
	saveSettings()
	cmd := exec.Command(target, "--welcome", "--updated")
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true}
	if err := cmd.Start(); err != nil {
		return false
	}
	return true
}

func stopOtherCopies() {
	cmd := exec.Command("taskkill.exe", "/F", "/IM", exeName, "/FI", "PID ne "+itoa(uint32(os.Getpid())))
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: windows.CREATE_NO_WINDOW}
	_ = cmd.Run()
}

// takeMutex makes sure only one copy runs. After an update the new copy waits for the old one to quit.
func takeMutex(wait bool) bool {
	for i := 0; i < 20; i++ {
		h, err := windows.CreateMutex(nil, false, windows.StringToUTF16Ptr("Local\\LeagueBuildLabCompanion"))
		if err != windows.ERROR_ALREADY_EXISTS {
			mutex = h
			return true
		}
		windows.CloseHandle(h)
		if !wait {
			return false
		}
		time.Sleep(500 * time.Millisecond)
	}
	return false
}

func releaseMutex() {
	if mutex != 0 {
		windows.CloseHandle(mutex)
		mutex = 0
	}
}

func copyFile(from, to string) error {
	in, err := os.Open(from)
	if err != nil {
		return err
	}
	defer in.Close()
	tmp := to + ".new"
	out, err := os.Create(tmp)
	if err != nil {
		return err
	}
	if _, err := io.Copy(out, in); err != nil {
		out.Close()
		return err
	}
	if err := out.Close(); err != nil {
		return err
	}
	return os.Rename(tmp, to)
}

func uninstall() {
	setStartWithWindows(false, "")
	// Remove the folder a few seconds after this program has closed.
	cmd := exec.Command("cmd.exe", "/c", "ping 127.0.0.1 -n 4 > nul & rmdir /s /q \""+installDir+"\"")
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: windows.CREATE_NO_WINDOW}
	_ = cmd.Start()
}

func hasArg(a string) bool {
	for _, x := range os.Args[1:] {
		if strings.EqualFold(x, a) {
			return true
		}
	}
	return false
}

func main() {
	_ = os.MkdirAll(installDir, 0o755)
	if f, err := os.OpenFile(filepath.Join(installDir, "companion.log"), os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o644); err == nil {
		log.SetOutput(f)
	}
	log.Printf("%s companion %s starting", appName, version)

	// One copy at a time. A second double-click just says where the running one is.
	if install() {
		return
	}
	if !takeMutex(hasArg("--updated") || hasArg("--welcome")) {
		if !hasArg("--background") {
			messageBox("League Build Lab is already running.\n\nLook for its icon by the clock (click the ^ arrow if you don't see it). Right-click it for the menu.", windows.MB_ICONINFORMATION)
		}
		return
	}
	go cleanupOld()
	go updateLoop()
	loadSettings()
	if hasArg("--welcome") {
		go messageBox("League Build Lab is installed.\n\n"+
			"Open League and sign in. The first time, it links your Riot account by itself and opens My games on the site. "+
			"In champ select, when it's your turn to pick, it shows picks that fit your team, beat the enemy team and win your lane. "+
			"When you lock in, it imports a rune page, an item set and your summoner spells for that game. "+
			"When a game's loading screen starts, it opens Find my game with both teams.\n\n"+
			"It lives by the clock (click the ^ arrow). Right-click the icon for the menu.", windows.MB_ICONINFORMATION)
	}
	systray.Run(onReady, func() { log.Print("exit") })
}

func onReady() {
	systray.SetIcon(trayIcon)
	systray.SetTooltip(appName + ": waiting for League")
	mStatus := systray.AddMenuItem("Waiting for League to open…", "")
	mStatus.Disable()
	mPick := systray.AddMenuItem("Suggest my pick", "Champ select: picks that fit your team, the enemy team and your lane")
	mGame := systray.AddMenuItem("Find my game", "Open the site with both teams from your current game")
	mGames := systray.AddMenuItem("My last games", "Why did I lose? Your last 5 games")
	mSite := systray.AddMenuItem("Open League Build Lab", "")
	mPhone := systray.AddMenuItem("Use from my phone…", "Accept, ban and pick from your phone (same Wi-Fi)")
	systray.AddSeparator()
	mAutoPick := systray.AddMenuItemCheckbox("Suggest picks when it's my turn", "", autoPick())
	mImport := systray.AddMenuItemCheckbox("Import runes, items and spells when I lock in", "", autoImport())
	mAuto := systray.AddMenuItemCheckbox("Open the site when a game starts", "", settings.AutoOpen)
	mStart := systray.AddMenuItemCheckbox("Start with Windows", "", settings.StartWithWindows)
	systray.AddSeparator()
	mRemove := systray.AddMenuItem("Remove from this PC", "")
	mQuit := systray.AddMenuItem("Quit", "")

	openFor := func(open string) {
		mu.Lock()
		a := current
		mu.Unlock()
		if a.GameName == "" {
			openURL(site())
			return
		}
		openURL(SiteURL(site(), a, open))
	}

	go startHub()
	if settings.PhoneOn {
		startPhone()
	}
	go watch(mStatus)

	for {
		select {
		case <-mPick.ClickedCh:
			mu.Lock()
			cs := currentPick
			mu.Unlock()
			if cs == nil {
				cs = &ChampSelect{}
			}
			openURL(PickURL(site(), *cs))
		case <-mAutoPick.ClickedCh:
			mu.Lock()
			on := !autoPick()
			settings.AutoPick = &on
			saveSettings()
			mu.Unlock()
			if on {
				mAutoPick.Check()
			} else {
				mAutoPick.Uncheck()
			}
		case <-mImport.ClickedCh:
			mu.Lock()
			on := !autoImport()
			settings.AutoImport = &on
			saveSettings()
			mu.Unlock()
			if on {
				mImport.Check()
			} else {
				mImport.Uncheck()
			}
		case <-mGame.ClickedCh:
			openFor("game")
		case <-mGames.ClickedCh:
			openFor("games")
		case <-mSite.ClickedCh:
			openURL(site())
		case <-mPhone.ClickedCh:
			mu.Lock()
			settings.PhoneOn = true
			saveSettings()
			mu.Unlock()
			startPhone()
			time.Sleep(700 * time.Millisecond)
			openURL(fmt.Sprintf("http://127.0.0.1:%d/pair", phonePort))
		case <-mAuto.ClickedCh:
			mu.Lock()
			settings.AutoOpen = !settings.AutoOpen
			on := settings.AutoOpen
			saveSettings()
			mu.Unlock()
			if on {
				mAuto.Check()
			} else {
				mAuto.Uncheck()
			}
		case <-mStart.ClickedCh:
			mu.Lock()
			settings.StartWithWindows = !settings.StartWithWindows
			on := settings.StartWithWindows
			saveSettings()
			mu.Unlock()
			exe, _ := os.Executable()
			setStartWithWindows(on, exe)
			if on {
				mStart.Check()
			} else {
				mStart.Uncheck()
			}
		case <-mRemove.ClickedCh:
			if messageBox("Remove League Build Lab from this PC?\n\nIt stops starting with Windows and its folder is deleted. The website keeps working as before.", windows.MB_YESNO|windows.MB_ICONQUESTION) == idYes {
				uninstall()
				systray.Quit()
				return
			}
		case <-mQuit.ClickedCh:
			systray.Quit()
			return
		}
	}
}

// watch looks at the League client every few seconds and opens the site when it should.
func watch(status *systray.MenuItem) {
	d := &Decider{Linked: map[string]bool{}}
	mu.Lock()
	for _, p := range settings.Linked {
		d.Linked[p] = true
	}
	mu.Unlock()
	var client *Client
	var lock Lock
	lastText := ""
	imported := 0 // champion imported in this champ select
	setStatus := func(text, tip string) {
		if text != lastText {
			status.SetTitle(text)
			systray.SetTooltip(tip)
			log.Print(strings.SplitN(text, ":", 2)[0]) // no Riot ID in the log
			lastText = text
		}
	}
	for {
		snap := Snapshot{}
		if l, ok := findLock(); ok {
			if client == nil || l != lock {
				lock, client = l, NewClient(l)
			}
			if a, err := client.Account(); err == nil {
				snap.Connected, snap.Account = true, a
				snap.Phase, _ = client.Phase()
				if snap.Phase == "InProgress" {
					snap.GameID = client.GameID()
				}
				if snap.Phase == "ChampSelect" {
					if cs, err := client.ChampSelect(); err == nil {
						snap.Pick = &cs
					}
				}
			}
		} else {
			client = nil
		}
		mu.Lock()
		liveClient = client
		if snap.Connected {
			current = snap.Account
		}
		currentPick = snap.Pick
		currentPhase = snap.Phase
		auto, autoP := settings.AutoOpen, autoPick()
		mu.Unlock()

		switch {
		case !snap.Connected && client == nil:
			setStatus("Waiting for League to open…", appName+": waiting for League")
		case !snap.Connected:
			setStatus("League is starting…", appName+": League is starting")
		default:
			region := RegionLabel(snap.Account.Region)
			where := ""
			if region != "" {
				where = " (" + region + ")"
			}
			txt := "Linked: " + snap.Account.RiotID() + where
			if snap.Phase == "InProgress" {
				txt += " · in game"
			} else if snap.Phase == "ChampSelect" {
				txt += " · champ select"
				mu.Lock()
				if lastImport != "" && imported != 0 {
					txt += " · " + lastImport
				}
				mu.Unlock()
			}
			setStatus(txt, appName+": "+snap.Account.RiotID())
		}

		if snap.Phase != "ChampSelect" {
			imported = 0
		} else if snap.Pick != nil && snap.Pick.Picked && snap.Pick.Mine > 0 && snap.Pick.Mine != imported && autoImportOn() {
			imported = snap.Pick.Mine
			mu.Lock()
			lastImport = ""
			mu.Unlock()
			go runImport(client, *snap.Pick)
		}

		open, newly := d.Next(snap, auto, autoP)
		if newly {
			mu.Lock()
			key := snap.Account.PUUID
			if key == "" {
				key = snap.Account.RiotID()
			}
			settings.Linked = append(settings.Linked, key)
			saveSettings()
			mu.Unlock()
			log.Printf("linked account in %s", snap.Account.Region)
		}
		switch open {
		case "pick":
			openAuto(PickURL(site(), *snap.Pick))
		case "game", "games":
			openAuto(SiteURL(site(), snap.Account, open))
		}
		time.Sleep(3 * time.Second)
	}
}
