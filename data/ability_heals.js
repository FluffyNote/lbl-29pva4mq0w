/* League Build Lab — self-healing from champion abilities and items in the duel.
 * Every number is from the League Wiki ability and item data (patch 26.24), hand-checked.
 * Each entry matches hits in the duel by their title and says how much the caster heals:
 *   per:'cast'  once per cast (first landed hit of each cast)
 *   per:'hit'   on every landed hit that matches
 *   per:'window' after a matching cast, for `dur` seconds: extra life steal (autos) or a share of all damage
 *   per:'periodic' on a matching cast, at most once per `cd(c)` seconds
 * c holds: rank (of `letter`), level, ap, ad, bonusAd, maxHp, bonusHp, hp, missing, missingPct,
 * dealt (post-mitigation damage of the hit), raw (before resistances), foeMaxHp, lost4 (share of max
 * health lost in the last 4 s), title, melee.
 * Heals that depend on things a standing duel does not have (kills, terrain, allies, charges, forms,
 * channels the duel does not cast) are listed in NOT_COUNTED instead. */
(function(root){
'use strict';
const rk=(c,a,b,n=5)=>a+(b-a)*(Math.max(1,Math.min(n,c.rank||1))-1)/(n-1);
const lv=(c,a,b)=>a+(b-a)*(Math.max(1,Math.min(18,c.level))-1)/17;
const at=(L,levels,values)=>{let v=values[0];levels.forEach((l,i)=>{if(L>=l)v=values[i];});return v;};
const growth=L=>(L-1)*(0.7025+0.0175*(L-1));
const ALL=/./;
const HEALS={
 Aatrox:[
  {match:/Deathbringer Stance bonus/,per:'hit',amt:c=>c.dealt,why:'Deathbringer Stance'},
  {letter:'E',match:ALL,per:'hit',amt:c=>c.dealt*(0.16+0.013*c.bonusHp/100),why:'Umbral Dash (passive)'}],
 Darius:[{letter:'Q',match:/Decimate — blade/,per:'cast',amt:c=>0.17*c.missing,why:'Decimate'}],
 Vladimir:[
  {letter:'Q',match:/Transfusion/,per:'cast',amt:c=>rk(c,20,40)+0.35*c.ap+(/empowered/i.test(c.title)?lv(c,30,200)+(0.05+0.04*c.ap/100)*c.missing:0),why:'Transfusion'},
  {letter:'W',match:/Sanguine Pool/,per:'hit',amt:c=>0.30*(c.raw||c.dealt),why:'Sanguine Pool'},
  {letter:'R',match:/Hemoplague/,per:'cast',delay:0.4,amt:c=>rk(c,150,350,3)+0.7*c.ap,why:'Hemoplague'}],
 Fiora:[{match:/Vital proc|Grand Challenge vital/,per:'hit',amt:c=>lv(c,35,100),why:'Duelist\'s Dance'}],
 Warwick:[
  {match:/Eternal Hunger on-hit/,per:'hit',amt:c=>c.hpPct<0.25?2.5*c.dealt:c.hpPct<0.5?c.dealt:0,why:'Eternal Hunger'},
  {letter:'Q',match:/Jaws of the Beast/,per:'hit',amt:c=>rk(c,0.25,0.75)*c.dealt,why:'Jaws of the Beast'},
  {letter:'R',match:/Infinite Duress/,per:'hit',amt:c=>c.dealt,why:'Infinite Duress'}],
 Illaoi:[{match:/Tentacle (slam|Smash)/,per:'hit',amt:c=>0.05*c.missing,why:'Prophet of an Elder God'}],
 Briar:[
  {letter:'W',match:/Snack Attack/,per:'cast',amt:c=>0.05*c.maxHp+rk(c,0.24,0.40)*c.dealt,why:'Snack Attack'},
  {letter:'E',match:/Chilling Scream/,per:'cast',amt:c=>rk(c,0.10,0.16)*c.maxHp,why:'Chilling Scream'},
  {match:/Crimson Curse bleed/,per:'hit',amt:c=>0.25*c.dealt,why:'Crimson Curse'},
  {letter:'R',match:/Certain Death/,per:'window',dur:Infinity,ls:c=>rk(c,0.10,0.20,3),why:'Certain Death (life steal)'}],
 Sylas:[{letter:'W',match:/Kingslayer/,per:'cast',amt:c=>(rk(c,20,100)+0.3*c.ap+0.05*c.bonusHp)*(1+Math.min(1,c.missingPct/0.6)),why:'Kingslayer'}],
 Irelia:[{letter:'Q',match:/Bladesurge/,per:'cast',amt:c=>rk(c,0.09,0.13)*c.ad,why:'Bladesurge'}],
 Renekton:[{letter:'Q',match:/Cull the Meek/,per:'cast',amt:c=>{const e=/empowered|fury/i.test(c.title);return Math.min((rk(c,12,44)+0.17*c.bonusAd)*(e?3:1),rk(c,50,150)*(e?4:1));},why:'Cull the Meek'}],
 Naafiri:[{letter:'Q',match:/Darkin Daggers — second/,per:'cast',amt:c=>rk(c,55,115)+0.45*c.bonusAd,why:'Darkin Daggers'}],
 Volibear:[{letter:'W',match:/Frenzied Maul \(second\)/,per:'cast',amt:c=>rk(c,20,80)+rk(c,0.08,0.20)*c.missing,why:'Frenzied Maul'}],
 XinZhao:[{match:/Determination \(3rd hit\)/,per:'hit',amt:c=>at(c.level,[1,6,11],[0.02,0.035,0.05])*c.maxHp+at(c.level,[1,6,11],[0.4,0.5,0.7])*c.ap,why:'Determination'}],
 Ekko:[{letter:'R',match:/Chronobreak/,per:'cast',amt:c=>(rk(c,100,200,3)+0.6*c.ap)*(1+Math.min(3,3*c.lost4)),why:'Chronobreak'}],
 Yorick:[{letter:'Q',match:/Last Rites/,per:'cast',amt:c=>{const L=Math.max(1,Math.min(18,c.level));const base=L<=6?8+2*L:L<=12?20+3*(L-6):38+5*(L-12);return base+rk(c,0.06,0.10)*c.missing;},why:'Last Rites'}],
 TahmKench:[{letter:'Q',match:/Tongue Lash/,per:'cast',amt:c=>rk(c,10,50)+rk(c,0.05,0.07)*c.missing,why:'Tongue Lash'}],
 Trundle:[{letter:'R',match:/Subjugate/,per:'cast',spread:[[0,0.5],[1,0.125],[2,0.125],[3,0.125],[4,0.125]],amt:c=>(rk(c,0.20,0.30,3)+0.02*c.ap/100)*c.foeMaxHp,why:'Subjugate'}],
 Senna:[{letter:'Q',match:/Piercing Darkness/,per:'cast',amt:c=>rk(c,40,120)+0.4*c.bonusAd+0.35*c.ap,why:'Piercing Darkness'}],
 Smolder:[{letter:'R',match:/MMOOOMMMM/,per:'cast',amt:c=>rk(c,100,250,3)+0.75*c.bonusAd+0.75*c.ap,why:'MMOOOMMMM!'}],
 Cassiopeia:[{letter:'E',match:/Twin Fang \(poisoned\)/,per:'hit',amt:c=>rk(c,0.10,0.16)*c.ap,why:'Twin Fang'}],
 Zaahen:[
  {letter:'Q',match:/The Darkin Glaive/,per:'cast',amt:c=>rk(c,0.05,0.09)*c.maxHp,why:'The Darkin Glaive'},
  {letter:'R',match:/Grim Deliverance/,per:'cast',amt:c=>rk(c,82.5,181.5,3)+0.66*c.bonusAd,why:'Grim Deliverance'}],
 Ambessa:[{letter:'R',match:/Lacerate|Cunning Sweep|Sundering Slam|Repudiation|Public Execution/,per:'hit',amt:c=>(rk(c,0.15,0.20,3)+0.5*c.ls)*c.dealt,why:'Public Execution (passive)'}],
 Hecarim:[{letter:'W',match:/Spirit of Dread/,per:'window',dur:4,share:()=>0.25,why:'Spirit of Dread'}],
 Gragas:[{match:/Body Slam|Barrel Roll|Explosive Cask|Drunken Rage/,per:'periodic',cd:c=>at(c.level,[1,6,11,16],[12,10,8,6]),amt:c=>0.055*c.maxHp,why:'Happy Hour'}],
 Camille:[{letter:'W',match:/Tactical Sweep \(outer cone\)/,per:'hit',amt:c=>{const bonus=(rk(c,0.07,0.09)+0.025*c.bonusAd/100)*c.foeMaxHp;return c.raw>0?bonus*Math.min(1,c.dealt/c.raw):0;},why:'Tactical Sweep'}],
 Morgana:[{match:/Dark Binding|Tormented Shadow|Soul Shackles/,per:'hit',amt:c=>0.18*c.dealt,why:'Soul Siphon'}],
 Gwen:[{match:/A Thousand Cuts|Snip Snip|Needlework/,per:'hit',approx:true,amt:c=>{const n=/6 snips/.test(c.title)?6:1,pd=(0.01+0.006*c.ap/100)*c.foeMaxHp*(c.raw>0?Math.min(1,c.dealt/c.raw):1);return n*Math.min(0.67*pd,lv(c,12,40)+0.07*c.ap);},why:'A Thousand Cuts'}],
 Viego:[{match:/Mark second strike/,per:'hit',amt:c=>1.5*c.dealt,why:'Blade of the Ruined King'}],
 Belveth:[{letter:'E',match:/Royal Maelstrom slash/,per:'hit',amt:c=>rk(c,0.20,0.40)*c.dealt,why:'Royal Maelstrom (life steal)'}],
 Nasus:[{match:/Siphoning Strike/,auto:true,per:'hit',amt:c=>at(c.level,[1,7,13],[0.10,0.15,0.20])*c.dealt,why:'Soul Eater (life steal)'}],
 Olaf:[{match:/(?!)/,auto:true,per:'hit',amt:c=>(8+growth(c.level))/100*Math.min(1,c.missingPct/0.7)*c.dealt,why:'Berserker Rage (life steal)'}]};
// Abilities whose damage also counts for life steal from items (League Wiki: "applies life steal").
const LIFESTEAL_ABILITIES={Warwick:/Jaws of the Beast|Infinite Duress/,Volibear:/Frenzied Maul/,Senna:/Piercing Darkness/,Belveth:/Royal Maelstrom/,Aatrox:/Deathbringer Stance bonus/};
// Item heals (League Wiki item data).
const ITEM_HEALS=[
 {name:'Dusk and Dawn',id:'i2510',kind:'spellblade',cd:1.5,amt:c=>0.10*c.ap+0.03*c.bonusHp},
 {name:'Sundered Sky',id:'i6610',kind:'firstAuto',cd:10,amt:c=>(c.melee?0.9:0.45)*c.baseAd+0.04*c.missing},
 {name:'Unending Despair',id:'despair',kind:'every',cd:4,approx:true,amt:c=>2.5*0.03*c.bonusHp*c.mrFactor}];
const HEAL_AMP={visage:0.25}; // Spirit Visage: +25% healing received
const NOT_COUNTED=['Swain (Demonic Ascension drain)','Kha\'Zix (Void Spike, only inside the explosion)','Kayn (Rhaast form)','Udyr (Iron Mantle)','Tryndamere (Bloodlust needs Fury)','Dr. Mundo (Maximum Dosage)','Maokai and Nocturne (passives)','Lee Sin (Iron Will)','Aatrox World Ender and Briar\'s increased healing','support heals on allies'];
const API={HEALS,LIFESTEAL_ABILITIES,ITEM_HEALS,HEAL_AMP,NOT_COUNTED,rk,lv};
root.LabHeals=API;if(typeof module!=='undefined')module.exports=API;
})(typeof window!=='undefined'?window:globalThis);
