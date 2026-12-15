// This replay is shared by the fishing controls and the server's landing check.
export const MAX_INPUTS = 64;
const spots = [
  {durationMs:10000, rate:52, runs:[52],       dashMs:1360, strain:132},
  {durationMs:16000, rate:33, runs:[70,32],    dashMs:1160, strain:160},
  {durationMs:18000, rate:36, runs:[78,51,23], dashMs:1020, strain:180},
];

// Roll once on the server. Store the resulting power and thresholds with the cast.
export function makeFight({spot,level,fishLevel,size,roll,stats={}}) {
  const {durationMs,rate,runs}=spots[spot];
  const gap=level-fishLevel;
  const skill=1+.52*Math.sign(gap)*(1-Math.exp(-Math.abs(gap)/18));
  const power=Math.round((100+(stats.power ?? 0))*rate*skill/(1+.35*size))/100;
  return {spot,durationMs:durationMs+Math.round((stats.time ?? 0)*1000),
    power,relief:stats.relief ?? 0,quick:stats.quick ?? 0,runs:runs.map(hp=>hp+roll(9)-4)};
}

const WINDUP_MS=220, GRACE_MS=240, PERFECT_MS=440, BOOST_MS=1100;
// Integer units keep the instant a fish runs identical across browsers and Node.
// Half-percent units preserve exact relief. Only continuous pulling is discounted.
const HP=1_000_000, FULL_LOAD=200, TENSION=1000*FULL_LOAD;

// Inputs are alternating down/up times in ms from the first press (always 0).
// Step directly to each input, dash, or bonus boundary, never by render frame.
export function simulateFight({spot,durationMs,power,runs,relief=0,quick=0},inputs,elapsedMs) {
  const {dashMs,strain}=spots[spot];
  const load=FULL_LOAD-2*relief;
  const limit=Math.min(durationMs-1,Math.floor(elapsedMs));
  let hp=100*HP, stress=0, dashIndex=0, now=0, pressed=null, dash=null;
  let perfect=false, boost=0, warnUntil=0, reason=null;

  function strainLine(amount,cause='snap') {
    stress=Math.max(0,Math.min(100*TENSION,stress+amount));
    if(stress===100*TENSION)reason=cause;
  }
  function advance(end) {
    while(now<end && hp>0 && !reason) {
      if(dash!==null) {
        // Holding through the dash never runs down its clock to a safe state.
        if(pressed!==null) {
          const danger=pressed<dash?Math.max(now,dash+GRACE_MS):now;
          strainLine(Math.max(0,end-danger)*strain*load);
          now=end;
        } else {
          const until=Math.max(now,Math.min(end,dash+dashMs));
          strainLine(-95*(until-now)*FULL_LOAD);
          now=until;
          if(now>=dash+dashMs) {
            dash=null;
            boost=perfect?BOOST_MS:0;
            perfect=false;
          }
        }
      } else if(pressed===null) {
        strainLine(-60*(end-now)*FULL_LOAD);
        now=end;
      } else {
        const wait=pressed+WINDUP_MS-now;
        const target=(runs[dashIndex]??0)*HP;
        const damage=Math.round(power*(boost>0?1300:1000));
        const dt=wait>0?Math.min(end-now,wait):
          Math.min(end-now,Math.ceil((hp-target)/damage),boost||Infinity);
        strainLine(dt*(8+2*spot)*load);
        now+=dt;
        if(wait>0 || reason)continue;
        hp=Math.max(target,hp-damage*dt);
        boost=Math.max(0,boost-dt);
        if(hp===target && hp>0) {
          dash=now;
          dashIndex++;
          boost=warnUntil=0;
        }
      }
    }
  }

  for(let i=0;i<inputs.length && inputs[i]<=limit;i++) {
    advance(inputs[i]);
    if(!hp || reason)break;
    if(i===MAX_INPUTS-1){reason='spam';break;}
    if(pressed===null) {
      pressed=now;
      if(dash!==null) {
        perfect=false;
        strainLine(42*TENSION,'spam');
      }
    } else {
      if(dash!==null)perfect=pressed<dash && now-dash<=PERFECT_MS+quick;
      else if(now-pressed<WINDUP_MS) {
        warnUntil=now+1050;
        strainLine(37*TENSION,'spam');
      }
      pressed=null;
    }
  }
  advance(limit);
  if(!reason && hp>0 && elapsedMs>=durationMs)reason='timeout';
  const active=!reason && hp>0;
  const held=active && pressed!==null;
  const phase=reason?'miss':!hp?'catch':dash===null?'reel':held?'dash':'rest';
  return {hp:hp/HP,stress:stress/TENSION,phase,held,perfect:active&&perfect,
    bonus:active&&boost>0,warning:active&&now<warnUntil,dashIndex,reason};
}
