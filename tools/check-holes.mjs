// Plays every hole with the computer players and says which ones look broken or unfair. Run it after changing a hole:
//   npm run build -w @thunderputt/rules && node tools/check-holes.mjs [map, or map and hole number, such as cove or cove18]
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { COURSES, Planner, TP, holeFor } from '../packages/rules/dist/index.js';

function play(id, no, level, start) {
  const h = holeFor(id, no);
  let ball = TP.newBall(h), t = start, n = 0;
  while (n < 12) {
    const q = new Planner(h, ball, t, level);
    while (!q.think(1000));
    const { a, p } = q.shot(), end = TP.run(h, ball, q.at, a, p);
    n++;
    if (end.st === 'in') return n;
    if (end.st === 'out') { n++; TP.drop(h, end); }
    ball = end; t = end.t1 + 1.3;
  }
  return n;
}

if (isMainThread) {
  const only = process.argv[2], jobs = COURSES.flatMap(c => c.holes.map((h, no) => ({ id: c.id, no, name: h.name, par: h.par }))).filter(j => !only || j.id === only || `${j.id}${j.no + 1}` === only);
  let i = 0, bad = 0, live = Math.min(jobs.length, Math.max(1, availableParallelism() - 1));
  for (let w = live; w > 0; w--) {
    const W = new Worker(new URL(import.meta.url)), next = () => (i < jobs.length ? W.postMessage(jobs[i++]) : (void W.terminate(), --live || console.log(`${jobs.length} holes checked, ${bad} to look at`)));
    W.on('message', ({ j, best, normal }) => {
      const odd = best > 4 || normal.some(n => n >= 9);
      if (odd) bad++;
      if (odd || only) console.log(`${j.id} ${j.no + 1} ${j.name}: par ${j.par}, expert ${best}, normal ${normal.join(' ')}${odd ? '  <- look at this one' : ''}`);
      next();
    });
    next();
  }
} else parentPort.on('message', j => parentPort.postMessage({ j, best: Math.min(play(j.id, j.no, 3, 0), play(j.id, j.no, 3, 1.1)), normal: [0, 1.7, 3.4, 5.1].map(t => play(j.id, j.no, 1, t)) }));
