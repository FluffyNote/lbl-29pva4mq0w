/* League Build Lab patch notes. Newest first. Every update to the site adds an entry here and
 * bumps the version (0.x while the site is in testing). The League patch the data comes from is
 * shown next to it. */
(function(root){
const NOTES=[
 {version:'0.5.6',date:'2026-12-16',quiet:true,title:'Companion fixes from a real game',notes:[
  'Behind the scenes: the daily high-rank update now also counts summoner spells, so the desktop companion imports the spells high-rank players take (for example Barrier on bot laners). Lane guesses from the companion now use only the current game: Smite means jungle and the support item means support, so a Soraka mid is shown as mid.']},
 {version:'0.5.5',date:'2026-12-16',title:'Fixes from testing',
  brief:['Thresh, Leona, Akali, Shen and a few others now count as magic damage, so armor or magic resist advice is right.','Opening a search result in the lab shows the same numbers as the result, and keeps Simple view for next time.','The search box understands "i keep dying to zed as ahri" and "enemy darius lee zed jinx thresh".'],notes:[
  'Fixed: Thresh, Leona, Akali, Shen, Rammus, Blitzcrank, Taric and Kayle were counted as physical damage in Enemy team and Full draft. Their abilities deal magic damage, so they now count as magic.',
  'Fixed: "Open this comparison in the lab" now uses the exact setup the search result was worked out with, so both show the same numbers (before, the lab could say +1,335 HP where the result said 872). It also no longer switches you to the Full lab for good: Simple view comes back next visit.',
  'Fixed: the fight timeline showed a code name ("ITEM0_VoltaicCyclo") instead of the item name.',
  'Fixed: high-rank stats said patch 16.24 (Riot\'s internal game version) while the rest of the site says 26.24. Everything now says 26.24.',
  'Fixed: on phones, short messages like "Now testing Ahri vs Zed" now show at the top instead of covering the Share and Save buttons.',
  'Fixed: typing only "Zed" suggested "Zed vs Zed". The Method page no longer talks about Master Yi and Veigar when nothing is picked, and the Lab no longer says "level 1" when you set a different level.',
  'Search box: "i keep dying to zed as ahri" now opens Ahri vs Zed (before it was the wrong way round), words like buy, gold and next are no longer taken for champion names, and "enemy darius lee zed jinx thresh" offers to sum up their team.',
  'Find my game: when the desktop companion sends where each champion is playing, they go in the right positions instead of being guessed.']},
 {version:'0.5.4',date:'2026-12-16',quiet:true,title:'Companion follows every player',notes:[
  'Behind the scenes: after you lock in, the desktop companion can open Enemy team with your team in its positions, the enemies placed by role and your position marked. Every player gets it, not only the last pick.']},
 {version:'0.5.3',date:'2026-12-16',title:'Teamfight part in Find my best pick',
  brief:['Find my best pick now judges the 5 v 5 teamfight, not only 1v1 duels: engage, poke, peel, dive, tanks and follow-up.','Each reason names the champions, like "They dive the backline (Vi and Zed): this pick peels and protects".','New weights: lane 25%, your team 25%, their team 1v1s 20%, teamfight 20%, win rates 10%.'],notes:[
  'Full draft: a new Teamfight part (20%) judges how a pick fits the 5 v 5 by champion class, using the usual team-comp rules. Engage beats poke, poke beats peel, and peel and disengage beat dive and engage. Sustained damage beats a tanky team, and burst punishes a squishy one. Fights also go best when someone starts them and others follow up. Each reason names the champions, for example "They dive the backline (Vi and Zed): this pick peels and protects" or "Follows up when Malphite starts a fight". It is a rule of thumb from champion classes, not a simulated fight.',
  'New weights: lane 25%, your team 25%, 1v1s against the rest of their team 20%, teamfight 20% and high-rank win rates 10%. Each pick shows a Teamfight bar next to Lane, Your team and Enemy team.']},
 {version:'0.5.2',date:'2026-12-16',title:'Full draft thinks 5 v 5',
  brief:['Find my best pick now weighs your team and their whole team as much as your lane opponent.'],notes:[
  'Full draft: "Find my best pick" now counts three things equally: the duel against your lane opponent (30%), what your team is missing (30%) and how the pick does against the rest of their team (30%). High-rank win rates are a small tiebreaker (10%). Before, the lane counted for half, so a pick could win lane but fit badly into the game. Each pick still shows its Lane, Your team and Enemy team bars.',
  'The Draft tour now lists all seven tools, including My games.',
  'Behind the scenes: the Windows desktop companion can open Full draft from champion select with your position, teammates and enemies already filled in.']},
 {version:'0.5.1',date:'2026-12-16',quiet:true,title:'Desktop companion link',notes:[
  'Behind the scenes: the site can now be opened by the Windows desktop companion with your Riot ID already filled in. It opens Find my game or My games and starts the lookup by itself. The Riot ID is kept on this device only, like one you typed.']},
 {version:'0.5.0',date:'2026-12-15',title:'My games: why did I lose?',
  brief:['New "My games" tab: your last 5 games from Riot, and for each loss what most likely cost it.','Find my game shows enemy ranks right under the box and remembers your Riot ID.'],notes:[
  'New in Draft: "My games". Type your Riot ID once and press "Review my games" to see your last 5 games. Each loss lists what most likely cost it, using only the game\'s own numbers: deaths, deaths before 15 minutes, gold and farm against your lane opponent, your share of the damage, defense items against a one-sided enemy team, vision and objectives. Wins show what went well, and a summary points out anything that keeps coming up. These are clues, not the whole story.',
  'Find my game: the enemy players\' ranks and top mastery champions now show right under the box, instead of only further down the page. If they ever don\'t come back, it says so.',
  'Your Riot ID is remembered on this device for Find my game and My games. "Forget it" clears it.',
  'Behind the scenes: every update now checks the live server against a real game in progress, including enemy ranks and match history.']},
 {version:'0.4.2',date:'2026-12-15',quiet:true,title:'Live game check',notes:[
  'Behind the scenes: every site update now looks up a real game in progress through Find my game and checks that enemy ranks come back.']},
 {version:'0.4.1',date:'2026-12-15',title:'Fixes for older iPhones and small phones',
  brief:['The site now works on older iPhones and iPads (Safari 14 and up).','Small phones no longer get a page that is too wide, so every tutorial button can be tapped.'],notes:[
  'Fixed: on iPhones and iPads with Safari older than 16.4 the site could fail to start. It now works on Safari 14 and up, Chrome 80 and up and Firefox 74 and up.',
  'Fixed: on small phones (320 px wide, like the first iPhone SE) the page was wider than the screen, which pushed the tutorial\'s "Got it" button out of reach. The menu and the matchup bar now fit.',
  'Behind the scenes: the site update uses the newest GitHub tools (no more old-version warnings), the live game server is checked for refusing other websites and bad input on every update, and the browser tests allow more time so a slow day can\'t block an update.']},
 {version:'0.4.0',date:'2026-12-15',title:'Enemy ranks and counter picks in Find my game',
  brief:['Find my game now shows each enemy\'s solo queue rank, win rate and top mastery champions.','Counter picks for your lane: the best picks against your lane opponent with these teams.'],notes:[
  'New in Find my game: each enemy player\'s solo queue rank, LP and win rate, and their three highest mastery champions, under their champion. Player names are never shown.',
  'New in Find my game: "Counter picks for your lane", the best picks for your position against your lane opponent with these teams, using the same scoring as Quick pick. "Compare" opens the matchup and its items.',
  'Faster repeat lookups: the same Riot ID within a minute is answered without asking Riot again.',
  'Tutorial: the Find my game step now covers ranks, top champions and counter picks.']},
 {version:'0.3.9',date:'2026-12-15',title:'Find my game',
  brief:['Find my game: type your Riot ID while you are in a game and both teams fill in by themselves (Draft, then Enemy team).','Every lane matchup with its tip appears right below.'],notes:[
  'New: "Find my game" in Draft, Enemy team. Type your Riot ID (Name#TAG) and region while you are in a game, from the loading screen on. Both teams fill in by themselves, positions are guessed from each champion\'s usual role and Smite (change any of them), and every lane matchup with its tip appears below. Only champions are read from the game: no other players\' names.',
  'Tutorial: a new step for Find my game.']},
 {version:'0.3.8',date:'2026-12-15',quiet:true,title:'Live game server check, retried',notes:[
  'Behind the scenes: the live game server check now waits for a new server to come online and retries.']},
 {version:'0.3.7',date:'2026-12-15',quiet:true,title:'Checking the live game server',notes:[
  'Behind the scenes: each update now tests the live game server with a real lookup before the site uses it.']},
 {version:'0.3.6',date:'2026-12-15',quiet:true,title:'Groundwork for finding your live game',
  brief:['Behind the scenes: groundwork for looking up your live game by Riot ID. It switches on in a later update.'],notes:[
  'Behind the scenes: groundwork for "Find my game", which will fill in both teams from your Riot ID while you are in a game. It stays hidden until its server is switched on in a later update.']},
 {version:'0.3.5',date:'2026-12-15',title:'Tier lists, lane by lane and share links',
  brief:['Tier lists: every position ranked S to D (Champions, then Tier list).','Lane by lane: type in both teams from the loading screen for every matchup with a tip.','Share links: send a friend a link that opens straight to a comparison, like Ahri vs Zed.'],notes:[
  'New: Tier list on the Champions page. Pick a position to see every champion played there ranked S, A, B, C and D. Each is scored on its high-rank win rate this patch (close to 50% when there are few games) and on this site\'s 1v1 duels at minutes 10 and 20 against the five champions played most there. Tap a champion for its page.',
  'New: lane by lane in Enemy team. Type in both teams from the loading screen, by position. Each lane shows who wins the 1v1 and when, the high-rank result of the matchup when there are enough games, and the items to buy, with "Compare items" to open it.',
  'New: "Share this comparison" under every item comparison. The link (like …#vs=ahri.zed.mid) opens the site straight to that matchup and its two items.',
  'Tutorial: new steps for the tier list, lane by lane and share links.']},
 {version:'0.3.4',date:'2026-12-15',title:'Search suggestions, what to buy next, enemy team and more',
  brief:['Search suggestions as you type, with help for typos and nicknames.','What to buy: enter your gold and items, get your next buy.','Enemy team: who to watch out for and when they get strong.','Build paths: the cheap parts of each item first.','Recent searches: tap one to run it again.','This "What\'s new" box, once per update.'],notes:[
  'New: suggestions as you type in "Ask in your own words". They narrow with each letter: champions, nicknames, positions and whole matchups like "Ahri vs Zed", with your most common lane opponents first. Typos are fine. Use the arrow keys and Enter, or tap one. The champion and item searches now also forgive typos ("yasou", "infinty edge").',
  'New: "What to buy" in the Draft tab. Enter your champion, your gold and the items you have. It shows the next item of your build (high-rank or the usual class build, with swaps for your lane opponent) and marks each part "now", "later" or "have". "I bought these" updates your items and gold.',
  'New: "Enemy team" in the Draft tab. Enter their champions for their damage type, who to watch out for, when each of them gets strong, and what helps against them. "Pick against this team" sends them to Full draft.',
  'New: build paths. Under each item in the draft and on champion pages, the parts to buy, cheapest first, and the gold to combine them. Recipes and prices are Riot\'s for this patch.',
  'New: recent searches. "Ask in your own words" remembers your last 8 searches on this device. Tap one to run it again, or clear them.',
  'New: a short "What\'s new" box the first time you open the site after an update. "Got it" closes it; "Read more" opens these patch notes.',
  'Tutorial: the search box step now says what it does, and the Draft tour opens each tab in turn, so it covers all six tools, including the two new ones.']},
 {version:'0.3.3',date:'2026-12-15',title:'A simpler site: smart search, quick pick, champion pages and more',notes:[
  'New: "Ask in your own words" at the top of the lab and the Champions page. Type things like "Ahri mid vs Zed", "I\'m Garen, he\'s Darius", "MF bot against Jinx" or "counter Yasuo". Nicknames (MF, TF, J4, Cait, Vlad…) and small typos ("Yasou") work, and when a word isn\'t recognised it offers the closest champions. For a matchup it shows the two items worth comparing right away (your usual first item and the best one against that enemy) with who wins the 1v1 and whether you survive the burst with each.',
  'Simpler lab: in the simple view you only pick two champions and a game minute. Items, levels and your position fill in for you from high-rank builds (or the usual class build when there is no data). "Customize everything" opens the full editor.',
  'New: Quick pick in the Draft tab. Choose your position and the enemy for one clear answer: your pick, its runes and items. "More" shows the full reasons.',
  'New: Champions tab. One page per champion with its build and runes, plain labels like "Scales late" or "Strong early, falls off", who gives it trouble, its good matchups, a matchup lookup with the two items to compare, and its power through the game.',
  'Fewer tabs in Draft: Quick pick, Full draft, Bot lane 2v2 and Patch alerts. Matchup and Power spikes now live on the champion pages.',
  'New: Patch alerts. When a new patch arrives, what changed for each champion in high-rank games: win rate, most built item, keystone and how often it is played, plus champions whose ability numbers changed on the League Wiki.',
  'New: Power spikes on every champion page: duel strength from minute 3 to 35, where it spikes and why, and high-rank win rate in short and long games.',
  'New: My champion pool in Full draft. Add the champions you play in each position, and suggestions stick to them.',
  'The tutorial now covers everything: new steps in the lab, and its own short tour the first time you open Draft or Champions (or press Help there).']},
 {version:'0.3.2',date:'2026-12-15',title:'Meta rune pages',notes:[
  'New: "Rune page (high-rank)" under each draft pick: the two rune pages high-rank players use most with that champion in that position this patch, with keystone, both trees, stat shards and how often each page was used. From Riot\'s match data.',
  'The pick\'s typical setup now shows the high-rank keystone when there is one.',
  'Rune pages start appearing after the next daily update, once games with rune data are counted.']},
 {version:'0.3.1',date:'2026-12-15',title:'More realistic draft picks',notes:[
  'Fix: Find my best pick, Suggest bans and Suggest my whole team now only suggest champions in their main position or in a position high-rank players really play them in this patch (at least 20 games). Before, Yasuo could top the bot lane list just because he wins a standing 1v1 duel.',
  'Fix: boot upgrades such as Gunmetal Greaves now count as boots in the meta builds, so marksmen get their meta boots after the next daily update.']},
 {version:'0.3.0',date:'2026-12-15',title:'Real high-rank data, matchups, bans, buy order and bot lane 2v2',notes:[
  'Meta data is live: Challenger and Grandmaster games from Riot\'s match data (EU West and Korea), updated every day. Draft item boxes now start from what high-rank players build, and the draft score has a Meta part from their win rates.',
  'New: Matchup in the Draft tab. Pick two champions and a position to see the high-rank win rate between them this patch and this site\'s 1v1 duel at minutes 5, 10, 15 and 25, then open it in the lab.',
  'New: "Suggest bans". Lists champions that beat your teammates 1v1 in their positions, beat your best picks for your position, or win a lot of high-rank games this patch, with the reasons.',
  'New: item buy order. The daily update also reads match timelines, so once enough games are counted the item box lists items in the order high-rank players buy them.',
  'New: Bot lane 2v2 in the Draft tab. Pick both duos and a game minute for an estimate built from the four 1v1 duels between them, with who dies when and the health left. It does not model crowd control between the four, peel or ally shields, and says so.']},
 {version:'0.2.9',date:'2026-12-15',title:'Meta draft: suggest a whole team',notes:[
  'New: "Suggest my whole team" in the Draft tab. Works from as little as one enemy pick: enter Jinx and it suggests a bot laner against her, then a support, jungler, mid and top that fit the picks before them, each with two alternates. Teammates you already entered keep their spots.',
  'New: a meta part in the draft score. Once high-rank games are collected, each champion\'s win rate in its position this patch (and against your lane opponent, when there are at least 10 games of that matchup) counts for a quarter of the score. Small samples are pulled toward 50% so a lucky few games don\'t jump to the top.',
  'The meta data now also counts lane matchups from the same Riot games.']},
 {version:'0.2.8',date:'2026-12-15',title:'Meta builds plus counter items in the Draft tab',notes:[
  'The item box in the Draft tab now starts from the meta build: the items Challenger and Grandmaster players end games with on the current patch, counted from Riot\'s official match data. Each item says how often it was built and in how many games.',
  'On top of that, up to two slots are swapped for counter items against the enemy team (anti-heal, armor or magic resist, penetration, a safety item), marked "counter" with the reason and the meta item they replace. The first two meta items always stay. Boots switch only when the enemy team clearly calls for it.',
  'The meta data updates every day and restarts counting on each new patch. Until a champion has at least 20 games in its position, the box uses the rules of thumb from 0.2.7.']},
 {version:'0.2.7',date:'2026-12-15',title:'Draft: team-only picks and items for the draft',notes:[
  'The Draft tab now works with only your team entered. Put in your position and teammates, and it suggests what your team is missing: for example a top laner for Jarvan IV, Talon, Ashe and Seraphine gets tanky magic damage picks like Maokai, Gragas, Zac and Malphite, because that team is mostly AD with no frontline.',
  'The team score is finer now: AD and AP balance, frontline, crowd control and damage are each weighed by how badly your team lacks them.',
  'New: "Items for this draft" under every pick. Six slots, boots included, with what each item does and why it fits: armor or magic resist by the enemy team\'s damage, anti-heal against healers like Vladimir or Darius, penetration against tanks, boots for crowd control, and a safety item for carries.',
  'Fix: Vex, Twisted Fate and Seraphine now get ability power items in typical builds.']},
 {version:'0.2.6',date:'2026-12-15',title:'Draft helper (beta)',notes:[
  'New: the Draft tab. Pick your position, add your teammates and the enemy team, and it ranks the champions that play your position for this draft.',
  'Each champion gets a score from three parts: the lane duel against your lane opponent at minutes 5, 10, 15 and 25 (half the score), what your team is missing such as a frontline, crowd control or the other damage type (a quarter), and how it fights each other enemy at minute 15 (a quarter).',
  'Every pick shows why it was chosen, its typical keystone, summoner spells and item path, and a button to open that matchup in the lab.',
  'It uses this site\'s own duels with typical builds and champion data from the League Wiki. It does not use win rates, and it cannot judge things a standing duel misses, like ganks, poke or team fights.']},
 {version:'0.2.5',date:'2026-12-15',title:'Ability and item healing in duels',notes:[
  'Duels now count self-healing from champion abilities, for you and the enemy: Vladimir, Aatrox, Darius, Warwick, Fiora, Illaoi, Briar, Sylas, Irelia, Renekton, Naafiri, Volibear, Xin Zhao, Ekko, Yorick, Tahm Kench, Trundle, Senna, Smolder, Cassiopeia, Zaahen, Ambessa, Hecarim, Gragas, Camille, Morgana, Gwen, Viego, Bel\'Veth, Nasus and Olaf. Numbers come from the League Wiki.',
  'Item healing too: Dusk and Dawn, Sundered Sky, Unending Despair, and Spirit Visage now adds 25% to every heal. Abilities that apply life steal (Warwick Q and R, Volibear W, Senna Q and others) now count your life steal items.',
  'Heals that need things a standing duel doesn\'t have (kills, walls, allies, Kayn\'s Rhaast form, Swain\'s ult drain and a few more) are listed under the duel instead of guessed.']},
 {version:'0.2.4',date:'2026-12-15',title:'Fixes from a full check',notes:[
  'Fix: picking a summoner spell no longer leaves the same spell in the other slot (for example two Ignites). A slot left on "Typical" now takes the other usual spell.',
  'Fix: Yun Tal Wildarrows now counts as a crit item for the crit limit in "Suggest my next items" (it builds up to 25% crit while you attack).',
  'Fix: crit champions (Tryndamere, Yasuo, Master Yi and others) no longer get pure tank items like Warmog\'s Armor suggested.']},
 {version:'0.2.3',date:'2026-12-15',title:'Typical enemy builds, healing and favorites',notes:[
  'New: "Fill in a typical build" in the enemy\'s items. Pick a game minute and it fills in the usual items for the enemy\'s class, bought in order with a rough laner income, and sets both champions to the usual level for that minute. It is a starting point: change any slot or level afterwards.',
  'New: healing in Duel. Life steal and omnivamp from items, Conqueror at full stacks and Grasp of the Undying now heal, for both sides. The duel shows how much each side healed. Champion self-heals from abilities are not counted yet.',
  'New: favorite matchups. Press "Save matchup" (or the star at the top) to keep a matchup with its levels, items, runes and spells, and open it again later. Favorites stay on this device.']},
 {version:'0.2.2',date:'2026-12-15',title:'Summoner spells, typical runes and smarter next items',notes:[
  'New: summoner spells in Duel, two per side, for both you and the enemy. Ignite burns over 5 seconds, Exhaust cuts the other side\'s damage by 35% for 3 seconds, Barrier and Heal are used when health drops below 40%, Cleanse removes the first long stun, root, silence, charm, fear, taunt or sleep, and Smite hits for 40 true damage. Flash, Ghost and Teleport can be picked but do nothing in a standing duel.',
  'Runes and summoner spells now start on "Typical" for every champion on both sides: the usual keystone for its class and the usual spells for its assigned position. You can still change any of them. These are rules of thumb, not live popularity data.',
  'The damage rune (Cut Down, Coup de Grace, Sudden Impact, Scorch) is now optional and folded away; the typical one is already counted.',
  'Next items: pick your first item before asking for the next ones, since they depend on it. No more stacking crit: Yasuo and Yone stop at 2 crit items (their passive doubles crit), everyone else at 3.',
  'Fix: the jungle pet now only shows in Your build when your assigned position is Jungle, and switching to another position removes it.',
  'Fix: Smite on champions is 40 true damage (it said 80 to 160 before), and a Barrier now only protects from the moment it is cast.']},
 {version:'0.2.1',date:'2026-12-15',title:'Share as image',notes:[
  'New: "Share as image" in Duel and in the simple view. It makes a picture with both champions and their levels, the duel result, who wins at every level, and both builds.',
  'On phones it opens the share menu, so you can send it straight to a chat. On computers it saves the picture.']},
 {version:'0.2.0',date:'2026-12-15',title:'Simple view',notes:[
  'New: a simple view. Pick both champions and see the verdict on one screen: who wins a 1 v 1 duel with your build, whether you survive the enemy\'s full burst, and who wins at every level from 1 to 18.',
  'Your level, health, items and the enemy\'s items sit right beside it. "See the fight hit by hit" opens the full duel.',
  'Everything else (comparing items, item ideas, survival details) is one tap away under "More" or the "Full lab" button at the top. The site remembers which view you like.',
  'First-time visitors start in the simple view. If you have used the site before, you stay in the full lab until you switch.']},
 {version:'0.1.9',date:'2026-12-15',title:'Choose your skill order',notes:[
  'Pick which ability you max first and second (for example "Max E, then Q"), in Duel or in Advanced assumptions. Your ult still levels at 6, 11 and 16, and levels 1 to 3 take one point in each ability.',
  'Your ability ranks, My damage, Duel and the Every level chart all follow the order you pick. "Usual" keeps the common order for your champion.']},
 {version:'0.1.8',date:'2026-12-15',title:'Duel at every level',notes:[
  'New in Duel: an Every level chart. It runs the same duel at levels 1 to 18, with both champions at the same level and your current items and runes, and shows who wins at each level and by how much.',
  'A one-line summary says where you win, for example "You win at levels 1–3. Poppy wins at levels 4–18." Tap or hover a bar for the details.']},
 {version:'0.1.7',date:'2026-12-15',title:'Runes in duels',notes:[
  'Pick a keystone and a damage rune for you and for the enemy, right inside Duel: Conqueror, Electrocute, Lethal Tempo, Press the Attack, Hail of Blades, Dark Harvest (with souls), First Strike, Arcane Comet and Grasp of the Undying, plus Cut Down, Coup de Grace, Sudden Impact and Scorch.',
  'Each rune works the way the League Wiki describes it, scaling with level: Electrocute after 3 separate hits, Lethal Tempo and Hail of Blades speed up basic attacks, Conqueror adds stacks of AD or AP, Press the Attack adds 8% damage after its burst, and so on. Rune hits show up in the hit list.',
  'Not counted: rune healing, Summon Aery, and Arcane Comet\'s long-range bonus.',
  'Your keystone choice in Advanced assumptions now lists the damage keystones too.']},
 {version:'0.1.6',date:'2026-12-15',title:'Crowd control in duels',notes:[
  'Stuns, knock-ups, suppression, charm, fear and sleep now stop the other champion: spells they would cast wait until it ends, and their basic attacks during it are lost. Silences stop spells, roots stop dashes, and blinds make basic attacks miss. Durations come from the League Wiki ability data.',
  'Counters: Poppy W stops the first dash into her (the dash deals nothing, and the dasher is knocked up and cannot dash for 2 seconds). Yasuo W and Samira W block projectiles, including ranged basic attacks.',
  'Yasuo R now waits for a knock-up, like in the game. Mercury\'s Treads shorten stuns, roots, silences and similar effects by 30%.',
  'The hit list shows each effect, for example "Shield of Daybreak · stuns 1 s" or "Steadfast Presence stops Yasuo\'s Sweeping Blade".',
  'Not used: wall stuns (the duel has no terrain) and effects the wiki lists without a duration.']},
 {version:'0.1.5',date:'2026-12-15',title:'Less clutter',notes:[
  'Removed the enemy penetration tick boxes under Advanced assumptions. The enemy\'s items do the same job and more (stats, passives and penetration together). Ticks saved in old links move into the enemy\'s items automatically.',
  'Removed the "4s autos" number from Find your trade-off. Duel now shows real basic attacks between abilities, which tells you much more.',
  'Removed "Import a friend\'s experiment" and the long share code. Sharing is now one link that opens the site with your exact setup.']},
 {version:'0.1.4',date:'2026-12-15',title:'Duels with real cooldowns',notes:[
  'Duel now lasts the whole fight: every ability is cast again as soon as its real cooldown is back (from Riot\'s patch data, at the rank your skill order gives), with basic attacks in between, up to 30 seconds.',
  'Ability haste from items shortens cooldowns for both sides. Yasuo and Yone Q get faster with attack speed, like in the game (down to 1.33 s). Yasuo E waits for its per-target timer before hitting the same champion again.',
  'Hits that come from a second or later cast are marked "again" in the hit list.',
  'Crowd control and counters followed in 0.1.6.']},
 {version:'0.1.3',date:'2026-12-14',title:'Ideas you can understand',notes:[
  'Every item idea is numbered 1 to 3 and says why: the enemy\'s damage type and how the item answers it, the extra damage you deal, revives and shields, and whether it matches your build.',
  'Spend smarter now shows only finished items, ranked by what they do in this fight per 1,000 gold, and compares them with the best expensive option (for example: about 89% of what Infinity Edge does here, for 500 g less).',
  'New: Suggest my next items. It fills your empty slots one at a time with the item that helps most for your goal, counting the items before it, and can add them to your build.']},
 {version:'0.1.2',date:'2026-12-14',title:'Easier search and jungle pets',notes:[
  'Search finds items and champions the way players type them: nicknames (GA, BotRK, IE, LDR, TF, MF, J4), first letters of the words, any word in the name ("angel", "brute" for The Brutalizer), with or without "The", and small typos.',
  'New: a search box inside Your build and the enemy\'s items. Type a name or nickname and tap the result to fill the next empty slot.',
  'New: jungle pets in Your build. Pick red, green or blue and how far it has evolved. Once evolved, Smite hits the enemy for 80 to 160 true damage. Fully evolved: red burns for 4% of their max health, green gives a 75 to 330 shield. The pet item takes a slot until it is fully evolved, like in the game.',
  'Version numbers now count 0.1.1, 0.1.2 and so on while the site is in testing.']},
 {version:'0.1.1',date:'2026-12-14',title:'Item ideas that fit your champion',notes:[
  'Item ideas now only suggest items your champion would really build: AD or AP, tank, fighter, assassin, mage, marksman or support, melee or ranged, mana or no mana, crit or not. For example, Yasuo no longer gets Warmog\'s Armor or Kaenic Rookern.',
  'Ideas follow your current build: if your items go crit, lethality, on-hit or health, similar items come first when results are close.',
  'Survive the burst: ranked by HP left after this enemy\'s burst, so items that counter the enemy\'s damage type come first.',
  'Keep my damage: now ranked by your full combo and basic attacks against this enemy, after their armor and magic resist, instead of a general attack sample.',
  'Spend smarter: the cheapest items your champion builds that still survive this enemy.']},
 {version:'0.9',date:'2026-12-14',title:'Repeat components',notes:[
  'Fixed: you can now put the same component in several slots, for example two Amplifying Tomes or two Sapphire Crystals, in your build and in the enemy\'s items. Only legendary items, boots and starters stay one of each.']},
 {version:'0.8',date:'2026-12-14',title:'Duel, tutorial and the last passives',notes:[
  'New: Duel. Both champions start their full combo at the same moment, then keep using basic attacks until one falls. You see who wins, when, and with how much HP, hit by hit.',
  'New: a step-by-step tutorial. It starts by itself the first time you pick both champions. Replay it anytime with Help.',
  'New: Send feedback, at the bottom of the page. Copy your message to send in chat, or post it on GitHub. It can include your exact setup.',
  'Champion passives added: Akshan, Briar, Tahm Kench, Xin Zhao, Rell, Renata Glasc, Kayle and Mel, plus Kai\'Sa and Zeri.',
  'Item ideas are now hidden until you press “Show item ideas”.',
  'The enemy AP or AD field now says it adds on top of their items, and shows what their items already give.',
  'Phones: a shorter intro, so the lab shows up sooner.']},
 {version:'0.7',date:'2026-12-13',title:'Your build stays yours',notes:[
  'Comparing items no longer replaces an item in your build. Your six items stay exactly as you set them.',
  'Choose which slot the experiment swaps: open Your build and press “Compare this slot”. Leave the compared slot empty to test the experiment as an extra item.',
  'The comparison header shows which slot you are comparing, with a quick link to change it.',
  'Fixed: with no experiment item picked, the verdict now tells you to pick one instead of comparing an item with itself.',
  'Fixed: Your damage listed the wrong ability ranks for some champions (for example Master Yi at level 11). The damage numbers were already right.']},
 {version:'0.6',date:'2026-12-13',title:'Always the newest version',notes:[
  'Fixed: reopening or reloading the site brought back Master Yi vs Veigar instead of an empty start. Your own picks are kept when you reload.',
  'Fixed: people who had opened the site before an update could get stuck on a mix of old and new files, so champions and sliders stopped responding.',
  'The site now switches to a new version by itself, with no hard refresh needed.',
  'Old saved setups from before the empty start are cleared, so everyone starts with no champions picked.']},
 {version:'0.5',date:'2026-12-13',title:'Page loading fix',notes:[
  'Fixed: on some browsers the page could load without its styling (a white page with a big logo). The site now falls back to its saved copy if a file fails to load.']},
 {version:'0.4',date:'2026-12-13',title:'Champion passives',notes:[
  'Champion passives now deal their damage in combos, both when you play the champion and when it is your enemy: Aurora, Hwei, Irelia, Jarvan IV, K\'Sante, Lux, Poppy, Qiyana, Sejuani, Skarner, Taric, Volibear, Sett, Galio and Orianna.',
  'Missing ultimates added: Varus (Chain of Corruption), K\'Sante (All Out) and Bel\'Veth (Endless Banquet true damage).',
  'New: these patch notes. Find them at the bottom of the page.']},
 {version:'0.3',date:'2026-12-13',title:'Item passives and an empty start',notes:[
  'The site opens with nothing picked: choose both champions to begin. Reset clears everything.',
  '42 item damage effects now work for you and the enemy: Spellblade items, on-hit items, Energized items, burns (Liandry\'s, Blackfire), Luden\'s, Collector, Black Cleaver, Hydras and more.',
  'Stat passives: Rabadon\'s Deathcap, Riftmaker, Seraph\'s Embrace, Archangel\'s Staff, Manamune.',
  'Damage auras: Sunfire Aegis, Hollow Radiance, Bami\'s Cinder, Unending Despair, Zeke\'s Convergence.',
  'The enemy\'s defensive items protect them: spell shields, Lifeline shields, Kaenic Rookern, Guardian Angel, Warden\'s Mail, Jak\'Sho.']},
 {version:'0.2',date:'2026-12-13',title:'My damage and enemy items',notes:[
  'My damage: your full ability combo against the enemy, for all 173 champions, counting your items and role quest.',
  'Enemy items: give the enemy up to 6 items. Their stats count both ways.',
  'A fresh visit starts at level 1 with base stats and no items.']},
 {version:'0.1',date:'2026-12-13',title:'Launch',notes:[
  'League Build Lab goes live on its own hidden link.',
  'All 173 champions and every Summoner\'s Rift item, with pictures.',
  'Survival simulation with your champion\'s defensive kit, runes, summoner spells and consumables.',
  'Updates itself daily from Riot\'s public game data.']}
];
const API={NOTES,current:NOTES[0].version};
root.LabPatchNotes=API;if(typeof module!=='undefined')module.exports=API;
})(typeof window!=='undefined'?window:globalThis);
