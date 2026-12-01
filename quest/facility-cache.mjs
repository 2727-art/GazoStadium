// A short-lived, page-local baseline for the six ordinary town facilities.
// The clock starts when the request leaves, so a slow response cannot extend freshness.
const maxAge=15000;

export function createFacilityCache(now=()=>performance.now()) {
  let generation=0,baseline=null,validUntil=0;
  function invalidate() {
    generation++;baseline=null;
  }
  function begin() {return {generation,at:now()};}
  function remember(view,request) {
    if(request.generation!==generation)return;
    baseline=null;
    const serverNow=view.fishing?.serverNow;
    if(!Number.isFinite(serverNow) || !Number.isFinite(view.gearSale?.resetsAt) ||
      !Number.isSafeInteger(view.sequence) || !view.ownerUid || !Number.isSafeInteger(view.balance) ||
      view.fishing.journalReady!==true || !Array.isArray(view.fishing.speciesGuide) || !Array.isArray(view.fishing.fish) ||
      view.run || view.fishing.cast || view.leviathan?.encounter || view.goddessActive)return;
    const expiry=Math.min(view.gearSale.resetsAt,view.shrinePrayer?.expiresAt ?? Infinity);
    validUntil=request.at+Math.min(maxAge,expiry-serverNow);
    baseline=view;
  }
  function fresh(view,uid) {return Boolean(view && view===baseline && view.ownerUid===uid && now()<validUntil);}
  return {begin,remember,fresh,invalidate};
}

export function confirmedFacilityView(view,reply) {
  if(reply?.stateUnchanged!==true)return reply;
  if(!view?.facilityRevision || reply.facilityRevision!==view.facilityRevision ||
    reply.ownerUid!==view.ownerUid || reply.sequence!==view.sequence ||
    !Number.isSafeInteger(reply.balance) || reply.balance<0 || !Number.isFinite(reply.serverNow) ||
    reply.serverNow>=view.gearSale.resetsAt || reply.serverNow>=(view.shrinePrayer?.expiresAt ?? Infinity))return null;
  const next={...view,event:null,replayed:false,balance:reply.balance,
    fishing:{...view.fishing,serverNow:reply.serverNow},gearSale:{...view.gearSale,serverNow:reply.serverNow}};
  for(const field of ['guildDaily','guildStorage','guildBlessings','companionBook','relics'])delete next[field];
  return next;
}
