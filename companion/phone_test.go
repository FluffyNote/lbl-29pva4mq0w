package main

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"strconv"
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
		w.Write([]byte(`{"localPlayerCellId":1,"myTeam":[{"cellId":0,"championId":103,"assignedPosition":"middle"},{"cellId":1,"championId":0,"championPickIntent":86,"spell1Id":4,"spell2Id":12,"assignedPosition":"top"}],
		"theirTeam":[{"championId":122}],"bans":{"myTeamBans":[238],"theirTeamBans":[]},"timer":{"adjustedTimeLeftInPhase":21500,"phase":"BAN_PICK"},
		"actions":[[{"id":7,"actorCellId":1,"type":"ban","completed":true,"championId":238}],[{"id":9,"actorCellId":1,"type":"pick","isInProgress":true,"completed":false,"championId":0}]]}`))
	case "/lol-gameflow/v1/session":
		w.Write([]byte(`{"gameData":{"queue":{"gameMode":"CLASSIC"}}}`))
	case "/lol-perks/v1/pages":
		w.Write([]byte(`[{"id":11,"name":"Mine","primaryStyleId":8000,"subStyleId":8400,"selectedPerkIds":[8010,9111,9104,8299,8444,8451,5008,5008,5011],"current":true,"isEditable":true,"isDeletable":true},
		{"id":12,"name":"LBL: Garen Top","primaryStyleId":8000,"subStyleId":8400,"selectedPerkIds":[8010,9111,9104,8299,8444,8451,5008,5008,5011],"isEditable":true,"isDeletable":true},
		{"id":13,"name":"Broken","selectedPerkIds":[]}]`))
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
	if len(f.calls) != 1 || f.calls[0] != `PATCH /lol-champ-select/v1/session/actions/9 {"championId":86,"completed":true}` {
		t.Fatalf("%q", f.calls)
	}
	f.calls = nil
	if r, _ := http.Post(base+"hover?champion=122", "", nil); r.StatusCode != 200 || len(f.calls) != 1 || f.calls[0] != `PATCH /lol-champ-select/v1/session/actions/9 {"championId":122}` {
		t.Fatalf("hover %q", f.calls)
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

func TestPhoneLoadout(t *testing.T) {
	f := &fakeLCU{phase: "ChampSelect"}
	lcu := httptest.NewTLSServer(f)
	t.Cleanup(lcu.Close)
	var asked ChampSelect
	p := &Phone{Token: NewPhoneToken(), Client: func() *Client { return newClientURL(lcu.URL, "pw") }, Site: func() string { return "https://x.test/" },
		Suggest: func(cs ChampSelect) []RunePage {
			asked = cs
			pg := RunePage{Name: "Garen Top", Primary: 8000, Sub: 8400, Perks: []int{8010, 9111, 9104, 8299, 8444, 8451, 5008, 5008, 5011}}
			return []RunePage{pg, pg, {Name: "half", Perks: []int{1}}}
		},
		Items: func(cs ChampSelect) (string, error) { return "items for " + strconv.Itoa(cs.Mine), nil }}
	srv := httptest.NewServer(p)
	t.Cleanup(srv.Close)
	base := srv.URL + "/p/" + p.Token + "/"

	var lo Loadout
	r, _ := http.Get(base + "loadout")
	json.NewDecoder(r.Body).Decode(&lo)
	if lo.Champion != 86 || lo.Role != "top" || lo.Mode != "CLASSIC" || lo.Spells != [2]int{4, 12} || asked.Mine != 86 {
		t.Fatalf("%+v", lo)
	}
	if len(lo.Suggested) != 1 || len(lo.Pages) != 2 || !lo.Pages[0].Current {
		t.Fatalf("duplicates and broken pages are left out: %+v", lo)
	}
	post := func(path, body string) int {
		r, _ := http.Post(base+path, "application/json", strings.NewReader(body))
		return r.StatusCode
	}
	if post("spells?d=4&f=4", "") != 409 || post("spells?d=4&f=99", "") != 409 {
		t.Fatal("bad spells are refused")
	}
	if post("runes", `{"name":"x","primary":8000,"sub":8400,"perks":[1,2]}`) != 409 {
		t.Fatal("a half page is refused")
	}
	f.calls = nil
	if post("spells?d=14&f=4", "") != 200 || post("runes", `{"id":11}`) != 200 ||
		post("runes", `{"name":"Garen Top","primary":8000,"sub":8400,"perks":[8010,9111,9104,8299,8444,8451,5008,5008,5011]}`) != 200 || post("items", "") != 200 {
		t.Fatal("loadout actions")
	}
	want := []string{
		`PATCH /lol-champ-select/v1/session/my-selection {"spell1Id":14,"spell2Id":4}`,
		`PUT /lol-perks/v1/currentpage 11`,
		`DELETE /lol-perks/v1/pages/12 `,
		`POST /lol-perks/v1/pages {"current":true,"name":"LBL: Garen Top","primaryStyleId":8000,"selectedPerkIds":[8010,9111,9104,8299,8444,8451,5008,5008,5011],"subStyleId":8400}`,
	}
	got := strings.Join(f.calls, "\n")
	if got != strings.Join(want, "\n") {
		t.Fatalf("%s", got)
	}
	req, _ := http.NewRequest("POST", base+"spells?d=14&f=4", nil)
	req.Header.Set("Origin", "http://evil.example")
	if r, _ := http.DefaultClient.Do(req); r.StatusCode != 403 {
		t.Fatal("other pages may not change runes")
	}
}

func TestMetaRunes(t *testing.T) {
	keys := `(function(root){const KEYS={"86":"Garen"};root.K=KEYS})(this);`
	meta := `(function(root){const META={"builds":{"Garen":{"top":{"games":40,"runes":[["8000:8010,9111,9104,8299|8400:8444,8451|5008,5008,5011",60,24],["bad",10,1]]},"mid":{"games":6,"runes":[["8000:8010,9111,9104,8299|8100:8143,8135|5008,5008,5011",50,3]]},"jungle":{"games":1,"runes":[["8000:8010,9111,9104,8299|8100:8143,8135|5008,5008,5011",100,1]]}}}};root.M=META})(this);`
	got := MetaRunes(meta, keys, 86, "top")
	if len(got) != 2 || got[0].Sub != 8400 || got[0].Note != "High-rank Top, 60% of games" || got[1].Note != "High-rank Mid, 50% of games" {
		t.Fatalf("%+v", got)
	}
}

// A League client in champ select that remembers rune pages and spells, for looking at the phone page.
type demoLCU struct {
	mu      sync.Mutex
	lobby   bool // in the lobby (Find match), else champ select
	first   string
	second  string
	search  bool
	swapSt  string
	skin    int
	draft   bool // a ban, then a pick, both still to do
	acts    map[int]map[string]any
	spells  [2]int
	pages   []map[string]any
	current int64
	next    int64
}

func (d *demoLCU) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	d.mu.Lock()
	defer d.mu.Unlock()
	b, _ := io.ReadAll(r.Body)
	switch {
	case r.URL.Path == "/lol-gameflow/v1/gameflow-phase":
		switch {
		case d.lobby && d.search:
			w.Write([]byte(`"Matchmaking"`))
		case d.lobby:
			w.Write([]byte(`"Lobby"`))
		default:
			w.Write([]byte(`"ChampSelect"`))
		}
	case r.URL.Path == "/lol-lobby/v2/lobby":
		fmt.Fprintf(w, `{"gameConfig":{"showPositionSelector":true},"localMember":{"firstPositionPreference":%q,"secondPositionPreference":%q,"isLeader":true}}`, d.first, d.second)
	case r.URL.Path == "/lol-lobby/v2/lobby/members/localMember/position-preferences":
		var p map[string]string
		json.Unmarshal(b, &p)
		d.first, d.second = p["firstPreference"], p["secondPreference"]
	case r.URL.Path == "/lol-lobby/v2/lobby/matchmaking/search":
		d.search = r.Method == "POST"
	case r.URL.Path == "/lol-lobby/v2/lobby/matchmaking/search-state":
		if d.search {
			w.Write([]byte(`{"searchState":"Searching","timeInQueue":42,"estimatedQueueTime":120}`))
		} else {
			w.Write([]byte(`{"searchState":"Invalid"}`))
		}
	case r.URL.Path == "/lol-champ-select/v1/session/position-swaps":
		fmt.Fprintf(w, `[{"id":3,"cellId":0,"state":%q}]`, d.swapSt)
	case r.URL.Path == "/lol-champ-select/v1/session/pick-order-swaps":
		w.Write([]byte(`[{"id":4,"cellId":0,"state":"AVAILABLE"}]`))
	case strings.HasPrefix(r.URL.Path, "/lol-champ-select/v1/session/position-swaps/3/"):
		d.swapSt = map[string]string{"request": "SENT", "cancel": "AVAILABLE", "accept": "INVALID", "decline": "AVAILABLE"}[strings.TrimPrefix(r.URL.Path, "/lol-champ-select/v1/session/position-swaps/3/")]
	case r.URL.Path == "/lol-champ-select/v1/skin-carousel-skins":
		w.Write([]byte(`[{"id":86000,"name":"Garen","unlocked":true},{"id":86001,"name":"Sanguine Garen","unlocked":true,"childSkins":[{"id":86020,"name":"Ruby","unlocked":true}]},{"id":86002,"name":"Desert Trooper Garen","unlocked":false}]`))
	case r.URL.Path == "/lol-champ-select/v1/session/my-selection" && r.Method == "GET":
		fmt.Fprintf(w, `{"selectedSkinId":%d}`, d.skin)
	case r.URL.Path == "/lol-gameflow/v1/session":
		w.Write([]byte(`{"gameData":{"queue":{"gameMode":"CLASSIC"}}}`))
	case d.draft && r.URL.Path == "/lol-champ-select/v1/session" && r.Method == "GET":
		ban, pick := d.acts[5], d.acts[9]
		ban["isInProgress"] = ban["completed"] != true
		pick["isInProgress"] = ban["completed"] == true && pick["completed"] != true
		a, _ := json.Marshal([][]map[string]any{{ban}, {pick}})
		champ := 0
		if pick["completed"] == true {
			champ, _ = pick["championId"].(int)
			if f, ok := pick["championId"].(float64); ok {
				champ = int(f)
			}
		}
		fmt.Fprintf(w, `{"localPlayerCellId":1,"myTeam":[{"cellId":0,"championId":103,"assignedPosition":"middle"},{"cellId":1,"championId":%d,"spell1Id":%d,"spell2Id":%d,"assignedPosition":"bottom"}],
		"theirTeam":[],"bans":{"myTeamBans":[],"theirTeamBans":[]},"timer":{"adjustedTimeLeftInPhase":25500,"phase":"BAN_PICK"},"actions":%s}`, champ, d.spells[0], d.spells[1], a)
	case d.draft && r.URL.Path == "/lol-champ-select/v1/bannable-champion-ids":
		w.WriteHeader(404) // some clients give no ban list: the champion grid is used instead
	case d.draft && r.URL.Path == "/lol-champ-select/v1/all-grid-champions":
		w.Write([]byte(`[{"id":21,"selectionStatus":{}},{"id":22,"selectionStatus":{}},{"id":51,"selectionStatus":{"pickedByOtherOrBanned":true}},{"id":222,"selectionStatus":{}}]`))
	case d.draft && r.URL.Path == "/lol-champ-select/v1/pickable-champion-ids":
		w.Write([]byte(`[21,22,51,81,222,498,236,202,145,18,67,119]`))
	case d.draft && strings.HasPrefix(r.URL.Path, "/lol-champ-select/v1/session/actions/") && r.Method == "PATCH":
		id, _ := strconv.Atoi(strings.TrimPrefix(r.URL.Path, "/lol-champ-select/v1/session/actions/"))
		var p map[string]any
		json.Unmarshal(b, &p)
		for k, v := range p {
			d.acts[id][k] = v
		}
	case r.URL.Path == "/lol-champ-select/v1/session" && r.Method == "GET":
		fmt.Fprintf(w, `{"localPlayerCellId":1,"myTeam":[{"cellId":0,"championId":103,"assignedPosition":"middle"},{"cellId":1,"championId":86,"spell1Id":%d,"spell2Id":%d,"assignedPosition":"top"}],
		"theirTeam":[{"championId":122}],"bans":{"myTeamBans":[],"theirTeamBans":[]},"timer":{"adjustedTimeLeftInPhase":31500,"phase":"FINALIZATION"},
		"actions":[[{"id":9,"actorCellId":1,"type":"pick","completed":true,"championId":86}]]}`, d.spells[0], d.spells[1])
	case r.URL.Path == "/lol-champ-select/v1/session/my-selection":
		var s map[string]int
		json.Unmarshal(b, &s)
		if s["selectedSkinId"] > 0 {
			d.skin = s["selectedSkinId"]
		} else {
			d.spells = [2]int{s["spell1Id"], s["spell2Id"]}
		}
	case r.URL.Path == "/lol-perks/v1/pages" && r.Method == "GET":
		for _, p := range d.pages {
			p["current"] = p["id"] == d.current
		}
		json.NewEncoder(w).Encode(d.pages)
	case r.URL.Path == "/lol-perks/v1/pages" && r.Method == "POST":
		var p map[string]any
		json.Unmarshal(b, &p)
		d.next++
		p["id"], p["isEditable"], p["isDeletable"] = d.next, true, true
		d.current = d.next
		d.pages = append(d.pages, p)
	case strings.HasPrefix(r.URL.Path, "/lol-perks/v1/pages/") && r.Method == "DELETE":
		id, _ := strconv.ParseInt(strings.TrimPrefix(r.URL.Path, "/lol-perks/v1/pages/"), 10, 64)
		kept := d.pages[:0]
		for _, p := range d.pages {
			if p["id"] != id {
				kept = append(kept, p)
			}
		}
		d.pages = kept
	case r.URL.Path == "/lol-perks/v1/currentpage":
		json.Unmarshal(b, &d.current)
	default:
		w.WriteHeader(404)
	}
}

// LBL_PHONE_DEMO=1 go test -run TestPhoneDemo serves the phone page on 127.0.0.1:47899/p/<32 zeros>/.
func TestPhoneDemo(t *testing.T) {
	if os.Getenv("LBL_PHONE_DEMO") == "" {
		t.Skip("demo only")
	}
	d := &demoLCU{lobby: os.Getenv("LBL_PHONE_DEMO") == "lobby", swapSt: "RECEIVED", skin: 86000, first: "UNSELECTED", second: "UNSELECTED", draft: os.Getenv("LBL_PHONE_DEMO") == "draft", acts: map[int]map[string]any{
		5: {"id": 5, "actorCellId": 1, "type": "ban", "championId": 0},
		9: {"id": 9, "actorCellId": 1, "type": "pick", "championId": 0}}, spells: [2]int{4, 12}, next: 2, current: 1, pages: []map[string]any{
		{"id": int64(1), "name": "My Jinx", "primaryStyleId": 8000, "subStyleId": 8400, "selectedPerkIds": []int{8010, 9111, 9104, 8299, 8444, 8451, 5008, 5008, 5011}, "isEditable": true},
		{"id": int64(2), "name": "Phase Rush", "primaryStyleId": 8200, "subStyleId": 8400, "selectedPerkIds": []int{8230, 8226, 8210, 8237, 8444, 8451, 5008, 5008, 5011}, "isEditable": true},
	}}
	lcu := httptest.NewTLSServer(d)
	defer lcu.Close()
	meta := RunePage{Name: "Jinx Bot", Primary: 8010 - 10, Sub: 8300, Perks: []int{8010, 9111, 9104, 8299, 8304, 8347, 5005, 5008, 5011}, Note: "High-rank Bot, 40% of games"}
	p := &Phone{Token: strings.Repeat("0", 32), Client: func() *Client { return newClientURL(lcu.URL, "pw") }, Site: func() string { return "https://x.test/" },
		Suggest: func(cs ChampSelect) []RunePage {
			return []RunePage{{Name: "Jinx Bot", Primary: 8000, Sub: 8400, Perks: []int{8010, 9111, 9104, 8299, 8444, 8451, 5008, 5008, 5011}, Note: "Picked for this draft"}, meta}
		},
		Items: func(cs ChampSelect) (string, error) { return "Item set added: open the shop in game to see it.", nil }}
	http.ListenAndServe("127.0.0.1:47899", p)
}
