// One shared, JST-anchored station. Times are epoch seconds, including after midnight.
(function(root){
 'use strict';
 const episodes=typeof module!=='undefined'&&module.exports?require('./radio-episodes.js'):root.lakeRadioEpisodes;
 const shows=[
   {id:'morning',from:5,until:10,title:'おはよう、こもれび。',host:'朝倉ひより'},
   {id:'day',from:10,until:16,title:'昼下がりの釣り日和',host:'川瀬航平'},
   {id:'evening',from:16,until:22,title:'夕暮れメモリーズ',host:'橘あかり'},
   {id:'night',from:22,until:5,title:'水鏡ミッドナイト',host:'夜凪朔'}
 ];
 const songs={theme:'水鏡の舟歌',morning:'朝露のワルツ',day:'釣り糸のスウィング',evening:'茜の帰り道',night:'月と寝息'};
 const shortClips=[...Object.keys(songs),'on','off','tune'];
 const catalogue=[...shortClips,...Object.values(episodes).flatMap(ep=>ep.parts)];
 const slot=1200,part=30,overlap=.12,mod=(x,n)=>(x%n+n)%n;
 function showAt(hour){
   return shows.find(s=>hour>=s.from&&hour<s.until)||shows[3];
 }
 function broadcast(index){
   const start=index*slot,local=start+9*3600,show=showAt(Math.floor(mod(local,86400)/3600));
   // Shift the order daily so someone fishing at the same time hears a different letter.
   const number=show.id==='evening'?1+mod(index+Math.floor(local/86400),3):1;
   const id=show.id+'-0'+number,episode=episodes[id];
   return {start,show,id,episode,number};
 }
 function block(index,lengths){
   const programme=broadcast(index),{start,show,episode}=programme,stop=start+slot;
   const items=episode.parts.map((key,i)=>({
     key,programme,show,start:start+i*part,end:start+(i===episode.parts.length-1?episode.duration:(i+1)*part),
     join:i>0,tail:i<episode.parts.length-1
   }));
   // Only instrumental music can fade before the next programme. Never cut a host, song or CM.
   const music=show.id==='night'?['night','theme','evening','morning']:[show.id,'theme',...Object.keys(songs).filter(k=>k!==show.id&&k!=='theme')];
   let cursor=start+episode.duration,i=mod(index,music.length);
   while(cursor<stop){
     const key=music[i++%music.length],duration=lengths[key];
     if(!(duration>0))throw Error('Missing radio duration for '+key);
     const left=stop-cursor-duration;
     const end=left<=0?stop:left<30?stop-38:cursor+duration;
     items.push({key,programme,show,start:cursor,end,music:true,trimmed:end<cursor+duration});
     cursor=end;
   }
   return items;
 }
 function clock(lengths){
   let index,queue;
   return seconds=>{
     const nextIndex=Math.floor(seconds/slot);
     if(index!==nextIndex){
       index=nextIndex;
       queue=[...block(index,lengths),block(index+1,lengths)[0]];
     }
     const i=queue.findIndex(entry=>entry.end>seconds);
     const current=queue[i],programme=current.programme;
     const elapsed=seconds-programme.start;
     let chapter;
     if(!current.music){
       for(const [from,title] of programme.episode.chapters){
         if(from>elapsed)break;
         chapter=title;
       }
     }
     return {current,next:queue[i+1],offset:seconds-current.start,elapsed,chapter,upcoming:queue[queue.length-1].programme};
   };
 }
 const api={shows,songs,shortClips,catalogue,showAt,block,clock,overlap,slot,part};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 else root.lakeRadioSchedule=api;
})(typeof window==='object'?window:null);
