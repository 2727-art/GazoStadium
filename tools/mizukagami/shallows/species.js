'use strict';
// IDs 0–4 belong to the original fish and ID 5 is reserved for Leviathan.
// Each habitat has one resident school and one larger solitary species.
window.lakeCycle=Object.freeze({
 seasons:['春','夏','秋','冬'],times:['朝','昼','夕暮れ','夜'],weather:['晴れ','霧','小雨','雪','曇り'],
 baits:['練り餌','花練り','川エビ','銀の小魚','夜光虫'],
 // Read the original catch timestamp in Japan. Archived maxima without
 // a recorded time use zero and must not acquire a fictitious date.
 catchStamp(at,style='short'){
   if(!at)return style==='print'||style==='printList'?'記録日不明':'日時の記録なし';
   const d=new Date(at+9*3600000),pad=n=>String(n).padStart(2,'0');
   const year=d.getUTCFullYear(),month=d.getUTCMonth()+1,day=d.getUTCDate();
   const time=pad(d.getUTCHours())+':'+pad(d.getUTCMinutes());
   switch(style){
     case 'atlas':return year+'.'+pad(month)+'.'+pad(day)+'　'+time;
     case 'legend':return year+'/'+pad(month)+'/'+pad(day)+' '+time;
     case 'gallery':return month+'月'+day+'日';
     case 'print':
     case 'printList':return year+'年'+pad(month)+'月'+pad(day)+'日'+(style==='printList'?' '+time:'');
     default:return month+'/'+day+' '+time;
   }
 },
 photo(item){
   // Older albums kept the fishing weather inside the camera snapshot.
   const cfg=Number.isInteger(item.season)?item:item.composition?.climate;
   if(cfg)return this.describe({season:cfg.season,time:item.time,weather:cfg.weather??(item.season===3?3:item.rain?2:0)});
   return this.times[item.time]+'　·　'+(item.rain?'小雨':'晴れ');
 },
 describe({season,time,weather,bait}){
   return [this.seasons[season],this.times[time],this.weather[weather],this.baits[bait]].filter(Boolean).join('・');
 }
});
window.lakeSpecies=(()=>{
 const entries=[
   ["葦の入江","睡蓮タナゴ",0,"#f372b1","#ffe5a1",13,23,12,"睡蓮の陰で群れる。桃色の体には花びらに似た斑点が浮かぶ。"],
   ["葦の入江","若葉ゴイ",4,"#80c544","#f7d35a",36,54,24,"葦の根元から静かに姿を見せる。大きな緑の鱗が木漏れ日を返す。"],
   ["灯りの浅瀬","灯火メダカ",2,"#ff9a3c","#fff2ab",10,17,10,"桟橋の明かりに集まる。泳ぐたび、尾の先に小さな灯が揺れる。"],
   ["灯りの浅瀬","夕焼けブナ",0,"#da5141","#ffca5c",27,41,19,"朱色の背と黄金色の腹を持つ。釣り小屋の桟橋の近くをゆったり巡る。"],
   ["白砂の浜","玻璃キス",2,"#8ee6fa","#fff5e4",17,26,15,"砂紋に沿って列を作る。光に透けたような薄青い背が目印。"],
   ["白砂の浜","珊瑚ダイ",0,"#f96174","#fff1ba",32,52,24,"白い砂地でひときわ鮮やかな紅色の魚。扇のような背びれを広げる。"],
   ["沈み木の淵","木霊ヤマメ",1,"#63c584","#ffe393",19,31,18,"倒木の下に潜む。木の葉のような縦斑が揺れる枝影に溶け込む。"],
   ["沈み木の淵","苔岩ナマズ",3,"#617768","#e1bc72",44,63,27,"平たい頭と長いひげが特徴。苔むした岩をなぞるように泳ぐ。"],
   ["島間の瀬","早瀬ハヤ",2,"#4ab5cc","#ff9c3e",16,27,16,"橙のひれを翻し、岩と岩の間で流れに向かって泳ぐ。"],
   ["島間の瀬","錦ヤマメ",1,"#e87043","#fffac0",31,48,23,"銀色の筋と赤い帯が交互にきらめく。白波のすぐそばに現れる。"],
   ["青の深み","蒼星ワカサギ",2,"#4989f9","#6ffffb",14,24,16,"深い湖の上層を群れで進む。水色の細い光が連なって見える。"],
   ["青の深み","瑠璃サクラマス",1,"#3452da","#ff84ab",41,62,27,"瑠璃色の背から桜色の帯がのぞく。雪山を映す沖の水を好む。"],
   ["滝下の瀬","虹ひれアユ",2,"#f6ca42","#6cffe8",20,33,18,"滝煙の下でひれを虹色に輝かせる。群れの向きが一斉に変わる。"],
   ["滝下の瀬","白銀イワナ",3,"#9bb9db","#fffcec",39,59,26,"白い斑点をまとった大きなイワナ。滝壺の流れの境目を好む。"],
   ["大渦","渦紋サバ",1,"#3262aa","#70fad4",22,36,20,"水流に乗って弧を描く。背中には渦を思わせる波模様が並ぶ。"],
   ["大渦","金環チョウザメ",3,"#175a78","#ffcd59",48,68,31,"金色の硬い鱗が列をなす。大渦を巡る巨体と同じ仲間の若魚。"],
   ["竜の淵","月影ウグイ",1,"#996beb","#a2fcff",21,34,20,"水没した石柱の周りに集う。月光を吸ったような青白い線を持つ。"],
   ["竜の淵","竜鱗ゴイ",4,"#4049a6","#edbb54",46,66,30,"古代文字のような金の模様が鱗に走る。深い藍色の尾をゆっくり振る。"]
 ];
 const list=[
   ['花びらブナ',12,24,'#f2908c','#fff0ca'],['翡翠マス',23,39,'#4dc5b0','#feb7ac'],
   ['月白アユ',14,28,'#8bc6ea','#fff6b8'],['星読みイワナ',27,46,'#6398de','#e2fcff'],
   ['黄金ニシキ',35,60,'#eca530','#fff7a4']
 ].map(([name,lo,hi,color,accent],id)=>Object.freeze({id,name,lo,hi,color,accent,body:id,school:id===0||id===2,habitat:'湖全域'}));
 list.push(null);
 for(const [habitat,name,body,color,accent,lo,hi,exp,note] of entries){
   const id=list.length;
   list.push(Object.freeze({id,habitat,name,body,color,accent,lo,hi,exp,note,school:id%2===0}));
 }
 const visitors=[
   ["花霞タナゴ",0,"#f680b2","#cbffe2",21,30,"花びらに似た長いひれを広げ、春の入江を列になって渡る。",0,0,0,1,true],
   ["星灯ニシキ",4,"#2f3b91","#ffce53",52,78,"金の星を散らした夜色の鯉。桟橋の灯りの下へ静かに浮かんでくる。",1,3,0,4,false],
   ["真珠ダイ",0,"#76eadf","#ffc19b",40,63,"朝日が届く白砂の上で、真珠色の鱗が薔薇色にきらめく。",1,0,0,2,false],
   ["霧隠れナマズ",3,"#534084","#75ffcd",57,82,"霧に沈む倒木のそばで、薄緑に光るひげを揺らす。",2,0,1,4,false],
   ["紅葉ヤマメ",1,"#e14518","#ffdc63",28,43,"金に縁取られた朱の帯が、夕日に染まる瀬を一斉に駆け上がる。",2,2,0,2,true],
   ["氷晶サクラマス",1,"#2856b4","#e5ffff",54,74,"雪の降る沖で、氷の結晶のような斑紋が銀色の光を返す。",3,1,3,3,false],
   ["天虹アユ",2,"#3adcd7","#ffcbfb",24,36,"滝煙をくぐるたびに尾びれの色が移ろう。晴れた昼の虹を追って泳ぐ。",0,1,0,1,true],
   ["雷紋チョウザメ",3,"#25246d","#ffcf4c",72,96,"雨音に誘われて渦を巡る。金の稲妻に似た硬い鱗を持つ。",1,2,2,3,false],
   ["暁竜ゴイ",4,"#c63221","#ffca53",55,79,"冬の朝、霧の中で紅と金の鱗が一瞬だけ遺跡を照らす。",3,0,1,4,false]
 ];
 visitors.forEach(([name,body,color,accent,lo,hi,note,season,time,weather,bait,school],i)=>{
   const habitat=entries[2*i][0],id=list.length,exp=school?32:40;
   const guide=lakeCycle.describe({season,time,weather,bait});
   list.push(Object.freeze({id,habitat,name,body,color,accent,lo,hi,exp,note,rare:true,school,season,time,weather,bait,guide}));
 });
 return Object.freeze(list);
})();
