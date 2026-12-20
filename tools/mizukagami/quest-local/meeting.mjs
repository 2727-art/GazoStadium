// Only loaded at the dock. Looking at or stroking a kitten never writes a save.
const traits=['甘えん坊','おっとり','好奇心旺盛','慎重で賢い','マイペース','人懐っこい'];
const moods=[
  '白い前足を一歩、こちらへ踏み出しました。',
  'ふわふわの白い毛。少し眠そうです。',
  '金色の瞳が、光を追いかけています。',
  '首をかしげて、じっとこちらを見ています。',
  '桜の花びらに、そっと前足を伸ばします。',
  '小さく口を開けて、こちらを呼んでいます。'
];
const replies=['目を細めて、手にほっぺを寄せました。','気持ちよさそうに、まぶたを閉じました。',
  '指先が気になって、顔を上げました。','少しずつ、体の力が抜けていきます。',
  '花びらを追うのをやめて、甘えています。','もう一度、と言いたげに顔を寄せました。'];

export function installMeeting({commerce,openDialog,chime,message,finish}){
  const $=id=>document.getElementById(id),dialog=$('meeting'),canvas=$('meet-view');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let scene,sequence=0,frame,t0=0,index=-1,state='',drag,hover=-1,strokeTime=-10,side=0,token;
  let busy=false,paw=false;
  function showPaw(on){
    paw=on;
    $('meet-paw').setAttribute('aria-pressed',String(on));
    $('meet-paw').textContent=on?'戻す':'おてて';
    $('meet-paw').title=on?'前足を下ろして元の距離に戻す':'前足を上げた姿を近くで見る';
  }
  const now=()=>(performance.now()-t0)*.001;
  const locked=()=>!lakeLink.canChoose();
  function page(next){
    state=next;
    for(const name of ['loading','overview','detail','check','home']){
      $('meet-'+name).hidden=name!==state;
    }
    $('meet-fail').hidden=true;
    $('meet-back').textContent=state==='detail'?'みんなを見る':state==='check'?'戻る':'船着き場へ';
    $('meet-heading').textContent=state==='home'?'これから、よろしく。':index<0?'桟橋の子猫たち':'ふれあいの時間';
    dialog.dataset.step=state;
  }
  function focus(i){
    if(!scene||busy)return;
    showPaw(false);
    drag=null;strokeTime=-10;hover=-1;side=0;
    token?.cancel();
    index=i;
    if(i<0){
      $('meet-overview').querySelector('p').textContent=locked()?
        (lakeLink.catName()||lakeLink.coatName())+'があなたのなかまです。みんなとまた遊べます。':
        '一緒に船に乗る子を一匹選びましょう。気になる子を撫でてみてください。';
      page('overview');return;
    }
    $('meet-name').textContent=lakeLink.coats[i];
    $('meet-nature').textContent=traits[i];
    $('meet-note').textContent=moods[i];
    $('meet-adopt').hidden=locked();
    if(locked()&&lakeLink.coat()===i)$('meet-nature').textContent='あなたのなかま';
    page('detail');
  }
  function refreshChoices(){
    $('meet-line').replaceChildren(...lakeLink.coats.map((name,i)=>{
      const b=document.createElement('button');
      b.type='button';b.dataset.coat=i;
      b.append(document.createElement('i'),name);
      b.onclick=()=>focus(i);
      return b;
    }));
  }
  function back(){
    if(busy)return;
    if(state==='check')focus(index);
    else if(state==='detail')focus(-1);
    else dialog.close();
  }
  function end(rename){
    dialog.close();finish(rename);
  }
  function affection(){
    if(!scene||index<0)return;
    const heart=$('meet-love'),p=scene.point(index);
    heart.style.left=Math.min(innerWidth*.87,Math.max(innerWidth*.6,p.x+innerHeight*.136))+'px';
    heart.style.top=Math.max(70,p.y-innerHeight*.13)+'px';
    token?.cancel();
    token=heart.animate(reduced.matches?[{opacity:1},{opacity:0}]:[
      {opacity:0,transform:'scale(.5)'},{opacity:1,transform:'translateY(-9px) rotate(12deg) scale(1.1)',offset:.25},
      {opacity:0,transform:'translateY(-47px) rotate(-8deg) scale(.8)'}],{duration:1300,easing:'ease-out'});
  }
  function pet(){
    if(state!=='detail')return;
    strokeTime=now();side=0;
    $('meet-note').textContent=replies[index];
    affection();
    chime([523,659]);
  }
  function confirm(){
    if(state!=='detail'||locked())return;
    showPaw(false);
    $('meet-question').textContent=lakeLink.coats[index]+'の子猫をなかまにしますか？';
    $('meet-terms').textContent=lakeLink.walkTrial?'この子と出航できます。散策体験で毛色を変えたら、出航前にもう一度選んでください。':
      (lakeLink.coat()===-1?'なかまは一匹だけ。':'名前・育成記録・写真は引き継ぎます。')+'あとから変更できません。';
    page('check');$('meet-no').focus({preventScroll:true});
  }
  function fail(text){
    $('meet-fail').textContent=text;$('meet-fail').hidden=false;
  }
  async function accept(){
    if(busy||state!=='check'||index<0)return;
    busy=true;
    try{
      if(!await lakeLink.adopt(index)){
        busy=false;focus(index);
        fail('別の画面で、すでになかまが決まっています。');
        return;
      }
      await commerce.refresh();
      const name=lakeLink.coats[index];
      $('meet-welcome').textContent=name+'の子猫が、なかまになりました。';
      page('home');strokeTime=now()-.3;affection();chime([392,523,659,784]);
      $('meet-walk').focus({preventScroll:true});
      message(name+'がそばに寄ってきた。さっそく一緒に街を歩いてみよう。','新しいなかま');
    }catch{fail('保存できませんでした。ブラウザの保存設定をご確認ください。');}
    finally{busy=false;}
  }
  function loop(){
    if(!dialog.open||!scene)return;
    const t=now(),age=t-strokeTime;
    const pet=drag?1:Math.min(1,Math.max(0,age*6),Math.max(0,(1.46-age)*2.8));
    const joy=age<1?0:Math.max(0,1-(age-1)*.47);
    const stroke=drag?drag.stroke:.5-.5*Math.cos(5.2*age);
    scene.draw(t,{index,hover,pet,joy,side,stroke,paw,home:state==='home',reduced:reduced.matches});
    frame=requestAnimationFrame(loop);
  }
  function hit(event){return scene?.hit(event.clientX,event.clientY)??-1;}
  canvas.addEventListener('pointerdown',e=>{
    if(busy||e.button!==0||!e.isPrimary)return;
    const target=hit(e);
    if(state==='overview'&&target>=0){focus(target);return;}
    if(state!=='detail')return;
    if(target>=0&&target!==index){focus(target);return;}
    if(target<0&&Math.abs(e.clientX/innerWidth-.5)>.22)return;
    pet();canvas.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,stroke:.32};
  });
  canvas.addEventListener('pointermove',e=>{
    hover=hit(e);
    canvas.style.cursor=hover<0?'default':state==='detail'&&hover===index?'grab':'pointer';
    if(!drag||drag.id!==e.pointerId)return;
    side=Math.max(-1,Math.min(1,(e.clientX-drag.x)/80));
    drag.stroke=Math.min(1,Math.max(0,.33+(e.clientY-drag.y)/110));
    strokeTime=now()-.6;
  });
  canvas.addEventListener('lostpointercapture',()=>{drag=null;});
  canvas.addEventListener('pointerleave',()=>{hover=-1;});
  $('meet-prev').onclick=()=>focus((index+5)%6);
  $('meet-next').onclick=()=>focus((index+1)%6);
  $('meet-pet').onclick=pet;$('meet-back').onclick=back;
  $('meet-paw').onclick=()=>{
    if(state!=='detail'||busy)return;
    showPaw(!paw);
    $('meet-note').textContent=paw?'前足をそっと上げて、肉球を見せてくれました。':moods[index];
  };
  $('meet-adopt').onclick=confirm;$('meet-no').onclick=()=>focus(index);$('meet-yes').onclick=accept;
  $('meet-rename').onclick=()=>end(true);$('meet-walk').onclick=()=>end(false);
  dialog.addEventListener('cancel',e=>{e.preventDefault();back();});
  dialog.addEventListener('keydown',e=>{
    if(busy||!['overview','detail'].includes(state)||e.altKey||e.ctrlKey||e.metaKey)return;
    if(/^[1-6]$/.test(e.key))focus(Number(e.key)-1);
    else if(e.key==='ArrowRight')focus((index+1)%6);
    else if(e.key==='ArrowLeft')focus(index<=0?5:index-1);
    else if(e.key===' '&&state==='detail'&&e.target===dialog)pet();
    else return;
    e.preventDefault();
  });
  dialog.addEventListener('close',()=>{
    sequence++;cancelAnimationFrame(frame);scene?.dispose();scene=null;drag=null;token?.cancel();
  });
  window.addEventListener('town-idle',()=>{
    if(dialog.open&&!$('harbor-dialog').open)dialog.close();
    if(dialog.open&&!busy&&locked()&&['detail','check'].includes(state)&&!$('meet-adopt').hidden)focus(index);
  });
  return async function open(){
    if(dialog.open)return;
    const run=++sequence;
    index=-1;page('loading');openDialog(dialog);
    refreshChoices();
    try{
      const {meetingScene}=await import('./meeting-scene.mjs');
      if(run!==sequence)return;
      const next=await meetingScene(canvas);
      if(run!==sequence){next.dispose();return;}
      scene=next;t0=performance.now();
      $('meet-paw').hidden=!scene.canShowPaw;
      focus(-1);loop();
    }catch(error){
      if(run!==sequence)return;
      console.error(error);$('meet-loading').hidden=true;
      fail('桟橋を描画できませんでした。WebGL 2 対応のブラウザで開いてください。');
    }
  };
}
