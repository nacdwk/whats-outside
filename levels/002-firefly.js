// Level 2 — a firefly.
// The spark was never alone in the dark: it is the lantern at the tip of a
// firefly's tail. The firefly hovers, wings a blur, lit from below by its own
// light. Other fireflies blink far off. Something curved catches the light at
// the edges.

import { TAU, lerp, rng, noise1 } from '../engine/math.js';
import { rgba, mix, glow, disc, edgeShade, portalBlend, moth } from '../engine/kit.js';
import { PAINT, SHELL } from '../engine/world.js';

const INK = '#06141a'; // the night, and the edge
const DEEP = '#0d2a2e'; // teal air
const MOSS = '#1f4a3f'; // grass, lit shell edges
const FLY = '#d8ff7a'; // the other fireflies
const GOLD = '#FFC857'; // the spark's light only
const SHELLC = '#0a1210'; // the beetle's dark body
const ROSE = '#b0644c'; // the shield over the head
const LAMP = '#a87c2a'; // the lantern, lit from inside

const INNER = { x: 0, y: 0.3, s: 0.075, rot: 0 };
const DY = 0.08; // the body is drawn with its lantern at y = 0.22, then moved down by DY
const CHILD = { type: 'circle' };
const LX = INNER.x;
const LY = INNER.y;
const LR = 1.2 * INNER.s; // lantern radius = the spark's shell

// far fireflies: soft, out of focus, blinking on their own clocks
const FAR = (() => {
  const r = rng(2001);
  return Array.from({ length: 26 }, () => {
    const a = r.range(0, TAU);
    const d = 0.35 + Math.sqrt(r()) * 0.8;
    return {
      x: Math.cos(a) * d * 0.75,
      y: Math.sin(a) * d,
      size: r.range(0.012, 0.04),
      period: r.range(2.2, 5.5),
      phase: r(),
      on: r.range(0.18, 0.35),
      dx: r.range(-0.012, 0.012),
      dy: r.range(-0.01, 0.004),
      seed: r.int(1, 9999),
    };
  });
})();

// grass: a few blades, large and soft at the front
const GRASS = [
  { x: -0.62, base: 1.25, h: 0.78, w: 0.05, lean: 0.24, ph: 0.3, front: true },
  { x: -0.4, base: 1.25, h: 0.62, w: 0.036, lean: -0.08, ph: 1.7, front: false },
  { x: -0.18, base: 1.25, h: 0.42, w: 0.03, lean: 0.1, ph: 2.9, front: false },
  { x: 0.24, base: 1.25, h: 0.5, w: 0.034, lean: -0.14, ph: 0.9, front: false },
  { x: 0.5, base: 1.25, h: 0.7, w: 0.052, lean: -0.26, ph: 2.2, front: true },
];

function blade(g, t) {
  const sway = 0.03 * Math.sin(t * 0.7 + g.ph) + 0.015 * Math.sin(t * 1.9 + g.ph * 2);
  const tipX = g.x + g.lean + sway;
  const tipY = g.base - g.h;
  const midX = g.x + g.lean * 0.35 + sway * 0.4;
  const midY = g.base - g.h * 0.55;
  return { tipX, tipY, midX, midY, sway };
}
function drawBlade(ctx, g, t, fill) {
  const b = blade(g, t);
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(g.x - g.w, g.base);
  ctx.quadraticCurveTo(b.midX - g.w * 0.7, b.midY, b.tipX, b.tipY);
  ctx.quadraticCurveTo(b.midX + g.w * 0.7, b.midY, g.x + g.w, g.base);
  ctx.closePath();
  ctx.fill();
  return b;
}

// one hind wing: a long, thin, translucent fan
function hindWing(ctx, side, ang, a) {
  ctx.save();
  ctx.translate(side * 0.055, -0.22);
  ctx.rotate(side * ang);
  ctx.scale(side, 1);
  const g = ctx.createLinearGradient(0, 0, 0.5, -0.1);
  g.addColorStop(0, `rgba(190,230,215,${(a * 0.9).toFixed(4)})`);
  g.addColorStop(1, `rgba(150,200,190,${(a * 0.25).toFixed(4)})`);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(0.2, -0.16, 0.5, -0.12);
  ctx.quadraticCurveTo(0.56, -0.05, 0.46, 0.02);
  ctx.quadraticCurveTo(0.22, 0.06, 0, 0.03);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// one wing case (elytron), lifted out from the shoulder
function elytron(ctx, side, ang) {
  ctx.save();
  ctx.translate(side * 0.06, -0.27);
  ctx.rotate(side * ang);
  ctx.scale(side, 1);
  {
    const g = ctx.createLinearGradient(-0.03, 0, 0.1, 0);
    g.addColorStop(0, SHELLC);
    g.addColorStop(0.7, '#12221d');
    g.addColorStop(1, '#1a3029');
    ctx.fillStyle = g;
  }
  ctx.beginPath();
  ctx.moveTo(-0.02, 0);
  ctx.quadraticCurveTo(0.1, -0.02, 0.1, 0.12);
  ctx.quadraticCurveTo(0.1, 0.34, 0.03, 0.42);
  ctx.quadraticCurveTo(-0.02, 0.36, -0.03, 0.2);
  ctx.closePath();
  ctx.fill();
  // pale outer margin, lit from below
  ctx.strokeStyle = rgba(MOSS, 0.9);
  ctx.lineWidth = 0.008;
  ctx.beginPath();
  ctx.moveTo(0.02, -0.005);
  ctx.quadraticCurveTo(0.1, -0.015, 0.1, 0.12);
  ctx.quadraticCurveTo(0.1, 0.34, 0.03, 0.42);
  ctx.stroke();
  // warm underside glow from the lantern
  const g = ctx.createLinearGradient(0, 0.42, 0, 0.05);
  g.addColorStop(0, rgba(GOLD, 0.32));
  g.addColorStop(1, rgba(GOLD, 0));
  ctx.strokeStyle = g;
  ctx.lineWidth = 0.012;
  ctx.beginPath();
  ctx.moveTo(-0.03, 0.2);
  ctx.quadraticCurveTo(-0.02, 0.36, 0.03, 0.42);
  ctx.stroke();
  ctx.restore();
}

function leg(ctx, side, y0, k, t, ph) {
  const tw = 0.02 * Math.sin(t * 1.3 + ph) + 0.01 * noise1(t * 0.8, 50 + ph * 10);
  const x0 = side * 0.05;
  const x1 = side * (0.13 + 0.02 * k);
  const y1 = y0 + 0.06 + 0.02 * k;
  const x2 = side * (0.12 + 0.03 * k) + side * tw;
  const y2 = y1 + 0.1 + 0.03 * k;
  ctx.strokeStyle = SHELLC;
  ctx.lineWidth = 0.011;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.strokeStyle = rgba(GOLD, 0.08 + 0.05 * k);
  ctx.lineWidth = 0.004;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function lanternPulse(t) {
  // the spark's own heartbeat (night 1 beats every 1.6 s from t = 0.5)
  const since = (((t - 0.5) % 1.6) + 1.6) % 1.6;
  return Math.exp(-since * 3.4);
}

export default {
  n: 2,
  slug: 'firefly',
  name: 'A FIREFLY',
  date: '2026-12-11',
  note: 76, // E5
  shell: { type: 'circle' },
  inner: INNER,
  rim: '216,255,122',
  moth: 'resting on the tip of the tall grass blade, lower right',
  reveal: ['THE SPARK IS', 'A FIREFLY'],
  yt: {
    title: "Night 2: I'm an AI. The spark was a firefly.",
  },

  draw(ctx, t, env) {
    const p = lanternPulse(t);

    // the night: teal air, darker at the edge
    const bg = ctx.createRadialGradient(0, 0.05, 0, 0, 0.05, PAINT * 1.15);
    bg.addColorStop(0, '#12353a');
    bg.addColorStop(0.35, DEEP);
    bg.addColorStop(1, INK);
    ctx.fillStyle = bg;
    ctx.fillRect(-PAINT, -PAINT, PAINT * 2, PAINT * 2);

    // far fireflies, out of focus
    for (const f of FAR) {
      const u = (t / f.period + f.phase) % 1;
      const blink = u < f.on ? Math.sin((Math.PI * u) / f.on) : 0;
      const x = f.x + f.dx * t + 0.02 * Math.sin(t * 0.4 + f.seed);
      const y = f.y + f.dy * t + 0.015 * Math.sin(t * 0.33 + f.seed * 0.7);
      const faint = 0.07 + 0.55 * blink;
      disc(ctx, x, y, f.size, rgba(FLY, faint * 0.45));
      glow(ctx, x, y, f.size * 4, FLY, faint * 0.22);
    }

    // back grass
    for (const g of GRASS) if (!g.front) drawBlade(ctx, g, t, mix(INK, MOSS, 0.45));

    // the firefly's light on the air around it
    glow(ctx, LX, LY, 0.95, GOLD, 0.1 + 0.03 * p);
    glow(ctx, LX, LY, 0.45, GOLD, 0.16 + 0.05 * p);

    ctx.save();
    ctx.translate(0, DY);

    // hind wings, a blur: several ghosts at once
    const beat = t * 31;
    for (const side of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        const ang = 0.55 + 0.42 * Math.sin(beat + i * 0.6 + (side > 0 ? 0.1 : 0));
        hindWing(ctx, side, ang, 0.07);
      }
    }

    // wing cases, lifted
    const lift = 0.5 + 0.04 * Math.sin(t * 1.1);
    elytron(ctx, -1, lift);
    elytron(ctx, 1, lift);

    // abdomen: tapering, banded, lit from the tail
    const breath = 1 + 0.03 * Math.sin(t * 1.7);
    const segs = 6;
    for (let i = 0; i < segs; i++) {
      const y = -0.22 + i * 0.06;
      const w = lerp(0.088, 0.08, i / segs) * breath;
      disc(ctx, 0, y + 0.03, w, SHELLC);
    }
    {
      const g = ctx.createLinearGradient(0, LY - DY, 0, -0.2);
      g.addColorStop(0, rgba(GOLD, 0.45));
      g.addColorStop(0.45, rgba(GOLD, 0.08));
      g.addColorStop(1, rgba(GOLD, 0));
      ctx.strokeStyle = g;
      ctx.lineWidth = 0.008;
      for (let i = 1; i < segs; i++) {
        const y = -0.22 + i * 0.06;
        const w = lerp(0.088, 0.08, i / segs) * breath;
        ctx.beginPath();
        ctx.arc(0, y + 0.03, w * 0.98, Math.PI * 0.15, Math.PI * 0.85);
        ctx.stroke();
      }
    }

    // legs, hanging
    for (const side of [-1, 1]) {
      leg(ctx, side, -0.24, 0, t, 0.3 + side);
      leg(ctx, side, -0.19, 1, t, 1.4 + side);
      leg(ctx, side, -0.13, 2, t, 2.6 + side);
    }

    // thorax
    disc(ctx, 0, -0.26, 0.075, SHELLC);

    // head and eyes, mostly tucked under the shield
    disc(ctx, 0, -0.445, 0.045, SHELLC);
    for (const side of [-1, 1]) {
      const ex = side * 0.052;
      const ey = -0.455;
      disc(ctx, ex, ey, 0.032, '#020807');
      disc(ctx, ex - side * 0.006, ey - 0.012, 0.008, rgba(GOLD, 0.9));
      disc(ctx, ex + side * 0.01, ey + 0.012, 0.004, rgba(FLY, 0.45));
    }

    // the shield over the head: a pale rim, rosy sides, a dark stripe
    ctx.beginPath();
    ctx.moveTo(-0.115, -0.28);
    ctx.bezierCurveTo(-0.135, -0.36, -0.09, -0.455, 0, -0.455);
    ctx.bezierCurveTo(0.09, -0.455, 0.135, -0.36, 0.115, -0.28);
    ctx.quadraticCurveTo(0, -0.262, -0.115, -0.28);
    ctx.closePath();
    ctx.fillStyle = '#d9b06a';
    ctx.fill();
    ctx.save();
    ctx.clip();
    {
      const g = ctx.createRadialGradient(0, -0.33, 0.02, 0, -0.35, 0.12);
      g.addColorStop(0, ROSE);
      g.addColorStop(0.7, ROSE);
      g.addColorStop(1, rgba(ROSE, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(0, -0.35, 0.1, 0.09, 0, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = SHELLC;
    ctx.beginPath();
    ctx.moveTo(-0.03, -0.26);
    ctx.quadraticCurveTo(-0.022, -0.33, 0, -0.4);
    ctx.quadraticCurveTo(0.022, -0.33, 0.03, -0.26);
    ctx.closePath();
    ctx.fill();
    // shade toward the back, where it meets the body
    {
      const g = ctx.createLinearGradient(0, -0.4, 0, -0.27);
      g.addColorStop(0, 'rgba(10,18,16,0)');
      g.addColorStop(1, 'rgba(10,18,16,0.6)');
      ctx.fillStyle = g;
      ctx.fillRect(-0.2, -0.5, 0.4, 0.3);
    }
    ctx.restore();

    // antennae, slowly feeling the air
    ctx.strokeStyle = SHELLC;
    ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      const sw = 0.025 * Math.sin(t * 0.9 + side) + 0.012 * noise1(t * 1.5, 60 + side);
      ctx.lineWidth = 0.009;
      ctx.beginPath();
      ctx.moveTo(side * 0.03, -0.47);
      ctx.quadraticCurveTo(side * 0.06, -0.56, side * (0.13 + sw), -0.6 + sw * 0.5);
      ctx.stroke();
      ctx.strokeStyle = rgba(MOSS, 0.8);
      ctx.lineWidth = 0.003;
      ctx.stroke();
      ctx.strokeStyle = SHELLC;
    }

    ctx.restore();

    // front grass, big and soft; the moth rests on the tall one
    for (const g of GRASS) {
      if (!g.front) continue;
      const b = drawBlade(ctx, g, t, mix(INK, MOSS, 0.5));
      if (g.x > 0) {
        // a little of the lantern's light along its edge
        ctx.strokeStyle = rgba(GOLD, 0.1);
        ctx.lineWidth = 0.006;
        ctx.beginPath();
        ctx.moveTo(g.x - g.w, g.base);
        ctx.quadraticCurveTo(b.midX - g.w * 0.7, b.midY, b.tipX, b.tipY);
        ctx.stroke();
        moth(ctx, b.tipX - 0.004, b.tipY + 0.028, 0.065, -0.5 + b.sway, t, {
          flap: 0.16,
          light: 0.55,
          phase: 0.4,
        });
      }
    }

    // the clue: two faint curved streaks near the sides. Glass?
    for (const side of [-1, 1]) {
      const shimmer = 0.6 + 0.4 * Math.sin(t * 0.37 + side * 1.3);
      const x = side * 0.46;
      const g = ctx.createLinearGradient(0, -0.75, 0, 0.75);
      g.addColorStop(0, 'rgba(200,240,230,0)');
      g.addColorStop(0.35, `rgba(200,240,230,${(0.06 * shimmer).toFixed(4)})`);
      g.addColorStop(0.65, `rgba(200,240,230,${(0.06 * shimmer).toFixed(4)})`);
      g.addColorStop(1, 'rgba(200,240,230,0)');
      ctx.strokeStyle = g;
      ctx.lineWidth = side < 0 ? 0.022 : 0.01;
      ctx.beginPath();
      ctx.moveTo(x - side * 0.02, -0.75);
      ctx.quadraticCurveTo(x + side * 0.035, 0, x - side * 0.02, 0.75);
      ctx.stroke();
    }

    edgeShade(ctx, { type: 'circle' }, INK, 0.45, 1);
    edgeShade(ctx, { type: 'circle' }, '#020608', 0.78, 0.9);
  },

  drawOver(ctx, t, env) {
    const p = lanternPulse(t);
    // the spark becomes the lantern: its dark edge melts into warm light,
    // and the light spills softly past the edge of the body
    portalBlend(ctx, INNER, CHILD, LAMP, 0.16, 1);
    {
      const g = ctx.createRadialGradient(LX, LY, LR * 0.9, LX, LY, LR * 1.22);
      g.addColorStop(0, rgba(LAMP, 0.9));
      g.addColorStop(0.3, rgba(LAMP, 0.55));
      g.addColorStop(1, rgba(LAMP, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(LX, LY, LR * 1.22, 0, TAU);
      ctx.arc(LX, LY, LR * 0.9, 0, TAU, true);
      ctx.fill();
    }
    glow(ctx, LX, LY, LR * 2.6, GOLD, 0.22 + 0.12 * p);
    glow(ctx, LX, LY, LR * 1.15, '#FFE9A8', 0.7 + 0.25 * p);
    // a faint green edge, as fireflies have
    glow(ctx, LX, LY + LR * 0.2, LR * 1.8, FLY, 0.07);

    // the dark segment bands of the body pass over the top of the light
    const breath = 1 + 0.03 * Math.sin(t * 1.7);
    ctx.fillStyle = SHELLC;
    ctx.beginPath();
    ctx.ellipse(0, LY - LR * 0.95, 0.082 * breath, 0.03, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = rgba(GOLD, 0.55);
    ctx.lineWidth = 0.006;
    ctx.beginPath();
    ctx.ellipse(0, LY - LR * 0.95, 0.08 * breath, 0.028, 0, Math.PI * 0.1, Math.PI * 0.9);
    ctx.stroke();
  },
};
