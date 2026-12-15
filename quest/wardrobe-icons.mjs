import {WardrobePalette} from './wardrobe-palette.mjs?v=wardrobe-v1';

// Inventory miniatures on a 32 × 32 pixel grid. Paint the silhouette first,
// then its facets, inlay and highlights. Only the finished sprite gets a rim.
function mix(from, to, amount) {
  let result = '#';
  for (const i of [1, 3, 5]) {
    const a = parseInt(from.slice(i, i + 2), 16);
    const b = parseInt(to.slice(i, i + 2), 16);
    result += Math.round(a + (b - a) * amount).toString(16).padStart(2, '0');
  }
  return result;
}

function draw(ctx, slot, id) {
  const palette = WardrobePalette[id];
  if (!Array.isArray(palette)) return;
  const [ink, shade, base, light, shine, trim, gem] = palette;
  const metal = mix(trim, ink, .52), gold = mix(trim, '#fffde5', .64);
  const deep = mix(ink, gem, .48), glow = mix(gem, '#ffffff', .60);
  const dark = mix(ink, shade, .50), silk = mix(light, shine, .43);
  const snow = '#fffdf5';

  const grid = new Array(32 * 32);
  let flip = false, dx = 0, dy = 0;
  function dot(c, x, y) {
    x += dx;
    y += dy;
    if (flip) x = 31 - x;
    if (x >= 0 && x < 32 && y >= 0 && y < 32) grid[32 * y + x] = c;
  }
  function both(paint) {
    paint();
    flip = !flip;
    paint();
    flip = !flip;
  }
  function at(x, y, paint) {
    dx += x;
    dy += y;
    paint();
    dx -= x;
    dy -= y;
  }
  function box(c, x, y, w, h) {
    for (let j = y; j < y + h; ++j)
      for (let i = x; i < x + w; ++i) dot(c, i, j);
  }
  function segment(c, x1, y1, x2, y2) {
    const n = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1), 1);
    for (let i = 0; i <= n; ++i) {
      dot(c, Math.round(x1 + (x2 - x1) * i / n), Math.round(y1 + (y2 - y1) * i / n));
    }
  }
  function line(c, ...points) {
    for (let i = 2; i < points.length; i += 2)
      segment(c, points[i - 2], points[i - 1], points[i], points[i + 1]);
  }
  function poly(c, ...points) {
    const ys = points.filter((_, i) => i % 2);
    const last = Math.max(...ys);
    for (let y = Math.min(...ys); y < last; ++y) {
      const xs = [];
      for (let i = 0, j = points.length - 2; i < points.length; j = i, i += 2) {
        const [x1, y1, x2, y2] = [points[i], points[i + 1], points[j], points[j + 1]];
        if ((y1 > y) !== (y2 > y)) xs.push(x1 + (x2 - x1) * (y - y1) / (y2 - y1));
      }
      xs.sort((a, b) => a - b);
      for (let i = 0; i < xs.length; i += 2)
        for (let x = Math.ceil(xs[i]); x <= xs[i + 1]; ++x) dot(c, x, y);
    }
    line(c, ...points, points[0], points[1]);
  }
  function oval(c, x, y, rx, ry) {
    for (let j = -ry; j <= ry; ++j) {
      const span = Math.floor(rx * Math.sqrt(1 - (j / ry) ** 2) + .28);
      box(c, x - span, y + j, 1 + span * 2, 1);
    }
  }
  function jewel(x, y, size = 3) {
    for (let r = size; r > 0; --r) {
      const c = r === size ? metal : r === size - 1 ? trim : deep;
      poly(c, x,y-r, x+r-1,y, x,y+r, x-r+1,y);
    }
    if (size >= 4) {
      poly(gem, x,y-size+2, x+size-3,y, x,y+size-2, x-size+3,y);
      line(glow, x-size+3,y, x,y-size+2);
      line(deep, x+size-3,y, x,y+size-2);
    } else box(gem, x-1,y-1, 2,3);
    dot(snow, x-1,y-1);
    dot(gold, x-size+1,y);
  }
  function star(x, y, rx, ry) {
    poly(trim, x,y-ry, x+1,y-1, x+rx,y, x+1,y+1, x,y+ry, x-1,y+1, x-rx,y, x-1,y-1);
    line(gold, x-rx+1,y, x,y, x,y-ry+1);
    dot(snow,x,y);
  }
  function feather(x, y, w, h, c = light, top = shine) {
    poly(shade, x,y, x-2,y-2, x-w+2,y-h+4, x-w,y-h, x-2,y-h+2, x+1,y-4);
    poly(c, x,y-1, x-w+1,y-h+1, x-2,y-h+3, x,y-4);
    line(top, x-w,y-h, x-3,y-h+2, x,y-3);
    line(shade, x,y, x-w+3,y-h+3);
  }
  function wings(x,y) {
    feather(x,y, 7,4);
    feather(x,y-2, 8,7);
    feather(x,y-5, 8,10, silk,snow);
    line(trim,x,y, x-1,y-3, x,y-8);
  }
  function fire(x,y,w,h) {
    poly(metal, x,y, x-w,y-3, x-w,y-h+3, x-2,y-h+5, x,y-h, x+2,y-h+4,
      x+w,y-h+2, x+w-1,y-4, x+2,y);
    poly(light, x,y-1, x-w+1,y-4, x-w,y-h+3, x-1,y-h+6, x,y-h,
      x+2,y-h+5, x+w,y-h+2, x+2,y-3);
    poly(trim, x,y-1, x-2,y-5, x-1,y-4, x,y-h+4, x+1,y-4, x+2,y-5);
    line(gold,x,y-2, x,y-4);
  }
  function shard(x,y,w,h) {
    poly(shade,x,y, x+w-2,y-h+4, x+w,y-h, x+w+3,y-h+4, x+2,y);
    poly(light,x,y-1, x+w-2,y-h+4, x+w,y-h);
    poly(gem,x+1,y-2, x+w,y-h+1, x+w+2,y-h+4);
    line(shine,x,y-2, x+w-2,y-h+4, x+w,y-h);
    line(glow,x+w-2,y-h+4, x+w,y-h+3, x+w+2,y-h+4);
  }
  function crescent(x,y,r) {
    const shift = Math.ceil(r*.5);
    for (let v=-r; v<=r; ++v) for (let u=-r; u<=r; ++u) {
      const d = u*u + v*v;
      const hollow = (u-shift)**2 + (v+shift)**2;
      if (d > r*r + 1 || hollow < r*r) continue;
      const c = hollow < (r+1)**2 ? shine : v > r/2 ? trim : gold;
      dot(c,x+u,y+v);
    }
    dot(snow,x-r+1,y-1);
  }
  function paw(x,y) {
    for (const [a,b] of [[-4,-2],[-1,-4],[2,-4],[5,-2]]) {
      box(deep,x+a-1,y+b,2,3);
      box(gem,x+a-1,y+b,2,2);
      dot(glow,x+a-1,y+b);
    }
    poly(deep,x-4,y+3,x-1,y,x+1,y,x+3,y+3,x+2,y+5,x,y+4,x-3,y+5);
    poly(gem,x-4,y+3,x-1,y,x+1,y,x+3,y+3,x,y+3,x-3,y+4);
    line(glow,x-3,y+2,x-1,y);
  }

  function weapon() {
    if (id === 'twin') {
      both(() => {
        poly(shade,3,3, 9,6, 23,20, 20,23, 6,9);
        poly(base,3,3, 9,6, 23,20, 21,21);
        line(shine,3,3, 9,6, 23,20);
        line(light,5,5, 20,20);
        line(gem,7,10, 18,21);
        line(ink,6,10, 18,22);
        poly(metal,17,25, 19,21, 18,18, 21,19, 26,16, 24,20, 22,22, 20,24);
        line(trim,17,25, 19,22, 22,19, 26,16);
        line(gold,20,19, 18,18, 19,21);
        poly(dark,21,23, 23,21, 28,26, 26,28);
        line(light,23,22, 27,26);
        line(trim,25,26, 26,25);
        jewel(21,21);
        jewel(27,27,2);
      });
      return;
    }
    if (id === 'flame' || id === 'blood') {
      poly(shade,7,20, 12,11, 12,15, 18,6, 20,10, 27,2, 26,9, 30,7, 24,17,
        24,14, 19,21, 19,18, 11,25);
      poly(base,9,19, 12,13, 12,16, 18,8, 19,11, 27,2, 23,12, 27,10, 16,19);
      line(light,10,18, 17,10, 19,11, 25,5);
      poly(id === 'blood' ? gem : light,10,21, 15,15, 15,17, 24,8, 20,15, 17,16);
      line(trim,10,21, 16,15, 19,14, 24,8);
      line(gold,11,19, 14,16);
      if (id === 'blood') {
        line(gem,22,18, 22,22);
        box(gem,21,22,2,2);
        dot(glow,21,22);
        line(gem,26,15, 26,18);
        dot(glow,26,17);
      }
    } else if (id === 'moon') {
      poly(shade,8,21, 20,11, 25,4, 26,1, 27,8, 25,15, 20,21, 12,24);
      poly(base,9,22, 21,12, 26,3, 25,13, 21,18, 14,21);
      poly(light,11,23, 20,19, 24,15, 26,8, 25,15, 20,21);
      line(shine,13,23, 20,21, 25,15, 27,7);
      line(gem,11,21, 19,16, 23,11);
      line(trim,9,20, 20,11, 25,4, 26,1);
    } else if (id === 'dragon') {
      poly(shade,7,20, 11,12, 11,15, 18,6, 17,10, 30,2, 25,13, 22,13, 19,18,
        16,18, 11,24);
      poly(base,9,20, 13,15, 18,7, 17,11, 29,3, 22,11, 15,16);
      line(light,9,19, 16,11, 17,12, 23,7);
      line(gem,11,21, 16,16, 20,15, 21,12, 25,11, 29,3);
      line(trim,12,19, 16,15, 17,15);
      line(shine,20,10, 26,6);
    } else if (id === 'star') {
      poly(shade,7,19, 21,5, 29,2, 26,10, 12,24);
      poly(base,7,19, 21,5, 29,2, 10,21);
      line(silk,8,18, 21,5, 29,2);
      line(gem,10,21, 25,6);
      line(trim,12,23, 26,9, 29,2);
      star(20,11,6,7);
      jewel(20,11,4);
      star(9,10,2,3);
      star(24,20,2,3);
    } else if (id === 'leaf') {
      poly(shade,9,20, 12,11, 16,7, 23,6, 29,2, 25,11, 21,18, 15,21);
      poly(light,9,20, 12,11, 16,7, 23,6, 29,2);
      line(shine,10,16, 12,11, 16,7, 22,6);
      poly(base,11,20, 23,9, 21,15, 16,19);
      for (let i=0;i<3;++i) {
        line(base,14+i*3,10-i, 15+i*3,15-i*3);
        line(gem,16+i*3,16-i*3, 19+i*3,16-i*3);
      }
      line(trim,10,21, 21,10, 29,2);
      line(gold,11,20, 17,14);
    } else {
      if (id === 'frost') {
        shard(9,19,5,15);
        poly(base,13,20, 27,15, 23,20, 14,22);
        line(shine,14,20, 27,15);
      }
      if (id === 'beast') {
        poly(shade,9,17, 15,6, 20,3, 16,10, 13,18);
        line(light,10,16, 15,6, 20,3);
        poly(shade,14,21, 20,18, 28,13, 24,20, 15,23);
        line(light,16,21, 28,13);
      }
      poly(shade,7,19, 21,5, 29,2, 26,10, 12,24);
      poly(light,7,19, 21,5, 29,2, 10,21);
      poly(base,10,21, 29,2, 25,9, 12,22);
      line(shine,8,18, 21,5, 29,2);
      line(snow,20,7, 22,5);
      line(silk,12,23, 26,9, 29,2);
      line(gem,10,21, 24,7);
      line(glow,14,16, 21,9);
      if (id === 'holy') star(20,11,3,4);
    }
    poly(shade,2,27, 9,20, 12,23, 5,30);
    line(base,3,27, 9,21);
    for (const i of [4,6,8]) line(trim,i,30-i, i+1,31-i);
    jewel(4,28);
    if (id === 'holy' || id === 'beast') {
      feather(9,21,7,10);
      poly(base,10,22, 18,23, 21,29, 15,28);
      line(shine,12,23, 18,24, 21,29);
    }
    poly(metal,3,13, 6,15, 11,19, 13,20, 17,25, 19,28, 14,27, 6,19);
    line(trim,3,13, 6,18, 13,25, 19,28);
    line(gold,4,14, 9,19);
    line(shine,12,20, 16,24);
    jewel(10,21,4);
  }

  function shield() {
    if (id === 'dragon' || id === 'flame' || id === 'fudo') {
      both(() => {
        if (id === 'dragon') {
          poly(shade,2,3, 7,9, 10,11, 5,15);
          line(light,2,3, 4,11, 7,15);
          line(gem,3,5, 8,11);
          poly(base,2,17, 7,16, 11,23, 6,25);
        } else {
          fire(6,19,4,12);
          fire(12,14,4,12);
        }
      });
    }
    if (id === 'frost') both(() => {
      shard(9,18,-5,13);
      shard(13,14,-2,12);
      poly(base,2,19, 9,17, 10,26);
      line(shine,2,19, 7,20, 10,26);
    });
    const round = ['moon','flame','star','fudo','beast'].includes(id);
    if (round) {
      const y = id === 'fudo' || id === 'flame' ? 18 : 16;
      const r = y === 18 ? 11 : 13;
      oval(metal,15,y,r+1,r);
      oval(trim,15,y-1,r+1,r);
      oval(shade,15,y-1,r-1,r-2);
      oval(base,15,y-2,r-2,r-3);
      poly(light,15-r,y-3, 18,y-r+2, 10,y-4, 6,y+2);
      for (let i = 0; i < 12; ++i) {
        const a = i * Math.PI / 6;
        const xx = 15 + Math.round(r * Math.cos(a)), yy = y-1 + Math.round((r-1)*Math.sin(a));
        dot(metal,xx,yy+1);
        dot(gold,xx,yy);
      }
      if (id === 'moon') {
        crescent(15,15,8);
        star(20,12,4,5);
        dot(snow,16,17);
        dot(gold,20,20);
      } else if (id === 'star') {
        oval(trim,15,15,8,8);
        oval(shade,15,15,7,7);
        both(() => {
          line(trim,8,7, 15,15, 8,23);
          line(gold,10,9, 14,13);
        });
        star(15,15,13,13);
        jewel(15,15,5);
      } else if (id === 'beast') {
        both(() => {
          poly(shade,4,10, 5,2, 12,8);
          poly(light,5,9, 5,2, 11,8);
          poly(gem,6,8, 6,5, 9,7);
        });
        oval(shine,15,16,9,8);
        paw(15,16);
        jewel(15,26,3);
      } else if (id === 'flame') {
        oval(shade,15,17,9,9);
        poly(base,15,25, 9,21, 8,14, 12,17, 12,12, 15,8, 18,14, 21,11, 22,19, 20,23);
        poly(light,15,25, 10,20, 9,16, 13,18, 14,14, 16,10, 17,17, 21,13, 20,22);
        poly(trim,15,25, 11,21, 11,19, 13,20, 16,14, 17,20, 20,17, 18,23);
        poly(shine,15,24, 13,21, 15,18, 17,21);
        jewel(15,25,3);
      } else {
        both(() => {
          poly(trim,7,12, 13,12, 16,16, 16,25, 11,23);
          line(gold,8,12, 11,12, 14,15);
          poly(ink,8,15, 13,16, 14,18, 10,18);
          line(gem,10,16, 13,17);
          poly(shade,9,22, 13,20, 15,21, 15,24);
          line(shine,11,21, 12,24);
          line(metal,10,19, 13,19, 15,17);
        });
        jewel(15,11);
      }
    } else {
      both(() => {
        poly(metal,15,3, 6,7, 4,6, 5,17, 8,23, 15,29);
        poly(trim,15,3, 6,7, 4,6, 6,17, 9,22, 15,28);
        poly(shade,15,6, 7,9, 8,17, 10,21, 15,26);
        poly(base,15,7, 8,9, 10,17, 15,25);
        line(metal,7,9, 15,5);
        line(gold,4,6, 6,7, 15,3);
        line(gold,6,16, 9,21, 12,24);
        dot(shine,6,9);
        dot(gold,12,6);
        if (id === 'holy') {
          feather(13,17,11,10);
          feather(13,21,9,8);
        } else if (id === 'leaf') {
          feather(14,15,10,11);
          feather(14,20,12,10);
          feather(14,24,9,7);
        } else if (id === 'frost') {
          line(shine,9,10, 15,16, 9,21);
          line(light,7,15, 15,15);
        } else {
          poly(light,7,10, 15,14, 13,15, 10,14);
          line(gem,10,14, 13,15);
          poly(shade,9,17, 14,18, 15,24, 13,20);
          line(trim,10,18, 13,20, 15,25);
        }
      });
      if (id !== 'dragon') {
        line(trim,15,5, 15,27);
        line(gold,16,7, 16,25);
        jewel(15,14,5);
      } else jewel(15,9);
    }
  }

  function head() {
    if (id === 'king') {
      both(() => {
        poly(shade,3,8, 8,12, 11,6, 15,11, 15,26, 6,25);
        poly(base,3,8, 9,15, 12,14, 15,6, 15,23, 6,24);
        poly(light,3,8, 7,13, 9,22, 6,20);
        line(shine,4,10, 9,16, 11,16, 15,8);
        line(metal,6,19, 15,18);
        jewel(4,9);
        jewel(11,7,2);
        box(trim,6,21,10,3);
        for (const x of [6,10,14]) {
          oval(shine,x,24,3,2);
          line(base,x-2,25,x,26,x+2,25);
          dot(shade,x,23);
        }
      });
      star(15,6,4,5);
      jewel(15,16,6);
      return;
    }
    if (id === 'leaf' || id === 'star') {
      oval(shade,15,22,13,5);
      oval(ink,15,23,10,3);
      if (id === 'star') {
        poly(shade,5,20, 12,4, 18,2, 27,7, 19,6, 24,19);
        poly(base,7,17, 12,5, 17,3, 25,6, 16,5, 20,16);
        poly(light,8,16, 12,5, 17,3, 14,6, 12,13);
        line(shine,12,6, 14,4, 18,3);
        line(trim,25,6, 27,8, 27,11);
        star(27,12,2,3);
        star(14,10,2,3);
        dot(gem,17,13);
      } else {
        poly(shade,4,19, 10,12, 23,9, 28,13, 23,13, 25,21);
        poly(base,5,18, 10,12, 22,9, 17,13, 20,18);
        poly(light,7,17, 11,12, 20,10, 15,13);
        line(shine,8,15, 11,12, 19,10);
        poly(trim,15,17, 19,8, 24,4, 30,3, 26,10, 23,10, 24,12, 18,14);
        line(gold,17,15, 21,8, 25,5, 29,4);
        line(metal,15,17, 23,9, 27,6);
      }
      poly(metal,6,16, 17,14, 23,16, 25,20, 5,20);
      line(trim,6,16, 15,15, 23,16);
      line(gold,7,17, 12,16);
      poly(base,1,23, 5,19, 14,17, 23,18, 30,23, 21,21, 12,21);
      line(silk,1,23, 6,19, 14,17, 21,18);
      line(light,4,23, 13,20, 21,20, 29,23);
      jewel(16,17,4);
      return;
    }
    if (id === 'moon' || id === 'beast') {
      both(() => {
        poly(shade,15,4, 9,6, 5,11, 3,20, 6,24, 3,27, 15,29);
        poly(base,15,4, 9,6, 6,11, 4,19, 7,24, 13,13, 15,13);
        poly(light,15,5, 9,7, 6,14, 12,9, 15,9);
        line(silk,7,11, 10,7, 14,6);
        poly(ink,15,12, 10,14, 8,18, 10,24, 15,26);
        poly(dark,15,20, 10,22, 15,25);
        line(trim,7,23, 7,18, 10,13, 15,11);
        line(metal,4,27, 10,23, 15,27);
        line(light,5,27, 11,26, 15,28);
        if (id === 'beast') {
          poly(shade,4,14, 3,2, 8,4, 13,8);
          poly(shine,5,13, 3,2, 7,4, 10,9);
          poly(base,6,11, 5,5, 9,8);
          line(shade,5,5, 7,9);
          poly(shine,6,14, 3,18, 5,17, 4,21, 8,18, 7,20, 10,14);
          line(base,5,16, 8,14);
          jewel(6,22);
        }
      });
      if (id === 'moon') {
        oval(shade,15,9,5,5);
        crescent(15,9,5);
        star(18,7,2,2);
      }
      else jewel(15,11,4);
      jewel(15,26,3);
      return;
    }
    if (id === 'flame') {
      fire(10,17,5,13);
      fire(22,17,5,13);
      fire(16,15,6,14);
    }
    if (id === 'frost') {
      both(() => {
        shard(8,21,-4,12);
        shard(11,18,-2,14);
        poly(shade,15,19, 8,16, 3,12, 6,23, 15,28);
        poly(light,15,21, 7,18, 4,14, 7,22, 15,26);
        line(shine,4,14, 7,17, 15,20);
        line(shine,6,21, 15,26);
        jewel(8,21);
      });
      shard(15,21,0,19);
      jewel(15,20,6);
      return;
    }
    both(() => {
      poly(shade,15,6, 10,7, 6,12, 6,22, 11,27, 15,28);
      poly(base,15,6, 10,7, 7,12, 6,16, 15,18);
      poly(light,14,7, 10,8, 7,14, 11,12, 14,13);
      line(shine,9,10, 11,8, 13,8);
      poly(ink,7,15, 15,18, 15,25, 10,23);
      line(gem,9,17, 13,19);
      poly(base,6,16, 8,18, 10,23, 10,27, 6,24);
      line(light,6,18, 8,23, 8,25);
      poly(base,15,20, 10,21, 12,27, 15,29);
      line(light,11,21, 15,20, 15,28);
      line(shade,13,23, 13,26);
      line(trim,6,13, 15,17, 15,6);
      line(metal,8,15, 14,18);
      if (id === 'dragon' || id === 'rage') {
        poly(metal,8,17, 3,12, 2,4, 5,8, 9,10, 11,14);
        poly(trim,7,15, 4,11, 2,4, 5,9, 10,12);
        line(gold,2,4, 5,9, 9,11);
        line(shade,5,12, 8,11);
        if (id === 'dragon') {
          poly(base,6,21, 2,16, 8,18);
          line(light,2,16, 7,18);
        }
      } else if (id === 'holy') wings(9,20);
      else {
        poly(trim,8,19, 3,10, 11,15);
        line(gold,3,10, 11,15);
      }
    });
    if (id === 'rage') {
      fire(15,14,5,12);
      poly(trim,12,12, 18,12, 19,15, 17,18, 14,18, 11,15);
      line(ink,12,14, 14,15);
      line(ink,18,14, 16,15);
      dot(shade,15,17);
    } else jewel(15,14,4);
  }

  function body() {
    const cloth = ['leaf','moon','star'].includes(id);
    both(() => {
      if (id === 'phoenix' || id === 'holy') {
        const y = id === 'phoenix' ? 17 : 20;
        wings(9,y);
        if (id === 'phoenix') {
          feather(9,22,7,8,trim,gold);
          feather(9,25,5,7,light,trim);
        }
      }
      if (id === 'dragon') {
        poly(shade,8,15, 2,8, 8,10, 6,3, 12,8);
        line(light,3,9, 9,12, 6,3, 10,8);
      }
      if (id === 'frost') {
        shard(6,17,-2,11);
        shard(10,14,-1,12);
      }
      if (id === 'flame') fire(7,16,5,13);
      if (cloth) {
        poly(shade,9,9, 15,6, 15,27, 4,29, 8,21, 5,22);
        poly(base,8,13, 14,16, 10,28, 5,28);
        line(light,5,27, 9,21, 8,16);
        line(trim,5,28, 13,26);
        poly(base,9,10, 6,4, 12,6, 15,11);
        line(light,7,5, 12,7, 15,11);
      }
      poly(dark,9,6, 15,4, 15,13, 8,11);
      line(metal,9,6, 15,4);
      line(trim,11,6, 15,5);
      poly(shade,9,8, 15,12, 15,26, 10,25, 8,19);
      for (let y=22; y>=16; y-=3) {
        poly(base,9,y-1, 15,y, 15,y+4, 9,y+1);
        line(shade,9,y, 15,y+3);
        line(light,10,y-1, 14,y+1);
      }
      if (!cloth) {
        poly(shade,9,20, 15,23, 13,28, 6,26);
        poly(base,9,20, 14,23, 12,26, 7,25);
        line(light,9,21, 7,25, 12,26);
        line(trim,7,26, 13,28);
      }
      // Slight asymmetry in the reflected light keeps the cuirass rounded.
      poly(shade,8,10, 15,12, 15,21, 9,18, 7,14);
      poly(base,8,10, 15,12, 15,19, 10,17, 8,15);
      poly(flip ? base : light,9,10, 15,13, 13,16, 8,14);
      line(flip ? light : shine,9,12, 12,12, 13,13);
      line(metal,9,16, 15,19);
      line(trim,10,16, 15,18);
      if (id !== 'phoenix') {
        poly(shade,2,15, 4,9, 8,7, 12,9, 9,16, 6,18);
        poly(base,2,14, 4,9, 8,7, 11,9, 8,14);
        poly(light,3,12, 5,9, 8,8, 10,9, 7,10);
        line(shine,4,10, 7,8, 9,8);
        line(metal,2,14, 8,15, 10,13);
        line(trim,2,13, 8,14, 10,12);
        dot(gold,4,13);
        if (id === 'dragon') {
          line(gem,4,12, 8,11);
          line(trim,8,15, 6,18);
        } else if (id === 'beast') {
          for (const [x,y] of [[5,10],[8,8],[10,9],[12,10]]) {
            oval(light,x,y,3,3);
            line(shine,x-2,y-1, x,y-3, x+2,y-2);
            line(base,x-2,y+2, x,y+3, x+1,y+1);
          }
        } else if (id === 'leaf') feather(10,16,8,7);
      }
      line(ink,9,7, 15,11);
      line(trim,9,8, 15,12);
      line(gold,11,9, 15,11);
      if (id === 'star') {
        star(8,23,2,3);
        dot(gold,5,12);
      }
      if (id === 'flame' || id === 'phoenix') {
        poly(light,15,19, 11,16, 10,12, 13,14, 12,10, 15,14);
        line(trim,11,14, 15,18);
      }
    });
    if (cloth) {
      poly(metal,9,18, 21,9, 23,11, 10,20);
      line(trim,9,18, 21,9);
      line(gold,10,18, 14,15);
    }
    if (id === 'moon') {
      oval(shade,16,14,5,5);
      crescent(16,14,4);
      dot(gem,18,12);
    }
    else jewel(15,14,4);
    box(dark,9,21,14,3);
    box(metal,10,21,12,1);
    box(trim,13,21,6,4);
    box(shade,14,22,4,2);
    line(gold,13,23, 13,21, 16,21);
    box(gem,15,22,2,2);
  }

  function arms() {
    if (id === 'frost') {
      // The opening in this floating crystal bangle remains transparent.
      oval(shade,15,15,13,9);
      oval(base,15,14,13,9);
      oval(light,15,13,12,8);
      oval(shade,15,13,10,6);
      oval(null,15,14,9,5);
      both(() => {
        shard(7,22,-3,11);
        shard(11,25,-2,11);
        line(shine,4,10, 8,6, 14,5);
        line(shine,4,18, 5,21, 12,24);
      });
      shard(15,28,0,15);
      jewel(15,22,5);
      return;
    }
    if (id === 'beast') {
      poly(shade,10,18, 21,15, 29,20, 21,29, 12,25);
      poly(base,13,20, 20,15, 28,19, 20,27);
      for (let i=0;i<4;++i) {
        const x=17+3*i, y=27-3*i;
        oval(light,x,y,3,3);
        line(shine,x-2,y-1,x,y-3,x+1,y-3);
        line(base,x,y+3,x+2,y+1);
      }
      oval(shade,13,16,9,9);
      oval(light,13,15,9,8);
      for (const [x,y] of [[6,13],[9,8],[15,6],[21,9],[23,15]]) {
        oval(shade,x,y,4,4);
        oval(shine,x,y-1,3,3);
        oval(base,x,y,2,2);
        dot(light,x-1,y-1);
      }
      poly(shade,8,17, 10,15, 15,13, 19,16, 18,19, 16,20, 13,19, 9,20);
      poly(base,9,17, 11,15, 15,13, 18,16, 17,18, 13,18, 10,19);
      line(light,10,17, 13,15, 15,15);
      jewel(24,23);
      return;
    }
    // Open cuff, overlapping plates, then four articulated fingers and thumb.
    if (id === 'holy') wings(11,17);
    if (id === 'flame' || id === 'asura') fire(12,15,6,13);
    if (id === 'leaf') feather(14,15,10,11);
    if (id === 'dragon') {
      poly(base,10,15, 5,7, 12,10, 10,3, 17,10);
      line(trim,5,7, 13,11, 10,3);
    }
    poly(shade,9,12, 16,3, 23,5, 29,13, 28,18, 19,24);
    poly(base,10,12, 16,4, 23,6, 27,13, 25,17, 17,21);
    poly(light,11,11, 17,4, 21,5, 14,14);
    line(shine,11,10, 16,4, 20,5);
    poly(ink,16,3, 20,2, 26,5, 30,13, 29,17, 24,10);
    poly(shade,20,3, 26,6, 29,13, 24,7);
    line(trim,15,4, 21,6, 26,11, 28,17);
    line(gold,16,3, 21,5, 24,8);
    line(metal,10,12, 15,14, 19,20, 25,17);
    line(trim,11,11, 16,13, 20,19, 25,16);
    line(silk,13,11, 16,8, 18,8);
    if (id === 'star') {
      star(19,11,5,7);
      dot(gem,24,15);
    } else if (id === 'moon') {
      oval(shade,19,11,5,5);
      crescent(19,11,5);
      dot(gem,21,10);
    }
    else jewel(19,12,id === 'gold' ? 5 : 4);
    poly(dark,4,17, 9,12, 15,14, 21,22, 14,28, 5,24);
    poly(base,5,16, 9,13, 15,15, 18,21, 13,24);
    poly(light,5,17, 10,13, 14,15, 12,19);
    line(shine,5,16, 9,13, 13,14);
    const claws = id === 'dragon' || id === 'asura';
    for (let i=0;i<4;++i) {
      at(i*3,i*2,() => {
        poly(ink,2,21, 5,16, 10,18, 7,24, 4,24);
        poly(shade,3,21, 5,17, 9,18, 6,23);
        poly(base,3,21, 5,17, 8,18, 5,22);
        line(light,3,20, 5,17, 7,18);
        line(shade,4,20, 6,21);
        line(shine,4,19, 5,18);
        if (claws) {
          poly(metal,2,24, 3,20, 5,21);
          line(gold,2,24, 3,21);
        }
        if (id === 'gold') dot(gem,6,19);
      });
    }
    poly(ink,10,15, 15,15, 19,19, 16,22, 10,20, 8,18);
    poly(base,10,16, 15,16, 17,19, 14,20, 9,18);
    line(light,9,18, 11,16, 15,16);
    line(shine,10,17, 13,16);
    line(shade,13,17, 12,19);
  }

  function legs() {
    const soft = id === 'ghost' || id === 'moon';
    if (id === 'ghost') {
      poly(shade,12,15, 14,7, 19,8, 20,3, 23,6, 28,2, 27,10);
      line(gem,14,7, 18,10, 20,4, 23,7, 27,3);
    }
    function boot(rear) {
      const hi = rear ? light : shine;
      const mid = rear ? base : light;
      const low = rear ? shade : base;
      // Sole, heel, toe and vamp.
      poly(ink,2,25, 9,20, 18,20, 18,28, 13,28, 13,27, 10,29, 2,29);
      box(shade,3,26,8,3);
      box(metal,14,26,4,2);
      line(trim,3,27, 10,27, 14,25, 18,25);
      poly(shade,2,24, 9,21, 11,15, 17,14, 18,24, 10,26, 2,26);
      poly(low,2,24, 8,22, 11,17, 15,19, 11,24, 6,25);
      poly(mid,3,24, 8,22, 10,22, 8,24);
      line(hi,3,24, 7,22, 9,22);
      line(shade,8,22, 11,24, 11,25);
      line(mid,10,21, 14,23);
      if (!soft) line(trim,9,22, 12,24);
      if (id === 'holy' || id === 'wind') {
        feather(14,18,7,7);
        feather(13,16,8,10);
        if (id === 'wind') feather(13,12,9,rear ? 7 : 10,silk,shine);
      }
      if (id === 'dragon') {
        poly(shade,12,17, 5,12, 10,13, 8,7, 15,13);
        line(trim,6,12, 11,14, 8,7, 12,10);
        poly(shade,2,26, 2,21, 5,23, 9,26);
        line(trim,2,21, 4,24, 8,26);
        line(shine,3,22, 5,23);
      }
      if (id === 'flame') fire(10,17,5,12);
      if (id === 'frost') {
        shard(12,18,-5,13);
        shard(10,19,-6,9);
        line(shine,3,25, 7,25, 10,23);
      }
      if (id === 'leaf') feather(14,19,7,9);
      // Shaft with a dark interior along the top edge.
      poly(dark,9,8, 18,6, 21,8, 18,18, 19,21, 14,23, 10,19, 11,16);
      poly(shade,10,8, 20,8, 17,18, 18,21, 14,22, 11,19);
      poly(low,10,9, 17,10, 14,20, 11,18);
      poly(mid,10,9, 13,10, 12,17, 11,18);
      line(hi,11,11, 11,15);
      line(metal,11,18, 15,20, 18,18);
      line(trim,11,17, 15,19, 17,18);
      if (soft || id === 'leaf') {
        line(trim,11,12, 17,16, 12,18);
        line(gold,17,12, 11,16, 15,18);
        if (soft) line(light,3,25, 6,25, 8,24);
      } else {
        poly(metal,9,9, 15,14, 21,9, 20,12, 15,17, 10,13);
        line(trim,10,11, 15,15, 20,11);
        line(gold,10,10, 14,13);
      }
      poly(shade,9,6, 17,5, 21,7, 20,10, 15,12, 10,10);
      poly(low,9,6, 15,8, 21,7, 20,9, 15,11, 10,9);
      line(ink,10,6, 15,5, 20,6);
      line(mid,10,7, 15,8, 20,7);
      line(hi,10,7, 14,8);
      if (id === 'beast') {
        for (const x of [10,13,16,19]) {
          const y = x === 10 || x === 19 ? 8 : 9;
          oval(mid,x,y,2,3);
          line(hi,x-2,y-1, x,y-3, x+1,y-2);
        }
        for (const x of [4,7,10]) {
          oval(mid,x,25,2,2);
          line(hi,x-1,24,x,23,x+1,23);
          dot(shade,x,26);
        }
      }
      if (id === 'leaf') {
        poly(metal,8,7, 18,6, 21,7, 17,14, 11,12);
        poly(trim,9,7, 18,7, 21,7, 16,12, 11,11);
        line(gold,9,7, 14,9, 20,7);
      }
      if (id === 'star') {
        poly(shade,8,7, 20,6, 20,11, 16,14, 10,12);
        line(trim,8,7, 15,8, 20,6);
        line(light,9,9, 11,12, 15,14, 20,11);
        star(15,11,4,5);
        dot(gem,12,10);
      }
      else if (id === 'ghost') line(gem,12,9, 15,11, 20,8);
      else jewel(15,10,3);
    }
    at(9,-3,() => boot(true));
    line(ink,19,8, 22,11, 19,21, 20,24, 19,25);
    boot(false);
  }

  const paint = {weapon, shield, head, body, arms, legs}[slot];
  if (typeof paint !== 'function') return;
  paint();

  ctx.save();
  for (let y = 0; y < 32; ++y) {
    for (let x = 0; x < 32; ++x) {
      const i = y * 32 + x;
      let c = grid[i];
      if (!c && (x && grid[i - 1] || x < 31 && grid[i + 1] || grid[i - 32] || grid[i + 32])) c = ink;
      if (!c) continue;
      ctx.fillStyle = c;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  ctx.restore();
}
export const WardrobeIcons = {draw};
