import { OK, fail, newSeed, pick, rng, type FinalSeat, type LogLine, type PlayerInfo, type Result } from './kit.js';
import { COURSE_IDS, courseOf, holeFor, type CourseId } from './courses.js';
import { TP, type Ball, type Hole } from './engine.js';
import { MOST, holeList, type LadderId, type Rules } from './modes.js';

/** Seconds. The flyover, the putter's swing, and how long the scores stay up. */
export const FLY = 3.6, SWING = 0.13, HOLE_SHOWN = 14;
/** Pictures of a rolling ball per second of play. */
export const TRACK_HZ = 60;
const STEP = 1 / 300, EVERY = 300 / TRACK_HZ;

export type SoundKind = 'wall' | 'land' | 'bump' | 'boost' | 'suck' | 'pop' | 'cup' | 'out';
/**
 * A putt, played out in full. Screens draw it from the track, so no two of them can disagree about where the ball went.
 * track: x, y, z in millimetres, TRACK_HZ times a second. ev: [seconds after the hit, what happened, how hard or which part].
 */
export interface Putt { id: number; hole: string; seat: number; a: number; p: number; t0: number; t1: number; track: number[]; ev: [number, SoundKind, number][] }

export interface BallState {
  ball: Ball;
  /** Strokes on this hole, penalties included. */
  n: number;
  done: boolean;
  teed: boolean;
  /** The putt now rolling and how it ends. The end stays on the server until it has played out. */
  roll: { putt: Putt; end: Ball } | null;
  /** When this ball may be hit again. */
  ready: number;
}
export type Phase =
  /** The camera flies over the hole. */
  | { k: 'fly' }
  /** One player at a time. */
  | { k: 'aim' } | { k: 'roll' }
  /** The putt has counted. Next player in a moment. */
  | { k: 'after'; until: number }
  /** Everyone at once. */
  | { k: 'open' }
  /** The scores for this hole. */
  | { k: 'hole'; until: number }
  | { k: 'over'; reason: string };

export interface Moment { id: number; seat: number; kind: 'ace' | 'good' | 'in' | 'out' | 'up'; title: string; text: string }
export interface SeatTally { putts: number; aces: number; birdies: number; penalties: number; pickedUp: number; holes: number }
/** Sudden death. at: how many extra holes have been played. */
export interface Playoff { seats: number[]; at: number; scores: number[] }

export interface GameState {
  seed: number; rules: Rules; ladder: LadderId | null; players: PlayerInfo[];
  course: CourseId;
  /** The holes to play, and how far along we are. */
  list: number[]; at: number;
  /** Which hole this is, counted from 0. */
  no: number;
  /** scores[seat][i] is for hole list[i]. 0 is not played yet. */
  scores: number[][];
  balls: BallState[];
  order: number[]; cur: number;
  phase: Phase;
  /** Seconds since this hole began. Windmills turn by this clock. */
  now: number;
  po: Playoff | null;
  /** Counts everything that happens, so screens can tell a new turn from a repeat. */
  turns: number; putts: number;
  last: Moment | null;
  tally: SeatTally[]; log: LogLine[];
  final: FinalSeat[] | null; startedAt: number; endedAt: number | null;
}
export type Action =
  /** a: angle, p: how far back (0 to 1), t: this screen's clock when the putter meets the ball. */
  | { t: 'putt'; a: number; p: number; at?: number }
  | { t: 'wall' };

export const holeOf = (s: Pick<GameState, 'course' | 'no'>): Hole => holeFor(s.course, s.no);
export const parOf = (s: Pick<GameState, 'course' | 'no'>, no = s.no) => courseOf(s.course).holes[no].par;
/** Who is playing this hole: everyone, or only those still in sudden death. */
export const field = (s: GameState) => s.po?.seats ?? s.players.map((_, i) => i);
export const total = (s: Pick<GameState, 'scores'>, seat: number) => s.scores[seat].reduce((a, v) => a + v, 0);
export const versusPar = (s: Pick<GameState, 'scores' | 'list' | 'course'>, seat: number) => s.scores[seat].reduce((a, v, i) => a + (v ? v - courseOf(s.course).holes[s.list[i]].par : 0), 0);

export function createGame(o: { rules: Rules; ladder: LadderId | null; players: PlayerInfo[]; seed?: number; now?: number; /** Only these holes, for practice. */ list?: number[] }): GameState {
  const seed = o.seed ?? newSeed(), list = o.list ?? holeList(o.rules.holes), n = o.players.length;
  if (!n) throw new Error('Nobody is playing');
  const s: GameState = {
    seed, rules: { ...o.rules }, ladder: o.ladder, players: o.players, course: o.rules.course === 'any' ? pick(COURSE_IDS, rng(seed)) : o.rules.course,
    list, at: 0, no: list[0], scores: o.players.map(() => list.map(() => 0)), balls: [], order: [], cur: 0, phase: { k: 'fly' }, now: 0, po: null, turns: 0, putts: 0, last: null,
    tally: o.players.map(() => ({ putts: 0, aces: 0, birdies: 0, penalties: 0, pickedUp: 0, holes: 0 })), log: [], final: null, startedAt: o.now ?? Date.now(), endedAt: null,
  };
  // Nobody has the honour on the first hole, so draw for it.
  s.order = field(s);
  const r = rng(seed + 1);
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [s.order[i], s.order[j]] = [s.order[j], s.order[i]]; }
  loadHole(s);
  return s;
}

const say = (s: GameState, seat: number, text: string) => { s.log.push({ at: s.log.length + 1, seat, text }); if (s.log.length > 200) s.log.shift(); };

function loadHole(s: GameState) {
  s.no = s.po ? s.po.at % 18 : s.list[s.at];
  const h = holeOf(s);
  s.balls = s.players.map(() => ({ ball: TP.newBall(h), n: 0, done: false, teed: false, roll: null, ready: 0 }));
  if (s.po) s.po.scores = s.players.map(() => 0);
  s.order = s.order.filter(i => field(s).includes(i));
  s.cur = s.order[0]; s.phase = { k: 'fly' }; s.now = 0; s.last = null; s.turns++;
}

/** The flyover is over. */
export function teeOff(s: GameState) { if (s.phase.k === 'fly') next(s); }

function next(s: GameState) {
  const live = s.order.filter(i => !s.balls[i].done);
  if (!live.length) return endHole(s);
  s.turns++;
  if (s.rules.order === 'all') { s.phase = { k: 'open' }; return; }
  const h = holeOf(s), tee = live.filter(i => !s.balls[i].teed), left = (i: number) => TP.left(h, s.balls[i].ball);
  if (s.rules.order === 'finish') s.cur = s.balls[s.cur].done || !live.includes(s.cur) ? live[0] : s.cur;
  else s.cur = tee.length ? tee[0] : live.reduce((a, b) => (left(b) > left(a) ? b : a));
  s.phase = { k: 'aim' };
}

/* ---------------------------------------------------------------- putting */

export function canPutt(s: GameState, seat: number) {
  const b = s.balls[seat];
  if (!b || b.done || b.roll) return false;
  return s.phase.k === 'open' ? field(s).includes(seat) : s.phase.k === 'aim' && s.cur === seat;
}

/** Roll the whole putt now. settle() counts it once every screen has shown it. */
export function strike(s: GameState, seat: number, a: number, p: number, t: number): Putt {
  const h = holeOf(s), b = s.balls[seat], ball = TP.copy(b.ball), t0 = Math.max(t, b.ready), track: number[] = [], ev: Putt['ev'] = [];
  const mm = () => track.push(Math.round(ball.x * 1000), Math.round(ball.y * 1000), Math.round(ball.z * 1000));
  let i = 0, boosted = -1;
  const at = () => Math.round((i / 300) * 1000) / 1000, note = (k: SoundKind, v = 0) => { if (ev.length < 300) ev.push([at(), k, Math.round(v * 100) / 100]); };
  TP.putt(ball, a, p); mm();
  const on = {
    wall: (v: number) => note('wall', v), land: (v: number) => note('land', v), bump: (f: number) => note('bump', f), suck: () => note('suck'), pop: () => note('pop'), cup: () => note('cup'), out: (w: string) => note('out', w === 'water' ? 1 : 0),
    boost: () => { if (at() - boosted > 0.5) { boosted = at(); note('boost'); } },
  };
  while (ball.st === 'roll' && i < 300 * 25) { TP.step(h, ball, t0 + i * STEP, STEP, on); if (++i % EVERY === 0) mm(); }
  if (i % EVERY) mm();
  const putt: Putt = { id: ++s.putts, hole: `${s.course}${s.no}`, seat, a, p, t0, t1: t0 + i / 300, track, ev };
  b.n++; b.teed = true; b.roll = { putt, end: ball };
  s.tally[seat].putts++;
  if (s.phase.k === 'aim') s.phase = { k: 'roll' };
  return putt;
}

const NAMES: Record<number, string> = { [-1]: 'Birdie!', 0: 'Par', 1: 'Bogey', 2: 'Double bogey' };

/** Count a putt that has finished rolling. */
export function settle(s: GameState, seat: number) {
  const b = s.balls[seat], h = holeOf(s), par = parOf(s), who = s.players[seat].name, t = s.tally[seat];
  if (!b?.roll) return;
  const { end, putt } = b.roll;
  s.now = Math.max(s.now, putt.t1);
  b.roll = null; b.ball = end;
  let wait = 0.8, m: Omit<Moment, 'id' | 'seat'> | null = null;
  const score = (v: number) => { b.done = true; if (s.po) s.po.scores[seat] = v; else { s.scores[seat][s.at] = v; t.holes++; } };
  if (end.st === 'in') {
    const d = b.n - par, ace = b.n === 1;
    score(b.n);
    if (!s.po) { if (ace) t.aces++; if (d < 0) t.birdies++; }
    m = { kind: ace ? 'ace' : d < 0 ? 'good' : 'in', title: ace ? 'Hole in one!' : d < -1 ? 'Eagle!' : NAMES[d] ?? `+${d}`, text: who };
    wait = ace ? 2.8 : d < 0 ? 1.8 : 1.3;
    say(s, seat, ace ? `${who} got a hole in one!` : `${who} is in with ${b.n}.`);
  } else if (end.st === 'out') {
    b.n += s.rules.pen; t.penalties++;
    m = { kind: 'out', title: s.course === 'magma' ? 'In the lava' : end.why === 'water' || s.course === 'cove' ? 'Splash!' : 'Off the course', text: `${who}. ${s.rules.pen ? 'One penalty stroke.' : 'No penalty.'}` };
    wait = 1.5;
    TP.drop(h, b.ball);
    say(s, seat, `${who}: ${m.title.replace(/!$/, '').toLowerCase()}.`);
  }
  if (!b.done && b.n >= MOST - 1) {
    score(MOST); t.pickedUp++;
    m = { kind: 'up', title: 'Picked up', text: `${who} takes a ${MOST}` };
    wait = 1.8;
    say(s, seat, `${who} picks up and takes a ${MOST}.`);
  }
  if (m) s.last = { id: s.putts * 10 + seat, seat, ...m };
  b.ready = s.now + (end.st === 'out' ? 1.4 : 0.5);
  if (s.phase.k === 'roll') s.phase = { k: 'after', until: s.now + wait };
  else if (s.phase.k === 'open' && field(s).every(i => s.balls[i].done)) s.phase = { k: 'after', until: s.now + wait };
}

/** Move on from a counted putt. */
export function advance(s: GameState) { if (s.phase.k === 'after') next(s); }

function endHole(s: GameState) {
  s.turns++;
  const got = (i: number) => (s.po ? s.po.scores[i] : s.scores[i][s.at]);
  // The best score on a hole tees off first on the next one. Ties keep the order they had.
  s.order = [...s.order].sort((a, b) => got(a) - got(b));
  s.phase = { k: 'hole', until: s.now + HOLE_SHOWN };
}

/** Who is still in when this hole's scores are up: in sudden death the lowest score stays, otherwise everyone tied for first after the last hole. */
export function stillIn(s: GameState): number[] | null {
  if (s.po) { const low = Math.min(...s.po.seats.map(i => s.po!.scores[i])); return s.po.seats.filter(i => s.po!.scores[i] === low); }
  if (s.at < s.list.length - 1) return null;
  const all = s.players.map((_, i) => total(s, i)), low = Math.min(...all);
  return all.flatMap((v, i) => (v === low ? [i] : []));
}

export function nextHole(s: GameState, now = Date.now()) {
  if (s.phase.k !== 'hole') return;
  const left = stillIn(s);
  if (!left) { s.at++; return loadHole(s); }
  // Two full rounds of sudden death would be a record. After that they share the win.
  if (left.length === 1 || (s.po && s.po.at >= 35)) return finish(s, left, now);
  s.po = { seats: left, at: s.po ? s.po.at + 1 : 0, scores: [] };
  if (!s.po.at) say(s, -1, `${left.map(i => s.players[i].name).join(' and ')} are tied. Sudden death from hole 1.`);
  loadHole(s);
}

function finish(s: GameState, winners: number[], now: number) {
  const t = s.players.map((_, i) => total(s, i));
  s.final = t.map((v, seat) => ({ seat, total: v, place: winners.includes(seat) ? 1 : 1 + t.filter((o, i) => i !== seat && (o < v || winners.includes(i))).length }));
  const name = winners.map(i => s.players[i].name).join(' and '), p = versusPar(s, winners[0]);
  s.phase = { k: 'over', reason: `${name} won with ${t[winners[0]]} strokes, ${p === 0 ? 'level par' : `${Math.abs(p)} ${p < 0 ? 'under' : 'over'} par`}${s.po ? ', in sudden death' : ''}.` };
  s.endedAt = now; s.turns++;
  say(s, winners[0], s.phase.reason);
}

/* ---------------------------------------------------------------- what players send */

/** A player's clock runs a little behind the server's. Take their word for the moment they hit it, within reason. */
export const hitAt = (s: GameState, at: unknown) => { const n = Number(at); return at !== undefined && Number.isFinite(n) ? Math.min(s.now + 0.4, Math.max(s.now - 1.5, n)) : s.now; };

export function apply(s: GameState, seat: number, a: Action): Result & { putt?: Putt } {
  if (!a || typeof a !== 'object') return fail('That move makes no sense');
  if (!canPutt(s, seat)) return fail(s.balls[seat]?.roll ? 'Your ball is still rolling' : 'It is not your putt');
  if (a.t === 'wall') {
    const b = s.balls[seat];
    if (!b.teed || !TP.relief(holeOf(s), b.ball)) return fail('Your ball is not against a wall');
    return OK;
  }
  if (a.t === 'putt') {
    if (!Number.isFinite(a.a) || !(Number(a.p) > 0)) return fail('Pull back first');
    return { ok: true, putt: strike(s, seat, a.a, Math.min(1, Math.max(0.02, Number(a.p))), hitAt(s, a.at)) };
  }
  return fail('Unknown move');
}

/** Stats sent with the result. The keys match the launcher's manifest. Best rounds are only sent for a full 18 holes. */
export function seatStats(s: GameState, seat: number): Record<string, number> {
  const t = s.tally[seat], full = s.list.length === 18;
  return {
    strokes: total(s, seat), holes: t.holes, aces: t.aces, birdies: t.birdies, penalties: t.penalties, perHole: Math.round((total(s, seat) / s.list.length) * 100) / 100,
    ...(full ? { bestRound: versusPar(s, seat), [`best_${s.course}`]: total(s, seat) } : {}),
  };
}
