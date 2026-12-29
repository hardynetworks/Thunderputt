import { describe, expect, it } from 'vitest';
import { COURSES, MOST, seatStats, total, versusPar } from '../src/index.js';
import { game, play } from './helpers.js';

describe('whole games', () => {
  it.each(COURSES.map((c, i) => [c.id, (['far', 'finish', 'all'] as const)[i % 3]] as const).slice(0, 3))('%s, %s: computers play nine holes to the end', (course, order) => {
    const s = play(game({ course, order }, 3, 11), 1);
    expect(s.phase.k).toBe('over');
    expect(s.scores.flat().every(v => v >= 1 && v <= MOST)).toBe(true);
    expect(s.final!.filter(f => f.place === 1)).toHaveLength(1);
    const w = s.final!.find(f => f.place === 1)!;
    expect(w.total).toBe(Math.min(...s.final!.map(f => f.total)));
    expect(seatStats(s, 0)).toMatchObject({ holes: 9, strokes: total(s, 0) });
    expect(seatStats(s, 0)).not.toHaveProperty('bestRound');
  }, 60000);
  it('eighteen holes alone sends a best round for the map', () => { const s = play(game({ holes: 18 }, 1), 2); expect(seatStats(s, 0)).toMatchObject({ bestRound: versusPar(s, 0), best_mill: total(s, 0) }); }, 60000);
});
