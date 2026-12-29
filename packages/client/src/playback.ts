import { FLY, SWING, TP, TRACK_HZ, field, holeFor, type Ball, type GameView, type Hole, type Putt, type SoundKind } from '@thunderputt/rules';
import type { Live, TableInfo } from './net.js';

/** Screens run this far behind the server, so a putt is here before it has to be shown. */
const LAG = 0.12, STEP = 1 / 300;

/** A ball on its way. Until the server's track arrives, your own putt is worked out here with the same physics. */
interface Roll { seat: number; a: number; p: number; t0: number; at: number; putt: Putt | null; sim: Ball | null; simT: number; ev: number; done: boolean; asked: number }
export interface Shot { x: number; y: number; z: number; vx: number; vy: number; vz: number; rolling: boolean; tube: boolean; /** Falling off the course, seconds left. */ fall: number }
export interface Aim { a: number; p: number; ta: number; tp: number }

/**
 * What is on this screen right now. News from the server waits in line until the screen's clock gets there,
 * so a score never shows up before the ball has dropped.
 */
export class Playback {
  /** The table as shown. */
  T: TableInfo | null = null;
  hole: Hole | null = null;
  /** Seconds since this hole began, as shown. */
  clock = 0;
  balls: Shot[] = [];
  aims: Aim[] = [];
  /** How far the putter is drawn back, for each seat. */
  swing: number[] = [];
  private line: TableInfo[] = [];
  private rolls = new Map<number, Roll>();
  private early: { k: string; putt: Putt }[] = [];
  private key = '';
  private offs = new Map<string, number>();

  constructor(private on: { hole: () => void; change: (was: GameView | null) => void; hit: (seat: number, p: number) => void; sound: (seat: number, k: SoundKind, v: number, at: Shot) => void }) {}

  get view() { return this.T?.view ?? null; }
  rolling(seat: number) { const r = this.rolls.get(seat); return !!r && !r.done; }
  /** Putted, and not yet counted. */
  busy(seat: number) { return this.rolls.has(seat) || (this.balls[seat]?.fall ?? 0) > 0; }
  /** The putter is on its way to the ball. */
  swinging(seat: number) { const r = this.rolls.get(seat); return !!r && this.clock < r.t0; }

  reset() { this.T = this.hole = null; this.line = []; this.rolls.clear(); this.early = []; this.key = ''; this.offs.clear(); this.balls = []; this.aims = []; }

  private keyOf(t: TableInfo) { const v = t.view; return v && t.status !== 'waiting' ? `${t.matchId}/${v.course}${v.no}/${v.at}/${v.po?.at ?? ''}` : ''; }

  take(t: TableInfo) {
    const k = this.keyOf(t);
    if (!k) { this.reset(); this.T = t; this.on.change(null); return; }
    // A message can only arrive late, never early, so the largest difference seen is the truest.
    this.offs.set(k, Math.max(this.offs.get(k) ?? -1e9, t.clock - performance.now() / 1000));
    this.line.push(t);
    if (!this.T || !this.key) this.show(this.line.shift()!);
  }

  private target() { return Math.max(0, performance.now() / 1000 + (this.offs.get(this.key) ?? 0) - LAG); }

  private show(t: TableInfo) {
    const was = this.view, k = this.keyOf(t), v = t.view!;
    this.T = t;
    if (k !== this.key) {
      this.key = k;
      this.hole = holeFor(v.course, v.no);
      this.hole.F.forEach(f => { f.hit = undefined; });
      this.clock = this.target();
      this.rolls.clear();
      this.balls = v.balls.map(b => ({ x: b.x, y: b.y, z: b.z, vx: 0, vy: 0, vz: 0, rolling: false, tube: false, fall: 0 }));
      this.aims = v.balls.map(() => ({ a: this.hole!.tee.a, p: 0, ta: this.hole!.tee.a, tp: 0 }));
      this.swing = v.balls.map(() => 0.12);
      this.on.hole();
      const kept = this.early; this.early = [];
      kept.forEach(e => { if (e.k ? e.k === k : e.putt.hole === `${v.course}${v.no}`) this.putt(e.putt); else if (e.k) this.early.push(e); });
    }
    v.balls.forEach((b, i) => {
      const r = this.rolls.get(i), s = this.balls[i];
      if (r && (b.rolling || !r.putt || r.putt.id > v.putts)) return;
      if (r) this.rolls.delete(i);
      const moved = Math.hypot(b.x - s.x, b.z - s.z) > 0.01;
      if (s.fall <= 0) Object.assign(s, { x: b.x, y: b.y, z: b.z, vx: 0, vy: 0, vz: 0, rolling: false, tube: false });
      if (r || moved) this.lineUp(i, b);
    });
    if (was && was.turns !== v.turns && v.phase.k === 'aim') this.lineUp(v.cur, v.balls[v.cur]);
    t.live.forEach(l => this.point(l));
    this.on.change(was);
  }

  /** Face the cup, or along the lane when the cup is round the corner. */
  lineUp(seat: number, b: { x: number; y: number; z: number; teed: boolean }) {
    const h = this.hole!, m = this.aims[seat];
    let a = h.tee.a;
    if (b.teed) {
      const q = TP.where(h, b.x, b.y - TP.R, b.z), d = Math.hypot(h.cup.x - b.x, h.cup.z - b.z);
      const n = h.S[Math.min(h.S.length - 1, h.S.indexOf(q) + 9)];
      a = h.cup.s - q.s < d * 1.12 + 0.3 ? Math.atan2(h.cup.z - b.z, h.cup.x - b.x) : Math.atan2(n.c[2] - b.z, n.c[0] - b.x);
    }
    Object.assign(m, { a, ta: a, p: 0, tp: 0 });
  }

  /** Someone else is aiming. */
  point(l: Live) { const m = this.aims[l.seat]; if (m && this.view && l.n === this.view.turns && l.seat !== this.T!.you && !this.rolls.has(l.seat)) { m.ta = l.a; m.tp = l.p; } }

  /** Your own putt goes off right away. Returns the moment the putter meets the ball. */
  strike(seat: number, a: number, p: number) {
    const t0 = this.clock + SWING, s = this.balls[seat], sim = TP.newBall(this.hole!);
    Object.assign(sim, { x: s.x, y: s.y, z: s.z });
    TP.putt(sim, a, p);
    this.rolls.set(seat, { seat, a, p, t0, at: t0, putt: null, sim, simT: t0, ev: 0, done: false, asked: performance.now() });
    return t0;
  }

  putt(putt: Putt) {
    // The newest word from the server says which hole this putt is on. If this screen isn't there yet, keep it.
    const last = this.line.at(-1) ?? this.T, k = last ? this.keyOf(last) : '', v = this.view;
    if (!v || k !== this.key) { this.early.push({ k, putt }); return; }
    if (putt.id <= v.putts && !v.balls[putt.seat].rolling) return;
    const mine = this.rolls.get(putt.seat);
    if (mine && !mine.putt) {
      mine.putt = putt; mine.sim = null; mine.t0 = putt.t0; mine.at = Math.max(mine.at, putt.t0);
      while (mine.ev < putt.ev.length && putt.t0 + putt.ev[mine.ev][0] <= mine.at) mine.ev++;
      return;
    }
    // Joined in the middle of it: skip to where the ball is now.
    const late = this.clock - putt.t0 > 1.2;
    this.rolls.set(putt.seat, { seat: putt.seat, a: putt.a, p: putt.p, t0: putt.t0, at: late ? this.clock : putt.t0, putt, sim: null, simT: 0, ev: late ? putt.ev.findIndex(e => putt.t0 + e[0] > this.clock) >>> 0 : 0, done: false, asked: 0 });
  }

  tick(dt: number) {
    if (!this.T?.view || !this.hole) return;
    const was = this.clock, goal = this.target(), gap = goal - this.clock;
    this.clock = Math.abs(gap) > 1 ? goal : Math.max(was, this.clock + dt + gap * Math.min(1, dt * 2));
    this.balls.forEach(s => {
      if (s.fall <= 0) return;
      s.fall -= dt; s.vy -= 9 * dt; s.x += s.vx * dt * 0.5; s.y += s.vy * dt; s.z += s.vz * dt * 0.5;
      if (s.fall <= 0) { const b = this.T!.view!.balls[this.balls.indexOf(s)]; Object.assign(s, { x: b.x, y: b.y, z: b.z, vx: 0, vy: 0, vz: 0, fall: 0 }); }
    });
    this.rolls.forEach(r => this.roll(r, dt));
    this.aims.forEach((m, i) => {
      if (this.rolls.has(i)) return;
      if (i !== this.T!.you) { const k = Math.min(1, dt * 5); m.a += Math.atan2(Math.sin(m.ta - m.a), Math.cos(m.ta - m.a)) * k; m.p += (m.tp - m.p) * k; }
      this.swing[i] = 0.12 + m.p * 0.85;
    });
    // Show what's next in line, once every ball it talks about has stopped on this screen too.
    while (this.line.length) {
      const t = this.line[0], v = t.view!, same = this.keyOf(t) === this.key;
      if (same && t.clock > this.clock + 0.03) break;
      if ([...this.rolls.values()].some(r => !r.done && (!same || (r.putt ? v.putts >= r.putt.id && !v.balls[r.seat].rolling : false)))) break;
      this.line.shift();
      this.show(t);
    }
  }

  private roll(r: Roll, dt: number) {
    const s = this.balls[r.seat], m = this.aims[r.seat];
    if (this.clock < r.t0) { this.swing[r.seat] = Math.max(0, (0.12 + r.p * 0.85) * Math.min(1, (r.t0 - this.clock) / SWING)); m.a = r.a; return; }
    if (r.done) return;
    if (!s.rolling) { s.rolling = true; s.fall = 0; this.on.hit(r.seat, r.p); }
    this.swing[r.seat] = 0;
    const behind = this.clock - r.at;
    r.at = Math.min(this.clock, r.at + dt + Math.max(0, behind - dt) * Math.min(1, dt * 6));
    if (r.putt) {
      const T = r.putt.track, n = T.length / 3 - 1, u = Math.min(n, (r.at - r.t0) * TRACK_HZ), i = Math.min(n - 1, Math.floor(u)), f = u - i, j = i * 3;
      if (n > 0) {
        for (const [k, c] of [['x', 0], ['y', 1], ['z', 2]] as const) { const a = T[j + c], b = T[j + 3 + c]; s[k] = (a + (b - a) * f) / 1000; s[`v${k}`] = ((b - a) / 1000) * TRACK_HZ; }
      }
      while (r.ev < r.putt.ev.length && r.t0 + r.putt.ev[r.ev][0] <= r.at) { const [, k, v] = r.putt.ev[r.ev++]; this.event(r.seat, k, v); }
      if (r.at >= r.putt.t1 - 1e-6) {
        r.done = true; s.rolling = s.tube = false;
        if (r.putt.ev.at(-1)?.[1] === 'out') { s.fall = 1.1; s.vy = Math.min(0, s.vy); } else s.vx = s.vy = s.vz = 0;
      }
    } else if (r.sim) {
      const b = r.sim, on = { wall: (v: number) => this.event(r.seat, 'wall', v), land: (v: number) => this.event(r.seat, 'land', v), bump: (f: number) => this.event(r.seat, 'bump', f), suck: () => this.event(r.seat, 'suck', 0), pop: () => this.event(r.seat, 'pop', 0), cup: () => this.event(r.seat, 'cup', 0) };
      for (let n = 0; r.simT < r.at && b.st === 'roll' && n < 200; n++) { TP.step(this.hole!, b, r.simT, STEP, on); r.simT += STEP; }
      Object.assign(s, { x: b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz });
      // The server never answered: put the ball back.
      if (performance.now() - r.asked > 4000) { this.rolls.delete(r.seat); const o = this.T!.view!.balls[r.seat]; Object.assign(s, { x: o.x, y: o.y, z: o.z, vx: 0, vy: 0, vz: 0, rolling: false, tube: false }); return; }
    }
    // The camera swings round to follow the ball.
    if (Math.hypot(s.vx, s.vz) > 0.5) { const d = Math.atan2(Math.sin(Math.atan2(s.vz, s.vx) - m.a), Math.cos(Math.atan2(s.vz, s.vx) - m.a)); m.a += d * Math.min(1, dt * (Math.abs(d) > 2.2 ? 0.5 : 1.7)); }
  }

  /** A putt the server turned down. */
  undo(seat: number) { const r = this.rolls.get(seat); if (r && !r.putt) r.asked = -1e9; }

  private event(seat: number, k: SoundKind, v: number) {
    const s = this.balls[seat];
    if (k === 'suck') s.tube = true;
    if (k === 'pop') s.tube = false;
    if (k === 'bump' && this.hole!.F[v]) this.hole!.F[v].hit = this.clock;
    this.on.sound(seat, k, v, s);
  }

  /** 0 to 1 through the flyover. */
  get fly() { return Math.min(1, this.clock / FLY); }
  /** The ball the camera follows: yours when everyone plays at once, otherwise whoever is up. */
  focus(): number {
    const v = this.view!, you = this.T!.you;
    if (v.rules.order === 'all' && v.phase.k !== 'aim') return you !== null && field(v as any).includes(you) && (!v.balls[you].done || this.rolls.has(you)) ? you : v.cur;
    return v.cur;
  }
}
