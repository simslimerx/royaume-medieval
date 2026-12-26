import type { Cible, CibleMur, EtatJeu } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import { batiDe, boiteMaison } from './etat';
import { distance, fois, milieu, plus, projeter, versMonde } from './geometrie';
import { panDe } from './graphe';
import { batisAutour, boitePoint } from './index-spatial';
import { bordsOuverture } from './ouvertures-murs';
import { type PlanMurs, estEnMurs, placerOuvertures, segmentsMur } from './plan';

/** Toucher les murs : coins, murs entiers, ouvertures et leurs poignées de largeur. */

/** Un bord d'une ouverture sélectionnée, à tirer avec `reglerLargeur`. */
export interface CibleBord {
  genre: 'bord';
  maisonId: string;
  ouvertureId: string;
  bord: 'a' | 'b';
}
export type ToucheMur = CibleMur | CibleBord | Extract<Cible, { genre: 'ouverture' }>;

export interface OptionsToucheMur {
  /** Rayon du doigt, en mètres (22 px divisés par l'échelle, par exemple). */
  tolerance: number;
  /** Ce qui est sélectionné : il passe devant, et une ouverture montre alors ses deux poignées. */
  preferer?: ToucheMur | null;
  /** Maisons au toit ouvert ; sous un toit fermé, seuls les murs libres répondent. Absent : tous les toits sont ouverts. */
  toitsOuverts?: readonly string[];
  /** Ne chercher que dans cette maison ou cette enceinte. */
  maisonId?: string;
}
/** Portées maximales (m), vue très large comprise : au milieu d'une pièce, on doit toucher la pièce. */
export const PORTEES_MUR = { coin: 0.9, mur: 0.6, bord: 0.6 } as const;

const memoire = new WeakMap<PlanMurs, Map<string, number>>();
/** Longueur du plus court mur entier qui part de chaque coin : deux coins serrés se partagent l'espace. */
function placeDesCoins(m: PlanMurs): Map<string, number> {
  let r = memoire.get(m);
  if (r) return r;
  memoire.set(m, (r = new Map()));
  const coins = new Map(m.coins.map((c) => [c.id, c]));
  for (const x of m.murs) {
    const l = distance(coins.get(x.a)!, coins.get(x.b)!);
    for (const c of [x.a, x.b]) r.set(c, Math.min(r.get(c) ?? Infinity, l));
  }
  return r;
}

/**
 * Ce que le doigt touche parmi les murs, du plus probable au moins probable. L'ordre est toujours le même :
 *  1. une poignée de largeur, si l'ouverture est sélectionnée ;
 *  2. une ouverture, quand le doigt est en face d'elle ;
 *  3. un coin, dont la zone va au plus jusqu'au tiers du mur le plus court : le milieu d'un petit mur reste au mur ;
 *  4. un mur, puis une ouverture que le doigt frôle.
 * À rang égal, ce qui est sélectionné l'emporte, puis le plus proche.
 */
export function mursSous(etat: EtatJeu, point: Vec, { tolerance, preferer, toitsOuverts, maisonId }: OptionsToucheMur): ToucheMur[] {
  const res: { t: ToucheMur; rang: number; d: number }[] = [];
  const [rCoin, rMur, rBord] = [Math.min(PORTEES_MUR.coin, tolerance), Math.min(PORTEES_MUR.mur, tolerance), Math.min(PORTEES_MUR.bord, tolerance)];
  const marge = Math.max(rCoin, rMur, 0.3);
  for (const m of batisAutour(etat, boitePoint(point), marge)) {
    if ((maisonId && m.id !== maisonId) || !estEnMurs(m)) continue;
    const b = boiteMaison(m);
    if (point.x < b.x0 - marge || point.y < b.y0 - marge || point.x > b.x1 + marge || point.y > b.y1 + marge) continue;
    const ouvert = !m.pieces.length || !toitsOuverts || toitsOuverts.includes(m.id);
    const segments = segmentsMur(m);
    const visibles = segments.filter((s) => ouvert || s.type === 'libre');
    const montres = new Set(visibles.map((s) => s.murId!));
    for (const s of visibles) {
      const d = projeter(point, versMonde(m, s.a), versMonde(m, s.b)).d;
      if (d <= rMur) res.push({ t: { genre: 'pan', maisonId: m.id, murId: s.murId! }, rang: 4, d });
    }
    const places = placeDesCoins(m);
    const utiles = new Set(m.murs.filter((x) => montres.has(x.id)).flatMap((x) => [x.a, x.b]));
    for (const c of m.coins) {
      const d = distance(versMonde(m, c), point);
      if (utiles.has(c.id) && d <= Math.max(0.12, Math.min(rCoin, places.get(c.id)! / 3))) res.push({ t: { genre: 'coin', maisonId: m.id, coinId: c.id }, rang: 3, d });
    }
    for (const o of placerOuvertures(m, segments)) {
      if (!montres.has(o.ouverture.murId!)) continue;
      const { a, b: fin } = o.segment;
      const u = fois({ x: fin.x - a.x, y: fin.y - a.y }, o.largeur / 2 / distance(a, fin));
      const { d, t } = projeter(point, versMonde(m, plus(o.centre, fois(u, -1))), versMonde(m, plus(o.centre, u)));
      if (d > Math.max(rMur, 0.3)) continue;
      const cible = { genre: 'ouverture', maisonId: m.id, ouvertureId: o.ouverture.id } as const;
      res.push({ t: cible, rang: t > 0 && t < 1 ? 2 : 4.5, d });
      if (!preferer || (preferer.genre !== 'ouverture' && preferer.genre !== 'bord') || preferer.ouvertureId !== o.ouverture.id) continue;
      const bords = bordsOuverture(etat, m.id, o.ouverture.id)!;
      for (const bord of ['a', 'b'] as const) {
        const e = distance(bords[bord], point);
        // Le tiers du milieu reste à l'ouverture elle-même : c'est par là qu'on la fait glisser.
        if (e <= rBord && distance(point, versMonde(m, o.centre)) > o.largeur / 6) res.push({ t: { genre: 'bord', maisonId: m.id, ouvertureId: o.ouverture.id, bord }, rang: 1, d: e });
      }
    }
  }
  const faveur = (t: ToucheMur): number => (preferer && memeTouche(etat, t, preferer) ? 0 : 1);
  return res.sort((x, y) => x.rang - y.rang || faveur(x.t) - faveur(y.t) || x.d - y.d).map((x) => x.t);
}

/** Même chose touchée ? Deux morceaux d'un même mur, de part et d'autre d'une cloison, sont le même mur. */
export function memeTouche(etat: EtatJeu, x: ToucheMur, y: ToucheMur): boolean {
  if (x.genre !== y.genre || x.maisonId !== y.maisonId) return false;
  if (x.genre === 'pan' && y.genre === 'pan') {
    const m = batiDe(etat, x.maisonId);
    return x.murId === y.murId || (!!m && estEnMurs(m) && panDe(m, x.murId).includes(y.murId));
  }
  return (Object.keys(x) as (keyof typeof x)[]).every((k) => x[k] === (y as typeof x)[k]);
}

/** De quoi dessiner la sélection, dans le monde : un point (coin, bord), ou un trait et sa longueur (mur, ouverture). Null si la chose n'existe plus. */
export function contourMur(etat: EtatJeu, t: ToucheMur): { points: Vec[]; longueur?: number } | null {
  const m = batiDe(etat, t.maisonId);
  if (!m || !estEnMurs(m)) return null;
  if (t.genre === 'bord' || t.genre === 'ouverture') {
    const b = bordsOuverture(etat, m.id, t.ouvertureId);
    return b && (t.genre === 'bord' ? { points: [b[t.bord]] } : { points: [b.a, b.b], longueur: distance(b.a, b.b) });
  }
  if (t.genre === 'coin') {
    const c = m.coins.find((x) => x.id === t.coinId);
    return c ? { points: [versMonde(m, c)] } : null;
  }
  const pan = new Set(panDe(m, t.murId));
  if (!pan.size) return null;
  const bouts = m.murs.filter((x) => pan.has(x.id)).flatMap((x) => [x.a, x.b]).map((c) => versMonde(m, m.coins.find((x) => x.id === c)!));
  // Les deux points les plus éloignés d'un mur droit sont ses bouts.
  const a = bouts.reduce((p, q) => (distance(q, bouts[0]!) > distance(p, bouts[0]!) ? q : p));
  const b = bouts.reduce((p, q) => (distance(q, a) > distance(p, a) ? q : p));
  return { points: [b, a], longueur: distance(a, b) };
}

/** Poignées à montrer sur une maison ou une enceinte sélectionnée : ses coins, et le milieu de chaque mur entier avec sa longueur. */
export function poigneesMurs(etat: EtatJeu, maisonId: string): { cible: CibleMur; point: Vec; longueur?: number }[] {
  const m = batiDe(etat, maisonId);
  if (!m || !estEnMurs(m)) return [];
  const vus = new Set<string>();
  const pans = m.murs.flatMap((x) => {
    if (vus.has(x.id)) return [];
    for (const id of panDe(m, x.id)) vus.add(id);
    const cible = { genre: 'pan', maisonId, murId: x.id } as const;
    const { points, longueur } = contourMur(etat, cible)!;
    return [{ cible, point: milieu(points[0]!, points[1]!), longueur: longueur! }];
  });
  return [...m.coins.map((c) => ({ cible: { genre: 'coin', maisonId, coinId: c.id } as const, point: versMonde(m, c) })), ...pans];
}
