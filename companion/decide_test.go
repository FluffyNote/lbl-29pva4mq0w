package main

import "testing"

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
		got, nl := d.Next(st.s, st.auto)
		if got != st.want || nl != st.newLink {
			t.Errorf("%s: got %q,%v want %q,%v", st.why, got, nl, st.want, st.newLink)
		}
	}
	// Opening the companion mid-game with a new account: go straight to the game, and count it as linked.
	d2 := &Decider{}
	if got, nl := d2.Next(Snapshot{Connected: true, Account: acc, Phase: "InProgress", GameID: 9}, false); got != "game" || !nl {
		t.Errorf("mid-game first link: got %q,%v", got, nl)
	}
}
