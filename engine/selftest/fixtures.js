// TEST FIXTURES, not part of the world.
// Five throwaway levels (the real spark plus four plain ones) with awkward
// placements: off-centre, rotated, both shell shapes. `npm run selftest` flies
// through them to prove the zoom engine, thumbnails, captions and sound still
// work for a many-level night, whatever the real levels happen to look like.

import spark from '../../levels/001-spark.js';
import { TAU } from '../math.js';
import { PAINT, SHELL, shellPath } from '../world.js';
import { glow, moth } from '../kit.js';

function fixture(n, name, hue, shell, inner, childShell, note) {
  return {
    n,
    slug: 'fixture-' + n,
    name,
    date: '2000-01-0' + n,
    note,
    shell,
    inner,
    moth: 'top left',
    reveal: ["IT'S INSIDE", name],
    draw(ctx, t) {
      const g = ctx.createLinearGradient(0, -PAINT, 0, PAINT);
      g.addColorStop(0, `hsl(${hue} 55% 16%)`);
      g.addColorStop(1, `hsl(${hue + 30} 60% 7%)`);
      ctx.fillStyle = g;
      ctx.fillRect(-PAINT, -PAINT, PAINT * 2, PAINT * 2);
      // grid, so scale and rotation are obvious
      ctx.strokeStyle = `hsla(${hue} 70% 70% / 0.16)`;
      ctx.lineWidth = 0.004;
      for (let i = -12; i <= 12; i++) {
        ctx.beginPath();
        ctx.moveTo(i * 0.1, -PAINT);
        ctx.lineTo(i * 0.1, PAINT);
        ctx.moveTo(-PAINT, i * 0.1);
        ctx.lineTo(PAINT, i * 0.1);
        ctx.stroke();
      }
      // drifting dots
      for (let i = 0; i < 40; i++) {
        const a = i * 2.399 + t * 0.2;
        const r = 0.15 + ((i * 0.071) % 1) * 1.0;
        ctx.fillStyle = `hsla(${hue + 40} 90% 75% / 0.7)`;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * r, Math.sin(a) * r, 0.008, 0, TAU);
        ctx.fill();
      }
      ctx.fillStyle = `hsla(${hue} 80% 85% / 0.9)`;
      ctx.font = 'bold 0.22px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('F' + n, 0, 0.72);
      glow(ctx, inner.x, inner.y, inner.s * 3.2, '#ffffff', 0.25);
      moth(ctx, -0.4, -0.8, 0.06, 0.4, t);
    },
    drawOver(ctx) {
      // a visible frame around the nested level
      ctx.save();
      ctx.translate(inner.x, inner.y);
      ctx.rotate(inner.rot || 0);
      ctx.scale(inner.s, inner.s);
      shellPath(ctx, childShell);
      ctx.lineWidth = 0.06;
      ctx.strokeStyle = `hsla(${hue + 60} 90% 80% / 0.95)`;
      ctx.stroke();
      ctx.restore();
    },
  };
}

const C = { type: 'circle' };
const R = { type: 'rect' };

export const levels = [
  spark,
  fixture(2, 'A BLUE TEST', 215, R, { x: 0.12, y: -0.22, s: 0.085, rot: 0 }, C, 76),
  fixture(3, 'A GREEN TEST', 140, C, { x: -0.18, y: 0.3, s: 0.11, rot: 0.35 }, R, 78),
  fixture(4, 'A VIOLET TEST', 280, R, { x: 0.2, y: 0.1, s: 0.07, rot: -0.25 }, C, 81),
  fixture(5, 'A RED TEST', 8, C, { x: -0.05, y: -0.35, s: 0.12, rot: 0.6 }, R, 83),
];

void SHELL;
