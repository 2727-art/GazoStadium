import { COLS, ROWS, TILE, TOWN_OBJECTS, tileAt, isCrystalWall } from './game-core.mjs?v=adventure-xp-v2';

const WIDTH = COLS * TILE;
const HEIGHT = ROWS * TILE;
const HALF = TILE / 2;

function canvasOf(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function hash(x, y, salt = 0) {
  let n = Math.imul(x + 1, 0x1f123bb5) ^ Math.imul(y + 1, 0x5f356495) ^ salt;
  n = Math.imul(n ^ (n >>> 15), 0x27d4eb2d);
  return (n ^ (n >>> 16)) >>> 0;
}

function fill(ctx, color, x, y, w, h) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

function coverage(mask, x, y) {
  const fx = Math.max(0, Math.min(COLS - 1, x / HALF - 0.5));
  const fy = Math.max(0, Math.min(ROWS - 1, y / HALF - 0.5));
  const ix = Math.floor(fx), iy = Math.floor(fy);
  const right = Math.min(COLS - 1, ix + 1), below = Math.min(ROWS - 1, iy + 1);
  const sx = fx - ix, sy = fy - iy;
  const top = mask[iy * COLS + ix] * (1 - sx) + mask[iy * COLS + right] * sx;
  const bottom = mask[below * COLS + ix] * (1 - sx) + mask[below * COLS + right] * sx;
  return top * (1 - sy) + bottom * sy;
}

// Packed RGB values avoid hundreds of thousands of individual canvas drawing calls.
const PAL = [
  0x779c5b, 0x7b9f5d, 0x80a461, 0x85a763, 0x89aa66, // meadow
  0x6f9154, 0x99a96b, 0xafaa77, 0xc6b07b, 0xd3bb86, 0xd9c38e, // path verge and sand
  0x9e9273, 0xb6a78a, 0xc0b196, 0xc9b99d, 0xd4c4a6, 0xcebea3, // stone plaza
  0x75945a, 0xaaa573, 0xb6a171, 0x6c8265, 0x93c0a1, 0x6dac98,
  0x599b91, 0x4e918e, 0x47898a, 0x518f8c, // creek bank and water
];

// All four palettes use the same material indices. The meadow becomes a
// snowfield in winter, but the river keeps its open-water bands at every depth.
const GROUND_PALETTES = {
  summer: PAL,
  spring: [
    0x86a76b, 0x8aac6e, 0x90b272, 0x96b677, 0x9ab97a,
    0x7b9b62, 0xaab47d, 0xbabe89, 0xd2bb8c, 0xddc698, 0xe2cc9e,
    0xa79a80, 0xbbae96, 0xc6b99f, 0xcebea6, 0xd6cbb0, 0xd2c4ab,
    0x859e68, 0xb3ad83, 0xb7a781, 0x738d76, 0xa1c7ad, 0x7ab6a6,
    0x66a59b, 0x539b97, 0x489392, 0x529a96,
  ],
  autumn: [
    0xa8965a, 0xae9c60, 0xb5a064, 0xbba66a, 0xbeab6e,
    0x9d8b57, 0xb7a06a, 0xc1aa77, 0xcab081, 0xd5b988, 0xddc18f,
    0x9c8971, 0xb6a189, 0xc3af94, 0xceb89c, 0xd7c4a5, 0xcebaa0,
    0xa7955b, 0xb59c6e, 0xb49a70, 0x797f66, 0xa7b8a1, 0x7aa395,
    0x63988d, 0x538c87, 0x487e81, 0x548889,
  ],
  winter: [
    0xcbdce4, 0xd5e3e9, 0xdeeaee, 0xe6eff1, 0xedf4f3,
    0xaabfcd, 0xf2f7f5, 0xc5d6e1, 0xaabcc9, 0xbdb9ac, 0xc6c2b3,
    0x99a5ad, 0xa5afb4, 0xb8bfc0, 0xc3c9c9, 0xd5d9d5, 0xc8cecf,
    0xe9f2f3, 0xf6faf7, 0xccdfea, 0x91afc2, 0xbad4e1, 0x8fb8cb,
    0x78a5b9, 0x648fa5, 0x587d96, 0x628aa1,
  ],
};

const grassColors = {
  summer: ['#709354', '#6c9053', '#a0b875'],
  spring: ['#7d9f65', '#789960', '#b1c887'],
  autumn: ['#a18d56', '#978351', '#d0b77b'],
};
const petalColors = ['#cb91a1', '#efb2c4', '#f8cdd6', '#ffe1dc'];
const leafColors = ['#a35f43', '#c56e42', '#dc9250', '#ce6850', '#e1a956'];

function terrainMasks(game) {
  const water = new Uint8Array(COLS * ROWS);
  const road = new Uint8Array(COLS * ROWS);
  const plaza = new Uint8Array(COLS * ROWS);
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const t = tileAt(game, x, y), i = y * COLS + x;
      water[i] = t === 'water' || t === 'bridge';
      road[i] = t === 'path' || t === 'plaza' || t === 'bridge';
      plaza[i] = t === 'plaza';
    }
  }
  return { water, road, plaza };
}

function meadowColor(x, y) {
  const area = Math.sin(x * .065 + Math.sin(y * .089)) + Math.cos(y * .108 - x * .027)
    + .55 * Math.sin(x * .18 + y * .127);
  if (area < -1.75) return 0;
  if (area < -.62) return 1;
  if (area < .48) return 2;
  return area < 1.6 ? 3 : 4;
}

function snowColor(x, y) {
  const sweep = Math.sin(y * .077 + Math.sin(x * .031) * 1.7 + x * .009)
    + .55 * Math.cos(x * .046 - y * .039) + .17 * Math.sin(y * .23 + x * .06);
  if (sweep < -1.35) return 0;
  if (sweep < -.60) return 1;
  if (sweep < .25) return 2;
  return sweep < 1.18 ? 3 : 4;
}

function plazaColor(x, y, amount) {
  if (amount < .47) return 8;
  if (amount < .51) return 11;
  const row = Math.floor(y / 4), yy = y % 4;
  const staggered = x + (row % 2) * 4 + hash(row, 27) % 3;
  const slab = Math.floor(staggered / 8), xx = staggered % 8;
  const tint = hash(slab, row, 64) % 4;
  if (yy === 0 || xx === 0) return 12;
  if (yy === 1 && xx > 1 && tint !== 0) return 15;
  return [13, 14, 14, 16][tint];
}

function creekColor(x, y, amount) {
  if (amount < .37) return 17;
  if (amount < .41) return 18;
  if (amount < .46) return 19;
  if (amount < .50) return 20;
  if (amount < .55) return 21;
  if (amount < .63) return 22;
  if (amount < .76) return 23;
  if (amount < .90) return 24;
  return Math.sin(y * .52 + Math.sin(x * .09)) > .25 ? 25 : 26;
}

function townBase(ctx, masks, palette, fieldColor) {
  const w = WIDTH / 2, h = HEIGHT / 2;
  const image = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const wx = x + .5 + .75 * Math.sin(y * .17) + .5 * Math.sin(y * .29 + x * .032);
      const wy = y + .5 + .8 * Math.sin(x * .13) + .5 * Math.sin(x * .24 + y * .035);
      const water = coverage(masks.water, wx, wy);
      const road = coverage(masks.road, wx, wy);
      let index;
      if (water > .33) index = creekColor(x, y, water);
      else if (road > .35) {
        const plaza = coverage(masks.plaza, x + .5, y + .5);
        if (plaza > .43) index = plazaColor(x, y, plaza);
        else if (road < .40) index = 6;
        else if (road < .44) index = 7;
        else if (road < .51) index = 8;
        else index = Math.sin(x * .17 + y * .23) + Math.cos(x * .08 - y * .21) > .9 ? 10 : 9;
      } else index = fieldColor(x, y);
      const rgb = palette[index], p = (y * w + x) * 4;
      image.data[p] = rgb >> 16;
      image.data[p + 1] = (rgb >> 8) & 255;
      image.data[p + 2] = rgb & 255;
      image.data[p + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
}

function grassTuft(ctx, x, y, variant, colors) {
  const direction = variant % 2 ? 1 : -1;
  fill(ctx, colors[0], x - 1, y, 4, 1);
  fill(ctx, colors[1], x, y - 2, 1, 2);
  fill(ctx, colors[0], x + direction * 2, y - 1, 1, 1);
  if (variant % 3) fill(ctx, colors[2], x - direction, y - 3, 1, 2);
}

function flowers(ctx, x, y, variant) {
  const bloom = ['#eee4b9', '#e8c86f', '#d7b9b2'][variant % 3];
  for (const [dx, dy] of [[-2, 0], [2, 2], [4, -2]]) {
    fill(ctx, '#74935b', x + dx, y + dy + 1, 1, 2);
    fill(ctx, bloom, x + dx - 1, y + dy, 2, 1);
  }
}

function snowRipple(ctx, x, y, variant) {
  const width = 3 + (variant >>> 8) % 5;
  fill(ctx, '#c2d5e0', x + 1, y + 1, width - 1, 1);
  fill(ctx, '#f5f8f5', x, y, width, 1);
  if (variant % 5 === 0) {
    // A little dry grass pokes out of the drift.
    fill(ctx, '#aaa592', x + 2, y - 1, 1, 2);
    fill(ctx, '#b9b09c', x + 1, y - 2, 1, 1);
  }
}

function townDetails(ctx, game, masks, season) {
  const snowy = season === 'winter';
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const tag = hash(x, y, 7);
      for (let n = 0; n < 3; n++) {
        const r = hash(x * 3 + n, y, 791);
        const px = x * HALF + (r % HALF), py = y * HALF + ((r >>> 5) % HALF);
        const water = coverage(masks.water, px, py), road = coverage(masks.road, px, py);
        if (water < .27 && road < .27 && r % 7 < 4) {
          if (snowy) {
            if (n === 0 && tag % 3 === 0) snowRipple(ctx, px, py, r);
          } else if (season !== 'autumn' && n === 0 && tag % 9 === 0) {
            flowers(ctx, px, py, tag);
          } else grassTuft(ctx, px, py, r, grassColors[season]);
        } else if (water > .72 && r % 3 === 0) {
          fill(ctx, snowy ? '#90b5c8' : '#72a99c', px, py, 2 + r % 4, 1);
          if (r % 4 === 0) fill(ctx, snowy ? '#a9c9d6' : '#85b5a5', px + 4, py - 1, 2, 1);
        } else if (water < .28 && road > .55 && coverage(masks.plaza, px, py) < .31 && r % 4 < 2) {
          fill(ctx, snowy ? '#aaa99f' : '#bba579', px, py, 2 + r % 2, 1);
          fill(ctx, snowy ? '#d2d0c3' : '#e2cca0', px, py - 1, 2, 1);
        }
      }
      if (!snowy && tileAt(game, x, y) === 'water' && tag % 7 === 0) {
        const px = x * HALF + 5, py = y * HALF + 8;
        fill(ctx, '#69988a', px, py + 1, 4, 1);
        fill(ctx, '#84a697', px + 1, py, 2, 1);
      }
    }
  }
}

// Wind leaves tight pockets at the roots and feathers the edges of each
// pocket in the same direction. Every fleck stays on its original world pixel.
function scatterFoliage(ctx, masks, season, cx, cy, radius, count, seed) {
  const petals = season === 'spring';
  const colors = petals ? petalColors : leafColors;
  for (let i = 0; i < count; i++) {
    const r = hash(seed, i, 1703), s = hash(i, seed, 992);
    const dx = (((r & 255) + ((r >>> 8) & 255)) / 255 - 1) * radius;
    const dy = (((s & 255) + ((s >>> 8) & 255)) / 255 - 1) * radius * .41;
    const x = Math.round(cx + dx), y = Math.round(cy + dy + dx * .18);
    if (coverage(masks.water, x, y) > .29) continue;
    if (coverage(masks.road, x, y) > .55 && r % 5 !== 0) continue;
    const direction = r % 2 ? -1 : 1;
    const color = colors[1 + (s >>> 20) % (colors.length - 1)];
    fill(ctx, colors[0], x, y + 1, petals ? 1 : 2, 1);
    fill(ctx, color, x, y, 1 + (r >>> 17) % 2, 1);
    if (!petals || s % 4 === 0) fill(ctx, color, x + direction, y - 1, 1, 1);
    if (!petals && s % 3 === 0) fill(ctx, '#925c42', x - direction, y + 1, 1, 1);
  }
}

function treeFall(ctx, masks, season) {
  for (const [i, obj] of TOWN_OBJECTS.entries()) {
    if (obj.kind !== 'tree') continue;
    const cx = obj.x * HALF, cy = obj.y * HALF;
    const lean = 5 + hash(i, 22) % 13;
    scatterFoliage(ctx, masks, season, cx + lean, cy + 2, 21, 23, i);
    scatterFoliage(ctx, masks, season, cx + lean * 2, cy + 7, 29, 11, i + 131);
  }
  // The breeze carries small deposits to the sheltered verges around town.
  for (const [x, y] of [[2.8, 8.4], [8.45, 5.75], [9.2, 10.5], [13.5, 5.7],
    [14.4, 10.9], [8.3, 12.8], [18, 11.1], [15.1, 13.3]]) {
    scatterFoliage(ctx, masks, season, x * HALF, y * HALF, 22, 22, Math.round(x * y * 56));
  }
}

function snowBanks(ctx, masks) {
  function mound(x, y, width, height) {
    x = Math.round(x); y = Math.round(y);
    // Keep the visible foot of the bank on land and the path centre clear.
    if ([x - width / 2, x, x + width / 2].some(px =>
      coverage(masks.water, px, y) > .26 || coverage(masks.road, px, y) > .75)) return;
    fill(ctx, '#b1c8d5', x - Math.floor(width / 2) + 2, y + 1, width - 1, 1);
    for (let row = 0; row < height; row++) {
      const spread = Math.sqrt((row + .35) / height);
      const left = Math.ceil(x - width * (.21 + .29 * spread));
      const right = Math.round(x - width * .15 + width * .67 * spread);
      const cap = row < 2 ? '#f8faf5' : '#eaf2f0';
      fill(ctx, cap, left, y - height + row + 1, right - left, 1);
      if (row > 0) {
        const shade = Math.ceil((right - left) * .21) + row;
        fill(ctx, row === height - 1 ? '#c1d5df' : '#d9e6ea', right - shade, y - height + row + 1, shade, 1);
      }
    }
  }
  for (const [i, obj] of TOWN_OBJECTS.entries()) {
    if (obj.kind === 'tree' && i % 3 !== 0) {
      const r = hash(i, 21, 407);
      mound(obj.x * HALF + 8, obj.y * HALF + 2, 10 + r % 9, 3 + (r >>> 8) % 3);
    }
  }
  // Along the swept approaches the packed track sits below loose snow.
  for (const [x, y, w, h] of [[2.9, 7.0, 17, 3], [7.6, 8.94, 21, 4],
    [9.14, 10.72, 18, 4], [13.66, 5.79, 14, 3], [14.63, 10.43, 21, 4],
    [16.95, 11.42, 13, 3], [6.05, 10.1, 17, 3], [14.35, 13.2, 22, 3]]) {
    mound(x * HALF, y * HALF, w, h);
  }
}

function bridge(ctx, snowy) {
  const left = 5 * HALF - 1, top = 11 * HALF - 2, height = 3 * HALF + 4;
  fill(ctx, '#625e46', left, top, 19, height);
  for (let y = 1; y < height - 1; y += 3) {
    const color = Math.floor(y / 3) % 3 === 1 ? '#b18959' : '#c09a67';
    fill(ctx, color, left + 1, top + y, 16, 2);
    fill(ctx, '#d2ad78', left + 2, top + y, 12, 1);
    if (y % 4 === 1) fill(ctx, '#98744d', left + 6 + y % 6, top + y + 1, 3, 1);
  }
  for (const dx of [0, 17]) {
    fill(ctx, '#735a41', left + dx, top + 1, 2, height - 2);
    fill(ctx, '#b99966', left + dx, top + 1, 1, height - 3);
    for (const dy of [0, 15, 32, height - 3]) {
      fill(ctx, '#755c43', left + dx - 1, top + dy - 3, 3, 6);
      fill(ctx, '#d0aa74', left + dx - 1, top + dy - 3, 3, 2);
      fill(ctx, '#b18a5c', left + dx - 1, top + dy - 1, 1, 3);
      if (snowy) {
        fill(ctx, '#bdd0db', left + dx - 1, top + dy - 2, 3, 1);
        fill(ctx, '#edf4f1', left + dx - 1, top + dy - 3, 3, 1);
      }
    }
    if (snowy) {
      fill(ctx, '#dbe8ea', left + dx, top + 2, 1, 8);
      fill(ctx, '#eaf1f1', left + dx, top + 18, 1, 10);
      fill(ctx, '#dae7ea', left + dx, top + 36, 1, 7);
    }
  }
}

function stoneFloor(ctx, x, y, seed) {
  const r = hash(x, y, seed), px = x * HALF, py = y * HALF;
  const base = ['#515a67', '#535d69', '#525b68', '#55606b'][(r >>> 5) % 4];
  fill(ctx, base, px, py, HALF, HALF);
  for (let n = 0; n < 3; n++) {
    const slab = hash(x * 3 + n, y, seed ^ 137);
    if (slab % 6 === 0) continue;
    const w = 4 + (slab >>> 5) % 4, h = 2 + (slab >>> 12) % 3;
    const sx = px + (slab >>> 16) % (HALF - w), sy = py + 1 + n * 5;
    fill(ctx, '#4a5361', sx + 1, sy + h - 1, w - 1, 1);
    fill(ctx, slab % 3 === 0 ? '#606875' : '#596370', sx, sy + 1, w, h - 2);
    fill(ctx, '#626c76', sx + 1, sy, w - 2, 1);
  }
  const pointX = px + 4 + (r >>> 10) % 7, pointY = py + 4 + (r >>> 12) % 6;
  if (r % 3 === 0) {
    fill(ctx, '#46515e', pointX, pointY, 4, 1);
    fill(ctx, '#626a73', pointX + 1, pointY - 1, 3, 1);
    fill(ctx, '#626a73', pointX - 2, pointY + 3, 1, 1);
  }
  if (r % 5 === 0) {
    fill(ctx, '#485260', px + 1, py + 13, 4, 1);
    fill(ctx, '#485260', px + 4, py + 12, 2, 1);
  }
}

function crystalFloor(ctx, x, y) {
  const px = x * HALF, py = y * HALF;
  // Broken stone with three amber points, distinct from the decorative blue crystals.
  fill(ctx, '#68483f', px + 1, py + 5, 14, 8);
  fill(ctx, '#403843', px + 3, py + 11, 11, 2);
  fill(ctx, '#9c6147', px + 1, py + 12, 2, 2);
  fill(ctx, '#bc8050', px + 12, py + 4, 3, 1);
  for (const [dx,dy,height] of [[3,10,5],[7,11,9],[11,10,4]]) {
    fill(ctx, '#dc8e53', px + dx, py + dy - height, 2, height);
    fill(ctx, '#a45843', px + dx + 2, py + dy - height + 2, 1, height - 2);
    fill(ctx, '#ffd68b', px + dx, py + dy - height, 1, height - 1);
    fill(ctx, '#f1a35b', px + dx + 1, py + dy - height - 1, 1, 2);
  }
}

function wallMass(ctx, x, y, seed) {
  const r = hash(x, y, seed), px = x * HALF, py = y * HALF;
  fill(ctx, ['#262c3a', '#272d3b', '#292e3d'][r % 3], px, py, HALF, HALF);
  if (r % 3 === 2) return;
  const ix = px + (r >>> 6) % 8, iy = py + 3 + (r >>> 11) % 7;
  if (r % 3 === 0) {
    fill(ctx, '#2c3343', ix + 2, iy - 2, 5, 3);
    fill(ctx, '#2e3545', ix + 1, iy - 1, 7, 2);
  }
  fill(ctx, '#2f3646', ix + 1, iy, 6, 1);
  fill(ctx, '#313747', ix, iy + 1, 3, 1);
  fill(ctx, '#202735', ix + 4, iy + 2, 4, 1);
  if (r % 4 === 1) fill(ctx, '#3c4150', ix + 2, iy - 1, 2, 1);
}

function wallRim(ctx, game, x, y, seed) {
  const px = x * HALF, py = y * HALF;
  const open = (dx, dy) => {
    const tile = tileAt(game, x + dx, y + dy);
    return tile !== 'wall' && !isCrystalWall(tile);
  };
  if (open(0, 1)) {
    const r = hash(x, y, seed);
    for (let i = 0; i < HALF; i += 2) {
      const h = 6 + ((r >>> (i % 13)) & 1);
      fill(ctx, '#535969', px + i, py + HALF - h - 1, 2, 1);
      fill(ctx, '#3e4557', px + i, py + HALF - h, 2, h - 1);
      fill(ctx, '#292e3e', px + i, py + HALF - 1, 2, 1);
    }
    for (const offset of [2, 8, 13]) {
      fill(ctx, '#343a4c', px + offset, py + 11 + (offset % 2), 1, 4);
      fill(ctx, '#4d5263', px + offset + 1, py + 10, 1, 3);
    }
    fill(ctx, '#3c4452', px, py + HALF, HALF, 1);
    fill(ctx, '#49525f', px, py + HALF + 1, HALF, 1);
  }
  if (open(0, -1)) {
    fill(ctx, '#373e4e', px, py, HALF, 2);
    fill(ctx, '#454c59', px + 1, py, HALF - 2, 1);
  }
  if (open(-1, 0)) {
    fill(ctx, '#383f50', px, py + 1, 2, HALF - 2);
    fill(ctx, '#4a5160', px, py + 2, 1, HALF - 5);
  }
  if (open(1, 0)) fill(ctx, '#373e50', px + HALF - 2, py + 1, 2, HALF - 2);
}

// Faceted violet quartz with a bright seam. A nick in the centre makes a
// half-broken wall recognisable even when the player cannot distinguish colours.
function crystalWall(ctx,x,y,cracked) {
  const pattern = [
    '.......d........',
    '......dmh.......',
    '..dd..dmhh...d..',
    '..dmh.dmmh..dh..',
    '..dmhhdkmh.dmhd.',
    '.ddmmhdkkhdmmhd.',
    '.ddmmhdkkhdmmhd.',
    '..dkkkdkkdkmhd..',
    '...dkkdkddmhd...',
    '.dd.dkkddkmd.dd.',
    '.dmd.dddkmd.dhd.',
    '..dmddddddddmd..',
    '...dmmmmmmmmd...',
    '....dkkmkkdd....',
    '.....dddddd.....',
  ];
  const colors = {d:'#483454',k:'#885889',m:'#bd86c6',h:'#efd6ef'};
  for (let row=0;row<pattern.length;row++) {
    for (let col=0;col<pattern[row].length;col++) {
      const color = colors[pattern[row][col]];
      if (color) fill(ctx,color,x*HALF+col,y*HALF+row,1,1);
    }
  }
  if (cracked) {
    for (const [dx,dy,w,h] of [[6,2,2,4],[7,5,3,2],[8,6,2,3],[6,8,3,2],[6,9,2,3],[4,11,3,2]]) {
      fill(ctx,'#302532',x*HALF+dx,y*HALF+dy,w,h);
    }
  }
}

function stair(ctx, point, up) {
  const x = point.x * HALF, y = point.y * HALF;
  fill(ctx, '#303441', x, y + 1, 16, 14);
  fill(ctx, up ? '#689a92' : '#ba9466', x + 1, y + 1, 14, 1);
  fill(ctx, '#686c73', x + 1, y + 2, 2, 12);
  fill(ctx, '#42444e', x + 13, y + 2, 2, 12);
  for (let i = 0; i < 4; i++) {
    const inset = up ? 3 + Math.floor((3 - i) / 2) : 3 + Math.floor(i / 2);
    const w = 16 - inset * 2;
    const riser = up ? ['#76868a','#748186','#707b81','#68747a'][i] : ['#857f76','#706f6d','#5b6065','#4b525b'][i];
    const lip = up ? ['#c0cfba','#aebfaf','#9fb1a8','#90a49e'][i] : ['#c3ae8d','#ae9e85','#90897c','#727675'][i];
    fill(ctx, riser, x + inset, y + 2 + i * 3, w, 3);
    fill(ctx, lip, x + inset, y + 2 + i * 3, w, 1);
  }
  fill(ctx, up ? '#8dc4ad' : '#d8b276', x + 1, y + 14, 14, 1);
  // The direction glyph remains visible in monochrome as well as by lantern color.
  const glyphY = up ? y - 4 : y + 16;
  fill(ctx, '#282f39', x + 4, glyphY, 8, 4);
  const accent = up ? '#a1d2bb' : '#e7c28a';
  for (let i = 0; i < 3; i++) {
    const row = glyphY + (up ? i : 2 - i);
    fill(ctx, accent, x + 7 - i, row, 1, 1);
    fill(ctx, accent, x + 8 + i, row, 1, 1);
  }
}

function cave(ctx, game) {
  const seed = (game.seed ^ Math.imul(game.floor, 65737)) >>> 0;
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const tile = tileAt(game, x, y);
      if (tile === 'wall' || isCrystalWall(tile)) wallMass(ctx, x, y, seed);
      else {
        stoneFloor(ctx, x, y, seed);
        if (tile === 'shards') crystalFloor(ctx,x,y);
      }
    }
  }
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const tile = tileAt(game,x,y);
      if (tile === 'wall' || isCrystalWall(tile)) wallRim(ctx, game, x, y, seed);
      if (isCrystalWall(tile)) crystalWall(ctx,x,y,tile === 'vein-cracked');
    }
  }
  stair(ctx, game.dungeon.up, true);
  stair(ctx, game.dungeon.down, false);
}

function caveProps(ctx, game, images) {
  const seed = (game.seed + game.floor * 3853) >>> 0;
  const sites = [];
  for (let y = 1; y < ROWS - 1; y++) {
    for (let x = 1; x < COLS - 1; x++) {
      if (tileAt(game, x, y) !== 'wall' || tileAt(game, x, y + 1) !== 'floor') continue;
      sites.push({ x, y, r: hash(x, y, seed) });
    }
  }
  sites.sort((a, b) => a.r - b.r);
  const chosen = [];
  for (const site of sites) {
    if (chosen.some(p => Math.abs(p.x - site.x) + Math.abs(p.y - site.y) < 4)) continue;
    const img = chosen.length % 3 === 1 ? images.boulder : images.crystal;
    chosen.push(site);
    if (img) {
      const width = Math.round(img.width * .8), height = Math.round(img.height * .8);
      const x = site.x * TILE + TILE / 2 - Math.floor(width / 2);
      const y = (site.y + 1) * TILE - height - 4;
      if (img === images.crystal) {
        const cx = x + width / 2, cy = y + height * .72, radius = TILE * 1.42;
        const glow = ctx.createRadialGradient(cx, cy, 1, cx, cy, radius);
        glow.addColorStop(0, 'rgba(115,182,211,.25)');
        glow.addColorStop(.48, 'rgba(103,163,203,.11)');
        glow.addColorStop(1, 'rgba(82,136,181,0)');
        ctx.fillStyle = glow;
        ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
      }
      ctx.drawImage(img, x, y, width, height);
    }
    if (chosen.length === 6) break;
  }
}

function caveVignette(ctx) {
  ctx.save();
  ctx.scale(WIDTH, HEIGHT);
  const shade = ctx.createRadialGradient(.5, .51, .25, .5, .51, .72);
  shade.addColorStop(0, 'rgba(11,16,32,0)');
  shade.addColorStop(.55, 'rgba(11,16,32,.10)');
  shade.addColorStop(1, 'rgba(9,14,29,.31)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 1, 1);
  ctx.restore();
}

export function buildGround(game, images = {}, season = 'summer') {
  const low = canvasOf(WIDTH / 2, HEIGHT / 2), lowContext = low.getContext('2d');
  if (game.zone === 'town') {
    const masks = terrainMasks(game);
    if (!Object.hasOwn(GROUND_PALETTES, season)) season = 'summer';
    const snowy = season === 'winter';
    townBase(lowContext, masks, GROUND_PALETTES[season], snowy ? snowColor : meadowColor);
    townDetails(lowContext, game, masks, season);
    if (season === 'spring' || season === 'autumn') treeFall(lowContext, masks, season);
    if (snowy) snowBanks(lowContext, masks);
    bridge(lowContext, snowy);
  } else cave(lowContext, game);

  const ground = canvasOf(WIDTH, HEIGHT), ctx = ground.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(low, 0, 0, WIDTH, HEIGHT);
  if (game.zone === 'dungeon') {
    caveProps(ctx, game, images);
    caveVignette(ctx);
  }
  return ground;
}

const GLINTS = [[0, 9], [1, 10], [3, 11], [4, 12], [6, 12], [7, 13], [8, 14], [9, 15]];

export function drawWaterGlints(ctx, game, timeSeconds) {
  if (game.zone !== 'town') return;
  for (let i = 0; i < GLINTS.length; i++) {
    const phase = (timeSeconds * .63 + i * .27) % 1;
    if (phase > .63) continue;
    const [x, y] = GLINTS[i];
    const px = x * TILE + 10 + Math.floor(phase * 5) * 2, py = y * TILE + 16 + i % 3 * 2;
    const w = phase > .19 && phase < .45 ? 8 : 4;
    fill(ctx, '#93bdac', px, py, w, 2);
  }
}
