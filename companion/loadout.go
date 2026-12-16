package main

// Loadout: change your runes, summoner spells and item set from the phone during champ select.
// Everything here is a button the player presses, and it only uses what the League client itself
// offers (the same rune pages, spells and item sets you could set by hand in the client).

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strconv"
	"strings"
)

// RunePage is one rune page: a suggestion, or one of your own pages in the client.
type RunePage struct {
	ID       int64  `json:"id,omitempty"` // your own page in the client
	Name     string `json:"name"`
	Primary  int    `json:"primary"`
	Sub      int    `json:"sub"`
	Perks    []int  `json:"perks"`
	Current  bool   `json:"current,omitempty"`
	Editable bool   `json:"editable,omitempty"`
	Note     string `json:"note,omitempty"` // why it is suggested
}

func (p RunePage) sig() string {
	return fmt.Sprint(p.Primary, p.Sub, p.Perks)
}

// Loadout is what the phone shows in the "Runes and spells" part.
type Loadout struct {
	Champion  int        `json:"champion"`
	Role      string     `json:"role"`
	Mode      string     `json:"mode"` // CLASSIC, ARAM, ...
	Spells    [2]int     `json:"spells"`
	Suggested []RunePage `json:"suggested"`
	Pages     []RunePage `json:"pages"`
	Skins     []Skin     `json:"skins"`
	Skin      int        `json:"skin"`
}

// The summoner spells the phone offers. The client says no to a spell this mode doesn't allow.
var spellChoices = map[int]bool{1: true, 3: true, 4: true, 6: true, 7: true, 11: true, 12: true, 13: true, 14: true, 21: true, 32: true}

func champSelectNow(c *Client) (ChampSelect, error) {
	var raw json.RawMessage
	if err := c.get("/lol-champ-select/v1/session", &raw); err != nil {
		return ChampSelect{}, errors.New("this works in champ select")
	}
	var s fullSession
	_ = json.Unmarshal(raw, &s)
	cs := s.view()
	turn, mine, _ := s.myTurn(raw)
	if cs.Mine == 0 {
		cs.Mine = mine // your pick action's champion (hovered or locked)
	}
	if cs.Mine == 0 && turn != nil && turn.Type == "pick" {
		cs.Mine = turn.Champion
	}
	if cs.Mine == 0 {
		cs.Mine = cs.Hover
	}
	return cs, nil
}

func (p *Phone) loadout() (Loadout, error) {
	c := p.Client()
	if c == nil {
		return Loadout{}, errNoClient
	}
	cs, err := champSelectNow(c)
	if err != nil {
		return Loadout{}, err
	}
	lo := Loadout{Champion: cs.Mine, Role: cs.Role, Spells: cs.Spells, Suggested: []RunePage{}, Pages: []RunePage{}}
	var gf struct {
		GameData struct {
			Queue struct {
				GameMode string `json:"gameMode"`
			} `json:"queue"`
		} `json:"gameData"`
	}
	if c.get("/lol-gameflow/v1/session", &gf) == nil {
		lo.Mode = gf.GameData.Queue.GameMode
	}
	var pages []struct {
		ID         int64  `json:"id"`
		Name       string `json:"name"`
		Primary    int    `json:"primaryStyleId"`
		Sub        int    `json:"subStyleId"`
		Perks      []int  `json:"selectedPerkIds"`
		Current    bool   `json:"current"`
		IsEditable bool   `json:"isEditable"`
		IsValid    *bool  `json:"isValid"`
	}
	_ = c.get("/lol-perks/v1/pages", &pages)
	for _, pg := range pages {
		if len(pg.Perks) != 9 || (pg.IsValid != nil && !*pg.IsValid) {
			continue
		}
		lo.Pages = append(lo.Pages, RunePage{ID: pg.ID, Name: pg.Name, Primary: pg.Primary, Sub: pg.Sub, Perks: pg.Perks, Current: pg.Current, Editable: pg.IsEditable})
	}
	if cs.Mine > 0 {
		lo.Skins, lo.Skin = p.skins(c)
	}
	if cs.Mine > 0 && p.Suggest != nil {
		seen := map[string]bool{}
		for _, s := range p.Suggest(cs) {
			if len(s.Perks) == 9 && !seen[s.sig()] {
				seen[s.sig()] = true
				lo.Suggested = append(lo.Suggested, s)
			}
		}
	}
	return lo, nil
}

// setRunes makes one of your pages the current one, or puts a new page (a suggestion, or one you
// changed on the phone) into the client as "LBL: ...", replacing the app's earlier page.
func (p *Phone) setRunes(body []byte) (string, error) {
	c := p.Client()
	if c == nil {
		return "", errNoClient
	}
	var want RunePage
	if json.Unmarshal(body, &want) != nil {
		return "", errors.New("that rune page couldn't be read")
	}
	if want.ID != 0 {
		if err := c.send("PUT", "/lol-perks/v1/currentpage", want.ID); err != nil {
			return "", errors.New("the client didn't switch pages")
		}
		return "Rune page switched.", nil
	}
	if len(want.Perks) != 9 || want.Primary == 0 || want.Sub == 0 || want.Primary == want.Sub {
		return "", errors.New("pick every rune first: a keystone, three more, two from the second tree and three shards")
	}
	cs, err := champSelectNow(c)
	if err != nil {
		return "", err
	}
	label := strings.TrimSpace(want.Name)
	if label == "" || len(label) > 40 {
		label = "Champion " + strconv.Itoa(cs.Mine)
	}
	if err := importRunes(c, label, want.Primary, want.Sub, want.Perks); err != nil {
		return "", err
	}
	return "Runes set in the client.", nil
}

// setSpells puts two summoner spells on D and F.
func (p *Phone) setSpells(d, f int) (string, error) {
	c := p.Client()
	if c == nil {
		return "", errNoClient
	}
	if !spellChoices[d] || !spellChoices[f] || d == f {
		return "", errors.New("choose two different spells")
	}
	if _, err := champSelectNow(c); err != nil {
		return "", err
	}
	if err := c.send("PATCH", "/lol-champ-select/v1/session/my-selection", map[string]int{"spell1Id": d, "spell2Id": f}); err != nil {
		return "", errors.New("the client said no to those spells in this mode")
	}
	return "Spells set.", nil
}

func (p *Phone) serveLoadout(w http.ResponseWriter, r *http.Request, sub string) {
	w.Header().Set("Content-Type", "application/json")
	reply := func(msg string, err error) {
		if err != nil {
			w.WriteHeader(http.StatusConflict)
			json.NewEncoder(w).Encode(map[string]string{"error": err.Error()})
			return
		}
		json.NewEncoder(w).Encode(map[string]string{"ok": msg})
	}
	switch sub {
	case "loadout":
		lo, err := p.loadout()
		if err != nil {
			reply("", err)
			return
		}
		json.NewEncoder(w).Encode(lo)
	case "runes":
		b, _ := io.ReadAll(io.LimitReader(r.Body, 4096))
		reply(p.setRunes(b))
	case "spells":
		d, _ := strconv.Atoi(r.URL.Query().Get("d"))
		f, _ := strconv.Atoi(r.URL.Query().Get("f"))
		reply(p.setSpells(d, f))
	case "items":
		if p.Items == nil {
			reply("", errors.New("not available"))
			return
		}
		c := p.Client()
		if c == nil {
			reply("", errNoClient)
			return
		}
		cs, err := champSelectNow(c)
		if err == nil && cs.Mine == 0 {
			err = errors.New("choose a champion first")
		}
		if err != nil {
			reply("", err)
			return
		}
		reply(p.Items(cs))
	}
}

// MetaRunes lists the rune pages high-rank players used most on this champion in this position.
func MetaRunes(metaJS, keysJS string, champion int, role string) []RunePage {
	kb, err := jsData(keysJS, "const KEYS=")
	if err != nil {
		return nil
	}
	var keys map[string]string
	if json.Unmarshal(kb, &keys) != nil {
		return nil
	}
	ddID := keys[strconv.Itoa(champion)]
	mb, err := jsData(metaJS, "const META=")
	if err != nil || ddID == "" {
		return nil
	}
	var m struct {
		Builds map[string]map[string]struct {
			Games int     `json:"games"`
			Runes [][]any `json:"runes"`
		} `json:"builds"`
	}
	if json.Unmarshal(mb, &m) != nil {
		return nil
	}
	var out []RunePage
	add := func(r string, rows [][]any) {
		for _, row := range rows {
			if len(out) >= 4 || len(row) < 2 {
				return
			}
			sig, _ := row[0].(string)
			pct, _ := row[1].(float64)
			rp := parseRuneSig(sig)
			if rp == nil {
				continue
			}
			note := fmt.Sprintf("High-rank %s, %.0f%% of games", roleName[r], pct)
			out = append(out, RunePage{Name: ddID + " " + roleName[r], Primary: rp.Primary, Sub: rp.Sub, Perks: rp.Perks, Note: note})
		}
	}
	for k, rows := range m.Builds {
		if !strings.EqualFold(k, ddID) {
			continue
		}
		if r, ok := rows[role]; ok {
			add(role, r.Runes)
		}
		for r, v := range rows { // other positions, if this one has few games
			if r != role && v.Games >= 5 {
				add(r, v.Runes)
			}
		}
	}
	return out
}
