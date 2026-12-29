/** Every sound is made in code. Browsers only allow sound after a tap, so the first tap turns it on. */
import { av } from './launcher-av.js';

const KEY = 'thunderputt-sound';
let ac: AudioContext | null = null;
let out: GainNode | null = null;
let on = localStorage.getItem(KEY) !== '0';
addEventListener('pointerdown', () => { try { if (!ac) { ac = new AudioContext(); out = ac.createGain(); out.connect(ac.destination); } void ac.resume(); } catch { /* no sound here */ } }, true);

function ready() {
  if (!on || !ac || !out || ac.state !== 'running') return false;
  out.gain.value = av.get().gameVolume / 80;
  return true;
}
function noise(loud: number, pitch: number, secs: number, q = 1.5) {
  if (loud < 0.03 || !ready()) return;
  const n = Math.floor(ac!.sampleRate * secs), buf = ac!.createBuffer(1, n, ac!.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp((-i / n) * 6);
  const src = ac!.createBufferSource(), band = ac!.createBiquadFilter(), g = ac!.createGain();
  src.buffer = buf; band.type = 'bandpass'; band.frequency.value = pitch; band.Q.value = q; g.gain.value = Math.min(1, loud);
  src.connect(band).connect(g).connect(out!); src.start();
}
function tone(hz: number, at: number, secs: number, loud = 0.16, type: OscillatorType = 'sine') {
  if (!ready()) return;
  const o = ac!.createOscillator(), g = ac!.createGain(), t = ac!.currentTime + at;
  o.type = type; o.frequency.value = hz;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(loud, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0008, t + secs);
  o.connect(g).connect(out!); o.start(t); o.stop(t + secs);
}

export const sound = {
  get on() { return on; },
  toggle() { on = !on; localStorage.setItem(KEY, on ? '1' : '0'); },
  putt: (p: number) => noise(0.3 + p * 0.7, 1900, 0.07, 3),
  wall: (v: number) => noise(v / 7, 700, 0.09),
  land: (v: number) => noise(v / 8, 260, 0.1),
  cup: () => { noise(0.6, 1400, 0.06, 4); [0, 0.09, 0.16, 0.21].forEach((t, i) => tone(520 - i * 60, t, 0.1, 0.1, 'triangle')); },
  /** v: 1 for water, 0 for over the edge. */
  out: (v: number) => noise(0.8, v ? 520 : 200, 0.5, 0.7),
  bump: () => { tone(740, 0, 0.12, 0.16, 'square'); tone(1110, 0.03, 0.12, 0.1, 'square'); },
  boost: () => noise(0.5, 900, 0.3, 0.8),
  pop: () => tone(300, 0, 0.18, 0.2),
  suck: () => tone(180, 0, 0.3, 0.2),
  good: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.09, 0.5, 0.13, 'triangle')),
  boom: () => { noise(1, 90, 1.6, 0.4); noise(0.9, 2600, 0.12, 0.5); },
};
