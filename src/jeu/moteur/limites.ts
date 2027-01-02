import type { Masque } from '../contrat';
import { type Case, plagesDe } from '../../modele/masque';
import type { Boite } from '../../rendu/formes';

/** Contours de zones faites de cases de 1 m : terrain possédé, zone peinte au doigt. Géométrie pure. */

/** Traits horizontaux et verticaux, en mètres : x0, y0, x1, y1, à la suite. */
export type Traits = readonly number[];
type Ligne = readonly number[];
const VIDE: Ligne = [];

/** Bornes présentes dans une seule des deux lignes : c'est là que passe la limite. */
function differences(a: Ligne, b: Ligne): number[] {
  const res: number[] = [];
  let [i, j] = [0, 0];
  while (i < a.length || j < b.length) {
    const x = Math.min(a[i] ?? Infinity, b[j] ?? Infinity);
    const [dansA, dansB] = [a[i] === x, b[j] === x];
    if (dansA) i++;
    if (dansB) j++;
    if (dansA !== dansB) res.push(x);
  }
  return res;
}

/** Limite d'une zone donnée par ses lignes. Les bouts alignés ne font qu'un trait : un carré en a quatre. */
export function contourLignes(lire: (y: number) => Ligne | undefined, y0: number, y1: number): Traits {
  const res: number[] = [];
  /** Traits verticaux en cours : colonne → première ligne. */
  let ouverts = new Map<number, number>();
  for (let y = y0; y <= y1; y++) {
    const dessus = y > y0 ? (lire(y - 1) ?? VIDE) : VIDE;
    const ici = y < y1 ? (lire(y) ?? VIDE) : VIDE;
    if (dessus !== ici) {
      const d = differences(dessus, ici);
      for (let k = 0; k < d.length; k += 2) res.push(d[k]!, y, d[k + 1]!, y);
      const suite = new Map<number, number>();
      for (const x of ici) suite.set(x, ouverts.get(x) ?? y);
      for (const [x, debut] of ouverts) if (!suite.has(x)) res.push(x, debut, x, y);
      ouverts = suite;
    }
  }
  return res;
}

const contours = new WeakMap<Masque, Traits>();
export function contourMasque(m: Masque): Traits {
  let c = contours.get(m);
  if (!c) contours.set(m, (c = contourLignes((y) => m.lignes[y], 0, m.hauteur)));
  return c;
}

export interface ZonePrete {
  plages: { y: number; x0: number; x1: number }[];
  contour: Traits;
}
const zones = new WeakMap<readonly Case[], ZonePrete>();
/** Cases en vrac, regroupées en bandes et cernées. Gardé tant que la liste est la même. */
export function zoneDe(cases: readonly Case[]): ZonePrete {
  let z = zones.get(cases);
  if (!z) {
    const lignes = plagesDe(cases, 4096, 4096);
    const plages: ZonePrete['plages'] = [];
    for (const [y, l] of lignes) for (let k = 0; k < l.length; k += 2) plages.push({ y, x0: l[k]!, x1: l[k + 1]! });
    const ys = [...lignes.keys()];
    zones.set(cases, (z = { plages, contour: ys.length ? contourLignes((y) => lignes.get(y), Math.min(...ys), Math.max(...ys) + 1) : [] }));
  }
  return z;
}

const tours = new WeakMap<readonly Case[], { x: number; y: number }[][]>();
/** Les lignes fermées qui font le tour de ces cases, au coin près : un rectangle en a une, de quatre points. Gardées tant que la liste est la même. */
export function tourDesCases(cases: readonly Case[]): { x: number; y: number }[][] {
  let res = tours.get(cases);
  if (res) return res;
  const la = new Set(cases.map((c) => `${c.x},${c.y}`));
  // Chaque côté du vide, dans le sens des aiguilles d'une montre ; rangé par son départ.
  const cotes = new Map<string, [number, number, number, number][]>();
  const cote = (x: number, y: number, dx: number, dy: number): void => { const k = `${x},${y}`; cotes.set(k, [...(cotes.get(k) ?? []), [x, y, dx, dy]]); };
  for (const { x, y } of [...cases].sort((a, b) => a.y - b.y || a.x - b.x)) {
    if (!la.has(`${x},${y - 1}`)) cote(x, y, 1, 0);
    if (!la.has(`${x + 1},${y}`)) cote(x + 1, y, 0, 1);
    if (!la.has(`${x},${y + 1}`)) cote(x + 1, y + 1, -1, 0);
    if (!la.has(`${x - 1},${y}`)) cote(x, y + 1, 0, -1);
  }
  res = [];
  for (const depart of cotes.values()) while (depart.length) {
    const l: [number, number, number, number][] = [];
    for (let c = depart.shift(); c; ) {
      l.push(c);
      const suite: [number, number, number, number][] = cotes.get(`${c[0] + c[2]},${c[1] + c[3]}`) ?? [];
      // Deux cases qui ne se touchent que par un coin : on reste autour de la même.
      const [, , dx, dy]: readonly number[] = c;
      const k = suite.findIndex((q) => q[2] === -dy! && q[3] === dx);
      c = suite.splice(Math.max(0, k), 1)[0];
    }
    res.push(l.filter((q, i) => { const avant = l[(i || l.length) - 1]!; return avant[2] !== q[2] || avant[3] !== q[3]; }).map(([x, y]) => ({ x, y })));
  }
  tours.set(cases, res);
  return res;
}

/** Traits visibles seulement. */
export function* traitsVus(t: Traits, z: Boite): Iterable<[number, number, number, number]> {
  for (let i = 0; i < t.length; i += 4) {
    const [a, b, c, d] = [t[i]!, t[i + 1]!, t[i + 2]!, t[i + 3]!];
    if (a <= z.x1 && c >= z.x0 && b <= z.y1 && d >= z.y0) yield [Math.max(a, z.x0 - 1), Math.max(b, z.y0 - 1), Math.min(c, z.x1 + 1), Math.min(d, z.y1 + 1)];
  }
}
