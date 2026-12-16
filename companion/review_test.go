package main

import (
	"strings"
	"testing"
)

func reviewGame(t float64, dead bool, gold float64, cs int, ward float64, items ...int) GameData {
	var g GameData
	g.ActivePlayer.RiotID = "Me#EUW"
	g.ActivePlayer.CurrentGold = gold
	g.GameData.GameTime, g.GameData.GameMode = t, "CLASSIC"
	me := gamePlayer{ChampionName: "Tristana", IsDead: dead}
	me.RiotID, me.Team, me.Position = "Me#EUW", "ORDER", "BOTTOM"
	me.Scores.Kills, me.Scores.Deaths, me.Scores.Assists, me.Scores.CreepScore, me.Scores.WardScore = 5, 4, 7, cs, ward
	for _, id := range items {
		me.Items = append(me.Items, gameItem{ItemID: id})
	}
	g.AllPlayers = []gamePlayer{me}
	return g
}

func TestReviewFindsTheMainThing(t *testing.T) {
	r := NewRecorder()
	warn := []Tip{{Key: "opp6", Kind: "danger", At: 400}}
	r.Step(reviewGame(390, false, 300, 40, 2), nil)
	r.Step(reviewGame(400, false, 300, 42, 2), warn)
	r.Step(reviewGame(430, true, 300, 45, 2), warn) // died 30s after the warning
	r.Step(reviewGame(460, false, 300, 45, 2), warn)
	r.Step(reviewGame(600, true, 300, 60, 2), warn)
	r.Step(reviewGame(700, false, 2500, 70, 3), warn)
	r.Step(reviewGame(800, false, 2500, 80, 4), warn) // held 2500 gold > 1 minute
	r.Step(reviewGame(810, false, 100, 80, 4), warn)
	r.Step(reviewGame(1500, false, 2100, 150, 10), warn)
	r.Step(reviewGame(1600, false, 2100, 160, 10), warn) // and again
	end := reviewGame(1800, false, 500, 150, 12, 3031, 3006, 3094)
	end.Events.Events = append(end.Events.Events, struct {
		EventName string  `json:"EventName"`
		EventTime float64 `json:"EventTime"`
		Result    string  `json:"Result"`
	}{"GameEnd", 1800, "Lose"})
	r.Step(end, warn)
	names := map[int]string{3031: "Infinity Edge", 3094: "Rapid Firecannon", 3036: "Lord Dominik's Regards"}
	rv, ok := r.Review([]int{3031, 3006, 3094, 3036}, func(id int) string { return names[id] })
	if !ok || rv.Result != "Lose" || rv.Minutes != 30 || rv.KDA != "5 / 4 / 7" {
		t.Fatalf("%+v", rv)
	}
	if !strings.Contains(rv.Fix, "red warning") {
		t.Fatalf("the death after a warning comes first: %q", rv.Fix)
	}
	all := ""
	for _, l := range rv.Lines {
		all += l.Text + "\n"
	}
	for _, want := range []string{"died once within a minute of a red warning", "held 2000+ gold for over a minute twice", "5.0 farm a minute, below the 7", "Planned items you built: Infinity Edge, Rapid Firecannon", "Not built from the plan: Lord Dominik's Regards"} {
		if !strings.Contains(all, want) {
			t.Fatalf("missing %q in\n%s", want, all)
		}
	}
}

func TestReviewCleanGameAndShortGame(t *testing.T) {
	r := NewRecorder()
	r.Step(reviewGame(300, false, 300, 30, 1), nil)
	if _, ok := r.Review(nil, func(int) string { return "" }); ok {
		t.Fatal("a 5 minute game is too short to judge")
	}
	r.Step(reviewGame(1500, false, 300, 225, 40), nil)
	rv, ok := r.Review(nil, func(int) string { return "" })
	if !ok || !strings.HasPrefix(rv.Fix, "Nothing big") {
		t.Fatalf("%+v", rv)
	}
	if len(rv.Lines) == 0 || !rv.Lines[0].Good {
		t.Fatalf("%+v", rv.Lines)
	}
}
