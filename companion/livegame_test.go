package main

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
)

const sampleLive = `[
 {"rawChampionName":"game_character_displayname_Tristana","position":"BOTTOM","team":"ORDER","riotId":"Fluffy#TR1","summonerSpells":{"summonerSpellOne":{"rawDescription":"GeneratedTip_SummonerSpell_SummonerFlash_Description"},"summonerSpellTwo":{"rawDescription":"GeneratedTip_SummonerSpell_SummonerHeal_Description"}}},
 {"rawChampionName":"game_character_displayname_Yone","position":"MIDDLE","team":"ORDER","riotId":"A#1"},
 {"rawChampionName":"game_character_displayname_Mel","position":"BOTTOM","team":"CHAOS","riotId":"B#1"},
 {"rawChampionName":"game_character_displayname_Ezreal","position":"TOP","team":"CHAOS","riotId":"C#1"},
 {"rawChampionName":"game_character_displayname_Yasuo","position":"MIDDLE","team":"CHAOS","riotId":"D#1"},
 {"rawChampionName":"game_character_displayname_LeeSin","position":"","team":"CHAOS","riotId":"E#1","summonerSpells":{"summonerSpellOne":{"rawDescription":"GeneratedTip_SummonerSpell_SummonerSmite_Description"},"summonerSpellTwo":{"rawDescription":"x"}}},
 {"rawChampionName":"game_character_displayname_Lux","position":"","team":"CHAOS","riotId":"F#1"}]`

func TestLaneHints(t *testing.T) {
	var ps []livePlayer
	if err := json.Unmarshal([]byte(sampleLive), &ps); err != nil {
		t.Fatal(err)
	}
	you, them, ok := LaneHints(ps, "fluffy#tr1")
	if !ok || you["Tristana"] != "bot" || you["Yone"] != "mid" || them["Mel"] != "bot" || them["Ezreal"] != "top" || them["LeeSin"] != "jungle" || them["Lux"] != "" {
		t.Fatalf("%v %v", you, them)
	}
	if got := LanesHash(you, them); got != "#lanes=1&you=mid:Yone,bot:Tristana&them=top:Ezreal,jungle:LeeSin,mid:Yasuo,bot:Mel" {
		t.Fatal(got)
	}
	if _, _, ok := LaneHints(ps, "Someone#ELSE"); ok {
		t.Fatal("not in this game")
	}
	srv := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/liveclientdata/playerlist" {
			w.Write([]byte(sampleLive))
			return
		}
		w.WriteHeader(404)
	}))
	defer srv.Close()
	if got, err := livePlayers(srv.URL); err != nil || len(got) != 7 {
		t.Fatal(err, len(got))
	}
}

func TestTeamFromSelect(t *testing.T) {
	cs := ChampSelect{Role: "bot", Mine: 18, Allies: []int{103, 64, 8}, AllyRoles: []string{"mid", "jungle", ""}}
	if got := TeamFromSelect(cs); got != "jungle:64,mid:103,bot:18" {
		t.Fatal(got)
	}
	a := Account{GameName: "Fluffy", TagLine: "TR1", Region: "tr1"}
	if got := SiteURL("https://x.test/", a, "game", TeamFromSelect(cs)); got != "https://x.test/#me=Fluffy%23TR1&region=tr1&open=game&you=jungle:64,mid:103,bot:18" {
		t.Fatal(got)
	}
}

func TestFlexURL(t *testing.T) {
	ps := []livePlayer{
		{RawChampionName: "game_character_displayname_Tristana", Position: "BOTTOM", Team: "ORDER", RiotID: "Me#EUW"},
		{RawChampionName: "game_character_displayname_LeeSin", Position: "", Team: "ORDER"},
		{RawChampionName: "game_character_displayname_Ahri", Position: "MIDDLE", Team: "ORDER"},
		{RawChampionName: "game_character_displayname_Mel", Position: "BOTTOM", Team: "CHAOS"},
		{RawChampionName: "game_character_displayname_Ezreal", Position: "TOP", Team: "CHAOS"},
	}
	ps[1].Spells.One.Raw = "GeneratedTip_SummonerSpell_SummonerSmite_Description"
	got := FlexURL("https://x.test/", ps, "me#euw")
	if got != "https://x.test/#flex=1&you=0.LeeSin.Ahri.Tristana.0&them=Ezreal.0.0.Mel.0&me=3" {
		t.Fatal(got)
	}
	if FlexURL("https://x.test/", ps, "Other#1") != "" {
		t.Fatal("not in this game")
	}
}

// Started in the middle of a game: positions empty. Smite and the support item are clear signs;
// a Soraka without the support item is not put in support.
func TestLaneSignsMidGame(t *testing.T) {
	ps := []livePlayer{
		{RawChampionName: "game_character_displayname_Tristana", Team: "ORDER", RiotID: "Me#EUW"},
		{RawChampionName: "game_character_displayname_Soraka", Team: "CHAOS", Items: []gameItem{{ItemID: 3108}}},
		{RawChampionName: "game_character_displayname_Leona", Team: "CHAOS", Items: []gameItem{{ItemID: 3867}}},
		{RawChampionName: "game_character_displayname_Khazix", Team: "CHAOS"},
	}
	ps[3].Spells.Two.Raw = "GeneratedTip_SummonerSpell_SummonerSmite_Description"
	you, them, ok := LaneHints(ps, "Me#EUW")
	if !ok || len(you) != 0 || them["Leona"] != "support" || them["Khazix"] != "jungle" || them["Soraka"] != "" {
		t.Fatal(you, them)
	}
	cs := &ChampSelect{Mine: 18, Role: "bot", Allies: []int{103, 64}, AllyRoles: []string{"mid", "bot"}}
	got := AddSelect(map[string]string{"Garen": "top"}, cs)
	if got["18"] != "bot" || got["103"] != "mid" || got["64"] != "" || got["Garen"] != "top" {
		t.Fatal("champ select fills your team, one champion per lane", got)
	}
}
