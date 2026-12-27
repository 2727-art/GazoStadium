// One offline page that walks the released flat cave and the 2.5D trial with
// the same game state. No network, account or saved progress is used.
// node quest/art/cavern-preview-src/build.cjs   (ESBUILD_MODULE may point at esbuild)
const fs=require('node:fs');
const path=require('node:path');
const esbuild=require(process.env.ESBUILD_MODULE || 'esbuild');
const assets=path.resolve(__dirname,'../../assets'),out=path.resolve(__dirname,'../preview');
const art={},types={'.webp':'image/webp','.png':'image/png','.bin':'application/octet-stream'};
for(const dir of ['town','gear','actors','komorebi','cave','dungeon','props','cavern']) {
  for(const file of fs.readdirSync(path.join(assets,dir))) {
    const type=types[path.extname(file)],key=dir+'/'+file;
    // The town never appears here, so its seasonal paintings stay out.
    if(!type || (dir==='komorebi' && file!=='depth.png'))continue;
    art[key]='data:'+type+';base64,'+fs.readFileSync(path.join(assets,key)).toString('base64');
  }
}
const bundle=esbuild.buildSync({
  entryPoints:[path.join(__dirname,'page.mjs')],write:false,bundle:true,format:'esm',minify:true,legalComments:'inline',
  banner:{js:'const art='+JSON.stringify(art)+';'},
});
const template=fs.readFileSync(path.join(__dirname,'page.html'),'utf8');
fs.mkdirSync(out,{recursive:true});
const page=template.replace('/* bundle */',()=>bundle.outputFiles[0].text.replace(/<\/script/g,'<\\/script'));
fs.writeFileSync(path.join(out,'cavern-2.5D.html'),page);
console.log('quest/art/preview/cavern-2.5D.html',(page.length/1048576).toFixed(1)+' MB');
