import { MOST, courseOf, type GameView } from '@thunderputt/rules';
import { COLORS, avButton, badge, cam, fmt, icon, talking } from './faces.js';
import type { MatchResult, Ratings, TableInfo } from './net.js';
import { rankDelta } from './rank-badge.js';
import { esc } from './ui.js';

export const CHEERS = ['Nice putt!', 'So close!', 'Ouch!', 'Good game!'];
export interface HudState {
  t: TableInfo; v: GameView; top: boolean; kind: 'tv' | 'watch' | 'play'; practice: boolean; unread: number; wall: boolean;
  /** Strokes shown for each seat: a ball on its way counts already. */
  strokes: number[]; cheers: Map<number, string>; result: MatchResult | null; ratings: Ratings | null; ready: boolean;
}

/** Everything on top of the 3D course. Only rebuilt when something in it changed. */
export function hudHtml(s: HudState): string {
  const { t, v } = s, c = courseOf(v.course), ph = v.phase, over = ph.k === 'over', rest = ph.k === 'hole' || over, all = v.rules.order === 'all', par = c.holes[v.no].par;
  const playing = v.po?.seats ?? v.players.map((_, i) => i);
  const seat = (i: number) => {
    const p = v.players[i], b = v.balls[i], up = !rest && playing.includes(i) && (all ? !b.done && ph.k === 'open' : v.cur === i && ph.k !== 'fly');
    const got = b.done ? (v.po ? v.po.scores[i] : v.scores[i][v.at]) : s.strokes[i], away = !p.bot && t.seats[i] && !t.seats[i]!.connected;
    const hi = s.cheers.get(i);
    return `<div class="seat${up ? ' on' : ''}${playing.includes(i) ? '' : ' out'}" style="--c:${COLORS[i]}" data-seat="${i}">${cam(i, p)}<span class="nm">${badge(p, '20px')}<span>${esc(p.name)}</span></span>${hi ? `<span class="hi">${esc(hi)}</span>` : ''}
      <span class="sc"><b>${got}</b>${away ? 'away' : b.done ? (got >= MOST ? 'picked up' : 'in') : got === 1 ? 'stroke' : 'strokes'}<em>${v.po ? '' : fmt(v.par[i])}</em></span></div>`;
  };
  const side = (k: number) => v.players.map((_, i) => i).filter(i => i % 2 === k).map(seat).join('');
  let h = `<div class="hole panel"><b class="no">${v.no + 1}</b><div><strong>${esc(c.holes[v.no].name)}</strong><span>${v.po ? 'Sudden death' : s.practice ? `Practice, ${esc(c.name)}` : `${esc(c.name)}, hole ${v.at + 1} of ${v.list.length}`}</span></div><b class="par">Par ${par}</b></div>
    <div class="both"><div class="seats l">${side(0)}</div><div class="seats r">${side(1)}</div></div>`;
  if (s.kind === 'play') {
    h += `<div class="tools">${s.practice ? '' : avButton('mic') + avButton('cam')}<button data-a="score" aria-label="Scores">${icon('card')}<span>Scores</span></button>${s.practice ? '' : `<button data-a="chat" aria-label="Chat"${s.unread ? ' class="new"' : ''}>${icon('chat')}<span>Chat</span></button>`}<button data-a="menu" aria-label="Menu">${icon('menu')}<span>Menu</span></button></div>
    <div class="acts"><button data-a="view" aria-label="Change the view">${icon('top')}<span>${s.top ? 'Behind the ball' : 'From above'}</span></button><button data-a="wall" aria-label="Move the ball off the wall" ${s.wall ? 'class="call"' : 'hidden'}>${icon('wall')}<span>Off the wall</span></button></div>`;
  } else if (s.kind === 'watch') h += `<div class="tools"><button data-a="score" aria-label="Scores">${icon('card')}<span>Scores</span></button><button data-a="chat" aria-label="Chat">${icon('chat')}<span>Chat</span></button><button data-a="menu" aria-label="Menu">${icon('menu')}<span>Menu</span></button></div>`;
  if (ph.k === 'hole') h += holeEnd(s);
  if (over) h += results(s);
  return h;
}

export function nextLabel(v: GameView) {
  const c = courseOf(v.course);
  if (v.left) return v.left.length === 1 ? 'See the winner' : v.po ? 'Next sudden death hole' : 'Play sudden death';
  return `Next hole: ${c.holes[v.list[v.at + 1]].name}`;
}
/** Who we're waiting for, once you've tapped to go on. */
export function waitingFor(t: TableInfo) {
  const n = t.seats.filter((x, i) => x && !x.bot && !x.autopilot && x.connected && !t.ready.includes(i)).map(x => x!.name);
  return n.length ? `Waiting for ${n.length > 2 ? `${n.length} players` : n.join(' and ')}` : 'Moving on';
}

function holeEnd(s: HudState) {
  const { v, t } = s, got = (i: number) => (v.po ? v.po.scores[i] : v.scores[i][v.at]);
  const order = [...(v.po?.seats ?? v.players.map((_, i) => i))].sort((a, b) => got(a) - got(b)), tie = v.left && v.left.length > 1;
  const btn = s.kind !== 'play' ? '' : s.practice ? '<div class="rowb"><button class="go" data-a="again">Try it again</button><button data-a="leave">Back to the course book</button></div>'
    : `<button class="go" data-a="ready" ${s.ready ? 'disabled' : ''}>${esc(s.ready ? waitingFor(t) : nextLabel(v))}</button>`;
  return `<div class="end panel"><h2>${tie ? 'All square' : `Hole ${v.no + 1} done`}</h2>${tie ? `<p>${v.left!.map(i => esc(v.players[i].name)).join(' and ')} are tied. ${v.po ? 'On to the next hole.' : 'Sudden death starts again from hole 1.'}</p>` : ''}
    <ol>${order.map(i => `<li style="--c:${COLORS[i]}"><span>${esc(v.players[i].name)}</span><b>${got(i)}</b><em>${v.po ? '' : `${v.totals[i]} total, ${fmt(v.par[i])}`}</em></li>`).join('')}</ol>${btn}</div>`;
}

function results(s: HudState) {
  const { v, t } = s, f = [...(v.final ?? [])].sort((a, b) => a.place - b.place || a.seat - b.seat), won = f.filter(x => x.place === 1), pod = [f[1], f[0], f[2]];
  const host = t.you !== null && !!t.seats[t.you]?.host, delta = (i: number) => rankDelta(s.ratings?.ratings?.find(r => r.playerId === v.players[i].id));
  const cell = (x: (typeof f)[number] | undefined, k: number) => {
    if (!x) return '';
    const p = v.players[x.seat], d = delta(x.seat);
    return `<div class="p${[2, 1, 3][k]}" style="--c:${COLORS[x.seat]}">${cam(x.seat, p)}<strong>${badge(p, '30px')}${esc(p.name)}</strong><b>${x.total}</b><em>${fmt(v.par[x.seat])}</em>${d === null ? '' : `<em class="${d >= 0 ? 'up' : 'dn'}">${d >= 0 ? '+' : ''}${d} points</em>`}<i>${x.place}</i></div>`;
  };
  const rest = f.slice(3).map(x => { const d = delta(x.seat); return `<li style="--c:${COLORS[x.seat]}"><span>${x.place}. ${esc(v.players[x.seat].name)}</span><b>${x.total}</b><em>${fmt(v.par[x.seat])}${d === null ? '' : `, ${d >= 0 ? '+' : ''}${d}`}</em></li>`; }).join('');
  const people = t.seats.filter(x => x && !x.bot).length;
  const note = !t.ladder ? 'Casual game, no rank points.' : people < 2 ? 'Ranks only move when two or more people play.' : s.ratings ? '' : 'Working out the rank points.';
  return `<div class="end res panel"><h2>${won.map(x => esc(v.players[x.seat].name)).join(' and ')} ${won.length > 1 ? 'share' : 'wins'} ${esc(courseOf(v.course).name)}</h2><div class="pod">${pod.map(cell).join('')}</div>${rest ? `<ol>${rest}</ol>` : ''}${note ? `<p>${note}</p>` : ''}
    ${s.kind === 'play' ? `<div class="rowb">${s.practice || host ? '<button class="go" data-a="again">Play again</button>' : '<p>The host can start another round.</p>'}<button data-a="score">Full scorecard</button><button data-a="leave">Leave the table</button></div>` : ''}</div>`;
}

export const markTalking = (v: GameView) => document.querySelectorAll<HTMLElement>('#hud .seat').forEach(e => e.classList.toggle('talk', talking(v.players[Number(e.dataset.seat)])));
