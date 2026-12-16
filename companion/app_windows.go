//go:build windows

// League Build Lab companion: a small tray app. It reads the League client on this PC to learn the
// signed-in Riot ID and region, then opens the site with them filled in: "My games" the first time an
// account is seen, and "Find my game" when a game's loading screen starts. No typing, no Riot key.
package main

import (
	_ "embed"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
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
	AutoAccept       bool     `json:"autoAccept,omitempty"`
	SeenGuide        bool     `json:"seenGuide,omitempty"`
	PhoneToken       string   `json:"phoneToken,omitempty"`
}

var (
	installDir    = filepath.Join(os.Getenv("LOCALAPPDATA"), "LeagueBuildLab")
	settingsPath  = filepath.Join(installDir, "settings.json")
	mu            sync.Mutex
	settings      = Settings{AutoOpen: true, StartWithWindows: true}
	current       Account
	currentPhase  string
	version       = "0.11.3" // set from the release tag when built by the workflow
	mutex         windows.Handle
	hub           = NewHub()
	liveClient    *Client
	currentTips   []Tip
	currentShare  string  // link to this game's team plan, for premade friends
	currentReview *Review // the post-game check of your last game
	phoneStarted  bool
	currentPick   *ChampSelect
)

func autoPick() bool   { return settings.AutoPick == nil || *settings.AutoPick }
func autoImport() bool { return settings.AutoImport == nil || *settings.AutoImport }

var (
	metaMu      sync.Mutex
	suggestMu   sync.Mutex
	suggestKey  string
	suggestAt   time.Time
	suggestOut  []RunePage
	metaCache   [2]string
	metaFetched time.Time
	lastImport  string
)

// planFor asks the open site tab for this draft's plan; with no tab, it uses the site's high-rank data.
func planFor(cs ChampSelect) (SitePlan, bool) {
	q := PlanRequest{Champion: cs.Mine, Role: cs.Role, Allies: cs.Allies, Enemies: cs.Enemies}
	if p, ok := hub.AskPlan(q, 5*time.Second); ok {
		log.Print("import: plan from the open site tab")
		return p, true
	}
	log.Print("import: no site tab answered, using the site's high-rank builds")
	m, k, ok := metaData()
	if !ok {
		return SitePlan{}, false
	}
	return MetaPlan(m, k, cs.Mine, cs.Role)
}

// metaData is the site's high-rank data (fetched at most every 6 hours).
func metaData() (string, string, bool) {
	metaMu.Lock()
	defer metaMu.Unlock()
	if time.Since(metaFetched) > 6*time.Hour || metaCache[0] == "" {
		m, err1 := fetchText(site() + "data/meta_builds.js")
		k, err2 := fetchText(site() + "data/champion_keys.js")
		if err1 != nil || err2 != nil {
			return "", "", false
		}
		metaCache, metaFetched = [2]string{m, k}, time.Now()
	}
	return metaCache[0], metaCache[1], true
}

// suggestRunes lists rune pages for the phone: this draft's page first, then high-rank pages.
// Kept for a minute per draft so opening the list again is quick.
func suggestRunes(cs ChampSelect) []RunePage {
	key := fmt.Sprint(cs.Mine, cs.Role, cs.Allies, cs.Enemies)
	suggestMu.Lock()
	if key == suggestKey && time.Since(suggestAt) < time.Minute {
		out := suggestOut
		suggestMu.Unlock()
		return out
	}
	suggestMu.Unlock()
	var out []RunePage
	if p, ok := planFor(cs); ok && p.Runes != nil {
		note := "The site's page for this champion"
		if p.BasedOnEnemies {
			note = "Picked for this draft"
		}
		name := p.Name
		if rn := roleName[p.Role]; rn != "" {
			name += " " + rn
		}
		out = append(out, RunePage{Name: name, Primary: p.Runes.Primary, Sub: p.Runes.Sub, Perks: p.Runes.Perks, Note: note})
	}
	if m, k, ok := metaData(); ok {
		out = append(out, MetaRunes(m, k, cs.Mine, cs.Role)...)
	}
	suggestMu.Lock()
	suggestKey, suggestAt, suggestOut = key, time.Now(), out
	suggestMu.Unlock()
	return out
}

// postGame builds the post-game check once the game is over.
func postGame(r *Recorder, cs *ChampSelect) {
	var plan []int
	if cs != nil && cs.Mine > 0 {
		if p, ok := planFor(*cs); ok {
			plan = p.Items
		}
	}
	names := itemNames()
	rv, ok := r.Review(plan, func(id int) string { return names[id] })
	if !ok {
		log.Print("post-game check: game too short or not on Summoner's Rift")
		return
	}
	mu.Lock()
	currentReview = &rv
	mu.Unlock()
	log.Printf("post-game check: %d lines", len(rv.Lines))
}

var (
	itemNameCache map[int]string
	itemNameMu    sync.Mutex
)

// itemNames is Riot's item names (Data Dragon), fetched once.
func itemNames() map[int]string {
	itemNameMu.Lock()
	defer itemNameMu.Unlock()
	if itemNameCache != nil {
		return itemNameCache
	}
	out := map[int]string{}
	vs, err := fetchText("https://ddragon.leagueoflegends.com/api/versions.json")
	var versions []string
	if err == nil && json.Unmarshal([]byte(vs), &versions) == nil && len(versions) > 0 {
		if body, err := fetchText("https://ddragon.leagueoflegends.com/cdn/" + versions[0] + "/data/en_US/item.json"); err == nil {
			var d struct {
				Data map[string]struct {
					Name string `json:"name"`
				} `json:"data"`
			}
			if json.Unmarshal([]byte(body), &d) == nil {
				for k, v := range d.Data {
					if id, err := strconv.Atoi(k); err == nil {
						out[id] = v.Name
					}
				}
				itemNameCache = out
			}
		}
	}
	return out
}

// importItemsOnly puts just the item set for this draft into the client.
func importItemsOnly(cs ChampSelect) (string, error) {
	mu.Lock()
	c := liveClient
	mu.Unlock()
	if c == nil {
		return "", errNoClient
	}
	p, ok := planFor(cs)
	if !ok || len(p.Items) == 0 {
		return "", errors.New("no item set for this champion yet")
	}
	label := p.Name
	if rn := roleName[p.Role]; rn != "" {
		label += " " + rn
	}
	if err := importItems(c, label, p); err != nil {
		return "", errors.New("item set: " + err.Error())
	}
	return "Item set added: open the shop in game to see it.", nil
}

func runImport(c *Client, cs ChampSelect) string {
	log.Printf("import: champion %d, position %q", cs.Mine, cs.Role)
	p, ok := planFor(cs)
	if !ok {
		log.Print("import: no plan for this champion")
		return "No build found for this champion yet."
	}
	res := Import(c, p, cs, true)
	mu.Lock()
	lastImport = res.Summary()
	mu.Unlock()
	log.Print("import: " + res.Summary())
	return res.Summary()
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
	p := &Phone{Token: settings.PhoneToken, Site: site, Client: func() *Client { mu.Lock(); defer mu.Unlock(); return liveClient },
		Settings: func() (bool, bool) { mu.Lock(); defer mu.Unlock(); return autoImport(), settings.AutoAccept },
		Tips:     func() []Tip { mu.Lock(); defer mu.Unlock(); return currentTips },
		Share:    func() string { mu.Lock(); defer mu.Unlock(); return currentShare },
		Review:   func() *Review { mu.Lock(); defer mu.Unlock(); return currentReview },
		Do:       panelDo, Suggest: suggestRunes, Items: importItemsOnly}
	mu.Unlock()
	go func() {
		// Right after an update the old copy may still hold the port for a moment: keep trying.
		for i := 0; ; i++ {
			srv := &http.Server{Addr: fmt.Sprintf(":%d", phonePort), Handler: p, ReadHeaderTimeout: 5 * time.Second}
			err := srv.ListenAndServe()
			if i == 0 || i%60 == 0 {
				log.Printf("phone page waiting for the port: %v", err)
			}
			time.Sleep(time.Second)
		}
	}()
}

func autoAcceptOn() bool {
	mu.Lock()
	defer mu.Unlock()
	return settings.AutoAccept
}

func autoImportOn() bool {
	mu.Lock()
	defer mu.Unlock()
	return autoImport()
}

// panelState is what the app's window shows.
func panelState() PanelState {
	mu.Lock()
	defer mu.Unlock()
	st := PanelState{Version: version, Phase: currentPhase, AutoImport: autoImport(), LastImport: lastImport, AutoPick: autoPick(),
		AutoOpen: settings.AutoOpen, AutoAccept: settings.AutoAccept, Phone: settings.PhoneOn, League: "waiting"}
	if liveClient != nil {
		st.League = "starting"
	}
	if current.GameName != "" && liveClient != nil && currentPhase != "" {
		st.League = "linked"
		st.Account = current.RiotID()
		if r := RegionLabel(current.Region); r != "" {
			st.Account += " (" + r + ")"
		}
	}
	if currentPick != nil {
		st.Champion, st.Locked = currentPick.Chosen(), currentPick.Ready()
	}
	st.TabOpen = hub.Listening()
	st.Tips = currentTips
	st.Share = currentShare
	st.Review = currentReview
	st.FirstRun = !settings.SeenGuide
	if !settings.SeenGuide {
		settings.SeenGuide = true
		saveSettings()
	}
	return st
}

// importNow imports for the champion you have chosen (locked or hovered), from the app window or the phone.
func importNow() (string, error) {
	mu.Lock()
	c, cs := liveClient, currentPick
	mu.Unlock()
	if c == nil || cs == nil {
		return "", errors.New("this works in champ select")
	}
	pick := *cs
	if pick.Mine == 0 {
		pick.Mine = pick.Hover
	}
	if pick.Mine == 0 {
		return "", errors.New("choose a champion first")
	}
	return runImport(c, pick), nil
}

func panelDo(what string, on bool) (string, error) {
	set := func(f func()) { mu.Lock(); f(); saveSettings(); mu.Unlock() }
	switch what {
	case "auto-import":
		set(func() { settings.AutoImport = &on })
		if on {
			return "Runes, items and spells go in when you lock in.", nil
		}
		return "Nothing is imported until you press Import now.", nil
	case "import-now":
		return importNow()
	case "auto-pick":
		set(func() { settings.AutoPick = &on })
	case "auto-open":
		set(func() { settings.AutoOpen = on })
	case "auto-accept":
		set(func() { settings.AutoAccept = on })
		if on {
			return "Matches are accepted for you while this is on.", nil
		}
	case "update":
		// Updating restarts the app with the new version; the window reconnects by itself.
		if err := tryUpdate(); err != nil {
			return "", errors.New("couldn't check for updates: " + err.Error())
		}
		return "You have the newest version (" + version + ").", nil
	case "open-site":
		openURL(site())
	case "phone":
		set(func() { settings.PhoneOn = true })
		startPhone()
		time.Sleep(500 * time.Millisecond)
		openURL(fmt.Sprintf("http://127.0.0.1:%d/pair", phonePort))
		return "The QR code opened in your browser.", nil
	default:
		return "", errors.New("unknown")
	}
	return "Saved.", nil
}

func readLog() string {
	b, _ := os.ReadFile(filepath.Join(installDir, "companion.log"))
	if len(b) > 60000 {
		b = b[len(b)-60000:]
	}
	return string(b)
}

func startHub() {
	mux := http.NewServeMux()
	mux.Handle("/panel", &Panel{State: panelState, Do: panelDo, Log: readLog})
	mux.Handle("/panel/", &Panel{State: panelState, Do: panelDo, Log: readLog})
	mux.Handle("/", hub)
	// Right after an update the old copy may still hold the port for a moment: keep trying.
	for i := 0; ; i++ {
		srv := &http.Server{Addr: hubAddr, Handler: mux, ReadHeaderTimeout: 5 * time.Second}
		err := srv.ListenAndServe()
		if i == 0 || i%60 == 0 {
			log.Printf("app window and tab link waiting for the port: %v", err)
		}
		time.Sleep(time.Second)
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
		go func() { time.Sleep(2 * time.Second); openURL("http://" + hubAddr + "/panel") }()
		go messageBox("League Build Lab is installed.\n\n"+
			"Open League and sign in. The first time, it links your Riot account by itself and opens My games on the site. "+
			"In champ select the site follows the draft: picks that fit your team, beat the enemy team and win your lane, then their threats and your plan once you lock in. "+
			"When you lock in, it imports a rune page, an item set and your summoner spells (or press Import now in the app window). "+
			"When a game's loading screen starts, it opens Find my game with both teams.\n\n"+
			"It lives by the clock (click the ^ arrow). Click the icon for the app window, right-click for the menu.", windows.MB_ICONINFORMATION)
	}
	systray.Run(onReady, func() { log.Print("exit") })
}

func onReady() {
	systray.SetIcon(trayIcon)
	systray.SetTooltip(appName + ": waiting for League")
	panelURL := "http://" + hubAddr + "/panel"
	systray.SetOnTapped(func() { openURL(panelURL) })
	mWindow := systray.AddMenuItem("Open the app window (v"+version+")", "Choices, Import now and a report")
	mStatus := systray.AddMenuItem("Waiting for League to open…", "")
	mStatus.Disable()
	mPick := systray.AddMenuItem("Show champ select on the site", "Picks that fit your team, the enemy team and your lane; after lock-in, their threats and your plan")
	mGame := systray.AddMenuItem("Find my game", "Open the site with both teams from your current game")
	mGames := systray.AddMenuItem("My last games", "Why did I lose? Your last 5 games")
	mSite := systray.AddMenuItem("Open League Build Lab", "")
	mPhone := systray.AddMenuItem("Use from my phone…", "Accept, ban and pick from your phone (same Wi-Fi)")
	systray.AddSeparator()
	mAutoPick := systray.AddMenuItemCheckbox("Follow champ select on the site", "", autoPick())
	mImport := systray.AddMenuItemCheckbox("Import runes, items and spells when I lock in (off: Import now in the app window)", "", autoImport())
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
		case <-mWindow.ClickedCh:
			openURL(panelURL)
		case <-mPick.ClickedCh:
			mu.Lock()
			cs := currentPick
			mu.Unlock()
			if cs == nil {
				cs = &ChampSelect{}
			}
			if cs.Ready() {
				openURL(TeamURL(site(), *cs))
			} else {
				openURL(PickURL(site(), *cs))
			}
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
	lastPhase, lastPickLog, accepted := "-", "", false
	var lastSelect *ChampSelect // your team's positions from the last champ select
	sentLanes := ""             // the live-game lanes last sent to the site tab
	var tipster *Tipster        // live tips for the current game
	var recorder *Recorder      // your game, for the post-game check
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
		} else if snap.Pick != nil && snap.Pick.Ready() && snap.Pick.Mine != imported && autoImportOn() {
			imported = snap.Pick.Mine
			mu.Lock()
			lastImport = ""
			mu.Unlock()
			go runImport(client, *snap.Pick)
		}

		if snap.Phase != lastPhase {
			log.Printf("phase: %q", snap.Phase)
			if lastPhase == "InProgress" && recorder != nil && (snap.Phase == "WaitingForStats" || snap.Phase == "PreEndOfGame" || snap.Phase == "EndOfGame") {
				go postGame(recorder, lastSelect)
				recorder = nil
			}
			if snap.Phase == "ChampSelect" {
				mu.Lock()
				currentReview = nil
				mu.Unlock()
			}
			if snap.Phase == "ChampSelect" || snap.Phase == "Lobby" || snap.Phase == "Matchmaking" {
				lastSelect = nil
			}
			if snap.Phase == "ChampSelect" || snap.Phase == "Lobby" || snap.Phase == "None" || snap.Phase == "Matchmaking" {
				if tipster != nil {
					tipster = nil
					mu.Lock()
					currentTips, currentShare = nil, ""
					mu.Unlock()
					hub.SetTips(nil)
				}
			}
			lastPhase = snap.Phase
			accepted = false
			sentLanes = ""
		}
		if snap.Pick != nil {
			cs := *snap.Pick
			lastSelect = &cs
		}
		// In game: the game's own live data has both teams' positions; correct the site tab with them.
		if snap.Phase == "InProgress" && snap.Connected {
			if g, err := liveGame("https://127.0.0.1:2999"); err == nil {
				if tipster == nil {
					tipster = NewTipster()
				}
				if recorder == nil {
					recorder = NewRecorder()
				}
				if tipster.Step(g) {
					tips := append([]Tip(nil), tipster.Tips()...)
					mu.Lock()
					currentTips = tips
					mu.Unlock()
					hub.SetTips(tips)
					log.Printf("tip: %s", tips[0].Key)
				}
				recorder.Step(g, tipster.Tips())
				ps := make([]livePlayer, len(g.AllPlayers))
				for i, p := range g.AllPlayers {
					ps[i] = p.livePlayer
				}
				if u := FlexURL(site(), ps, snap.Account.RiotID()); u != "" {
					mu.Lock()
					currentShare = u
					mu.Unlock()
				}
				if you, them, ok := LaneHints(ps, snap.Account.RiotID()); ok {
					if h := LanesHash(AddSelect(you, lastSelect), them); h != sentLanes && hub.Publish(h) {
						sentLanes = h
						log.Printf("lanes from the live game: %d of yours, %d of theirs", len(you), len(them))
					}
				}
			}
		}
		if snap.Phase == "ReadyCheck" && !accepted && autoAcceptOn() {
			var rc struct {
				PlayerResponse string `json:"playerResponse"`
			}
			if client.get("/lol-matchmaking/v1/ready-check", &rc) == nil && rc.PlayerResponse == "None" {
				accepted = true
				err := client.send("POST", "/lol-matchmaking/v1/ready-check/accept", nil)
				log.Printf("auto-accept: %v", err)
			}
		}
		if snap.Pick != nil {
			if sig := snap.Pick.Sig("log"); sig != lastPickLog {
				lastPickLog = sig
				log.Printf("champ select: position %q, my turn %v, locked %v, champion %d, %d allies, %d enemies", snap.Pick.Role, snap.Pick.MyTurn, snap.Pick.Ready(), snap.Pick.Chosen(), len(snap.Pick.Allies), len(snap.Pick.Enemies))
			}
		} else if snap.Phase == "ChampSelect" {
			log.Print("champ select: could not read the session")
		}

		open, newly := d.Next(snap, auto, autoP, hub.Listening())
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
			log.Print("site: suggested picks")
			openAuto(PickURL(site(), *snap.Pick))
		case "team":
			log.Print("site: their team and your game plan")
			openAuto(TeamURL(site(), *snap.Pick))
		case "game":
			lanes := ""
			if lastSelect != nil {
				lanes = TeamFromSelect(*lastSelect)
			}
			log.Printf("site: Find my game (your team's positions known: %v)", lanes != "")
			openAuto(SiteURL(site(), snap.Account, open, lanes))
		case "games":
			openAuto(SiteURL(site(), snap.Account, open))
		}
		time.Sleep(3 * time.Second)
	}
}
