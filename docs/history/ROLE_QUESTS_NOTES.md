# Role Quests — quest-aware experiment (7 November 2026)

## Using it

Open `Standalone_Demo.html` (or the PWA) and select the **Role quests** control below Advanced assumptions in the original left-hand Fight Conditions panel. Choose **your assigned position** and **enemy's assigned position**, tick **Quest completed** if the reward is already active, and optionally select their **equipped Tier 2 boots**. Completed mid quests automatically upgrade the selected boots in the model; uncompleted quests do not.

At Top with quest complete, the level slider extends from 18 to **20**. The model does not invent your level from the quest's +600 XP or the later +11% XP rate; set your observed level explicitly. If you have *just arrived with empowered Teleport*, enable the shield checkbox (35% of max HP, lasting 10 seconds in the game). This is an explicit scenario assumption, not an automatic always-on buff.

For an enemy midlaner whose quest is complete, the existing AP field is interpreted as AP **before** the +8% quest bonus. This avoids double-counting the reward. For example, 2,500 AP in that input becomes 2,700 modeled AP. No AP cap is restored for stacking champions. If you only know the *post-quest* total, divide it by 1.08 before entering it.

## Role rewards covered

| Position | Completion threshold | Reward in the 2026 game | Combat-engine effect |
| --- | --- | --- | --- |
| Top | 1,200 points | +600 XP, +11% XP gain, +80 XP per champion takedown; max level 20; Unleashed Teleport (390s) or empowered TP with 35% max-HP shield lasting 10s | Level 19/20 base-stat growth; explicit active TP shield (all damage types). XP/teleport movement not simulated. |
| Jungle | 35 pet treats | Primal Smite; +10 gold and XP per large camp, 4% movement speed in jungle/river, 8% out of combat | Displayed; no arbitrary damage or level buff |
| Mid | 1,350 points | +8% bonus AD and +8% AP; Tier 2 boots upgraded free to Tier 3 | Bonus item AD multiplied by 1.08; enemy spell AP multiplied by 1.08 when completed; selected boots' modeled base combat stats and magic penetration |
| Bot | 1,350 points | +300 gold, +2 gold per minion, +40 gold per champion takedown; boots move into dedicated role slot | Displayed; full seven-item build inventory not yet supported |
| Support | 800 support quest points | Upgraded support item; Control Wards in quest slot, reduced to 40 gold | Displayed; effect passives/wards not represented as combat damage |

The chosen boot is **additional equipped gear** on top of the single item being compared; it is *not* charged again in the experimental item-difference metric. If no boots are selected, the model adds no boots. Only these directly relevant boot effects are currently calculated: MR/armor from Mercury's Treads/Chainlaced Crushers and Plated Steelcaps/Armored Advance, attack speed from Berserker's/Gunmetal, flat and percentage magic penetration from Sorcerer's/Spellslinger's. Other boots' movement/haste/lifesteal/passive/conditional effects are disclosed but not simulated. The special Chainlaced Crushers and Armored Advance post-damage shields are **not** modeled; neither are the effects of Immortal Path or Swiftmarch.

Both player and enemy role settings survive browser save, notebook and share/import codes. Default role is **Not specified**, so all legacy scenarios remain unchanged.

## Important limitations

- Only Summoner's Rift with assigned-position quests. Role selection is based on champ select, not the champion's stereotype.
- Quest progression is manually marked completed or pending; there is no per-game quest timeline, lane-location tracking, or estimated completion time.
- The game has moved to patch **26.22**, but **the champion/item combat model stays pinned to 26.21**. The role quest rewards were researched with later official quest changes and current reference data; this does not certify current combat balance.
- Mid AP input is specifically *pre-quest* AP when the enemy quest is complete. The app does not currently have a full player AP inventory/stat panel.
- Stats beyond 18 are calculated from the champion level-growth formula. Ability ranks still cap at their normal ranks (the code does not invent new rank 6 abilities).
- Full item passives, buffs (such as on-hit skill effects), shields and positioning remain out of scope for many matchups. In particular, the optional Top teleport shield is a ready-to-absorb counterfactual; cooldown and actual 10-second expiration are not tracked.
- Shield Reliability can suppress ready shields for stress-testing. Item-specific evidence removes item shields without accidentally removing a manually enabled Teleport shield.

## Sources

- Riot Games, [Patch 26.1 notes](https://www.leagueoflegends.com/en-us/news/game-updates/patch-26-1-notes/) (quest launch).
- Riot Games, [Patch 26.11 notes](https://www.leagueoflegends.com/en-gb/news/game-updates/league-of-legends-patch-26-11-notes/) (mid +8% AP/bonus AD).
- [League of Legends Wiki, Role Quests](https://wiki.leagueoflegends.com/en-us/Role_Quests) (later adjustments through patch 26.19).
- [League of Legends Wiki, Champion statistic](https://wiki.leagueoflegends.com/en-us/Champion_statistic) (level-growth formula).
- [Spellslinger's Shoes](https://wiki.leagueoflegends.com/en-us/Spellslinger%27s_Shoes), [Chainlaced Crushers](https://wiki.leagueoflegends.com/en-us/Chainlaced_Crushers), [Armored Advance](https://wiki.leagueoflegends.com/en-us/Armored_Advance), [Gunmetal Greaves](https://wiki.leagueoflegends.com/en-us/Gunmetal_Greaves) (Tier 3 stats).

## Tests

```
node test_role_quests.js
python test_role_quests_ui.py
```

Eleven prior JavaScript numerical test suites were rerun, and the browser tests cover quest toggles, level cap, mid AP and boots, notebook/share, mobile and standalone. Rebuild the standalone demo with `python build_standalone.py` after code changes.
