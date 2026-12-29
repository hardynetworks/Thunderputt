import { COURSES } from '@thunderputt/rules';
import { practice } from './local.js';
import { joinRoom } from './lobby.js';
import { mapSvg } from './map.js';
import { app } from './state.js';
import { $, esc } from './ui.js';

let at = 0;
export function renderBook() {
  const c = COURSES[at];
  $('#bookBody').innerHTML = `<div class="btabs" role="tablist">${COURSES.map((m, i) => `<button role="tab" aria-selected="${i === at}" data-book="${i}">${esc(m.name)}</button>`).join('')}</div>
    <div class="bhead" style="background-image:url(./img/m-${c.id}.jpg)"><div><h1>${esc(c.name)}</h1><p>${esc(c.tag)}</p><p>${esc(c.level)}. Par ${c.par} over 18 holes. Tap a hole to practice it alone.</p></div></div>
    <div class="holes">${c.holes.map((h, i) => `<button data-hole="${i}"><span class="pic">${mapSvg(c.id, i)}</span><strong>${i + 1}. ${esc(h.name)}</strong><span>Par ${h.par}</span></button>`).join('')}</div>`;
}
export function initBook() {
  $('#book').addEventListener('click', e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-book],[data-hole]');
    if (!b) return;
    if (b.dataset.book) { at = +b.dataset.book; renderBook(); }
    else void joinRoom(async () => practice({ id: app.me?.id ?? 'me', name: app.me?.name ?? 'You' }, COURSES[at].id, +b.dataset.hole!));
  });
}
