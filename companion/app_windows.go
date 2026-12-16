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
	version     = "0.1.0"
	idYes       = 6 // MessageBox answer for Yes
)

type Settings struct {
	AutoOpen         bool     `json:"autoOpen"`
	StartWithWindows bool     `json:"startWithWindows"`
	Linked           []string `json:"linked"`
	Site             string   `json:"site,omitempty"` // only to point at a test copy of the site
}

var (
	installDir   = filepath.Join(os.Getenv("LOCALAPPDATA"), "LeagueBuildLab")
	settingsPath = filepath.Join(installDir, "settings.json")
	mu           sync.Mutex
	settings     = Settings{AutoOpen: true, StartWithWindows: true}
	current      Account
)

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
	if err := copyFile(self, target); err != nil {
		log.Printf("install copy failed: %v", err)
		return false // run from where it is
	}
	loadSettings()
	setStartWithWindows(settings.StartWithWindows, target)
	saveSettings()
	cmd := exec.Command(target, "--welcome")
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true}
	if err := cmd.Start(); err != nil {
		return false
	}
	return true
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
	if _, err := windows.CreateMutex(nil, false, windows.StringToUTF16Ptr("Local\\LeagueBuildLabCompanion")); err == windows.ERROR_ALREADY_EXISTS {
		if !hasArg("--background") {
			messageBox("League Build Lab is already running.\n\nLook for its icon by the clock (click the ^ arrow if you don't see it). Right-click it for the menu.", windows.MB_ICONINFORMATION)
		}
		return
	}
	if install() {
		return
	}
	loadSettings()
	if hasArg("--welcome") {
		go messageBox("League Build Lab is installed.\n\n"+
			"Open League and sign in. The first time, it links your Riot account by itself and opens My games on the site. "+
			"After that, the site opens on its own with both teams when a game's loading screen starts.\n\n"+
			"It lives by the clock (click the ^ arrow). Right-click the icon for the menu.", windows.MB_ICONINFORMATION)
	}
	systray.Run(onReady, func() { log.Print("exit") })
}

func onReady() {
	systray.SetIcon(trayIcon)
	systray.SetTooltip(appName + ": waiting for League")
	mStatus := systray.AddMenuItem("Waiting for League to open…", "")
	mStatus.Disable()
	mGame := systray.AddMenuItem("Find my game", "Open the site with both teams from your current game")
	mGames := systray.AddMenuItem("My last games", "Why did I lose? Your last 5 games")
	mSite := systray.AddMenuItem("Open League Build Lab", "")
	systray.AddSeparator()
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

	go watch(mStatus)

	for {
		select {
		case <-mGame.ClickedCh:
			openFor("game")
		case <-mGames.ClickedCh:
			openFor("games")
		case <-mSite.ClickedCh:
			openURL(site())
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
			}
		} else {
			client = nil
		}
		mu.Lock()
		if snap.Connected {
			current = snap.Account
		}
		auto := settings.AutoOpen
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
			}
			setStatus(txt, appName+": "+snap.Account.RiotID())
		}

		open, newly := d.Next(snap, auto)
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
		if open != "" {
			openURL(SiteURL(site(), snap.Account, open))
		}
		time.Sleep(3 * time.Second)
	}
}
