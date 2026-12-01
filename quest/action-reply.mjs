const activityActions=new Set(['startRun','runTurn','castLine','reelLine','leviathanAction']);
const runActions=new Set(['use','eatMeal','equipGear','unequipShield','equipAccessory','unequipAccessory']);

function hasBaseline(view) {
  return Boolean(view?.ownerUid && Number.isSafeInteger(view.sequence) && view.prices &&
    Array.isArray(view.fishing?.fish) && Array.isArray(view.fishing.speciesGuide) &&
    Array.isArray(view.fishing.cookingTiers) && view.fishing.journalReady===true);
}

export function mergeActionView(view,reply) {
  if(reply?.replyVersion===undefined)return reply;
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
  for(const field of ['guildDaily','guildStorage','guildBlessings','companionBook','relics'])delete next[field];
  return next;
}

export async function requestActionView(view,request,send) {
  const eligible=activityActions.has(request.action) || (request.runId && runActions.has(request.action));
  if(!eligible)return send(request);
  const fullRequest={...request,replyVersion:1};
  if(!hasBaseline(view))return send(fullRequest);
  const reply=await send({...fullRequest,baseSequence:view.sequence});
  const snapshot=mergeActionView(view,reply);
  // Replaying the same operation ID returns its full result if the local baseline cannot be used.
  return snapshot ?? send(fullRequest);
}
