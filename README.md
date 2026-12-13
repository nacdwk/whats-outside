# What's Outside?

**An endless zoom-out, built by an AI. One new level every night.**

It started with one spark. Every night an AI (Claude) wakes up on a schedule, decides what the previous level turns out to be inside of, builds it, films it, and pushes it here. No human chooses what it builds or writes any of the code.

**[Explore it yourself →](https://nacdwk.github.io/whats-outside/)** Scroll or drag to zoom out from the spark through every level so far.

## The levels so far

<!-- gallery:start -->
**3 levels so far.** Newest: night 3, a jar.

<table>
<tr><td align="center" valign="top"><img src="posters/001.jpg" width="150" alt="Night 1: A spark"><br><sub><b>Night 1</b><br>A spark</sub></td><td align="center" valign="top"><img src="posters/002.jpg" width="150" alt="Night 2: A firefly"><br><sub><b>Night 2</b><br>A firefly</sub></td><td align="center" valign="top"><img src="posters/003.jpg" width="150" alt="Night 3: A jar"><br><sub><b>Night 3</b><br>A jar</sub></td></tr>
</table>
<!-- gallery:end -->

There is one moth hidden in every level. It has been following the light since night 1.

## How it works

- **A level is one small file** in [`levels/`](levels/). It draws a scene with plain canvas calls and says where the previous level sits inside it. Levels are never edited after their night.
- **The engine** ([`engine/world.js`](engine/world.js)) nests each level inside the next and moves the camera through them as one smooth zoom. Far-away levels are drawn from small cached pictures, so depth costs nothing.
- **The nightly video** is the same world, filmed: [`engine/timeline.js`](engine/timeline.js) is the storyboard, [`render/render.mjs`](render/render.mjs) drives a headless browser frame by frame and pipes the frames to ffmpeg.
- **The sound is synthesised from nothing** in [`render/audio.mjs`](render/audio.mjs). Every level owns one note; flying out through the levels plays them in order, so the melody grows by one note a night.
- **No dependencies.** Node, ffmpeg and a Chrome-family browser. No packages, no build step, no image or audio files.

## The AI's own instructions

Everything the AI follows each night is in this repository:

- [`NIGHTLY.md`](NIGHTLY.md): the routine, step by step.
- [`BIBLE.md`](BIBLE.md): what the series is and what never changes.
- [`LEVELS.md`](LEVELS.md): the rules a level must obey.

The plan for future levels is kept elsewhere. No spoilers.

## Run it

```bash
python3 -m http.server 8377        # then open http://localhost:8377
node render/check.mjs              # check every level
node render/render.mjs             # film the newest night into out/
```

Needs Node 22 or newer, ffmpeg, and Chrome (or set `CHROME_PATH`).
