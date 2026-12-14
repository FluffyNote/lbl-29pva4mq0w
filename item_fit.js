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
const DAMAGE_OVERRIDE={Kaisa:'ad',KogMaw:'ad',Varus:'ad',Kayle:'ap',Shyvana:'ad',Gwen:'ap',Corki:'ad',Ezreal:'ad',Jax:'ad',Katarina:'ap',Akali:'ap',Diana:'ap',Ekko:'ap',Evelynn:'ap',Elise:'ap',Nidalee:'ap',Fizz:'ap',Kassadin:'ap',Mordekaiser:'ap',Sylas:'ap',Teemo:'ap',Rumble:'ap',Lillia:'ap',Gragas:'ap',Amumu:'ap',Zac:'ap',Malphite:'ap',Galio:'ap',Maokai:'ap',Singed:'ap',Volibear:'ad',Udyr:'ad',Warwick:'ad',Briar:'ad',Belveth:'ad'};
// On-hit champions: attack speed items with AP or AD fit them either way.
const ONHIT=new Set(['Kaisa','KogMaw','Varus','Kayle','Gwen','Shyvana','Azir','Jax']);
// Melee-only items (their cleave or splash only works in melee range).
const MELEE_ONLY=/Hydra|Stridebreaker|Sundered Sky/;
// Items whose damage stat is not in the flat stat list (they scale with base AD instead).
const AD_EXTRA=new Set(['steraks']);
// How many crit items are worth building. Yasuo and Yone double their crit chance, so 2 crit items
// already max it; everyone else stops at 3 (75%), the usual full crit core.
const CRIT_ITEMS_MAX={Yasuo:2,Yone:2};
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
 return {ad,ap,as:item.as>0,crit:item.crit>0,leth:item.lethality>0,mana:item.mana>0,tank:item.hp>0||item.armor>0||item.mr>0,hp:item.hp>0,kind:item.kind,onhit:item.onHit>0};
}
// Why an item does not fit (null = it fits).
function misfit(prof,item,level,buildItems){
 const t=traits(item);if(!t)return 'unknown item';
 if(t.kind==='starter')return 'starter item';
 // Enough crit: see critItemsMax.
 if(t.crit&&Array.isArray(buildItems)){const have=buildItems.filter(x=>x&&Number(x.crit)>0).length,max=critItemsMax(prof);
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
  if(t.tank&&!prof.tanky&&!(prof.support&&prof.tags.has('Tank')))return 'tank item';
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
const API={profile,traits,misfit,leaning,PROFILES};
root.LabItemFit=API;if(typeof module!=='undefined')module.exports=API;
})(typeof window!=='undefined'?window:globalThis);
