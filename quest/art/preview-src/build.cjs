// Standalone offline field viewer. The game itself needs no bundler.
// node quest/art/preview-src/build.cjs  (ESBUILD_MODULE can point at esbuild)
const fs=require('node:fs');
const path=require('node:path');
const esbuild=require(process.env.ESBUILD_MODULE || 'esbuild');
const assets=path.resolve(__dirname,'../../assets');
const out=path.resolve(__dirname,'../preview');
const art={};
for(const dir of ['town','gear','actors','komorebi','cave','dungeon','props']) {
  for(const file of fs.readdirSync(path.join(assets,dir))) {
    if(!/\.(webp|png)$/.test(file))continue;
    const key=dir+'/'+file;
    const image=fs.readFileSync(path.join(assets,key)).toString('base64');
    art[key]='data:image/'+file.split('.').at(-1)+';base64,'+image;
  }
}
const bundle=esbuild.buildSync({
  entryPoints:[path.join(__dirname,'preview.mjs')],write:false,bundle:true,format:'esm',minify:true,
  banner:{js:'const art='+JSON.stringify(art)+';'},
});
const template=fs.readFileSync(path.join(__dirname,'preview.html'),'utf8');
fs.mkdirSync(out,{recursive:true});
fs.writeFileSync(path.join(out,'quest-2.5D.html'),template.replace('/* bundle */',()=>bundle.outputFiles[0].text));
