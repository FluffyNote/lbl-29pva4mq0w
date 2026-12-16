package main

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"testing"
	"time"
)

func get(t *testing.T, url, origin string) (int, map[string]any) {
	req, _ := http.NewRequest("GET", url, nil)
	if origin != "" {
		req.Header.Set("Origin", origin)
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	var m map[string]any
	json.NewDecoder(resp.Body).Decode(&m)
	return resp.StatusCode, m
}

func TestHub(t *testing.T) {
	h := NewHub()
	h.hold = 2 * time.Second
	srv := httptest.NewServer(h)
	defer srv.Close()
	const site = "https://fluffynote.github.io"

	if code, _ := get(t, srv.URL+"/wait?after=0", "https://evil.example"); code != 403 {
		t.Fatalf("other sites are refused, got %d", code)
	}
	if h.Listening() {
		t.Fatal("no tab yet")
	}
	if h.Publish("#me=a%23B&open=games") {
		t.Fatal("no tab: caller must open the browser")
	}
	code, first := get(t, srv.URL+"/wait?after=0", site)
	if code != 200 || first["hash"] != nil {
		t.Fatalf("first call learns the number only: %v", first)
	}
	seq := int64(first["seq"].(float64))
	if !h.Listening() {
		t.Fatal("tab seen just now")
	}
	done := make(chan map[string]any)
	go func() { _, m := get(t, srv.URL+"/wait?after="+strconv.FormatInt(seq, 10), site); done <- m }()
	time.Sleep(200 * time.Millisecond)
	if !h.Publish("#pick=1&role=mid") {
		t.Fatal("a tab is waiting")
	}
	select {
	case m := <-done:
		if m["hash"] != "#pick=1&role=mid" || int64(m["seq"].(float64)) != seq+1 {
			t.Fatalf("got %v", m)
		}
	case <-time.After(time.Second):
		t.Fatal("waiting tab was not woken")
	}
	// Nothing new: the call returns after the hold with no link.
	start := time.Now()
	_, m := get(t, srv.URL+"/wait?after="+strconv.FormatInt(seq+1, 10), site)
	if m["hash"] != nil || time.Since(start) < 1500*time.Millisecond {
		t.Fatalf("idle wait: %v after %v", m, time.Since(start))
	}
	if HashOf("https://x/#me=a") != "#me=a" || HashOf("https://x/") != "" {
		t.Fatal("HashOf")
	}
}

func TestHubPlan(t *testing.T) {
	h := NewHub()
	srv := httptest.NewServer(h)
	defer srv.Close()
	const site = "https://fluffynote.github.io"
	if _, ok := h.AskPlan(PlanRequest{Champion: 86}, 100*time.Millisecond); ok {
		t.Fatal("no tab: no plan")
	}
	_, first := get(t, srv.URL+"/wait?after=0", site)
	seq := strconv.FormatInt(int64(first["seq"].(float64)), 10)
	// The tab: waits, gets the request, answers.
	go func() {
		_, m := get(t, srv.URL+"/wait?after="+seq, site)
		req, _ := m["req"].(string)
		body := `{"champion":86,"name":"Garen","items":[3071,3047],"runes":{"primary":8000,"sub":8400,"perks":[1,2,3,4,5,6,7,8,9]}}`
		r, _ := http.NewRequest("POST", srv.URL+"/plan?req="+req, strings.NewReader(body))
		r.Header.Set("Origin", site)
		http.DefaultClient.Do(r)
	}()
	time.Sleep(200 * time.Millisecond)
	p, ok := h.AskPlan(PlanRequest{Champion: 86, Role: "top", Enemies: []int{122}}, 2*time.Second)
	if !ok || p.Name != "Garen" || len(p.Items) != 2 || p.Runes == nil || len(p.Runes.Perks) != 9 {
		t.Fatalf("%+v %v", p, ok)
	}
}
