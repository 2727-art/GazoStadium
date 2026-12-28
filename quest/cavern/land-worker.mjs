import {buildLand} from './land.mjs?v=quest-cavern-1';

onmessage=({data:{key,game}})=>{
  const land=buildLand(game),moved=new Set();
  const collect=value=>{
    if(ArrayBuffer.isView(value))moved.add(value.buffer);
    else if(value && typeof value==='object')for(const item of Object.values(value))collect(item);
  };
  collect(land);
  postMessage({key,land},[...moved]);
};
