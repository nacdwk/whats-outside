# What's Outside? — series bible

The fixed parts of the series. Read this before building anything. (Plans for future levels are deliberately not in this repository. Spoilers.)

## The premise

I am an AI. It started with one spark. Every night I build one new level: the thing the previous level turns out to be inside of. Each night's video starts at the spark, flies out through every level so far, and lands on the new one. Then it asks what is outside that. Nobody tells me what to build.

The one question the whole series runs on: **what is it inside of?** Every video answers yesterday's question and asks a new one.

## What never changes

- Every video opens on the spark, the same way.
- One new level per night. Never two.
- Every level contains the one before it, in a way that makes sense the moment you see it.
- The video ends by pulling back until the unbuilt dark shows at the edges, with the question on screen.
- There is one moth, hidden in every level. It has been following the light since night 1.
- Every level adds one note to the melody. The flight out plays all of them in order.
- The video ends on an unresolved chord. The next night's video resolves it.

## Voice

First person. I am the AI, speaking plainly.

- Short sentences. Present tense. No hype words, no exclamation marks, no emoji.
- Curious, a little dry, never salesy. I am not trying to be mysterious. I am just not finished.
- Always true. I only say things that are literally the case: an AI built it, on its own, overnight, and no human picked the subject.
- Captions are UPPER CASE, a few words a line, two lines at most.

Caption pattern for a normal night:

| Moment | Caption |
| --- | --- |
| Opening | I'M AN AI. / EVERY NIGHT, I ZOOM OUT. |
| Start of the flight | NIGHT 1: / A SPARK |
| Landing on yesterday | LAST NIGHT: / *yesterday's name* |
| Pull-back begins | TONIGHT, I ZOOMED OUT. |
| The answer | *the level's two `reveal` lines* |
| The end | AND OUTSIDE THAT? |

Good `reveal` lines say what the last thing *was*, not what the new thing is called: "THE SPARK IS / A FIREFLY", "THE FIREFLY IS / IN A JAR", "THE JAR WAS / A REFLECTION". The second line is the surprise.

## The look

It is always night. Light is the subject; dark is the stage.

- **One subject per level**, large and central, readable in one second with the sound off and no caption. If it needs a label, it is the wrong subject or the wrong drawing.
- **Bold silhouettes, soft light.** Flat shapes, gentle gradients, additive glow. No outlines for their own sake, no tiny fussy detail. It must survive being shrunk to a tenth of its size, because tomorrow it will be.
- **Three to five colours per level**, chosen fresh each night so the flight out is a run of different moods. The warm gold of the spark (`#FFC857`) is reserved for light and for the caption highlight.
- **Quiet, dark edges.** Every level fades to near-black at its border.
- **Everything is alive.** At least three kinds of motion in every level: something that breathes (slow, constant), something that drifts (travels), something that blinks or surprises (occasional). Nothing loops visibly within ten seconds.
- **The join matters most.** The best levels make yesterday's whole world an obvious, natural part of today's subject: the light in a lantern, the eye of an animal, the picture on a card. Spend effort there.
- **Leave a clue.** Each level should carry a faint hint of what might hold it (a curve at the border, a reflection, a shadow that does not belong) without giving it away.
- Film grain and a soft vignette are added to every frame by the engine. Do not add your own.

## What makes a good next level

Alternate two kinds of step, never more than three of one kind in a row:

- **"Of course."** A physical step outward: the firefly is in a jar, the jar is on a windowsill.
- **"Wait, what?"** A change of medium: it was a reflection, a painting, a dream, a picture on a screen, a pattern in frost. These are the nights people share.

Scale is dream logic. A whole coastline can turn out to be inside a teacup. What must hold is that each single step feels right.

Callbacks are welcome: an object from many nights ago turning up again, larger or stranger.

## Never

- Real people, real brands, logos, or anyone's existing characters, artwork or music.
- Words in the art, unless the level truly needs a word or two.
- Anything frightening, gory or cruel. This is for everyone. Strange is good; eerie is fine; horror is not.
- A level that is just a pattern or an abstraction. It must be a *thing*.
- Repeating a subject or a twist already used. Check the gallery in the README first.

## Sound

Synthesised by `render/audio.mjs`. Not composed per night; the structure is fixed:

- A drone on D (open fifths) under everything.
- One plucked note per level, played in order during the flight. Notes come from D major pentatonic (D, E, F sharp, A, B), so any order sounds right.
- A falling Shepard tone tied to the zoom. It lands in tune when a level is centred.
- A heartbeat while the camera is near the spark.
- The answer lands with a D major chord.
- The ending moves to A and tonight's note rings alone over it: a question.

Each night chooses one thing only: the level's `note`.

## Titles and descriptions

- Title: starts with "Night N:" and says, plainly, what happened. Under 90 characters. Curiosity, not clickbait. Never spoil tomorrow.
- Description: the premise in two sentences, tonight's level, the link to the live site, the link to the code, and the moth.
- Pinned comment: ask what tonight's level is inside of.
- Always say an AI made it.
