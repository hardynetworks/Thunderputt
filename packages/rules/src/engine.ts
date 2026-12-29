// @ts-nocheck
// The typed face of this file is TP at the bottom. The geometry and physics inside are plain, terse maths.
// Thunderputt engine: turns a one-line hole recipe into 3D geometry, and rolls a ball over it.
// No drawing here, so the same code plays the game, runs the computer players and checks every hole.
const R = .11, CUP = .27, WALL = .3, TH = .17, PI = Math.PI, sin = Math.sin, cos = Math.cos;
const smooth = u => u * u * (3 - 2 * u), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]), norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, mad = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

/* Recipe words. Everything is built from where the last word left off.
   f6 forward 6 · f6^1 climb 1 smoothly · f3/1 climb 1 in a straight ramp · l90,3 r90,3 curve (degrees, radius; ^h climbs, ~.5 banks)
   cl cr square corner (cl,.5 cuts the outer corner) · w3 width now · w3,2 widen over 2 · o4 round room · e2 round green, ends the hole
   g2 gap to jump · loop1.1 loop the loop · n no side walls · N side walls again · x ends the hole with a flat wall
   !kind,t,ds,... puts something t to the right and ds ahead */
function build(recipe, o = {}) {
  let x = 0, z = 0, y = 0, a = -PI / 2, w = 2.2, s = 0, wl = true, wr = true, gap = false, low = 0;
  const S = [], F = [], G = [];
  const D = () => [cos(a), 0, sin(a)], Rt = () => [-sin(a), 0, cos(a)];
  const push = (l, r, c, u = [0, 1, 0]) => S.push({ l, r, c, u, s, a, w: len(sub(l, r)), gap, wl, wr });
  const here = (h = w / 2, up, tilt = 0) => { const r = Rt(), c = [x, y, z]; const l = mad(c, r, -h), q = mad(c, r, h); if (tilt > 0) l[1] += tilt; if (tilt < 0) q[1] -= tilt; push(l, q, c, up); };
  const words = recipe.trim().split(/\s+/); here();
  for (const word of words) {
    const m = /^(!?[a-zA-Z]+)(.*)$/.exec(word); if (!m) throw Error('word ' + word); let [, k, rest] = m;
    if (k[0] === '!') { const p = rest.split(',').slice(1).map(v => v === '' ? undefined : isNaN(+v) ? v : +v); const t = p[0] || 0, ds = p[1] || 0, d = D(), r = Rt(); F.push({ k: k.slice(1), x: x + r[0] * t + d[0] * ds, z: z + r[2] * t + d[2] * ds, y, a, s: s + ds, w, t, p: p.slice(2) }); continue; }
    const h = +(/\^(-?[\d.]+)/.exec(rest)?.[1] || 0), lin = /\/(-?[\d.]+)/.exec(rest)?.[1], b = +(/~(-?[\d.]+)/.exec(rest)?.[1] || 0), nums = rest.replace(/[\^/~]-?[\d.]+/g, '').split(',').map(Number);
    const go = (L, n, each) => { const x0 = x, y0 = y, z0 = z, s0 = s, d = D(); for (let i = 1; i <= n; i++) { const u = i / n; x = x0 + d[0] * L * u; z = z0 + d[2] * L * u; y = y0 + (lin != null ? +lin * u : h * smooth(u)); s = s0 + L * u; each(u); } };
    if (k === 'f') { const L = nums[0], n = Math.ceil(L / .34); go(L, n, () => here()); }
    else if (k === 'l' || k === 'r') {
      const q = k === 'r' ? 1 : -1, ang = nums[0] * PI / 180, rad = nums[1] || 2.5, c0 = [x, z], a0 = a, y0 = y, s0 = s, rt = Rt(), cx = x + rt[0] * rad * q, cz = z + rt[2] * rad * q, n = Math.ceil(ang * (rad + w / 2) / .36);
      for (let i = 1; i <= n; i++) { const u = i / n, e = Math.min(1, u * 4, (1 - u) * 4); a = a0 + q * ang * u; const rr = Rt(); x = cx - rr[0] * rad * q; z = cz - rr[2] * rad * q; y = y0 + (lin != null ? +lin * u : h * smooth(u)); s = s0 + ang * rad * u; here(w / 2, undefined, q * b * smooth(e)); }
    }
    else if (k === 'cl' || k === 'cr') {
      const q = k === 'cr' ? 1 : -1, cut = nums[0] || 0, d = D(), r = Rt(), P = [x, y, z], piv = mad(P, r, q * w / 2), out = mad(P, r, -q * w / 2), far = mad(mad(out, d, w), r, q * w);
      const pts = [out, mad(out, d, w * (1 - cut))]; if (cut) pts.push(mad(far, r, -q * w * (1 - cut))); else pts.push(); pts.push(far); let s0 = s; const tot = pts.length - 1;
      for (let j = 0; j < tot; j++) { const n = Math.max(1, Math.ceil(len(sub(pts[j + 1], pts[j])) / .4)); for (let i = 1; i <= n; i++) { const e = mad(pts[j], sub(pts[j + 1], pts[j]), i / n), u = (j + i / n) / tot; s = s0 + w * u; a += 0; const c = mad(e, sub(piv, e), .5); if (j === tot - 1 && i === n) a += q * PI / 2; q > 0 ? push(e, [...piv], c) : push([...piv], e, c); } }
      x = piv[0] + (far[0] - piv[0]) / 2; z = piv[2] + (far[2] - piv[2]) / 2;
    }
    else if (k === 'w') { const w0 = w, w1 = nums[0], L = nums[1] || 0; if (L) { const n = Math.ceil(L / .34); go(L, n, u => { w = w0 + (w1 - w0) * smooth(u); here(); }); } else { w = w1; if (S.length === 1) S.length = 0; here(); } }
    else if (k === 'o' || k === 'e') {
      const Rm = nums[0], t0 = Math.asin(Math.min(1, w / 2 / Rm)), w2 = nums[1] || w, t1 = k === 'e' ? PI - .04 : PI - Math.asin(Math.min(1, w2 / 2 / Rm)), n = Math.ceil(Rm * (t1 - t0) / .34), d = D(), x0 = x, z0 = z, s0 = s, y0 = y, off = Rm * cos(t0);
      for (let i = 1; i <= n; i++) { const th = t0 + (t1 - t0) * i / n, f = off - Rm * cos(th); x = x0 + d[0] * f; z = z0 + d[2] * f; s = s0 + f; y = y0 + h * smooth(i / n); here(Rm * sin(th)); }
      if (k === 'e') { build.last = { x: x0 + d[0] * off, z: z0 + d[2] * off, s: s0 + off }; if (!F.some(f => f.k === 'cup')) F.push({ k: 'cup', ...build.last, y, a, w, t: 0, p: [] }); } else w = w2;
    }
    else if (k === 'g') { const L = nums[0], d = D(); S[S.length - 1].gap = true; x += d[0] * L; z += d[2] * L; y += h || +lin || 0; s += L; here(); }
    else if (k === 'loop') {
      const Rr = nums[0], q = nums[1] || 1, sh = (w + .42) * q, d = D(), r = Rt(), P = [x, y, z], n = Math.ceil(2 * PI * Rr / .2), s0 = s;
      for (let i = 1; i <= n; i++) { const ph = 2 * PI * i / n, c = mad(mad([P[0], P[1] + Rr * (1 - cos(ph)), P[2]], d, Rr * sin(ph)), r, sh * smooth(i / n)); s = s0 + 2 * PI * Rr * i / n; push(mad(c, r, -w / 2), mad(c, r, w / 2), c, [-d[0] * sin(ph), cos(ph), -d[2] * sin(ph)]); S[S.length - 1].loop = i < n; }
      x = P[0] + r[0] * sh; z = P[2] + r[2] * sh;
    }
    else if (k === 'n') { wl = wr = false; const q = S[S.length - 1]; q.wl = q.wr = false; }
    else if (k === 'nl') { wl = false; S[S.length - 1].wl = false; } else if (k === 'nr') { wr = false; S[S.length - 1].wr = false; }
    else if (k === 'N') { wl = wr = true; const q = S[S.length - 1]; q.wl = q.wr = true; }
    else if (k === 'x') { if (!F.some(f => f.k === 'cup')) { const d = D(); F.push({ k: 'cup', x: x - d[0] * 1.1, z: z - d[2] * 1.1, y, a, s: s - 1.1, w, t: 0, p: [] }); } }
    else if (k === 'up') { for (const q of [...S]) { q.l[1] += nums[0]; q.r[1] += nums[0]; q.c[1] += nums[0]; } for (const f of F) f.y += nums[0]; y += nums[0]; }
    else throw Error('word ' + word);
  }
  // Lift the hole so that its lowest lane sits on the ground.
  low = Math.min(...S.map(q => Math.min(q.l[1], q.r[1]))); for (const q of S) { q.l[1] -= low; q.r[1] -= low; q.c[1] -= low; } for (const f of F) f.y -= low;

  // Hills, bowls and ridges bend the floor.
  const bends = F.filter(f => f.k === 'hill' || f.k === 'ridge' || f.k === 'mesa');
  const H = (px, pz, ps) => { let v = 0; for (const f of bends) { const [r, hh] = f.p; if (f.k === 'ridge') { const d = Math.abs(ps - f.s); if (d < r) v += hh * (cos(PI * d / r) + 1) / 2; } else if (Math.abs(ps - f.s) < r + 3) { const d = Math.hypot(px - f.x, pz - f.z); if (f.k === 'hill') { if (d < r) v += hh * (cos(PI * d / r) + 1) / 2; } else { const top = f.p[2] ?? .45; v += hh * smooth(clamp((r - d) / (r * (1 - top)), 0, 1)); } } } return v; };
  const M = Math.max(2, Math.ceil(Math.max(...S.map(q => q.w)) / .46));
  const at = (q, u) => { const p = [q.l[0] + (q.r[0] - q.l[0]) * u, q.l[1] + (q.r[1] - q.l[1]) * u, q.l[2] + (q.r[2] - q.l[2]) * u]; if (!q.loop) p[1] += H(p[0], p[2], q.s); return p; };
  const rows = S.map(q => Array.from({ length: M + 1 }, (_, j) => at(q, j / M)));
  const tris = [], mats = [], T = (A, B, C, m) => { const n = cross(sub(B, A), sub(C, A)); if (len(n) < 1e-7) return; tris.push([A, B, C]); mats.push(m); };
  for (let i = 0; i < S.length - 1; i++) if (!S[i].gap) for (let j = 0; j < M; j++) { const A = rows[i][j], B = rows[i][j + 1], C = rows[i + 1][j], E = rows[i + 1][j + 1]; T(A, B, C, 0); T(B, E, C, 0); }

  // Side walls: runs of edge points, each with an outward direction.
  const runs = []; let run = null;
  const side = (key, on, q) => { run = null; for (let i = 0; i < S.length; i++) { const p = rows[i][key ? M : 0], live = S[i][on] && !S[i].gap; const prev = i && S[i - 1][on] && !S[i - 1].gap; if (prev && run) run.p.push({ p, u: S[i].u, s: S[i].s, loop: S[i].loop }); if (live) { if (!prev || !run) { run = { q, p: [{ p, u: S[i].u, s: S[i].s }] }; runs.push(run); } } else run = null; } };
  side(0, 'wl', -1); side(1, 'wr', 1);
  const cap = (i, q) => { if (S[i].w < .02) return; const r = rows[i], pts = q > 0 ? [...r] : [...r].reverse(); runs.push({ q: 1, cap: true, p: pts.reverse().map(p => ({ p, u: S[i].u, s: S[i].s })) }); };
  cap(0, 1); cap(S.length - 1, -1);
  for (const rn of runs) {
    rn.p = rn.p.filter((e, i, A) => !i || len(sub(e.p, A[i - 1].p)) > .012); const A = rn.p, N = A.length; if (N < 2) continue;
    for (let i = 0; i < N; i++) { const dirs = []; if (i) dirs.push(norm(sub(A[i].p, A[i - 1].p))); if (i < N - 1) dirs.push(norm(sub(A[i + 1].p, A[i].p))); const ns = dirs.map(d => norm(cross(d, A[i].u)).map(v => v * rn.q)); let n = ns.length > 1 ? norm([ns[0][0] + ns[1][0], ns[0][1] + ns[1][1], ns[0][2] + ns[1][2]]) : ns[0]; const k = Math.min(1.5, 1 / Math.max(.4, dot(n, ns[0]))); A[i].o = n.map(v => v * TH * k); }
    for (let i = 0; i < N - 1; i++) { const p = A[i], q = A[i + 1], p1 = mad(p.p, p.u, WALL), q1 = mad(q.p, q.u, WALL), p0 = mad(p.p, p.u, -.05), q0 = mad(q.p, q.u, -.05), po = mad(p1, p.o, 1), qo = mad(q1, q.o, 1); T(p0, q0, p1, 1); T(q0, q1, p1, 1); T(p1, q1, po, 2); T(q1, qo, po, 2); const p2 = mad(p0, p.o, 1), q2 = mad(q0, q.o, 1); T(p2, q2, po, 1); T(q2, qo, po, 1); }
  }
  const hole = { recipe, S, F, rows, M, runs, bends, H, low, holes: [], patches: [], cols: [], zones: [], outs: {}, theme: o.theme || '' };
  const lift = f => f.y + H(f.x, f.z, f.s); for (const f of F) f.gy = lift(f);
  place(hole);
  const cup = F.find(f => f.k === 'cup'); hole.cup = { x: cup.x, y: cup.gy, z: cup.z, s: cup.s }; hole.holes.unshift({ ...hole.cup, cup: true });
  // Tee: the ball starts .8 along the first lane.
  { const i = S.findIndex(q => q.s >= .8); hole.tee = { x: S[i].c[0], y: S[i].c[1] + R, z: S[i].c[2], a: S[0].a }; }
  // A grid over the triangles so that each step only checks what is near the ball.
  const n = tris.length, V = new Float64Array(n * 9), NN = new Float64Array(n * 4), grid = new Map(), CS = .8;
  tris.forEach((t, i) => { for (let j = 0; j < 9; j++) V[i * 9 + j] = t[j / 3 | 0][j % 3]; const m = norm(cross(sub(t[1], t[0]), sub(t[2], t[0]))); NN.set([...m, dot(m, t[0])], i * 4); const xs = t.map(p => p[0]), zs = t.map(p => p[2]); for (let gx = Math.floor((Math.min(...xs) - R) / CS); gx <= Math.floor((Math.max(...xs) + R) / CS); gx++) for (let gz = Math.floor((Math.min(...zs) - R) / CS); gz <= Math.floor((Math.max(...zs) + R) / CS); gz++) { const key = gx * 4096 + gz; let c = grid.get(key); c || grid.set(key, c = []); c.push(i); } });
  Object.assign(hole, { tris, mats, V, NN, grid, CS, g: o.g ?? 10, mu: o.mu ?? 1.5, ice: o.ice, len: S[S.length - 1].s });
  hole.minY = -.3; const X = S.flatMap(q => [q.l[0], q.r[0]]), Z = S.flatMap(q => [q.l[2], q.r[2]]); hole.box = [Math.min(...X), Math.min(...Z), Math.max(...X), Math.max(...Z), Math.max(...S.map(q => q.c[1]))];
  return hole;
}

// ---------- Things on the lane ----------
const axes = (a, tilt) => [[-sin(a), 0, cos(a)], [0, 1, 0], [cos(a), 0, sin(a)]]; // right, up, ahead
const boxCol = (f, dx, dy, dz, hx, hy, hz, extra) => { const A = axes(f.a), c = [f.x + A[0][0] * dx + A[2][0] * dz, f.gy + dy, f.z + A[0][2] * dx + A[2][2] * dz]; return { t: 'box', h: [hx, hy, hz], c, A, r: Math.hypot(hx, hy, hz), e: .62, f, ...extra }; };
function place(h) {
  for (const f of h.F) {
    const p = f.p, A = axes(f.a);
    const patch = (kind, w, l, more) => h.patches.push({ kind, x: f.x, z: f.z, y: f.gy, a: f.a, w, l, f, ...more });
    switch (f.k) {
      case 'cup': case 'hill': case 'ridge': case 'mesa': break;
      case 'post': h.cols.push({ t: 'cyl', c: [f.x, f.gy, f.z], rad: p[0] ?? .25, top: .7, e: .7, r: 1, f }); break;
      case 'bump': h.cols.push({ t: 'cyl', c: [f.x, f.gy, f.z], rad: p[0] ?? .34, top: .8, kick: p[1] ?? 3.4, e: .7, r: 1, f }); break;
      case 'block': { const g = { ...f, a: f.a + (p[2] || 0) * PI / 180 }; h.cols.push(boxCol(g, 0, .16, 0, (p[0] ?? 1) / 2, .2, (p[1] ?? .4) / 2)); break; }
      case 'arch': case 'mill': {
        const gw = f.k === 'mill' ? .85 : p[0] ?? .7, side = (f.w - gw) / 2, L = .55;
        for (const q of [-1, 1]) if (side > .02) h.cols.push(boxCol(f, q * (gw / 2 + side / 2), .55, 0, side / 2, .6, L)); h.cols.push(boxCol(f, 0, .95, 0, f.w / 2, .2, L));
        if (f.k === 'mill') { const om = p[0] ?? 1.1, hub = 1.78; f.hub = hub; f.pose = t => om * t + (p[1] || 0); for (let i = 0; i < 4; i++) h.cols.push({ t: 'box', h: [.14, .8, .045], e: .6, f, r: 2.6, rc: [f.x, f.gy + hub, f.z], mv: true, pose: t => { const th = f.pose(t) + i * PI / 2, up = [A[0][0] * sin(th), cos(th), A[0][2] * sin(th)], rt = [A[0][0] * cos(th), -sin(th), A[0][2] * cos(th)], o = [f.x - A[2][0] * .68, f.gy + hub, f.z - A[2][2] * .68]; return { c: mad(o, up, .85), A: [rt, up, A[2]] }; } }); }
        break;
      }
      case 'slide': { const w = p[0] ?? .8, amp = p[1] ?? Math.max(.1, (f.w - w) / 2), T = p[2] ?? 4; f.pose = t => amp * sin(2 * PI * t / T + (p[3] || 0)); h.cols.push({ t: 'box', h: [w / 2, .26, .24], e: .6, f, r: amp + w + .4, rc: [f.x, f.gy, f.z], mv: true, pose: t => ({ c: [f.x + A[0][0] * f.pose(t), f.gy + .27, f.z + A[0][2] * f.pose(t)], A }) }); break; }
      case 'spin': { const L = p[0] ?? 1.6, om = p[1] ?? 1.3; f.pose = t => om * t + (p[2] || 0); h.cols.push({ t: 'box', h: [L / 2, .15, .09], e: .6, f, r: L / 2 + .3, rc: [f.x, f.gy, f.z], mv: true, pose: t => ({ c: [f.x, f.gy + .2, f.z], A: axes(f.a + f.pose(t)) }) }, { t: 'cyl', c: [f.x, f.gy, f.z], rad: .17, top: .5, e: .6, r: 1, f }); break; }
      case 'pend': { const am = p[0] ?? .62, T = p[1] ?? 3.2, L = 2.7; f.len = L; f.pose = t => am * sin(2 * PI * t / T + (p[2] || 0)); h.cols.push({ t: 'ball', rad: .4, e: .75, f, r: 3.2, rc: [f.x, f.gy + .5, f.z], mv: true, pose: t => { const th = f.pose(t); return { c: [f.x + A[0][0] * L * sin(th), f.gy + L + .44 - L * cos(th), f.z + A[0][2] * L * sin(th)], A } } }); break; }
      case 'pist': { const w = p[0] ?? f.w, T = p[1] ?? 3.4; f.pose = t => { const u = sin(2 * PI * t / T + (p[2] || 0)); return clamp(.5 + u * 2.2, 0, 1); }; h.cols.push({ t: 'box', h: [w / 2, .3, .2], e: .5, f, r: w / 2 + .6, rc: [f.x, f.gy, f.z], mv: true, off: t => f.pose(t) < .1, pose: t => ({ c: [f.x, f.gy - .33 + .62 * f.pose(t), f.z], A }) }); break; }
      case 'sand': case 'ice': case 'water': patch(f.k, p[0] ?? 1.4, p[1] ?? 1.4); break;
      case 'boost': patch('boost', p[0] ?? .9, p[1] ?? 1, { a: f.a + (p[2] || 0) * PI / 180, v: p[3] ?? 8 }); break;
      case 'belt': patch('belt', p[0] ?? f.w, p[1] ?? 2, { a: f.a + (p[2] || 0) * PI / 180, v: p[3] ?? 2 }); break;
      case 'fan': h.zones.push({ kind: 'fan', x: f.x, z: f.z, y: f.gy, a: f.a, dir: f.a + (p[0] ?? 90) * PI / 180, str: p[1] ?? 3, w: p[2] ?? f.w, l: p[3] ?? 2, T: p[4], f }); break;
      case 'well': h.zones.push({ kind: 'well', x: f.x, z: f.z, y: f.gy, r: p[0] ?? 1.6, str: p[1] ?? 4, f }); break;
      case 'tube': h.holes.push({ x: f.x, y: f.gy, z: f.z, to: String(p[0] ?? 'a'), s: f.s, f }); break;
      case 'out': h.outs[String(p[0] ?? 'a')] = { x: f.x, y: f.gy, z: f.z, a: f.a + (p[1] || 0) * PI / 180, v: p[2] ?? 2.6, s: f.s, f }; break;
      default: throw Error('thing ' + f.k);
    }
  }
}

// ---------- Physics ----------
const inRect = (q, x, z) => { const dx = x - q.x, dz = z - q.z, u = -sin(q.a) * dx + cos(q.a) * dz, v = cos(q.a) * dx + sin(q.a) * dz; return Math.abs(u) < q.w / 2 && Math.abs(v) < q.l / 2; };
const newBall = h => ({ x: h.tee.x, y: h.tee.y, z: h.tee.z, vx: 0, vy: 0, vz: 0, still: 0, on: true, st: 'rest', safe: [h.tee.x, h.tee.y, h.tee.z], tube: null, qx: 0, qz: 0 });
const speed = p => .5 + Math.pow(p, 1.4) * 11.5;
function putt(b, ang, p) { const v = speed(p); b.vx = cos(ang) * v; b.vz = sin(ang) * v; b.vy = 0; b.st = 'roll'; b.still = 0; b.t = 0; b.from = [b.x, b.y, b.z]; b.safe = [b.x, b.y, b.z]; }
const cand = [];
function hit(b, nx, ny, nz, pen, e, fl, ux = 0, uy = 0, uz = 0) {
  b.x += nx * pen; b.y += ny * pen; b.z += nz * pen; const vn = (b.vx - ux) * nx + (b.vy - uy) * ny + (b.vz - uz) * nz;
  if (vn < 0) { const k = vn < -.75 || !fl ? 1 + e : 1; b.vx -= k * vn * nx; b.vy -= k * vn * ny; b.vz -= k * vn * nz; return -vn; } return 0;
}
function step(h, b, t, dt, ev) {
  if (b.st !== 'roll') return;
  b.t += dt;
  if (b.tube) { b.tube.k += dt / b.tube.T; if (b.tube.k >= 1) { const o = b.tube.o; b.x = o.x; b.y = o.y + R + .05; b.z = o.z; b.vx = cos(o.a) * o.v; b.vz = sin(o.a) * o.v; b.vy = 1; b.tube = null; ev?.pop?.(); } return; }
  let mu = h.mu, near = null;
  b.vy -= h.g * dt;
  if (b.on) for (const q of h.patches) if (Math.abs(b.y - q.y) < 1 && inRect(q, b.x, b.z)) {
    if (q.kind === 'sand') mu = h.mu * 5; else if (q.kind === 'ice') mu = h.mu * .12;
    else if (q.kind === 'water') { b.st = 'out'; b.why = 'water'; ev?.out?.('water'); return; }
    else if (q.kind === 'boost') { const v = b.vx * cos(q.a) + b.vz * sin(q.a); if (v < q.v) { b.vx += cos(q.a) * 34 * dt; b.vz += sin(q.a) * 34 * dt; ev?.boost?.(); } }
    else if (q.kind === 'belt') { const k = Math.min(1, 5 * dt); b.vx += (cos(q.a) * q.v - b.vx) * k; b.vz += (sin(q.a) * q.v - b.vz) * k; mu = 0; b.still = 0; }
  }
  for (const q of h.zones) if (Math.abs(b.y - q.y) < 1.2) {
    if (q.kind === 'fan') { if (inRect(q, b.x, b.z)) { const k = q.T ? Math.max(0, sin(2 * PI * t / q.T)) : 1; b.vx += cos(q.dir) * q.str * k * dt; b.vz += sin(q.dir) * q.str * k * dt; } }
    else { const dx = q.x - b.x, dz = q.z - b.z, d = Math.hypot(dx, dz); if (d < q.r && d > .02) { const k = q.str * (1 - d / q.r) * dt / d; b.vx += dx * k; b.vz += dz * k; } }
  }
  b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
  // Holes: the floor is missing inside the rim, so gravity, the rim and the cup wall do the work.
  for (const q of h.holes) { const dx = b.x - q.x, dz = b.z - q.z, d = Math.hypot(dx, dz); if (d < CUP + R && Math.abs(b.y - q.y) < .6) { if (d < CUP) near = q; if (b.y < q.y - .02 && d < CUP + .1) near = q; } }
  let on = false;
  if (near) {
    const dx = b.x - near.x, dz = b.z - near.z, d = Math.hypot(dx, dz) || 1e-6, ex = near.x + dx / d * CUP, ez = near.z + dz / d * CUP;
    if (b.y < near.y) { if (d > CUP - R) { hit(b, -dx / d, 0, -dz / d, d - (CUP - R), .3); ev?.rim?.(); } }
    else { const rx = b.x - ex, ry = b.y - near.y, rz = b.z - ez, l = Math.hypot(rx, ry, rz) || 1e-6; if (l < R) { hit(b, rx / l, ry / l, rz / l, R - l, .3); on = true; } }
    if (b.y < near.y - .17) { if (near.cup) { b.st = 'in'; b.vx = b.vz = 0; ev?.cup?.(); return; } const o = h.outs[near.to]; b.tube = { k: 0, T: clamp(Math.hypot(o.x - b.x, o.z - b.z) / 9, .5, 1.4), o, from: near }; ev?.suck?.(); return; }
  }
  const c = h.grid.get(Math.floor(b.x / h.CS) * 4096 + Math.floor(b.z / h.CS));
  if (c) {
    cand.length = 0;
    for (const i of c) { const N = h.NN, j = i * 4, pd = N[j] * b.x + N[j + 1] * b.y + N[j + 2] * b.z - N[j + 3]; if (pd > R || pd < -R) continue; if (near && h.mats[i] === 0) continue; const d = closest(h.V, i * 9, b.x, b.y, b.z); if (d < R * R) cand.push([d, i]); }
    if (cand.length > 1) cand.sort((p, q) => p[0] - q[0]);
    for (const [, i] of cand) { const d2 = closest(h.V, i * 9, b.x, b.y, b.z); if (d2 >= R * R) continue; const l = Math.sqrt(d2) || 1e-6, fl = h.mats[i] === 0, imp = hit(b, (b.x - cx) / l, (b.y - cy) / l, (b.z - cz) / l, R - l, fl ? .34 : .72, fl); if (fl) on = true; else if (imp > .3) ev?.wall?.(imp); if (fl && imp > 1) ev?.land?.(imp); }
  }
  for (const q of h.cols) {
    const m = q.rc || q.c, dd = Math.hypot(b.x - m[0], b.z - m[2]); if (dd > q.r + R + .3 + (q.rad || 0)) continue;
    if (q.t === 'cyl') { if (b.y > q.c[1] + q.top || b.y < q.c[1] - .1) continue; const dx = b.x - q.c[0], dz = b.z - q.c[2], d = Math.hypot(dx, dz) || 1e-6; if (d < q.rad + R) { const nx = dx / d, nz = dz / d, imp = hit(b, nx, 0, nz, q.rad + R - d, q.e); if (q.kick && imp > .05) { const v = b.vx * nx + b.vz * nz; if (v < q.kick) { b.vx += nx * (q.kick - v); b.vz += nz * (q.kick - v); } q.f.hit = t; ev?.bump?.(h.F.indexOf(q.f)); } else if (imp > .3) ev?.wall?.(imp); } continue; }
    if (q.off?.(t)) continue;
    const P = q.mv ? q.pose(t) : q;
    if (q.t === 'ball') { const n = [b.x - P.c[0], b.y - P.c[1], b.z - P.c[2]], d = len(n) || 1e-6; if (d < q.rad + R) { const o = q.pose(t - dt), u = [(P.c[0] - o.c[0]) / dt, 0, (P.c[2] - o.c[2]) / dt]; const imp = hit(b, n[0] / d, Math.max(0, n[1] / d), n[2] / d, q.rad + R - d, q.e, false, ...u); if (imp > .3) ev?.wall?.(imp); } continue; }
    const e = [b.x - P.c[0], b.y - P.c[1], b.z - P.c[2]], L = P.A.map(A => dot(e, A)), K = L.map((v, i) => clamp(v, -q.h[i], q.h[i])), g = [L[0] - K[0], L[1] - K[1], L[2] - K[2]], d = len(g);
    if (d >= R) continue; let n, pen;
    if (d > 1e-5) { n = g.map(v => v / d); pen = R - d; } else { let bi = 0, bd = 9; for (const i of [0, 2]) { const v = q.h[i] - Math.abs(L[i]); if (v < bd) { bd = v; bi = i; } } n = [0, 0, 0]; n[bi] = Math.sign(L[bi]) || 1; pen = bd + R; }
    const W = [0, 1, 2].map(i => P.A[0][i] * n[0] + P.A[1][i] * n[1] + P.A[2][i] * n[2]); let u = [0, 0, 0];
    if (q.mv) { const o = q.pose(t - dt); u = [0, 1, 2].map(i => (P.c[i] + P.A[0][i] * K[0] + P.A[1][i] * K[1] + P.A[2][i] * K[2] - o.c[i] - o.A[0][i] * K[0] - o.A[1][i] * K[1] - o.A[2][i] * K[2]) / dt); }
    const imp = hit(b, W[0], W[1], W[2], Math.min(pen, .06), q.e, W[1] > .7, ...u); if (imp > .3) ev?.wall?.(imp);
  }
  b.on = on;
  if (on) {
    let v = Math.hypot(b.vx, b.vy, b.vz); const k = v > 0 ? Math.max(0, 1 - mu * dt / v) : 0; b.vx *= k; b.vy *= k; b.vz *= k; v *= k;
    if (!near) { b.s1 = [b.x, b.y, b.z]; }
    if (v < .02) { if ((b.still += dt) > .12) { b.st = 'rest'; b.vx = b.vy = b.vz = 0; return; } } else b.still = 0;
  }
  if (b.y < h.minY + R || b.t > 24) { if (b.t > 24) { b.st = 'rest'; b.vx = b.vy = b.vz = 0; } else { b.st = 'out'; b.why = 'out'; ev?.out?.('out'); } }
}
let cx = 0, cy = 0, cz = 0;
function closest(V, i, px, py, pz) { // nearest point on a triangle (Ericson)
  const ax = V[i], ay = V[i + 1], az = V[i + 2], bx = V[i + 3], by = V[i + 4], bz = V[i + 5], qx = V[i + 6], qy = V[i + 7], qz = V[i + 8];
  const abx = bx - ax, aby = by - ay, abz = bz - az, acx = qx - ax, acy = qy - ay, acz = qz - az, apx = px - ax, apy = py - ay, apz = pz - az;
  const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz; const set = (x, y, z) => { cx = x; cy = y; cz = z; return (px - x) ** 2 + (py - y) ** 2 + (pz - z) ** 2; };
  if (d1 <= 0 && d2 <= 0) return set(ax, ay, az);
  const bpx = px - bx, bpy = py - by, bpz = pz - bz, d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz; if (d3 >= 0 && d4 <= d3) return set(bx, by, bz);
  const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); return set(ax + v * abx, ay + v * aby, az + v * abz); }
  const cpx = px - qx, cpy = py - qy, cpz = pz - qz, d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz; if (d6 >= 0 && d5 <= d6) return set(qx, qy, qz);
  const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); return set(ax + w * acx, ay + w * acy, az + w * acz); }
  const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + d5 - d6); return set(bx + w * (qx - bx), by + w * (qy - by), bz + w * (qz - bz)); }
  const dn = 1 / (va + vb + vc), v = vb * dn, w = vc * dn; return set(ax + abx * v + acx * w, ay + aby * v + acy * w, az + abz * v + acz * w);
}

// ---------- Reading the hole ----------
function where(h, x, y, z) { let best = null, bd = 1e9; for (const q of h.S) { const dx = q.r[0] - q.l[0], dy = q.r[1] - q.l[1], dz = q.r[2] - q.l[2], u = clamp(((x - q.l[0]) * dx + (z - q.l[2]) * dz) / (dx * dx + dy * dy + dz * dz || 1), 0, 1), d = (q.l[0] + dx * u - x) ** 2 + (q.l[2] + dz * u - z) ** 2 + 3 * (q.l[1] + dy * u - y) ** 2; if (d < bd) { bd = d; best = q; best.across = u; } } return best; }
const left = (h, b) => { if (b.st === 'in') return 0; const q = where(h, b.x, b.y - R, b.z), d = Math.hypot(b.x - h.cup.x, b.z - h.cup.z); return Math.max(d, Math.abs(h.cup.s - q.s)); };
// After water or a fall: back on the lane where the ball left it, clear of the wall. A steep or missing floor sends it back to where the shot was played.
function dropSpot(h, b) {
  if (b.s1 && b.from) { const [x, y, z] = b.s1, q = where(h, x, y - R, z), i = h.S.indexOf(q);
    const bad = p => h.patches.some(k => k.kind === 'water' && Math.abs(p[1] - k.y) < 1 && Math.abs((p[0] - k.x) * -sin(k.a) + (p[2] - k.z) * cos(k.a)) < k.w / 2 + .3 && Math.abs((p[0] - k.x) * cos(k.a) + (p[2] - k.z) * sin(k.a)) < k.l / 2 + .3);
    for (let j = i; j >= Math.max(0, i - 14); j--) { const k = h.S[j], u = clamp(q.across, .4 / k.w, 1 - .4 / k.w), p = [0, 1, 2].map(n => k.l[n] + (k.r[n] - k.l[n]) * u); p[1] += h.H(p[0], p[2], k.s); if (k.loop || k.gap || k.w < .9 || h.S[j + 1]?.gap || bad(p)) continue; const nb = h.S[Math.max(0, j - 2)], nc = h.S[Math.min(h.S.length - 1, j + 2)], ds = Math.abs(nc.s - nb.s) || 1; if (Math.abs(nc.c[1] - nb.c[1]) / ds > .1 || Math.abs(k.l[1] - k.r[1]) > .15) continue; return [p[0], p[1] + R + .01, p[2]]; } }
  return b.from || [h.tee.x, h.tee.y, h.tee.z];
}
function drop(h, b) { const p = dropSpot(h, b);[b.x, b.y, b.z] = p; b.vx = b.vy = b.vz = 0; b.st = 'rest'; b.tube = null; b.on = true; }
// Rule: a ball against a wall may be moved about 20 cm out (one putter head).
function relief(h, b) { const q = where(h, b.x, b.y - R, b.z), k = .42 / Math.max(.9, q.w); if (q.across > k && q.across < 1 - k) return false; const u = clamp(q.across, k, 1 - k); const p = [0, 1, 2].map(n => q.l[n] + (q.r[n] - q.l[n]) * u); b.x = p[0]; b.z = p[2]; b.y = p[1] + h.H(p[0], p[2], q.s) + R + .01; return true; }
const copy = b => ({ ...b, tube: null });
function run(h, b, t, ang, p, dt = 1 / 300, max = 24) { const c = copy(b); putt(c, ang, p); while (c.st === 'roll' && c.t < max) { step(h, c, t, dt); t += dt; } c.t1 = t; if (c.st === 'out') { c.pen = 1; drop(h, c); } return c; }
// Shots worth trying: at the cup, at points further down the lane, and a spread of guesses.
function* tries(h, b, n, rnd = Math.random) {
  const toCup = Math.atan2(h.cup.z - b.z, h.cup.x - b.x), q = where(h, b.x, b.y - R, b.z), i = h.S.indexOf(q), dC = Math.hypot(h.cup.x - b.x, h.cup.z - b.z), need = d => clamp(Math.pow(clamp((Math.sqrt(2 * h.mu * d) - .5) / 11.5, .001, 1), 1 / 1.4), .05, 1);
  yield [toCup, need(dC + .5)]; yield [toCup, need(dC + 1.6)]; yield [toCup, need(dC * 1.3 + 3)];
  for (let k = 0; k < n; k++) { const j = Math.min(h.S.length - 1, i + 3 + (rnd() * rnd() * Math.min(110, h.S.length - i) | 0)), g = h.S[j], d = Math.hypot(g.c[0] - b.x, g.c[2] - b.z), base = rnd() < .35 ? toCup : d > .5 ? Math.atan2(g.c[2] - b.z, g.c[0] - b.x) : q.a; const sp = [.03, .15, .6, 3.1][Math.min(3, rnd() * 4.3 | 0)]; yield [base + (rnd() - .5) * 2 * sp, rnd() < .5 ? clamp(need(Math.abs(g.s - q.s) + rnd() * 6) * (.85 + rnd() * .5), .06, 1) : .12 + rnd() * .88]; }
}
const cost = (h, c) => c.st === 'in' ? -5 : left(h, c) + (c.pen ? 6 : 0);


export const TP: Engine = { R, CUP, WALL, TH, build, newBall, putt, step, run, tries, cost, left, where, drop, relief, speed, clamp, smooth, axes, copy } as any;

export interface Vec { x: number; y: number; z: number }
/** st: at rest, rolling, in the cup, or out of play (water, or over the edge). */
export interface Ball extends Vec { vx: number; vy: number; vz: number; t: number; t1: number; st: 'rest' | 'roll' | 'in' | 'out'; why?: 'water' | 'out'; tube: { k: number; T: number; o: Vec; from: Vec } | null; pen?: number; [k: string]: any }
/** A built hole. Only the parts other files use are listed. */
export interface Hole { S: any[]; F: any[]; H: any; tee: Vec & { a: number }; cup: Vec & { s: number }; box: number[]; len: number; [k: string]: any }
/** thing: which part of the hole (Hole.F) was hit. */
export interface BallEvents { wall?(v: number): void; land?(v: number): void; bump?(thing: number): void; boost?(): void; suck?(): void; pop?(): void; rim?(): void; cup?(): void; out?(why: string): void }
export interface Engine {
  R: number; CUP: number; WALL: number; TH: number;
  build(recipe: string, course?: object): Hole;
  newBall(h: Hole): Ball;
  /** Hit the ball: the angle, and how far the putter was pulled back (0 to 1). */
  putt(b: Ball, angle: number, pull: number): void;
  step(h: Hole, b: Ball, t: number, dt: number, ev?: BallEvents): void;
  /** Play a whole shot without touching the ball given. */
  run(h: Hole, b: Ball, t: number, angle: number, pull: number, dt?: number, max?: number): Ball;
  /** Shots worth trying, as [angle, pull]. */
  tries(h: Hole, b: Ball, n: number, rnd?: () => number): Generator<[number, number]>;
  cost(h: Hole, b: Ball): number;
  /** How far is left along the lane. */
  left(h: Hole, b: Ball): number;
  where(h: Hole, x: number, y: number, z: number): any;
  /** Back on the lane after water or a fall. */
  drop(h: Hole, b: Ball): void;
  /** Move a ball one putter head off the wall. False when it isn't against one. */
  relief(h: Hole, b: Ball): boolean;
  speed(p: number): number; clamp(v: number, lo: number, hi: number): number; smooth(u: number): number; axes: any; copy(b: Ball): Ball;
}
