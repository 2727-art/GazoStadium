"use strict";

const {randomUUID}=require("node:crypto");
const {simulateFight}=require("../quest-engine/river-fight.mjs");

// Exercise a full cast in the demo emulator without patching in a reward.
function landingOrder({id,fight}) {
  const inputs=[0];
  for(let elapsedMs=40;elapsedMs<=fight.durationMs;elapsedMs+=40) {
    const {phase,held}=simulateFight(fight,inputs,elapsedMs);
    if(phase==="catch")return {action:"landFish",requestId:randomUUID(),castId:id,inputs,elapsedMs};
    if(phase==="dash" && held || phase==="reel" && !held)inputs.push(elapsedMs);
  }
  throw new Error("Unable to land test fish");
}

async function afterWinding(cast) {
  const order=landingOrder(cast);
  await new Promise(resolve=>setTimeout(resolve,Math.max(0,cast.fight.startedAt+order.elapsedMs-Date.now())));
  return order;
}

module.exports={landingOrder,afterWinding};
