"use strict";
const {readFileSync}=require("node:fs");
const {join}=require("node:path");
const {runInNewContext}=require("node:vm");
const assert=require("node:assert/strict");
const {rods}=require("../../quest-lake-fight");

// Generate input with the actual browser fight. Let the server replay it.
const inert=()=>{};
const element={querySelector:()=>element,dataset:{},style:{},removeAttribute:inert};
const web={window:{},document:{getElementById:()=>element},createDragonSpray:()=>({clear:inert})};
const file=join(__dirname,"../../../tools/mizukagami/shallows/dragon-line.js");
runInNewContext(readFileSync(file,"utf8"),web,{filename:file});
module.exports=function dragonTrace(c,{rescue=false,dt=1/60}={}){
  const {power,strength}=rods[c.rod];
  const rod={power:power+c.rodLevel*5,strength:strength+c.rodLevel*5};
  const line={rod,support:c.support,legend:true,progress:c.catLevel>=5?.20:.04,stage:"fight"};
  const duel=web.window.createDragonLine(null,null,{cue:inert},null,line,null,{changes:{addEventListener:inert}});
  const trace=[];
  let retried=false;
  duel.enter("casting");
  while(line.progress<1&&trace.length<13000){
    const hold=!line.rush||rescue&&!retried;
    trace.push(hold?dt:-dt);
    if(!duel.fight(dt,hold,c.catLevel)){
      assert.ok(rescue&&!retried);
      duel.rescue();retried=true;
    }
  }
  assert.equal(line.progress,1);
  return trace;
};
