// Captions for the video. Not used by the live site.
// Everything sits inside the area the Shorts interface leaves clear:
// nothing in the top 7%, the bottom 22%, or the right-hand button column.

import { clamp, ease } from './math.js';

export const FONT = '"DIN Condensed", "Avenir Next Condensed", "Arial Narrow", sans-serif';
export const WHITE = '#FFF7E8';
export const GOLD = '#FFC857';

function fitFont(ctx, text, size, maxW, spacing = 0) {
  let s = size;
  for (let i = 0; i < 12; i++) {
    ctx.font = `bold ${s}px ${FONT}`;
    ctx.letterSpacing = `${spacing * (s / size)}px`;
    if (ctx.measureText(text).width <= maxW) break;
    s *= 0.94;
  }
  return s;
}

function shadowText(ctx, text, x, y, fill, k, alpha) {
  ctx.globalAlpha = alpha;
  ctx.lineJoin = 'round';
  ctx.shadowColor = 'rgba(0,0,0,0.9)';
  ctx.shadowBlur = 26 * k;
  ctx.shadowOffsetY = 4 * k;
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  ctx.lineWidth = 7 * k;
  ctx.strokeText(text, x, y);
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}

function cueIn(c, t, delay = 0) {
  return ease.outCubic(clamp((t - c.t0 - delay) / 0.24));
}
function cueOut(c, t) {
  return clamp((c.t1 - t) / 0.2);
}

export function drawOverlay(ctx, W, H, t, tl, world, opts = {}) {
  const k = H / 1920;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
  ctx.textBaseline = 'alphabetic';
  const endFade = opts.noEndFade ? 1 : 1;

  // night badge
  {
    const a = 0.92 * endFade;
    const label = `NIGHT ${tl.N}`;
    const size = 50 * k;
    ctx.font = `bold ${size}px ${FONT}`;
    ctx.letterSpacing = `${11 * k}px`;
    ctx.textAlign = 'center';
    const y = 0.098 * H;
    const w = ctx.measureText(label).width;
    shadowText(ctx, label, W / 2 + 5.5 * k, y, WHITE, k, a);
    ctx.globalAlpha = a * 0.75;
    ctx.fillStyle = GOLD;
    const ry = y - size * 0.3;
    ctx.fillRect(W / 2 - w / 2 - 78 * k, ry, 56 * k, 3 * k);
    ctx.fillRect(W / 2 + w / 2 + 22 * k, ry, 56 * k, 3 * k);
  }

  // captions
  for (const c of tl.cues) {
    if (t < c.t0 || t > c.t1) continue;
    const out = cueOut(c, t);
    if (c.slot === 'main') {
      const size = 132 * k;
      const lh = 128 * k;
      const y0 = 0.196 * H;
      c.lines.forEach((ln, i) => {
        const inn = cueIn(c, t, i * 0.13);
        if (inn <= 0) return;
        const s = fitFont(ctx, ln.text, size, W * 0.86, 1.5 * k);
        ctx.textAlign = 'center';
        const y = y0 + i * lh + (1 - inn) * 16 * k;
        shadowText(ctx, ln.text, W / 2, y, ln.gold ? GOLD : WHITE, k * (s / size), inn * out);
      });
    } else if (c.slot === 'foot') {
      const inn = cueIn(c, t);
      const size = 44 * k;
      ctx.font = `bold ${size}px ${FONT}`;
      ctx.letterSpacing = `${7 * k}px`;
      ctx.textAlign = 'center';
      const y = (0.196 + 0.0667 * (c.under ?? 2) + 0.012) * H;
      shadowText(ctx, c.lines[0].text, W / 2 + 3.5 * k, y, WHITE, k * 0.7, 0.9 * inn * out);
    }
  }

  // level ticker
  if (tl.marks.ticker != null && t >= tl.marks.ticker) {
    const a = ease.outCubic(clamp((t - tl.marks.ticker) / 0.3));
    const d = tl.depthAt(t);
    const n = world.nearest(d);
    const L = world.levels[n - 1];
    const isNew = n === tl.N;
    const x = 0.075 * W;
    const y = 0.735 * H;
    ctx.textAlign = 'left';
    ctx.font = `bold ${40 * k}px ${FONT}`;
    ctx.letterSpacing = `${8 * k}px`;
    shadowText(ctx, 'LEVEL', x, y - 96 * k, WHITE, k * 0.6, 0.8 * a);
    ctx.font = `bold ${104 * k}px ${FONT}`;
    ctx.letterSpacing = `${2 * k}px`;
    const num = String(n).padStart(2, '0');
    shadowText(ctx, num, x, y, isNew ? GOLD : WHITE, k * 0.8, a);
    const nw = ctx.measureText(num).width;
    ctx.font = `bold ${52 * k}px ${FONT}`;
    ctx.letterSpacing = `${4 * k}px`;
    shadowText(ctx, L.name, x + nw + 22 * k, y - 4 * k, isNew ? GOLD : WHITE, k * 0.7, 0.95 * a);
  }
  ctx.restore();
}

// Film grain and a soft vignette: the two things that make flat vector art feel
// like one photographed world. Deterministic per frame.
export function makeGrain(createCanvas, size = 256, seed = 99) {
  const tiles = [];
  for (let n = 0; n < 4; n++) {
    const c = createCanvas(size, size);
    const cx = c.getContext('2d');
    const img = cx.createImageData(size, size);
    let s = (seed + n * 7919) >>> 0;
    for (let i = 0; i < size * size; i++) {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      const v = 96 + ((s >>> 24) & 63);
      img.data[i * 4] = v;
      img.data[i * 4 + 1] = v;
      img.data[i * 4 + 2] = v;
      img.data[i * 4 + 3] = 255;
    }
    cx.putImageData(img, 0, 0);
    tiles.push(c);
  }
  return tiles;
}

export function drawFinish(ctx, W, H, frame, grain, strength = 0.16) {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  // vignette
  const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.72);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.42)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // grain
  if (grain && strength > 0) {
    const f = Math.abs(Math.floor(frame)) || 0;
    const tile = grain[f % grain.length];
    const s = tile.width * Math.max(1, Math.round(H / 1920 * 2) / 2);
    const ox = -((f * 73) % s);
    const oy = -((f * 151) % s);
    ctx.globalCompositeOperation = 'overlay';
    ctx.globalAlpha = strength;
    ctx.imageSmoothingEnabled = false;
    for (let y = oy; y < H; y += s) for (let x = ox; x < W; x += s) ctx.drawImage(tile, x, y, s, s);
  }
  ctx.restore();
}
