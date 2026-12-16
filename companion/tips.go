package main

// Live game tips from the game's own Live Client Data (https://127.0.0.1:2999, official, on this PC).
// Riot's rules: only what the player can already see in the game (their own screen and the
// scoreboard: levels, items, who is dead). Nothing hidden, and no enemy cooldown or spell timers.
// A tip reads the situation; the player decides what to do.

import (
	"encoding/json"
	"fmt"
	"strings"
)

type Tip struct {
	Key  string  `json:"-"`
	Text string  `json:"text"`
	Kind string  `json:"kind"` // danger, chance, info
	At   float64 `json:"at"`   // game time in seconds
}

type gameItem struct {
	ItemID      int    `json:"itemID"`
	DisplayName string `json:"displayName"`
	Price       int    `json:"price"`
}

type gamePlayer struct {
	livePlayer
	ChampionName string     `json:"championName"`
	Level        int        `json:"level"`
	IsDead       bool       `json:"isDead"`
	Items        []gameItem `json:"items"`
	Scores       struct {
		Kills      int     `json:"kills"`
		Deaths     int     `json:"deaths"`
		Assists    int     `json:"assists"`
		CreepScore int     `json:"creepScore"`
		WardScore  float64 `json:"wardScore"`
	} `json:"scores"`
}

type GameData struct {
	ActivePlayer struct {
		RiotID       string  `json:"riotId"`
		SummonerName string  `json:"summonerName"`
		Level        int     `json:"level"`
		CurrentGold  float64 `json:"currentGold"`
	} `json:"activePlayer"`
	AllPlayers []gamePlayer `json:"allPlayers"`
	GameData   struct {
		GameTime float64 `json:"gameTime"`
		GameMode string  `json:"gameMode"`
	} `json:"gameData"`
	Events struct {
		Events []struct {
			EventName string  `json:"EventName"`
			EventTime float64 `json:"EventTime"`
			Result    string  `json:"Result"`
		} `json:"Events"`
	} `json:"events"`
}

// me finds your own player in the game data.
func (g GameData) me() *gamePlayer {
	id := g.ActivePlayer.RiotID
	if id == "" {
		id = g.ActivePlayer.SummonerName
	}
	for i := range g.AllPlayers {
		p := &g.AllPlayers[i]
		if strings.EqualFold(p.RiotID, id) || strings.EqualFold(p.SummonerName, id) {
			return p
		}
	}
	return nil
}

func ParseGameData(b []byte) (GameData, error) {
	var g GameData
	err := json.Unmarshal(b, &g)
	return g, err
}

// Tipster remembers what it has said, so each tip comes once.
type Tipster struct {
	said      map[string]bool
	items     map[string]map[int]bool // champion -> items seen
	goldReady bool
	tips      []Tip
}

func NewTipster() *Tipster {
	return &Tipster{said: map[string]bool{}, items: map[string]map[int]bool{}}
}

// Tips is the current list, newest first (at most 6).
func (t *Tipster) Tips() []Tip { return t.tips }

func (t *Tipster) add(key, kind, text string, at float64) bool {
	if t.said[key] {
		return false
	}
	t.said[key] = true
	t.tips = append([]Tip{{Key: key, Text: text, Kind: kind, At: at}}, t.tips...)
	if len(t.tips) > 6 {
		t.tips = t.tips[:6]
	}
	return true
}

func (p gamePlayer) name() string {
	if p.ChampionName != "" {
		return p.ChampionName
	}
	return champKey(p.RawChampionName)
}

// legendary is a finished item worth noting (not boots or parts).
func legendary(it gameItem) bool { return it.Price >= 2200 }

// Step reads one moment of the game and returns true when the tips changed.
func (t *Tipster) Step(g GameData) bool {
	if g.GameData.GameMode != "" && g.GameData.GameMode != "CLASSIC" {
		return false // Summoner's Rift only
	}
	now := g.GameData.GameTime
	me := g.me()
	if me == nil {
		return false
	}
	myLane := livePos[strings.ToUpper(me.Position)]
	var opp, jungler *gamePlayer
	alliesDead, enemiesDead := 0, 0
	for i := range g.AllPlayers {
		p := &g.AllPlayers[i]
		if p.Team == me.Team {
			if p.IsDead {
				alliesDead++
			}
			continue
		}
		if p.IsDead {
			enemiesDead++
		}
		lane := livePos[strings.ToUpper(p.Position)]
		if lane == "" && p.has("SummonerSmite") {
			lane = "jungle"
		}
		if myLane != "" && lane == myLane {
			opp = p
		}
		if lane == "jungle" {
			jungler = p
		}
	}
	changed := false
	say := func(key, kind, text string) {
		if t.add(key, kind, text, now) {
			changed = true
		}
	}
	minute := int(now / 60)

	// Your lane opponent: levels (shown above their head and on the scoreboard).
	if opp != nil {
		if opp.Level >= 6 && me.Level < 6 {
			say("opp6", "danger", fmt.Sprintf("%s reached level 6 before you and has their ultimate: play safe until you hit 6.", opp.name()))
		} else if opp.Level >= 6 {
			say("opp6", "info", fmt.Sprintf("%s is level 6: their ultimate is part of every fight from now.", opp.name()))
		}
		if me.Level >= 6 && opp.Level < 6 {
			say("me6", "chance", fmt.Sprintf("You hit 6 before %s: a good moment to fight them.", opp.name()))
		}
		if d := opp.Level - me.Level; d >= 2 {
			say(fmt.Sprintf("behind%d", minute/4), "danger", fmt.Sprintf("You are %d levels behind %s: avoid trades, farm near your tower and wait for help.", d, opp.name()))
		} else if d <= -2 {
			say(fmt.Sprintf("ahead%d", minute/4), "chance", fmt.Sprintf("You are %d levels ahead of %s: push your advantage while it lasts.", -d, opp.name()))
		}
	}
	if jungler != nil && jungler.Level >= 6 {
		say("jg6", "info", fmt.Sprintf("Their jungler %s is level 6: ganks with ultimate are stronger now. Keep wards up.", jungler.name()))
	}
	// Finished items (on the scoreboard): your lane opponent and anyone well ahead.
	for i := range g.AllPlayers {
		p := &g.AllPlayers[i]
		if p.Team == me.Team {
			continue
		}
		k := p.name()
		seen := t.items[k]
		first := seen == nil
		if first {
			seen = map[int]bool{}
			t.items[k] = seen
		}
		for _, it := range p.Items {
			if seen[it.ItemID] {
				continue
			}
			seen[it.ItemID] = true
			if first || !legendary(it) {
				continue
			}
			if p == opp {
				say("item"+k+fmt.Sprint(it.ItemID), "danger", fmt.Sprintf("%s finished %s: they hit harder now. Respect their next trade.", k, it.DisplayName))
			}
		}
	}
	// Who is dead right now (scoreboard).
	if enemiesDead >= 2 && enemiesDead-alliesDead >= 2 {
		say(fmt.Sprintf("edead%d", minute), "chance", fmt.Sprintf("%d of their team are dead: push a lane or take an objective now.", enemiesDead))
	}
	if alliesDead >= 2 && alliesDead-enemiesDead >= 2 && !me.IsDead {
		say(fmt.Sprintf("adead%d", minute), "danger", fmt.Sprintf("%d of your team are dead: back off and don't start a fight.", alliesDead))
	}
	if jungler != nil && jungler.IsDead && !me.IsDead {
		say(fmt.Sprintf("jgdead%d", minute), "chance", fmt.Sprintf("Their jungler %s is dead: you're safe from ganks for a bit.", jungler.name()))
	}
	// Your gold.
	gold := int(g.ActivePlayer.CurrentGold)
	if gold < 400 {
		t.goldReady = true
	}
	if gold >= 1300 && t.goldReady && now > 180 && !me.IsDead {
		t.goldReady = false
		say(fmt.Sprintf("gold%d", minute), "info", fmt.Sprintf("You have %d gold: back to buy when it's safe.", gold))
	}
	return changed
}
