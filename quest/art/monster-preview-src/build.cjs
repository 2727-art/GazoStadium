// Generate a standalone, offline preview with Node.js. No package installation required.
// Run from any folder with node <path to quest>/art/monster-preview-src/build.cjs
const fs = require('node:fs');
const path = require('node:path');
const assets = path.resolve(__dirname,'../../assets');
const target = path.resolve(__dirname,'../preview/quest-monsters.html');
const source = file => fs.readFileSync(path.join(__dirname,file),'utf8');

function image(file) {
  const bytes = fs.readFileSync(path.join(assets,file));
  return 'data:image/'+path.extname(file).slice(1)+';base64,'+bytes.toString('base64');
}

// Ask the encounter generator for the actual first appearance of each colour.
// Its first roll chooses the species. The second keeps the new colour tier.
function appearances(encounter,kind,index) {
  const forms = [];
  for(let floor=1;floor<=99;floor++) {
    let first = true;
    const battle = encounter(floor,limit=>{
      if(!first)return 1;
      first = false;
      return Math.min(index,limit-1);
    },10000);
    if(battle.kind!==kind)continue;
    forms[battle.variant] ??= {name:battle.name,location:'鉱石の洞窟　地下'+floor+'階〜'};
  }
  return forms;
}

async function build() {
  const {MONSTERS,RARE_MONSTERS,LEVIATHAN} = await import('../../game-core.mjs');
  const {createEncounter} = await import('../../dungeon-battle.mjs');
  const {COMPANION_COLORS} = await import('../../companions.mjs');
  const {companionSkill} = await import('../../companion-skills.mjs');
  const rare = Object.values(RARE_MONSTERS);
  const table = {...MONSTERS,...RARE_MONSTERS,leviathan:LEVIATHAN};
  const entries = Object.entries(table).map(([kind,monster],i)=>{
    const {name,pattern} = monster;
    const painting = 'illustrations/'+kind+'.webp';
    const pixel = image('bestiary/'+kind+'.png');
    const art = fs.existsSync(path.join(assets,painting)) ? image(painting) : null;
    let forms;
    if(MONSTERS[kind]) {
      forms = appearances(createEncounter,kind,i);
      const golden = createEncounter(99,limit=>Math.min(i,limit-1),10000,true);
      forms.push({name:golden.name,location:'鉱石の洞窟　金色の群れ'});
    } else if(RARE_MONSTERS[kind]) {
      const end = rare[rare.indexOf(monster)+1]?.firstFloor;
      forms = [{name,location:'鉱石の洞窟　地下'+monster.firstFloor+(end?'〜'+(end-1)+'階':'階〜')}];
    } else forms = [{name,location:'こもれびの街　川辺'}];
    const skill = companionSkill({kind}).name;
    return {kind,name,pattern,forms,skill,pixel,art};
  });
  const data = {
    entries,colors:[...COMPANION_COLORS,'金色'],
    hall:image('bestiary/ruined-hall.png'),river:image('fishing/river.png'),
  };
  const html = source('gallery.html')
    .replace('/* style */',()=>source('gallery.css'))
    .replace('/* data */',()=>JSON.stringify(data).replaceAll('<','\\u003c'))
    .replace('/* script */',()=>source('gallery.js'));
  fs.mkdirSync(path.dirname(target),{recursive:true});
  fs.writeFileSync(target,html);
  const missing = entries.filter(m=>!m.art).map(m=>m.kind);
  console.log(path.basename(target),entries.length-missing.length+'/'+entries.length,
    missing.length?'using pixel fallback for '+missing.join(', '):'illustrations ready');
}
build().catch(error=>{ console.error(error); process.exitCode=1; });
