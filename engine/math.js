// Small, dependency-free maths used everywhere (browser and Node).
// Everything here is deterministic: no Math.random, no Date.

export const TAU = Math.PI * 2;

export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

export const ease = {
  linear: (t) => t,
  inQuad: (t) => t * t,
  outQuad: (t) => 1 - (1 - t) * (1 - t),
  inOutQuad: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
  inCubic: (t) => t * t * t,
  outCubic: (t) => 1 - Math.pow(1 - t, 3),
  inOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  inOutSine: (t) => 0.5 - 0.5 * Math.cos(Math.PI * t),
  outSine: (t) => Math.sin((Math.PI / 2) * t),
  inSine: (t) => 1 - Math.cos((Math.PI / 2) * t),
  outExpo: (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t)),
  outBack: (t) => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  },
};

// ---- seeded randomness -------------------------------------------------

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// rng(seed)() -> [0,1), plus helpers. Same seed, same sequence, forever.
export function rng(seed) {
  const r = mulberry32(seed);
  const f = () => r();
  f.range = (a, b) => a + (b - a) * r();
  f.int = (a, b) => Math.floor(a + (b - a + 1) * r());
  f.pick = (arr) => arr[Math.floor(r() * arr.length)];
  f.sign = () => (r() < 0.5 ? -1 : 1);
  f.gauss = () => {
    // Box-Muller, one value per call
    const u = Math.max(1e-9, r());
    const v = r();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * v);
  };
  return f;
}

function hashInt(n) {
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return (n ^ (n >>> 16)) >>> 0;
}
export const hash1 = (i, seed = 0) =>
  hashInt((i | 0) ^ Math.imul((seed | 0) + 1, 0x9e3779b1)) / 4294967296;
export const hash2 = (i, j, seed = 0) =>
  hashInt(
    Math.imul(i | 0, 0x27d4eb2d) ^ Math.imul(j | 0, 0x165667b1) ^ Math.imul((seed | 0) + 1, 0x9e3779b1)
  ) / 4294967296;

// Smooth value noise in [0,1]. Good for flicker, drift, wobble.
export function noise1(x, seed = 0) {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return lerp(hash1(i, seed), hash1(i + 1, seed), u);
}
export function noise2(x, y, seed = 0) {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const fx = x - i;
  const fy = y - j;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  return lerp(
    lerp(hash2(i, j, seed), hash2(i + 1, j, seed), ux),
    lerp(hash2(i, j + 1, seed), hash2(i + 1, j + 1, seed), ux),
    uy
  );
}
export function fbm1(x, seed = 0, octaves = 3) {
  let v = 0;
  let amp = 0.5;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    v += amp * noise1(x * (1 << o), seed + o * 17);
    norm += amp;
    amp *= 0.5;
  }
  return v / norm;
}

// ---- similarity transforms ---------------------------------------------
// A similarity is z -> a*z + b with complex a, b, stored as [ar, ai, br, bi].
// Scale + rotation + translation: exactly what nesting one world inside
// another needs, and it keeps circles round.

export const sim = {
  id: () => [1, 0, 0, 0],
  make: (scale, rot, x, y) => [scale * Math.cos(rot), scale * Math.sin(rot), x, y],
  // A∘B: apply B, then A
  mul: (A, B) => [
    A[0] * B[0] - A[1] * B[1],
    A[0] * B[1] + A[1] * B[0],
    A[0] * B[2] - A[1] * B[3] + A[2],
    A[0] * B[3] + A[1] * B[2] + A[3],
  ],
  inv: (A) => {
    const d = A[0] * A[0] + A[1] * A[1];
    const ir = A[0] / d;
    const ii = -A[1] / d;
    return [ir, ii, -(ir * A[2] - ii * A[3]), -(ir * A[3] + ii * A[2])];
  },
  apply: (A, x, y) => [A[0] * x - A[1] * y + A[2], A[0] * y + A[1] * x + A[3]],
  scale: (A) => Math.hypot(A[0], A[1]),
  rot: (A) => Math.atan2(A[1], A[0]),
};
