// The world: an ordered list of levels, each nested inside the next.
//
// Level k lives in its own coordinate system:
//   - "full view" is x in [-0.5625, 0.5625], y in [-1, 1]   (a 9:16 portrait frame, y down)
//   - it must paint the whole square [-PAINT, PAINT]^2
//   - its outer boundary (shell) is a circle or a rounded portrait rectangle
// Level k (k >= 2) says where level k-1 sits inside it: inner = { x, y, s, rot }.
//
// Camera depth d is a real number: d = k means "level k at full view".
// Between k-1 and k the camera zooms about the fixed point of the nesting map,
// so the motion is one smooth, straight zoom with no sideways drift.

import { TAU, clamp, smoothstep, sim, rng } from './math.js';

export const VIEW = { hw: 0.5625, hh: 1 };
export const SHELL = { circleR: 1.2, rectHW: 0.6, rectHH: (0.6 * 16) / 9, rectR: 0.05 };
export const PAINT = 1.25;
export const S0 = 1 / 8; // zoom rate when pushing in past level 1
export const SVOID = 1 / 6; // zoom rate when pulling out past the newest level
export const CACHE_T = 60; // level time used for cached thumbnails (steady state)

const CACHE_PX = 640;
const CACHE_PPU = CACHE_PX / (2 * PAINT);
const LOD_LO = 200; // px per unit: below this, draw the cached thumbnail only
const LOD_HI = 300; // above this, draw live only; in between, crossfade

export function shellPath(ctx, shell) {
  ctx.beginPath();
  if (shell.type === 'circle') {
    ctx.arc(0, 0, SHELL.circleR, 0, TAU);
  } else {
    const r = shell.r ?? SHELL.rectR;
    ctx.roundRect(-SHELL.rectHW, -SHELL.rectHH, SHELL.rectHW * 2, SHELL.rectHH * 2, r);
  }
}

export function shellContains(shell, x, y) {
  if (shell.type === 'circle') return x * x + y * y <= SHELL.circleR * SHELL.circleR;
  const ax = Math.abs(x);
  const ay = Math.abs(y);
  if (ax > SHELL.rectHW || ay > SHELL.rectHH) return false;
  const r = shell.r ?? SHELL.rectR;
  const cx = ax - (SHELL.rectHW - r);
  const cy = ay - (SHELL.rectHH - r);
  if (cx > 0 && cy > 0) return cx * cx + cy * cy <= r * r;
  return true;
}

export class World {
  constructor(levels, opts = {}) {
    this.levels = levels;
    this.N = levels.length;
    this.createCanvas =
      opts.createCanvas ||
      ((w, h) => {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        return c;
      });
    // M[k-1] maps level k-1 coordinates into level k coordinates (k >= 2).
    this.M = levels.map((L, i) =>
      i === 0 ? null : sim.make(L.inner.s, L.inner.rot || 0, L.inner.x, L.inner.y)
    );
    this.cache = [];
    this.px = { W: 1, H: 1, U: 1 };
    this.voidSeed = opts.voidSeed ?? 7;
  }

  // Which level is the camera "in" at depth d, and the level -> view transform.
  base(d) {
    const N = this.N;
    if (d <= 1) return { k: 1, T: [Math.pow(S0, d - 1), 0, 0, 0] };
    if (d >= N) return { k: N, T: [Math.pow(SVOID, d - N), 0, 0, 0] };
    const k = Math.min(N, Math.floor(d) + 1); // parent; the child is k-1
    const f = d - (k - 1);
    const [ar, ai, cr, ci] = this.M[k - 1];
    const s = Math.hypot(ar, ai);
    const th = Math.atan2(ai, ar);
    const sf = Math.pow(s, f);
    const Ar = sf * Math.cos(f * th);
    const Ai = sf * Math.sin(f * th);
    // fixed point F = c / (1 - a)
    const dr = 1 - ar;
    const di = -ai;
    const den = dr * dr + di * di;
    const Fr = (cr * dr + ci * di) / den;
    const Fi = (ci * dr - cr * di) / den;
    const AFr = Ar * Fr - Ai * Fi;
    const AFi = Ar * Fi + Ai * Fr;
    return { k: k - 1, T: [Ar, Ai, Fr - AFr, Fi - AFi] };
  }

  // Name of the level the camera is closest to (for HUDs).
  nearest(d) {
    return clamp(Math.round(d), 1, this.N);
  }

  screenInside(k, T) {
    const { W, H, U } = this.px;
    const inv = sim.inv(T);
    const hw = W / 2 / U;
    const hh = H / 2 / U;
    const shell = this.levels[k - 1].shell;
    for (const [vx, vy] of [
      [-hw, -hh],
      [hw, -hh],
      [-hw, hh],
      [hw, hh],
    ]) {
      const [x, y] = sim.apply(inv, vx, vy);
      if (!shellContains(shell, x, y)) return false;
    }
    return true;
  }

  // Draw the whole world as seen from depth d at level-time t.
  draw(ctx, W, H, d, t) {
    this.px = { W, H, U: H / 2 };
    d = Math.max(d, -2);
    let { k, T } = this.base(d);
    // climb to the outermost level that still shows on screen
    while (k < this.N && !this.screenInside(k, T)) {
      T = sim.mul(T, sim.inv(this.M[k])); // M[k] maps level k -> k+1
      k += 1;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    const covered = this.screenInside(k, T);
    if (!covered) this.drawVoid(ctx, W, H, t);
    this.drawLevel(ctx, k, T, t);
    if (!covered) this.drawRim(ctx, k, T);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  setLevelTransform(ctx, T) {
    const { W, H, U } = this.px;
    ctx.setTransform(T[0] * U, T[1] * U, -T[1] * U, T[0] * U, T[2] * U + W / 2, T[3] * U + H / 2);
  }

  drawLevel(ctx, k, T, t) {
    const L = this.levels[k - 1];
    const ppu = sim.scale(T) * this.px.U;
    if (ppu * PAINT < 0.6) return; // smaller than a pixel
    ctx.save();
    this.setLevelTransform(ctx, T);
    shellPath(ctx, L.shell);
    ctx.clip();
    const cached = this.cache[k - 1];
    if (cached && ppu < LOD_LO) {
      this.drawCache(ctx, cached);
      ctx.restore();
      return;
    }
    const env = { k, ppu, t, cache: false, N: this.N };
    ctx.save();
    L.draw(ctx, t, env);
    ctx.restore();
    if (k > 1) this.drawLevel(ctx, k - 1, sim.mul(T, this.M[k - 1]), t);
    if (L.drawOver) {
      ctx.save();
      L.drawOver(ctx, t, env);
      ctx.restore();
    }
    if (cached && ppu < LOD_HI) {
      ctx.globalAlpha = 1 - smoothstep(LOD_LO, LOD_HI, ppu);
      ctx.globalCompositeOperation = 'source-over';
      this.drawCache(ctx, cached);
    }
    ctx.restore();
  }

  drawCache(ctx, canvas) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(canvas, -PAINT, -PAINT, PAINT * 2, PAINT * 2);
  }

  // Thumbnails: each level drawn once, small, with everything inside it.
  // Used whenever a level is far away, which is most of them, most of the time.
  buildCaches() {
    this.cache = [];
    for (let k = 1; k <= this.N; k++) {
      const L = this.levels[k - 1];
      const c = this.createCanvas(CACHE_PX, CACHE_PX);
      const cx = c.getContext('2d');
      const base = () => cx.setTransform(CACHE_PPU, 0, 0, CACHE_PPU, CACHE_PX / 2, CACHE_PX / 2);
      const env = { k, ppu: CACHE_PPU, t: CACHE_T, cache: true, N: this.N };
      base();
      cx.save();
      L.draw(cx, CACHE_T, env);
      cx.restore();
      if (k > 1) {
        const [ar, ai, br, bi] = this.M[k - 1];
        cx.save();
        cx.transform(ar, ai, -ai, ar, br, bi);
        shellPath(cx, this.levels[k - 2].shell);
        cx.clip();
        cx.imageSmoothingQuality = 'high';
        cx.drawImage(this.cache[k - 2], -PAINT, -PAINT, PAINT * 2, PAINT * 2);
        cx.restore();
      }
      if (L.drawOver) {
        base();
        cx.save();
        L.drawOver(cx, CACHE_T, env);
        cx.restore();
      }
      this.cache.push(c);
    }
  }

  // What is outside the newest level: nothing yet.
  drawVoid(ctx, W, H, t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#030308';
    ctx.fillRect(0, 0, W, H);
    const g = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, H * 0.75);
    g.addColorStop(0, 'rgba(26,22,44,0.55)');
    g.addColorStop(1, 'rgba(3,3,8,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // slow dust, so the dark is not dead
    const r = rng(this.voidSeed);
    const k = H / 1920;
    for (let i = 0; i < 70; i++) {
      const bx = r();
      const by = r();
      const sp = r.range(0.004, 0.012);
      const ph = r.range(0, TAU);
      const size = r.range(0.8, 2.2) * k;
      const x = ((bx + Math.sin(t * 0.11 + ph) * 0.02 + 1) % 1) * W;
      const y = ((by - t * sp + 10) % 1) * H;
      const a = 0.06 + 0.12 * (0.5 + 0.5 * Math.sin(t * (0.5 + sp * 40) + ph));
      ctx.fillStyle = `rgba(190,190,230,${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(x, y, size, 0, TAU);
      ctx.fill();
    }
  }

  // A faint lit edge where the newest level meets the unbuilt dark.
  drawRim(ctx, k, T) {
    const L = this.levels[k - 1];
    const ppu = sim.scale(T) * this.px.U;
    const col = L.rim || '255,200,87';
    ctx.save();
    this.setLevelTransform(ctx, T);
    ctx.globalCompositeOperation = 'lighter';
    for (const [w, a] of [
      [26, 0.035],
      [14, 0.06],
      [6, 0.1],
      [2, 0.28],
    ]) {
      shellPath(ctx, L.shell);
      ctx.lineWidth = w / ppu;
      ctx.strokeStyle = `rgba(${col},${a})`;
      ctx.stroke();
    }
    ctx.restore();
  }
}
