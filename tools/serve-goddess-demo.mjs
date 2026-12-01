import http from 'node:http';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {readFile} from 'node:fs/promises';

const root=fileURLToPath(new URL('../',import.meta.url));
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.mjs':'text/javascript; charset=utf-8','.png':'image/png','.mp3':'audio/mpeg','.webp':'image/webp'};
const entry='/quest/goddess-demo/';
const port=Number(process.argv[2] || 4340);
const server=http.createServer(async(req,res)=>{
  let pathname;
  try {pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);}
  catch {res.writeHead(400).end();return;}
  if(req.method!=='GET' && req.method!=='HEAD'){res.writeHead(405).end();return;}
  if(pathname==='/' || pathname==='/quest/' || pathname===entry.slice(0,-1)){res.writeHead(302,{Location:entry}).end();return;}
  if(pathname===entry)pathname+='index.html';
  const publicFile=/^\/quest\/(?:[\w-]+\.(?:css|mjs)|goddess-demo\/[\w.-]+|assets\/[\w/-]+\.(?:png|mp3))$/.test(pathname) || pathname==='/stamps.js';
  const type=types[path.extname(pathname)];
  if(!publicFile || !type){res.writeHead(404).end();return;}
  try {
    const data=await readFile(path.join(root,pathname));
    res.writeHead(200,{'Content-Type':type,'Content-Length':data.length,'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'});
    res.end(req.method==='HEAD'?undefined:data);
  } catch {res.writeHead(404).end();}
});
server.on('error',error=>{console.error(error.message);process.exitCode=1;});
server.listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+port+entry));
