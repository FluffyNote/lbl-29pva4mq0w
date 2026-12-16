package main

import (
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
)

func testPanel() (*Panel, *[]string) {
	var did []string
	return &Panel{
		State: func() PanelState {
			return PanelState{Version: "0.6.0", League: "linked", Account: "Fluffy#TR1 (TR)", Phase: "ChampSelect", Champion: 86, AutoImport: false}
		},
		Do:  func(w string, on bool) (string, error) { did = append(did, w); return "ok", nil },
		Log: func() string { return "phase: Lobby" },
	}, &did
}

func TestPanel(t *testing.T) {
	p, did := testPanel()
	for _, tc := range []struct {
		method, path, remote, origin, host string
		code                               int
	}{
		{"GET", "/panel", "127.0.0.1:1", "", "127.0.0.1:47811", 200},
		{"GET", "/panel", "192.168.1.9:1", "", "127.0.0.1:47811", 404}, // other devices never see it
		{"GET", "/panel/state", "127.0.0.1:1", "", "127.0.0.1:47811", 200},
		{"POST", "/panel/do?what=import-now", "127.0.0.1:1", "https://evil.example", "127.0.0.1:47811", 403}, // other websites can't press buttons
		{"POST", "/panel/do?what=import-now", "127.0.0.1:1", "http://127.0.0.1:47811", "127.0.0.1:47811", 200},
	} {
		r := httptest.NewRequest(tc.method, tc.path, nil)
		r.RemoteAddr, r.Host = tc.remote, tc.host
		if tc.origin != "" {
			r.Header.Set("Origin", tc.origin)
		}
		w := httptest.NewRecorder()
		p.ServeHTTP(w, r)
		if w.Code != tc.code {
			t.Errorf("%s %s from %s origin %q: %d, want %d", tc.method, tc.path, tc.remote, tc.origin, w.Code, tc.code)
		}
	}
	if len(*did) != 1 || (*did)[0] != "import-now" {
		t.Fatal(*did)
	}
}

// LBL_PANEL_DEMO=1 go test -run TestPanelDemo serves the window on 127.0.0.1:47898 to look at.
func TestPanelDemo(t *testing.T) {
	if os.Getenv("LBL_PANEL_DEMO") == "" {
		t.Skip("demo only")
	}
	p, _ := testPanel()
	http.ListenAndServe("127.0.0.1:47898", http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		r.Host = strings.Replace(r.Host, "47898", "47811", 1)
		p.ServeHTTP(w, r)
	}))
}
