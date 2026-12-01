import {httpsCallable} from '../assets/firebase/firebase-functions-TFNFZUKR.js';
import {functions} from '../firebase-services.js?v=app-check-v3-remove-royale-v1-retire-team-v1-ai-text-training-v1-roulette-training-v1-lazy-loading-v1-mobile-loading-v1';
import {ensureHariaiUser,assertHariaiUser} from '../auth-session.js?v=auth-session-v1-lazy-loading-v1-mobile-loading-v1';

const callable=httpsCallable(functions,'questShopAction');
export async function shopOwner() {
  return (await ensureHariaiUser()).uid;
}
export async function requestShop(uid,data) {
  if(assertHariaiUser().uid!==uid) throw new Error('アカウントが切り替わりました。お店を開き直してください。');
  const {data:view}=await callable({...data,expectedUid:uid,bestiary:2});
  if(view.ownerUid!==uid || assertHariaiUser().uid!==uid) throw new Error('アカウントが切り替わりました。再読み込みしてください。');
  return view;
}
