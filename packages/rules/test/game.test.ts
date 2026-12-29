import { describe, expect, it } from 'vitest';
import { COURSES, FLY, MOST, TP, apply, holeFor, holeOf, ladderFor, nextHole, sanitizeTable, settle, strike, teeOff, total, viewFor, OFFICIAL } from '../src/index.js';
import { game, play, step } from './helpers.js';

const start = (...a: Parameters<typeof game>) => { const s = game(...a); s.now = FLY; teeOff(s); return s; };
/** Pretend the ball in play ended like this. */
const fake = (s: ReturnType<typeof game>, i: number, end: object) => { strike(s, i, 0, 0.1, s.now); Object.assign(s.balls[i].roll!.end, end); settle(s, i); };

describe('the maps', () => {
  it('has nine maps of eighteen holes, each with a tee, a cup and a fair par', () => {
    expect(COURSES.map(c => c.holes.length)).toEqual(Array(9).fill(18));
    for (const c of COURSES) c.holes.forEach((h, i) => { const b = holeFor(c.id, i); expect(b.len, `${c.id} ${i + 1}`).toBeGreaterThan(4); expect(h.par).toBeGreaterThan(1); expect(h.par).toBeLessThan(5); expect(TP.left(b, TP.newBall(b))).toBeGreaterThan(1.5); });
  });
  it('hammers stop a ball with or without anyone listening', () => {
    const h = holeFor('cove', 17), ball = TP.newBall(h);
    const quiet = TP.run(h, ball, 1, h.tee.a, 0.6), b = TP.copy(ball); let t = 1;
    TP.putt(b, h.tee.a, 0.6); while (b.st === 'roll') { TP.step(h, b, t, 1 / 300, { wall() {} }); t += 1 / 300; }
    if (b.st === 'out') TP.drop(h, b);
    expect([quiet.x, quiet.z]).toEqual([b.x, b.z]);
  });
});

describe('taking turns', () => {
  it('everyone tees off in order, then the ball farthest from the cup is up', () => {
    const s = start(), first = [...s.order];
    for (const [k, i] of first.entries()) {
      expect(s.phase.k === 'aim' && s.cur).toBe(i);
      expect(apply(s, first[(k + 1) % 4], { t: 'putt', a: 0, p: 0.5 }).ok).toBe(false);
      expect(apply(s, i, { t: 'putt', a: holeOf(s).tee.a, p: 0.15 + k * 0.08, at: s.now }).ok).toBe(true);
      step(s); step(s);
    }
    const left = s.balls.map((b, i) => (b.done ? -1 : TP.left(holeOf(s), b.ball)));
    expect(left[s.cur]).toBe(Math.max(...left));
  });
  it('finish your hole keeps the same player up', () => {
    const s = start({ order: 'finish' }), i = s.cur;
    strike(s, i, holeOf(s).tee.a + Math.PI, 0.1, s.now); step(s); step(s);
    expect(s.cur).toBe(i);
  });
  it('the best score tees off first on the next hole', () => {
    const s = start();
    s.balls.forEach((b, i) => { b.done = true; s.scores[i][0] = 5 - i; });
    s.balls[s.cur].done = false; fake(s, s.cur, { st: 'in' }); s.scores = s.scores.map((r, i) => [5 - i, ...r.slice(1)]);
    step(s); expect(s.phase.k).toBe('hole');
    nextHole(s); expect(s.order).toEqual([3, 2, 1, 0]); expect(s.no).toBe(1);
  });
});

describe('scoring', () => {
  it('a hole in one, a penalty and picking up after six', () => {
    const s = start({}, 3), [a, b, c] = s.order;
    fake(s, a, { st: 'in' }); expect([s.last?.kind, s.scores[a][0], s.tally[a].aces, s.tally[a].birdies]).toEqual(['ace', 1, 1, 1]); step(s);
    fake(s, b, { st: 'out', why: 'water' }); expect([s.balls[b].n, s.balls[b].ball.st, s.last?.title]).toEqual([2, 'rest', 'Splash!']); step(s);
    s.balls[c].n = 5; fake(s, c, { st: 'rest' }); expect([s.balls[c].done, s.scores[c][0], s.last?.kind]).toEqual([true, MOST, 'up']);
  });
  it('water costs nothing when the host turns the penalty off', () => { const s = start({ pen: 0 }), i = s.cur; fake(s, i, { st: 'out', why: 'out' }); expect(s.balls[i].n).toBe(1); });
  it('a ball that drops on the sixth stroke still counts as six', () => { const s = start(), i = s.cur; s.balls[i].n = 5; fake(s, i, { st: 'in' }); expect(s.scores[i][0]).toBe(6); });
  it('a tie for first goes to sudden death from hole 1, and the lowest score there wins', () => {
    const s = start({ holes: 3 }, 3);
    s.at = 2; s.no = 17; s.scores = [[2, 2, 2], [2, 2, 2], [3, 3, 3]]; s.balls.forEach(b => { b.done = true; });
    s.phase = { k: 'hole', until: 0 }; nextHole(s);
    expect([s.po?.seats, s.no, s.phase.k]).toEqual([[0, 1], 0, 'fly']);
    s.now = FLY; teeOff(s); const lead = s.cur;
    expect(viewFor(s, 2).you?.canPutt).toBe(false);
    fake(s, lead, { st: 'in' }); step(s); s.balls[s.cur].n = 2; fake(s, s.cur, { st: 'in' }); step(s); nextHole(s);
    expect(s.phase.k).toBe('over');
    expect(s.final!.find(f => f.seat === lead)!.place).toBe(1); expect(s.final!.find(f => f.seat === 1 - lead)!.place).toBe(2); expect(s.final![2].place).toBe(3);
    expect(total(s, 0)).toBe(6);
  });
});

describe('everyone at once', () => {
  it('all four can putt straight away, but not twice', () => {
    const s = start({ order: 'all' });
    for (let i = 0; i < 4; i++) expect(apply(s, i, { t: 'putt', a: holeOf(s).tee.a, p: 0.3 }).ok).toBe(true);
    expect(apply(s, 0, { t: 'putt', a: 0, p: 0.3 }).ok).toBe(false);
  });
});

describe('what screens learn', () => {
  it('a rolling putt never gives away how it ends in the view', () => { const s = start(), i = s.cur; strike(s, i, holeOf(s).tee.a, 0.5, s.now); const v = viewFor(s, 0); expect(JSON.stringify(v)).not.toMatch(/"(end|roll|track)":/); expect(v.balls[i].rolling).toBe(true); expect(v.balls[i].x).toBe(s.balls[i].ball.x); });
  it('the track starts at the ball, ends where it stops, and is in step with the clock', () => {
    const s = start(), b = s.balls[s.cur], p = strike(s, s.cur, holeOf(s).tee.a, 0.5, s.now), e = b.roll!.end;
    expect(p.track.slice(0, 3)).toEqual([b.ball.x, b.ball.y, b.ball.z].map(v => Math.round(v * 1000)));
    expect(p.track.slice(-3)).toEqual([e.x, e.y, e.z].map(v => Math.round(v * 1000)));
    expect(Math.abs(p.track.length / 3 - 1 - (p.t1 - p.t0) * 60)).toBeLessThan(1.01);
  });
  it('a late or silly clock from a player is pulled back to the server\'s', () => { const s = start(); s.now = 10; const r = apply(s, s.cur, { t: 'putt', a: 0, p: 0.3, at: 999 }); expect(r.putt!.t0).toBeLessThan(10.5); });
});

describe('table rules', () => {
  it('only full rounds that take turns can be ranked', () => {
    expect(ladderFor(OFFICIAL)).toBe('tour');
    for (const r of [{ order: 'all' }, { holes: 3 }, { pen: 0 }] as const) { expect(ladderFor({ ...OFFICIAL, ...r })).toBeNull(); expect(sanitizeTable({ ...OFFICIAL, ...r, ranked: true }).ranked).toBe(false); }
    expect(sanitizeTable({ course: 'nope', holes: 7, players: 99, order: 'x' })).toMatchObject({ course: 'any', holes: 9, players: 6, order: 'far' });
  });
});

it('playing a hole leaves the shared 3D hole as it was built, so it can be drawn again', () => {
  const s = game({ holes: 3 }, 2), h = holeOf(s), before = h.S.map(q => [...q.u]);
  play(s);
  TP.relief(h, TP.newBall(h));
  expect(h.S.map(q => [...q.u])).toEqual(before);
});
