package main

// Lanes at the loading screen. Your own team's positions come from champ select (the client knows
// them). Once the game runs, the game's own Live Client Data (https://127.0.0.1:2999, on this PC,
// official, no key) lists every player's position and summoner spells for both teams; those
// correct the site's guesses. Only positions are sent to the site tab, nothing else.

import (
	"crypto/tls"
	"encoding/json"
	"io"
	"net/http"
	"sort"
	"strconv"
	"strings"
	"time"
)

type livePlayer struct {
	RawChampionName string     `json:"rawChampionName"`
	Position        string     `json:"position"`
	Team            string     `json:"team"`
	RiotID          string     `json:"riotId"`
	SummonerName    string     `json:"summonerName"`
	Items           []gameItem `json:"items"`
	Spells          struct {
		One struct {
			Raw string `json:"rawDescription"`
		} `json:"summonerSpellOne"`
		Two struct {
			Raw string `json:"rawDescription"`
		} `json:"summonerSpellTwo"`
	} `json:"summonerSpells"`
}

var livePos = map[string]string{"TOP": "top", "JUNGLE": "jungle", "MIDDLE": "mid", "BOTTOM": "bot", "UTILITY": "support"}

// champKey turns "game_character_displayname_MissFortune" into "MissFortune" (the site's portrait id).
func champKey(raw string) string {
	if i := strings.LastIndex(raw, "_"); i >= 0 {
		return raw[i+1:]
	}
	return raw
}

// The support item and its upgrades (World Atlas line): only the support carries one.
var supportItems = map[int]bool{3865: true, 3866: true, 3867: true, 3869: true, 3870: true, 3871: true, 3876: true, 3877: true}

// lane is the player's position: the game's own, or from a clear sign anyone sees on the
// scoreboard: Smite means jungle, the support item means support.
func (p livePlayer) lane() string {
	if l := livePos[strings.ToUpper(p.Position)]; l != "" {
		return l
	}
	if p.has("SummonerSmite") {
		return "jungle"
	}
	for _, it := range p.Items {
		if supportItems[it.ItemID] {
			return "support"
		}
	}
	return ""
}

func (p livePlayer) has(spell string) bool {
	return strings.Contains(p.Spells.One.Raw, spell) || strings.Contains(p.Spells.Two.Raw, spell)
}

// LaneHints reads both teams' positions from the live game. me is your Riot ID (Name#TAG).
// A player without a position gets one only from a clear sign: Smite means jungle, the support item support.
func LaneHints(players []livePlayer, me string) (you, them map[string]string, ok bool) {
	myTeam := ""
	for _, p := range players {
		if strings.EqualFold(p.RiotID, me) || strings.EqualFold(p.SummonerName, me) {
			myTeam = p.Team
		}
	}
	if myTeam == "" {
		return nil, nil, false
	}
	you, them = map[string]string{}, map[string]string{}
	for _, p := range players {
		k := champKey(p.RawChampionName)
		if k == "" {
			continue
		}
		lane := p.lane()
		if lane == "" {
			continue
		}
		if p.Team == myTeam {
			you[k] = lane
		} else {
			them[k] = lane
		}
	}
	return you, them, len(you)+len(them) > 0
}

// hintList writes lanes as "bot:Mel,top:Ezreal" in a fixed order.
func hintList(m map[string]string) string {
	order := map[string]int{"top": 0, "jungle": 1, "mid": 2, "bot": 3, "support": 4}
	var out []string
	for k, lane := range m {
		out = append(out, lane+":"+k)
	}
	sort.Slice(out, func(i, j int) bool {
		a, b := strings.SplitN(out[i], ":", 2), strings.SplitN(out[j], ":", 2)
		if order[a[0]] != order[b[0]] {
			return order[a[0]] < order[b[0]]
		}
		return a[1] < b[1]
	})
	return strings.Join(out, ",")
}

// LanesHash is the link part that corrects the open site tab: #lanes=1&you=...&them=...
func LanesHash(you, them map[string]string) string {
	return "#lanes=1&you=" + hintList(you) + "&them=" + hintList(them)
}

// AddSelect fills your team's lanes from champ select (Riot ids) where the game didn't say.
func AddSelect(you map[string]string, cs *ChampSelect) map[string]string {
	if cs == nil {
		return you
	}
	out := map[string]string{}
	used := map[string]bool{}
	for k, l := range you {
		out[k], used[l] = l, true
	}
	add := func(id int, lane string) {
		if id > 0 && lane != "" && !used[lane] {
			out[strconv.Itoa(id)], used[lane] = lane, true
		}
	}
	add(cs.Mine, cs.Role)
	for i, id := range cs.Allies {
		if i < len(cs.AllyRoles) {
			add(id, cs.AllyRoles[i])
		}
	}
	return out
}

// TeamFromSelect is your team's positions from champ select, as Riot champion ids: "bot:18,mid:103".
func TeamFromSelect(cs ChampSelect) string {
	m := map[string]string{}
	if cs.Mine > 0 && cs.Role != "" {
		m[strconv.Itoa(cs.Mine)] = cs.Role
	}
	for i, id := range cs.Allies {
		if i < len(cs.AllyRoles) && cs.AllyRoles[i] != "" {
			m[strconv.Itoa(id)] = cs.AllyRoles[i]
		}
	}
	return hintList(m)
}

var liveHTTP = &http.Client{Timeout: 3 * time.Second, Transport: &http.Transport{TLSClientConfig: &tls.Config{InsecureSkipVerify: true}, Proxy: nil}}

// livePlayers asks the running game (this PC only) for the player list.
func livePlayers(base string) ([]livePlayer, error) {
	r, err := liveHTTP.Get(base + "/liveclientdata/playerlist")
	if err != nil {
		return nil, err
	}
	defer r.Body.Close()
	if r.StatusCode != 200 {
		return nil, errNotReady
	}
	var out []livePlayer
	err = json.NewDecoder(r.Body).Decode(&out)
	return out, err
}

// liveGame asks the running game (this PC only) for everything it shows: players, levels, items.
func liveGame(base string) (GameData, error) {
	r, err := liveHTTP.Get(base + "/liveclientdata/allgamedata")
	if err != nil {
		return GameData{}, err
	}
	defer r.Body.Close()
	if r.StatusCode != 200 {
		return GameData{}, errNotReady
	}
	b, err := io.ReadAll(io.LimitReader(r.Body, 8<<20))
	if err != nil {
		return GameData{}, err
	}
	return ParseGameData(b)
}

// FlexURL is a link to the site's team plan with both teams by lane, to send to your premade
// friends: everyone who opens it sees the same plan and taps their own champion. me is your Riot ID.
func FlexURL(site string, players []livePlayer, me string) string {
	myTeam := ""
	for _, p := range players {
		if strings.EqualFold(p.RiotID, me) || strings.EqualFold(p.SummonerName, me) {
			myTeam = p.Team
		}
	}
	if myTeam == "" {
		return ""
	}
	order := map[string]int{"top": 0, "jungle": 1, "mid": 2, "bot": 3, "support": 4}
	var teams [2][5]string
	meIdx := -1
	var loose [2][]string
	for _, p := range players {
		k := champKey(p.RawChampionName)
		if k == "" || strings.ContainsAny(k, "&#=.,") {
			continue
		}
		t := 1
		if p.Team == myTeam {
			t = 0
		}
		lane := p.lane()
		if i, ok := order[lane]; ok && teams[t][i] == "" {
			teams[t][i] = k
			if t == 0 && (strings.EqualFold(p.RiotID, me) || strings.EqualFold(p.SummonerName, me)) {
				meIdx = i
			}
		} else {
			loose[t] = append(loose[t], k)
		}
	}
	for t := range teams {
		for _, k := range loose[t] {
			for i := range teams[t] {
				if teams[t][i] == "" {
					teams[t][i] = k
					break
				}
			}
		}
	}
	join := func(a [5]string) string {
		out := make([]string, 5)
		for i, k := range a {
			out[i] = k
			if k == "" {
				out[i] = "0"
			}
		}
		return strings.Join(out, ".")
	}
	u := strings.TrimRight(site, "/#") + "/#flex=1&you=" + join(teams[0]) + "&them=" + join(teams[1])
	if meIdx >= 0 {
		u += "&me=" + strconv.Itoa(meIdx)
	}
	return u
}
