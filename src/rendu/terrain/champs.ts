import { type Carte, EAUX, ESSENCES, ROCHES, SOLS } from '../../carte/contrat';
import { bruitDoux, palier, tirer } from './bruit';

/**
 * Champs continus tirés de la carte. La carte ne connaît que des cases d'un mètre ; le dessin, lui, lit des
 * valeurs douces (part de chaque sol, distance à la berge, pente...) sur un réseau de points fixé dans le MONDE,
 * jamais sur le rectangle demandé : deux rectangles voisins lisent donc exactement les mêmes nombres.
 */

/** Matières du sol ferme : les sols de la carte, les bois par essence, la montagne par roche. */
export const M = {
  plaine: 0,
  coteau: 1,
  humide: 2,
  rive: 3,
  feuillus: 4,
  coniferes: 5,
  bouleaux: 6,
  mixte: 7,
  vieilleForet: 8,
  granit: 9,
  calcaire: 10,
  ardoise: 11,
  gresRouge: 12,
} as const;
export const NB_MATIERES = 13;
const EAU = NB_MATIERES;
/** Première matière des bois, des roches. */
export const BOIS = M.feuillus;
export const ROCHE = M.granit;

/** Matière d'une case : table [sol][variété]. */
const MATIERE_DE: readonly (readonly number[])[] = SOLS.map((s) => {
  if (s === 'eau') return ESSENCES.map(() => EAU);
  if (s === 'foret') return ESSENCES.map((_, i) => BOIS + i);
  if (s === 'montagne') return ESSENCES.map((_, i) => ROCHE + Math.min(i, ROCHES.length - 1));
  return ESSENCES.map(() => M[s]);
});

/** Indices des canaux. 0 à 12 : part de chaque matière (voir M), somme 1 sur la terre ferme. */
export const C = {
  foret: 13,
  montagne: 14,
  /** Distance signée à la berge, en mètres : > 0 dans l'eau. Fidèle à 3 m près de la berge, bornée au-delà. */
  berge: 15,
  /** La même au large (jusqu'à une dizaine de mètres), trop floue pour tracer la berge. */
  large: 16,
  ocean: 17,
  lac: 18,
  /** Éclairage de la pente, -1 (à l'ombre) à 1 (face à la lumière). */
  jour: 19,
  /** Altitude 0..255 ; en montagne s'y ajoutent des arêtes et des ravins peints. */
  relief: 20,
  /** Raideur, en unités d'altitude par mètre. */
  raideur: 21,
  /** Direction du courant, en angle double (cosinus, sinus) : une rivière n'a pas de « sens » ici. */
  courant2x: 22,
  courant2y: 23,
  /** Lent glissement des motifs peints, en mètres : empêche de voir qu'ils se répètent. */
  glisseX: 24,
  glisseY: 25,
  /** Grandes plages plus claires ou plus sombres, -1..1. */
  plage: 26,
  /** Part de rivière dans l'eau proche, 0 (lac, océan) à 1. Rempli à la demande par `rivieres()`. */
  riviere: 27,
  /** Place dans la rivière : 0 à la berge, 1 au milieu du lit. Rempli à la demande par `rivieres()`. */
  milieu: 28,
  /** Présence d'un canal creusé, 0..1, et place laissée aux herbes de rive, 0..1. Absents d'une carte sans terrassement. */
  canal: 29,
  herbes: 30,
} as const;
const NB_CANAUX = 27;
const SOL_EAU = SOLS.indexOf('eau');

// ───────────── Champs larges, une fois par carte ─────────────

/** Côté d'une maille large, en mètres. */
const MAILLE = 4;

interface Large {
  n: number;
  eau: Float32Array;
  ocean: Float32Array;
  lac: Float32Array;
  relief: Float32Array;
  c2: Float32Array;
  s2: Float32Array;
  /** Part de chaque essence dans la forêt du coin, de chaque roche dans la montagne : vide si absente de la carte. */
  varietes: (Float32Array | null)[];
}

/** Une carte générée ne change jamais : ses champs larges non plus. */
const larges = new WeakMap<Carte, Large>();

function flouter(a: Float32Array, n: number, passes: number): Float32Array {
  let src = a;
  for (let p = 0; p < passes; p++) {
    for (const dx of [1, 0]) {
      const d = new Float32Array(n * n);
      for (let y = 0; y < n; y++) {
        for (let x = 0; x < n; x++) {
          const lire = (k: number): number => {
            const xx = Math.max(0, Math.min(n - 1, x + (dx ? k : 0)));
            const yy = Math.max(0, Math.min(n - 1, y + (dx ? 0 : k)));
            return src[yy * n + xx]!;
          };
          d[y * n + x] = (lire(-1) + 2 * lire(0) + lire(1)) / 4;
        }
      }
      src = d;
    }
  }
  return src;
}

/** Mélange d'essences ou de roches, étalé sur une dizaine de mètres : un bois glisse dans l'autre sans frontière. */
function partsDesVarietes(carte: Carte, n: number): (Float32Array | null)[] {
  const res: (Float32Array | null)[] = Array.from({ length: NB_MATIERES }, () => null);
  for (const [sol, premiere] of [['foret', BOIS], ['montagne', ROCHE]] as const) {
    const iSol = SOLS.indexOf(sol);
    const total = new Float32Array(n * n);
    for (let i = 0; i < carte.sols.length; i++) {
      if (carte.sols[i] !== iSol) continue;
      const k = Math.floor(i / carte.cote / MAILLE) * n + Math.floor((i % carte.cote) / MAILLE);
      const m = MATIERE_DE[iSol]![carte.varietes[i]!]!;
      (res[m] ??= new Float32Array(n * n))[k]!++;
      total[k]!++;
    }
    const flouTotal = flouter(total, n, 3);
    const fin = sol === 'foret' ? ROCHE : NB_MATIERES;
    for (let m: number = premiere; m < fin; m++) {
      const a = res[m];
      if (!a) continue;
      const f = flouter(a, n, 3);
      for (let k = 0; k < f.length; k++) f[k]! /= flouTotal[k]! + 1e-6;
      res[m] = f;
    }
  }
  return res;
}

function champsLarges(carte: Carte): Large {
  const connu = larges.get(carte);
  if (connu) return connu;
  const n = Math.max(1, Math.ceil(carte.cote / MAILLE));
  const vide = (): Float32Array => new Float32Array(n * n);
  const [eau, ocean, lac, relief] = [vide(), vide(), vide(), vide()];
  const iOcean = EAUX.indexOf('ocean');
  const iLac = EAUX.indexOf('lac');
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const k = j * n + i;
      let nb = 0;
      for (let y = j * MAILLE; y < Math.min(carte.cote, (j + 1) * MAILLE); y++) {
        for (let x = i * MAILLE; x < Math.min(carte.cote, (i + 1) * MAILLE); x++, nb++) {
          const c = y * carte.cote + x;
          relief[k]! += carte.relief[c]!;
          if (carte.sols[c] !== SOL_EAU) continue;
          eau[k]!++;
          if (carte.eaux[c] === iOcean) ocean[k]!++;
          else if (carte.eaux[c] === iLac) lac[k]!++;
        }
      }
      for (const a of [eau, ocean, lac, relief]) a[k]! /= nb || 1;
    }
  }
  const [e, o, l] = [flouter(eau, n, 2), flouter(ocean, n, 3), flouter(lac, n, 3)];
  // Le courant longe les berges : direction où l'eau varie le moins (tenseur de structure).
  const [xx, yy, xy] = [vide(), vide(), vide()];
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const v = (a: number, b: number): number => e[Math.max(0, Math.min(n - 1, b)) * n + Math.max(0, Math.min(n - 1, a))]!;
      const gx = v(i + 1, j) - v(i - 1, j);
      const gy = v(i, j + 1) - v(i, j - 1);
      const k = j * n + i;
      xx[k] = gx * gx;
      yy[k] = gy * gy;
      xy[k] = gx * gy;
    }
  }
  const [fxx, fyy, fxy] = [flouter(xx, n, 2), flouter(yy, n, 2), flouter(xy, n, 2)];
  const [c2, s2] = [vide(), vide()];
  for (let k = 0; k < n * n; k++) {
    const a = fyy[k]! - fxx[k]!;
    const b = -2 * fxy[k]!;
    const m = Math.hypot(a, b) + 1e-6;
    c2[k] = a / m;
    s2[k] = b / m;
  }
  // Part de lac et d'océan DANS l'eau du coin : elle doit valoir 1 jusqu'à la berge.
  const e3 = flouter(eau, n, 3);
  for (let k = 0; k < n * n; k++) {
    o[k] = o[k]! / (e3[k]! + 1e-4);
    l[k] = l[k]! / (e3[k]! + 1e-4);
  }
  const varietes = partsDesVarietes(carte, n);
  const res: Large = { varietes, n, eau: e, ocean: o, lac: l, relief: flouter(relief, n, 1), c2, s2 };
  larges.set(carte, res);
  return res;
}

/** Relief peint d'un massif, en unités d'altitude : crêtes vives (là où le bruit passe par son milieu), ravins ronds. */
function aretes(x: number, y: number, g: number): number {
  const gx = x + bruitDoux(x / 11, y / 11, g + 21) * 7;
  const gy = y + bruitDoux(x / 11, y / 11, g + 22) * 7;
  // Chaque octave est tournée : sinon les crêtes suivraient toutes la grille du bruit.
  const a = 1 - Math.abs(bruitDoux((gx * 0.82 + gy * 0.57) / 19, (gy * 0.82 - gx * 0.57) / 19, g + 23) * 2 - 1);
  const b = 1 - Math.abs(bruitDoux((gx * 0.42 - gy * 0.91) / 8, (gy * 0.42 + gx * 0.91) / 8, g + 24) * 2 - 1);
  const c = 1 - Math.abs(bruitDoux((gx * 0.94 + gy * 0.34) / 3.4, (gy * 0.94 - gx * 0.34) / 3.4, g + 25) * 2 - 1);
  return a * a * 30 + a * b * 16 + b * c * 5;
}

/**
 * Une carte retouchée (eaux creusées) : copie de la carte dont quelques cases ont changé. Elle garde les champs larges de
 * l'originale, qui coûtent cher, et `retoucher` corrige ensuite chaque réseau fin.
 */
const retouches = new WeakMap<Carte, (ch: Champs) => void>();
export function retoucherCarte(originale: Carte, sols: Uint8Array, eaux: Uint8Array, varietes: Uint8Array, retoucher: (ch: Champs) => void): Carte {
  const carte = { ...originale, sols, eaux, varietes };
  larges.set(carte, champsLarges(originale));
  retouches.set(carte, retoucher);
  return carte;
}

/** Lits de rivière autour d'un rectangle. Une carte retouchée change souvent : on n'y relit que les environs. */
function litsAutour(carte: Carte, x0: number, y0: number, x1: number, y1: number): (x: number, y: number) => number {
  const { cote, sols, eaux } = carte;
  if (!retouches.has(carte)) {
    const lit = litsDe(carte);
    return (x, y) => lit[y * cote + x]!;
  }
  const M = 18;
  const n = Math.min(cote, Math.max(x1 - x0, y1 - y0) + 1 + 2 * M);
  const [ox, oy] = [Math.max(0, Math.min(cote - n, x0 - M)), Math.max(0, Math.min(cote - n, y0 - M))];
  const [s, e] = [new Uint8Array(n * n), new Uint8Array(n * n)];
  for (let j = 0; j < n; j++) {
    const k = (oy + j) * cote + ox;
    s.set(sols.subarray(k, k + n), j * n);
    e.set(eaux.subarray(k, k + n), j * n);
  }
  const lit = litsDe({ ...carte, cote: n, sols: s, eaux: e });
  return (x, y) => lit[(y - oy) * n + x - ox]!;
}

/** Place de chaque case dans sa rivière, 0..255 : distance à la rive, rapportée à la plus grande des environs. */
const lits = new WeakMap<Carte, Uint8Array>();
const RIVIERE = EAUX.indexOf('riviere');

function litsDe(carte: Carte): Uint8Array {
  const connu = lits.get(carte);
  if (connu) return connu;
  const { cote, sols, eaux } = carte;
  const cases: number[] = [];
  const loin = new Float32Array(cote * cote);
  // Distance à la terre, en deux balayages.
  const passer = (k: number, x: number, y: number, s: number): void => {
    const v = (dx: number, dy: number, c: number): number => (x + dx < 0 || x + dx >= cote || y + dy < 0 || y + dy >= cote ? 99 : loin[k + dy * cote + dx]! + c);
    loin[k] = Math.min(loin[k]!, v(-s, 0, 1), v(0, -s, 1), v(-s, -s, 1.414), v(s, -s, 1.414));
  };
  for (let k = 0; k < loin.length; k++) {
    if (sols[k] !== SOL_EAU) continue;
    loin[k] = 99;
    if (eaux[k] === RIVIERE) cases.push(k);
    passer(k, k % cote, Math.floor(k / cote), 1);
  }
  for (let k = loin.length - 1; k >= 0; k--) if (loin[k]! > 0) passer(k, k % cote, Math.floor(k / cote), -1);
  const res = new Uint8Array(cote * cote);
  for (const k of cases) {
    const [x, y] = [k % cote, Math.floor(k / cote)];
    // Près d'un lac ou de la mer, le large ne compte pas : seules les cases de rivière donnent la largeur du lit.
    const r = Math.min(7, Math.ceil(loin[k]!) + 2);
    let max = loin[k]!;
    for (let j = Math.max(0, y - r); j <= Math.min(cote - 1, y + r); j++) {
      for (let i = Math.max(0, x - r); i <= Math.min(cote - 1, x + r); i++) {
        const q = j * cote + i;
        if (loin[q]! > max && eaux[q] === RIVIERE && sols[q] === SOL_EAU) max = loin[q]!;
      }
    }
    res[k] = 255 * Math.min(1, (loin[k]! - 0.4) / Math.max(0.6, max - 0.4));
  }
  lits.set(carte, res);
  return res;
}

// ───────────── Réseau fin, pour un rectangle ─────────────

/** Poids d'une B-spline cubique pour la fraction t. */
const spline = (t: number): [number, number, number, number] => {
  const u = 1 - t;
  return [(u * u * u) / 6, (3 * t * t * t - 6 * t * t + 4) / 6, (3 * u * u * u - 6 * u * u + 4) / 6, (t * t * t) / 6];
};
const pente = (t: number): [number, number, number, number] => {
  const u = 1 - t;
  return [-(u * u) / 2, (3 * t * t - 4 * t) / 2, -(3 * u * u - 4 * u) / 2, (t * t) / 2];
};

/** B-spline élargie par un flou binomial : 8 cases, écart type d'environ 1,2 m. Efface les marches d'une case. */
function noyau(t: number): number[] {
  const s = spline(t);
  const b = [1, 4, 6, 4, 1];
  const r = new Array<number>(8).fill(0);
  for (let i = 0; i < 4; i++) for (let k = 0; k < 5; k++) r[i + k]! += (s[i]! * b[k]!) / 16;
  return r;
}

/** Écart entre les points du réseau, en mètres : une puissance de deux, qui ne dépend que de l'échelle. */
export const pasDuReseau = (echelle: number): number => (echelle >= 40 ? 0.25 : echelle >= 7 ? 0.5 : echelle >= 4 ? 1 : 2);

export class Champs {
  readonly canaux: Float32Array[];
  readonly i0: number;
  readonly j0: number;
  readonly nx: number;
  readonly ny: number;
  /** Matières fermes présentes dans le rectangle ou à ses abords. */
  presentes: number[] = [];

  /** Couvre [x0, x1] × [y0, y1] du monde. */
  constructor(
    private readonly carte: Carte,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    readonly pas: number,
    /** Sans les arêtes peintes des montagnes : elles ne se verraient pas de loin. */
    leger = false,
  ) {
    this.i0 = Math.floor(x0 / pas);
    this.j0 = Math.floor(y0 / pas);
    const nx = (this.nx = Math.ceil(x1 / pas) - this.i0 + 2);
    const ny = (this.ny = Math.ceil(y1 / pas) - this.j0 + 2);
    this.canaux = Array.from({ length: NB_CANAUX }, () => new Float32Array(nx * ny));
    this.parts(carte);
    this.lointains(carte, leger);
    retouches.get(carte)?.(this);
  }

  /** Part de chaque sol et distance à la berge. */
  private parts(carte: Carte): void {
    const { nx, ny, pas, canaux } = this;
    const cote = carte.cote;
    const axe = (n: number, i0: number): { c: Int32Array; p: Float32Array; min: number; max: number } => {
      const c = new Int32Array(n);
      const p = new Float32Array(n * 8);
      for (let i = 0; i < n; i++) {
        const v = (i0 + i) * pas - 0.5;
        const f = Math.floor(v);
        c[i] = f - 3;
        p.set(noyau(v - f), i * 8);
      }
      return { c, p, min: c[0]!, max: c[n - 1]! + 7 };
    };
    const ax = axe(nx, this.i0);
    const ay = axe(ny, this.j0);
    // Matière de chaque case utile, puis seulement les matières présentes : rarement plus de quatre.
    const lignes = ay.max - ay.min + 1;
    const colonnes = ax.max - ax.min + 1;
    const cases = new Uint8Array(lignes * colonnes);
    const rangs = new Int8Array(NB_MATIERES + 1).fill(-1);
    const presentes: number[] = [];
    for (let l = 0; l < lignes; l++) {
      const y = Math.max(0, Math.min(cote - 1, ay.min + l)) * cote;
      for (let q = 0; q < colonnes; q++) {
        const n = y + Math.max(0, Math.min(cote - 1, ax.min + q));
        const m = MATIERE_DE[carte.sols[n]!]![carte.varietes[n]!]!;
        if (rangs[m]! < 0) rangs[m] = presentes.push(m) - 1;
        cases[l * colonnes + q] = rangs[m]!;
      }
    }
    const nb = presentes.length;
    this.presentes = presentes.filter((m) => m !== EAU).sort((a, b) => a - b);
    const h = new Float32Array(lignes * nx * nb);
    for (let l = 0; l < lignes; l++) {
      for (let i = 0; i < nx; i++) {
        const base = (l * nx + i) * nb;
        const c = l * colonnes + ax.c[i]! - ax.min;
        for (let k = 0; k < 8; k++) h[base + cases[c + k]!]! += ax.p[i * 8 + k]!;
      }
    }
    const s = new Float32Array(nb);
    const rEau = rangs[EAU]!;
    const rHumide = rangs[M.humide]!;
    const [foret, montagne, berge] = [canaux[C.foret]!, canaux[C.montagne]!, canaux[C.berge]!];
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        s.fill(0);
        for (let k = 0; k < 8; k++) {
          const p = ay.p[j * 8 + k]!;
          const base = ((ay.c[j]! + k - ay.min) * nx + i) * nb;
          for (let q = 0; q < nb; q++) s[q]! += p * h[base + q]!;
        }
        const n = j * nx + i;
        const partEau = rEau < 0 ? 0 : s[rEau]!;
        const eau = Math.max(0.002, Math.min(0.998, partEau));
        const ferme = 1 - partEau + 1e-4;
        for (let q = 0; q < nb; q++) {
          const m = presentes[q]!;
          if (m === EAU) continue;
          const v = s[q]! / ferme;
          if (m < BOIS) canaux[m]![n] = v;
          else if (m >= ROCHE) montagne[n]! += v;
          else foret[n]! += v;
        }
        let d = 0.71 * Math.log(eau / (1 - eau));
        // Terrain humide : de petites mares, traitées comme de la vraie eau.
        const hum = rHumide < 0 ? 0 : s[rHumide]!;
        if (hum > 0.05) {
          const x = (this.i0 + i) * pas;
          const y = (this.j0 + j) * pas;
          const b = bruitDoux(x / 4.6, y / 3.4, carte.graine + 41) * 0.72 + bruitDoux(x / 1.7, y / 1.5, carte.graine + 42) * 0.28;
          d = Math.max(d, (b - 0.63) * 6.5 - (1 - hum) * 4);
        }
        berge[n] = d;
      }
    }
  }

  /** Relief, courant, large, et bruits lents. */
  private lointains(carte: Carte, leger: boolean): void {
    const { nx, ny, pas, canaux } = this;
    const L = champsLarges(carte);
    const bois = this.presentes.some((m) => m >= BOIS && m < ROCHE);
    const roc = this.presentes.some((m) => m >= ROCHE);
    const [foret, montagne] = [canaux[C.foret]!, canaux[C.montagne]!];
    // Une variété voisine peut déborder ici sans avoir de case dans le rectangle.
    const varietes = L.varietes.flatMap((a, m) => (a && (m < ROCHE ? bois : roc) ? [{ a, m, c: canaux[m]! }] : []));
    this.presentes = [...this.presentes.filter((m) => m < BOIS), ...varietes.map((v) => v.m)];
    const borne = (v: number): number => (v < 0 ? 0 : v >= L.n ? L.n - 1 : v);
    const g = carte.graine;
    // Décalage propre à la carte : deux graines ne montrent pas les mêmes taches aux mêmes endroits.
    const [ox, oy] = [tirer(g, 1, 77) * 90, tirer(g, 2, 77) * 90];
    // Colonnes : mailles larges voisines et poids, une fois pour toutes.
    const cx = new Int32Array(nx);
    const wx = new Float32Array(nx * 4);
    const wp = new Float32Array(nx * 4);
    for (let i = 0; i < nx; i++) {
      const u = ((this.i0 + i) * pas) / MAILLE - 0.5;
      const f = Math.floor(u);
      cx[i] = f - 1;
      wx.set(spline(u - f), i * 4);
      wp.set(pente(u - f), i * 4);
    }
    const c0 = cx[0]!;
    const larg = cx[nx - 1]! + 4 - c0;
    // Pour chaque ligne du réseau : d'abord les quatre rangées larges fondues en une, puis quatre lectures par point.
    const sources = [L.eau, L.ocean, L.lac, L.relief, L.c2, L.s2, ...varietes.map((v) => v.a)];
    const nbS = sources.length;
    const rang = new Float32Array(larg * (nbS + 1));
    const lu = new Float32Array(nbS + 1);
    for (let j = 0; j < ny; j++) {
      const y = (this.j0 + j) * pas;
      const v = y / MAILLE - 0.5;
      const fy = Math.floor(v);
      const [py, qy] = [spline(v - fy), pente(v - fy)];
      rang.fill(0);
      for (let b = 0; b < 4; b++) {
        const ligne = borne(fy - 1 + b) * L.n;
        for (let a = 0; a < larg; a++) {
          const k = ligne + borne(c0 + a);
          for (let q = 0; q < nbS; q++) rang[a * (nbS + 1) + q]! += py[b]! * sources[q]![k]!;
          rang[a * (nbS + 1) + nbS]! += qy[b]! * L.relief[k]!;
        }
      }
      for (let i = 0; i < nx; i++) {
        const x = (this.i0 + i) * pas;
        const n = j * nx + i;
        lu.fill(0);
        let rx = 0;
        for (let a = 0; a < 4; a++) {
          const base = (cx[i]! - c0 + a) * (nbS + 1);
          const p = wx[i * 4 + a]!;
          for (let q = 0; q <= nbS; q++) lu[q]! += p * rang[base + q]!;
          rx += wp[i * 4 + a]! * rang[base + 3]!;
        }
        for (let q = 0; q < varietes.length; q++) {
          const { m, c } = varietes[q]!;
          const total = m < ROCHE ? foret[n]! : montagne[n]!;
          if (total > 0) c[n] = total * lu[6 + q]!;
        }
        const e = Math.max(0.001, Math.min(0.999, lu[0]!));
        canaux[C.large]![n] = 2.7 * Math.log(e / (1 - e));
        canaux[C.ocean]![n] = Math.min(1, lu[1]!);
        canaux[C.lac]![n] = Math.min(1, lu[2]!);
        canaux[C.courant2x]![n] = lu[4]!;
        canaux[C.courant2y]![n] = lu[5]!;
        let r = lu[3]!;
        rx /= MAILLE;
        let ry = lu[nbS]! / MAILLE;
        const mont = montagne[n]!;
        if (mont > 0.02 && !leger) {
          // Arêtes et ravins de la montagne, plus fins que ce que `relief` peut porter.
          const p = palier(0.02, 0.9, mont);
          const h = aretes(x, y, g);
          rx += (aretes(x + 0.5, y, g) - h) * 2 * p;
          ry += (aretes(x, y + 0.5, g) - h) * 2 * p;
          r += h * p;
        }
        canaux[C.relief]![n] = r;
        // Lumière du haut-gauche : une pente qui descend vers elle est claire.
        const lum = (rx * 0.6 + ry * 0.8) * 0.38;
        canaux[C.jour]![n] = lum / (1 + Math.abs(lum));
        canaux[C.raideur]![n] = Math.max(0.25, Math.hypot(rx, ry));
        canaux[C.glisseX]![n] = ox + bruitDoux(x / 70, y / 70, g + 11) * 6;
        canaux[C.glisseY]![n] = oy + bruitDoux(x / 70, y / 70, g + 12) * 6;
        canaux[C.plage]![n] = bruitDoux(x / 23, y / 23, g + 13) * 1.3 + bruitDoux(x / 61, y / 61, g + 14) * 0.7 - 1;
      }
    }
  }

  /** Remplit `C.riviere` et `C.milieu`, dont seule la glace a besoin. Faux s'il n'y a pas de rivière ici. */
  rivieres(): boolean {
    if (this.canaux[C.riviere]) return this.aRiviere;
    const { nx, ny, pas, carte, i0, j0 } = this;
    const { cote, sols, eaux } = carte;
    const [riviere, milieu] = [(this.canaux[C.riviere] = new Float32Array(nx * ny)), (this.canaux[C.milieu] = new Float32Array(nx * ny))];
    const borne = (v: number): number => (v < 0 ? 0 : v >= cote ? cote - 1 : v);
    const [x0, x1] = [Math.floor(i0 * pas - 0.5) - 1, Math.floor((i0 + nx - 1) * pas - 0.5) + 2];
    const [y0, y1] = [Math.floor(j0 * pas - 0.5) - 1, Math.floor((j0 + ny - 1) * pas - 0.5) + 2];
    let vu = false;
    for (let y = y0; y <= y1 && !vu; y++) for (let x = x0; x <= x1; x++) {
      const k = borne(y) * cote + borne(x);
      if (sols[k] === SOL_EAU && eaux[k] === RIVIERE) {
        vu = true;
        break;
      }
    }
    // Les mares des marais n'ont pas de case d'eau : on y marche déjà, elles gèlent comme une rivière.
    if (!vu && !this.presentes.includes(M.humide)) return false;
    this.aRiviere = true;
    const lit = litsAutour(carte, borne(x0), borne(y0), borne(x1), borne(y1));
    const canal = this.canaux[C.canal];
    const larg = x1 - x0 + 1;
    const fondu = new Float32Array(larg * 3);
    for (let j = 0; j < ny; j++) {
      const v = (j0 + j) * pas - 0.5;
      const py = spline(v - Math.floor(v));
      fondu.fill(0);
      for (let b = 0; b < 4; b++) {
        const ligne = borne(Math.floor(v) - 1 + b) * cote;
        for (let a = 0; a < larg; a++) {
          const k = ligne + borne(x0 + a);
          if (sols[k] !== SOL_EAU) continue;
          fondu[a * 3]! += py[b]!;
          if (eaux[k] !== RIVIERE) continue;
          fondu[a * 3 + 1]! += py[b]!;
          fondu[a * 3 + 2]! += (py[b]! * lit(borne(x0 + a), borne(Math.floor(v) - 1 + b))) / 255;
        }
      }
      for (let i = 0; i < nx; i++) {
        const u = (i0 + i) * pas - 0.5;
        const px = spline(u - Math.floor(u));
        const base = (Math.floor(u) - 1 - x0) * 3;
        let [eau, riv, mil] = [0, 0, 0];
        for (let a = 0; a < 4; a++) {
          eau += px[a]! * fondu[base + a * 3]!;
          riv += px[a]! * fondu[base + a * 3 + 1]!;
          mil += px[a]! * fondu[base + a * 3 + 2]!;
        }
        const n = j * nx + i;
        riviere[n] = (riv + 1e-4) / (eau + 1e-4);
        milieu[n] = riv > 0 ? mil / Math.max(riv, 0.5) : 0;
        // Dans un canal d'un mètre, chaque case est au milieu : c'est la berge toute proche qui prend d'abord.
        const c = canal ? canal[n]! : 0;
        if (c > 0) milieu[n] = milieu[n]! * (1 - c + c * palier(0.02, 0.5, this.canaux[C.berge]![n]!));
      }
    }
    return true;
  }
  private aRiviere = false;

  /** Valeur d'un canal en un point du monde. */
  lire(canal: number, x: number, y: number): number {
    const a = this.canaux[canal]!;
    const u = x / this.pas - this.i0;
    const v = y / this.pas - this.j0;
    const i = Math.max(0, Math.min(this.nx - 2, Math.floor(u)));
    const j = Math.max(0, Math.min(this.ny - 2, Math.floor(v)));
    const k = j * this.nx + i;
    const fx = u - i;
    const haut = a[k]! + (a[k + 1]! - a[k]!) * fx;
    return haut + (a[k + this.nx]! + (a[k + this.nx + 1]! - a[k + this.nx]!) * fx - haut) * (v - j);
  }

  /** Le rectangle contient-il ce sol, même un peu ? */
  contient(canal: number, seuil = 0.02): boolean {
    const a = this.canaux[canal]!;
    for (let i = 0; i < a.length; i++) if (a[i]! > seuil) return true;
    return false;
  }
}
