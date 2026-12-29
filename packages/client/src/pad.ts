import { courseOf } from '@thunderputt/rules';
import { COLORS } from './faces.js';
import { nextLabel, waitingFor } from './hud.js';
import { mapParts } from './map.js';
import type { Playback } from './playback.js';
import type { TableInfo } from './net.js';
import { $, esc } from './ui.js';

export interface PadCtl { mine: () => boolean; aim: number; pow: number; strike: () => void; path: () => number[][] | null; ready: boolean; wall: () => boolean }

/** The phone as the putter, for playing on the TV: roll to aim, pull back and let go. A small map shows the lie. */
export class Pad {
  private html = '';
  private d: { k: string; x: number; y: number; a: number; h: number } | null = null;
  constructor(private el: HTMLElement, private play: Playback, private c: PadCtl) {
    el.addEventListener('pointerdown', e => {
      const t = (e.target as HTMLElement).closest<HTMLElement>('.dial,.pull');
      if (!t || !c.mine()) return;
      this.d = { k: t.classList[0], x: e.clientX, y: e.clientY, a: c.aim, h: Math.max(80, t.clientHeight - 100) };
      el.setPointerCapture(e.pointerId); e.preventDefault();
    });
    el.addEventListener('pointermove', e => {
      const d = this.d;
      if (!d || !c.mine()) return;
      if (d.k === 'dial') { c.aim = d.a + (e.clientX - d.x) * 0.004; $('#pad .dial i').style.backgroundPositionX = `${e.clientX - d.x}px`; }
      else { c.pow = Math.min(1, Math.max(0, (e.clientY - d.y) / d.h)); $('#pad .knob').style.transform = `translate(-50%,${c.pow * d.h}px)`; }
    });
    const up = (ok: boolean) => {
      if (this.d?.k === 'pull') { $('#pad .knob').style.transform = ''; if (ok && c.mine() && c.pow > 0.04) { navigator.vibrate?.(25); c.strike(); } else c.pow = 0; }
      this.d = null;
    };
    el.addEventListener('pointerup', () => up(true)); el.addEventListener('pointercancel', () => up(false));
  }

  render(t: TableInfo) {
    const v = t.view!, you = t.you!, me = this.c.mine(), b = v.balls[you], hole = v.phase.k === 'hole', over = v.phase.k === 'over', host = !!t.seats[you]?.host, m = mapParts(v.course, v.no);
    const title = me ? 'Your putt' : over ? (v.final?.find(f => f.seat === you)?.place === 1 ? 'You won!' : 'Round over') : hole ? `Hole ${v.no + 1} done` : v.phase.k === 'fly' ? courseOf(v.course).holes[v.no].name : v.rules.order === 'all' ? (b.done ? 'You are in' : 'Ball rolling') : v.cur === you ? 'Ball rolling' : `${v.players[v.cur].name} is up`;
    const act = over ? (host ? '<button class="go" data-a="again">Play again</button>' : '') : hole ? `<button class="go" data-a="ready" ${this.c.ready ? 'disabled' : ''}>${esc(this.c.ready ? waitingFor(t) : nextLabel(v))}</button>` : v.phase.k === 'fly' ? '<button class="go" data-a="ready">Skip the flyover</button>' : '';
    const html = `<header class="${me ? 'on' : ''}" style="--c:${COLORS[you]}"><strong>${esc(title)}</strong><span>Hole ${v.no + 1}, par ${courseOf(v.course).holes[v.no].par}. ${over || hole ? `${v.totals[you]} in total.` : `You have ${b.n} ${b.n === 1 ? 'stroke' : 'strokes'}.`}</span></header>
      <div class="pmap"><svg viewBox="${m.box}" aria-hidden="true">${m.inner}<polyline id="pPath" fill="none" stroke="#fff" stroke-width=".12" stroke-dasharray=".2 .16"/><g id="pBalls">${v.players.map((_, i) => `<circle r="${i === you ? 0.26 : 0.18}" fill="${COLORS[i]}" stroke="#fff" stroke-width=".07"/>`).join('')}</g></svg></div>
      ${act ? `<div class="pact">${act}</div>` : `<div class="dial${me ? '' : ' dim'}" aria-label="Aim"><i></i><span>Roll to aim</span></div><div class="pull${me ? '' : ' dim'}"><div class="knob"><img src="./img/crest.webp" alt=""></div><span>Pull down, let go</span></div>`}
      <div class="pbt"><button data-a="wall" ${this.c.wall() ? '' : 'disabled'}>Off the wall</button><button data-a="score">Scores</button><button data-a="chat">Chat</button><button data-a="menu">Menu</button></div>`;
    if (html !== this.html && !this.d) { this.el.innerHTML = html; this.html = html; }
    const balls = this.el.querySelectorAll('#pBalls circle'), up = v.po?.seats ?? v.players.map((_, i) => i);
    this.play.balls.forEach((s, i) => { const c = balls[i]; if (!c) return; c.setAttribute('cx', s.x.toFixed(3)); c.setAttribute('cy', s.z.toFixed(3)); (c as SVGElement).style.display = up.includes(i) && (v.balls[i].teed || s.rolling || i === you) && !(v.balls[i].done && !s.rolling) && !s.tube ? '' : 'none'; });
    this.el.querySelector('#pPath')?.setAttribute('points', me ? [[this.play.balls[you].x, 0, this.play.balls[you].z], ...(this.c.path() ?? [])].map(p => `${p[0].toFixed(2)},${p[2].toFixed(2)}`).join(' ') : '');
  }
  clear() { this.html = ''; this.el.innerHTML = ''; }
}
