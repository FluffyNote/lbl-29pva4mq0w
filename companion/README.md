# League Build Lab desktop companion (Windows)

A small app that sits by the clock. It reads the League client on your PC, so you never type your Riot ID. **Click its icon to open the app window**: it shows the version, what it sees in League, and the main choices (import automatically or only when you press *Import now*, accept matches automatically, follow champ select), plus **Copy a report** if something doesn't work.

- **First time you open League:** it links your Riot account by itself and opens **My games** on the site, with your Riot ID and region filled in.
- **Champ select, for everyone, whatever the pick order:** as soon as champ select starts, the site opens on **Full draft** and follows the draft as people hover and lock in: your position, your teammates (premades' hovers count) and the enemies so far. Each suggested pick is scored on three things together: your lane opponent, how it fits your team, and how it fights the whole enemy team. Once you lock in, it switches to **Enemy team**: their threats and the plan for each lane, updating as the last enemies pick.
- **One tab:** once the site has been opened by the app, that tab listens to the app on your PC (only the site's own address can), so each new champ select or game updates the same tab instead of opening another. If no site tab is open, it opens one. Chrome or Edge may ask once to let the site "access other apps and services on this device": choose **Allow**.
- **Accept matches automatically:** off unless you turn it on in the app window (or on the phone page).
- **From your phone:** open the app window, press **Use from my phone** and scan the QR code with your phone's camera (phone and PC on the same Wi-Fi). The phone page shows **Accept** / **Decline** when a match is found (the phone buzzes), and in champ select it lets you search, ban, pick and lock in, with a button for the suggested picks. In the lobby you can choose your first and second lane and press **Find match** (or **Stop looking**). In champ select you can ask a teammate to swap lanes or pick order, and accept or decline their asks. Under **Runes and spells** you can also change your loadout from the phone during champ select: swap D and F summoner spells, use a suggested rune page (this draft's page and the pages high-rank players use most), switch to one of your own pages, change any rune before using it, add the suggested item set and choose a skin you own. Every action is a button you press: it never accepts or picks for you. The first time, Windows asks whether to allow League Build Lab on networks: choose **Allow** for private networks. On newer Android, if scanning opens Chrome's settings, allow **Nearby devices** (Local network) for Chrome and scan again, or type the address shown under the code into another browser. Add the page to your phone's home screen for one tap next time.
- **Lock in → runes, items and spells:** when you lock in, it puts a rune page (named "LBL: Champion Position"), an item set and your summoner spells for that game into the client. The item set comes from the site's build logic for your team and theirs (it asks the open site tab; with no tab open it uses the site's high-rank builds). The rune page is the one high-rank players use most with that champion in that position. Spells follow your position (Flash plus Teleport top, Smite jungle, Ignite mid, Heal bot, Ignite support), and Flash stays on the key you use. It only replaces its own "LBL:" page and set, never yours; if all your rune pages are full, delete one in the client. In the app window choose **Import when I lock in** or **Only when I press Import** (then press *Import now*, on the PC or the phone, whenever you want).
- **Right lanes at the loading screen:** your team is placed by the positions League gave each player in champ select, not guessed. Once the game is running, the game's own live data (official, on your PC) gives both teams' positions, and the site corrects the enemy lanes, so off-role picks like a bot-lane Mel or a top Ezreal end up in the right place.
- **Share the plan with your team (Flex):** once the game starts, the app window and the phone page show **Copy the link for my team** / **Share the plan with my team**. Send the link to your premade: everyone who opens it sees the same plan on the site (both teams by lane, every lane matchup, their threats) and taps their own champion to get counter picks for their lane. No account and no sign-up; the site's Enemy team page also has a **Share this plan with my team** button.
- **After the game:** a short check of your game against the plan, in the app window and on the phone: deaths within a minute of a red warning, deaths before 14 minutes, farm a minute, gold you held instead of spending, the planned items you built, and vision. It picks the one thing to fix first. It only uses your own game's live data and the item plan from champ select.
- **Live tips in game:** from the game's own live data (official, on your PC): your lane opponent hitting 6 before you, level gaps, finished items, when two or more of a team are dead, when you have gold to back. Only things you can already see in your game (your screen and the scoreboard); never enemy cooldowns or spell timers. They show in a small box on the site tab, on the phone page and in the app window.
- **Every game:** when the loading screen starts, it opens **Find my game** and both teams fill in by themselves.
- **Any time:** right-click its icon for *Suggest my pick*, *Find my game*, *My last games* or *Open League Build Lab*.

It needs no Riot API key and no sign-in. It only talks to the League client on your own PC (the same local connection tools like Porofessor and Blitz use). The only thing that leaves your PC is the website link it opens in your browser, which holds your Riot ID and region, the same as typing them in.

## Install (for friends)

1. Download **LeagueBuildLab.exe**.
   - If your browser says the file "isn't commonly downloaded", choose **Keep** (in Edge: click **…** then **Keep**, then **Show more** and **Keep anyway**).
   - If you got **LeagueBuildLab.zip**, right-click it, choose **Extract All**, then open the folder it makes.
2. Double-click **LeagueBuildLab.exe**.
3. Windows may show a blue box: **"Windows protected your PC"**. Click **More info**, then **Run anyway**.
   This appears because the app isn't code-signed (a paid certificate). It is only shown the first time.
4. A box says it is installed. Click **OK**.
5. Open League and sign in. The site opens on its own a few seconds later with your account linked.

That's it. It starts with Windows from now on, and **it updates itself**: it checks for a new version every 15 minutes and installs it on its own (never during champ select or a game; the app window also has a **Check for updates** button), so you never download it again. Its icon is by the clock; click the **^** arrow if you don't see it.

**Turn things off:** right-click the icon. Untick *Suggest picks when it's my turn*, *Open the site when a game starts* or *Start with Windows*.
**Remove it:** right-click the icon, then **Remove from this PC**.

## If something doesn't work

- **The menu stays on "Waiting for League to open…" while League is open:** quit the app (right-click, Quit) and open it again from the Start menu search ("LeagueBuildLab") or `%LOCALAPPDATA%\LeagueBuildLab\LeagueBuildLab.exe`.
- **Your antivirus removed it:** unsigned apps are sometimes flagged. Restore it from the antivirus's quarantine and allow it.
- A log of what it did (no passwords or Riot IDs) is in `%LOCALAPPDATA%\LeagueBuildLab\companion.log`.

## How it works (for developers)

| File | What it does |
|---|---|
| `lcu.go` | Reads the client's lockfile (port and password), calls `/lol-summoner/v1/current-summoner`, `/lol-platform-config/v1/namespaces/LoginDataPacket/platformId` (fallback `/riotclient/region-locale`), `/lol-gameflow/v1/gameflow-phase`, `/lol-gameflow/v1/session` and `/lol-champ-select/v1/session`. Builds the site link. |
| `decide.go` | When to open what: *My games* the first time an account is seen, *Full draft* once per champ select when your pick turn starts, *Find my game* once per game when the phase is `InProgress` (the loading screen). |
| `find_windows.go` | Finds `LeagueClientUx.exe`, reads the `lockfile` next to it; falls back to its command line. |
| `update.go`, `update_windows.go` | Self-update: every 15 minutes (and when you press Check for updates in the app window) it reads this repository's Releases, and if a `companion-vX.Y.Z` release is newer it downloads `LeagueBuildLab.exe` (checked against GitHub's SHA-256 digest), swaps it in and restarts. Skipped during champ select and games. |
| `hub.go` | The same-tab link: a tiny server on `127.0.0.1:47811` (this PC only; only the site's origin may read it). The tab long-polls `/wait?after=N`; the app hands over the link's `#part`. |
| `phone.go`, `phone.html` | Phone control on port 47812 of this PC: a page at `/p/<secret>/` (the secret is only shown on this PC, at `/pair`, as a QR code). It reads ready check and champ select, and on your tap calls `ready-check/accept` / `decline`, `PATCH session/actions/{id}` (choose) and `actions/{id}/complete` (lock in), only for champions the client says you can use. In champ select it also reads `/lol-perks/v1/pages` and sets runes (`PUT /lol-perks/v1/currentpage`, or a new "LBL:" page), spells (`PATCH session/my-selection`) and the item set, each on your tap (`loadout.go`). |
| `import.go` | Lock-in import: `/lol-perks/v1/pages` (replaces only its own `LBL:` page), `/lol-item-sets/v1/item-sets/{summonerId}/sets` (keeps every other set), `PATCH /lol-champ-select/v1/session/my-selection` for spells. The plan comes from the open tab (`companionPlan` in `app.js`, asked through `hub.go`), or from the site's `data/meta_builds.js`. |
| `panel.go`, `panel.html` | The app window at `http://127.0.0.1:47811/panel` (this PC only; buttons only work from that page). |
| `livegame.go` | Lanes: your team's positions from champ select go with the Find my game link (`you=bot:18,...`); then `https://127.0.0.1:2999/liveclientdata/playerlist` (the game's official Live Client Data) gives both teams' positions, sent to the tab as `#lanes=1&you=...&them=...`. |
| `tips.go` | Live tips from `/liveclientdata/allgamedata`: only what the player can see (levels, finished items, who is dead, their own gold). |
| `app_windows.go` | Tray menu, settings (`%LOCALAPPDATA%\LeagueBuildLab\settings.json`), copying itself there on first run, *Start with Windows* (`HKCU\...\Run`), removal. |

The champ select link is `#pick=1&role=mid&allies=103,64&enemies=238,122` (Riot champion ids). The game link is `https://fluffynote.github.io/lbl-29pva4mq0w/#me=Name%23TAG&region=euw1&open=game` (or `open=games`). The site saves the Riot ID on that device, clears the link, opens the right tab and runs the lookup (`openFromCompanion` in `app.js`, tested by `test_companion_ui.py`).

Build: `GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -ldflags "-H windowsgui" -o LeagueBuildLab.exe .` Tests: `go test ./...`. The icon and version info are in `rsrc_windows_amd64.syso` (made with `go-winres simply --icon app-icon.png --manifest gui`). The *Companion app* workflow builds the .exe on every change; push a tag like `companion-v0.2.1` to publish it on a GitHub Release; every installed copy then updates itself to it.
