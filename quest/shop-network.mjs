import {httpsCallable} from '../assets/firebase/firebase-functions-TFNFZUKR.js';
import {functions} from '../firebase-session-services.mjs?v=quest-facilities-v1';
import {ensureHariaiUser,assertHariaiUser} from '../auth-session.js?v=auth-session-v1-lazy-loading-v1-mobile-loading-v1-quest-facilities-v1';

const callable=httpsCallable(functions,'questShopAction');
export async function shopOwner() {
  return (await ensureHariaiUser()).uid;
}
export async function requestShop(uid,data) {
  if(assertHariaiUser().uid!==uid) throw new Error('アカウントが切り替わりました。お店を開き直してください。');
  const request={...data,expectedUid:uid,bestiary:3,gearVersion:2,riverVersion:2};
  if(data.action==='state')request.facilityView=1;
  const {data:view}=await callable(request);
  if(view.ownerUid!==uid || assertHariaiUser().uid!==uid) throw new Error('アカウントが切り替わりました。再読み込みしてください。');
  return view;
}
