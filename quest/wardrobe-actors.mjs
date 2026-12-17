// 48 × 52 logical pixels. The original 36 × 40 rig lives at (6, 8).
// Mirror the profile as a whole, then change which hand is closest to the viewer.
import {WardrobePalette} from './wardrobe-palette.mjs?v=wardrobe-v1';
export const WardrobeActor=(() => {

  const hairBoy = ['#311f2b','#552b2b','#8e4530','#c16a3a','#ffb762','#ed9450','#ffdb92'];
  const hairGirl = ['#352034','#612f40','#a64d42','#df7950','#ffbd79','#f89c67','#ffe2a3'];
  const skin = ['#472536','#a64d3d','#de8260','#ffb17b','#ffdb9e','#fff0cb','#fd8a7c'];
  const blueEyes = ['#211c33','#352b45','#166179','#4de0cd','#fff9d9','#f9be53','#fff'];
  const brownEyes = ['#2b1d33','#4f2537','#a44737','#ffb74c','#fff3cd','#ffdb71','#fff'];
  const ribbon = ['#193344','#1a5961','#138980','#48cab2','#dbffe6','#ffc957','#eb6e46'];
  const leather = ['#34232c','#623532','#974c32','#c77c44','#ffd874','#eba048','#3ce7d0'];
  const feather = ['#6a393d','#b06842','#eda451','#ffe39a','#fffde3','#fff1c2','#86eeef'];
  const flame = ['#631432','#b92128','#ea4127','#ff932e','#fff5a0','#ffcf39','#fffad9'];
  const white = '#fffbe3';
  const shape = {
    holy:  ['..4..','..5..','45554','.353.','..4..'],
    dragon:['5...5','25.52','.252.','..6..','..5..'],
    frost: ['5.4.5','.353.','45654','.353.','5.4.5'],
    flame: ['...5.','.53..','53.35','53635','.555.'],
    moon:  ['.555.','54...','53..6','53...','.555.'],
    leaf:  ['..555','.5535','5353.','553..','5....'],
    star:  ['..4..','.353.','45654','.353.','5...5'],
    beast: ['..5..','5...5','..4..','.565.','55555'],
    fudo:  ['.555.','56565','25.52','52525','.555.'],
    phoenix:['5.4.5','25552','.565.','.353.','..4..']
  };

  function draw(ctx, look, images = {}) {
    const palette = WardrobePalette;
    const {body, arms, legs, weapon, shield, effects} = look;
    const head = look.hideHead ? '' : look.head;
    const girl = look.avatar === 'heroine';
    const right = look.facing === 'right';
    const side = right || look.facing === 'left';
    const back = look.facing === 'up';
    const grade = look.grade || 0;
    const frame = look.frame || 0;
    const stride = [0,-1,1][frame];
    const bob = frame ? -1 : 0;
    const t = look.t || 0;
    const hair = girl ? hairGirl : hairBoy;
    const eyes = girl ? brownEyes : blueEyes;
    const gear = id => palette[id] || leather;
    const trim = gear(body || head || arms || 'holy');
    const blink = effects && t > .15 && (t + (girl ? .7 : 0)) % 4.8 > 4.66;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    if (right) { ctx.translate(48,0); ctx.scale(-1,1); }

    function box(x,y,w,h,c) {
      ctx.fillStyle = c;
      ctx.fillRect(x,y,w,h);
    }
    const dot = (x,y,c) => box(x,y,1,1,c);
    function line(x,y,X,Y,c) {
      const dx=Math.abs(X-x), dy=-Math.abs(Y-y);
      const sx=x<X?1:-1, sy=y<Y?1:-1;
      let err=dx+dy;
      for (;;) {
        dot(x,y,c);
        if (x===X && y===Y) break;
        const e=2*err;
        if(e>=dy){err+=dy;x+=sx;}
        if(e<=dx){err+=dx;y+=sy;}
      }
    }
    // Scan at pixel centers so pointed edges stay crisp even at fractional zoom.
    function poly(c,...points) {
      let low=52,high=0;
      for(let i=1;i<points.length;i+=2){
        low=Math.min(low,points[i]); high=Math.max(high,points[i]);
      }
      for(let y=low;y<high;y++){
        const cuts=[];
        for(let i=0,j=points.length-2;i<points.length;j=i,i+=2){
          const a=points[i+1], b=points[j+1];
          if((a<=y)!==(b<=y))
            cuts.push(Math.round(points[i]+(y+.5-a)*(points[j]-points[i])/(b-a)));
        }
        cuts.sort((a,b)=>a-b);
        for(let i=0;i+1<cuts.length;i+=2)box(cuts[i],y,cuts[i+1]-cuts[i],1,c);
      }
    }
    function stamp(x,y,rows,p) {
      rows.forEach((s,j)=>{
        for(let i=0;i<s.length;) {
          const a=i, k=s[i++];
          while(s[i]===k)i++;
          if(k!=='.')box(x+a,y+j,i-a,1,p[k]);
        }
      });
    }
    function at(x,y,mirror,paint) {
      ctx.save();
      ctx.translate(x,y);
      if(mirror)ctx.scale(-1,1);
      paint();
      ctx.restore();
    }
    function pair(paint) {
      paint(0);
      at(48,0,true,()=>paint(1));
    }
    function gem(x,y,p) {
      stamp(x-2,y-2,['..0..','.050.','05450','05650','.060.','..0..'],p);
    }
    function glint(x,y,c) {
      box(x,y-2,1,5,c);box(x-1,y,3,1,c);dot(x,y,white);
    }
    function swirl(id,x,y,count,range,rise) {
      if(!effects)return;
      const p=gear(id);
      for(let i=0;i<count;i++){
        const u=(i*.618+t*.75)%1;
        const X=x+Math.round((i%2?-1:1)*(range+(2+i%3)*Math.sin(u*5+i)));
        const Y=y-Math.floor(u*rise);
        ctx.save();
        ctx.globalAlpha*=Math.min(1,(1-u)*4,u*5);
        if(i%4===0)glint(X,Y,p[5]);
        else box(X,Y,1,1+i%2,i%2?p[6]:p[3]);
        ctx.restore();
      }
    }
    function base(start,end,originalHead=false) {
      const sheet=grade && images.grades ? images.grades : images.traveler;
      if(!sheet || sheet.complete===false)return;
      const row=(side?1:back?3:0)+(girl?4:0)+(grade&&images.grades?(grade-1)*8:0);
      // Existing sheets already contain the vertical stride movement.
      ctx.drawImage(sheet,frame*36,row*40+start,36,end-start,6,8+start-(originalHead?bob:0),36,end-start);
    }

    function eye(x,y) {
      if(blink) {
        box(x,y+2,3,1,eyes[0]);dot(x-1,y+1,eyes[0]);return;
      }
      stamp(x,y,['.00.','0401','0121','0234','.30.'],eyes);
      if(girl)box(x-1,y,2,1,eyes[0]);
    }
    function face() {
      if(side) {
        poly(skin[0],13,16,28,16,28,27,23,30,17,30,13,27,12,23);
        poly(skin[2],14,17,27,17,26,27,22,29,17,29,13,26,13,22);
        poly(skin[4],14,19,23,20,22,25,20,28,16,28,13,25,13,22);
        eye(15,20);
        box(18,25,3,1,skin[6]);dot(19,25,skin[3]);dot(14,26,skin[1]);
        stamp(23,21,['.110','1430','1320','.21.'],skin);
        if(girl)dot(25,25,trim[5]);
        return;
      }
      poly(skin[0],13,16,35,16,34,25,31,28,28,30,20,30,17,28,14,25);
      poly(skin[2],14,16,34,16,33,25,29,28,27,29,21,29,18,28,15,25);
      poly(skin[3],15,17,33,17,32,25,28,28,20,28,16,25);
      poly(skin[4],16,18,30,18,32,22,31,25,28,28,20,28,17,25);
      pair(()=>{
        stamp(12,21,['.11.','1431','1321','.21.'],skin);
        eye(17,20);
        box(16,25,4,1,skin[6]);dot(17,25,skin[3]);dot(19,25,skin[3]);
        if(girl)dot(14,25,trim[5]);
      });
      box(23,26,2,1,skin[1]);dot(25,25,skin[2]);
      dot(23,24,skin[5]);
    }
    function braid() {
      if(!girl)return;
      const x=side?32:back?35:7;
      const p=body || head ? trim : ribbon;
      at(x,13,false,()=>{
        stamp(0,0,['..0000.','.013310','0012320','012210.','012210.','.013210','..02210','..01210','.012210','0123210','012210.','.012210','.0123210','..012210','..01210'],hair);
        stamp(-1,0,['.00...00','03400030','03245210','.023320.','.010010.'],p);
        at(stride,15,false,()=>{
          stamp(1,-2,['.00000.','0135320','.02210.'],p);
          stamp(1,1,['.0120.','013210','012210','02110.','010...'],hair);
        });
      });
    }
    function hairBase() {
      const p=hair;
      poly(p[0],12,24,11,16,13,12,17,9,22,8,29,8,34,11,37,16,36,23,32,27,19,27);
      poly(p[1],13,23,12,16,14,12,20,9,29,9,34,12,36,17,35,23,31,26,20,26);
      poly(p[2],12,19,13,14,18,10,25,9,31,10,34,13,35,18,32,21,28,19,24,22,18,19);
      poly(p[3],13,17,15,12,21,10,27,10,22,12,23,13,19,14,20,15);
      if(!girl)stamp(16,6,['00000.....','013320000.','.012332210','..01222220'],p);
      stamp(15,11,['...33.3.','..44.33.','.43.33.5','..3.....'],p);
      if(!side)stamp(28,12,['.33..','..53.','...33'],p);
      if(back){
        poly(p[0],13,18,35,18,34,27,31,26,29,29,27,27,23,29,20,27,18,28,16,25,14,26);
        poly(p[1],13,17,35,17,33,25,30,24,29,27,26,25,23,28,20,25,18,26,17,23,15,24);
        poly(p[2],13,15,35,14,33,22,31,18,30,22,27,24,28,20,23,24,24,20,20,22,17,20,15,22);
        line(16,16,19,15,p[3]);box(20,15,3,1,p[3]);dot(25,15,p[3]);box(28,16,3,1,p[3]);
      }
    }
    function fringe() {
      const p=hair;
      if(side){
        poly(p[0],12,14,31,13,25,21,23,21,21,25,19,22,19,19,17,20,17,18,12,21,13,18,10,19);
        poly(p[2],12,14,31,13,25,19,23,19,21,23,20,17,18,18,18,16,14,19,15,16,12,17);
        poly(p[3],12,15,23,13,20,15,19,14,16,17,17,15,13,17);
        return;
      }
      if(girl){
        poly(p[0],12,16,16,13,33,13,36,18,34,26,31,23,31,20,27,18,29,20,24,19,21,17,19,19,17,19,16,24,14,27);
        poly(p[2],12,15,16,13,32,13,35,18,34,24,32,22,32,19,27,17,24,15,26,18,22,16,18,18,16,18,15,23);
        poly(p[3],14,16,21,13,19,16,17,16,15,20);
        line(27,15,31,17,p[3]);dot(15,17,p[4]);box(17,15,2,1,p[4]);
      } else {
        poly(p[0],11,16,29,12,35,14,37,21,34,19,34,24,31,21,30,18,27,19,25,17,23,21,21,19,21,17,17,20,17,18,14,23,13,20,11,21);
        poly(p[2],11,15,28,12,34,14,35,19,33,17,33,21,31,17,28,18,25,15,23,19,22,16,19,18,20,15,15,20,15,18,13,19);
        line(15,16,20,14,p[3]);line(25,14,28,16,p[3]);box(15,16,2,1,p[4]);
      }
    }

    // A separate silhouette for each helm. The forehead and gem move towards
    // the nose in profile, while the far earpiece disappears behind the head.
    function headdress() {
      const p=gear(head), center=side?16:24;
      const crown=head==='king' || head==='holy';
      const hood=head==='moon';
      const cap=head==='leaf' || head==='star';
      const beast=head==='beast';
      const ice=head==='frost';
      const single=paint=>side ? at(44,0,true,paint) : pair(paint);
      if(!crown){
        poly(p[0],10,17,11,12,16,8,22,6,29,7,35,10,38,15,37,20,32,18,25,16,19,16,13,19);
        poly(p[1],11,17,12,12,17,8,24,7,30,8,35,11,37,15,36,19,31,17,23,15,16,16);
        poly(p[2],11,16,13,12,18,8,25,7,31,9,34,12,34,16,23,14,15,15);
        poly(p[3],13,14,16,10,22,8,26,8,21,10,20,12,17,12,17,14);
        line(15,12,19,9,p[4]);box(20,9,2,1,p[4]);
        if(head==='dragon' || head==='rage') {
          line(center,7,center,12,p[3]);
          line(center+1,7,center+1,11,p[0]);
          box(center-1,9,2,1,p[4]);
        }
      }
      if(hood || cap) {
        if(head==='star'){
          poly(p[0],12,14,18,7,26,2,34,2,40,7,40,12,35,9,31,9,35,15);
          poly(p[1],14,14,19,7,27,3,34,3,39,8,39,10,35,8,29,8,34,15);
          poly(p[2],14,13,20,7,27,3,34,3,29,4,25,7,27,10,30,13);
          line(18,10,25,5,p[3]);box(22,7,2,1,p[4]);
          stamp(25,6,shape.star,p);glint(39,11,p[5]);dot(32,5,p[5]);dot(20,10,p[5]);
        } else if(hood) {
          poly(p[0],12,13,17,8,25,4,31,4,36,8,38,14,38,23,41,30,33,29,31,23,33,16,26,13,16,16);
          poly(p[1],13,13,18,8,26,5,31,5,35,8,37,14,37,24,39,29,34,28,32,23,34,15,26,12,16,15);
          poly(p[2],12,15,18,9,26,5,31,5,26,7,36,12,37,21,34,15,25,12,16,15);
          line(15,13,24,7,p[3]);box(20,9,3,1,p[4]);
        } else {
          poly(p[0],12,13,17,8,29,5,36,7,34,10,36,14);
          poly(p[2],13,13,18,8,29,6,35,7,32,9,35,14);
          line(16,10,27,7,p[3]);line(18,9,22,8,p[4]);
        }
        if(cap){
          poly(p[0],5,17,11,13,20,12,32,12,43,16,42,19,37,20,29,17,16,17,9,20,5,19);
          poly(p[1],6,17,12,14,31,13,42,16,41,18,36,19,29,16,16,16,9,19,6,18);
          poly(p[2],6,17,13,14,31,13,40,16,32,15,13,16,8,18);
          line(7,17,16,14,p[5]);box(15,14,16,1,p[5]);line(30,14,41,17,p[5]);
          if(head==='leaf')at(48,0,true,()=>{
            stamp(5,2,['..000......','..03400....','..034430...','...034430..','...0034330.','....0334330','.....032430','.......0340','........030','.........00'],feather);
            gem(15,14,p);
          });
          if(head==='star')gem(center,14,p);
          return;
        }
      }
      if(back && !crown){
        poly(p[0],10,16,38,16,36,25,31,27,24,26,17,27,12,25);
        poly(p[1],11,16,37,16,35,24,30,26,24,25,17,26,13,24);
        poly(p[2],11,15,35,15,33,22,24,24,15,21,12,22);
        line(14,22,23,25,p[5]);line(24,25,33,22,p[5]);
      }
      if(!crown && !back){
        single(()=>{
          stamp(9,15,['..00000','..03210','.032510','.032510','.023510','.023510','.023510','.012310','..02310','..02310','...0210','....00.'],p);
        });
      }
      if(head==='dragon' || head==='rage') {
        single(()=>{
          const q=head==='dragon'?p:feather;
          if(head==='dragon'){
            stamp(3,2,['00...........','010..........','0210.........','03210........','032210.......','0132210......','.032221000...','.0133222210..','..0133332210.','...0122222210','....011111110','......000000.'],q);
            line(6,9,8,8,p[5]);line(9,11,11,9,p[5]);
          }else {
            stamp(4,5,['...0000......','..032210.....','.044300......','04320........','03210........','032100000....','0132211330...','.0133322220..','..011111110..','....000000...'],q);
          }
          stamp(8,13,['000000..','.011220.','..015520','...02560','..015520','.011210.','00000...'],p);
        });
      }
      if(head==='holy'){
        single(()=>{
          stamp(4,3,['00...........','0400.........','044400.......','0344440......','03444440.....','.03444340....','..03344340...','00023443340..','044403443340.','.04443343220.','..0344433220.','....03333210.','...003332210.','..044433210..','...03432210..','....012110...','......000....'],feather);
          gem(14,17,p);
        });
      }
      if(beast){
        single(()=>{
          stamp(8,2,['.00..........','.0400........','.043400......','.0436340.....','.04366340....','.043666340...','.0436666340..','.0436632230..','..032223220..','...03333210..','....001110...'],p);
          stamp(8,14,['...00000','..043310','.0433210','04333210','.043210.','0433320.','.043320.','..03210.','...020..','....0...'],p);
          gem(13,22,p);
        });
      }
      if(ice || head==='king' || head==='flame') {
        const q=head==='flame'?flame:p;
        const spike=(x,y,w,h)=>{
          poly(q[0],x-w,y+h,x-w+1,y+4,x,y,x+w,y+5,x+w,y+h);
          poly(q[2],x-w+1,y+h,x-w+2,y+4,x,y+2,x+w-1,y+5,x+w-1,y+h);
          poly(q[3],x-w+1,y+h-1,x,y+2,x,y+h-4);
          line(x,y+3,x-w+1,y+h-3,q[4]);
        };
        if(head==='flame'){
          stamp(center-7,1,['........00.....','.......030.....','......0320.....','.....03220.....','..0..032210..0.','..300325210.030','..0323542210320','.03235445223210','032354445323210','02354444533210.','0123544553210..','.01223322110...','...000000......'],q);
        }else{
          pair(()=>{spike(13,6,3,10);spike(18,ice?3:7,3,8);});
          spike(side?16:24,2,4,12);
        }
      }
      if(hood){
        if(!back){
          line(11,17,center,12,p[5]);line(center,12,34,17,p[5]);
          line(11,18,center,13,p[3]);line(center,13,34,18,p[3]);
          stamp(center-2,10,shape.moon,p);
        }else stamp(21,17,shape.moon,p);
        return;
      }
      poly(p[0],11,14,center,11,36,14,36,18,center+5,16,center,19,center-4,16,11,18);
      line(12,15,center,12,p[5]);line(center,12,35,15,p[5]);
      line(12,16,center,13,p[3]);line(center,13,35,16,p[2]);
      if(!back)gem(center,14,p);
      if(head==='king') {
        pair(()=>{dot(17,13,p[6]);dot(13,14,p[6]);});
      }
    }

    function drawHead() {
      hairBase();
      if(!back){face();fringe();}
      if(head)headdress();
      else if(grade && !look.hideHead && images.grades) {
        // Preserve the rank's original headgear without obscuring the larger eyes.
        at(0,-4,false,()=>base(0,14,true));
      }
      else if(girl && !back){
        const x=side?29:13;
        stamp(x-2,14,['.00.00.','0340320','0236520','.01110.','010.020'],ribbon);
      }
    }

    function wings() {
      const span=effects?Math.round(Math.sin(t*3)*2):0;
      const p=gear('phoenix');
      const wing=()=>{
        for(let i=4;i>=0;i--){
          const x=1+i*2, y=14+span+i*6;
          poly(p[0],x,y-2,x+6,y+4,19,28,20,36,15,37,x+2,y+9);
          poly(p[1],x+1,y,x+6,y+5,18,29,18,36,15,36,x+3,y+9);
          poly(p[2],x+1,y,x+4,y+4,18,30,16,35,x+4,y+9);
          line(x+1,y+1,15,31,p[3]);line(x+3,y+5,16,33,p[5]);
          line(x+4,y+6,15,32,p[4]);
        }
        for(let i=0;i<3;i++){
          stamp(7+i*2,21+i*4,['4.....','543...','35433.','.35432','..3552','....32'],p);
        }
      };
      if(side)at(48,0,true,wing);else pair(wing);
      swirl('phoenix',23,42,10,18,26);
    }
    function mantle() {
      const p=gear(body), hem=['moon','star','phoenix'].includes(body)?44:body==='leaf'?37:41;
      if(side){
        poly(p[0],22,26,31,25,35,32,39+stride,hem-1,30,hem-2,26,hem,23,34);
        poly(p[1],24,28,30,26,34,32,37+stride,hem-2,30,hem-3,27,hem-1);
        poly(p[2],27,28,31,29,36+stride,hem-3,31,hem-5);
        line(30,hem-4,36+stride,hem-3,p[5]);line(32,31,35+stride,hem-4,p[3]);
        return;
      }
      poly(p[0],16,27,32,27,37+stride,hem-1,31,hem-3,24,hem,17,hem-3,11+stride,hem-1);
      poly(p[1],17,28,31,28,35+stride,hem-2,30,hem-4,24,hem-1,17,hem-4,13+stride,hem-2);
      pair(()=>{
        poly(p[2],18,29,22,32,20,hem-4,17,hem-5,14,hem-3);
        line(19,29,16,hem-5,p[3]);line(13,hem-3,17,hem-5,p[5]);
        line(17,hem-5,23,hem-2,p[5]);
      });
      if(back){
        poly(p[2],21,28,28,28,29,hem-5,24,hem-2,19,hem-5);
        stamp(22,30,shape[body],p);
        dot(24,36,p[6]);
      }
    }
    function leg(x,dy,flip) {
      const p=gear(legs);
      at(x,37+dy,flip,()=>{
        stamp(0,0,['.000000.','.012210.','.023320.','.055550.','.023310.','.012310.','0133210.','0433320.','.000000.'],p);
        if(side)box(-1,7,4,1,p[3]);
        if(legs==='ghost' || legs==='moon'){
          box(1,6,5,2,p[1]);line(0,6,5,7,p[5]);dot(2,7,p[0]);
        }else if(legs==='wind' || legs==='holy'){
          stamp(-2,-1,['00..','040.','0340','0010','0430','.030'],legs==='holy'?feather:p);
        }else if(legs==='beast')stamp(0,0,['.040440.','04444440','.040440.'],p);
        else if(legs==='dragon' || legs==='flame'){
          stamp(-1,0,['00..','050.','.020','..00'],p);
        }
        dot(4,3,p[6]);dot(2,2,p[4]);
      });
    }
    function footsteps() {
      if(!effects || !['ghost','wind'].includes(legs))return;
      const p=gear(legs);
      for(let i=0;i<4;i++){
        const u=(t*1.4+i/4)%1;
        const x=side?24+Math.floor(u*16):20+8*(i%2);
        const y=side?45+i%2:(back?46:43)+Math.round(u*(back?4:-4));
        ctx.save();
        ctx.globalAlpha*=.7*(1-u);
        stamp(x-2,y,['.333.','36663','.333.'],p);
        ctx.restore();
      }
      swirl(legs,24,47,8,9,8);
    }
    function cuirass() {
      const p=gear(body);
      if(back && !side){mantle();return;}
      if(side) {
        stamp(16,27,[
          '..0000000000..','.055333332110.','0455422222110.','0323322222110.',
          '0353322222110.','0125522221110.','0123255521110.','0111111111110.',
          '0555255555550.','0123322222110.','0233312222110.','0555101555510.',
          '.0000.000000..'
        ],p);
        return;
      }
      stamp(15,27,[
        '..00000000000000..','.0344333333333320.','044355333333553220',
        '033335553355522210','032332255552222110','.0323322222222210.',
        '..01335522552210..','..01111111111110..','..05555566555550..',
        '.0122331551222210.','.0323351221522210.','033335122221522210',
        '055551255552155550','.0000000000000000.'
      ],p);
      if(body==='star'||body==='moon'){
        stamp(19,35,['0111551110','0132552210','0132552210','0132552210','0125665210','0152332510','0555555550','.00000000.'],p);
      }
      if(body==='beast')stamp(15,28,['.444.44444444.444.','444444444444444444','.3443444444443443.','..3..34444443..3..'],p);
      if(body==='leaf')for(let i=0;i<9;i++)box(18+i,28+i,3,1,i===4?p[5]:leather[2]);
      gem(23,31,p);
    }
    function arm(x,y,flip) {
      const p=gear(arms);
      at(x,y,flip,()=>{
        stamp(0,0,[
          '...00000.','..0433320','.04333210','033322210','055555510',
          '.0122210.','.0133210.','.0555510.','.0233210.','.0433210.',
          '..02210..','...000...'
        ],p);
        dot(3,5,p[6]);dot(5,8,p[4]);
        if(arms==='beast'){
          stamp(0,6,['.000000.','04646460','04444440','04466440','04666640','.044440.','..0000..'],p);
        }else if(arms==='asura'||arms==='dragon'){
          stamp(-1,0,['00....','050...','025000','012555','.01122'],p);
          for(let i=0;i<3;i++)line(1+2*i,10,2+2*i,12,p[5]);
        }else if(arms==='frost'||arms==='holy'){
          stamp(0,0,['4....','343..','13443','.1233'],p);
        }else if(arms==='gold')gem(4,3,p);
      });
    }

    // Profile blades lean forward. Front and rear blades mirror with the hand.
    function sword(x,y,flip,short=false) {
      const p=gear(weapon);
      const wide=['blood','dragon','flame'].includes(weapon);
      const length=short?11:weapon==='leaf'?10:weapon==='twin'?14:wide?19:17;
      const reach=short?10:side?13:wide?9:10;
      const offset=i=>Math.round(-i*reach/length+(weapon==='moon'?3*Math.sin(i/length*3.14):0));
      at(x,y,flip,()=>{
        line(-1,-2,3,5,p[0]);line(0,-2,4,5,p[0]);line(0,-1,3,5,p[5]);
        stamp(2,4,['.00.','0560','010.'],p);
        for(let i=length;i>=0;i--) {
          const xx=offset(i), yy=-i;
          const breadth=wide?3:short||weapon==='frost'?1:2;
          const edge=Math.min(breadth,length-i);
          box(xx-edge,yy,edge*2+1,1,p[0]);
          if(!edge)continue;
          if(edge>1)box(xx-edge+1,yy,2*edge-1,1,p[2]);
          dot(xx-edge+1,yy,i%6===0?p[3]:p[4]);
          if(edge>1)dot(xx+edge-1,yy,p[1]);
          if(wide && i%4<2)dot(xx,yy,p[6]);
          if(weapon==='blood' && i%5===0)box(xx-edge-1,yy,2,1,p[2]);
          if(weapon==='dragon' && i%4===0)dot(xx+edge+1,yy,p[5]);
        }
        if(weapon==='star')stamp(-9,-13,shape.star,p);
        if(weapon==='flame')line(-7,-13,-3,-5,p[5]);
        stamp(-5,-4,['.......00..','......0540.','....00520..','..005210...','.054510....','052100.....','00.........'],p);
        gem(0,0,p);
        if(effects && weapon==='blood'){
          for(let k=0;k<6;k++) {
            const u=(t*1.2+k*.37)%1, xx=-9+k%4*2;
            const yy=Math.floor(12*u)-10+Math.floor(k/2)*3;
            box(xx,yy,1,2,p[2]);dot(xx,yy+2,p[6]);
          }
        }
        if(effects && !short && (t%3)<.65){
          const i=Math.floor((t%3)*20)+2;
          if(i<length)glint(offset(i),-i,p[4]);
        }
      });
    }
    function shieldAt(x,y,rear=false) {
      const p=gear(shield);
      const round=['moon','beast','flame','leaf'].includes(shield);
      const ornate=shield==='fudo';
      at(x,y,false,()=>{
        if(ornate)for(let i=-2;i<=2;i++){
          stamp(3*i-2,-10-Math.abs(i%2)*2,['..3..','.33..','.253.','23532','25452','25552'],flame);
        }
        const widths=round?[2,4,5,6,6,7,7,7,7,7,6,6,5,4,2]:[1,4,7,7,7,7,7,7,6,6,5,5,4,3,2,1,0];
        widths.forEach((w,i)=>{
          const Y=i-8;
          box(-w,Y,2*w+1,1,p[0]);
          if(!w)return;
          box(-w+1,Y,2*w-1,1,p[5]);
          if(w<3)return;
          box(-w+2,Y,2*w-3,1,rear?leather[1]:p[1]);
          if(!rear){
            box(-w+2,Y,w-1,1,p[2]);
            if(i<7)dot(2-w,Y,p[3]);
            if(i<6)dot(1-w,Y,p[4]);
          }
        });
        if(rear) {
          box(-3,-5,3,9,leather[2]);box(1,-5,3,9,leather[2]);return;
        }
        stamp(-2,-3,shape[shield],p);
        dot(0,-5,p[6]);dot(0,4,p[6]);
        if(ornate) {
          stamp(-5,-4,['55.......55','.455...554.','..060.060..','..5555555..','..54.6.45..','..05...50..','...55555...','....555....'],p);
        }
        if(shield==='holy'||shield==='frost') {
          line(-5,-4,-3,-1,p[4]);line(5,-4,3,-1,p[3]);
          box(0,1,1,4,p[5]);
        }
        if(shield==='holy') {
          stamp(-4,-5,['....0....','...050...','0..050..0','050565050','.0566650.','..05650..','...050...','...050...','....5....'],p);
          dot(-1,-2,p[4]);
        }
      });
    }
    const swordHand=13-stride, shieldHand=34-stride;
    const bladeY=34+stride, shieldY=34-stride;
    const nearX=20+stride*3, farX=17-stride*2;
    const withTwin=weapon==='twin';
    // The rendered equipment already has four distinct camera angles, a
    // walking pose and both genders. Undo the pixel rig's mirror and bob.
    const layers=images.layers || {};
    function relic(slot,dy=0) {
      const sheet=layers[slot];
      if(!sheet)return;
      const aura=slot==='aura';
      const row=(back?3:right?2:side?1:0)+(girl && !aura?4:0);
      const w=sheet.width/(aura?1:3),h=sheet.height/(aura?4:8);
      ctx.save();
      if(right){ctx.translate(48,0);ctx.scale(-1,1);}
      ctx.imageSmoothingEnabled=true;
      ctx.drawImage(sheet,aura?0:frame*w,row*h,w,h,0,dy,48,52);
      ctx.restore();
    }
    function bladeHand(x,y,flip) {
      if(layers.weapon)return relic('weapon',side && !right?0:-bob);
      if(!weapon)return;
      if(withTwin && (shield || layers.shield || look.legacyShield))sword(x-1,y+1,flip,true);
      sword(x,y,flip);
    }
    function guardHand(x,y,flip) {
      if(layers.shield)return relic('shield',right?0:-bob);
      if(shield)shieldAt(x,y,back);
      else if(withTwin && !look.legacyShield)sword(x,y,flip);
    }
    if(layers.aura)relic('aura',effects?Math.sin(t*2)*.65:0);
    else if(look.glow===2 && effects) {
      ctx.save();
      const y=22+Math.sin(t*1.8)*.5;
      ctx.lineWidth=.24;ctx.strokeStyle='#ffda8dd9';
      ctx.beginPath();ctx.arc(24,y,15.6,0,2*Math.PI);ctx.stroke();
      for(let i=0;i<8;i++) {
        const theta=t*.19+i*Math.PI/4;
        const x=24+Math.cos(theta)*15.6,dy=y+Math.sin(theta)*15.6;
        box(x-.53,dy-.1,1.06,.2,'#ffdc86');
        box(x-.1,dy-.82,.2,1.64,'#fff2c2');
      }
      ctx.restore();
    }
    footsteps();
    if(body==='phoenix')wings();
    if(side){
      if(right)guardHand(farX,34,false);
      else bladeHand(farX,34,false);
    }
    if(body && !back)mantle();
    if(layers.legs)relic('legs');
    else if(!legs)base(30,40);
    else if(side) {
      leg(20-4*stride,stride<0?-1:0,false);
      leg(20+4*stride,stride>0?-1:0,false);
    }else {
      leg(16-Math.abs(stride),stride>0?-1:0,false);
      leg(32+Math.abs(stride),stride<0?-1:0,true);
    }
    at(0,bob,false,()=>{
      if(!(body || layers.body) || !(arms || layers.arms))base(19,32,true);
      if(girl && !back && !layers.head)braid();
      if(back){
        bladeHand(47-swordHand,bladeY,true);
        guardHand(47-shieldHand,shieldY,false);
      }
      if(layers.body && !back)relic('body',-bob);
      else if(body)cuirass();
      if(layers.arms)relic('arms',-bob);
      else if(arms){
        if(side)arm(nearX-1,27,false);
        else {
          arm(10-stride,27+stride,false);
          arm(38-stride,27-stride,true);
        }
      }
      if(layers.body && back)relic('body',-bob);
      if(layers.head)relic('head',-bob);
      else {
        if(girl && back)braid();
        drawHead();
      }
      if(side) {
        if(right)bladeHand(nearX,34,false);
        else guardHand(nearX+1,34,false);
      }else if(!back) {
        bladeHand(swordHand,bladeY,false);
        guardHand(shieldHand,shieldY,true);
      }
    });
    if(effects) {
      if(layers.aura || look.glow) {
        ctx.save();
        for(let i=0;i<10;i++){
          const u=(i*.618+t*.38)%1, dx=(i%2?1:-1)*((side?8:14)+3*Math.sin(i*1.2+u*2));
          const x=24+dx*(layers.aura?1:.72), y=46-u*(layers.aura?33:10), size=.28+.22*Math.sin(u*9+i);
          ctx.globalAlpha=Math.sin(Math.PI*u);
          box(x-size,y-.11,2*size,.22,'#ffeeb7');
          box(x-.11,y-size*1.6,.22,3.2*size,'#fff9ee');
        }
        ctx.restore();
      }
      if(arms==='asura' || arms==='gold')swirl(arms,24,39,6,side?6:14,12);
      if(head==='king'||head==='rage')swirl(head,24,21,6,15,17);
      if(shield==='fudo')swirl(shield,side?21:back?13:34,32,6,7,13);
      if(['holy','frost','star','beast'].includes(head) && t%3.7<.4)
        glint(side?17:24,13,gear(head)[4]);
    }
    ctx.restore();
  }
  return {draw};
})();
