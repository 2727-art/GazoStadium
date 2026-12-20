import {test} from 'node:test';
import assert from 'node:assert/strict';
import {TILE,createGame,isWalkable} from '../../../quest/game-core.mjs';
import {createGreetings,meetingPath} from './town-fixture.mjs';

const game=createGame({seed:42});
function street(self='1',reduced=false){
  const greetings=createGreetings();
  const owners=[],cats=[];
  function add(id,x,coat,form){
    const local=id===self;
    const owner={kind:local?'hero':'visitor',peer:local?undefined:{id},x:(x+.5)*TILE,y:10.86*TILE};
    owners.push(owner);
    cats.push({kind:'tabby',seat:local?undefined:id,x:owner.x-TILE,y:owner.y,coat,form,
      moving:false,facing:'right',stride:0,idle:2});
  }
  add('1',11,0,0);
  add('2',14,5,2);
  function frame(time){
    const rendered=cats.map(c=>({...c}));
    const ordered=[...owners,...rendered];
    if(self==='2')ordered.reverse();
    greetings.update(game,ordered,self,time,reduced);
    return rendered;
  }
  return {frame,owners,cats,add};
}

test('同じ毛色を含む全324組が一度ずつ鼻を寄せ、両方が応えて前足を合わせ、元の位置に戻る',()=>{
  for(let a=0;a<18;a++)for(let b=0;b<18;b++){
    const {frame,cats}=street();
    for(const [i,n] of [a,b].entries())Object.assign(cats[i],{coat:n%6,form:Math.floor(n/6)});
    let nose=false,paw=false;
    const answered=[false,false],stages=[];
    for(let t=0;t<=18000;t+=100){
      const pair=frame(t),[l,r]=pair;
      assert.equal(l.meet?.stage,r.meet?.stage);
      if(!l.meet)continue;
      if(stages.at(-1)!==l.meet.stage)stages.push(l.meet.stage);
      assert.notEqual(l.meet.first,r.meet.first);
      assert.equal(l.meet.side,-r.meet.side);
      for(const [i,c] of pair.entries()){
        assert.equal(c.meet.otherCoat,pair[1-i].coat);
        assert.equal(c.meet.otherForm,pair[1-i].form);
        assert(isWalkable(game,Math.floor(c.x/TILE),Math.floor(c.y/TILE)));
        if(c.meet.answer>.98)answered[i]=true;
      }
      if(l.meet.nose===1||l.meet.paw===1){
        assert.equal(l.y,r.y);
        assert(Math.abs(r.x-l.x-l.meet.gap)<1e-6);
        if(l.meet.nose===1)nose=true;
        if(l.meet.paw===1)paw=true;
      }
    }
    assert(nose&&paw&&answered.every(Boolean));
    assert.deepEqual(stages,['notice','approach','hello','reply','leave']);
    assert.deepEqual(frame(23000),cats);
  }
});

test('両プレイヤーで相手、歩く方向、あいさつの順番が一致する',()=>{
  const a=street('1'),b=street('2');
  for(let t=0;t<15000;t+=40){
    const left=a.frame(t),right=b.frame(t);
    for(const i of [0,1]){
      assert.equal(left[i].x,right[i].x);
      assert.equal(left[i].y,right[i].y);
      assert.deepEqual(left[i].meet,right[i].meet);
    }
  }
});

test('片方の移動、釣り、退出でふれあいが中断し、それぞれの飼い主に戻る',()=>{
  for(const reason of ['walk','fishing','leave']){
    const {owners,cats,frame}=street();
    frame(0);frame(800);assert.equal(frame(5000)[0].meet.stage,'hello');
    if(reason==='walk')owners[0].walking=true;
    if(reason==='fishing')owners[1].peer.fishing=true;
    if(reason==='leave'){owners.pop();cats.pop();}
    const start=frame(5020);
    assert(!start.some(c=>c.meet));
    assert(start[0].moving);
    for(let t=5040;t<6900;t+=20)assert(!frame(t).some(c=>c.meet));
    assert.deepEqual(frame(7000),cats);
    if(reason!=='leave'){
      owners[0].walking=owners[1].peer.fishing=false;
      frame(7100);assert.equal(frame(7900)[0].meet.stage,'notice');
    }
  }
});

test('三匹目は先の二匹が解散してから参加する。同じ相手には繰り返さない',()=>{
  const {frame,add}=street();
  frame(0);frame(800);add('3',9,2,1);
  const pairs=[];
  for(let t=900;t<45000;t+=100){
    const active=frame(t).filter(c=>c.meet);
    if(!active.length)continue;
    assert.equal(active.length,2);
    const key=active.map(c=>c.coat).join('-');
    if(pairs.at(-1)!==key)pairs.push(key);
  }
  assert.deepEqual(pairs,['0-5','0-2']);
});

test('動きを減らす設定ではその場で向き合い、経路が塞がれたときは接近しない',()=>{
  const {frame,cats,owners}=street('1',true);
  frame(0);
  for(let t=800;t<9000;t+=160){
    const pair=frame(t);
    for(const [i,c] of pair.entries()){
      assert.equal(c.meet.stage,'notice');
      assert.equal(c.facing,i?'left':'right');
      assert.equal(c.meet.nose+c.meet.paw+c.meet.answer,0);
      assert.equal(c.x,cats[i].x);assert.equal(c.y,cats[i].y);
    }
  }
  const [a,b]=cats.map((c,i)=>({...c,ownerX:owners[i].x,ownerY:owners[i].y}));
  assert.equal(meetingPath(game,a,b,[{x:a.x,y:a.y}]),null);
});
