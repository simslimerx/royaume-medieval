import type { Masque } from '../jeu/contrat';

/**
 * Ensembles de cases, rangés en plages par ligne : un terrain de 40 × 40 m tient en 80 nombres, et ajouter des cases ne
 * recopie que les lignes touchées (plus la liste des lignes, soit 1 000 références sur la plus grande carte).
 */

export interface Case {
  x: number;
  y: number;
  /** Sol peint seulement : pièce d'où le pinceau l'a touchée, vide pour le dehors. Il ne peint pas de l'autre côté d'un mur. Absent : partout. */
  lieu?: string;
}
type Ligne = readonly number[];
const VIDE: Ligne = Object.freeze([]) as Ligne;

export const masqueVide = (largeur: number, hauteur: number): Masque => ({ largeur, hauteur, lignes: Array.from({ length: hauteur }, () => VIDE) });

export function masqueRectangle(largeur: number, hauteur: number, x: number, y: number, l: number, h: number): Masque {
  const ligne: Ligne = [Math.max(0, x), Math.min(largeur, x + l)];
  return { largeur, hauteur, lignes: Array.from({ length: hauteur }, (_, j) => (j >= y && j < y + h ? ligne : VIDE)) };
}

/** Rang de la première plage qui finit après `x`. */
function rang(ligne: Ligne, x: number): number {
  let bas = 0;
  let haut = ligne.length / 2;
  while (bas < haut) {
    const m = (bas + haut) >> 1;
    if (ligne[2 * m + 1]! <= x) bas = m + 1;
    else haut = m;
  }
  return bas;
}

/** La case (x, y) est-elle dans le masque ? Rapide : à appeler autant qu'on veut. */
export function contientCase(m: Masque, x: number, y: number): boolean {
  const ligne = m.lignes[y];
  if (!ligne?.length) return false;
  const debut = ligne[2 * rang(ligne, x)];
  return debut !== undefined && debut <= x;
}

/** Toute la plage [a, b[ de la ligne `y` est-elle dans le masque ? */
export function contientPlage(m: Masque, y: number, a: number, b: number): boolean {
  if (a >= b) return true;
  const ligne = m.lignes[y];
  if (!ligne?.length) return false;
  const k = 2 * rang(ligne, a);
  return k < ligne.length && ligne[k]! <= a && ligne[k + 1]! >= b;
}

export const nombreCases = (m: Masque): number => m.lignes.reduce((s, l) => s + longueur(l), 0);
function longueur(l: Ligne): number {
  let s = 0;
  for (let i = 0; i < l.length; i += 2) s += l[i + 1]! - l[i]!;
  return s;
}

/** Boîte (cases, fins exclues) de ce que contient le masque, ou null s'il est vide. */
export function boiteMasque(m: Masque): { x0: number; y0: number; x1: number; y1: number } | null {
  const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  m.lignes.forEach((l, y) => {
    if (!l.length) return;
    b.x0 = Math.min(b.x0, l[0]!);
    b.x1 = Math.max(b.x1, l[l.length - 1]!);
    b.y0 = Math.min(b.y0, y);
    b.y1 = y + 1;
  });
  return b.x1 < 0 ? null : b;
}

export const memeLigne = (a: Ligne, b: Ligne): boolean => a === b || (a.length === b.length && a.every((v, i) => v === b[i]));

/** Plages contenues dans `a` et/ou `b`, selon `garder`. */
function combiner(a: Ligne, b: Ligne, garder: (dansA: boolean, dansB: boolean) => boolean): number[] {
  const res: number[] = [];
  let i = 0;
  let j = 0;
  let dedans = false;
  while (i < a.length || j < b.length) {
    const x = Math.min(a[i] ?? Infinity, b[j] ?? Infinity);
    if (a[i] === x) i++;
    if (b[j] === x) j++;
    const d = garder(i % 2 === 1, j % 2 === 1);
    if (d !== dedans) {
      res.push(x);
      dedans = d;
    }
  }
  return res;
}

/** Cases en vrac (doublons et cases hors de la grille ignorés), regroupées en plages par ligne. */
export function plagesDe(cases: Iterable<Case>, largeur: number, hauteur: number): Map<number, Ligne> {
  const parLigne = new Map<number, number[]>();
  for (const c of cases) {
    const x = Math.floor(c.x);
    const y = Math.floor(c.y);
    if (!(x >= 0 && y >= 0 && x < largeur && y < hauteur)) continue;
    const l = parLigne.get(y);
    if (l) l.push(x);
    else parLigne.set(y, [x]);
  }
  const res = new Map<number, Ligne>();
  for (const [y, xs] of parLigne) {
    xs.sort((a, b) => a - b);
    const l: number[] = [];
    for (const x of xs) {
      if (l.length && x <= l[l.length - 1]!) l[l.length - 1] = Math.max(l[l.length - 1]!, x + 1);
      else l.push(x, x + 1);
    }
    res.set(y, l);
  }
  return res;
}

function remplacer(m: Masque, lignes: ReadonlyMap<number, Ligne>): Masque {
  let copie: Ligne[] | null = null;
  for (const [y, l] of lignes) {
    if (memeLigne(m.lignes[y]!, l)) continue;
    copie ??= [...m.lignes];
    copie[y] = l.length ? l : VIDE;
  }
  return copie ? { ...m, lignes: copie } : m;
}

type Plages = ReadonlyMap<number, Ligne>;
const parLigne = (m: Masque, plages: Plages, garder: (a: boolean, b: boolean) => boolean): Masque =>
  remplacer(m, new Map([...plages].map(([y, l]) => [y, combiner(m.lignes[y]!, l, garder)])));

/** Le masque avec, ou sans, des plages. Rend le masque lui-même si rien ne change. */
export const ajouterPlages = (m: Masque, plages: Plages): Masque => parLigne(m, plages, (a, b) => a || b);
export const retirerPlages = (m: Masque, plages: Plages): Masque => parLigne(m, plages, (a, b) => a && !b);
export const unir = (a: Masque, b: Masque): Masque => (a === b ? a : ajouterPlages(a, new Map(b.lignes.map((l, y) => [y, l] as const).filter(([, l]) => l.length))));
/** Plages de `a` absentes de `b`, sur les lignes qui diffèrent. */
export function difference(a: Masque, b: Masque): Map<number, Ligne> {
  const res = new Map<number, Ligne>();
  a.lignes.forEach((l, y) => {
    if (l === b.lignes[y]) return;
    const d = combiner(l, b.lignes[y] ?? VIDE, (dansA, dansB) => dansA && !dansB);
    if (d.length) res.set(y, d);
  });
  return res;
}
export function* casesDes(plages: Iterable<readonly [number, Ligne]>): Iterable<Case> {
  for (const [y, l] of plages) for (let i = 0; i < l.length; i += 2) for (let x = l[i]!; x < l[i + 1]!; x++) yield { x, y };
}

/** `m`, avec les lignes de `avant` là où elles sont pareilles ; `avant` lui-même si tout est pareil. */
export function garderReferences(m: Masque, avant: Masque): Masque {
  const lignes = m.lignes.map((l, y) => (memeLigne(l, avant.lignes[y]!) ? avant.lignes[y]! : l));
  return lignes.every((l, y) => l === avant.lignes[y]) ? avant : { ...m, lignes };
}

/** Morceaux d'un seul tenant (cases voisines par un côté) : chacun est un masque. Du plus grand au plus petit. */
export function morceaux(m: Masque): Masque[] {
  const parent: number[] = [];
  const racine = (i: number): number => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]!]!;
    return i;
  };
  const debuts: number[] = [];
  let n = 0;
  m.lignes.forEach((l, y) => {
    debuts[y] = n;
    for (let i = 0; i < l.length; i += 2) parent[n] = n++;
    const haut = y ? m.lignes[y - 1]! : VIDE;
    // Deux plages de lignes voisines se touchent si elles ont une colonne en commun.
    for (let i = 0, j = 0; i < haut.length && j < l.length; ) {
      if (Math.min(haut[i + 1]!, l[j + 1]!) > Math.max(haut[i]!, l[j]!)) {
        const [a, b] = [racine(debuts[y - 1]! + i / 2), racine(debuts[y]! + j / 2)];
        if (a !== b) parent[b] = a;
      }
      if (haut[i + 1]! < l[j + 1]!) i += 2;
      else j += 2;
    }
  });
  const racines = new Set(parent.map((_, i) => racine(i)));
  if (racines.size <= 1) return n ? [m] : [];
  return [...racines].map((r): Masque => ({
    ...m,
    lignes: m.lignes.map((l, y) => {
      if (!l.length) return l;
      const g = l.filter((_, i) => racine(debuts[y]! + (i >> 1)) === r);
      return g.length === l.length ? l : g.length ? g : VIDE;
    }),
  })).map((x) => ({ x, n: nombreCases(x) })).sort((a, b) => b.n - a.n).map((x) => x.x);
}

/** Pour la sauvegarde : [nombre de lignes identiques à la suite, ...plages]. */
export type MasqueCode = number[][];
export function coderMasque(m: Masque): MasqueCode {
  const res: MasqueCode = [];
  m.lignes.forEach((l, y) => {
    if (y && memeLigne(l, m.lignes[y - 1]!)) res[res.length - 1]![0]!++;
    else res.push([1, ...l]);
  });
  return res;
}

/** Relit un masque ; null si la forme n'est pas bonne. Rien n'est supposé juste. */
export function decoderMasque(code: unknown, largeur: number, hauteur: number): Masque | null {
  if (!Array.isArray(code)) return null;
  const lignes: Ligne[] = [];
  for (const c of code as unknown[]) {
    if (!Array.isArray(c) || !c.every((v) => Number.isInteger(v)) || c.length % 2 !== 1) return null;
    const [n, ...l] = c as number[];
    if (n! < 1 || lignes.length + n! > hauteur) return null;
    if (l.some((v, i) => v < 0 || v > largeur || (i > 0 && v <= l[i - 1]!))) return null;
    const ligne = l.length ? l : VIDE;
    for (let i = 0; i < n!; i++) lignes.push(ligne);
  }
  return lignes.length === hauteur ? { largeur, hauteur, lignes } : null;
}
