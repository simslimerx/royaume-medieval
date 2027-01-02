import type { PlanMaison, PlanMurs, SegmentMur } from './plan';

/**
 * Halles : tout ce qui est couvert mais ouvert au dehors (halle, auvent, galerie, porche, appentis). Un toit qu'au moins une rangée
 * de poteaux sépare du dehors. Des poteaux entre deux pièces fermées n'en font pas des halles : c'est une seule grande salle à colonnes.
 */
type Murs = Pick<PlanMurs, 'murs' | 'salles'>;
interface Lecture {
  salles: Murs['salles'];
  halles: ReadonlySet<string>;
  /** Salles couvertes reliées par des poteaux : l'air et les gens passent de l'une à l'autre. */
  espaces: ReadonlyMap<string, ReadonlySet<string>>;
}
const lectures = new WeakMap<Murs['murs'], Lecture>();
function lire({ murs, salles }: Murs): Lecture {
  const vu = lectures.get(murs);
  if (vu?.salles === salles) return vu;
  const couvertes = salles.filter((s) => !s.cour);
  const espaces = new Map<string, Set<string>>(couvertes.map((s) => [s.id, new Set([s.id])]));
  const ouvertes = new Set<string>();
  const bords = new Map<string, string[]>(murs.filter((m) => m.genre === 'poteaux').map((m) => [m.id, []]));
  if (bords.size) for (const s of couvertes) for (const m of s.murs) bords.get(m)?.push(s.id);
  for (const [a, b] of bords.values()) {
    if (a === undefined) continue;
    if (b === undefined) ouvertes.add(a);
    else if (espaces.get(a) !== espaces.get(b)) {
      const tous = new Set([...espaces.get(a)!, ...espaces.get(b)!]);
      for (const s of tous) espaces.set(s, tous);
    }
  }
  const res = { salles, halles: new Set([...ouvertes].flatMap((s) => [...espaces.get(s)!])), espaces };
  lectures.set(murs, res);
  return res;
}
/** Identifiants des salles couvertes mais ouvertes au dehors. */
export const hallesDe = (m: Murs): ReadonlySet<string> => lire(m).halles;
/** La salle, et celles dont seuls des poteaux la séparent. */
export const espaceDe = (m: Murs, salleId: string): ReadonlySet<string> => lire(m).espaces.get(salleId) ?? new Set([salleId]);

type Plan = Partial<Pick<PlanMaison, 'murs' | 'salles'>>;
/** Cette pièce (ou ce morceau de pièce) est-elle une halle : un toit, mais pas de murs tout autour ? */
export const estHalle = (m: Plan, pieceId: string): boolean => !!m.murs && !!m.salles && hallesDe(m as Murs).has(pieceId.split('~')[0]!);

/**
 * Le mur vu du dehors, sa normale tournée vers le dehors ; null s'il ne sépare pas une pièce du dehors. Le mur entre une pièce et une
 * halle est la façade de la pièce, alors que `segmentsMur` en fait une cloison (le calcul du toit en a besoin) : quiconque demande
 * « ce mur donne-t-il dehors ? » passe par ici.
 */
export function facade(m: Plan, s: SegmentMur): SegmentMur | null {
  if (s.type === 'exterieur') return s;
  if (s.type !== 'cloison' || s.autre === undefined || s.genre) return null;
  const ici = estHalle(m, s.piece);
  if (ici === estHalle(m, s.autre)) return null;
  return ici ? { ...s, type: 'exterieur', a: s.b, b: s.a, normale: { x: -s.normale.x, y: -s.normale.y }, piece: s.autre, autre: s.piece } : { ...s, type: 'exterieur' };
}
