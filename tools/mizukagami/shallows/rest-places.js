'use strict';
// Positions on a folding deck, in metres, facing local +Z. The seat also
// reserves the space for the angler's heels. A layout owns exactly one seat.
window.createRestPlaces=function(world,stroll,boat,temporary){
 const {abs,sin,cos,hypot,min,max,PI,atan2}=Math;
 const key=window.lakeCloud?.own('places.v1')??'mizukagami.shallows.places.v1',limit=9,maxExtras=4;
 // Half-width, rear/front clearance, then the fixed position.
 // Keep the clearances unchanged for older, freely positioned decks.
 const catalog={
   bench:[.68,.30,.57,0,-.32],
   rug:[.69,.46,.54,0,-.32],
   basket:[.355,.28,.28,.53,.56],
   lamp:[.14,.14,.14,.91,-.37],
   tea:[.25,.225,.225,-.875,.53],
   flowers:[.19,.19,.19,-.93,-.14],
   book:[.204,.145,.145,-.37,.535],
   yarn:[.118,.118,.118,.015,.60]
 };
 const ids=Object.keys(catalog);
 const isSeat=id=>id==='bench'||id==='rug';
 const clamp=(n,a,b)=>min(b,max(a,n));
 const validId=id=>ids.includes(id);
 const spotLabel=(kind,area,x,z)=>({boat:world.boatLabel(x,z),island:stroll.paths.regions[area]?.label,pier:x<0?'小屋の桟橋':'店の桟橋',shore:'湖岸'})[kind];
 function fits(items,id,x,z){
   const [w,b,f]=catalog[id];
   if(abs(x)+w>1.171||z-b<-.871||z+f>.871)return false;
   return Object.entries(items).every(([other,p])=>{
     if(id===other)return true;
     const [u,v,g]=catalog[other];
     return abs(p.x-x)>=u+w||z+f<=p.z-v||p.z+g<=z-b;
   });
 }
 // Build a fresh deck only on registration or a change in furniture.
 // Catalog order makes the same selection stable across toggle sequences.
 function arrange(seat,extras=[]){
   const chosen=ids.filter(id=>!isSeat(id)&&extras.includes(id)).slice(0,maxExtras);
   const items={};
   for(const id of [isSeat(seat)?seat:'bench',...chosen]){
     const [,,,x,z]=catalog[id];
     items[id]={x,z};
   }
   return items;
 }
 const initial=()=>arrange('bench',['tea','lamp']);
 function validItems(items){
   if(!items||typeof items!=='object'||!!items.bench===!!items.rug)return false;
   const names=Object.keys(items);
   return names.length<=1+maxExtras&&names.every(id=>validId(id)&&Number.isFinite(items[id]?.x)&&Number.isFinite(items[id]?.z))&&
     names.every(id=>fits(items,id,items[id].x,items[id].z));
 }
 function height(site,x,z){
   const a=site.turn;
   const u=site.cx+x*cos(a)+z*sin(a),v=site.cz-x*sin(a)+z*cos(a);
   if(site.kind==='boat')return 0;
   return max(0,stroll.paths.height(u,v));
 }
 // The anchored skiff needs room for its entire beam. Try starboard,
 // port, then the ends while testing every edge against rocks and piers.
 function waterSpot(h){
   const heading=h.heading;
   for(const [side,along] of [[1,0],[-1,0],[0,-1],[0,1]]){
     const a=PI-heading;
     const cx=h.x+side*cos(heading)*1.87+along*sin(heading)*2.35;
     const cz=h.z+side*sin(heading)*1.87-along*cos(heading)*2.35;
     let safe=true;
     for(let ix=-4;ix<=4&&safe;ix++)for(let iz=-3;iz<=3;iz++){
       const x=cx+.28*ix*cos(a)+.27*iz*sin(a),z=cz-.28*ix*sin(a)+.27*iz*cos(a);
       if(world.blocked(x,z,.15)){safe=false;break;}
     }
     if(safe)return {cx,cz,turn:a,y:.415};
   }
 }
 function shoreSpot(p,area,kind){
   if(kind==='pier'){
     const cx=p.x<0?-4:11;
     return {cx,cz:clamp(p.z,-3.17,-.41),y:.675,turn:cx<0?PI/2:-PI/2};
   }
   const {center,id}=area;
   let best=Infinity,match;
   // Keep the centre on this connected shore. Sweep the full footprint
   // for solid land, the foot of a pine, and changes in deck elevation.
   for(let k=0;k<=5;k++)for(let j=0;j<(k?12:1);j++){
     const a=j*PI/6;
     const cx=p.x+.21*k*cos(a),cz=p.z+.21*k*sin(a);
     if(!area.valid(cx,cz))continue;
     const theta=id?atan2(cx-center.x,cz-center.z):PI;
     for(const turn of [theta,theta+PI*.5,theta-PI*.5]){
       let hi=0,bad=0,invalid=0;
       const deck={cx,cz,turn,kind};
       for(let i=-4;i<=4;i++)for(let l=-3;l<=3;l++){
         const x=i*.29,z=l*.29,u=cx+cos(turn)*x+sin(turn)*z,v=cz-sin(turn)*x+cos(turn)*z;
         if(id&&id!==3&&hypot(u-center.x,v-center.z)<.37)bad++;
         if(!area.valid(u,v)&&world.ground(u,v)>.12)invalid++;
         hi=max(hi,height(deck,x,z));
       }
       const price=bad*20+invalid*.7+k*.21+hi*.27+(turn===theta?0:.18);
       if(price<best){best=price;match={cx,cz,turn,y:hi+.138};}
     }
   }
   return best<9?match:null;
 }
 function locate(){
   const afloat=stroll.mode==='boat';
   if(!afloat&&(stroll.mode!=='walk'||stroll.room||!stroll.spot))return null;
   return describe(boat,afloat?null:stroll.hero,afloat?null:stroll.spot.area);
 }
 function describe(mooring,hero,area){
   const afloat=!hero,h=hero||mooring;
   const kind=afloat?'boat':area.id?'island':h.z<1.19?'pier':'shore';
   const place=afloat?waterSpot(h):shoreSpot(h,area,kind);
   if(!place)return null;
   const region=area?.id||0;
   return {...place,kind,region,x:h.x,z:h.z,mooring:{x:mooring.x,z:mooring.z,heading:mooring.heading},
     label:spotLabel(kind,region,h.x,h.z)};
 }
 function valid(s){
   return s&&typeof s.id==='string'&&s.id.trim()&&s.id.length<80&&typeof s.name==='string'&&s.name.trim()&&s.name.length<=36&&
     Number.isInteger(s.region)&&s.region>=0&&s.region<stroll.paths.regions.length&&
     ['boat','pier','shore','island'].includes(s.kind)&&(s.kind==='island')===(s.region>0)&&s.label===spotLabel(s.kind,s.region,s.x,s.z)&&
     [s.x,s.z,s.cx,s.cz,s.turn,s.y,s.mooring?.x,s.mooring?.z,s.mooring?.heading].every(Number.isFinite)&&
     s.x> -74&&s.x<119&&s.z>=-132&&s.z<13&&s.mooring.x> -74&&s.mooring.x<119&&s.mooring.z>=-132&&s.mooring.z<3&&
     s.cx> -77&&s.cx<122&&s.cz>=-135&&s.cz<14&&s.y>=.11&&s.y<=4&&validItems(s.items);
 }
 let list=[],mode=temporary?'demo':'local';
 function refresh(){
   if(mode!=='local')return;
   try{
     const data=JSON.parse(localStorage.getItem(key)||'[]');
     if(!Array.isArray(data))throw Error();
     const seen=new Set();
     list=data.filter(s=>valid(s)&&!seen.has(s.id)&&seen.add(s.id)).slice(0,limit);
   }catch{mode='memory';}
 }
 function commit(next){
   if(mode==='local'){
     try{localStorage.setItem(key,JSON.stringify(next));}
     catch{mode='memory';}
   }
   list=next;
 }
 const find=id=>list.find(s=>s.id===id);
 const nearby=spot=>spot&&list.find(s=>s.kind===spot.kind&&s.region===spot.region&&
   (hypot(s.cx-spot.cx,s.cz-spot.cz)<.53||hypot(s.x-spot.x,s.z-spot.z)<.53));
 function register(location,name){
   refresh();
   if(!location||nearby(location)||list.length>=limit)return;
   const s={...location,id:Date.now()+'-'+crypto.getRandomValues(new Uint32Array(1))[0],
     name:name.trim().slice(0,24)||location.label+'の特等席',items:initial()};
   if(!valid(s))return;
   commit([s,...list]);return s;
 }
 function save(old,next){
   refresh();
   const prev=find(old.id);
   if(!prev||JSON.stringify(old)!==JSON.stringify(prev))return false;
   if(next&&(!valid(next)||next.id!==old.id))return false;
   commit(next?list.map(s=>s===prev?next:s):list.filter(s=>s!==prev));return true;
 }
 refresh();
 return {locate,describe,register,nearby,limit,find,save,arrange,isSeat,key,refresh,height,
   get list(){return list;},get mode(){return mode;}};
};
