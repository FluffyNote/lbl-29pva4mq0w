package main

import (
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"sync"
	"testing"
)

func TestSpellsFor(t *testing.T) {
	if s, _ := SpellsFor("jungle", [2]int{14, 4}); s != [2]int{11, 4} {
		t.Fatal("Flash stays on F", s)
	}
	if s, _ := SpellsFor("bot", [2]int{4, 14}); s != [2]int{4, 21} {
		t.Fatal("ADCs take Barrier now", s)
	}
	if s, _ := SpellsFor("bot", [2]int{7, 4}, 21, 4); s != [2]int{21, 4} {
		t.Fatal("the high-rank pair, Flash kept on F", s)
	}
	if s, _ := SpellsFor("top", [2]int{4, 14}, 12, 6); s != [2]int{12, 6} {
		t.Fatal("a pair without Flash", s)
	}
	if _, ok := SpellsFor("", [2]int{4, 14}); ok {
		t.Fatal("blind pick: leave spells alone")
	}
}

type fakeImport struct {
	mu    sync.Mutex
	calls []string
	sets  string
}

func (f *fakeImport) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	f.mu.Lock()
	defer f.mu.Unlock()
	b, _ := io.ReadAll(r.Body)
	f.calls = append(f.calls, r.Method+" "+r.URL.Path)
	switch {
	case r.Method == "GET" && r.URL.Path == "/lol-perks/v1/pages":
		w.Write([]byte(`[{"id":1,"name":"My page","isDeletable":true},{"id":2,"name":"LBL: Ahri Mid","isDeletable":true},{"id":3,"name":"Precision","isDeletable":false}]`))
	case r.Method == "GET" && r.URL.Path == "/lol-summoner/v1/current-summoner":
		w.Write([]byte(`{"summonerId":555,"gameName":"Fluffy","tagLine":"TR1"}`))
	case r.Method == "GET" && r.URL.Path == "/lol-item-sets/v1/item-sets/555/sets":
		w.Write([]byte(`{"accountId":9,"timestamp":1,"itemSets":[{"title":"Mine","uid":"a"},{"title":"LBL: Ahri Mid","uid":"b"}]}`))
	case r.Method == "PUT":
		f.sets = string(b)
		w.WriteHeader(201)
	case r.Method == "POST" && r.URL.Path == "/lol-perks/v1/pages":
		f.calls[len(f.calls)-1] += " " + string(b)
		w.WriteHeader(200)
		w.Write([]byte(`{}`))
	default:
		w.WriteHeader(204)
	}
}

func TestImport(t *testing.T) {
	f := &fakeImport{}
	srv := httptest.NewTLSServer(f)
	defer srv.Close()
	c := newClientURL(srv.URL, "pw")
	var p SitePlan
	json.Unmarshal([]byte(`{"champion":86,"name":"Garen","role":"top","items":[3071,3047,3053],"basedOnEnemies":true,"runes":{"primary":8000,"sub":8400,"perks":[8010,9111,9104,8299,8444,8451,5008,5008,5011]}}`), &p)
	res := Import(c, p, ChampSelect{Role: "top", Spells: [2]int{14, 4}}, true)
	if !res.Runes || !res.Items || !res.Spells {
		t.Fatalf("%+v %q", res, f.calls)
	}
	all := strings.Join(f.calls, "\n")
	if !strings.Contains(all, "DELETE /lol-perks/v1/pages/2") || strings.Contains(all, "pages/1\n") || strings.Contains(all, "DELETE /lol-perks/v1/pages/1") {
		t.Fatalf("only our old page is replaced:\n%s", all)
	}
	if !strings.Contains(all, `"name":"LBL: Garen Top"`) || !strings.Contains(all, `"selectedPerkIds":[8010,9111,9104,8299,8444,8451,5008,5008,5011]`) {
		t.Fatalf("rune page:\n%s", all)
	}
	if !strings.Contains(f.sets, `"title":"Mine"`) || strings.Contains(f.sets, "LBL: Ahri") || !strings.Contains(f.sets, `"LBL: Garen Top"`) || !strings.Contains(f.sets, `{"count":1,"id":"3071"}`) || !strings.Contains(f.sets, `"accountId":9`) {
		t.Fatalf("item sets: %s", f.sets)
	}
	if !strings.Contains(all, "PATCH /lol-champ-select/v1/session/my-selection") {
		t.Fatal("spells")
	}
}

func TestMetaPlanFromSiteData(t *testing.T) {
	meta, err1 := os.ReadFile("../data/meta_builds.js")
	keys, err2 := os.ReadFile("../data/champion_keys.js")
	if err1 != nil || err2 != nil {
		t.Skip("site data not next to the app source")
	}
	p, ok := MetaPlan(string(meta), string(keys), 266, "top") // Aatrox
	if !ok || p.Name != "Aatrox" || len(p.Items) < 4 || p.Runes == nil || len(p.Runes.Perks) != 9 {
		t.Fatalf("%+v", p)
	}
	if p.Items[1] != 3047 {
		t.Fatalf("boots second: %v", p.Items)
	}
	if _, ok := MetaPlan(string(meta), string(keys), 99999, "top"); ok {
		t.Fatal("unknown champion")
	}
}
