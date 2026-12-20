"use strict";

// The two curves are pinned to design/phase-1/levels.csv. Index 0 starts Lv.1.
const MAX_LEVEL=99;
const CURVE="lake-20000-v1";
function legacyThresholds() {
  const thresholds=[0,5,20,60,150,350,800];
  const start=thresholds.at(-1),steps=MAX_LEVEL-thresholds.length;
  const initialGap=start-thresholds.at(-2);
  const extra=54000-start-initialGap*steps;
  for (let step=1;step<=steps;step++) {
    const increase=Math.round(extra*step*(step-1)/(steps*(steps-1)));
    thresholds.push(start+initialGap*step+increase);
  }
  return thresholds;
}
function lakeThresholds() {
  const thresholds=[0];
  for (const [level,goal] of [[2,6],[3,14],[5,36],[10,120],[20,450],[30,1100],[40,2000],
    [50,3300],[60,5100],[70,7500],[80,10900],[90,15300],[99,20000]]) {
    const start=thresholds.at(-1),steps=level-thresholds.length;
    for (let i=1;i<=steps;i++) thresholds.push(Math.round(start+(goal-start)*i/steps));
  }
  return thresholds;
}
const legacy=legacyThresholds(),lake=lakeThresholds();
const cap=lake.at(-1);
const validCount=n=>Number.isSafeInteger(n) && n>=0;

// The original migration treated one catch as one XP. Later river saves
// carry hundredths of bonus XP and a separately verified catch count.
function convertProgress(oldXp,source) {
  if (!validCount(oldXp)) throw new RangeError("Invalid fishing XP");
  const detailed=source!==undefined;
  if (detailed && (!source || typeof source!=="object" || Array.isArray(source) ||
      !validCount(source.remainder) || source.remainder>99 || !validCount(source.catches))) {
    throw new RangeError("Invalid river progress");
  }
  const index=legacy.findLastIndex(start=>oldXp>=start);
  const base=detailed
    ? {curve:CURVE,baseCatchCount:source.catches,baseOldXp:oldXp,baseRemainder:source.remainder}
    : {curve:CURVE,baseCatchCount:oldXp};
  if (index===MAX_LEVEL-1) return {...base,wholeXp:cap,carryNum:0,carryDen:1};
  const scale=detailed?100:1;
  const d=(legacy[index+1]-legacy[index])*scale;
  const n=((oldXp-legacy[index])*scale+(detailed?source.remainder:0))*(lake[index+1]-lake[index]);
  return {...base,wholeXp:lake[index]+Math.floor(n/d),carryNum:n%d,carryDen:d};
}

// River XP remains in the original server units, including its hundredths.
// An independent lake ledger adds whole XP on the lake curve. Rebuilding
// from the current river interval prevents per-catch rounding drift.
function totals(progress,xp,remainder) {
  const lakeXp=progress.lakeXp??0;
  const river=convertProgress(xp,{remainder,catches:progress.baseCatchCount});
  const wholeXp=Math.min(cap,river.wholeXp+lakeXp);
  return {wholeXp,carryNum:wholeXp===cap?0:river.carryNum,carryDen:wholeXp===cap?1:river.carryDen};
}
function catchCount(p) {
  return p.baseCatchCount+(p.riverCatches??0)+(p.lakeCatches??0);
}
function validateProgress(p,xp,remainder=0) {
  if (!p || typeof p!=="object" || Array.isArray(p) || p.curve!==CURVE ||
      !validCount(xp) || !validCount(remainder) || remainder>99 ||
      !validCount(p.baseCatchCount) || !validCount(p.baseOldXp) ||
      !validCount(p.baseRemainder) || p.baseRemainder>99 || p.baseOldXp>xp ||
      p.baseCatchCount>p.baseOldXp || !validCount(catchCount(p)))return false;
  const added=Number(Object.hasOwn(p,"riverCatches"))+2*Number(Object.hasOwn(p,"lakeCatches"));
  if(Object.keys(p).length!==7+added || Object.hasOwn(p,"lakeCatches")!==Object.hasOwn(p,"lakeXp"))return false;
  const n=p.riverCatches??0,m=p.lakeCatches??0,lakeXp=p.lakeXp??0;
  if(!validCount(n)||!validCount(m)||!validCount(lakeXp)||
      (n===0 && (xp!==p.baseOldXp || remainder!==p.baseRemainder))||
      n>xp-p.baseOldXp || (n===xp-p.baseOldXp && remainder<p.baseRemainder) ||
      lakeXp<m || lakeXp>m*100)return false;
  const expected=totals(p,xp,remainder);
  return p.wholeXp===expected.wholeXp && p.carryNum===expected.carryNum && p.carryDen===expected.carryDen;
}
function progressView(fishing) {
  const {xp:rawXp,schemaVersion,progressV2:p}=fishing;
  const migrated=schemaVersion===2;
  if (migrated) {
    if (!validateProgress(p,rawXp,fishing.xpRemainder) || !fishing.lake ||
        typeof fishing.lake!=="object" || Array.isArray(fishing.lake)) throw new Error("Invalid v2 fishing progress");
  } else if (schemaVersion!==undefined || p!==undefined || fishing.lake!==undefined || !validCount(rawXp)) {
    throw new Error("Invalid legacy fishing progress");
  }
  const xp=migrated?p.wholeXp:rawXp;
  const thresholds=migrated?lake:legacy;
  const level=thresholds.findLastIndex(start=>xp>=start)+1;
  return {xp,level,maxLevel:MAX_LEVEL,levelStartXp:thresholds[level-1],nextLevelXp:thresholds[level]??null,
    ...(migrated?{schemaVersion,lifetimeCatches:catchCount(p),carryNum:p.carryNum,carryDen:p.carryDen,
      remainingXp:thresholds[level]===undefined?0:thresholds[level]-xp,lake:fishing.lake}:{})};
}

function creditRiverCatch(fishing,earnedHundredths=100) {
  if(!validCount(earnedHundredths)||earnedHundredths<100)throw new RangeError("Invalid river credit");
  const credited=earnedHundredths+(fishing.xpRemainder??0);
  const xp=fishing.xp+Math.floor(credited/100),remainder=credited%100;
  if(!validCount(credited)||!validCount(xp))throw new RangeError("Fishing XP overflow");
  if(fishing.schemaVersion===2){
    const p=fishing.progressV2;
    if(!validateProgress(p,fishing.xp,fishing.xpRemainder)||!validCount(catchCount(p)+1))
      throw new RangeError("Invalid river progress");
    p.riverCatches=(p.riverCatches??0)+1;
    Object.assign(p,totals(p,xp,remainder));
  }
  fishing.xp=xp;fishing.xpRemainder=remainder;
}
function creditLakeCatch(fishing,reward) {
  const p=fishing.progressV2;
  if(fishing.schemaVersion!==2||!Number.isSafeInteger(reward)||reward<1||reward>100||
      !validateProgress(p,fishing.xp,fishing.xpRemainder)||!validCount(catchCount(p)+1)||
      !validCount((p.lakeXp??0)+reward))throw new RangeError("Invalid lake credit");
  const before=p.wholeXp;
  p.lakeCatches=(p.lakeCatches??0)+1;
  p.lakeXp=(p.lakeXp??0)+reward;
  Object.assign(p,totals(p,fishing.xp,fishing.xpRemainder??0));
  return p.wholeXp-before;
}

module.exports={MAX_LEVEL,convertProgress,validateProgress,progressView,creditRiverCatch,creditLakeCatch};
