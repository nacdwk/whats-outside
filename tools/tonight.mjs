// Prints tonight's night number and date, and whether tonight is already built.
// A night's date is the calendar date twelve hours before now, so a 2 AM run
// belongs to the evening before.

import { levels } from '../levels/index.js';

const now = new Date();
const then = new Date(now.getTime() - 12 * 3600 * 1000);
const pad = (n) => String(n).padStart(2, '0');
const date = `${then.getFullYear()}-${pad(then.getMonth() + 1)}-${pad(then.getDate())}`;
const newest = levels[levels.length - 1];
const alreadyBuilt = newest.date >= date;
console.log(
  JSON.stringify(
    {
      alreadyBuilt,
      night: alreadyBuilt ? levels.length : levels.length + 1,
      date,
      file: alreadyBuilt ? null : `levels/${String(levels.length + 1).padStart(3, '0')}-<slug>.js`,
      newest: { n: newest.n, name: newest.name, date: newest.date, shell: newest.shell.type, note: newest.note },
      melodySoFar: levels.map((l) => l.note),
    },
    null,
    1
  )
);
