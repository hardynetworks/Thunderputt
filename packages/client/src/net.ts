import { Client, type Room } from 'colyseus.js';
import type { BotLevel, GameView, LadderId, TableSettings } from '@thunderputt/rules';
import { getToken } from './auth.js';
import { SERVER_WS } from './config.js';

export const client = new Client(SERVER_WS);
const authed = () => { client.auth.token = getToken(); return client; };

export interface SeatInfo { id: string; name: string; bot: boolean; level: string | null; connected: boolean; autopilot: boolean; host: boolean }
export interface TableInfo {
  roomId: string; matchId: string; status: 'waiting' | 'playing' | 'over'; hostId: string; settings: TableSettings; ladder: LadderId | null;
  summary: string[]; botLevel: BotLevel | 'mix'; spectators: number; seats: (SeatInfo | null)[];
  /** Where players are aiming, seconds since the hole began, and who tapped to move on. */
  live: Live[]; clock: number; now: number; ready: number[];
  you: number | null; spectator: boolean; view: GameView | null;
}
/** Where a player is pointing: the turn it belongs to, the angle and the pull. */
export interface Live { n: number; seat: number; a: number; p: number }
export interface MatchResult { matchId: string; ranked: boolean; seats: { seat: number; playerId: string | null; place: number }[] }
export interface Ratings { ratings?: { playerId: string; before: number; after: number; rank?: { delta: number | null } | null }[] }
export interface ChatLine { at: number; id: string; name: string; text: string; spectator?: boolean; sys?: boolean }
export interface RoomListing { roomId: string; name: string; clients: number; maxClients: number; metadata: any }

const RKEY = 'thunderputt-reconnect';
export const remember = (room: Room) => sessionStorage.setItem(RKEY, room.reconnectionToken);
export const forget = () => sessionStorage.removeItem(RKEY);

export const net = {
  joinLobby: () => authed().joinOrCreate('lobby'),
  createTable: (settings: Partial<TableSettings>, botLevel: BotLevel | 'mix') => authed().create('table', { settings, botLevel }),
  /** Join an open quick table on that ladder (seen in the lobby list), or open a new one. */
  quickMatch(ladder: string, players: number, botLevel: BotLevel | 'mix', open: RoomListing[]) {
    const m = open.find(r => r.metadata?.quick && r.metadata.ladder === ladder && r.metadata.status === 'waiting' && r.metadata.seated.filter((s: any) => !s.bot).length < r.metadata.players);
    return m ? authed().joinById(m.roomId) : authed().create('table', { quickLadder: ladder, settings: { players }, botLevel });
  },
  joinTable: (roomId: string, spectate = false) => authed().joinById(roomId, { spectate }),
  /** After a dropped connection: take the seat back, or walk in again (the server knows who sat where). */
  async rejoin(token: string, roomId: string, spectate: boolean): Promise<Room> {
    try { return await authed().reconnect(token); } catch { return authed().joinById(roomId, { spectate }); }
  },
  async resume(): Promise<Room | null> {
    const t = sessionStorage.getItem(RKEY);
    if (!t) return null;
    try { return await authed().reconnect(t); } catch { forget(); return null; }
  },
};
