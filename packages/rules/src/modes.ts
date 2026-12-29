import { bool, clamp, cleanName, oneOf, type BotLevel, type LadderInfo } from './kit.js';
import { COURSE_IDS, courseOf, type CourseId } from './courses.js';

export const GAME_TITLE = 'Thunderputt';
export const MIN_PLAYERS = 1;
export const MAX_PLAYERS = 6;
/** Not in after six strokes: pick it up and write down a 7. */
export const MOST = 7;

export interface Rules {
  course: CourseId | 'any';
  holes: 18 | 9 | 3;
  /** far: the ball farthest from the cup putts next. finish: finish your hole, then the next player. all: everyone putts at once. */
  order: 'far' | 'finish' | 'all';
  /** Strokes added for water, lava or going over the edge. */
  pen: 0 | 1;
  guide: 'long' | 'short' | 'off';
}
export interface TableSettings extends Rules { name: string; players: number; ranked: boolean; /** Computers take the empty seats at the start. */ fill: boolean }

export const OFFICIAL: Rules = { course: 'any', holes: 9, order: 'far', pen: 1, guide: 'long' };

export type LadderId = 'tour';
export const LADDERS: Record<LadderId, LadderInfo> = {
  tour: { label: 'Tour', desc: 'Everyone for themselves', blurb: '9 or 18 holes, taking turns.', color: '#e92b3a', min: 2, max: MAX_PLAYERS, quick: 4 },
};
export const PRESETS: Record<LadderId, { label: string; desc: string; players: number; rules: Rules }> = {
  tour: { label: 'Tour', desc: '9 holes on a surprise map', players: 4, rules: OFFICIAL },
};
export const BOT_BLURB: Record<BotLevel, string> = {
  0: 'Easy: wild swings',
  1: 'Normal: a steady hand',
  2: 'Hard: finds the good banks',
  3: 'Expert: hard to beat',
};

/** Holes played, counted from 0. */
export const holeList = (n: Rules['holes']) => (n === 18 ? [...Array(18).keys()] : n === 9 ? [...Array(9).keys()] : [0, 5, 17]);

export function sanitizeRules(i: any): Rules {
  return {
    course: oneOf(i?.course, ['any', ...COURSE_IDS] as const, 'any'),
    holes: oneOf(Number(i?.holes), [18, 9, 3] as const, 9),
    order: oneOf(i?.order, ['far', 'finish', 'all'] as const, 'far'),
    pen: Number(i?.pen ?? 1) === 0 ? 0 : 1,
    guide: oneOf(i?.guide, ['long', 'short', 'off'] as const, 'long'),
  };
}
export function sanitizeTable(i: any): TableSettings {
  const r = sanitizeRules(i);
  return { ...r, name: cleanName(i?.name, 'My table'), players: clamp(i?.players, MIN_PLAYERS, MAX_PLAYERS, 4), fill: bool(i?.fill, true), ranked: i?.ranked !== false && isOfficial(r) };
}
/** Any map and either turn order, but a full front nine or eighteen, taking turns, with the penalty stroke. */
export const isOfficial = (r: Rules) => r.holes !== 3 && r.order !== 'all' && r.pen === 1;
export const ladderFor = (r: Rules): LadderId | null => (isOfficial(r) ? 'tour' : null);

export function rulesSummary(r: Rules): string[] {
  return [
    `${r.course === 'any' ? 'A surprise map' : courseOf(r.course).name}, ${r.holes === 18 ? 'all 18 holes' : r.holes === 9 ? 'the front nine' : 'three quick holes'}. Fewest strokes wins.`,
    r.order === 'all' ? 'Everyone putts at the same time. Balls don\'t bump each other.' : r.order === 'finish' ? 'Finish your hole, then the next player goes.' : 'Everyone tees off, then the ball farthest from the cup putts next.',
    'Not in after six strokes? Pick it up and take a 7.',
    r.pen ? 'Water, lava or over the edge costs one stroke.' : 'Water, lava or over the edge costs nothing.',
    'Tied for first? Sudden death, starting again from hole 1.',
  ];
}
