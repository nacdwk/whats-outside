// Level 3 — a jar.
// The firefly was not out in the night. It is in a glass jar with a punched
// tin lid, on a wooden sill, with a few blades of grass and some company.
// Curtains hang at both sides, and the sill ends in a hard straight line.

import { TAU, rng, noise1 } from '../engine/math.js';
import { rgba, mix, glow, disc, edgeShade, portalBlend, moth } from '../engine/kit.js';
import { PAINT } from '../engine/world.js';

const ROOM = '#060b16'; // the dark behind everything, and the edge
const NIGHT = '#0b1424'; // night blue
const WOOD = '#3a2a1e'; // the sill
const TIN = '#6d7378'; // the lid
const GLASS = '#cfe8f0'; // highlights on the glass
const GOLD = '#FFC857'; // the spark's light only
const AIR = '#07181d'; // the air inside the jar (night 2's own dark)
const MOSS = '#1f4a3f'; // grass
const FLY = '#d8ff7a'; // the other fireflies' light
const ROSE = '#b0644c';
const BUG = '#101c19';

const INNER = { x: 0, y: 0.16, s: 0.24, rot: 0 };
const CHILD = { type: 'circle' };
const CX = INNER.x;
const CY = INNER.y;
const CR = 1.2 * INNER.s;
const LX = CX; // night 2's lantern, in this level's units
const LY = CY + 0.3 * INNER.s;

const NECK_Y = -0.3;
const NECK_W = 0.27;
const BODY_W = 0.39;
const BASE_Y = 0.67;
const SILL_BACK = 0.585;
const SILL_FRONT = 0.83;
const SILL_FACE = 0.9;

function jarPath(ctx) {
  ctx.beginPath();
  ctx.moveTo(-NECK_W, NECK_Y);
  ctx.bezierCurveTo(-NECK_W, NECK_Y + 0.07, -BODY_W, NECK_Y + 0.04, -BODY_W, NECK_Y + 0.15);
  ctx.lineTo(-BODY_W, BASE_Y - 0.1);
  ctx.quadraticCurveTo(-BODY_W, BASE_Y, -BODY_W + 0.09, BASE_Y);
  ctx.lineTo(BODY_W - 0.09, BASE_Y);
  ctx.quadraticCurveTo(BODY_W, BASE_Y, BODY_W, BASE_Y - 0.1);
  ctx.lineTo(BODY_W, NECK_Y + 0.15);
  ctx.bezierCurveTo(BODY_W, NECK_Y + 0.04, NECK_W, NECK_Y + 0.07, NECK_W, NECK_Y);
  ctx.closePath();
}

function pulse(t) {
  // the spark's heartbeat, carried out through the firefly
  const since = (((t - 0.5) % 1.6) + 1.6) % 1.6;
  return Math.exp(-since * 3.4);
}

function blink(t, period, phase, on) {
  const u = (((t / period + phase) % 1) + 1) % 1;
  return u < on ? Math.sin((Math.PI * u) / on) : 0;
}

// grass inside the jar
const BLADES = (() => {
  const r = rng(3003);
  const xs = [-0.34, -0.29, -0.23, -0.15, -0.06, 0.03, 0.12, 0.21, 0.28, 0.345];
  const hs = [0.2, 0.31, 0.15, 0.1, 0.07, 0.06, 0.1, 0.21, 0.28, 0.17];
  return xs.map((x, i) => ({
    x,
    h: hs[i],
    w: 0.014 + 0.006 * r(),
    lean: r.range(-0.05, 0.05),
    ph: r.range(0, TAU),
  }));
})();
const PERCH = 7; // the blade a firefly sits on

function bladeTip(b, t) {
  const sway = 0.008 * Math.sin(t * 0.6 + b.ph) + 0.004 * Math.sin(t * 1.7 + b.ph * 2);
  return { x: b.x + b.lean + sway, y: BASE_Y - 0.005 - b.h, sway };
}
function drawBlade(ctx, b, t, fill) {
  const tip = bladeTip(b, t);
  const by = BASE_Y - 0.005;
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(b.x - b.w, by);
  ctx.quadraticCurveTo(b.x + b.lean * 0.3 - b.w * 0.7, by - b.h * 0.55, tip.x, tip.y);
  ctx.quadraticCurveTo(b.x + b.lean * 0.3 + b.w * 0.7, by - b.h * 0.55, b.x + b.w, by);
  ctx.closePath();
  ctx.fill();
}

// A small firefly, head towards -y, about one unit long before scaling.
function mini(ctx, x, y, size, rot, lit, t, flying, seed) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(size, size);
  glow(ctx, 0, 0.36, 2.2, FLY, 0.05 + 0.3 * lit);
  if (flying) {
    ctx.fillStyle = 'rgba(190,230,215,0.1)';
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const a = -0.25 + 0.4 * Math.sin(t * 31 + i * 0.7 + seed);
        ctx.beginPath();
        ctx.ellipse(side * 0.36, -0.08, 0.38, 0.11, side * a, 0, TAU);
        ctx.fill();
      }
    }
  }
  // legs
  ctx.strokeStyle = BUG;
  ctx.lineWidth = 0.035;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const w = 0.03 * Math.sin(t * (flying ? 2 : 5) + i * 2 + seed + side);
      ctx.beginPath();
      ctx.moveTo(side * 0.1, -0.12 + i * 0.13);
      ctx.lineTo(side * 0.27, -0.16 + i * 0.16 + w);
      ctx.stroke();
    }
  }
  // lantern at the tail
  ctx.fillStyle = mix('#46552a', '#f1ffc4', lit);
  ctx.beginPath();
  ctx.ellipse(0, 0.33, 0.115, 0.12, 0, 0, TAU);
  ctx.fill();
  // wing cases
  ctx.fillStyle = BUG;
  ctx.beginPath();
  ctx.ellipse(0, 0.04, 0.155, 0.31, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = rgba(MOSS, 0.95);
  ctx.lineWidth = 0.022;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(2,6,6,0.8)';
  ctx.lineWidth = 0.018;
  ctx.beginPath();
  ctx.moveTo(0, -0.2);
  ctx.lineTo(0, 0.32);
  ctx.stroke();
  // head, shield, antennae
  disc(ctx, 0, -0.39, 0.07, BUG);
  ctx.fillStyle = '#c9a468';
  ctx.beginPath();
  ctx.ellipse(0, -0.26, 0.17, 0.13, 0, Math.PI, TAU);
  ctx.lineTo(0.17, -0.2);
  ctx.quadraticCurveTo(0, -0.17, -0.17, -0.2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = ROSE;
  ctx.beginPath();
  ctx.ellipse(0, -0.255, 0.12, 0.085, 0, Math.PI, TAU);
  ctx.lineTo(0.12, -0.21);
  ctx.lineTo(-0.12, -0.21);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = BUG;
  ctx.beginPath();
  ctx.moveTo(-0.035, -0.19);
  ctx.lineTo(0, -0.34);
  ctx.lineTo(0.035, -0.19);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = BUG;
  ctx.lineWidth = 0.025;
  for (const side of [-1, 1]) {
    const sw = 0.03 * Math.sin(t * 1.1 + seed + side);
    ctx.beginPath();
    ctx.moveTo(side * 0.03, -0.44);
    ctx.quadraticCurveTo(side * 0.08, -0.58, side * (0.2 + sw), -0.64);
    ctx.stroke();
  }
  if (lit > 0.02) glow(ctx, 0, 0.36, 0.5, '#f4ffd0', 0.75 * lit);
  ctx.restore();
}

function curtain(ctx, side, t) {
  const sway = 0.01 * Math.sin(t * 0.45 + side * 1.3);
  const edge = (y) => side * (0.445 + 0.018 * Math.sin(y * 2.3 + side * 0.8) + (sway * (y + 1.25)) / 1.85);
  const g = ctx.createLinearGradient(side * 0.42, 0, side * 0.72, 0);
  g.addColorStop(0, '#2a3760');
  g.addColorStop(0.16, '#121a31');
  g.addColorStop(0.3, '#243055');
  g.addColorStop(0.46, '#0e152a');
  g.addColorStop(0.62, '#1c2746');
  g.addColorStop(1, '#080d1a');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(side * PAINT, -PAINT);
  ctx.lineTo(edge(-PAINT), -PAINT);
  for (let y = -PAINT; y <= 0.62; y += 0.08) ctx.lineTo(edge(y), y);
  ctx.lineTo(side * PAINT, 0.62);
  ctx.closePath();
  ctx.fill();
  // the jar's light on the nearest fold
  const lg = ctx.createLinearGradient(0, -0.5, 0, 0.62);
  lg.addColorStop(0, rgba(GOLD, 0));
  lg.addColorStop(0.65, rgba(GOLD, 0.3));
  lg.addColorStop(1, rgba(GOLD, 0.05));
  ctx.strokeStyle = lg;
  ctx.lineWidth = 0.007;
  ctx.beginPath();
  for (let y = -0.5; y <= 0.62; y += 0.08) {
    if (y === -0.5) ctx.moveTo(edge(y), y);
    else ctx.lineTo(edge(y), y);
  }
  ctx.stroke();
}

export default {
  n: 3,
  slug: 'jar',
  name: 'A JAR',
  date: '2026-12-12',
  note: 78, // F sharp 5
  shell: { type: 'rect' },
  inner: INNER,
  rim: '207,232,240',
  moth: 'on the outside of the glass, right side, just under the shoulder',
  reveal: ['THE FIREFLY IS', 'IN A JAR'],
  yt: {
    title: "Night 3: I'm an AI. The firefly was in a jar.",
  },

  draw(ctx, t, env) {
    const p = pulse(t);

    // the room: dark, a little bluer around the jar
    ctx.fillStyle = ROOM;
    ctx.fillRect(-PAINT, -PAINT, PAINT * 2, PAINT * 2);
    {
      const g = ctx.createRadialGradient(0, 0.15, 0, 0, 0.15, 1.1);
      g.addColorStop(0, '#111d36');
      g.addColorStop(0.5, NIGHT);
      g.addColorStop(1, rgba(ROOM, 0));
      ctx.fillStyle = g;
      ctx.fillRect(-PAINT, -PAINT, PAINT * 2, PAINT * 2);
    }
    glow(ctx, LX, LY, 1.0, GOLD, 0.06 + 0.02 * p);

    curtain(ctx, -1, t);
    curtain(ctx, 1, t);

    // the sill: a top, a front face, and then nothing
    {
      const g = ctx.createLinearGradient(0, SILL_BACK, 0, SILL_FRONT);
      g.addColorStop(0, mix(ROOM, WOOD, 0.55));
      g.addColorStop(1, WOOD);
      ctx.fillStyle = g;
      ctx.fillRect(-PAINT, SILL_BACK, PAINT * 2, SILL_FRONT - SILL_BACK);
      ctx.strokeStyle = 'rgba(20,12,8,0.35)';
      ctx.lineWidth = 0.004;
      for (const [y, x0, x1] of [
        [0.625, -0.7, 0.2],
        [0.7, -0.3, 0.8],
        [0.745, -0.8, -0.05],
        [0.79, 0.05, 0.7],
      ]) {
        ctx.beginPath();
        ctx.moveTo(x0, y);
        ctx.quadraticCurveTo((x0 + x1) / 2, y + 0.008, x1, y);
        ctx.stroke();
      }
      // the firefly's light pooling on the wood
      ctx.save();
      ctx.beginPath();
      ctx.rect(-PAINT, SILL_BACK, PAINT * 2, SILL_FRONT - SILL_BACK);
      ctx.clip();
      ctx.translate(0, BASE_Y + 0.02);
      ctx.scale(1, 0.3);
      glow(ctx, 0, 0, 0.8, GOLD, 0.46 + 0.12 * p);
      glow(ctx, 0, 0, 0.4, FLY, 0.06);
      ctx.restore();
      ctx.fillStyle = mix('#000000', WOOD, 0.4);
      ctx.fillRect(-PAINT, SILL_FRONT, PAINT * 2, SILL_FACE - SILL_FRONT);
      ctx.fillStyle = '#03050a';
      ctx.fillRect(-PAINT, SILL_FACE, PAINT * 2, PAINT - SILL_FACE);
      const eg = ctx.createLinearGradient(-0.6, 0, 0.6, 0);
      eg.addColorStop(0, rgba(GOLD, 0));
      eg.addColorStop(0.5, rgba(GOLD, 0.3 + 0.08 * p));
      eg.addColorStop(1, rgba(GOLD, 0));
      ctx.fillStyle = eg;
      ctx.fillRect(-0.6, SILL_FRONT - 0.003, 1.2, 0.006);
    }

    // a soft shadow where the jar stands
    ctx.fillStyle = 'rgba(4,4,6,0.55)';
    ctx.beginPath();
    ctx.ellipse(0, BASE_Y, BODY_W - 0.03, 0.022, 0, 0, TAU);
    ctx.fill();

    // the air inside the jar
    jarPath(ctx);
    {
      const g = ctx.createRadialGradient(CX, CY, CR, CX, CY, 0.75);
      g.addColorStop(0, AIR);
      g.addColorStop(1, '#040e13');
      ctx.fillStyle = g;
      ctx.fill();
    }

    // the lid: tin, punched for air
    {
      const g = ctx.createLinearGradient(-0.3, 0, 0.3, 0);
      g.addColorStop(0, mix(ROOM, TIN, 0.2));
      g.addColorStop(0.28, mix(ROOM, TIN, 0.8));
      g.addColorStop(0.55, mix(ROOM, TIN, 0.45));
      g.addColorStop(1, mix(ROOM, TIN, 0.14));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.roundRect(-0.295, -0.4, 0.59, 0.118, 0.012);
      ctx.fill();
      ctx.lineWidth = 0.005;
      for (const y of [-0.356, -0.322]) {
        ctx.strokeStyle = 'rgba(3,5,10,0.45)';
        ctx.beginPath();
        ctx.moveTo(-0.293, y);
        ctx.quadraticCurveTo(0, y + 0.012, 0.293, y);
        ctx.stroke();
        ctx.strokeStyle = rgba(GLASS, 0.1);
        ctx.beginPath();
        ctx.moveTo(-0.293, y + 0.006);
        ctx.quadraticCurveTo(0, y + 0.018, 0.293, y + 0.006);
        ctx.stroke();
      }
      const tg = ctx.createLinearGradient(-0.3, 0, 0.3, 0);
      tg.addColorStop(0, mix(ROOM, TIN, 0.35));
      tg.addColorStop(0.35, mix(ROOM, TIN, 0.95));
      tg.addColorStop(1, mix(ROOM, TIN, 0.3));
      ctx.fillStyle = tg;
      ctx.beginPath();
      ctx.ellipse(0, -0.4, 0.295, 0.03, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#04070d';
      for (const [x, y] of [
        [-0.16, -0.402],
        [-0.07, -0.391],
        [0.02, -0.411],
        [0.1, -0.394],
        [0.18, -0.404],
      ]) {
        ctx.beginPath();
        ctx.ellipse(x, y, 0.013, 0.0045, 0, 0, TAU);
        ctx.fill();
      }
      // warm light from below on its bottom edge
      const wg = ctx.createLinearGradient(-0.3, 0, 0.3, 0);
      wg.addColorStop(0, rgba(GOLD, 0));
      wg.addColorStop(0.5, rgba(GOLD, 0.22 + 0.06 * p));
      wg.addColorStop(1, rgba(GOLD, 0));
      ctx.fillStyle = wg;
      ctx.fillRect(-0.29, -0.29, 0.58, 0.006);
    }

    edgeShade(ctx, { type: 'rect' }, ROOM, 0.62, 0.7);
    edgeShade(ctx, { type: 'rect' }, '#020308', 0.8, 0.95);
  },

  drawOver(ctx, t, env) {
    const p = pulse(t);

    // night 2's dark edge is the air in the jar
    portalBlend(ctx, INNER, CHILD, AIR, 0.6, 1);

    ctx.save();
    jarPath(ctx);
    ctx.clip();

    // the firefly's light fills the jar
    glow(ctx, LX, LY, 0.7, GOLD, 0.17 + 0.05 * p);
    glow(ctx, LX, LY, 0.26, GOLD, 0.16 + 0.06 * p);

    // grass
    for (let i = 0; i < BLADES.length; i++) {
      drawBlade(ctx, BLADES[i], t, mix('#06141a', MOSS, i % 2 ? 0.75 : 0.55));
    }
    {
      // lit along the floor of the jar
      const g = ctx.createLinearGradient(0, BASE_Y - 0.16, 0, BASE_Y);
      g.addColorStop(0, rgba(GOLD, 0));
      g.addColorStop(1, rgba(GOLD, 0.1 + 0.03 * p));
      ctx.fillStyle = g;
      ctx.fillRect(-BODY_W, BASE_Y - 0.16, BODY_W * 2, 0.16);
    }

    // company: four smaller fireflies, each on its own clock
    {
      // one walking a slow loop on the inside of the glass
      const u = t * 0.12 + 0.8;
      const dx = -0.026 * Math.sin(u);
      const dy = 0.1 * Math.cos(u);
      mini(ctx, -0.305 + 0.026 * Math.cos(u), 0.12 + 0.1 * Math.sin(u), 0.105, Math.atan2(dx, -dy), blink(t, 4.3, 0.15, 0.3), t, false, 1);
      // one in the air, low on the left
      const fx = -0.2 + 0.05 * Math.sin(t * 0.43) + 0.018 * Math.sin(t * 1.13 + 2);
      const fy = 0.5 + 0.035 * Math.sin(t * 0.59 + 1) + 0.012 * Math.sin(t * 1.7);
      mini(ctx, fx, fy, 0.095, 0.3 * Math.cos(t * 0.43), blink(t, 3.1, 0.6, 0.34), t, true, 2);
      // one on a grass blade
      const tip = bladeTip(BLADES[PERCH], t);
      mini(ctx, tip.x + 0.004, tip.y + 0.02, 0.11, 0.35 + tip.sway * 4, blink(t, 5.7, 0.4, 0.26), t, false, 3);
      // one upside down under the shoulder
      mini(ctx, 0.13, -0.19, 0.09, 2.5 + 0.05 * noise1(t * 0.3, 31), blink(t, 7.3, 0.85, 0.2), t, false, 4);
    }
    ctx.restore();

    // ---- the glass ----
    // thick base
    ctx.save();
    jarPath(ctx);
    ctx.clip();
    {
      const g = ctx.createLinearGradient(0, BASE_Y - 0.05, 0, BASE_Y);
      g.addColorStop(0, rgba(GLASS, 0.02));
      g.addColorStop(1, rgba(GLASS, 0.14));
      ctx.fillStyle = g;
      ctx.fillRect(-BODY_W, BASE_Y - 0.05, BODY_W * 2, 0.05);
      ctx.strokeStyle = rgba(GLASS, 0.22);
      ctx.lineWidth = 0.004;
      ctx.beginPath();
      ctx.moveTo(-BODY_W, BASE_Y - 0.055);
      ctx.quadraticCurveTo(0, BASE_Y - 0.03, BODY_W, BASE_Y - 0.055);
      ctx.stroke();
    }
    ctx.restore();

    // the wall, catching the light inside
    jarPath(ctx);
    ctx.strokeStyle = rgba(GLASS, 0.3);
    ctx.lineWidth = 0.007;
    ctx.stroke();
    {
      const g = ctx.createRadialGradient(LX, LY, 0.2, LX, LY, 0.62);
      g.addColorStop(0, rgba(GOLD, 0.42 + 0.12 * p));
      g.addColorStop(1, rgba(GOLD, 0));
      ctx.strokeStyle = g;
      ctx.lineWidth = 0.012;
      ctx.stroke();
    }

    // tall highlights: wide on the left, thin on the right
    ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      const sh = 0.75 + 0.25 * Math.sin(t * 0.37 + side * 1.3);
      const x = side * (BODY_W - 0.05);
      const g = ctx.createLinearGradient(0, -0.14, 0, 0.56);
      g.addColorStop(0, rgba(GLASS, 0));
      g.addColorStop(0.3, rgba(GLASS, (side < 0 ? 0.2 : 0.16) * sh));
      g.addColorStop(0.7, rgba(GLASS, (side < 0 ? 0.14 : 0.1) * sh));
      g.addColorStop(1, rgba(GLASS, 0));
      ctx.strokeStyle = g;
      ctx.lineWidth = side < 0 ? 0.032 : 0.009;
      ctx.beginPath();
      ctx.moveTo(x, -0.12);
      ctx.quadraticCurveTo(x - side * 0.012, 0.2, x, 0.55);
      ctx.stroke();
    }
    // shoulder glints
    ctx.strokeStyle = rgba(GLASS, 0.3);
    ctx.lineWidth = 0.008;
    ctx.beginPath();
    ctx.moveTo(-0.3, -0.235);
    ctx.quadraticCurveTo(-0.355, -0.215, -0.365, -0.17);
    ctx.stroke();
    ctx.strokeStyle = rgba(GLASS, 0.14);
    ctx.lineWidth = 0.005;
    ctx.beginPath();
    ctx.moveTo(0.3, -0.235);
    ctx.quadraticCurveTo(0.355, -0.215, 0.365, -0.17);
    ctx.stroke();

    // the clue: four pale panes, reflected. A window, somewhere behind me.
    {
      const sh = 0.7 + 0.3 * Math.sin(t * 0.23 + 0.6) + 0.15 * noise1(t * 0.7, 77);
      ctx.save();
      ctx.transform(1, 0.14, 0, 1, -0.215, -0.07);
      ctx.fillStyle = rgba(GLASS, 0.07 * sh);
      for (const [x, y] of [
        [0, 0],
        [0.062, 0],
        [0, 0.092],
        [0.062, 0.092],
      ]) {
        ctx.beginPath();
        ctx.roundRect(x, y, 0.052, 0.082, 0.006);
        ctx.fill();
      }
      ctx.restore();
    }

    // the moth, on the outside of the glass
    moth(ctx, BODY_W - 0.012, -0.03, 0.08, -0.35, t, { flap: 0.14, light: 0.7, phase: 1.1 });
  },
};
