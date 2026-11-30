// Tiny field-guide symbols, drawn on an integer grid like the scenery.
const gold = '#ecc47c';
const pale = '#fff0c7';
const ink = '#273440';
const teal = '#72aca6';

export function paintGlyph(canvas, name = canvas.dataset.glyph) {
  const edge = name === 'crest' ? 32 : 16;
  canvas.width = edge;
  canvas.height = edge;
  const c = canvas.getContext('2d');
  const box = (x, y, w, h, color) => { c.fillStyle = color; c.fillRect(x,y,w,h); };
  const rows = (start, left, right, color) => {
    for (let i = 0; i < left.length; i++) box(left[i],start+i,right[i]-left[i]+1,1,color);
  };
  if (name === 'crest') {
    rows(3,[4,3,3,3,3,3,3,3,3,3,3,3,4,4,5,5,6,7,8,9,10,11,12,13,14,15],
      [26,27,27,27,27,27,27,27,27,27,27,27,26,26,25,25,24,23,22,21,20,19,18,17,16,15],gold);
    rows(5,[5,5,5,5,5,5,5,5,5,5,6,6,7,7,8,9,10,11,12,13,14,15],
      [25,25,25,25,25,25,25,25,25,25,24,24,23,23,22,21,20,19,18,17,16,15],ink);
    rows(7,[7,7,7,7,7,7,7,7,8,8,9,9,10,11,12,13,14,15],
      [23,23,23,23,23,23,23,23,22,22,21,21,20,19,18,17,16,15], '#446b6e');
    for (let i=0;i<13;i++) { box(11+i,19-i,3,2,'#72999d'); box(12+i,17-i,3,2,pale); }
    for (let i=0;i<5;i++) { box(6+i,17+i,2,2,gold); box(8+i,21-i,2,2,'#e6a657'); }
    box(4,24,4,3,'#966745'); box(5,23,4,2,gold); box(23,4,4,2,pale);
  } else if (name === 'people') {
    box(3,2,4,4,gold);box(2,3,6,2,gold);box(2,8,6,2,gold);box(1,10,8,4,gold);
    box(10,3,3,3,teal);box(9,4,5,1,teal);box(10,8,3,2,teal);box(10,10,5,3,teal);
  } else if (name === 'shield') {
    rows(2,[2,2,2,2,2,2,3,3,4,5,6,7],[13,13,13,13,13,13,12,12,11,10,9,8],gold);
    rows(4,[4,4,4,4,5,5,6,7],[11,11,11,11,10,10,9,8],'#547e80'); box(5,4,2,5,'#b2cdaf');
  } else if (name === 'book') {
    box(2,3,12,11,'#af874d'); box(1,2,6,10,gold); box(8,2,6,10,'#d7ad6b'); box(3,4,3,1,'#937343'); box(9,4,3,1,'#937343'); box(3,7,3,1,'#937343'); box(7,3,1,10,'#654e38');
  } else if (name === 'sign') {
    box(7,1,2,14,'#b09769'); box(2,3,10,3,gold); box(12,4,2,1,gold); box(3,8,11,3,'#c69b60'); box(1,9,2,1,'#c69b60'); box(5,14,6,1,'#657774');
  } else if (name === 'pin') {
    rows(1,[6,4,3,3,3,3,4,4,5,5,6,7,7],[9,11,12,12,12,12,11,11,10,10,9,8,8],gold); box(6,4,4,3,ink);
  } else if (name === 'feather') {
    for(let i=0;i<10;i++) {box(2+i,13-i,2,2,gold); if(i>2)box(3+i,12-i,2,3,'#b39a73');}
    box(9,3,4,4,pale);box(12,2,3,3,pale);box(6,7,2,2,pale);box(3,13,1,2,'#b39467');
  } else if (name === 'compass') {
    box(1,7,14,2,gold);box(7,1,2,14,pale);box(3,6,10,1,'#b6ad7e');box(6,3,4,10,'#9b966b');
    rows(2,[7,7,6,6,5,5,6,6,7,7,7,7],[8,8,9,9,10,10,9,9,8,8,8,8],pale);box(8,8,2,4,'#56877c');
  } else if (name === 'music') {
    box(5,4,2,8,gold);box(7,3,5,2,gold);box(12,2,2,9,gold);
    box(2,11,5,2,gold);box(2,13,3,1,gold);box(9,10,5,2,gold);box(9,12,3,1,gold);
  } else if (name === 'mute' || name === 'sound') {
    box(1,6,4,5,gold);rows(3,[7,6,5,4,4,4,4,4,5,6,7],[7,7,7,7,7,7,7,7,7,7,7],gold);
    if(name==='mute') {box(10,6,1,1,pale);box(12,6,1,1,pale);box(11,7,1,1,pale);box(10,8,1,1,pale);box(12,8,1,1,pale);}
    else {box(10,6,1,4,pale);box(12,4,1,2,pale);box(13,6,1,4,pale);box(12,10,1,2,pale);}
  } else if (name === 'cursor') {
    for(let i=0;i<9;i++) box(3,2+i,1+Math.floor(i*.8),1,teal);box(6,10,3,3,teal);box(8,13,2,1,teal);
  }
}
