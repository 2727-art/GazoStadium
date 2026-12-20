'use strict';
// The last pass has already rendered to the canvas. Take the snapshot now,
// before WebGL releases its drawing buffer, without changing the scene or HUD.
window.createMemories=function(canvas,line,cat,petting,creel,release,quiet,calendar,visit,notify){
 const store=createMemoryStore(creel.demo),ledger=createWildLedger(creel.demo);
 let room=null,slots=Array(7).fill(null);
 function syncRoom(){
   if(!visit.room||room===visit.room)return;
   room=visit.room;room.photos.set(slots,store);
 }
 function pick(ray){
   if(!visit.inside||visit.watching||visit.transition||visit.amount||!room)return false;
   const i=room.photos.pick(ray);
   if(i<0)return false;
   book.openAt(slots[i]?.id);return true;
 }
 const book=createAlbum(store,canvas,release,quiet.wake,next=>{
   const changed=slots.some((item,i)=>item?.id!==next[i]?.id);
   slots=next;
   if(changed&&room)room.photos.set(slots,store);
 },ledger);
 const moments={
   nuzzle:[.41,.56,'そばがいい','こちらに身を寄せて、そっと頬を傾けた。'],
   pat:[.33,.53,'とん、とん。','前足で二度、座っている場所の端をたしかめた。'],
   call:[.26,.35,'小さな返事','こちらを見上げると、小さく口を開けて呼びかけた。'],
   tilt:[.23,.31,'なあに？','ウキを眺めていたら、となりで小さく首をかしげた。'],
   groom:[.32,.35,'前足のお手入れ','前足をひと舐め、もうひと舐め。水の音だけが聞こえる。'],
   follow:[.47,.54,'ちいさな灯りを追って','ふわりと揺れる光に、そっと前足を伸ばした。'],
   yawn:[.47,.57,'つられて、あくび','口をいっぱいに開けて、ひとつ。こちらまで眠くなる。'],
   doze:[.42,.59,'まどろみ','こくりと揺れる頭。しばらく、このままでいよう。'],
   pet:[0,1,'手のひらに、すりっ','指先にふれる柔らかな毛。気持ちよさそうに目を細めた。'],
   lap:[0,1,'膝のぬくもり','膝の上で頭を撫でる。小さなのどの音まで、すぐそばに。']
 };
 const head=new THREE.Vector3(),facing=new THREE.Vector3();
 // Leaving the game in quiet mode should not fill the book with the same five poses.
 const thisVisit=new Set();
 let busy=false,lastPose,lastShot=-Infinity,lastScene='',touch=false;
 let preview=creel.albumDemo,changeAt=Infinity;
 if(preview){
   const stop=()=>{preview=false;};
   for(const ev of ['pointerdown','keydown'])addEventListener(ev,stop,{once:true,capture:true});
 }
 function inFrame(camera){
   if(!cat.root.visible||!cat.head.visible)return false;
   cat.head.getWorldPosition(head);
   cat.head.getWorldDirection(facing);
   if(facing.dot(head)>facing.dot(camera.position))return false;
   head.applyMatrix4(camera.matrixWorldInverse);
   if(head.z>=-.08)return false;
   const radius=.095*camera.projectionMatrix.elements[5]/-head.z;
   head.applyMatrix4(camera.projectionMatrix);
   return Math.abs(head.x)+radius/camera.aspect<1&&Math.abs(head.y)+radius<1;
 }
 const jpeg=(target,q)=>new Promise((resolve,reject)=>{
   target.toBlob(blob=>blob?.size?resolve(blob):reject(Error('Photo encoding failed')),'image/jpeg',q);
 });
 async function thumbnail(photo){
   const img=await createImageBitmap(photo);
   const small=document.createElement('canvas');
   try{
     const scale=Math.min(1,400/Math.max(img.width,img.height));
     small.width=Math.max(1,Math.round(img.width*scale));small.height=Math.max(1,Math.round(img.height*scale));
     const ctx=small.getContext('2d',{alpha:false});
     ctx.imageSmoothingQuality='high';
     ctx.drawImage(img,0,0,small.width,small.height);
   }finally{img.close();}
   return jpeg(small,.88);
 }
 // Call toBlob during the current WebGL frame. All three locations
 // share the same queue, cooldown, limits and original/thumbnail storage.
 function capture(meta,key,t){
   if(busy||book.open)return null;
   const now=window.lakeClimate?window.lakeCloud?.now:undefined;
   const at=Number.isFinite(now)?Math.floor(now):Date.now();
   const id=at+'-'+crypto.getRandomValues(new Uint32Array(1))[0];
   const signature=meta.manual?'shutter|'+id:key.join('|');
   if(!meta.manual&&(!book.enabled||thisVisit.has(signature)||book.recent(signature,at)))return null;
   return save({coat:Math.max(0,lakeLink.coat()),form:creel.form,level:creel.level,...meta,at,id,signature,
     width:canvas.width,height:canvas.height,starred:false},t);
 }
 async function save(meta,t){
   busy=true;
   try{
     const photo=await jpeg(canvas,.95),thumb=await thumbnail(photo);
     const result=await store.put(meta,photo,thumb);
     if(result.saved){
       if(meta.scene==='quiet'&&!meta.manual)thisVisit.add(meta.signature);
       if(meta.scene==='wait'||meta.scene==='quiet'){lastShot=t;lastScene=meta.scene;}
       if(preview&&meta.scene==='wait')changeAt=t+2.5;
       await book.saved(meta,thumb,meta.scene!=='camp'&&!line.alert&&(line.quiet||line.stage==='wait'));
     }else if(result.reason==='error')book.failed();
     else await book.refresh();
     return {...result,thumb,id:meta.id,title:meta.title};
   }catch{book.failed();return {saved:false,reason:'error'};}
   finally{busy=false;}
 }
 let requested=false;
 function shoot(){
   if(!line.active||line.alert||(!line.quiet&&line.stage!=='wait')||book.open)return;
   quiet.wake();
   if(book.full){notify('アルバムがいっぱいです（I）');return;}
   if(!busy)requested=true;
 }
 document.getElementById('takePhoto').onclick=shoot;
 function fishingPhoto(t,scene,kind){
   const manual=kind==='manual',spot=line.spot.label;
   const {season,time,weather}=calendar.conditions(),rain=weather===2;
   const [title,caption]=manual?(scene==='quiet'?['ふたりのひととき','猫とふたり、湖を眺めて。']:
     ['ウキを見つめて','となりで一緒に、アタリを待つ。']):moments[kind].slice(2);
   capture({kind,title,caption,scene,manual,time,rain,spot,season,weather},
     [kind,scene,spot,time,creel.form,+rain,calendar.key()],t);
 }
 function frame(t,camera){
   const scene=line.quiet?'quiet':'wait';
   if(requested){
     requested=false;
     if(!busy&&!line.alert&&(line.quiet||line.stage==='wait'))fishingPhoto(t,scene,'manual');
     return;
   }
   if(preview&&t>=changeAt){
     preview=false;
     if(!line.quiet&&line.stage==='wait'&&!line.alert)quiet.toggle();
     return;
   }
   if(!line.quiet&&thisVisit.size)thisVisit.clear();
   if(!book.enabled||busy||line.alert||(!line.quiet&&line.stage!=='wait'))return;
   if((line.quiet?line.still<.998:line.still>.002)||line.focus>0&&line.focus<.99)return;
   const pose=line.gesture,contact=cat.press.value.w;
   if(contact<.1)touch=false;
   let kind;
   if(contact>.91&&!touch&&line.focus>.99)kind=petting.lap?'lap':'pet';
   else{
     if(!pose||pose===lastPose||pose.retiring||petting.touching)return;
     const range=moments[pose.kind];
     if(!range||pose.phase<range[0]||pose.phase>range[1])return;
     kind=pose.kind;
   }
   if(!inFrame(camera))return;
   if(kind==='pet'||kind==='lap')touch=true;
   else lastPose=pose;
   // One picture per gesture. A change of scene can have its own first moment.
   if(scene===lastScene&&t-lastShot<(creel.demo?1.5:5))return;
   fishingPhoto(t,scene,kind);
 }
 function terrace(meta,t){
   const key=['terrace',meta.wildId,meta.visitNumber>1?'again':'first',meta.season,meta.weather,creel.form];
   if(meta.time)key.push(meta.time);
   if(meta.fireMorning)key.push(meta.fireMorning.habitat,'dawn');
   if(!meta.manual&&meta.visitNumber>1){
     meta.title='また、会えたね。';meta.caption=ledger.responses[meta.visitor];
   }
   return capture({...meta,scene:'terrace',time:meta.time??0,rain:meta.weather===2,spot:'釣り小屋のテラス'},key,t);
 }
 // The form visible at the fire can differ from the level just earned.
 function camp(meta){
   return capture({...meta,scene:'camp',rain:meta.weather===2},
     ['camp',meta.kind,meta.spot,meta.season,meta.time,meta.weather,meta.form,meta.fishName]);
 }
 return {frame,shoot,pick,syncRoom,camp,openCamp:id=>book.openAt(id,'camp'),terrace,ledger,openTerrace:id=>book.openAt(id,'terrace'),
   get available(){return book.enabled&&!busy;},get full(){return book.full;},get busy(){return busy;},get open(){return book.open;}};
};
