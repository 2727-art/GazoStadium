'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const path=require('node:path');
const read=file=>require('node:fs').readFileSync(path.join(__dirname,file),'utf8');
const source=read('cat-story.js');
const coats=['茶トラ','白猫','黒猫','サバトラ','三毛猫','ハチワレ'];
const actions=['nuzzle','doze','follow','tilt','pat','call'];
function setup(coatId=0,{demo=true,calm=false,width=393}={}){
 const label={},status={},ink={},paper={},storage=new Map();
 const body={classList:{contains(){return false;}}};
 const box={hidden:true,parentNode:body,dataset:{},classList:{add(){},remove(){}},
   querySelector:s=>s==='b'?label:status,querySelectorAll:()=>[ink,paper]};
 const toggle={setAttribute(k,v){this[k]=v;}};
 const document={body,getElementById:id=>({storyToggle:toggle,catStory:box})[id]};
 const localStorage={getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)};
 const env={document,localStorage,innerWidth:width,lakeLink:{coats,catName:()=>'<みけ>'}};
 const cat={coatId,signature:actions[coatId],root:{visible:true},watch:{}};
 vm.runInNewContext(source,env);
 const story=env.createCatStory(cat,{demo},{calm});
 const tick=(dt=.05,scene='quiet',voice)=>story.update(dt,scene,voice);
 const pose=(kind,phase=.2)=>{cat.watch={gesture:{kind,phase,weight:1}};tick();};
 return {box,label,status,ink,paper,cat,toggle,storage,tick,pose,document};
}
test('each coat describes its actual signature and has a distinct response to contact',()=>{
 const replies=new Set(),idle=new Set();
 for(const [i,kind] of actions.entries()){
   const x=setup(i);
   x.tick();assert.ok(x.box.hidden);
   x.pose(kind,.01);assert.ok(x.box.hidden);
   x.pose(kind);assert.equal(x.box.dataset.action,kind);
   assert.equal(x.label.textContent,coats[i]);
   assert.ok(!x.ink.textContent&&x.paper.textContent);
   const sentence=x.status.textContent;
   x.tick(1.9);assert.equal(x.status.textContent,sentence);
   assert.ok(x.ink.textContent&&!x.paper.textContent);
   x.cat.watch={close:{contact:.75}};x.tick();
   assert.equal(x.box.dataset.action,'pet');
   replies.add(x.ink.textContent+x.paper.textContent);
   x.tick(7);x.tick(3);assert.ok(x.box.hidden);
   x.cat.watch={};x.cat.manner=true;x.tick(.1,'boat');
   assert.ok(x.box.hidden);
   x.cat.manner=false;x.tick(45,'boat');x.cat.manner=true;x.tick(.1,'boat');
   assert.equal(x.box.dataset.action,'idle');
   idle.add(x.paper.textContent);assert.equal(x.storage.size,0);
 }
 assert.equal(idle.size,6);assert.equal(replies.size,6);
});
test('a quiet opening, deliberate return to lap, and cancellation never queue old captions',()=>{
 const x=setup();
 x.cat.watch={close:{lap:1}};x.tick();assert.ok(x.box.hidden);
 x.tick(2);x.cat.watch.close.lap=0;x.tick();
 x.cat.watch.close.lap=1;x.tick();assert.equal(x.box.dataset.action,'lap');
 x.tick(.1,false);assert.ok(x.box.hidden);assert.equal(x.status.textContent,'');
 x.cat.watch={gesture:{kind:'yawn',phase:.78,weight:.8}};x.tick();assert.ok(x.box.hidden);
 x.pose('doze');assert.equal(x.box.dataset.action,'doze');
 x.document.hidden=true;x.tick();assert.ok(x.box.hidden);
});
test('fish tracking and the moving light use separate descriptions, across all coats',()=>{
 for(let id=0;id<6;id++){
   const x=setup(id,{calm:true,width:1056});
   x.cat.watch={follow:.8};x.tick(.1,'wait');
   assert.match(x.ink.textContent,/魚/);
   x.tick(14,'wait');x.pose('follow');assert.match(x.ink.textContent,/光/);
   assert.ok(!x.paper.textContent);
 }
});
test('nickname is text only, demos do not reveal it, the switch writes only a display preference',()=>{
 const x=setup(4,{demo:false});
 x.pose('pat');assert.equal(x.label.textContent,'<みけ>');
 x.toggle.onclick();x.pose('tilt');assert.ok(x.box.hidden);
 assert.deepEqual([...x.storage],[['mizukagami.shallows.cat-story.v1','off']]);
 x.toggle.onclick();x.pose('tilt');assert.equal(x.box.dataset.action,'tilt');
 const preview=setup(4);preview.pose('pat');
 assert.equal(preview.label.textContent,'三毛猫');
});
test('a sound-specific sentence uses the actual action, coat and onset, never a queued sound',()=>{
 for(const [voice,kind,phase] of [['sweet','call',.18],['reply','call',.18],['call','call',.18],
   ['breath','doze',.22],['trill','pet',.2],['purr','pet',.2],['yawn','yawn',.14]]){
   const captions=new Set();
   for(let id=0;id<6;id++){
     const x=setup(id);
     const g={kind,phase:phase-.01,weight:1,seconds:7};
     x.cat.watch=kind==='pet'?{close:{contact:.2}}:{gesture:g};
     x.tick();assert.ok(x.box.hidden);
     if(kind==='pet')x.cat.watch.close.contact=.7;
     g.phase=phase;
     x.tick(.05,'quiet',voice);
     assert.equal(x.box.dataset.action,kind);
     assert.equal(x.box.dataset.voice,voice);
     captions.add(x.paper.textContent);
     x.tick(.05,false);assert.ok(x.box.hidden);
     assert.equal(x.box.dataset.voice,undefined);
     x.tick();assert.ok(x.box.hidden);
   }
   assert.equal(captions.size,6);
 }
});
test('preview coat does not override a linked choice or touch player data',()=>{
 const link=read('quest-link.js');
 function coat(search,cloud){
   const env={location:{search},URLSearchParams,localStorage:{getItem:()=>'2'},lakeCloud:cloud};
   env.window=env;vm.runInNewContext(link,env);
   return env.lakeLink.coat();
 }
 assert.equal(coat('?demo=water&coat=4'),4);
 assert.equal(coat('?demo=water&coat=4',{cat:{coatId:1}}),1);
 assert.equal(coat('?demo=water&coat=8'),2);
 assert.equal(coat('?coat=0'),2);
 assert.equal(coat('?demo=link&coat=5'),2);
});
