// Runs inside headless Chrome. Draws frames with the same engine the live site
// uses and posts them back to the Node script that launched it.
//
//   ?mode=video   every frame of night N as raw RGBA
//   ?mode=stills  a list of single frames as PNG, for looking at
//   ?mode=check   contract checks on every level, plus golden comparisons

import { levels as REAL } from '../levels/index.js';
import { World, PAINT, CACHE_T } from '../engine/world.js';
import { buildTimeline } from '../engine/timeline.js';
import { drawOverlay, makeGrain, drawFinish } from '../engine/overlay.js';
import { clamp } from '../engine/math.js';

const q = new URLSearchParams(location.search);
const post = (path, body) => fetch(path, { method: 'POST', body });
const fail = (e) => post('/error', String(e?.stack || e?.message || e));
window.addEventListener('error', (e) => fail(e.error || e.message));
window.addEventListener('unhandledrejection', (e) => fail(e.reason));

const mk = (w, h) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};

async function loadLevels() {
  if (q.get('fixtures') === '1') {
    const m = await import('../engine/selftest/fixtures.js');
    return m.levels;
  }
  return REAL;
}

function makeRenderer(levels, N, W, H) {
  const canvas = document.getElementById('c');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
  const world = new World(levels.slice(0, N), { createCanvas: mk });
  world.buildCaches();
  const grain = makeGrain(mk);
  const acc = mk(W, H);
  const actx = acc.getContext('2d', { alpha: false });
  const tl = buildTimeline(world.levels, N);

  // One finished frame. Fast camera moves are averaged over several sub-frames
  // (motion blur), so the flight reads as speed instead of strobing.
  function frame(i, opts = {}) {
    const t = i / tl.fps;
    const speed = tl.speedAt(t);
    const n = opts.noBlur ? 1 : clamp(Math.ceil(speed * 1.6), 1, 6);
    if (n === 1) {
      world.draw(ctx, W, H, tl.depthAt(t), t);
    } else {
      const shutter = 0.8 / tl.fps;
      for (let j = 0; j < n; j++) {
        const tj = t + ((j + 0.5) / n - 0.5) * shutter;
        world.draw(actx, W, H, tl.depthAt(tj), t);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalAlpha = 1 / (j + 1);
        ctx.drawImage(acc, 0, 0);
      }
      ctx.globalAlpha = 1;
    }
    drawFinish(ctx, W, H, i, grain);
    if (opts.overlay !== false) drawOverlay(ctx, W, H, t, tl, world);
  }

  // A free camera frame: any depth, any time. For inspecting art.
  function free(d, t, opts = {}) {
    world.draw(ctx, W, H, d, t);
    if (opts.finish !== false) drawFinish(ctx, W, H, Math.round(t * 60), grain);
  }

  return { canvas, ctx, world, tl, frame, free };
}

const toPng = (canvas) => new Promise((res) => canvas.toBlob(res, 'image/png'));

async function video(levels) {
  const N = +q.get('night') || levels.length;
  const W = +q.get('w') || 1080;
  const H = +q.get('h') || 1920;
  const R = makeRenderer(levels, N, W, H);
  const from = +q.get('from') || 0;
  const to = Math.min(R.tl.frames, +q.get('to') || R.tl.frames);
  await document.fonts.load('bold 100px "DIN Condensed"').catch(() => {});
  const t0 = performance.now();
  for (let i = from; i < to; i++) {
    R.frame(i);
    const img = R.ctx.getImageData(0, 0, W, H);
    const r = await post('/frame?i=' + i, img.data.buffer);
    if (!r.ok) throw new Error('frame ' + i + ' was not accepted');
  }
  await post('/done', JSON.stringify({ frames: to - from, ms: Math.round(performance.now() - t0) }));
}

async function stills(levels) {
  const N = +q.get('night') || levels.length;
  const W = +q.get('w') || 1080;
  const H = +q.get('h') || 1920;
  const R = makeRenderer(levels, N, W, H);
  await document.fonts.load('bold 100px "DIN Condensed"').catch(() => {});
  const shots = JSON.parse(q.get('shots'));
  for (const s of shots) {
    if (s.frame != null || s.time != null) {
      const i = s.frame != null ? s.frame : Math.round(s.time * R.tl.fps);
      R.frame(clamp(i, 0, R.tl.frames - 1), { overlay: s.overlay });
    } else {
      R.free(s.d, s.t ?? CACHE_T, { finish: s.finish });
    }
    const blob = await toPng(R.canvas);
    await post('/still?name=' + encodeURIComponent(s.name), blob);
  }
  await post('/done', JSON.stringify({ shots: shots.length, duration: R.tl.duration, frames: R.tl.frames }));
}

async function check(levels) {
  const report = [];
  const GW = 135;
  const GH = 240;
  for (let k = 1; k <= levels.length; k++) {
    const L = levels[k - 1];
    const r = { k, slug: L.slug, problems: [] };
    // 1. paints the whole paint square, opaquely
    const S = 256;
    const c = mk(S, S);
    const cx = c.getContext('2d', { willReadFrequently: true });
    const drawAt = (t) => {
      cx.setTransform(1, 0, 0, 1, 0, 0);
      cx.clearRect(0, 0, S, S);
      cx.setTransform(S / (2 * PAINT), 0, 0, S / (2 * PAINT), S / 2, S / 2);
      cx.save();
      L.draw(cx, t, { k, ppu: S / (2 * PAINT), t, cache: false, N: levels.length });
      cx.restore();
      return cx.getImageData(0, 0, S, S).data;
    };
    for (const t of [0, 0.4, 3, CACHE_T]) {
      const data = drawAt(t);
      let holes = 0;
      for (let i = 3; i < data.length; i += 4) if (data[i] < 255) holes++;
      if (holes > 0) r.problems.push(`leaves ${holes} unpainted pixels at t=${t}`);
    }
    // 2. deterministic
    const a = drawAt(7.25).slice();
    const b = drawAt(7.25);
    let diff = 0;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) diff++;
    if (diff) r.problems.push(`not deterministic: ${diff} bytes differ between two draws of the same moment`);
    // 3. leaves the canvas state as it found it (transform must survive)
    cx.setTransform(2, 0, 0, 2, 5, 5);
    const before = cx.getTransform().toString();
    cx.save();
    L.draw(cx, 1, { k, ppu: 2, t: 1, cache: false, N: levels.length });
    cx.restore();
    if (cx.getTransform().toString() !== before) r.problems.push('unbalanced save/restore');
    report.push(r);
  }

  // 4. speed at full size, and 5. goldens (each level at full view, small)
  const N = levels.length;
  const R = makeRenderer(levels, N, 1080, 1920);
  const small = mk(GW, GH);
  const sx = small.getContext('2d', { willReadFrequently: true });
  for (let k = 1; k <= N; k++) {
    const r = report[k - 1];
    const times = [];
    for (let j = 0; j < 5; j++) {
      const t0 = performance.now();
      R.free(k - 0.001, 10 + j * 0.37, { finish: false });
      R.ctx.getImageData(0, 0, 1, 1);
      times.push(performance.now() - t0);
    }
    times.sort((x, y) => x - y);
    r.ms = +times[2].toFixed(1);
    if (r.ms > 60) r.problems.push(`slow: ${r.ms} ms per frame at full view (budget 60)`);

    R.free(k - 0.001, CACHE_T, { finish: false });
    sx.setTransform(1, 0, 0, 1, 0, 0);
    sx.imageSmoothingQuality = 'high';
    sx.drawImage(R.canvas, 0, 0, GW, GH);
    const now = sx.getImageData(0, 0, GW, GH).data.slice();
    const name = String(k).padStart(3, '0');
    let golden = null;
    try {
      const resp = await fetch(`/goldens/${name}.png`);
      if (resp.ok) golden = await createImageBitmap(await resp.blob());
    } catch {}
    if (golden) {
      sx.clearRect(0, 0, GW, GH);
      sx.drawImage(golden, 0, 0);
      const old = sx.getImageData(0, 0, GW, GH).data;
      let sum = 0;
      for (let i = 0; i < now.length; i += 4) {
        sum += Math.abs(now[i] - old[i]) + Math.abs(now[i + 1] - old[i + 1]) + Math.abs(now[i + 2] - old[i + 2]);
      }
      r.goldenDiff = +(sum / ((now.length / 4) * 3)).toFixed(3);
      if (r.goldenDiff > 2.5) {
        r.problems.push(
          `looks different from its golden (mean difference ${r.goldenDiff}/255). Old levels must not change.`
        );
      }
    } else {
      sx.putImageData(new ImageData(now, GW, GH), 0, 0);
      r.golden = 'new';
      await post('/golden?name=' + name, await toPng(small));
    }
  }
  await post('/done', JSON.stringify({ report }));
}


// Engine self-test: (a) crossing from one level to the next must not jump,
// (b) no pixel may ever be left unpainted, at any depth.
async function selftest(levels) {
  const N = levels.length;
  const W = 270;
  const H = 480;
  const R = makeRenderer(levels, N, W, H);
  const grab = (d, t) => {
    R.ctx.setTransform(1, 0, 0, 1, 0, 0);
    R.ctx.fillStyle = '#ff00ff';
    R.ctx.fillRect(0, 0, W, H);
    R.world.draw(R.ctx, W, H, d, t);
    return R.ctx.getImageData(0, 0, W, H).data.slice();
  };
  const mad = (a, b) => {
    let s = 0;
    for (let i = 0; i < a.length; i += 4) s += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
    return s / ((a.length / 4) * 3);
  };
  const magenta = (a) => {
    let n = 0;
    for (let i = 0; i < a.length; i += 4) if (a[i] > 250 && a[i + 1] < 5 && a[i + 2] > 250) n++;
    return n;
  };
  const out = { seams: [], holes: [], steps: [] };
  for (let k = 1; k < N; k++) {
    const a = grab(k - 1e-6, 30);
    const b = grab(k + 1e-6, 30);
    out.seams.push({ at: k, diff: +mad(a, b).toFixed(3) });
  }
  let prev = null;
  let worstStep = 0;
  for (let d = 0.2; d <= N + 0.25; d += 0.01) {
    const img = grab(d, 30);
    const holes = magenta(img);
    if (holes) out.holes.push({ d: +d.toFixed(2), holes });
    if (prev) worstStep = Math.max(worstStep, mad(prev, img));
    if (prev && mad(prev, img) > 14) out.steps.push({ d: +d.toFixed(2), diff: +mad(prev, img).toFixed(2) });
    prev = img;
  }
  out.worstStep = +worstStep.toFixed(2);
  await post('/done', JSON.stringify(out));
}

(async () => {
  const levels = await loadLevels();
  const mode = q.get('mode') || 'video';
  if (mode === 'video') await video(levels);
  else if (mode === 'stills') await stills(levels);
  else if (mode === 'check') await check(levels);
  else if (mode === 'selftest') await selftest(levels);
  else throw new Error('unknown mode ' + mode);
})().catch(fail);
