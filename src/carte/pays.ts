/**
 * Les grandes formes du pays, sur une grille large (un point tous les PAS mètres) : montagnes, collines, océan, lacs,
 * rivières et altitudes. `generateur.ts` les étire ensuite au mètre.
 */
import { creerAlea, type Alea } from '../rendu/alea';
import { COTE_CARTE, type TailleCarte } from './contrat';
import { PAS, File, angleDe, borner, bruit, cosinus, lireChamp, longueur, marche, sinus, TOUR } from './outils';

/** Une rivière, de la source vers l'aval, un point par mètre environ. */
export interface Riviere {
  xs: Float32Array;
  ys: Float32Array;
  /** Demi-largeur, en mètres. */
  demis: Float32Array;
  /** Altitude de l'eau : ne remonte jamais. */
  niveaux: Float32Array;
}
export interface Lac {
  x: number;
  y: number;
  /** Rayon moyen, en mètres. */
  r: number;
  niveau: number;
}
/** Une chaîne ou un massif. */
export interface Crete {
  xs: number[];
  ys: number[];
  largeurs: number[];
}

export interface Pays {
  cote: number;
  /** Points par côté de la grille large. */
  n: number;
  /** Au-dessus de SEUIL_MONTAGNE : montagne ; juste en dessous : ses pieds. */
  montagne: Float32Array;
  /** Altitude, 0..~1,1. */
  hauteur: Float32Array;
  /** Océan : > 0 dans l'eau, à peu près en mètres depuis la côte. Null sans océan. */
  ocean: Float32Array | null;
  /** Lacs : > 0 dans l'eau. Null sans lac. */
  lac: Float32Array | null;
  lacs: Lac[];
  rivieres: Riviere[];
  cretes: Crete[];
}

/** Facteur d'agrandissement des formes : une grande carte a de plus grandes forêts, pas seulement davantage. */
export const AMPLEUR: Record<TailleCarte, number> = { petite: 1, moyenne: 1.45, grande: 1.9, immense: 2.5 };

type Fourchette = readonly [number, number];
/** Ce que chaque taille de pays contient. Un nombre seul ne tire rien au hasard : les petits pays en dépendent. */
interface Reglages {
  /** Largeur de la chaîne principale, en mètres. */
  chaine: Fourchette;
  massifs: number | Fourchette;
  lacs: number | Fourchette;
  rayonLac: Fourchette;
  rivieres: number | Fourchette;
  /** Demi-largeur des rivières à l'aval, en mètres. */
  demi: Fourchette;
}
const REGLAGES: Record<TailleCarte, Reglages> = {
  petite: { chaine: [48, 62], massifs: 0, lacs: 1, rayonLac: [20, 28], rivieres: 1, demi: [2.6, 3.8] },
  moyenne: { chaine: [75, 115], massifs: [0, 2], lacs: [1, 2], rayonLac: [30, 58], rivieres: [1, 3], demi: [3.4, 5.2] },
  grande: { chaine: [110, 175], massifs: [2, 5], lacs: [2, 4], rayonLac: [38, 105], rivieres: [3, 6], demi: [5, 8] },
  immense: { chaine: [150, 250], massifs: [9, 16], lacs: [7, 12], rayonLac: [45, 150], rivieres: [9, 15], demi: [6, 10] },
};
const combien = (alea: Alea, v: number | Fourchette): number => (typeof v === 'number' ? v : alea.entier(...v));
export const NIVEAU_MER = 0.05;
export const SEUIL_MONTAGNE = 0.3;

interface Tirage {
  riviere: boolean;
  lac: boolean;
  ocean: boolean;
}
/** Quelles eaux dans ce pays ? Une carte sur douze n'en a aucune. */
function tirerEaux(alea: Alea): Tirage {
  const r = alea.suivant();
  if (r < 0.08) return { riviere: false, lac: false, ocean: false };
  if (r < 0.36) return { riviere: true, lac: false, ocean: false };
  if (r < 0.6) return { riviere: true, lac: true, ocean: false };
  if (r < 0.71) return { riviere: false, lac: true, ocean: false };
  if (r < 0.77) return { riviere: false, lac: false, ocean: true };
  if (r < 0.94) return { riviere: true, lac: false, ocean: true };
  return { riviere: true, lac: true, ocean: true };
}

function tirerCretes(alea: Alea, taille: TailleCarte, dirX: number, dirY: number): Crete[] {
  const cote = COTE_CARTE[taille];
  const c = cote / 2;
  const cretes: Crete[] = [];
  const marcher = (x: number, y: number, cap: number, long: number, large: number): void => {
    const crete: Crete = { xs: [], ys: [], largeurs: [] };
    const etapes = Math.max(2, Math.round(long / Math.max(12, long / 9)));
    const pas = long / etapes;
    for (let k = 0; k <= etapes; k++) {
      const t = k / etapes;
      crete.xs.push(x);
      crete.ys.push(y);
      crete.largeurs.push(large * (0.65 + 1.4 * t * (1 - t)) * alea.entre(0.85, 1.15));
      cap += alea.entre(-0.5, 0.5);
      x += cosinus(cap) * pas;
      y += sinus(cap) * pas;
    }
    cretes.push(crete);
  };
  // La chaîne principale barre un côté ou un coin du pays, à peu près en travers de sa direction.
  const large = alea.entre(...REGLAGES[taille].chaine);
  const long = cote * alea.entre(0.35, 0.75);
  const recul = c * alea.entre(0.72, 0.95);
  const travers = alea.entre(-0.35, 0.35) * c;
  const cap = angleDe(-dirY, dirX) + alea.entre(-0.4, 0.4);
  const ux = cosinus(cap);
  const uy = sinus(cap);
  marcher(c + dirX * recul + ux * (travers - long / 2), c + dirY * recul + uy * (travers - long / 2), cap, long, large);
  // Des massifs plus modestes ailleurs, loin du centre.
  const autres = combien(alea, REGLAGES[taille].massifs);
  for (let k = 0; k < autres; k++) {
    for (let essai = 0; essai < 12; essai++) {
      const x = alea.entre(0.05, 0.95) * cote;
      const y = alea.entre(0.05, 0.95) * cote;
      const l = large * alea.entre(0.45, 0.8);
      if (longueur(x - c, y - c) < 90 + l) continue;
      if (cretes.some((a) => a.xs.some((ax, q) => longueur(ax - x, a.ys[q]! - y) < l + a.largeurs[q]!))) continue;
      marcher(x, y, alea.entre(0, TOUR), l * alea.entre(0.6, 2.4), l);
      break;
    }
  }
  return cretes;
}

/** « Distance » d'un point à une crête, comptée en largeurs : 0 sur l'arête, 1 au pied. */
export function eloignement(crete: Crete, x: number, y: number): number {
  let min = Infinity;
  for (let k = 0; k + 1 < crete.xs.length; k++) {
    const ax = crete.xs[k]!;
    const ay = crete.ys[k]!;
    const dx = crete.xs[k + 1]! - ax;
    const dy = crete.ys[k + 1]! - ay;
    const t = borner(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1);
    const l = crete.largeurs[k]! + (crete.largeurs[k + 1]! - crete.largeurs[k]!) * t;
    const v = longueur(x - ax - dx * t, y - ay - dy * t) / l;
    if (v < min) min = v;
  }
  return min;
}

export function dessinerPays(graine: number, taille: TailleCarte): Pays {
  const alea = creerAlea(graine);
  const g = Math.floor(alea.suivant() * 1e9);
  const cote = COTE_CARTE[taille];
  const c = cote / 2;
  const n = cote / PAS + 1;
  const E = AMPLEUR[taille];
  const eaux = tirerEaux(alea);
  const cap = alea.suivant() * TOUR;
  const dirX = cosinus(cap);
  const dirY = sinus(cap);
  const cretes = tirerCretes(alea, taille, dirX, dirY);

  const montagne = new Float32Array(n * n);
  const hauteur = new Float32Array(n * n);
  /** Appelle `f` pour chaque point de la grille large. */
  const parcourir = (f: (i: number, x: number, y: number) => void): void => {
    for (let j = 0, i = 0; j < n; j++) for (let k = 0; k < n; k++, i++) f(i, k * PAS, j * PAS);
  };

  const vallonne = alea.entre(0.7, 1.3);
  const horsCentre = taille === 'petite' ? 58 : 75;
  parcourir((i, x, y) => {
    const tx = x + 16 * E * bruit(x / (55 * E), y / (55 * E), g + 1) + 5 * bruit(x / 17, y / 17, g + 3);
    const ty = y + 16 * E * bruit(x / (55 * E), y / (55 * E), g + 2) + 5 * bruit(x / 17, y / 17, g + 4);
    let m = -1;
    for (const crete of cretes) m = Math.max(m, 1 - eloignement(crete, tx, ty));
    m += 0.16 * bruit(x / (38 * E), y / (38 * E), g + 5);
    m -= 0.9 * (1 - marche(horsCentre * 0.6, horsCentre * 1.25, longueur(x - c, y - c)));
    montagne[i] = m;
    const pente = ((x - c) * dirX + (y - c) * dirY) / c;
    const colline = bruit(x / (110 * E), y / (110 * E), g + 6) + 0.35 * bruit(x / (45 * E), y / (45 * E), g + 7);
    const arete = 1 - Math.abs(bruit(x / (26 * E), y / (26 * E), g + 8)) * 1.6;
    hauteur[i] = Math.max(0.08, 0.2 + 0.06 * pente + 0.09 * vallonne * colline + marche(-0.25, 1, m) * (0.62 + 0.24 * arete));
  });

  // ───── Océan : une côte en travers, du côté opposé aux montagnes.
  let ocean: Float32Array | null = null;
  if (eaux.ocean) {
    const eau = new Float32Array(n * n);
    const a = cap + TOUR / 2 + alea.entre(-0.7, 0.7);
    const ox = cosinus(a);
    const oy = sinus(a);
    const recul = Math.max(c * alea.entre(0.5, 0.72), 62);
    parcourir((i, x, y) => {
      const baies = 30 * E * bruit(x / (90 * E), y / (90 * E), g + 11) + 11 * E * bruit(x / (34 * E), y / (34 * E), g + 12);
      eau[i] = (x - c) * ox + (y - c) * oy - recul + baies - Math.max(0, montagne[i]! + 0.1) * 120;
    });
    ocean = eau;
  }

  // ───── Lacs.
  let lac: Float32Array | null = null;
  const lacs: Lac[] = [];
  if (eaux.lac) {
    const nombre = combien(alea, REGLAGES[taille].lacs);
    const [rMin, rMax] = REGLAGES[taille].rayonLac;
    const milieu = (rMin + rMax) / 2;
    for (let k = 0; k < nombre; k++) {
      const r = k === 0 ? alea.entre(milieu, rMax) : alea.entre(rMin, milieu);
      let mieux: Lac | null = null;
      let note = Infinity;
      for (let essai = 0; essai < 60; essai++) {
        const x = alea.entre(r * 0.7, cote - r * 0.7);
        const y = alea.entre(r * 0.7, cote - r * 0.7);
        const dc = longueur(x - c, y - c);
        if (dc < r + 48) continue;
        if (lireChamp(montagne, n, x, y) > -0.25 - r / 400) continue;
        if (ocean && lireChamp(ocean, n, x, y) > -r - 25) continue;
        if (lacs.some((l) => longueur(l.x - x, l.y - y) < l.r + r + 60)) continue;
        const v = lireChamp(hauteur, n, x, y) + 0.1 * (dc / c) + alea.entre(0, 0.05);
        if (v < note) {
          note = v;
          mieux = { x, y, r, niveau: 0 };
        }
      }
      if (mieux) lacs.push(mieux);
    }
    if (lacs.length > 0) {
      const eau = new Float32Array(n * n).fill(-1);
      for (const [k, l] of lacs.entries()) {
        const allonge = alea.entre(0.72, 1);
        const a = alea.entre(0, TOUR);
        const ca = cosinus(a);
        const sa = sinus(a);
        parcourir((i, x, y) => {
          if (Math.abs(x - l.x) > l.r * 2 || Math.abs(y - l.y) > l.r * 2) return;
          const u = (x - l.x) * ca + (y - l.y) * sa;
          const v = ((y - l.y) * ca - (x - l.x) * sa) / allonge;
          const f = 1 - longueur(u, v) / l.r + 0.34 * bruit(x / (l.r * 0.95), y / (l.r * 0.95), g + 20 + k) + 0.1 * bruit(x / (l.r * 0.35), y / (l.r * 0.35), g + 30 + k);
          if (f > eau[i]!) eau[i] = f;
        });
      }
      lac = eau;
    }
  }

  const terrain: Terrain = { n, cote, montagne, hauteur, ocean, lac, lacs, dirX, dirY };
  const rivieres = eaux.riviere ? tracerRivieres(alea, g, taille, terrain) : [];
  for (const l of lacs) l.niveau = niveauLac(l, rivieres, terrain);
  creuserVallees(terrain, rivieres, E);
  return { cote, n, montagne, hauteur, ocean, lac, lacs, rivieres, cretes };
}

/** Le lac dont ce point d'eau fait partie. */
export function lacEn(lacs: readonly Lac[], x: number, y: number): Lac {
  let mieux = lacs[0]!;
  for (const l of lacs) if (longueur(l.x - x, l.y - y) / l.r < longueur(mieux.x - x, mieux.y - y) / mieux.r) mieux = l;
  return mieux;
}

/** Niveau d'un lac : celui de la rivière qui le traverse, sinon un peu sous le terrain le plus bas de sa rive. */
function niveauLac(l: Lac, rivieres: readonly Riviere[], t: Terrain): number {
  let bas = Infinity;
  for (const r of rivieres) {
    for (let k = 0; k < r.xs.length; k++) if (dansLac(t, l, r.xs[k]!, r.ys[k]!)) bas = Math.min(bas, r.niveaux[k]!);
  }
  if (bas < Infinity) return bas;
  for (let k = 0; k < 16; k++) {
    const a = (k * TOUR) / 16;
    bas = Math.min(bas, lireChamp(t.hauteur, t.n, l.x + cosinus(a) * l.r, l.y + sinus(a) * l.r));
  }
  return Math.max(NIVEAU_MER, bas - 0.015);
}
const dansLac = (t: Terrain, l: Lac, x: number, y: number): boolean =>
  t.lac !== null && longueur(x - l.x, y - l.y) < l.r * 2 && lireChamp(t.lac, t.n, x, y) > 0 && lacEn(t.lacs, x, y) === l;

/** Le sol descend doucement vers l'eau, et n'est jamais plus bas qu'elle. */
function creuserVallees(t: Terrain, rivieres: readonly Riviere[], E: number): void {
  const { n, ocean, lac, lacs, hauteur, montagne } = t;
  const niveau = new Float32Array(n * n);
  const loin = new Float32Array(n * n).fill(1e9);
  for (const r of rivieres) {
    for (let k = 0; k < r.xs.length; k++) {
      const i = Math.round(r.xs[k]! / PAS);
      const j = Math.round(r.ys[k]! / PAS);
      if (i < 0 || j < 0 || i >= n || j >= n) continue;
      const d = longueur(i * PAS - r.xs[k]!, j * PAS - r.ys[k]!);
      if (d < loin[j * n + i]!) {
        loin[j * n + i] = d;
        niveau[j * n + i] = r.niveaux[k]!;
      }
    }
  }
  for (let i = 0; i < loin.length; i++) {
    const mer = ocean !== null && ocean[i]! > 0;
    if (!mer && !(lac && lac[i]! > 0)) continue;
    loin[i] = 0;
    niveau[i] = mer ? NIVEAU_MER : lacEn(lacs, (i % n) * PAS, Math.floor(i / n) * PAS).niveau;
  }
  const voisin = (i: number, v: number, d: number): void => {
    if (loin[v]! + d < loin[i]!) {
      loin[i] = loin[v]! + d;
      niveau[i] = niveau[v]!;
    }
  };
  const biais = PAS * 1.4142135623730951;
  for (let j = 0, i = 0; j < n; j++) {
    for (let k = 0; k < n; k++, i++) {
      if (k > 0) voisin(i, i - 1, PAS);
      if (j === 0) continue;
      voisin(i, i - n, PAS);
      if (k > 0) voisin(i, i - n - 1, biais);
      if (k < n - 1) voisin(i, i - n + 1, biais);
    }
  }
  for (let j = n - 1, i = n * n - 1; j >= 0; j--) {
    for (let k = n - 1; k >= 0; k--, i--) {
      if (k < n - 1) voisin(i, i + 1, PAS);
      if (j === n - 1) continue;
      voisin(i, i + n, PAS);
      if (k < n - 1) voisin(i, i + n + 1, biais);
      if (k > 0) voisin(i, i + n - 1, biais);
    }
  }
  if (rivieres.length === 0 && !ocean && !lac) return;
  // À mi-chemin de deux eaux d'altitudes différentes, le niveau de référence passe de l'une à l'autre sans marche.
  let flou: Float32Array = niveau;
  for (let passe = 0; passe < 3; passe++) flou = moyenneVoisine(flou, n, 5);
  // Tout près d'une cascade, la marche s'étale sur les quelques mètres de la berge.
  const berge = moyenneVoisine(moyenneVoisine(niveau, n, 1), n, 2);
  for (let i = 0; i < hauteur.length; i++) {
    const d = loin[i]!;
    const proche = niveau[i]! + (berge[i]! - niveau[i]!) * marche(-2, 6, d);
    const eau = proche + (flou[i]! - proche) * marche(3, 26, d);
    // En montagne la vallée est une gorge étroite ; en plaine, un large fond plat.
    const vallee = (28 + 26 * E) * (1 - 0.6 * marche(0, 0.5, montagne[i]!));
    const h = hauteur[i]!;
    const adouci = h > eau ? eau + (h - eau) * marche(-vallee * 0.25, vallee, d) : eau;
    const talus = eau + 0.006 + Math.min(d, 60) * 0.0004;
    hauteur[i] = adouci < talus ? adouci + (talus - adouci) * (1 - marche(24, 90, d)) : adouci;
  }
}

/** Moyenne de chaque point sur le carré de côté 2r + 1 qui l'entoure (tronqué aux bords). */
function moyenneVoisine(champ: Float32Array, n: number, r: number): Float32Array {
  const passer = (entree: Float32Array, pas: number, saut: number): Float32Array => {
    const sortie = new Float32Array(entree.length);
    for (let l = 0; l < n; l++) {
      let somme = 0;
      let nombre = 0;
      for (let k = -r; k < n; k++) {
        if (k + r < n) {
          somme += entree[l * saut + (k + r) * pas]!;
          nombre++;
        }
        if (k - r - 1 >= 0) {
          somme -= entree[l * saut + (k - r - 1) * pas]!;
          nombre--;
        }
        if (k >= 0) sortie[l * saut + k * pas] = somme / nombre;
      }
    }
    return sortie;
  };
  return passer(passer(champ, 1, n), n, 1);
}

interface Terrain {
  n: number;
  cote: number;
  montagne: Float32Array;
  hauteur: Float32Array;
  ocean: Float32Array | null;
  lac: Float32Array | null;
  lacs: readonly Lac[];
  /** Direction de la grande chaîne, vue du centre. */
  dirX: number;
  dirY: number;
}

/**
 * Le chemin le moins coûteux de chaque point vers l'aval (mer, lac ou bord du pays) forme un arbre :
 * une rivière qui le suit ne se croise jamais, et les affluents la rejoignent d'eux-mêmes.
 */
function tracerRivieres(alea: Alea, g: number, taille: TailleCarte, t: Terrain): Riviere[] {
  const { n, cote, montagne, hauteur, ocean, lac } = t;
  const c = cote / 2;
  const E = AMPLEUR[taille];
  const total = n * n;
  const X = (i: number): number => (i % n) * PAS;
  const Y = (i: number): number => Math.floor(i / n) * PAS;

  const cout = new Float32Array(total);
  for (let i = 0; i < total; i++) {
    const x = X(i);
    const y = Y(i);
    const detour = Math.abs(bruit(x / (42 * E), y / (42 * E), g + 40)) + 0.5 * Math.abs(bruit(x / (19 * E), y / (19 * E), g + 41));
    const bord = Math.min(x, y, cote - x, cote - y);
    cout[i] = (0.1 + 2.8 * detour) * (1 + 5 * Math.max(0, hauteur[i]! - 0.2)) + (bord < 24 ? 1.6 : 0) + 7 * (1 - marche(34, 56, longueur(x - c, y - c)));
    if (lac && lac[i]! > 0) cout[i] = 0.05; // un lac proche attire la rivière, qui le traverse
  }
  const dist = new Float64Array(total).fill(Infinity);
  const aval = new Int32Array(total).fill(-1);
  const file = new File();
  const finDansLac = lac !== null && !ocean && alea.chance(0.35);
  for (let i = 0; i < total; i++) {
    const x = X(i);
    const y = Y(i);
    const bord = x === 0 || y === 0 || x === cote || y === cote;
    const sortie = ocean ? ocean[i]! > 0 : finDansLac ? lac![i]! > 0.25 : bord && montagne[i]! < -0.1 && (x - c) * t.dirX + (y - c) * t.dirY < c * 0.1;
    if (!sortie) continue;
    dist[i] = 0;
    file.ajouter(i, 0);
  }
  const fait = new Uint8Array(total);
  while (!file.vide) {
    const i = file.retirer();
    if (fait[i]) continue;
    fait[i] = 1;
    const k = i % n;
    const j = (i - k) / n;
    for (let dj = -1; dj <= 1; dj++) {
      for (let dk = -1; dk <= 1; dk++) {
        if ((dj === 0 && dk === 0) || k + dk < 0 || k + dk >= n || j + dj < 0 || j + dj >= n) continue;
        const v = (j + dj) * n + k + dk;
        if (fait[v]) continue;
        const d = dist[i]! + (cout[i]! + cout[v]!) * (dj !== 0 && dk !== 0 ? 0.7071067811865476 : 0.5);
        if (d >= dist[v]!) continue;
        dist[v] = d;
        aval[v] = i;
        file.ajouter(v, d);
      }
    }
  }

  const nombre = combien(alea, REGLAGES[taille].rivieres);
  const [demiMin, demiMax] = REGLAGES[taille].demi;
  const demiAval = alea.entre(demiMin, demiMax);
  /** Points déjà suivis : par quelle rivière, et à quel endroit de son lit. */
  const suivi = new Map<number, { r: Riviere; k: number }>();
  const sources: { x: number; y: number }[] = [];
  const rivieres: Riviere[] = [];

  for (let rang = 0; rang < nombre; rang++) {
    let chemin: number[] | null = null;
    let meilleure = -Infinity;
    for (let essai = 0; essai < 260; essai++) {
      const i0 = Math.floor(alea.suivant() * total);
      const x0 = X(i0);
      const y0 = Y(i0);
      if (montagne[i0]! < 0.42 || dist[i0] === Infinity) continue;
      if (Math.min(x0, y0, cote - x0, cote - y0) < 10) continue;
      if (sources.some((p) => longueur(p.x - x0, p.y - y0) < cote * 0.13)) continue;
      const suite: number[] = [];
      let pres = Infinity;
      for (let i = i0; i >= 0; i = aval[i]!) {
        suite.push(i);
        pres = Math.min(pres, longueur(X(i) - c, Y(i) - c));
        if (suivi.has(i)) break;
      }
      const long = suite.length * PAS;
      if (long < cote * (rang === 0 ? 0.42 : 0.12)) continue;
      // La rivière principale passe en vue du départ, sans l'envahir.
      const v = rang === 0 ? -Math.abs(pres - 60) / 40 + Math.min(1, long / cote) + alea.entre(0, 0.4) : Math.min(0.6, long / cote) + alea.entre(0, 0.6);
      if (v <= meilleure) continue;
      meilleure = v;
      chemin = suite;
    }
    if (!chemin) {
      if (rang === 0) break;
      continue;
    }
    const confluent = suivi.get(chemin[chemin.length - 1]!) ?? null;
    sources.push({ x: X(chemin[0]!), y: Y(chemin[0]!) });

    // Adoucir les marches de la grille.
    let px = chemin.map(X);
    let py = chemin.map(Y);
    const dernier = px.length - 1;
    if (confluent) {
      px[dernier] = confluent.r.xs[confluent.k]!;
      py[dernier] = confluent.r.ys[confluent.k]!;
    }
    const moyenne = (p: number[]): number[] => p.map((v, k) => (k === 0 || k === dernier ? v : (p[k - 1]! + 2 * v + p[k + 1]!) / 4));
    for (let passe = 0; passe < 6; passe++) {
      px = moyenne(px);
      py = moyenne(py);
    }
    const dx = px[dernier]! <= 0 ? -1 : px[dernier]! >= cote ? 1 : 0;
    const dy = py[dernier]! <= 0 ? -1 : py[dernier]! >= cote ? 1 : 0;
    if (!confluent && (dx !== 0 || dy !== 0)) {
      // Prolonger hors de la carte : la rivière la quitte de toute sa largeur.
      px.push(px[dernier]! + dx * 14);
      py.push(py[dernier]! + dy * 14);
    }
    const xs: number[] = [];
    const ys: number[] = [];
    const debuts: number[] = [];
    for (let k = 0; k + 1 < px.length; k++) {
      debuts.push(xs.length);
      const ex = px[k + 1]! - px[k]!;
      const ey = py[k + 1]! - py[k]!;
      const etapes = Math.max(1, Math.round(longueur(ex, ey)));
      for (let q = 0; q < etapes; q++) {
        xs.push(px[k]! + (ex * q) / etapes);
        ys.push(py[k]! + (ey * q) / etapes);
      }
    }
    debuts.push(xs.length);
    xs.push(px[px.length - 1]!);
    ys.push(py[py.length - 1]!);

    const m = xs.length;
    const demis = new Float32Array(m);
    const fin = confluent ? Math.min(demiAval * 0.62, confluent.r.demis[confluent.k]!) : demiAval;
    for (let k = 0; k < m; k++) demis[k] = (1 + (fin - 1) * Math.sqrt(k / (m - 1))) * (1 + 0.16 * bruit(k / 23, rang * 7.3, g + 50));
    const plancher = confluent ? confluent.r.niveaux[confluent.k]! : NIVEAU_MER;
    const riviere: Riviere = { xs: Float32Array.from(xs), ys: Float32Array.from(ys), demis, niveaux: profil(t, xs, ys, plancher) };
    rivieres.push(riviere);
    chemin.forEach((i, k) => {
      if (!suivi.has(i)) suivi.set(i, { r: riviere, k: debuts[k]! });
    });
  }
  return rivieres;
}

/** Longueur de l'eau dormante en amont d'une cascade. */
const REPLAT = 22;
/** Altitude de l'eau le long du lit : elle suit le terrain sans jamais remonter, s'étale dans les lacs, saute aux cascades. */
function profil(t: Terrain, xs: readonly number[], ys: readonly number[], plancher: number): Float32Array {
  const m = xs.length;
  const h = new Float32Array(m);
  let v = Infinity;
  for (let k = 0; k < m; k++) {
    v = Math.min(v, lireChamp(t.hauteur, t.n, xs[k]!, ys[k]!) - 0.015);
    h[k] = Math.max(plancher, v);
  }
  // Cascades : aux passages les plus raides, l'eau dort sur un replat puis tombe d'un coup.
  const cascades: number[] = [];
  for (let q = 0; q < (m < 220 ? 1 : 2); q++) {
    let ici = -1;
    let chute = 0.05;
    for (let k = 8; k + REPLAT < m * 0.6; k++) {
      if (cascades.some((a) => Math.abs(k - a) < 70)) continue;
      const d = h[k]! - h[k + REPLAT]!;
      if (d <= chute) continue;
      chute = d;
      ici = k;
    }
    if (ici < 0) break;
    cascades.push(ici);
    h.fill(h[ici]!, ici, ici + REPLAT);
  }
  // Une seule altitude de l'entrée à la sortie d'un lac.
  for (const l of t.lacs) {
    let a = -1;
    let b = -1;
    for (let k = 0; k < m; k++) {
      if (!dansLac(t, l, xs[k]!, ys[k]!)) continue;
      if (a < 0) a = k;
      b = k;
    }
    if (a < 0) continue;
    h.fill(h[b]!, a, b + 1);
    // En amont, le lit descend en pente douce jusqu'au lac.
    for (let k = Math.max(0, a - 60); k < a; k++) h[k] = h[b]! + (h[k]! - h[b]!) * (1 - marche(a - 60, a, k));
  }
  return h;
}
