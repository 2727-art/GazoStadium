// Build a single HTML file which can be opened from disk without a server.
const fs = require('node:fs');
const path = require('node:path');
const esbuild = require(process.env.ESBUILD_MODULE || 'esbuild');
const assets = path.resolve(__dirname, '../../assets');
const out = path.resolve(__dirname, '../preview/quest-new-year.html');
const art = {};

function embed(file, key) {
  const mime = file.endsWith('.png') ? 'png' : 'webp';
  art[key] = 'data:image/' + mime + ';base64,' + fs.readFileSync(file, 'base64');
}
for (const group of ['actors','town','gear','props','dungeon','cave','komorebi']) {
  for (const name of fs.readdirSync(path.join(assets,group))) {
    if (!/\.(webp|png)$/.test(name)) continue;
    if (group==='komorebi' && !/^(winter-|statue-|hearth|sanctuary|depth)/.test(name)) continue;
    if (group==='actors' && !/^(hero-wood|blade-wood|smith)\./.test(name)) continue;
    if (group==='gear' && !/^(traveler|coffer)\./.test(name)) continue;
    embed(path.join(assets,group,name),group+'/'+name);
  }
}
for (const file of ['winter-day.webp','winter-morning.webp','winter-night.webp','depth.png']) {
  embed(path.join(assets,'komorebi','new-year',file),'festive/'+file);
}
const bundle = esbuild.buildSync({
  entryPoints:[path.join(__dirname,'preview.mjs')],bundle:true,format:'esm',minify:true,write:false,
  banner:{js:'const art='+JSON.stringify(art)+';'}
});
const html = fs.readFileSync(path.join(__dirname,'preview.html'),'utf8')
  .replace('/* css */',()=>fs.readFileSync(path.join(__dirname,'preview.css'),'utf8'))
  .replace('/* bundle */',()=>bundle.outputFiles[0].text);
fs.mkdirSync(path.dirname(out),{recursive:true});
fs.writeFileSync(out,html);
console.log(out, fs.statSync(out).size, 'bytes');
