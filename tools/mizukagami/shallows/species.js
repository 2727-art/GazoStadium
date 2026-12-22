'use strict';
// IDs 0–4 belong to the original fish and ID 5 is reserved for Leviathan.
// Each habitat has one resident school and one larger solitary species.
window.lakeCycle=Object.freeze({
 seasons:['春','夏','秋','冬'],times:['朝','昼','夕暮れ','夜'],weather:['晴れ','霧','小雨','雪','曇り'],
 baits:['練り餌','花練り','川エビ','銀の小魚','夜光虫'],
 specialBaits:Object.freeze({giant:'巨魚の餌',rare:'幻魚の餌',gold:'黄金の餌',dragon:'海竜の餌'}),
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
 describe({season,time,weather,bait,specialBait}){
   const lure=this.specialBaits[specialBait]??this.baits[bait];
   return [this.seasons[season],this.times[time],this.weather[weather],lure].filter(Boolean).join('・');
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
 // Stable IDs 33–54 mirror quest-lake-species. The town journal also loads
 // this file on its own, without the fishing calendar.
 const migrants=[
   ["スズキ",2,1,27,72,1,21,false,"#578d89","#d4ece6","小屋の灯りに集まる小魚を追い、桟橋の下から現れる。"],
   ["マダイ",3,2,22,85,0,23,false,"#dc707b","#ffdba8","白砂を掘り、砂の中の小さなエビを探す。"],
   ["ブリ",4,4,53,120,1,26,false,"#28647e","#f5cc49","島と島の間を走る潮に沿って、金の線がひらめく。"],
   ["ニシキゴイ",5,0,28,82,4,25,false,"#ee6a32","#fff6db","睡蓮の合間にのぞく朱と白のまだら模様が目印。"],
   ["カジキ",6,5,110,320,2,28,false,"#195190","#9edcff","青い沖で長い吻を突き上げ、波を切る。"],
   ["オイカワ",7,1,7.5,19.5,2,12,true,"#75cad1","#ed8574","浅瀬を群れで横切る。光の加減で頬が赤く見える。"],
   ["アユ",10,6,10,32,2,15,true,"#759361","#ffd640","滝壺から流れ出す水に逆らい、岩についた藻を食む。"],
   ["カジカ",15,4,6.5,23.5,3,14,true,"#936443","#dabb81","岩陰から岩陰へ短い距離を移る、砂色の小さな魚。"],
   ["イワナ",20,6,18,63,3,22,false,"#435458","#ffc885","水煙の向こうで、背中に散った淡い斑点が光る。"],
   ["紅龍アロワナ",25,0,38,94,4,26,false,"#be3c2e","#f9ad4f","葦の先に止まった虫を、水面から跳び上がって狙う。"],
   ["サクラマス",30,6,32,89.5,1,26,false,"#7b98ae","#f5b2c1","滝下で身を翻すたび、銀色の腹に桜色が差す。"],
   ["オオウナギ",40,3,65,190,3,28,false,"#414651","#c8c489","沈んだ幹に沿って長い体をくねらせる。"],
   ["黄金ドラド",45,2,45,135,1,27,false,"#ecab21","#fa5428","浅瀬へ獲物を追い込む、力強い黄金の追い手。"],
   ["イトウ",50,3,70,180,1,28,false,"#916f63","#c65f47","流木の下の冷たい水から、赤い尾をひと振りして飛び出す。"],
   ["ピラルク",55,0,130,345,4,30,false,"#237665","#e86748","息継ぎで水面に顔を出し、睡蓮の葉を大きく揺らす。"],
   ["チョウザメ",60,7,125,330,3,30,false,"#345467","#b5c9c7","渦の底を背中の硬い突起が列になって通り過ぎる。"],
   ["巨大ナマズ",70,3,100,300,3,31,false,"#504c57","#dead65","暗い淵で、長いひげが倒木の向こうまで伸びる。"],
   ["雷鳴のトビウオ",75,4,48,165,2,28,false,"#4367ca","#f8ed74","波頭から胸びれを広げ、岩島の間を滑空する。"],
   ["クロマグロ",80,5,135,318,1,30,false,"#102e56","#c4dff0","深い青に溶ける背と、光を跳ね返す銀の腹を持つ。"],
   ["月影のエイ",85,8,160,415,0,31,false,"#47397d","#a9e1ff","沈んだ石柱を縫うように、幅広いひれで羽ばたく。"],
   ["リュウグウノツカイ",90,7,350,735,3,31,false,"#aac8da","#ff5363","渦の縁を赤い背びれが絹の帯のように巡る。"],
   ["星冠のヌシ",99,8,560,940,4,32,false,"#242761","#f7ca61","竜の淵の古い石門をくぐると、冠のような金色のひれが浮かぶ。"],
 ];
 for(const [name,level,region,lo,hi,body,exp,school,color,accent,note] of migrants){
   const habitat=entries[region*2][0],id=list.length;
   list.push(Object.freeze({id,name,level,region,habitat,lo,hi,body,exp,school,color,accent,note,migrant:true}));
 }
 return Object.freeze(list);
})();
