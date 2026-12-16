package main

import (
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
)

// A fake League client in ready check or champ select that records what was pressed.
type fakeLCU struct {
	mu    sync.Mutex
	phase string
	calls []string
}

func (f *fakeLCU) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	f.mu.Lock()
	defer f.mu.Unlock()
	if r.Method != "GET" {
		b, _ := io.ReadAll(r.Body)
		f.calls = append(f.calls, r.Method+" "+r.URL.Path+" "+string(b))
		w.WriteHeader(204)
		return
	}
	switch r.URL.Path {
	case "/lol-gameflow/v1/gameflow-phase":
		w.Write([]byte(`"` + f.phase + `"`))
	case "/lol-matchmaking/v1/ready-check":
		w.Write([]byte(`{"state":"InProgress","playerResponse":"None","timer":3}`))
	case "/lol-champ-select/v1/session":
		w.Write([]byte(`{"localPlayerCellId":1,"myTeam":[{"cellId":0,"championId":103,"assignedPosition":"middle"},{"cellId":1,"championId":0,"assignedPosition":"top"}],
		"theirTeam":[{"championId":122}],"bans":{"myTeamBans":[238],"theirTeamBans":[]},"timer":{"adjustedTimeLeftInPhase":21500,"phase":"BAN_PICK"},
		"actions":[[{"id":7,"actorCellId":1,"type":"ban","completed":true,"championId":238}],[{"id":9,"actorCellId":1,"type":"pick","isInProgress":true,"completed":false,"championId":0}]]}`))
	case "/lol-champ-select/v1/pickable-champion-ids":
		w.Write([]byte(`[86,122,54]`))
	default:
		w.WriteHeader(404)
	}
}

func phoneServer(t *testing.T, phase string) (*fakeLCU, *httptest.Server, string) {
	f := &fakeLCU{phase: phase}
	lcu := httptest.NewTLSServer(f)
	t.Cleanup(lcu.Close)
	p := &Phone{Token: NewPhoneToken(), Client: func() *Client { return newClientURL(lcu.URL, "pw") }, Site: func() string { return "https://x.test/" }}
	srv := httptest.NewServer(p)
	t.Cleanup(srv.Close)
	return f, srv, srv.URL + "/p/" + p.Token + "/"
}

func TestPhoneReadyCheck(t *testing.T) {
	f, srv, base := phoneServer(t, "ReadyCheck")
	if r, _ := http.Get(srv.URL + "/p/" + strings.Repeat("0", 32) + "/state"); r.StatusCode != 404 {
		t.Fatal("wrong secret must be refused")
	}
	r, _ := http.Get(base)
	if b, _ := io.ReadAll(r.Body); r.StatusCode != 200 || !strings.Contains(string(b), "Accept") {
		t.Fatal("page")
	}
	var st PhoneState
	r, _ = http.Get(base + "state")
	json.NewDecoder(r.Body).Decode(&st)
	if st.Ready == nil || st.Ready.State != "InProgress" {
		t.Fatalf("%+v", st)
	}
	req, _ := http.NewRequest("POST", base+"accept", nil)
	req.Header.Set("Origin", "http://evil.example")
	if r, _ := http.DefaultClient.Do(req); r.StatusCode != 403 {
		t.Fatal("other pages may not press buttons")
	}
	if r, _ := http.Post(base+"accept", "", nil); r.StatusCode != 200 {
		t.Fatal("accept")
	}
	if len(f.calls) != 1 || f.calls[0] != "POST /lol-matchmaking/v1/ready-check/accept " {
		t.Fatalf("%q", f.calls)
	}
}

func TestPhoneChampSelect(t *testing.T) {
	f, _, base := phoneServer(t, "ChampSelect")
	var st PhoneState
	r, _ := http.Get(base + "state")
	json.NewDecoder(r.Body).Decode(&st)
	s := st.Select
	if s == nil || s.Action == nil || s.Action.ID != 9 || s.Action.Type != "pick" || s.Role != "top" || s.TimeLeft != 21 || len(s.Choices) != 3 || len(s.Bans) != 1 {
		t.Fatalf("%+v %+v", s, s.Action)
	}
	if st.Suggest != "https://x.test/#pick=1&role=top&allies=103&enemies=122" {
		t.Fatal(st.Suggest)
	}
	if r, _ := http.Post(base+"hover?champion=999", "", nil); r.StatusCode != 409 {
		t.Fatal("a champion that can't be picked is refused")
	}
	if r, _ := http.Post(base+"lock?champion=86", "", nil); r.StatusCode != 200 {
		t.Fatal("lock")
	}
	want := []string{`PATCH /lol-champ-select/v1/session/actions/9 {"championId":86}`, "POST /lol-champ-select/v1/session/actions/9/complete "}
	if len(f.calls) != 2 || f.calls[0] != want[0] || f.calls[1] != want[1] {
		t.Fatalf("%q", f.calls)
	}
}

func TestPairOnlyOnThisPC(t *testing.T) {
	p := &Phone{Token: NewPhoneToken()}
	req := httptest.NewRequest("GET", "/pair", nil)
	req.RemoteAddr = "192.168.1.50:5555"
	w := httptest.NewRecorder()
	p.ServeHTTP(w, req)
	if w.Code != 404 {
		t.Fatal("the QR page must not be shown to other devices")
	}
	req.RemoteAddr = "127.0.0.1:5555"
	w = httptest.NewRecorder()
	p.ServeHTTP(w, req)
	if w.Code != 200 || !strings.Contains(w.Body.String(), "phone") {
		t.Fatal(w.Code)
	}
}
