'use strict';

// Each row follows lakeLink.coats. Only describe movement: the same pose can
// play silently, at different ages and in different lighting.
const catProse={
 idle:[
   ['こてん、と小首を傾けた。少しだけ、顔が近い。','こちらへ頬を寄せて、しっぽをゆらり。','また、すこし近くなった。ひげの先がくすぐったい。'],
   ['まぶたが重くなって、あごがこくり。','ゆっくり目を閉じる。湖の揺れが、ちょうどいい。','うとうと。頭がほんの少し、前に傾いた。'],
   ['瞳が先に動いた。ひと呼吸遅れて、顔もそちらへ。','右へ、左へ。何を見つけたんだろう。','また目が動いた。小さな変化も見逃さない。'],
   ['小首をかしげて、片耳をぴくりと動かした。','じっと見ている。首の角度を少し変えて、もう一度。','片耳を傾けたまま、何かを確かめている。'],
   ['前足で、とん、とん。二度目は、ほんのかすかに。','ふいに前足が浮いた。そこが気になるらしい。','とん。しっぽの先まで、同じ調子で揺れた。'],
   ['ふっと顔を上げた。気づいてほしいみたいだ。','あごを上げて、しっぽを軽くひと振り。','またこちらを見上げた。目が合うのを待っている。']
 ],
 pet:[
   ['手のひらに、ぐいっとおでこを押しつけてきた。','指をすべらせると、頬のほうから寄ってくる。'],
   ['ひと撫でするうちに、まぶたがすうっと閉じた。','手のひらの下で、耳がゆっくり横に寝ていく。'],
   ['指先を追うように、あごが少し上を向いた。','さっきまで忙しかった目が、ようやく閉じた。'],
   ['耳をそっと伏せて、手のひらに頭を預けた。','首を少し傾ける。そこを撫でると、目を細めた。'],
   ['目を閉じたまま、撫でてほしいところへ頭をずらす。','こちらの指に合わせて、気ままに首をゆらす。'],
   ['撫でるとすぐに顔を上げた。もう一度、の合図かな。','目を閉じて、うれしそうに口元をゆるめた。']
 ],
 lap:[
   ['膝に落ち着くなり、前足でふみふみ。','膝の上で、交互に前足を動かしはじめた。'],
   ['膝にふわりと収まった。じんわり、あたたかい。','膝の上に、やわらかな重みが戻ってきた。'],
   ['膝の上なら、さっきより遠くまで見えそうだ。','膝に乗っても、目はまだあちこちに忙しい。'],
   ['前足をそっと置いて、膝の上に腰を落ち着けた。','膝の上から、まわりの様子をうかがっている。'],
   ['膝の上のいちばんいい場所に、すとん。','膝をひとり占めして、あたりまえの顔をしている。'],
   ['ぽすん。膝に飛び乗って、顔をのぞきこんできた。','膝の上に、またひとつぶん、ぬくもりが増えた。']
 ],
 call:[
   ['こちらを向いて、小さく口を開いた。甘えたいのかな。','顔を寄せるようにして、そっと口を開いた。'],
   ['ゆっくり顔を上げて、小さな口が開いた。','ひと呼吸おいて、のんびりと口を開く。'],
   ['何か見つけたのか、顔を上げて口を開いた。','目を丸くして、こちらに何か知らせようとしている。'],
   ['耳をぴんと立て、ひかえめに口を開いた。','こちらを確かめるように見て、小さく口を開いた。'],
   ['ふと思い出したように、口を開いてみせた。','しっぽを振って、気まぐれに口を開いた。'],
   ['ぱっと顔を上げた。小さな口で、お返事をひとつ。','こちらを見上げて口を開く。おしゃべりが始まりそうだ。']
 ],
 // Shared gestures have a different first observation for each companion.
 fish:['頬を寄せかけて、ふと魚影に目を移した。','のんびりと、魚の行方を見送っている。','魚影が動いた。もう、その先を目で追っている。','首を巡らせ、魚の動きをじっと見定めている。','気が向いたのか、魚のほうに顔を向けた。','魚を見つけたらしい。一緒にその先を目で追った。'],
 follow:['すぐそばを、光の粒が横切った。ふたりで目をこらす。','ゆっくり、ゆっくり。小さな光に顔を向ける。','光が跳ねるたび、瞳も跳ねる。もう夢中だ。','光のゆく先を読もうと、じっと目を凝らしている。','ふらりと揺れる光に、気まぐれな視線がついていく。','小さな光を見つめている。こちらもつられて目で追った。'],
 yawn:['すぐそばで大きなあくび。こちらにもうつりそうだ。','ふああ、と大あくび。ひげまでゆるんで見える。','辺りを見回すのもひと休み。口が大きく開いた。','気がゆるんだのか、あくびがひとつ、こぼれた。','あくびの間だけは、何もかもおあずけだ。','こちらを向いたまま、隠しきれない大あくび。'],
 doze:['寄り添ったまま、瞳を閉じた。','こくり。ゆっくりと、まぶたが重なった。','何もかも見ていたい目が、眠気に負けかけている。','安心したのか、少しずつまぶたが下りてきた。','もう、ひと眠りすることに決めたらしい。','そばにいるのを確かめるように、うとうとしている。'],
 groom:['すぐ隣で、前足をぺろりと舐めはじめた。','ゆっくり、丁寧に。前足から毛づくろい。','今の気がかりは、どうやら前足の先らしい。','前足の先まで、念入りに毛並みを整えている。','急に毛づくろいの時間がやってきた。','こちらの目の前で、得意げに前足を磨いている。'],
 tilt:['甘えるように、こてんと首をかしげた。','おっとりと首を傾け、目を細めた。','首をかしげた。何か気になるものがあるらしい。','少し角度を変えて、じっと見つめる。耳の先がぴくり。','気の向くままに、首をことりと傾けた。','こちらの顔をのぞきこむように、小首をかしげた。']
};
const sharedProse={
 nuzzle:['頬をすり寄せてきた。あと少し、このままでいよう。','前足をのばして、頬をそっと押し当ててくる。','ぐい、とひと押し。今度は頬までくっつけてきた。'],
 pat:['前足を浮かせて、少し考えてから、とん。','じっと足もとを見て、そっと肉球で確かめている。','気になるところを、前足でひと押し。'],
 fish:['魚の動きに合わせて、すうっと顔が動いた。','視線の先で、魚影がひらり。'],
 follow:['ちらちら揺れる小さな光に、瞳を奪われている。','光がふわりと浮いた。つられて、鼻先も上を向く。'],
 yawn:['口をめいっぱい開いて、長いあくびをひとつ。','ふわあ。小さな顔に、ずいぶん大きなあくびだ。'],
 doze:['目を閉じて、舟をこぎはじめた。','小さくうなずくたび、眠りに近づいていく。'],
 groom:['前足を持ち上げて、ぺろり。念入りなお手入れだ。','ぺろ、ぺろ。前足の毛並みが整っていく。'],
 tilt:['首を傾けたまま、ゆっくりまばたきをした。','ことりと傾いた頭の上で、耳がかすかに動いた。']
};
// Use these only on the frame when the recording actually starts. Keep
// the underlying action for caption pacing and for the photo controls.
const heardProse={
 call:['ひと声鳴いて、こちらの顔を見上げた。','のんびりと鳴いた。目もとがやわらかい。','にゃっ。何を見つけたのかな。','目が合ってから、ひと声だけ鳴いた。','唐突に、にゃあ。何か思いついた？','こちらを向いて、よく通る声でひと鳴き。'],
 reply:['短く鳴いた。もっとそばに来たいのかな。','ひと呼吸おいて、短いお返事。','にゃっ。何か知らせたいことがあるみたい。','耳を立てたまま、短く返事をした。','気が向いたらしい。ひと声だけ、お返事。','こっちを見上げて、元気よくお返事。'],
 sweet:['語尾をのばして、甘えるように鳴いた。','眠たげな声が、しっぽのように伸びた。','ふとこちらを向いて、甘い声を出した。','遠慮がちに、声のしっぽを伸ばした。','ふいに、甘えた声。今はこっちの番らしい。','ねえ、と呼ぶような声。目が合った。'],
 trill:['喉の奥で、くるるっ。うれしいみたい。','小さく喉を鳴らして、目を細めた。','くるっ。ひげの先まで、そわそわしてる。','かすかに、喉の奥で返事をした。','くるるっ。満足そうな顔をしている。','くるる、と弾むような声がした。'],
 purr:['手のひらまで、ゴロゴロが伝わってくる。','ゆっくり目を閉じて、喉を鳴らしはじめた。','指先を追いながら、喉がごろごろ。','そっと撫でると、小さな振動が伝わってきた。','撫でる手の下から、ごろごろ、ごろごろ。','撫でたとたんに、うれしそうなゴロゴロ。'],
 breath:['寄り添ったまま、すう、と小さな寝息。','すう、すう。眠りの中でも、のんびり屋だ。','忙しかった瞳が閉じて、寝息が聞こえた。','ようやく安心したのかな。小さな寝息がする。','さっきまで起きていたのに、もう寝息がする。','すぐそばから、やわらかな寝息が聞こえる。']
};
function createCatStory(cat,creel,settings){
 const byId=id=>document.getElementById(id);
 const box=byId('catStory'),toggle=byId('storyToggle'),label=box.querySelector('b');
 const status=box.querySelector('[role=status]'),[ink,paper]=box.querySelectorAll('p span');
 const key='mizukagami.shallows.cat-story.v1';
 let enabled=true;
 try{enabled=localStorage.getItem(key)!=='off';}catch{}
 toggle.setAttribute('aria-pressed',String(enabled));
 toggle.onclick=()=>{
   enabled=!enabled;
   toggle.setAttribute('aria-pressed',String(enabled));
   clear();
   try{localStorage.setItem(key,enabled?'on':'off');}catch{}
 };

 const lines={...sharedProse};
 for(const [kind,row] of Object.entries(catProse)){
   const voice=row[cat.coatId];
   lines[kind]=Array.isArray(voice)?voice:[voice,...sharedProse[kind]];
 }
 const cursor={},again={};
 let scene='',last='',time=0,entered=0,next=0,passive=0,lap=false;
 let begun=0,end=0,letters=[],count=0,described;
 function hide(){
   if(box.hidden)return;
   box.hidden=true;
   status.textContent='';
   box.classList.remove('fading');
   delete box.dataset.action;
   delete box.dataset.voice;
 }
 function clear(){
   hide();
   scene=last='';
   lap=false;
 }
 function show(kind,voice){
   const choices=lines[kind],i=cursor[kind]||0;
   const heard=heardProse[voice]?.[cat.coatId];
   const text=heard||choices[i];
   if(!heard)cursor[kind]=(i+1)%choices.length;
   if(voice)box.dataset.voice=voice;
   let name='';
   if(!creel.demo||creel.linkDemo){
     try{name=lakeLink.catName();}catch{}
   }
   label.textContent=name||lakeLink.coats[cat.coatId];
   // Prefer a pause in the prose to breaking a word at the midpoint.
   const narrow=innerWidth<=565&&scene==='boat';
   const limit=narrow?Math.floor((innerWidth-166)/16):innerWidth<=700?Math.floor((innerWidth*.90-40)/16):18;
   let stop=0;
   if(text.length>=(innerWidth<=700?18:21)){
     for(let j=6;j<=text.length-5;j++){
       if(Math.max(j,text.length-j)>limit)continue;
       if(text[j-1]==='。'){stop=j;break;}
       if(text[j-1]==='、'&&Math.abs(text.length/2-j)<Math.abs(text.length/2-stop))stop=j;
     }
   }
   const display=stop?text.slice(0,stop)+'\n'+text.slice(stop):text;
   letters=Array.from(display);
   // Keep the whole line in flow so punctuation never moves during reveal.
   count=settings.calm?letters.length:0;
   ink.textContent=settings.calm?display:'';
   paper.textContent=settings.calm?'':display;
   box.dataset.action=kind;
   box.hidden=false;
   status.textContent=label.textContent+'。'+text;
   begun=time;
   end=time+4.45+letters.length*.06;
   next=time+(kind==='pet'||kind==='lap'?8:scene==='quiet'?12:10);
   again[kind]=time+(kind==='pet'||kind==='lap'?7:kind==='call'?12:20);
   passive=time+32+(i%3)*7;
 }
 function read(){
   if(box.hidden)return;
   if(time>=end){hide();return;}
   if(time>end-.58)box.classList.add('fading');
   if(count===letters.length)return;
   const n=Math.min(letters.length,Math.floor((time-begun)*18));
   if(n<=count)return;
   count=n;
   ink.textContent=letters.slice(0,n).join('');
   paper.textContent=letters.slice(n).join('');
 }
 // Read the pose after the rig has run. An interrupted action is never
 // queued for later and the narrator consumes no gameplay random numbers.
 function update(dt,mode,voice){
   if(!enabled||!mode||document.hidden||document.body.classList.contains('clean')||!cat.root.visible){
     clear();return;
   }
   const watch=cat.watch,close=watch?.close,g=watch?.gesture;
   time+=dt;
   const seated=close?.lap>.9;
   if(scene!==mode){
     clear();
     scene=mode;
     box.dataset.scene=scene;
     const parent=mode==='rest'?byId('restDesk'):document.body;
     if(box.parentNode!==parent)parent.appendChild(box);
     entered=next=time;
   }
   let kind='';
   if(close?.contact>.48)kind='pet';
   // A quiet visit starts on the lap automatically. Leave the opening
   // line for the signature gesture, but describe a later manual return.
   else if(seated&&!lap&&(mode!=='quiet'||time-entered>1.7))kind='lap';
   else if(g&&!g.retiring&&g.weight>.3&&g.phase<.62&&Object.hasOwn(lines,g.kind)){
     let threshold=.13;
     if(g.kind==='doze'&&(g.seconds||g.duration)>=5)threshold=.22;
     else if(g.kind==='yawn')threshold=.14;
     else if(g.kind==='call'||g.kind===cat.signature)threshold=.18;
     if(g.phase>=threshold)kind=g.kind;
   }
   else if(!g&&watch?.follow>.52)kind='fish';
   else if(!g&&cat.manner&&(mode==='boat'||mode==='ready'||mode==='terrace'))kind='idle';
   if(lap&&!seated&&box.dataset.action==='lap')hide();
   lap=seated;
   if(kind&&kind!==last){
     const touch=kind==='pet'||kind==='lap';
     const special=kind===cat.signature&&mode==='quiet'&&time-entered<3&&g!==described;
     const available=kind==='idle'?time>=passive:voice||kind==='call'||time>=next||special;
     if((touch||available&&box.hidden)&&(special||time>=(again[kind]||0))){
       hide();
       show(kind,voice);
       if(kind===g?.kind)described=g;
     }
   }
   last=kind;
   read();
 }
 return {update,clear};
}
