# Survive, then respond — continuation milestone (November 7, 2026)

## Goal

Make item decisions more meaningful by connecting **survival of the configured opening burst** to a *conditional opportunity* for your champion to damage the enemy afterward. This is not a full fight, kill prediction or automatic recommendation. The original three-column home interface is **unchanged**; the feature is inside the gold **What changed this fight?** explanation, also linked from Trade-off Lens and Counterattack Inspector.

## User workflow

1. Open `Standalone_Demo.html` or the hosted `index.html`, then click the gold insight banner.
2. Select **Survive, then respond →**. The initial Master Yi vs Veigar scenario compares Wit's End vs Maw.
3. Pick **Basic attacks**, **One Q**, or (for Garen at an eligible level) **One R**.
4. For autos, choose a 1, 2, or 4 second *hypothetical uninterrupted* response window.
5. Set a safety preference: any HP above zero, 100 HP, or 300 HP. This is a **filter chosen by you**, not an attack-prevention rule from League.
6. If the item meets the survival and safety requirements, inspect each discrete attack event and its physical, magic and true-damage components. When both items meet the requirement, switch which one to inspect.

## How it works

- `response_models.js` is a small, independent extension. It replays `engine.js`'s configured incoming spell sequence and checks whether the champion survives (health strictly greater than 0).
- The outgoing **one-hit damage** comes from `offense_models.js`. Attacks are split into previously modeled physical AD, magic on-hit, and Yi true-damage Wuju Style parts, then mitigated with the existing opponent base-stat target model.
- For basic attacks, `engine.js`'s modeled attack rate determines a discrete series with first hit one estimated attack interval after the burst; the app counts only full scheduled attacks within the chosen window. **No new champion statistics or item coefficients were invented.**
- Q / R selections are *isolated modeled hits*, never added to those autos. They are **not time-scheduled casts** and do not imply guaranteed action availability.
- If the current item falls during the opening, its post-burst damage is shown as unavailable, even if the standalone offensive inspector would report a high theoretical hit.
- The new popup's timing, mode and buffer options are local presentation settings; the existing scenario and share-code fields remain unchanged. The active threat, shield preparedness and optional user-specified physical follow-up continue to affect the incoming survival condition.

### Default example (focused 26.21 model)

| Choice | HP after incoming Veigar burst | Model's 2-second response |
|---|---:|---:|
| Wit's End | -126 HP (falls) | No response counted |
| Maw of Malmortius | +121 HP | 2 modeled basic attacks, about 282 damage |

The result means **Maw creates a hypothetical opportunity** in the selected scenario, not that Yi definitely gets two attacks or wins the encounter.

## Scope and limitations

- **Players:** Master Yi and Garen with existing outgoing models. **Threats:** Veigar, Annie, Lux and Ahri. The entire 173-name roster is still selectable, but incomplete matchups do not receive invented numbers.
- Enemy stats use the existing level-scaled base armor and magic resistance without items, runes, special defenses or healing.
- This is **not** a turn-based League combat engine. It excludes crowd control, real cast and attack animations, attack resets, ability cooldowns, movement, overlapping champion attacks, projectiles, spell-dodge outcomes, kill or win probabilities, and enemy attacks after the configured burst.
- Discrete attack scheduling is an intentionally idealized uninterrupted test window. Yi Double Strike, full Alpha Strike bounces, Garen E, and many item passives are incomplete. Every event is labeled as a model estimate.
- **Patch note:** The tested engine is pinned to patch **26.21**. Riot released patch **26.22** on November 4, 2026; the 26.21 numerical model has *not* been upgraded or revalidated for 26.22. See https://www.leagueoflegends.com/en-us/news/game-updates/league-of-legends-patch-26-22-notes/ . This milestone changes **decision logic**, not live patch data.

## Tests

- `node test_response_models.js` — 1,440 systematic scenario combinations plus targeted cases for death gating, shields unavailable, no W, alternate AP, player/offense models, damage parts, and non-mutation.
- `python test_response_ui.py` — Chromium checks for pixel-identical original homepage, 1/2/4-second control behavior, abilities, individual hit detail, shield-state changes, both item events, Garen R, 173-name selector, unsupported matchups, mobile overflow, and inline standalone demo.
- All previous `test_*.js` and the existing `test_*_ui.py` suites were rerun successfully on this continued project.
- PWA service worker cache advanced to `lbl-experiment-v12-response-window` and now precaches the new module. The Windows launcher and manifest are unchanged.

## Next priorities

1. Align the static combat data and test fixtures with the now-current patch before making patch-accurate recommendations.
2. Expand genuine champion attack/cast sequencing, item passives and enemy counterplay only with sourced mechanics and explicit timing assumptions.
3. Retain the current simple homepage; deeper controls should remain optional.
