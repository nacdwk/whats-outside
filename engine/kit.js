// Shared drawing helpers for levels.
//
// RULE: this file is append-only in spirit. Old levels are never repainted, so
// never change what an existing helper draws. Add a new helper instead.

import { TAU, clamp, lerp } from './math.js';
import { PAINT, SHELL } from './world.js';

// ---- colour ------------------------------------------------------------

export function hexToRgb(hex) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.replace(/(.)/g, '$1$1') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function rgba(hex, a = 1) {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${clamp(a, 0, 1).toFixed(4)})`;
}
export function mix(hexA, hexB, t, a = 1) {
  const A = hexToRgb(hexA);
  const B = hexToRgb(hexB);
  const u = clamp(t);
  return `rgba(${Math.round(lerp(A[0], B[0], u))},${Math.round(lerp(A[1], B[1], u))},${Math.round(
    lerp(A[2], B[2], u)
  )},${clamp(a, 0, 1).toFixed(4)})`;
}

// ---- basics ------------------------------------------------------------

// Fill the whole paint square. Every level starts with this (or equivalent).
export function paintAll(ctx, fill) {
  ctx.fillStyle = fill;
  ctx.fillRect(-PAINT, -PAINT, PAINT * 2, PAINT * 2);
}

export function disc(ctx, x, y, r, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

// Additive soft light. Cheap, and the backbone of the house style.
export function glow(ctx, x, y, r, hex, a = 1) {
  if (a <= 0.001 || r <= 0) return;
  const prev = ctx.globalCompositeOperation;
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(hex, a));
  g.addColorStop(0.22, rgba(hex, a * 0.5));
  g.addColorStop(0.55, rgba(hex, a * 0.14));
  g.addColorStop(1, rgba(hex, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
  ctx.globalCompositeOperation = prev;
}

// Darken towards the shell edge so a level sits quietly inside whatever holds it.
export function edgeShade(ctx, shell, hex = '#000000', start = 0.7, a = 0.85) {
  if (shell.type === 'circle') {
    const R = SHELL.circleR;
    const g = ctx.createRadialGradient(0, 0, R * start, 0, 0, R);
    g.addColorStop(0, rgba(hex, 0));
    g.addColorStop(1, rgba(hex, a));
    ctx.fillStyle = g;
    ctx.fillRect(-PAINT, -PAINT, PAINT * 2, PAINT * 2);
  } else {
    const hw = SHELL.rectHW;
    const hh = SHELL.rectHH;
    const band = (1 - start) * hw;
    const sides = [
      [-hw, 0, -hw + band, 0],
      [hw, 0, hw - band, 0],
      [0, -hh, 0, -hh + band],
      [0, hh, 0, hh - band],
    ];
    for (const [x0, y0, x1, y1] of sides) {
      const g = ctx.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, rgba(hex, a));
      g.addColorStop(1, rgba(hex, 0));
      ctx.fillStyle = g;
      ctx.fillRect(-PAINT, -PAINT, PAINT * 2, PAINT * 2);
    }
  }
}

// Call from a level's drawOver. Feathers the edge of the level nested inside
// into this level's own colour at that spot, so the seam between the two worlds
// disappears. `from` is where the fade starts, as a fraction of the shell size.
// Skip it when the nested level is meant to have a hard frame (a painting, a
// screen, a window) and draw the frame instead.
export function portalBlend(ctx, inner, childShell, hex, from = 0.8, a = 1) {
  ctx.save();
  ctx.translate(inner.x, inner.y);
  ctx.rotate(inner.rot || 0);
  ctx.scale(inner.s, inner.s);
  if (childShell.type === 'circle') {
    const R = SHELL.circleR;
    const g = ctx.createRadialGradient(0, 0, R * from, 0, 0, R);
    g.addColorStop(0, rgba(hex, 0));
    g.addColorStop(1, rgba(hex, a));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, R * 1.01, 0, TAU);
    ctx.fill();
  } else {
    const hw = SHELL.rectHW * 1.01;
    const hh = SHELL.rectHH * 1.01;
    const band = (1 - from) * SHELL.rectHW;
    const sides = [
      [-hw, 0, -hw + band, 0],
      [hw, 0, hw - band, 0],
      [0, -hh, 0, -hh + band],
      [0, hh, 0, hh - band],
    ];
    for (const [x0, y0, x1, y1] of sides) {
      const g = ctx.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, rgba(hex, a));
      g.addColorStop(1, rgba(hex, 0));
      ctx.fillStyle = g;
      ctx.fillRect(-hw, -hh, hw * 2, hh * 2);
    }
  }
  ctx.restore();
}

// ---- the moth ----------------------------------------------------------
// One moth has followed the light since night 1. It appears somewhere in every
// level, always drawn by this function so it is always the same moth.
//   size    = wingspan in level units
//   heading = radians, 0 points up the screen
export function moth(ctx, x, y, size, heading, t, opts = {}) {
  const { flap = 10, alpha = 1, light = 1, phase = 0 } = opts;
  const open = 0.28 + 0.72 * Math.abs(Math.cos(TAU * flap * t * 0.5 + phase));
  const wing = `rgba(${Math.round(236 * light)},${Math.round(226 * light)},${Math.round(204 * light)},${alpha})`;
  const band = `rgba(${Math.round(150 * light)},${Math.round(132 * light)},${Math.round(104 * light)},${alpha * 0.9})`;
  const body = `rgba(${Math.round(92 * light)},${Math.round(78 * light)},${Math.round(62 * light)},${alpha})`;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(heading);
  ctx.scale(size, size);
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side * open, 1);
    // forewing
    ctx.fillStyle = wing;
    ctx.beginPath();
    ctx.moveTo(0.02, -0.1);
    ctx.quadraticCurveTo(0.3, -0.36, 0.5, -0.3);
    ctx.quadraticCurveTo(0.52, -0.06, 0.36, 0.1);
    ctx.quadraticCurveTo(0.16, 0.1, 0.02, 0.06);
    ctx.closePath();
    ctx.fill();
    // hindwing
    ctx.beginPath();
    ctx.moveTo(0.02, 0.02);
    ctx.quadraticCurveTo(0.3, 0.06, 0.34, 0.22);
    ctx.quadraticCurveTo(0.26, 0.4, 0.1, 0.32);
    ctx.quadraticCurveTo(0.03, 0.2, 0.02, 0.02);
    ctx.closePath();
    ctx.fill();
    // band near the forewing edge
    ctx.strokeStyle = band;
    ctx.lineWidth = 0.035;
    ctx.beginPath();
    ctx.moveTo(0.2, -0.24);
    ctx.quadraticCurveTo(0.36, -0.12, 0.3, 0.06);
    ctx.stroke();
    ctx.restore();
  }
  // body and antennae
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.ellipse(0, 0.04, 0.045, 0.2, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = body;
  ctx.lineWidth = 0.014;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-0.015, -0.14);
  ctx.quadraticCurveTo(-0.05, -0.24, -0.11, -0.3);
  ctx.moveTo(0.015, -0.14);
  ctx.quadraticCurveTo(0.05, -0.24, 0.11, -0.3);
  ctx.stroke();
  ctx.restore();
}
