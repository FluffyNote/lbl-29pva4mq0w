package main

// Self-update from the repository's GitHub Releases (free). A release tagged companion-vX.Y.Z with a
// LeagueBuildLab.exe asset is picked up by every installed copy within a few hours.

import (
	"encoding/json"
	"strconv"
	"strings"
)

const releasesAPI = "https://api.github.com/repos/FluffyNote/lbl-29pva4mq0w/releases?per_page=30"

type ghRelease struct {
	TagName    string `json:"tag_name"`
	Draft      bool   `json:"draft"`
	Prerelease bool   `json:"prerelease"`
	Assets     []struct {
		Name   string `json:"name"`
		URL    string `json:"browser_download_url"`
		Digest string `json:"digest"` // "sha256:<hex>" when GitHub provides it
	} `json:"assets"`
}

// Update is a newer version to install.
type Update struct {
	Version string
	URL     string
	SHA256  string // hex, or "" when GitHub gave no digest
}

// parseVersion turns "0.2.10" into comparable numbers; ok=false for anything else.
func parseVersion(v string) ([3]int, bool) {
	var out [3]int
	parts := strings.Split(strings.TrimPrefix(v, "v"), ".")
	if len(parts) != 3 {
		return out, false
	}
	for i, p := range parts {
		n, err := strconv.Atoi(p)
		if err != nil || n < 0 {
			return out, false
		}
		out[i] = n
	}
	return out, true
}

func newer(a, b [3]int) bool {
	for i := 0; i < 3; i++ {
		if a[i] != b[i] {
			return a[i] > b[i]
		}
	}
	return false
}

// PickUpdate finds the newest companion release above current, from GitHub's releases list.
func PickUpdate(body []byte, current string) (Update, bool) {
	cur, ok := parseVersion(current)
	if !ok {
		return Update{}, false
	}
	var rels []ghRelease
	if json.Unmarshal(body, &rels) != nil {
		return Update{}, false
	}
	best, bestV, found := Update{}, cur, false
	for _, r := range rels {
		if r.Draft || r.Prerelease || !strings.HasPrefix(r.TagName, "companion-v") {
			continue
		}
		v, ok := parseVersion(strings.TrimPrefix(r.TagName, "companion-v"))
		if !ok || !newer(v, bestV) {
			continue
		}
		for _, a := range r.Assets {
			if a.Name != exeAsset || !strings.HasPrefix(a.URL, "https://github.com/FluffyNote/lbl-29pva4mq0w/releases/download/") {
				continue
			}
			best = Update{Version: strings.TrimPrefix(r.TagName, "companion-v"), URL: a.URL, SHA256: strings.TrimPrefix(a.Digest, "sha256:")}
			bestV, found = v, true
		}
	}
	return best, found
}

const exeAsset = "LeagueBuildLab.exe"
