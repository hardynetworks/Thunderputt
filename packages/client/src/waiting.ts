import { BOT_BLURB, BOT_LEVELS, COURSES, MAX_PLAYERS, courseOf, type BotLevel } from '@thunderputt/rules';
import { COLORS, avButton, badge, cam } from './faces.js';
import { bridge } from './launcher-bridge.js';
import type { TableInfo } from './net.js';
import { esc } from './ui.js';

const seg = (k: string, v: unknown, list: [unknown, string][], can: boolean) => `<div class="seg" data-set="${k}">${list.map(([a, b]) => `<button data-v="${a}" aria-pressed="${String(v) === String(a)}" ${can ? '' : 'disabled'}>${b}</button>`).join('')}</div>`;

/** The table before the first putt: who's here, which map, and the rules. Each part is only redrawn when it changed. */
export function waitingParts(t: TableInfo): Record<string, string> {
  const s = t.settings, host = t.you !== null && !!t.seats[t.you]?.host, tv = bridge.isTv, c = s.course === 'any' ? null : courseOf(s.course), free = t.seats.filter(x => !x).length;
  const people = t.seats.filter(x => x && !x.bot).length;
  const seats = t.seats.map((x, i) => {
    if (!x) return host ? `<button class="ls add" data-addbot="${i}"><b>+</b><span>Add a computer</span></button>` : '<div class="ls add"><span>Open seat</span></div>';
    const what = x.bot ? `${x.level} computer` : !x.connected ? 'Reconnecting' : x.host ? 'Host' : 'Ready';
    return `<div class="ls" style="--c:${COLORS[i]}">${cam(i, x)}<div>${badge(x, '34px')}<strong>${esc(x.name)}${i === t.you ? ' (you)' : ''}</strong><span>${what}</span></div>${host && i !== t.you ? `<button ${x.bot ? `data-rm="${i}"` : `data-kick="${esc(x.id)}"`} aria-label="Remove ${esc(x.name)}">Remove</button>` : ''}</div>`;
  }).join('');
  const maps = [`<button data-map="any" aria-pressed="${!c}" ${host ? '' : 'disabled'}><span class="any">?</span><strong>Surprise me</strong><span>Any of the nine</span></button>`,
    ...COURSES.map(m => `<button data-map="${m.id}" aria-pressed="${m.id === s.course}" ${host ? '' : 'disabled'}><img src="./img/m-${m.id}.jpg" alt=""><strong>${esc(m.name)}</strong><span>${esc(m.level)}, par ${m.par}</span></button>`)].join('');
  return {
    wHead: `<img class="art" src="./img/${c ? `m-${c.id}` : 'banner'}.jpg" alt=""><img class="lg" src="./img/logo.webp" alt="Thunderputt"><div><strong>${c ? esc(c.name) : 'Surprise map'}</strong><span>${c ? esc(c.tag) : 'Picked when you tee off.'}</span></div>`,
    wTitle: `${esc(s.name)}<small>${t.ladder ? 'Ranked' : 'Casual'}</small>`,
    wSeats: seats,
    wInvited: tv ? '' : bridge.invitedHtml(t.roomId, t.seats.flatMap(x => (x ? [x.id] : []))),
    wAv: t.you === null ? '' : `${avButton('mic')}${avButton('cam')}${bridge.inviteButtonHtml('Invite friends')}`,
    wMaps: maps,
    wGo: tv ? '' : `${host ? `<button class="go" data-a="start">Tee off</button>` : `<p class="wait">${t.you === null ? 'You will watch once the host tees off.' : 'Waiting for the host to tee off.'}</p>`}
      ${free && host ? `<p class="sm">${s.fill ? `Computers take the ${free === 1 ? 'open seat' : `${free} open seats`}.` : `${people + t.seats.filter(x => x?.bot).length} playing. Open seats stay empty.`}</p>` : ''}`,
    wOpts: `<h3>Game type</h3>${seg('ranked', s.ranked, [[true, 'Ranked'], [false, 'Casual']], host)}
      <h3>Seats</h3>${seg('players', s.players, Array.from({ length: MAX_PLAYERS }, (_, i) => [i + 1, `${i + 1}`]), host)}
      <h3>Open seats</h3>${seg('fill', s.fill, [[true, 'Computers play'], [false, 'Leave empty']], host)}
      <h3>Holes</h3>${seg('holes', s.holes, [[18, 'All 18'], [9, 'Front 9'], [3, 'Quick 3']], host)}
      <h3>Who putts next</h3>${seg('order', s.order, [['far', 'Farthest away'], ['finish', 'Finish your hole'], ['all', 'Everyone at once']], host)}<p class="sm">Ranked games take turns. Everyone at once is casual only.</p>
      <h3>Water and out of bounds</h3>${seg('pen', s.pen, [[1, '1 stroke'], [0, 'No penalty']], host)}
      <h3>Aim line</h3>${seg('guide', s.guide, [['long', 'Long'], ['short', 'Short'], ['off', 'Off']], host)}
      <h3>Computer players</h3>${seg('botLevel', t.botLevel, [...BOT_LEVELS.map((n, i) => [i, n] as [unknown, string]), ['mix', 'Mixed']], host)}<p class="sm">${t.botLevel === 'mix' ? 'A bit of everything' : BOT_BLURB[t.botLevel as BotLevel]}</p>
      ${tv ? '' : '<button class="plain" data-a="chat">Chat</button><button class="plain" data-a="leave">Leave the table</button>'}`,
  };
}
/** A tapped option as the server wants it. */
export const setting = (k: string, v: string) => ({ [k]: v === 'true' ? true : v === 'false' ? false : /^\d+$/.test(v) ? Number(v) : v });
