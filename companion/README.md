# League Build Lab desktop companion (Windows)

A small app that sits by the clock. It reads the League client on your PC, so you never type your Riot ID:

- **First time you open League:** it links your Riot account by itself and opens **My games** on the site, with your Riot ID and region filled in.
- **Every game:** when the loading screen starts, it opens **Find my game** and both teams fill in by themselves.
- **Any time:** right-click its icon for *Find my game*, *My last games* or *Open League Build Lab*.

It needs no Riot API key and no sign-in. It only talks to the League client on your own PC (the same local connection tools like Porofessor and Blitz use). The only thing that leaves your PC is the website link it opens in your browser, which holds your Riot ID and region, the same as typing them in.

## Install (for friends)

1. Download **LeagueBuildLab.exe**.
   - If your browser says the file "isn't commonly downloaded", choose **Keep** (in Edge: click **…** then **Keep**, then **Show more** and **Keep anyway**).
2. Double-click it.
3. Windows may show a blue box: **"Windows protected your PC"**. Click **More info**, then **Run anyway**.
   This appears because the app isn't code-signed (a paid certificate). It is only shown the first time.
4. A box says it is installed. Click **OK**.
5. Open League and sign in. The site opens on its own a few seconds later with your account linked.

That's it. It starts with Windows from now on. Its icon is by the clock; click the **^** arrow if you don't see it.

**Turn things off:** right-click the icon. Untick *Open the site when a game starts* or *Start with Windows*.
**Remove it:** right-click the icon, then **Remove from this PC**.

## If something doesn't work

- **The menu stays on "Waiting for League to open…" while League is open:** quit the app (right-click, Quit) and open it again from the Start menu search ("LeagueBuildLab") or `%LOCALAPPDATA%\LeagueBuildLab\LeagueBuildLab.exe`.
- **Your antivirus removed it:** unsigned apps are sometimes flagged. Restore it from the antivirus's quarantine and allow it.
- A log of what it did (no passwords or Riot IDs) is in `%LOCALAPPDATA%\LeagueBuildLab\companion.log`.

## How it works (for developers)

| File | What it does |
|---|---|
| `lcu.go` | Reads the client's lockfile (port and password), calls `/lol-summoner/v1/current-summoner`, `/lol-platform-config/v1/namespaces/LoginDataPacket/platformId` (fallback `/riotclient/region-locale`), `/lol-gameflow/v1/gameflow-phase` and `/lol-gameflow/v1/session`. Builds the site link. |
| `decide.go` | When to open what: *My games* the first time an account is seen, *Find my game* once per game when the phase is `InProgress` (the loading screen). |
| `find_windows.go` | Finds `LeagueClientUx.exe`, reads the `lockfile` next to it; falls back to its command line. |
| `app_windows.go` | Tray menu, settings (`%LOCALAPPDATA%\LeagueBuildLab\settings.json`), copying itself there on first run, *Start with Windows* (`HKCU\...\Run`), removal. |

The site link is `https://fluffynote.github.io/lbl-29pva4mq0w/#me=Name%23TAG&region=euw1&open=game` (or `open=games`). The site saves the Riot ID on that device, clears the link, opens the right tab and runs the lookup (`openFromCompanion` in `app.js`, tested by `test_companion_ui.py`).

Build: `GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -ldflags "-H windowsgui" -o LeagueBuildLab.exe .` Tests: `go test ./...`. The icon and version info are in `rsrc_windows_amd64.syso` (made with `go-winres simply --icon app-icon.png --manifest gui`). The *Companion app* workflow builds the .exe on every change; push a tag like `companion-v0.1.0` to publish it on a GitHub Release.
