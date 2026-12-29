// @ts-nocheck
import * as THREE from 'three';
// Scenery for the nine maps. Every prop is built from simple shapes and merged into a few big meshes.
const T = THREE, PI = Math.PI;
const M4 = new T.Matrix4(), Q = new T.Quaternion(), EU = new T.Euler(), V3 = (x, y, z) => new T.Vector3(x, y, z);
const cache = {}, geo = (k, f) => cache[k] ||= (g => g.index ? g.toNonIndexed() : g)(f());
const G = {
  box: () => geo('box', () => new T.BoxGeometry(1, 1, 1)), cyl: (n = 8) => geo('cyl' + n, () => new T.CylinderGeometry(1, 1, 1, n)), cone: (n = 7) => geo('cone' + n, () => new T.ConeGeometry(1, 1, n)),
  tap: (k = .6, n = 8) => geo('tap' + k + n, () => new T.CylinderGeometry(k, 1, 1, n)), ball: (d = 1) => geo('ico' + d, () => new T.IcosahedronGeometry(1, d)), dome: () => geo('dome', () => new T.SphereGeometry(1, 20, 8, 0, PI * 2, 0, PI / 2)), torus: (r = .2, n = 20) => geo('tor' + r + n, () => new T.TorusGeometry(1, r, 6, n)), tri: () => geo('tri', () => new T.CylinderGeometry(1, 1, 1, 3))
};
// Collects shapes by material and turns them into one mesh each.
class Bin {
  constructor() { this.b = {}; this.stack = [new T.Matrix4()]; }
  at(x, y, z, ry = 0, s = 1) { this.stack.push(this.stack.at(-1).clone().multiply(new T.Matrix4().compose(V3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(0, ry, 0)), typeof s === 'number' ? V3(s, s, s) : V3(...s)))); return this; }
  pop() { this.stack.pop(); return this; }
  put(g, color, x, y, z, sx, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0, mat = 'matte', k = 1) {
    const m = this.stack.at(-1).clone().multiply(M4.compose(V3(x, y, z), Q.setFromEuler(EU.set(rx, ry, rz)), V3(sx, sy, sz))), n3 = new T.Matrix3().getNormalMatrix(m), c = new T.Color(color).multiplyScalar(k), o = this.b[mat] ||= { p: [], n: [], c: [] }, P = g.attributes.position, N = g.attributes.normal, v = V3();
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(m); o.p.push(v.x, v.y, v.z); v.fromBufferAttribute(N, i).applyMatrix3(n3).normalize(); o.n.push(v.x, v.y, v.z); o.c.push(c.r, c.g, c.b); } return this;
  }
  box(c, x, y, z, w, h, d, o = {}) { return this.put(G.box(), c, x, y + h / 2, z, w, h, d, o.rx, o.ry, o.rz, o.m, o.k); }
  cyl(c, x, y, z, r, h, o = {}) { return this.put(o.tap ? G.tap(o.tap, o.n || 8) : G.cyl(o.n || 10), c, x, y + h / 2, z, r, h, r, o.rx, o.ry, o.rz, o.m, o.k); }
  cone(c, x, y, z, r, h, o = {}) { return this.put(G.cone(o.n || 7), c, x, y + h / 2, z, r, h, r, o.rx, o.ry, o.rz, o.m, o.k); }
  ball(c, x, y, z, r, o = {}) { return this.put(G.ball(o.d ?? 1), c, x, y, z, r, o.h || r, o.w || r, o.rx, o.ry, o.rz, o.m, o.k); }
  build(mats, parent, shadow = true) { for (const k in this.b) { const o = this.b[k], g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(o.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(o.n, 3)); g.setAttribute('color', new T.Float32BufferAttribute(o.c, 3)); const m = new T.Mesh(g, mats[k]); m.castShadow = shadow && k !== 'glow'; m.receiveShadow = k !== 'glow'; parent.add(m); } this.b = {}; }
}
const pick = (r, a) => a[r() * a.length | 0];

// Each prop: draw(bin, random). `clear` keeps it off the lane, `n` is how many, `near` hugs the lane.
const P = {
  oak: (b, r) => { const h = 1.2 + r() * .8; b.cyl('#6b4528', 0, 0, 0, .16, h, { tap: .7 }); const c = pick(r, ['#3f9b3c', '#57b045', '#2f8a45', '#7cc14a']); for (let i = 0; i < 5; i++) b.ball(c, (r() - .5) * 1.1, h + .3 + r() * .7, (r() - .5) * 1.1, .55 + r() * .35, { ry: r() * 6 }); },
  birch: (b, r) => { b.cyl('#efe9dc', 0, 0, 0, .1, 2, { tap: .7 }); for (let i = 0; i < 4; i++) b.ball(pick(r, ['#ffcf4a', '#f7a93b', '#ffe07a']), (r() - .5) * .7, 1.9 + r() * .9, (r() - .5) * .7, .45 + r() * .2); },
  bush: (b, r) => { for (let i = 0; i < 3; i++) b.ball(pick(r, ['#3c8f3f', '#4fa647']), (r() - .5) * .8, .2, (r() - .5) * .5, .32 + r() * .14); },
  flowers: (b, r) => { const c = pick(r, ['#ff5d7a', '#ffd23f', '#ffffff', '#b76bff', '#ff8a3d']); for (let i = 0; i < 9; i++) { const x = (r() - .5) * 1.1, z = (r() - .5) * 1.1; b.cyl('#3c8f3f', x, 0, z, .02, .22, { n: 4 }); b.ball(c, x, .26, z, .07, { d: 0 }); } },
  umbrella: (b, r) => { const c = pick(r, ['#e8453c', '#2f7ed8', '#ffb52e']); b.cyl('#efe9dc', 0, 0, 0, .04, 1.9); b.cone(c, 0, 1.7, 0, 1.05, .45, { n: 8 }); b.cyl('#fff6e6', 0, .6, 0, .5, .06, { n: 14 }); b.cyl('#8a5a34', .75, 0, 0, .18, .36); b.cyl('#8a5a34', -.75, 0, 0, .18, .36); },
  cottage: (b, r) => { b.box('#f3e6cd', 0, 0, 0, 2.6, 1.5, 2); for (const s of [-1, 1]) b.box('#b5452f', 0, 1.52, s * .56, 2.9, .14, 1.55, { rx: s * .72 }); b.box('#7a4b2a', 0, 0, 1.01, .5, .95, .06); for (const x of [-.8, .8]) b.box('#ffe9a8', x, .65, 1.01, .42, .42, .05, { m: 'glow', k: .9 }); b.box('#9a5a44', .8, 1.7, 0, .3, .9, .3); },
  lamp: (b, r) => { b.cyl('#22262e', 0, 0, 0, .05, 1.7); b.ball('#fff0c0', 0, 1.8, 0, .15, { m: 'glow', k: 2.2 }); },
  fence: (b) => { for (let i = -3; i <= 3; i++) { b.box('#fdfaf2', i * .3, 0, 0, .12, .62, .05); } b.box('#fdfaf2', 0, .18, 0, 2.1, .07, .04); b.box('#fdfaf2', 0, .42, 0, 2.1, .07, .04); },

  ac: (b, r) => { b.box('#aeb6c4', 0, 0, 0, 1, .7, .8); b.cyl('#3a4152', 0, .7, 0, .3, .08, { n: 14 }); b.box('#7c869a', 0, .1, .41, .8, .45, .03); },
  tank: (b, r) => { for (const [x, z] of [[-.45, -.45], [.45, -.45], [-.45, .45], [.45, .45]]) b.box('#4a3b36', x, 0, z, .09, 1.2, .09); b.cyl('#8a5a3c', 0, 1.2, 0, .75, 1.3, { n: 12 }); b.cone('#5a4038', 0, 2.5, 0, .85, .55, { n: 12 }); },
  antenna: (b, r) => { b.cyl('#c9ced8', 0, 0, 0, .05, 3.2, { m: 'metal' }); b.box('#c9ced8', 0, 2.2, 0, .9, .04, .04); b.box('#c9ced8', 0, 1.7, 0, .6, .04, .04); b.ball('#ff3b30', 0, 3.25, 0, .08, { m: 'glow', k: 4 }); },
  planter: (b, r) => { b.box('#e9e4da', 0, 0, 0, 1.5, .4, .5); for (let i = -1; i < 2; i++) b.ball('#3fa060', i * .45, .55, 0, .3); },
  board: (b, r) => { const c = pick(r, ['#ff4f8b', '#31d0ff', '#ffb02e', '#8dff6a']); b.box('#20242f', -.8, 0, 0, .08, 1.3, .08); b.box('#20242f', .8, 0, 0, .08, 1.3, .08); b.box('#141722', 0, 1.2, 0, 2.5, 1.3, .12); for (const y of [1.24, 2.4]) b.box(c, 0, y, .08, 2.4, .05, .04, { m: 'glow', k: 2.6 }); for (const x of [-1.2, 1.2]) b.box(c, x, 1.24, .08, .05, 1.2, .04, { m: 'glow', k: 2.6 }); b.ball(c, -.55, 1.85, .1, .3, { m: 'glow', k: 1.5, w: .05 }); b.box(c, .4, 1.95, .1, .9, .12, .04, { m: 'glow', k: 1.4 }); b.box('#ffffff', .4, 1.65, .1, .7, .08, .04, { m: 'glow', k: 1 }); },
  skylight: (b, r) => { b.box('#e6e8ee', 0, 0, 0, 1.5, .2, 1); b.box('#ffd98a', 0, .2, 0, 1.3, .1, .8, { m: 'glow', k: 1.3 }); },

  pylon: (b, r) => { const c = pick(r, ['#ff2bd6', '#22e6ff', '#9b5cff', '#ffe14d']), h = 1.4 + r() * 2.6; b.box('#120b2a', 0, 0, 0, .7, h, .7); for (let y = .3; y < h; y += .5) b.box(c, 0, y, 0, .74, .05, .74, { m: 'glow', k: 2.4 }); b.box(c, 0, h, 0, .5, .06, .5, { m: 'glow', k: 2.8 }); },
  cabinet: (b, r) => { const c = pick(r, ['#ff2bd6', '#22e6ff', '#ffe14d', '#7dff5a']); b.box('#1a1038', 0, 0, 0, .9, 1.9, .8); b.box(c, 0, 1.05, .41, .7, .55, .03, { m: 'glow', k: 1.5 }); b.box(c, 0, 1.68, .42, .8, .18, .04, { m: 'glow', k: 2.6 }); b.box('#2c1c58', 0, .78, .55, .84, .1, .4, { rx: .2 }); b.ball('#ff3b5c', -.18, .95, .58, .06, { m: 'glow', k: 2 }); b.ball('#ffe14d', .12, .93, .58, .05, { m: 'glow', k: 2 }); },
  ring: (b, r) => { const c = pick(r, ['#ff2bd6', '#22e6ff', '#ffe14d']); b.put(G.torus(.05, 32), c, 0, 1.9, 0, 1.3, 1.3, 1.3, 0, r() * 3, 0, 'glow', 2.4); b.cyl('#120b2a', 0, 0, 0, .3, .6); },
  cube: (b, r) => { const c = pick(r, ['#ff2bd6', '#22e6ff', '#9b5cff']), y = 1.4 + r() * 2; b.box('#160d33', 0, y, 0, .6, .6, .6, { ry: r() * 3, rx: .5 }); b.put(G.ball(0), c, 0, y + .3, 0, .24, .24, .24, 0, 0, 0, 'glow', 2.6); },

  palm: (b, r) => { const h = 2.2 + r() * 1; let x = 0; for (let i = 0; i < 6; i++) { b.cyl(i % 2 ? '#a97c50' : '#93683f', x, i * h / 6, 0, .13 - i * .008, h / 6 + .03, { rz: -.12, n: 7 }); x += .05 + i * .02; } for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28 + r(), c = i % 2 ? '#2fa35a' : '#46bd63'; b.at(x, h, 0, a); b.box(c, .5, .02, 0, 1, .04, .32, { rz: -.05 }); b.box(c, 1.22, -.16, 0, .7, .035, .24, { rz: -.55 }); b.pop(); } b.ball('#6b4226', x + .12, h - .1, .1, .1); b.ball('#6b4226', x - .1, h - .1, -.08, .1); },
  isle: (b, r) => { b.ball('#f0d9a0', 0, -.25, 0, 2, { h: .42, d: 2, w: 1.7 }); b.at(.2, .1, .1, r() * 6); P.palm(b, r); b.pop(); if (r() > .4) { b.at(-.8, .1, -.4, r() * 6, .8); P.palm(b, r); b.pop(); } b.ball('#8c8a84', .9, .1, .7, .25, { d: 0 }); },
  barrels: (b, r) => { for (const [x, z] of [[0, 0], [.55, .1], [.2, .5]]) { b.cyl('#8f5a30', x, -.35, z, .24, .95, { n: 10 }); for (const y of [-.1, .35]) b.cyl('#3c3c40', x, y, z, .252, .05, { n: 10 }); } b.box('#7a4b28', -.7, -.35, .2, .7, .95, .6); },
  chest: (b, r) => { b.box('#7a4522', 0, -.35, 0, 1.6, .5, 1.2); b.box('#8c5126', 0, .15, 0, .9, .4, .55); b.box('#e0a92e', 0, .15, .28, .1, .4, .02, { m: 'metal' }); for (let i = 0; i < 9; i++) b.ball('#ffc93c', (r() - .5) * .7, .58, (r() - .5) * .35, .1, { m: 'metal', d: 0 }); b.box('#8c5126', 0, .6, -.3, .9, .4, .1, { rx: -.3 }); },
  rock: (b, r) => { const c = pick(r, ['#8c8a84', '#77766f']); b.ball(c, 0, 0, 0, .7 + r() * .5, { d: 0, h: .5 + r() * .5, ry: r() * 6 }); b.ball(c, .7, -.05, .3, .4, { d: 0, ry: 2 }); },
  ship: (b) => { b.box('#6b3f22', 0, -.3, 0, 6, 1.4, 2.2); b.box('#7d4c2a', 0, 1.1, 0, 6.3, .25, 2.4); b.box('#6b3f22', -2.6, 1.2, 0, 1.6, 1, 2.2); b.cone('#6b3f22', 3, -.3, 0, 1.1, 1.6, { n: 4, rz: -1.2, ry: .78 }); b.box('#f2c14e', 0, .9, 1.12, 6, .08, .03, { m: 'metal' }); for (const x of [-1.6, .2, 1.8]) { b.cyl('#5a3a22', x, 1.2, 0, .09, 4.6); for (const [y, w] of [[2.2, 2.3], [3.9, 1.7]]) { b.box('#f7efe0', x + .15, y, 0, .06, 1.3, w); b.box('#5a3a22', x, y + 1.3, 0, .08, .08, w + .2); } } b.box('#17181d', .2, 5.8, .35, .03, .45, .7); for (let i = -2; i < 3; i++) b.box('#ffd98a', i, .35, 1.11, .28, .28, .04, { m: 'glow', k: 1 }); },

  pine: (b, r) => { const h = 1.8 + r() * 1.6, c = pick(r, ['#1f5c4d', '#2a6f58', '#1b4f4a']); b.cyl('#4a3426', 0, 0, 0, .12, .5); for (let i = 0; i < 4; i++) { const y = .3 + i * h / 4.6, q = .85 - i * .18; b.cone(c, 0, y, 0, q, h / 2.6, { n: 8, ry: i }); b.cone('#f4fbff', 0, y + h / 2.6 * .5, 0, q * .56, h / 2.6 * .53, { n: 8, ry: i }); } },
  ice: (b, r) => { for (let i = 0; i < 4; i++) b.cone(pick(r, ['#a9e4ff', '#7fd0ff', '#d6f5ff']), (r() - .5) * .9, 0, (r() - .5) * .9, .2 + r() * .15, .8 + r() * 1.4, { n: 5, rx: (r() - .5) * .5, rz: (r() - .5) * .5, m: 'metal' }); },
  igloo: (b) => { b.put(G.dome(), '#eef8ff', 0, 0, 0, 1.3, 1.15, 1.3); b.cyl('#dcefff', 0, 0, 1.2, .5, .9, { rx: PI / 2, n: 12 }); b.ball('#1f3550', 0, .35, 1.62, .34, { w: .06 }); },
  snowman: (b, r) => { b.ball('#fff', 0, .35, 0, .45, { d: 2 }); b.ball('#fff', 0, .95, 0, .33, { d: 2 }); b.ball('#fff', 0, 1.4, 0, .24, { d: 2 }); b.cone('#ff8a3d', 0, 1.36, .3, .05, .26, { rx: PI / 2 }); b.cyl('#23262e', 0, 1.6, 0, .2, .25); b.cyl('#23262e', 0, 1.58, 0, .32, .04); b.put(G.torus(.25, 12), '#d8344a', 0, 1.18, 0, .23, .23, .23, PI / 2); b.ball('#111', -.08, 1.46, .22, .03); b.ball('#111', .08, 1.46, .22, .03); },
  cabin: (b, r) => { for (let i = 0; i < 6; i++) b.box(i % 2 ? '#7a4e2e' : '#8a5a36', 0, i * .24, 0, 2.4, .24, 1.8); for (const s of [-1, 1]) b.box('#f4fbff', 0, 1.5, s * .52, 2.8, .2, 1.45, { rx: s * .75 }); for (const x of [-.65, .65]) b.box('#ffcf70', x, .6, .92, .45, .45, .04, { m: 'glow', k: 1.8 }); b.box('#5c6470', .7, 1.8, 0, .3, .8, .3); },

  basalt: (b, r) => { for (let i = 0; i < 6; i++) { const h = .5 + r() * 2; b.cyl(pick(r, ['#2c2629', '#3a3134', '#241f22']), (i % 3 - 1) * .5 + r() * .1, -.35, (i / 3 | 0) * .55, .32, h, { n: 6 }); } },
  crystal: (b, r) => { for (let i = 0; i < 4; i++) b.cone(pick(r, ['#ff7a1f', '#ffb02e', '#ff4a1c']), (r() - .5) * .8, -.3, (r() - .5) * .8, .15, .8 + r(), { n: 5, rx: (r() - .5) * .7, rz: (r() - .5) * .7, m: 'glow', k: 1.4 }); b.ball('#2c2629', 0, -.3, 0, .7, { d: 0, h: .4 }); },
  furnace: (b, r) => { b.cyl('#4a4348', 0, -.35, 0, .9, 2.8, { n: 12, tap: .75 }); b.cyl('#d9a02c', 0, .6, 0, .87, .14, { n: 12 }); b.cyl('#d9a02c', 0, 1.7, 0, .78, .14, { n: 12 }); b.box('#ff8a2a', 0, 0, .78, .5, .5, .2, { m: 'glow', k: 2.4 }); b.cyl('#ff8a2a', 0, 2.42, 0, .55, .05, { n: 12, m: 'glow', k: 2 }); },
  pipes: (b, r) => { for (const x of [-.4, .1, .55]) b.cyl('#8d6a4c', x, -.35, 0, .15, 1.6 + r() * 1.6, { m: 'metal' }); b.cyl('#8d6a4c', -.9, .9, 0, .13, 1.9, { rz: PI / 2, m: 'metal' }); b.put(G.torus(.18, 16), '#e2492f', .1, .8, .25, .22); },
  crane: (b, r) => { b.box('#d9a02c', 0, -.35, 0, .35, 4.6, .35); b.box('#d9a02c', 1.1, 4.05, 0, 3.2, .28, .28); b.cyl('#30282a', 2.3, 2.6, 0, .02, 1.5); b.box('#4a4348', 2.3, 2.1, 0, .6, .5, .6); b.box('#ff8a2a', 2.3, 2.55, 0, .5, .08, .5, { m: 'glow', k: 2 }); },

  deadtree: (b, r) => { const c = '#231d2b'; b.cyl(c, 0, 0, 0, .17, 1.6, { tap: .5 }); for (let i = 0; i < 6; i++) { b.at(0, .9 + i * .16, 0, i * 1.9 + r()); b.cyl(c, .35, .1, 0, .06, 1, { tap: .3, rz: -1 + r() * .4, n: 5 }); b.cyl(c, .85, .5, 0, .03, .6, { tap: .3, rz: -.3 + r() * .6, n: 4 }); b.pop(); } },
  tomb: (b, r) => { const c = pick(r, ['#7f869b', '#6d7488']); b.box(c, 0, 0, 0, .6, .7, .16, { rz: (r() - .5) * .2 }); b.cyl(c, 0, .62, 0, .3, .16, { rx: PI / 2, n: 14 }); b.box('#4c5266', 0, .45, .085, .3, .05, .01); b.box('#4c5266', 0, .32, .085, .22, .05, .01); b.box('#2c3a33', 0, 0, .5, .6, .06, .9); },
  pumpkin: (b, r) => { for (let i = 0; i < 3; i++) { const x = (i - 1) * .55, s = .26 + r() * .12, z = r() * .4; b.ball('#ff8126', x, s * .8, z, s, { h: s * .85, d: 2 }); b.cyl('#4c6b2f', x, s * 1.5, z, .04, .12); if (i % 2 === 0) { b.put(G.tri(), '#ffe27a', x - s * .35, s, z + s * .88, s * .2, .04, s * .2, PI / 2, 0, 0, 'glow', 2.4); b.put(G.tri(), '#ffe27a', x + s * .35, s, z + s * .88, s * .2, .04, s * .2, PI / 2, 0, 0, 'glow', 2.4); b.box('#ffe27a', x, s * .45, z + s * .87, s * .9, s * .16, .04, { m: 'glow', k: 2.4 }); } } },
  lantern: (b, r) => { b.cyl('#15131c', 0, 0, 0, .05, 1.8); b.box('#15131c', .22, 1.72, 0, .5, .05, .05); b.box('#ffb84d', .42, 1.4, 0, .17, .24, .17, { m: 'glow', k: 2.6 }); b.cone('#15131c', .42, 1.64, 0, .17, .12, { n: 4 }); },
  mansion: (b) => { const c = '#2a2740', d = '#1c1a2e'; b.box(c, 0, 0, 0, 7, 4, 3); b.box(c, -3.4, 0, .6, 2, 6, 2.2); b.box(c, 3.2, 0, .4, 2.2, 5, 2.4); b.cone(d, -3.4, 6, .6, 1.8, 2.6, { n: 4, ry: PI / 4 }); b.cone(d, 3.2, 5, .4, 1.9, 2, { n: 4, ry: PI / 4 }); for (const s of [-1, 1]) b.box(d, 0, 4, s * .75, 5, .2, 2.2, { rx: s * .7 }); for (const [x, y, z] of [[-3.4, 4.2, 1.72], [-3.4, 2, 1.72], [-1.6, 2.4, 1.52], [0, 2.4, 1.52], [1.5, 2.4, 1.52], [3.2, 3.4, 1.62], [3.2, 1.4, 1.62], [-1.6, .8, 1.52]]) b.box('#ffc861', x, y, z, .5, .85, .04, { m: 'glow', k: 1.7 }); b.box('#0e0d18', .7, 0, 1.52, .9, 1.6, .05); },
  iron: (b) => { for (let i = -4; i <= 4; i++) { b.cyl('#15131c', i * .25, 0, 0, .025, .95, { n: 5 }); b.cone('#15131c', i * .25, .95, 0, .05, .14, { n: 4 }); } b.box('#15131c', 0, .2, 0, 2.1, .04, .04); b.box('#15131c', 0, .8, 0, 2.1, .04, .04); },

  jungle: (b, r) => { const h = 2 + r() * 1.5; b.cyl('#5a4630', 0, 0, 0, .2, h, { tap: .7 }); for (let i = 0; i < 5; i++) { b.at(0, 0, 0, i * 1.26); b.cyl('#5a4630', .2, 0, 0, .09, .6, { rz: .7, tap: .5 }); b.pop(); } for (let i = 0; i < 5; i++) b.ball(pick(r, ['#1f7a48', '#2b9152', '#186640']), (r() - .5) * 1.8, h + r() * .5, (r() - .5) * 1.8, .8, { h: .42 }); for (let i = 0; i < 3; i++) b.cyl('#4aa04a', (r() - .5) * 1.4, h - 1.1, (r() - .5) * 1.4, .02, 1.1, { n: 4 }); },
  fern: (b, r) => { for (let i = 0; i < 7; i++) { b.at(0, 0, 0, i * .9 + r()); b.box(i % 2 ? '#3aa85a' : '#2f9150', .32, .18, 0, .7, .03, .18, { rz: .5 }); b.pop(); } },
  head: (b, r) => { const c = '#8b8d76'; b.box(c, 0, 0, 0, 1, 1.7, .9); b.box('#7a7c66', 0, 1.15, .48, 1.06, .22, .14); b.box('#9b9d86', 0, .7, .5, .24, .5, .24); for (const x of [-.27, .27]) b.box('#5dffb0', x, .98, .46, .2, .12, .05, { m: 'glow', k: 2 }); b.box('#5e604e', 0, .32, .46, .5, .14, .06); b.ball('#4f8a45', .3, 1.7, 0, .35, { h: .15 }); },
  column: (b, r) => { const h = .8 + r() * 2; b.cyl('#8b8d76', 0, 0, 0, .42, .2); b.cyl('#9b9d86', 0, .2, 0, .3, h, { n: 10 }); if (r() > .5) b.box('#8b8d76', 0, h + .2, 0, .85, .2, .85); b.ball('#4f8a45', .2, .2, .25, .3, { h: .2 }); },
  torch: (b, r) => { b.cyl('#5a4630', 0, 0, 0, .06, 1.3); b.cyl('#3b3328', 0, 1.25, 0, .15, .18, { tap: 1 }); b.cone('#ffb02e', 0, 1.38, 0, .12, .42, { m: 'glow', k: 3 }); b.cone('#ff6a1f', .03, 1.36, .03, .16, .26, { m: 'glow', k: 2 }); },
  pyramid: (b) => { for (let i = 0; i < 6; i++) b.box(i % 2 ? '#8b8d76' : '#9b9d86', 0, i * .9, 0, 9 - i * 1.4, .92, 9 - i * 1.4); b.box('#7a7c66', 0, 5.4, 0, 1.7, 1.3, 1.7); b.box('#5dffb0', 0, 5.6, .87, .6, .8, .04, { m: 'glow', k: 2 }); for (let i = 0; i < 18; i++) b.box('#a9ab93', 0, i * .3, 4.7 - i * .235, 1.5, .3, .3); },

  crater: (b, r) => { const s = .7 + r() * .9; b.put(G.torus(.22, 18), '#9da0a8', 0, 0, 0, s, s, s * .8, PI / 2); b.cyl('#63656d', 0, -.02, 0, s * .82, .06, { n: 18 }); },
  moonrock: (b, r) => { b.ball(pick(r, ['#8f929b', '#7d8089', '#a5a8b0']), 0, .1, 0, .35 + r() * .5, { d: 0, h: .3 + r() * .4, ry: r() * 6 }); },
  dome: (b, r) => { b.put(G.dome(), '#dfe6f2', 0, 0, 0, 1.7, 1.5, 1.7, 0, 0, 0, 'metal'); b.cyl('#b8c0cf', 0, 0, 0, 1.8, .3, { n: 20 }); b.box('#f08a24', 0, 0, 1.65, .8, 1, .4); b.box('#7fe0ff', 0, .55, 1.86, .5, .28, .03, { m: 'glow', k: 2 }); for (let i = 0; i < 5; i++) b.ball('#7fe0ff', Math.sin(i * .5 - 1) * 1.62, .75, Math.cos(i * .5 - 1) * 1.62 * (i === 2 ? .9 : 1), .1, { m: 'glow', k: 2 }); },
  solar: (b, r) => { b.cyl('#c9ced8', 0, 0, 0, .06, 1); b.box('#1b3f8f', 0, 1, 0, 2.2, .05, 1.1, { rx: .5, m: 'metal' }); for (const x of [-.55, 0, .55]) b.box('#e8ebf2', x, 1.01, 0, .03, .06, 1.1, { rx: .5 }); },
  rocket: (b) => { b.cyl('#eef1f7', 0, .8, 0, .75, 4, { n: 14 }); b.cone('#f0562c', 0, 4.8, 0, .75, 1.6, { n: 14 }); b.cyl('#23262e', 0, .4, 0, .5, .4, { n: 12, tap: 1 }); b.cyl('#f0562c', 0, 2.2, 0, .77, .3, { n: 14 }); b.ball('#7fe0ff', 0, 3.6, .72, .24, { m: 'glow', k: 1.6 }); for (let i = 0; i < 3; i++) { b.at(0, 0, 0, i * 2.09); b.box('#f0562c', .95, .1, 0, .6, 1.6, .1, { rz: .25 }); b.pop(); } },
  rover: (b, r) => { b.box('#e8ebf2', 0, .4, 0, 1.4, .35, .8); b.box('#f0a02c', .2, .75, 0, .6, .35, .6); for (const x of [-.5, 0, .5]) for (const z of [-.45, .45]) b.cyl('#2a2d36', x, .13, z, .2, .16, { rx: PI / 2, n: 10 }); b.cyl('#c9ced8', -.5, .7, 0, .02, .9); b.ball('#ff3b30', -.5, 1.62, 0, .06, { m: 'glow', k: 3 }); }
};
const SET = {
  mill: { list: [['oak', 22, 1.7], ['birch', 9, 1.6], ['bush', 16, .8], ['flowers', 26, .55], ['umbrella', 3, 1.6], ['fence', 9, .7], ['lamp', 5, .5], ['cottage', 3, 3.2]] },
  sky: { list: [['ac', 9, .9], ['planter', 8, .8], ['skylight', 5, 1], ['antenna', 5, .6], ['tank', 3, 1.4], ['board', 4, 1.6]], roof: true },
  neon: { list: [['pylon', 22, 1.1], ['cabinet', 12, .9], ['ring', 6, 1.7], ['cube', 14, 1]] },
  cove: { list: [['isle', 7, 3], ['barrels', 6, 1], ['rock', 10, 1.3], ['chest', 2, 1.3]], big: ['ship', 4.5] },
  frost: { list: [['pine', 34, 1.4], ['ice', 12, .9], ['snowman', 3, .7], ['igloo', 2, 2.2], ['cabin', 2, 2.4], ['lamp', 4, .5]] },
  magma: { list: [['basalt', 22, 1.1], ['crystal', 10, .9], ['furnace', 5, 1.6], ['pipes', 6, 1.4], ['crane', 2, 2]] },
  manor: { list: [['deadtree', 14, 1.4], ['tomb', 18, .8], ['pumpkin', 9, .8], ['lantern', 8, .6], ['iron', 9, .9]], big: ['mansion', 6] },
  temple: { list: [['jungle', 24, 1.8], ['fern', 30, .7], ['head', 4, 1], ['column', 10, .8], ['torch', 8, .5]], big: ['pyramid', 7.5] },
  moon: { list: [['crater', 18, 1.6], ['moonrock', 24, .8], ['dome', 3, 2.4], ['solar', 5, 1.4], ['rover', 2, 1.1]], big: ['rocket', 3] }
};
export const Props = { Bin, P, SET, G };
