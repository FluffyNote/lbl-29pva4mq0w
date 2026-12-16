package main

// Post-game check: after a Summoner's Rift game, how it went against the plan, and the one thing
// to fix first. It uses only your own game: what the game's Live Client Data showed you while you
// played (your deaths, gold, items, farm and vision, the warnings the app gave) and the item plan
// from champ select. Nothing about other players is kept.

import (
	"fmt"
	"math"
	"strings"
)

type ReviewLine struct {
	Text string `json:"text"`
	Good bool   `json:"good"`
}

type Review struct {
	Champion string       `json:"champion"`
	Result   string       `json:"result,omitempty"` // Win, Lose, or "" when unknown
	Minutes  int          `json:"minutes"`
	KDA      string       `json:"kda"`
	Lines    []ReviewLine `json:"lines"`
	Fix      string       `json:"fix"` // the one thing to work on next game
}

// Recorder follows your game, one moment at a time.
type Recorder struct {
	last      GameData
	seen      bool
	wasDead   bool
	deaths    []float64 // game time of each of your deaths
	warnings  []float64 // when the app told you to play safe
	goldSince float64   // since when you have held 2000+ gold while alive (0: not now)
	goldHeld  int       // times you held 2000+ gold for over a minute
	goldCount bool
	role      string
	tipSeen   map[string]bool
}

func NewRecorder() *Recorder { return &Recorder{tipSeen: map[string]bool{}} }

// Step records one moment. tips are the tips the app shows now.
func (r *Recorder) Step(g GameData, tips []Tip) {
	if g.GameData.GameMode != "" && g.GameData.GameMode != "CLASSIC" {
		return
	}
	me := g.me()
	if me == nil {
		return
	}
	now := g.GameData.GameTime
	r.last, r.seen = g, true
	r.role = livePos[strings.ToUpper(me.Position)]
	if me.IsDead && !r.wasDead {
		r.deaths = append(r.deaths, now)
	}
	r.wasDead = me.IsDead
	for _, t := range tips {
		if t.Kind == "danger" && !r.tipSeen[t.Key] {
			r.warnings = append(r.warnings, t.At)
		}
		r.tipSeen[t.Key] = true
	}
	gold := g.ActivePlayer.CurrentGold
	switch {
	case gold >= 2000 && !me.IsDead:
		if r.goldSince == 0 {
			r.goldSince, r.goldCount = now, false
		} else if now-r.goldSince > 60 && !r.goldCount {
			r.goldHeld++
			r.goldCount = true
		}
	case gold < 2000:
		r.goldSince = 0
	}
}

// Review sums up the game. plan is the item plan from champ select (Riot item ids, boots
// included), names gives an item's name (or ""). Returns false for a game too short to judge.
func (r *Recorder) Review(plan []int, names func(int) string) (Review, bool) {
	g := r.last
	me := g.me()
	if !r.seen || me == nil || g.GameData.GameTime < 10*60 {
		return Review{}, false
	}
	mins := g.GameData.GameTime / 60
	rv := Review{Champion: me.name(), Minutes: int(mins), KDA: fmt.Sprintf("%d / %d / %d", me.Scores.Kills, me.Scores.Deaths, me.Scores.Assists)}
	for _, e := range g.Events.Events {
		if e.EventName == "GameEnd" {
			rv.Result = e.Result
		}
	}
	type issue struct {
		rank int
		fix  string
	}
	var issues []issue
	good := func(s string) { rv.Lines = append(rv.Lines, ReviewLine{Text: s, Good: true}) }
	bad := func(rank int, s, fix string) {
		rv.Lines = append(rv.Lines, ReviewLine{Text: s})
		issues = append(issues, issue{rank, fix})
	}

	// Warnings the app gave, and deaths soon after them.
	afterWarning := 0
	for _, d := range r.deaths {
		for _, w := range r.warnings {
			if d >= w && d-w <= 60 {
				afterWarning++
				break
			}
		}
	}
	if afterWarning > 0 {
		bad(1, fmt.Sprintf("You died %s within a minute of a red warning from the app.", times(afterWarning)),
			"When a red warning shows, step back: stay near your tower until you've caught up.")
	} else if len(r.warnings) > 0 {
		good("You played it safe after every warning.")
	}

	// Early deaths (before 14 minutes: the laning phase).
	early := 0
	for _, d := range r.deaths {
		if d < 14*60 {
			early++
		}
	}
	switch {
	case early >= 3:
		bad(2, fmt.Sprintf("You died %s before 14 minutes.", times(early)),
			"Play the first 14 minutes for farm: no fight unless you're ahead in levels or your jungler is with you.")
	case early == 0 && mins >= 14:
		good("No deaths in the first 14 minutes.")
	}

	// Farm (not for supports).
	if r.role != "support" && r.role != "" {
		cs := float64(me.Scores.CreepScore) / mins
		goal := 6.5
		if r.role == "jungle" {
			goal = 5.0
		}
		if cs >= goal+1 {
			good(fmt.Sprintf("%.1f farm a minute: well done.", cs))
		} else if cs < goal-1 {
			bad(4, fmt.Sprintf("%.1f farm a minute, below the %.0f to aim for.", cs, math.Round(goal)),
				fmt.Sprintf("Farm more: aim for %.0f a minute. Between fights, go back to a lane or camp that's free.", math.Round(goal)))
		}
	}

	// Gold held instead of spent.
	if r.goldHeld >= 2 {
		bad(3, fmt.Sprintf("You held 2000+ gold for over a minute %s.", times(r.goldHeld)),
			"Spend your gold: when you have 1300 or more and the map is quiet, back and buy.")
	}

	// Items against the plan.
	core := []int{}
	for _, id := range plan {
		if !bootsID[id] && len(core) < 3 {
			core = append(core, id)
		}
	}
	if len(core) > 0 && mins >= 20 {
		have := map[int]bool{}
		for _, it := range me.Items {
			have[it.ItemID] = true
		}
		var got, missing []string
		for _, id := range core {
			n := names(id)
			if n == "" {
				n = "item " + fmt.Sprint(id)
			}
			if have[id] {
				got = append(got, n)
			} else {
				missing = append(missing, n)
			}
		}
		switch {
		case len(missing) == 0:
			good("You built the planned items: " + strings.Join(got, ", ") + ".")
		case len(got) == 0:
			bad(5, "None of the planned items: "+strings.Join(missing, ", ")+".",
				"Try the planned items next game ("+strings.Join(missing, ", ")+"): they were picked against that enemy team.")
		default:
			good("Planned items you built: " + strings.Join(got, ", ") + ".")
			rv.Lines = append(rv.Lines, ReviewLine{Text: "Not built from the plan: " + strings.Join(missing, ", ") + "."})
		}
	}

	// Vision.
	wpm := me.Scores.WardScore / mins
	if r.role == "support" && wpm < 1.2 {
		bad(4, fmt.Sprintf("Vision score %.0f: low for a support.", me.Scores.WardScore), "Ward more: as support, buy Control Wards every back and use your support item's wards on cooldown.")
	} else if r.role != "support" && wpm < 0.35 && mins >= 20 {
		bad(6, fmt.Sprintf("Vision score %.0f: low.", me.Scores.WardScore), "Use your trinket ward whenever it's ready, and buy a Control Ward when you back.")
	} else if wpm >= 1.5 {
		good(fmt.Sprintf("Vision score %.0f: good.", me.Scores.WardScore))
	}

	best := issue{rank: 99}
	for _, i := range issues {
		if i.rank < best.rank {
			best = i
		}
	}
	rv.Fix = best.fix
	if rv.Fix == "" {
		rv.Fix = "Nothing big to fix in this game: keep playing the same way."
	}
	return rv, true
}

var bootsID = map[int]bool{1001: true, 3006: true, 3009: true, 3020: true, 3047: true, 3111: true, 3117: true, 3158: true, 3010: true, 2422: true}

func times(n int) string {
	switch n {
	case 1:
		return "once"
	case 2:
		return "twice"
	}
	return fmt.Sprintf("%d times", n)
}
