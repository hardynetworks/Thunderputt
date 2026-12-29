import { TP, type Ball, type Hole } from './engine.js';
import type { BotLevel } from './kit.js';

/** How many shots a computer player tries in its head, and how unsteady its hands are. */
const SKILL: Record<BotLevel, [tries: number, wobble: number]> = { 0: [16, 3.6], 1: [32, 2.1], 2: [70, 1], 3: [90, 0.45] };

/**
 * A computer player lining up. It tries shots in the real physics a few at a time, so a busy table never holds up the
 * server, and then plays the best one a little imperfectly.
 */
export class Planner {
  best: { cost: number; a: number; p: number } | null = null;
  done = false;
  private gen: Generator<[number, number]>;
  /** at: the moment it means to hit the ball, because windmills keep turning. */
  constructor(private hole: Hole, private ball: Ball, public at: number, private level: BotLevel, private rnd: () => number = Math.random) { this.gen = TP.tries(hole, ball, SKILL[level][0], rnd); }

  /** Think for up to this many milliseconds. True once it has made up its mind. */
  think(ms: number): boolean {
    const until = performance.now() + ms;
    while (!this.done) {
      const s = this.gen.next();
      if (s.done || this.best?.cost === -5) { this.done = true; break; }
      const [a, p] = s.value, cost = TP.cost(this.hole, TP.run(this.hole, this.ball, this.at, a, p, 1 / 240, 14));
      if (!this.best || cost < this.best.cost) this.best = { cost, a, p };
      if (performance.now() >= until) break;
    }
    return this.done;
  }
  /** The putt it plays. */
  shot(): { a: number; p: number } {
    const w = SKILL[this.level][1], g = () => (this.rnd() + this.rnd() + this.rnd() - 1.5) * 1.3, b = this.best!;
    return { a: b.a + g() * 0.016 * w, p: TP.clamp(b.p * (1 + g() * 0.05 * w), 0.03, 1) };
  }
}
