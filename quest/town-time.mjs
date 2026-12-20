const minute=60000,japanOffset=9*60*minute;
const boundaries=[[5,'night','morning'],[10,'morning','day'],[16,'day','dusk'],[18,'dusk','night']];

// Only the scenery uses this wall-clock offset. Bite windows and game
// actions keep the monotonic clock and checks in the fishing controller.
let offset=0;
export function syncTownClock(serverNow) {
  if(Number.isFinite(serverNow))offset=serverNow-Date.now();
}
export function townNow() {return Date.now()+offset;}

export function townPeriodAt(timestamp=townNow()) {
  const hour=new Date(timestamp+japanOffset).getUTCHours();
  return boundaries.findLast(([start])=>hour>=start)?.[2] ?? 'night';
}

// Each of the three scenery bakes shares the same village depth map.
// Twilight keeps daylight detail while lights from the night bake come on.
export function townLight(period) {
  return period==='dusk'
    ? {from:'day',to:'night',blend:.35,warmth:1}
    : {from:period,to:period,blend:0,warmth:0};
}
export function townLightAt(timestamp=townNow()) {
  const local=new Date(timestamp+japanOffset);
  const minutes=local.getUTCHours()*60+local.getUTCMinutes()+local.getUTCSeconds()/60+local.getUTCMilliseconds()/minute;
  for(const [start,from,to] of boundaries) {
    const t=(minutes-start*60+5)/10;
    if(t<=0||t>=1)continue;
    const mix=t*t*(3-2*t);
    if(to==='dusk')return {from:'day',to:'night',blend:.35*mix,warmth:mix};
    if(from==='dusk')return {from:'day',to:'night',blend:.35+.65*mix,warmth:1-mix};
    return {from,to,blend:mix,warmth:0};
  }
  return townLight(townPeriodAt(timestamp));
}

export function townSeasonAt(timestamp = townNow()) {
  const month = new Date(timestamp + japanOffset).getUTCMonth() + 1;
  if (month >= 3 && month <= 5) return 'spring';
  if (month >= 6 && month <= 8) return 'summer';
  if (month >= 9 && month <= 11) return 'autumn';
  return 'winter';
}
