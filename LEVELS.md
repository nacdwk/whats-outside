# How to build a level

One level is one file: `levels/NNN-slug.js`. It is added once, on its night, and never edited again. `node render/check.mjs` enforces everything on this page.

## Coordinates

- Units: **full view** is `x` from -0.5625 to 0.5625 and `y` from -1 to 1. That is a 9:16 portrait frame. `y` points down. The centre is `(0, 0)`.
- **Paint everything**: `draw` must cover the whole square from -1.25 to 1.25 on both axes with opaque colour. Start with `paintAll(ctx, colour)` or a full-size gradient.
- The level's outer boundary is its **shell**:
  - `{ type: 'circle' }`: radius 1.2. Use when tomorrow's level will hold this one without a hard frame (inside a jar, a droplet, an eye, a bubble).
  - `{ type: 'rect' }`: a rounded portrait rectangle, 1.2 wide by 2.13 tall. Use when tomorrow's level will frame this one (a painting, a screen, a window, a card, a page).
  - You are choosing tonight what shape tomorrow has to work with. Decide tomorrow's idea first.

## What a level file exports

```js
import { TAU, lerp, ease, rng, noise1 } from '../engine/math.js';
import { rgba, mix, paintAll, glow, disc, edgeShade, portalBlend, moth } from '../engine/kit.js';
import { PAINT, SHELL } from '../engine/world.js';

const INNER = { x: 0.0, y: 0.15, s: 0.08, rot: 0 }; // where last night's level sits in this one
const CHILD = { type: 'circle' };                    // last night's shell (copy it from that file)

export default {
  n: 2,                          // night number, matches the file name
  slug: 'firefly',               // file is levels/002-firefly.js
  name: 'A FIREFLY',             // UPPER CASE, at most 22 characters. Used in captions.
  date: '2026-12-11',            // the night it was built (see NIGHTLY.md for the date rule)
  note: 76,                      // tonight's melody note: D major pentatonic (D E F# A B), MIDI 62 to 88
  shell: { type: 'circle' },
  inner: INNER,
  moth: 'on the grass blade, lower right',   // where the moth hides (plain words)
  reveal: ['THE SPARK IS', 'A FIREFLY'],     // the answer caption: two UPPER CASE lines, 24 characters max each. Line 2 shows in gold.
  // ask: ['AND OUTSIDE THAT?'],             // optional closing question (default shown)
  // rim: '255,200,87',                      // optional edge-glow colour as "r,g,b"
  // yt: { title: '...', line: '...', pinned: '...' }  // optional YouTube wording

  draw(ctx, t, env) {
    // The scene. Everything that sits BEHIND last night's level.
  },

  drawOver(ctx, t, env) {
    // Runs after last night's level has been drawn inside this one.
    // Required from level 2 on. This is where the join is hidden or framed:
    //   portalBlend(ctx, INNER, CHILD, '#0a0f14');   // soft, frameless join
    // or draw the frame, the glass, the reflection, the eyelid, the bezel.
    // Anything that should pass in FRONT of last night's level goes here too.
  },
};
```

- `t` is seconds since the video (or the page) started. Motion must be a pure function of `t`.
- `env.ppu` is how many screen pixels one unit currently covers. Use it to skip fine detail when the level is small (`if (env.ppu > 500) { ... }`).
- `env.cache` is true when the engine is drawing the small still thumbnail it uses for far-away levels.

## Placing last night's level (`inner`)

- `x, y`: where its centre goes. `s`: its scale, between 0.025 and 0.25. A circle shell then has radius `1.2 * s`; a rect shell is `1.2 * s` wide and `2.13 * s` tall. `rot`: radians, keep it under about 0.6.
- It must sit fully inside the full view with a margin, and well clear of the caption area (the top quarter of the frame). Somewhere between `y = -0.35` and `y = 0.55` works best.
- Draw your subject so last night's level is a natural part of it at exactly that spot. The nested level *is* the firefly's light, the picture on the card, the reflection in the eye. Do not redraw last night's subject yourself.

## Rules

1. **Deterministic.** No `Math.random`, `Date`, `performance.now`, timers, DOM or network. Use `rng(seed)` and `noise1(x, seed)` from `engine/math.js`. Build random data once at module level, not inside `draw`.
2. **Leave the canvas as you found it.** Balance every `save` with a `restore`. The engine wraps your calls, but nested helpers must behave.
3. **Fast.** Under 60 ms per frame at 1080x1920 (the check measures it). Prefer `glow()` (a gradient) over `ctx.filter` or `shadowBlur`, which are slow. Avoid thousands of tiny paths per frame.
4. **Quiet edges.** Fade the outer part of the level to a dark, plain colour (`edgeShade`). Tomorrow's level has to wrap around it, and a busy edge cannot be hidden.
5. **Intro motion ends by t = 3.** Thumbnails are taken at t = 60, so the level must look complete and typical then.
6. **The moth.** Exactly one, drawn with `moth()` from the kit so it is always the same moth. Hidden but findable: 2 to 5 percent of the frame height, never under the captions, never inside last night's level.
7. **Old levels never change.** Do not edit earlier level files. In `engine/kit.js` only add functions; never change what an existing one draws. The check compares every old level with its saved picture and fails if one moved.

## Commands

```bash
node render/still.mjs --level N --half     # the standard set of stills for level N, into out/stills/
node render/still.mjs --times 0.5,6,14 --half   # frames of tonight's video with captions
node render/check.mjs                      # the gate
node render/check.mjs --bless N            # re-save tonight's reference picture after late art changes
node render/selftest.mjs                   # after touching engine/ or render/
node render/render.mjs                     # the video
```

`--level N` gives seven pictures: full view at three moments, three steps of the zoom from last night's level into this one, and the view from outside. Open them and actually look.
