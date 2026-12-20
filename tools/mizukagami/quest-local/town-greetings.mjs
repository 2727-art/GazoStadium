import {TILE} from './game-core.mjs?v=checkpoint-chests-v1';
import {meetingPath} from './meeting-path.mjs';

// All the inputs below already exist on the public town view. The pair is
// identified by the two transient seats, even when both coats are identical.
const {min,max,hypot,abs}=Math;
const clamp=x=>min(1,max(0,x));
const ease=x=>clamp(x)**2*(3-2*clamp(x));
const hold=(p,a,b,c,d)=>ease((p-a)/(b-a))*ease((d-p)/(d-c));
const distance=(p,q)=>hypot(p.x-q.x,p.y-q.y);
const direction=(x,y)=>abs(x)>abs(y)?(x>0?'right':'left'):(y>0?'down':'up');
const curiosity=[.22,.44,.02,.38,.29,.11];
const delay=c=>curiosity[c.coat]+[.04,0,.19][c.form];
const pace=[67,84,58];

function lane(route,cat){
  const length=route.slice(1).reduce((n,p,i)=>n+distance(p,route[i]),0);
  return {route,length,seconds:max(.5,length/pace[cat.form]),delay:delay(cat),point:null};
}
// Parameterize both directions by distance. Preserve the corners of the path
// instead of cutting through a water tile on a diagonal.
function follow(cat,leg,progress,back){
  let left=leg.length*progress;
  const points=leg.route;
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],length=distance(a,b);
    if(left<=length||i===points.length-1){
      const f=length?clamp(left/length):1;
      cat.x=a.x+(b.x-a.x)*f;cat.y=a.y+(b.y-a.y)*f;
      if(length>1 && progress>0&&progress<1){
        cat.facing=back?direction(a.x-b.x,a.y-b.y):direction(b.x-a.x,b.y-a.y);
        cat.moving=true;cat.idle=0;
        cat.stride+=leg.length*(back?2-progress:progress);
      }
      leg.index=i;
      return;
    }
    left-=length;
  }
}
function greet(cat,other,pair,index,t,reduced){
  const side=pair.path.left===index?1:-1;
  const first=index===pair.lead, leg=pair.legs[index];
  const at=t-pair.arrive,reply=at-2.06,leave=reply-4.84;
  const stage=t<1?'notice':at<0?'approach':reply<0?'hello':leave<0?'reply':'leave';
  const phase=clamp((reply-(first?0:1.12))/(cat.form===2?2.22:1.87));
  const nose=hold(at,.15,.83,1.42,1.99);
  const paw=hold(reply,3.32,3.86,4.19,4.74);
  const answer=hold(phase,0,.19,.79,1);
  const weight=ease((t-.44*leg.delay)/.55)*ease((pair.end-t)/.38);
  cat.meet={stage,side,weight,nose,paw,phase,answer,first,reduced,
    otherForm:other.form,otherCoat:other.coat,
    gap:28-(9.66-.79*(cat.form+other.form))*nose-5.2*paw,
    listen:hold(reply-(first?1.12:0),0,.43,1.33,1.84),
    homeFacing:cat.facing,facing:direction(other.x-cat.x,other.y-cat.y)};
  if(reduced){
    Object.assign(cat.meet,{stage:'notice',weight:1,nose:0,paw:0,phase:0,answer:0,listen:0,gap:28});
    cat.facing=cat.meet.facing;
    return;
  }
  if(at<0){
    const walking=t-1-leg.delay;
    const progress=ease(walking/leg.seconds);
    follow(cat,leg,progress,false);
    if(!progress){
      cat.meet.waiting=true;
      cat.facing=cat.meet.facing;
    }else if(progress===1){
      cat.facing=side===1?'right':'left';
      cat.idle=.24+walking-leg.seconds;
    }
  }else if(leave<=0){
    cat.x=pair.path.x-side*(14-(4.83-.79*cat.form)*nose-2.6*paw);
    cat.y=pair.path.y;
    cat.facing=side===1?'right':'left';
  }else{
    follow(cat,leg,1-ease(leave/leg.seconds),true);
    if(leave>=leg.seconds){
      cat.idle=.24+leave-leg.seconds;
      cat.meet.home=true;
    }
  }
  leg.point={x:cat.x,y:cat.y};
}

// An interrupted cat retraces its own turns, then follows the owner's new
// footprints. This never blocks a player command, collision or interaction.
function catchUp(cat,trail,time){
  if(distance(trail.points.at(-1)??trail,cat)>TILE*2||time-trail.last>420)return false;
  trail.points.push({x:cat.x,y:cat.y});
  let step=(time-trail.last)*.39;
  trail.last=time;
  while(trail.points.length){
    const p=trail.points[0],d=distance(trail,p);
    if(step<d){
      const dx=p.x-trail.x,dy=p.y-trail.y;
      trail.x+=dx*step/d;trail.y+=dy*step/d;
      cat.x=trail.x;cat.y=trail.y;cat.moving=true;cat.idle=0;
      cat.stride=trail.stride+=step;cat.facing=direction(dx,dy);
      return true;
    }
    step-=d;trail.stride+=d;
    trail.x=p.x;trail.y=p.y;trail.points.shift();
  }
  return false;
}

export function createGreetings(){
  const pairs=new Map(),returns=new Map(),standing=new Map();
  let lastRoster='';
  function reset(){pairs.clear();returns.clear();standing.clear();lastRoster='';}
  function update(game,ordered,self,time,reduced){
    if(!self||game.zone!=='town'){reset();return;}
    const players=new Map(),cats=new Map();
    for(const a of ordered){
      if(a.kind==='hero')players.set(self,a);
      if(a.kind==='visitor')players.set(String(a.peer.id),a);
      if(a.kind==='tabby')cats.set(String(a.seat??self),a);
    }
    const ready=[];
    for(const id of standing.keys())if(!cats.has(id))standing.delete(id);
    for(const id of returns.keys())if(!cats.has(id))returns.delete(id);
    for(const [id,cat] of cats){
      const owner=players.get(id);
      if(!owner)continue;
      const tag=[id,owner.x,owner.y,cat.x,cat.y,cat.coat,cat.form].join('/');
      if(owner.walking||owner.peer?.fishing||owner.fishing||cat.moving){standing.delete(id);continue;}
      if(standing.get(id)?.tag!==tag)standing.set(id,{tag,readyAt:time+740,met:new WeakSet()});
      if(time>=standing.get(id).readyAt)ready.push(id);
    }
    ready.sort((a,b)=>a-b);
    const available=new Set(ready);
    for(const [key,pair] of pairs){
      if(!pair.ids.every((id,i)=>available.has(id)&&standing.get(id)?.tag===pair.tags[i])){
        pairs.delete(key);
        if(!reduced)pair.ids.forEach((id,i)=>{
          const leg=pair.legs[i],cat=cats.get(id);
          if(cat&&leg.point&&distance(leg.point,cat)>2){
            returns.set(id,{...leg.point,points:leg.route.slice(0,leg.index).reverse(),
              last:time-16,stride:cat.stride});
          }
        });
      }else{
        for(const id of pair.ids)available.delete(id);
        if(time>=pair.start+1000*pair.end){
          // The cats can now greet a third companion. Do not repeat the
          // same encounter until one of the two resting positions changes.
          const [a,b]=pair.ids.map(id=>standing.get(id));
          a.met.add(b);
          a.readyAt=b.readyAt=time+1600;
          pairs.delete(key);
        }
      }
    }
    for(const [id,trail] of returns){
      if(!catchUp(cats.get(id),trail,time))returns.delete(id);
      else available.delete(id);
    }
    // Search only when the resting group changes. Each cat can take part
    // in one greeting at a time. Candidate seat IDs are always ascending.
    const roster=[...available].map(id=>standing.get(id).tag).join('|');
    if(roster!==lastRoster){
      lastRoster=roster;
      const candidates=[];
      const start=id=>({...cats.get(id),ownerX:players.get(id).x,ownerY:players.get(id).y});
      for(const a of available)for(const b of available){
        if(+a>=+b||standing.get(a).met.has(standing.get(b)))continue;
        const d=distance(players.get(a),players.get(b));
        if(d<=TILE*3.2)candidates.push({a,b,d});
      }
      for(const {a,b} of candidates.sort((u,v)=>u.d-v.d)){
        if(!available.has(a)||!available.has(b))continue;
        const first=cats.get(a),second=cats.get(b);
        const obstacles=[...players.values(),...cats.values()].filter(p=>p!==first&&p!==second);
        for(const pair of pairs.values())if(time<pair.start+1000*pair.end)obstacles.push(pair.path);
        const path=meetingPath(game,start(a),start(b),obstacles);
        if(!path)continue;
        const ids=[a,b],legs=path.routes.map((r,i)=>lane(r,cats.get(ids[i])));
        const lead=legs[0].delay<=legs[1].delay?0:1;
        const arrive=1.52+max(...legs.map(l=>l.seconds+l.delay));
        const end=arrive+6.9+max(...legs.map(l=>l.seconds))+.52;
        pairs.set(a,{ids,tags:ids.map(id=>standing.get(id).tag),start:time,path,legs,lead,arrive,end});
        available.delete(a);available.delete(b);
      }
    }
    for(const pair of pairs.values()){
      const t=(time-pair.start)/1000;
      const [a,b]=pair.ids.map(id=>cats.get(id));
      const home={x:a.x,y:a.y,coat:a.coat,form:a.form};
      greet(a,b,pair,0,t,reduced);
      greet(b,home,pair,1,t,reduced);
    }
  }
  return {update,reset};
}
