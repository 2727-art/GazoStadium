"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const T=require("./vendor/three.min.js");
const calendar=require("../../../functions/quest-lake-sky.js");

// Use the actual light, palette and regional geometry code without a browser
// or WebGL context. Only texture uploads and the GPU passes are omitted.
function fixture(){
  const scene=new T.Scene();
  let u;
  const env=vm.createContext({
    THREE:{...T,TextureLoader:class{load(){return new T.Texture();}}},
    lakeAtmosphere:"",lakeVolumeShader:"",lakeSurfaceShader:"",lakeCaustics:()=>new T.Texture(),
    lakeCraft:{bind(value){u=value;}},lakeTailor:{bind(){}}
  });
  env.window=env;
  for(const name of ["world.js","render.js"])
    vm.runInContext(fs.readFileSync(path.join(__dirname,name),"utf8"),env,{filename:name});
  const renderer={extensions:{has:()=>true},capabilities:{isWebGL2:true},shadowMap:{}};
  const post=env.createLakeRenderer(renderer,scene,{rng:()=>()=>.5});
  const sun=scene.children.find(obj=>obj.isDirectionalLight);
  return (blend,focus,veranda=false,hold=false)=>{
    env.lakeClimate={blend:()=>blend};
    const night=post.lighting(0,10,0,false,veranda?1:undefined,veranda?0:undefined,focus,1,hold);
    const values=[night,sun.intensity,scene.fog.density,...sun.color.toArray(),...u.sunDir.value.toArray(),
      ...u.upper.value.toArray(),...u.horizon.value.toArray(),...u.mist.value.toArray()];
    assert.ok(values.every(Number.isFinite));
    return {values,night,dawn:u.dawnLight.value,rain:u.rain.value,snow:u.snowfall.value,cloud:u.overcast.value};
  };
}
test("wind stays bounded across long sessions, with the same gust direction in rain",()=>{
  const env=vm.createContext({window:{}});
  vm.runInContext(fs.readFileSync(path.join(__dirname,'render.js'),'utf8'),env);
  const wind=env.window.lakeBreeze;
  for(let t=0;t<86400;t+=.793){
    const dry=wind(t,0,new T.Vector2()),rain=wind(t,1,new T.Vector2());
    assert.ok(dry.length()>=.349&&rain.length()<=2.91);
    assert.ok(dry.multiplyScalar(1.7).distanceTo(rain)<1e-12);
  }
});
test("all nine lake views follow the shared sky through local time boundaries and across seasons",()=>{
  const frame=fixture();
  for(const [x,z] of [[-30,-11],[6,-12],[38,-10],[-50,-34],[-1,-31],[51,-44],[-20,-51],[-20,-94],[25,-62]]){
    for(let month=0;month<12;month++)for(const hour of [5,10,16,18]){
      const boundary=Date.UTC(2026,month,9,hour-9);
      for(const offset of [-300000,0,60000,300000]){
        const sample=ms=>frame(calendar.blend(ms),{x,z}).values;
        const before=sample(boundary+offset-1),after=sample(boundary+offset);
        assert.ok(after.every((v,i)=>Math.abs(v-before[i])<.0001));
      }
    }
  }
});
test("clouds stay dry, precipitation blends, and only the waking terrace holds dawn",()=>{
  const frame=fixture();
  const sky={fromTime:2,time:3,timeMix:.5,fromWeather:0,weather:4,weatherMix:1};
  const clouds=frame(sky);
  assert.deepEqual([clouds.night,clouds.rain,clouds.snow,clouds.cloud],[.78,0,0,1]);
  const sleet=frame({...sky,fromWeather:2,weather:3,weatherMix:.5});
  assert.deepEqual([sleet.rain,sleet.snow,sleet.cloud],[.5,.5,0]);
  assert.equal(frame(sky,null,true).dawn,0);
  assert.equal(frame(sky,null,true,true).dawn,1);
});
