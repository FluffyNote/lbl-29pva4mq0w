//go:build windows

package main

import (
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"io"
	"log"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"syscall"
	"time"
)

// updateLoop checks for a newer release a minute after start and then every 6 hours. It waits
// while you are in champ select or in a game, so it never restarts at a bad moment.
func updateLoop() {
	time.Sleep(time.Minute)
	for {
		if !busy() {
			if err := tryUpdate(); err != nil {
				log.Printf("update check: %v", err)
			}
		} else {
			time.Sleep(5 * time.Minute)
			continue
		}
		time.Sleep(15 * time.Minute) // a new version arrives within about 15 minutes (never during champ select or a game)
	}
}

func busy() bool {
	mu.Lock()
	defer mu.Unlock()
	return currentPhase == "ChampSelect" || currentPhase == "InProgress" || currentPhase == "GameStart"
}

func tryUpdate() error {
	self, err := os.Executable()
	if err != nil || !strings.EqualFold(filepath.Dir(self), installDir) {
		return nil // only the installed copy updates itself
	}
	hc := &http.Client{Timeout: 30 * time.Second}
	req, _ := http.NewRequest("GET", releasesAPI, nil)
	req.Header.Set("Accept", "application/vnd.github+json")
	req.Header.Set("User-Agent", "LeagueBuildLab-companion")
	resp, err := hc.Do(req)
	if err != nil {
		return err
	}
	body, err := io.ReadAll(io.LimitReader(resp.Body, 4<<20))
	resp.Body.Close()
	if err != nil || resp.StatusCode != 200 {
		return errors.New("releases list: " + resp.Status)
	}
	u, ok := PickUpdate(body, version)
	if !ok {
		return nil
	}
	log.Printf("updating %s -> %s", version, u.Version)
	dl := &http.Client{Timeout: 5 * time.Minute}
	r, err := dl.Get(u.URL)
	if err != nil {
		return err
	}
	defer r.Body.Close()
	if r.StatusCode != 200 {
		return errors.New("download: " + r.Status)
	}
	next := self + ".new"
	f, err := os.Create(next)
	if err != nil {
		return err
	}
	h := sha256.New()
	n, err := io.Copy(io.MultiWriter(f, h), io.LimitReader(r.Body, 64<<20))
	if cerr := f.Close(); err == nil {
		err = cerr
	}
	if err != nil || n < 1<<20 {
		os.Remove(next)
		return errors.New("download incomplete")
	}
	if u.SHA256 != "" && !strings.EqualFold(hex.EncodeToString(h.Sum(nil)), u.SHA256) {
		os.Remove(next)
		return errors.New("download does not match the release's checksum")
	}
	// Windows lets a running program be renamed, so swap the files, start the new one, and quit.
	old := self + ".old"
	os.Remove(old)
	if err := os.Rename(self, old); err != nil {
		os.Remove(next)
		return err
	}
	if err := os.Rename(next, self); err != nil {
		os.Rename(old, self)
		return err
	}
	releaseMutex()
	cmd := exec.Command(self, "--background", "--updated")
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true}
	if err := cmd.Start(); err != nil {
		os.Remove(self)
		os.Rename(old, self)
		return err
	}
	log.Printf("updated to %s, restarting", u.Version)
	os.Exit(0)
	return nil
}

// cleanupOld removes the previous version left behind by an update.
func cleanupOld() {
	if self, err := os.Executable(); err == nil {
		for i := 0; i < 10; i++ {
			if err := os.Remove(self + ".old"); err == nil || os.IsNotExist(err) {
				return
			}
			time.Sleep(time.Second)
		}
	}
}
