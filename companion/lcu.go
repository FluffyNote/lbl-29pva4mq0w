package main

// Talks to the League client that is running on this PC (the "LCU" API). The client writes a
// lockfile with a port and a password while it is open; nothing here needs a Riot API key, and
// nothing leaves the PC except the browser link the player chooses to open.

import (
	"bytes"
	"crypto/tls"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"strconv"
	"strings"
	"time"
)

// Lock is what the League client's lockfile holds: name:pid:port:password:protocol.
type Lock struct {
	Port     int
	Password string
	Protocol string
}

func ParseLockfile(text string) (Lock, error) {
	parts := strings.Split(strings.TrimSpace(text), ":")
	if len(parts) != 5 {
		return Lock{}, errors.New("lockfile: expected 5 parts")
	}
	port, err := strconv.Atoi(parts[2])
	if err != nil || port <= 0 || port > 65535 {
		return Lock{}, errors.New("lockfile: bad port")
	}
	if parts[3] == "" {
		return Lock{}, errors.New("lockfile: no password")
	}
	return Lock{Port: port, Password: parts[3], Protocol: parts[4]}, nil
}

func ReadLockfile(path string) (Lock, error) {
	b, err := os.ReadFile(path)
	if err != nil {
		return Lock{}, err
	}
	return ParseLockfile(string(b))
}

// ParseCommandLine pulls the port and password out of LeagueClientUx.exe's command line,
// for when the lockfile cannot be read.
func ParseCommandLine(cmd string) (Lock, bool) {
	var l Lock
	for _, f := range strings.Fields(strings.ReplaceAll(cmd, `"`, " ")) {
		if v, ok := strings.CutPrefix(f, "--app-port="); ok {
			l.Port, _ = strconv.Atoi(v)
		}
		if v, ok := strings.CutPrefix(f, "--remoting-auth-token="); ok {
			l.Password = v
		}
	}
	l.Protocol = "https"
	return l, l.Port > 0 && l.Password != ""
}

// Client calls the local League client. Its certificate is self-signed by Riot and only ever
// served on 127.0.0.1, so it is not checked; the request never goes off this PC.
type Client struct {
	base string
	pass string
	http *http.Client
}

func NewClient(l Lock) *Client {
	return newClientURL(fmt.Sprintf("https://127.0.0.1:%d", l.Port), l.Password)
}

func newClientURL(base, pass string) *Client {
	tr := &http.Transport{TLSClientConfig: &tls.Config{InsecureSkipVerify: true}, Proxy: nil}
	return &Client{base: base, pass: pass, http: &http.Client{Transport: tr, Timeout: 4 * time.Second}}
}

var errNotReady = errors.New("league client is still starting")

func (c *Client) get(path string, out any) error { return c.do("GET", path, nil, out) }

// send makes a change in the client (accept, hover, lock in). body may be nil.
func (c *Client) send(method, path string, body any) error { return c.do(method, path, body, nil) }

func (c *Client) do(method, path string, body any, out any) error {
	var rd io.Reader
	if body != nil {
		b, _ := json.Marshal(body)
		rd = bytes.NewReader(b)
	}
	req, _ := http.NewRequest(method, c.base+path, rd)
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	req.SetBasicAuth("riot", c.pass)
	req.Header.Set("Accept", "application/json")
	resp, err := c.http.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode == 404 || resp.StatusCode == 503 {
		return errNotReady
	}
	if resp.StatusCode < 200 || resp.StatusCode > 299 {
		return fmt.Errorf("%s: HTTP %d", path, resp.StatusCode)
	}
	if out == nil {
		return nil
	}
	return json.NewDecoder(resp.Body).Decode(out)
}

// Account is the player signed in to the League client.
type Account struct {
	GameName string
	TagLine  string
	PUUID    string
	Region   string // the site's region code, such as euw1, or "" when unknown
}

func (a Account) RiotID() string { return a.GameName + "#" + a.TagLine }

func (c *Client) Account() (Account, error) {
	var s struct {
		GameName string `json:"gameName"`
		TagLine  string `json:"tagLine"`
		PUUID    string `json:"puuid"`
	}
	if err := c.get("/lol-summoner/v1/current-summoner", &s); err != nil {
		return Account{}, err
	}
	if s.GameName == "" || s.TagLine == "" {
		return Account{}, errNotReady
	}
	a := Account{GameName: s.GameName, TagLine: s.TagLine, PUUID: s.PUUID}
	var platform string
	if c.get("/lol-platform-config/v1/namespaces/LoginDataPacket/platformId", &platform) == nil {
		a.Region = SiteRegion(platform)
	}
	if a.Region == "" {
		var rl struct {
			Region string `json:"region"`
		}
		if c.get("/riotclient/region-locale", &rl) == nil {
			a.Region = SiteRegion(rl.Region)
		}
	}
	return a, nil
}

// Phase is the client's game flow: None, Lobby, Matchmaking, ReadyCheck, ChampSelect,
// GameStart, InProgress, WaitingForStats, PreEndOfGame, EndOfGame, ...
func (c *Client) Phase() (string, error) {
	var p string
	err := c.get("/lol-gameflow/v1/gameflow-phase", &p)
	return p, err
}

// GameID is the current game's id (0 when there is none), so each game opens the site only once.
func (c *Client) GameID() int64 {
	var s struct {
		GameData struct {
			GameID int64 `json:"gameId"`
		} `json:"gameData"`
	}
	if c.get("/lol-gameflow/v1/session", &s) != nil {
		return 0
	}
	return s.GameData.GameID
}

// SiteRegion turns what the client reports (EUW1, EUW, NA1, LA1, OC1, SG2 ...) into the site's region codes.
func SiteRegion(s string) string {
	s = strings.ToUpper(strings.TrimSpace(s))
	m := map[string]string{
		"EUW1": "euw1", "EUW": "euw1", "EUN1": "eun1", "EUNE": "eun1", "TR1": "tr1", "TR": "tr1",
		"NA1": "na1", "NA": "na1", "KR": "kr", "KR1": "kr", "BR1": "br1", "BR": "br1",
		"LA1": "la1", "LAN": "la1", "LA2": "la2", "LAS": "la2", "OC1": "oc1", "OCE": "oc1",
		"JP1": "jp1", "JP": "jp1", "RU": "ru", "RU1": "ru", "ME1": "me1", "ME": "me1",
		"SG2": "sg2", "SEA": "sg2", "TW2": "tw2", "TW": "tw2", "VN2": "vn2", "VN": "vn2",
	}
	return m[s]
}

// SiteURL builds the link that opens the site with the Riot ID already filled in.
// open is "game" (Find my game) or "games" (My games). lanes (optional) is your team's
// positions from champ select, "bot:18,mid:103", so the site places your team exactly.
func SiteURL(site string, a Account, open string, lanes ...string) string {
	// Fixed order so links read the same every time: me, region, open.
	parts := []string{"me=" + url.QueryEscape(a.RiotID())}
	if a.Region != "" {
		parts = append(parts, "region="+a.Region)
	}
	parts = append(parts, "open="+open)
	if len(lanes) > 0 && lanes[0] != "" {
		parts = append(parts, "you="+lanes[0])
	}
	return strings.TrimRight(site, "/#") + "/#" + strings.Join(parts, "&")
}

// RegionLabel is the short name the site shows for a region code (euw1 -> EUW).
func RegionLabel(code string) string {
	return map[string]string{"euw1": "EUW", "eun1": "EUNE", "tr1": "TR", "na1": "NA", "kr": "KR", "br1": "BR", "la1": "LAN", "la2": "LAS",
		"oc1": "OCE", "jp1": "JP", "ru": "RU", "me1": "ME", "sg2": "SEA", "tw2": "TW", "vn2": "VN"}[code]
}

// ChampSelect is what the client shows during champ select.
type ChampSelect struct {
	ID        int64    // changes each champ select (the game id, or a timer-based stand-in)
	Role      string   // the site's position (top, jungle, mid, bot, support), or "" in blind pick
	Allies    []int    // teammates' champions, locked or hovered (Riot champion ids), not yours
	AllyRoles []string // each teammate's position (same order as Allies), "" when unknown
	Enemies   []int    // enemy champions shown so far
	MyTurn    bool     // your pick is in progress right now
	Picked    bool     // you have locked in
	Mine      int      // your champion (Riot id), once chosen
	Hover     int      // the champion you are hovering (before lock-in)
	HasPick   bool     // there is a pick action for you (false in ARAM and similar modes)
	Spells    [2]int   // your summoner spells (D, F)
}

type csSession struct {
	GameID            int64 `json:"gameId"`
	LocalPlayerCellID int   `json:"localPlayerCellId"`
	MyTeam            []struct {
		CellID           int    `json:"cellId"`
		ChampionID       int    `json:"championId"`
		PickIntent       int    `json:"championPickIntent"`
		Spell1ID         int    `json:"spell1Id"`
		Spell2ID         int    `json:"spell2Id"`
		AssignedPosition string `json:"assignedPosition"`
	} `json:"myTeam"`
	TheirTeam []struct {
		ChampionID int `json:"championId"`
	} `json:"theirTeam"`
	Actions [][]struct {
		ActorCellID  int    `json:"actorCellId"`
		Type         string `json:"type"`
		IsInProgress bool   `json:"isInProgress"`
		Completed    bool   `json:"completed"`
	} `json:"actions"`
}

func (c *Client) ChampSelect() (ChampSelect, error) {
	var s csSession
	if err := c.get("/lol-champ-select/v1/session", &s); err != nil {
		return ChampSelect{}, err
	}
	return s.view(), nil
}

func (s csSession) view() ChampSelect {
	cs := ChampSelect{ID: s.GameID}
	for _, m := range s.MyTeam {
		if m.CellID == s.LocalPlayerCellID {
			cs.Role = map[string]string{"top": "top", "jungle": "jungle", "middle": "mid", "bottom": "bot", "utility": "support"}[strings.ToLower(m.AssignedPosition)]
			cs.Mine, cs.Hover, cs.Spells = m.ChampionID, m.PickIntent, [2]int{m.Spell1ID, m.Spell2ID}
			continue
		}
		pos := map[string]string{"top": "top", "jungle": "jungle", "middle": "mid", "bottom": "bot", "utility": "support"}[strings.ToLower(m.AssignedPosition)]
		if m.ChampionID > 0 {
			cs.Allies, cs.AllyRoles = append(cs.Allies, m.ChampionID), append(cs.AllyRoles, pos)
		} else if m.PickIntent > 0 { // a premade's hover counts too, so picks fit the team you're building
			cs.Allies, cs.AllyRoles = append(cs.Allies, m.PickIntent), append(cs.AllyRoles, pos)
		}
	}
	for _, t := range s.TheirTeam {
		if t.ChampionID > 0 {
			cs.Enemies = append(cs.Enemies, t.ChampionID)
		}
	}
	for _, group := range s.Actions {
		for _, a := range group {
			if a.ActorCellID != s.LocalPlayerCellID || a.Type != "pick" {
				continue
			}
			cs.HasPick = true
			if a.IsInProgress && !a.Completed {
				cs.MyTurn = true
			}
			if a.Completed {
				cs.Picked = true
			}
		}
	}
	return cs
}

// PickURL opens the site's Full draft with your position, teammates and the enemies so far.
func PickURL(site string, cs ChampSelect) string {
	join := func(ids []int) string {
		out := make([]string, len(ids))
		for i, id := range ids {
			out[i] = strconv.Itoa(id)
		}
		return strings.Join(out, ",")
	}
	parts := []string{"pick=1"}
	if cs.Role != "" {
		parts = append(parts, "role="+cs.Role)
	}
	if len(cs.Allies) > 0 {
		parts = append(parts, "allies="+join(cs.Allies))
	}
	if len(cs.Enemies) > 0 {
		parts = append(parts, "enemies="+join(cs.Enemies))
	}
	return strings.TrimRight(site, "/#") + "/#" + strings.Join(parts, "&")
}

// Ready says whether your champion is final, so its runes and items can go in.
func (cs ChampSelect) Ready() bool { return cs.Mine > 0 && (cs.Picked || !cs.HasPick) }

// Chosen is your champion, locked or hovered (0 if none yet).
func (cs ChampSelect) Chosen() int {
	if cs.Mine > 0 {
		return cs.Mine
	}
	return cs.Hover
}

// Sig is what the site shows for this draft; when it changes, the site is updated.
func (cs ChampSelect) Sig(kind string) string {
	return fmt.Sprint(kind, cs.Role, cs.Allies, cs.AllyRoles, cs.Enemies, cs.Chosen())
}

// TeamURL opens Enemy team after you lock in: your team in its positions, theirs so far.
func TeamURL(site string, cs ChampSelect) string {
	parts := []string{"team=1"}
	if cs.Role != "" {
		parts = append(parts, "role="+cs.Role)
	}
	if cs.Mine > 0 {
		parts = append(parts, "me="+strconv.Itoa(cs.Mine))
	}
	var al []string
	for i, id := range cs.Allies {
		r := ""
		if i < len(cs.AllyRoles) {
			r = cs.AllyRoles[i]
		}
		if r != "" {
			al = append(al, r+":"+strconv.Itoa(id))
		} else {
			al = append(al, strconv.Itoa(id))
		}
	}
	if len(al) > 0 {
		parts = append(parts, "allies="+strings.Join(al, ","))
	}
	var en []string
	for _, id := range cs.Enemies {
		en = append(en, strconv.Itoa(id))
	}
	if len(en) > 0 {
		parts = append(parts, "enemies="+strings.Join(en, ","))
	}
	return strings.TrimRight(site, "/#") + "/#" + strings.Join(parts, "&")
}
