'use strict';
(()=>{
function geometry(){
    const T=THREE;
    const xyz=[],uv=[],rgb=[],wet=[],ids=[];
    function patch(nx,ny,fn){
      let n=xyz.length/3;
      for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
        const u=i/nx,v=j/ny;
        const [p,c,bend=0,kind=0]=fn(u,v);
        xyz.push(p.x,p.y,p.z);rgb.push(c.r,c.g,c.b);uv.push(u,v);wet.push(bend,kind);
        const k=n+j*(nx+1)+i;
        if(i&&j)ids.push(k-nx-2,k-1,k,k,k-nx-1,k-nx-2);
      }
    }
    function finish(){
      const g=new T.BufferGeometry();
      for(const [name,list,n] of [['position',xyz,3],['uv',uv,2],['tint',rgb,3],['wet',wet,2]])
        g.setAttribute(name,new T.Float32BufferAttribute(list,n));
      g.setIndex(ids);g.computeVertexNormals();return g;
    }
    return {patch,finish};
  }

// Profiles in body lengths. The tail web has its own span and fork depth,
// independent of the dorsal sweep. Every silhouette is calibrated after meshing.
//    depth, width ratio, trunk, crest start/end/rise/sweep, tail span/core, wing
const profiles={
   6:[.181,.39,.714, .345,.68,.116,.095, .164,.59,.87], // 睡蓮タナゴ
   7:[.137,.67,.735, .342,.79,.085,.052, .211,.42,1.1],
   8:[.091,.62,.757, .651,.85,.068,.048, .124,.95,.71], // 灯火メダカ
   9:[.168,.54,.688, .298,.78,.118,.081, .194,.88,1.24],
  10:[.078,.74,.804, .283,.48,.082,.044, .115,.55,.74], // 玻璃キス
  11:[.194,.47,.722, .207,.82,.107,.042, .198,.43,1.05],
  12:[.114,.63,.778, .374,.61,.088,.046, .135,.79,.83], // 木霊ヤマメ
  13:[.086,1.13,.809,.294,.43,.054,.04,  .121,.94,1.13],
  14:[.101,.56,.731, .441,.663,.102,.061,.184,.29,.82], // 早瀬ハヤ
  15:[.127,.57,.763, .36,.61,.099,.084,  .158,.66,.97],
  16:[.076,.69,.761, .482,.65,.082,.056, .126,.47,.77], // 蒼星ワカサギ
  17:[.126,.67,.791, .348,.577,.105,.052,.177,.59,1.05],
  18:[.105,.57,.734, .354,.69,.139,.092, .182,.39,1.17], // 虹ひれアユ
  19:[.119,.74,.806, .389,.599,.091,.038,.147,.86,.86],
  20:[.104,.73,.783, .284,.451,.101,.045,.173,.22,.99], // 渦紋サバ
  21:[.089,.84,.78,  .599,.834,.106,.078,.156,.4,1.08],
  22:[.103,.63,.75,  .429,.654,.093,.059,.158,.36,.95], // 月影ウグイ
  23:[.134,.76,.659, .264,.815,.149,.106,.239,.57,1.33],
  24:[.154,.44,.644, .353,.805,.132,.113,.203,.78,1.22], // 花霞タナゴ
  25:[.136,.63,.615, .304,.772,.132,.126,.226,.54,1.48], // 星灯ニシキ
  26:[.188,.46,.715, .216,.818,.098,.047,.18,.59,1.04],  // 真珠ダイ
  27:[.084,1.19,.827,.373,.621,.074,.065,.133,.92,1.24], // 霧隠れナマズ
  28:[.122,.65,.765, .33,.612,.092,.072, .179,.54,.96],  // 紅葉ヤマメ
  29:[.121,.67,.747, .342,.65,.122,.075, .19,.49,.98],  // 氷晶サクラマス
  30:[.094,.57,.667, .386,.72,.147,.118, .208,.32,1.29], // 天虹アユ
  31:[.091,.91,.777, .571,.84,.125,.084, .198,.48,1.19], // 雷紋チョウザメ
  32:[.132,.73,.646, .201,.829,.132,.117,.219,.62,1.38], // 暁竜ゴイ
  33:[.108,.68,.784, .257,.49,.11,.049,  .143,.75,.93], // スズキ
  34:[.198,.46,.72,  .214,.812,.109,.043,.187,.45,1.1], // マダイ
  35:[.11,.79,.764,  .249,.425,.062,.059,.189,.17,.95], // ブリ
  36:[.147,.69,.746, .332,.805,.079,.064,.178,.54,1.08],// ニシキゴイ
  37:[.089,.68,.817, .113,.723,.158,.119,.23,.08,1.25], // カジキ
  38:[.098,.56,.762, .409,.601,.089,.07, .154,.35,.81], // オイカワ
  39:[.09,.61,.747,  .369,.581,.102,.045,.149,.42,.78], // アユ
  40:[.114,1.17,.812,.224,.46,.083,.046, .109,1,1.31],  // カジカ
  41:[.111,.72,.799, .364,.61,.098,.066, .15,.92,.91],  // イワナ
  42:[.122,.49,.819, .626,.916,.064,.043,.149,.97,1.19],// 紅龍アロワナ
  43:[.123,.72,.764, .322,.575,.11,.051, .148,.64,.95], // サクラマス
  44:[.045,.9,.962,  .26,.994,.036,.016, .049,.99,.48], // オオウナギ
  45:[.131,.65,.727, .35,.539,.117,.057, .175,.37,.98], // 黄金ドラド
  46:[.098,.84,.815, .388,.589,.078,.04, .144,.72,.86], // イトウ
  47:[.111,.76,.849, .66,.922,.074,.032, .13,.96,1.04], // ピラルク
  48:[.082,.91,.803, .594,.801,.106,.068,.133,.33,.99], // チョウザメ
  49:[.094,1.09,.821,.281,.38,.055,.022, .122,.86,1.27],// 巨大ナマズ
  50:[.079,.76,.749, .644,.81,.071,.047, .166,.42,1.5], // 雷鳴のトビウオ
  51:[.139,.87,.817, .272,.448,.104,.076,.214,.08,.92], // クロマグロ
  52:[.047,5.9,.542, .787,.937,.039,.019,.012,1,0],     // 月影のエイ
  53:[.049,.45,.964, .042,.994,.049,.011,.033,.8,.33],  // リュウグウノツカイ
  54:[.161,.7,.693,  .175,.865,.151,.086,.23,.48,1.47]  // 星冠のヌシ
};
window.lakeFishProfiles=profiles;

// The catch screen and the aquarium share the same individual model. Its
// markings, proportions and fin colours depend on the saved seed, never time.
window.createPrizeFish=function(kit,record,atlas=false){
  const T=THREE,{PI,sin,cos,min,max,pow}=Math,TAU=2*PI;
  const V=(...p)=>new T.Vector3(...p),C=c=>new T.Color(c);
  const id=record.species|0,local=profiles[id]&&window.lakeSpecies?.[id],shape=local&&profiles[id];
  const rare=!!local?.rare,migrant=!!local?.migrant;
  const catfish=id===13||id===27||id===49,sturgeon=id===21||id===31||id===48;
  const ray=id===52,ribbon=id===44||id===53;
  const s=local?local.body:min(4,max(0,id)),rand=kit.rng((record.seed|0)^0x5ac322);
  const seed=rand()*97,flower=s===0,trout=s===1,moon=s===2,star=s===3,gold=s===4;
  const [dorsal,flank,belly,fin,trim]=local?[
    C(local.color).multiplyScalar(.19).lerp(C(0x102043),.31),C(local.color),
    C(local.color).lerp(C(0xfff9e9),.82),C(local.color).multiplyScalar(.54).lerp(C(local.accent),.18),C(local.accent)
  ]:[
    [0xae1749,0xff758e,0xffecd5,0xff3863,0xffedad],
    [0x05353d,0x10c79b,0xecffec,0x158f84,0xa9fccc],
    [0x123f87,0x85cef8,0xfff6e8,0x1b69bc,0xffe46b],
    [0x23104d,0x2935a6,0x93f4ff,0x693bb6,0x77ffff],
    [0x9e4009,0xffb410,0xffed85,0xf55d08,0xfff394]
  ][s].map(C);
  const g=geometry();
  const depth=(shape?shape[0]:[.169,.115,.104,.118,.145][s])*(.95+rand()*.1);
  const wide=depth*((shape?shape[1]:.56)+.1*rand()),body=shape?shape[2]:gold?.683:flower?.712:.765;
  const snout=.49;
  const snoutPower=catfish||id===40?-.19:sturgeon?.55:flower?.065:.158;
  const radius=u=>ribbon?pow(max(0,sin(PI*u)),.2)*(1.22-.88*u)+.103*u:
    pow(max(0,sin(PI*u)),.63+snoutPower*max(0,1-u*3.7))*(1.54-1.28*u+.036*cos(6*PI*u))+.108*pow(u,3);
  const spine=u=>ribbon?.012*sin(7*u):.017*sin(5*u)-.009*cos(2*PI*u);
  function skin(u,a){
    const r=radius(u);
    if(ray){
      // The disc and wings are one continuous skin with a raised outer edge.
      const wing=pow(Math.abs(sin(a)),5),reach=r*wing;
      return V(snout-body*u-.108*reach,spine(u)+r*depth*cos(a)*(1-.76*wing)+.057*reach*reach,
        r*wide*sin(a)*(1+.23*wing));
    }
    return V(snout-body*u,spine(u)+r*depth*cos(a),r*wide*sin(a));
  }
  g.patch(atlas?110:60,atlas?72:38,(u,v)=>[skin(u,TAU*v),flank,0,0]);
  const rim=C(0x281323),ebony=C(0x070e20),ice=C(0xfffcf3).multiplyScalar(2.4);
  // Ellipsoids are emitted into the same buffer for the eyes and lips.
  function oval(p,rx,ry,rz,c,tilt=0){
    g.patch(atlas?32:18,atlas?20:10,(u,v)=>{
      const x=rx*cos(TAU*u)*sin(PI*v);
      return [V(p.x+x,p.y+ry*cos(PI*v),p.z+rz*sin(TAU*u)*sin(PI*v)+tilt*x),c,0,3];
    });
  }
  const pink=gold?C(0xffac23):flower?C(0xe84d57):C(0xbb7f73);
  if(ray||sturgeon){
    const lip=skin(.091,PI);
    oval(lip,.015,.009,.021,trim);
    oval(V(lip.x,lip.y-.006,0),.009,.004,.016,rim);
  }else if(ribbon){
    oval(V(.48,-.003,0),.014,.007,.013,rim);
  }else{
    oval(V(.482,-.009,0),.018,.010,.029,rim);
    oval(V(.484,-.015,0),.015,.006,.029,pink);
    oval(V(.485,-.004,0),.016,.006,.03,pink);
  }
  if(id===37){
    // Marlin bill. Length calibration below includes the tip.
    g.patch(28,10,(u,v)=>{
      const r=.018*pow(1-u,.71);
      return [V(.459+.294*u,.005+.022*u+cos(TAU*v)*r,sin(TAU*v)*r),
        dorsal.clone().lerp(trim,.1+.9*u*u),0,3];
    });
  }
  for(const side of [-1,1]){
    const eye=skin(ray?.166:ribbon?.052:sturgeon?.169:.133,(ray?.227:catfish||id===40?.98:1.338)*side);
    const tilt=-.245*side,r=(depth*.083+.019)*(id===8?1.25:ribbon?.55:sturgeon||catfish||ray?.75:1);
    for(const [c,w,z,x,y] of [
      [ebony,1,.001,0,0],[trim,.872,.006,0,0],[rare?flank:C(gold?0xeb6209:0xb36925),.699,.009,0,0],
      [ebony,.639,.011,.046,.02],[ice,.187,.018,.21,.29],[ice,.089,.018,-.232,-.28]
    ])oval(ray?V(eye.x+x*r,eye.y+z,eye.z+y*r*side):V(eye.x+x*r,eye.y+y*r,eye.z+z*side),
      r*w,r*w*(ray?.31:1),r*w*(ray?1:.31),c,tilt);
    if(ray)continue;
    if(atlas&&!ribbon){
      // A tapered opercular lip follows the profile of the gill slit.
      g.patch(6,36,(u,v)=>{
        const h=.64-v*1.3,k=sin(PI*v),t=.231-.068*h*h;
        const p=skin(t-.002-.038*k*u,side*Math.acos(h));
        p.z+=side*k*(.006*(1-u)-.001);
        return [p,dorsal.clone().lerp(flank,.31+.36*u).lerp(trim,.72*pow(1-u,7)),0,4];
      });
      const nostril=skin(.059,side*.95);
      oval(nostril,.005,.003,.004,ebony);
    }
    if(id===26){
      // A graduated row of pearls sits proud of the gill cover.
      for(let j=0;j<6;j++){
        const p=skin(.195-.009*j,side*(1.01+.157*j)),r=.006+.003*sin(j*.61);
        oval(p,r*1.3,r*1.3,r,trim);
        p.z+=side*.003;
        oval(p,r,r,r,belly);
      }
    }
    if(id===32||id===54){
      // Paired gilded spines curl backwards around the foremost crest.
      for(let j=0;j<(id===54?4:2);j++){
        const start=skin(.145+j*.042,side*(.49+j*.21));
        g.patch(26,10,(u,v)=>{
          const r=.014*(1-u*.99)*(1+.16*sin(8*PI*u));
          const crown=id===54?.117*sin((j+1)*.76)*u:0;
          return [V(start.x-u*(.135+j*.029),start.y+crown+u*(.12-j*.023)+.017*sin(2*PI*u)+r*cos(TAU*v),
            start.z+side*(.05*u+.013*sin(1.8*PI*u))+r*sin(TAU*v)),trim,u,5];
        });
      }
    }
    if(id===53){
      // Scarlet trailing pelvic rays and the leading spines of the dorsal crest.
      for(let j=0;j<4;j++){
        const p=skin(.057+.012*j,side*(j?.126:2.8));
        g.patch(28,6,(u,v)=>{
          const r=.004*(1-u)+.007*pow(sin(PI*pow(u,7)),2);
          return [V(p.x-u*(j?.142+j*.04:.27),
            p.y+(j?.11*sin(2.8*u)*(1-j*.11):-.1*sin(1.94*u))+.012*sin(u*9+j)+r*cos(v*TAU),
            p.z+side*.023*u+r*sin(v*TAU)),trim,u,2];
        });
      }
    }
    // Pectoral and pelvic fans. A folded edge follows the gill cover.
    for(let j=0;j<(ribbon?1:2);j++){
      const q=j===0,u0=ribbon?.153:q?.31:.536,angle=q?1.85:2.395;
      g.patch(atlas?18:11,atlas?40:17,(u,v)=>{
        const p=skin(u0+v*.043,side*(angle+v*.193));
        let l=(q?.203:.13)*u*(.71+.31*sin(PI*v)+.027*sin(8*PI*v))*(shape?shape[9]:1);
        if(id===50&&q){
          p.x-=l*(1.37-.6*v);
          p.z+=side*l*(.91-.45*v);
          p.y+=l*(.41-.48*v+.026*cos(10*PI*v));
          return [p,fin,u,2];
        }
        if(id===24||id===25||id===30){
          // Scallops and separate elongated leading rays on the veil fins.
          l*=.91+.31*pow(.5+.5*cos(v*5*PI),3);
          p.z+=side*.019*sin(7*u-v*4)*u;
        }
        p.x-=l*(1.03-.55*v);p.y-=l*(.03+.55*v);p.z+=side*(.46*l-.006);
        return [p,fin,u,2];
      });
    }
    if(catfish||sturgeon||id===23||id===32){
      // Paired tactile barbels. Attach the long outer ones at the lip corners.
      const long=sturgeon?.055:id===27?.414:catfish?.324:id===32?.356:.247;
      for(let i=0;i<(catfish?3:2);i++){
        const base=sturgeon?skin(.055,side*(2.23+i*.51)):skin(.037+.022*i,side*(1.72+i*.31));
        g.patch(24,7,(u,v)=>{
          const r=(1-u*.96)*(i?.004:.006),sweep=long*u/(1+i);
          const drop=sturgeon?.058*u:.064*u*(1+i)-.032*sin(u*5.6);
          const curl=id===27?.048*sin(8*u+i)*u:id===32?-.076*sin(5.1*u):0;
          return [V(base.x-sweep,base.y-drop+curl+cos(TAU*v)*r,
            base.z+side*sweep*(.88-.42*u)+sin(TAU*v)*r),trim,u,rare?5:2];
        });
      }
    }else if(id===42){
      g.patch(15,6,(u,v)=>[V(.477+.082*u,.02*u+.004*cos(TAU*v)*(1-u),
        side*(.019+.014*u)+.004*sin(TAU*v)*(1-u)),trim,u,2]);
    }else if(id===36||id===54||gold&&!migrant){
      g.patch(16,6,(u,v)=>{
        const r=(1-u)*.005;
        return [V(.468-.124*u,-.009-.092*sin(2*u)+cos(TAU*v)*r,side*(.026+.066*u)+sin(TAU*v)*r),trim,u,2];
      });
    }
  }
  // Dorsal and anal sails, with the small adipose fin of the salmonids.
  function sail(a,b,k,startHeight,tilt){
    const finlet=id===51&&b-a<.04;
    const comb=k>0&&[11,23,26,32,33,34,40,54].includes(id);
    g.patch(finlet?4:atlas?24:14,finlet?9:rare?(atlas?88:44):atlas?64:24,(u,v)=>{
      const f=a+(b-a)*v,r=radius(f),w=pow(sin(v*PI),.55);
      let edge=comb?.84+.36*pow(.5+.5*cos(22*PI*v),3):1+.058*cos(20*PI*v);
      if(id===24||id===25||id===30)edge*=.91+.15*sin(5*v*PI);
      if(id===29||id===31)edge*=.71+.41*Math.abs(2*(7*v%1)-1);
      if(id===32)edge*=1.16-.39*v;
      const rise=startHeight*w*(1.46-.93*v)*edge;
      const fold=rare?.008*sin(PI*v*9)*u*w:0;
      return [V(snout-body*f-tilt*u*w,spine(f)+k*(depth*r*.896+u*rise),fold),fin,u,1];
    });
  }
  if(shape){
    sail(shape[3],shape[4],1,shape[5],shape[6]);
    if(id===44)sail(.408,.995,-1,.031,.015);
    else if(!ray&&!ribbon)sail(catfish?.42:id===8||id===6||id===24?.495:.655,catfish?.956:.834,-1,id===6||id===24?.101:.063,.044);
    if([10,20,33,35,40,51].includes(id))sail(.51,.746,1,.062,.029);
    if([12,15,16,17,18,19,28,29,30,39,41,43,45,46].includes(id))sail(.768,.85,1,.033,.016);
    if(id===20)for(let i=0;i<4;i++)for(const side of [-1,1])sail(.838+.038*i,.874+.038*i,side,.022,.012);
    if(id===51)for(let i=0;i<7;i++)for(const side of [-1,1])sail(.76+.032*i,.79+.032*i,side,.029-.002*i,.017);
    if(sturgeon||id===23||id===32||id===54){
      // Three ridges of overlapping raised scutes, tipped in gold or ice.
      for(const side of [0,-1,1])for(let i=0;i<13;i++){
        const f=.235+i*.048;
        g.patch(8,8,(u,v)=>{
          const width=rare?.41-.19*u:.52;
          const a=side*(id===31?.98:1.46)+(v-.5)*width,p=skin(f+.059*u,a);
          const ridge=sin(v*PI)*pow(u,1.4)*(rare?.024:.017)*(1.38-f);
          p.z+=ridge*sin(a);p.y+=ridge*cos(a);
          return [p,flank.clone().lerp(trim,.16+.84*u*u),0,4];
        });
      }
    }
  }else{
    sail(trout?.38:.289,.67,1,flower?.124:gold?.103:.081,.069);
    sail(.695,.82,-1,.057,.039);
    if(trout||star||moon)sail(.761,.851,1,.033,.01);
  }
  // Fan or fork tail. A single continuous web spans both lobes.
  if(ray){
    g.patch(36,10,(u,v)=>{
      const r=.016*pow(1-u,.72),x=.976+.024*min(1,u*5);
      return [V(snout-body*.976-.472*u,spine(x)-.024*u+.028*sin(u*4)+r*cos(TAU*v),
        .025*sin(u*7)*u+r*sin(TAU*v)),trim,u,1];
    });
  }else g.patch(atlas?24:15,atlas?96:46,(u,v)=>{
    const b=2*v-1,w=Math.abs(b),k=shape?shape[7]:gold?.209:flower?.181:.153;
    let edge=shape?(.987-body*.951)*(shape[8]+(1-shape[8])*pow(w,1.75)+.115*sin(PI*w)+.021*cos(14*PI*w))
      *(id===21||id===48?1+.46*b:id===31?1+.23*b:id===23?1+.17*sin(PI*w*2):1)
      :(gold?.238:flower?.234:.114)+(gold?.129:flower?.061:.118)*pow(w,1.67)
      +(flower?.078:.042)*sin(PI*w)+.005*cos(15*PI*w);
    if(id===24)edge*=.86+.18*cos(w*4.6*PI);
    if(id===25||id===30)edge*=1+.29*sin(PI*w)-.15*cos(w*4*PI);
    if(id===29)edge*=.8+.24*Math.abs(2*(6*w%1)-1);
    if(id===32||id===54)edge*=.93+.21*sin(5.6*PI*w);
    if(id===50)edge*=1-.26*b;
    if(rare)edge*=1-.073*pow(w,14);
    const x=snout-body*.951-edge*u;
    let y=spine(.99)+b*((1-u)*depth*.146+u*k)*(1-.052*sin(21*w));
    if(id===25||id===30)y+=.035*u*sin(PI*(2*u+b));
    if(id===31)y+=u*(.03+.016*b)+.043*b*sin(PI*u);
    return [V(x,y,.024*b*u*sin(6*u+b)),fin,u,1];
  });
  const mesh=g.finish();
  mesh.computeBoundingBox();
  const bounds=mesh.boundingBox,len=bounds.max.x-bounds.min.x;
  mesh.translate(-.5*(bounds.max.x+bounds.min.x),-.5*(bounds.max.y+bounds.min.y),0);
  mesh.scale(1/len,1/len,1/len);
  const phase={value:seed},motion={value:0};
  const defines=atlas?{ATLAS:1}:{};
  if(local)defines.LOCAL_PATTERN=1;
  if(rare)defines.RARE=1;
  if(migrant)defines.MIGRANT=1;
  // Let the light through the web on the petal and veil fins. Body, eyes,
  // fin rays and the rim remain opaque in the same depth-writing mesh.
  const silk=rare&&(id===24||id===25||id===30);
  if(silk)defines.SILK=1;
  const coat=new T.ShaderMaterial({
    side:T.DoubleSide,defines,transparent:silk,forceSinglePass:silk,uniforms:{
      ...lakeFishDetail.uniforms,mode:{value:s},fishId:{value:local?id:0},phase,motion,mark:{value:seed},flank:{value:flank},dorsal:{value:dorsal},
      belly:{value:belly},trim:{value:trim}
    },
    vertexShader:`
      ${lakeFishDetail.motion}
      attribute vec2 wet;attribute vec3 tint;uniform float phase,motion;
      #ifdef MIGRANT
      uniform int fishId;
      #endif
      varying vec2 co;varying vec3 pigment,N,P;varying float kind;
      void main(){
        kind=wet.y;co=uv;pigment=tint;
        vec3 p=position;
        #ifdef RARE
        float k=1.;
        #ifdef ATLAS
        k=motion;
        #endif
        if(kind>4.5&&position.y<.075)p.z+=k*wet.x*wet.x*.016*sin(phase*.58+wet.x*5.);
        if(kind>.5&&kind<1.5)p.y+=k*.014*wet.x*wet.x*sin(phase*.41+uv.y*6.5);
        #endif
        // The lifted catch, breaching trout and tank residents use the
        // same inextensible curve. Lock motion at zero in size comparison.
        #ifdef ATLAS
        float drive=motion;
        #else
        float drive=1.;
        #endif
        float station=clamp(.5-position.x,0.,1.);
        float beat=phase+.38*sin(phase*.71);
        vec3 spineMotion=fishStroke(station,beat);
        float power=drive*(.89+.13*sin(phase*.41));
        #ifdef MIGRANT
        if(fishId==52){
          // Waves travel along the leading and trailing edges of the ray's disc.
          float wing=smoothstep(.04,.38,abs(p.z));
          p.y+=drive*.098*wing*sin(.52*phase-10.*station-.9*wing);
          power*=.31;
        }
        if(fishId==44||fishId==53){
          p.z+=drive*.047*sin(phase*.81-11.*station)*smoothstep(.0,.31,station);
          if(fishId==53&&kind>.5&&kind<1.5)p.z+=drive*.017*wet.x*sin(phase-29.*station);
          power*=.75;
        }
        #endif
        float a=power*spineMotion.z;
        mat2 frame=mat2(cos(a),-sin(a),sin(a),cos(a));
        p.xz=vec2(p.x,0.)+frame*vec2(0.,p.z)+vec2(spineMotion.y*power,spineMotion.x)*power;
        if(kind>1.5&&kind<2.5){
          p.y+=drive*wet.x*.026*sin(phase*.62+.6*uv.y);
          p.z*=1.+.17*drive*wet.x*cos(phase*.62+.7);
        }
        if(kind>.5&&kind<1.5)p.z+=drive*wet.x*.012*sin(phase*.61+uv.y*4.7);
        vec3 n=normal;
        n.xz=frame*n.xz;
        N=mat3(modelMatrix)*n;
        P=(modelMatrix*vec4(p,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
      }`,
    fragmentShader:`
      ${lakeFishDetail.shader}
      uniform float phase,mark,mode;
      uniform int fishId;
      uniform vec3 dorsal,flank,belly,trim;
      varying vec2 co;varying vec3 pigment,N,P;varying float kind;
      float random2(vec2 key){return fract(sin(dot(key,vec2(5.841,9.413))+mark)*16924.71);}
      float band(float x,float radius){return 1.-smoothstep(radius*.65,radius,abs(x));}
      #ifdef RARE
      vec3 spectrum(float t){
        return .5+.47*cos(6.283185*(t+vec3(.03,.69,.37)));
      }
      float star(vec2 q){
        q=abs(q);
        return band(length(q),.114)+band(q.x*q.y,.0046)*band(length(q),.354);
      }
      // Use a stable seed for the paths; only the nacre and travelling shine
      // change as the fish turns. Coordinates are mirrored on the far flank.
      vec3 rarePattern(vec3 c,vec2 p,float line,vec2 r,float d,float pick,float glow){
        float x=p.x,h=p.y,t=x*6.283185;
        float a=atan(r.y,r.x+.00001)+pick*6.28;
        float glitter=star(r)*step(.72,pick)*(.46+.68*glow);
        if(fishId==24){
          float petal=.163+.088*cos(a*5.)-.036*cos(a*10.);
          c=mix(c,trim,.58*band(line+.23*sin(t*1.9+mark),.32));
          c=mix(c,vec3(1.,.89,.87),band(d,petal)*step(.21,pick));
          return c+vec3(1.,.56,.18)*band(d,.066)+trim*.54*glitter;
        }
        if(fishId==25){
          // Join the stars into an irregular constellation above the lateral line.
          float s=x*9.,i=floor(s),f=fract(s);
          float ha=.07+.41*random2(vec2(i,7.)),hb=.07+.41*random2(vec2(i+1.,7.));
          vec2 q=vec2(f-.5,h-mix(ha,hb,.5));
          float trail=band(h-mix(ha,hb,f),.036);
          float cluster=star(q*1.56)*(.72+.44*sin(phase*.51+i));
          c=mix(c,vec3(.018,.023,.145),.37*(.5+.5*sin(6.*h+2.*t+mark)));
          return c+trim*(.51*trail+cluster+.4*band(d,.092)+glitter);
        }
        if(fishId==26){
          float shell=cos(t*6.+h*2.4+mark);
          c=mix(c,spectrum(.34*h+.22*x+mark),.13+.13*shell);
          float pearl=band(d,.183+.08*pick)*step(.29,pick);
          c=mix(c,mix(belly,trim,smoothstep(.04,.21,d)),pearl);
          return c+pearl*band(length(r-vec2(.037,.056)),.096)*.86+glitter*.29;
        }
        if(fishId==27){
          float veil=line-.19*sin(t*1.8+mark+.41*cos(4.*t));
          float ribbon=band(veil,.093)+.54*band(veil-.14-.08*cos(4.*t),.047);
          return c*(1.-.55*band(veil+.09,.26))+trim*(ribbon+.34*band(d,.106)+.46*glitter);
        }
        if(fishId==28){
          // Radial lobes with a pale midrib and a short leaf stem.
          float leaf=.215+.115*cos(7.*a)+.019*cos(14.*a);
          float cover=band(d,leaf)*step(.16,pick);
          float vein=band(sin(a*3.5),.18)*cover;
          c=mix(c,mix(vec3(.38,.011,.008),trim,smoothstep(.26,.82,pick)),cover);
          return c+trim*(.26*vein+.28*band(line-.19,.072)+.37*glitter);
        }
        if(fishId==29){
          // Six-fold ice stars in a field of cut sapphire.
          float ray=abs(sin(3.*a));
          float ice=band(ray*d,.041)*band(d,.316)*step(.27,pick);
          float facet=abs(r.x)+.77*abs(r.y);
          return c*(.67+.28*step(.37,facet))+trim*(.34*band(facet-.253,.066)+ice+.5*glitter);
        }
        if(fishId==30){
          vec3 colours=spectrum(.77*x+.28*h+.051*sin(phase*.22+mark));
          return mix(c,colours,.77*band(line-.066,.39))+.2*trim*band(line+.28,.1)+.68*glitter;
        }
        if(fishId==31){
          float bolt=line+.49*abs(2.*fract(6.1*x+mark)-1.)-.15+.11*abs(2.*fract(17.*x)-1.);
          float flash=band(bolt,.105)+.35*band(bolt,.23)+.38*band(bolt-.28,.052);
          return c*.72+trim*(flash*(.92+.29*cos(2.*t-.79*phase))+glitter);
        }
        float flame=t*5.+mark+sin(4.*h+2.1*t);
        float plume=line-.21*sin(flame);
        c=mix(c,dorsal,.77*band(plume+.03,.23));
        return c+trim*(.72*band(plume,.152)+.43*band(plume-.29,.105)+.56*glitter);
      }
      #endif
      // Symmetric markings across the lateral line. Individual fish keep their
      // own spots and bars, while the travelling highlights follow the tail.
      vec3 markings(vec3 c,vec2 p,float line,vec2 r,float d,float pick){
        float x=p.x,h=p.y,t=x*6.283185;
        float glimmer=.5+.5*sin(phase*.63+pick*9.);
        #ifdef RARE
        return rarePattern(c,p,line,r,d,pick,glimmer);
        #elif defined(MIGRANT)
        vec3 ink=dorsal*.37;
        float bars=sin(8.*t+.67*sin(5.*h)+mark);
        float specks=band(d,.087+.057*pick)*step(.34,pick);
        float parr=band(fract(8.5*x+mark+.06*h)-.5,.276)*band(line,.56);
        if(fishId==33)return c*(1.-.4*specks*smoothstep(.0,.29,h))+trim*.22*band(line,.063);
        if(fishId==34)return c*(.92+.08*bars)+vec3(.11,.59,.98)*specks*smoothstep(-.1,.18,h);
        if(fishId==35)return mix(c,trim,.9*band(line-.04,.113))+.19*band(line-.19,.045);
        if(fishId==36){
          // Large, gently serrated patches of hi and sumi on a white ground.
          float patchy=sin(2.6*t+1.7*h+mark)+.53*cos(5.2*t-4.*h)+.15*bars;
          c=mix(vec3(.86,.86,.78),vec3(.89,.07,.018),smoothstep(-.18,-.04,patchy));
          return mix(c,ink,smoothstep(.85,1.02,patchy+.52*sin(12.*h+mark)));
        }
        if(fishId==37)return mix(c,trim,.77*band(bars,.33)*smoothstep(-.3,.1,h))+.44*band(line,.061);
        if(fishId==38)return mix(c,trim,.78*parr)+.21*band(line+.21,.032);
        if(fishId==39)return mix(c,trim,band(length(vec2((x-.31)*4.6,line-.13)),.24))+.19*band(line,.11);
        if(fishId==40)return mix(c,ink,.83*smoothstep(.17,.78,bars+.4*sin(13.*h+mark)))+.29*specks;
        if(fishId==41)return c+mix(trim,belly,smoothstep(-.6,.5,h))*band(d,.11+.091*pick)*step(.28,pick);
        if(fishId==42)return mix(c,trim,.58*band(fract(h*2.+x)-.5,.082))+.45*band(line-.07,.06);
        if(fishId==43)return mix(c,trim,.81*band(line,.44))*(1.-.28*parr-.68*specks*step(.22,h));
        if(fishId==44||fishId==49){
          float marbling=sin(57.*x+2.3*sin(h*8.))+cos(12.*h+2.*sin(29.*x));
          return mix(c,ink,(fishId==49?.45:.2)*smoothstep(.11,1.28,marbling))+.16*band(line,.058);
        }
        if(fishId==45)return c*(1.-.39*band(fract(h*5.+.15*bars)-.5,.162))+.19*band(line,.08);
        if(fishId==46)return mix(c,trim,.45*band(line,.38))*(1.-.82*specks*smoothstep(-.45,.06,h));
        if(fishId==47)return mix(c,trim,.84*smoothstep(.36,.91,x+.072*bars));
        if(fishId==48)return c+trim*(.38*band(line,.063)+.31*band(line-.6,.067)+.21*specks);
        if(fishId==50){
          float bolt=line-.44*abs(2.*fract(7.*x+mark)-1.)+.19;
          return c+trim*(.72*band(bolt,.1)+.31*band(bolt,.23)+.35*specks);
        }
        if(fishId==51)return mix(c,ink,.37*band(bars,.35)*band(h+.36,.27))+.22*band(line,.069);
        if(fishId==52){
          vec2 q=vec2((x-.458)*2.,h-.784);
          float moon=band(length(q),.16)*(1.-band(length(q-vec2(.065,.04)),.15));
          return c+trim*(moon+.38*specks+.167*band(h,.2));
        }
        if(fishId==53)return c*(1.-.47*specks)+vec3(.27,.36,.51)*band(fract(h*2.5+.012*bars)-.5,.068);
        // Fine gold stars above the constellation of raised scutes.
        float star=band(abs(r.x*r.y),.004)*band(d,.35)*step(.36,pick);
        return mix(c,ink,.4*band(bars,.29))+trim*(star*(.65+.48*glimmer)+specks+.42*band(line,.081));
        #else
        vec3 ink=dorsal*.42;
        if(fishId==6){
          float petal=.183+.079*cos(5.*atan(r.y,r.x)+pick*6.28);
          return mix(c,mix(trim,vec3(1.,.82,.9),smoothstep(.02,.09,d)),band(d,petal)*step(.28,pick));
        }
        if(fishId==7){
          float leaf=cos(t*5.+h*1.45+mark);
          return c*(.84+.28*leaf)+trim*(.29*band(line,.21)+.23*band(d,.125));
        }
        if(fishId==8){
          return c+trim*(.36*band(line,.12)+band(d,.155)*glimmer+1.24*smoothstep(.83,1.,x));
        }
        if(fishId==9){
          return mix(c,trim,smoothstep(-.25,.78,-line))+.21*trim*band(line+.08,.115);
        }
        if(fishId==10){
          float prism=band(line-.04*sin(t*2.),.13);
          return mix(c,ink,.58*band(line-.13,.15))+trim*prism*.95;
        }
        if(fishId==11){
          float rays=band(cos(t*2.93+.73*h+mark),.59)*smoothstep(-.6,.3,h);
          return mix(c,flank*.39,.69*rays)+trim*band(d,.124)*step(.24,pick);
        }
        if(fishId==12||fishId==15){
          float bar=fract(x*8.6+.085*h+mark)-.5;
          float leaf=band(length(vec2(bar*2.35,line-.07)),.66+.103*sin(t*3.));
          if(fishId==12)c=mix(c,ink,.76*leaf)+trim*.14*band(bar,.046)*leaf;
          else c=mix(mix(c,vec3(.83,.94,1.),.85*band(line,.43)),vec3(.93,.068,.024),.83*leaf);
          return mix(c,ink,band(d,.102)*smoothstep(.24,.42,h))+.64*trim*band(d,.096)*step(.55,pick);
        }
        if(fishId==13){
          float moss=sin(58.*x+sin(h*8.))+cos(12.*h+2.*sin(29.*x));
          return mix(c,ink,.49*smoothstep(.05,1.38,moss))+.45*trim*band(d,.12)*step(.5,pick);
        }
        if(fishId==14)return mix(c,ink,.82*band(line,.24))+trim*.62*band(line+.19,.093);
        if(fishId==16){
          float star=band(fract(x*12.)-.5,.17)*band(line,.26);
          return c+trim*(.38*band(line,.133)+star*(.81+glimmer)+.37*band(d,.11));
        }
        if(fishId==17)return mix(c,trim,.96*band(line,.329))*(1.-.85*band(d,.14)*step(.19,h)*step(.27,pick));
        if(fishId==18)return mix(c,ink,.51*band(line-.15,.18))+.42*trim*band(line,.185);
        if(fishId==19)return c*(1.-.49*smoothstep(-.11,.38,h))+trim*band(d,.123+.102*pick)*smoothstep(-.45,.07,h);
        if(fishId==20){
          float waves=sin(t*12.+1.9*sin(6.9*h+t*2.)+mark);
          return mix(c,mix(ink,trim*.61,smoothstep(-.36,.84,waves)),.87*smoothstep(-.2,.33,h));
        }
        if(fishId==21)return c+trim*(.39*band(line-.68,.063)+.76*band(d-.15,.068)*step(.76,pick));
        if(fishId==22)return c+trim*(.85*band(line,.099)+.39*band(line-.2,.055)+.75*band(d,.13)*glimmer);
        // Broken gilt lozenges follow the dragon carp's raised lateral scutes.
        float rune=abs(r.x)+abs(r.y);
        return c+trim*(1.1*band(rune-.328,.073)*step(.22,pick)+band(r.x,.046)*band(r.y,.22));
        #endif
      }
      void main(){
        vec3 n=normalize(N),eye=normalize(cameraPosition-P);
        #ifdef ATLAS
          if(isOrthographic)eye=vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]);
        #endif
        if(dot(n,eye)<0.)n=-n;
        float spec=pow(max(0.,dot(n,normalize(eye+vec3(.21,1.,.13)))),14.);
        float rim=pow(1.-max(0.,dot(n,eye)),3.);
        vec3 c=pigment;
        float opacity=1.;
        if(kind<.5){
          float h=cos(co.y*6.283185);
          vec2 p=vec2(co.x,h);
          c=mix(flank,dorsal,smoothstep(.03,.98,h));
          c=mix(c,belly,smoothstep(.04,.74,-h));
          float cover=smoothstep(.205,.245,p.x);
          float line=h+.07-.068*sin(p.x*6.+mark);
          vec2 grid=p*vec2(10.,2.73);
          grid.x+=.5*mod(floor(grid.y),2.);
          vec2 cell=floor(grid),r=fract(grid)-.5;
          r+=.21*vec2(random2(cell),random2(-cell))-.105;
          float d=length(r);
          float rand=random2(cell+14.);
          #ifdef LOCAL_PATTERN
          c=mix(c,markings(c,p,line,r,d,rand),cover);
          #else
          if(mode<.5){
            // A spray of five-petalled cherry blossoms.
            float rose=.195+.068*cos(5.*atan(r.y,r.x)+rand*6.28);
            float pat=(1.-smoothstep(rose-.03,rose+.03,d))*step(.56,rand)*cover;
            c=mix(c,mix(trim,vec3(1.,.86,.91),smoothstep(.0,.1,d)),pat);
          }else if(mode<1.5){
            c=mix(c,vec3(.99,.09,.19),.88*(1.-smoothstep(.105,.31,abs(line)))*cover);
            c=mix(c,vec3(.002,.02,.052),step(.29,rand)*(1.-smoothstep(.051,.149,d))*smoothstep(-.2,.22,h)*cover);
          }else if(mode<2.5){
            vec2 q=(p-vec2(.325,.23))*vec2(5.2,1.);
            float crescent=(1.-smoothstep(.39,.426,length(q)))*smoothstep(.404,.447,length(q-vec2(.136,.112)));
            c=mix(c,vec3(1.7,.845,.053),crescent);
            c+=.63*pow(max(0.,1.-abs(line)),18.)*cover;
          }else if(mode<3.5){
            float light=1.-smoothstep(.02,.16,d);
            light+=max(0.,1.-abs(r.x*r.y)*290.)*max(0.,1.-d*3.4)*step(.68,rand);
            c+=trim*light*cover*(.93+.74*sin(phase*.82+rand*9.)+rand);
          }else{
            c*=.79+.43*pow(abs(sin(co.x*12.+h*.71+mark)),3.);
            c+=vec3(.61,.215,.03)*pow(max(0.,1.-abs(line)),5.);
          }
          #endif
          // Curved gill slit, overlapping scales and grazing iridescence.
          float gill=p.x-.231+.068*h*h;
          c*=1.-.57*(1.-smoothstep(.0,.009,abs(gill)))*(1.-smoothstep(.54,.75,abs(h)));
          vec2 scaleGrid=fishId==7||fishId==23||fishId==25||fishId==32?vec2(17.,22.):vec2(30.,32.);
          #ifdef MIGRANT
          if(fishId==36||fishId==42||fishId==47||fishId==54)scaleGrid=vec2(17.,22.);
          #endif
          vec2 st=vec2(p.x,co.y)*scaleGrid;
          vec3 plate=fishScales(st+vec2(.67*h*h,0.));
          float polish=fishHD*cover*(1.-smoothstep(.39,1.3,length(fwidth(st))));
          if(fishId==13||fishId==27)polish=0.;
          if(fishId==21||fishId==31)polish*=.39;
          #ifdef MIGRANT
          if(fishId==48)polish*=.39;
          if(fishId==44||fishId==49||fishId==52||fishId==53)polish=0.;
          #endif
          st.x+=.5*mod(floor(st.y),2.);
          vec2 sc=fract(st)-vec2(.14,.5);
          float overlap=smoothstep(.41,.58,length(sc))*cover;
          float glint=pow(max(0.,1.-abs(length(sc)-.54)),18.)*cover;
          float flicker=sin(phase*.61+5.*p.x+7.*p.y+mark);
          float edge=smoothstep(.645,.748,plate.z);
          // Facets and growth lines stay fixed to skin as the spine bends.
          float specular=pow(max(0.,1.-abs(dot(n,eye)-.76+.21*plate.y-.15*plate.x)),14.);
          c*=1.-overlap*(mode>3.5?.37:.16)*(1.-.42*polish);
          c*=1.+polish*(2.28*(plate.z-.636)+.19*plate.y);
          float crescent=smoothstep(.66,.75,plate.z)*smoothstep(.12,.51,plate.x+.52);
          glint=mix(glint,1.1*edge+.32*specular,.42*polish);
          c+=polish*crescent*mix(vec3(.11,.19,.21),trim,.09);
          vec3 pearl=.56+.44*cos(vec3(.3,2.1,4.2)+8.*dot(n,eye)+plate.y+.67*h);
          c+=pearl*polish*(.015+.19*specular+.074*edge);
          c*=.81+.37*n.y+.05*flicker;
          c+=glint*mix(trim,vec3(1.),.38)*(.19+.11*flicker+spec*.52);
          c+=rim*trim*.23+spec*vec3(.32,.35,.34);
          #ifdef RARE
          // Nacre changes with the observer rather than scrolling over the skin.
          float opal=dot(n,eye)+.12*cos(13.*p.x+7.*h);
          if(fishId==24||fishId==26||fishId==30){
            c+=spectrum(1.5*opal)*(rim*.31+.13*glint+.06);
          }
          if(fishId==27)c=mix(c,flank,.3*glint);
          if(fishId==32)c+=trim*glint*.45;
          #endif
        }else if(kind<2.5){
          float streak=cos(6.283185*co.y*19.)*(1.-smoothstep(.018,.052,fwidth(co.y)));
          vec3 web=texture2D(finField,vec2(co.y*(kind<1.5?1.21:.72),co.x)).rgb;
          float crisp=fishHD*(1.-smoothstep(.028,.098,fwidth(co.y)));
          // Keep the broad rays legible when fine branches fall below a pixel.
          streak=clamp(streak*(1.-.19*crisp)+crisp*(1.97*web.r-.29+.5*(web.g-.5)),-1.,1.);
          c*=1.+crisp*(.32*(web.b-.48)+.23*(web.g-.5));
          #ifdef RARE
          float u=co.x,v=co.y;
          float edge=smoothstep(.88,.985,u);
          float ray=pow(max(0.,streak),5.);
          float silk=.5+.5*cos(12.*u+v*19.+phase*.4);
          c=mix(c,trim,smoothstep(.37,.97,u));
          if(fishId==24)c=mix(flank,trim,smoothstep(.2,1.,u+.12*silk));
          if(fishId==25||fishId==31||fishId==32){
            c=mix(flank*.43,flank*1.31,u);
            c=mix(c,trim,smoothstep(.78,.92,u)+.31*band(u-.67,.027));
            if(fishId==25){
              vec2 spot=vec2(u*6.,v*14.);
              c+=trim*star(fract(spot)-.5)*step(.68,random2(floor(spot)))*silk;
            }
          }
          if(fishId==26)c=mix(belly,trim,smoothstep(.18,.94,u));
          if(fishId==27)c=mix(flank,trim,.19+.68*band(u+.05*silk-.8,.12));
          if(fishId==29)c=mix(flank,trim,smoothstep(.1+silk*.3,.82,u));
          if(fishId==30)c=mix(flank,spectrum(.71*v+.42*u+.074*sin(phase*.33)),smoothstep(.03,.41,u));
          c*=.78+.16*streak+.14*n.y+.11*silk;
          c+=trim*(.29*ray+.34*edge);
          #ifdef SILK
          opacity=.72+.28*max(max(edge,ray),1.-smoothstep(.05,.61,u));
          #endif
        }else if(kind>4.5){
          c=trim*(.66+.24*cos(6.283185*co.y)+.39*co.x)+.32*spec;
          if(fishId==27)c+=trim*.7*band(co.x-fract(.17*phase),.21);
          #else
          if(fishId==18){
            vec3 iris=.52+.47*cos(6.283185*(co.x*.83+.08*co.y+vec3(.02,.69,.38))+.25*sin(phase*.5));
            c=mix(c,iris,smoothstep(.0,.31,co.x));
          }else c=mix(c,trim,smoothstep(fishId==23?.69:.072,.96,co.x));
          c*=.77+.29*streak+.1*n.y;
          c+=trim*(.36*pow(max(0.,streak),3.)+.62*smoothstep(.95,.986,co.x));
          if(mode>3.5)c*=1.-.54*smoothstep(.81,.86,co.x)*(1.-smoothstep(.89,.94,co.x));
          if(fishId==8)c+=trim*band(co.y-.5,.18)*smoothstep(.56,.93,co.x)*(1.+.47*sin(phase*.8));
          #endif
        }
        #ifdef ATLAS
        vec3 key=normalize(vec3(.48,.84,.56));
        float dotLight=max(0.,dot(n,key));
        float sheen=pow(max(0.,dot(n,normalize(eye+key))),48.);
        if(kind<.5){
          // Fine nacre in the scale centres and a cool backlight for fins.
          vec2 q=co*(fishId==7||fishId==23||fishId==25||fishId==32||fishId==36||fishId==42||fishId==47||fishId==54?vec2(17.,22.):vec2(30.,32.));
          q.x+=.5*mod(floor(q.y),2.);
          vec2 r=fract(q)-vec2(.14,.5);
          float iris=.5+.5*cos(11.*dot(n,eye)+8.*co.x+2.*co.y);
          float groove=sin(109.*length(r))*(1.-smoothstep(.2,.69,length(r)));
          float fine=1.-smoothstep(.009,.05,length(fwidth(q)));
          c*=1.+.065*groove*fine;
          c*=mix(vec3(.86,1.04,1.07),vec3(1.1,.95,.99),iris);
          c+=.039*random2(floor(q)+34.)*trim*dotLight;
          c+=sheen*vec3(.72,.88,1.)*.44;
        }else if(kind<2.5){
          float rays=abs(cos(co.y*59.69));
          c+=.122*trim*pow(rays,22.)*(1.-smoothstep(.004,.028,fwidth(co.y)));
        }else c+=.36*sheen;
        c*=.77+.29*dotLight+.14*max(0.,dot(n,vec3(-.53,-.47,-.69)));
        c+=rim*vec3(.019,.087,.138);
        #endif
        gl_FragColor=vec4(c,opacity);
        #include <colorspace_fragment>
      }`
  });
  const root=new T.Mesh(mesh,coat);
  root.name=local?local.name:['花びらブナ','翡翠マス','月白アユ','星読みイワナ','黄金ニシキ'][s];
  root.userData.catchId=record.id;
  function update(t){phase.value=t*(4.61+1.15*sin(seed))+seed;if(atlas)motion.value=min(1,t*1.6);}
  function dispose(){root.removeFromParent();mesh.dispose();coat.dispose();}
  return {root,update,dispose};
};

// A planted freshwater display, in metres, with its own underwater light field.
window.createAquarium=function(scene,kit){
  const T=THREE,{PI,sin,cos,sqrt,pow,abs,max,min,hypot}=Math,TAU=PI*2;
  const rnd=kit.rng(41794),V=(x,y,z)=>new T.Vector3(x,y,z),C=x=>new T.Color(x);
  const root=new T.Group(),stand=new T.Group(),clock={value:0};
  root.name='観賞水槽';scene.add(root);root.add(stand);
  const mix=(a,b,k)=>a+(b-a)*k,pick=a=>a[Math.floor(a.length*rnd())];
  function obj(parent,g,m,x=0,y=0,z=0){
    const o=new T.Mesh(g,m);o.position.set(x,y,z);parent.add(o);return o;
  }
  const cube=new T.BoxGeometry(),orb=new T.SphereGeometry(1,14,10);
  const timber=kit.wood(0xa65b30),dark=kit.wood(0x583320),panel=kit.wood(0xad713c),plinth=kit.wood(0x763b1e);
  const brass=new T.MeshStandardMaterial({color:0xeeb358,roughness:.37,metalness:.36,emissive:0x512504});
  const bronze=new T.MeshStandardMaterial({color:0xab6230,roughness:.54,metalness:.23,emissive:0x211104});
  const ink=new T.MeshStandardMaterial({color:0x1a5257,roughness:.5});
  const jewel=new T.MeshBasicMaterial({color:C(0x38ffe4).multiplyScalar(2.5)});
  function box(m,x,y,z,w,h,d){
    const mesh=obj(stand,cube,m,x,y,z);mesh.scale.set(w,h,d);return mesh;
  }
  function bead(m,x,y,z,w,h=w,d=w){
    const mesh=obj(stand,orb,m,x,y,z);mesh.scale.set(w,h,d);return mesh;
  }
  const ring=new T.TorusGeometry(1,.084,6,36);
  function hoop(m,x,y,z,r){obj(stand,ring,m,x,y,z).scale.setScalar(r);}
  // Paired panel doors, brass hinges, pull rings and little water-lily cutouts.
  box(dark,0,.327,2.22,3.52,.5,1.02);
  for(const x of [-1.6,-.55,.55,1.6]){
    for(const z of [1.832,2.608]){
      box(dark,x,.067,z,.17,.134,.16);
      box(bronze,x,.034,z,.18,.038,.17);
    }
  }
  for(let i=0;i<6;i++){
    const x=(i-2.5)*.555,d=i%2?1:-1;
    box(timber,x,.33,1.693,.541,.377,.055);
    box(dark,x,.33,1.66,.465,.296,.016);
    box(panel,x,.33,1.645,.431,.266,.028);
    const handle=x-d*.16;
    for(const s of [-1,1]){
      box(bronze,x+s*.224,.33,1.64,.009,.28,.008);
      box(bronze,x,.33+s*.14,1.64,.457,.009,.008);
      box(bronze,x+d*.26,.33+s*.094,1.652,.051,.042,.028);
      bead(brass,x+d*.255,.33+s*.094,1.634,.006);
    }
    hoop(brass,handle,.342,1.611,.028);bead(brass,handle,.369,1.616,.014,.013,.024);
    const hx=x+d*.026;
    hoop(bronze,hx,.332,1.627,.089);
    for(let j=-2;j<=2;j++){
      const a=j*.61;
      bead(bronze,hx+.042*sin(a),.306+.042*cos(a),1.626,.011,.041,.005).rotation.z=-a;
    }
    bead(brass,hx,.298,1.624,.026,.008,.006);
  }
  for(const [y,h,w,d,m] of [[.119,.049,3.58,1.081,timber],[.539,.042,3.58,1.08,timber],
    [.57,.018,3.61,1.095,brass],[.607,.063,3.65,1.14,plinth],[.65,.032,3.595,1.09,bronze],
    [2.376,.039,3.586,1.088,ink],[2.399,.018,3.608,1.11,brass],
    [2.435,.057,3.65,1.14,plinth],[2.47,.018,3.61,1.114,bronze]]){
    box(m,0,y,2.22,w,h,d);
  }
  for(const s of [-1,1]){
    const x=s*1.757;
    box(timber,x,.333,1.696,.099,.393,.055);
    for(const z of [1.7,2.74]){
      box(ink,x,1.51,z,.058,1.73,.058);
      for(const d of [-1,1])box(brass,x+d*.023,1.51,z-.031,.007,1.733,.009);
      for(const [y,k] of [[.666,1],[2.357,-1]]){
        box(bronze,x,y+.063*k,z,.088,.14,.081);
        for(const t of [.119,.144])box(brass,x,y+t*k,z,.092,.014,.092);
        bead(brass,x,y+.06*k,z-.045,.022);
        if(z<2)for(let j=0;j<3;j++){
          bead(brass,x-s*(.081+.035*j),y+.031*k,z-.018,.048-.008*j,.014,.01).rotation.z=.42*k*s;
        }
      }
    }
    box(bronze,s*1.783,1.507,2.22,.012,1.695,.023);
  }
  box(ink,0,2.365,1.687,3.48,.052,.038);
  box(jewel,0,2.34,1.705,3.37,.007,.012);
  for(const s of [-1,1]){
    for(let i=0;i<6;i++){
      const a=i/6*PI,px=s*(.11+i*.045);
      bead(brass,px,2.434,1.645,.026,.006,.007).rotation.z=.2*sin(a)*s;
    }
  }
  hoop(brass,0,2.422,1.64,.049);
  box(brass,0,2.422,1.64,.091,.091,.019).rotation.z=PI/4;
  bead(jewel,0,2.422,1.619,.032,.032,.018);
  kit.batch(stand);
  const caustics=`
    float lattice(vec2 p,float t){
      p+=.13*vec2(sin(5.*p.y+1.7*t)+.45*sin(7.*p.x-t),cos(6.*p.x-t));
      vec2 c=vec2(sin(p.x*18.+t)+.87*sin(14.*p.y-.8*t),
        cos(dot(p,vec2(16.,12.))+t*.7)+sin(dot(p,vec2(-12.,13.))-t));
      return pow(max(0.,1.-abs(c.x*c.y)*1.3),6.);
    }`;
  function material(extra,vs,fs,transparent=false){
    return new T.ShaderMaterial({uniforms:{tm:clock,...extra},side:T.DoubleSide,
      depthWrite:!transparent,transparent,forceSinglePass:true,
      vertexShader:`uniform float tm; varying vec3 vPos; varying vec2 co; ${vs}`,
      fragmentShader:`uniform float tm; varying vec3 vPos; varying vec2 co; ${caustics}
      ${fs.slice(0,fs.lastIndexOf('}'))}
      #include <colorspace_fragment>
      }`});
  }
  const vert=`void main(){co=uv;vPos=(modelMatrix*vec4(position,1.)).xyz;
    gl_Position=projectionMatrix*viewMatrix*vec4(vPos,1.);}`;
  // A back-lit diffusion panel and the rippling underside of the water.
  const back=material({},vert,`
    void main(){
      float y=co.y, x=vPos.x-.25*(1.-y);
      float sun=sin(13.*x+tm*.63)+.6*sin(23.*x-tm*.4)+.5*cos(38.*x+tm);
      float beam=.55+.165*sun+.04*sin(x*137.+tm);
      float shimmer=lattice(vec2(x,vPos.y*.43),tm*.47);
      float shade=1.-.65*pow(abs(2.*co.x-1.),2.);
      vec3 c=mix(vec3(.002,.023,.071),vec3(.013,.45,.5),y*y);
      c+=vec3(.036,.49,.5)*(beam*beam*.57+shimmer*.052)*y;
      c+=vec3(.23,.84,.85)*pow(y,8.)*(beam*.96+shimmer*.48);
      gl_FragColor=vec4(c*shade,1.);
    }`);
  obj(root,new T.PlaneGeometry(3.54,1.724),back,0,1.514,2.756);
  const surf=material({},`
    void main(){
      co=uv;vPos=(modelMatrix*vec4(position,1.)).xyz;
      vPos.y+=.008*sin(vPos.x*16.+tm)*cos(vPos.z*13.-tm*2.)+.004*sin(21.*vPos.z+tm);
      gl_Position=projectionMatrix*viewMatrix*vec4(vPos,1.);}`,`
    void main(){
      float s=lattice(vPos.xz,tm*.64);
      float wave=sin(56.*vPos.z+sin(22.*vPos.x+tm)+tm*1.44);
      gl_FragColor=vec4(mix(vec3(.017,.27,.27),vec3(.38,1.74,1.62),.47*s+.22*wave+.23),1.);
    }`);
  obj(root,new T.PlaneGeometry(3.5,1.04,78,22),surf,0,2.33,2.22).rotation.x=PI/2;
  // A single draw per planted landscape. Plant tips sway in proportion
  // to their distance along the stem. Everything uses the same caustics.
  const garden=geometry();
  const floor=(x,z)=>.742+.1*(z-1.72)+.052*sin(5*x+z)*sin(5*z+2*x)+.064*x*x*(z-1.8);
  garden.patch(96,34,(u,v)=>{
    const x=(u-.5)*3.516,z=1.699+v*1.08;
    return [V(x,floor(x,z)+.009*rnd()*min(1,v*32),z),C(0xf5d697).multiplyScalar(.67+.5*rnd()),0,1];
  });
  garden.patch(96,1,(u,v)=>{
    const x=(u-.5)*3.516,z=1.692;
    return [V(x,mix(.618,floor(x,z),v),z),C(0xb28756).multiplyScalar(.38+.4*rnd()),0,1];
  });
  function boulder(x,y,z,w,h,d,color,rough){
    const a0=rnd()*TAU;
    garden.patch(rough?13:6,rough?9:4,(u,v)=>{
      const a=u*TAU,b=PI*v;
      const f=sin(b)*(1+.113*sin(3*a+a0+b*4)+.064*cos(a*6-b));
      const p=V(x+w*(cos(a)*f-.13*cos(b)),y+h*(cos(b)+.065*cos(3*a)*f),z+d*sin(a)*f);
      const tint=C(color);
      if(rough&&cos(b)>.52+.33*sin(a*3))tint.lerp(C(0x6e9c46),.64);
      return [p,tint.multiplyScalar((.75+.35*rnd())*(.68+.3*cos(b)))];
    });
  }
  const stone=[0x5c7680,0x3c5c66,0x5d6360,0x726549,0x748578];
  for(let j=0;j<530;j++){
    const x=(rnd()-.5)*3.38,z=1.735+rnd()*.77,w=.006+.029*pow(rnd(),3);
    boulder(x,floor(x,z),z,w,w*.7,w*.8,pick([...stone,0xdfb378,0xf7e4ca]),false);
  }
  for(let s of [-1,1])for(let i=0;i<31;i++){
    const z=2.14+rnd()*.39,x=s*(.67+rnd()*.87);
    const r=(.046+.152*rnd())*(.49+.5*abs(x));
    boulder(x,floor(x,z)-.014,z,r,.1+r*rnd()*1.8,r*.8,pick(stone),true);
  }
  // Carved old roots grow up behind the fish path.
  function branch(points,w){
    const curve=new T.CatmullRomCurve3(points.map(a=>V(...a)));
    const frame=curve.computeFrenetFrames(24,false);
    garden.patch(11,24,(u,v)=>{
      const i=Math.round(24*v),a=u*TAU;
      const r=w*(1-v*.98)*(1+.17*cos(5*a-v*4)+.1*sin(3*a+v*8));
      const p=curve.getPointAt(v).addScaledVector(frame.normals[i],cos(a)*r).addScaledVector(frame.binormals[i],sin(a)*r);
      return [p,C(0x8d5031).multiplyScalar(.7+.28*sin(5*a-v)+rnd()*.2)];
    });
  }
  branch([[1.53,.88,2.43],[1.15,1.2,2.43],[1.02,1.48,2.47],[.71,1.61,2.44],[.45,1.87,2.47]],.154);
  branch([[1.17,1.19,2.44],[1.28,1.52,2.49],[1.21,1.78,2.5],[1.26,2.08,2.48]],.103);
  branch([[1.06,1.39,2.48],[.84,1.34,2.35],[.56,1.45,2.38],[.34,1.42,2.41]],.054);
  branch([[.81,1.55,2.48],[.81,1.83,2.43],[.74,1.98,2.45]],.037);
  branch([[-1.62,.91,2.52],[-1.1,1.15,2.45],[-.84,1.36,2.54],[-.62,1.41,2.58],[-.4,1.58,2.53]],.09);
  const greens=[0x71bd27,0xbdda37,0x45b461,0x148b5e,0x437c22,0x78d564],red=[0xe76736,0xec8f28,0xb03143];
  function lily(base,dir,h,spread,width,tint,wave=0){
    const side=V(-sin(dir),0,cos(dir));
    garden.patch(4,8,(u,v)=>{
      const edge=abs(u*2-1),r=spread*v*v+.009*wave*sin(8*v);
      const p=base.clone().addScaledVector(side,(u-.5)*width*pow(sin(v*PI),.67)*(1+.17*wave*sin(21*v)));
      p.x+=r*cos(dir);p.z+=r*sin(dir);p.y+=h*v+width*edge*.18*sin(v*PI);
      p.z=min(2.738,max(1.71,p.z));p.x=min(1.721,max(-1.721,p.x));
      const c=C(tint).multiplyScalar((.19+v*.91)*(1-.19*edge));
      if(u===.5)c.lerp(C(0xe7f765),.068);
      return [p,c,v*v*min(1,h*2),2];
    });
  }
  for(let i=0;i<75;i++){
    const x=pick([-1,1])*(.35+rnd()*1.32),z=2.43+rnd()*.225;
    const y=floor(x,z),h=(.12+.61*rnd())*abs(x);
    for(let j=0;j<8;j++)lily(V(x,y,z),TAU*rnd(),min(2.255-y,h*(.5+rnd()*.7)),rnd()*.235,.027+.084*rnd(),pick(greens),1);
  }
  for(let i=0;i<220;i++){
    const x=(rnd()-.5)*3.35,z=1.762+rnd()*.73;
    if(abs(x)<.67&&z<2.21)continue;
    const y=floor(x,z),h=(.055+.2*rnd())*min(1,abs(x)*.69);
    const palette=(x<-.72&&x> -1.17&&z>1.98||x>1.46&&z>2.11)?red:greens;
    for(let j=0;j<6;j++)lily(V(x,y,z),TAU*rnd(),min(h*(.56+rnd()),z<2?.134:.36),rnd()*.13,.035+.043*rnd(),pick(palette));
  }
  // Low epiphytes follow the forks of the old roots.
  for(const [x,y,z,n] of [[1.14,1.31,2.41,63],[.76,1.63,2.42,39],[-.9,1.31,2.49,46],[-1.32,1.15,2.36,36]]){
    for(let i=0;i<n;i++)lily(V(x+rnd()*.1-.05,y+rnd()*.12-.066,z+rnd()*.09-.046),
      rnd()*TAU,.036+rnd()*.09,.025+rnd()*.117,.032+rnd()*.027,pick(greens));
  }
  const terrain=material({},`
    attribute vec3 tint;attribute vec2 wet;
    varying vec3 pigment,N; varying float kind;
    void main(){
      co=uv;kind=wet.y;N=normal; pigment=tint;vPos=position;
      vPos.x+=wet.x*.017*sin(tm*1.28+vPos.x*4.+vPos.y*1.6);
      gl_Position=projectionMatrix*viewMatrix*vec4(vPos,1.);
    }`,`
    varying vec3 pigment,N; varying float kind;
    void main(){
      float ray=lattice(vPos.xz+vPos.y*.26,tm*.63);
      float up=abs(dot(normalize(N),normalize(vec3(.4,1.,-.48))));
      float grain=fract(512.24*sin(dot(floor(vPos*495.),vec3(32.,59.,12.))));
      vec3 c=pigment*vec3(.7,1.09,1.07)*(.39+.86*up)*(.8+grain*.35);
      if(kind>1.5)c*=1.22+.097*sin(co.y*49.+abs(co.x-.5)*6.);
      c*=.69+.64*ray;
      c+=ray*vec3(.01,.045,.06);
      c=mix(c,vec3(.01,.22,.28),max(0.,vPos.z-2.1)*.38);
      gl_FragColor=vec4(c,1.);
    }`);
  obj(root,garden.finish(),terrain);
  // Fish have a lathed spine, paired fins and a fan tail. The oscillation
  // travels down the spine, with higher amplitude towards the tail.
  function shape(type){
    const g=geometry(),koi=type===0,fan=type===1,tiny=type>=3;
    const deep=koi?.143:fan?.212:tiny?.107:.226;
    const red=C(koi?0xff4414:fan?0xff740c:type===2?0xffbb28:type===3?0xfd351c:0xffc90e);
    const ivory=C(0xfff6db),black=C(0x19172b),cyan=C(0x2eefff);
    g.patch(tiny?23:58,tiny?16:34,(u,v)=>{
      const a=TAU*v,h=cos(a),r=pow(sin(PI*u),.6)*(1.33-.91*u+.08*cos(4*PI*u));
      const b=.019*sin(5*u);
      const p=V(.409-u*.75,b+h*r*deep,sin(a)*r*deep*(tiny?.63:koi?.76:.57));
      let tint;
      if(koi){
        const splashes=sin(25*u+.83*sin(4*a))+.39*cos(4*a-19*u)+.26*sin(48*u+6*a);
        tint=h>-.5&&splashes>.08?red:ivory;
        if(u>.25&&h>-.38&&sin(18*u+2*a)+cos(5*a+u*29)>1.16)tint=black;
      }else if(fan)tint=h<-.4+.22*sin(16*u)?ivory:red;
      else if(type===2)tint=cos(32*u+2*h)>.56&&u>.22?black:h<-.4?ivory:red;
      else if(type===3)tint=h<-.04?(u>.4?red:ivory):h<.36?cyan:C(0x1d4674);
      else tint=abs(h)<.14?C(0x5b361c):red;
      return [p,tint.clone().multiplyScalar(.79+.22*h+.085*sin(a*3)),0,0];
    });
    const lip=fan?.61:koi?.45:.38;
    for(const side of [-1,1]){
      // fluted tail lobes
      g.patch(9,19,(u,v)=>{
        const a=side*(.008+v*lip*1.92);
        const r=(.202+.177*v*v+.025*sin(v*9.))*(fan?1.3:koi?1.01:.76)*u;
        const c=(fan?red:ivory).clone().lerp(fan?ivory:red,.24+u*.52);
        const p=V(-.294-r*cos(a),-.021+sin(a)*r*.78+side*.029*v,side*r*(fan?.218:.036));
        return [p,c,u,1];
      });
      g.patch(8,13,(u,v)=>{
        const p=V(.17-u*(.209-.101*v),-.038-u*(.048+.115*v),side*(deep*(koi?.43:.29)+u*.128));
        return [p,red.clone().lerp(ivory,.79*u),u,2];
      });
      // Sclera, iris, pupil, and specular catchlight.
      for(const [r,z,c,dx,dy] of [[.035,0,black,0,0],[.029,.0055,C(0xffbe56),0,0],[.021,.0105,black,.003,.001],[.007,.016,ivory,.008,.01]]){
        const scale=r*(tiny?.8:1);
        g.patch(tiny?7:13,tiny?5:8,(u,v)=>{
          const a=u*TAU,b=v*PI;
          return [V(.298+dx+scale*cos(a)*sin(b),deep*.22+dy+scale*cos(b),side*(deep*.723*(koi?.76:tiny?.63:.57)+z+scale*.31*sin(a)*sin(b)-.19*scale*cos(a)*sin(b))),c,0,3];
        });
      }
    }
    if(!tiny)g.patch(18,7,(u,v)=>{
      const a=u*TAU,b=v*PI;
      return [V(.402+.015*cos(a)*sin(b),-.004+.009*cos(b),.021*sin(a)*sin(b)),
        C(v>.39&&v<.62?0x6d321b:0xd87544),0,3];
    });
    g.patch(22,6,(u,v)=>{
      const r=pow(sin(u*PI),.46),x=.134-.32*u-.104*v,q=(.409-x)/.75;
      const spine=pow(sin(q*PI),.6)*(1.33-.91*q+.08*cos(4*PI*q));
      return [V(x,deep*(spine-.059+r*(v*.583))+.019*sin(q*5.),0),red.clone().lerp(ivory,v*.59),v,1];
    });
    return g.finish();
  }
  const species=Array.from({length:5},(_,i)=>shape(i));
  const fish=[],focus=V(0,1.36,2);
  function school(type,count,length,x,y,z,w,h,d,start,pace){
    for(let i=0;i<count;i++){
      const phase={value:0};
      const coat=material({...lakeFishDetail.uniforms,phase},`
        ${lakeFishDetail.motion}
        attribute vec3 tint;attribute vec2 wet;
        uniform float phase;
        varying vec3 pigment,N; varying float kind;
        void main(){
          co=uv;kind=wet.y;pigment=tint;
          vec3 p=position;
          vec3 flex=fishStroke(.42-p.x,phase);
          mat2 turn=mat2(cos(flex.z),-sin(flex.z),sin(flex.z),cos(flex.z));
          p.xz=vec2(p.x+flex.y,flex.x)+turn*vec2(0.,p.z);
          vec3 n=normal;n.xz=turn*n.xz;N=mat3(modelMatrix)*n;
          if(kind>1.5&&kind<2.5)p.y+=wet.x*.051*sin(phase*.69);
          vPos=(modelMatrix*vec4(p,1.)).xyz;
          gl_Position=projectionMatrix*viewMatrix*vec4(vPos,1.);
        }`,`
        ${lakeFishDetail.shader}
        varying vec3 pigment,N; varying float kind;
        void main(){
          vec3 n=normalize(N);vec3 eye=normalize(cameraPosition-vPos);
          if(dot(n,eye)<0.)n=-n;
          float gloss=pow(max(0.,dot(n,normalize(eye+vec3(.1,1.,-.3)))),11.);
          vec3 c=pigment*(.99+.65*n.y);
          if(kind<.5){
            vec2 p=co*vec2(34.,27.);p.x+=mod(floor(p.y),2.)*.5;
            float a=length(fract(p)-vec2(.25,.5));
            float scale=smoothstep(.36,.56,a)*smoothstep(.18,.28,co.x);
            vec3 grain=fishScales(co*vec2(29.,24.));
            float mask=fishHD*smoothstep(.18,.28,co.x)*(1.-smoothstep(.019,.052,fwidth(co.x)));
            c*=1.-.21*scale+mask*(.92*(grain.b-.54)+.132*grain.g);
            c+=vec3(.26,.36,.32)*gloss*(.28+scale*.85);
          }else if(kind<2.5){
            vec3 rib=texture2D(finField,co.yx).rgb;
            c*=mix(.8+.24*sin(co.y*62.),.62+.64*rib.x+.18*rib.y,fishHD);
          }
          else c=pigment;
          c*=1.+.19*lattice(vPos.xy,tm*.64);
          gl_FragColor=vec4(c,1.);
        }`);
      const mesh=obj(root,species[type],coat);mesh.scale.setScalar(length*(count>1?.71+rnd()*.39:1));
      const f=count>1?rnd()-.5:0,fy=count>1?rnd()-.5:0;
      const theta=i*.72+start*12;
      const pose=(t,out)=>{
        const a=start+t*pace+.085*f+.053*(i-(count-1)*.5);
        out.set(x+(w+.22*f)*cos(a)+.13*f,y+h*sin(1.5*a+.5*start)+.19*fy+.026*sin(3*a+theta),
          z+d*sin(a)+.088*fy+(type===0?.09:type===1?.054:0)*cos(a));
      };
      fish.push({mesh,phase,pose,theta,type});
    }
  }
  school(0,1,.676,0,1.473,2.085,1.065,.123,.108,1.17,.252);
  school(1,1,.474,.01,1.123,2.011,.966,.053,.092,3.86,.349);
  school(2,1,.41,.03,1.89,2.108,1.259,.104,.124,4.17,.286);
  school(3,9,.15,.03,1.681,2.252,.85,.065,.092,3.26,.564);
  school(4,7,.126,0,2.093,2.004,1.15,.057,.114,1.76,.551);
  const glass=material({},vert,`
    void main(){
      vec3 ray=normalize(vPos-cameraPosition);
      float glint=pow(1.-abs(dot(normalize(cross(dFdx(vPos),dFdy(vPos))),ray)),3.);
      float sceneGlow=.012+.12*glint+.045*pow(co.y,5.);
      float u=ray.x*1.2+.14*ray.y-.048;
      float window=step(.12,abs(u))*step(abs(u),.47)*step(.012,abs(mod(u,.084)-.042))*step(.015,abs(ray.y))*smoothstep(-.18,.23,ray.y);
      vec3 c=vec3(.19,.79,.94)*(sceneGlow+window*(.011+.043*max(0.,ray.y)));
      float stripe=.02*pow(max(0.,sin(ray.x*38.+ray.y*9.)),9.)*co.y;
      gl_FragColor=vec4(c+stripe,.064+.09*glint);
    }`,true);
  // Direction-dependent reflection, kept faint so the fish retain contrast.
  glass.blending=T.CustomBlending;glass.blendSrc=T.OneFactor;glass.blendDst=T.OneMinusSrcAlphaFactor;
  const pane=obj(root,new T.PlaneGeometry(3.499,1.699),glass,0,1.511,1.692);
  pane.renderOrder=3;
  for(const s of [-1,1]){
    const p=obj(root,new T.PlaneGeometry(1.037,1.699),glass,s*1.753,1.511,2.22);
    p.rotation.y=PI/2;p.renderOrder=3;
  }
  // Analytic bubbles and suspended plankton drawn in one billboard batch.
  const seeds=[],centres=[];
  for(let i=0;i<470;i++){
    const stream=i<122;
    seeds.push(rnd(),rnd(),stream?1:0);
    centres.push(stream?pick([-1.22,.79,-.37])+rnd()*.032:rnd()*3.32-1.66,
      rnd(),stream?2.14+rnd()*.15:1.755+rnd()*.83);
  }
  const motes=new T.BufferGeometry();
  motes.setAttribute('position',new T.Float32BufferAttribute(centres,3));
  motes.setAttribute('seed',new T.Float32BufferAttribute(seeds,3));
  const foam=new T.Points(motes,new T.ShaderMaterial({uniforms:{tm:clock},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      attribute vec3 seed;uniform float tm; varying vec2 alpha;
      void main(){
        float age=fract(position.y+tm*mix(.021,.14,seed.z)*(.76+seed.x*.51));
        vec3 p=position;p.y=.82+age*1.5;
        p.x+=.044*sin(age*12.+tm*.64+seed.y*6.2832)+.053*age;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        gl_PointSize=max(1.,(1.+seed.y*2.+seed.z*(3.+seed.x*16.))*projectionMatrix[1][1]/gl_Position.w);
        alpha=vec2(seed.z,smoothstep(.0,.12,age)*smoothstep(0.,.14,1.-age)*(.2+.69*seed.x));
      }`,
    fragmentShader:`
      varying vec2 alpha;
      void main(){
        vec2 p=2.*gl_PointCoord-1.;float r=length(p);
        float f=1.-smoothstep(.68,1.,r);
        float rim=.52*smoothstep(.33,.85,r)*f;
        float spot=1.-smoothstep(.04,.38,length(p-vec2(.31,-.36)));
        gl_FragColor=vec4(.56,1.,.95,mix(f*.66,rim+spot,alpha.x)*alpha.y);
      }`}));
  foam.frustumCulled=false;foam.renderOrder=2;root.add(foam);
  const v=V(0,0,0);
  // Allocate one swimming lane per displayed catch. Reusing the same record
  // leaves the phase and GPU buffers intact across inventory changes.
  let display=[];
  const levels=[1.654,1.292,2.012,1.476,1.103,1.837];
  function setCatch(records){
    const next=records.slice(-6);
    const stale=new Set(display);
    const used=new Set();
    display=next.map(r=>{
      const old=display.find(f=>stale.has(f)&&f.id===r.id&&f.seed===r.seed&&f.species===r.species&&f.cm===r.cm);
      if(!old)return null;
      stale.delete(old);
      used.add(old.lane);
      return old;
    });
    for(const f of stale)f.dispose();
    for(let i=0;i<display.length;i++){
      if(display[i])continue;
      const r=next[i],model=createPrizeFish(kit,r);
      const lane=levels.findIndex((_,n)=>!used.has(n));
      used.add(lane);
      const size=min(.545,max(.242,.181+r.cm*.00615));
      const width=lane===4?.832:1.025+.137*sin(lane*4.7);
      const speed=.29+(1.-size)*.16+.039*cos(r.seed);
      // Leave room behind the glass for the outspread fins of offshore fish.
      const depth=r.species===52||r.species===50?2.015:r.species>=33?1.913:1.849;
      const start=clock.value;
      const phase=(lane%2?PI:0)+[-.138,.473,.591,-.657,-.798,.086][lane];
      function pose(t,out){
        const a=(t-start)*speed+phase,b=sin(a);
        out.set(width*b,levels[lane]+.045*sin(3*a+.63*lane),
          depth+.151*b*b-.054*cos(a));
      }
      const f={...model,pose,lane,id:r.id,species:r.species,seed:r.seed,cm:r.cm};
      f.root.scale.setScalar(size);
      root.add(f.root);
      display[i]=f;
    }
    fishPose(clock.value);
  }
  function fishPose(t){
    let subject=fish[0].mesh;
    for(const f of display){
      const o=f.root;
      f.pose(t,o.position);f.pose(t+.08,v);v.sub(o.position);
      o.rotation.set(0,-Math.atan2(v.z,v.x),Math.atan2(v.y,hypot(v.x,v.z))*.41,'YXZ');
      f.update(t);
      subject=o;
    }
    focus.set(.29,0,0).applyQuaternion(subject.quaternion).multiplyScalar(subject.scale.x).add(subject.position);
  }
  function update(t,dt,night,lightweight){
    clock.value=t;
    for(const f of fish){
      const o=f.mesh;
      f.pose(t,o.position);f.pose(t+.08,v);v.sub(o.position);
      o.rotation.set(0,-Math.atan2(v.z,v.x),Math.atan2(v.y,hypot(v.x,v.z))*.48,'YXZ');
      f.phase.value=t*(f.type>=3?12:6)+f.theta;
    }
    fishPose(t);
    motes.setDrawRange(0,lightweight?188:470);
  }
  update(0,0,0,false);return {update,focus,root,setCatch};
};
})();
