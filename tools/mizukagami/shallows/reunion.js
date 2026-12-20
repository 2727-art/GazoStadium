'use strict';
// One identity per visible marking. The log holds only eight small counters,
// including meetings that had no camera or were not photographed.
window.createWildLedger=function(demo){
 const responses={
   king:'青い翼が近づくと、猫がそっと前足を上げた。カワセミもくちばしを下げて、お返事。',
   tit:'小さな首が、右へ、左へ。猫の耳も、白い小鳥に合わせてぴくり。',
   duck:'ひなが寄り添うたび、猫の前足がちょん、ちょん。今日もみんな一緒だね。',
   otter:'いつもの貝を見せてくれた。猫は目を細め、うなずいてから前足を伸ばした。'
 };
 const ids=Object.keys(responses).flatMap(k=>[k,k+'.1']);
 const prefix=window.lakeCloud?.own('visitor.v1.')??'mizukagami.shallows.visitor.v1.',seen=new Map();
 function remember(id,record){
   const old=seen.get(id);
   if(old&&old.count>=record.count)return;
   seen.set(id,record);
   if(!demo)try{localStorage.setItem(prefix+id,JSON.stringify(record));}catch{}
 }
 function load(id){
   if(!demo)try{
     const record=JSON.parse(localStorage.getItem(prefix+id));
     if(Number.isSafeInteger(record?.count)&&record.count>(seen.get(id)?.count||0))seen.set(id,record);
   }catch{}
   return seen.get(id);
 }
 for(const id of ids)load(id);
 function sync(rows){
   // Recover missing counts from older albums. Multiple photos of the same
   // visitor cannot increase the count, and removing photos never lowers it.
   for(const row of rows){
     if(row.scene!=='terrace')continue;
     const id=row.wildId||row.visitor;
     if(!ids.includes(id))continue;
     const count=Number.isSafeInteger(row.visitNumber)&&row.visitNumber>0?row.visitNumber:1;
     remember(id,{count,last:row.at});
   }
 }
 function meet(id){
   const number=(load(id)?.count||0)+1;
   remember(id,{count:number,last:Date.now()});
   return {id,number};
 }
 return {meet,sync,responses,known:id=>seen.has(id)};
};
