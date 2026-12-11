// The live site: the same world the nightly video is filmed in, but you hold
// the camera. Scroll, drag, pinch or use the arrow keys.

import { levels } from '../levels/index.js';
import { World } from '../engine/world.js';
import { makeGrain, drawFinish } from '../engine/overlay.js';
import { clamp, ease } from '../engine/math.js';

const canvas = document.getElementById('world');
const ctx = canvas.getContext('2d', { alpha: false });
const mk = (w, h) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};
const world = new World(levels, { createCanvas: mk });
world.buildCaches();
const grain = makeGrain(mk);
const N = world.N;

const el = (id) => document.getElementById(id);
const where = el('where');
const num = el('num');
const nameEl = el('name');
const hint = el('hint');
el('count').textContent = `Night ${N} · ${N} level${N === 1 ? '' : 's'} so far · a new one every night`;

const MIN = 0.3;
const MAX = N + 0.2;
let depth = 0.62;
let target = 1;
let fly = null; // { from, to, t0, dur }
let touched = false;
let W = 0;
let H = 0;

function resize() {
  const r = canvas.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  W = Math.max(2, Math.round(r.width * dpr));
  H = Math.max(2, Math.round(r.height * dpr));
  canvas.width = W;
  canvas.height = H;
}
window.addEventListener('resize', resize);
resize();

function nudge(delta) {
  fly = null;
  target = clamp(target + delta, MIN, MAX);
  if (!touched) {
    touched = true;
    hint.classList.add('gone');
  }
}

// wheel and trackpad
window.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    const unit = e.deltaMode === 1 ? 16 : 1;
    nudge(e.deltaY * unit * 0.0016);
  },
  { passive: false }
);

// drag and pinch
const pointers = new Map();
let pinch = 0;
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  pinch = 0;
});
canvas.addEventListener('pointermove', (e) => {
  const p = pointers.get(e.pointerId);
  if (!p) return;
  const h = canvas.getBoundingClientRect().height;
  if (pointers.size === 1) {
    nudge(((p.y - e.clientY) / h) * 1.6); // drag up = zoom out
  }
  p.x = e.clientX;
  p.y = e.clientY;
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    const dist = Math.hypot(a.x - b.x, a.y - b.y);
    if (pinch) nudge(Math.log(pinch / dist) * 0.9); // pinch in = zoom out
    pinch = dist;
  }
});
const lift = (e) => {
  pointers.delete(e.pointerId);
  pinch = 0;
};
canvas.addEventListener('pointerup', lift);
canvas.addEventListener('pointercancel', lift);

window.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowUp' || e.key === 'ArrowRight' || e.key === ' ') nudge(0.25);
  else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') nudge(-0.25);
  else if (e.key === 'Home') startFly(1);
  else if (e.key === 'End') startFly(N);
});

function startFly(to) {
  const from = depth;
  const dist = Math.abs(to - from);
  if (dist < 0.01) return;
  fly = { from, to, t0: performance.now(), dur: Math.max(1.4, 2.6 * Math.log(1 + dist) + 0.8) * 1000 };
  touched = true;
  hint.classList.add('gone');
}
el('home').addEventListener('click', () => startFly(1));
el('fly').addEventListener('click', () => startFly(depth > N - 0.05 ? MAX : N));

let last = performance.now();
const start = last;
let shownLevel = 0;
function tick(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (fly) {
    const u = clamp((now - fly.t0) / fly.dur);
    depth = fly.from + (fly.to - fly.from) * ease.inOutCubic(u);
    target = depth;
    if (u >= 1) fly = null;
  } else {
    depth += (target - depth) * (1 - Math.exp(-dt * 7));
  }
  const t = Math.max(0, (now - start) / 1000);
  world.draw(ctx, W, H, depth, t);
  drawFinish(ctx, W, H, Math.floor(t * 30), grain, 0.12);

  const n = world.nearest(depth);
  if (n !== shownLevel) {
    shownLevel = n;
    num.textContent = String(n).padStart(2, '0');
    nameEl.textContent = world.levels[n - 1].name;
    where.classList.toggle('newest', n === N);
  }
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);

// Smoke-test hook: render/check.mjs opens ?selfcheck=1 to prove the site still
// boots and can draw every level. Does nothing for normal visitors.
if (new URLSearchParams(location.search).has('selfcheck')) {
  const post = (p, b) => fetch(p, { method: 'POST', body: b });
  window.addEventListener('error', (e) => post('/error', String(e.error?.stack || e.message)));
  window.addEventListener('unhandledrejection', (e) => post('/error', String(e.reason?.stack || e.reason)));
  setTimeout(async () => {
    try {
      for (let d = MIN; d <= MAX; d += 0.25) world.draw(ctx, W, H, d, 5);
      await post('/done', JSON.stringify({ ok: true, levels: N, W, H, label: nameEl.textContent }));
    } catch (e) {
      post('/error', String(e.stack || e));
    }
  }, 700);
}
