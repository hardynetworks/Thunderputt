import { courseOf, holeFor, type CourseId } from '@thunderputt/rules';

const FELT: Record<CourseId, string> = { mill: '#2f9e4b', sky: '#1f9d8b', neon: '#1b1552', cove: '#23a07c', frost: '#8fd0ee', magma: '#57505c', manor: '#6a3fa0', temple: '#2c9660', moon: '#2f66b8' };
const f = (v: number) => v.toFixed(2);
const done = new Map<string, string>();

/** The hole seen from above, as the inside of an SVG in metres, and the box to show it in. */
export function mapParts(id: CourseId, no: number): { box: string; inner: string } {
  const h = holeFor(id, no), [x0, z0, x1, z1] = h.box, p = 0.5, key = `${id}${no}`;
  const box = `${f(x0 - p)} ${f(z0 - p)} ${f(x1 - x0 + 2 * p)} ${f(z1 - z0 + 2 * p)}`;
  let inner = done.get(key);
  if (!inner) {
    const runs: number[][][] = [];
    let l: number[][] = [], r: number[][] = [];
    const cut = () => { if (l.length > 1) runs.push([...l, ...r.reverse()]); l = []; r = []; };
    h.S.forEach(s => { l.push([s.l[0], s.l[2]]); r.push([s.r[0], s.r[2]]); if (s.gap) cut(); });
    cut();
    const things = h.F.map(q => {
      const [w, d] = q.p, deg = q.a * 57.2958 + 90;
      const rect = (W: number, D: number, c: string, a = 0) => `<rect x="${f(-W / 2)}" y="${f(-D / 2)}" width="${f(W)}" height="${f(D)}" rx=".08" fill="${c}" transform="translate(${f(q.x)} ${f(q.z)}) rotate(${f(deg + a)})"/>`;
      const dot = (rad: number, c: string, more = '') => `<circle cx="${f(q.x)}" cy="${f(q.z)}" r="${f(rad)}" fill="${c}"${more}/>`;
      switch (q.k) {
        case 'post': return dot(w ?? 0.3, '#fff');
        case 'bump': return dot(w ?? 0.3, '#ff4fd8');
        case 'block': return rect(w ?? 1, d ?? 0.4, '#fff', q.p[2] || 0);
        case 'mill': case 'arch': return rect(q.w, 1, '#ffd21f');
        case 'slide': case 'pist': return rect(w ?? q.w, 0.35, '#ff8a2a');
        case 'spin': return rect(w ?? 1.6, 0.2, '#ff8a2a', 30);
        case 'pend': return dot(0.42, '#ff8a2a');
        case 'water': return rect(w, d, id === 'magma' ? '#ff6a14' : '#49c4ee');
        case 'sand': return rect(w, d, '#ecd08c');
        case 'ice': return rect(w, d, '#e6fbff');
        case 'boost': return rect(w, d, '#ffe14d');
        case 'belt': return rect(w ?? q.w, d ?? 2, '#00000055');
        case 'tube': case 'out': return dot(0.3, 'none', ' stroke="#fff" stroke-width=".13"');
        case 'hill': case 'mesa': case 'well': return dot((w ?? 1.6) * 0.7, '#ffffff2e');
      }
      return '';
    }).join('');
    done.set(key, inner = `${runs.map(q => `<path d="M${q.map(v => `${f(v[0])} ${f(v[1])}`).join('L')}Z" fill="${FELT[id]}" stroke="#fff" stroke-width=".17" stroke-linejoin="round"/>`).join('')}${things}<circle cx="${f(h.tee.x)}" cy="${f(h.tee.z)}" r=".2" fill="#fff"/><circle cx="${f(h.cup.x)}" cy="${f(h.cup.z)}" r=".27" fill="#0b0d14" stroke="#fff" stroke-width=".09"/><path d="M${f(h.cup.x)} ${f(h.cup.z)}v-1.3l.8.3-.8.35" fill="#ff3b4e" stroke="#fff" stroke-width=".08"/>`);
  }
  return { box, inner };
}
export const mapSvg = (id: CourseId, no: number) => { const m = mapParts(id, no); return `<svg class="map" viewBox="${m.box}" role="img" aria-label="${courseOf(id).holes[no].name} from above">${m.inner}</svg>`; };
