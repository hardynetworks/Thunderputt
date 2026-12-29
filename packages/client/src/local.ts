import { FLY, advance, apply, createGame, nextHole, rulesSummary, sanitizeTable, settle, teeOff, viewFor, type CourseId, type GameState } from '@thunderputt/rules';
import type { Room } from 'colyseus.js';

/**
 * Practice from the course book: one hole, alone, on this device. It talks to the screen the same way a real table does,
 * so nothing else has to know the difference. Nothing is saved.
 */
export function practice(me: { id: string; name: string }, course: CourseId, no: number): Room {
  const on = new Map<string, (m: any) => void>(), settings = sanitizeTable({ name: 'Practice', course, holes: 3, players: 1, ranked: false });
  let g: GameState, t0 = 0, match = 0;
  const time = () => (performance.now() - t0) / 1000;
  const send = (k: string, m: unknown) => on.get(k)?.(m);
  const begin = () => { match++; t0 = performance.now(); g = createGame({ rules: settings, ladder: null, players: [{ ...me, bot: false, level: 1 }], list: [no] }); };
  const push = () => send('table', {
    roomId: 'practice', matchId: `practice${match}`, status: g.phase.k === 'over' ? 'over' : 'playing', hostId: me.id, settings, ladder: null, summary: rulesSummary(settings), botLevel: 1, spectators: 0,
    seats: [{ ...me, bot: false, level: null, connected: true, autopilot: false, host: true }], live: [], clock: time(), now: Date.now(), ready: [], you: 0, spectator: false, view: structuredClone(viewFor(g, 0)),
  });
  begin();
  const tick = setInterval(() => {
    g.now = Math.max(g.now, time());
    const p = g.phase, r = g.balls[0].roll;
    if (p.k === 'fly' && g.now >= FLY) teeOff(g);
    else if (p.k === 'after' && g.now >= p.until) advance(g);
    else if (r && g.now >= r.putt.t1) settle(g, 0);
    else return;
    push();
  }, 40);
  setTimeout(push);
  return {
    roomId: 'practice', reconnectionToken: '', practice: true,
    onMessage: (k: string, f: (m: any) => void) => { on.set(k, f); },
    onLeave: () => {},
    leave: async () => clearInterval(tick),
    send: (k: string, m: any) => {
      if (k === 'act') {
        g.now = Math.max(g.now, time());
        const r = apply(g, 0, m);
        if (!r.ok) return send('error', r.error);
        if (r.putt) send('putt', r.putt);
      } else if (k === 'ready') { if (g.phase.k === 'fly') teeOff(g); else if (g.phase.k === 'hole') nextHole(g); }
      else if (k === 'rematch') begin();
      else return;
      push();
    },
  } as unknown as Room;
}
