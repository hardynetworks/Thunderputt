import type { FinalSeat, LogLine } from './kit.js';
import type { CourseId } from './courses.js';
import { canPutt, stillIn, total, versusPar, type GameState, type Moment, type Phase, type Playoff, type SeatTally } from './game.js';
import type { LadderId, Rules } from './modes.js';

export interface SeatView { id: string; name: string; bot: boolean; level: number }
export interface BallView { x: number; y: number; z: number; n: number; done: boolean; teed: boolean; rolling: boolean; ready: number }
export interface GameView {
  rules: Rules; ladder: LadderId | null; players: SeatView[];
  /** Your seat, or null when watching. */
  you: { seat: number; canPutt: boolean } | null;
  course: CourseId; list: number[]; at: number; no: number; scores: number[][]; totals: number[]; par: number[];
  balls: BallView[]; order: number[]; cur: number; phase: Phase; now: number;
  /** Sudden death, and who is left in it once a hole is over. */
  po: Playoff | null; left: number[] | null;
  turns: number; putts: number; last: Moment | null; tally: SeatTally[]; log: LogLine[]; final: FinalSeat[] | null;
}

/** Everyone sees every ball. How a rolling putt ends stays on the server until it has played out. */
export function viewFor(s: GameState, seat: number | null): GameView {
  return {
    rules: s.rules, ladder: s.ladder, players: s.players.map(p => ({ id: p.id, name: p.name, bot: p.bot, level: p.level })),
    you: seat === null ? null : { seat, canPutt: canPutt(s, seat) },
    course: s.course, list: s.list, at: s.at, no: s.no, scores: s.scores, totals: s.players.map((_, i) => total(s, i)), par: s.players.map((_, i) => versusPar(s, i)),
    balls: s.balls.map(b => ({ x: b.ball.x, y: b.ball.y, z: b.ball.z, n: b.n, done: b.done, teed: b.teed, rolling: !!b.roll, ready: b.ready })),
    order: s.order, cur: s.cur, phase: s.phase, now: s.now, po: s.po, left: s.phase.k === 'hole' ? stillIn(s) : null,
    turns: s.turns, putts: s.putts, last: s.last, tally: s.tally, log: s.log.slice(-40), final: s.final,
  };
}
