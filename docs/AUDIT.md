# Audit — League Build Lab v2.1 (Dec 12, 2026)

## Test results

All **46 of 46** suites pass (31 Node, 15 browser Playwright suites in Chromium).

**Full bug hunt (Dec 12, 2026):** every one of the 173 champions as you against every one of the 173 as the enemy, at levels 3, 11 and 18 (89,787 fights); every item in five matchups; every analysis panel for every enemy; every champion with all its defenses and all survival runes on. No crash, no NaN or infinite number, no negative damage. In the browser, every button and popup on desktop and phone: no page errors, no broken pictures, no sideways scrolling, no "undefined" or "NaN" text. The one finding that looks odd but is correct: with Guardian Angel, dying and reviving can end with more health than barely surviving. The full run passed on Dec 12, 2026, after all 173 enemies were modeled. `test_all_threats.js` runs every enemy model at every option value and level 1–18 (6,088 scenarios, all finite and non-negative), the `test_v21_batch*.js` suites hand-check formulas for each batch against the wiki's 26.24 ability data, and `test_all_threats_ui.py` picks every one of the 173 enemies in the browser.

| Suite | Covers |
|---|---|
| `test_engine.js`, `test_encounters.js`, `test_discovery.js`, `test_decision.js` | Original survival maths, encounters, discoveries, decision evidence. The default fight still reproduces its v1 numbers: −126 HP with Wit's End, +121 HP with Maw. |
| `test_ability_models.js`, `test_champions.js`, `test_full_roster.js` | Threat models, the legacy 26.21 fixture, the 173-champion roster, Riot import rules. Imports never store AD growth 0 and never accept an older patch. |
| `test_inventory_context.js`, `test_role_quests.js`, `test_role_quest_audit.js` | Build slots, Mid-only boot question, Top level 20, Bot seventh slot. |
| `test_my_damage.js`, `test_my_damage_ui.py` | Your full combo for all 173 champions × 5 opponents × 3 levels: finite, non-negative, items scale it, missing-health effects work. |
| `test_sequence_conditions.js`, `test_offense_models.js`, `test_tradeoff_models.js`, `test_response_models.js` | Deeper popups and their gating. |
| **`test_v2_mechanics.js`** (new) | Patch data, the penetration order, enemy items, uncapped AP, all 23 threats at levels 1, 6, 11 and 18, physical vs MR, spell shield, Guardian Angel and Zhonya's (held spells), Mid Tier 3 shield, legality (Lifeline, starters, legendaries, repeatable components), survival threshold, breakpoint, legal-only suggestions with reasons, discoveries, gating of unverified growth. |
| `test_ui.py`, `test_champion_ui.py`, `test_full_roster_ui.py`, `test_modular_ui.py`, `test_inventory_ui.py`, `test_role_quests_ui.py`, `test_role_quest_audit_ui.py`, `test_sequence_ui.py`, `test_tradeoff_ui.py`, `test_offense_ui.py`, `test_response_ui.py` | Existing browser flows, updated where v2 deliberately changed behaviour. Each change is commented in the test. |
| **`test_v2_ui.py`** (new) | Patch label, per-threat spell chips and ranks, bonus-AD threats, enemy penetration changing the result, one-Fatality rule, picker legality (an illegal pick is refused with its reason), Zhonya's timing control, a v1 share code keeping its old result, no horizontal overflow on a 390 px phone. |

I also checked the following by hand:
- Desktop (1600 px) and mobile (390 px) screenshots of the default fight, a Zed fight with advanced options open, and the item picker.
- The service worker installs and caches 20 files, and the app reloads and calculates fully **offline** from `http://localhost`.
- The standalone HTML opens from `file://` with no errors. The only console messages are blocked portrait and icon images, which load when online.

### Deliberate behaviour changes reflected in old tests
- **Zed and Ahri as your champion are now playable**, because their base stats are bundled. Tests that used them as "unsupported" now use Aatrox or Locke.
- **Ahri has five timeline events** because E (Charm) is modeled. Old share codes keep E off.
- **Item counts and tradeoff wording changed** from "N of 11 modeled items" to "N of 54 legal items".
- **Historical pixel comparisons** against earlier release ZIPs are skipped when those ZIPs aren't present. They weren't in the handoff, and the homepage now evolves by design. The functional checks in those tests still run.

## Bugs found and fixed
1. **Null-Magic Mantle** gave 25 MR. Correct: 20.
2. **The live Riot import stored attack-damage growth as 0** for every champion, because Data Dragon reports 0. That silently under-stated auto damage.
3. **Master Yi Q used 70% AD.** It is 60% since 26.23.
4. **Maw and Hexdrinker always used melee values,** even for ranged champions.
5. **Ahri's E damage was missing** from her combo.
6. **Mid quest Tier 3 boots** granted stats only. The Chainlaced Crushers and Armored Advance shields, plus Steelcaps and Armored Advance plating, were missing.
7. **Penetration and lifeline values were hard-coded** per item, instead of coming from data and following the game's order.
8. **Guardian Angel and Zhonya's could "survive" any burst,** because hits landing during stasis or revive were simply deleted. The enemy now holds those spells.
9. **The `damageProfile` analysis** crashed when given state instead of a simulation. It now has a clear contract and is tested.
10. **The Garen Courage condition** was a redundant expression. It is simplified, with the rule (reduces all damage) documented.
11. **The trade-off popup and suggestions** could show items that conflict with the rest of your build. Now legal only.
12. **Restored or shared states** could carry spell ranks that are impossible for the new threat. They are now reset to that threat's legal defaults.

## Verified against patch 26.24
- **Champion base stats, growths, attack speed and range:** Data Dragon 16.24.1 for all 173 champions, with AD growth from the wiki's `Module:ChampionData/data`. Every value present in both sources was cross-checked: all match except Kled's HP (the wiki adds Skaarl) and Jhin's attack-speed growth (0 in-game; his passive converts it). The 10 rows previously taken from the wiki, including Syndra 583 HP and Talon 36 MR, match Data Dragon exactly.
- **Item catalog:** every hand-modeled item's stats and cost match Data Dragon 16.24.1. The 74 catalog items take their numbers straight from Data Dragon's stats block.
- **Ability formulas for the 28 threats** were checked (the v2.1 additions Akali, Katarina, Lee Sin, Ezreal and Caitlyn against the wiki's 26.24 ability data templates) against current wiki pages and the 26.22–26.24 patch notes. Veigar, Lux and Ahri are unchanged since 26.21. Annie's Tibbers summon hit is unchanged; only his aura changed, and that isn't modeled. Viktor R and Darius passive were updated.
- **Role quests:**
  - Top: level 20, 35%-max-HP Teleport shield.
  - Mid: +8% AP and bonus AD, free Tier 2→3 boot upgrade.
  - Bot: seventh boots-only slot, +300 gold.
- **Tier 3 boots:**
  - Chainlaced Crushers: 25 MR; 100–200 + 8% bonus HP magic shield.
  - Armored Advance: 35 armor, −10% basic-attack damage, physical shield.
  - Spellslinger's Shoes: 20 + 8% magic pen.
  - Gunmetal Greaves: 45% AS.
- **Penetration and lethality rules:** lethality is full flat pen with no level scaling (since V14.1).
- **Item stats** for every item in `data/items.js`, plus these mechanics: Maw, Hexdrinker, Sterak's, Shieldbow, Kaenic, Banshee's, Verdant Barrier, Edge of Night, Zhonya's, Guardian Angel, Death's Dance, Force of Nature, Jak'Sho, Spirit Visage.

## Not verified or not modeled
These are documented in the app's Method page too.
- **All 173 enemies have an ability model.** Each model's notes say on screen what is included and what is excluded (for example pets such as turrets or ghouls, or ally-dependent passives); where an exclusion makes the total a lower bound, the note says so, and averaged parts (crit, Udyr/Jayce six-rank spreads) are marked approximate. The generic basic-attacks-plus-your-numbers path remains as a fallback and is still tested.
- **v2.1 threat assumptions:** Akali and Katarina assume AP builds (AD ratios use base AD; Death Lotus physical part is 0). Ezreal and Caitlyn assume AD builds without crit items (no AP ratios, no crit scaling). Lee Sin's Flurry autos and R collision bonus are excluded.
- **Approximations**, marked * on the timeline:
  - Passive procs of Brand, Zoe, Vex, Diana, Ekko, Zed, Talon and Kha'Zix.
  - Zoe Q distance (uses a selected range).
  - Zed: one shuriken only; shadow swaps are not modeled.
- **Runes:** only the ones that change your survival are simulated, and only when you pick them: Aftershock (needs you to immobilize the enemy; pick when), Guardian (threshold checked per hit; on a lethal hit the shield absorbs that hit), Bone Plating, Second Wind (one activation from the first hit), Conditioning (after 12 minutes), Revitalize (the extra 10% below 40% health is not counted), Overgrowth stacks, Nullifying Orb, the Perfect Timing stopwatch and the health shards. Damage runes and the enemy's runes are not counted.
- **Your champion's own defenses:** all 173 champions were checked; 116 have tools you can switch on (shields, damage reduction, resists, heals, untargetable windows, spell shields, health floors, revives). The other 57 have nothing in their kit that reduces damage in a short fight, so their list is empty on purpose. Each tool's note gives its numbers. Approximate ones say so: Zac's revive ignores enemies killing his blobs, Mordekaiser's shield counts only damage he takes, Trundle's steal uses the enemy's level stats, Kled's Skaarl uses the wiki's combined health.
- **Pets and damage over time** now counted for the seconds or counts you choose (each is an option on screen): Heimerdinger turrets, Yorick's Mist Walkers and Maiden, Zyra's plants, Annie's Tibbers, Ivern's Daisy, Bard's meeps, Naafiri's Packmates (the wiki marks their damage formula as a placeholder, so it is an estimate), Urgot's Echoing Flames, Brand's Ablaze burn, Lillia's Dream Dust, Darius' Hemorrhage, Twitch's Deadly Venom, Amumu's Cursed Touch and Lulu's Pix AP ratio. Healing that only happens after the last enemy hit is not added to your final health.
- **New item effects:** Protoplasm Harness Lifeline (bonus health as a 5-second shield plus the heal over 5 s), Locket of the Iron Solari's Devotion shield (pick when you press it), Winter's Approach Awe health. Rod of Ages counts its purchase stats only (Timeless stacks are not assumed).
- **Summoner spells:** Barrier, Heal and Exhaust (on the enemy) can be timed in Advanced assumptions. Flash and Ghost help you dodge, which a damage test cannot model.
- **Item catalog** now also has epic components (Kindlegem, Phage, Seeker's Armguard...) and lane/support starters (Doran's Bow, Cull, the support item line), all with pictures.
- **Every Summoner's Rift item is covered** (checked against Riot's Data Dragon and the League Wiki's item list for 26.24): 190 items that go in an item slot (legendaries, components, basic items, lane, jungle and support starters, all with pictures), 15 boots in the boots slot (tier 1, the seven tier 2 boots and their seven tier 3 upgrades), and the consumables that change a fight (Health Potion, Refillable Potion, Elixir of Iron). Left out on purpose: wards and trinkets, Control Ward, Elixir of Sorcery and Elixir of Wrath, and Cappa Juice (none of them change damage you take); items only certain champions get (Kalista's Black Spear, Gangplank's upgrades, Pyke's Your Cut, Fiddlesticks' Scarecrow Effigy); turret and minion "items" (not bought by players); rune-granted items (Slightly Magical Boots, Triple Tonic elixirs, Biscuits); ARAM-only Guardian items and Arena variants.
- **Catalog items (132) are "stats only"**, as are these hand-listed ones: Doran's items, Dark Seal, Abyssal Mask, Mercurial Scimitar, Hollow Radiance, Thornmail, Randuin's, Frozen Heart, Dead Man's, Sunfire, Unending Despair, Iceborn, Heartsteel, Seraph's. Their passives are not counted.
- **Partly modeled items:**
  - Death's Dance: the delay is modeled; the cleanse on takedown is not.
  - Cryptbloom and Shadowflame: penetration only.
  - Spirit Visage: shield power only; no healing.
- **Out of scope:**
  - Positioning, dodging, crowd control, cast-time variance, healing, cooldowns between fights, kill probability.
  - Item stat rows that the wiki lists "per level" (for example Kaenic "+185 HP per level"). Base stats are used. This is an open question; check it in-client.
  - The enemy's own items beyond the penetration and amplification presets.
  - **Your** champion's abilities, other than Master Yi Meditate and Garen Courage.
- **Patch freshness.** Data (stats, roster, catalog, images) updates automatically every week after tests pass. Hand-built ability and item formulas are re-checked against the patch notes during that run; until then the app shows a banner if Riot's live version is newer.
