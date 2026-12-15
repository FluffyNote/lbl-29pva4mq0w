/* League Build Lab — forgiving search for items and champions.
 * A search finds a name when it matches: a community nickname (GA, BotRK, TF, MF…), the start of
 * the name (with or without "The"), the start of any word ("brute", "angel"), the first letters
 * of the words (GA, IE, LDR, RFC; with or without small words like "of" and "the"), or any part
 * of the name. Better matches come first. */
(function(root){
'use strict';
// Common nicknames players use, by exact item or champion name.
const ITEM_ALIASES={
 "Blade of The Ruined King":['bork','botrk','brk','ruined king'],"Guardian Angel":['ga'],"Infinity Edge":['ie'],"Lord Dominik's Regards":['ldr','dominiks','lord doms'],
 "Death's Dance":['dd'],"Bloodthirster":['bt'],"Phantom Dancer":['pd'],"Rapid Firecannon":['rfc'],"Runaan's Hurricane":['runaans','hurricane'],"Statikk Shiv":['shiv','statik'],
 "Kraken Slayer":['kraken','ks'],"Navori Flickerblade":['navori','nqb','flickerblade'],"Essence Reaver":['er'],"Youmuu's Ghostblade":['yg','youmuu','youmus','ghostblade'],
 "Edge of Night":['eon'],"Black Cleaver":['bc','cleaver'],"Dead Man's Plate":['dmp','deadmans'],"Frozen Heart":['fh'],"Randuin's Omen":['randuins','randuin','ro'],
 "Thornmail":['thorns'],"Force of Nature":['fon'],"Spirit Visage":['sv'],"Warmog's Armor":['warmogs','warmog'],"Heartsteel":['hs'],"Jak'Sho, The Protean":['jaksho','jak sho','js'],
 "Zhonya's Hourglass":['zhonyas','zhonya','hourglass','zh'],"Rabadon's Deathcap":['rabadons','rabadon','deathcap','dcap','rab','cap'],"Void Staff":['vs','void'],"Liandry's Torment":['liandrys','liandries','liandry'],
 "Luden's Echo":['ludens','luden'],"Mejai's Soulstealer":['mejais','mejai','stacks'],"Nashor's Tooth":['nashors','nashor','nt'],"Rylai's Crystal Scepter":['rylais','rylai','rcs'],
 "Morellonomicon":['morello','morellos'],"Rod of Ages":['roa'],"Seraph's Embrace":['seraphs','seraph'],"Archangel's Staff":['archangels','aa staff'],"Banshee's Veil":['banshees','banshee','bv'],
 "Lich Bane":['lb'],"Cosmic Drive":['cd'],"Shadowflame":['sf'],"Horizon Focus":['hf','hff'],"Riftmaker":['rm'],"Hextech Rocketbelt":['rocketbelt','belt','hrb'],"Hextech Gunblade":['gunblade','hgb'],
 "Trinity Force":['tri','triforce','tf'],"Sterak's Gage":['steraks','sterak'],"Ravenous Hydra":['rav','ravenous'],"Titanic Hydra":['th','titanic'],"Profane Hydra":['profane'],"Spear of Shojin":['shojin','sos'],
 "Sundered Sky":['ss'],"Hullbreaker":['hb'],"Iceborn Gauntlet":['iceborn','ibg','ig'],"Wit's End":['wits','we'],"Maw of Malmortius":['maw','mom'],"Hexdrinker":['hex'],
 "Mercurial Scimitar":['mercurial','scimitar','qss'],"Quicksilver Sash":['qss'],"Kaenic Rookern":['kaenic','kr','rookern'],"Locket of the Iron Solari":['locket','lis'],"Zeke's Convergence":['zekes','zeke'],
 "Knight's Vow":['kv'],"Mikael's Blessing":['mikaels','mikael','mikes'],"Moonstone Renewer":['moonstone'],"Shurelya's Battlesong":['shurelyas','shurelya','shurima'],"Ardent Censer":['ardent','ac'],
 "Staff of Flowing Water":['sofw','flowing water','staff'],"Imperial Mandate":['imperial'],"Immortal Shieldbow":['shieldbow','isb'],"The Collector":['collector'],"The Brutalizer":['brute','brutalizer'],"Manamune":['muramana','mura','manamune'],
 "Axiom Arc":['axiom'],"Voltaic Cyclosword":['voltaic','cyclosword'],"Experimental Hexplate":['hexplate'],"Yun Tal Wildarrows":['yuntal','yun tal','wildarrows'],"Echoes of Helia":['helia'],
 "Unending Despair":['ud'],"Hollow Radiance":['hr'],"Winter's Approach":['winters','fimbulwinter','fimbul'],"Overlord's Bloodmail":['bloodmail'],"Zaz'Zak's Realmspike":['zazzak','zaz zak','realmspike'],
 "Serylda's Grudge":['seryldas','serylda'],"Mortal Reminder":['mr reminder','mortal'],"Bloodletter's Curse":['bloodletters','bloodletter'],"Guinsoo's Rageblade":['guinsoos','guinsoo','rageblade','rb'],
 "Executioner's Calling":['exec','executioners'],"Needlessly Large Rod":['nlr','rod'],"B. F. Sword":['bf','bfs','bf sword'],"Amplifying Tome":['amp tome','tome'],"Null-Magic Mantle":['null magic','mantle','nmm'],
 "Doran's Blade":['db','dorans blade'],"Doran's Ring":['dr','dorans ring'],"Doran's Shield":['dshield','dorans shield'],"Dark Seal":['seal'],"Tear of the Goddess":['tear'],"Caulfield's Warhammer":['caulfields','warhammer'],
 "Seeker's Armguard":['armguard','seekers'],"Giant's Belt":['giants belt','belt'],"Vampiric Scepter":['vamp','vamp scepter'],"Serrated Dirk":['dirk'],"Last Whisper":['lw'],"Kindlegem":['kindle'],
 "Bami's Cinder":['bamis','bami'],"Hextech Alternator":['alternator'],"Fiendish Codex":['codex'],"Spectre's Cowl":['cowl','spectres'],"Hearthbound Axe":['hearthbound'],"Glowing Mote":['mote'],
 "Blackfire Torch":['blackfire','bft'],"Malignance":['malig'],"Stormsurge":['storm'],"Dusk and Dawn":['dnd','dusk'],"Bastionbreaker":['bastion'],"Gunmetal Greaves":['greaves'],"Terminus":['term'],
 "Sunfire Aegis":['sunfire'],"Protoplasm Harness":['protoplasm'],"Abyssal Mask":['abyssal'],"Warden's Mail":['wardens'],"Bramble Vest":['bramble'],"Chempunk Chainsword":['chempunk','chainsword'],
 "Cryptbloom":['crypt'],"Bandleglass Mirror":['bandleglass'],"Celestial Opposition":['celestial'],"Dream Maker":['dreammaker'],"Solstice Sleigh":['solstice'],"Bounty of Worlds":['bounty'],
 "Whispering Circlet":['circlet'],"Umbral Glaive":['glaive'],"Serpent's Fang":['fang','serpents'],"Hubris":['hub'],"Eclipse":['ecl'],"Endless Hunger":['hunger'],"Fated Ashes":['ashes'],
 "Recurve Bow":['recurve'],"Cloak of Agility":['cloak'],"Chain Vest":['vest'],"Cloth Armor":['cloth'],"Ruby Crystal":['ruby'],"Sapphire Crystal":['sapphire','blue crystal'],"Long Sword":['ls'],
 "Blasting Wand":['bw','wand'],"Negatron Cloak":['negatron'],"Rejuvenation Bead":['rejuv'],"Faerie Charm":['faerie'],"Oblivion Orb":['oblivion','orb'],"Lost Chapter":['chapter'],"Aether Wisp":['wisp']
};
const CHAMP_ALIASES={
 "Twisted Fate":['tf'],"Miss Fortune":['mf'],"Aurelion Sol":['asol','a sol'],"Jarvan IV":['j4','jarvan'],"Dr. Mundo":['mundo'],"Master Yi":['yi'],"Gangplank":['gp'],"Tahm Kench":['tk','tahm'],
 "Xin Zhao":['xin'],"Lee Sin":['lee'],"Kog'Maw":['kog'],"Rek'Sai":['rek'],"Cho'Gath":['cho'],"Kha'Zix":['kha','khazix'],"Vel'Koz":['vel','velkoz'],"Kai'Sa":['kaisa'],"Nunu & Willump":['nunu'],
 "Wukong":['wu','monkey'],"Heimerdinger":['heimer','donger'],"Fiddlesticks":['fiddle','fid'],"Ezreal":['ez'],"Cassiopeia":['cass'],"Kassadin":['kass'],"Malzahar":['malz'],"Morgana":['morg'],
 "Nautilus":['naut'],"Nocturne":['noc'],"Orianna":['ori'],"Pantheon":['panth'],"Sejuani":['sej'],"Tryndamere":['trynd'],"Tristana":['trist'],"Vladimir":['vlad'],"Volibear":['voli'],
 "Warwick":['ww'],"Xerath":['xer'],"Yasuo":['yas'],"Zilean":['zil'],"Katarina":['kat'],"LeBlanc":['lb'],"Lissandra":['liss'],"Mordekaiser":['mord','morde'],"Blitzcrank":['blitz'],
 "Caitlyn":['cait'],"Camille":['cam'],"Evelynn":['eve'],"Hecarim":['hec','hecarim'],"Kalista":['kali'],"Karthus":['karth'],"Leona":['leo'],"Malphite":['malph'],"Maokai":['mao'],"Nidalee":['nid','nida'],
 "Renekton":['renek','croc'],"Soraka":['raka'],"Amumu":['mumu'],"Alistar":['ali'],"Aphelios":['aph','alpha'],"Shyvana":['shyv'],"Qiyana":['qiy'],"Seraphine":['sera'],"Bel'Veth":['bel','belveth'],
 "K'Sante":['ksante'],"Renata Glasc":['renata'],"Trundle":['trund'],"Viktor":['vik'],"Yorick":['yori'],"Irelia":['irel'],"Lucian":['luc'],"Taliyah":['tali']
};
function norm(t){return String(t||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[’'`.]/g,'').replace(/&/g,' and ').replace(/[^a-z0-9]+/g,' ').trim();}
const SMALL=new Set(['of','the','and','a','an']);
const cache=new Map();
function keys(name,aliases){
 const k=name;if(cache.has(k))return cache.get(k);
 const n=norm(name),words=n.split(' ').filter(Boolean),big=words.filter(w=>!SMALL.has(w));
 const out={full:n,compact:n.replace(/ /g,''),noThe:n.replace(/^the /,''),words,initials:words.map(w=>w[0]).join(''),bigInitials:big.map(w=>w[0]).join(''),
  aliases:(aliases[name]||[]).map(norm).filter(Boolean)};
 cache.set(k,out);return out;
}
// Damerau-Levenshtein distance (swapped letters count as one), capped at max+1.
function dist(a,b,max){if(Math.abs(a.length-b.length)>max)return max+1;const d=[];for(let i=0;i<=a.length;i++)d[i]=[i];for(let j=0;j<=b.length;j++)d[0][j]=j;
 for(let i=1;i<=a.length;i++){let best=Infinity;for(let j=1;j<=b.length;j++){const c=a[i-1]===b[j-1]?0:1;d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+c);
  if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])d[i][j]=Math.min(d[i][j],d[i-2][j-2]+1);best=Math.min(best,d[i][j]);}if(best>max)return max+1;}return d[a.length][b.length];}
function near(a,b){if(a===b)return true;let diff=0;for(let i=0;i<a.length;i++)if(a[i]!==b[i]&&++diff>1)return false;return true;}
// Score how well `query` matches `name` (0 = no match; higher is better).
function score(query,name,aliases){
 const q=norm(query);if(!q)return 1;
 const qc=q.replace(/ /g,''),k=keys(name,aliases||{});
 if(k.aliases.includes(q))return 100;
 if(k.full===q||k.noThe===q||k.compact===qc)return 95;
 if(k.noThe.startsWith(q)||k.full.startsWith(q)||k.compact.startsWith(qc))return 90;
 if(k.aliases.some(a=>a.startsWith(q)))return 85;
 if(k.words.some(w=>w.startsWith(q)))return 80;
 if(qc.length>=2&&(k.bigInitials===qc||k.initials===qc))return 78;
 if(qc.length>=2&&(k.bigInitials.startsWith(qc)||k.initials.startsWith(qc)))return 70;
 // Several words typed: each must start a word of the name, in order ("blade ruined").
 const qw=q.split(' ');if(qw.length>1){let i=0;if(qw.every(p=>{while(i<k.words.length&&!k.words[i].startsWith(p))i++;return i++<k.words.length;}))return 65;}
 if(k.compact.includes(qc))return 60;
 if(k.aliases.some(a=>a.includes(q)))return 50;
 // Small typos: one letter off at the start of a word ("brute" finds The Brutalizer).
 if(qc.length>=4&&[...k.words,k.compact].some(w=>w.length>=qc.length&&near(w.slice(0,qc.length),qc)))return 40;
 // Typos anywhere: swapped, missing or extra letters ("yasou", "infinty edge", "rabadons deathcp").
 if(qc.length>=4){const max=qc.length<=5?1:2;if([k.compact,...k.words].some(w=>dist(qc,w,max)<=max||(w.length>qc.length&&dist(qc,w.slice(0,qc.length),max)<=max)))return 30;}
 return 0;
}
function rank(query,list,nameOf,aliases){
 return list.map((x,i)=>({x,i,sc:score(query,nameOf(x),aliases)})).filter(r=>r.sc>0).sort((a,b)=>b.sc-a.sc||a.i-b.i).map(r=>r.x);
}
const API={norm,score,rank,item:(q,name)=>score(q,name,ITEM_ALIASES),champion:(q,name)=>score(q,name,CHAMP_ALIASES),
 rankItems:(q,list)=>rank(q,list,x=>x.name,ITEM_ALIASES),rankChampions:(q,list)=>rank(q,list,x=>x.name,CHAMP_ALIASES),ITEM_ALIASES,CHAMP_ALIASES};
root.LabSearch=API;if(typeof module!=='undefined')module.exports=API;
})(typeof window!=='undefined'?window:globalThis);
