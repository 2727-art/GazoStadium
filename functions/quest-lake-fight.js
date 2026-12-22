"use strict";

// Replay signed seconds of actual reel input, not a success flag or a
// client-reported catch. Waiting for a bite or pausing the menu has no steps.
const {equippedPower,gearAbilities}=require("./quest-engine/gear-catalog.mjs");
const {species,stars}=require("./quest-lake-species");
const rods={
  bamboo:{level:1,power:100,strength:100,cost:100},
  oak:{level:10,power:110,strength:110,cost:300},
  crystal:{level:20,power:120,strength:125,cost:700},
  dragon:{level:50,power:135,strength:145,cost:1800},
  master:{level:99,power:150,strength:170,cost:4000},
};
function supportFor(state){
  const item=slot=>state.gear.find(g=>g.id===state.equipped[slot]);
  const weapon=item("weapon"),shield=item("shield");
  const power=g=>g?equippedPower(g):0;
  const percent=(g,max)=>Math.min(5,Math.round(50*power(g)/max)/10);
  const bane=gearAbilities(weapon).some(a=>a.id==="dragonBane"&&a.value>0);
  return {reel:percent(weapon,9),large:weapon?.gearId==="marlin-sword"?10:0,
    load:Math.round((percent(shield,7)+(shield?.gearId==="pearl-shield"?10:0))*10)/10,
    dragon:bane?10:0};
}
const {min,max,sin,cos,PI,exp}=Math;
const bodyRhythms=[[.03,1.62,4.7],[-.12,1.42,7.9],[-.06,1.48,9.2],[.01,2.05,3.4],[.14,1.82,5.2]];
const specialRhythms={
  25:[.17,1.85,4.1],26:[.07,1.66,5.6],27:[.13,2.28,2.6],28:[-.15,1.45,9.3],
  29:[-.08,1.63,6.9],31:[-.16,1.52,10.5],32:[.05,2.03,5.7],
};

// Same seed, burst order and integration steps as shallows/fish-fight.js.
function ordinaryFight(cast,steps,power,strength){
  const {species:index,support,catLevel}=cast;
  const grade=stars(index,cast.lengthMm),cm=cast.lengthMm/10;
  if(grade===1)return steps.length===0;
  const {lo,hi,body}=species[index];
  const runs=grade===4?(cm>=72?3:2):grade===3?1:0;
  const start=catLevel>=5?.20:.04;
  const [bias,span,beat]=specialRhythms[index]??bodyRhythms[body];
  let seed=cast.seed;
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const duration=(grade===2?1.4+cm*.047:grade===3?3.5+cm*.045:4.6+cm*.052)+random()*.45;
  const boost=1+(support.reel+(grade>=3?support.large:0))/100;
  const speed=power*.01*boost*(catLevel>=75?1.2:1)/duration;
  const strainRate=(100-support.load)/strength,phase=random()*2*PI;
  const bursts=Array.from({length:runs},(_,i)=>({
    mark:start+(1-start)*(i+1+bias+(random()-.5)*.20)/(runs+1),
    seconds:span+random()*.22+(cm-lo)/(hi-lo)*.17,
  }));
  let progress=start,strain=.32,time=0,idle=0,elapsed=0,completed=0;
  let rush=false,rescued=false,grace=0;
  for(let i=0;i<steps.length;i++){
    const dt=Math.abs(steps[i]),pressed=steps[i]>0;
    if(grace>0&&!pressed){
      grace-=dt;
      if(grace<1e-8)return false;
      continue;
    }
    grace=0;
    time+=dt;
    const wave=sin(beat*time+phase),burst=bursts[completed];
    if(!rush){
      idle=pressed?0:idle+dt;
      const drag=pressed?.42+.085*wave:.08;
      strain+=(drag-strain)*(1-exp(-5*dt));
      if(pressed){
        const stop=burst?.mark??1;
        progress=min(stop,progress+speed*dt*(1+.12*wave));
        if(progress===1)return i===steps.length-1;
        if(progress===stop){
          strain=max(.30,strain);
          rush=true;
          elapsed=0;
        }
      }
    }else{
      elapsed+=dt;
      const active=elapsed-.85;
      if(active>=0){
        const u=min(1,active/burst.seconds),force=sin(PI*u**(1+bias*2));
        if(pressed)strain=min(1,strain+min(dt,active)*(.70+.77*force)*strainRate);
        else strain+=(.19+.24*force-strain)*(1-exp(-6*dt));
        if(strain<1&&u===1){completed++;rush=false;}
      }
    }
    if(strain>=1||idle>=10-grade){
      if(catLevel<99||rescued)return false;
      rescued=true;grace=9;strain=.22;rush=false;idle=elapsed=0;
    }
  }
  return false;
}

// Reproduce the three timed runs in shallows/dragon-line.js. The legendary
// record uses only the duration of simulated steps and is never a bag item.
function dragonFight({catLevel,support},steps,power,strength){
  const marks=[.24,.53,.8],waves=[2.6,3.14,2.78];
  const boost=1+(support.reel+support.large+support.dragon)/100;
  let progress=catLevel>=5?.20:.04,elapsed=0,strain=.24,slack=0,run=-1,runTime=0,count=0;
  let rescued=false,grace=0;
  for(let i=0;i<steps.length;i++){
    const dt=Math.abs(steps[i]),pressed=steps[i]>0;
    elapsed+=dt;
    if(grace>0&&!pressed){
      grace-=dt;
      if(grace<=1e-8)return false;
      continue;
    }
    grace=0;
    if(run<0){
      if(pressed){
        slack=0;
        const gain=dt*(power/100)*boost*(catLevel>=75?1.2:1)*(.10+.012*cos(elapsed*3.2));
        progress=min(marks[count]??1,progress+gain);
      }else slack+=dt;
      strain+=((pressed?.48+.12*sin(4.16*elapsed):.065)-strain)*(1-exp(-3.6*dt));
      if(count<3&&progress>=marks[count]){
        run=count;runTime=0;slack=0;strain=max(.30,strain);
      }
    }
    if(run>=0){
      runTime+=dt;
      if(runTime>=.68){
        const u=min(1,(runTime-.68)/waves[run]),force=sin(PI*u);
        if(pressed)strain+=dt*(.48+.37*force)*(100-support.load)/strength;
        else strain+=(.31+.28*force-strain)*(1-exp(-5.2*dt));
        if(strain<1&&u>=1){run=-1;count++;}
      }else if(!pressed)strain=max(.17,strain-dt*.65);
    }
    if(strain>=1||slack>=8){
      if(catLevel<99||rescued)return false;
      rescued=true;run=-1;runTime=slack=0;grace=9;strain=.22;
    }else if(progress>=1)return i===steps.length-1;
  }
  return false;
}

function landed(cast,trace){
  const rod=rods[cast.rod],plus=cast.rodLevel*5;
  return (cast.species===5?dragonFight:ordinaryFight)(cast,trace,rod.power+plus,rod.strength+plus);
}
module.exports={supportFor,rods,landed};
