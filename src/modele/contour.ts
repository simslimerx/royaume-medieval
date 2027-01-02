import type { Vec } from '../rendu/contrat';
import { distance, projeter } from './geometrie';
import { caseDe, cleCase } from './sols-dedans';

/** La forme peinte d'un balcon, à la case (0,50 m) : la nettoyer, puis en suivre le bord. Repère de la maison ; aucun état ici. */

type Cases = ReadonlySet<number>;
const PAS = 0.5;
const VOISINES = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
const voisine = (k: number, dx: number, dy: number): number => { const c = caseDe(k); return cleCase(c.x + dx, c.y + dy); };
/** Cette case est-elle dans un carré d'un mètre fait de cases qui conviennent toutes ? */
const dansUnCarre = (k: number, bon: (k: number) => boolean): boolean => [-1, 0].some((dx) => [-1, 0].some((dy) => [0, 1].every((i) => [0, 1].every((j) => bon(voisine(k, dx + i, dy + j))))));
function autour(s: Cases, m: number): Set<number> { const r = new Set(s); for (let i = 0; i < m; i++) for (const k of [...r]) for (const [x, y] of VOISINES) r.add(voisine(k, x, y)); return r; }

/**
 * Ce qui est trop petit s'en va : un bras de moins d'un mètre, une dent d'une case ; un creux d'une case se comble, comme le jour laissé contre le
 * mur. Puis un trou fermé se remplit. `gardees` : le balcon déjà là, que l'on n'entame pas ; ce qui
 * en déborde de moins d'un mètre s'en va aussi. `maison` : sous une pièce du bas.
 */
export function nettoyer(peintes: Cases, gardees: Cases, maison: (k: number) => boolean): Set<number> {
  const s = new Set([...peintes, ...gardees].filter((k) => gardees.has(k) || !maison(k)));
  // Un trait parti à moins d'un mètre du mur va jusqu'à lui.
  for (const k of [...s]) for (const [x, y] of VOISINES) for (const n of [1, 2]) if (maison(voisine(k, x * (n + 1), y * (n + 1)))) { for (let i = 1; i <= n; i++) { const v = voisine(k, x * i, y * i); if (!maison(v)) s.add(v); } break; }
  const vide = (k: number): boolean => !s.has(k) && !maison(k);
  const combles = [...autour(s, 2)].filter((k) => vide(k) && !dansUnCarre(k, vide));
  for (const k of combles) s.add(k);
  const net = new Set([...s].filter((k) => gardees.has(k) || dansUnCarre(k, (x) => s.has(x) && !gardees.has(x))));
  return sansTrous(net, maison);
}
function sansTrous(s: Set<number>, maison: (k: number) => boolean): Set<number> {
  if (!s.size) return s;
  const l = [...s].map(caseDe);
  const [x0, x1, y0, y1] = [Math.min(...l.map((c) => c.x)) - 1, Math.max(...l.map((c) => c.x)) + 1, Math.min(...l.map((c) => c.y)) - 1, Math.max(...l.map((c) => c.y)) + 1];
  const vus = new Set([cleCase(x0, y0)]);
  for (const k of vus) for (const [dx, dy] of VOISINES) {
    const c = caseDe(k);
    const [x, y] = [c.x + dx, c.y + dy];
    if (x >= x0 && x <= x1 && y >= y0 && y <= y1 && !s.has(cleCase(x, y))) vus.add(cleCase(x, y));
  }
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const k = cleCase(x, y); if (!vus.has(k) && !s.has(k) && !maison(k)) s.add(k); }
  return s;
}
/** Les blocs d'un seul tenant (par un côté), du plus grand au plus petit. */
export function blocs(s: Cases): Set<number>[] {
  const reste = new Set(s);
  const res: Set<number>[] = [];
  for (const d of s) {
    if (!reste.delete(d)) continue;
    const b = new Set([d]);
    for (const k of b) for (const [x, y] of VOISINES) { const v = voisine(k, x, y); if (reste.delete(v)) b.add(v); }
    res.push(b);
  }
  return res.sort((a, b) => b.size - a.size);
}
export const touche = (s: Cases, maison: (k: number) => boolean): boolean => [...s].some((k) => VOISINES.some(([x, y]) => maison(voisine(k, x, y))));

type Mur = readonly [Vec, Vec];
/** Le bord de la forme, sans ce qui longe la maison : une suite de points par rangée, de la maison à la maison. `murs` : ceux de la maison ; `anciens` : les rangées de poteaux d'avant, que l'on garde à leur place. */
export function rangees(s: Cases, maison: (k: number) => boolean, murs: readonly Mur[], anciens: readonly Mur[]): Vec[][] {
  // Chaque côté de case sans voisine, l'intérieur à droite.
  interface Cote { a: string; b: string; p: Vec; q: Vec; libre: boolean; pris?: true }
  const cotes: Cote[] = [];
  const nom = (p: Vec): string => `${p.x},${p.y}`;
  for (const k of s) {
    const { x, y } = caseDe(k);
    for (const [p, q, dx, dy] of [[[x, y], [x + 1, y], 0, -1], [[x + 1, y], [x + 1, y + 1], 1, 0], [[x + 1, y + 1], [x, y + 1], 0, 1], [[x, y + 1], [x, y], -1, 0]] as const) {
      const v = cleCase(x + dx, y + dy);
      if (s.has(v)) continue;
      const [a, b] = [{ x: p[0], y: p[1] }, { x: q[0], y: q[1] }];
      cotes.push({ a: nom(a), b: nom(b), p: a, q: b, libre: !maison(v) });
    }
  }
  const de = new Map<string, Cote[]>();
  for (const c of cotes) de.set(c.a, [...(de.get(c.a) ?? []), c]);
  const res: Vec[][] = [];
  for (const d of cotes) {
    if (d.pris) continue;
    const tour: Cote[] = [];
    for (let c: Cote | undefined = d; c && !c.pris;) {
      c.pris = true;
      tour.push(c);
      const [ux, uy]: readonly [number, number] = [c.q.x - c.p.x, c.q.y - c.p.y];
      // Deux formes qui se touchent par un angle restent deux : on tourne d'abord vers l'intérieur.
      const suites: Cote[] = (de.get(c.b) ?? []).filter((x) => !x.pris);
      c = suites.find((x) => x.q.x - x.p.x === -uy && x.q.y - x.p.y === ux) ?? suites[0];
    }
    const debut = tour.findIndex((c, i) => c.libre && !tour[(i + tour.length - 1) % tour.length]!.libre);
    if (debut < 0) { if (tour[0]!.libre) res.push(suivre([...tour.map((c) => c.p), tour[0]!.p], murs, anciens, true)); continue; }
    let l: Vec[] = [];
    for (let i = 0; i < tour.length; i++) {
      const c = tour[(debut + i) % tour.length]!;
      if (c.libre) l = l.length ? [...l, c.q] : [c.p, c.q];
      else if (l.length) { res.push(suivre(l, murs, anciens, false)); l = []; }
    }
    if (l.length) res.push(suivre(l, murs, anciens, false));
  }
  return res.filter((l) => l.length > 1);
}
/** Des côtés de cases à une ligne brisée, en mètres : alignés réunis, calés sur ce qui est déjà là, et menés jusqu'au mur. */
function suivre(cases: readonly Vec[], murs: readonly Mur[], anciens: readonly Mur[], ferme: boolean): Vec[] {
  const l = aligner(cases.map((p) => ({ x: p.x * PAS, y: p.y * PAS })));
  const [xs, ys] = [[...murs, ...anciens].flat().map((p) => p.x), [...murs, ...anciens].flat().map((p) => p.y)];
  const caler = (v: number, guides: readonly number[]): number => { const g = guides.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a), Infinity); return Math.abs(g - v) <= 0.3 ? g : v; };
  const pts = l.map((p) => ({ ...p }));
  for (let i = 1; i < l.length; i++) {
    if (Math.abs(l[i]!.x - l[i - 1]!.x) < 1e-6) { const x = caler(l[i]!.x, xs); pts[i]!.x = x; pts[i - 1]!.x = x; } else { const y = caler(l[i]!.y, ys); pts[i]!.y = y; pts[i - 1]!.y = y; }
  }
  if (!ferme) {
    for (const [i, j] of [[0, 1], [pts.length - 1, pts.length - 2]] as const) pts[i] = jusquAuMur(pts[i]!, pts[j]!, murs);
  }
  return aligner(biais(pts, anciens));
}
function aligner(l: readonly Vec[]): Vec[] {
  const nets = l.filter((p, i) => !i || distance(p, l[i - 1]!) > 0.05);
  return nets.filter((p, i) => { const [a, b] = [nets[i - 1], nets[i + 1]]; return !a || !b || Math.abs((p.x - a.x) * (b.y - p.y) - (p.y - a.y) * (b.x - p.x)) > 1e-3; });
}
/** Le bout d'une rangée, prolongé ou raccourci jusqu'au mur qu'elle touche. */
function jusquAuMur(p: Vec, avant: Vec, murs: readonly Mur[]): Vec {
  const l = distance(p, avant) || 1;
  const u = { x: (p.x - avant.x) / l, y: (p.y - avant.y) / l };
  let mieux: Vec | null = null;
  let d = 0.75;
  for (const [a, b] of murs) {
    const v = { x: b.x - a.x, y: b.y - a.y };
    const det = u.x * v.y - u.y * v.x;
    if (Math.abs(det) < 1e-6) continue;
    const t = ((a.x - p.x) * v.y - (a.y - p.y) * v.x) / det;
    const w = ((a.x - p.x) * u.y - (a.y - p.y) * u.x) / det;
    if (w < -0.02 || w > 1.02 || Math.abs(t) >= d) continue;
    [mieux, d] = [{ x: p.x + u.x * t, y: p.y + u.y * t }, Math.abs(t)];
  }
  if (mieux) return mieux;
  for (const [a, b] of murs) { const q = projeter(p, a, b); if (q.d < d) [mieux, d] = [q.point, q.d]; }
  return mieux ?? p;
}
/** Une rangée de biais que le joueur a tirée reste de biais : les marches qui la suivaient case par case redeviennent son trait. */
function biais(pts: readonly Vec[], anciens: readonly Mur[]): Vec[] {
  let l = [...pts];
  for (const [a, b] of anciens) {
    if (Math.abs(a.x - b.x) < 0.02 || Math.abs(a.y - b.y) < 0.02) continue;
    const pres = (q: Vec): number => l.reduce((m, p, i) => (distance(p, q) < distance(l[m]!, q) ? i : m), 0);
    const [i, j] = [pres(a), pres(b)];
    if (i === j || distance(l[i]!, a) > 0.8 || distance(l[j]!, b) > 0.8) continue;
    const [de, vers] = i < j ? [i, j] : [j, i];
    if (l.slice(de, vers + 1).some((p) => projeter(p, a, b).d > 0.75)) continue;
    l = [...l.slice(0, de), ...(i < j ? [a, b] : [b, a]), ...l.slice(vers + 1)];
  }
  return l;
}
