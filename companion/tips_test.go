package main

import (
	"fmt"
	"strconv"
	"strings"
	"testing"
)

func game(t float64, myLvl, oppLvl int, gold float64, oppItems string, deadThem, deadUs int) GameData {
	js := `{"activePlayer":{"riotId":"Fluffy#TR1","level":` + strconv.Itoa(myLvl) + `,"currentGold":` + fmtF(gold) + `},
	"gameData":{"gameTime":` + fmtF(t) + `,"gameMode":"CLASSIC"},"allPlayers":[
	{"championName":"Tristana","rawChampionName":"game_character_displayname_Tristana","position":"BOTTOM","team":"ORDER","riotId":"Fluffy#TR1","level":` + strconv.Itoa(myLvl) + `,"isDead":false},
	{"championName":"Thresh","position":"UTILITY","team":"ORDER","riotId":"a#1","level":5,"isDead":` + b(deadUs >= 1) + `},
	{"championName":"Yone","position":"MIDDLE","team":"ORDER","riotId":"c#1","level":5,"isDead":` + b(deadUs >= 2) + `},
	{"championName":"Mel","position":"BOTTOM","team":"CHAOS","riotId":"d#1","level":` + strconv.Itoa(oppLvl) + `,"isDead":` + b(deadThem >= 1) + `,"items":[` + oppItems + `]},
	{"championName":"Lee Sin","position":"JUNGLE","team":"CHAOS","riotId":"e#1","level":5,"isDead":` + b(deadThem >= 2) + `},
	{"championName":"Yasuo","position":"MIDDLE","team":"CHAOS","riotId":"f#1","level":5,"isDead":` + b(deadThem >= 3) + `}]}`
	g, err := ParseGameData([]byte(js))
	if err != nil {
		panic(err.Error() + js)
	}
	return g
}

func b(x bool) string {
	if x {
		return "true"
	}
	return "false"
}
func fmtF(f float64) string {
	return strings.TrimSuffix(strings.TrimSuffix(sprintf("%.1f", f), "0"), ".")
}

func TestTips(t *testing.T) {
	tp := NewTipster()
	ring := `{"itemID":1056,"displayName":"Doran's Ring","price":400}`
	tp.Step(game(300, 5, 5, 300, ring, 0, 0))
	if len(tp.Tips()) != 0 {
		t.Fatalf("nothing to say yet: %v", tp.Tips())
	}
	if !tp.Step(game(400, 5, 6, 300, ring, 0, 0)) || !strings.Contains(tp.Tips()[0].Text, "Mel reached level 6 before you") {
		t.Fatalf("%v", tp.Tips())
	}
	if tp.Step(game(410, 5, 6, 300, ring, 0, 0)) {
		t.Fatal("each tip once")
	}
	tp.Step(game(500, 6, 8, 300, ring, 0, 0))
	if !strings.Contains(tp.Tips()[0].Text, "2 levels behind Mel") {
		t.Fatalf("%v", tp.Tips())
	}
	tp.Step(game(700, 8, 8, 1400, ring+`,{"itemID":6655,"displayName":"Luden's Echo","price":2750}`, 0, 0))
	all := ""
	for _, x := range tp.Tips() {
		all += x.Text + "\n"
	}
	if !strings.Contains(all, "Mel finished Luden's Echo") || !strings.Contains(all, "You have 1400 gold") {
		t.Fatal(all)
	}
	tp.Step(game(900, 9, 9, 100, "", 3, 0))
	if !strings.Contains(tp.Tips()[0].Text, "3 of their team are dead") && !strings.Contains(tp.Tips()[1].Text, "3 of their team are dead") {
		t.Fatalf("%v", tp.Tips())
	}
	if len(tp.Tips()) > 6 {
		t.Fatal("at most 6")
	}
	aram := game(400, 5, 6, 0, "", 0, 0)
	aram.GameData.GameMode = "ARAM"
	if NewTipster().Step(aram) {
		t.Fatal("Summoner's Rift only")
	}
}

func sprintf(f string, a ...any) string { return fmtSprintf(f, a...) }

var fmtSprintf = fmt.Sprintf
