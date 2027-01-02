import { type Carte, type Climat, EAUX, SOLS } from '../../carte/contrat';
import { type Boite } from '../formes';
import { PALETTE, alpha, lireCouleur } from '../palette';
import { TABLE, borner01, palier, tablesDeBruit, tirer } from './bruit';
import { C, Champs, M, pasDuReseau, retoucherCarte } from './champs';
import { couverture, glaceDeRiviere, glaceFerme, neigeEn, rangNeige } from './sol';
import { BERGE, DEMI, EAUX_TONS, MATIERES, NEIGE, type Rvb, css, gammeAnnee, gammeFixe, plusClair, plusSombre, teinte, vers } from './teintes';
import { type Toile, grille, poserImage } from './toile';

/**
 * Creuser et remblayer : canaux, étangs, fossés secs, eau comblée, et leurs chantiers.
 *
 * L'eau n'est pas un dessin de plus : la carte est RETOUCHÉE (ces cases deviennent de l'eau, ou de la terre) et le terrain
 * se repeint sur les environs. Le canal a donc l'eau, les berges, la glace et la neige des rivières, et s'y joint sans couture.
 * La terre remuée se pose par-dessus.
 */

type Case = { x: number; y: number };

/** Les eaux à dessiner. Cases d'un mètre ; toutes les parts vont de 0 à 1. `vueDesEaux` la tire de `eauxCreusees(etat)`. */
export interface VueEaux {
  /** Cases en eau. `age` : 0 = berges de terre fraîche, 1 = gagnées par les herbes (1 par défaut). `clair` : 0 = boue, 1 = eau claire (1 par défaut). */
  canaux: readonly (Case & { age?: number; clair?: number })[];
  /** Cases creusées à sec. `age` : 1 = le talus a reverdi (0 par défaut). */
  fosses: readonly (Case & { age?: number })[];
  /** Eau naturelle comblée. `age` : 0 = terre fraîche, 1 = de l'herbe (0 par défaut). */
  remblais: readonly (Case & { age?: number })[];
  /** `part` 0 : prévue seulement, un cordeau en marque le bord. */
  enCours: readonly (Case & { part: number; genre: 'creuser' | 'remblayer' })[];
  /** Cases encore sèches où l'eau arrive : une eau mince et boueuse les gagne. */
  front: readonly Case[];
}

/** Ce que rend `eauxCreusees(etat)` de la simulation ; `depuis` en minutes de jeu, comme `simulation.pas`. */
export interface EauxLues {
  canaux: readonly (Case & { depuis?: number })[];
  fosses: readonly (Case & { depuis?: number })[];
  remblais: readonly (Case & { depuis?: number })[];
  enCours: VueEaux['enCours'];
  front: readonly Case[];
}
const JOUR = 1440;
/** L'eau s'éclaircit en trois heures ; berges et terre reverdissent en trois semaines. */
const [ECLAIRCIR, REVERDIR] = [180, 21 * JOUR] as const;
const vuesFaites = new WeakMap<EauxLues, { de: number; a: number; vue: VueEaux }>();
/**
 * Des dates aux âges. Rend le MÊME objet tant qu'aucun âge n'a franchi un cran : appelable à chaque image. Un remblai sans date
 * est montré à moitié reverdi.
 */
export function vueDesEaux(eaux: EauxLues, pas: number): VueEaux {
  const connue = vuesFaites.get(eaux);
  if (connue && pas >= connue.de && pas < connue.a) return connue.vue;
  let a = Infinity;
  const part = (depuis: number, duree: number, crans: number): number => {
    const c = Math.max(0, Math.min(crans, Math.floor(((pas - depuis) / duree) * crans)));
    if (c < crans) a = Math.min(a, depuis + ((c + 1) * duree) / crans);
    return c / crans;
  };
  const vue: VueEaux = {
    canaux: eaux.canaux.map((c) => (c.depuis === undefined ? c : { x: c.x, y: c.y, age: part(c.depuis, REVERDIR, 8), clair: part(c.depuis, ECLAIRCIR, 4) })),
    fosses: eaux.fosses.map((c) => (c.depuis === undefined ? c : { x: c.x, y: c.y, age: part(c.depuis, REVERDIR, 8) })),
    remblais: eaux.remblais.map((c) => ({ x: c.x, y: c.y, age: c.depuis === undefined ? 0.5 : part(c.depuis, REVERDIR, 8) })),
    enCours: eaux.enCours,
    front: eaux.front,
  };
  vuesFaites.set(eaux, { de: pas, a, vue });
  return vue;
}

export interface OptionsEauxCreusees {
  /** Pixels par mètre : le même que pour `dessinerTerrain`. */
  echelle: number;
  climat: Climat;
  /** Vue de loin : des traits lisibles à toute échelle. */
  simplifie?: boolean;
  /** Voir `OptionsDessinTerrain`. */
  grossissement?: number;
  /** Faux : `dessinerTerrain` a déjà reçu `carteTerrassee(carte, vue)` ; on ne pose que la terre remuée et la boue. */
  terrain?: boolean;
}

type DessinerSol = (ctx: Toile, carte: Carte, x: number, y: number, largeur: number, hauteur: number, options: { echelle: number; climat: Climat }) => void;

const [EAU, PLAINE, RIVIERE] = [SOLS.indexOf('eau'), SOLS.indexOf('plaine'), EAUX.indexOf('riviere')];
/** Étalement d'une case dans ses voisines, en mètres : assez pour qu'un biais ne fasse pas d'escalier. */
const FLOU = 0.5;
/** Jusqu'où une case retouchée change le terrain autour d'elle, en cases. */
const PORTEE = 4;
/** Jusqu'où il faut lire pour décider d'un pixel : la portée, et les voisines qui donnent le sens du courant. */
const LECTURE = PORTEE + 3;
/** Les parts avancent par quarts et les âges par huitièmes : on ne repeint pas à chaque pelletée. */
const cran = (v: number, n: number): number => Math.floor(borner01(v) * n + 1e-6) / n;
/** Du milieu d'une tranchée à la crête de son talus, en mètres. */
const JET = 1.05;
const MASQUE = TABLE - 1;
const RECUL = TABLE * 64;

// ───────────── Lecture ─────────────

interface Fiche {
  /** 1 : en eau ; 2 : comblé. 0 : le terrain ne change pas. */
  eau: 0 | 1 | 2;
  age: number;
  fosse: number;
  remblai: number;
  creuse: number;
  comble: number;
  boue: number;
  /** Bordé d'un cordeau : 1 à creuser, 2 à remblayer. */
  prevu: 0 | 1 | 2;
  /** En eau, contre un fossé encore sec : la tranchée continue dessous. */
  suite: 0 | 1;
  /** Courant, en angle double, nul en eau calme. */
  c2: number;
  s2: number;
  /** 1 : pièce d'eau large. */
  etang: number;
  /** Où l'on jette la terre, depuis cette case, en mètres. */
  jx: number;
  jy: number;
}
interface Lu {
  carte: Carte;
  fiches: Map<number, Fiche>;
  boite: Boite;
  retouchee: Carte | null;
}
const lus = new WeakMap<VueEaux, Lu>();
const COTES = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

function lireVue(carte: Carte, vue: VueEaux): Lu {
  const connu = lus.get(vue);
  if (connu && connu.carte === carte) return connu;
  const { cote } = carte;
  const fiches = new Map<number, Fiche>();
  const boite = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  const de = (c: Case): Fiche => {
    const k = c.y * cote + c.x;
    let f = fiches.get(k);
    if (!f) fiches.set(k, (f = { eau: 0, age: 1, fosse: 0, remblai: 0, creuse: 0, comble: 0, boue: 0, prevu: 0, suite: 0, c2: 0, s2: 0, etang: 0, jx: 0, jy: 0 }));
    boite.x0 = Math.min(boite.x0, c.x);
    boite.y0 = Math.min(boite.y0, c.y);
    boite.x1 = Math.max(boite.x1, c.x + 1);
    boite.y1 = Math.max(boite.y1, c.y + 1);
    return f;
  };
  for (const c of vue.fosses) Object.assign(de(c), { fosse: 1, age: cran(c.age ?? 0, 8) });
  for (const c of vue.remblais) Object.assign(de(c), { eau: 2, remblai: 1, age: cran(c.age ?? 0, 8) });
  for (const c of vue.canaux) Object.assign(de(c), { eau: 1, fosse: 0, remblai: 0, age: cran(c.age ?? 1, 8), boue: 1 - cran(c.clair ?? 1, 4) });
  for (const c of vue.front) Object.assign(de(c), { eau: 1, fosse: 0, remblai: 0, age: 0, boue: 1 });
  for (const c of vue.enCours) {
    const f = de(c);
    f.prevu = c.genre === 'creuser' ? 1 : 2;
    if (cran(c.part, 4) === 0) continue;
    // Entamée, une case se voit tout de suite ; elle garde sa pleine taille pour la fin.
    if (c.genre === 'creuser') f.creuse = 0.3 + 0.7 * cran(c.part, 4);
    else f.comble = 0.3 + 0.7 * cran(c.part, 4);
  }
  for (const [k, f] of fiches) if (f.eau === 1 && [k + 1, k - 1, k + cote, k - cote].some((q) => fiches.get(q)?.fosse)) f.suite = 1;
  courants(carte, fiches);
  jets(carte, fiches);
  const lu = { carte, fiches, boite, retouchee: null };
  lus.set(vue, lu);
  return lu;
}

/**
 * Le courant suit l'alignement des cases en eau. Il ne coule que si le canal rejoint l'eau naturelle en deux endroits au moins :
 * un bras sans issue, une mare, restent calmes.
 */
function courants(carte: Carte, fiches: Map<number, Fiche>): void {
  const { cote, sols } = carte;
  const naturelle = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < cote && y < cote && sols[y * cote + x] === EAU && fiches.get(y * cote + x)?.eau !== 2;
  const creusee = (x: number, y: number): boolean => x >= 0 && x < cote && fiches.get(y * cote + x)?.eau === 1;
  const vues = new Set<number>();
  for (const [k, f] of fiches) {
    if (f.eau !== 1 || vues.has(k)) continue;
    const groupe = [k];
    vues.add(k);
    const contacts: Case[] = [];
    for (const q of groupe) {
      const [x, y] = [q % cote, Math.floor(q / cote)];
      for (const [dx, dy] of COTES) {
        const n = (y + dy) * cote + x + dx;
        if (creusee(x + dx, y + dy)) {
          if (vues.has(n)) continue;
          vues.add(n);
          groupe.push(n);
        } else if (naturelle(x + dx, y + dy)) contacts.push({ x: x + dx, y: y + dy });
      }
    }
    const coule = contacts.some((a) => contacts.some((b) => Math.hypot(a.x - b.x, a.y - b.y) > 6));
    for (const q of groupe) {
      const [x, y] = [q % cote, Math.floor(q / cote)];
      let [n, xx, yy, xy, sx, sy] = [0, 0, 0, 0, 0, 0];
      for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
        if (!creusee(x + i, y + j) && !naturelle(x + i, y + j)) continue;
        n++;
        sx += i;
        sy += j;
        xx += i * i;
        yy += j * j;
        xy += i * j;
      }
      const [vx, vy, c] = [xx / n - (sx / n) ** 2, yy / n - (sy / n) ** 2, xy / n - (sx * sy) / n / n];
      const net = Math.hypot(vx - vy, 2 * c) / (vx + vy + 1e-6);
      const p = fiches.get(q)!;
      p.etang = palier(15, 21, n);
      if (coule && net > 0.05) {
        const m = Math.hypot(vx - vy, 2 * c);
        p.c2 = ((vx - vy) / m) * palier(0.05, 0.35, net);
        p.s2 = ((2 * c) / m) * palier(0.05, 0.35, net);
      }
    }
  }
}

/** La terre se jette d'un seul côté, en travers de la tranchée : devant elle, ou à sa droite si elle va du nord au sud. */
function jets(carte: Carte, fiches: Map<number, Fiche>): void {
  const { cote } = carte;
  for (const [k, f] of fiches) {
    if (!f.fosse && !f.creuse) continue;
    const [x, y] = [k % cote, Math.floor(k / cote)];
    let [sx, sy, n] = [0, 0, 0];
    const vus: Case[] = [];
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
      const q = x + i >= 0 && x + i < cote ? fiches.get((y + j) * cote + x + i) : undefined;
      if (!q || !(q.fosse || q.creuse || q.eau === 1)) continue;
      vus.push({ x: i, y: j });
      sx += i;
      sy += j;
      n++;
    }
    let [a, b] = [0, 0];
    for (const v of vus) {
      const [u, w] = [v.x - sx / n, v.y - sy / n];
      a += u * u - w * w;
      b += 2 * u * w;
    }
    // Direction de la tranchée, puis sa normale tournée vers le bas de l'écran.
    const t = Math.hypot(a, b) < 0.01 ? 0 : Math.atan2(b, a) / 2;
    let [jx, jy] = [-Math.sin(t), Math.cos(t)];
    if (jy < -0.02 || (Math.abs(jy) <= 0.02 && jx < 0)) [jx, jy] = [-jx, -jy];
    [f.jx, f.jy] = [jx * JET, jy * JET];
  }
}

/** La carte telle que creusée. À donner à `dessinerTerrain` à la place de l'originale, avec `terrain: false` ici, pour ne pas peindre deux fois. La même tant que `vue` est le même objet. */
export function carteTerrassee(carte: Carte, vue: VueEaux): Carte {
  const lu = lireVue(carte, vue);
  if (lu.retouchee) return lu.retouchee;
  const [sols, eaux, varietes] = [carte.sols.slice(), carte.eaux.slice(), carte.varietes.slice()];
  let change = false;
  for (const [k, f] of lu.fiches) {
    if (!f.eau) continue;
    change = true;
    sols[k] = f.eau === 1 ? EAU : PLAINE;
    eaux[k] = f.eau === 1 ? RIVIERE : 0;
    varietes[k] = 0;
  }
  return (lu.retouchee = change ? retoucherCarte(carte, sols, eaux, varietes, (ch) => affiner(ch, lu)) : carte);
}

/** Les cases d'une fenêtre. */
interface Fenetre {
  i0: number;
  j0: number;
  nx: number;
  ny: number;
  fiches: (Fiche | undefined)[];
}
/** Null si aucune case retouchée ne touche le rectangle grossi de `m`. */
function fenetre({ carte, fiches, boite: b }: Lu, z: Boite, m: number): Fenetre | null {
  const [i0, j0] = [Math.floor(z.x0 - m), Math.floor(z.y0 - m)];
  const [i1, j1] = [Math.ceil(z.x1 + m), Math.ceil(z.y1 + m)];
  if (b.x1 <= i0 || b.x0 >= i1 || b.y1 <= j0 || b.y0 >= j1) return null;
  const [nx, ny] = [i1 - i0, j1 - j0];
  const res = new Array<Fiche | undefined>(nx * ny);
  let vu = false;
  if (fiches.size < nx * ny) {
    for (const [k, f] of fiches) {
      const [x, y] = [(k % carte.cote) - i0, Math.floor(k / carte.cote) - j0];
      if (x < 0 || y < 0 || x >= nx || y >= ny) continue;
      res[y * nx + x] = f;
      vu = true;
    }
  } else {
    for (let y = Math.max(0, -j0); y < ny; y++) for (let x = Math.max(0, -i0); x < Math.min(nx, carte.cote - i0); x++) {
      const f = fiches.get((j0 + y) * carte.cote + i0 + x);
      if (!f) continue;
      res[y * nx + x] = f;
      vu = true;
    }
  }
  return vu ? { i0, j0, nx, ny, fiches: res } : null;
}

// ───────────── Cases adoucies ─────────────

/** Part d'une case [0, 1] vue à travers le flou, en un point à `d` de son début. */
const table = ((): Float32Array => {
  // Intégrale d'une gaussienne, au centième de mètre, de -3 à 3.
  const t = new Float32Array(601);
  let s = 0;
  for (let i = 0; i <= 600; i++) t[i] = s += Math.exp(-(((i - 300) / 100) ** 2) / (2 * FLOU * FLOU));
  for (let i = 0; i <= 600; i++) t[i]! /= s;
  return t;
})();
const cumul = (v: number): number => (v <= -3 ? 0 : v >= 3 ? 1 : table[Math.round((v + 3) * 100)]!);

/** Distance approchée au bord d'un groupe de cases, d'après la part `p` qu'on en voit : > 0 dedans, bornée à 1,7 m. */
const distance = (p: number): number => {
  const q = Math.min(0.998, Math.max(0.002, p));
  // Réciproque de la courbe en S, à quelques centimètres près.
  const l = Math.log(q / (1 - q));
  return (FLOU * 0.59 * l * (1 - 0.0075 * l * l) + 0.1) * 1.3;
};

/** Étale plusieurs grandeurs des cases sur un réseau régulier : `n` valeurs par case, écrites par `lire` ; `decale` : cases posées ailleurs. */
function etaler(f: Fenetre, xs: readonly number[], ys: readonly number[], n: number, lire: (q: Fiche, v: Float32Array) => void, decale = false): Float32Array[] {
  const res = Array.from({ length: n }, () => new Float32Array(xs.length * ys.length));
  const v = new Float32Array(n);
  const R = 2;
  const pas = xs[1]! - xs[0]!;
  // Poids d'une case de début `c` sur les points du réseau qu'elle atteint.
  const poids = (axe: readonly number[], c: number): { a: number; p: number[] } => {
    const a = Math.max(0, Math.ceil((c - R - axe[0]!) / pas));
    const b = Math.min(axe.length - 1, Math.floor((c + 1 + R - axe[0]!) / pas));
    return { a, p: Array.from({ length: Math.max(0, b - a + 1) }, (_, i) => cumul(c + 1 - axe[a + i]!) - cumul(c - axe[a + i]!)) };
  };
  const [px, py] = decale ? [[], []] : [Array.from({ length: f.nx }, (_, i) => poids(xs, f.i0 + i)), Array.from({ length: f.ny }, (_, j) => poids(ys, f.j0 + j))];
  for (let j = 0; j < f.ny; j++) for (let i = 0; i < f.nx; i++) {
    const q = f.fiches[j * f.nx + i];
    if (!q) continue;
    v.fill(0);
    lire(q, v);
    if (v.every((t) => t === 0)) continue;
    const [X, Y] = decale ? [poids(xs, f.i0 + i + q.jx), poids(ys, f.j0 + j + q.jy)] : [px[i]!, py[j]!];
    for (let b = 0; b < Y.p.length; b++) for (let a = 0; a < X.p.length; a++) {
      const w = X.p[a]! * Y.p[b]!;
      const k = (Y.a + b) * xs.length + X.a + a;
      for (let m = 0; m < n; m++) res[m]![k]! += v[m]! * w;
    }
  }
  return res;
}

const reseau = (i0: number, n: number, pas: number): number[] => Array.from({ length: n }, (_, i) => (i0 + i) * pas);

/** Corrige un réseau fin : le flou du terrain, fait pour des rivières, effacerait un canal d'un mètre. */
function affiner(ch: Champs, lu: Lu): void {
  const { i0, j0, nx, ny, pas, canaux } = ch;
  const z = { x0: i0 * pas, y0: j0 * pas, x1: (i0 + nx) * pas, y1: (j0 + ny) * pas };
  const f = fenetre(lu, z, 3);
  if (!f) return;
  // L'eau naturelle compte aussi, tout près d'un canal : sans elle, il s'arrêterait avant la berge.
  const { carte } = lu;
  const g: Fenetre = { ...f, fiches: f.fiches.slice() };
  const voisine = new Map<number, Fiche>();
  for (let j = 0; j < f.ny; j++) for (let i = 0; i < f.nx; i++) {
    const [X, Y] = [f.i0 + i, f.j0 + j];
    if (f.fiches[j * f.nx + i] || X < 0 || Y < 0 || X >= carte.cote || Y >= carte.cote || carte.sols[Y * carte.cote + X] !== EAU) continue;
    voisine.set(j * f.nx + i, (g.fiches[j * f.nx + i] = { eau: 1, age: -1, fosse: 0, remblai: 0, creuse: 0, comble: 0, boue: 0, prevu: 0, suite: 0, c2: 0, s2: 0, etang: 0, jx: 0, jy: 0 }));
  }
  const [eau, canal, age, c2, s2, etang] = etaler(g, reseau(i0, nx, pas), reseau(j0, ny, pas), 6, (q, v) => {
    if (q.eau !== 1) return;
    v[0] = 1 - q.boue * 0.12;
    if (q.age < 0) return;
    v[1] = 1;
    v[2] = q.age;
    v[3] = q.c2;
    v[4] = q.s2;
    v[5] = q.etang;
  }) as [Float32Array, Float32Array, Float32Array, Float32Array, Float32Array, Float32Array];
  canaux[C.canal] = canal;
  // Les herbes gagnent les bords avec le temps, sans jamais encombrer l'eau d'un canal étroit.
  const herbes = (canaux[C.herbes] = new Float32Array(canal.length).fill(1));
  const [berge, ocean, lac, k2, l2] = [canaux[C.berge]!, canaux[C.ocean]!, canaux[C.lac]!, canaux[C.courant2x]!, canaux[C.courant2y]!];
  for (let n = 0; n < canal.length; n++) {
    const c = canal[n]!;
    if (c > 0.001) {
      age[n]! /= c;
      const d = distance(eau[n]!) - 1.6 * (1 - palier(0.01, 0.16, c));
      if (d > berge[n]!) berge[n] = d;
    }
    const w = palier(0.05, 0.6, c);
    if (c > 0.0005) herbes[n] = 1 - palier(0.0005, 0.02, c) * (1 - (0.75 - 0.6 * w * (1 - etang[n]! / c)) * age[n]! ** 1.5);
    if (w <= 0) continue;
    ocean[n]! *= 1 - w;
    lac[n] = lac[n]! * (1 - w) + (etang[n]! / c) * w;
    k2[n] = k2[n]! * (1 - w) + (c2[n]! / c) * w;
    l2[n] = l2[n]! * (1 - w) + (s2[n]! / c) * w;
    canal[n] = w;
  }
}

// ───────────── Quand repeindre ─────────────

/** Ce qui décide du dessin dans un rectangle. '' : rien à dessiner. Clé inchangée : image toujours bonne, à même échelle et même climat. */
export function clesEauxCreusees(carte: Carte, vue: VueEaux, x: number, y: number, largeur: number, hauteur: number): string {
  const f = fenetre(lireVue(carte, vue), { x0: x, y0: y, x1: x + largeur, y1: y + hauteur }, LECTURE);
  if (!f) return '';
  const r: string[] = [];
  f.fiches.forEach((q, n) => {
    if (q) r.push(`${f.i0 + (n % f.nx)},${f.j0 + Math.floor(n / f.nx)}:${q.eau}${q.fosse}${q.remblai}/${q.age},${q.creuse},${q.comble},${q.boue},${q.prevu},${q.c2.toFixed(2)},${q.s2.toFixed(2)},${q.etang}`);
  });
  return r.join(';');
}

// ───────────── Dessin ─────────────

export function peindreEauxCreusees(dessinerSol: DessinerSol, ctx: Toile, carte: Carte, vue: VueEaux, x: number, y: number, largeur: number, hauteur: number, options: OptionsEauxCreusees): void {
  const lu = lireVue(carte, vue);
  const { echelle: e, climat } = options;
  const px = (options.grossissement ?? 1) / e;
  const zone = { x0: x, y0: y, x1: x + largeur, y1: y + hauteur };
  const f = fenetre(lu, zone, options.simplifie ? 2 + 4 * px : PORTEE);
  if (!f) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, largeur, hauteur);
  ctx.clip();
  if (options.simplifie) {
    ctx.translate(-x, -y);
    traits(ctx, lu, f, climat, px);
    cordeaux(ctx, f, px);
    ctx.restore();
    return;
  }
  const retouchee = carteTerrassee(carte, vue);
  const u = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  if (options.terrain !== false && retouchee !== carte) {
    // Le terrain se repeint sur les environs des cases retouchées ; au-delà, il est identique.
    const env = new Path2D();
    let vide = true;
    for (let j = 0; j < f.ny; j++) for (let i = 0; i < f.nx; i++) {
      if (!f.fiches[j * f.nx + i]?.eau) continue;
      const c = { x0: Math.max(zone.x0, f.i0 + i - PORTEE), y0: Math.max(zone.y0, f.j0 + j - PORTEE), x1: Math.min(zone.x1, f.i0 + i + 1 + PORTEE), y1: Math.min(zone.y1, f.j0 + j + 1 + PORTEE) };
      if (c.x0 >= c.x1 || c.y0 >= c.y1) continue;
      vide = false;
      env.rect(c.x0 - x, c.y0 - y, c.x1 - c.x0, c.y1 - c.y0);
      [u.x0, u.y0, u.x1, u.y1] = [Math.min(u.x0, c.x0), Math.min(u.y0, c.y0), Math.max(u.x1, c.x1), Math.max(u.y1, c.y1)];
    }
    if (!vide) {
      ctx.save();
      ctx.clip(env);
      // Coin sur un pixel entier du monde : la grille est celle du terrain.
      const [a, b] = [Math.max(zone.x0, Math.floor(u.x0 * e) / e), Math.max(zone.y0, Math.floor(u.y0 * e) / e)];
      ctx.translate(a - x, b - y);
      dessinerSol(ctx, retouchee, a, b, u.x1 - a, u.y1 - b, { echelle: e, climat });
      ctx.restore();
    }
  }
  terreRemuee(ctx, lu, retouchee, zone, e, climat);
  ctx.translate(-x, -y);
  cordeaux(ctx, f, px);
  ctx.restore();
}

/** Le tracé prévu : un bord en pointillé, comme celui des creusements de la montagne. */
function cordeaux(ctx: Toile, f: Fenetre, px: number): void {
  const bords = [new Path2D(), new Path2D()];
  const plein = px > 0.16;
  let vide = true;
  const en = (i: number, j: number): number => (i < 0 || j < 0 || i >= f.nx || j >= f.ny ? 0 : (f.fiches[j * f.nx + i]?.prevu ?? 0));
  for (let j = 1; j < f.ny - 1; j++) for (let i = 1; i < f.nx - 1; i++) {
    const t = en(i, j);
    if (!t) continue;
    vide = false;
    for (const [dx, dy] of COTES) {
      if (en(i + dx, j + dy) === t) continue;
      const [mx, my] = [f.i0 + i + 0.5 + dx / 2, f.j0 + j + 0.5 + dy / 2];
      for (const [a, b] of plein ? [[-0.5, 0.5]] as const : [[-0.42, -0.12], [0.12, 0.42]] as const) {
        bords[t - 1]!.moveTo(mx + Math.abs(dy) * a, my + Math.abs(dx) * a);
        bords[t - 1]!.lineTo(mx + Math.abs(dy) * b, my + Math.abs(dx) * b);
      }
    }
  }
  if (vide) return;
  ctx.lineCap = 'round';
  for (const [k, couleur] of ['#c9ecff', '#ffdf9e'].entries()) {
    ctx.strokeStyle = alpha(PALETTE.encre, 0.7);
    ctx.lineWidth = Math.max(0.11, 2.6 * px);
    ctx.stroke(bords[k]!);
    ctx.strokeStyle = couleur;
    ctx.lineWidth = Math.max(0.055, 1.3 * px);
    ctx.stroke(bords[k]!);
  }
}

/** Fossés, talus, remblais frais, chantiers et boue du front d'eau, par-dessus le terrain. */
function terreRemuee(ctx: Toile, lu: Lu, retouchee: Carte, zone: Boite, e: number, climat: Climat): void {
  const f = fenetre(lu, zone, 3);
  if (!f) return;
  const v = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  f.fiches.forEach((q, n) => {
    if (!q || !(q.fosse || q.creuse || q.comble || q.boue || (q.remblai && q.age < 1))) return;
    const [X, Y] = [f.i0 + (n % f.nx), f.j0 + Math.floor(n / f.nx)];
    [v.x0, v.y0, v.x1, v.y1] = [Math.min(v.x0, X - 1.5), Math.min(v.y0, Y - 1.5), Math.max(v.x1, X + 3), Math.max(v.y1, Y + 3.2)];
  });
  const z = { x0: Math.max(zone.x0, v.x0), y0: Math.max(zone.y0, v.y0), x1: Math.min(zone.x1, v.x1), y1: Math.min(zone.y1, v.y1) };
  if (z.x0 >= z.x1 || z.y0 >= z.y1) return;
  const terre = releverTerre(lu, retouchee, z, e);
  if (!terre) return;
  const [gx, gy] = [grille(z.x0, z.x1 - z.x0, e), grille(z.y0, z.y1 - z.y0, e)];
  poserImage(ctx, peindreTerre(terre, gx.p0, gy.p0, gx.n, gy.n, e, climat), gx.n, gy.n, gx.p0, gy.p0, e, zone.x0, zone.y0);
  if (e < 9) return;
  ctx.save();
  ctx.translate(-zone.x0, -zone.y0);
  mottes(ctx, terre, zone, z, e, climat, lu.carte.graine);
  ctx.restore();
}

/** Ce qu'il faut savoir de la terre remuée, tous les 25 cm (12,5 de près). */
interface Terre {
  pas: number;
  i0: number;
  j0: number;
  nx: number;
  /** Distance au bord du fossé, > 0 dedans. */
  fosse: Float32Array;
  /** Épaisseur du talus de déblais, 0..1. */
  talus: Float32Array;
  /** Terre rapportée sur l'eau, 0..1, et ce que l'herbe en a repris. */
  remblai: Float32Array;
  age: Float32Array;
  /** Terre fraîche en cours de versement : ses bords trempent dans l'eau. */
  verse: Float32Array;
  /** Herbe retournée autour d'une case que l'on creuse. */
  retourne: Float32Array;
  boue: Float32Array;
  ch: Champs;
}
export function releverTerre(lu: Lu, retouchee: Carte, z: Boite, e: number): Terre | null {
  const f = fenetre(lu, z, 4);
  if (!f) return null;
  const pas = e >= 16 ? 0.125 : 0.25;
  const [i0, j0] = [Math.floor(z.x0 / pas) - 1, Math.floor(z.y0 / pas) - 1];
  const [nx, ny] = [Math.ceil(z.x1 / pas) - i0 + 3, Math.ceil(z.y1 / pas) - j0 + 3];
  const [xs, ys] = [reseau(i0, nx, pas), reseau(j0, ny, pas)];
  const [fosse, remblai, age, verse, retourne, boue] = etaler(f, xs, ys, 6, (q, v) => {
    v[0] = Math.max(q.fosse, q.creuse, q.suite);
    v[1] = Math.max(q.remblai, q.comble);
    v[2] = q.comble ? 0 : q.remblai * q.age;
    v[3] = q.comble;
    v[4] = q.creuse > 0 ? 1 : 0;
    v[5] = q.boue;
  }) as [Float32Array, Float32Array, Float32Array, Float32Array, Float32Array, Float32Array];
  // Le talus : les mêmes cases, jetées d'un côté. Il grandit avec le fossé, et l'herbe le reprend.
  const [talus] = etaler(f, xs, ys, 1, (q, v) => {
    v[0] = Math.max(q.fosse * (1 - 0.75 * q.age), q.creuse);
  }, true) as [Float32Array];
  const ch = new Champs(retouchee, z.x0 - 1, z.y0 - 1, z.x1 + 1, z.y1 + 1, pasDuReseau(e), true);
  for (let n = 0; n < fosse.length; n++) {
    if (remblai[n]! > 0.001) age[n]! /= remblai[n]!;
    fosse[n] = distance(fosse[n]!);
    if (talus[n]! > 0) talus[n]! *= palier(0.15, -0.25, fosse[n]!) * palier(0.25, -0.3, ch.lire(C.berge, xs[n % nx]!, ys[Math.floor(n / nx)]!));
  }
  return { pas, i0, j0, nx, fosse, talus, remblai, age, verse, retourne, boue, ch };
}
/** Pour les essais : la terre d'une vue. */
export const terreDe = (carte: Carte, vue: VueEaux, z: Boite, e: number): Terre | null => releverTerre(lireVue(carte, vue), carteTerrassee(carte, vue), z, e);

const lireTerre = (t: Terre, a: Float32Array, x: number, y: number): number => {
  const [u, v] = [x / t.pas - t.i0, y / t.pas - t.j0];
  const ny = a.length / t.nx;
  const [i, j] = [Math.max(0, Math.min(t.nx - 2, Math.floor(u))), Math.max(0, Math.min(ny - 2, Math.floor(v)))];
  const k = j * t.nx + i;
  const p = a[k]! + (a[k + 1]! - a[k]!) * (u - i);
  return p + (a[k + t.nx]! + (a[k + t.nx + 1]! - a[k + t.nx]!) * (u - i) - p) * (v - j);
};

/** Fonction pure : couleur et opacité à poser sur le terrain. */
export function peindreTerre(t: Terre, px0: number, py0: number, l: number, h: number, e: number, climat: Climat): Uint8ClampedArray<ArrayBuffer> {
  const image = new Uint8ClampedArray(l * h * 4);
  const { taches } = tablesDeBruit();
  const [terre, gNeige] = [gammeAnnee(BERGE, climat), gammeFixe(NEIGE)];
  const [encre, ombre, clair] = [lireCouleur(PALETTE.encre), lireCouleur(PALETTE.fondOmbre), lireCouleur(PALETTE.jour)];
  const vase: Rvb = [150, 122, 82];
  const { neige, gel } = climat;
  const trait = Math.max(0.028, 0.55 / e);
  const present = (z: Float32Array, seuil: number): boolean => z.some((v) => v > seuil);
  const [a1, a2, a3, a4, a5] = [present(t.talus, 0.05), present(t.remblai, 0.05), present(t.retourne, 0.05), present(t.boue, 0.05), present(t.fosse, -0.3)];
  for (let j = 0; j < h; j++) {
    const y = (py0 + j + 0.5) / e;
    for (let i = 0; i < l; i++) {
      const x = (px0 + i + 0.5) / e;
      const [U, V] = [x / t.pas - t.i0, y / t.pas - t.j0];
      const [i1, j1] = [Math.floor(U), Math.floor(V)];
      const [K, FX, FY] = [j1 * t.nx + i1, U - i1, V - j1];
      const lire = (z: Float32Array): number => {
        const p = z[K]! + (z[K + 1]! - z[K]!) * FX;
        return p + (z[K + t.nx]! + (z[K + t.nx + 1]! - z[K + t.nx]!) * FX - p) * FY;
      };
      const [tal, rem, ret, bou, brut] = [a1 ? lire(t.talus) : 0, a2 ? lire(t.remblai) : 0, a3 ? lire(t.retourne) : 0, a4 ? lire(t.boue) : 0, a5 ? lire(t.fosse) : -9];
      if (tal < 0.05 && rem < 0.05 && ret < 0.05 && bou < 0.05 && brut < -0.3) continue;
      const n = (f: number, d: number): number => taches[(((y * f + d + RECUL) & MASQUE) << 9) | ((x * f + d * 1.7 + RECUL) & MASQUE)]!;
      const [A, B, F] = [n(52, 23), n(128, 91), n(320, 47)];
      let [r, v, b, a] = [0, 0, 0, 0];
      /** Pose une teinte d'opacité w sur ce qui est déjà là. */
      const poser = (c: ArrayLike<number>, k: number, w: number): void => {
        if (w <= 0.003) return;
        const s = w + a * (1 - w);
        r = (c[k]! * w + r * a * (1 - w)) / s;
        v = (c[k + 1]! * w + v * a * (1 - w)) / s;
        b = (c[k + 2]! * w + b * a * (1 - w)) / s;
        a = s;
      };
      const sol = (ton: number): number => ((borner01(0.5 + ton / 2 - A * 0.13 - B * 0.13 - F * 0.07) * 2 * DEMI) | 0) * 3;
      const blanc = neige > 0 ? couverture(neige, rangNeige(A, B, 0)) : 0;
      const enneiger = (w: number, creux: number): void => {
        if (blanc > 0) poser(gNeige, ((borner01(0.62 - B * 0.13 - creux) * 2 * DEMI) | 0) * 3, w * blanc * 0.86);
      };
      // ── Boue : une eau brune et mince, veinée, qui s'éclaircit derrière le front.
      if (bou > 0.05) {
        const eau = palier(-0.05, 0.12, t.ch.lire(C.berge, x, y));
        const veine = palier(0.25, 0, Math.abs(A + B * 0.4));
        poser([vase[0] + veine * 34, vase[1] + veine * 32, vase[2] + veine * 26], 0, palier(0.1, 0.7, bou + B * 0.06) * eau * 0.82 * (1 - 0.7 * glaceDeRiviere(gel)));
      }
      // ── Terre rapportée sur l'eau.
      if (rem > 0.05) {
        const verse = lire(t.verse);
        const la = palier(0.36, 0.5, rem + A * 0.05 + B * 0.04);
        const trempe = palier(0.16, 0.42, rem + A * 0.06) * palier(0.05, 0.25, verse);
        poser(terre, sol(-0.85), trempe * 0.75);
        const pris = couverture(lire(t.age), borner01(0.5 + A * 0.26 + B * 0.16 + F * 0.08));
        poser(terre, sol(0.05 + (la - 0.5) * 0.2), la * (1 - pris));
        enneiger(la * (1 - pris), 0);
      }
      // ── Herbe retournée, puis talus de déblais éclairé du haut-gauche.
      if (ret > 0.05) {
        const w = palier(0.14, 0.4, ret + A * 0.12 + B * 0.1);
        poser(terre, sol(-0.15), w * 0.85);
        enneiger(w, 0);
      }
      if (tal > 0.05) {
        const w = palier(0.24, 0.44, tal + A * 0.06 + B * 0.06);
        const pente = lireTerre(t, t.talus, x + 0.16, y + 0.2) - lireTerre(t, t.talus, x - 0.16, y - 0.2);
        poser(terre, sol(0.35 + pente * 1.5), w);
        if (pente < 0) poser(ombre, 0, w * borner01(-pente * 0.9));
        enneiger(w, pente < 0 ? 0.25 : 0);
      }
      // ── Le fossé : fond sombre, paroi en face de la lumière claire, l'autre dans l'ombre.
      const d = brut + A * 0.045 + B * 0.03;
      const sec = brut > -0.3 ? palier(0.1, -0.05, t.ch.lire(C.berge, x, y)) : 0;
      const dedans = borner01(0.5 + d * e) * sec;
      if (dedans > 0) {
        const pente = lireTerre(t, t.fosse, x + 0.12, y + 0.16) - lireTerre(t, t.fosse, x - 0.12, y - 0.16);
        const paroi = palier(0.36, 0.06, d);
        poser(terre, sol(-0.8 + paroi * 0.45), dedans);
        poser(ombre, 0, dedans * (1 - paroi) * 0.3);
        // Le bord du haut-gauche surplombe : il jette son ombre sur le fond.
        poser(ombre, 0, dedans * borner01(0.2 + pente * 1.5) * palier(0.62, 0.05, d) * 0.72);
        if (pente < 0) poser(clair, 0, dedans * paroi * borner01(-pente * 1.6) * 0.4);
        enneiger(dedans * (1 - paroi * 0.6), pente > 0 ? 0.35 : 0.1);
      }
      if (brut > -0.3) poser(encre, 0, borner01(0.5 + (trait * (1 + A * 0.4) - Math.abs(d)) * e) * 0.78 * sec);
      if (a <= 0.004) continue;
      const o = (j * l + i) * 4;
      image[o] = r;
      image[o + 1] = v;
      image[o + 2] = b;
      image[o + 3] = 255 * a;
    }
  }
  return image;
}

/** Mottes sur le talus et les remblais frais, ancrées au monde. */
function mottes(ctx: Toile, t: Terre, zone: Boite, z: Boite, e: number, climat: Climat, graine: number): void {
  const g = (graine % 9973) * 5 + 3100;
  const PAS = 0.3;
  const [ombres, corps, dos, blancs] = [new Path2D(), new Path2D(), new Path2D(), new Path2D()];
  for (let j = Math.floor((zone.y0 - 0.3) / PAS); j * PAS < zone.y1 + 0.3; j++) for (let i = Math.floor((zone.x0 - 0.3) / PAS); i * PAS < zone.x1 + 0.3; i++) {
    const [x, y] = [(i + tirer(i, j, g)) * PAS, (j + tirer(i, j, g + 1)) * PAS];
    if (x < z.x0 - 0.3 || x > z.x1 + 0.3 || y < z.y0 - 0.3 || y > z.y1 + 0.3) continue;
    const h = tirer(i, j, g + 2);
    const frais = lireTerre(t, t.remblai, x, y) * (1 - lireTerre(t, t.age, x, y) * 1.3);
    const c = Math.max(palier(0.3, 0.62, lireTerre(t, t.talus, x, y)), palier(0.42, 0.8, frais) * 0.6, palier(0.25, 0.5, lireTerre(t, t.retourne, x, y)) * 0.7 * palier(0.05, -0.1, lireTerre(t, t.fosse, x, y)));
    const k = borner01((c * 0.8 - h) * 4);
    if (k < 0.15) continue;
    const r = (0.05 + 0.085 * tirer(i, j, g + 3) ** 1.5) * k;
    const forme = (p: Path2D, dx: number, dy: number, q: number): void => {
      for (let n = 0; n < 6; n++) {
        const a = n * 1.0472 + h * 7;
        const d = r * q * (0.78 + 0.44 * tirer(i * 7 + n, j, g + 4));
        p[n ? 'lineTo' : 'moveTo'](x + dx + Math.cos(a) * d * 1.15, y + dy + Math.sin(a) * d * 0.85);
      }
      p.closePath();
    };
    forme(ombres, r * 0.3, r * 0.42, 1.1);
    forme(corps, 0, 0, 1);
    forme(dos, -r * 0.16, -r * 0.2, 0.6);
    const n = neigeEn(t.ch, x, y, climat.neige);
    if (n > 0.05) forme(blancs, -r * 0.08, -r * 0.12, 0.85 * n);
  }
  const [bas, haut] = [teinte(BERGE, 0, climat), teinte(BERGE, 1, climat)];
  ctx.lineJoin = 'round';
  ctx.fillStyle = 'rgba(34,20,42,0.32)';
  ctx.fill(ombres);
  ctx.fillStyle = css(vers(bas, haut, 0.45));
  ctx.fill(corps);
  ctx.strokeStyle = css(lireCouleur(PALETTE.encre), 0.6);
  ctx.lineWidth = Math.max(0.02, 0.5 / e);
  ctx.stroke(corps);
  ctx.fillStyle = css(plusClair(haut, 0.18));
  ctx.fill(dos);
  ctx.fillStyle = '#eef2f8';
  ctx.fill(blancs);
}

/** De loin : chaque case est reliée à ses voisines par un trait, jamais plus mince que deux pixels d'écran. */
function traits(ctx: Toile, { carte }: Lu, f: Fenetre, climat: Climat, px: number): void {
  const genres = ['comble', 'verdi', 'sec', 'eau'] as const;
  const genre = (q: Fiche | undefined): (typeof genres)[number] | null => (!q ? null : q.eau === 1 ? 'eau' : q.fosse || q.creuse ? 'sec' : q.comble || (q.remblai && q.age < 0.5) ? 'comble' : q.remblai ? 'verdi' : null);
  const lits = { comble: new Path2D(), verdi: new Path2D(), sec: new Path2D(), eau: new Path2D() };
  const versNature = new Path2D();
  const en = (i: number, j: number): Fiche | undefined => (i < 0 || j < 0 || i >= f.nx || j >= f.ny ? undefined : f.fiches[j * f.nx + i]);
  // Un tracé étroit passe par la moyenne de ses voisines : l'escalier d'un biais redevient une droite.
  const place = (i: number, j: number, t: (typeof genres)[number]): Case => {
    const v = COTES.filter(([dx, dy]) => genre(en(i + dx, j + dy)) === t);
    const k = v.length === 2 ? 1 / 3 : 0;
    return { x: f.i0 + i + 0.5 + k * v.reduce((s, [dx]) => s + dx, 0), y: f.j0 + j + 0.5 + k * v.reduce((s, [, dy]) => s + dy, 0) };
  };
  for (let j = 0; j < f.ny; j++) for (let i = 0; i < f.nx; i++) {
    const t = genre(en(i, j));
    if (!t) continue;
    const { x, y } = place(i, j, t);
    lits[t].moveTo(x, y);
    lits[t].lineTo(x + 0.001, y);
    for (const [dx, dy] of [[1, 0], [0, 1]] as const) if (genre(en(i + dx, j + dy)) === t) {
      const q = place(i + dx, j + dy, t);
      lits[t].moveTo(x, y);
      lits[t].lineTo(q.x, q.y);
    }
    if (t !== 'eau') continue;
    for (const [dx, dy] of COTES) {
      const [X, Y] = [f.i0 + i + dx, f.j0 + j + dy];
      if (en(i + dx, j + dy) || X < 0 || Y < 0 || X >= carte.cote || Y >= carte.cote || carte.sols[Y * carte.cote + X] !== EAU) continue;
      // Jusque dans l'eau naturelle, dont le trait de rive ne doit pas barrer le canal.
      versNature.moveTo(x, y);
      versNature.lineTo(f.i0 + i + 0.5 + dx * 1.5, f.j0 + j + 0.5 + dy * 1.5);
    }
  }
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const large = Math.max(1.05, 2.2 * px);
  const passer = (p: Path2D, l: number, couleur: string): void => {
    ctx.lineWidth = l;
    ctx.strokeStyle = couleur;
    ctx.stroke(p);
  };
  const herbe = teinte(MATIERES[M.plaine]!, 1, climat);
  const blanc: Rvb = [232, 236, 240];
  const terre = vers(teinte(BERGE, 1, climat), blanc, climat.neige * 0.75);
  const pre = vers(plusClair(herbe, 0.12), blanc, climat.neige * 0.8);
  passer(lits.verdi, Math.max(1.3, 2 * px), css(pre));
  passer(lits.comble, Math.max(1.3, 2 * px), css(vers(terre, pre, 0.25)));
  passer(lits.sec, large + 1.2 * px, css(plusSombre(terre, 0.45)));
  passer(lits.sec, large * 0.7, css(plusClair(terre, 0.05)));
  const ferme = glaceFerme(climat.gel);
  const eau = vers(teinte(EAUX_TONS.riviere, 1, climat), vers([62, 108, 130], [214, 230, 238], ferme), glaceDeRiviere(climat.gel) * 0.95);
  passer(lits.eau, large + 1.6 * px, alpha(PALETTE.encre, 0.8));
  passer(versNature, large, css(eau));
  passer(lits.eau, large, css(eau));
}
