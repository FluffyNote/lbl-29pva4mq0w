package main

// Lobby and champ select extras for the phone: choose your two lanes and start or stop the queue,
// ask teammates to swap lanes or pick order (and answer their asks), and choose a skin. Each one is
// a button the player presses, using the client's own actions.

import (
	"encoding/json"
	"errors"
	"net/http"
	"strconv"
	"strings"
)

// LobbyState is what the phone shows in the lobby and while in queue.
type LobbyState struct {
	First       string  `json:"first"`  // TOP, JUNGLE, MIDDLE, BOTTOM, UTILITY, FILL or ""
	Second      string  `json:"second"` // the same
	CanPosition bool    `json:"canPosition"`
	CanSearch   bool    `json:"canSearch"` // you lead the lobby (only the leader can start the queue)
	Searching   bool    `json:"searching"`
	TimeInQueue float64 `json:"timeInQueue,omitempty"`
	Estimated   float64 `json:"estimated,omitempty"`
}

// Swap is a lane or pick order swap with one teammate.
type Swap struct {
	Kind     string `json:"kind"` // position or pickorder
	ID       int    `json:"id"`
	State    string `json:"state"` // AVAILABLE, SENT, RECEIVED, BUSY, ...
	Champion int    `json:"champion"`
	Role     string `json:"role"`
}

var lanePositions = map[string]bool{"TOP": true, "JUNGLE": true, "MIDDLE": true, "BOTTOM": true, "UTILITY": true, "FILL": true, "UNSELECTED": true}

func (p *Phone) lobbyState(c *Client) *LobbyState {
	var l struct {
		GameConfig struct {
			ShowPositionSelector bool `json:"showPositionSelector"`
		} `json:"gameConfig"`
		LocalMember struct {
			First    string `json:"firstPositionPreference"`
			Second   string `json:"secondPositionPreference"`
			IsLeader bool   `json:"isLeader"`
		} `json:"localMember"`
		CanStartActivity bool `json:"canStartActivity"`
	}
	if c.get("/lol-lobby/v2/lobby", &l) != nil {
		return nil
	}
	st := &LobbyState{First: l.LocalMember.First, Second: l.LocalMember.Second, CanPosition: l.GameConfig.ShowPositionSelector,
		CanSearch: l.LocalMember.IsLeader}
	var s struct {
		SearchState string  `json:"searchState"`
		TimeInQueue float64 `json:"timeInQueue"`
		Estimated   float64 `json:"estimatedQueueTime"`
	}
	if c.get("/lol-lobby/v2/lobby/matchmaking/search-state", &s) == nil && s.SearchState == "Searching" {
		st.Searching, st.TimeInQueue, st.Estimated = true, s.TimeInQueue, s.Estimated
	}
	return st
}

// swaps lists the lane and pick order swaps the client offers now, with the teammate each is with.
func (p *Phone) swaps(c *Client, s fullSession) []Swap {
	byCell := map[int][2]string{}
	for _, m := range s.MyTeam {
		pos := map[string]string{"top": "top", "jungle": "jungle", "middle": "mid", "bottom": "bot", "utility": "support"}[strings.ToLower(m.AssignedPosition)]
		champ := m.ChampionID
		if champ == 0 {
			champ = m.PickIntent
		}
		byCell[m.CellID] = [2]string{strconv.Itoa(champ), pos}
	}
	var out []Swap
	for _, k := range []struct{ kind, path string }{{"position", "/lol-champ-select/v1/session/position-swaps"}, {"pickorder", "/lol-champ-select/v1/session/pick-order-swaps"}} {
		var list []struct {
			ID     int    `json:"id"`
			CellID int    `json:"cellId"`
			State  string `json:"state"`
		}
		if c.get(k.path, &list) != nil {
			continue
		}
		for _, x := range list {
			if x.State == "INVALID" || x.CellID == s.LocalPlayerCellID {
				continue
			}
			who := byCell[x.CellID]
			champ, _ := strconv.Atoi(who[0])
			out = append(out, Swap{Kind: k.kind, ID: x.ID, State: x.State, Champion: champ, Role: who[1]})
		}
	}
	return out
}

// lobbyAct does what the phone asked in the lobby or champ select.
func (p *Phone) lobbyAct(r *http.Request, sub string) (string, error) {
	c := p.Client()
	if c == nil {
		return "", errNoClient
	}
	q := r.URL.Query()
	switch sub {
	case "lanes":
		first, second := strings.ToUpper(q.Get("first")), strings.ToUpper(q.Get("second"))
		if !lanePositions[first] || !lanePositions[second] || (first == second && first != "FILL") {
			return "", errors.New("choose two different lanes")
		}
		if err := c.send("PUT", "/lol-lobby/v2/lobby/members/localMember/position-preferences",
			map[string]string{"firstPreference": first, "secondPreference": second}); err != nil {
			return "", errors.New("the client didn't take those lanes")
		}
		return "Lanes set.", nil
	case "search":
		if err := c.send("POST", "/lol-lobby/v2/lobby/matchmaking/search", nil); err != nil {
			return "", errors.New("the queue didn't start: only the lobby leader can start it, and everyone needs lanes")
		}
		return "Finding a match…", nil
	case "cancel-search":
		if err := c.send("DELETE", "/lol-lobby/v2/lobby/matchmaking/search", nil); err != nil {
			return "", errors.New("the queue didn't stop")
		}
		return "Stopped looking for a match.", nil
	case "swap":
		kind, do := q.Get("kind"), q.Get("do")
		id, _ := strconv.Atoi(q.Get("id"))
		base := map[string]string{"position": "/lol-champ-select/v1/session/position-swaps/", "pickorder": "/lol-champ-select/v1/session/pick-order-swaps/"}[kind]
		if base == "" || id <= 0 || (do != "request" && do != "accept" && do != "decline" && do != "cancel") {
			return "", errors.New("unknown swap")
		}
		if err := c.send("POST", base+strconv.Itoa(id)+"/"+do, nil); err != nil {
			return "", errors.New("the client didn't take that swap")
		}
		return map[string]string{"request": "Asked. Waiting for their answer…", "accept": "Swapped.", "decline": "Declined.", "cancel": "Cancelled."}[do], nil
	case "skin":
		id, _ := strconv.Atoi(q.Get("id"))
		if id <= 0 {
			return "", errors.New("choose a skin")
		}
		if err := c.send("PATCH", "/lol-champ-select/v1/session/my-selection", map[string]int{"selectedSkinId": id}); err != nil {
			return "", errors.New("the client didn't take that skin")
		}
		return "Skin set.", nil
	}
	return "", errors.New("unknown action")
}

// Skin is one skin (or chroma) you own for the champion you chose.
type Skin struct {
	ID     int    `json:"id"`
	Name   string `json:"name"`
	Chroma bool   `json:"chroma,omitempty"`
}

func (p *Phone) skins(c *Client) ([]Skin, int) {
	var list []struct {
		ID         int    `json:"id"`
		Name       string `json:"name"`
		Unlocked   bool   `json:"unlocked"`
		Disabled   bool   `json:"disabled"`
		ChildSkins []struct {
			ID       int    `json:"id"`
			Name     string `json:"name"`
			Unlocked bool   `json:"unlocked"`
			Disabled bool   `json:"disabled"`
		} `json:"childSkins"`
	}
	_ = c.get("/lol-champ-select/v1/skin-carousel-skins", &list)
	out := []Skin{}
	for _, s := range list {
		if s.Unlocked && !s.Disabled {
			out = append(out, Skin{ID: s.ID, Name: s.Name})
		}
		for _, ch := range s.ChildSkins {
			if ch.Unlocked && !ch.Disabled {
				out = append(out, Skin{ID: ch.ID, Name: ch.Name, Chroma: true})
			}
		}
	}
	var sel struct {
		SelectedSkinID int `json:"selectedSkinId"`
	}
	_ = c.get("/lol-champ-select/v1/session/my-selection", &sel)
	return out, sel.SelectedSkinID
}

func encodeReply(w http.ResponseWriter, msg string, err error) {
	w.Header().Set("Content-Type", "application/json")
	if err != nil {
		w.WriteHeader(http.StatusConflict)
		json.NewEncoder(w).Encode(map[string]string{"error": err.Error()})
		return
	}
	json.NewEncoder(w).Encode(map[string]string{"ok": msg})
}
