# Moving the model to a new patch

## Automatic part (one command)

```
tools/update_patch.sh            # newest Data Dragon version
tools/update_patch.sh 16.25.1    # a specific version
```

It downloads Riot Data Dragon `champion.json` and `item.json` and the League Wiki `Module:ChampionData/data`, then:
1. `tools/update_champions.py` regenerates `data/champion_stats.js` and the roster in `roster.js`. Data Dragon is primary; AD growth comes from the wiki because Data Dragon exports 0. Every value present in both sources is cross-checked and differences are printed (known, expected: Kled's HP, because the wiki counts Skaarl; Jhin's attack-speed growth, which his passive converts).
2. `tools/update_items.py` regenerates `data/items_catalog.js` (every SR legendary, stats only).
3. `tools/update_assets.py` downloads missing portraits and icons as 80×80 WebP.
4. Version labels are bumped (top bar, rail, item patch, Data Dragon links, service-worker cache).
5. `./run_tests.sh`, then builds `Standalone_Demo.html` and `site/` (hosted page + assets).

It prints `UP TO DATE` and stops when nothing changed. `FORCE=1` reruns anyway.

## Manual part (needs judgment)

1. **Read the patch notes.** List changes to modeled champions (`ability_models.js` → `MODELS`), hand-modeled items (`data/items.js`) and role quests (`role_quests.js`).
2. **Ability formulas.** Edit the event `raw()` functions and `VERIFIED` in `ability_models.js`. Verify every number on the wiki. If unsure, don't guess.
3. **Items.** Edit stats and effects in `data/items.js`. Set `model` honestly: `full`, `partial` or `stats`.
4. **Labels.** Update the patch-notes link in `engine.js` `SOURCES`.
5. **Tests.** Update expected numbers only where the patch deliberately changed them, and note why in the test.
6. **Publish.** Upload `site/index.html` (plus any new images under `site/assets/`) to the hosted page.
