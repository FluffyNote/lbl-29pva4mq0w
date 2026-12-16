package main

// The open site tab listens to the app on http://127.0.0.1:47811 so each new game or champ select
// updates that tab instead of opening a new one. The tab asks GET /wait?after=N and the app answers
// when there is something newer (or after 25 seconds with nothing). Only the site's own address may
// read it. When no tab is listening, the app opens the browser as before.

import (
	"encoding/json"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"
)

const hubAddr = "127.0.0.1:47811"

var allowedOrigins = []string{"https://fluffynote.github.io"}

type Hub struct {
	mu       sync.Mutex
	seq      int64
	hash     string
	changed  chan struct{} // closed and replaced on each Publish
	waiting  int           // tabs waiting right now
	lastSeen time.Time     // when a tab last finished or started waiting
	hold     time.Duration
	plan     *PlanRequest // the newest plan request, sent with seq
	hashSeq  int64        // seq of the newest link
	planSeq  int64        // seq of the newest plan request
	tips     []Tip        // live game tips, newest first
	tipsSeq  int64
	answers  map[string]chan SitePlan // plan requests waiting for a tab's answer
}

// PlanRequest asks an open tab for the plan for the champion you locked in.
type PlanRequest struct {
	Req      string `json:"-"`
	Champion int    `json:"champion"`
	Role     string `json:"role"`
	Allies   []int  `json:"allies"`
	Enemies  []int  `json:"enemies"`
}

// SitePlan is the tab's answer: Riot item ids in buying order, and a rune page (nil if none).
type SitePlan struct {
	Champion       int      `json:"champion"`
	Name           string   `json:"name"`
	Role           string   `json:"role"`
	Items          []int    `json:"items"`
	Spells         []int    `json:"spells"` // the pair high-rank players take most, when known
	Why            []string `json:"why"`
	BasedOnEnemies bool     `json:"basedOnEnemies"`
	Runes          *struct {
		Primary int   `json:"primary"`
		Sub     int   `json:"sub"`
		Perks   []int `json:"perks"`
	} `json:"runes"`
}

// AskPlan asks a listening tab for the plan and waits for the answer (false when no tab answers).
func (h *Hub) AskPlan(q PlanRequest, wait time.Duration) (SitePlan, bool) {
	if !h.Listening() {
		return SitePlan{}, false
	}
	q.Req = strconv.FormatInt(time.Now().UnixNano(), 36)
	ch := make(chan SitePlan, 1)
	h.mu.Lock()
	if h.answers == nil {
		h.answers = map[string]chan SitePlan{}
	}
	h.answers[q.Req] = ch
	h.seq++
	h.plan, h.planSeq = &q, h.seq
	close(h.changed)
	h.changed = make(chan struct{})
	h.mu.Unlock()
	defer func() {
		h.mu.Lock()
		delete(h.answers, q.Req)
		h.mu.Unlock()
	}()
	select {
	case p := <-ch:
		return p, p.Champion == q.Champion && len(p.Items) > 0
	case <-time.After(wait):
		return SitePlan{}, false
	}
}

func NewHub() *Hub {
	return &Hub{changed: make(chan struct{}), hold: 25 * time.Second, seq: time.Now().Unix()}
}

// Listening reports whether a site tab is connected (waiting now, or within the last few seconds).
func (h *Hub) Listening() bool {
	h.mu.Lock()
	defer h.mu.Unlock()
	return h.waiting > 0 || time.Since(h.lastSeen) < 6*time.Second
}

// Publish hands a link's #part to every listening tab. It returns false when no tab is listening,
// so the caller opens the browser instead.
func (h *Hub) Publish(hash string) bool {
	listening := h.Listening()
	h.mu.Lock()
	h.seq++
	h.hash, h.hashSeq = hash, h.seq
	close(h.changed)
	h.changed = make(chan struct{})
	h.mu.Unlock()
	return listening
}

func originOK(o string) bool {
	for _, a := range allowedOrigins {
		if o == a {
			return true
		}
	}
	return false
}

func (h *Hub) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	origin := r.Header.Get("Origin")
	if !originOK(origin) {
		http.Error(w, "forbidden", http.StatusForbidden)
		return
	}
	w.Header().Set("Access-Control-Allow-Origin", origin)
	w.Header().Set("Access-Control-Allow-Private-Network", "true")
	w.Header().Set("Vary", "Origin")
	if r.Method == http.MethodOptions {
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type")
		w.WriteHeader(http.StatusNoContent)
		return
	}
	if r.Method == http.MethodPost && r.URL.Path == "/plan" {
		var p SitePlan
		if json.NewDecoder(http.MaxBytesReader(w, r.Body, 64<<10)).Decode(&p) == nil {
			h.mu.Lock()
			if ch, ok := h.answers[r.URL.Query().Get("req")]; ok {
				select {
				case ch <- p:
				default:
				}
			}
			h.mu.Unlock()
		}
		w.WriteHeader(http.StatusNoContent)
		return
	}
	if r.Method != http.MethodGet || r.URL.Path != "/wait" {
		http.NotFound(w, r)
		return
	}
	after, _ := strconv.ParseInt(r.URL.Query().Get("after"), 10, 64)
	h.mu.Lock()
	h.waiting++
	h.lastSeen = time.Now()
	ch := h.changed
	ready := after > 0 && (h.hashSeq > after || h.planSeq > after || h.tipsSeq > after)
	h.mu.Unlock()
	defer func() {
		h.mu.Lock()
		h.waiting--
		h.lastSeen = time.Now()
		h.mu.Unlock()
	}()
	if after > 0 && !ready {
		select {
		case <-ch:
		case <-time.After(h.hold):
		case <-r.Context().Done():
			return
		}
	}
	h.mu.Lock()
	out := map[string]any{"seq": h.seq}
	// after=0 is the tab's first call: it only learns the current number, so an old link is not replayed.
	if after > 0 && h.hashSeq > after && strings.HasPrefix(h.hash, "#") {
		out["hash"] = h.hash
	}
	if after > 0 && h.planSeq > after && h.plan != nil {
		out["plan"], out["req"] = h.plan, h.plan.Req
	}
	// Tips go to every call (also the first), so a tab opened mid-game shows them.
	if h.tipsSeq > 0 && (after == 0 || h.tipsSeq > after) {
		out["tips"] = h.tips
	}
	h.mu.Unlock()
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	json.NewEncoder(w).Encode(out)
}

// HashOf returns the #part of a site link.
func HashOf(u string) string {
	if i := strings.Index(u, "#"); i >= 0 {
		return u[i:]
	}
	return ""
}

// SetTips replaces the live game tips shown on the site tab (nil clears them after a game).
func (h *Hub) SetTips(t []Tip) {
	h.mu.Lock()
	h.seq++
	h.tips, h.tipsSeq = t, h.seq
	close(h.changed)
	h.changed = make(chan struct{})
	h.mu.Unlock()
}
