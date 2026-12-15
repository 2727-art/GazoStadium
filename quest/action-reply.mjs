const activityActions=new Set(['startRun','runTurn','castLine','reelLine','landFish','leviathanAction']);
const runActions=new Set(['use','eatMeal','equipGear','unequipShield','unequipGear','equipAccessory','unequipAccessory']);

function hasBaseline(view) {
  return Boolean(view?.ownerUid && Number.isSafeInteger(view.sequence) && view.prices &&
    Array.isArray(view.fishing?.fish) && Array.isArray(view.fishing.speciesGuide) &&
    Array.isArray(view.fishing.cookingTiers) && view.fishing.journalReady===true);
}

function hasBalance(view) {
  return Boolean(view?.ownerUid && Number.isSafeInteger(view.balance) && view.balance>=0);
}

export function mergeActionView(view,reply) {
  if(!reply)return null;
  if(!Object.hasOwn(reply,'balance') && (!hasBalance(view) || view.ownerUid!==reply.ownerUid))return null;
  if(reply.replyVersion===undefined)return Object.hasOwn(reply,'balance')?reply:{...reply,balance:view.balance};
  if(reply.replyVersion!==1 || !hasBaseline(view) || view.ownerUid!==reply.ownerUid ||
    view.sequence!==reply.baseSequence || reply.sequence!==view.sequence+1 ||
    !Object.hasOwn(reply,'event') || reply.replayed!==false || !Number.isFinite(reply.fishing?.serverNow))return null;

  const {replyVersion,baseSequence,runDelta,fishing,...changes}=reply;
  const nextFishing={...view.fishing,...fishing};
  if(fishing.journal)nextFishing.journal={...view.fishing.journal,...fishing.journal};
  if(changes.event?.type==='catch') {
    const caught=changes.event.fish;
    if(!caught?.id || nextFishing.fish.some(fish=>fish.id===caught.id))return null;
    nextFishing.fish=[...nextFishing.fish,caught];
  }
  const next={...view,...changes,fishing:nextFishing};
  if(runDelta) {
    const {baseRevision,snapshot,removedSnapshot=[],...runChanges}=runDelta;
    if(!view.run || view.run.id!==runChanges.id || view.run.revision!==baseRevision || !Array.isArray(removedSnapshot) ||
      runChanges.revision!==baseRevision+1 || Object.hasOwn(changes,'run'))return null;
    const nextSnapshot={...view.run.snapshot,...snapshot};
    for(const field of removedSnapshot)delete nextSnapshot[field];
    next.run={...view.run,...runChanges,snapshot:nextSnapshot};
  }
  // These details are only authoritative in a response from the corresponding facility.
  for(const field of ['guildDaily','guildStorage','guildBlessings','companionBook','relics','facilityRevision'])delete next[field];
  return next;
}

export async function requestActionView(view,request,send,reuseBalance=request.action!=='state') {
  const eligible=activityActions.has(request.action) || (request.runId && runActions.has(request.action));
  const fullRequest=eligible?{...request,replyVersion:1}:request;
  if(!view?.ownerUid || !Number.isSafeInteger(view.sequence) ||
    (request.expectedUid!==undefined && request.expectedUid!==view.ownerUid))return send(fullRequest);
  const reuse=reuseBalance && hasBalance(view);
  const compact=eligible && hasBaseline(view);
  if(!reuse && !compact)return send(fullRequest);
  const query={...fullRequest,baseSequence:view.sequence};
  if(reuse)Object.assign(query,{reuseBalance:true,expectedUid:view.ownerUid});
  if(eligible && !compact)query.fullView=true;
  const reply=await send(query);
  const snapshot=mergeActionView(view,reply);
  // Replaying the same operation ID returns its full result if the local baseline cannot be used.
  return snapshot ?? send(fullRequest);
}
