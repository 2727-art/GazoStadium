'use strict';
// One hooked fish. Its size, build and seed fix the pace and the runs for
// the entire cast, including a second chance from the cat.
window.createFishFight=function(record,rod,catLevel,{reel=0,load=0,large=0}={}){
 const {min,max,PI,sin,exp}=Math;
 const {body,lo,hi}=lakeSpecies[record.species],cm=record.cm;
 const stars=lakeProgress.stars(record);
 const runs=stars===4?(cm>=72?3:2):stars===3?1:0;
 const start=catLevel>=5?.20:.04;
 const f={stars,runs,run:runs?1:0,progress:stars===1?1:start,strain:.32,tension:.52,
   mode:stars===1?'done':'reel',rush:false,force:0,grace:0,step,rescue};

 // A trout darts early, a bottom dweller pulls slowly, a carp saves
 // its strength for a late surge. Size also changes the length of a fight.
 const [bias,span,beat]=({
   25:[.17,1.85,4.1], // 星灯ニシキ
   26:[.07,1.66,5.6], // 真珠ダイ
   27:[.13,2.28,2.6], // 霧隠れナマズ
   28:[-.15,1.45,9.3], // 紅葉ヤマメ
   29:[-.08,1.63,6.9], // 氷晶サクラマス
   31:[-.16,1.52,10.5], // 雷紋チョウザメ
   32:[.05,2.03,5.7] // 暁竜ゴイ
 })[record.species]??[
   [.03,1.62,4.7],[-.12,1.42,7.9],[-.06,1.48,9.2],[.01,2.05,3.4],[.14,1.82,5.2]
 ][body];
 let seed=record.seed;
 const roll=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
 const duration=(stars===2?1.4+cm*.047:stars===3?3.5+cm*.045:4.6+cm*.052)+roll()*.45;
 const boost=1+(reel+(stars>=3?large:0))/100;
 const speed=rod.power*.01*boost*(catLevel>=75?1.2:1)/duration;
 const strainRate=(100-load)/rod.strength,phase=roll()*2*PI,slackLimit=10-stars;
 const bursts=Array.from({length:runs},(_,i)=>({
   mark:start+(1-start)*(i+1+bias+(roll()-.5)*.20)/(runs+1),
   seconds:span+roll()*.22+(cm-lo)/(hi-lo)*.17
 }));
 let time=0,idle=0,elapsed=0,completed=0;

 function step(dt,pressed){
   if(f.mode==='done'||f.mode==='snap'||f.mode==='loose')return;
   if(f.grace>0){
     if(!pressed){
       f.grace=max(0,f.grace-dt);
       if(f.grace<1e-8){f.grace=0;f.mode='loose';}
       return;
     }
     f.grace=0;
   }
   time+=dt;
   const wave=sin(beat*time+phase),burst=bursts[completed];
   if(!f.rush){
     idle=pressed?0:idle+dt;
     const drag=pressed?.42+.085*wave:.08;
     f.strain+=(drag-f.strain)*(1-exp(-5*dt));
     f.mode=idle>=slackLimit?'loose':idle>=slackLimit*.55?'slack':'reel';
     if(pressed){
       const stop=burst?.mark??1;
       f.progress=min(stop,f.progress+speed*dt*(1+.12*wave));
       if(f.progress===1)f.mode='done';
       else if(f.progress===stop){
         f.strain=max(.30,f.strain);
         f.mode='warning';f.rush=true;f.run=completed+1;elapsed=0;
       }
     }
   }else{
     // The warning is always safe. Taking up line is impossible during a run.
     elapsed+=dt;
     const active=elapsed-.85;
     if(active>=0){
       const u=min(1,active/burst.seconds);
       f.force=sin(PI*u**(1+bias*2));
       if(pressed)f.strain=min(1,f.strain+min(dt,active)*(.70+.77*f.force)*strainRate);
       else f.strain+=(.19+.24*f.force-f.strain)*(1-exp(-6*dt));
       if(f.strain>=1)f.mode='snap';
       else if(u===1){
         completed++;f.rush=false;f.force=0;f.mode='reel';f.run=min(runs,completed+1);
       }else f.mode=f.strain>.74?'danger':'rush';
     }
   }
   f.tension=min(1,.14+.80*f.strain+.225*f.force);
 }

 // The caller spends the one rescue for this cast. Keep the uncompleted
 // run at its mark so reeling again always gives its full warning.
 function rescue(){
   if(f.mode!=='snap'&&f.mode!=='loose')return;
   f.mode='reel';f.grace=9;f.strain=.22;f.tension=.32;
   f.rush=false;f.force=idle=elapsed=0;
 }
 return f;
};
