import { LARGEURS, MARGE_ANGLE, placeLibre } from './assemblage';
import { distance } from './geometrie';
import { espaceDe, hallesDe } from './halles';
import { type PlanMurs, placerOuvertures } from './plan';

/** Une pièce où l'on ne peut pas entrer, et la porte qui réglerait la question. */
export interface PieceSansEntree {
  maisonId: string;
  pieceId: string;
  /** À donner tel quel à `poserOuverture` ; absent si aucun mur n'a la place. */
  proposition?: { type: 'porte'; maisonId: string; murId: string; ou: number };
}

/** Pièces sans porte ni passage. Une halle n'en est pas une ; des pièces que seuls des poteaux séparent partagent leurs entrées. La porte proposée va d'abord sur une cloison, puis sur le mur le plus long. */
export function sansEntree(m: PlanMurs): PieceSansEntree[] {
  const halles = hallesDe(m);
  const couvertes = m.salles.filter((s) => !s.cour && !halles.has(s.id));
  const entrees = new Set(m.ouvertures.filter((o) => o.type === 'porte').map((o) => o.murId));
  const murs = new Map(m.murs.map((x) => [x.id, x]));
  const ouvertes = new Set(couvertes.filter((s) => s.murs.some((x) => entrees.has(x))).flatMap((s) => [...espaceDe(m, s.id)]));
  const fermees = couvertes.filter((s) => !ouvertes.has(s.id));
  if (!fermees.length) return [];
  const coins = new Map(m.coins.map((c) => [c.id, c]));
  const placees = placerOuvertures(m);
  return fermees.map((s) => {
    const choix = [...new Set(s.murs)].flatMap((id) => {
      const mur = murs.get(id)!;
      if (mur.genre === 'poteaux') return [];
      const [a, b] = [coins.get(mur.a)!, coins.get(mur.b)!];
      const l = distance(a, b);
      const prises = placees.filter((p) => p.ouverture.murId === id).map((p): [number, number] => [distance(p.centre, a), p.largeur]);
      const libre = l < 2 * MARGE_ANGLE ? null : placeLibre(l, prises, l / 2, LARGEURS.porte.defaut, LARGEURS.porte.min);
      return libre ? [{ id, l, ou: libre.s / l, cloison: couvertes.some((x) => x !== s && x.murs.includes(id)) }] : [];
    }).sort((x, y) => Number(y.cloison) - Number(x.cloison) || y.l - x.l)[0];
    return { maisonId: m.id, pieceId: s.id, ...(choix && { proposition: { type: 'porte' as const, maisonId: m.id, murId: choix.id, ou: choix.ou } }) };
  });
}
