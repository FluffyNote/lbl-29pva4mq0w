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
	h.hash = hash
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
		w.Header().Set("Access-Control-Allow-Methods", "GET")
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
	ready := after > 0 && h.seq > after && h.hash != ""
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
	if after > 0 && h.seq > after && strings.HasPrefix(h.hash, "#") {
		out["hash"] = h.hash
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
