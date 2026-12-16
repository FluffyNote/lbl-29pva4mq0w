package main

import (
	"io"
	"net/http"
	"os"
	"testing"
)

// LBL_LIVE_UPDATE=1 go test -run TestLiveReleases: the real releases list, as the app reads it.
func TestLiveReleases(t *testing.T) {
	if os.Getenv("LBL_LIVE_UPDATE") == "" {
		t.Skip("network")
	}
	r, err := http.Get(releasesAPI)
	if err != nil {
		t.Fatal(err)
	}
	b, _ := io.ReadAll(r.Body)
	for _, v := range []string{"0.6.0", "0.11.0", "0.11.1", "0.11.2", "0.12.0"} {
		u, ok := PickUpdate(b, v)
		t.Logf("running %s -> update %v %s sha=%v %s", v, ok, u.Version, u.SHA256 != "", u.URL)
	}
}
