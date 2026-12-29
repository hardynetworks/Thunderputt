import { FLY, OFFICIAL, Planner, advance, canPutt, createGame, field, holeOf, nextHole, rng, settle, strike, teeOff, type BotLevel, type GameState, type Rules } from '../src/index.js';

export const people = (n = 4) => ['Ana', 'Ben', 'Cy', 'Dee', 'Eli', 'Fay'].slice(0, n).map((name, i) => ({ id: `p${i}`, name, bot: false, level: 1 as BotLevel }));
export const game = (rules: Partial<Rules> = {}, n = 4, seed = 5) => createGame({ rules: { ...OFFICIAL, course: 'mill', ...rules }, ladder: null, players: people(n), seed });

/** Move the game along without waiting for real time. Returns false when it needs a putt. */
export function step(s: GameState): boolean {
  const roll = s.balls.findIndex(b => b.roll);
  if (s.phase.k === 'fly') { s.now = FLY; teeOff(s); return true; }
  if (s.phase.k === 'after') { s.now = Math.max(s.now, s.phase.until); advance(s); return true; }
  if (s.phase.k === 'hole') { nextHole(s); return true; }
  if (s.phase.k === 'roll') { settle(s, roll); return true; }
  return false;
}
export function play(s: GameState, level: BotLevel = 1, seed = 9, max = 4000) {
  const r = rng(seed);
  for (let n = 0; s.phase.k !== 'over' && n < max; n++) {
    if (step(s)) continue;
    const up = field(s).filter(i => canPutt(s, i));
    if (up.length) for (const i of up) { const p = new Planner(holeOf(s), s.balls[i].ball, Math.max(s.now, s.balls[i].ready), level, r); while (!p.think(1000)); const { a, p: pull } = p.shot(); strike(s, i, a, pull, p.at); }
    else s.balls.map((b, i) => ({ b, i })).filter(x => x.b.roll).sort((x, y) => x.b.roll!.putt.t1 - y.b.roll!.putt.t1).forEach(x => settle(s, x.i));
  }
  return s;
}
