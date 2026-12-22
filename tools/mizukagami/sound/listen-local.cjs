'use strict';
// Local lake only. No emulator, Firebase connection, directory listing or writable endpoint.
const {build}=require('../../../functions/scripts/stage-quest-lake.cjs');
const path=require('node:path'),fs=require('node:fs/promises'),http=require('node:http');
const embers=require.main===module&&process.argv.includes('--embers');
const host='127.0.0.1',port=embers?4217:4213,origin='http://'+host+':'+port;
const home=embers?'/?demo=camp&area=lower&coat=0&embers':'/?demo=water&area=lower&view=aboard&coat=0&radio=live';
const mime={'.js':'text/javascript','.mjs':'text/javascript','.html':'text/html; charset=utf-8',
 '.css':'text/css','.mp3':'audio/mpeg','.wav':'audio/wav','.jpg':'image/jpeg','.png':'image/png',
 '.webp':'image/webp','.woff2':'font/woff2','.svg':'image/svg+xml','.json':'application/json'};
function lakePage(dir){
 return async(req,res)=>{
   try{
     if(req.headers.host!==host+':'+port||!['GET','HEAD'].includes(req.method))throw Error();
     const url=new URL(req.url,origin);
     if(url.origin!==origin)throw Error();
     if(url.pathname==='/'&&!url.search){
       res.writeHead(302,{Location:home});return res.end();
     }
     const file=url.pathname==='/'?'index.html':url.pathname.slice(1);
     if(!/^[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*(?:\.[A-Za-z0-9_-]+)+$/.test(file))throw Error();
     const type=mime[path.extname(file)];
     if(!type||file.endsWith('.html')&&file!=='index.html')throw Error();
     const full=await fs.realpath(path.join(dir,file));
     if(!full.startsWith(dir+path.sep))throw Error();
     const data=await fs.readFile(full);
     res.writeHead(200,{'Content-Type':type,'Content-Length':data.length,'Cache-Control':'no-cache','Cross-Origin-Resource-Policy':'same-origin'});
     res.end(req.method==='HEAD'?undefined:data);
   }catch{res.writeHead(404);res.end();}
 };
}
async function start(){
 const dir=await fs.realpath(path.join(await build(),'quest','lake'));
 const server=http.createServer(lakePage(dir));
 server.on('error',err=>{
   if(err.code!=='EADDRINUSE')throw err;
   console.log('Port '+port+' is already in use. If the preview is running, open '+origin+home);
   process.exitCode=1;
 });
 server.listen(port,host,()=>console.log(origin+home));
 setTimeout(()=>server.close(),2*3600*1000).unref();
}
module.exports={lakePage};
if(require.main===module)start().catch(err=>{console.error(err);process.exitCode=1});
