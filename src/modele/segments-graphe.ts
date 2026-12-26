import type { Vec } from '../rendu/contrat';
import { contourNet, sommetsDe } from './faces';
import type { Coin, Mur, OuverturePlacee, PlanMurs, Salle, SegmentMur } from './plan';

/** Lecture d'une maison faite de murs, dans la même forme que celle des maisons faites de pièces : le dessin ne voit pas la différence. */

/** Coins d'une salle, l'intérieur à droite, un par mur : le mur `murs[i]` va de `coins[i]` au suivant. */
export function tourDe(plan: Pick<PlanMurs, 'coins' | 'murs'>, salle: Pick<Salle, 'depart' | 'murs'>): Coin[] {
  const coins = new Map(plan.coins.map((c) => [c.id, c]));
  const murs = new Map(plan.murs.map((m) => [m.id, m]));
  let ici = salle.depart;
  return salle.murs.map((id) => {
    const m = murs.get(id)!;
    const coin = coins.get(ici)!;
    ici = m.a === ici ? m.b : m.a;
    return coin;
  });
}

/** Contour d'une salle, comme elle se dessine : coins alignés retirés, et le même départ d'une fois à l'autre. */
export function contourSalle(plan: Pick<PlanMurs, 'coins' | 'murs'>, salle: Salle): Coin[] {
  const net = contourNet(tourDe(plan, salle));
  return salle.envers ? [net[0]!, ...net.slice(1).reverse()] : net;
}

/** Le point est-il dans ce polygone, convexe ou non ? */
export function dansPolygone(poly: readonly Vec[], p: Vec): boolean {
  let dedans = false;
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length]!;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) dedans = !dedans;
  });
  return dedans;
}

/** Un segment par mur. D'abord ceux des salles couvertes, dans l'ordre des salles et de leur contour ; puis les murs libres. */
export function segmentsDuGraphe(plan: PlanMurs): SegmentMur[] {
  const murs = new Map(plan.murs.map((m) => [m.id, m]));
  const tours = plan.salles.filter((s) => !s.cour).map((salle) => ({ salle, tour: tourDe(plan, salle) }));
  const bords = new Map<string, string[]>();
  for (const { salle } of tours) for (const id of salle.murs) bords.set(id, [...(bords.get(id) ?? []), salle.id]);

  const res: SegmentMur[] = [];
  const faits = new Set<string>();
  const ajouter = (mur: Mur, a: Vec, b: Vec, cote: number, piece: string, autre: string | undefined, type: SegmentMur['type']): void => {
    faits.add(mur.id);
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    res.push({
      piece, cote, normale: { x: (b.y - a.y) / l, y: -(b.x - a.x) / l }, mur: mur.materiau, a: { x: a.x, y: a.y }, b: { x: b.x, y: b.y }, type,
      ...(autre !== undefined && { autre }), murId: mur.id, ...(mur.genre && { genre: mur.genre }),
    });
  };
  for (const { salle, tour } of tours) {
    // Côté par côté du contour : un côté compte plusieurs murs quand une cloison s'y appuie.
    const sommets = sommetsDe(tour).map((x) => x.rang);
    const cotes = sommets.map((debut, i) => Array.from({ length: (sommets[i + 1] ?? tour.length) - debut }, (_, k) => debut + k));
    if (salle.envers) cotes.reverse();
    cotes.forEach((rangs, cote) => rangs.forEach((i) => {
      const id = salle.murs[i]!;
      if (faits.has(id)) return;
      const [, autre] = bords.get(id)!;
      ajouter(murs.get(id)!, tour[i]!, tour[(i + 1) % tour.length]!, cote, salle.id, autre, autre === undefined ? 'exterieur' : 'cloison');
    }));
  }
  const coins = new Map(plan.coins.map((c) => [c.id, c]));
  for (const m of plan.murs) {
    if (faits.has(m.id)) continue;
    const [a, b] = [coins.get(m.a)!, coins.get(m.b)!];
    const milieu = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const ici = tours.find(({ tour }) => dansPolygone(tour, milieu))?.salle.id;
    ajouter(m, a, b, 0, ici ?? '', ici, ici === undefined ? 'libre' : 'cloison');
  }
  return res;
}

/** Chaque ouverture sur son mur, à l'écart des angles. Ignore celles dont le mur a disparu ou est trop court. */
export function ouverturesDuGraphe(plan: PlanMurs, segments: readonly SegmentMur[], marge: number): OuverturePlacee[] {
  const parMur = new Map(segments.map((s) => [s.murId, s]));
  const murs = new Map(plan.murs.map((m) => [m.id, m]));
  const coins = new Map(plan.coins.map((c) => [c.id, c]));
  return plan.ouvertures.flatMap((ouverture): OuverturePlacee[] => {
    const segment = parMur.get(ouverture.murId);
    const mur = murs.get(ouverture.murId ?? '');
    if (!segment || !mur) return [];
    const { a, b } = segment;
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    const largeur = Math.min(ouverture.largeur, l - 2 * marge);
    if (largeur < 0.2) return [];
    // Le segment suit la salle, pas forcément le sens du mur.
    const depart = coins.get(mur.a)!;
    const t = ouverture.surMur ?? 0.5;
    const vise = (Math.hypot(depart.x - a.x, depart.y - a.y) < Math.hypot(depart.x - b.x, depart.y - b.y) ? t : 1 - t) * l;
    const s = Math.max(marge + largeur / 2, Math.min(l - marge - largeur / 2, vise));
    return [{ ouverture, segment, s, largeur, centre: { x: a.x + ((b.x - a.x) * s) / l, y: a.y + ((b.y - a.y) * s) / l } }];
  });
}
