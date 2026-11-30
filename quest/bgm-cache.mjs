const cacheName='hariai-quest-bgm-v1';

async function readMp3(response) {
  if(response?.status!==200)throw new Error('BGMを取得できませんでした。');
  const blob=await response.blob();
  // A static host can return its HTML fallback with a successful status.
  // Accept the ID3 tag or a frame sync; never keep an error page or empty response.
  const [first,second,third]=new Uint8Array(await blob.slice(0,3).arrayBuffer());
  if(!(first===0x49 && second===0x44 && third===0x33) && !(first===0xff && (second&0xe0)===0xe0))
    throw new Error('BGMの音声データを読み込めませんでした。');
  return blob.type==='audio/mpeg'?blob:blob.slice(0,blob.size,'audio/mpeg');
}

async function loadRecording(url,signal) {
  let cache;
  try {cache=await globalThis.caches?.open(cacheName);} catch { /* Storage may be disabled. */ }
  async function readOrDownload() {
    if(cache) {
      try {
        const saved=await cache.match(url);
        if(saved)return await readMp3(saved);
      } catch { /* Replace unreadable entries with a complete download. */ }
    }
    const audio=await readMp3(await fetch(url,{signal}));
    if(cache) {
      try {await cache.put(url,new Response(audio));} catch { /* Play the session copy when storage is full. */ }
    }
    return audio;
  }
  // The cache check and first write belong to the same lock when two tabs start together.
  if(cache && globalThis.navigator?.locks) {
    try {return await navigator.locks.request(cacheName+':'+url,{signal},readOrDownload);}
    catch(error) {if(error.name!=='SecurityError')throw error;}
  }
  return readOrDownload();
}

export function createBgmLibrary(tracks) {
  const sources=new Map(),objectUrls=new Set(),controller=new AbortController();
  async function getSource(track) {
    controller.signal.throwIfAborted();
    if(!Object.hasOwn(tracks,track))throw new Error('未登録のBGMです。');
    const url=new URL(tracks[track],globalThis.document?.baseURI).href;
    if(!sources.has(url)) {
      const source=loadRecording(url,controller.signal).then(audio=>{
        controller.signal.throwIfAborted();
        const src=URL.createObjectURL(audio);
        objectUrls.add(src);
        return src;
      }).catch(error=>{
        sources.delete(url);
        throw error;
      });
      sources.set(url,source);
    }
    return sources.get(url);
  }
  function dispose() {
    controller.abort();
    for(const src of objectUrls)URL.revokeObjectURL(src);
    objectUrls.clear();sources.clear();
  }
  return {getSource,dispose};
}
