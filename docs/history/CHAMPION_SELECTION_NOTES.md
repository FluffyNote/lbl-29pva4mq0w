# League Build Lab — Champion Selection (November 3, 2026)

## Source of truth and preserved UI

Continues directly from `League_Build_Lab_Uncapped_AP_Encounters_Website.zip`. The existing three-panel Lab, intro, item selectors, Threat Window, Decision Evidence, Notebook, share/import, app icons, PWA installation metadata and Windows starter are preserved. `index.html` remains byte-for-byte unchanged; the stylesheet only appends focus/hover styles on existing champion cards. In the header, **both champion portraits/names are keyboard/tap/click selectors** and have tiny chevron cues. No additional homepage panel is added.

## Supported champions, *not* a full-roster simulator

| Side | Champion | What is modeled | What is deliberately excluded |
|---|---|---|---|
| You | Master Yi | Original level-based base stats, one selected Meditate reduction, estimated continuous autos with Wuju Style and Highlander | Real attack animations, Double Strike, Alpha Strike, healing, full abilities and item procs |
| You | Garen | Level-based HP, MR, armor, AD, attack speed, items and simple basic-auto sample | Courage's passive resists, active shield/reduction, Q/E/R, Perseverance healing, crit, attack resets |
| Enemy | Veigar | Q/W and R direct damage, R missing-HP scaling; unlimited finite nonnegative total AP input | Full passive accumulation from farming, runes, item actives |
| Enemy | Annie | Direct Q/W/R impact and R passive percentage magic penetration | Tibbers follow-up damage, stun, item/rune effects |
| Enemy | Lux | Direct Q, E detonation, and R; real E is displayed in second damage slot (NOT W) | W Prismatic Barrier shielding, Illumination, CC, follow-up and item/rune effects |

Garen level 1 stats: HP 690 (+98 growth), MR 32 (+1.55), armor 38 (+4.2), AD 69 (+4.5), base AS 0.625 (+3.65%); sources: https://wiki.leagueoflegends.com/en-us/Garen and https://wiki.leagueoflegends.com/en-us/Champion_statistics .

Lux spell direct damage snapshot: Q 80/120/160/200/240 (+75% AP); E 65/115/165/215/265 (+80% AP); R 300/400/500 (+120% AP). Source: https://wiki.leagueoflegends.com/en-us/Lux . **Lux's W deals no damage**: the stored second-slot `w` boolean and `wRank` correspond to *E* while Lux is selected; the UI and event timeline say E. This preserved older save-code shape without allowing fabricated W damage.

New player and opponent fields are stored in last scenario, Notebook, share code and imported scenario. Older saves without player use Master Yi. If an unknown player/enemy ID is imported, it falls back to Master Yi/Veigar.

## PWA update fix

The previous service worker cached the whole site with a cache-first strategy, which could retain an older UI and old `app.js`. The version `lbl-experiment-v6-champion-select` takes control with `skipWaiting`/`clients.claim` and fetches site HTML/CSS/JS from network first, falling back to cache when offline. If an older install remains, reload the site while online, then reopen the installed app. The standalone `.html` download is independent from the PWA cache.

## Verification

Original numerical checks: `test_engine.js`, `test_discovery.js`, `test_decision.js`, `test_encounters.js`.
New: `test_champions.js` (Garen stats, Lux Q/E/R, six pairings, unbounded AP) and `test_champion_ui.py` (both selectors, keyboard, responsive views, event-click, missed E, Notebook, sharing, Threat Window). Legacy browser tests were adjusted to compare the approved layout outside the tiny selector header region and still exercise original popups.

Not a live-patch synced client and not a win probability or ranked item recommendation. Formula snapshot is labeled 26.21. Future work: validated additional champion ability plugins, consistent enemy skill-level control, full item/rune interaction coverage and automated patch-sync checks. Do not enable unsupported champions simply to inflate the roster number.
