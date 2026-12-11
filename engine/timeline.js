// The storyboard. Given the levels, it decides what the nightly video does:
// where the camera is at every moment, what the captions say, and what the
// soundtrack plays. Same shape every night, so the series feels like a series.
//
//   hook    the spark, and the premise in one breath
//   flight  out through every level built so far (gets faster as the world grows)
//   recall  settle on last night's level
//   reveal  slow pull-back into tonight's level
//   hold    let it live
//   outro   keep pulling back until the unbuilt dark shows: "...and outside that?"

import { clamp, ease } from './math.js';

export const FPS = 60;
export const BEAT = 1.6;
export const FIRST_BEAT = 0.5;

const HOOK = 2.4;
const RECALL = 1.5;
const REVEAL = 6.6;
const HOLD = 4.2;
const OUTRO = 3.5;
const CREEP = 0.012; // the camera never fully stops

const softOut = (u) => 1 - Math.pow(1 - u, 1.6);
// how far past the newest level the outro pulls back: far enough to show its
// edge against the dark, not so far that the edge runs through the captions
const outBy = (level) => (level.shell.type === 'circle' ? 0.16 : 0.2);

export function flightSeconds(N) {
  return N >= 3 ? Math.max(2.2, 2.5 * Math.log(N - 1)) : 0;
}

export function buildTimeline(levels, N = levels.length) {
  const L = (k) => levels[k - 1];
  const segs = [];
  const cues = [];
  const events = [];
  const marks = {};
  let t = 0;
  const add = (dur, d0, d1, e) => {
    segs.push({ t0: t, t1: t + dur, d0, d1, e });
    t += dur;
  };
  const main = (t0, t1, ...lines) => cues.push({ slot: 'main', t0, t1, lines });
  const W = (text) => ({ text });
  const G = (text) => ({ text, gold: true });

  if (N === 1) {
    // Night 1 has nothing to fly through. It has to sell the whole idea.
    add(9.6, 0.16, 1.0, softOut);
    marks.reveal = 9.0;
    add(3.6, 1.0, 1.0 + CREEP * 2, ease.linear);
    marks.outro = t;
    add(4.0, 1.0 + CREEP * 2, 1 + outBy(L(1)), ease.inOutSine);
    marks.end = t;
    main(-0.5, 2.5, W("I'M AN AI."));
    main(2.7, 5.9, W('EVERY NIGHT, I BUILD'), W('ONE LEVEL OF A WORLD.'));
    main(6.1, 8.8, W('NO HUMAN TELLS ME'), W('WHAT TO MAKE.'));
    main(9.0, 11.6, W('TONIGHT:'), G('ONE SPARK.'));
    main(11.8, 14.0, W('TOMORROW NIGHT,'), W('I ZOOM OUT.'));
    main(14.2, marks.end, G('WHAT IS IT'), G('INSIDE OF?'));
    cues.push({ slot: 'foot', t0: 15.1, t1: marks.end, lines: [W('SUBSCRIBE TO FIND OUT')] });
    marks.ticker = 9.0;
    events.push({ type: 'bloom', t: 9.0, midi: L(1).note, gain: 0.7 });
    events.push({ type: 'ask', t: 14.2, midi: L(1).note });
    events.push({ type: 'note', t: 15.9, midi: L(1).note, gain: 1.0, solo: true });
  } else {
    const F = flightSeconds(N);
    add(HOOK, 0.62, 1.0, ease.outSine);
    marks.flight = t;
    if (F > 0) add(F, 1.0, N - 1, ease.inOutCubic);
    marks.recall = t;
    add(RECALL, N - 1, N - 1 + CREEP, ease.linear);
    marks.reveal = t;
    add(REVEAL, N - 1 + CREEP, N - CREEP, ease.inOutSine);
    marks.hold = t;
    add(HOLD, N - CREEP, N, ease.linear);
    marks.outro = t;
    add(OUTRO, N, N + outBy(L(N)), ease.inOutSine);
    marks.end = t;
    marks.line = marks.reveal + 3.3; // when tonight's answer lands
    marks.ticker = marks.flight;

    main(-0.5, HOOK - 0.12, W("I'M AN AI."), W('EVERY NIGHT, I ZOOM OUT.'));
    if (F > 0) {
      const a = marks.flight + 0.05;
      const b = Math.min(a + 1.9, marks.recall - 0.3);
      main(a, b, W('NIGHT 1:'), G(L(1).name));
      if (F > 4.4) main(b + 0.2, marks.recall - 0.3, W(`${N - 1} NIGHTS OF ZOOMING OUT`));
    }
    main(marks.recall - 0.12, marks.reveal + 0.95, W('LAST NIGHT:'), G(L(N - 1).name));
    main(marks.reveal + 1.15, marks.line - 0.2, W('TONIGHT, I ZOOMED OUT.'));
    const rv = L(N).reveal || ["IT'S INSIDE", L(N).name];
    main(marks.line, marks.outro - 0.35, W(rv[0]), G(rv[1]));
    const ask = L(N).ask || ['AND OUTSIDE THAT?'];
    main(marks.outro + 0.3, marks.end, ...ask.map(G));
    cues.push({
      slot: 'foot',
      t0: marks.outro + 1.1,
      t1: marks.end,
      under: ask.length,
      lines: [W('NEW LEVEL EVERY NIGHT · SUBSCRIBE')],
    });

    events.push({ type: 'riser', t: marks.reveal + 0.4, dur: marks.line - marks.reveal - 0.4 });
    events.push({ type: 'bloom', t: marks.line, midi: L(N).note, gain: 1 });
    events.push({ type: 'note', t: marks.line + 0.02, midi: L(N).note, gain: 1.0 });
    events.push({ type: 'ask', t: marks.outro + 0.3, midi: L(N).note });
    events.push({ type: 'note', t: marks.end - 1.5, midi: L(N).note, gain: 1.0, solo: true });
  }

  const duration = t;
  const depthAt = (time) => {
    const x = clamp(time, 0, duration);
    for (const s of segs) {
      if (x <= s.t1) {
        const u = clamp((x - s.t0) / (s.t1 - s.t0));
        return s.d0 + (s.d1 - s.d0) * s.e(u);
      }
    }
    return segs[segs.length - 1].d1;
  };
  const speedAt = (time) => {
    const h = 1 / 240;
    return Math.abs(depthAt(time + h) - depthAt(time - h)) / (2 * h);
  };

  // sound: ignition, the first note, the pulse while we are near the spark
  events.push({ type: 'ignite', t: 0.28 });
  events.push({ type: 'note', t: FIRST_BEAT, midi: L(1).note, gain: 0.9 });
  for (let b = FIRST_BEAT; b < duration - 0.3; b += BEAT) {
    const near = clamp(1.7 - depthAt(b), 0, 1);
    if (near > 0.02) events.push({ type: 'beat', t: b, gain: Math.min(1, near * 1.4) });
  }
  // one note per level we fly past: the melody of every night so far
  if (N >= 3) {
    const step = 1 / 480;
    let prev = depthAt(0);
    let lastNote = -1;
    for (let x = step; x <= marks.recall + 0.2; x += step) {
      const d = depthAt(x);
      const k = Math.floor(d);
      if (k > Math.floor(prev) && k >= 2 && k <= N - 1) {
        if (x - lastNote > 0.045) {
          events.push({ type: 'note', t: x, midi: L(k).note, gain: 0.8 });
          lastNote = x;
        }
      }
      prev = d;
    }
  }
  events.sort((a, b) => a.t - b.t);

  return {
    N,
    fps: FPS,
    duration,
    frames: Math.round(duration * FPS),
    segs,
    cues,
    events,
    marks,
    depthAt,
    speedAt,
  };
}
