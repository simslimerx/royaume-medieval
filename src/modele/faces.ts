import type { Vec } from '../rendu/contrat';
import { aire, croix, distance, moins, plus, fois, projeter, scalaire, unitaire } from './geometrie';
import type { Coin, Mur } from './plan';

/** Les formes fermées que dessinent des murs, et leur découpe en morceaux convexes. Géométrie pure. */

export interface Face {
  /** Coins et murs dans l'ordre, l'intérieur à droite : `murs[i]` part de `coins[i]`. */
  coins: Coin[];
  murs: string[];
}

/** Rang d'un identifiant (« mur-12 » : 12) : le plus petit est le plus ancien. */
export const rang = (id: string): number => Number(/(\d+)\D*$/.exec(id)?.[1] ?? Infinity);
export const plusAncien = (a: string, b: string): number => (rang(a) - rang(b) || (a < b ? -1 : a > b ? 1 : 0));

/**
 * Formes fermées par des murs qui ne se croisent pas. Les murets ne ferment rien, ni les murs qui s'arrêtent en chemin.
 * Des murs reliés à rien au milieu d'une forme sont ignorés.
 */
export function facesDe(coins: readonly Coin[], murs: readonly Mur[]): Face[] {
  const parId = new Map(coins.map((c) => [c.id, c]));
  let reste = murs.filter((m) => m.genre !== 'muret');
  for (;;) {
    const degre = new Map<string, number>();
    for (const m of reste) for (const c of [m.a, m.b]) degre.set(c, (degre.get(c) ?? 0) + 1);
    const utiles = reste.filter((m) => degre.get(m.a)! > 1 && degre.get(m.b)! > 1);
    if (utiles.length === reste.length) break;
    reste = utiles;
  }
  interface Pas { mur: Mur; de: string; vers: string; angle: number }
  const departs = new Map<string, Pas[]>();
  const tous = reste.flatMap((mur) => [[mur.a, mur.b], [mur.b, mur.a]].map(([de, vers]): Pas => {
    const [p, q] = [parId.get(de!)!, parId.get(vers!)!];
    return { mur, de: de!, vers: vers!, angle: Math.atan2(q.y - p.y, q.x - p.x) };
  }));
  for (const p of tous) departs.set(p.de, [...(departs.get(p.de) ?? []), p]);
  for (const l of departs.values()) l.sort((p, q) => p.angle - q.angle);

  const vus = new Set<Pas>();
  const res: Face[] = [];
  for (const premier of tous) {
    if (vus.has(premier)) continue;
    const tour: Pas[] = [];
    for (let p = premier; !vus.has(p);) {
      vus.add(p);
      tour.push(p);
      // À chaque coin, le mur suivant en serrant à droite : on longe la forme par l'intérieur.
      const l = departs.get(p.vers)!;
      const retour = l.findIndex((q) => q.mur === p.mur);
      p = l[(retour - 1 + l.length) % l.length]!;
    }
    const face = { coins: tour.map((p) => parId.get(p.de)!), murs: tour.map((p) => p.mur.id) };
    // Le tour par l'extérieur tourne dans l'autre sens.
    if (aire(face.coins) > 1e-6) res.push(face);
  }
  return res;
}

/** Écart (m) sous lequel un coin est aligné avec ses voisins. */
const ALIGNE = 1e-3;
/** Pour chaque coin d'un tour, est-ce un vrai angle ? Les autres sont alignés : jonction d'une cloison, ou coin voulu. */
function anglesDe(coins: readonly Coin[]): boolean[] {
  const garde = coins.map(() => true);
  let reste = coins.length;
  for (let i = 0; i < coins.length && reste > 3; i++) {
    const voisin = (pas: number): Coin => {
      let k = i;
      do k = (k + pas + coins.length) % coins.length; while (!garde[k]);
      return coins[k]!;
    };
    const [c, a, b] = [coins[i]!, voisin(-1), voisin(1)];
    if (scalaire(moins(c, a), moins(b, c)) <= 0 || projeter(c, a, b).d > ALIGNE) continue;
    garde[i] = false;
    reste--;
  }
  return garde;
}
/**
 * Sommets du contour, avec leur rang dans le tour : les vrais angles, et les coins voulus. Un coin voulu est remis exactement
 * sur son côté : à un dixième de millimètre près, une pièce carrée ne serait plus convexe.
 */
export function sommetsDe(coins: readonly Coin[]): { coin: Coin; rang: number }[] {
  const angles = anglesDe(coins);
  const n = coins.length;
  return coins.flatMap((coin, rang) => {
    if (angles[rang]) return [{ coin, rang }];
    if (!coin.voulu) return [];
    const vers = (pas: number): Coin => {
      let k = rang;
      do k = (k + pas + n) % n; while (!angles[k]);
      return coins[k]!;
    };
    const p = projeter(coin, vers(-1), vers(1));
    return [{ coin: p.d > 1e-12 ? { ...coin, ...p.point } : coin, rang }];
  });
}
/** Le contour sans les coins alignés qui ne disent rien. */
export const contourNet = (coins: readonly Coin[]): Coin[] => sommetsDe(coins).map((s) => s.coin);

const EPS = 1e-6;

/**
 * Découpe une forme en morceaux convexes. On coupe toujours dans le prolongement d'un mur, au plus court : le toit calculé
 * ensuite ne dépend alors presque pas de la découpe. Une forme déjà convexe est rendue telle quelle.
 */
export function decouper(contour: readonly Vec[]): Vec[][] {
  const n = contour.length;
  if (n < 3) return [];
  const sens = aire(contour) < 0 ? -1 : 1;
  const en = (i: number): Vec => contour[(i + n) % n]!;
  let mieux: { i: number; k: number; h: Vec; l: number } | null = null;
  for (let i = 0; i < n; i++) {
    const [avant, v, apres] = [en(i - 1), en(i), en(i + 1)];
    const [u, w] = [unitaire(moins(v, avant)), unitaire(moins(apres, v))];
    const tourne = croix(u, w) * sens;
    if (tourne > -EPS && !(Math.abs(tourne) <= EPS && scalaire(u, w) < 0)) continue;
    for (const d of [u, fois(w, -1)]) {
      for (let k = 0; k < n; k++) {
        const [a, b] = [en(k), en(k + 1)];
        if (distance(a, v) < EPS || distance(b, v) < EPS) continue;
        const e = moins(b, a);
        // Seulement les murs qu'on aborde par l'intérieur.
        const face = croix(d, e) * sens;
        if (face <= EPS * distance(a, b)) continue;
        const det = croix(d, e);
        const t = croix(moins(a, v), e) / det;
        const s = croix(moins(a, v), d) / det;
        if (t <= EPS || s < -EPS || s > 1 + EPS || (mieux && t >= mieux.l - EPS)) continue;
        mieux = { i, k, h: plus(v, fois(d, t)), l: t };
      }
    }
  }
  if (!mieux) return [[...contour]];
  const { i, k, h } = mieux;
  /** Les coins de `de` à `a` inclus, en suivant le contour. */
  const suite = (de: number, a: number): Vec[] => Array.from({ length: ((a - de + n) % n) + 1 }, (_, j) => en(de + j));
  const net = (p: Vec[]): Vec[] => p.filter((q, j) => distance(q, p[(j + 1) % p.length]!) > EPS);
  const deux = [net([...suite(i, k), h]), net([h, ...suite(k + 1, i)])].filter((p) => p.length > 2 && Math.abs(aire(p)) > EPS);
  return deux.length < 2 ? [[...contour]] : deux.flatMap(decouper);
}
