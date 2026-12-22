// The integrated town and lake share one inventory. Only the transport is
// replaced for the lake adapter test. No demo owner or generated town is used.
import {test} from 'node:test';
import {registerHooks} from 'node:module';
import assert from 'node:assert/strict';
import {createGame,tickPath,walkTo,getInteraction} from '../../../quest/game-core.mjs';
import {createShopOrders} from '../../../quest/shop-orders.mjs';
import {initialFishing,fishingView,applyFishing} from '../../../functions/quest-fishing.js';
import {convertProgress,progressView} from '../../../functions/quest-fishing-progress.js';
import {applyHarbor,parseHarbor} from '../../../functions/quest-harbor.js';
import {applyLake,parseLake,catForm} from '../../../functions/quest-lake.js';
import lakeSky from '../../../functions/quest-lake-sky.js';
import {supportFor} from '../../../functions/quest-lake-fight.js';
import {pier,growthForms} from './town-fixture.mjs';

function inventory(catches=0){
  const lake={boat:false,companion:null,rod:'bamboo',upgrades:{},coins:0,baits:{}};
  const fishing={...initialFishing(),schemaVersion:2,xp:catches,lake,
    progressV2:convertProgress(catches,{remainder:0,catches})};
  const gear=[{id:'town-wood-sword',gearId:'wood-sword',level:0},{id:'town-wood-shield',gearId:'wood-shield',level:0}];
  return {fishing,gear,equipped:{weapon:gear[0].id,shield:gear[1].id},run:null};
}

const invalid=()=>{throw Error('invalid');};
const check=(ok,message)=>{if(!ok)throw Error(message);};
const harbor=(state,data,balance=60)=>applyHarbor(state,parseHarbor(data,invalid),{balance},check);
const buy={action:'buyBoat',expectedCost:60},depart={action:'departLake'},back={action:'returnTown'};
const adopt=(coatId=0,name='こはく')=>({action:'adoptCat',coatId,name});
function deny(state,data,balance){
  const before=structuredClone(state);
  assert.throws(()=>harbor(state,data,balance));
  assert.deepEqual(state,before);
}

test('船着き場の案内経路と、桟橋のそば・対岸の川釣りを両立する',()=>{
  const game=createGame(),dock=pier(game);
  assert.ok(dock.walk(game));
  while(game.path.length>1)assert.equal(tickPath(game).type,'move');
  assert.equal(game.path[0],'harbor');
  const {x,y}=dock.target;
  assert.deepEqual([game.player.x,game.player.y],[x,y]);
  assert.equal(dock.interaction(game).id,'harbor');
  assert.equal(getInteraction(game).id,'fishing');
  assert.ok(walkTo(game,4,10));
  while(game.path.length)tickPath(game);
  game.player.facing='left';
  assert.equal(dock.interaction(game),null);
  assert.equal(getInteraction(game).id,'fishing');
});

test('船着き場で選ぶ一匹は6色から。未選択・購入前は出航できず、帰港中は再購入しない',()=>{
  for(const [coatId,name] of ['茶トラ','白猫','黒猫','サバトラ','三毛猫','ハチワレ'].entries()){
    const state=inventory(),lake=state.fishing.lake;
    assert.equal(lake.companion,null);
    deny(state,depart);
    const {payment}=harbor(state,buy);
    assert.equal(payment.delta,-60);
    deny(state,buy);deny(state,depart);
    for(const bad of [-1,6,1.5,'2',null])deny(state,adopt(bad));
    harbor(state,adopt(coatId,name));
    deny(state,adopt((coatId+1)%6));
    assert.deepEqual(lake.companion,{coatId,name,exp:0,selectedForm:0,auto:true});
    for(let i=0;i<2;i++){
      harbor(state,depart);assert.equal(lake.away,true);
      harbor(state,back);assert.equal(lake.away,false);
      assert.ok(lake.boat);assert.equal(lake.companion.coatId,coatId);
    }
  }
});

test('命名は12文字以内。未解放の姿を拒否し、姿の固定と自動成長を往復できる',()=>{
  const state=inventory();
  deny(state,adopt(1,'猫'.repeat(13)));
  harbor(state,adopt(1,' みかん '));
  const cat=state.fishing.lake.companion;
  assert.equal(cat.name,'みかん');
  deny(state,{action:'renameCat',name:'み\nかん'});
  for(const [i,form] of growthForms.entries()){
    cat.exp=form.exp;
    assert.equal(catForm(cat.exp),i);
    if(i>0)assert.equal(catForm(cat.exp-1),i-1);
    deny(state,{action:'setCatForm',selectedForm:i+1});
    for(let j=0;j<=i;j++){
      harbor(state,{action:'setCatForm',selectedForm:j});
      assert.deepEqual([cat.selectedForm,cat.auto],[j,false]);
    }
    harbor(state,{action:'setCatForm',selectedForm:null});
    assert.deepEqual([cat.selectedForm,cat.auto],[i,true]);
  }
});

test('残高不足と川釣り中には購入できず、累計60匹到達で無料になる',()=>{
  const state=inventory(59);
  deny(state,buy,59);deny(state,{...buy,expectedCost:0});
  state.fishing.cast={};
  deny(state,buy);
  const veteran=inventory(60);
  deny(veteran,buy);
  assert.equal(harbor(veteran,{...buy,expectedCost:0},0).payment,null);
  assert.equal(progressView(veteran.fishing).lifetimeCatches,60);
});

test('通信中断で再送する購入操作は同じ所有者の同じ番号を使い、完了後に破棄する',()=>{
  const pending=new Map();
  const stores={sessionStorage:{getItem:k=>pending.get(k),setItem:(k,v)=>pending.set(k,v),removeItem:k=>pending.delete(k)}};
  const order=createShopOrders(stores).saveOrder('owner',buy);
  const reload=createShopOrders(stores);
  assert.equal(reload.pendingOrder('other'),null);
  assert.deepEqual(reload.pendingOrder('owner'),order);
  assert.ok(order.data.requestId);
  reload.clearOrder(order);
  assert.equal(reload.pendingOrder('owner'),null);
});

function fishOnce(state,serial,prize=9999,heal=999){
  const requestId='town-lake-catch-'+serial;
  const cast={action:'castLake',habitat:'灯りの浅瀬',kind:'boat',season:1,time:1,weather:0,bait:0,target:8};
  applyLake(state,parseLake(cast,invalid),{now:1000,receivedAt:1000,requestId,roll:n=>n-1,
    skyAt:()=>({season:1,time:1,weather:0,run:6})},check);
  const current=state.fishing.lake.cast;
  assert.deepEqual(current.support,supportFor(state));
  const reel={action:'reelLake',castId:current.id,direction:current.direction==='left'?'right':'left',trace:[]};
  const {event}=applyLake(state,parseLake(reel,invalid),{now:41000,receivedAt:41000,
    roll:n=>n===10000?prize:n===1000?heal:n-1},check);
  assert.equal(event.type,'lakeCatch');
  return event.fish;
}

test('本編の装備を持って出航し、釣果による装備獲得と猫の成長を帰港後も残す',()=>{
  const state=inventory(17138),{fishing}=state;
  const before=progressView(fishing);
  assert.equal(before.level,40);
  harbor(state,adopt(4));harbor(state,{...buy,expectedCost:0});harbor(state,depart);
  const shield=fishOnce(state,1,0),sword=fishOnce(state,2,2);
  assert.equal(shield.gearId,'pearl-shield');assert.equal(sword.gearId,'marlin-sword');
  for(const [slot,fish] of [['weapon',sword],['shield',shield]]){
    state.equipped[slot]=state.gear.find(g=>g.gearId===fish.gearId).id;
  }
  assert.equal(supportFor(state).large,10);assert.ok(supportFor(state).load>=10);
  const snack=fishOnce(state,3);
  assert.equal(snack.gearId,undefined);
  const meal=parseLake({action:'feedCat',fishId:snack.id,shared:false},invalid);
  applyLake(state,meal,{},check);
  assert.throws(()=>applyLake(state,meal,{},check));
  harbor(state,back);
  assert.ok(fishing.lake.companion.exp>0);
  assert.equal(fishing.lake.meals,1);
  assert.deepEqual(fishing.fish,[shield,sword]);
  assert.equal(fishing.journal[snack.speciesId].count,3);
  assert.equal(progressView(fishing).lifetimeCatches,before.lifetimeCatches+3);
  assert.equal(state.gear.length,4);
});

test('帰港後にHPを回復できるのは、魚籠の未保護の湖魚だけ。食事後も図鑑が残る',()=>{
  const state=inventory(99000);
  harbor(state,adopt());harbor(state,{...buy,expectedCost:0});harbor(state,depart);
  const stock=[0,20,27,29].map((ticket,i)=>fishOnce(state,i,9999,ticket));
  harbor(state,back);
  const journal=structuredClone(state.fishing.journal);
  for(const [i,fish] of stock.entries()){
    const eat=()=>applyFishing(state,{action:'eatFish',fishId:fish.id},{healForMeal:hp=>hp},check);
    state.run={};assert.throws(eat);state.run=null;
    fish.location='tank';assert.throws(eat);fish.location='bag';
    fish.reserved=true;assert.throws(eat);delete fish.reserved;
    assert.equal(eat().event.amount,[6,12,24,40][i]);
    assert.throws(eat);
  }
  assert.equal(state.fishing.fish.length,0);
  assert.deepEqual(state.fishing.journal,journal);
});

test('湖の画面は本編の釣果、装備、なかまを読み、食事後も図鑑を保持して帰港する',async t=>{
  const state=inventory(801);
  harbor(state,adopt(2));harbor(state,{...buy,expectedCost:0});harbor(state,depart);
  const fish=fishOnce(state,1),requests=[],pending=new Map(),urls=[];
  const owner='local-owner';
  async function requestShop(uid,order){
    assert.equal(uid,owner);
    requests.push(order);
    if(order.action==='returnTown')harbor(state,order);
    else if(order.action==='feedCat')applyLake(state,parseLake(order,invalid),{},check);
    else assert.equal(order.action,'state');
    const fishing=fishingView(state.fishing,41000);
    fishing.lakeAccess='open';
    fishing.lakeFish=state.fishing.fish.filter(item=>item.origin==='lake-v2');
    return structuredClone({ownerUid:uid,fishing,gear:state.gear,equipped:state.equipped,run:state.run});
  }
  const dialog={open:false,classList:{add(){},remove(){}},querySelector:()=>({focus(){throw Error('Unexpected sync dialog');}}),
    showModal(){this.open=true;},close(){this.open=false;}};
  const web={
    location:{hostname:'127.0.0.1',pathname:'/quest/lake/',search:'?firebaseEmulators',replace:url=>urls.push(url)},
    window:globalThis,addEventListener(){},setInterval(){},document:{getElementById:()=>dialog,
      createElement:()=>({setAttribute(){}}),body:{append(){}},addEventListener(){}},
    sessionStorage:{getItem:k=>pending.get(k),setItem:(k,v)=>pending.set(k,v),removeItem:k=>pending.delete(k)},
    lakeSky,lakeClimate:null,lakeCycle:null,lakeSpecies:null,lakeCloud:null,lakeBuybackQuote:null,lakePayBands:null,testTransport:{requestShop,shopOwner:async()=>owner}
  };
  for(const [k,value] of Object.entries(web)){
    const previous=Object.getOwnPropertyDescriptor(globalThis,k);
    Object.defineProperty(globalThis,k,{value,configurable:true,writable:true});
    t.after(()=>{if(previous)Object.defineProperty(globalThis,k,previous);else delete globalThis[k];});
  }
  const hook=registerHooks({resolve(spec,context,next){
    if(context.parentURL?.endsWith('/lake-cloud.js') && ['../lake-equipment.mjs','../lake-buyback.mjs?v=lake-daily-1'].includes(spec))
      return next('../../../quest/'+spec.slice(3),{...context,parentURL:import.meta.url});
    if(context.parentURL?.endsWith('/lake-cloud.js') && spec.startsWith('../shop-network.mjs'))
      return {url:'data:text/javascript,export const {shopOwner,requestShop}=globalThis.testTransport',shortCircuit:true};
    return next(spec,context);
  }});
  t.after(()=>hook.deregister());
  await import('../shallows/species.js');
  await import('../shallows/lake-cloud.js');
  assert.equal(await lakeCloud.connect(),true);
  assert.equal(lakeBuybackQuote(lakeCloud.buyback,1).units,1);
  assert.deepEqual(lakePayBands(40).map(b=>b.rate),[40,20,10,4]);
  assert.deepEqual(lakeClimate.current(),lakeSky.current(41000));
  const initial=lakeCloud.read();
  assert.equal(lakeCloud.cat.coatId,2);
  assert.equal(initial.fish[0].id,fish.id);
  assert.deepEqual(initial.quest.equipped,state.equipped);
  const appearance=lakeCloud.equipment.preview(initial.quest,initial.quest.equipped);
  assert.equal(appearance.weapon.id,'wood-sword');
  assert.equal(appearance.shield.id,'wood-shield');
  assert.equal(initial.quest.landings,802);
  assert.equal(lakeCloud.count(fish.species),1);
  await lakeCloud.send('feedCat',{fishId:fish.id,shared:false});
  const result=lakeCloud.read();
  assert.ok(result.exp>0);
  assert.equal(result.fish.length,0);
  assert.equal(result.archivedFish[0].cm,fish.lengthMm/10);
  assert.equal(lakeCloud.count(fish.species),1);
  await lakeCloud.send('returnTown');
  assert.equal(pending.size,0);
  assert.equal(state.fishing.lake.away,false);
  assert.deepEqual(urls,['/quest/?firebaseEmulators&fromLake=1']);
  assert.deepEqual(requests.map(o=>o.action),['state','feedCat','returnTown']);
  assert.notEqual(requests[1].requestId,requests[2].requestId);
});
