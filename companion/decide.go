package main

// What to open, decided from what the League client shows. Kept apart from the Windows code so it can be tested anywhere.

// Snapshot is one look at the League client.
type Snapshot struct {
	Connected bool
	Account   Account
	Phase     string
	GameID    int64
	Pick      *ChampSelect // set during champ select
}

// Decider remembers which game was already opened and which accounts were already linked.
type Decider struct {
	LastGame int64
	pickDone bool            // counter picks already opened in this champ select
	Linked   map[string]bool // PUUIDs that have had their first "linked" page
}

// Next says what to open now: "game" (Find my game), "pick" (counter picks, once per champ
// select, when your pick turn starts), "games" (My games, the first time an account is seen,
// so the site remembers the Riot ID), or "" (nothing).
// newlyLinked is true when an account was seen for the first time (to save it).
func (d *Decider) Next(s Snapshot, autoOpen, autoPick bool) (open string, newlyLinked bool) {
	if !s.Connected || s.Account.GameName == "" {
		return "", false
	}
	if d.Linked == nil {
		d.Linked = map[string]bool{}
	}
	key := s.Account.PUUID
	if key == "" {
		key = s.Account.RiotID()
	}
	first := !d.Linked[key]
	if first {
		d.Linked[key] = true
	}
	if s.Phase != "ChampSelect" {
		d.pickDone = false
	} else if s.Pick != nil && s.Pick.MyTurn && !d.pickDone {
		d.pickDone = true
		if autoPick {
			return "pick", first
		}
	}
	if s.Phase == "InProgress" && s.GameID != 0 && s.GameID != d.LastGame {
		d.LastGame = s.GameID
		if autoOpen || first {
			return "game", first
		}
		return "", first
	}
	if first {
		return "games", true
	}
	return "", false
}
