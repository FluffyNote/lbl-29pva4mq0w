package main

// Phone control: the app serves a small page on your home Wi-Fi, so your phone can accept the match
// and ban, pick and lock in. Every action is a button you press: nothing is accepted or picked for
// you. The page lives at http://<this PC>:47812/p/<secret>/ and the secret is only shown on this PC
// (as a QR code), so nobody else on the network can use it.

import (
	"crypto/rand"
	"crypto/subtle"
	_ "embed"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"html"
	"log"
	"net"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"

	qrcode "github.com/skip2/go-qrcode"
)

const phonePort = 47812

//go:embed phone.html
var phonePage string

func NewPhoneToken() string {
	b := make([]byte, 16)
	_, _ = rand.Read(b)
	return hex.EncodeToString(b)
}

type Phone struct {
	Token  string
	Client func() *Client // the League client right now, or nil
	Site   func() string
	// Optional: the app's choices (import automatically, accept automatically) and its actions.
	Settings func() (autoImport, autoAccept bool)
	Tips     func() []Tip
	Share    func() string  // link to this game's team plan, once the game runs
	Review   func() *Review // the post-game check of your last game

	logMu       sync.Mutex
	loggedEmpty map[int]bool
	choiceTurn  int
	choiceAt    time.Time
	choices     []int
	Do          func(what string, on bool) (string, error)
	// Optional: suggested rune pages for this draft, and putting the suggested item set in.
	Suggest func(cs ChampSelect) []RunePage
	Items   func(cs ChampSelect) (string, error)
}

// PhoneState is what the phone page shows.
type PhoneState struct {
	Connected  bool         `json:"connected"`
	Phase      string       `json:"phase"`
	Ready      *ReadyState  `json:"ready,omitempty"`
	Select     *SelectState `json:"select,omitempty"`
	Suggest    string       `json:"suggest,omitempty"` // site link with the draft so far
	AutoImport bool         `json:"autoImport"`
	Tips       []Tip        `json:"tips,omitempty"`
	AutoAccept bool         `json:"autoAccept"`
	Share      string       `json:"share,omitempty"`
	Review     *Review      `json:"review,omitempty"`
	Lobby      *LobbyState  `json:"lobby,omitempty"`
}

type ReadyState struct {
	State    string  `json:"state"`    // InProgress, ...
	Response string  `json:"response"` // None, Accepted, Declined
	Timer    float64 `json:"timer"`
}

type SelectState struct {
	Role     string `json:"role"`
	Allies   []int  `json:"allies"`
	Enemies  []int  `json:"enemies"`
	Bans     []int  `json:"bans"`
	Action   *Turn  `json:"action,omitempty"` // your ban or pick, while it is your turn
	Mine     int    `json:"mine"`             // your champion (hovered or locked)
	Locked   bool   `json:"locked"`
	TimeLeft int    `json:"timeLeft"` // seconds
	Phase    string `json:"phase"`    // PLANNING, BAN_PICK, FINALIZATION
	Choices  []int  `json:"choices"`  // champions you can use for this action
	Swaps    []Swap `json:"swaps,omitempty"`
}

type Turn struct {
	ID       int    `json:"id"`
	Type     string `json:"type"` // ban or pick
	Champion int    `json:"champion"`
}

type fullSession struct {
	csSession
	Bans struct {
		MyTeamBans    []int `json:"myTeamBans"`
		TheirTeamBans []int `json:"theirTeamBans"`
	} `json:"bans"`
	Timer struct {
		AdjustedTimeLeftInPhase float64 `json:"adjustedTimeLeftInPhase"`
		Phase                   string  `json:"phase"`
	} `json:"timer"`
}

// myTurn finds your action that is in progress, and your champion.
func (s fullSession) myTurn(raw []byte) (*Turn, int, bool) {
	var a struct {
		Actions [][]struct {
			ID           int    `json:"id"`
			ActorCellID  int    `json:"actorCellId"`
			ChampionID   int    `json:"championId"`
			Type         string `json:"type"`
			IsInProgress bool   `json:"isInProgress"`
			Completed    bool   `json:"completed"`
		} `json:"actions"`
	}
	_ = json.Unmarshal(raw, &a)
	var turn *Turn
	mine, locked := 0, false
	for _, g := range a.Actions {
		for _, x := range g {
			if x.ActorCellID != s.LocalPlayerCellID {
				continue
			}
			if x.Type == "pick" && x.ChampionID > 0 {
				mine, locked = x.ChampionID, x.Completed
			}
			if x.IsInProgress && !x.Completed && (x.Type == "pick" || x.Type == "ban") && turn == nil {
				turn = &Turn{ID: x.ID, Type: x.Type, Champion: x.ChampionID}
			}
		}
	}
	return turn, mine, locked
}

func (p *Phone) state() PhoneState {
	c := p.Client()
	if c == nil {
		return PhoneState{}
	}
	st := PhoneState{Connected: true}
	if p.Settings != nil {
		st.AutoImport, st.AutoAccept = p.Settings()
	}
	if p.Tips != nil {
		st.Tips = p.Tips()
	}
	if p.Share != nil {
		st.Share = p.Share()
	}
	if p.Review != nil {
		st.Review = p.Review()
	}
	st.Phase, _ = c.Phase()
	switch st.Phase {
	case "ReadyCheck":
		var r struct {
			State          string  `json:"state"`
			PlayerResponse string  `json:"playerResponse"`
			Timer          float64 `json:"timer"`
		}
		if c.get("/lol-matchmaking/v1/ready-check", &r) == nil {
			st.Ready = &ReadyState{State: r.State, Response: r.PlayerResponse, Timer: r.Timer}
		}
	case "Lobby", "Matchmaking":
		st.Lobby = p.lobbyState(c)
	case "ChampSelect":
		var raw json.RawMessage
		if c.get("/lol-champ-select/v1/session", &raw) != nil {
			break
		}
		var s fullSession
		_ = json.Unmarshal(raw, &s)
		v := s.view()
		turn, mine, locked := s.myTurn(raw)
		sel := &SelectState{Role: v.Role, Allies: v.Allies, Enemies: v.Enemies, Action: turn, Mine: mine, Locked: locked,
			TimeLeft: int(s.Timer.AdjustedTimeLeftInPhase / 1000), Phase: s.Timer.Phase}
		sel.Bans = append(append(sel.Bans, s.Bans.MyTeamBans...), s.Bans.TheirTeamBans...)
		if turn != nil {
			sel.Choices = p.choicesFor(c, turn)
		}
		sel.Swaps = p.swaps(c, s)
		st.Select = sel
		if v.Ready() {
			st.Suggest = TeamURL(p.Site(), v)
		} else {
			st.Suggest = PickURL(p.Site(), v)
		}
	}
	return st
}

var errNoClient = errors.New("League isn't open")

// act does what the phone asked: accept, decline, hover (choose) or lock.
func (p *Phone) act(what string, champion int) error {
	c := p.Client()
	if c == nil {
		return errNoClient
	}
	switch what {
	case "accept":
		return c.send("POST", "/lol-matchmaking/v1/ready-check/accept", nil)
	case "decline":
		return c.send("POST", "/lol-matchmaking/v1/ready-check/decline", nil)
	case "hover", "lock":
		t, _ := p.turnNow(c)
		if t == nil {
			return errors.New("it isn't your turn")
		}
		if champion > 0 {
			choices := p.choicesFor(c, t)
			ok := len(choices) == 0 // no list from the client: let the client decide
			for _, id := range choices {
				ok = ok || id == champion
			}
			if !ok {
				return errors.New("that champion can't be chosen now")
			}
			if what == "hover" {
				if err := c.send("PATCH", "/lol-champ-select/v1/session/actions/"+strconv.Itoa(t.ID), map[string]int{"championId": champion}); err != nil {
					return err
				}
			}
		}
		if what == "lock" {
			if champion == 0 {
				champion = t.Champion
			}
			if champion == 0 {
				return errors.New("choose a champion first")
			}
			// Lock in (or ban) the way the client does: the action with the champion, marked completed.
			path := "/lol-champ-select/v1/session/actions/" + strconv.Itoa(t.ID)
			err := c.send("PATCH", path, map[string]any{"championId": champion, "completed": true})
			if err != nil {
				err = c.send("POST", path+"/complete", nil)
			}
			if err != nil {
				log.Printf("phone: %s %d failed: %v", t.Type, champion, err)
				if t.Type == "ban" {
					return errors.New("the client didn't take the ban: try again, or ban on the PC")
				}
				return errors.New("the client didn't lock in: try again, or lock in on the PC")
			}
			return nil
		}
		return nil
	}
	return errors.New("unknown action")
}

func (p *Phone) tokenOK(t string) bool {
	return len(t) == len(p.Token) && subtle.ConstantTimeCompare([]byte(t), []byte(p.Token)) == 1
}

func (p *Phone) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("X-Frame-Options", "DENY")
	w.Header().Set("Referrer-Policy", "no-referrer")
	if r.URL.Path == "/pair" {
		p.servePair(w, r)
		return
	}
	rest, ok := strings.CutPrefix(r.URL.Path, "/p/")
	if !ok {
		http.NotFound(w, r)
		return
	}
	tok, sub, _ := strings.Cut(rest, "/")
	if !p.tokenOK(tok) {
		time.Sleep(300 * time.Millisecond) // slow down guessing
		http.NotFound(w, r)
		return
	}
	switch {
	case sub == "" && r.Method == http.MethodGet:
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		w.Header().Set("Content-Security-Policy", "default-src 'self'; img-src 'self' https://ddragon.leagueoflegends.com data:; connect-src 'self' https://ddragon.leagueoflegends.com; style-src 'unsafe-inline'; script-src 'unsafe-inline'")
		fmt.Fprint(w, phonePage)
	case sub == "state" && r.Method == http.MethodGet:
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(p.state())
	case sub == "loadout" && r.Method == http.MethodGet:
		p.serveLoadout(w, r, sub)
	case r.Method == http.MethodPost && (sub == "runes" || sub == "spells" || sub == "items"):
		if o := r.Header.Get("Origin"); o != "" && o != "http://"+r.Host {
			http.Error(w, "forbidden", http.StatusForbidden)
			return
		}
		p.serveLoadout(w, r, sub)
	case r.Method == http.MethodPost && (sub == "lanes" || sub == "search" || sub == "cancel-search" || sub == "swap" || sub == "skin"):
		if o := r.Header.Get("Origin"); o != "" && o != "http://"+r.Host {
			http.Error(w, "forbidden", http.StatusForbidden)
			return
		}
		msg, err := p.lobbyAct(r, sub)
		if err != nil {
			log.Printf("phone: %s: %v", sub, err)
		}
		encodeReply(w, msg, err)
	case r.Method == http.MethodPost && sub == "do" && p.Do != nil:
		if o := r.Header.Get("Origin"); o != "" && o != "http://"+r.Host {
			http.Error(w, "forbidden", http.StatusForbidden)
			return
		}
		what := r.URL.Query().Get("what")
		if what != "auto-import" && what != "auto-accept" && what != "import-now" {
			http.NotFound(w, r)
			return
		}
		msg, err := p.Do(what, r.URL.Query().Get("on") == "1")
		w.Header().Set("Content-Type", "application/json")
		if err != nil {
			w.WriteHeader(http.StatusConflict)
			json.NewEncoder(w).Encode(map[string]string{"error": err.Error()})
			return
		}
		json.NewEncoder(w).Encode(map[string]string{"ok": msg})
	case r.Method == http.MethodPost && (sub == "accept" || sub == "decline" || sub == "hover" || sub == "lock"):
		// Only the page itself (same address) may press buttons.
		if o := r.Header.Get("Origin"); o != "" && o != "http://"+r.Host {
			http.Error(w, "forbidden", http.StatusForbidden)
			return
		}
		champ, _ := strconv.Atoi(r.URL.Query().Get("champion"))
		w.Header().Set("Content-Type", "application/json")
		if err := p.act(sub, champ); err != nil {
			log.Printf("phone: %s %d: %v", sub, champ, err)
			w.WriteHeader(http.StatusConflict)
			json.NewEncoder(w).Encode(map[string]string{"error": err.Error()})
			return
		}
		json.NewEncoder(w).Encode(map[string]bool{"ok": true})
	default:
		http.NotFound(w, r)
	}
}

// servePair shows the QR code, only to this PC itself.
func (p *Phone) servePair(w http.ResponseWriter, r *http.Request) {
	host, _, _ := net.SplitHostPort(r.RemoteAddr)
	if ip := net.ParseIP(host); ip == nil || !ip.IsLoopback() {
		http.NotFound(w, r)
		return
	}
	ip := LANAddress()
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	if ip == "" {
		fmt.Fprint(w, pairPage("", "", "This PC doesn't seem to be on a Wi-Fi or home network right now. Connect it, then choose “Use from my phone” again."))
		return
	}
	link := fmt.Sprintf("http://%s:%d/p/%s/", ip, phonePort, p.Token)
	png, err := qrcode.Encode(link, qrcode.Medium, 320)
	if err != nil {
		http.Error(w, "QR code failed", 500)
		return
	}
	fmt.Fprint(w, pairPage(link, "data:image/png;base64,"+base64.StdEncoding.EncodeToString(png), ""))
}

func pairPage(link, img, problem string) string {
	body := `<p class="bad">` + html.EscapeString(problem) + `</p>`
	if problem == "" {
		body = `<img src="` + img + `" alt="QR code" width="320" height="320">
<ol><li>Your phone must be on the <b>same Wi-Fi</b> as this PC.</li>
<li>Open your phone's camera and point it at the code, then tap the link.</li>
<li>On the phone, add the page to your home screen so it's one tap next time.</li></ol>
<p class="small"><b>Android opens Chrome's settings instead?</b> Newer Android asks before an app may reach devices on your Wi-Fi. Allow <b>Nearby devices</b> (or <b>Local network</b>) for Chrome on that page, then scan again. Or type the address below into Samsung Internet or another browser.</p>
<p class="small">If Windows asked whether to allow League Build Lab on networks, choose <b>Allow</b> (private networks). Keep this link to yourself: anyone with it on your Wi-Fi can press the buttons.</p>
<p class="link"><b>` + html.EscapeString(link) + `</b></p>`
	}
	return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>League Build Lab on your phone</title>
<style>body{font:16px system-ui,sans-serif;background:#0b0f17;color:#e8edf5;max-width:520px;margin:40px auto;padding:0 20px;text-align:center}img{background:#fff;padding:12px;border-radius:12px}ol{text-align:left;line-height:1.6}.small{color:#9aa7ba;font-size:14px}.link{word-break:break-all;font-size:18px}.bad{color:#ffb4a8}h1{font-size:22px}</style></head>
<body><h1>Use League Build Lab from your phone</h1>` + body + `</body></html>`
}

// LANAddress is this PC's address on the home network (no traffic is sent to find it).
func LANAddress() string {
	conn, err := net.Dial("udp", "192.168.0.1:9")
	if err == nil {
		defer conn.Close()
		if a, ok := conn.LocalAddr().(*net.UDPAddr); ok && a.IP.IsPrivate() {
			return a.IP.String()
		}
	}
	addrs, _ := net.InterfaceAddrs()
	for _, a := range addrs {
		if n, ok := a.(*net.IPNet); ok && n.IP.To4() != nil && n.IP.IsPrivate() {
			return n.IP.String()
		}
	}
	return ""
}

// choicesFor lists the champions you may use for this ban or pick. It is kept for a few seconds per
// turn, so the phone (asking every second) and your taps never wait on the client.
func (p *Phone) choicesFor(c *Client, turn *Turn) []int {
	p.logMu.Lock()
	if p.choiceTurn == turn.ID && time.Since(p.choiceAt) < 4*time.Second {
		out := p.choices
		p.logMu.Unlock()
		return out
	}
	p.logMu.Unlock()
	path := "/lol-champ-select/v1/pickable-champion-ids"
	if turn.Type == "ban" {
		path = "/lol-champ-select/v1/bannable-champion-ids"
	}
	var out []int
	err := c.get(path, &out)
	if len(out) == 0 {
		// Some clients give no list here (often for bans): use the champion grid instead,
		// leaving out champions already banned or picked. The client still checks the choice.
		var grid []struct {
			ID     int `json:"id"`
			Status struct {
				PickedByOtherOrBanned bool `json:"pickedByOtherOrBanned"`
				IsBanned              bool `json:"isBanned"`
			} `json:"selectionStatus"`
		}
		if c.get("/lol-champ-select/v1/all-grid-champions", &grid) == nil {
			for _, g := range grid {
				if g.ID > 0 && !g.Status.PickedByOtherOrBanned && !g.Status.IsBanned {
					out = append(out, g.ID)
				}
			}
		}
		p.logMu.Lock()
		first := !p.loggedEmpty[turn.ID]
		if p.loggedEmpty == nil {
			p.loggedEmpty = map[int]bool{}
		}
		p.loggedEmpty[turn.ID] = true
		p.logMu.Unlock()
		if first {
			log.Printf("phone: %s list empty (%v), champion grid gave %d", turn.Type, err, len(out))
		}
	}
	p.logMu.Lock()
	p.choiceTurn, p.choiceAt, p.choices = turn.ID, time.Now(), out
	p.logMu.Unlock()
	return out
}

// turnNow is your ban or pick in progress (nil when it isn't your turn), without the rest of the state.
func (p *Phone) turnNow(c *Client) (*Turn, error) {
	var raw json.RawMessage
	if err := c.get("/lol-champ-select/v1/session", &raw); err != nil {
		return nil, err
	}
	var s fullSession
	_ = json.Unmarshal(raw, &s)
	t, _, _ := s.myTurn(raw)
	return t, nil
}
