"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");

const library=import("../../quest/bgm-cache.mjs");
const first="https://game.example/quest/recording.abc.mp3";
const bytes=Uint8Array.of(0x49,0x44,0x33,4,0,0,0,0,0,0);
const fetchBlob=globalThis.fetch;

function installStorage(t,open) {
  const previous=Object.getOwnPropertyDescriptor(globalThis,"caches");
  Object.defineProperty(globalThis,"caches",{value:{open},configurable:true});
  t.after(()=>{
    if(previous)Object.defineProperty(globalThis,"caches",previous);
    else delete globalThis.caches;
  });
}
function memoryCache() {
  const entries=new Map();
  return {
    async match(url) {return entries.get(url)?.clone();},
    async put(url,response) {entries.set(url,response);},
  };
}

test("shared tracks download once and a new session can play the saved MP3 offline",async t=>{
  const {createBgmLibrary}=await library,cache=memoryCache();
  installStorage(t,async()=>cache);
  const download=t.mock.method(globalThis,"fetch",async()=>new Response(bytes));
  const tracks={dungeon:first,battle:first},original=createBgmLibrary(tracks);
  const [field,battle]=await Promise.all([original.getSource("dungeon"),original.getSource("battle")]);
  assert.equal(field,battle);
  assert.equal(download.mock.callCount(),1);
  original.dispose();
  await assert.rejects(fetchBlob(field)); // The session released its object URL.

  download.mock.mockImplementation(async()=>{throw new TypeError("offline");});
  const restored=createBgmLibrary(tracks);
  const replay=await fetchBlob(await restored.getSource("battle"));
  assert.deepEqual(new Uint8Array(await replay.arrayBuffer()),bytes);
  assert.equal(replay.headers.get("content-type"),"audio/mpeg");
  assert.equal(download.mock.callCount(),1);
  restored.dispose();
});

test("concurrent libraries populate each versioned asset once when Web Locks are available",{
  skip:!globalThis.navigator?.locks,
},async t=>{
  const {createBgmLibrary}=await library,cache=memoryCache(),requests=[];
  installStorage(t,async()=>cache);
  t.mock.method(globalThis,"fetch",async url=>{
    requests.push(url);
    await new Promise(resolve=>setImmediate(resolve));
    return new Response(bytes);
  });
  const second="https://game.example/quest/recording.def.mp3";
  const tabs=[createBgmLibrary({dungeon:first,battle:second}),createBgmLibrary({dungeon:first,battle:second})];
  await Promise.all(tabs.flatMap(tab=>[tab.getSource("dungeon"),tab.getSource("battle")]));
  assert.deepEqual(requests.sort(),[first,second].sort());
  for(const tab of tabs)tab.dispose();
});

test("incomplete or non-MP3 responses are retryable and never reach persistent storage",async t=>{
  const {createBgmLibrary}=await library,cache=memoryCache();
  installStorage(t,async()=>cache);
  const replies=[new Response(bytes,{status:206}),new Response("<html>Not found</html>"),new Response(bytes)];
  t.mock.method(globalThis,"fetch",async()=>replies.shift());
  const lib=createBgmLibrary({dungeon:first});
  for(let i=0;i<2;i++) {
    await assert.rejects(lib.getSource("dungeon"));
    assert.equal(await cache.match(first),undefined);
  }
  await lib.getSource("dungeon");
  assert.deepEqual(new Uint8Array(await (await cache.match(first)).arrayBuffer()),bytes);
  lib.dispose();
});

test("a storage failure keeps the full track playable for the current session",async t=>{
  const {createBgmLibrary}=await library;
  const unavailable=async()=>{throw new Error("storage unavailable");};
  let allowOpen=false;
  installStorage(t,()=>allowOpen?{match:async()=>undefined,put:unavailable}:unavailable());
  const download=t.mock.method(globalThis,"fetch",async()=>new Response(bytes));
  for(const enable of [false,true]) {
    allowOpen=enable;
    const lib=createBgmLibrary({dungeon:first}),source=await lib.getSource("dungeon");
    assert.equal(await lib.getSource("dungeon"),source);
    assert.deepEqual(new Uint8Array(await (await fetchBlob(source)).arrayBuffer()),bytes);
    lib.dispose();
  }
  assert.equal(download.mock.callCount(),2);
});
