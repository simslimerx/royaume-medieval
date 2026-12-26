import type { Carte, Climat, Espece } from '../../carte/contrat';
import { bruit1, hacher } from '../alea';
import type { ObjetScene, Vec } from '../contrat';
import { echelleCtx } from '../encre';
import { type Boite, ovale } from '../formes';
import { alpha, melanger } from '../palette';
import { C, Champs, pasDuReseau } from '../terrain/champs';
import { glaceEn, neigeEn } from '../terrain/sol';
import { RETENUE } from '../terrain/teintes';
import { rampe } from './outils';

/**
 * Traces de pas dans la neige : pistes de gens et d'animaux, sentiers tassés.
 *
 *   dessinerTraces(ctx, { pistes, sentiers }, zone, { milieu })   ctx en mètres du monde ; à peindre juste après le terrain
 *
 * Chaque empreinte dépend de sa seule place le long du chemin (en mètres depuis le départ) : prolonger une piste ne
 * déplace pas les pas déjà faits, et deux blocs voisins peignent les mêmes. Tout est regroupé par âge et par épaisseur
 * de neige : quelques remplissages pour des centaines de pas.
 */

export type Marcheur = 'personne' | Exclude<Espece, 'poisson'>;

export interface Piste {
  /** Stable pour toute la vie de la piste. */
  graine: number;
  qui: Marcheur;
  /** Points de passage, en mètres du monde, du plus ancien au plus récent. Pour un oiseau : seulement au sol. */
  chemin: readonly Vec[];
  /** 0 = toute fraîche, 1 = recouverte. Un seul âge, ou un par point du chemin. */
  age: number | readonly number[];
  allure?: 'marche' | 'course';
  /** Taille de la personne : 1 = adulte, 0,7 = enfant. */
  taille?: number;
  /** Mètres déjà retirés au début du chemin (vieux points oubliés) : les pas restants ne bougent pas. */
  depart?: number;
}

export interface Sentier {
  graine: number;
  chemin: readonly Vec[];
  /** Neige tassée, 0..1, en tout ou par point : voir `tassement`. Sous 0,15, il n'y a encore que des pas. */
  passages: number | readonly number[];
  /** Comme pour une piste : la neige fraîche le recouvre. */
  age?: number;
}

export interface Traces {
  pistes?: readonly Piste[];
  sentiers?: readonly Sentier[];
}

/** Ce que l'on foule en un point : épaisseur de neige et glace, 0..1. Rien ne se marque sans neige. */
export interface Milieu {
  neige: number;
  glace: number;
}
export type LireMilieu = (x: number, y: number) => Milieu;

/** Neige tassée par `n` passages récents : on devine le sentier vers 4, il est net vers 15, la terre perce vers 25. */
export const tassement = (n: number): number => 1 - Math.exp(-Math.max(0, n) / 17);

// ───────────── Empreintes ─────────────

/** Une empreinte : ses morceaux (m), pointe vers +x, pied gauche. `long` : sa longueur, pour le niveau de détail. */
interface Pied {
  long: number;
  morceaux: readonly (readonly Vec[])[];
}
interface Allure {
  pied: Pied;
  /** Avance d'un pas au suivant (m), et écart de chaque côté de la ligne de marche. */
  pas: number;
  ecart: number;
  /** Pointe tournée vers le dehors (rad). */
  ouvert: number;
  /** Pose groupée : décalages des pieds d'un même bond, au lieu de pas alternés. */
  bond?: readonly Vec[];
}

const p = (...c: number[]): Vec[] => Array.from({ length: c.length / 2 }, (_, i) => ({ x: c[i * 2]!, y: c[i * 2 + 1]! }));
const rond = (x: number, y: number, a: number, b: number, angle = 0, n = 8): Vec[] => ovale(x, y, a, b, 1, 0, angle, n);
const symetrie = (q: readonly Vec[]): Vec[] => q.map((s) => ({ x: s.x, y: -s.y })).reverse();
const grossir = (f: Pied, k: number): Pied => ({ long: f.long * k, morceaux: f.morceaux.map((q) => q.map((s) => ({ x: s.x * k, y: s.y * k }))) });

/** Semelle et talon, cambrure du côté du dedans (le dedans d'un pied gauche est en +y). */
const CHAUSSURE: Pied = { long: 0.34, morceaux: [
  p(0.17, 0.012, 0.155, -0.035, 0.1, -0.066, 0.03, -0.062, -0.035, -0.045, -0.035, 0.024, 0.03, 0.05, 0.1, 0.06, 0.15, 0.046),
  p(-0.062, -0.043, -0.12, -0.047, -0.16, -0.026, -0.168, 0.006, -0.15, 0.036, -0.105, 0.045, -0.062, 0.03),
] };
/** Deux onglons en croissant, joints à l'avant. */
const onglon = (l: number, w: number, fente: number): Vec[] => p(l / 2, fente * 0.35, l * 0.3, fente + w * 0.75, -l * 0.1, fente + w, -l * 0.42, fente + w * 0.85, -l / 2, fente + w * 0.4, -l * 0.3, fente, l * 0.15, fente * 0.8);
const sabot = (l: number, w: number, fente: number, ...plus: Vec[][]): Pied => ({ long: l, morceaux: [onglon(l, w, fente), symetrie(onglon(l, w, fente)), ...plus] });
const orteil = (a: number, l: number, w: number): Vec[] => {
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const en = (x: number, y: number): Vec => ({ x: x * c - y * s, y: x * s + y * c });
  return [en(0, -w), en(l * 0.6, -w * 0.8), en(l, 0), en(l * 0.6, w * 0.8), en(0, w)];
};
const CERF = sabot(0.155, 0.046, 0.012);
const SANGLIER = sabot(0.125, 0.052, 0.013, rond(-0.1, -0.062, 0.022, 0.013, 0.5, 6), rond(-0.1, 0.062, 0.022, 0.013, -0.5, 6));
const RENARD: Pied = { long: 0.12, morceaux: [
  p(0.008, 0, -0.012, -0.03, -0.045, -0.034, -0.038, 0, -0.045, 0.034, -0.012, 0.03),
  rond(0.05, -0.016, 0.02, 0.012, 0, 6), rond(0.05, 0.016, 0.02, 0.012, 0, 6), rond(0.018, -0.044, 0.018, 0.012, -0.3, 6), rond(0.018, 0.044, 0.018, 0.012, 0.3, 6),
] };
/** Le lapin : ses longues pattes de derrière tombent devant les petites. */
const LAPIN: Pied = { long: 0.34, morceaux: [rond(0.11, -0.055, 0.075, 0.028, -0.08), rond(0.11, 0.055, 0.075, 0.028, 0.08), rond(-0.06, 0.016, 0.03, 0.02, 0, 6), rond(-0.155, -0.012, 0.03, 0.02, 0, 6)] };
const OISEAU: Pied = { long: 0.13, morceaux: [orteil(0, 0.08, 0.0085), orteil(0.55, 0.068, 0.0085), orteil(-0.55, 0.068, 0.0085), orteil(Math.PI, 0.05, 0.0075)] };
const CANARD: Pied = { long: 0.13, morceaux: [p(-0.05, 0, 0.045, -0.06, 0.042, -0.026, 0.08, 0, 0.042, 0.026, 0.045, 0.06)] };

/** Galop : les quatre pieds groupés, puis un grand vide. */
const galop = (l: number, e: number): Vec[] => p(l, e, l * 0.62, -e, -l * 0.35, e * 0.6, -l, -e * 0.6);

const ALLURES: Record<Marcheur, { marche: Allure; course: Allure }> = {
  // Mêmes foulées que les poses « marcher » et « courir » des personnages : 1,3 et 2 m par cycle de deux pas.
  personne: { marche: { pied: CHAUSSURE, pas: 0.65, ecart: 0.1, ouvert: 0.13 }, course: { pied: CHAUSSURE, pas: 1, ecart: 0.055, ouvert: 0.05 } },
  cerf: { marche: { pied: CERF, pas: 0.65, ecart: 0.09, ouvert: 0.1 }, course: { pied: CERF, pas: 2.6, ecart: 0, ouvert: 0, bond: galop(0.42, 0.13) } },
  biche: { marche: { pied: grossir(CERF, 0.84), pas: 0.575, ecart: 0.07, ouvert: 0.06 }, course: { pied: grossir(CERF, 0.84), pas: 2.3, ecart: 0, ouvert: 0, bond: galop(0.38, 0.11) } },
  sanglier: { marche: { pied: SANGLIER, pas: 0.4, ecart: 0.1, ouvert: 0.16 }, course: { pied: SANGLIER, pas: 1.7, ecart: 0, ouvert: 0, bond: galop(0.36, 0.12) } },
  // Le renard marche sur un fil.
  renard: { marche: { pied: RENARD, pas: 0.35, ecart: 0.018, ouvert: 0 }, course: { pied: RENARD, pas: 1.3, ecart: 0, ouvert: 0, bond: galop(0.26, 0.07) } },
  lapin: { marche: { pied: LAPIN, pas: 0.6, ecart: 0, ouvert: 0, bond: p(0, 0) }, course: { pied: LAPIN, pas: 1.3, ecart: 0, ouvert: 0, bond: p(0, 0) } },
  // L'oiseau sautille à pieds joints, le canard se dandine, les pieds en dedans.
  oiseau: { marche: { pied: OISEAU, pas: 0.2, ecart: 0, ouvert: 0, bond: p(0, -0.042, 0.012, 0.042) }, course: { pied: OISEAU, pas: 0.3, ecart: 0, ouvert: 0, bond: p(0, -0.042, 0.012, 0.042) } },
  canard: { marche: { pied: CANARD, pas: 0.17, ecart: 0.06, ouvert: -0.28 }, course: { pied: CANARD, pas: 0.24, ecart: 0.05, ouvert: -0.2 } },
};

/** Le même pied, réduit à une tache quand il ne fait que quelques pixels. */
const simples = new Map<Pied, Pied>();
function simple(f: Pied): Pied {
  let s = simples.get(f);
  if (!s) {
    const large = Math.max(...f.morceaux.flat().map((q) => Math.abs(q.y)));
    simples.set(f, (s = { long: f.long, morceaux: [rond(0, 0, f.long * 0.48, large * 0.85, 0, 7)] }));
  }
  return s;
}

// ───────────── Chemins ─────────────

/** Un chemin mesuré : on y lit une place, une direction ou une valeur à `s` mètres du départ. */
export class Trajet {
  readonly cumul: number[] = [0];
  constructor(readonly pts: readonly Vec[]) {
    for (let i = 1; i < pts.length; i++) this.cumul.push(this.cumul[i - 1]! + Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.y - pts[i - 1]!.y));
  }
  get long(): number {
    return this.cumul[this.cumul.length - 1]!;
  }
  private rang(s: number): [number, number] {
    let [a, b] = [0, this.cumul.length - 1];
    while (b - a > 1) {
      const m = (a + b) >> 1;
      if (this.cumul[m]! <= s) a = m;
      else b = m;
    }
    const l = this.cumul[b]! - this.cumul[a]!;
    return [a, l > 0 ? Math.max(0, Math.min(1, (s - this.cumul[a]!) / l)) : 0];
  }
  en(s: number): Vec {
    const [i, t] = this.rang(s);
    const [a, b] = [this.pts[i]!, this.pts[i + 1] ?? this.pts[i]!];
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
  }
  /** Direction lissée sur `r` mètres : un angle du chemin ne casse pas la marche. */
  cap(s: number, r: number): number {
    const [a, b] = [this.en(s - r), this.en(s + r)];
    return Math.atan2(b.y - a.y, b.x - a.x);
  }
  valeur(v: number | readonly number[], s: number): number {
    if (typeof v === 'number') return v;
    const [i, t] = this.rang(s);
    const a = v[i] ?? v[v.length - 1] ?? 0;
    return a + ((v[i + 1] ?? a) - a) * t;
  }
  /** Morceaux [s0, s1] du chemin qui passent dans la zone élargie de `marge`. */
  proches(z: Boite, marge: number): [number, number][] {
    const res: [number, number][] = [];
    for (let i = 1; i < this.pts.length; i++) {
      const [a, b] = [this.pts[i - 1]!, this.pts[i]!];
      if (Math.max(a.x, b.x) < z.x0 - marge || Math.min(a.x, b.x) > z.x1 + marge || Math.max(a.y, b.y) < z.y0 - marge || Math.min(a.y, b.y) > z.y1 + marge) continue;
      const fin = res[res.length - 1];
      if (fin && fin[1] >= this.cumul[i - 1]!) fin[1] = this.cumul[i]!;
      else res.push([this.cumul[i - 1]!, this.cumul[i]!]);
    }
    return res;
  }
}

// ───────────── Peinture ─────────────

interface Pose {
  x: number;
  y: number;
  c: number;
  s: number;
  /** -1 : pied droit, dessin retourné. */
  cote: 1 | -1;
  pied: Pied;
  taille: number;
}

const RIVE = '#ffffff';
const CREUX = '#5f78ae';
const FOND = '#9db0d6';
const TERRE = '#6f6a4a';
const SOUS_GLACE = '#2f6688';
/** Au-delà, une trace est effacée ; en deçà de NEIGE_MIN, le sol nu ne marque pas. */
const NEIGE_MIN = 0.1;

type Ctx = Pick<CanvasRenderingContext2D, 'beginPath' | 'moveTo' | 'lineTo' | 'closePath' | 'fill' | 'fillStyle'>;

/** Même matière, même âge : un seul remplissage. Les paliers sont assez fins pour que l'œil ne voie pas les marches. */
class Lots {
  private readonly lots = new Map<number, Pose[]>();
  ajouter(age: number, m: Milieu, pose: Pose): void {
    const cle = Math.round(age * 16) * 100 + Math.round(Math.min(1, m.neige) * 8) * 10 + Math.round(Math.min(1, m.glace) * 4);
    const l = this.lots.get(cle);
    if (l) l.push(pose);
    else this.lots.set(cle, [pose]);
  }
  /** Les plus vieilles d'abord ; l'ordre ne dépend pas du bloc peint. */
  peindre(ctx: Ctx, e: number, force = 1): void {
    for (const cle of [...this.lots.keys()].sort((a, b) => b - a)) {
      const [age, neige, glace] = [Math.floor(cle / 100) / 16, (Math.floor(cle / 10) % 10) / 8, (cle % 10) / 4];
      this.lot(ctx, this.lots.get(cle)!, e, force, age, neige, glace);
    }
  }
  private lot(ctx: Ctx, poses: readonly Pose[], e: number, force: number, age: number, neige: number, glace: number): void {
    // Nette, puis adoucie par le vent, puis comblée. Sur la glace, le vent n'a presque rien à adoucir.
    const doux = rampe(0.12, 0.75, age) * (1 - 0.65 * glace);
    const f = force * (1 - 0.4 * rampe(0, 0.6, age)) * (1 - rampe(0.6, 1, age)) * rampe(NEIGE_MIN * 0.8, 0.45, Math.max(neige, glace));
    if (f < 0.02) return;
    // Neige mince : le pied va jusqu'au sol, et le bourrelet disparaît.
    const mince = (1 - rampe(0.25, 0.75, neige)) * (1 - glace);
    const creux = melanger(melanger(CREUX, TERRE, 0.75 * mince), SOUS_GLACE, glace);
    const remplir = (couleur: string, a: number, dx: number, k: number, lisible: number): void => {
      ctx.beginPath();
      let vide = true;
      for (const q of poses) {
        const px = q.pied.long * q.taille * e;
        if (px < lisible) continue;
        vide = false;
        const d = dx * Math.min(0.03, q.pied.long * q.taille * 0.12);
        const r = q.taille * k;
        for (const m of (px < 6 ? simple(q.pied) : q.pied).morceaux) {
          // Un pied retourné se parcourt à l'envers : tous tournent dans le même sens, et se réunissent sans trou.
          for (let i = 0; i < m.length; i++) {
            const s = m[q.cote > 0 ? i : m.length - 1 - i]!;
            const [u, v] = [s.x * r, s.y * r * q.cote];
            const [x, y] = [q.x + u * q.c - v * q.s + d, q.y + u * q.s + v * q.c + d];
            if (i) ctx.lineTo(x, y);
            else ctx.moveTo(x, y);
          }
          ctx.closePath();
        }
      }
      if (vide) return;
      ctx.fillStyle = alpha(couleur, Math.min(1, a * f));
      ctx.fill();
    };
    // La lumière vient du haut à gauche : bord éclairé en bas à droite, paroi à l'ombre en haut à gauche.
    if (mince < 0.9) remplir(RIVE, 0.85 * (1 - 0.7 * doux) * (1 - mince), 1, 1 + 0.06 * doux, 4);
    if (doux > 0.05) remplir(creux, 0.3 * doux, 0, 1.28, 4);
    remplir(creux, 0.92 - 0.42 * doux, 0, 1 - 0.1 * doux, 1.4);
    remplir(melanger(melanger(FOND, creux, 0.6 * mince), '#a9cddb', 0.5 * glace), 0.75 * (1 - 0.5 * doux), 0.5, 0.86, 8);
  }
}

function semerPiste(lots: Lots, q: Piste, z: Boite, milieu: LireMilieu): void {
  if (q.chemin.length < 2) return;
  const t = new Trajet(q.chemin);
  const taille = q.taille ?? 1;
  const course = q.allure === 'course';
  const a = ALLURES[q.qui][course ? 'course' : 'marche'];
  const pas = a.pas * (q.qui === 'personne' ? 0.35 + 0.65 * taille : 1);
  const depart = q.depart ?? 0;
  const lisse = Math.min(0.3, pas * 0.5);
  let dernier = -1;
  for (const [s0, s1] of t.proches(z, 1)) {
    // La place d'un pas se compte depuis le vrai départ. Le dernier attend que la direction soit connue devant lui.
    for (let k = Math.max(dernier + 1, Math.ceil((s0 + depart) / pas - 0.5)); (k + 0.5) * pas - depart <= Math.min(s1, t.long - lisse); k++) {
      dernier = k;
      const s = (k + 0.5) * pas - depart + (hacher(q.graine, k, 1) - 0.5) * pas * 0.14;
      if (s < 0) continue;
      const o = t.en(s);
      const cap = t.cap(s, lisse) + (hacher(q.graine, k, 2) - 0.5) * 0.12;
      const age = t.valeur(q.age, s);
      if (age >= 1) continue;
      const [c, n] = [Math.cos(cap), Math.sin(cap)];
      const poser = (u: number, v: number, cote: 1 | -1): void => {
        const [x, y] = [o.x + u * c - v * n, o.y + u * n + v * c];
        if (x < z.x0 - 0.5 || x > z.x1 + 0.5 || y < z.y0 - 0.5 || y > z.y1 + 0.5) return;
        const m = milieu(x, y);
        if (Math.max(m.neige, m.glace * 0.6) < NEIGE_MIN) return;
        // Pied gauche : à gauche de la marche, donc du côté des y négatifs ; sa pointe s'ouvre vers le dehors.
        const b = cap - cote * a.ouvert;
        lots.ajouter(age, m, { x, y, c: Math.cos(b), s: Math.sin(b), cote, pied: a.pied, taille });
      };
      if (a.bond) for (const b of a.bond) poser(b.x, b.y * (k % 2 ? 1 : -1), 1);
      else {
        const cote = k % 2 ? 1 : -1;
        poser(0, -cote * a.ecart * taille * (0.85 + 0.3 * hacher(q.graine, k, 3)), cote);
      }
    }
  }
}

const PAS_SENTIER = 0.1;

function peindreSentier(ctx: Ctx, q: Sentier, z: Boite, e: number, milieu: LireMilieu): void {
  const age = q.age ?? 0;
  const f = 1 - rampe(0.45, 1, age);
  if (q.chemin.length < 2 || f < 0.02) return;
  const t = new Trajet(q.chemin);
  const pieds = new Lots();
  const boue = new Lots();
  interface Travers { o: Vec; nx: number; ny: number; g: number; d: number; tg: number; td: number }
  const bandes: Travers[][] = [];
  for (const [s0, s1] of t.proches(z, 1.5)) {
    const bande: Travers[] = [];
    const lus = new Map<number, Milieu>();
    const lire = (i: number): Milieu => {
      let m = lus.get(i);
      if (!m) {
        const o = t.en(Math.max(0, Math.min(t.long, i * PAS_SENTIER)));
        lus.set(i, (m = milieu(o.x, o.y)));
      }
      return m;
    };
    /** Neige moyenne sur un mètre et demi : le sentier s'effile au bord d'une plaque, mais s'arrête net à une route. */
    const epaisseur = (i: number): number => {
      let somme = 0;
      for (let k = -8; k <= 8; k++) somme += lire(i + k).neige;
      return Math.min(somme / 17, lire(i).neige * 3);
    };
    // Points fixes le long du chemin : tous les blocs lisent les mêmes.
    for (let i = Math.floor(s0 / PAS_SENTIER); i <= Math.ceil(s1 / PAS_SENTIER); i++) {
      const s = Math.min(t.long, i * PAS_SENTIER);
      const o = t.en(s);
      const cap = t.cap(s, 0.35);
      const m = lire(i);
      const n = t.valeur(q.passages, s);
      // Le sentier s'effile à ses deux bouts et là où la neige manque.
      const large = (0.12 + 0.24 * n) * rampe(0.12, 0.35, n) * rampe(NEIGE_MIN * 0.5, 0.6, epaisseur(i)) * (0.35 + 0.65 * rampe(0, 0.7, Math.min(s, t.long - s)));
      const [nx, ny] = [-Math.sin(cap), Math.cos(cap)];
      // Bord mordu par les pas : de longues ondulations, et des bosses de la taille d'un pied.
      const bord = (g: number): number => large * (1 + 0.26 * bruit1(s * 1.3, g) + 0.2 * bruit1(s * 4.6, g + 1));
      // La terre perce par flaques, là où l'on marche le plus.
      const perce = rampe(0.72, 1, n) * rampe(-0.3, 0.5, 0.7 * bruit1(s * 1.15, q.graine + 4) + 0.75 * bruit1(s * 3.1, q.graine + 5));
      const terre = large * 0.62 * perce;
      const derive = 0.16 * large * bruit1(s * 0.9, q.graine + 6);
      bande.push({ o, nx, ny, g: bord(q.graine), d: bord(q.graine + 9), tg: terre - derive * perce, td: terre + derive * perce });
      if (large > 0.03) {
        // Suite du nombre d'or : les pas couvrent toute la largeur, sans rangs ni vides.
        const v = (((i * 0.618034) % 1) - 0.5 + (hacher(q.graine, i, 1) - 0.5) * 0.2) * 1.6 * large;
        const b = cap + (hacher(q.graine, i, 2) < 0.5 ? 0 : Math.PI) + (hacher(q.graine, i, 3) - 0.5) * 0.6;
        const surTerre = Math.abs(v) < terre * 1.1;
        (surTerre ? boue : pieds).ajouter(age, surTerre ? { neige: 0.25, glace: 0 } : m, { x: o.x + nx * v, y: o.y + ny * v, c: Math.cos(b), s: Math.sin(b), cote: i % 2 ? 1 : -1, pied: CHAUSSURE, taille: 0.92 });
      }
      if (s >= t.long) break;
    }
    bandes.push(bande);
  }
  /** `x` : demi-largeur à gauche et à droite, `d` : décalage vers la lumière ou l'ombre. */
  const ruban = (couleur: string, a: number, d: number, cote: (q: Travers) => readonly [number, number]): void => {
    ctx.beginPath();
    let vide = true;
    for (const b of bandes) {
      for (let i = 1; i < b.length; i++) {
        const [u, v] = [b[i - 1]!, b[i]!];
        const [[g0, d0], [g1, d1]] = [cote(u), cote(v)];
        if (g0 + d0 <= 0.002 && g1 + d1 <= 0.002) continue;
        vide = false;
        ctx.moveTo(u.o.x - u.nx * g0 + d, u.o.y - u.ny * g0 + d);
        ctx.lineTo(v.o.x - v.nx * g1 + d, v.o.y - v.ny * g1 + d);
        ctx.lineTo(v.o.x + v.nx * d1 + d, v.o.y + v.ny * d1 + d);
        ctx.lineTo(u.o.x + u.nx * d0 + d, u.o.y + u.ny * d0 + d);
        ctx.closePath();
      }
    }
    if (vide) return;
    ctx.fillStyle = alpha(couleur, a * f);
    ctx.fill();
  };
  const doux = rampe(0.1, 0.7, age);
  ruban(RIVE, 0.75 * (1 - 0.6 * doux), 0.035, (s) => [s.g * 1.04, s.d * 1.04]);
  ruban(CREUX, 0.14, 0, (s) => [s.g * 1.22, s.d * 1.22]);
  ruban('#8093be', 0.8 - 0.35 * doux, 0, (s) => [s.g, s.d]);
  ruban('#c3cde0', 0.9 - 0.25 * doux, 0.026, (s) => [s.g * 0.92, s.d * 0.92]);
  ruban('#a89a80', 0.45 * (1 - doux), 0, (s) => [s.tg * 1.35, s.td * 1.35]);
  ruban('#86714f', 0.65 * (1 - doux), 0.01, (s) => [s.tg, s.td]);
  boue.peindre(ctx, e, 1.1);
  pieds.peindre(ctx, e, 0.5);
}

export interface OptionsTraces {
  milieu: LireMilieu;
  /** Pixels par mètre ; lu sur `ctx` par défaut. */
  echelle?: number;
}

/** Peint ce qui tombe dans `zone` (m). `ctx` est en mètres du monde ; il doit être rogné au bloc par l'appelant. */
export function dessinerTraces(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, traces: Traces, zone: Boite, o: OptionsTraces): void {
  const c = ctx as CanvasRenderingContext2D;
  const e = o.echelle ?? echelleCtx(c);
  for (const s of traces.sentiers ?? []) peindreSentier(c, s, zone, e, o.milieu);
  const lots = new Lots();
  for (const q of traces.pistes ?? []) semerPiste(lots, q, zone, o.milieu);
  lots.peindre(c, e);
}

/** Rectangle à repeindre quand cette piste ou ce sentier change. `depuis` : premier point touché. */
export function empriseTraces(q: { chemin: readonly Vec[] }, depuis = 0): Boite {
  const pts = q.chemin.slice(Math.max(0, depuis - 1));
  const [xs, ys] = [pts.map((s) => s.x), pts.map((s) => s.y)];
  return { x0: Math.min(...xs) - 1, y0: Math.min(...ys) - 1, x1: Math.max(...xs) + 1, y1: Math.max(...ys) + 1 };
}

export interface OptionsMilieu {
  /** Pixels par mètre : le même que pour `dessinerTerrain`. */
  echelle: number;
  /** Couronnes proches (m) : la neige y est plus mince. */
  arbres?: readonly { x: number; y: number; rayon: number }[];
  /** Vrai là où rien ne se marque : route déneigée, pont, plancher, champ couvert... */
  degage?: (x: number, y: number) => boolean;
}

/** Neige et glace telles que le terrain les peint dans `zone` : plaques, sous-bois, lacs gelés ; rien sur l'eau libre. */
export function milieuDuTerrain(carte: Carte, climat: Climat, zone: Boite, o: OptionsMilieu): LireMilieu {
  if (climat.neige <= 0 && climat.gel <= 0) return () => ({ neige: 0, glace: 0 });
  // Un bloc sans trace ne lit rien : il ne coûte rien.
  let lu: Champs | null = null;
  return (x, y) => {
    if (o.degage?.(x, y)) return { neige: 0, glace: 0 };
    const ch = (lu ??= new Champs(carte, zone.x0 - 3, zone.y0 - 3, zone.x1 + 3, zone.y1 + 3, pasDuReseau(o.echelle), true));
    if (ch.lire(C.berge, x, y) > 0) {
      const glace = glaceEn(ch, x, y, climat.gel);
      return glace < 0.6 ? { neige: 0, glace: 0 } : { neige: climat.neige * 0.4, glace };
    }
    let garde = 0;
    let total = 0;
    RETENUE.forEach((r, k) => {
      const part = ch.lire(k, x, y);
      garde += part * r;
      total += part;
    });
    let neige = neigeEn(ch, x, y, climat.neige) * Math.min(1, 0.2 + 0.95 * (total > 0 ? garde / total : 0.8));
    for (const a of o.arbres ?? []) {
      const d = Math.hypot(x - a.x, y - a.y);
      if (d < a.rayon) neige *= 1 - 0.5 * rampe(0, 0.35, 1 - d / a.rayon);
    }
    return { neige, glace: 0 };
  };
}

/** Les mêmes, en objet de scène, pour une planche ou une maquette. Sans `milieu`, la neige est celle du climat, partout. */
export function creerTraces(traces: Traces, zone: Boite, o: Partial<OptionsTraces> = {}): ObjetScene {
  return {
    couche: 'sol',
    dessiner(ctx, env) {
      const neige = env.climat?.neige ?? 0;
      dessinerTraces(ctx, traces, zone, { milieu: () => ({ neige, glace: 0 }), ...o });
    },
  };
}
