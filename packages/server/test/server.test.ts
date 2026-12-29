import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client, type Room } from 'colyseus.js';
import { createServer } from 'node:http';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { config } from '../src/config.js';
import { PRIVATE_KEYS, QUICK, QUICK_PLAYERS } from './game.js';

let port = 0;
let shutdown: () => Promise<void>;
let launcherHits: any[] = [];

beforeAll(async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'kit-'));
  // A fake launcher that records results.
  const fake = createServer((req, res) => {
    let body = '';
    req.on('data', c => (body += c));
    req.on('end', () => {
      const data = JSON.parse(body || '{}');
      launcherHits.push({ url: req.url, headers: req.headers, body: data });
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ratings: [] }));
    });
  });
  await new Promise<void>(r => fake.listen(0, r));
  Object.assign(config, { devAuth: true, dataDir: dir, botDelayMs: 0, pace: 0 });
  Object.assign(config.launcher, { apiUrl: `http://127.0.0.1:${(fake.address() as any).port}`, resultSecret: 'test-secret' });
  const { Outbox } = await import('../src/outbox.js');
  const ob = await import('../src/outbox.js');
  // rebind the shared outbox to the test settings
  Object.assign((ob.outbox as any).opts, { dataDir: dir, apiUrl: config.launcher.apiUrl, secret: 'test-secret' });
  (ob.outbox as any).dir = path.join(dir, 'outbox');
  await ob.outbox.start(200);
  void Outbox;
  const { createApp } = await import('../src/app.js');
  const { gameServer } = createApp();
  port = 30000 + Math.floor(Math.random() * 20000);
  await gameServer.listen(port);
  shutdown = async () => { ob.outbox.stop(); await gameServer.gracefullyShutdown(false); fake.close(); };
});

afterAll(async () => { await shutdown?.(); });

function client(name: string) {
  const c = new Client(`ws://127.0.0.1:${port}`);
  c.auth.token = `dev:${name}`;
  return c;
}

describe('table room', () => {
  it('rejects players without a token', async () => {
    const c = new Client(`ws://127.0.0.1:${port}`);
    await expect(c.create('table', {})).rejects.toBeTruthy();
  });

  it('plays a full ranked quick game with two people, hides private info from a spectator, and reports the result', async () => {
    const a = await client('Ana').create('table', { quickLadder: QUICK, settings: { players: QUICK_PLAYERS }, botLevel: 'mix' });
    const b = await client('Ben').joinById(a.roomId);
    const spec = await client('Cy').joinById(a.roomId, { spectate: true });
    const errors: string[] = [];
    [a, b].forEach(r => r.onMessage('error', (e: string) => errors.push(e)));
    let specView: any = null;
    spec.onMessage('table', (t: any) => (specView = t));
    for (const r of [a, b, spec]) { r.onMessage('chat', () => {}); r.onMessage('chatHistory', () => {}); r.onMessage('ratings', () => {}); r.onMessage('putt', () => {}); r.onMessage('live', () => {}); }
    const done = new Promise<any>(res => spec.onMessage('result', res));
    a.onMessage('result', () => {}); b.onMessage('result', () => {});
    let lastA: any = null;
    a.onMessage('table', (t: any) => (lastA = t));
    b.onMessage('table', () => {});
    await new Promise(r => setTimeout(r, 200));
    expect(lastA.hostId).toBe('dev-ana');
    b.send('start'); // not host: ignored
    await new Promise(r => setTimeout(r, 100));
    expect(errors).toContain('Only the host can do that');
    a.send('start');
    await new Promise(r => setTimeout(r, 300));
    expect(specView.status).toBe('playing');
    expect(specView.spectator).toBe(true);
    expect(specView.view.you).toBeNull();
    for (const k of PRIVATE_KEYS) expect(JSON.stringify(specView.view)).not.toContain(`"${k}"`);
    // Both people leave: an Easy bot finishes for each of them, and the result still goes out.
    await Promise.all([a.leave(), b.leave()]);
    const result = await done;
    expect(result.ranked).toBe(true);
    expect(result.ladder).toBe(QUICK);
    expect(result.seats).toHaveLength(QUICK_PLAYERS);
    expect(result.seats.every((s: any) => typeof s.finalCash === 'number' && typeof s.stats.won === 'number')).toBe(true);
    const ben = result.seats.find((s: any) => s.playerId === 'dev-ben');
    expect(ben.leftEarly).toBe(true);
    for (let i = 0; i < 50 && !launcherHits.length; i++) await new Promise(r => setTimeout(r, 100));
    const hit = launcherHits.find(h => h.url === '/v1/matches');
    expect(hit.body.matchId).toBe(result.matchId);
    expect(hit.headers['idempotency-key']).toBe(result.matchId);
    expect(hit.headers['x-game-signature']).toMatch(/^t=\d+,v1=[0-9a-f]{64}$/);
    expect(hit.body.seats.map((x: any) => x.finalCash)).toEqual(hit.body.seats.map((x: any) => x.stats.strokes));
    expect(hit.body.rules.course).not.toBe('any');
    await spec.leave();
  }, 60000);

  /** Join a table and keep the newest state and messages. */
  async function sit(name: string, join: (c: Client) => Promise<Room>) {
    const room = await join(client(name)), got = { room, table: null as any, live: [] as any[], putts: [] as any[], errors: [] as string[], result: null as any };
    room.onMessage('table', t => (got.table = t)); room.onMessage('live', l => got.live.push(l)); room.onMessage('putt', p => got.putts.push(p));
    room.onMessage('error', e => got.errors.push(e)); room.onMessage('result', r => (got.result = r));
    for (const k of ['chat', 'chatHistory', 'ratings', 'notice', 'cheer']) room.onMessage(k, () => {});
    return got;
  }
  const until = async (ok: () => unknown) => { for (let i = 0; i < 400 && !ok(); i++) await new Promise(r => setTimeout(r, 15)); expect(ok()).toBeTruthy(); };
  const table = (settings: object) => (c: Client) => c.create('table', { settings });

  it('the host sets up the table in the lobby: map, seats, and turns or everyone at once', async () => {
    const a = await sit('Ana', table({ name: 'Setup' })), b = await sit('Ben', c => c.joinById(a.room.roomId));
    await until(() => a.table?.seats[1]);
    expect([a.table.settings.ranked, a.table.settings.order, a.table.ladder, a.table.seats.length]).toEqual([true, 'far', 'tour', 4]);
    a.room.send('settings', { order: 'all', course: 'moon' });
    await until(() => a.table.settings.order === 'all');
    expect([a.table.settings.ranked, a.table.ladder, a.table.settings.course]).toEqual([false, null, 'moon']);
    a.room.send('settings', { ranked: true });
    await until(() => a.table.settings.ranked);
    expect(a.table.settings.order).toBe('far');
    b.room.send('settings', { course: 'mill' });
    await until(() => b.errors.includes('Only the host can do that'));
    a.room.send('settings', { players: 1 }); // nobody loses their seat
    await until(() => a.table.seats.length === 2);
    a.room.send('settings', { players: 6, botLevel: 3 }); a.room.send('addBot', {});
    await until(() => a.table.seats[2]?.level === 'Expert');
    expect(a.table.seats.map((s: any) => s?.name ?? null).slice(0, 2)).toEqual(['Ana', 'Ben']);
    await Promise.all([a.room.leave(), b.room.leave()]);
  });

  it('lets a player watch on a second screen without losing the seat on their phone', async () => {
    const a = await sit('Ana', table({ name: 'Two screens' })), big = await sit('Ana', c => c.joinById(a.room.roomId, { spectate: true }));
    await until(() => big.table && a.table);
    expect([a.table.you, a.table.spectator, big.table.you, big.table.spectator]).toEqual([0, false, null, true]);
    await big.room.leave();
    await until(() => a.table.spectators === 0);
    expect(a.table.seats[0].connected).toBe(true);
    await a.room.leave();
  });

  it('only the player who is up can aim and putt, and every screen gets the same putt', async () => {
    const a = await sit('Ana', table({ name: 'Aim', course: 'mill', players: 2, fill: false })), b = await sit('Ben', c => c.joinById(a.room.roomId)), tv = await sit('TV', c => c.joinById(a.room.roomId, { spectate: true }));
    await until(() => tv.table?.seats.every(Boolean));
    a.room.send('start');
    await until(() => tv.table.view?.phase.k === 'aim');
    const all = [a, b], up = tv.table.view.cur, other = all[1 - up];
    other.room.send('live', { a: 3, p: 1 }); other.room.send('act', { t: 'putt', a: 0, p: 1 });
    await until(() => other.errors.length);
    all[up].room.send('live', { a: 0.25, p: 7 });
    await until(() => tv.live.length);
    expect(tv.live).toEqual([{ n: tv.table.view.turns, seat: up, a: 0.25, p: 1 }]);
    expect(all[up].live).toEqual([]);
    all[up].room.send('act', { t: 'putt', a: -1.5, p: 0.3 });
    await until(() => [a, b, tv].every(x => x.putts.length));
    expect(tv.putts[0]).toMatchObject({ seat: up, hole: 'mill0' });
    expect(a.putts[0]).toEqual(b.putts[0]);
    await until(() => tv.table.view.balls[up].n === 1 && tv.table.view.phase.k === 'aim' && tv.table.view.cur !== up);
    await Promise.all([a, b, tv].map(x => x.room.leave()));
  }, 20000);

  it('everyone at once: both people putt without waiting, and the computer plays along', async () => {
    const a = await sit('Ana', table({ name: 'Rush', course: 'mill', holes: 3, order: 'all', players: 3 })), b = await sit('Ben', c => c.joinById(a.room.roomId));
    await until(() => b.table);
    a.room.send('start');
    await until(() => a.table.view?.phase.k === 'open' && b.table.view?.phase.k === 'open');
    a.room.send('act', { t: 'putt', a: -1.57, p: 0.2 }); b.room.send('act', { t: 'putt', a: -1.57, p: 0.2 });
    await until(() => new Set(a.putts.map(p => p.seat)).size === 3);
    expect([...a.errors, ...b.errors]).toEqual([]);
    await Promise.all([a.room.leave(), b.room.leave()]);
  }, 20000);

  it('voice tokens are refused to non-seated players', async () => {
    const res = await fetch(`http://127.0.0.1:${port}/api/voice-token`, { method: 'POST', headers: { authorization: 'Bearer dev:Zed', 'content-type': 'application/json' }, body: JSON.stringify({ room: 'table:nope' }) });
    expect([403, 503]).toContain(res.status);
  });
});
