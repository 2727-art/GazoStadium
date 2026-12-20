'use strict';
// Keep image data out of the fishing save. The album reads small previews
// together, but only opens the original when a photograph is selected.
window.createMemoryStore=function(demo=false){
 const name=window.lakeCloud?.own('memories')??'mizukagami.shallows.memories',limit=60;
 const cooldown=demo?25000:180000;
 const changes=new EventTarget(),session=new Map();
 let db=null,channel=null,mode=demo?'demo':'loading';
 function open(){
   return new Promise(resolve=>{
     let done=false;
     function finish(connection){
       if(done){connection?.close();return;}
       done=true;clearTimeout(timer);
       db=connection;
       mode=db?'local':'memory';
       if(db){
         db.onversionchange=()=>db.close();
         try{
           channel=new BroadcastChannel(name);
           channel.onmessage=()=>changes.dispatchEvent(new Event('change'));
         }catch{/* Cross-tab notifications are optional. */}
       }
       resolve();
     }
     const timer=setTimeout(()=>finish(null),5000);
     try{
       const req=indexedDB.open(name,1);
       req.onupgradeneeded=()=>{
         if(done){req.transaction.abort();return;}
         req.result.createObjectStore('entries',{keyPath:'id'});
         req.result.createObjectStore('originals');
       };
       req.onblocked=req.onerror=()=>finish(null);
       req.onsuccess=()=>finish(req.result);
     }catch{finish(null);}
   });
 }
 // Never touch storage or subscribe to normal album updates in a demo.
 // Let synchronous scene setup finish before starting the IndexedDB timeout.
 const ready=demo?Promise.resolve():new Promise(resolve=>setTimeout(resolve,0)).then(open);
 function readOrWrite(access,get,apply=value=>value){
   return new Promise((resolve,reject)=>{
     const tx=db.transaction(['entries','originals'],access);
     const entries=tx.objectStore('entries'),originals=tx.objectStore('originals');
     let result;
     tx.oncomplete=()=>resolve(result);
     tx.onabort=()=>reject(tx.error);
     const request=get(entries,originals);
     request.onsuccess=()=>{
       // Queue both writes before the read callback returns. A quota error
       // in either store rolls back the entire photo, including its preview.
       try{result=apply(request.result,entries,originals);}
       catch{tx.abort();}
     };
   });
 }
 function broadcast(){
   try{channel?.postMessage('change');}catch{/* The transaction has committed. */}
 }
 async function list(){
   await ready;
   try{
     const rows=db?await readOrWrite('readonly',entries=>entries.getAll()):
       Array.from(session.values(),item=>({...item.entry}));
     return rows.sort((a,b)=>b.at-a.at);
   }catch{return [];}
 }
 async function photo(id){
   await ready;
   try{
     const image=db?await readOrWrite('readonly',(_,originals)=>originals.get(id)):session.get(id)?.image;
     return image??null;
   }catch{return null;}
 }
 function refuse(rows,item){
   if(rows.some(r=>r.id===item.id||r.signature===item.signature&&Math.abs(r.at-item.at)<cooldown))return 'duplicate';
   if(rows.length>=limit)return 'full';
 }
 async function put(meta,image,thumb){
   const entry={...meta,thumb};
   const error={saved:false,reason:'error'};
   if(typeof entry.id!=='string'||!entry.id||!Number.isFinite(entry.at)||
     typeof entry.signature!=='string'||!entry.signature||
     !(image instanceof Blob)||!image.size||!(thumb instanceof Blob)||!thumb.size)return error;
   await ready;
   if(!db){
     const reason=refuse(Array.from(session.values(),item=>item.entry),entry);
     if(reason)return {saved:false,reason};
     session.set(entry.id,{entry,image});return {saved:true};
   }
   try{
     // The duplicate and capacity checks share the write lock, even across tabs.
     const result=await readOrWrite('readwrite',entries=>entries.getAll(),(rows,entries,originals)=>{
       const reason=refuse(rows,entry);
       if(reason)return {saved:false,reason};
       entries.add(entry);originals.add(image,entry.id);
       return {saved:true};
     });
     if(result.saved)broadcast();
     return result;
   }catch{return error;}
 }
 // Resolve edits under the same lock as additions and deletions.
 async function edit(change){
   await ready;
   if(!db){
     const rows=Array.from(session.values(),item=>item.entry);
     return change(rows,row=>{session.get(row.id).entry=row;},id=>session.delete(id));
   }
   try{
     const ok=await readOrWrite('readwrite',entries=>entries.getAll(),(rows,entries,originals)=>{
       return change(rows,row=>entries.put(row),id=>{entries.delete(id);originals.delete(id);});
     });
     if(ok)broadcast();
     return ok;
   }catch{return false;}
 }
 function star(id,value){
   return edit((rows,save)=>{
     const row=rows.find(r=>r.id===id);
     if(!row)return false;
     save({...row,starred:!!value});return true;
   });
 }
 // Read earlier single, paired and seasonal frames in place. The first
 // change to the wall resolves all seven positions into independent slots.
 function placements(rows){
   const slots=Array(7).fill(null);
   for(const row of rows){
     if(row.campFrame)slots[0]=row;
     if(row.framed){
       slots[1]=rows.find(r=>r.id===row.parentId)??null;
       slots[2]=row;
     }
     if(row.windowFrame&&[0,1,2,3].includes(row.season))slots[3+row.season]=row;
     for(const i of row.slots||[])if(Number.isInteger(i)&&i>=0&&i<7)slots[i]=row;
   }
   return slots;
 }
 function arrange(rows,save,slots){
   for(const row of rows){
     const next=[];
     slots.forEach((photo,i)=>{if(photo===row)next.push(i);});
     if(!row.campFrame&&!row.framed&&!row.windowFrame&&next.join() === (row.slots||[]).join())continue;
     const copy={...row,slots:next};
     delete copy.campFrame;delete copy.framed;delete copy.windowFrame;
     save(copy);
   }
 }
 function mount(index,id,previous){
   return edit((rows,save)=>{
     const slots=placements(rows),row=rows.find(r=>r.id===id);
     if(!Number.isInteger(index)||index<0||index>=slots.length||(!row&&id!==null))return false;
     if(previous!==(slots[index]?.id??null))return false;
     slots[index]=row??null;
     arrange(rows,save,slots);return true;
   });
 }
 function remove(id){
   return edit((rows,save,drop)=>{
     if(!rows.some(r=>r.id===id))return false;
     // Preserve the remaining half of a legacy pair even if the owner of
     // the old flag is the photograph being removed.
     arrange(rows,save,placements(rows));
     drop(id);return true;
   });
 }
 return {ready,limit,cooldown,changes,get mode(){return mode;},list,photo,put,star,remove,placements,mount};
};
