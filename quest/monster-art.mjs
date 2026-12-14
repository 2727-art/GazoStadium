// A missing illustration must never leave a combatant invisible. Keep each
// fallback local to its own image, including lazy-loaded companion cards.
const pixel=new URLSearchParams(globalThis.location?.search).get('graphics')==='pixel';

export function setMonsterArt(image,kind,customSource) {
  const name=encodeURIComponent(kind);
  const useSprite=()=>{
    image.onerror=null;
    delete image.dataset.illustrated;
    image.src=customSource || './assets/bestiary/'+name+'.png';
  };
  if(pixel || customSource) {
    useSprite();
    return;
  }
  image.dataset.illustrated='true';
  image.onerror=useSprite;
  image.src='./assets/illustrations/'+name+'.webp';
}
