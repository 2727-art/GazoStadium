'use strict';
window.createLakeLife=function(scene,kit,post,companion){
  const T=THREE, rnd=kit.rng(2103), {sin,cos,max,min,PI}=Math;
  const dummy=new T.Object3D();
  function batch(name,geometry,material,n){
    const group=new T.InstancedMesh(geometry,material,n);
    group.name=name;group.frustumCulled=false;
    group.instanceMatrix.setUsage(T.DynamicDrawUsage);
    scene.add(group);return group;
  }
  function place(group,i,x,y,z,angle,size){
    dummy.position.set(x,y,z);dummy.rotation.y=angle;dummy.scale.setScalar(size);
    dummy.updateMatrix();group.setMatrixAt(i,dummy.matrix);
  }
  // Neighbours accelerate through the same bend a fraction of a beat apart.
  const schools=[[-.2,-6,1.7,1.6],[5,-5.6,2.4,1.9],[-10,-7,3.8,2],
    [6,-17.6,3.66,2.5],[-13.7,-18.3,4.3,4],[13,-16,3.2,2],[-16,-27,2.8,2.77],
    [-17.8,-42.8,1.86,2.24],[-23,-53,4.18,2.19],[-16.1,-58.3,3.76,2.13],
    [-44,-15,3.8,2.62],[-39,-10.4,2.32,1.8],[-26,-10.44,1.65,1.16],
    [-56,-53.1,3.86,1.34],[-59.7,-44.3,2.41,1.04],[-48,-32,1.2,2.3]];
  const fish=schools.flatMap(([x,z,a,b],j)=>Array.from({length:8},(_,k)=>({
    x,z,a:a+rnd()*.9,b:b+rnd()*.9,speed:(j%2?1:-1)*1.2/(a+.4),
    offset:j*1.32+k*.46/a,depth:.19+rnd()*.25,
    size:k===0?.64:.26+rnd()*.25,gold:k===0
  })));
  const minnows=createMinnows(scene,fish.length);
  let nextRise=3,leader=0;
  function swim(t,boat,allowRise=true){
    fish.forEach((f,i)=>{
      const school=i>>3,leaderPhase=1.27*t+school*1.38;
      const surge=leaderPhase-.23*(i%8);
      const a=t*f.speed+f.offset+.108*f.speed*sin(surge);
      const x=f.x+cos(a)*f.a,z=f.z+sin(a)*f.b;
      const dist=Math.hypot(x-boat.x,z-boat.z);
      if(dist<33){
        const dive=max(0,1-dist/2.6);
        const y=max(lakeWorld.ground(x,z)+.1,-f.depth-.62*dive+.055*sin(2*t+i));
        const angle=Math.atan2(f.a*sin(a)*f.speed,-f.b*cos(a)*f.speed);
        const beat=t*(8.1+1.6*sin(i*3.47))+i*1.45+1.15*sin(surge)+dive*1.71;
        const bank=.12*sin(surge)+.052*sin(beat)+.19*f.speed;
        if(y<-.053)minnows.add(f,i,x,y,z,angle,bank,beat,.84+.19*cos(surge)+.19*dive);
      }
      if(allowRise && t>nextRise && i===leader){
        post.ripple(x,z,t,.48);nextRise=t+2.4+rnd()*2;leader=(leader+8)%fish.length;
      }
    });
    minnows.finish();
  }
  const drops=batch('櫂の飛沫',new T.IcosahedronGeometry(),new T.MeshBasicMaterial({color:0xd1f6ff}),72);
  const splashes=Array.from({length:4},()=>({birth:-5}));
  let cursor=0;
  function splash(x,z,t){
    splashes[cursor++%4]={x,z,birth:t};
    dip();
  }
  function dip(speed){
    if(enabled&&audio.currentTime-lastSound>.15){
      const now=audio.currentTime;lastSound=now;
      // splash() also uses this fallback, but a float is not an oar.
      if(speed!==undefined&&shallows.row(speed))return;
      if(returnPhase==='sail')voyage?.dip(now);
      const v=oar.gain;
      v.cancelScheduledValues(now);v.setValueAtTime(.001,now);
      v.linearRampToValueAtTime(.15,now+.057);v.exponentialRampToValueAtTime(.001,now+.55);
    }
  }
  function spray(t,night){
    let n=0;
    for(const p of splashes){
      const age=t-p.birth;
      if(age>.6)continue;
      for(let i=0;i<18;i++){
        const h=.022+age*(1.8+.76*sin(i*7)-4.9*age);
        if(h<=0)continue;
        const d=.035+age*(.58+.55*cos(i*3.1));
        place(drops,n++,p.x+cos(i*2.4)*d,h,p.z+sin(i*2.4)*d,0,.011+.009*sin(i));
      }
    }
    drops.count=n;drops.visible=n>0;
    drops.material.color.setHex(0xd1f6ff).multiplyScalar(1-.6*night);
    drops.instanceMatrix.needsUpdate=true;
  }
  const flies=batch('蛍',new T.IcosahedronGeometry(),new T.MeshBasicMaterial(),152);
  const lights=Array.from({length:80},()=>[rnd()*36-18,rnd()*2+.25,rnd()*6-3]);
  const forestRand=kit.rng(8551);
  for(let i=0;i<72;i++){
    const a=forestRand()*PI*2,r=7+forestRand()*6;
    lights.push([-56+r*cos(a),.24+forestRand()**1.4*1.95,-50+r*sin(a)]);
  }
  const count=4600;
  const rainGeo=new T.BufferGeometry(), rainPos=new T.BufferAttribute(new Float32Array(6*count),3);
  rainGeo.setAttribute('position',rainPos);
  const rain=new T.LineSegments(rainGeo,new T.LineBasicMaterial({
    color:0xd6eaff,transparent:true,opacity:0,depthWrite:false
  }));
  rain.name='小雨';rain.frustumCulled=false;scene.add(rain);
  const seeds=Array.from({length:count},()=>[rnd()*34,rnd()*12,rnd()*34,7+rnd()*3]);
  let rainMix=0;
  function air(t,dt,boat,night,wet){
    const sky=scene.userData.skyBlend;
    if(sky)rainMix=sky.rain;
    else rainMix+=((wet?1:0)-rainMix)*(1-Math.exp(-5*dt));
    const glow=night*(1-rainMix)*T.MathUtils.smoothstep(night,.12,.25);
    flies.visible=glow>.001;
    if(flies.visible){
      lights.forEach(([x,y,z],i)=>{
        const flash=max(0,sin(2*t+i*7)+.16*sin(t*4+i));
        place(flies,i,x+.48*sin(t+i),y+.19*cos(1.4*t+i),z+sin(t*.4+i),0,.023*flash);
      });
      flies.material.color.setHex(0xffe465).multiplyScalar(7*glow);
      flies.instanceMatrix.needsUpdate=true;
    }
    rain.visible=rainMix>.01;
    if(rain.visible){
      rain.material.opacity=rainMix*(.21-.124*night);
      seeds.forEach(([a,b,c,s],i)=>{
        const y=12-(b+t*s)%12;
        const x=T.MathUtils.euclideanModulo(a+t*.87-boat.x,34)-17+boat.x;
        const z=T.MathUtils.euclideanModulo(c-boat.z,34)-17+boat.z;
        const len=min(.024,Math.hypot(x-boat.x,z-boat.z)*.0024);
        rainPos.setXYZ(i*2,x,y,z);rainPos.setXYZ(i*2+1,x-1.45*len,y+s*len,z);
      });
      rainPos.needsUpdate=true;
    }
  }
  // Filtered, independently phased noise bands for near water, far wash and oars.
  let audio,master,scenery,ambient,noise,water,wind,oar,roar,surge,sprayAir,fallsPan,chamber,breach,rumble,soil,plank,enabled=false,lastSound=-1,stride=.25;
  let shallows,recordings,catVoice,levels,fightPan,fightChamber;
  function band(hz,offset,to=ambient){
    const src=audio.createBufferSource(),filter=audio.createBiquadFilter(),gain=audio.createGain();
    gain.gain.value=0;filter.type='bandpass';filter.frequency.value=hz;filter.Q.value=.89;
    src.loop=true;src.buffer=noise;src.connect(filter).connect(gain).connect(to);src.start(0,offset);
    return gain;
  }
  // The closer shore wash and distant wind chime fade together. Both use
  // the audio clock, with no timers running during a pause or after leaving.
  const breeze=kit.rng(15923);
  let near,foam,breath,quietMix=0,nextWave=0,nextChime=0;
  function quiet(amount){
    if(!enabled)return;
    const mix=max(0,min(1,amount));
    if(mix===quietMix)return;
    const now=audio.currentTime;
    if(!near){
      near=audio.createGain();near.gain.value=0;near.connect(ambient);
      foam=band(578,2.08,near).gain;
    }
    if(!quietMix){
      nextWave=now+.18;
      nextChime=now+5+breeze()*5;
    }
    quietMix=mix;
    near.gain.setTargetAtTime(mix,now,.095);
  }
  function ring(at,hz,slide,level,span,to=near,hold=0){
    const osc=audio.createOscillator(),env=audio.createGain();
    osc.frequency.setValueAtTime(hz,at);
    osc.frequency.exponentialRampToValueAtTime(hz*slide,at+span*.46);
    env.gain.setValueAtTime(0,at);
    env.gain.linearRampToValueAtTime(level,at+min(.048,span*.12));
    if(hold)env.gain.linearRampToValueAtTime(level*.71,at+hold);
    env.gain.exponentialRampToValueAtTime(.00001,at+span);
    osc.connect(env).connect(to);osc.start(at);osc.stop(at+span);
    return osc;
  }
  function shore(now){
    if(now>=nextWave){
      const rise=.26+breeze()*.42,crest=.029+.026*breeze();
      nextWave=now+2.1+1.68*breeze();
      foam.cancelScheduledValues(now);
      foam.setValueAtTime(.0001,now);
      foam.linearRampToValueAtTime(crest,now+rise);
      foam.exponentialRampToValueAtTime(crest*.29,now+rise+.44);
      foam.exponentialRampToValueAtTime(.0001,nextWave-.07);
      foam.linearRampToValueAtTime(0,nextWave-.04);
      // Small air pockets in the receding water ring briefly, rising in pitch.
      if(breeze()>.35)ring(now+rise+.12,290+390*breeze(),1.42,.007,.15);
    }
    if(now>=nextChime){
      nextChime=now+19+35*breeze();
      const hz=[784,880,1174.7][Math.floor(3*breeze())],power=.004+.002*breeze();
      ring(now,hz,1,power,2.66);
      ring(now,hz*1.004,1,power*.34,1.94);
      ring(now,hz*2.57,1,power*.14,.72);
    }
  }
  let throat,purrLevel=0;
  // Two breaths in one loop. Each throat pulse excites a short, warm
  // resonance with a little filtered air. Wrap its tail across the seam.
  function makePurr(){
    const rate=16000,r=kit.rng(5171),buf=audio.createBuffer(1,6*rate,rate);
    const samples=buf.getChannelData(0),beats=148;
    for(let i=0;i<beats;i++){
      const a=2*PI*i/beats,breath=sin(2*a+.23*sin(a));
      const offset=.027*sin(2*a)+.004*sin(9*a)+.0028*r();
      const start=Math.round((6*i/beats+offset)*rate);
      const level=(.15+.85*Math.sqrt(Math.abs(breath))+.12*breath)*(.78+.22*r());
      const hz=98+6*breath+10*(r()-.5);
      let air=0;
      for(let j=0;j<rate*.065;j++){
        const t=j/rate,angle=t*2*PI*hz;
        const decay=Math.exp(-73*t),attack=1-Math.exp(-790*t);
        air+=.28*(r()-.5-air);
        const voice=.73*sin(angle)+.31*sin(1.67*angle)+.19*sin(3.69*angle)*decay;
        samples[(start+j)%samples.length]+=level*attack*decay*(voice+1.15*air);
      }
    }
    const source=audio.createBufferSource(),cut=audio.createBiquadFilter(),gain=audio.createGain();
    cut.type='highpass';cut.frequency.value=36;
    gain.gain.value=0;source.buffer=buf;source.loop=true;
    source.connect(cut).connect(gain).connect(levels.cat);source.start();
    return gain.gain;
  }
  function purr(amount){
    if(!enabled)return;
    let next=max(0,min(1,amount));
    if(catVoice.purr(next))next=0;
    if(next===purrLevel)return;
    if(!throat)throat=makePurr();
    throat.setTargetAtTime(.071*next,audio.currentTime,next>purrLevel?.095:.04);
    purrLevel=next;
  }
  // Synthesize each seasonal phrase once. Different loop lengths and stereo
  // positions keep the sounds of the shore, terrace and cabin out of step.
  const phrases=[],gust=kit.rng(90112);
  function phrase(index,side){
    const key=index*2+side;
    if(phrases[key])return phrases[key];
    const rate=16000,span=side?22.13:17.63;
    const buf=audio.createBuffer(1,Math.round(span*rate),rate);
    const data=buf.getChannelData(0),rand=kit.rng(13591+key*751),tau=2*PI;
    const starts=[];
    const {exp,round}=Math;
    function grain(duration,voice){
      const count=round(duration*rate),wave=new Float32Array(count);
      for(let i=0;i<count;i++)wave[i]=voice(i/rate,i/count);
      return wave;
    }
    function strike(at,wave,level){
      const start=round(at*rate);
      for(let i=0;i<wave.length;i++)data[(start+i)%data.length]+=level*wave[i];
    }
    if(index===0){
      if(!side){
        // A sustained, rising call followed by a brief answer in the reeds.
        function chirp(at,length,from,to,level){
          let phase=0;
          const ripple=27+rand()*9;
          strike(at,grain(length,(t,u)=>{
            phase+=tau/rate*(from+(to-from)*u+18*sin(tau*t*ripple)+42*sin(PI*u));
            return min(1,55*t)*min(1,(1-u)*5)*(1-.15*u)*sin(phase);
          }),level);
        }
        for(let at=.36;at<span-1.7;at+=3.3+rand()*3){
          starts.push(at-.33);
          const pitch=.89+.24*rand();
          chirp(at,.35+rand()*.14,1170*pitch,1480*pitch,.018);
          chirp(at+.62,.092,1680*pitch,2350*pitch,.019);
          chirp(at+.736,.16,2230*pitch,1360*pitch,.016);
          const notes=2+rand()*3;
          for(let i=0;i<notes;i++)chirp(at+1.26+i*.127,.093,2770-320*rand(),1770+490*rand(),.007);
        }
      }else{
        // Tiny resonating pockets of air in the stream, in uneven clusters.
        const bubbles=Array.from({length:16},()=>{
          const f=tau*(360+940*rand());
          return grain(.082,t=>sin(f*t*(1+3*t))*exp(-65*t)*(1-exp(-550*t)));
        });
        for(let at=.08;at<span;at+=.02+rand()*.16){
          const v=(.002+.01*rand())*(.72+.28*sin(3.4*at));
          strike(at,bubbles[Math.floor(16*rand())],v);
        }
      }
    }else if(index===1){
      // Strike a glass bell. Each partial is a damped resonator. Reuse
      // the impulse for later strikes instead of rebuilding its long tail.
      const f=tau*(side?1568:1174.66);
      const bell=new Float32Array(round(2.82*rate));
      for(const [partial,level,decay] of [[1,1,2.31],[1.0031,.46,2.31],[2.52,.29,7.51],[4.2,.1,7.51]]){
        const angle=f*partial/rate,r=exp(-decay/rate),a=2*r*cos(angle),b=r*r;
        let prev=0,y=level*r*sin(angle);
        for(let i=1;i<bell.length;i++){
          bell[i]+=y;
          const next=a*y-b*prev;prev=y;y=next;
        }
      }
      for(let i=0;i<rate*.025;i++)bell[i]*=1-exp(-480*i/rate);
      for(let at=side?2.18:.43;at<span-2;at+=6+rand()*4){
        starts.push(at-(side?1.76:.38));
        const v=(side?.012:.021)*(.85+.24*rand());
        strike(at,bell,v);
        if(rand()>.47)strike(at+.17+rand()*.27,bell,v*.32);
      }
    }else if(index===2&&!side){
      // Crickets rub their wings in short, uneven groups of pulses.
      for(let at=.33;at<span-.9;at+=.96+1.95*rand()){
        starts.push(at-.29);
        const f=tau*(2630+535*rand()),v=.01+.006*rand();
        const wing=grain(.053,(t,u)=>sin(PI*u)**2*sin(f*t*(.987+.017*u))*(.82-.18*cos(t*521)));
        const notes=3+rand()*4;
        for(let i=0;i<notes;i++){
          const gap=.071*i+.009*rand();
          strike(at+gap,wing,v*(.88+.12*rand()));
        }
      }
    }else{
      // Thin leaves scrape past one another. In winter, a much shorter
      // high crack excites the low resonance of a log in the fire.
      const leaves=index===2;
      const grains=Array.from({length:16},()=>{
        const f=tau*(leaves?1350+2400*rand():280+610*rand());
        const width=leaves?.058+.080*rand():.016+.041*rand();
        let a=0;
        return grain(width,(t,u)=>{
          a+=.58*(2*rand()-1-a);
          const air=a*(1+.28*sin(t*716));
          return leaves?air*sin(PI*u)**2*(.72+.28*sin(t*f)):
            min(1,u*46)*exp(-5*u)*(.53*sin(t*f*(1-2*t))+1.65*air);
        });
      });
      const pick=()=>grains[Math.floor(rand()*grains.length)];
      for(let at=.17;at<span;at+=rand()*(leaves?.18:side?.31:1.5)+.034){
        const v=leaves?.025*(.56+.44*sin(2.25*at)):(side?.016:.037)*(.59+.58*rand());
        strike(at,pick(),v);
        if(!leaves&&rand()>.5)strike(at+.016+rand()*.045,pick(),v*.58);
      }
    }
    return phrases[key]={buf,starts};
  }
  function playCampShore(owner){
    const {season,time,weather,habitat}=owner;
    const bus=audio.createGain(),sources=[];
    bus.gain.value=0;bus.connect(scenery);
    const buffers=campVoices(owner);
    const now=audio.currentTime;
    function loop(buffer,offset){
      const src=audio.createBufferSource();
      src.buffer=buffer;src.loop=true;src.start(now,offset);
      sources.push(src);return src;
    }
    buffers.forEach(({buf,starts,level},i)=>{
      const pan=audio.createStereoPanner();
      pan.pan.value=(i?.37:-.26)+.24*(gust()-.5);
      const offset=starts.length?starts[Math.floor(gust()*starts.length)]:gust()*buf.duration;
      const voice=loop(buf,offset);
      voice.playbackRate.value=.97+.06*gust();
      const gain=audio.createGain();
      gain.gain.value=level;
      voice.connect(gain).connect(pan).connect(bus);
    });
    function modulate(param,hz,amount){
      const osc=audio.createOscillator(),depth=audio.createGain();
      osc.frequency.value=hz;depth.gain.value=amount;
      osc.connect(depth).connect(param);osc.start(now);sources.push(osc);
    }
    let airBus=bus;
    function airBand(hz,q,volume,period,drift,offset,pulse=0){
      const tone=audio.createBiquadFilter(),gain=audio.createGain();
      tone.type='bandpass';tone.frequency.value=hz;tone.Q.value=q;
      gain.gain.value=volume;
      modulate(tone.frequency,.72/period,hz*drift);
      modulate(gain.gain,1/period,volume*(pulse?.45:.36));
      if(pulse)modulate(gain.gain,pulse,volume*.44);
      loop(noise,(offset+gust())%noise.duration).connect(tone).connect(gain).connect(airBus);
    }
    // The fire and the meal have their own nearby sounds.
    if(season===3)airBand(152,.81,.077*[.76,1,.85,.49][time],6.04,.28,.14);
    if(season===1&&time<2&&weather===0)airBand(2880,9,.023,3.84,.07,.9,10.7);
    if(weather===2){
      airBand(1670,.86,.029,4.56,.19,.32);
      airBand(3780,1.76,.017,3.76,.07,1.26);
    }
    // Weather and seasonal wildlife stay above the water fallback.
    airBus=audio.createGain();airBus.connect(bus);
    if(habitat==='青の深み'){
      airBand(312,.75,.066,5.2,.33,2.31);
      airBand(1180,.83,.034,6.1,.21,.37);
    }else if(habitat==='大渦'){
      airBand(99,.84,.21,4.2,.31,1.31);
      airBand(458,.8,.115,3.46,.22,1.9);
      airBand(2400,.69,.032,2.15,.37,2.9);
    }else if(habitat==='島間の瀬'){
      airBand(496,.87,.089,3.52,.26,2.23);
      airBand(2180,.74,.049,2.31,.41,1.17);
    }else if(habitat==='沈み木の淵')airBand(764,1.08,.039,6.69,.25,1.87);
    else if(habitat==='白砂の浜'){
      airBand(530,.68,.072,4.02,.42,1.27);
      airBand(2280,.8,.029,3.96,.39,.48);
    }else if(habitat==='葦の入江')airBand(1210,.74,.038,3.42,.37,.74);
    const openWater=habitat!=='灯りの浅瀬';
    airBand(openWater?273:346,.92,openWater?.067:.046,2.77,.31,1.21);
    if(habitat==='竜の淵')airBand(143,.65,.117,7.8,.42,3.14);
    if(habitat==='滝下の瀬')airBand(446,.77,.12,5.28,.13,2.77);
    if(openWater)airBand(158,2.8,.056,4.48,.09,2.7);
    bus.gain.setTargetAtTime(campVolume(owner),now,.127);
    return {owner,water:airBus.gain,fade(){
      const t=audio.currentTime;
      bus.gain.setTargetAtTime(0,t,.09);
      sources[0].onended=()=>bus.disconnect();
      for(const source of sources)source.stop(t+.72);
    }};
  }
  function hush(){
    purr(0);
    if(breath){
      breath.cancelScheduledValues(audio.currentTime);
      breath.setTargetAtTime(0,audio.currentTime,.04);
    }
  }
  const last={night:0,eye:{x:0,z:0},water:0,wind:0};
  // Each excursion owns its loops. Fade the whole scene, including the
  // tails of one-shot sounds, before disconnecting it from the lake.
  function sceneMix(random,destination=ambient){
    const buses=[],loops=[],now=audio.currentTime;
    // The room, actions and companion fade together on a scene change,
    // while each still follows its own volume control.
    function channel(to){
      const bus=audio.createGain();
      buses.push(bus);
      bus.gain.value=0;bus.connect(to);
      bus.gain.setTargetAtTime(1,now,.11);
      return {bus,layer:(...args)=>layer(bus,...args)};
    }
    function layer(bus,buf,hz,pan,offset=random()*buf.duration){
      const src=audio.createBufferSource(),gain=audio.createGain(),side=audio.createStereoPanner();
      src.buffer=buf;src.loop=true;loops.push(src);
      let out=src;
      if(hz){
        const filter=audio.createBiquadFilter();
        filter.type='bandpass';filter.frequency.value=hz;filter.Q.value=1.22;
        out=src.connect(filter);
      }
      gain.gain.value=0;side.pan.value=pan;
      out.connect(gain).connect(side).connect(bus);
      src.start(now,offset);
      return gain.gain;
    }
    function fade(){
      const at=audio.currentTime;
      for(const bus of buses)bus.gain.setTargetAtTime(0,at,.07);
      loops[0].onended=()=>buses.forEach(bus=>bus.disconnect());
      for(const src of loops)src.stop(at+.56);
    }
    return {...channel(destination),effects:channel(levels.effects),channel,fade};
  }
  // Distances drive the ambience. Only discrete events need a new voice.
  const eddy=kit.rng(61379);
  let voyage=null,returnPhase='',called=false;
  function makeVoyage(site){
    const {bus,layer,fade,effects}=sceneMix(eddy);
    const hull=layer(noise,196,-.24),wake=layer(noise,936,.28);
    const splash=phrase(0,1).buf,foliage=phrase(2,1).buf;
    const spray=layer(splash,0,.36),leaves=layer(foliage,0,-.46);
    const crackle=layer(phrase(3,1).buf,0,.31);
    // The moving listener already hears each area's water and wind in
    // update(). Carry only the nearby fire and seasonal voices off the pier.
    const berth=site?.mooring,fire=site?.target||berth;
    const volume=berth?campVolume(site):0,bank=[];
    let surf=0,rustle=0;
    if(berth){
      for(const {buf,starts,level} of campVoices(site)){
        if(buf===splash)surf=level;
        else if(buf===foliage)rustle=level;
        else {
          const start=starts.length?starts[Math.floor(eddy()*starts.length)]:undefined;
          bank.push({gain:layer(buf,0,bank.length?.41:-.36,start),level});
        }
      }
      if(site.weather===2)bank.push({gain:layer(noise,3780,.42),level:.017});
      if(site.season===3)bank.push({gain:layer(noise,152,-.27),level:.077*[.76,1,.85,.49][site.time]});
    }
    const bird=audio.createStereoPanner();bird.connect(bus);
    let scenic=false;
    function knock(at,hz,level){
      // Hollow wood, with a shorter, higher attack from the metal fittings.
      ring(at,hz,.88,level,.24,effects.bus);
      ring(at,hz*1.93,.96,level*.58,.089,effects.bus);
      ring(at,hz*5.32,.93,level*.23,.047,effects.bus);
    }
    function dip(at){
      // Keep the gate tied to the actual blade hitting the water.
      knock(at,172+26*eddy(),.008);
      for(let i=0;i<3;i++)ring(at+.12+.077*i+.034*eddy(),340+410*eddy(),1.36,.006,.113,effects.bus);
    }
    function phase(name,long,progress,changed){
      const at=audio.currentTime;
      scenic=long;
      if(changed){
        if(name==='dock'){
          knock(at,121,.034);knock(at+.19,147,.014);
          // A pair of notes from the chime by the cabin, across the water.
          if(scenic){
            ring(at+.29,880,1,.006,1.69,bus);
            ring(at+.72,587.33,1,.008,2.31,bus);
          }
        }else if(name==='enter'){
          knock(at,249,.017);ring(at+.08,282,1.29,.005,.46,effects.bus);
        }else if(name==='home'){
          knock(at,112,.029);knock(at+.095,361,.013);
        }
      }
      if(name==='sail'&&!called&&progress>.17&&progress<.64){
        // A distant, bending waterbird call and a quieter reply. Scheduling
        // starts against route progress, so pausing won't queue more calls.
        called=true;
        bird.pan.setValueAtTime(-.58,at);bird.pan.linearRampToValueAtTime(.46,at+2.32);
        const hz=722-153*last.night,level=(scenic?.009:.005)*(1-.54*rainMix);
        function call(time,pitch,power){
          const voice=ring(time,pitch,1.36,power,.92,bird,.48);
          voice.frequency.exponentialRampToValueAtTime(pitch*1.31,time+.49);
          voice.frequency.exponentialRampToValueAtTime(pitch*1.34,time+.52);
          voice.frequency.exponentialRampToValueAtTime(pitch*.96,time+.76);
          ring(time,pitch*2,1.36,power*.21,.52,bird);
        }
        call(at,hz,level);
        if(scenic)call(at+1.55,hz*.91,level*.54);
      }
    }
    function mix(t,speed,room){
      const at=audio.currentTime;
      const inside=room||returnPhase==='home';
      const speedMix=min(1,Math.abs(speed)/3.3);
      const shore=max(0,1-Math.hypot(last.eye.x+4,last.eye.z+3)/18);
      const travel=returnPhase==='sail'?speedMix:0;
      const air=(1-.39*rainMix)*(scenic?1:.76);
      const breeze=.75+.15*sin(.77*t)+.1*cos(t*2.9);
      const hearth=inside?.88:.16*shore*shore;
      const wash=inside?0:(.56+.44*shore);
      let embers=0,near=0;
      if(berth&&!inside&&(returnPhase==='board'||returnPhase==='boarding'||returnPhase==='sail')){
        const {x,z}=last.eye,d=Math.hypot(x-fire.x,z-fire.z);
        embers=.55*max(0,1-d/12)**2;
        const offPier=returnPhase==='sail'?Math.hypot(x-berth.x,z-berth.z):0;
        near=volume*max(0,1-offPier/18)*(1-shore);
      }
      for(const {gain,level} of bank)gain.setTargetAtTime(near*level,at,.19);
      hull.setTargetAtTime(inside?.061*breeze:(.03+.054*travel)*breeze,at,.125);
      wake.setTargetAtTime(wash*(.016+.042*travel)*(.84+.16*sin(2*t)),at,.11);
      spray.setTargetAtTime(wash*(.4+.84*travel)+surf*near,at,.12);
      leaves.setTargetAtTime(inside?0:max(rustle*near,air*shore*breeze*.62),at,.23);
      crackle.setTargetAtTime(max(hearth,embers),at,.24);
    }
    return {phase,mix,dip,fade,season:site?.season,weather:site?.weather,time:site?.time};
  }
  function homeward(phase,scenic=false,progress=0,site=null){
    const changed=phase!==returnPhase;
    returnPhase=phase;
    if(!phase)called=false;
    if(!phase||!enabled){
      voyage?.fade();voyage=null;
      return;
    }
    if(voyage&&site&&(voyage.season!==site.season||voyage.weather!==site.weather||voyage.time!==site.time)){
      voyage.fade();voyage=null;
    }
    voyage??=makeVoyage(site);
    voyage.phase(phase,scenic,progress,changed);
  }
  // A short voiced trill. Its pitch turns over as the mouth opens and
  // the higher harmonics soften again as the kitten closes its mouth.
  const hearth=kit.rng(83264);
  function trill(rand,soft=false){
    const rate=24000,buf=audio.createBuffer(1,.36*rate,rate),samples=buf.getChannelData(0);
    const pitch=(soft?381:423)+23*rand();
    let a=0,air=0;
    for(let i=0;i<samples.length;i++){
      const t=i/rate,u=i/samples.length,open=sin(PI*u)**2;
      air+=.44*(rand()-.5-air);
      // A quieter, nearly closed-mouth reply rises on its last syllable.
      const glide=soft?99*sin(PI*u)+144*u*u:236*sin(PI*u**.73)-57*u;
      const hz=pitch+glide+11*sin(49*t)+9*sin(155*t)+48*air;
      a+=2*PI*hz/rate;
      const level=sin(PI*u)**.59*(1-.41*u)*(.78+.22*sin(154*t)*(1-open));
      const nasal=.017*sin(a)+.019*sin(2*a)+.007*sin(3*a);
      const bright=.011*sin(3*a)+.005*sin(4*a)+.004*sin(5*a)+.004*sin(6*a);
      samples[i]=level*(soft?.76:1)*(nasal+open*bright*(soft?.36:1)+.006*air);
    }
    return buf;
  }
  function greeting(bus,rate=1,soft=false){
    if(catVoice.say('answer')!==false)return;
    const src=audio.createBufferSource();src.buffer=trill(hearth,soft);
    src.playbackRate.value=rate;
    src.connect(bus);src.start();
  }
  let bedside=null,bedStage='',bedSeconds=0;
  function makeBedside(climate,cat){
    const voice=cat.signature==='call',rate=1.06-.067*cat.form;
    const steps=cat.signature==='nuzzle'?[.49,.915,1.34,1.765]:cat.signature==='pat'?[.915,1.765]:[];
    const waking=cat.signature==='nuzzle'?[5.37,5.805]:cat.signature==='pat'?[5.73,6.31]:[];
    const {bus,layer,fade,effects,channel}=sceneMix(hearth);
    const pet=channel(levels.cat);
    const log=layer(noise,167,-.4),embers=layer(phrase(3,1).buf,0,-.56);
    const chest=pet.layer(noise,525,.12),nose=pet.layer(noise,1090,.2),wool=effects.layer(noise,1840,.08);
    // Outside sounds follow the shore. Keep the cat close and centred.
    const {season:month,weather}=climate||{};
    const winter=month===3,wet=weather===2;
    const twigs=winter?null:layer(phrase(2,1).buf,0,.39);
    const crickets=month===2&&weather===0?layer(phrase(2,0).buf,0,.54,0):null;
    const roof=wet||winter?layer(noise,wet?1780:171,.32):null;
    const outside=[1,.54,.26,.16,.74][weather],song=[.84,.52,.41,.18][month]??.84;
    let birds,bell,drip=audio.currentTime+.57;
    function mix(stage,s,p,previous){
      const now=audio.currentTime;
      const crossed=x=>previous<x&&s>=x&&s-x<.23;
      const pulse=(at,width)=>Math.exp(-(((s-at)/width)**2));
      const dawn=stage==='wake'?min(1,p*2.1):stage==='morning'||stage==='rise'?1:0;
      // The fire is to the left of the bed, birds in the opposite window.
      // Start the first bird at dawn so a long night never skips its call.
      const air=dawn*(outside??(1-.67*rainMix));
      if(dawn&&!birds){
        birds=layer(phrase(0,0).buf,0,.57,0);
        if(month===1&&weather===0)bell=layer(phrase(1,1).buf,0,.35,0);
      }
      birds?.setTargetAtTime(air*song,now,.23);
      bell?.setTargetAtTime(air*.37,now,.3);
      twigs?.setTargetAtTime(air*((month===2?.65:.38)+.1*sin(s*1.7)),now,.31);
      crickets?.setTargetAtTime((1-dawn)*.23,now,.39);
      roof?.setTargetAtTime((wet?.014:weather===3?.036:.021)*(.8+.2*sin(.91*now)),now,.29);
      if(wet&&now>=drip){
        drip=now+.74+1.18*hearth();
        ring(now,572+203*hearth(),.83,.0046,.092,bus);
        ring(now+.14,403+128*hearth(),1.37,.0028,.11,bus);
      }
      if(weather===1&&stage==='wake'&&crossed(1.89)){
        // A low call and its reflection precede the louder terrace birds.
        ring(now,631,1.09,.004,.69,bus,.29);
        ring(now+.41,627,1.08,.0017,.68,bus,.28);
      }
      const fireFade=dawn*(winter?.64:1);
      log.setTargetAtTime((1-.83*fireFade)*(.048+.009*sin(s*2.6)),now,.18);
      embers.setTargetAtTime(.7-.61*fireFade,now,.22);
      let soft=0,inhale=0,exhale=0,content=0;
      if(stage==='settle'){
        // Match the mittens pressing the wool, even when the night is skipped.
        if(voice&&crossed(.91))greeting(pet.bus,rate,true);
        for(const at of steps){
          soft+=pulse(at-.03,.099);
          if(crossed(at))ring(now,145+31*hearth(),.8,.008,.145,effects.bus);
        }
        soft+=.46*(pulse(2.68,.17)+pulse(3.48,.17))+pulse(7.09,.42);
        inhale=1.36*pulse(4.98,.41);
        exhale=1.55*pulse(5.7,.44)+.51*pulse(8.14,.54);
        content=.53+.34*pulse(1.98,1.66)-.51*pulse(5.36,1.1);
      }else if(stage==='sleep'){
        // Match the 2.9 second rise and fall of the sleeping cat's ribs.
        if(!catVoice.sleep(s,previous)){
          const flow=cos(2*PI*s/2.9);
          inhale=.58*max(0,flow);exhale=.78*max(0,-flow);
          content=.13+.39*Math.exp(-s*.52);
        }
      }else if(stage==='wake'){
        inhale=.46*pulse(.42,.37)+pulse(2.55,.49);
        exhale=.7*pulse(1.53,.44)+1.23*pulse(3.86,.68);
        soft=.8*pulse(2.63,.37)+.68*pulse(4.66,.35);
        content=.15+.5*pulse(4.96,1.19);
        for(const at of waking)soft+=pulse(at-.03,.096);
        if(voice&&crossed(5.67))greeting(pet.bus,rate);
      }else if(stage==='morning'){
        content=.29*Math.exp(-s*.24);
      }else if(stage==='rise'){
        soft=pulse(.32,.16);
        if(crossed(.9)){
          ring(now,144,.83,.019,.22,effects.bus);
          ring(now+.069,195,.87,.011,.13,effects.bus);
        }
      }
      chest.setTargetAtTime(.025*inhale+.037*exhale,now,.058);
      nose.setTargetAtTime(.022*inhale+.009*exhale,now,.048);
      wool.setTargetAtTime(.026*soft,now,.027);
      purr(content);
    }
    return {mix,fade,season:month,weather};
  }
  function bedtime(stage,seconds=0,progress=0,climate=null,cat){
    if(bedStage==='sleep'&&stage!=='sleep')catVoice?.wake();
    const previous=stage===bedStage?bedSeconds:-1;
    bedStage=stage;bedSeconds=seconds;
    if(!stage||!enabled){
      if(bedside){bedside.fade();bedside=null;purr(0);}
      return;
    }
    if(bedside&&(bedside.season!==climate?.season||bedside.weather!==climate?.weather)){
      bedside.fade();bedside=null;
    }
    bedside??=makeBedside(climate,cat);
    bedside.mix(stage,seconds,progress,previous);
  }
  // Tiny bubbles on the skin of the fish. Make one seamless bed of short,
  // rising pops instead of allocating an oscillator for every drop.
  const sparks=kit.rng(56910);
  let sizzle=null,campfire=null,campTime=-1;
  function frying(){
    const rate=24000,buf=audio.createBuffer(1,rate*4,rate),samples=buf.getChannelData(0);
    for(let j=0;j<1300;j++){
      const start=Math.floor(samples.length*sparks()),n=72+Math.floor(315*sparks());
      const step=2*PI*(940+4050*sparks())/rate,vol=.005+.029*sparks()**4;
      for(let i=0;i<n;i++){
        const u=i/n,env=min(1,i*.45)*Math.exp(-6*u);
        samples[(start+i)%samples.length]+=vol*env*(sin(step*i*(1+.22*u))+.67*sparks()-.335);
      }
    }
    return buf;
  }
  function campVolume({weather,time}){
    return [.48,.31,.42,.28,.4][weather]*[.98,1,.91,.78][time];
  }
  function campVoices({season,time,weather,habitat}){
    const voices=[],day=time<2,clear=weather===0;
    const reeds=habitat==='葦の入江',woods=habitat==='沈み木の淵';
    const voice=(month,side,level)=>voices.push({...phrase(month,side),level});
    // Wind in the nearby reeds or leaves, then the voices beyond them.
    if(season!==3&&(woods||reeds||season===2))voice(2,1,woods?.81:.52);
    if(day&&(weather<2||weather===4)&&season!==3&&(reeds||woods||season===0))
      voice(0,0,(time===0?1:.54)*(reeds?1:.76));
    if(!day&&clear&&(season===1||season===2))voice(2,0,season===2?.82:.49);
    if(habitat==='灯りの浅瀬'&&season!==3&&clear)voice(1,0,season===1?.77:.38);
    if(habitat==='島間の瀬'||habitat==='白砂の浜')voice(0,1,.76);
    return voices;
  }
  function makeCamp(){
    // During supper the fishing controls are paused. Crossfade to the
    // same moving water bands, even if sound is first enabled at the fire.
    ambient.gain.setTargetAtTime(0,audio.currentTime,.16);
    const {bus,layer,fade,effects}=sceneMix(sparks,scenery);
    const log=layer(noise,177,.24),snap=layer(phrase(3,0).buf,0,.23);
    const embers=layer(phrase(3,1).buf,0,.48),hiss=effects.layer(noise,2940,.06);
    const bubbles=effects.layer(sizzle??=frying(),0,.18),cloth=effects.layer(noise,816,-.04);
    const whiskers=effects.layer(noise,1420,-.38),plate=audio.createStereoPanner();
    plate.pan.value=-.36;plate.connect(effects.bus);
    let shore=null,drop=0,echo=0;
    function mix(s,previous,environment){
      const now=audio.currentTime;
      const {season=1,time=3,weather=0,habitat='灯りの浅瀬'}=environment;
      const old=shore?.owner;
      if(!old||old.season!==season||old.time!==time||old.weather!==weather||old.habitat!==habitat){
        shore?.fade();
        shore=playCampShore({season,time,weather,habitat});
        drop=now+.46;echo=now+2.38;
      }
      const field=habitat!=='灯りの浅瀬'&&shallows.natural;
      shore.water.setTargetAtTime(field?0:1,now,.18);
      if(weather===2&&now>=drop){
        drop=now+.44+sparks()*.89;
        ring(now,668+511*sparks(),.84,.006,.079,bus);
        ring(now+.12,424+260*sparks(),1.58,.005,.086,bus);
      }
      if(!field&&habitat==='竜の淵'&&now>=echo){
        echo=now+13+sparks()*5;
        ring(now,130.8,.72,.0068,4.5,bus,.98);
        ring(now+.64,129.1,.71,.003,5.1,bus,1.04);
        ring(now+1.3,523.25,1.004,.0019,2.7,bus,.31);
      }
      const crossed=q=>previous<q&&s>=q&&s-q<.17;
      const pulse=(q,w)=>Math.exp(-(((s-q)/w)**2));
      const hot=min(1,max(0,(6.28-s)/.6));
      const flame=.44+.56*hot;
      const oil=hot*(.64+.17*sin(6*s)+.15*sin(10.8*s)+.53*pulse(3.15,.16)+.31*pulse(4.63,.09));
      log.setTargetAtTime(flame*(.113+.019*sin(3.8*s)+.013*sin(8.3*s)),now,.06);
      snap.setTargetAtTime(flame,now,.1);
      embers.setTargetAtTime(flame*1.25,now,.1);
      hiss.setTargetAtTime(.033*oil,now,.038);
      bubbles.setTargetAtTime(oil,now,.026);
      // Follow the moving hands, then the brief contact of wood and glaze.
      cloth.setTargetAtTime(.043*pulse(6.4,.26)+.034*pulse(7.97,.28)+
        .03*pulse(9.46,.35)+.04*pulse(10.18,.08)+.031*pulse(11.4,.24),now,.047);
      if(crossed(6.7)){
        ring(now,196,.71,.046,.19,plate);
        ring(now,876,1,.023,.51,plate);
        ring(now,2120,.997,.011,.21,plate);
      }
      if(crossed(8.46)||crossed(8.74)||crossed(11.64)){
        ring(now,934,.95,.019,.085,effects.bus);
        ring(now+.021,1571,.98,.012,.059,effects.bus);
        if(crossed(8.46))ring(now,1207,1,.008,.25,effects.bus);
        if(crossed(11.64))ring(now+.037,287,.86,.019,.081,effects.bus);
      }
      if(crossed(10.38))ring(now,211,.58,.019,.19,effects.bus);
      let mouth=0;
      for(const q of [9.22,10.12,11.04,12.30,12.66]){
        const lick=q>12;
        mouth+=pulse(q,lick?.058:.092);
        if(crossed(q)){
          ring(now,lick?550:244,lick?1.43:.66,.014,lick?.067:.11,plate);
          ring(now+.041,792,1.27,.006,.041,plate);
        }
      }
      whiskers.setTargetAtTime(mouth*.041,now,.021);
      purr(.11*pulse(5.6,.91)+.31*pulse(8.4,.71)+min(.46,max(0,s-11.68)*.49)+.28*pulse(13.18,.49));
    }
    return {mix,fade(){shore?.fade();fade();}};
  }
  function camp(elapsed,environment={}){
    const previous=campTime;campTime=elapsed;
    if(elapsed<0||!enabled){
      if(campfire){
        campfire.fade();campfire=null;purr(0);
        recordings.gain.setTargetAtTime(1,audio.currentTime,.22);
        ambient.gain.setTargetAtTime(under?0:1,audio.currentTime,.13);
      }
      return;
    }
    if(!campfire){
      campfire=makeCamp();
      recordings.gain.setTargetAtTime(.54,audio.currentTime,.22);
    }
    campfire.mix(elapsed,previous,environment);
  }
  // The terrace shares the lake's wind and water. Keep the season, the
  // weather and the near-field cup independent so a change of light
  // doesn't retrigger a call or interrupt a sip.
  const porch=kit.rng(76538);
  let terrace=null,heldDrink=-1,lastSip=0;
  function makeTerrace(){
    const {bus,layer,fade,effects}=sceneMix(porch);
    const brook=layer(phrase(0,1).buf,0,.49),leaves=layer(phrase(2,1).buf,0,-.58);
    const gust=layer(noise,194,-.27),hiss=layer(noise,3010,.42);
    const sleeve=effects.layer(noise,1390,.32),mouth=effects.layer(noise,1700,.02),sigh=effects.layer(noise,590,-.05);
    const rim=audio.createStereoPanner(),eaves=audio.createStereoPanner();
    rim.pan.value=.32;rim.connect(effects.bus);eaves.connect(bus);
    const seasons=[];
    let month=-1,sky=-1,hour=-1,drop=0,call=0,recorded=false;
    let stream=0,foliage=0,low=0;
    function landscape(k,w,at,time){
      if(month!==k||sky!==w||hour!==time||recorded!==shallows.natural){
        recorded=shallows.natural;
        if(!seasons[k]){
          const {buf,starts}=phrase(k,0);
          const pos=starts.length?starts[Math.floor(porch()*starts.length)]:0;
          seasons[k]=layer(buf,0,k===1?.58:-.42,pos);
        }
        if(month>=0&&month!==k)seasons[month].setTargetAtTime(0,at,.14);
        const voice=k===2?[1,.63,1.12,1.2][time]:[1,.72,.5,.09][time];
        seasons[k].setTargetAtTime(recorded&&k===0?0:[.81,.71,.62,.22][k]*[1,.61,.25,.34,.74][w]*voice,at,.17);
        stream=recorded?0:[.77,.53,.39,.24][k]*[1,1.15,.44,.28,.93][w];
        foliage=recorded?0:[.51,.62,.93,.13][k]*[1,.45,.88,.24,.82][w];
        low=[.012,.026,.013,.029,.02][w];
        if(sky!==w){drop=at+.21;call=at+.86;}
        month=k;sky=w;hour=time;
      }
      const water=.74+.23*sin(at*1.87),air=.81+.19*sin(.97*at+sin(at*.73));
      brook.setTargetAtTime(water*stream,at,.19);
      leaves.setTargetAtTime(air*foliage,at,.21);
      gust.setTargetAtTime(air*(k===3?.043:.013)+low,at,.26);
      hiss.setTargetAtTime(w===2?.016*air:k===1&&w===0?.006*(1+.44*sin(at*52)):.001,at,.13);
      if(w===2&&at>=drop){
        // Runoff from the tiles hits the rail, then the water below it.
        drop=at+.18+.71*porch();
        const side=porch()<.5?-1:1;
        eaves.pan.setTargetAtTime(side*(.42+.32*porch()),at,.018);
        ring(at+.026,670+630*porch(),.81,.018,.075,eaves);
        ring(at+.14,446+360*porch(),1.53,.014,.089,eaves);
      }
      if(w===1&&at>=call){
        // The far shore answers a low bird call through the mist.
        call=at+9+6*porch();
        const h=591+72*porch();
        for(const [delay,v] of [[0,.008],[.38,.003]]){
          const voice=ring(at+delay,h,1.16,v,.68,bus,.31);
          voice.frequency.exponentialRampToValueAtTime(h*.97,at+delay+.55);
        }
      }
    }
    function cup(drink,sip,at){
      const crossed=q=>lastSip<q&&sip>=q&&sip-q<.06;
      if(heldDrink!==drink||crossed(.13)){
        // A fingertip brushes the glaze. The hand damps the high partials.
        const hz=[834,742,1018,916][drink],level=heldDrink!==drink?.024:.011;
        ring(at,hz,1,level*.95,.39,rim);
        ring(at,hz*1.008,1,level*.73,.067,rim);
        ring(at,hz*2.42,1,level*.45,.128,rim);
        ring(at,hz*3.76,1,level*.27,.089,rim);
        ring(at,192,.84,level*.95,.121,rim);
      }
      if(!sip){
        if(lastSip)for(const g of [sleeve,mouth,sigh])g.setTargetAtTime(0,at,.035);
        return;
      }
      const pulse=(q,w)=>Math.exp(-(((sip-q)/w)**2));
      const body=[1,.86,1.08,1.04][drink];
      const flow=body*pulse(.547,.069);
      sleeve.setTargetAtTime(.021*(pulse(.16,.066)+.68*pulse(.86,.08)),at,.038);
      mouth.setTargetAtTime(.032*flow*(1+.32*sin(at*69)+.23*sin(at*103)),at,.018);
      sigh.setTargetAtTime(.022*flow+.036*pulse(.72,.073),at,.042);
      if(crossed(.483)){
        // Uneven small bubbles around the rim, opening into a lower,
        // slower resonance as the cup tilts toward the drinker.
        for(let i=0;i<14;i++){
          const u=i*.025+.017*porch();
          ring(at+u,(462-560*u+530*porch())*body,1.23,(.004+.009*porch())*body,.043+.018*porch(),effects.bus);
        }
      }
      if(crossed(.618)){
        ring(at,239*body,.72,.019,.139,effects.bus);
        ring(at+.045,341*body,1.14,.006,.11,effects.bus);
      }
    }
    function mix(k,w,drink,sip,time){
      const at=audio.currentTime;
      landscape(k,w,at,time);cup(drink,sip,at);
    }
    return {mix,fade,get weather(){return sky;}};
  }
  function morning(index,weather=0,drink=0,sip=0,time=0){
    if(index<0||!enabled){
      visitor(null);
      terrace?.fade();terrace=null;
    }else{
      terrace??=makeTerrace();
      terrace.mix(index,weather,drink,sip,time);
    }
    heldDrink=index<0?-1:drink;lastSip=index<0?0:sip;
  }
  // One short, mono phrase at a time, panned with the animal, including
  // during a camera turn. Keep this RNG independent of the morning sounds.
  const wild=kit.rng(38819);
  let guest=null;
  function visitorPhrase(kind,moving,answer){
    const rate=24000,buf=audio.createBuffer(1,rate,rate),wave=buf.getChannelData(0);
    function note(at,duration,power,voice){
      const first=Math.round(rate*at),length=Math.round(rate*duration);
      let a=0,air=0;
      const step=hz=>(a+=2*PI*hz/rate);
      for(let i=0;i<length;i++){
        const t=i/rate,u=i/length;
        air+=.45*(wild()*2-1-air);
        wave[first+i]+=power*min(1,t*250)*min(1,12*(1-u))*voice(t,u,step,air);
      }
    }
    function chirp(at,duration,power,start,rise,fall,trill){
      note(at,duration,power,(t,u,step,air)=>{
        const hz=start+rise*Math.sin(PI*u)-fall*u+trill*sin(183*t)+36*air;
        const a=step(hz);
        return sin(PI*u)**.63*(.94+.06*cos(192*t))*(sin(a)+.13*sin(2*a)+.09*air);
      });
    }
    if(moving){
      if(kind==='king'||kind==='tit'){
        // Alternating downstrokes and lighter upstrokes.
        let low=0,offset=0;
        for(let i=0;i<10;i++){
          const strength=sin((i+.5)*PI/10)*(i%2?.51:1)*(.84+.31*wild());
          const beat=(kind==='king'?.066:.048)*(.84+.28*wild());
          note(offset,beat*1.42,.057*strength,(t,u,step,air)=>{
            low+=.12*(air-low);
            return sin(PI*u)**2*(low+.21*air);
          });
          offset+=beat;
        }
      }else{
        // A soft wake, with a few trapped air bubbles in the receding wash.
        let low=0;
        note(0,.91,.044,(t,u,step,air)=>{
          low+=.19*(air-low);
          return sin(PI*u)*(.74+.26*sin(t*33))*(low+.19*air);
        });
        for(let i=0;i<10;i++){
          const hz=370+wild()*670;
          note(.065*i+.08*wild(),.08,.017*wild(),(t,u,step)=>sin(step(hz*(1+.72*u)))*Math.exp(-4*u));
        }
      }
    }else if(kind==='king'){
      chirp(.02,.263,.019,2310,521,-590,24);
      if(answer)chirp(.39,.154,.013,2760,298,370,19);
    }else if(kind==='tit'){
      for(let i=0;i<(answer?5:3);i++)
        chirp(.121*i+.013*wild(),.088,.013,3370+370*wild(),744,890,99);
    }else if(kind==='duck'){
      // A nasal descending quack, answered by the ducklings.
      function quack(at,length,power){
        note(at,length,power,(t,u,step,air)=>{
          const a=step(254+76*sin(PI*u**.64)-64*u+93*air+14*sin(164*t));
          const reed=.37*sin(a)+.62*sin(2*a)+.97*sin(3*a)+.82*sin(4*a)+.31*sin(5*a)+.21*sin(6*a);
          return sin(PI*u)**.51*(1-.42*u)*((.85+.15*sin(237*t))*reed+.58*air);
        });
      }
      quack(0,.235,.021);
      if(answer)quack(.28,.14,.014);
      chirp(.467,.167,.014,1980,590,280,23);
      if(answer)chirp(.658,.135,.011,2320,437,210,26);
    }else{
      // The otter's soft, voiced chirr breaks into three shorter pulses.
      note(.01,.39,.021,(t,u,step,air)=>{
        const a=step(665+284*sin(PI*u)+18*sin(121*t)+33*air);
        return sin(PI*u)*(.71+.29*sin(t*53))*(sin(a)+.48*sin(2*a)+.23*sin(3*a)+.14*air);
      });
      if(answer)chirp(.46,.202,.013,1350,234,404,46);
    }
    return buf;
  }
  function visitor(kind,phase,level=1,pan=0,reunion=false){
    if(!enabled)kind=null;
    if(guest&&guest.kind!==kind){
      const old=guest,now=audio.currentTime;
      old.bus.gain.setTargetAtTime(0,now,.022);
      for(const src of old.voices)src.stop(now+.14);
      if(!old.voices.size)old.bus.disconnect();
      guest=null;
    }
    if(!kind)return;
    const at=audio.currentTime;
    if(!guest){
      const bus=audio.createGain(),side=audio.createStereoPanner();
      bus.gain.value=0;side.connect(bus).connect(ambient);
      guest={kind,bus,side,voices:new Set(),phase:null,last:-1,next:at+6+wild(),greeted:false};
    }
    const g=guest,changed=g.phase!==phase;
    g.bus.gain.setTargetAtTime(min(1,max(0,level)),at,.034);
    g.side.pan.setTargetAtTime(min(1,max(-1,pan)),at,.049);
    g.phase=phase;
    if(at>=g.answerAt){
      // Use the visitor's clock so leaving the terrace drops the reply.
      if(phase==='notice')catVoice.say('trill');
      g.answerAt=undefined;
    }
    const moving=phase==='arrive'||phase==='leave';
    const answer=changed&&phase==='notice';
    if(moving?!changed:at-g.last<.78||(!answer&&at<g.next))return;
    if(!moving){g.last=at;g.next=at+11+6*wild();}
    const src=audio.createBufferSource();
    src.buffer=visitorPhrase(kind,moving,answer);
    src.playbackRate.value=.96+.08*wild();
    src.connect(g.side);g.voices.add(src);
    src.onended=()=>{
      src.disconnect();g.voices.delete(src);
      if(guest!==g&&!g.voices.size)g.bus.disconnect();
    };
    src.start(at);
    if(answer&&reunion&&!g.greeted){
      g.greeted=true;
      const delay={king:.72,tit:.77,duck:.98,otter:.84}[kind]??.9;
      g.answerAt=at+delay;
    }
  }
  // Near the portal, the low call follows the swimming model in stereo.
  // Use a separate clock from the bite cues. No input or bite is triggered.
  let lastPass=0,echoAt=0,echoing=false;
  let reeds,warble=0,swash,foamHiss,shorePan,canopy,nextCall=0;
  // Occasional two-note woodland calls, with a faint delayed response.
  function forestSound(amount,now,t,night){
    if(amount&&!canopy)canopy=band(764,1.87);
    if(canopy)canopy.gain.setTargetAtTime(.044*amount*(.81+.23*sin(t*.91)+.11*sin(t*1.68)),now,.37);
    if(amount<.24||now<nextCall)return;
    const dusk=night>.73;
    const hz=(dusk?478:1480)*(1+.08*forestRand()),volume=.011*amount*(1-rainMix*.54);
    for(const lag of [0,.46]){
      const loudness=lag?volume*.17:volume;
      ring(now+lag,hz,dusk?.89:1.18,loudness,.29,ambient,.11);
      ring(now+lag+.28,hz*(dusk?.93:1.29),dusk?.76:.86,loudness*.84,.48,ambient,.18);
    }
    nextCall=now+7.6+forestRand()*7;
  }
  // Two envelopes with a small delay, first the low surge and then the
  // receding edge. The nearer bank moves across the stereo field as we turn.
  // Pan the wash by the exposed face of each island. A low rushing
  // sound carries across the reach, the hiss is strongest beside a rock.
  let rush,spume,streamPan;
  function inTheStrait(eye,look,t,now,hushed){
    const strength=hushed?0:lakeWorld.straitMix(eye.x,eye.z)*(1-.49*quietMix);
    if(!strength&&!rush)return;
    if(!rush){
      streamPan=audio.createStereoPanner();streamPan.connect(ambient);
      rush=band(496,2.23,streamPan).gain;spume=band(2180,1.17,streamPan).gain;
    }
    let weight=0,pan=0,bubble=0;
    if(strength)for(const [x,z,r] of lakeWorld.straitRocks){
      const dx=x-eye.x,dz=z-eye.z-.32*r,dist=Math.hypot(dx,dz);
      const w=r/(2+(dist-r)**2);
      pan+=w*(dx*cos(look)+dz*sin(look))/max(1,dist);
      weight+=w;bubble+=w*(.74+.23*cos(2.51*t+x)+.15*sin(4.81*t+z));
    }
    streamPan.pan.setTargetAtTime(.85*pan/max(.01,weight),now,.17);
    rush.setTargetAtTime(strength*(.093+.06*min(1,weight))*(.93+.12*sin(t*1.35)),now,.25);
    spume.setTargetAtTime(strength*(.034+.168*min(.79,bubble)),now,.1);
  }
  // Two moving bands of wash. Each airborne trout also gets two
  // directional transients at its real take-off and entry positions.
  let churn;
  function inTheEddy(eye,look,t,now,hushed){
    const dx=-24-eye.x,dz=-107-eye.z,r=Math.hypot(dx,dz);
    const volume=hushed?0:lakeWorld.eddyMix(eye.x,eye.z)*max(0,min(1,(34-r)/21))*(1-.62*quietMix);
    if(!churn){
      if(!volume)return;
      const pan=audio.createStereoPanner();pan.connect(ambient);
      churn={pan,bass:band(99,1.31,pan).gain,water:band(458,1.9,pan).gain,foam:band(2400,2.9,pan).gain};
    }
    const beat=1+.11*sin(2.24*t)+.06*cos(.83*t);
    churn.pan.pan.setTargetAtTime(.61*(dx*cos(look)+dz*sin(look))/max(r,1)+.13*sin(.79*t),now,.18);
    churn.bass.setTargetAtTime(.235*volume*beat,now,.26);
    churn.water.setTargetAtTime(.13*volume*(1+.15*cos(1.87*t)),now,.28);
    churn.foam.setTargetAtTime(.039*volume*beat**2,now,.2);
  }
  let blueWind,blueWash,blueYaw=0;
  function onOpenWater(eye,look,t,now,hushed){
    const amount=hushed?0:lakeWorld.blueMix(eye.x,eye.z)*(1-.59*quietMix);
    blueYaw=look;
    if(!amount&&!blueWash)return;
    if(!blueWash){
      blueWash=band(312,2.31).gain;blueWind=band(1180,.37).gain;
    }
    blueWash.setTargetAtTime(amount*(.068+.024*sin(t*1.04)+.017*sin(.56*t)),now,.4);
    blueWind.setTargetAtTime(amount*(.026+.012*sin(t*.67)+.007*cos(t*.36)),now,.39);
  }
  function blueSplash(x,z,strength){
    if(!enabled||!noise||!audio||!lakeWorld.inBlue(last.eye.x,last.eye.z))return;
    if(shallows.event('leap.wav',x,z,strength))return;
    const dx=x-last.eye.x,dz=z-last.eye.z,d=Math.hypot(dx,dz);
    const scale=strength*(1-.51*quietMix)*min(1,13/max(1,d));
    const pan=audio.createStereoPanner();pan.connect(ambient);
    pan.pan.value=.87*(dx*cos(blueYaw)+dz*sin(blueYaw))/max(1,d);
    const now=audio.currentTime+d/340;
    for(const [delay,hz,g,span] of [[0,215,.33,.43],[.04,760,.39,.61],[.113,2300,.22,.87],[.32,540,.061,1.24]]){
      const src=audio.createBufferSource(),bp=audio.createBiquadFilter(),v=audio.createGain(),at=now+delay;
      bp.type='bandpass';bp.frequency.setValueAtTime(hz,at);bp.frequency.exponentialRampToValueAtTime(hz*.64,at+span);
      v.gain.setValueAtTime(.0001,at);v.gain.linearRampToValueAtTime(g*scale,at+.031+delay*.4);
      v.gain.exponentialRampToValueAtTime(.0001,at+span);
      src.buffer=noise;src.connect(bp).connect(v).connect(pan);src.start(at,delay*2,span);
      if(delay===.32)src.onended=()=>pan.disconnect();
    }
    ring(now,172,.49,.049*scale,.22,pan);
  }
  function atTheBeach(eye,look,t,now,hushed){
    const coast=hushed?0:lakeWorld.strand(eye.x,eye.z);
    if(!coast&&!swash)return;
    if(!swash){
      shorePan=audio.createStereoPanner();shorePan.connect(ambient);
      swash=band(530,1.27,shorePan).gain;foamHiss=band(2280,.48,shorePan).gain;
    }
    const dx=eye.x-45,dz=eye.z+14.5,d=Math.hypot(dx,dz);
    const pan=(dx*cos(look)+dz*sin(look))/max(1,d);
    const near=max(0,1+lakeWorld.beachBed(eye.x,eye.z)*.081);
    const amount=coast*(.58+.55*near)*(1-.46*quietMix);
    const phase=t*1.64+.29*sin(t*.43)+sin(eye.z*.16+eye.x*.21);
    shorePan.pan.setTargetAtTime(.64*pan*near,now,.43);
    swash.setTargetAtTime(.124*amount*(.64+.36*sin(phase)),now,.19);
    foamHiss.setTargetAtTime(.059*amount*(.42+.58*max(0,sin(phase-.63))),now,.12);
  }
  function flushBirds(x,z){
    if(!enabled||!noise||!audio)return;
    if(shallows.event('flight.mp3',x,z))return;
    const at=audio.currentTime,gain=.8*max(0,1-Math.hypot(x-last.eye.x,z-last.eye.z)/15);
    if(!gain)return;
    const pan=audio.createStereoPanner();
    pan.pan.value=max(-.85,min(.85,(x-last.eye.x)*.14));pan.connect(ambient);
    for(let i=0;i<8;i++){
      const beat=at+.116*i,src=audio.createBufferSource(),f=audio.createBiquadFilter(),vol=audio.createGain();
      src.buffer=noise;f.type="bandpass";f.frequency.setValueAtTime(1340,beat);
      f.frequency.exponentialRampToValueAtTime(420,beat+.098);
      vol.gain.setValueAtTime(.0001,beat);vol.gain.linearRampToValueAtTime(.28*gain*(1-i*.107),beat+.024);
      vol.gain.exponentialRampToValueAtTime(.0001,beat+.115);
      src.connect(f).connect(vol).connect(pan);if(i===7)src.onended=()=>pan.disconnect();
      src.start(beat,.3*i,.12);
    }
    ring(at+.14,1030,.68,.034*gain,.21,pan);
    ring(at+.33,940,.66,.021*gain,.17,pan);
  }
  function inTheDeep(now,eye,look,hushed){
    const amount=hushed?0:lakeWorld.twilight(eye.x,eye.z)*(1-.39*quietMix);
    const shadow=scene.userData.serpent;
    if(!amount||!shadow){
      if(echoing){
        chamber.gain.setTargetAtTime(0,now,.42);
        fightChamber.gain.setTargetAtTime(0,now,.42);
      }
      echoing=false;lastPass=0;return;
    }
    echoing=true;
    const x=shadow.x-eye.x,z=eye.z-shadow.z,d=Math.hypot(x,z);
    const pass=shadow.power*max(0,min(1,(19-d)/10));
    const bearing=.79*(x*cos(look)-z*sin(look))/max(1,d);
    chamber.gain.setTargetAtTime(amount,now,.29);
    fightChamber.gain.setTargetAtTime(amount,now,.29);
    breach.pan.setTargetAtTime(bearing,now,.18);
    fightPan.pan.setTargetAtTime(bearing,now,.18);
    rumble.gain.setTargetAtTime(.081+pass*.27,now,.31);
    if(pass>.31&&lastPass<=.31&&now>=echoAt){
      // An octave and a fifth, swept down by the wake with a distant echo.
      for(const [hz,level] of [[87.31,.017],[130.8,.009],[174.7,.004]]){
        ring(now,hz,.69,level,5.5,breach,1.23);
        ring(now+.59,hz*.986,.71,level*.45,6.2,breach,1.44);
      }
      ring(now+1.3,523.25,1.005,.0029,2.7,chamber,.31);
      ring(now+1.92,784,.998,.0016,3.8,chamber,.21);
      echoAt=now+10;
    }
    lastPass=pass;
  }
  function sound(on){
    if(!on){
      hush();quiet(0);visitor(null);camp(-1);
      catVoice?.stop();shallows?.leave(true);
      voyage?.fade();voyage=null;
      bedside?.fade();bedside=null;
      terrace?.fade();terrace=null;
    }
    if(on&&!audio){
      audio=new (window.AudioContext||window.webkitAudioContext)();
      master=audio.createGain();master.gain.value=0;master.connect(audio.destination);
      // These three faders belong to the player. Scene transitions and
      // the receiver's automatic attenuation operate further upstream.
      levels={environment:audio.createGain(),effects:audio.createGain(),cat:audio.createGain()};
      for(const level of Object.values(levels))level.connect(master);
      scenery=audio.createGain();scenery.connect(levels.environment);
      ambient=audio.createGain();ambient.connect(scenery);
      // Change the listening order between visits without advancing fishing RNG.
      recordings=audio.createGain();recordings.connect(scenery);
      shallows=createShallowsAudio(audio,recordings,kit.rng(Date.now()>>>0),levels.effects);
      catVoice=createCatVoice(audio,levels.cat,kit.rng((Date.now()^0xcafe)>>>0),companion);
      noise=audio.createBuffer(2,4*audio.sampleRate,audio.sampleRate);
      const hiss=kit.rng(97356);
      for(let i=0;i<2;i++){
        const data=noise.getChannelData(i);
        for(let j=0;j<data.length;j++)data[j]=hiss()*2-1;
      }
      water=band(338,0);wind=band(1660,1.5);oar=band(840,2.7,levels.effects);
      chamber=audio.createGain();chamber.gain.value=0;chamber.connect(ambient);
      breach=audio.createStereoPanner();breach.connect(chamber);
      fightChamber=audio.createGain();fightChamber.gain.value=0;fightChamber.connect(levels.effects);
      fightPan=audio.createStereoPanner();fightPan.connect(fightChamber);
      rumble=band(108,1.81,breach);
      fallsPan=audio.createStereoPanner();fallsPan.connect(ambient);
      roar=band(128,.56,fallsPan);surge=band(535,1.13,fallsPan);sprayAir=band(2690,3.71,fallsPan);
      soil=band(1390,.3,levels.effects);plank=band(225,3.25,levels.effects);
    }
    enabled=on;
    if(!audio)return;
    if(on){audio.resume();catVoice.start();}
    master.gain.setTargetAtTime(on?.78:0,audio.currentTime,.04);
    return on?{audio,master,scenery,levels}:null;
  }
  // The deck has no walker, hull or fishing input; the lake still moves.
  function campAir(t,dt,focus,night,wet){
    swim(t,focus,false);spray(t,night);air(t,dt,focus,night,wet);
  }
  function update(t,dt,boat,night,wet,stroll,watching=false,look=boat.heading){
    const ashore=stroll.mode==='walk',hero=stroll.hero;
    const eye=ashore&&!stroll.room?hero:boat;
    last.night=night;last.eye.x=eye.x;last.eye.z=eye.z;
    swim(t,boat);spray(t,night);air(t,dt,eye,night,wet);
    if(!stroll.hideRower)stride=.25;
    else if(enabled){
      stride+=hero.speed*dt/(1.09+min(1,hero.speed/2.5)*.24);
      if(stride>=.5){
        stride%=.5;
        const wood=!!stroll.room||!!stroll.spot?.camp||!ashore||stroll.paths.deck(hero.x,hero.z);
        const now=audio.currentTime;
        for(const [bus,power,decay] of [[soil,wood?.026:.058,.07],[plank,wood?.21:.073,.115]]){
          const g=bus.gain;
          g.cancelScheduledValues(now);
          g.setValueAtTime(.0001,now);
          g.linearRampToValueAtTime(power*(.92+.08*sin(t*11)),now+.009);
          g.exponentialRampToValueAtTime(.0001,now+decay);
        }
      }
    }
    last.water=(.082+.029*sin(t*1.28)+.021*cos(t*3.1))*(watching?.90:stroll.room?.31:1)*(1-.48*quietMix);
    last.wind=(.017+.012*sin(t*.86)+.047*rainMix)*(stroll.room?.18:1)*(1-.66*quietMix);
    if(terrace){
      last.water*=[.71,.62,.68,.43,.67][terrace.weather];
      last.wind*=[.68,.34,.58,.28,.63][terrace.weather];
    }
    if(enabled){
      const now=audio.currentTime;
      // The low rumble carries down the channel. The fine hiss is
      // audible only in the basin, with a soft bearing as the eye turns.
      const dx=-20-eye.x,dz=eye.z+68,d=Math.hypot(dx,dz);
      // Keep the original mix in the shallows, indoors, and when a recording
      // fails. Fade its synthesized bands down under the new field recordings.
      const natural=shallows.natural;
      const recorded=natural&&shallows.outsideDock;
      const hushed=stroll.room||terrace||recorded;
      const forest=recorded?0:lakeWorld.hollowMix(eye.x,eye.z);
      forestSound(forest*(1-.56*quietMix),now,t,night);
      const proximity=max(0,min(1,(48-d)/40))*(hushed?0:1)*(1-.54*quietMix)*(1-.93*forest);
      const wash=proximity*(.94+.065*sin(t*1.27)+.046*cos(t*.71));
      fallsPan.pan.setTargetAtTime(.51*(dx*cos(look)-dz*sin(look))/max(1,d),now,.14);
      roar.gain.setTargetAtTime(.24*wash,now,.24);
      surge.gain.setTargetAtTime(.128*wash*proximity,now,.19);
      sprayAir.gain.setTargetAtTime(.045*wash*proximity**2*(1+.123*sin(2.88*t)),now,.14);
      inTheDeep(now,eye,look,hushed);
      atTheBeach(eye,look,t,now,hushed);
      inTheStrait(eye,look,t,now,hushed);
      onOpenWater(eye,look,t,now,hushed);
      inTheEddy(eye,look,t,now,hushed);
      const grove=recorded?0:max(0,min(1,(25-Math.hypot(eye.x+44,eye.z+14))/12))*(1-.58*quietMix);
      if(grove&&!reeds)reeds=band(1210,.61);
      if(reeds)reeds.gain.setTargetAtTime(.044*grove*(.8+.22*sin(t*1.38)+.17*cos(t*2.81)),now,.22);
      if(grove>.22&&now>warble&&night<.65){
        const level=.009*grove*(1-rainMix*.8);
        ring(now,2140,1.31,level,.22,ambient);
        ring(now+.18,2450,.74,level*.83,.26,ambient);
        ring(now+.52,1990,1.12,level*.63,.14,ambient);
        warble=now+6+5*breeze();
      }
      voyage?.mix(t,boat.speed||0,!!stroll.room);
      water.gain.setTargetAtTime(natural?0:last.water*(1-.44*forest),now,.16);
      wind.gain.setTargetAtTime(natural?.047*rainMix:last.wind,now,.14);
      if(quietMix>0&&!natural)shore(now);
    }
  }
  function cue(kind){
    if(!enabled)return;
    const {effects,cat}=levels;
    if(kind==='reply'){greeting(cat,1,true);return;}
    if(kind==='buy'||kind==='sell'){
      const now=audio.currentTime;
      // A muted wooden click, then a pair of small brass coins.
      ring(now,273,.66,.028,.11,effects);
      const pair=kind==='sell'?[880,1318.51]:[987.77,739.99];
      pair.forEach((hz,i)=>{
        const at=now+.023+i*.088;
        ring(at,hz,1,.021,.34,effects);
        ring(at,hz*2.37,.996,.006,.109,effects);
      });
      return;
    }
    if(['rise','breach','snap','landed','return','warning'].includes(kind)){
      const at=audio.currentTime;
      if(kind==='landed'||kind==='return'){
        const notes=kind==='landed'?[293.66,440,587.33,739.99,880]:[659.25,587.33,440,293.66];
        notes.forEach((hz,i)=>ring(at+i*.194,hz,1,.028-i*.0028,2.36,effects,.18));
        ring(at,146.83,.998,.036,3.8,effects,.49);
      }else if(kind==='warning'){
        for(const wait of [0,.21])ring(at+wait,659,1.3,.032,.34,effects);
      }else if(kind==='snap'){
        ring(at,982,.13,.067,.25,effects);ring(at+.17,311,.6,.049,.57,effects);
      }else{
        const rise=kind==='rise';
        for(const [hz,level] of [[69,.064],[103,.043],[138,.017],[208,.009]]){
          ring(at,hz*(rise?1:1.58),rise?1.67:.42,level,rise?1.86:1.44,effects,.18);
        }
        // Rushing water, first the low impact, then the fine rain returning
        // to the lake. Follow the wild animal's bearing during the fight.
        for(const [delay,hz,power] of [[0,225,.63],[.09,1220,.15],[.28,4180,.056]]){
          const src=audio.createBufferSource(),g=audio.createGain(),f=audio.createBiquadFilter();
          src.buffer=noise;f.type='bandpass';f.Q.value=.64;
          const start=at+delay;f.frequency.setValueAtTime(hz,start);
          f.frequency.exponentialRampToValueAtTime(hz*(rise?2:.47),start+1);
          g.gain.setValueAtTime(0,start);g.gain.linearRampToValueAtTime(power*(rise?.48:1),start+(rise?.31:.051));
          g.gain.exponentialRampToValueAtTime(.0001,start+1.58);
          src.connect(f).connect(g).connect(fightPan);src.start(start,delay+.3);src.stop(start+1.6);
        }
      }
      return;
    }
    if(kind==='paper'||kind==='pawPrint'){
      const at=audio.currentTime,press=kind==='pawPrint';
      // Two short swishes when the sheet moves, a soft tap as the pads touch.
      for(const [delay,hz,power,len] of press?[[0,190,.17,.13],[.033,950,.048,.16]]:[[0,1550,.048,.18],[.067,2870,.032,.24]]){
        const start=at+delay;
        const source=audio.createBufferSource(),filter=audio.createBiquadFilter(),gain=audio.createGain();
        source.buffer=noise;filter.type='bandpass';filter.Q.value=.76;
        filter.frequency.setValueAtTime(hz,start);filter.frequency.exponentialRampToValueAtTime(hz*.45,start+len);
        gain.gain.setValueAtTime(0,start);gain.gain.linearRampToValueAtTime(power,start+(press?.009:.05));
        gain.gain.exponentialRampToValueAtTime(.0001,start+len);
        source.connect(filter).connect(gain).connect(effects);source.start(start);source.stop(start+len);
      }
      if(press){
        ring(at,163,.54,.03,.16,effects);
        ring(at+.32,739.99,1,.014,.65,effects);
        ring(at+.43,987.77,.99,.012,.7,effects);
      }
      return;
    }
    if(kind==='yawn'){
      if(catVoice.say('yawn')!==false)return;
      if(!breath)breath=band(923,.88,cat).gain;
      const now=audio.currentTime;
      breath.cancelScheduledValues(now);
      breath.setValueAtTime(.0001,now);
      breath.linearRampToValueAtTime(.039,now+.29);
      breath.exponentialRampToValueAtTime(.022,now+.52);
      breath.exponentialRampToValueAtTime(.0001,now+1.08);
      breath.linearRampToValueAtTime(0,now+1.12);
      return;
    }
    const tune={casting:[410,154,.165,.024],bite:[1152,1536,.39,.063],hook:[512,238,.185,.038],
      munch:[221,113,.095,.029],signal:[784,1046,.29,.038],rescue:[659,1318,.46,.051],
      level:[523,784,.83,.062],content:[392,523,.4,.038],reel:[1680,610,.041,.019],catch:[784,985,.43,.061],miss:[388,294,.31,.033]};
    const [a,b,d,power]=tune[kind];
    const start=audio.currentTime;
    const notes=kind==='level'?[1,1.25,1.5,2]:kind==='catch'?[1,1.25,1.5]:['bite','signal','rescue','content'].includes(kind)?[1,1.33]:[1];
    for(let i=0;i<notes.length;i++){
      const oscillator=audio.createOscillator(),gain=audio.createGain(),at=start+i*.132;
      oscillator.type=kind==='reel'||kind==='hook'?'triangle':'sine';
      oscillator.frequency.setValueAtTime(a*notes[i],at);
      oscillator.frequency.exponentialRampToValueAtTime(kind==='catch'||kind==='level'?a*notes[i]:b,at+d);
      gain.gain.setValueAtTime(.0001,at);gain.gain.exponentialRampToValueAtTime(power,at+.009);
      gain.gain.exponentialRampToValueAtTime(.0001,at+d);
      oscillator.connect(gain);gain.connect(effects);oscillator.start(at);oscillator.stop(at+d+.01);
    }
  }
  // A separate bus lets the lake fade out while its simulation is paused.
  const bubble=kit.rng(27363);
  let grotto,gallerySteps,under=false,nextBubble=0,nextFoot=0;
  function gallery(inside,t,speed=0,yaw=0){
    if(!audio)return;
    const now=audio.currentTime;
    if(inside!==under){
      under=inside;
      if(!grotto){
        grotto=audio.createGain();grotto.gain.value=0;grotto.connect(scenery);
        gallerySteps=audio.createGain();gallerySteps.gain.value=0;gallerySteps.connect(levels.effects);
        band(265,.28,grotto).gain.value=.096;
        band(698,1.62,grotto).gain.value=.033;
        band(1800,.86,grotto).gain.value=.009;
      }
      ambient.gain.setTargetAtTime(inside?0:1,now,.14);
      grotto.gain.setTargetAtTime(inside?1:0,now,.15);
      gallerySteps.gain.setTargetAtTime(inside?1:0,now,.15);
      nextBubble=now+.28;
    }
    if(!inside||!enabled)return;
    if(now>=nextBubble){
      const pan=audio.createStereoPanner();pan.connect(grotto);
      pan.pan.value=Math.sin(2.3*t-yaw)*.63;
      const hz=360+265*bubble();
      ring(now,hz,1.46,.009,.136,pan);
      const last=ring(now+.069+.06*bubble(),hz*1.35,1.21,.0046,.17,pan);
      last.onended=()=>pan.disconnect();
      nextBubble=now+.58+1.68*bubble();
    }
    if(speed>.12&&now>=nextFoot){
      ring(now,154, .58,.025,.147,gallerySteps);
      ring(now+.036,242,.78,.007,.116,gallerySteps);
      nextFoot=now+.34;
    }
  }
  // Callers outside the open lake keep their own existing mixes.
  return {update,dip,splash,blueSplash,sound,cue,purr,quiet,homeward,bedtime,morning,camp,campAir,visitor,flushBirds,gallery,
    get catSpeaking(){return !!catVoice?.speaking;},
    waterfront(eye,hour,weather,season,yaw){if(enabled)shallows.update(eye,hour,weather,season,quietMix,yaw);},
    waterContact(file,x,z,size){if(enabled)shallows.event(file,x,z,size);},
    idlePose(t,dt,allowed){return enabled&&catVoice.idlePose(t,dt,allowed);},
    replyDue(){return enabled&&catVoice.replyDue();},
    observeCat(visible){
      if(!enabled)return;
      const watch=visible&&companion.root.visible?companion.watch:null;
      const name=catVoice.observe(watch);
      if(name===false&&watch?.gesture?.kind==='yawn')cue('yawn');
      return name;
    }
  };
};
