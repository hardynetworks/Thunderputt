import { Room, updateLobby, type Client, type AuthContext } from '@colyseus/core';
import {
  BOT_LEVELS, FLY, MAX_PLAYERS, OFFICIAL, PRESETS, Planner, advance, apply, canPutt, createGame, field, holeOf, ladderFor, nextHole, rulesSummary, sanitizeTable, settle, strike, teeOff, viewFor,
  type Action, type BotLevel, type GameState, type Putt, type TableSettings,
} from '@thunderputt/rules';
import { randomUUID } from 'node:crypto';
import { verifyPlayerToken, type Player } from '../auth.js';
import { config } from '../config.js';
import { outbox, type DeliveryReply } from '../outbox.js';
import { seatRegistry } from '../registry.js';
import { buildResult } from '../results.js';

const BOT_NAMES = ['Marisol', 'Teo', 'Aiko', 'Ruth', 'Dev', 'Lars', 'Noor', 'Quinn', 'Bea', 'Sam', 'Iris', 'Otto'];
const MAX_SPECTATORS = 30;
const CHEERS = 4;
/** The table looks at the clock this often, and lets its computer players think for a moment each time. */
const TICK_MS = 40, THINK_MS = 6;
// A dropped player's seat waits 5 minutes before a bot covers it (Cade, 2026-12-17; Game-Launcher docs/COUCH.md).
const RECONNECT_SECONDS = 300;

interface Seat {
  id: string;
  name: string;
  bot: boolean;
  level: BotLevel;
  sessionId: string | null;
  connected: boolean;
  /** A bot is playing for this person (they left or were kicked). */
  autopilot: boolean;
  left: boolean;
}

/** Where a player is aiming right now: which turn it belongs to, the angle and the pull. Never stored in the game. */
export interface Live { n: number; seat: number; a: number; p: number }

interface ChatLine { at: number; id: string; name: string; text: string; spectator?: boolean; sys?: boolean }

export interface TableMeta {
  name: string;
  ladder: string | null;
  ranked: boolean;
  status: 'waiting' | 'playing' | 'over';
  players: number;
  seated: { name: string; bot: boolean }[];
  host: string;
  summary: string[];
  round: number;
  quick: boolean;
  course: string;
}

export interface CreateOptions { settings?: Partial<TableSettings>; quickLadder?: string; botLevel?: BotLevel | 'mix' }

export class TableRoom extends Room {
  settings!: TableSettings;
  /** Up to six places. settings.players says how many are in use. */
  seats: (Seat | null)[] = [];
  hostId = '';
  status: TableMeta['status'] = 'waiting';
  game: GameState | null = null;
  matchId = '';
  chat: ChatLine[] = [];
  spectators = new Map<string, Player>();
  kicked = new Set<string>();
  private lastMeta = '';
  botLevel: BotLevel | 'mix' = 1;
  quick = false;
  /** When this hole's clock started. */
  private epoch = 0;
  private plans = new Map<number, Planner>();
  private live = new Map<number, Live>();
  /** Who has tapped to move on from the flyover or the scores. */
  private ready = new Set<number>();
  private lastChat = new Map<string, number>();
  private onDelivered = (r: DeliveryReply) => { if (r.matchId === this.matchId) this.broadcast('ratings', r); };

  async onCreate(options: CreateOptions) {
    const q = options.quickLadder && options.quickLadder in PRESETS ? (options.quickLadder as keyof typeof PRESETS) : null;
    this.settings = q ? { ...PRESETS[q].rules, name: 'Quick match', players: PRESETS[q].players, ranked: true, fill: true } : sanitizeTable(options.settings ?? {});
    this.seats = Array(this.settings.players).fill(null);
    this.quick = !!q;
    this.botLevel = options.botLevel === 'mix' ? 'mix' : ([0, 1, 2, 3].includes(Number(options.botLevel)) ? (Number(options.botLevel) as BotLevel) : 1);
    this.maxClients = MAX_PLAYERS + MAX_SPECTATORS;
    this.autoDispose = true;
    outbox.on('delivered', this.onDelivered);

    this.onMessage('start', client => this.hostOnly(client, () => this.start()));
    this.onMessage('addBot', (client, m: { level?: number; seat?: number }) => this.hostOnly(client, () => this.addBot(m?.level, m?.seat)));
    this.onMessage('removeSeat', (client, m: { seat: number }) => this.hostOnly(client, () => this.removeSeat(m?.seat)));
    this.onMessage('kick', (client, m: { playerId: string }) => this.hostOnly(client, () => this.kick(m?.playerId)));
    this.onMessage('rematch', client => this.hostOnly(client, () => this.rematch()));
    this.onMessage('settings', (client, m: Partial<TableSettings> & { botLevel?: number | 'mix' }) => this.hostOnly(client, () => this.change(m)));
    this.onMessage('ready', client => this.isReady(client));
    this.onMessage('live', (client, m: Partial<Live>) => this.aiming(client, m));
    this.onMessage('cheer', (client, m: { i: number }) => this.cheer(client, m?.i));
    this.onMessage('act', (client, a: Action) => this.act(client, a));
    this.onMessage('chat', (client, m: { text: string }) => this.say(client, m?.text));
    this.onMessage('report', (client, m: { playerId: string; reason?: string }) => this.report(client, m));
    this.onMessage('ping', client => client.send('pong', this.time()));
    this.setSimulationInterval(() => this.tick(), config.pace ? TICK_MS : 1);

    void this.publishMeta();
  }

  async onAuth(_client: Client, _options: any, context: AuthContext): Promise<Player> {
    const player = await verifyPlayerToken(context.token);
    if (this.kicked.has(player.id)) throw new Error('The host removed you from this table');
    return player;
  }

  onJoin(client: Client, options: { spectate?: boolean }, player: Player) {
    const existing = this.people().find(s => s.id === player.id);
    // Watching on a second screen (a laptop, say) must not take the seat from the phone that is playing.
    const watching = !!options?.spectate && !!existing?.connected;
    if (existing && !watching && (!existing.left || this.status !== 'over')) {
      // Same person rejoining (new tab, or after a drop): take the seat back from autopilot.
      existing.sessionId = client.sessionId;
      existing.connected = true;
      existing.autopilot = existing.left = false;
      this.plans.delete(this.seats.indexOf(existing));
      this.system(`${existing.name} is back at the table.`);
    } else {
      const at = options?.spectate || this.status !== 'waiting' ? -1 : this.place();
      if (at < 0) {
        if (!options?.spectate && this.status === 'waiting') throw new Error('This table is full');
        if (this.spectators.size >= MAX_SPECTATORS) throw new Error('Too many spectators');
        this.spectators.set(client.sessionId, player);
      } else {
        this.seats[at] = { id: player.id, name: this.uniqueName(player.name), bot: false, level: 0, sessionId: client.sessionId, connected: true, autopilot: false, left: false };
        if (!this.hostId) this.hostId = player.id;
        this.system(`${player.name} sat down.`);
      }
    }
    client.send('chatHistory', this.chat.slice(-100));
    // Someone arriving in the middle of a putt still sees it.
    if (this.status === 'playing') this.game!.balls.forEach(b => { if (b.roll) client.send('putt', b.roll.putt); });
    this.changed();
  }

  async onLeave(client: Client, consented: boolean) {
    if (this.spectators.delete(client.sessionId)) return this.changed();
    const seat = this.people().find(s => s.sessionId === client.sessionId);
    if (!seat) return;
    seat.connected = false;
    if (this.status === 'waiting') {
      this.seats[this.seats.indexOf(seat)] = null;
      this.system(`${seat.name} left.`);
      if (seat.id === this.hostId) this.hostId = this.people()[0]?.id ?? '';
      return this.changed();
    }
    if (this.status === 'playing' && !consented) {
      this.system(`${seat.name} lost connection. Saving the seat for ${RECONNECT_SECONDS / 60} minutes.`);
      this.changed();
      try {
        const back = await this.allowReconnection(client, RECONNECT_SECONDS);
        seat.sessionId = back.sessionId;
        seat.connected = true;
        this.system(`${seat.name} reconnected.`);
        return this.changed();
      } catch { /* timed out */ }
    }
    if (this.status === 'playing') {
      seat.autopilot = true;
      seat.left = true;
      this.system(`${seat.name} left. An Easy bot finishes the game for them.`);
    }
    if (seat.id === this.hostId) this.hostId = this.people().find(s => s.connected)?.id ?? this.hostId;
    this.changed();
  }

  onDispose() {
    outbox.off('delivered', this.onDelivered);
    seatRegistry.remove(this.roomId);
  }

  /** The people at the table, without bots. */
  private people() { return this.seats.filter((s): s is Seat => !!s && !s.bot); }

  /** The seat a new player gets: the first that is empty or held by a bot. -1 when there is none. */
  private place(): number {
    const empty = this.seats.indexOf(null);
    return empty >= 0 ? empty : this.seats.findIndex(s => s?.bot);
  }

  /* ---------------------------------------------------------------- host actions */

  private hostOnly(client: Client, fn: () => void) {
    const seat = this.people().find(s => s.sessionId === client.sessionId);
    if (!seat || seat.id !== this.hostId) return client.send('error', 'Only the host can do that');
    fn();
  }

  private uniqueName(name: string) {
    let n = name, k = 2;
    while (this.seats.some(s => s?.name === n)) n = `${name} ${k++}`;
    return n;
  }

  private nextBotLevel(): BotLevel {
    if (this.botLevel !== 'mix') return this.botLevel;
    return ([3, 2, 1, 0] as BotLevel[])[this.seats.filter(s => s?.bot).length % 4];
  }

  private addBot(level?: number, seat?: number) {
    const at = seat !== undefined && this.seats[seat] === null ? seat : this.seats.indexOf(null);
    if (this.status !== 'waiting' || at < 0) return;
    this.seats[at] = this.newBot(level);
    this.changed();
  }

  private newBot(level?: number): Seat {
    const lv = ([0, 1, 2, 3].includes(Number(level)) ? Number(level) : this.nextBotLevel()) as BotLevel;
    const used = new Set(this.seats.map(s => s?.name));
    const base = BOT_NAMES.find(n => !used.has(n)) ?? 'Bot';
    return { id: `bot-${randomUUID().slice(0, 8)}`, name: this.uniqueName(base), bot: true, level: lv, sessionId: null, connected: true, autopilot: false, left: false };
  }

  private removeSeat(i: number) {
    if (this.status !== 'waiting' || !this.seats[i]?.bot) return;
    this.seats[i] = null;
    this.changed();
  }

  /** The host changes the map, the rules or the number of seats, right up to the start. */
  private change(m: unknown) {
    if (this.status !== 'waiting' || !m || typeof m !== 'object') return;
    const o = m as Partial<TableSettings> & { botLevel?: number | 'mix' };
    if (o.botLevel === 'mix' || [0, 1, 2, 3].includes(Number(o.botLevel))) {
      this.botLevel = o.botLevel === 'mix' ? 'mix' : (Number(o.botLevel) as BotLevel);
      this.seats.forEach(s => { if (s?.bot && this.botLevel !== 'mix') s.level = this.botLevel; });
    }
    // Asking for a ranked game puts back the parts that keep it from being one.
    const back = o.ranked === true ? { holes: this.settings.holes === 3 ? 9 : this.settings.holes, order: this.settings.order === 'all' ? 'far' : this.settings.order, pen: 1 } : {};
    const next = sanitizeTable({ ...this.settings, ...back, ...o });
    const people = this.people().length;
    next.players = Math.max(next.players, people);
    if (next.players !== this.seats.length) {
      const keep = this.seats.filter((s): s is Seat => !!s), sit = [...keep.filter(s => !s.bot), ...keep.filter(s => s.bot)].slice(0, next.players);
      const kept = keep.filter(s => sit.includes(s));
      this.seats = Array.from({ length: next.players }, (_, i) => kept[i] ?? null);
    }
    this.settings = next;
    this.changed();
  }

  private kick(playerId: string) {
    const seat = this.people().find(s => s.id === playerId);
    if (!seat || seat.id === this.hostId) return;
    this.kicked.add(playerId);
    const client = this.clients.find(c => c.sessionId === seat.sessionId);
    if (this.status === 'waiting') this.seats[this.seats.indexOf(seat)] = null;
    else { seat.autopilot = true; seat.left = true; seat.sessionId = null; seat.connected = false; }
    this.system(`The host removed ${seat.name}${this.status === 'playing' ? '. An Easy bot takes over their seat' : ''}.`);
    client?.leave(4001, 'The host removed you from this table');
    this.changed();
  }

  private start() {
    if (this.status !== 'waiting') return;
    if (this.settings.fill) for (let i = 0; i < this.seats.length; i++) this.seats[i] ??= this.newBot();
    this.seats = this.seats.filter(s => !!s);
    const ladder = this.settings.ranked ? ladderFor(this.settings) : null;
    this.matchId = randomUUID();
    this.game = createGame({
      rules: this.settings, ladder,
      players: this.sat().map(s => ({ id: s.id, name: s.name, bot: s.bot, level: s.level })),
    });
    this.status = 'playing';
    this.newHole();
    this.system(`Game on. ${rulesSummary(this.settings).slice(0, 2).join(' ')}`);
    this.changed();
  }

  private rematch() {
    if (this.status !== 'over') return;
    this.seats = Array.from({ length: this.settings.players }, (_, i) => { const s = this.seats[i]; return s && (s.bot || (s.connected && !s.left)) ? { ...s, autopilot: false } : null; });
    this.game = null;
    this.status = 'waiting';
    this.system('The host set up a rematch.');
    this.changed();
  }

  /* ---------------------------------------------------------------- play */

  /** Every seat, once the game has started and none are empty. */
  private sat() { return this.seats as Seat[]; }
  private seatOf(client: Client) { return this.seats.findIndex(s => s?.sessionId === client.sessionId); }

  private act(client: Client, a: Action) {
    if (!this.game || this.status !== 'playing') return client.send('error', 'The game has not started');
    const seat = this.seatOf(client);
    if (seat < 0) return client.send('error', 'Spectators cannot move');
    this.game.now = this.time();
    // apply() checks whose putt it is.
    const r = apply(this.game, seat, a);
    if (!r.ok) return client.send('error', r.error);
    if (r.putt) this.hit(r.putt);
    this.changed();
  }

  /** Someone is lining up: pass it on to every other screen, without a full update. */
  private aiming(client: Client, m: Partial<Live>) {
    const g = this.game, seat = this.seatOf(client), a = Number(m?.a);
    if (!g || seat < 0 || !canPutt(g, seat) || !Number.isFinite(a)) return;
    this.point(seat, a, Math.max(0, Math.min(1, Number(m.p) || 0)), client);
  }
  private point(seat: number, a: number, p: number, except?: Client) {
    const l = { n: this.game!.turns, seat, a, p };
    this.live.set(seat, l);
    this.broadcast('live', l, except ? { except } : undefined);
  }

  private cheer(client: Client, i: unknown) {
    const seat = this.seatOf(client), now = Date.now();
    if (seat < 0 || !Number.isInteger(i) || Number(i) < 0 || Number(i) >= CHEERS || now - (this.lastChat.get(`c${client.sessionId}`) ?? 0) < 900) return;
    this.lastChat.set(`c${client.sessionId}`, now);
    this.broadcast('cheer', { seat, i });
  }

  /** Seconds since this hole began. */
  private time() { return this.game ? Math.max(this.game.now, config.pace ? (Date.now() - this.epoch) / 1000 : 0) : 0; }
  private newHole() { this.epoch = Date.now(); this.plans.clear(); this.live.clear(); this.ready.clear(); }
  /** Send a putt to every screen. It is only sent once, because the track is the biggest thing we send. */
  private hit(p: Putt) { this.plans.delete(p.seat); this.live.delete(p.seat); this.broadcast('putt', p); }

  /** Tap to skip the flyover or the scores. Once everyone here has, the game moves on. */
  private isReady(client: Client) {
    const seat = this.seatOf(client), k = this.game?.phase.k;
    if (seat < 0 || (k !== 'fly' && k !== 'hole')) return;
    this.ready.add(seat);
    this.changed();
  }

  /** Everything that happens by the clock: the flyover ends, putts come to rest, computers play, the next hole starts. */
  private tick() {
    const g = this.game;
    if (!g || this.status !== 'playing') return;
    const quick = !config.pace, t = this.time(), due = (at: number) => quick || t >= at, all = this.sat();
    g.now = t;
    const ready = !quick && all.every((s, i) => s.bot || s.autopilot || !s.connected || this.ready.has(i)) && all.some(s => !s.bot && s.connected);
    const { phase } = g, turn = g.turns;
    let news = false;
    if (phase.k === 'fly') { if (due(FLY) || ready) { teeOff(g); news = true; } }
    else if (phase.k === 'after') { if (due(phase.until)) { advance(g); news = true; } }
    else if (phase.k === 'hole') { if (due(phase.until) || ready) { nextHole(g); if (g.phase.k !== 'over') this.newHole(); news = true; } }
    else if (phase.k === 'over') return this.finish();
    else {
      g.balls.forEach((b, i) => { if (b.roll && due(b.roll.putt.t1)) { settle(g, i); news = true; } });
      if (this.computers(t, quick)) news = true;
    }
    if (g.turns !== turn) this.ready.clear();
    if (news) this.changed();
  }

  /** Computers, and seats someone left, think a little on every tick and hit the ball when the moment they planned for comes. */
  private computers(t: number, quick: boolean): boolean {
    const g = this.game!, seats = this.sat(), up = field(g).filter(i => (seats[i].bot || seats[i].autopilot) && canPutt(g, i));
    let hit = false;
    for (const i of up) {
      let p = this.plans.get(i);
      if (!p) {
        const wait = quick ? 0 : config.botDelayMs / 1000 * (g.phase.k === 'open' ? 0.9 + Math.random() * 1.6 : 1);
        this.plans.set(i, p = new Planner(holeOf(g), { ...g.balls[i].ball }, Math.max(t, g.balls[i].ready) + wait, seats[i].bot ? seats[i].level : 0));
      }
      if (!p.done) {
        if (!p.think(quick ? 1000 : THINK_MS / up.length)) continue;
        if (!quick && g.phase.k === 'aim') this.point(i, p.best!.a, 0.25 + p.best!.p * 0.5);
      }
      if (!quick && t < p.at) continue;
      // Thinking took longer than planned on a busy server: hit it now rather than in the past.
      const s = p.shot();
      this.hit(strike(g, i, s.a, s.p, t - p.at > 0.3 ? t : p.at));
      hit = true;
    }
    return hit;
  }

  /** Called after every change: finish the game, and push what everyone sees. */
  private changed() {
    if (this.status !== 'over') seatRegistry.set(this.roomId, this.people().filter(s => !s.left).map(s => s.id));
    if (this.status === 'playing' && this.game!.phase.k === 'over') return this.finish();
    this.pushViews();
    void this.publishMeta();
  }

  private finish() {
    this.status = 'over';
    const result = buildResult({ matchId: this.matchId, game: config.gameId, tableName: this.settings.name, state: this.game!, seats: this.sat() });
    void outbox.enqueue(result).catch(err => console.error('[outbox] enqueue failed', err));
    this.broadcast('result', result);
    this.changed();
  }

  private tableInfo() {
    return {
      roomId: this.roomId, matchId: this.matchId, status: this.status, hostId: this.hostId, settings: this.settings,
      ladder: this.settings.ranked ? ladderFor(this.settings) : null, summary: rulesSummary(this.settings), live: [...this.live.values()], clock: this.time(), now: Date.now(), ready: [...this.ready],
      botLevel: this.botLevel, spectators: this.spectators.size,
      seats: this.seats.map(s => s && ({ id: s.id, name: s.name, bot: s.bot, level: s.bot ? BOT_LEVELS[s.level] : null, connected: s.connected, autopilot: s.autopilot, host: s.id === this.hostId })),
    };
  }

  private pushViews() {
    const info = this.tableInfo();
    for (const c of this.clients) {
      const seat = this.seatOf(c);
      c.send('table', { ...info, you: seat >= 0 ? seat : null, spectator: seat < 0, view: this.game ? viewFor(this.game, seat >= 0 ? seat : null) : null });
    }
  }

  private async publishMeta() {
    const meta: TableMeta = {
      name: this.settings.name, ladder: this.settings.ranked ? ladderFor(this.settings) : null, ranked: this.settings.ranked, status: this.status,
      players: this.settings.players, seated: this.seats.filter(s => !!s).map(s => ({ name: s.name, bot: s.bot })),
      host: this.people().find(s => s.id === this.hostId)?.name ?? '', summary: rulesSummary(this.settings), round: this.game ? this.game.at + 1 : 0,
      quick: this.quick, course: this.game?.course ?? this.settings.course,
    };
    const key = JSON.stringify(meta);
    if (key === this.lastMeta) return;
    this.lastMeta = key;
    await this.setMetadata(meta);
    updateLobby(this); // setMetadata alone does not refresh the lobby list
  }

  /* ---------------------------------------------------------------- chat and safety */

  private system(text: string) {
    const line: ChatLine = { at: Date.now(), id: '', name: '', text, sys: true };
    this.chat.push(line);
    if (this.chat.length > 300) this.chat.shift();
    this.broadcast('chat', line);
  }

  private say(client: Client, raw: unknown) {
    const text = String(raw ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 300);
    if (!text) return;
    const now = Date.now();
    if (now - (this.lastChat.get(client.sessionId) ?? 0) < 700) return client.send('error', 'Slow down a little');
    this.lastChat.set(client.sessionId, now);
    const seat = this.people().find(s => s.sessionId === client.sessionId);
    const spec = this.spectators.get(client.sessionId);
    const who = seat ? { id: seat.id, name: seat.name } : spec ? { id: spec.id, name: spec.name } : null;
    if (!who) return;
    const line: ChatLine = { at: now, id: who.id, name: who.name, text, spectator: !seat || undefined };
    this.chat.push(line);
    if (this.chat.length > 300) this.chat.shift();
    this.broadcast('chat', line);
  }

  private report(client: Client, m: { playerId: string; reason?: string }) {
    const from = this.people().find(s => s.sessionId === client.sessionId) ?? this.spectators.get(client.sessionId);
    if (!from || !m?.playerId) return;
    const entry = { at: new Date().toISOString(), room: this.roomId, matchId: this.matchId, from: from.id, about: m.playerId, reason: String(m.reason ?? '').slice(0, 500), recentChat: this.chat.filter(c => c.id === m.playerId).slice(-20) };
    console.warn('[report]', JSON.stringify(entry));
    void reportToLauncher(entry);
    client.send('notice', 'Thanks. The report was sent to the family admins.');
  }
}

async function reportToLauncher(entry: object) {
  const { apiUrl, resultSecret } = config.launcher;
  const fs = await import('node:fs/promises');
  await fs.mkdir(config.dataDir, { recursive: true });
  await fs.appendFile(`${config.dataDir}/reports.jsonl`, JSON.stringify(entry) + '\n');
  if (!apiUrl || !resultSecret) return;
  const { signBody } = await import('../outbox.js');
  const body = JSON.stringify(entry);
  await fetch(`${apiUrl.replace(/\/$/, '')}/v1/reports`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-game-id': config.gameId, 'x-game-signature': signBody(body, resultSecret) }, body }).catch(() => {});
}
