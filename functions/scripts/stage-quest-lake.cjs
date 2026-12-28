"use strict";

// Build only the quest and its lake. No credentials, operator commands,
// demo galleries, offline town copies or user saves belong in this tree.
const fs=require("node:fs/promises");
const path=require("node:path");
const http=require("node:http");
const root=path.resolve(__dirname,"../..");
const {stageHarbor}=require("../../quest/stage-harbor.cjs");
const {isLocal}=require("../quest-fishing-save");
const port=process.env.QUEST_STAGE_PORT==="4188"?4188:4178;
const origin="http://127.0.0.1:"+port;
const replaceSdk=code=>code.replace(/https:\/\/www\.gstatic\.com\/firebasejs\/[\d.]+\//g,"/sdk/");
const extension={".html":"text/html",".js":"text/javascript",".mjs":"text/javascript",".css":"text/css",
  ".png":"image/png",".webp":"image/webp",".jpg":"image/jpeg",".svg":"image/svg+xml",".woff2":"font/woff2",
  ".json":"application/json",".txt":"text/plain",".mp3":"audio/mpeg",".ogg":"audio/ogg",".wav":"audio/wav",
  ".bin":"application/octet-stream"};
async function build({integrated=false}={}){
  const tmp=path.join(root,"tmp");
  await fs.mkdir(tmp,{recursive:true});
  const out=await fs.mkdtemp(path.join(tmp,"quest-lake-web-"));
  await fs.writeFile(path.join(out,".gitignore"),"*\n");
  const quest=path.join(out,"quest"),lake=path.join(quest,"lake"),sdk=path.join(out,"sdk");
  await fs.mkdir(lake,{recursive:true});
  await fs.mkdir(sdk);
  const files=async(dir,destination,filter)=>{
    for(const file of await fs.readdir(dir,{withFileTypes:true})){
      const name=file.name;
      if(!file.isFile()||!filter(name))continue;
      const text=await fs.readFile(path.join(dir,name),"utf8");
      await fs.writeFile(path.join(destination,name),replaceSdk(text));
    }
  };
  await files(root,out,name=>["auth-session.js","auth-session-core.mjs","firebase-client.js","firebase-app-check.js",
    "firebase-session-services.mjs","firebase-functions-session.mjs","firebase-database-client.mjs","anju-pay-format.mjs","stamps.js"].includes(name));
  await fs.writeFile(path.join(out,"firebase-config.js"),
    'export const appCheckRecaptchaEnterpriseSiteKey="",firebaseConfig=null;\n');
  await fs.cp(path.join(root,"assets/firebase"),path.join(out,"assets/firebase"),{recursive:true});
  const town=path.join(root,"quest");
  await files(town,quest,name=>name==="index.html"||/\.(mjs|css)$/.test(name));
  await fs.cp(path.join(town,"assets"),path.join(quest,"assets"),{recursive:true});
  await fs.cp(path.join(town,"cavern"),path.join(quest,"cavern"),{recursive:true});
  if(integrated){
    // The trial must show the same gear rules and settlement messages as
    // the integrated lake. Keep standalone audio/sky previews independent.
    const files=await require("../../scripts/build-quest-lake.cjs").collect();
    for(const [name,data] of files){
      const file=path.join(lake,name);
      await fs.mkdir(path.dirname(file),{recursive:true});
      await fs.writeFile(file,/\.(m?js|html)$/.test(name)?replaceSdk(data.toString()):data);
    }
    return out;
  }
  const src=path.join(root,"tools/mizukagami/shallows");
  await fs.copyFile(path.join(root,"functions/quest-lake-sky.js"),path.join(lake,"lake-sky.js"));
  await files(src,lake,name=>name==="index.html"||/\.(js|css)$/.test(name));
  for(const dir of ["vendor","views","gear","angler-detail","craft-detail","fish-detail","kitten-detail",
    "land-detail","light-detail","water-detail","ember-detail","sound","radio"]){
    await fs.cp(path.join(src,dir),path.join(lake,dir),{recursive:true});
  }
  await stageHarbor(lake);
  for(const folder of [quest,lake]){
    const page=await fs.readFile(path.join(folder,"index.html"),"utf8");
    for(const link of page.matchAll(/<(?:script|link)\b[^>]*?\b(?:href|src)="\.\/([^"?]+)[^"]*"/g)){
      await fs.access(path.join(folder,link[1]));
    }
  }
  return out;
}

// Only the authenticated local guest can claim the fixed trial amount.
async function trial(req,res){
  if(!isLocal()||req.headers.origin!==origin||!req.headers.authorization?.startsWith("Bearer "))throw Error();
  const lookup=await fetch("http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:lookup?key=demo-api-key",{
    method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({idToken:req.headers.authorization.slice(7)})});
  if(!lookup.ok)throw Error();
  const user=(await lookup.json()).users?.[0];
  if(!user?.localId||user.disabled||user.email||user.phoneNumber||user.providerUserInfo?.length)throw Error();
  const advanced=req.url==="/trial/advanced";
  const {granted}=await require("./quest-trial-credit.cjs").grantTrialCredit(user.localId,advanced);
  res.writeHead(advanced&&!granted?409:204);res.end();
}

async function serve(){
  if(!isLocal())throw Error("The local demo project and emulator suite are required.");
  const out=await build({integrated:true});
  await fs.mkdir(path.join(out,"trial"));
  await fs.copyFile(path.join(__dirname,"quest-trial.html"),path.join(out,"trial/index.html"));
  const server=http.createServer(async(req,res)=>{
    try{
      if(req.headers.host!==new URL(origin).host)throw Error();
      if(req.method==="POST"&&["/trial/start","/trial/advanced"].includes(req.url))return await trial(req,res);
      if(!["GET","HEAD"].includes(req.method))throw Error();
      const url=new URL(req.url,origin);
      if(url.origin!==origin)throw Error();
      let name=decodeURIComponent(url.pathname);
      if(name==="/"||name==="/quest"||name==="/quest/"&&!url.searchParams.has("firebaseEmulators")){
        res.writeHead(302,{location:"/trial/?firebaseEmulators"});res.end();return;
      }
      if(name.endsWith("/"))name+="index.html";
      if(name.endsWith("/index.html")&&!url.searchParams.has("firebaseEmulators")){
        url.searchParams.set("firebaseEmulators","");
        res.writeHead(302,{location:name.slice(0,-10)+url.search});res.end();return;
      }
      if(name.includes("\\")||name.includes(":")||name.includes("\0"))throw Error();
      const file=path.resolve(out,"."+name);
      if(!file.startsWith(out+path.sep))throw Error();
      const type=extension[path.extname(file)];
      if(!type)throw Error();
      const data=await fs.readFile(file);
      res.writeHead(200,{"Content-Type":type,"Cache-Control":"no-store","X-Content-Type-Options":"nosniff",
        "Content-Security-Policy":"default-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline' 'unsafe-eval' blob: http://127.0.0.1:9000; connect-src 'self' blob: data: http://127.0.0.1:* ws://127.0.0.1:*"});
      res.end(req.method==="HEAD"?"":data);
    }catch{res.writeHead(404);res.end();}
  });
  await new Promise((resolve,reject)=>server.once("error",reject).listen(port,"127.0.0.1",resolve));
  console.log("Quick trial (80 demo Pay once): "+origin+"/trial/?firebaseEmulators");
  return server;
}
module.exports={serve,build,origin};
if(require.main===module)build().then(out=>console.log("Local staging directory:",out));
