'use strict';
// This adapter is installed only on the integrated lake route. The standalone
// build never imports the town's network code and keeps its original save.
(()=>{
 if(!/^\/quest\/lake\/(index\.html)?$/.test(location.pathname))return;
 const params=new URLSearchParams(location.search);
 const local=['localhost','127.0.0.1'].includes(location.hostname);
 const town='/quest/?'+(local?'firebaseEmulators&':'')+'fromLake=1';
 const rodKeys=['bamboo','oak','crystal','dragon','master'];
 const baitKeys=[null,'flower','shrimp','silver','glow'];
 const dialog=document.getElementById('lakeSync'),text=dialog.querySelector('p');
 const ok=dialog.querySelector('button');
 const acts=new Set(['castLake','reelLake','buyLakeBait','sellLakeFish','feedCat','moveLakeFish',
   'equipRod','upgradeRod','setCatForm','returnTown','equipGear','unequipShield']);
 let network,equipment,uid,view,pendingKey,refresh,working=false,clock=0;
 let access='closed',checking=false,watching=false,holding=false,leaving=false,started=false,operation=0;
 const pauseNote=document.createElement('p');
 pauseNote.id='lakePauseNote';pauseNote.setAttribute('role','status');pauseNote.hidden=true;
 document.body.append(pauseNote);
 const own=key=>'mizukagami.owner.'+encodeURIComponent(uid)+'.'+key;
 function block(){
   dialog.classList.remove('ready');
   ok.hidden=true;text.textContent='記録を確認しています…';
   if(!dialog.open)dialog.showModal();
 }
 dialog.oncancel=e=>e.preventDefault();
 window.addEventListener('keydown',e=>{
   if(dialog.open){e.stopImmediatePropagation();if(ok.hidden)e.preventDefault();}
 },true);
 function message(words,label='戻る'){
   if(!dialog.open)block();
   dialog.classList.add('ready');
   text.textContent=words;ok.textContent=label;ok.hidden=false;ok.focus();
   return new Promise(resolve=>{ok.onclick=()=>{ok.onclick=null;dialog.close();resolve();};});
 }
 // A pause must never steal the controls during a live cast. The server
 // continues to settle that cast by ID, then the return dialog takes over.
 function showAccess(){
   if(!view||working||leaving)return;
   pauseNote.hidden=true;
   if(access==='open'){
     if(holding){
       holding=false;ok.onclick=null;dialog.close();
       if(!started)location.reload();
     }
     return;
   }
   const reason=access==='paused'?'水鏡の大水域は一時休止中です。':'水鏡の大水域は現在ご利用いただけません。';
   const castId=view.fishing.lake.cast?.id;
   if(started&&castId){
     pauseNote.textContent=reason+' この一投を終えたら街へ戻れます。';
     pauseNote.hidden=false;return;
   }
   if(!holding)block();
   holding=true;dialog.classList.add('ready');
   text.textContent=reason+(castId?' 前の一投を終了すると、投げた餌は消費されます。':' 釣りの記録はそのまま残ります。');
   ok.textContent=castId?'前の一投を終えて街に戻る':'街に戻る';ok.hidden=false;ok.focus();
   ok.onclick=async()=>{
     holding=false;ok.onclick=null;
     if(castId&&!await send('reelLake',{castId,direction:'miss'}))return;
     await send('returnTown');
   };
 }
 let statusTimer,due=false,resuming=false;
 function scheduleStatus(){
   if(statusTimer!==undefined)window.clearInterval(statusTimer);
   statusTimer=window.setInterval(poll,60000);
 }
 // Only the raw, newly committed reply can replace a status check. The
 // reconstructed fishing view may have inherited an old grant.
 function verifyActionAccess(reply){
   const fishing=reply?.fishing;
   if(reply?.ownerUid!==uid||!fishing||!Object.hasOwn(fishing,'lakeAccess'))return;
   const grant=fishing.lakeAccess;
   if(!['open','paused','closed'].includes(grant))return;
   if(grant!=='open'||reply.replayed===false)access=grant;
   if(watching&&working&&!leaving&&reply.replayed===false){
     due=false;
     scheduleStatus();
   }
 }
 function flushStatus(){
   if((due||resuming)&&!working&&!checking)void poll();
 }
 async function poll(){
   if(document.hidden||leaving||!view)return;
   if(working){due=true;return;}
   if(checking||dialog.open&&!holding)return;
   const before=operation;
   checking=true;due=false;resuming=false;
   try{
     const status=await network.requestShop(uid,{action:'lakeStatus'});
     if(status.ownerUid!==uid||before!==operation||working||leaving||resuming)return;
     access=status.lakeAccess;
     showAccess();
   }catch{
     // Network loss cannot restore a revoked grant. Mutations are always checked server-side.
   }finally{checking=false;flushStatus();}
 }
 function watch(){
   if(watching)return;
   watching=true;
   scheduleStatus();
   document.addEventListener('visibilitychange',()=>{
     if(document.hidden||working){resuming=true;return;}
     return poll();
   });
 }
 function accept(result,full=false){
   if(result.ownerUid!==uid)throw Error('釣りの記録を確認できません。');
   const lake=result.fishing?.lake;
   if(result.fishing?.schemaVersion!==2||!lake?.boat||!lake.companion||!lake.away||result.run){
     leaving=true;
     location.replace(town);
     return false;
   }
   if(full)access=result.fishing.lakeAccess;
   view=result;
   clock=performance.now();
   refresh?.();
   return true;
 }
 // Store only the pending input, scoped to its owner. A network interruption
 // must never turn a retry into a second purchase or reroll the same cast.
 async function submit(order){
   const request=window.lakeReplies?.lakeRequest(view,order)??order;
   let raw=await network.requestShop(uid,request);
   if(raw.ownerUid!==uid)throw Error('釣りの記録を確認できません。');
   let result=request===order?raw:window.lakeReplies.resolveLakeReply(view,raw,order);
   if(!result){
     // Query the committed receipt once, without hints. Never create a new
     // request ID or roll a second catch when recovery is necessary.
     raw=await network.requestShop(uid,order);
     if(raw.replyVersion!==undefined||!Number.isSafeInteger(raw.balance)||raw.balance<0)
       throw Error('最新の釣りの記録を取得できません。');
     result=raw;
   }
   const atLake=accept(result);
   sessionStorage.removeItem(pendingKey);
   if(atLake)verifyActionAccess(raw);
   return atLake||order.action==='returnTown'?result:null;
 }
 function rejected(error){
   const code=String(error.code||'').replace(/^functions\//,'');
   return ['invalid-argument','already-exists','permission-denied','failed-precondition','not-found','out-of-range'].includes(code);
 }
 async function recover(order){
   try{return await submit(order);}
   catch(error){
     if(!rejected(error))throw error;
     sessionStorage.removeItem(pendingKey);
     const reason=error.details?.reason;
     if(reason==='lake-closed'||reason==='lake-paused'){
       access=reason==='lake-paused'?'paused':'closed';
     }else if(accept(await network.requestShop(uid,{action:'state'}),true)&&access==='open'){
       await message(error.message);
     }
     return null;
   }
 }
 async function send(action,fields={}){
   if(working||leaving||!view||!acts.has(action))return null;
   if(access!=='open'&&action!=='reelLake'&&action!=='returnTown')return null;
   // This operation invalidates any older in-flight check. Replace it unless
   // the operation itself supplies a fresh grant.
   if(checking)due=true;
   operation++;working=true;block();
   try{
     const order={...fields,action,requestId:crypto.randomUUID()};
     sessionStorage.setItem(pendingKey,JSON.stringify(order));
     return await recover(order);
   }catch{
     await message('通信または保存先を確認してください。再読み込み後、同じ操作番号で結果を照会します。','再読み込み');
     location.reload();return null;
   }finally{working=false;dialog.close();showAccess();flushStatus();}
 }
 async function endPrevious(){
   const castId=view.fishing.lake.cast?.id;
   if(!castId)return true;
   await message('未決着の一投があります。別の画面で釣りを続けている場合は、このタブを閉じてください。','前の一投を終えて再開');
   return !!await send('reelLake',{castId,direction:'miss'});
 }
 async function connect(){
   if(local?!params.has('firebaseEmulators')||params.has('demo'):
      location.protocol!=='https:'||['firebaseEmulators','demo','debug','places'].some(key=>params.has(key))){
     await message('こもれびの街の船着き場から出航してください。','街に戻る');
     location.replace(town);
     return false;
   }
   try{
     network=await import('../shop-network.mjs?v=angler-save-v2');
     equipment=await import('../lake-equipment.mjs');
     const prices=await import('../lake-buyback.mjs?v=lake-daily-1');
     window.lakeBuybackQuote=prices.lakeBuybackQuote;
     window.lakePayBands=prices.lakePayBands;
     uid=await network.shopOwner();
     pendingKey=own('action.v1');
     const pending=JSON.parse(sessionStorage.getItem(pendingKey)||'null');
     if(pending&&acts.has(pending.action)&&pending.requestId)await recover(pending);
     if(leaving||!accept(await network.requestShop(uid,{action:'state'}),true))return false;
     watch();
     if(access!=='open'){showAccess();return false;}
     window.lakeClimate=lakeSky.clock(()=>window.lakeCloud.now);
     if(!await endPrevious())return location.reload();
     if(access!=='open'){showAccess();return false;}
     started=true;
     return true;
   }catch{
     await message('出航記録を確認できません。接続とブラウザの保存設定をご確認ください。','再読み込み');
     location.reload();return false;
   }
 }
 function catchLoot(id){
   const event=view.event;
   return (event?.fish?.id===id||event?.legend?.id===id)?
     {accessoryName:event.accessoryName,dragonOffer:event.dragonOffer,rareBaitGift:event.rareBaitGift}:{};
 }
 function specimen(f){
   const species=f.species;
   if(!lakeSpecies[species])throw Error('未対応の魚です');
   const g=/^gallery([012])$/.exec(f.location);
   return {id:f.id,species,cm:f.lengthMm/10,seed:f.seed,at:f.caughtAt,spot:f.habitatId,rewardVersion:f.rewardVersion,
     display:!!g||f.location==='tank',...(g?{gallery:Number(g[1])}:{}),...(f.reserved?{reserved:true}:{}),
     conditions:Number.isInteger(f.season)?lakeCycle.describe(f):undefined,
     healingRank:f.healingRank,gearId:f.gearId,price:f.price,goldenBonus:f.goldenBonus,...catchLoot(f.id)};
 }
 function journal(){
   return Object.entries(view.fishing.journal).filter(([key,row])=>key.startsWith('lake-')&&Number.isInteger(row.species));
 }
 function count(species){
   if(species===5)return view.fishing.lake.legendCount||0;
   return journal().find(([,r])=>r.species===species)?.[1].count||0;
 }
 // A max-size record remains viewable after sale or dinner. Such guide
 // specimens never enter the basket, tank, meal selector or sale quote.
 function read(){
   const {fishing,gear,equipped,inventory,balance,adventure,sequence}=view;
   const lake=fishing.lake,c=lake.companion;
   const fish=fishing.lakeFish.map(specimen);
   const archivedFish=[];
   for(const [key,{species,maxLengthMm}] of journal()){
     if(!lakeSpecies[species]||!maxLengthMm||fish.some(f=>f.species===species&&Math.round(f.cm*10)===maxLengthMm))continue;
     archivedFish.push({id:'journal-'+key+'-'+maxLengthMm,species,at:0,seed:species+1,
       cm:maxLengthMm/10,spot:'図鑑の最大記録',conditions:'日時・場所の記録なし'});
   }
   const l=lake.legend;
   return {fish,archivedFish,legends:l?[{id:l.id,cm:2200,seconds:l.seconds,at:l.caughtAt,spot:'竜の淵',gearId:l.gearId,...catchLoot(l.id)}]:[],
     exp:c.exp,meals:lake.meals||0,choice:c.auto!==false?null:c.selectedForm,
     fishingXP:fishing.xp,carry:fishing.carryNum/fishing.carryDen,
     quest:{equipmentVersion:1,boat:true,gear,equipped,inventory,balance,adventure,sequence,blessings:view.blessings,run:null,landings:fishing.lifetimeCatches},
     keptRods:rodKeys.map((_,i)=>i).filter(i=>i<=(fishing.tackle?.rod??0)),
     rods:{equipped:rodKeys.indexOf(lake.rod),levels:rodKeys.map(k=>lake.upgrades[k]??0)},
     purse:{coins:lake.coins,bait:baitKeys.map(k=>lake.baits[k]??0)}};
 }
 window.lakeCloud={connect,send,read,own,rodKeys,specimen,count,endPrevious,
   get equipment(){return equipment;},
   get buyback(){return view?.fishing.lakeBuyback;},
   specialCount(key){return view?.fishing.tackle?.bait?.[key]??0;},
   get dragonPending(){return !!view?.fishing.lake.dragonOffer;},
   get inBag(){
     const {fish=[],lakeFish}=view.fishing;
     return fish.length+lakeFish.filter(item=>item.location==='bag').length;
   },
   get capacity(){return view.fishing.capacity??200;},
   get cast(){return view?.fishing.lake.cast;},get cat(){return view?.fishing.lake.companion;},
   get busy(){return working;},get now(){return view.fishing.serverNow+performance.now()-clock;},
   subscribe(handler){refresh=handler;}};
})();
