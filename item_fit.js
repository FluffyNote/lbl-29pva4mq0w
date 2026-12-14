/* League Build Lab — which items a champion would really build.
 * Item ideas only show items that fit your champion: its damage type (AD or AP, from Riot's own
 * attack/magic ratings), class (Tank, Fighter, Assassin, Mage, Marksman, Support), resource (no
 * mana items for champions without mana), crit users, and what your current build already leans on.
 * The enemy decides the ranking: survival and damage are simulated against that exact enemy. */
(function(root){
'use strict';
const PROFILES=root.LabProfiles||(typeof require==='function'?require('./data/champion_profiles.js'):{});
// Champions that build crit without being marksmen (their kit is built around it).
const CRIT_USERS=new Set(['Yasuo','Yone','Tryndamere','MasterYi','Gangplank','Nilah','Shaco','Rengar']);
// Champions whose damage type Riot's ratings get wrong for usual builds.
const DAMAGE_OVERRIDE={Vex:'ap',TwistedFate:'ap',Seraphine:'ap',Kaisa:'ad',KogMaw:'ad',Varus:'ad',Kayle:'ap',Shyvana:'ad',Gwen:'ap',Corki:'ad',Ezreal:'ad',Jax:'ad',Katarina:'ap',Akali:'ap',Diana:'ap',Ekko:'ap',Evelynn:'ap',Elise:'ap',Nidalee:'ap',Fizz:'ap',Kassadin:'ap',Mordekaiser:'ap',Sylas:'ap',Teemo:'ap',Rumble:'ap',Lillia:'ap',Gragas:'ap',Amumu:'ap',Zac:'ap',Malphite:'ap',Galio:'ap',Maokai:'ap',Singed:'ap',Volibear:'ad',Udyr:'ad',Warwick:'ad',Briar:'ad',Belveth:'ad'};
// On-hit champions: attack speed items with AP or AD fit them either way.
const ONHIT=new Set(['Kaisa','KogMaw','Varus','Kayle','Gwen','Shyvana','Azir','Jax']);
// Melee-only items (their cleave or splash only works in melee range).
const MELEE_ONLY=/Hydra|Stridebreaker|Sundered Sky/;
// Items whose damage stat is not in the flat stat list (they scale with base AD instead).
const AD_EXTRA=new Set(['steraks']);
// How many crit items are worth building. Yasuo and Yone double their crit chance, so 2 crit items
// already max it; everyone else stops at 3 (75%), the usual full crit core.
const CRIT_ITEMS_MAX={Yasuo:2,Yone:2};
const CRIT_LATER=new Set(['i3032']);
const critItemsMax=p=>CRIT_ITEMS_MAX[p&&p.portrait]||3;
function profile(portrait,melee){
 const p=PROFILES[portrait]||{tags:[],res:'Mana',atk:5,mag:5,def:5};
 const dmg=DAMAGE_OVERRIDE[portrait]||(p.mag>p.atk?'ap':'ad');
 const tags=new Set(p.tags||[]);
 return {portrait,tags,dmg,mana:p.res==='Mana',crit:tags.has('Marksman')||CRIT_USERS.has(portrait),onhit:ONHIT.has(portrait),
  melee:melee!==false,tanky:tags.has('Tank')||(tags.has('Fighter')&&(p.def||0)>=5),support:tags.has('Support'),assassin:tags.has('Assassin'),def:p.def||0};
}
function traits(item){
 if(!item)return null;
 const ad=item.ad>0||item.lethality>0||item.armorPenPct>0||item.crit>0||item.onHitPhysical>0||AD_EXTRA.has(item.id);
 const ap=item.ap>0||item.magicPenFlat>0||item.magicPenPct>0;
 // Yun Tal Wildarrows shows 0% crit in its stats but builds up to 25% by attacking, so it counts as a crit item.
 const crit=item.crit>0||CRIT_LATER.has(item.id);
 return {ad:ad||crit,ap,as:item.as>0,crit,leth:item.lethality>0,mana:item.mana>0,tank:item.hp>0||item.armor>0||item.mr>0,hp:item.hp>0,kind:item.kind,onhit:item.onHit>0};
}
// Why an item does not fit (null = it fits).
function misfit(prof,item,level,buildItems){
 const t=traits(item);if(!t)return 'unknown item';
 if(t.kind==='starter')return 'starter item';
 // Enough crit: see critItemsMax.
 if(t.crit&&Array.isArray(buildItems)){const have=buildItems.filter(x=>x&&(Number(x.crit)>0||CRIT_LATER.has(x.id))).length,max=critItemsMax(prof);
  if(have>=max)return max===2&&CRIT_ITEMS_MAX[prof.portrait]?'crit already maxed (passive doubles it)':`already ${max} crit items`;}
 if((t.kind==='component'||(root.LabItemData&&root.LabItemData.REPEATABLE&&root.LabItemData.REPEATABLE.has(item.id)))&&level>=9)return 'component';
 if(t.kind==='support'&&!prof.support)return 'support item';
 if(t.mana&&!prof.mana)return 'no mana';
 if(!prof.melee&&MELEE_ONLY.test(item.name||''))return 'melee item';
 if(t.crit&&!prof.crit)return 'crit item';
 // Lethality is for assassins; crit champions only see it if their build already goes that way.
 if(t.leth&&(prof.dmg!=='ad'||(prof.crit&&!(buildItems||[]).some(b=>b&&b.lethality>0))))return 'lethality item';
 if(t.ad&&t.ap&&!t.as&&!prof.onhit)return 'hybrid AD and AP item';
 // Health bruiser items (Titanic Hydra, Black Cleaver…) are for fighters and tanks, not for
 // marksmen, crit users or pure assassins.
 if(t.ad&&!t.crit&&item.hp>=250&&!prof.tanky&&(prof.crit||(prof.assassin&&!prof.tags.has('Fighter'))))return 'bruiser item';
 if(t.ap&&!t.ad&&prof.dmg!=='ap'&&!(prof.onhit&&t.as))return 'AP item';
 if(t.ad&&!t.ap&&prof.dmg!=='ad')return 'AD item';
 if(!t.ad&&!t.ap){
  if(t.as)return prof.dmg==='ad'||prof.onhit?null:'attack speed item';
  if(t.tank&&((!prof.tanky&&!(prof.support&&prof.tags.has('Tank')))||(prof.crit&&!prof.tags.has('Tank'))))return 'tank item';
 }
 return null;
}
// How well an item matches what your current build already leans on (0 = neutral).
function leaning(item,buildItems){
 const t=traits(item);if(!t)return 0;let score=0;
 const b=buildItems.map(traits).filter(Boolean);if(!b.length)return 0;
 const share=k=>b.filter(x=>x[k]).length/b.length;
 for(const k of ['crit','leth','as','ap','hp','onhit','mana'])if(t[k])score+=share(k);
 return score;
}
/* Typical build for a game minute: a rule-of-thumb item order by class (finished items only, boots after
 * the first item), bought with a rough laner income. Every number here is an assumption the visitor can
 * change afterwards; none of it is live build data. */
const ENCHANTERS=new Set(['Janna','Lulu','Soraka','Nami','Sona','Yuumi','Milio','Karma','Renata','Ivern','Bard','Rakan','Seraphine','Taric']);
const BUILDS={
 marksman:{boots:'berserkers',items:["Yun Tal Wildarrows","Infinity Edge","Lord Dominik's Regards","Phantom Dancer","Bloodthirster","Guardian Angel","Mortal Reminder"]},
 onhit:{boots:'berserkers',items:["Blade of The Ruined King","Guinsoo's Rageblade","Kraken Slayer","Wit's End","Terminus","Guardian Angel"]},
 apOnhit:{boots:'berserkers',items:["Nashor's Tooth","Guinsoo's Rageblade","Rabadon's Deathcap","Shadowflame","Zhonya's Hourglass","Void Staff"]},
 critFighter:{boots:'berserkers',items:["Stormrazor","Infinity Edge","Bloodthirster","Death's Dance","Guardian Angel","Immortal Shieldbow","Mortal Reminder"]},
 fighter:{boots:'steelcaps',items:["Black Cleaver","Sterak's Gage","Death's Dance","Spirit Visage","Sundered Sky","Guardian Angel","Randuin's Omen"]},
 tank:{boots:'steelcaps',items:["Sunfire Aegis","Thornmail","Spirit Visage","Randuin's Omen","Force of Nature","Jak'Sho, The Protean","Kaenic Rookern"]},
 adAssassin:{boots:'lucidity',items:["Youmuu's Ghostblade","Profane Hydra","Serylda's Grudge","Edge of Night","Axiom Arc","Guardian Angel"]},
 apAssassin:{boots:'sorcs',items:["Hextech Rocketbelt","Lich Bane","Shadowflame","Zhonya's Hourglass","Rabadon's Deathcap","Void Staff"]},
 apFighter:{boots:'mercs',items:["Riftmaker","Liandry's Torment","Zhonya's Hourglass","Rabadon's Deathcap","Spirit Visage","Void Staff"]},
 mage:{boots:'sorcs',items:["Luden's Echo","Shadowflame","Rabadon's Deathcap","Zhonya's Hourglass","Void Staff","Banshee's Veil","Malignance","Liandry's Torment"]},
 enchanter:{boots:'lucidity',items:["Moonstone Renewer","Redemption","Mikael's Blessing","Ardent Censer","Imperial Mandate"]}};
const KIND_OVERRIDE={Garen:'fighter',Sett:'fighter',Ahri:'mage',Leblanc:'mage',Neeko:'mage',Zoe:'mage',Fizz:'apAssassin',Diana:'apAssassin',Ekko:'apAssassin',Evelynn:'apAssassin',Kassadin:'apAssassin',Akali:'apAssassin',Katarina:'apAssassin',Sylas:'apAssassin'};
function buildKind(p){const tg=p.tags;if(KIND_OVERRIDE[p.portrait])return KIND_OVERRIDE[p.portrait];
 if(ENCHANTERS.has(p.portrait))return 'enchanter';
 if(tg.has('Tank')&&(p.def>=7||!tg.has('Fighter')))return 'tank';
 if(tg.has('Marksman')&&p.dmg==='ad')return p.onhit?'onhit':'marksman';
 if(p.dmg==='ap'){if(p.onhit)return 'apOnhit';if(tg.has('Assassin')&&!tg.has('Mage'))return 'apAssassin';if(tg.has('Fighter')||p.tanky)return 'apFighter';return 'mage';}
 if(p.crit)return 'critFighter';
 if(tg.has('Assassin')&&!tg.has('Fighter'))return 'adAssassin';
 return 'fighter';}
// Rough averages for a laner (assumptions, shown to the visitor): 500 gold to start, then about 400 a
// minute; levels by minute below. Boots are counted as 1100 gold.
const GOLD_START=500,GOLD_PER_MIN=400,BOOTS_GOLD=1100;
const LEVEL_AT=[[0,1],[2,3],[4,5],[6,6],[8,7],[10,9],[12,10],[14,11],[16,12],[18,13],[20,14],[22,15],[25,16],[28,17],[32,18]];
const levelAt=min=>{let L=1;for(const [m,l] of LEVEL_AT)if(min>=m)L=l;return L;};
const goldAt=min=>GOLD_START+GOLD_PER_MIN*Math.max(0,min-1);
function typicalBuild(portrait,melee,minute,items){
 const p=profile(portrait,melee),kind=buildKind(p),plan=BUILDS[kind],byName={};
 for(const it of Object.values(items||{}))if(it&&it.name&&!byName[it.name])byName[it.name]=it;
 const gold=goldAt(minute);let left=gold;const bought=[];let boots=null;
 const conflicts=(root.LabInventory||(typeof require==='function'?require('./inventory.js'):null));
 for(const name of plan.items){const it=byName[name];if(!it)continue;
  if(misfit(p,it,18,bought)&&kind!=='enchanter')continue;
  if(conflicts&&bought.some(b=>conflicts.conflicts(it.id,b.id,items)))continue;
  if(bought.length>=5)break;
  if(it.cost>left)break;
  left-=it.cost;bought.push(it);
  if(!boots&&left>=BOOTS_GOLD){boots=plan.boots;left-=BOOTS_GOLD;}}
 if(!boots&&bought.length===0&&left>=BOOTS_GOLD){boots=plan.boots;left-=BOOTS_GOLD;}
 return {kind,minute,gold,left,level:levelAt(minute),items:bought.map(x=>x.id),boots};}
const API={profile,traits,misfit,leaning,PROFILES,BUILDS,typicalBuild,buildKind,levelAt,goldAt,GOLD_PER_MIN,GOLD_START,BOOTS_GOLD};
root.LabItemFit=API;if(typeof module!=='undefined')module.exports=API;
})(typeof window!=='undefined'?window:globalThis);
