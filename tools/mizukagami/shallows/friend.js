'use strict';
window.createFriend=function(kit,renderer,post,creel,line,life,release,notify,cat,settings){
 const $=id=>document.getElementById(id);
 let portrait;
 const profile=$('friend'),offering=$('offering'),meal=$('meal');
 const growth=kittenGrowth;
 let selection=null,stage=null,result=null,elapsed=0,finished=false;
 const coat=Math.max(0,lakeLink.coat());
 const name=index=>lakeLink.coatName()+'（'+growth.forms[index].name+'）';
 // The companion portrait and the empty album share this little brass medallion.
 const [ear,face,iris,stripe='none']=[
   ['#e69948','#ffbf69','#ed9d35','#9d4926'],
   ['#e3e0df','#fffaf5','#67c8f9'],
   ['#161525','#282538','#ffbe35'],
   ['#78798d','#bfc3ce','#b8d455','#3d3844'],
   ['#ece6db','#fdf9ef','#c2bd50'],
   ['#161525','#282538','#4cd497']
 ][coat];
 const medallion=$('tabby').style;
 for(const [key,value] of Object.entries({ear,face,iris,stripe,
   muzzle:coat===2?'#403746':'#fff8eb',smile:coat===2?'#f1aea3':'#73432b'}))
   medallion.setProperty('--'+key,value);
 $('calico-mark').setAttribute('display',coat===4?'inline':'none');
 $('tuxedo-mark').setAttribute('display',coat===5?'inline':'none');
 $('lookCoat').textContent=lakeLink.coatName();
 const looks=createAppearance(creel,()=>stage??=createKittenMeal(kit,renderer,post),open,notify,settings);
 $('chooseLook').onclick=()=>{profile.close();looks.open();};
 const caption=r=>creel.name(r)+'　'+r.cm.toFixed(1)+' cm';
 const xp=n=>n.toLocaleString('ja-JP')+' EXP';
 const next=p=>p.max?'最高レベル':'次のLvまで '+xp(p.next-p.exp);
 const icon=name=>'<svg aria-hidden="true"><use href="#i-'+name+'"/></svg>';
 const meter=(id,u)=>$(id).style.width=(100*u)+'%';
 const change=({before:a,after:b})=>a.level===b.level?'Lv.'+b.level:'Lv.'+a.level+' → Lv.'+b.level;
 function updateProfile(){
   const p=growth.progress(creel.exp),bag=creel.records.some(r=>!r.display);
   const nextForm=growth.forms[creel.unlocked+1];
   let nickname='';
   if(!creel.demo||creel.linkDemo){
     try{nickname=lakeLink.catName();}catch{/* Private storage can be unavailable. */}
   }
   $('friendName').textContent=nickname||'釣りの相棒';
   $('formName').textContent=name(creel.form);
   $('lookSummary').textContent=(creel.choice===null?'自動成長':'固定中')+'　·　'+(nextForm?'Lv.'+nextForm.at+'で'+nextForm.name:'全3種を解放');
   $('catLevel').textContent='Lv.'+p.level;
   meter('catMeter',p.ratio);
   $('catExp').textContent='累計 '+p.exp.toLocaleString('ja-JP')+' / 3,000 EXP';
   $('catNext').textContent=next(p);
   $('learnedCount').textContent=p.learned.length+' / '+growth.skills.length+' 習得　·　自動発動';
   $('skillList').innerHTML=growth.skills.map(s=>'<div class="ability '+(p.level>=s.at?'learned':s===p.upcoming?'upcoming':'')+'">'+
     icon(s.icon)+'<div><b>'+s.name+'</b><small>'+s.detail+'</small></div><span>'+(p.level>=s.at?'習得済み':'Lv.'+s.at)+'</span></div>').join('');
   $('friendHint').textContent=(creel.temp?'このプレイ中のみ記録します。':'')+
      (p.max?'一緒に食べた魚は'+creel.meals+'匹。すべてのスキルを覚えました。':
      bag?'魚をあげると経験値が増えます。食事を休んでも減りません。':
      '魚籠に魚がいません。次に釣った魚をあげてみましょう。');
   $('chooseFish').querySelector('span').textContent=p.max?'釣果を見る':bag?'魚籠から魚を選ぶ':'戻る';
 }
 function open(){
   if(looks.active||offering.open||profile.open||result||creel.modal.open)return;
   release();updateProfile();profile.showModal();profile.scrollTop=0;
   $('skillList').scrollTop=0;
   const current=$('skillList').querySelectorAll('.learned');
   if(current.length){
     const list=$('skillList'),last=current[current.length-1];
     if(last.getBoundingClientRect().bottom>list.getBoundingClientRect().bottom){
       const lead=current[Math.max(0,current.length-2)];
       list.scrollTop=lead.getBoundingClientRect().top-list.getBoundingClientRect().top;
     }
   }
 }
 $('chooseFish').onclick=()=>{
   profile.close();
   if(creel.level===99||creel.records.some(r=>!r.display))creel.open(true);
 };
 function offer(id){
   if(result||offering.open)return;
   const fish=creel.records.find(r=>r.id===id&&!r.display);
   if(!fish||creel.exp>=growth.cap){notify('魚籠の中を確認してください');return;}
   release();selection={id,exp:creel.exp};
   const plan=growth.preview(creel.exp,fish);
   $('recipient').textContent='なかま　／　'+name(creel.form);
   $('servedIcon').innerHTML=creel.icon(fish);
   $('servedName').textContent=caption(fish);
   $('servedSpot').textContent=fish.spot+'　'+lakeCycle.catchStamp(fish.at);
   $('giveGain').textContent='＋'+xp(plan.gain);
   $('prediction').textContent=change(plan)+'　'+(plan.learned.length?plan.learned.map(s=>'「'+s.name+'」を習得').join('、'):next(plan.after));
   if(plan.unlock)$('prediction').textContent+='　'+plan.unlock.name+'の姿を解放';
   $('offerHint').textContent='骨を取って、ひと口ずつ。魚籠からこの1匹がなくなります。'+(creel.temp?'今回のプレイ中だけ記録します。':'');
   offering.showModal();$('neverMind').focus();
 }
 $('giveCatch').onclick=()=>offer(line.catchId());
 $('neverMind').onclick=()=>offering.close();
 offering.addEventListener('cancel',()=>{selection=null;});
 $('confirmGive').onclick=async()=>{
   if(!selection||!offering.open||result)return;
   const {id,exp}=selection;selection=null;
   stage??=createKittenMeal(kit,renderer,post);
   const prior=creel.form;
   const fed=await creel.feed(id,exp);
   offering.close();
   if(creel.modal.open)creel.modal.close();
   if(!fed){notify('魚籠が更新されました。もう一度選んでください');return;}
   result=fed;elapsed=0;finished=false;release();
   result.beforeForm=prior;result.afterForm=creel.form;
   stage.setForm(prior);
   $('growthLight').hidden=true;
   stage.start(fed.fish,fed.before.level!==fed.after.level,fed.learned.at(-1),settings.calm);
   document.body.classList.remove('clean');
   $('hud').hidden=true;meal.hidden=false;$('skipMeal').hidden=false;$('mealOutcome').hidden=true;
   $('mealTitle').textContent=growth.forms[prior].name+'とごはん';
   $('mealBack').textContent=line.active?'釣りに戻る':document.body.classList.contains('watching')?'水槽に戻る':'戻る';
   $('skipMeal').focus();
 };
 function reveal(){
   if(!result||finished)return;
   finished=true;elapsed=Math.max(elapsed,4.6);
   const {after,before,fish,gain,learned}=result;
   const up=before.level!==after.level;
   $('mealTitle').textContent=after.max?'ずっと、となりに。':'ごちそうさま。';
   $('mealName').textContent=caption(fish)+(creel.temp?'（今回のみ）':'');
   $('mealGain').textContent='＋'+xp(gain);
   $('mealLevel').textContent=change(result)+(up?'　レベルアップ！':'');
   $('mealNext').textContent=next(after);
   const upcoming=after.upcoming;
   $('newSkill').innerHTML=learned.length?learned.map(s=>'<div>'+icon(s.icon)+'<b>「'+s.name+'」を覚えました</b></div><small>'+s.detail+'</small>').join(''):
      upcoming?'次のスキル　Lv.'+upcoming.at+'「'+upcoming.name+'」':'すべてのスキルを覚えました。';
   stage.setForm(result.afterForm);
   $('growthLight').hidden=true;
   if(result.unlock){
     const age=result.unlock.name,changed=result.beforeForm!==result.afterForm;
     $('newSkill').innerHTML='<div>'+icon('paw')+'<b>'+age+'の姿を解放しました</b></div><small>'+
       (changed?'以前の姿も「姿を選ぶ」から選べます。':'選んでいる'+growth.forms[result.afterForm].name+'の姿のまま、一緒に過ごせます。')+'</small>';
   }
   $('mealProfile').textContent=result.unlock?'姿を選ぶ':'なかまを見る';
   $('skipMeal').hidden=true;$('mealOutcome').hidden=false;
   meter('mealMeter',up?0:before.ratio);
   $('mealBack').focus();
   requestAnimationFrame(()=>meter('mealMeter',after.ratio));
   life.cue(up?'level':'content');
 }
 function back(){
   result=null;meal.hidden=true;$('hud').hidden=false;release();
   $('lake').focus({preventScroll:true});
 }
 $('skipMeal').onclick=reveal;
 $('mealBack').onclick=back;
 $('mealProfile').onclick=()=>{const unlocked=result.unlock;back();if(unlocked)looks.open();else open();};
 function key(e){
   if(!result)return false;
   if(e.code==='Escape'||e.code==='Space'){
     e.preventDefault();
     if(!e.repeat){if(!finished)reveal();else back();}
   }
   if(e.code==='Tab'){
     e.preventDefault();
     if(finished)(document.activeElement===$('mealBack')?$('mealProfile'):$('mealBack')).focus();
   }
   return true;
 }
 function draw(t,dt,aspect,lightweight){
   if(looks.active)return looks.draw(t,dt,aspect,lightweight);
   const last=elapsed;elapsed+=dt;
   if(!finished){
     for(const at of stage.bites)if(last<at&&elapsed>=at)life.cue('munch');
     if(result.beforeForm!==result.afterForm&&elapsed>=3.64){
       const flare=$('growthLight');
       flare.hidden=settings.calm;
       flare.style.opacity=Math.max(0,1-Math.abs(elapsed-4.12)/.48);
       if(last<4.12&&elapsed>=4.12)stage.setForm(result.afterForm);
     }
     if(elapsed>=4.6)reveal();
   }
   if(stage.coat===5&&last<4.9&&elapsed>=4.9)life.cue('reply');
   stage.draw(t,elapsed,aspect,lightweight);
 }
 creel.changes.addEventListener('change',()=>{
   line.syncCatch();
   if(profile.open)updateProfile();
 });
 function showFace(dt,paused){
   // Compile the small portrait pass before an automatic warning can
   // arrive in the middle of a hook window.
   const cue=line.assist;
   const warm=!portrait&&line.active&&line.stage==='ready'&&creel.level>=2;
   const canvas=offering.open?$('offerCat'):profile.open?$('profileCat'):
     !paused&&(cue||warm)&&!line.quiet?$('skillCat'):null;
   if(!canvas||document.hidden)return;
   portrait??=createCompanionFace(renderer,cat);
   portrait(canvas,dt,cue,settings.calm);
 }
 return {open,offer,key,draw,showFace,preview:looks.open,get previewing(){return looks.active;},get busy(){return looks.active||profile.open||offering.open||!!result;},get eating(){return !!result;}};
};

// Render the current face in the existing skill notice. Share fur and eye
// materials with the cat in the boat so a blink, a tilted ear and the gleam
// of a skill are sampled from the very same pose, even off camera.
function createCompanionFace(renderer,cat){
 const T=THREE,scene=new T.Scene(),camera=new T.OrthographicCamera(-14,14,14,-14,.1,96);
 const head=cat.head.clone(),parts=[],original=[];
 cat.head.traverse(node=>original.push(node));
 head.traverse(node=>parts.push(node));
 const key=new T.DirectionalLight(0xffead2,2.38),rim=new T.DirectionalLight(0xcbebff,2.48);
 key.position.set(-5,9,12);rim.position.set(5,6,-4);
 scene.add(head,key,rim,new T.HemisphereLight(0xffffff,0xffdcbb,1.46));
 camera.position.set(0,1.9,53);
 const layer=createCatLayer(renderer,144,true);
 let last=null,lastCue=null,left=0;
 return function draw(canvas,dt,cue,calm){
   left-=dt;
   if(last===canvas&&lastCue===cue&&left>0)return;
   last=canvas;lastCue=cue;left=calm?.25:1/14;
   for(let i=1;i<parts.length;i++){
     const a=parts[i],b=original[i];
     a.visible=b.visible;
     if(!b.visible)continue;
     a.position.copy(b.position);a.quaternion.copy(b.quaternion);a.scale.copy(b.scale);
     if(b.geometry)a.geometry=b.geometry;
   }
   head.scale.copy(cat.head.scale);
   const angle=cat.head.rotation,follow=cue?.weight||0;
   head.position.set(0,follow*.54,0);
   head.rotation.set(.12*angle.x,.16*angle.y+.11,angle.z,'YXZ');
   layer.paint(scene,camera,canvas.getContext('2d'));
 };
}
