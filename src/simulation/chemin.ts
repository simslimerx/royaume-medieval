import type { Vec } from '../rendu/contrat';
import { projeter } from '../modele/geometrie';
import type { Porte } from './portes';
import { RALENTI_NEIGE } from './donnees/besoins';
import { MARCHE } from './donnees/travaux';
import { type Grille, type Lien, aCote, caseVisible, coutCase, encombree, liensDe, memeTuile, peutEtreRelie, pointCase, presDunMur, rondsPres, suivre, tuileNumero, voieLibre } from './grille';

/**
 * Recherche de chemin (A*) sur la grille de 1 m, bornée en travail, puis trajet tendu : tout droit là où ce n'est pas plus long, au ras
 * des troncs et des rochers, coins arrondis. Mêmes entrées, même chemin.
 */

/** Cases examinées au plus par recherche : au-delà, l'endroit est jugé trop loin. */
export const CASES_MAX = 30_000;
/** Travail permis par minute de jeu, pour tout le monde, et ce que compte une recherche en plus de ses cases. Au-delà, on attend la minute suivante. */
export const BUDGET_PAS = 5_000;
export const COUT_RECHERCHE = 400;
/**
 * Coût supposé d'un mètre pour deviner ce qui reste. Près, un peu moins que l'herbe : les routes restent préférées ;
 * loin, davantage : on va plus droit au but, et la recherche reste courte sur une grande carte.
 */
const ESPOIR = { pres: 0.85, loin: 1.25, distance: 80 };
/** Un lieu clos (maison sans porte, enclos) se reconnaît en faisant le tour de ce qui l'entoure, sur tant de cases au plus. */
const CLOS_MAX = 600;
/** Enjamber un meuble coûte autant que ce détour (m). */
const ENJAMBER = 5;
/** Longueur d'un trait droit, au plus (m). */
const LIGNE_MAX = 40;
/** Un trait droit peut coûter un rien de plus que les cases : il est plus naturel. */
const TOLERANCE_DROIT = 1.02;
/** On passe à cette distance (m) d'un tronc ou d'un rocher. */
const FROLER = 0.35;
/** Ce que l'on rogne d'un angle (m), au plus. */
const ARRONDI = 0.6;

export interface But {
  x: number;
  y: number;
  /** On est arrivé à cette distance (m), s'il n'y a pas de mur entre les deux. */
  portee: number;
}
/** Pourquoi il n'y a pas de chemin. */
export type Motif = 'eau' | 'barree' | 'murs' | 'cloture' | 'enferme' | 'place' | 'loin';
export const PHRASES_MOTIF: Readonly<Record<Motif, string>> = {
  eau: 'Aucun chemin : l’eau ou la montagne barre le passage. Il faudrait un pont.',
  barree: 'Aucun chemin : la porte est barrée.',
  murs: 'Aucun chemin : des murs sans porte ferment cet endroit.',
  cloture: 'Aucun chemin : une clôture ferme cet endroit. Fais-y passer une route.',
  enferme: 'Aucun chemin pour sortir : il faut une porte ou un passage.',
  place: 'Aucun chemin : il n’y a pas la place de s’y tenir.',
  loin: 'Aucun chemin : c’est trop loin à pied.',
};
export interface Trajet {
  /** Vide si l'on y est déjà ; null si l'on ne peut pas y aller. */
  points: Vec[] | null;
  /** Cases examinées : le travail fourni. */
  cases: number;
  motif?: Motif;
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

/** Neige arrondie au quart : la recherche en dépend, et ne doit pas changer à chaque minute. */
const quart = (neige: number): number => Math.round(neige * 4) / 4;

interface Souvenir {
  trajet: Trajet;
  /** Tuiles regardées, telles qu'elles étaient. */
  tuiles: readonly (readonly [number, unknown])[];
  portes: readonly (readonly [Porte, boolean])[];
}
/**
 * Trajets déjà cherchés. Un souvenir ne sert que si tout ce que la recherche a regardé (tuiles, portes) est resté pareil : elle rendrait
 * donc exactement la même chose, et la garder en mémoire ne change aucun résultat. Un mur ajouté n'efface que les trajets d'à côté.
 */
const souvenirs = new Map<string, Souvenir>();
const SOUVENIRS_MAX = 600;
let souvenirsDe: { carte: unknown; ponts: string } | null = null;

export function chercherChemin(g: Grille, depart: Vec, but: But, passe: (porte: Porte) => boolean = () => true, neige = 0, max = CASES_MAX): Trajet {
  if (arrive(g, depart, but)) return { points: [], cases: 0 };
  if (souvenirsDe?.carte !== g.carte || souvenirsDe.ponts !== g.ponts) {
    souvenirs.clear();
    souvenirsDe = { carte: g.carte, ponts: g.ponts };
  }
  const n = quart(neige);
  const cle = `${depart.x},${depart.y},${but.x},${but.y},${but.portee},${n},${max}`;
  const connu = souvenirs.get(cle);
  if (connu && connu.tuiles.every(([k, t]) => memeTuile(g, k, t)) && connu.portes.every(([p, oui]) => passe(p) === oui)) return connu.trajet;
  liensDe(g); // hors du suivi : ils se calculent pour toute la carte
  const portes = new Map<string, readonly [Porte, boolean]>();
  const passer = (p: Porte): boolean => {
    let r = portes.get(p.ouvertureId);
    if (!r) portes.set(p.ouvertureId, (r = [p, passe(p)]));
    return r[1];
  };
  const arreter = suivre(g);
  const trajet = explorer(g, depart, but, passer, n, max);
  const vues = arreter();
  if (souvenirs.size >= SOUVENIRS_MAX) souvenirs.clear();
  souvenirs.set(cle, { trajet, tuiles: [...vues].map((k) => [k, tuileNumero(g, k)] as const), portes: [...portes.values()] });
  return trajet;
}

function explorer(g: Grille, depart: Vec, but: But, passe: (porte: Porte) => boolean, neige: number, max: number): Trajet {
  const { cote } = g;
  // Les cases d'arrivée : assez près, et sans mur entre elles et le but.
  const buts = new Set<number>();
  const r = Math.ceil(but.portee) + 1;
  for (let y = Math.floor(but.y) - r; y <= Math.floor(but.y) + r; y++) for (let x = Math.floor(but.x) - r; x <= Math.floor(but.x) + r; x++) if (coutCase(g, x, y) && arrive(g, pointCase(g, x, y), but)) buts.add(y * cote + x);
  const debut = caseVisible(g, depart, 1) ?? caseVisible(g, depart, 3);
  if (!buts.size || !debut) return { points: null, cases: 0, motif: debut ? 'place' : 'enferme' };

  const premier = debut.y * cote + debut.x;
  if (![...buts].some((b) => peutEtreRelie(g, premier, b))) return { points: null, cases: 0, motif: 'eau' };
  const tour = estClos(g, buts, premier, passe);
  if (tour.clos) {
    const motif: Motif = !estClos(g, buts, premier, () => true).clos ? 'barree' : aCote(g, but, 'bati', 8) ? 'murs' : aCote(g, but, 'cloture', 30) ? 'cloture' : 'place';
    return { points: null, cases: tour.cases, motif };
  }
  const sortie = estClos(g, new Set([premier]), -1, passe, buts);
  if (sortie.clos) return { points: null, cases: tour.cases + sortie.cases, motif: estClos(g, new Set([premier]), -1, () => true, buts).clos ? 'enferme' : 'barree' };

  /** Coût d'une case avec la neige du moment. */
  const peine = (c: number): number => (neige && c ? c * (1 + neige * (c <= MARCHE.pave ? RALENTI_NEIGE.route : RALENTI_NEIGE.herbe)) : c);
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
    if (buts.has(k)) return { points: retracer(g, depart, k, empruntes, peine), cases };
    if (++cases > max) return { points: null, cases, motif: 'loin' };
    const x = k % cote;
    const y = (k - x) / cote;
    const ici = peine(coutCase(g, x, y));
    const mur = presDunMur(g, x, y);
    const p = mur ? pointCase(g, x, y) : null;
    for (const [dx, dy, l] of PAS) {
      const [u, v] = [x + dx, y + dy];
      const cout = peine(coutCase(g, u, v));
      if (!cout) continue;
      const vers = v * cote + u;
      if (finies[vers] === numero) continue;
      // Pas de diagonale au ras d'un coin infranchissable.
      if (dx && dy && (!coutCase(g, u, y) || !coutCase(g, x, v))) continue;
      const q = p && pointCase(g, u, v);
      if (p && !voieLibre(g, p, q!)) continue;
      relacher(k, vers, u, v, couts[k]! + (l * (ici + cout)) / 2 + (p && encombree(g, p, q!) ? ENJAMBER : 0), null);
    }
    for (const lien of liens.get(k) ?? []) if (finies[lien.vers] !== numero && passe(lien.porte)) relacher(k, lien.vers, lien.vers % cote, Math.floor(lien.vers / cote), couts[k]! + lien.longueur, lien);
  }
  return { points: null, cases, motif: aCote(g, but, 'bati', 8) ? 'murs' : aCote(g, but, 'cloture', 30) ? 'cloture' : 'eau' };
}

/** Le but est-il enfermé ? On part de lui : un petit espace dont on a fait le tour sans trouver le départ n'a pas d'issue. */
function estClos(g: Grille, buts: ReadonlySet<number>, depart: number, passe: (porte: Porte) => boolean, sorties?: ReadonlySet<number>): { clos: boolean; cases: number } {
  const { cote } = g;
  const liens = liensDe(g);
  const vues = new Set(buts);
  for (const k of vues) {
    if (k === depart || vues.size > CLOS_MAX || sorties?.has(k)) return { clos: false, cases: vues.size };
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

interface Point {
  p: Vec;
  /** Point de porte, à garder absolument. */
  fixe: boolean;
}
function retracer(g: Grille, depart: Vec, fin: number, empruntes: ReadonlyMap<number, Lien>, peine: (c: number) => number): Vec[] {
  const pts: Point[] = [];
  for (let k = fin; k >= 0; k = parents[k]!) {
    pts.push({ p: pointCase(g, k % g.cote, Math.floor(k / g.cote)), fixe: false });
    const lien = empruntes.get(k);
    if (lien) for (let i = lien.points.length - 1; i >= 0; i--) pts.push({ p: lien.points[i]!, fixe: true });
  }
  pts.push({ p: depart, fixe: false });
  pts.reverse();
  // On tend le fil : tout droit dès que ce n'est pas plus pénible que de suivre les cases.
  const cumul = [0];
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1]!.p, pts[i]!.p];
    const c = coutDroit(g, a, b, peine);
    cumul.push(cumul[i - 1]! + (c < Infinity ? c : Math.hypot(b.x - a.x, b.y - a.y) * 2 + ENJAMBER));
  }
  const droit: Point[] = [pts[0]!];
  for (let i = 0; i < pts.length - 1; ) {
    let j = i + 1;
    while (j + 1 < pts.length && !pts[j]!.fixe && coutDroit(g, pts[i]!.p, pts[j + 1]!.p, peine) <= (cumul[j + 1]! - cumul[i]!) * TOLERANCE_DROIT) j++;
    droit.push(pts[j]!);
    i = j;
  }
  return arrondir(g, contourner(g, droit)).slice(1).map((q) => q.p);
}
/** Écarte le trajet des troncs et des rochers qu'il traverse, juste ce qu'il faut. */
function contourner(g: Grille, pts: readonly Point[]): Point[] {
  const res = [pts[0]!];
  for (let i = 1; i < pts.length; i++) {
    const fin = pts[i]!;
    if (!(pts[i - 1]!.fixe && fin.fixe)) {
      const a = pts[i - 1]!.p;
      const l = Math.hypot(fin.p.x - a.x, fin.p.y - a.y);
      const b = { x0: Math.min(a.x, fin.p.x), y0: Math.min(a.y, fin.p.y), x1: Math.max(a.x, fin.p.x), y1: Math.max(a.y, fin.p.y) };
      const ronds = l < 1 ? [] : rondsPres(g, b).map((o) => ({ o, ...projeter(o, a, fin.p) })).filter((x) => x.d < x.o.r + FROLER && x.t * l > x.o.r + 0.3 && (1 - x.t) * l > x.o.r + 0.3).sort((x, y) => x.t - y.t || x.o.x - y.o.x);
      for (const { o, point, d } of ronds) {
        const ici = res[res.length - 1]!.p;
        const n = d > 1e-6 ? { x: (point.x - o.x) / d, y: (point.y - o.y) / d } : { x: -(fin.p.y - a.y) / l, y: (fin.p.x - a.x) / l };
        for (const s of [1, -1]) {
          const w = { x: o.x + n.x * s * (o.r + FROLER), y: o.y + n.y * s * (o.r + FROLER) };
          if (!toutDroit(g, ici, w) || !toutDroit(g, w, fin.p)) continue;
          res.push({ p: w, fixe: false });
          break;
        }
      }
    }
    res.push(fin);
  }
  return res;
}
/** Un angle se prend en deux petits virages. Rien ne bouge près d'une porte ni d'un mur trop proche. */
function arrondir(g: Grille, pts: readonly Point[]): Point[] {
  const res = [pts[0]!];
  for (let i = 1; i < pts.length - 1; i++) {
    const [a, q, b] = [res[res.length - 1]!.p, pts[i]!, pts[i + 1]!.p];
    const [la, lb] = [Math.hypot(q.p.x - a.x, q.p.y - a.y), Math.hypot(b.x - q.p.x, b.y - q.p.y)];
    const virage = la && lb ? ((q.p.x - a.x) * (b.x - q.p.x) + (q.p.y - a.y) * (b.y - q.p.y)) / (la * lb) : 1;
    const k = Math.min(ARRONDI, la / 3, lb / 3);
    if (!q.fixe && virage < 0.97 && k > 0.1) {
      const [u, v] = [{ x: q.p.x + ((a.x - q.p.x) * k) / la, y: q.p.y + ((a.y - q.p.y) * k) / la }, { x: q.p.x + ((b.x - q.p.x) * k) / lb, y: q.p.y + ((b.y - q.p.y) * k) / lb }];
      if (toutDroit(g, a, u) && toutDroit(g, u, v) && toutDroit(g, v, b)) {
        res.push({ p: u, fixe: false }, { p: v, fixe: false });
        continue;
      }
    }
    res.push(q);
  }
  if (pts.length > 1) res.push(pts[pts.length - 1]!);
  return res;
}

const telQuel = (c: number): number => c;
/** Peine pour aller tout droit de a à b ; Infinity si un mur, une case interdite ou un meuble est sur le trait. */
export function coutDroit(g: Grille, a: Vec, b: Vec, peine: (c: number) => number = telQuel): number {
  const l = Math.hypot(b.x - a.x, b.y - a.y);
  if (l > LIGNE_MAX) return Infinity;
  let [x, y] = [Math.floor(a.x), Math.floor(a.y)];
  const [fx, fy] = [Math.floor(b.x), Math.floor(b.y)];
  let cout = coutCase(g, x, y);
  if (!cout) return Infinity;
  let pres = presDunMur(g, x, y);
  const [sx, sy] = [b.x > a.x ? 1 : -1, b.y > a.y ? 1 : -1];
  const [ix, iy] = [b.x === a.x ? Infinity : Math.abs(1 / (b.x - a.x)), b.y === a.y ? Infinity : Math.abs(1 / (b.y - a.y))];
  let tx = ix === Infinity ? Infinity : (sx > 0 ? x + 1 - a.x : a.x - x) * ix;
  let ty = iy === Infinity ? Infinity : (sy > 0 ? y + 1 - a.y : a.y - y) * iy;
  let t = 0;
  let somme = 0;
  for (let n = 0; (x !== fx || y !== fy) && n < 200; n++) {
    const s = Math.min(1, tx, ty);
    somme += (s - t) * l * peine(cout);
    t = s;
    if (Math.abs(tx - ty) < 1e-9) {
      if (!coutCase(g, x + sx, y) || !coutCase(g, x, y + sy)) return Infinity;
      [x, y, tx, ty] = [x + sx, y + sy, tx + ix, ty + iy];
    } else if (tx < ty) [x, tx] = [x + sx, tx + ix];
    else [y, ty] = [y + sy, ty + iy];
    cout = coutCase(g, x, y);
    if (!cout) return Infinity;
    pres ||= presDunMur(g, x, y);
  }
  if (x !== fx || y !== fy || (pres && (!voieLibre(g, a, b) || encombree(g, a, b)))) return Infinity;
  return somme + (1 - t) * l * peine(cout);
}
/** Peut-on aller tout droit de a à b, sans mur, ni case interdite, ni meuble sur le trait ? */
export const toutDroit = (g: Grille, a: Vec, b: Vec): boolean => coutDroit(g, a, b) < Infinity;
/** Un trajet en cours est-il encore praticable ? Un mur, une clôture ou un rocher ont pu naître en travers. */
export function praticable(g: Grille, depart: Vec, points: readonly Vec[]): boolean {
  let a = depart;
  for (const b of points) {
    if (!coutCase(g, Math.floor(b.x), Math.floor(b.y)) || !voieLibre(g, a, b, true)) return false;
    const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 0.5);
    for (let i = 1; i < n; i++) if (!coutCase(g, Math.floor(a.x + ((b.x - a.x) * i) / n), Math.floor(a.y + ((b.y - a.y) * i) / n))) return false;
    a = b;
  }
  return true;
}

export function longueurChemin(depart: Vec, points: readonly Vec[]): number {
  let l = 0;
  let p = depart;
  for (const q of points) [l, p] = [l + Math.hypot(q.x - p.x, q.y - p.y), q];
  return l;
}
