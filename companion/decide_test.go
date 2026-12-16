package main

import (
	"encoding/json"
	"testing"
)

func TestDecider(t *testing.T) {
	d := &Decider{}
	acc := Account{GameName: "Fluffy", TagLine: "TR1", PUUID: "p1", Region: "tr1"}
	steps := []struct {
		s       Snapshot
		auto    bool
		want    string
		newLink bool
		why     string
	}{
		{Snapshot{}, true, "", false, "client closed: nothing"},
		{Snapshot{Connected: true}, true, "", false, "client open, not signed in yet: nothing"},
		{Snapshot{Connected: true, Account: acc, Phase: "Lobby"}, true, "games", true, "first sight of the account links it"},
		{Snapshot{Connected: true, Account: acc, Phase: "Lobby"}, true, "", false, "only once"},
		{Snapshot{Connected: true, Account: acc, Phase: "ChampSelect"}, true, "", false, "champ select: wait for the loading screen"},
		{Snapshot{Connected: true, Account: acc, Phase: "InProgress", GameID: 1}, true, "game", false, "game starts: Find my game"},
		{Snapshot{Connected: true, Account: acc, Phase: "InProgress", GameID: 1}, true, "", false, "same game: once"},
		{Snapshot{Connected: true, Account: acc, Phase: "InProgress", GameID: 2}, false, "", false, "auto-open off: nothing"},
		{Snapshot{Connected: true, Account: acc, Phase: "InProgress", GameID: 3}, true, "game", false, "next game"},
	}
	for _, st := range steps {
		got, nl := d.Next(st.s, st.auto, true)
		if got != st.want || nl != st.newLink {
			t.Errorf("%s: got %q,%v want %q,%v", st.why, got, nl, st.want, st.newLink)
		}
	}
	// Opening the companion mid-game with a new account: go straight to the game, and count it as linked.
	d2 := &Decider{}
	if got, nl := d2.Next(Snapshot{Connected: true, Account: acc, Phase: "InProgress", GameID: 9}, false, true); got != "game" || !nl {
		t.Errorf("mid-game first link: got %q,%v", got, nl)
	}
}

func TestDeciderPick(t *testing.T) {
	acc := Account{GameName: "Fluffy", TagLine: "TR1", PUUID: "p1"}
	d := &Decider{Linked: map[string]bool{"p1": true}}
	cs := func(turn bool) Snapshot {
		return Snapshot{Connected: true, Account: acc, Phase: "ChampSelect", Pick: &ChampSelect{MyTurn: turn, Enemies: []int{122}}}
	}
	for i, st := range []struct {
		s    Snapshot
		auto bool
		want string
	}{
		{cs(false), true, ""},    // others picking
		{cs(true), true, "pick"}, // your turn: counter picks
		{cs(true), true, ""},     // once per champ select
		{Snapshot{Connected: true, Account: acc, Phase: "Lobby"}, true, ""}, // dodge: back to lobby
		{cs(true), false, ""}, // next champ select, setting off
		{Snapshot{Connected: true, Account: acc, Phase: "Lobby"}, true, ""},
		{cs(true), true, "pick"}, // and on again
	} {
		if got, _ := d.Next(st.s, true, st.auto); got != st.want {
			t.Errorf("step %d: got %q want %q", i, got, st.want)
		}
	}
}

func TestChampSelectView(t *testing.T) {
	var s csSession
	raw := `{"gameId":0,"localPlayerCellId":2,
	 "myTeam":[{"cellId":0,"championId":103,"assignedPosition":"middle"},{"cellId":1,"championId":0,"championPickIntent":64,"assignedPosition":"jungle"},{"cellId":2,"championId":0,"assignedPosition":"utility"}],
	 "theirTeam":[{"championId":122},{"championId":0},{"championId":238}],
	 "actions":[[{"actorCellId":0,"type":"ban","isInProgress":false,"completed":true}],[{"actorCellId":0,"type":"pick","completed":true},{"actorCellId":2,"type":"pick","isInProgress":true,"completed":false}]]}`
	if err := json.Unmarshal([]byte(raw), &s); err != nil {
		t.Fatal(err)
	}
	v := s.view()
	if v.Role != "support" || len(v.Allies) != 2 || v.Allies[1] != 64 || len(v.Enemies) != 2 || !v.MyTurn || v.Picked {
		t.Fatalf("%+v", v)
	}
	if got := PickURL("https://x.test/", v); got != "https://x.test/#pick=1&role=support&allies=103,64&enemies=122,238" {
		t.Fatal(got)
	}
	if got := PickURL("https://x.test/", ChampSelect{}); got != "https://x.test/#pick=1" {
		t.Fatal(got)
	}
}
