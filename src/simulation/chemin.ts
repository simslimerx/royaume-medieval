import type { Vec } from '../rendu/contrat';
import type { Porte } from './portes';
import { type Grille, type Lien, caseVisible, coutCase, liensDe, peutEtreRelie, pointCase, presDunMur, voieLibre } from './grille';

/** Recherche de chemin (A*) sur la grille de 1 m, bornée en travail. Mêmes entrées, même chemin. */

/** Cases examinées au plus par recherche : au-delà, l'endroit est jugé trop loin ou inaccessible. */
export const CASES_MAX = 30_000;
/**
 * Coût supposé d'un mètre pour deviner ce qui reste. Près, à peine plus que l'herbe hors des routes : les routes restent préférées ;
 * loin, davantage : on va plus droit au but, et la recherche reste courte sur une grande carte.
 */
const ESPOIR = { pres: 0.85, loin: 1.25, distance: 80 };
/** Un lieu clos (maison sans porte, enclos) se reconnaît en faisant le tour de ce qui l'entoure, sur tant de cases au plus. */
const CLOS_MAX = 600;
/** Longueur d'un trait droit, au plus (m). */
const LIGNE_MAX = 40;

export interface But {
  x: number;
  y: number;
  /** On est arrivé à cette distance (m), s'il n'y a pas de mur entre les deux. */
  portee: number;
}
export interface Trajet {
  /** Vide si l'on y est déjà ; null si l'on ne peut pas y aller. */
  points: Vec[] | null;
  /** Cases examinées : le travail fourni. */
  cases: number;
}

let taille = 0;
let couts = new Float32Array(0);
let parents = new Int32Array(0);
/** Numéro de la dernière recherche qui a touché (`vues`) ou réglé (`finies`) la case : rien à effacer entre deux recherches. */
let vues = new Int32Array(0);
let finies = new Int32Array(0);
let numero = 0;
function preparer(n: number): void {
  if (n > taille) [taille, couts, parents, vues, finies, numero] = [n, new Float32Array(n), new Int32Array(n), new Int32Array(n), new Int32Array(n), 0];
  numero++;
}

/** File de priorité : tas binaire. À égalité, l'ordre d'ajout ne dépend que des entrées. */
const clesTas: number[] = [];
const valsTas: number[] = [];
function empiler(cle: number, v: number): void {
  let i = clesTas.length;
  while (i > 0) {
    const p = (i - 1) >> 1;
    if (clesTas[p]! <= cle) break;
    [clesTas[i], valsTas[i]] = [clesTas[p]!, valsTas[p]!];
    i = p;
  }
  [clesTas[i], valsTas[i]] = [cle, v];
}
function depiler(): number {
  const tete = valsTas[0]!;
  const cle = clesTas.pop()!;
  const v = valsTas.pop()!;
  const n = clesTas.length;
  if (!n) return tete;
  let i = 0;
  for (;;) {
    let f = 2 * i + 1;
    if (f >= n) break;
    if (f + 1 < n && clesTas[f + 1]! < clesTas[f]!) f++;
    if (clesTas[f]! >= cle) break;
    [clesTas[i], valsTas[i]] = [clesTas[f]!, valsTas[f]!];
    i = f;
  }
  [clesTas[i], valsTas[i]] = [cle, v];
  return tete;
}

export const arrive = (g: Grille, p: Vec, but: But): boolean => Math.hypot(p.x - but.x, p.y - but.y) <= but.portee + 1e-6 && voieLibre(g, p, but);

const PAS: readonly (readonly [number, number, number])[] = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];

export function chercherChemin(g: Grille, depart: Vec, but: But, passe: (porte: Porte) => boolean = () => true, max = CASES_MAX): Trajet {
  if (arrive(g, depart, but)) return { points: [], cases: 0 };
  const { cote } = g;
  // Les cases d'arrivée : assez près, et sans mur entre elles et le but.
  const buts = new Set<number>();
  const r = Math.ceil(but.portee) + 1;
  for (let y = Math.floor(but.y) - r; y <= Math.floor(but.y) + r; y++) for (let x = Math.floor(but.x) - r; x <= Math.floor(but.x) + r; x++) if (coutCase(g, x, y) && arrive(g, pointCase(g, x, y), but)) buts.add(y * cote + x);
  const debut = caseVisible(g, depart, 1) ?? caseVisible(g, depart, 3);
  if (!buts.size || !debut) return { points: null, cases: 0 };

  const premier = debut.y * cote + debut.x;
  if (![...buts].some((b) => peutEtreRelie(g, premier, b))) return { points: null, cases: 0 };
  const tour = estClos(g, buts, premier, passe);
  if (tour.clos) return { points: null, cases: tour.cases };

  preparer(cote * cote);
  clesTas.length = valsTas.length = 0;
  const liens = liensDe(g);
  const empruntes = new Map<number, Lien>();
  const loin = Math.min(1, Math.hypot(but.x - depart.x, but.y - depart.y) / ESPOIR.distance);
  const espoir = ESPOIR.pres + (ESPOIR.loin - ESPOIR.pres) * loin * loin;
  const reste = (x: number, y: number): number => {
    const [dx, dy] = [Math.abs(x + 0.5 - but.x), Math.abs(y + 0.5 - but.y)];
    return espoir * Math.max(0, Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy) - but.portee);
  };
  [couts[premier], parents[premier], vues[premier]] = [0, -1, numero];
  empiler(reste(debut.x, debut.y), premier);
  let cases = 0;
  const relacher = (de: number, vers: number, x: number, y: number, c: number, lien: Lien | null): void => {
    if (vues[vers] === numero && couts[vers]! <= c + 1e-6) return;
    [couts[vers], parents[vers], vues[vers]] = [c, de, numero];
    if (lien) empruntes.set(vers, lien);
    else if (empruntes.size) empruntes.delete(vers);
    empiler(c + reste(x, y), vers);
  };
  while (clesTas.length) {
    const k = depiler();
    if (finies[k] === numero) continue;
    finies[k] = numero;
    if (buts.has(k)) return { points: retracer(g, depart, k, empruntes), cases };
    if (++cases > max) break;
    const x = k % cote;
    const y = (k - x) / cote;
    const ici = coutCase(g, x, y);
    const mur = presDunMur(g, x, y);
    const p = mur ? pointCase(g, x, y) : null;
    for (const [dx, dy, l] of PAS) {
      const [u, v] = [x + dx, y + dy];
      const cout = coutCase(g, u, v);
      if (!cout) continue;
      const vers = v * cote + u;
      if (finies[vers] === numero) continue;
      // Pas de diagonale au ras d'un coin infranchissable.
      if (dx && dy && (!coutCase(g, u, y) || !coutCase(g, x, v))) continue;
      if (p && !voieLibre(g, p, pointCase(g, u, v))) continue;
      relacher(k, vers, u, v, couts[k]! + (l * (ici + cout)) / 2, null);
    }
    for (const lien of liens.get(k) ?? []) if (finies[lien.vers] !== numero && passe(lien.porte)) relacher(k, lien.vers, lien.vers % cote, Math.floor(lien.vers / cote), couts[k]! + lien.longueur, lien);
  }
  return { points: null, cases };
}

/** Le but est-il enfermé ? On part de lui : un petit espace dont on a fait le tour sans trouver le départ n'a pas d'issue. */
function estClos(g: Grille, buts: ReadonlySet<number>, depart: number, passe: (porte: Porte) => boolean): { clos: boolean; cases: number } {
  const { cote } = g;
  const liens = liensDe(g);
  const vues = new Set(buts);
  for (const k of vues) {
    if (k === depart || vues.size > CLOS_MAX) return { clos: false, cases: vues.size };
    const x = k % cote;
    const y = (k - x) / cote;
    const p = presDunMur(g, x, y) ? pointCase(g, x, y) : null;
    for (const [dx, dy] of PAS) {
      const [u, v] = [x + dx, y + dy];
      const vers = v * cote + u;
      if (vues.has(vers) || !coutCase(g, u, v) || (dx && dy && (!coutCase(g, u, y) || !coutCase(g, x, v))) || (p && !voieLibre(g, p, pointCase(g, u, v)))) continue;
      vues.add(vers);
    }
    for (const l of liens.get(k) ?? []) if (passe(l.porte)) vues.add(l.vers);
  }
  return { clos: true, cases: vues.size };
}

function retracer(g: Grille, depart: Vec, fin: number, empruntes: ReadonlyMap<number, Lien>): Vec[] {
  /** `fixe` : point de porte, à garder absolument. */
  const pts: { p: Vec; fixe: boolean }[] = [];
  for (let k = fin; k >= 0; k = parents[k]!) {
    pts.push({ p: pointCase(g, k % g.cote, Math.floor(k / g.cote)), fixe: false });
    const lien = empruntes.get(k);
    if (lien) for (let i = lien.points.length - 1; i >= 0; i--) pts.push({ p: lien.points[i]!, fixe: true });
  }
  pts.push({ p: depart, fixe: false });
  pts.reverse();
  // On tend le fil : tout droit là où le terrain est partout le même.
  const res: Vec[] = [];
  for (let i = 0; i < pts.length - 1; ) {
    let j = i + 1;
    while (j + 1 < pts.length && !pts[j]!.fixe && toutDroit(g, pts[i]!.p, pts[j + 1]!.p)) j++;
    res.push(pts[j]!.p);
    i = j;
  }
  return res;
}

/** Peut-on aller tout droit de a à b sans changer de terrain, ni toucher un mur ou une case interdite ? */
export function toutDroit(g: Grille, a: Vec, b: Vec): boolean {
  const l = Math.hypot(b.x - a.x, b.y - a.y);
  if (l > LIGNE_MAX) return false;
  let [x, y] = [Math.floor(a.x), Math.floor(a.y)];
  const [fx, fy] = [Math.floor(b.x), Math.floor(b.y)];
  const cout = coutCase(g, x, y);
  if (!cout) return false;
  const [sx, sy] = [b.x > a.x ? 1 : -1, b.y > a.y ? 1 : -1];
  const [ix, iy] = [b.x === a.x ? Infinity : Math.abs(1 / (b.x - a.x)), b.y === a.y ? Infinity : Math.abs(1 / (b.y - a.y))];
  let tx = ix === Infinity ? Infinity : (sx > 0 ? x + 1 - a.x : a.x - x) * ix;
  let ty = iy === Infinity ? Infinity : (sy > 0 ? y + 1 - a.y : a.y - y) * iy;
  for (let n = 0; (x !== fx || y !== fy) && n < 200; n++) {
    if (Math.abs(tx - ty) < 1e-9) {
      if (coutCase(g, x + sx, y) !== cout || coutCase(g, x, y + sy) !== cout) return false;
      [x, y, tx, ty] = [x + sx, y + sy, tx + ix, ty + iy];
    } else if (tx < ty) [x, tx] = [x + sx, tx + ix];
    else [y, ty] = [y + sy, ty + iy];
    if (coutCase(g, x, y) !== cout) return false;
  }
  return x === fx && y === fy && voieLibre(g, a, b);
}

export function longueurChemin(depart: Vec, points: readonly Vec[]): number {
  let l = 0;
  let p = depart;
  for (const q of points) [l, p] = [l + Math.hypot(q.x - p.x, q.y - p.y), q];
  return l;
}
