"use strict";

// Keep the six real-time pier models and the town renderer shared with the
// standalone game, without copying its demo inventory or peer simulation.
const {mkdir,readFile,writeFile}=require("node:fs/promises");
const {join}=require("node:path");

async function harborFiles(){
  const source=join(__dirname,"../tools/mizukagami/quest-local");
  const read=file=>readFile(join(source,file),"utf8");
  const files=new Map();
  for(const id of ["harbor-art","meeting","meeting-scene","meeting-pier","meeting-path",
    "town-companion","town-kittens","town-tabby","town-greetings"]){
    const name=id+".mjs";
    let code=(await read(name)).replaceAll("'./game-core.mjs?v=checkpoint-chests-v1'","'../../game-core.mjs?v=quest-cavern-1'");
    if(id==="meeting"){
      const point="installMeeting({commerce,";
      if(!code.includes(point)||!code.includes("await meetingScene(canvas)"))throw Error("Kitten meeting adapter changed");
      code=code.replace(point,"installMeeting({lakeLink,commerce,")
        .replace("await meetingScene(canvas)","await meetingScene(canvas).catch(error=>lakeLink.preview(canvas,error))")
        .replace("保存できませんでした。ブラウザの保存設定をご確認ください。","記録を確認できません。通信が戻ったら、船着き場でもう一度お試しください。");
    }
    files.set(name,code);
  }
  const dialogs=(await Promise.all(["harbor","meeting","my-tabby"].map(id=>read(id+".html")))).join("\n");
  files.set("dialogs.mjs","export const dialogs="+JSON.stringify(dialogs)+";\n");
  const styles=await Promise.all(["harbor","meeting","my-tabby"].map(id=>read(id+".css")));
  files.set("harbor.css",styles.join("\n"));
  return files;
}
async function stageHarbor(lakeRoot){
  const town=join(lakeRoot,"town");
  await mkdir(town,{recursive:true});
  for(const [name,contents] of await harborFiles())await writeFile(join(town,name),contents);
}
module.exports={stageHarbor,harborFiles};
