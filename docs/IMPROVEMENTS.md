# What changed in v2 (patch 26.24)

## v2.4 — every item (Dec 13, 2026)

- The item list now has **every Summoner's Rift item** that goes in an item slot (190, all with pictures): basic items like Faerie Charm and Sapphire Crystal, Tear, Mejai's, Forbidden Idol, Scout's Slingshot, the three jungle pets and the full support item line.
- **Tier 1 Boots** join the boots slot.
- New **Your consumables** panel: Health Potion and Refillable Potion (timed) and Elixir of Iron (+300 health).

## v2.3 — bug hunt and hands-free updates (Dec 12, 2026)

- **Bug hunt:** all 173 × 173 matchups at three levels, every item, every panel, every defense and rune, and every button on desktop and phone. Nothing broken was found; the results are in AUDIT.md.
- **Missing pieces added:** 45 items (epic components, Doran's Bow, Cull, the support item line) with pictures, and the summoner spells Barrier, Heal and Exhaust.
- **Hands-free updates:** on GitHub Pages the site checks Riot's public Data Dragon every day and updates champion stats, new champions, items and pictures by itself. It also checks the League Wiki every day: if a champion's ability numbers change, that champion shows a "re-check pending" warning until the formulas are re-verified. Tests run before every publish.

## v2.2 — everything that was missing (Dec 12, 2026)

- **Your own champion's defenses for every champion.** Pick your champion and open Advanced assumptions: every shield, damage reduction, resist buff, heal, untargetable window, spell shield, health floor and revive in their kit is listed, and you choose when you use it (at fight start or just before a given enemy spell). 116 champions have tools; the rest have none that matter in a short fight. Using a defense never makes a result worse (tested for every champion against two enemies at three levels).
- **Enemy damage that used to be left out:** turrets, ghouls, plants, Tibbers, Daisy, meeps, Packmates, Urgot's leg shots, and burns and bleeds. Each has an on-screen option for how many and for how long, so you can match your game.
- **Runes** that change survival, in a new "Your runes" group, including the health shards.
- **More items modeled:** Protoplasm Harness, Locket, Winter's Approach and Rod of Ages (Banshee's Veil was already modeled).
- **Tests:** 45 suites (was 40), including a browser test that checks every champion's defense list and a phone test for the runes panel.

## v2.1 — website release (Dec 12, 2026)
- **Hosted website** that works on desktop and phones, shareable with friends once the owner turns on the public link.
- **v2.1 final: all 173 enemies are fully modeled** (ability formulas from the wiki's 26.24 data, options for stacks, charge time, crit chance and similar), a 3-step how-to on the first screen, prefix-first champion search with Enter to pick, and a clean console on the hosted page.
- **Every champion can be the enemy.** The 145 champions without a hand-built ability model use their real basic attacks (patch stats, attack speed, your armor) plus optional magic, physical and true combo damage you enter. The app labels these fights "Autos + your numbers" and never invents ability damage.
- **Portraits and icons** for all 173 champions and all items, bundled (no letters any more). The standalone file has them inlined.
- **Full item catalog: 129 items.** Every Summoner's Rift legendary from Data Dragon is pickable. Items without a hand-built passive are marked "stats only" and the app says their passive isn't counted. Unique groups (Lifeline, Spellblade, Immolate, Fatality, Last Whisper, Hydra…) are enforced.
- **All champion AD growth is verified.** The 64 gaps from v2 are filled from the wiki's champion data module, so basic-attack estimates now work for every champion.
- **Automatic weekly patch updates** with a one-command pipeline (`tools/update_patch.sh`) and a scheduled task that republishes the site after the tests pass. New champions appear automatically.
- **Five more fully modeled enemies (28 total):** Akali, Katarina, Lee Sin, Ezreal and Caitlyn, with formulas from the wiki's patch 26.24 ability data and hand-checked tests (`test_v21_threats.js`).
- **Skill-order fix:** 12 threats had a level-up order that left E at rank 4 at level 18. All orders now reach 5/5/5/3.
- Share codes still work; on the hosted page the share box shows the code to copy.

v2 builds on the handoff project. Every earlier feature is still there: the three-panel lab, notebook, share codes, the decision, threat-window, trade-off, reliability, counterattack and response popups, role quests, build inventory, uncapped AP, PWA, the Windows launcher and the standalone demo. The dark Experiment look is the same. The new controls use the existing palette and sit in places that already existed.

## Data: current, versioned and honest
- **Patch 26.24** replaces the 26.21 snapshot. Champion stats are pinned to Data Dragon 16.24.1, abilities are verified for 26.24, and the patch label comes from the data files rather than hand-written text.
- **All 173 champions now ship with stats** (`data/champion_stats.js`), so any champion can be *your* champion without going online. Each row records its source (Data Dragon or wiki).
- **Data Dragon defect handled.** Riot's public file reports attack-damage growth as 0 for every champion. v2 never stores that 0. Growth comes from the wiki, and where it couldn't be verified it is `null`, which switches damage estimates off instead of under-reporting them.
- **Live patch check.** When online, the app asks Riot for the newest version and says plainly when the model is behind.
- **Patch changes applied:**
  - Master Yi Q: 70% → 60% AD.
  - Iceborn Gauntlet: 20 ability haste.
  - Overlord's Bloodmail: 40 AD.
  - Null-Magic Mantle corrected to 20 MR (it was 25).
  - Viktor, Darius and Annie values checked against 26.22–26.24.

## Combat engine
- **23 threats** instead of 4. Veigar, Annie, Lux and Ahri now include Ahri's E. The new ones are Syndra, LeBlanc, Brand, Zoe, Vex, Viktor, Orianna, Xerath, Lissandra, Fizz, Diana, Evelynn, Ekko, Zed, Talon, Kha'Zix, Qiyana, Darius and Garen.
  - Each threat has its own skill order, rank-by-level defaults and documented options, such as Syndra spheres, Darius stacks or Kha'Zix isolation.
  - Simplifications are marked with * on the timeline.
- **Physical, magic and true damage**, with the correct penetration order:
  - Armor: % reduction → % pen → lethality.
  - Magic: % pen → flat pen.
  - Neither goes below 0.
- **AD threats:** the power field becomes "bonus AD", and enemy base AD scales with the enemy's level.
- **Enemy items:** Sorcerer's Shoes, Void Staff, Cryptbloom, Shadowflame, Edge of Night, Lord Dominik's / Serylda's (one Fatality only), and Abyssal Mask amplification.
- **54 items** instead of 12. Each is labelled *Modeled*, *Partly modeled* or *Stats only*.
- **Defensive mechanics:**
  - Lifelines with melee and ranged values: Maw, Hexdrinker, Sterak's, Shieldbow. Previously every champion was treated as melee.
  - Kaenic and Top Teleport shields.
  - Banshee's, Verdant Barrier and Edge of Night spell shields.
  - Death's Dance delayed damage.
  - Force of Nature stacks, Jak'Sho in combat, Spirit Visage shield power, Warmog's, Bloodmail.
  - Garen Courage.
- **Zhonya's and Guardian Angel are honest.** The enemy holds remaining abilities and casts them once you're targetable again. Neither item can make you "survive" 10,000 AP.
- **Role quests (26.24):**
  - Mid's free Tier 3 boots now do their real jobs: Chainlaced Crushers' magic shield, Armored Advance's physical shield and −10% basic-attack plating, and Spellslinger's penetration. Steelcaps plating also applies.
  - Only Mid asks about Tier 2 boots.
  - Top keeps level 20 and the Teleport shield. Bot keeps the seventh boots-only slot.
- **Legal builds everywhere:**
  - One Lifeline, one starter, unique legendaries, one pair of boots. Components may repeat.
  - Illegal choices are greyed out, with the reason, in the item picker and in the inventory.
  - Suggestions only ever show legal items.

## Answers the app now gives
- **"Which item, and why?"** Suggestions are ranked survivors first and carry a reason line, such as "+35 MR · +400 HP" or "Spell shield blocks 667 raw damage".
- **"From how low can I survive?"** The lowest starting HP% that survives, for both builds.
- **"What do I need?"** The breakpoint is shown as MR, armor or HP, chosen from the damage the threat actually deals.
- **Discoveries:** the cheapest item that saves you, items that only save you while their shield is ready, and how many alternatives would not survive.
- **"What if a spell misses?"** Spell chips are generated per threat (P, Q, W, E, R), and the "If X misses" buttons work for every threat.

## Usability
- The timeline axis stretches to fit long sequences. Negated hits show as hollow dots, and approximations are marked.
- The hit detail shows the engine's own step-by-step calculation for both builds.
- The item picker is grouped by category (Defense, Fighter & lifelines, Attack damage, Ability power, Components, Starters) and searchable by name or effect.
- The Method page is generated from the live model, so it can't drift from the code.
- Share codes include every new setting. v1 codes still load, and an old Ahri code doesn't suddenly gain the new E hit.
- The Windows launcher opens the browser after the server starts, binds to localhost only, and falls back to the standalone demo when Python is missing. Test runners are included for Windows and Unix.

## v2.5
- **Blank start.** A fresh visit opens at level 1 with base stats, no items, no quests and no enemy AP/AD. Reset returns to this blank state. Saved experiments, share links and your last session open as they were.
- **My damage.** A full ability combo for every champion, using the same verified formulas as the enemy side, counting your items and role quest.
- **Enemy items.** Six slots for the enemy's build. Their HP, armor and MR make them harder to damage; their AP, AD and penetration make their combo hit harder.

## v2.6
- **Empty start.** No champions are picked on a fresh visit; a "Pick both champions" card shows until both are chosen.
- **Item damage passives (batch 1).** 42 items now apply their damage passive or active in both directions: Sheen, Trinity Force, Lich Bane, Iceborn Gauntlet, Essence Reaver, Bloodsong (and its Expose Weakness), Dusk and Dawn, Nashor's Tooth, Guinsoo's Rageblade, Terminus, Blade of the Ruined King, Titanic Hydra, Kraken Slayer, Hullbreaker, Statikk Shiv, Rapid Firecannon, Stormrazor, Voltaic Cyclosword, Luden's Echo, Zaz'Zak's Realmspike, Bastionbreaker, Hextech Alternator, Tiamat, Ravenous Hydra, Profane Hydra, Stridebreaker, Hextech Gunblade, Hextech Rocketbelt, Liandry's Torment, Blackfire Torch, Malignance, Riftmaker, Haunting Guise, Lord Dominik's Regards, Spear of Shojin, Shadowflame, Black Cleaver, Bloodletter's Curse, The Collector, Eclipse, Stormsurge. Effects that need other targets, range or stealth (cleave, Runaan's, Horizon Focus, Umbral Glaive) do nothing one-on-one and are left out.

## v2.7 (item passives, batch 2)
- **Stat passives:** Rabadon's Deathcap (+30% AP), Riftmaker (AP from health), Archangel's Staff and Seraph's Embrace (AP from mana), Manamune (AD from mana), and for the enemy also Sterak's Gage and Overlord's Bloodmail.
- **Damage the holder deals:** Sunfire Aegis, Hollow Radiance and Bami's Cinder (Immolate), Unending Despair, Zeke's Convergence, Fated Ashes, Heartsteel, Dead Man's Plate.
- **The enemy's defensive items now protect them in My damage:** spell shields (Banshee's Veil, Edge of Night, Verdant Barrier), Lifeline shields (Sterak's, Shieldbow, Maw, Hexdrinker, Protoplasm, Seraph's), Kaenic Rookern, Warden's Mail, Jak'Sho and Guardian Angel.
- **Your Warden's Mail** cuts enemy basic attacks; **Abyssal Mask** in either build adds 12% magic damage taken by the other champion.
- Still not simulated: healing and life steal, crits, attack speed and movement effects, Thornmail-style reflect damage, and effects that need other targets or vision.
