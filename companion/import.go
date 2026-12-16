package main

// Import: when you lock in, put a rune page, an item set and summoner spells for this draft into the
// League client. The plan comes from the open site tab (the site's own build logic for your team and
// theirs); with no tab open it comes from the site's high-rank data. Pages and sets it makes are
// named "LBL: ..." and replaced each time, so it never touches your own.

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"sort"
	"strconv"
	"strings"
	"time"
)

const lblPrefix = "LBL: "

var roleName = map[string]string{"top": "Top", "jungle": "Jungle", "mid": "Mid", "bot": "Bot", "support": "Support"}

// Spell ids: Flash 4, Teleport 12, Smite 11, Ignite 14, Heal 7, Exhaust 3. The second spell for
// each position is the site's (Flash plus Teleport top, Smite jungle, Ignite mid, Heal bot, Ignite support).
// Used only until the site's high-rank data has spells for that champion (bot: Barrier, as ADCs take now).
var positionSpell = map[string]int{"top": 12, "jungle": 11, "mid": 14, "bot": 21, "support": 14}

const flash = 4

// SpellsFor picks the spells: the pair high-rank players take with this champion (meta), else the
// usual pair for the position. Flash stays on the key you already use for it.
func SpellsFor(role string, current [2]int, meta ...int) ([2]int, bool) {
	if len(meta) == 2 && meta[0] > 0 && meta[1] > 0 && meta[0] != meta[1] {
		a, b := meta[0], meta[1]
		if b == flash {
			a, b = b, a
		}
		if a == flash && current[1] == flash {
			return [2]int{b, flash}, true
		}
		if a == flash {
			return [2]int{flash, b}, true
		}
		if current[1] == a || current[0] == b {
			return [2]int{b, a}, true
		}
		return [2]int{a, b}, true
	}
	other, ok := positionSpell[role]
	if !ok {
		return current, false
	}
	if current[1] == flash {
		return [2]int{other, flash}, true
	}
	return [2]int{flash, other}, true
}

type ImportResult struct {
	Runes, Items, Spells bool
	Notes                []string
}

func (r ImportResult) Summary() string {
	var got []string
	if r.Runes {
		got = append(got, "runes")
	}
	if r.Items {
		got = append(got, "item set")
	}
	if r.Spells {
		got = append(got, "spells")
	}
	s := "Imported " + strings.Join(got, ", ")
	if len(got) == 0 {
		s = "Nothing imported"
	}
	if len(r.Notes) > 0 {
		s += " (" + strings.Join(r.Notes, "; ") + ")"
	}
	return s
}

// Import puts the plan into the client. spells is false when the player turned spell import off.
func Import(c *Client, p SitePlan, cs ChampSelect, spells bool) ImportResult {
	var res ImportResult
	label := p.Name
	if rn := roleName[p.Role]; rn != "" {
		label += " " + rn
	}
	if p.Runes != nil && len(p.Runes.Perks) == 9 {
		if err := importRunes(c, label, p.Runes.Primary, p.Runes.Sub, p.Runes.Perks); err != nil {
			res.Notes = append(res.Notes, err.Error())
		} else {
			res.Runes = true
		}
	} else {
		res.Notes = append(res.Notes, "no rune page for this champion yet")
	}
	if len(p.Items) > 0 {
		if err := importItems(c, label, p); err != nil {
			res.Notes = append(res.Notes, "item set: "+err.Error())
		} else {
			res.Items = true
		}
	}
	if spells {
		if want, ok := SpellsFor(cs.Role, cs.Spells, p.Spells...); ok && want != cs.Spells {
			if err := c.send("PATCH", "/lol-champ-select/v1/session/my-selection", map[string]int{"spell1Id": want[0], "spell2Id": want[1]}); err == nil {
				res.Spells = true
			}
		}
	}
	return res
}

func importRunes(c *Client, label string, primary, sub int, perks []int) error {
	var pages []struct {
		ID          int64  `json:"id"`
		Name        string `json:"name"`
		IsDeletable bool   `json:"isDeletable"`
	}
	if err := c.get("/lol-perks/v1/pages", &pages); err != nil {
		return errors.New("rune pages could not be read")
	}
	for _, pg := range pages {
		if strings.HasPrefix(pg.Name, lblPrefix) && pg.IsDeletable {
			_ = c.send("DELETE", "/lol-perks/v1/pages/"+strconv.FormatInt(pg.ID, 10), nil)
		}
	}
	page := map[string]any{"name": lblPrefix + label, "primaryStyleId": primary, "subStyleId": sub, "selectedPerkIds": perks, "current": true}
	if err := c.send("POST", "/lol-perks/v1/pages", page); err != nil {
		return errors.New("no free rune page: delete one of yours in the client and it works next time")
	}
	return nil
}

func importItems(c *Client, label string, p SitePlan) error {
	var me struct {
		SummonerID int64 `json:"summonerId"`
	}
	if err := c.get("/lol-summoner/v1/current-summoner", &me); err != nil || me.SummonerID == 0 {
		return errors.New("account not ready")
	}
	path := fmt.Sprintf("/lol-item-sets/v1/item-sets/%d/sets", me.SummonerID)
	var all map[string]json.RawMessage
	if err := c.get(path, &all); err != nil {
		return errors.New("could not be read")
	}
	var sets []map[string]any
	_ = json.Unmarshal(all["itemSets"], &sets)
	kept := sets[:0]
	for _, s := range sets {
		if t, _ := s["title"].(string); !strings.HasPrefix(t, lblPrefix) {
			kept = append(kept, s)
		}
	}
	items := func(ids []int) []map[string]any {
		out := []map[string]any{}
		for _, id := range ids {
			out = append(out, map[string]any{"id": strconv.Itoa(id), "count": 1})
		}
		return out
	}
	first := "League Build Lab: for this game, in order"
	if !p.BasedOnEnemies {
		first = "League Build Lab: high-rank build"
	}
	set := map[string]any{
		"title": lblPrefix + label, "type": "custom", "map": "any", "mode": "any", "sortrank": 0, "startedFrom": "blank",
		"uid": fmt.Sprintf("lbl-%d", time.Now().UnixNano()), "associatedChampions": []int{p.Champion}, "associatedMaps": []int{11},
		"preferredItemSlots": []any{},
		"blocks": []map[string]any{
			{"type": first, "items": items(p.Items)},
			{"type": "Potions and wards", "items": items([]int{2003, 2055, 3340, 3364})},
		},
	}
	kept = append([]map[string]any{set}, kept...)
	all["itemSets"], _ = json.Marshal(kept)
	return c.send("PUT", path, all)
}

// ---- With no site tab open: the plan from the site's high-rank data files. ----

type metaFile struct {
	Builds map[string]map[string]struct {
		Games  int          `json:"games"`
		Items  [][2]float64 `json:"items"`
		Boots  [][2]float64 `json:"boots"`
		Runes  [][]any      `json:"runes"`
		Spells [][]any      `json:"spells"`
	} `json:"builds"`
}

// jsData pulls the JSON object out of a generated data file: (function(root){const X={...};root...
func jsData(src, marker string) ([]byte, error) {
	i := strings.Index(src, marker)
	if i < 0 {
		return nil, errors.New("data file changed")
	}
	start := i + len(marker)
	j := strings.Index(src[start:], ";root.")
	if j < 0 {
		return nil, errors.New("data file changed")
	}
	return []byte(src[start : start+j]), nil
}

func fetchText(u string) (string, error) {
	hc := &http.Client{Timeout: 20 * time.Second}
	r, err := hc.Get(u)
	if err != nil {
		return "", err
	}
	defer r.Body.Close()
	if r.StatusCode != 200 {
		return "", errors.New(r.Status)
	}
	b, err := io.ReadAll(io.LimitReader(r.Body, 16<<20))
	return string(b), err
}

// MetaPlan builds a plan from the site's meta_builds.js and champion_keys.js text.
func MetaPlan(metaJS, keysJS string, champion int, role string) (SitePlan, bool) {
	kb, err := jsData(keysJS, "const KEYS=")
	if err != nil {
		return SitePlan{}, false
	}
	var keys map[string]string
	if json.Unmarshal(kb, &keys) != nil {
		return SitePlan{}, false
	}
	ddID := keys[strconv.Itoa(champion)]
	mb, err := jsData(metaJS, "const META=")
	if err != nil || ddID == "" {
		return SitePlan{}, false
	}
	var m metaFile
	if json.Unmarshal(mb, &m) != nil {
		return SitePlan{}, false
	}
	var rows map[string]struct {
		Games  int          `json:"games"`
		Items  [][2]float64 `json:"items"`
		Boots  [][2]float64 `json:"boots"`
		Runes  [][]any      `json:"runes"`
		Spells [][]any      `json:"spells"`
	}
	for k, v := range m.Builds {
		if strings.EqualFold(k, ddID) {
			rows = v
		}
	}
	row, ok := rows[role]
	if !ok || len(row.Items) == 0 {
		best := ""
		for r, v := range rows {
			if len(v.Items) > 0 && (best == "" || v.Games > rows[best].Games) {
				best = r
			}
		}
		if best == "" {
			return SitePlan{}, false
		}
		row, role = rows[best], best
	}
	p := SitePlan{Champion: champion, Name: ddID, Role: role}
	items := row.Items
	sort.SliceStable(items, func(i, j int) bool { return items[i][1] > items[j][1] })
	for i, it := range items {
		if i == 1 && len(row.Boots) > 0 {
			p.Items = append(p.Items, int(row.Boots[0][0]))
		}
		if len(p.Items) >= 6 {
			break
		}
		p.Items = append(p.Items, int(it[0]))
	}
	if len(row.Runes) > 0 {
		if sig, ok := row.Runes[0][0].(string); ok {
			p.Runes = parseRuneSig(sig)
		}
	}
	if len(row.Spells) > 0 {
		if pair, ok := row.Spells[0][0].(string); ok {
			p.Spells = parseSpellPair(pair)
		}
	}
	return p, len(p.Items) > 0
}

// parseRuneSig reads "8000:8010,9111,9104,8299|8400:8444,8451|5008,5008,5011".
func parseRuneSig(sig string) *struct {
	Primary int   `json:"primary"`
	Sub     int   `json:"sub"`
	Perks   []int `json:"perks"`
} {
	parts := strings.Split(sig, "|")
	if len(parts) != 3 {
		return nil
	}
	pStyle, pPerks, ok1 := strings.Cut(parts[0], ":")
	sStyle, sPerks, ok2 := strings.Cut(parts[1], ":")
	if !ok1 || !ok2 {
		return nil
	}
	var perks []int
	for _, x := range strings.Split(pPerks+","+sPerks+","+parts[2], ",") {
		n, err := strconv.Atoi(x)
		if err != nil {
			return nil
		}
		perks = append(perks, n)
	}
	a, _ := strconv.Atoi(pStyle)
	b, _ := strconv.Atoi(sStyle)
	if len(perks) != 9 || a == 0 || b == 0 {
		return nil
	}
	return &struct {
		Primary int   `json:"primary"`
		Sub     int   `json:"sub"`
		Perks   []int `json:"perks"`
	}{a, b, perks}
}

// parseSpellPair reads "4,21".
func parseSpellPair(s string) []int {
	a, b, ok := strings.Cut(s, ",")
	x, e1 := strconv.Atoi(a)
	y, e2 := strconv.Atoi(b)
	if !ok || e1 != nil || e2 != nil || x <= 0 || y <= 0 || x == y {
		return nil
	}
	return []int{x, y}
}
