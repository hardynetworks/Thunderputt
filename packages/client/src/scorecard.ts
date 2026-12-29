import { courseOf, type GameView } from '@thunderputt/rules';
import { COLORS, fmt } from './faces.js';
import { esc } from './ui.js';

const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
/** Paper scorecard. A full round is split into the front and back nine. */
export function scorecard(v: GameView): string {
  const c = courseOf(v.course), pars = v.list.map(no => c.holes[no].par), full = v.list.length === 18;
  const part = (a: number, b: number, t: string, last: boolean) => `<div class="scroll"><table class="sheet18"><thead><tr><th class="name">Hole</th>${v.list.slice(a, b).map(n => `<th>${n + 1}</th>`).join('')}<th>${t}</th>${last && full ? '<th>Total</th>' : ''}</tr></thead><tbody>
    <tr class="pr"><td class="name">Par</td>${pars.slice(a, b).map(p => `<td>${p}</td>`).join('')}<td>${sum(pars.slice(a, b))}</td>${last && full ? `<td>${sum(pars)}</td>` : ''}</tr>
    ${v.players.map((p, i) => `<tr><td class="name" style="--c:${COLORS[i]}">${esc(p.name)}</td>${v.scores[i].slice(a, b).map((n, k) => { const d = n - pars[a + k]; return `<td><i class="${!n ? '' : n === 1 ? 'ace' : d < 0 ? 'bi' : d === 1 ? 'bo' : d > 1 ? 'db' : ''}">${n || ''}</i></td>`; }).join('')}<td><b>${sum(v.scores[i].slice(a, b)) || ''}</b>${last && !full && v.totals[i] ? ` ${fmt(v.par[i])}` : ''}</td>${last && full ? `<td><b>${v.totals[i] || ''}</b>${v.totals[i] ? ` ${fmt(v.par[i])}` : ''}</td>` : ''}</tr>`).join('')}</tbody></table></div>`;
  return (full ? part(0, 9, 'Out', false) + part(9, 18, 'In', true) : part(0, v.list.length, 'Total', true))
    + '<p class="key"><i class="ace">1</i> hole in one <i class="bi">2</i> under par <i class="bo">3</i> one over <i class="db">5</i> two or more over</p>';
}
