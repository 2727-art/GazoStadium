// Exercise the modules served at /quest/lake/town without writing a generated town.
import {registerHooks} from 'node:module';
import {after} from 'node:test';
import {harborFiles} from '../../../quest/stage-harbor.cjs';

const files=await harborFiles(),base=new URL('../../../quest/lake/town/',import.meta.url);
const growth=new URL('../shallows/growth.js',import.meta.url);
const hook=registerHooks({
  resolve(spec,context,next){
    if(context.parentURL && (spec.startsWith('.')||spec.startsWith('file:'))){
      const url=new URL(spec,context.parentURL).href;
      if(url===new URL('../growth.js',base).href)return next(growth.href,context);
      if(url.startsWith(base.href))return {url,shortCircuit:true};
    }
    return next(spec,context);
  },
  load(url,context,next){
    if(!url.startsWith(base.href))return next(url,context);
    const name=url.slice(base.href.length);
    if(!files.has(name))throw Error('Missing staged town module: '+name);
    return {source:files.get(name),format:'module',shortCircuit:true};
  }
});
after(()=>hook.deregister());

// No painting or backend here. Keep the real movement, staging and greeting logic.
class Element extends EventTarget {
  constructor(){super();this.dataset={};}
  append(){}
  insertAdjacentHTML(){}
  querySelector(){return new Element();}
  getContext(){return {};}
}
globalThis.window=new EventTarget();
globalThis.document={head:new Element(),body:new Element(),getElementById:()=>new Element(),
  querySelector:()=>new Element(),createElement:()=>new Element()};
globalThis.matchMedia=()=>({matches:false});
after(()=>{delete globalThis.window;delete globalThis.document;delete globalThis.matchMedia;});

const {createHarbor}=await import('../../../quest/harbor.mjs');
export const {createCompanion}=await import(new URL('town-companion.mjs',base));
export const {createGreetings}=await import(new URL('town-greetings.mjs',base));
export const {meetingPath}=await import(new URL('meeting-path.mjs',base));
export const growthForms=window.kittenGrowth.forms;
export function pier(game,lake={}){
  globalThis.window=Object.assign(new EventTarget(),{kittenGrowth:window.kittenGrowth});
  const dock=createHarbor({game});
  dock.connect({commerce:{current:()=>({fishing:{schemaVersion:2,lakeAccess:'open',lake}})}});
  dock.seat('local');
  return dock;
}
