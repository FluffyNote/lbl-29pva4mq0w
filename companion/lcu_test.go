package main

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestParseLockfile(t *testing.T) {
	l, err := ParseLockfile("LeagueClient:12345:54321:s3cr3t-pass:https\n")
	if err != nil || l.Port != 54321 || l.Password != "s3cr3t-pass" || l.Protocol != "https" {
		t.Fatalf("got %+v %v", l, err)
	}
	for _, bad := range []string{"", "a:b:c", "LeagueClient:1:notaport:pw:https", "LeagueClient:1:2999::https"} {
		if _, err := ParseLockfile(bad); err == nil {
			t.Errorf("%q should fail", bad)
		}
	}
}

func TestParseCommandLine(t *testing.T) {
	l, ok := ParseCommandLine(`"C:/Riot Games/League of Legends/LeagueClientUx.exe" "--riotclient-auth-token=x" "--app-port=61234" "--remoting-auth-token=AbC_123" "--region=EUW"`)
	if !ok || l.Port != 61234 || l.Password != "AbC_123" {
		t.Fatalf("got %+v %v", l, ok)
	}
	if _, ok := ParseCommandLine("notepad.exe"); ok {
		t.Fatal("should not parse")
	}
}

func TestSiteURL(t *testing.T) {
	a := Account{GameName: "Fluffy Note", TagLine: "EUW", Region: "euw1"}
	got := SiteURL("https://fluffynote.github.io/lbl-29pva4mq0w/", a, "game")
	want := "https://fluffynote.github.io/lbl-29pva4mq0w/#me=Fluffy+Note%23EUW&region=euw1&open=game"
	if got != want {
		t.Fatalf("\n got %s\nwant %s", got, want)
	}
	a.Region = ""
	if got := SiteURL("https://x.test", a, "games"); got != "https://x.test/#me=Fluffy+Note%23EUW&open=games" {
		t.Fatal(got)
	}
}

func TestSiteRegion(t *testing.T) {
	for in, want := range map[string]string{"EUW1": "euw1", "euw": "euw1", "NA1": "na1", "LA2": "la2", "SG2": "sg2", "OC1": "oc1", "PBE1": ""} {
		if got := SiteRegion(in); got != want {
			t.Errorf("%s: got %q want %q", in, got, want)
		}
	}
}

// A fake League client: checks the password and answers like the real one.
func fakeClient(t *testing.T, phase string) *httptest.Server {
	return httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if u, p, ok := r.BasicAuth(); !ok || u != "riot" || p != "pw" {
			w.WriteHeader(401)
			return
		}
		switch r.URL.Path {
		case "/lol-summoner/v1/current-summoner":
			w.Write([]byte(`{"gameName":"Fluffy","tagLine":"TR1","puuid":"abc","summonerLevel":30}`))
		case "/lol-platform-config/v1/namespaces/LoginDataPacket/platformId":
			w.Write([]byte(`"TR1"`))
		case "/lol-gameflow/v1/gameflow-phase":
			w.Write([]byte(`"` + phase + `"`))
		case "/lol-gameflow/v1/session":
			w.Write([]byte(`{"phase":"InProgress","gameData":{"gameId":7012345678}}`))
		default:
			w.WriteHeader(404)
		}
	}))
}

func TestClient(t *testing.T) {
	srv := fakeClient(t, "InProgress")
	defer srv.Close()
	c := newClientURL(srv.URL, "pw")
	a, err := c.Account()
	if err != nil || a.RiotID() != "Fluffy#TR1" || a.Region != "tr1" || a.PUUID != "abc" {
		t.Fatalf("got %+v %v", a, err)
	}
	if p, err := c.Phase(); err != nil || p != "InProgress" {
		t.Fatalf("phase %q %v", p, err)
	}
	if id := c.GameID(); id != 7012345678 {
		t.Fatalf("game id %d", id)
	}
	if _, err := newClientURL(srv.URL, "wrong").Account(); err == nil {
		t.Fatal("wrong password should fail")
	}
}
