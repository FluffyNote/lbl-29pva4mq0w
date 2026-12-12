/* League Build Lab — offline names/IDs for patch 26.24 Champion base stats
   are NEVER fabricated here: additional base stats come from Riot Data Dragon
   when the user/browser can retrieve the exact versioned dataset. */
(function(root){
'use strict';
const rosterNames = `
Aatrox|Ahri|Akali|Akshan|Alistar|Ambessa|Amumu|Anivia|Annie|Aphelios|Ashe|Aurelion Sol|Aurora|Azir|Bard|Bel'Veth|Blitzcrank|Brand|Braum|Briar|Caitlyn|Camille|Cassiopeia|Cho'Gath|Corki|Darius|Diana|Dr. Mundo|Draven|Ekko|Elise|Evelynn|Ezreal|Fiddlesticks|Fiora|Fizz|Galio|Gangplank|Garen|Gnar|Gragas|Graves|Gwen|Hecarim|Heimerdinger|Hwei|Illaoi|Irelia|Ivern|Janna|Jarvan IV|Jax|Jayce|Jhin|Jinx|K'Sante|Kai'Sa|Kalista|Karma|Karthus|Kassadin|Katarina|Kayle|Kayn|Kennen|Kha'Zix|Kindred|Kled|Kog'Maw|LeBlanc|Lee Sin|Leona|Lillia|Lissandra|Locke|Lucian|Lulu|Lux|Malphite|Malzahar|Maokai|Master Yi|Mel|Milio|Miss Fortune|Mordekaiser|Morgana|Naafiri|Nami|Nasus|Nautilus|Neeko|Nidalee|Nilah|Nocturne|Nunu & Willump|Olaf|Orianna|Ornn|Pantheon|Poppy|Pyke|Qiyana|Quinn|Rakan|Rammus|Rek'Sai|Rell|Renata Glasc|Renekton|Rengar|Riven|Rumble|Ryze|Samira|Sejuani|Senna|Seraphine|Sett|Shaco|Shen|Shyvana|Singed|Sion|Sivir|Skarner|Smolder|Sona|Soraka|Swain|Sylas|Syndra|Tahm Kench|Taliyah|Talon|Taric|Teemo|Thresh|Tristana|Trundle|Tryndamere|Twisted Fate|Twitch|Udyr|Urgot|Varus|Vayne|Veigar|Vel'Koz|Vex|Vi|Viego|Viktor|Vladimir|Volibear|Warwick|Wukong|Xayah|Xerath|Xin Zhao|Yasuo|Yone|Yorick|Yunara|Yuumi|Zaahen|Zac|Zed|Zeri|Ziggs|Zilean|Zoe|Zyra
`.trim().split('|');
const ddExceptions={"Bel'Veth":"Belveth","Cho'Gath":"Chogath","Kai'Sa":"Kaisa","Kha'Zix":"Khazix","LeBlanc":"Leblanc","Nunu & Willump":"Nunu","Renata Glasc":"Renata","Vel'Koz":"Velkoz","Wukong":"MonkeyKing"};
const slug=name=>name==='Master Yi'?'yi':name.toLowerCase().replace(/[^a-z0-9]/g,'');
const offlineChampions=rosterNames.map(name=>Object.freeze({
  id:slug(name),name,portrait:ddExceptions[name]||name.replace(/[^a-zA-Z0-9]/g,''),
  monogram:name.split(/\s+/).map(w=>w[0]).join('').slice(0,2).toUpperCase()
}));
const ROSTER=Object.freeze(Object.fromEntries(offlineChampions.map(c=>[c.id,c])));
const api={ROSTER,CHAMPIONS:offlineChampions,PATCH:'16.24.1',CHAMPION_URL:'https://ddragon.leagueoflegends.com/cdn/16.24.1/data/en_US/champion.json',slug};
root.LabRoster=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
