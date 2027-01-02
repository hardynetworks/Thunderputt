import type { Room } from 'colyseus.js';
import { TP, courseOf, type GameView, type Moment } from '@thunderputt/rules';
import type { GolfScene } from './course/scene.js';
import { COLORS, avButton, connect, drawFace, fmt, initVoice, paintFaces, toggle } from './faces.js';
import { CHEERS, hudHtml, markTalking } from './hud.js';
import { bridge } from './launcher-bridge.js';
import { av } from './launcher-av.js';
import { turnAlerts } from './launcher-turn.js';
import { mapParts } from './map.js';
import { forget, net, remember, type ChatLine, type MatchResult, type Ratings, type TableInfo } from './net.js';
import { Pad, type PadCtl } from './pad.js';
import { read as readPhone } from './phone.js';
import { Playback } from './playback.js';
import { scorecard } from './scorecard.js';
import { sound } from './sound.js';
import { gameSound } from './launcher-sound.js';
import { $, $$, ask, closeModal, esc, toast } from './ui.js';
import { voice } from './voice.js';
import { setting, waitingParts } from './waiting.js';

/** Keep trying to get back to a table for as long as the server holds the seat. */
const RETRY_MS = 5 * 60_000;
const PAD = 'thunderputt-pad', GREEN = 'thunderputt-green';
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

let room: Room | null = null;
/** The newest word from the server. play.T is what this screen has got to. */
let T: TableInfo | null = null;
let chat: ChatLine[] = [], unread = 0;
let result: MatchResult | null = null, ratings: Ratings | null = null;
let watching = false, practice = false, voiceTried = '', readyFor = '';
let top = false, path: number[][] | null = null, pathKey = '', sentLive = '', sentAt = 0;
let wallAt = 0, wallOk = false, lastMoment = 0, bigUntil = 0, tipUntil = 0, sheet: '' | 'score' | 'menu' | 'chat' = '';
const cheers = new Map<number, string>();
let padMode = localStorage.getItem(PAD) ?? '', green = localStorage.getItem(GREEN) !== '0';

const play = new Playback({
  hole: () => { loadScene(); top = false; path = null; lastMoment = 0; bigUntil = 0; readyFor = ''; if (sheet) openSheet(''); },
  change: was => { moment(was); if (play.view?.phase.k === 'over' && was && was.phase.k !== 'over') party(); render(); },
  hit: (_s, p) => sound.putt(p),
  sound: (seat, k, v, at) => {
    if (k === 'wall') sound.wall(v); else if (k === 'land') sound.land(v); else if (k === 'bump') sound.bump(); else if (k === 'boost') sound.boost();
    else if (k === 'suck') sound.suck(); else if (k === 'pop') sound.pop(); else if (k === 'cup') sound.cup();
    else { sound.out(v); const lava = play.view?.course === 'magma'; scene?.burst(at.x, Math.max(-0.2, at.y), at.z, 50, lava ? ['#ff7a14', '#ffd23f'] : ['#bff1ff', '#ffffff', COLORS[seat]], 1.6, 3.6, lava ? 2 : 1); }
  },
});

export const inTable = () => !!room;
const seated = () => !!T && !T.spectator && T.you !== null;
/** pad: this phone is only the putter. tv: the shared screen. */
const layout = () => (bridge.isTv ? 'tv' : !seated() ? 'watch' : !practice && T!.status !== 'waiting' && (padMode ? padMode === '1' : bridge.quiet) ? 'pad' : 'play');
const mine = () => { const v = play.view, you = play.T?.you; return !!v && you !== null && you !== undefined && !!v.you?.canPutt && !play.busy(you) && !bridge.isTv; };

/* ------------------------------------------------------------------ joining */

export async function enter(r: Room, spectate = false) {
  if (room && room !== r) await leave(false);
  T = null; chat = []; unread = 0; result = ratings = null; voiceTried = ''; readyFor = ''; practice = !!(r as any).practice;
  play.reset(); pad.clear(); cheers.clear();
  adopt(r, spectate);
  location.hash = 'play';
}

function adopt(r: Room, spectate: boolean) {
  room = r; watching = spectate;
  $('#backing').hidden = true;
  if (!practice) remember(r);
  r.onMessage('table', (t: TableInfo) => {
    if (t.matchId !== T?.matchId || t.status === 'waiting') result = ratings = null;
    T = t;
    play.take(t);
    render();
  });
  r.onMessage('putt', p => play.putt(p));
  r.onMessage('live', l => play.point(l));
  r.onMessage('cheer', (c: { seat: number; i: number }) => { const text = CHEERS[c.i]; if (!text) return; cheers.set(c.seat, text); render(); setTimeout(() => { if (cheers.get(c.seat) === text) { cheers.delete(c.seat); render(); } }, 3000); });
  r.onMessage('chat', (l: ChatLine) => { chat.push(l); chat = chat.slice(-200); if (!l.sys && sheet !== 'chat') unread++; renderChat(); render(); });
  r.onMessage('chatHistory', (ls: ChatLine[]) => { chat = ls; renderChat(); });
  r.onMessage('error', (m: string) => { if (play.T?.you !== null && play.T) play.undo(play.T.you!); toast(m); });
  r.onMessage('notice', (m: string) => toast(m));
  r.onMessage('result', (x: MatchResult) => { result = x; render(); });
  r.onMessage('ratings', (x: Ratings) => { ratings = x; render(); });
  r.onMessage('pong', () => {});
  r.onLeave(code => {
    if (room !== r) return;
    if (code === 4001) { drop(); toast('The host removed you from the table.'); location.hash = 'lobby'; return; }
    if (code > 1000) void reconnect(r);
    else drop();
  });
  void stayAwake();
}

/** Phones sleep and Wi-Fi drops: knock until the table lets us back in. */
async function reconnect(r: Room) {
  $('#backing').hidden = false;
  const until = Date.now() + RETRY_MS;
  let gone = 0;
  while (room === r && Date.now() < until) {
    try {
      const back = await net.rejoin(r.reconnectionToken, r.roomId, watching);
      if (room !== r) return void back.leave(true); // they left while we were knocking
      play.reset();
      return adopt(back, watching);
    } catch (e: any) {
      const m = String(e?.message ?? '');
      if (/removed you/.test(m) || (/not found/i.test(m) && ++gone >= 3)) break;
    }
    await new Promise(ok => setTimeout(ok, 2000));
  }
  if (room !== r) return;
  drop();
  toast('Lost the connection to the table.');
  location.hash = 'lobby';
}

/** Forget the table on this screen. */
function drop() {
  room = null; T = null;
  forget(); bridge.setTable(null); turnAlerts.report(null);
  $('#backing').hidden = true;
  play.reset(); pad.clear(); openSheet('');
  if (voice.key !== 'lobby') void voice.leave();
  render();
}

export async function leave(goLobby = true) {
  const r = room, back = practice ? 'book' : 'lobby';
  drop();
  closeModal();
  if (r) await r.leave(true).catch(() => {});
  if (goLobby) location.hash = back;
}

export async function tryResume() {
  const r = await net.resume();
  if (r) await enter(r, bridge.isTv);
  return !!r;
}

let awake: { released: boolean } | null = null;
/** Keep the screen on at a table, so a phone doesn't lock while its owner waits. */
async function stayAwake() {
  if (!room || document.visibilityState !== 'visible' || (awake && !awake.released)) return;
  try { awake = await (navigator as any).wakeLock.request('screen'); } catch { awake = null; /* not on this browser */ }
}

/* ------------------------------------------------------------------ voice */

/** Cameras and mics are on from the lobby to the podium. */
const voiceSeat = () => (seated() && !practice ? `table:${T!.roomId}` : null);
async function syncVoice() {
  const key = voiceSeat();
  // One try per table, so a server without voice isn't asked again and again. A phone in the room with the TV
  // stays out until its owner turns something on.
  if (key && voice.key !== key && voiceTried !== key && !bridge.quiet) { voiceTried = key; await connect(false); render(); }
}

/* ------------------------------------------------------------------ the 3D course */

let scene: GolfScene | null = null;
let sceneState: 'none' | 'loading' | 'ready' | 'flat' = 'none';

/** 3D is only fetched by screens that show it: a phone used as the putter never loads it. */
async function needScene() {
  if (sceneState !== 'none') return;
  sceneState = 'loading';
  try {
    const { createScene } = await import('./course/scene.js');
    await document.fonts?.load('40px Anton').catch(() => []);
    scene = createScene($('#stage'));
    sceneState = 'ready';
    loadScene();
  } catch (e) {
    console.warn('No 3D on this screen, showing the course from above instead', e);
    sceneState = 'flat';
  }
}

let shownHole = '';
function loadScene() {
  const v = play.view, h = play.hole;
  if (!v || !h) return;
  if (!scene) return;
  h.info = { no: v.no + 1, par: courseOf(v.course).holes[v.no].par, name: courseOf(v.course).holes[v.no].name };
  const key = `${v.course}${v.no}`;
  if (key !== shownHole) { scene.load(h, v.course, courseOf(v.course).name.length * 20 + v.no + 1); shownHole = key; }
  scene.setColors(v.players.map((_, i) => COLORS[i]));
  scene.seatCards(green && v.players.length > 1 ? v.players.map((_, i) => ({ color: COLORS[i] })) : []);
  scene.cut();
}

/** What just happened, in big letters. Everyone at once: other people's news stays small. */
function moment(was: GameView | null) {
  const v = play.view, m = v?.last;
  if (!v || !m || m.id === lastMoment) return;
  const first = lastMoment === 0 && !was;
  lastMoment = m.id;
  if (first) return;
  const quiet = v.rules.order === 'all' && m.seat !== play.T!.you && layout() !== 'tv';
  if (m.kind === 'out' || (quiet && m.kind !== 'ace')) tip(`${m.title} ${m.text}`);
  else { $('#big').className = `on ${m.kind}`; $('#big').innerHTML = `<b>${esc(m.title)}</b><span>${esc(m.text)}</span>`; bigUntil = performance.now() + (m.kind === 'ace' ? 2800 : 1700); }
  celebrate(m);
}
function celebrate(m: Moment) {
  const c = play.hole?.cup, col = COLORS[m.seat];
  if (!c) return;
  if (m.kind === 'ace') { scene?.bolt(c.x, c.y, c.z); if (!reduce) scene?.shake(0.7); sound.boom(); scene?.burst(c.x, c.y + 0.1, c.z, 120, ['#ffe97a', '#ffffff', col], 4, 5, 2.5); }
  else if (m.kind === 'good') { sound.good(); scene?.burst(c.x, c.y + 0.1, c.z, 60, [col, '#ffffff', '#ffd21f'], 2.6, 4, 1.4); }
  else if (m.kind === 'in') scene?.burst(c.x, c.y + 0.1, c.z, 16, [col], 1.4, 2.4);
}
function party() {
  sound.good();
  for (let k = 0; k < 4; k++) setTimeout(() => { const c = play.hole?.cup; if (c) scene?.burst(c.x, c.y + 1, c.z, 60, COLORS, 3.5, 5, 1.4); }, k * 500);
}
const tip = (t: string, ms = 2200) => { $('#tip').textContent = t; $('#tip').classList.toggle('on', !!t); tipUntil = performance.now() + ms; };

/* ------------------------------------------------------------------ putting */

const keys = { left: false, right: false, fine: false };
let charge = 0;
let drag: { x: number; y: number; a: number; shoot: boolean; s: [number, number] } | null = null;

const ctl: PadCtl = {
  mine,
  get aim() { return play.aims[play.T!.you!]?.a ?? 0; }, set aim(a) { const m = play.aims[play.T!.you!]; if (m) m.a = m.ta = a; },
  get pow() { return play.aims[play.T!.you!]?.p ?? 0; }, set pow(p) { const m = play.aims[play.T!.you!]; if (m) m.p = m.tp = p; },
  strike: () => {
    if (!mine()) return;
    const a = ctl.aim, p = ctl.pow, at = play.strike(play.T!.you!, a, p);
    path = null; pathKey = '';
    room?.send('act', { t: 'putt', a, p, at });
  },
  path: () => path,
  get ready() { return readyFor === holeKey() || !!(T && T.you !== null && T.ready.includes(T.you)); },
  wall: () => {
    if (!mine() || !play.view!.balls[play.T!.you!].teed) return false;
    const n = performance.now();
    if (n - wallAt > 250) { wallAt = n; const s = play.balls[play.T!.you!], b = TP.newBall(play.hole!); Object.assign(b, { x: s.x, y: s.y, z: s.z }); wallOk = TP.relief(play.hole!, b); }
    return wallOk;
  },
};
const holeKey = () => { const v = play.view; return v ? `${play.T!.matchId}/${v.at}/${v.po?.at}/${v.phase.k}` : ''; };
const goOn = () => { readyFor = holeKey(); room?.send('ready'); render(); };
const pad = new Pad($('#pad'), play, ctl);

/** Where the ball would roll, as dots. Moving parts keep moving, so this is only true for this very moment. */
function guide(seat: number, a: number, p: number) {
  const v = play.view!, h = play.hole!, s = play.balls[seat];
  if (v.rules.guide === 'off') { path = null; return; }
  const k = [a.toFixed(3), p.toFixed(2), s.x.toFixed(2), s.z.toFixed(2), h.F.length ? Math.floor(play.clock * 8) : 0].join();
  if (k === pathKey) return;
  pathKey = k; path = [];
  const c = TP.newBall(h), max = v.rules.guide === 'long' ? 7 : 2.4;
  Object.assign(c, { x: s.x, y: s.y, z: s.z });
  TP.putt(c, a, p > 0.02 ? p : 0.5);
  const hits = h.F.map(f => f.hit); // trying a shot must not flash the bumpers
  for (let i = 0, t = play.clock, d = 0, lx = c.x, lz = c.z; i < 900 && c.st === 'roll' && d < max; i++) {
    TP.step(h, c, t, 1 / 300); t += 1 / 300;
    const m = Math.hypot(c.x - lx, c.z - lz);
    if (m > 0.15) { d += m; lx = c.x; lz = c.z; path.push([c.x, c.y, c.z]); }
  }
  h.F.forEach((f, i) => { f.hit = hits[i]; });
}

/** Pull back from the ball to putt, or drag anywhere else to aim. */
function wireStage() {
  const stage = $('#stage');
  stage.addEventListener('pointerdown', e => {
    if ((e.target as HTMLElement).closest('button,.panel') || !play.view) return;
    if (play.view.phase.k === 'fly' && layout() === 'play' && !ctl.ready) return goOn();
    if (!mine()) return;
    const b = play.balls[play.T!.you!], r = stage.getBoundingClientRect(), s = scene?.toScreen(b.x, b.y, b.z) ?? [r.width / 2, r.height * 0.75] as [number, number];
    drag = { x: e.clientX, y: e.clientY, a: ctl.aim, shoot: Math.hypot(e.clientX - r.left - s[0], e.clientY - r.top - s[1]) < Math.max(70, r.height * 0.13), s };
    try { stage.setPointerCapture(e.pointerId); } catch { /* gone already */ }
  });
  stage.addEventListener('pointermove', e => {
    if (!drag || !mine()) return;
    const r = stage.getBoundingClientRect(), full = Math.min(r.height * 0.32, 300), b = play.balls[play.T!.you!];
    if (!drag.shoot) {
      const g = top && scene?.onGround(e.clientX, e.clientY, b.y);
      ctl.aim = g ? Math.atan2(g.z - b.z, g.x - b.x) : drag.a + (e.clientX - drag.x) * 0.005;
      return;
    }
    if (top) {
      const l = Math.hypot(e.clientX - r.left - drag.s[0], e.clientY - r.top - drag.s[1]), g = l > 14 && scene?.onGround(e.clientX, e.clientY, b.y);
      ctl.pow = TP.clamp((l - 14) / full, 0, 1);
      if (g) ctl.aim = Math.atan2(b.z - g.z, b.x - g.x);
    } else { ctl.pow = TP.clamp((e.clientY - drag.y - 10) / Math.min(full, Math.max(60, r.bottom - drag.y - 16)), 0, 1); ctl.aim = drag.a - (e.clientX - drag.x) * 0.0022; }
  });
  const up = (ok: boolean) => { const d = drag; drag = null; if (d?.shoot && mine()) { if (ok && ctl.pow > 0.04) ctl.strike(); else ctl.pow = 0; } };
  stage.addEventListener('pointerup', () => up(true)); stage.addEventListener('pointercancel', () => up(false));
  addEventListener('keydown', e => {
    const el = e.target as HTMLElement;
    if (!room || !document.body.classList.contains('at-table') || el.closest?.('input,select,textarea,.modal') || e.ctrlKey || e.metaKey) return;
    if (sheet) { if (e.key === 'Escape') openSheet(''); return; }
    if (e.key === 'ArrowLeft') keys.left = true; else if (e.key === 'ArrowRight') keys.right = true; else if (e.key === 'Shift') { keys.fine = true; return; }
    else if (e.key === ' ' && !el.closest?.('button')) { if (play.view?.phase.k === 'fly' && !ctl.ready) goOn(); else if (mine() && !charge) charge = 0.01; }
    else if (e.key === 'v') top = !top; else if (e.key === 's' && play.view) openSheet('score'); else return;
    e.preventDefault(); render();
  });
  addEventListener('keyup', e => {
    if (e.key === 'ArrowLeft') keys.left = false; if (e.key === 'ArrowRight') keys.right = false; if (e.key === 'Shift') keys.fine = false;
    if (e.key === ' ' && charge) { charge = 0; if (mine()) { ctl.pow = Math.max(0.03, ctl.pow); ctl.strike(); } }
  });
}

/* ------------------------------------------------------------------ every frame */

let last = 0, faceT = 0, slow = 0;
let times: number[] = [];
function frame(at: number) {
  requestAnimationFrame(frame);
  const raw = (at - last) / 1000, dt = Math.min(0.05, raw);
  last = at;
  if (!room || !T) return;
  if ((faceT -= dt) <= 0) {
    faceT = 0.07;
    paintFaces(T.seats);
    const v = play.view;
    if (v && layout() !== 'pad') { scene?.paintCards((g, k, w, h) => drawFace(g, v.players[k], k, w, h, v.po ? '' : fmt(v.par[k]))); markTalking(v); }
  }
  if (!play.view) return;
  play.tick(dt);
  const v = play.view, you = play.T!.you, me = mine();
  if (!v || !play.hole) return;
  if (me) {
    if (keys.left || keys.right) ctl.aim += ((keys.right ? 1 : 0) - (keys.left ? 1 : 0)) * dt * (keys.fine ? 0.25 : 0.9);
    if (charge) { charge += dt; ctl.pow = 0.5 - 0.5 * Math.cos(charge * 2.1); }
    const s = `${v.turns}/${ctl.aim.toFixed(3)}/${ctl.pow.toFixed(2)}`;
    if (s !== sentLive && at - sentAt > 66) { sentLive = s; sentAt = at; room.send('live', { a: ctl.aim, p: ctl.pow }); }
  } else charge = 0;
  const kind = layout(), f = play.focus(), ph = v.phase.k, live = (ph === 'aim' || ph === 'open') && !play.busy(f) && !v.balls[f].done, aim = play.aims[f], s = play.balls[f];
  if (live && !v.players[f].bot && (f === you || kind === 'tv')) guide(f, aim.a, aim.p); else if (path) { path = null; pathKey = ''; }
  if (kind === 'pad') { pad.render(play.T!); return; }
  live_hud(me, aim.p, play.swinging(f));
  const open = v.rules.order === 'all', out = open && (you === null || v.balls[you].done && !play.busy(you)) && ph !== 'aim';
  const view = ph === 'fly' ? 'fly' : ph === 'hole' || ph === 'over' ? 'orbit' : top || out ? 'top' : 'aim', field = v.po?.seats ?? v.players.map((_, i) => i);
  if (scene) scene.frame({
    time: play.clock, ball: s && { ...s, st: play.rolling(f) && !play.swinging(f) ? 'roll' : 'rest', tube: s.tube, color: COLORS[f], show: true },
    balls: play.balls.map((q, i) => ({ ...q, st: q.rolling ? 'roll' : 'rest', tube: q.tube, color: COLORS[i], show: field.includes(i) && !(v.balls[i].done && !play.rolling(i)) && !(play.busy(i) && !q.rolling && !play.swinging(i) && q.fall <= 0 && holed(i)) && (v.balls[i].teed || q.rolling || q.fall > 0 || i === f) })),
    aim: aim.a, aiming: live && !out, power: aim.p, swing: play.swing[f] ?? 0.12, putter: (live || play.swinging(f)) && !out, path: live ? path : null, view, fly: reduce ? 1 : play.fly, orbit: at / 6000, color: COLORS[f],
  }, dt);
  else if (sceneState === 'flat') flat(v);
  if (raw < 0.5) { times.push(raw); if (times.length > 70) { const m = times.sort((a, b) => a - b)[35]; times = []; if (m > 0.03 && scene && scene.quality > 0 && ++slow > 1) { scene.setQuality(scene.quality - 1); slow = 0; } } }
}
/** The ball has dropped here, though the score isn't up yet. */
const holed = (i: number) => { const c = play.hole!.cup, b = play.balls[i]; return Math.hypot(b.x - c.x, b.z - c.z) < 0.2 && b.y < c.y + 0.05; };

/** No 3D here: the hole from above, with the balls on it. */
function flat(v: GameView) {
  const m = mapParts(v.course, v.no), key = `${v.course}${v.no}`, el = $('#flat');
  if (el.dataset.k !== key) { el.dataset.k = key; el.innerHTML = `<svg viewBox="${m.box}">${m.inner}<polyline fill="none" stroke="#fff" stroke-width=".1" stroke-dasharray=".2 .16"/>${v.players.map((_, i) => `<circle class="b" r=".2" fill="${COLORS[i]}" stroke="#fff" stroke-width=".06"/>`).join('')}</svg>`; }
  el.querySelectorAll('.b').forEach((c, i) => { const b = play.balls[i]; c.setAttribute('cx', `${b.x}`); c.setAttribute('cy', `${b.z}`); (c as SVGElement).style.display = v.balls[i].done ? 'none' : ''; });
  el.querySelector('polyline')!.setAttribute('points', (path ?? []).map(p => `${p[0]},${p[2]}`).join(' '));
}

/** The parts of the display that change many times a second. */
function live_hud(me: boolean, p: number, swinging: boolean) {
  const v = play.view!, n = performance.now(), f = play.focus();
  $('#hud').classList.toggle('mine', me);
  const pw = $('#pw'); pw.classList.toggle('on', (v.phase.k === 'aim' || v.phase.k === 'open') && p > 0.01 && !play.rolling(f) || swinging);
  ($('#pw i')).style.transform = `scaleY(${p})`; $('#pw span').textContent = `${Math.round(p * 100)}%`;
  const you = play.T!.you, done = you !== null && v.balls[you]?.done;
  const hint = layout() === 'tv' || v.phase.k === 'hole' || v.phase.k === 'over' ? '' : v.phase.k === 'fly' ? (layout() === 'play' ? (ctl.ready ? 'Waiting for the others' : 'Tap to skip the flyover') : '')
    : me ? (p > 0.01 ? 'Let go to putt' : 'Pull back from the ball and let go. Drag anywhere else to aim.') : v.phase.k === 'open' && done ? 'You are in. Waiting for the others.' : v.phase.k === 'aim' && !play.busy(f) ? `${v.players[f].name} is lining up` : '';
  const he = $('#hint'); if (he.textContent !== hint) he.textContent = hint;
  if (bigUntil && (n > bigUntil || v.phase.k === 'hole' || v.phase.k === 'over')) { bigUntil = 0; $('#big').className = ''; }
  if (tipUntil && n > tipUntil) { tipUntil = 0; $('#tip').classList.remove('on'); }
  const w = ctl.wall(), b = document.querySelector<HTMLElement>('#hud [data-a=wall]');
  if (b && b.hidden === w) render();
}

/* ------------------------------------------------------------------ render */

function put(sel: string, html: string) { const el = $(sel) as HTMLElement & { _h?: string }; if (el._h !== html) { el.innerHTML = html; el._h = html; if (html.includes('data-cam')) paintFaces(T?.seats ?? []); } }

export function render() {
  const g = $('#game'), kind = layout(), wait = T?.status === 'waiting', on = !!room && location.hash.slice(1) === 'play';
  document.body.classList.toggle('at-table', on);
  readPhone();
  g.className = `is-${kind}`;
  $('#empty').hidden = !!room;
  $('#waiting').hidden = !wait;
  $('#stage').hidden = !room || wait || kind === 'pad';
  $('#pad').hidden = kind !== 'pad' || wait || !play.view;
  if (!room || !T) return;
  if (wait) { Object.entries(waitingParts(T)).forEach(([id, h]) => put(`#${id}`, h)); $('#wHead').classList.toggle('any', T.settings.course === 'any'); }
  else if (kind !== 'pad') void needScene();
  reportTable();
  void syncVoice();
  const t = play.T, v = play.view;
  if (!t || !v || wait) { turnAlerts.report(null); return; }
  if (v.you && !practice) turnAlerts.report(v.phase.k === 'open' ? (v.balls[v.you.seat].done ? null : { key: `${t.matchId}/${v.at}/${v.po?.at}`, isMe: true, name: v.players[v.you.seat].name }) : v.phase.k === 'aim' && !play.busy(v.cur) ? { key: `${t.matchId}/${v.turns}`, isMe: v.cur === v.you.seat, name: v.players[v.cur].name } : null);
  else turnAlerts.report(null);
  if (kind !== 'pad') put('#hud', hudHtml({ t, v, top, kind: kind as 'tv' | 'watch' | 'play', practice, unread, wall: ctl.wall(), strokes: v.balls.map((b, i) => b.n + (play.rolling(i) && !b.rolling ? 1 : 0)), cheers, result, ratings, ready: ctl.ready }));
  if (sheet === 'score') openSheet('score');
}

function renderChat() {
  const f = document.querySelector<HTMLElement>('#gchat');
  if (!f) return;
  f.innerHTML = chat.map(m => m.sys ? `<div class="sys">${esc(m.text)}</div>` : voice.blocked.has(m.id) ? '<div class="sys">Message from a blocked player hidden.</div>' : `<div><b>${esc(m.name)}${m.spectator ? ' (watching)' : ''}</b> ${esc(m.text)}</div>`).join('');
  f.scrollTop = f.scrollHeight;
}

/** Tell the launcher which table you sit at, so friends you invite land here and the TV can pick it up. */
function reportTable() {
  const t = T;
  if (!t || t.spectator || t.you === null || practice) { bridge.setTable(null); return; }
  const people = t.seats.filter(s => s && !s.bot).length;
  bridge.setTable({ id: t.roomId, name: t.settings.name, ...(t.ladder ? { ladder: t.ladder } : {}), status: t.status, host: !!t.seats[t.you]?.host, openSeats: Math.max(0, t.settings.players - people) });
}

/* ------------------------------------------------------------------ the pop-up: scores, menu, chat */

const seg = (k: string, v: boolean, a: string, b: string) => `<div class="seg" data-opt="${k}"><button data-v="1" aria-pressed="${v}">${a}</button><button data-v="0" aria-pressed="${!v}">${b}</button></div>`;
function openSheet(k: typeof sheet) {
  const was = sheet, e = $('#sheet');
  sheet = k; e.hidden = !k;
  if (!k) return;
  const v = play.view, close = '<button class="go" data-a="close">Back to the game</button>';
  if (k === 'chat') {
    unread = 0;
    e.innerHTML = `<div class="box panel"><h2>Chat</h2><div class="feed" id="gchat" aria-live="polite"></div>${seated() ? `<div class="cheers">${CHEERS.map((c, i) => `<button data-cheer="${i}">${c}</button>`).join('')}</div>` : ''}
      <form class="say" id="gsay"><input id="gmsg" maxlength="300" placeholder="Message the table" aria-label="Message the table"><button class="amber">Send</button></form>${close}</div>`;
    renderChat();
    $('#gsay').addEventListener('submit', ev => { ev.preventDefault(); const i = $<HTMLInputElement>('#gmsg'); if (i.value.trim()) room?.send('chat', { text: i.value }); i.value = ''; });
  } else if (k === 'score' && v) {
    const html = `<div class="box panel"><h2>${esc(courseOf(v.course).name)}</h2>${scorecard(v)}${close}</div>`;
    if (was === 'score' && (e as any)._h === html) return;
    (e as any)._h = html; e.innerHTML = html;
  } else {
    const others = (T?.seats ?? []).filter(s => s && !s.bot && s.id !== T!.seats[T!.you ?? -1]?.id);
    e.innerHTML = `<div class="box panel"><h2>Menu</h2>${practice ? '' : `<div class="rowb av">${seated() ? avButton('mic') + avButton('cam') : ''}<button data-a="avset">Audio &amp; video settings</button></div>`}
      <h3>Sound effects</h3><div class="rowb">${seg('sound', sound.on, 'On', 'Off')}${gameSound.sliderHtml()}</div><h3>Camera cards by the green</h3>${seg('green', green, 'Show', 'Hide')}
      ${seated() && !practice ? `<h3>This device</h3>${seg('pad', layout() !== 'pad', 'Full game', 'Putter for the TV')}` : ''}
      ${others.length ? `<h3>Hear other players</h3><div class="rowb">${others.map(s => `<button data-mute="${esc(s!.id)}" aria-pressed="${!voice.mutedByMe.has(s!.id)}">${esc(s!.name)}: ${voice.mutedByMe.has(s!.id) ? 'muted' : 'on'}</button>`).join('')}</div>` : ''}
      <div class="rowb"><button data-a="full">Full screen</button>${bridge.ownMenu ? '<button data-a="friends">Friends</button><button data-a="launcher">Launcher menu</button>' : ''}<button data-a="leave">Leave the table</button></div>
      <p class="sm">Arrow keys aim (hold Shift for fine), hold Space for power, V changes the view, S shows the scores.</p>${close}</div>`;
  }
  if (was !== k) e.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
}

async function askLeave() {
  if (T?.status === 'playing' && seated() && !practice && (await ask('Leave the game?', '<p>An Easy computer finishes your round. In a ranked game this counts as your result.</p><div class="row"><button class="pri" data-v="go">Leave</button><button data-v="x">Stay</button></div>')) !== 'go') return;
  void leave();
}

export function initTable() {
  gameSound.setup({
    isOn: () => sound.on,
    setOn: on => { if (sound.on !== on) sound.toggle(); if (sheet === 'menu') $$('#sheet [data-opt=sound] button').forEach(b => b.setAttribute('aria-pressed', String((b.dataset.v === '1') === on))); },
    sample: () => sound.putt(0.5),
  });
  initVoice({ seat: voiceSeat, say: toast });
  bridge.onChange(render);
  voice.onChange(() => { render(); if (sheet === 'menu') openSheet('menu'); });
  wireStage();
  $('#play').addEventListener('click', e => {
    const el = e.target as HTMLElement;
    if (el.id === 'sheet') return openSheet('');
    const b = el.closest<HTMLElement>('button');
    if (!b || !room || !T) return;
    const d = b.dataset, set = b.parentElement?.dataset;
    if (d.v !== undefined && set?.set) room.send('settings', setting(set.set, d.v));
    else if (d.v !== undefined && set?.opt) {
      const on = d.v === '1';
      if (set.opt === 'sound') { if (sound.on !== on) sound.toggle(); }
      else if (set.opt === 'green') { green = on; localStorage.setItem(GREEN, on ? '1' : '0'); loadScene(); }
      else { padMode = on ? '0' : '1'; localStorage.setItem(PAD, padMode); pad.clear(); render(); }
      openSheet('menu');
    }
    else if (d.map) room.send('settings', { course: d.map });
    else if (d.addbot) room.send('addBot', { seat: +d.addbot });
    else if (d.rm) room.send('removeSeat', { seat: +d.rm });
    else if (d.kick) { room.send('kick', { playerId: d.kick }); bridge.kicked(d.kick); }
    else if (d.cheer) { room.send('cheer', { i: +d.cheer }); openSheet(''); }
    else if (d.mute) { voice.setMuted(d.mute, !voice.mutedByMe.has(d.mute)); openSheet('menu'); }
    else if (d.a) act(d.a);
  });
  addEventListener('resize', render);
  document.addEventListener('visibilitychange', () => void stayAwake());
  requestAnimationFrame(frame);
  render();
}

function act(a: string) {
  if (a === 'start') room!.send('start');
  else if (a === 'ready') goOn();
  else if (a === 'again') { room!.send('rematch'); openSheet(''); }
  else if (a === 'leave') { openSheet(''); void askLeave(); }
  else if (a === 'mic' || a === 'cam') void toggle(a).then(() => { render(); if (sheet === 'menu') openSheet('menu'); });
  else if (a === 'avset') av.open();
  else if (a === 'view') { top = !top; render(); }
  else if (a === 'wall') { if (ctl.wall()) { room!.send('act', { t: 'wall' }); wallAt = 0; tip('Moved one putter head off the wall, no penalty'); } }
  else if (a === 'score' || a === 'menu' || a === 'chat') openSheet(a);
  else if (a === 'close') openSheet('');
  else if (a === 'friends') { openSheet(''); bridge.openLauncher('friends'); }
  else if (a === 'launcher') { openSheet(''); bridge.openLauncher('menu'); }
  else if (a === 'full') void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())?.catch(() => {});
}

// For trying things out from the browser's console while developing.
if (import.meta.env.DEV) (window as any).__tp = { play, ctl, get room() { return room; }, get scene() { return scene; } };
