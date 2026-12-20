import {httpsCallable} from '../assets/firebase/firebase-functions-TFNFZUKR.js';
import {functions} from '../firebase-session-services.mjs?v=quest-facilities-v1';
import {ensureHariaiUser,assertHariaiUser} from '../auth-session.js?v=auth-session-v1-lazy-loading-v1-mobile-loading-v1-quest-facilities-v1';

const callable=httpsCallable(functions,'questShopAction');
export async function shopOwner() {
  return (await ensureHariaiUser()).uid;
}
export async function requestShop(uid,data) {
  const call=async order=>{
    if(assertHariaiUser().uid!==uid) throw new Error('アカウントが切り替わりました。お店を開き直してください。');
    // Version advertises support only. The server decides access for this UID.
    const request={...order,expectedUid:uid,bestiary:3,gearVersion:3,riverVersion:2,fishingVersion:2};
    if(order.action==='state')request.facilityView=1;
    const {data:view}=await callable(request);
    if(view.ownerUid!==uid || assertHariaiUser().uid!==uid) throw new Error('アカウントが切り替わりました。再読み込みしてください。');
    const version=view.fishing?.schemaVersion;
    if(version!==undefined && version!==1 && version!==2)
      throw new Error('釣りの記録を確認するため、ページを再読み込みしてください。');
    if(order.action==='state'&&view.fishing&&!['open','paused','closed'].includes(view.fishing.lakeAccess))
      view.fishing.lakeAccess='closed';
    return view;
  };
  const view=await call(data);
  // Only a state read may need a second transaction after initial setup.
  // Never replay a trade here, or reuse a now-stale facility cache validator.
  if(data.action==='state' && view.fishing?.lakeAccess==='open' && view.fishing.needsMigration===true)
    return call({action:'state'});
  return view;
}
