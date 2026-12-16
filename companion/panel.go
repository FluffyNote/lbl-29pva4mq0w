package main

// The app's own window: a page on this PC (http://127.0.0.1:47811/panel) that opens when you click
// the icon by the clock. It shows the version and what the app sees, and holds the main choices:
// Import automatically or only when you press Import now, and a report you can copy and send.

import (
	_ "embed"
	"encoding/json"
	"fmt"
	"net"
	"net/http"
	"strings"
)

//go:embed panel.html
var panelPage string

type PanelState struct {
	Version    string  `json:"version"`
	League     string  `json:"league"`     // waiting, starting, linked
	Account    string  `json:"account"`    // Name#TAG (REGION)
	Phase      string  `json:"phase"`      // the client's phase
	Champion   int     `json:"champion"`   // your champion in champ select (locked or hovered)
	Locked     bool    `json:"locked"`     // locked in
	AutoImport bool    `json:"autoImport"` // true: at lock-in; false: only on Import now
	LastImport string  `json:"lastImport"`
	AutoPick   bool    `json:"autoPick"`
	AutoOpen   bool    `json:"autoOpen"`
	AutoAccept bool    `json:"autoAccept"`
	Phone      bool    `json:"phone"`
	TabOpen    bool    `json:"tabOpen"`
	Tips       []Tip   `json:"tips,omitempty"`
	Share      string  `json:"share,omitempty"` // link to this game's team plan
	Review     *Review `json:"review,omitempty"`
	FirstRun   bool    `json:"firstRun"`
}

type Panel struct {
	State func() PanelState
	Do    func(what string, on bool) (string, error) // set-auto-import, import-now, auto-pick, auto-open, phone, open-site
	Log   func() string
}

func loopbackOnly(r *http.Request) bool {
	host, _, _ := net.SplitHostPort(r.RemoteAddr)
	ip := net.ParseIP(host)
	return ip != nil && ip.IsLoopback()
}

func (p *Panel) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if !loopbackOnly(r) {
		http.NotFound(w, r)
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("X-Frame-Options", "DENY")
	switch {
	case r.URL.Path == "/panel" && r.Method == http.MethodGet:
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		w.Header().Set("Content-Security-Policy", "default-src 'self'; img-src 'self' data: https://ddragon.leagueoflegends.com; connect-src 'self' https://ddragon.leagueoflegends.com; style-src 'unsafe-inline'; script-src 'unsafe-inline'")
		fmt.Fprint(w, panelPage)
	case r.URL.Path == "/panel/state" && r.Method == http.MethodGet:
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(p.State())
	case r.URL.Path == "/panel/log" && r.Method == http.MethodGet:
		w.Header().Set("Content-Type", "text/plain; charset=utf-8")
		fmt.Fprint(w, p.Log())
	case r.URL.Path == "/panel/do" && r.Method == http.MethodPost:
		// Only this page may press its buttons (not another website open in the browser).
		if o := r.Header.Get("Origin"); o != "http://"+r.Host || !strings.HasPrefix(r.Host, "127.0.0.1:") {
			http.Error(w, "forbidden", http.StatusForbidden)
			return
		}
		msg, err := p.Do(r.URL.Query().Get("what"), r.URL.Query().Get("on") == "1")
		w.Header().Set("Content-Type", "application/json")
		if err != nil {
			w.WriteHeader(http.StatusConflict)
			json.NewEncoder(w).Encode(map[string]string{"error": err.Error()})
			return
		}
		json.NewEncoder(w).Encode(map[string]string{"ok": msg})
	default:
		http.NotFound(w, r)
	}
}
