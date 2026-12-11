// Level 1 — a spark.
// Where everything starts. Every video opens here, so it has to earn the first
// two seconds on its own: it ignites, it has a pulse, and something small is
// already circling it.

import { TAU, lerp, ease, rng, noise1 } from '../engine/math.js';
import { rgba, glow, disc, moth } from '../engine/kit.js';
import { PAINT, SHELL } from '../engine/world.js';

const HOT = '#FFF6DC';
const PALE = '#FFE3A0';
const GOLD = '#FFC857';
const AMBER = '#FF9A2E';
const EMBER = '#FF6A1A';

const BEAT = 1.6; // seconds between pulses
const FIRST_BEAT = 0.5; // the moment it catches

// dim ember -> flash -> settle
function ignition(t) {
  if (t < 0.28) return 0.3 + 0.08 * (t / 0.28);
  if (t < 0.5) return lerp(0.38, 1.75, ease.outCubic((t - 0.28) / 0.22));
  return 1 + 0.75 * Math.exp(-(t - 0.5) * 3.2);
}
function pulse(t) {
  if (t < FIRST_BEAT) return 0;
  const since = (t - FIRST_BEAT) % BEAT;
  return Math.exp(-since * 3.4);
}

// motes: little sparks that lift off, drift and cool
const MOTES = (() => {
  const r = rng(1001);
  const out = [];
  for (let i = 0; i < 54; i++) {
    out.push({
      ang: -Math.PI / 2 + r.gauss() * 1.25,
      reach: r.range(0.22, 1.12),
      period: r.range(5.5, 12),
      phase: r(),
      wob: r.range(0.015, 0.05),
      wobF: r.range(1.2, 2.6),
      wobP: r.range(0, TAU),
      size: r.range(0.0028, 0.0075),
      lift: r.range(0.08, 0.32),
    });
  }
  return out;
})();

// far dust: barely there, so the dark has depth
const DUST = (() => {
  const r = rng(1003);
  return Array.from({ length: 90 }, () => {
    const a = r.range(0, TAU);
    const d = Math.sqrt(r()) * 1.15;
    return { x: Math.cos(a) * d, y: Math.sin(a) * d, size: r.range(0.0012, 0.003), tw: r.range(0.3, 1.1), ph: r.range(0, TAU), drift: r.range(0.004, 0.012) };
  });
})();

const RAYS = (() => {
  const r = rng(1002);
  return Array.from({ length: 9 }, (_, i) => ({
    ang: (i / 9) * TAU + r.range(-0.2, 0.2),
    len: r.range(0.55, 1),
    seed: r.int(1, 9999),
    w: r.range(0.008, 0.016),
  }));
})();

export default {
  n: 1,
  slug: 'spark',
  name: 'A SPARK',
  date: '2026-12-10',
  note: 74, // D5: the first note of the melody
  shell: { type: 'circle' },
  inner: null,
  rim: '255,200,87',
  moth: 'circles the spark, in plain sight',
  reveal: ['IT STARTS WITH', 'ONE SPARK'],

  draw(ctx, t, env) {
    const ign = ignition(t);
    const p = pulse(t);
    const flick = 0.965 + 0.07 * noise1(t * 11, 3);
    const B = ign * (0.84 + 0.24 * p) * flick;

    // the dark: warm, not black
    const bg = ctx.createRadialGradient(0, 0, 0, 0, 0, PAINT * 1.1);
    bg.addColorStop(0, '#1b0f07');
    bg.addColorStop(0.3, '#110906');
    bg.addColorStop(1, '#050305');
    ctx.fillStyle = bg;
    ctx.fillRect(-PAINT, -PAINT, PAINT * 2, PAINT * 2);

    // halo
    glow(ctx, 0, 0, 1.18, EMBER, 0.1 * B);
    glow(ctx, 0, 0, 0.66, AMBER, 0.17 * B);
    glow(ctx, 0, 0, 0.32, GOLD, 0.3 * B);
    glow(ctx, 0, 0, 0.13, PALE, 0.55 * B);

    // far dust, lit a little by the spark
    for (const d of DUST) {
      const a = (0.05 + 0.1 * (0.5 + 0.5 * Math.sin(t * d.tw + d.ph))) * Math.min(1, B);
      const x = d.x + Math.sin(t * 0.13 + d.ph) * d.drift * 3;
      const y = d.y - ((t * d.drift * 0.5) % 0.06);
      ctx.fillStyle = rgba(GOLD, a);
      ctx.beginPath();
      ctx.arc(x, y, d.size, 0, TAU);
      ctx.fill();
    }

    // pulse rings: one leaves on every beat
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    if (t >= FIRST_BEAT) {
      const last = Math.floor((t - FIRST_BEAT) / BEAT);
      for (let j = last; j >= Math.max(0, last - 3); j--) {
        const age = t - (FIRST_BEAT + j * BEAT);
        const rad = 0.035 + 0.2 * age + 0.02 * age * age;
        const a = 0.2 * Math.exp(-age * 0.95);
        if (a < 0.004 || rad > SHELL.circleR) continue;
        ctx.strokeStyle = rgba(GOLD, a);
        ctx.lineWidth = 0.0035 + 0.004 * age;
        ctx.beginPath();
        ctx.arc(0, 0, rad, 0, TAU);
        ctx.stroke();
      }
    }

    // rays
    for (const ray of RAYS) {
      const len = ray.len * (0.2 + 0.55 * noise1(t * 0.55, ray.seed)) * B;
      if (len < 0.02) continue;
      ctx.save();
      ctx.rotate(ray.ang + 0.045 * t);
      const g = ctx.createLinearGradient(0, 0, len, 0);
      g.addColorStop(0, rgba(PALE, 0.34));
      g.addColorStop(0.3, rgba(GOLD, 0.14));
      g.addColorStop(1, rgba(AMBER, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(0, -ray.w);
      ctx.lineTo(len, 0);
      ctx.lineTo(0, ray.w);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // motes
    const born = Math.max(0, Math.min(1, (t - 0.45) / 1.6));
    for (const m of MOTES) {
      const u = (t / m.period + m.phase) % 1;
      if (t < 20 && u * m.period > t - 0.45) continue; // nothing flies before it catches
      const d = 0.03 + m.reach * (1 - Math.pow(1 - u, 1.7));
      const wob = Math.sin(u * TAU * m.wobF + m.wobP) * m.wob * (0.3 + u);
      const x = Math.cos(m.ang) * d - Math.sin(m.ang) * wob;
      const y = Math.sin(m.ang) * d + Math.cos(m.ang) * wob - m.lift * u * u;
      const a = Math.pow(Math.sin(Math.PI * u), 0.8) * 0.9 * born;
      if (a < 0.01) continue;
      const size = m.size * (1.15 - 0.6 * u);
      ctx.fillStyle = u < 0.35 ? rgba(PALE, a) : u < 0.7 ? rgba(GOLD, a) : rgba(EMBER, a * 0.9);
      ctx.beginPath();
      ctx.arc(x, y, size, 0, TAU);
      ctx.fill();
      glow(ctx, x, y, size * 5, AMBER, a * 0.22);
    }
    ctx.restore();

    // the moth, lit by the thing it circles
    const ph = 0.62 * t + 0.5 * Math.sin(0.23 * t) + 2.2;
    const rho = 0.21 + 0.07 * Math.sin(0.37 * t + 1) + 0.025 * Math.sin(1.3 * t);
    const mx = Math.cos(ph) * rho + (noise1(t * 6, 41) - 0.5) * 0.02;
    const my = Math.sin(ph) * rho * 0.82 + (noise1(t * 6, 42) - 0.5) * 0.02;
    const heading = ph + Math.PI + 0.25 * Math.sin(t * 2.1);
    const lit = Math.min(1, 0.35 + 0.65 * Math.min(1, B) * (0.25 / (0.12 + rho)));
    moth(ctx, mx, my, 0.052, heading, t, { flap: 11, light: lit, alpha: Math.min(1, t / 0.9) });

    // core
    glow(ctx, 0, 0, 0.055 * (0.9 + 0.25 * p), HOT, Math.min(1, B));
    if (env.ppu > 500) {
      // close up, the core is restless: slow lobes of light and fine needles
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const lit = Math.min(1, B);
      for (let i = 0; i < 5; i++) {
        const a = t * (0.55 + 0.22 * i) + i * 1.3;
        const r = 0.011 + 0.005 * Math.sin(t * 1.7 + i * 2.1);
        glow(ctx, Math.cos(a) * r, Math.sin(a) * r, 0.034, PALE, 0.26 * lit);
      }
      const n = 28;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + 0.2 * Math.sin(t * 0.5 + i * 1.7);
        const len = 0.018 + 0.055 * Math.pow(noise1(t * 3.2 + i * 7.3, 77 + i), 2);
        ctx.save();
        ctx.rotate(a);
        ctx.fillStyle = rgba(PALE, 0.22 * lit);
        ctx.beginPath();
        ctx.moveTo(0.014, -0.0014);
        ctx.lineTo(0.016 + len, 0);
        ctx.lineTo(0.014, 0.0014);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }
    {
      const r = 0.0185 * (0.92 + 0.16 * p) * Math.min(1.15, 0.55 + 0.5 * ign);
      const a = Math.min(1, 0.55 + 0.5 * B);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
      g.addColorStop(0, rgba('#FFFFFF', a));
      g.addColorStop(0.55, rgba(HOT, a));
      g.addColorStop(0.85, rgba(PALE, a * 0.85));
      g.addColorStop(1, rgba(PALE, 0));
      disc(ctx, 0, 0, r, g);
    }

    // fall off to dark at the edge, so the whole thing reads as one small light
    const v = ctx.createRadialGradient(0, 0, SHELL.circleR * 0.62, 0, 0, SHELL.circleR);
    v.addColorStop(0, 'rgba(4,2,3,0)');
    v.addColorStop(1, 'rgba(4,2,3,0.9)');
    ctx.fillStyle = v;
    ctx.fillRect(-PAINT, -PAINT, PAINT * 2, PAINT * 2);
  },
};
