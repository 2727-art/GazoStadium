'use strict';
// The illustrated plate, the moorings and the moving boat all use lake metres.
// Only the route preview has its own pilot. It never steers the player's boat.
window.createLakeMap=function({world,pilot,stroll,visit,creel,journey,release,destinations,departFor,canOpen}){
 const $=id=>document.getElementById(id),sheet=$('lakeMap'),art=sheet.querySelector('.mapArt');
 const boat=pilot.boat,copy=createPilot(world,()=>{}),route=createWaterRoute(world,copy);
 const xml='http://www.w3.org/2000/svg';
 const W=1920,H=1395,X=x=>(x+86)*9,Z=z=>(z+137)*9;
 const put=(el,x,z)=>{el.style.left=X(x)*100/W+'%';el.style.top=Z(z)*100/H+'%';};
 const ports=[
   ['cove',-58,1,'睡蓮の間を水鳥が泳ぐ、木漏れ日の入江。'],
   ['lower',-23,8,'桟橋の灯りを頼りに、釣り小屋のある岸へ。'],
   ['beach',47,3,'白い砂紋の上を、小さな魚の群れが渡る。'],
   ['hollow',-63,-68,'水面に森が映り、苔むした倒木が水底へ続く。'],
   ['strait',17,-32,'一本松の岩島を抜け、白波に逆らう魚群を探す。'],
   ['blue',89,-29,'雪を頂く山々と、沖で跳ねる大きな魚。'],
   ['falls',-26,-84,'轟く滝のふもと。水しぶきの向こうに虹が立つ。'],
   ['eddy',-12,-123,'渦巻く泡の下を、金銀の鱗を持つ巨大魚が横切る。'],
   ['dragon',26,-100,'青い古代文字が灯る遺跡に、リヴァイアサンの影が差す。']
 ].map(([key,lx,lz,note],i)=>{
   const {x,z}=destinations[key](),name=world.area(x,z),pin=document.createElement('button');
   pin.type='button';pin.className='mapLabel';pin.dataset.port=key;
   pin.setAttribute('aria-label',name);pin.setAttribute('aria-keyshortcuts',i+1);
   const index=document.createElement('b');index.textContent=i+1;
   pin.append(index,document.createTextNode(name));put(pin,lx,lz);
   pin.onclick=()=>choose(i);
   const dot=document.createElement('span');dot.className='mapPier';
   const leader=document.createElementNS(xml,'path');
   $('mapLeaders').append(leader);$('mapPorts').append(dot,pin);
   return {key,name,note,pin,dot,leader,lx,lz};
 });
 function rose(c){
   c.save();c.translate(X(106),Z(-4));
   const tau=Math.PI*2;
   c.shadowColor='#031720';c.shadowBlur=7;
   for(const r of [83,89,115]){
     c.beginPath();c.arc(0,0,r,0,tau);c.lineWidth=r===89?3:1.55;
     c.strokeStyle='#ffe3a9';c.stroke();
   }
   c.shadowBlur=0;
   for(let i=0;i<64;i++){
     c.rotate(tau/64);c.strokeStyle='#ffe3a9';c.lineWidth=2;
     c.beginPath();c.moveTo(0,93);c.lineTo(0,i%4===0?110:101);c.stroke();
   }
   for(let i=0;i<8;i++){
     c.rotate(tau/8);
     for(const sign of [-1,1]){
       c.beginPath();c.moveTo(0,0);c.lineTo(sign*17,-17);c.lineTo(0,i%2?-110:-66);c.closePath();
       c.fillStyle=sign===1?'#fae6b7':'#2c4649';c.strokeStyle='#eaca89';
       c.fill();c.stroke();
     }
   }
   c.fillStyle='#ffedbe';c.textAlign='center';c.textBaseline='middle';c.font='bold 34px Georgia,serif';
   c.shadowBlur=6;
   for(const [letter,x,z] of [['N',0,-137],['E',138,1],['S',0,139],['W',-138,1]])c.fillText(letter,x,z);
   c.restore();
 }
 let drawn=false;
 function paint(){
   if(drawn)return;
   const c=$('lakeRelief').getContext('2d',{alpha:false});
   for(const layer of [paintLakeRelief,paintLakeGroves,paintLakeLandmarks,rose]){
     c.save();layer(c,world);c.restore();
   }
   drawn=true;
 }
 function layout(){
   for(const p of ports){
     const loc=destinations[p.key]();
     put(p.dot,loc.x,loc.z);
     // Leave the painted landmark visible where it lies between the name
     // and the anchorage. The leader meets its edge and resumes below.
     const gap={hollow:[.28,.79],dragon:[.22,.64],falls:[.19,.66],eddy:[.31,.78]}[p.key];
     const point=f=>X(p.lx+(loc.x-p.lx)*f)+' '+Z(p.lz+(loc.z-p.lz)*f);
     p.leader.setAttribute('d','M'+point(0)+(gap?' L'+point(gap[0])+' M'+point(gap[1]):'')+' L'+point(1));
   }
 }
 let index=7,goal=null,estimate=null,lastUpdate=-1,following=false;
 const visible=()=>sheet.open;
 const live=()=>journey.active&&journey.site?.reach;
 const here=()=>visit.inside?'釣り小屋':stroll.mode==='walk'?(stroll.spot?.area.label||'湖岸'):world.area(boat.x,boat.z);
 const activeIndex=()=>ports.findIndex(port=>port.name===journey.site?.name);
 const showText=(id,txt)=>{const el=$(id);if(el.textContent!==txt)el.textContent=txt;};
 function position(){
   const cabin=visit.inside,walking=stroll.mode==='walk',hero=stroll.hero;
   put($('mapBoat'),boat.x,boat.z);
   $('mapBoat').firstElementChild.style.transform='rotate('+boat.heading+'rad)';
   $('mapPerson').hidden=!walking;
   if(walking)put($('mapPerson'),cabin?4:hero.x,cabin?3:hero.z);
   showText('mapOrigin',here());
 }
 function course(points,metres,seconds){
   let d='',u=-1e4,v=-1e4;
   if(points&&points.length>1)for(let i=0;i<points.length;i++){
     const x=X(points[i].x),z=Z(points[i].z);
     if(i<points.length-1&&(x-u)**2+(z-v)**2<16)continue;
     d+=(i?'L':'M')+x.toFixed(1)+' '+z.toFixed(1);u=x;v=z;
   }
   for(const id of ['mapTravel','mapShadow','mapTrail'])$(id).setAttribute('d',d);
   showText('mapRange',points?Math.ceil(metres)+' m':'—');
   const sec=Math.ceil(seconds);
   showText('mapTime',points?(sec>=60?Math.floor(sec/60)+'分':'')+(sec%60||sec===0?sec%60+'秒':''):'—');
 }
 function update(t){
   if(!visible())return;
   if(following&&!live()){
     const arrived=Math.hypot(boat.x-goal.x,boat.z-goal.z)<.2;
     choose(index,arrived);return;
   }
   if(!following||t-lastUpdate<.12&&t>=lastUpdate)return;
   lastUpdate=t;position();
   course(journey.points,journey.remaining,journey.seconds);
   showText('mapPause',journey.paused?'再開':'一時停止');
   showText('mapRole',journey.paused?'一時停止中':'自動航行中');
 }
 function choose(i,done=false){
   index=(i+ports.length)%ports.length;
   const port=ports[index];
   following=!!live()&&activeIndex()===index;
   goal=following?journey.site.mooring:destinations[port.key]();
   position();
   ports.forEach((p,n)=>{
     const marked=n===index;
     p.pin.setAttribute('aria-pressed',marked);
     p.dot.classList.toggle('marked',marked);
     p.leader.classList.toggle('marked',marked);
     p.dot.hidden=Math.hypot(destinations[p.key]().x-boat.x,destinations[p.key]().z-boat.z)<1.5;
   });
   const pic=$('mapPreview'),src='./views/'+port.key+'.jpg';
   if(pic.getAttribute('src')!==src){pic.alt=port.name+'の船上からの眺め';pic.src=src;}
   showText('mapSelected',port.name);showText('mapNotes',port.note);
   const locals=lakeSpecies.filter(f=>f?.habitat===port.name&&!f.rare);
   const rare=lakeFishery.native(port.name),logged=creel.catalog.some(r=>r.species===rare.id);
   $('mapRare').textContent=(logged?'✓ ':'✧ ')+rare.name+'　釣りLv.'+lakeProgress.fishLevels[rare.id]+'　'+rare.guide;
   $('mapFish').replaceChildren(...locals.map(f=>{
     const span=document.createElement('span'),caught=creel.catalog.some(r=>r.species===f.id);
     span.classList.toggle('logged',caught);
     span.classList.toggle('migrant',!!f.migrant);
     span.title=(f.migrant?'回遊魚・':'')+(f.school?'魚群':'単独の魚影')+(caught?'・図鑑に記録済み':'・未発見');
     const locked=!creel.canFish(f.id),needed=lakeProgress.fishLevels[f.id];
     if(locked)span.title+='・釣りLv.'+needed+'で解放';
     span.textContent=(caught?'✓ ':'')+f.name+(locked?' Lv.'+needed:'');
     return span;
   }));
   showText('mapOrdinal','0'+(index+1)+' / 09');
   const launch=$('mapSetSail');
   $('mapSailing').hidden=!following;
   showText('mapRangeLabel',following?'残りの距離':'航行距離');
   if(following){
     launch.disabled=false;launch.querySelector('span').textContent='船に戻る';
     showText('mapHint','地図で別の目的地も選べます');
     lastUpdate=-1;update(0);
     return;
   }
   const walking=stroll.mode==='walk';
   const already=!walking&&Math.hypot(goal.x-boat.x,goal.z-boat.z)<.3;
   copy.place(boat.x,boat.z,boat.heading);
   estimate=route.plan(goal);
   course(estimate?route.points:null,route.remaining,route.seconds);
   showText('mapRole',done?'到着しました':already?'現在の釣り場':'目的地');
   launch.disabled=!estimate;
   launch.querySelector('span').textContent=already?'船に戻る':live()?'目的地を変更する':walking?'乗船して出航する':'自動航行する';
   showText('mapHint',!estimate?'船を少し移動してからお試しください':already?'地図から次の目的地を選べます':live()?'閉じると元の航路に戻ります':walking?'船へ戻って出航します。時間は乗船後の目安です。':'地図の地名を選ぶと航路が変わります');
 }
 function show(){
   if(!canOpen())return;
   release();
   if(!journey.active){
     pilot.stop();stroll.stop();visit.clear();
   }
   document.body.classList.remove('clean');
   paint();layout();
   sheet.showModal();sheet.scrollTop=0;
   const active=activeIndex();
   if(active>=0)index=active;
   else if(ports[index].name===here())index=index===1?7:1;
   choose(index);$('chartName').focus({preventScroll:true});
 }
 function close(){sheet.close();release();}
 function go(){
   if(!visible()||$('mapSetSail').disabled)return;
   const move=!following&&estimate&&(stroll.mode!=='boat'||Math.hypot(boat.x-goal.x,boat.z-goal.z)>=.3);
   close();
   if(!move)return;
   if(journey.active)journey.cancel('');
   departFor(ports[index].key,goal);
 }
 $('mapSetSail').onclick=go;$('mapClose').onclick=close;
 $('mapPause').onclick=()=>{if(following){journey.toggle();lastUpdate=-1;update(0);}};
 $('mapEnd').onclick=()=>{if(following){journey.cancel('自動航行を中止しました');close();}};
 $('mapPrev').onclick=()=>choose(index-1);$('mapNext').onclick=()=>choose(index+1);
 sheet.addEventListener('click',e=>{if(e.target===sheet)close();});
 sheet.addEventListener('cancel',e=>{e.preventDefault();close();});
 sheet.addEventListener('keydown',e=>{
   e.stopPropagation();
   if(e.altKey||e.metaKey||e.ctrlKey||e.isComposing)return;
   const k=e.code;
   if(k==='Digit0'||k==='Numpad0'||k==='Escape'){e.preventDefault();if(!e.repeat)close();}
   else if(/^Arrow/.test(k)){e.preventDefault();choose(index+(k==='ArrowRight'||k==='ArrowDown'?1:-1));}
   else if(/^(Digit|Numpad)[1-9]$/.test(k)){e.preventDefault();choose(+k.at(-1)-1);}
   else if(k==='Enter'&&e.target===$('chartName')){e.preventDefault();if(!e.repeat)go();}
   else if(k==='Space'&&following&&e.target===$('chartName')){e.preventDefault();if(!e.repeat)$('mapPause').click();}
 });
 // Tapping a feature itself is equivalent to choosing its name.
 art.onclick=e=>{
   if(e.target.closest('button'))return;
   const b=art.getBoundingClientRect(),x=(e.clientX-b.left)*W/b.width/9-86,z=(e.clientY-b.top)*H/b.height/9-137;
   const at=world.area(x,z);
   const nearest=ports.map((p,i)=>{
     const m=destinations[p.key]();
     return {i,d:Math.min(Math.hypot(x-m.x,z-m.z),Math.hypot(x-p.lx,z-p.lz))};
   }).sort((a,b)=>a.d-b.d)[0];
   const marker=ports.findIndex(p=>p.name===at);
   if(world.ground(x,z)<0&&marker>=0)choose(marker);
   else if(nearest.d<23)choose(nearest.i);
 };
 // Departure demos start beside a particular channel. Suggest its other
 // end on first opening, without starting a trip on the player's behalf.
 function suggest(key){
   const i=ports.findIndex(port=>port.key===key);
   if(i>=0)index=i;
 }
 return {show,update,suggest,get open(){return visible();},get hold(){return visible()&&!following;}};
};
