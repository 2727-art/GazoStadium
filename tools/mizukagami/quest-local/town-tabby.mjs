// Town companion. Local coordinates are twice a kitten's size in field pixels.
const {sin, cos, PI, max, min} = Math;
// Same coat order as the pier and lake. Keep the pale markings and eye
// colours readable when the whole kitten is only 24 pixels tall.
const snow = '#fffaf0', cream = '#fff1d8', midnight = '#212337';
const white = {
  outline:'#61525c', light:'#ffffff', rim:'#ecf8ff', main:'#f5f2ec', shadow:'#a6afc2',
  bib:snow, paw:snow, pad:'#cbccdb', muzzle:snow, tip:snow, iris:'#65caff'
};
const black = {
  outline:'#11101e', light:'#61596b', rim:'#8592b2', main:midnight, shadow:'#12111f',
  bib:'#393043', paw:'#36364c', pad:'#1a1826', muzzle:'#403447', tip:'#47445a', iris:'#ffbf32'
};
const coats = [
  {outline:'#542916', light:'#ffdc90', rim:'#ffe6ca', main:'#f79033', shadow:'#ab471e',
    stripe:'#963e19', bib:'#ffe7bd', paw:cream, pad:'#e1bb90', muzzle:cream, tip:cream, iris:'#eca143'},
  white, black,
  {...white, outline:'#342d37', light:'#e2e2df', rim:'#c6d9ed', main:'#a4a4b1', shadow:'#58566b',
    stripe:'#39333d', tip:'#444150', iris:'#bfd65c'},
  {...white, outline:'#492a29', calico:true, iris:'#bfc050'},
  {...black, tuxedo:true, paw:snow, bib:snow, muzzle:snow, pad:'#bcc6d5', iris:'#46d99b'}
];
const curves = new Map();
function shape(c, data, fill, border, width = 1.6) {
  if (!curves.has(data)) curves.set(data, new Path2D(data));
  const path = curves.get(data);
  if (border) { c.strokeStyle = border; c.lineWidth = width; c.stroke(path); }
  if (fill) { c.fillStyle = fill; c.fill(path); }
  return path;
}
function oval(c, x, y, w, h, fill, border) {
  c.beginPath();
  c.ellipse(x, y, w, h, 0, 0, 2*PI);
  if (border) { c.lineWidth = 1.8; c.strokeStyle = border; c.stroke(); }
  c.fillStyle = fill;
  c.fill();
}
function shade(c, x, y, r, light, mid, base) {
  const g = c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,light);
  g.addColorStop(.64,mid);
  g.addColorStop(1,base);
  return g;
}
function ease(v) {
  v = min(1,max(0,v));
  return v*v*(3-2*v);
}

// The tail curls down beside the haunch as the kitten sits. Stripe bands
// and the pale tip follow the same curve, even when facing away.
function tail(c, side, back, sit, sway, twitch, pelt, tuft) {
  const {outline,main,light,stripe,calico,tip}=pelt;
  c.save();
  if (side) c.scale(-1,1);
  c.translate(side ? 12-sit*5 : 4, back ? -11 : -15+5*sit);
  c.rotate((back ? 1.12 : .95)*sit+.08*sway);
  c.scale(1-.24*sit,1-.26*sit);
  c.translate(0,-2*sit);
  const path = new Path2D();
  path.moveTo(0,0);
  path.bezierCurveTo(15,3, 12+4*sway,-17, 18+5*sway,-19+twitch);
  path.quadraticCurveTo(21+5*sway,-21+twitch,22+5*sway,-18+twitch);
  function layer(color,width) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke(path);
  }
  layer(outline,9+tuft);
  layer(calico ? '#e77b25' : main,6.6+tuft);
  c.save();
  c.translate(0,-2);
  layer(light+'87',1.5);
  c.restore();
  if (stripe || calico) {
    c.lineCap = 'butt';
    c.setLineDash(calico ? [11,8] : [3.5,5.2]);
    layer(stripe || midnight,6.7+tuft);
    c.setLineDash([]);
  }
  c.translate(22+5*sway,-18+twitch);
  oval(c,-.6,-.8,3.15+.5*tuft,3.3+.5*tuft,tip);
  c.restore();
}

function head(c, yaw, back, grown, blink, flick, light, pelt, mirrored, gaze, call, profile, meeting) {
  const {outline,main,shadow,stripe,calico,tuxedo,iris,muzzle}=pelt;
  const fur = shade(c,-6,-8,22,light,main,shadow);
  const darkLeft = !mirrored && !back;
  for (const x of [-10,10]) {
    c.save();
    c.translate(x,-5);
    c.scale(Math.sign(x)*(1-.08*grown),1-.13*grown);
    c.rotate((x<0 ? min(0,flick) : -max(0,flick)) - Math.sign(x)*yaw*.14);
    const ear=calico ? ((x<0)===darkLeft ? midnight : '#e57c23') : fur;
    shape(c,'M-7 -3Q-3 -10 3 -14Q6 -14 6 1Z',ear,outline,2);
    c.save();
    if (back) c.globalAlpha *= x>0 ? yaw : 0;
    shape(c,'M-3 -4L3 -11Q4 -8 4 -1Z','#ffaca0','#ac5253',1.3);
    c.restore();
    shape(c,'M-6 -4Q-2 -10 3 -14L-1 -7Z',light);
    c.restore();
  }
  const mask=shape(c,'M-15 0C-15 -16 15 -16 15 0L16 3L14.7 3L15.8 5C10 15 -10 15 -15.8 5L-14.7 3L-16 3Z',fur,outline,2);
  if (stripe) {
    c.save();
    c.translate(4*yaw,0);
    shape(c,'M-8 -9Q-6 -10 -5 -10L-4 -5ZM-2 -11L2 -11L0 -3ZM5 -10L8 -9L4 -5Z',stripe);
    c.restore();
    shape(c,'M-14 -1L-8 1L-15 2ZM-14 4L-8 4L-13 7Z',stripe);
    c.save();
    c.globalAlpha *= 1-yaw;
    shape(c,'M14 -1L8 1L15 2ZM14 4L8 4L13 7Z',stripe);
    c.restore();
  }
  if (calico || tuxedo) {
    c.save();
    c.clip(mask);
    if (calico) {
      c.translate((back ? 5 : 8.3)*yaw,0);
      if (!darkLeft) c.scale(-1,1);
      shape(c,'M-47 -14H-1Q1 -11 -1 -5L-1 -7Q-3 4 -11 4L-17 9H-47Z',
        shade(c,-13,-10,19,'#6b6070',midnight,'#171522'));
      shape(c,'M-3 -14Q4 -12 2 -8L4 -9Q0 4 13 1L18 3H47V-14Z',
        shade(c,8,-10,15,'#ffba53','#e87e2c','#be521a'));
    } else {
      // The white blaze turns with the face. Hide it when looking away.
      c.translate(back ? 30-15*yaw : 8.3*yaw,0);
      shape(c,'M0 -8C-2 -2 -4 3 -10 5L-16 7V14H16V7L10 5C4 3 2 -2 0 -8Z',snow);
    }
    c.restore();
  }
  shape(c,'M-14 -5Q-8 -13 5 -11',null,light,1);
  if (back && !yaw) return;
  c.save();
  // Peek over a shoulder. Only the near eye comes around the cheek.
  if (back) c.globalAlpha *= ease((yaw-.3)/.4);
  c.translate(back ? 16-3.5*yaw : 6.6*yaw,0);
  c.scale(1-.21*yaw,1);
  for (const d of [-1,1]) {
    if (back && d===1) continue;
    c.save();
    if (d>0) c.globalAlpha*=1-profile;
    c.translate(d*6.5+(d<0?2.2*profile:0),1.2);
    c.rotate(-d*.133*grown);
    c.scale(1-.06*grown,1-.21*grown);
    if (blink>.83) shape(c,'M-2.7 0Q0 -2 2.7 0',null,pelt.main===midnight ? '#baa29c' : '#301914',1.65);
    else {
      c.scale(1,1-blink);
      oval(c,0,0,3.1,3.65,'#28181a');
      oval(c,0,.25,2.85,3.35,shade(c,.3,2.6,5.8,'#fffddd',iris,'#342534'));
      oval(c,gaze,-.42,2.16-.54*grown,2.78,'#17121a');
      oval(c,-.95,-1.55,1.04,1.08,'#fff');
      oval(c,1.2,1.4,.46,.46,'#fffeed');
    }
    c.restore();
  }
  // In a nose greeting only the near eye and whiskers remain visible.
  c.translate(back ? 0 : 2.3*yaw+8.8*profile,0);
  if (profile) {
    c.scale(1-.46*profile,1);
    c.beginPath();c.rect(-34,-6,54-17.6*profile,20);c.clip();
  }
  if (back) c.scale(.82,.9);
  shape(c,'M0 3C7 2 10 8 4 10Q0 12 -4 10C-10 8 -7 2 0 3',muzzle);
  if (call>.04) {
    oval(c,0,6.5+call,2*call,2.12*call,'#572233');
    oval(c,0,6.5+2*call,1.29*call,.76*call,'#ff9f9e');
  }
  shape(c,'M-3 6.7Q-1.5 8 0 6Q1.5 8 3 6.7',null,pelt===black ? '#d39691' : outline,.8);
  shape(c,'M-2 4Q0 2.8 2 4Q0 8 -2 4',pelt===black ? '#b57b84' : '#e3857d',outline,1);
  if (profile) {
    c.save();
    c.globalAlpha*=profile;
    shape(c,'M-5 6L-32 4M-5 7L-30 9',null,'#fff4d3da',1);
    c.restore();
    c.globalAlpha*=1-profile;
  }
  // Keep the other cat's face clear of the forward whiskers.
  if(meeting){
    shape(c,'M-5 6L-20 4M-5 7L-18 9',null,'#fff4d3da',.8);
    c.globalAlpha*=1-.84*meeting;
    shape(c,'M5 6L18 4M5 7L16 9',null,'#fff4d3da',.8);
  }else shape(c,'M-5 6L-20 4M-5 7L-18 9M5 6L18 4M5 7L16 9',null,'#fff4d3da',.8);
  c.restore();
}

// Each pair of diagonal paws shares one contact phase. The stride comes
// from distance travelled, so a paused player never leaves the cat trotting.
function leg(c, x, y, swing, lift, side, far, pelt, stance) {
  const {light,main,shadow,paw,pad,outline}=pelt;
  const px = x+(side ? swing*5 : 0);
  const py = y-(side ? 0 : swing*2)-lift*3;
  c.save();
  c.translate(px,py);
  c.lineWidth = 6.1;
  c.strokeStyle = far ? shadow : shade(c,-2,-6,7,light,main,shadow);
  c.beginPath(); c.moveTo(x-px,y-py-8-stance); c.quadraticCurveTo((x-px)*.65-1,-5,0,0); c.stroke();
  oval(c,side ? 1 : 0,0,3.65,2.55,far ? pad : paw,outline);
  if (!far) oval(c,0,-.6,1.9,1.3,pelt===black ? '#514f6b' : '#fffbed');
  c.restore();
}

// Use the same renderer for the player, visitors and the private portrait.
// Keep the canvas rig while the models load and for devices without WebGL 2.
let loading=false,paint3D;
export function drawTabby(c, cat, options) {
  if (cat.coat===-1) return;
  if(!loading){
    loading=true;
    import('./town-kittens.mjs').then(m=>{paint3D=m.makeTownPainter();window.dispatchEvent(new Event('town-model-ready'));})
      .catch(err=>console.warn('街の猫を軽量表示に切り替えます',err));
  }
  if(paint3D){
    try{if(paint3D(c,cat,options))return;}
    catch(err){paint3D=null;console.warn('街の猫を軽量表示に切り替えます',err);}
  }
  const {time,period,season}=options;
  const pelt = coats[cat.coat] ?? coats[0];
  const {main,outline,stripe,calico,bib,paw}=pelt;
  const {x,y,form,moving,stride,idle} = cat;
  const meet=moving||cat.meet?.home ? null : cat.meet;
  const reduced=options.reduced || meet?.reduced;
  const facing=meet&&!reduced&&!meet.waiting ? (meet.side>0?'right':'left') : cat.facing;
  const weight=meet ? (reduced?1:meet.weight) : 0;
  const greeting=reduced ? null : meet;
  const nose=greeting?.nose??0, answer=greeting?.answer??0, touch=greeting?.paw??0;
  const midpoint=(greeting?.gap??28)/2;
  const side = facing==='right' || facing==='left', back = facing==='up';
  const grown = form*.5, scale = .5+.16*grown;
  // A longer leggy stage before the shoulders, bib and tail fill out.
  const young=form===1, adult=form===2;
  const speed=young ? 1.12 : adult ? .83 : 1;
  const night = period==='night';
  const light = night ? pelt.rim : pelt.light;
  const t = reduced ? 0 : time*.001;
  const phase = moving && !reduced ? stride*PI/(12+5*grown) : 0;
  const sit = moving ? 0 : reduced||meet ? 1 : ease((idle-.72)*2.5);
  const step = moving && !reduced ? 1 : 0;
  const bob = step ? -(young ? 2.22 : adult ? 1.17 : 1.86)*sin(phase)**2 : -.45*sin(2.55*t*speed);
  const rest = moving || reduced || meet ? 0 : idle%16;
  const glance = ease((rest-2.25)*2)*ease((4.1-rest)*2) +
    ease((rest-5.25)*2)*ease((9.1-rest)*2);
  // Show a short response between sitting and grooming. Only the chosen
  // silhouette, coat and local animation clocks are needed for a visitor.
  // Use the pair's local reply phase so the listener waits for its turn.
  const beat=meet ? .22+2.02*(greeting?.phase??0) : (rest%8-1.52)*speed;
  const pulse=when=>ease(1-Math.abs(beat-when)*(meet&&adult?2.2:3.25))*(meet?answer:1);
  const attention=meet ? answer : ease(beat*2)*ease((2.5-beat)*2)*(1-.23*grown);
  const first=pulse(.91),second=pulse(1.55),double=first+.82*second*(meet&&adult ? .18 : 1);
  const knead=cat.coat===0 ? 1-.33*grown : 0;
  const nod=pelt===white ? attention*(meet&&young?1-.9*second:1) : 0;
  const hunt=pelt===black ? attention : 0;
  const study=cat.coat===3 ? attention : 0;
  const pat=calico ? double*(1-.29*grown) : 0;
  const call=pelt.tuxedo ? double*(1-.24*grown) : 0;
  const gaze=weight*.49+hunt*sin(beat*3.3)*(meet ? .39 : 1);
  const yaw = side ? .94-.8*glance+.06*nose : (back ? 1 : .9)*glance;
  const washTime = rest-6;
  const wash = ease(washTime*2)*ease((2.45-washTime)*2);
  const groom = wash*(.5-.5*cos(8*washTime));
  const blink = max(wash,1-ease(Math.abs(t%4.67-3.4)*8),1.12*nod,knead*second,nose*(pelt===black ? .32 : .94));
  const flick = -.36*ease(1-Math.abs(t%6.6-1.3)*6)+.44*study*(first-second)-.29*hunt+.3*weight-.28*nose;
  const look = sin(1.8*t*speed)*sit*(1-weight);
  const stance=(young ? 1.85 : grown)*(1-.55*sit);
  let headX = (side ? 11-6*sit : look+glance*(back ? 4 : 2))+1.7*(gaze+attention*knead);
  let headY = (side ? -24 : -27) - (side ? 5 : 2)*sit + bob + 2*groom - stance
    +2.7*nod-1.9*hunt-1.62*call+.96*pat+1.75*touch;
  let tilt=.035*sin(phase)+.075*look+.2*wash+.31*study*sin(beat*3)-.18*attention*knead+.12*pat;
  if(greeting){
    // Aim at the same height even for an adult greeting a kitten.
    const bow=(form-meet.otherForm)*.071;
    tilt+=(bow-tilt)*nose+.13*touch;
    headX+=answer*knead*(adult?2.8:1.25)+hunt*(young?2.1:1);
    headX+=(midpoint/scale-16.42*(1-.12*grown)-headX)*nose;
    headY+=((-12.3-1.2*(form+meet.otherForm))/scale-4.4*(1-.16*grown)-15*bow-headY)*nose;
  }
  c.save();
  c.translate(x,y);
  c.scale(facing==='left' ? -scale : scale,scale);
  c.lineCap = c.lineJoin = 'round';
  const shadow = night || season==='winter' ? '#111325b8' : '#361e12ac';
  c.save();
  c.translate(0,-2);
  c.scale(side ? 1.28 : 1,.38);
  oval(c,0,0,21,21,shade(c,0,0,21,shadow,'#20130e62','#1c121000'));
  c.restore();

  const drawTail = () => tail(c,side,back,sit,(1-.5*nod)*sin(t*2.6*speed)+.38*sin(phase)+.46*pat,
    2*sin(3.4*t*speed)-2.6*hunt,pelt,adult ? 1.52 : 0);
  if (!back) drawTail();
  const width = (side ? 14-3*sit : 11)+(adult ? 1.4 : young ? -.45 : 0);
  const legX = side ? 9-4*sit : 5;
  const stepX = step*sin(phase)*(young ? 1.17 : 1), stepY = step*cos(phase)*speed;
  if (side) for (const d of [-1,1]) leg(c,d*legX,-5,-d*stepX,max(0,-d*stepY),side,true,pelt,stance);

  const coat = shade(c,-5,-24,22,light,main,pelt.shadow);
  oval(c,side ? -2 : 0,-14+bob-stance,width,10+3*sit,coat,outline);
  c.save();
  c.translate(side ? -5 : 0,-14+bob-stance);
  if (calico) {
    c.beginPath();
    c.ellipse(side ? 3 : 0,0,width,10+3*sit,0,0,2*PI);
    c.clip();
    oval(c,-5,-2,8,8,midnight);
    oval(c,6,-4,6,8,'#f99129');
    oval(c,11,5,5,5,midnight);
    oval(c,-8,7,5,5,'#ea7d2e');
  } else if (stripe) {
    if (side) shape(c,'M-6 -8L-4 -9L-4 -1ZM-1 -10L2 -10L1 -2ZM4 -10L7 -10L6 -3Z',stripe);
    else shape(c,'M-10 -3L-4 -2L-10 0ZM10 -3L4 -2L10 0ZM-10 2L-3 3L-9 5ZM10 2L3 3L9 5Z',stripe);
  }
  if (!back) {
    c.translate(side ? 11 : 0,1);
    if (adult) shape(c,'M-7 -5Q0 -12 7 -5L8 3L6 2L4 8L3 6L0 10L-3 6L-4 8L-6 2L-8 3Z',bib);
    else oval(c,0,0,5.7,7.5,bib);
  }
  c.restore();
  const invitation=pelt===black ? (adult ? .3 : young ? .88 : .66)*first : .58*pat+.55*call;
  const offer=meet ? max(touch,invitation) : 0;
  for (const d of [-1,1]) {
    if (d===1 && wash && !back) continue;
    const lift=d>0 ? knead*first+1.43*pat : knead*second;
    const reach=d>0 ? offer : 0;
    const swing=d*stepX+reach*(midpoint/scale-legX-4.65)/5;
    leg(c,d*legX,-2,swing,max(0,d*stepY,back ? 0 : lift,reach*(6.2/scale-2)/3),side,false,pelt,stance);
  }
  c.save();
  c.translate(headX,headY);
  c.rotate(tilt);
  c.scale(1-.12*grown,1-.16*grown);
  head(c,yaw,back,grown,blink,flick,light,pelt,facing==='left',gaze,call,nose,weight);
  c.restore();
  if (back) drawTail();
  if (wash) {
    const restY = back ? -13 : -2;
    const pawY = restY-wash*(restY+20+6*groom), pawX = legX+wash*(back ? 10 : 4);
    c.save();
    if (back) c.globalAlpha *= ease(wash*1.75);
    c.strokeStyle = main;
    c.lineWidth = 5.5;
    c.beginPath(); c.moveTo(legX,back ? -14 : -9);
    c.quadraticCurveTo(pawX+5*wash,-15,pawX,pawY); c.stroke();
    oval(c,pawX,pawY,3.7,2.55+1.15*wash,paw,outline);
    c.restore();
  }
  c.restore();
}
