"use strict";

// Staged verbatim for the lake client. All buckets use absolute time, never
// local browser time, player identity, area visits or the number of reloads.
const lakeSky=(()=>{
  const minute=60000,halfHour=30*minute,schoolPeriod=5*minute,jst=9*60*minute;
  // Preserve the old photo and catch codes. Cloudy was added last.
  // Clear, fog, light rain, snow, overcast.
  const weights=[[55,10,15,0,20],[60,5,20,0,15],[55,10,15,0,20],[45,10,5,20,20]];
  function sample(bucket,stream){
    let n=(bucket^Math.imul(stream+1,0x9e3779b9))>>>0;
    n=Math.imul(n^(n>>>16),0x7feb352d);
    n=Math.imul(n^(n>>>15),0x846ca68b);
    return ((n^(n>>>16))>>>0)/4294967296;
  }
  function draw(season,unit){
    let ticket=Math.floor(unit*100);
    return weights[season].findIndex(w=>(ticket-=w)<0);
  }
  function current(ms){
    const date=new Date(ms+jst),hour=date.getUTCHours();
    const season=Math.floor(((date.getUTCMonth()+10)%12)/3);
    const time=hour<5||hour>=18?3:hour<10?0:hour<16?1:2;
    const slot=Math.floor(ms/halfHour),run=Math.floor(ms/schoolPeriod);
    return {season,time,weather:draw(season,sample(slot,0)),slot,run};
  }
  const smooth=x=>x*x*(3-2*x);
  function blend(ms){
    const {weather,slot}=current(ms),start=slot*halfHour;
    const prev=current(start-1),age=ms-start;
    // Match the town's ten-minute crossfade centred on each JST boundary.
    // The actual fishing period still changes at the exact hour.
    const fromTime=current(ms-5*minute).time,time=current(ms+5*minute).time;
    return {time,weather,fromTime,fromWeather:prev.weather,
      timeMix:fromTime===time?1:smooth(((age+5*minute)%halfHour)/(10*minute)),
      weatherMix:prev.weather===weather?1:smooth(Math.min(1,age/minute))};
  }
  function label(ms){
    const date=new Date(ms+jst);
    return (date.getUTCMonth()+1)+"月"+date.getUTCDate()+"日 "+date.toISOString().slice(11,16);
  }
  function clock(now){
    // Avoid allocating dates per object per rendered frame.
    let second,sky,frame,mix;
    return {
      current(){
        const ms=now(),tick=Math.floor(ms/1000);
        if(second!==tick){second=tick;sky=current(ms);}
        return sky;
      },
      blend(){
        const ms=now(),tick=Math.floor(ms/50);
        if(frame!==tick){frame=tick;mix=blend(ms);}
        return mix;
      },
      label:()=>label(now()),
    };
  }
  // Per free cast. Individual schools can also be sighted and targeted.
  function odds(fish,c){
    const matches=Number(fish.season===c.season)+Number(fish.time===c.time)+Number(fish.weather===c.weather);
    return (fish.bait===c.bait?[6,14,30,80]:[1,4,12,45])[matches];
  }
  function forecast(region,guest,c,canFish,catalogue=[]){
    const {season,time,weather}=c,first=6+region*2,resident=first+1;
    const unlocked=canFish(guest.id),chance=unlocked?odds(guest,c):0;
    // A single draw per area and five-minute interval. Switching bait only
    // changes the threshold for that draw, it cannot reroll a sighting.
    const visiting=chance===80||sample(c.run??0,region+1)*100<chance;
    const singles=[1,3,4].filter(canFish);
    const passing=singles[(region+season+time*2+weather)%singles.length];
    const local=canFish(resident),ids=[first,local?resident:passing];
    const change=(region+season*3+time+weather*2)%5;
    if(visiting)ids[guest.school?0:1]=guest.id;
    else if(local&&!(season===1&&!weather&&(time===1||time===2))){
      if(change%2===0)ids[0]=(season+weather+region+time)%2?2:0;
      else ids[1]=passing;
    }
    // One five-minute sighting every quarter hour. A seasonal guest keeps
    // priority in its slot. The other migrants remain available by blind cast.
    const migrants=catalogue.filter(f=>f?.migrant&&f.region===region&&canFish(f.id)).map(f=>f.id);
    if(migrants.length&&c.run%3===1){
      const id=migrants[Math.floor(c.run/3)%migrants.length],slot=catalogue[id].school?0:1;
      if(ids[slot]!==guest.id)ids[slot]=id;
    }
    return {region,ids,resident,guest,unlocked,visiting,chance,migrants};
  }
  return {current,clock,blend,label,draw,odds,forecast};
})();
if(typeof module!=="undefined"&&module.exports)module.exports=lakeSky;
else window.lakeSky=lakeSky;
