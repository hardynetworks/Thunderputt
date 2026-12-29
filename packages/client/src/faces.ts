import { bridge } from './launcher-bridge.js';
import { rankTag } from './rank-badge.js';
import { esc } from './ui.js';
import { voice } from './voice.js';

export interface Who { id: string; name: string; bot?: boolean }
/** Each seat's ball and card colour. */
export const COLORS = ['#ff4f5e', '#3d8bff', '#2fce78', '#c06bff', '#ffb02e', '#2fd6d0'];
export const badge = (p: Who, size = '') => rankTag(p.bot ? null : p.id, size);
export const fmt = (v: number) => (v === 0 ? 'E' : v > 0 ? `+${v}` : `${v}`);

const pics = new Map<string, HTMLImageElement>();
/** The launcher avatar as a picture that can be drawn. */
function avatar(p: Who): HTMLImageElement {
  const t = document.createElement('template');
  t.innerHTML = bridge.avatarImg(p.id, p.name);
  const src = (t.content.firstElementChild as HTMLImageElement).getAttribute('src')!;
  let img = pics.get(src);
  if (!img) { img = new Image(); if (!src.startsWith('data:')) img.crossOrigin = 'anonymous'; img.src = src; pics.set(src, img); }
  return img;
}

export const isMe = (p: Who) => p.id === voice.room?.localParticipant.identity;
const videoOf = (p: Who) => (p.bot ? undefined : isMe(p) ? (voice.camOn ? voice.localVideo : null) : voice.blocked.has(p.id) ? null : voice.videos.get(p.id));
export const talking = (p: Who) => !p.bot && voice.isTalking(p.id, isMe(p));

/** A player's card: their camera when it's on, otherwise their launcher avatar. */
export function drawFace(g: CanvasRenderingContext2D, p: Who, seat: number, w: number, h: number, label?: string) {
  const c = COLORS[seat % COLORS.length], v = videoOf(p), talk = talking(p);
  g.save();
  g.globalAlpha = 1; g.fillStyle = '#12183f'; g.fillRect(0, 0, w, h);
  if (v && v.videoWidth) {
    const r = Math.max(w / v.videoWidth, h / v.videoHeight), a = v.videoWidth * r, b = v.videoHeight * r;
    g.save(); if (isMe(p)) { g.translate(w, 0); g.scale(-1, 1); }
    g.drawImage(v, (w - a) / 2, (h - b) / 2, a, b); g.restore();
  } else {
    const bg = g.createRadialGradient(w / 2, h * 0.45, h * 0.1, w / 2, h * 0.45, w * 0.7);
    bg.addColorStop(0, c); bg.addColorStop(1, '#12183f'); g.globalAlpha = 0.55; g.fillStyle = bg; g.fillRect(0, 0, w, h); g.globalAlpha = 1;
    const img = avatar(p), s = h * 0.58, x = w / 2, y = h * (label ? 0.42 : 0.52);
    g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, s / 2 + h * 0.025, 0, 7); g.fill();
    g.save(); g.beginPath(); g.arc(x, y, s / 2, 0, 7); g.clip();
    if (img.complete && img.naturalWidth) g.drawImage(img, x - s / 2, y - s / 2, s, s); else { g.fillStyle = c; g.fillRect(x - s, y - s, s * 2, s * 2); }
    g.restore();
  }
  if (label !== undefined) {
    g.fillStyle = 'rgba(8,10,24,.8)'; g.fillRect(0, h * 0.8, w, h * 0.2);
    g.fillStyle = '#fff'; g.font = `700 ${h * 0.125}px Barlow,Arial`; g.textBaseline = 'middle'; g.textAlign = 'right';
    const m = g.measureText(label).width; g.fillText(label, w * 0.96, h * 0.905);
    g.textAlign = 'left'; g.fillText(p.name, w * 0.04, h * 0.905, w * 0.86 - m);
  }
  if (talk || label !== undefined) { g.strokeStyle = talk ? '#7dff9a' : c; g.lineWidth = w * 0.03; g.strokeRect(0, 0, w, h); }
  g.restore();
}
export const cam = (seat: number, p: Who, cls = '') => `<canvas data-cam="${seat}" class="${cls}" width="288" height="192" role="img" aria-label="${esc(p.name)}"></canvas>`;

/** Paint every card on the page that can be seen. */
export function paintFaces(seats: (Who | null | undefined)[]) {
  document.querySelectorAll<HTMLCanvasElement>('canvas[data-cam]').forEach(c => {
    const i = Number(c.dataset.cam), p = seats[i];
    if (p && c.offsetParent !== null) drawFace(c.getContext('2d')!, p, i, c.width, c.height);
  });
}

/* ---------------------------------------------------------------- icons and the mic and camera buttons */

const ICON = {
  mic: '<path d="M12 15a4 4 0 0 0 4-4V6a4 4 0 0 0-8 0v5a4 4 0 0 0 4 4zM5 11a7 7 0 0 0 14 0M12 18v3"/>', cam: '<path d="M3 7h12v10H3zM15 11l6-4v10l-6-4z"/>', top: '<path d="M12 3l9 5-9 5-9-5zM3 14l9 5 9-5"/>',
  card: '<path d="M4 4h16v16H4zM4 10h16M10 4v16"/>', wall: '<path d="M5 3v18M10 12h10M16 8l4 4-4 4"/>', menu: '<path d="M4 7h16M4 12h16M4 17h16"/>', chat: '<path d="M4 5h16v11H10l-5 4v-4H4z"/>', gear: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
};
export const icon = (k: keyof typeof ICON, off = false) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}${off ? '<path d="M4 4l16 16"/>' : ''}</svg>`;

let error = '', busy = false, seatKey: () => string | null = () => null, say: (m: string) => void = () => {};
export function initVoice(o: { seat: () => string | null; say: (m: string) => void }) { seatKey = o.seat; say = o.say; }
const live = () => { const k = seatKey(); return !!k && !!voice.room && voice.key === k; };

/** Join the table's voice and cameras. manual: they asked for it, so say why when it fails. */
export async function connect(manual: boolean, quiet = false) {
  const k = seatKey();
  if (busy || !k) return;
  busy = true;
  try { await voice.join(k, { mic: !quiet, cam: !quiet }); error = ''; } catch (e: any) { error = e?.message ?? 'Voice is unavailable'; if (manual) say(`Voice and cameras couldn't connect: ${error}`); }
  busy = false;
}
export async function toggle(what: 'mic' | 'cam') {
  if (!live()) { await connect(true, bridge.quiet); if (!live()) return; if (!bridge.quiet) return; }
  if (what === 'mic') { const want = !voice.micOn; await voice.setMic(want); if (want && !voice.micOn) say('Your microphone did not start. Allow it for this site in your browser, then try again.'); }
  else { const want = !voice.camOn; await voice.setCamera(want); if (want && !voice.camOn) say('Your camera did not start. Allow it for this site in your browser, then try again.'); }
}
export function avButton(what: 'mic' | 'cam') {
  const on = live() && (what === 'mic' ? voice.micOn : voice.camOn), n = what === 'mic' ? 'Mic' : 'Camera';
  return `<button data-a="${what}" class="${on ? '' : 'off'}${live() ? '' : ' down'}" aria-pressed="${on}" aria-label="${n} ${on ? 'on' : 'off'}"${live() ? '' : ` title="${error ? esc(error) : 'Not connected. Tap to connect.'}"`}>${icon(what, !on)}<span>${n} ${on ? 'on' : 'off'}</span></button>`;
}
