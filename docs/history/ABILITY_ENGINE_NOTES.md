# Modular Ability Engine — League Build Lab, patch 26.21

This update builds on `League_Build_Lab_Full_Roster_Website.zip`. The **default, original homepage is visually unchanged**; all 173 champions remain selectable. The 4 enemy combat profiles are Veigar, Annie, Lux and Ahri. Offline player models remain Master Yi and Garen, with additional Riot base statistics available online when the pinned Data Dragon source loads. Unmodeled champions never receive made-up spell damage.

## Engine separation

- `ability_models.js` is a UMD registry containing one explicit, auditable model per supported **opponent**. Each model provides champion display metadata, notes, optional magic penetration, a compact damage-slot mapping, and ordered hit events.
- `engine.js` is the generic event simulator: champion base stats, shields, damage-type resistance, selected Meditate, survival breakpoints, comparisons and decision evidence. It no longer contains individual opponent Q/W/R formula branches.
- Each hit event has `{id, stateKey, time, title, damageType, raw(currentHp,maxHp)}`. Its `stateKey` associates multiple hit events with one selected spell. Supported types are `magic`, `physical`, and `true`; only magic hits currently interact with the **magic-only** item shields modeled here. Mechanics such as all-purpose shields must be introduced explicitly rather than treated as magic shields.
- Damage events are evaluated in order against *current* remaining HP. Veigar R keeps its missing-HP interaction. Annie's magic penetration is applied by her profile. Lux's E correctly occupies the second damage slot (not her nondamaging W).
- The original app uses these event records to show clickable timeline points and explanatory comparisons. Ahri's Q return has ID `Q_RETURN` and the same `stateKey` (`q`), allowing a single toggle to remove both events. Decision Evidence likewise creates only one "Q misses" control.

## New test matchup: Ahri

Patch-26.21 tooltip formulas (damage from one selected sequence only):

| Event | Modeled effect |
| --- | --- |
| Q outgoing | `[35,60,85,110,135] + 50% AP` magic |
| Q returning | Same amount **true** damage; assumed to hit |
| W | `1.8 × ([40,60,80,100,120] + 40% AP)` magic, **all three** fox-fires assumed to strike the same target (40% damage for each subsequent hit) |
| R | `[75,125,175] + 35% AP` magic for **one cast** only |

**Not modeled:** Ahri E Charm; movement, dodges, cast timing changes, target switches, healing, ability and item/rune procs, second/third R casts, R refreshes. The W and Q assumptions are deliberately optimistic and do not constitute likely fight outcomes. Player passives beyond the two focused player models are also excluded. The app labels all these exclusions.

References: [Ahri / League Wiki](https://wiki.leagueoflegends.com/en-us/Ahri), [26.21 Ahri tooltip data](https://lol.source.gs/champions/ahri/), [Riot patch 26.21](https://www.leagueoflegends.com/en-us/news/game-updates/league-of-legends-patch-26-21-notes/).

## How to add an opponent model

Create a new entry in `MODELS` in `ability_models.js`, not a new conditional inside `simulate()`. Provide model `spellKeys`, `spellNames`, `slotLabels`, `notes` and `events` returning typed hit objects. For damage that depends on current target HP, compute in `raw(hp,maxHp)`; it is invoked at the correct event time. Add a source/reference, per-rank numeric fixtures, unit tests, and a browser interaction test. Do not mark a champion fully modeled until the supported hit sequence and exclusions are explicit.

## Validation

`node test_ability_models.js` checks **180 frozen original-simulator outputs** across Veigar, Annie and Lux (2 players × 3 enemies × 3 AP values × 2 starting-health percentages × 5 items), Ahri's magic/true distinctions, magic-only shield behavior, missing-Q toggle, and high-AP ranges. The existing numerical tests still run. `python test_modular_ui.py` checks the original homepage pixel-for-pixel against the previous ZIP and tests selectors, evidence, AP, save/load, mobile and unsupported champions.

The 173-hero selection catalog is **not** an all-hero ability simulator. Item catalog remains focused on twelve items; other item passives and real-time fight probability are not included. No claim of live-game damage validation is made.
