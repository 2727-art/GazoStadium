import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
  TILE, TOWN_TARGETS, createGame, getFishingWater, isWalkable, step,
  tickPath, walkTo, walkToLandmark, applyQuestItem
} from '../../../quest/game-core.mjs';
import {createCompanion,pier} from './town-fixture.mjs';
import {publicCompanion} from '../../../functions/quest-lobby.js';

// Field rendering adds all player sprites before the pier contributes its cats.
function walkFrame(dock,game,visitors,time,position=({peer})=>peer,party=[],reduceMotion=false){
  const hero={kind:'hero',x:(game.player.x+.5)*TILE,y:(game.player.y+.86)*TILE};
  const ordered=[hero,...party];
  for(const visitor of visitors.values()){
    const {x,y,moving}=position(visitor);
    ordered.push({kind:'visitor',peer:visitor.peer,walking:moving,x:(x+.5)*TILE,y:(y+.86)*TILE});
  }
  dock.walkers({game,view:game.player,hero,ordered,visitors,peerPosition:position,time,reduceMotion});
  return ordered.filter(o=>o.kind==='tabby');
}

test('猫の公開情報には毛色と姿だけを含み、未選択の人には猫を描かない',()=>{
  const game=createGame({seed:42}),lake={companion:null},dock=pier(game,lake);
  const choice={coatId:4,selectedForm:2};
  const privateData={...choice,name:'こはく',level:99,exp:3000,meals:180,skills:['九つの命']};
  const fresh={...game.player,id:'1'},chosen={...game.player,x:14,id:'2',cat:publicCompanion(privateData)};
  const visitors=new Map([fresh,chosen].map(peer=>[peer.id,{peer}]));
  assert.deepEqual(chosen.cat,choice);
  const draw=time=>walkFrame(dock,game,visitors,time).map(c=>[c.seat,c.coat,c.form]);
  assert.deepEqual(draw(0),[['2',4,2]]);
  lake.companion={coatId:1,selectedForm:0};
  assert.deepEqual(draw(150),[['local',1,0],['2',4,2]]);
  fresh.cat={coatId:5,selectedForm:0};
  assert.deepEqual(draw(300),[['local',1,0],['1',5,0],['2',4,2]]);
  delete fresh.cat;
  assert.deepEqual(draw(450),[['local',1,0],['2',4,2]]);
});

test('戦闘用のなかまと猫が同じ足跡をたどっても、猫は通れる位置に寄って表示する',()=>{
  const game=createGame({seed:42}),dock=pier(game,{companion:{coatId:2,selectedForm:0}});
  const [first]=walkFrame(dock,game,new Map(),0);
  const party=[{kind:'companion',x:first.x,y:first.y}];
  const [cat]=walkFrame(dock,game,new Map(),150,undefined,party);
  assert.ok(Math.abs(cat.x-first.x)>=18);
  assert.equal(cat.y,first.y);
  assert.ok(isWalkable(game,Math.floor(cat.x/TILE),Math.floor(cat.y/TILE)));
  assert.deepEqual(party,[{kind:'companion',x:first.x,y:first.y}]);
});

test('他の冒険者の猫が移動、休息、姿の変更、退出を反映する',()=>{
  const game=createGame({seed:42}),dock=pier(game);
  const peer={...game.player,id:'1',cat:{coatId:0,selectedForm:2}};
  const visitors=new Map([[peer.id,{peer}]]);
  const draw=(time,x=peer.x)=>walkFrame(dock,game,visitors,time,()=>({x,y:peer.y,moving:x!==peer.x}));
  assert.equal(draw(0)[0].form,2);
  for(let i=1;i<=4;i++){
    peer.x++;
    peer.facing='right';
    assert.ok(draw(i*150-75,peer.x-.5)[0].moving);
    draw(i*150);
  }
  const [resting]=draw(7600);
  assert.equal(resting.x,(peer.x-.5)*TILE);
  assert.ok(!resting.moving&&resting.idle>=6);
  peer.cat.selectedForm=0;
  assert.equal(draw(7800)[0].form,0);
  visitors.clear();
  assert.deepEqual(draw(8000),[]);
});

test('歩き始めと振り返りは表示中の姿に合わせ、別の旅人にも同じ足取りを描く',()=>{
  function track(form,reduced=false){
    const game=createGame({seed:42});
    const local=createCompanion(reduced);
    const peer={...game.player,id:'1',cat:{selectedForm:form,coatId:4}};
    const visitors=new Map([[peer.id,{peer}]]);
    const observer=createGame({seed:42}),dock=pier(observer);
    function frame(time,x=game.player.x,y=game.player.y){
      Object.assign(peer,game.player);
      const own=local.update(game,{x,y,catForm:form,coat:4},time);
      const [other]=walkFrame(dock,observer,visitors,time,()=>({x,y,moving:peer.x!==x||peer.y!==y}),[],reduced);
      assert.deepEqual(other,{kind:'tabby',seat:peer.id,...own});
      return own;
    }
    const start=frame(0);
    assert.equal(step(game,'right').type,'move');
    const midway=frame(1075,11.5);
    const end=frame(1150);
    assert.equal(end.x-start.x,TILE);
    assert.equal(step(game,'up').type,'move');
    const corner=frame(1225,12,9.5);
    const arrived=frame(1300);
    assert.equal(arrived.x-end.x,TILE);
    const facing=[frame(1450),frame(1560),frame(1800)].map(c=>c.facing);
    return {launch:midway.x-start.x,walk:corner.x-end.x,facing};
  }
  const [kitten,young,adult]=[0,1,2].map(i=>track(i));
  for(const phase of ['launch','walk']){
    assert.ok(kitten[phase]<adult[phase] && adult[phase]<young[phase]);
  }
  assert.deepEqual(kitten.facing,['right','up','up']);
  assert.deepEqual(young.facing,['up','up','up']);
  assert.deepEqual(adult.facing,['right','right','up']);
  for(const form of [0,1,2]){
    const still=track(form,true);
    assert.equal(still.launch,TILE/2);
    assert.equal(still.walk,TILE/2);
  }
});

// The town advances game.player first, then draws its 150 ms walk between tiles.
function stroll() {
  const game = createGame({seed:42}), actor = createCompanion();
  let time = 0;
  function draw({x,y,facing}=game.player, walking=false, catForm=0) {
    time+=30;
    const cat = actor.update(game,{x,y,facing,walking,catForm},time);
    if (game.zone !== 'town') {
      assert.equal(cat,null);
      return;
    }
    assert.ok(cat);
    const cx = cat.x/TILE-.5, cy = cat.y/TILE-.86;
    assert.ok(isWalkable(game,Math.round(cx),Math.round(cy)),`通行不可の位置 ${cx}, ${cy}`);
    // The paws sit near the tile's bottom edge, so also check the rendered pixel.
    assert.ok(isWalkable(game,Math.floor(cat.x/TILE),Math.floor(cat.y/TILE)),`足元が通行不可 ${cat.x}, ${cat.y}`);
    assert.ok(Math.hypot(cx-x,cy-y)<2,`プレイヤー ${x}, ${y} と猫 ${cx}, ${cy} の距離`);
    assert.equal(cat.form,catForm);
    return cat;
  }

  function move(command) {
    const {x,y} = game.player;
    const event = command ? step(game,command) : tickPath(game);
    if (event.type !== 'move') {
      draw();
      return event.type;
    }
    const {x:tx,y:ty,facing} = game.player;
    for (let i=1;i<=5;i++) draw({x:x+(tx-x)*i/5,y:y+(ty-y)*i/5,facing},i<5);
    return event.type;
  }

  function arrive() {
    let result;
    while (game.path.length) result=move();
    return result;
  }

  function rest() {
    let cat;
    for (let i=0;i<60;i++) cat=draw();
    assert.equal(cat.moving,false);
    assert.ok(cat.idle>0);
    const next=draw();
    assert.ok(next.idle>cat.idle);
    assert.deepEqual([next.x,next.y,next.stride],[cat.x,cat.y,cat.stride]);
    return next;
  }
  draw();
  return {game,draw,move,arrive,rest};
}

test('街の全目的地への案内と施設の利用を妨げず、洞窟には入らない',()=>{
  const {game,draw,arrive,rest}=stroll();
  for (const id of Object.keys(TOWN_TARGETS).filter(id=>id!=='gate')) {
    assert.ok(walkToLandmark(game,id),id);
    assert.equal(arrive(),id);
    const {x,y}=TOWN_TARGETS[id];
    if(id==='campfire')assert.equal(Math.abs(game.player.x-x)+Math.abs(game.player.y-y),1);
    else assert.deepEqual([game.player.x,game.player.y],[x,y]);
    rest();
  }
  assert.ok(walkToLandmark(game,'gate'));
  assert.equal(arrive(),'enter');
  assert.equal(game.zone,'dungeon');
  draw();
  assert.equal(applyQuestItem(game,'scroll').type,'return');
  assert.equal(game.zone,'town');
  draw();
  rest();
});

test('川沿いから橋を渡って折り返し、止まると後ろで待つ',()=>{
  const {game,draw,move,arrive,rest}=stroll();
  assert.ok(walkTo(game,5,10));
  arrive();
  const start=rest();
  for (let i=0;i<5;i++) move('down');
  const south=draw();
  assert.ok(south.moving);
  assert.ok(south.stride>start.stride);
  assert.equal(south.facing,'down');
  assert.ok(south.y<(game.player.y+.86)*TILE);
  for (let i=0;i<3;i++) move('up');
  const north=draw();
  assert.ok(north.stride>south.stride);
  assert.equal(north.facing,'up');
  assert.ok(north.y>(game.player.y+.86)*TILE);
  assert.equal(move('left'),'fishing');
  assert.ok(getFishingWater(game.player));
  rest();
});

test('船着き場への復帰と成長姿の切り替えで位置がずれない',()=>{
  const {game,draw,rest}=stroll();
  const {x,y}=pier(game).target;
  Object.assign(game.player,{x,y,facing:'left'});
  assert.equal(draw().moving,false);
  const cat=rest();
  for (const form of [1,2,0]) {
    const next=draw(game.player,false,form);
    assert.deepEqual([next.x,next.y],[cat.x,cat.y]);
  }
});

test('水際や街の端でのすれ違いで、足先が川や画面外にはみ出さない',()=>{
  const {game,draw,move}=stroll();
  for (const [x,y,out,back] of [
    [0,8,'right','left'], [2,8,'down','up'], [5,15,'left','right']
  ]) {
    Object.assign(game.player,{x,y,facing:'up'});
    draw();
    assert.equal(move(out),'move');
    assert.equal(move(back),'move');
  }
});
