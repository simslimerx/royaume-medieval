import type { Vec } from '../../rendu/contrat';
import { aire } from '../../rendu/formes';

/** Remplir un polygone quelconque, avec ou sans trous. Géométrie pure. */

const croix = (a: Vec, b: Vec, c: Vec): number => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);

/** Tous les virages du même côté ? Des points alignés ne comptent pas. */
export function enConvexe(poly: readonly Vec[]): boolean {
  let sens = 0;
  for (let i = 0; i < poly.length; i++) {
    const c = croix(poly[i]!, poly[(i + 1) % poly.length]!, poly[(i + 2) % poly.length]!);
    if (Math.abs(c) < 1e-6) continue;
    if (sens && Math.sign(c) !== sens) return false;
    sens = Math.sign(c);
  }
  return true;
}

/** Le tour, puis les trous en sens inverse ; `n` : de combien pousser chaque sommet hors de la surface, par unité. */
export function sommetsEntoures(tour: readonly Vec[], trous: readonly (readonly Vec[])[]): { p: Vec; n: Vec }[][] {
  return [tour, ...trous].map((poly, rang) => {
    const net = poly.filter((p, i) => { const q = poly[(i + 1) % poly.length]!; return Math.hypot(p.x - q.x, p.y - q.y) > 1e-6; });
    // Aire positive pour le tour, négative pour un trou : la surface est toujours du même côté.
    const l = aire(net) > 0 === (rang === 0) ? net : [...net].reverse();
    return l.map((p, i) => {
      const [a, b] = [l[(i - 1 + l.length) % l.length]!, l[(i + 1) % l.length]!];
      const [u, v] = [[a, p], [p, b]].map(([s, t]) => {
        const d = Math.hypot(t!.x - s!.x, t!.y - s!.y) || 1;
        return { x: (t!.y - s!.y) / d, y: -(t!.x - s!.x) / d };
      }) as [Vec, Vec];
      const k = Math.max(0.35, 1 + u.x * v.x + u.y * v.y);
      return { p, n: { x: (u.x + v.x) / k, y: (u.y + v.y) / k } };
    });
  });
}

/** Trois sommets : [rang du tour, rang du sommet]. */
export type Triangle = readonly [readonly [number, number], readonly [number, number], readonly [number, number]];

/** Découpe par les oreilles. Chaque trou est d'abord relié au tour par une fente. `tours` : voir `sommetsEntoures`. */
export function trianguler(tours: readonly (readonly Vec[])[]): Triangle[] {
  type S = { p: Vec; de: readonly [number, number] };
  let l: S[] = (tours[0] ?? []).map((p, i) => ({ p, de: [0, i] as const }));
  const trous = tours.slice(1).map((t, r) => t.map((p, i): S => ({ p, de: [r + 1, i] as const }))).filter((t) => t.length > 2);
  // Du plus à droite au plus à gauche : sa fente ne croise aucun trou qui reste à relier.
  const droite = (t: readonly S[]): number => t.reduce((m, s, i) => (s.p.x > t[m]!.p.x ? i : m), 0);
  trous.sort((a, b) => b[droite(b)]!.p.x - a[droite(a)]!.p.x);
  for (const t of trous) {
    const h = droite(t);
    const m = t[h]!.p;
    const coupe = (a: Vec, b: Vec): boolean => l.some((s, i) => {
      const [c, d] = [s.p, l[(i + 1) % l.length]!.p];
      return croix(a, b, c) * croix(a, b, d) < -1e-12 && croix(c, d, a) * croix(c, d, b) < -1e-12;
    });
    let k = -1;
    let mieux = Infinity;
    l.forEach((s, i) => {
      const q = Math.hypot(s.p.x - m.x, s.p.y - m.y);
      if (s.p.x < m.x - 1e-9 || q >= mieux || coupe(m, s.p)) return;
      // Le sommet doit regarder le trou : sinon la fente passerait hors de la surface.
      const [a, b] = [l[(i - 1 + l.length) % l.length]!.p, l[(i + 1) % l.length]!.p];
      const [g, d] = [croix(a, s.p, m), croix(s.p, b, m)];
      if (croix(a, s.p, b) >= 0 ? g < 0 || d < 0 : g < 0 && d < 0) return;
      [k, mieux] = [i, q];
    });
    if (k < 0) continue;
    l = [...l.slice(0, k + 1), ...t.slice(h), ...t.slice(0, h + 1), ...l.slice(k)];
  }
  const res: Triangle[] = [];
  const pareil = (a: Vec, b: Vec): boolean => a.x === b.x && a.y === b.y;
  while (l.length > 3) {
    const n = l.length;
    const oreille = l.findIndex((s, i) => {
      const [a, b] = [l[(i - 1 + n) % n]!.p, l[(i + 1) % n]!.p];
      if (croix(a, s.p, b) <= 1e-12) return false;
      return !l.some(({ p }) => !pareil(p, a) && !pareil(p, s.p) && !pareil(p, b) && croix(a, s.p, p) >= -1e-12 && croix(s.p, b, p) >= -1e-12 && croix(b, a, p) >= -1e-12);
    });
    // Points alignés, ou figure qui se croise : on retire un sommet sans rien peindre plutôt que de tourner sans fin.
    const i = oreille >= 0 ? oreille : Math.max(0, l.findIndex((s, q) => Math.abs(croix(l[(q - 1 + n) % n]!.p, s.p, l[(q + 1) % n]!.p)) <= 1e-12));
    if (oreille >= 0) res.push([l[(i - 1 + n) % n]!.de, l[i]!.de, l[(i + 1) % n]!.de]);
    l.splice(i, 1);
  }
  if (l.length === 3 && croix(l[0]!.p, l[1]!.p, l[2]!.p) > 1e-12) res.push([l[0]!.de, l[1]!.de, l[2]!.de]);
  return res;
}
