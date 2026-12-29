import { MEUBLES } from '../../donnees/meubles';
import type { IdMetier } from '../../donnees/metiers';
import type { IdRessource } from '../../donnees/ressources';
import type { Recette } from '../../donnees/recettes';
import { recetteExterieur, recetteMeuble } from '../../economie';
import type { Facon } from '../../rendu/chantiers';
import { ABRIS, RECETTES_OBJETS } from '../../simulation/donnees/chantiers';

/**
 * De quelle façon se fabrique une chose, à voir son chantier : on le lit dans sa recette, si bien qu'un meuble ajouté plus tard tombe juste
 * tout seul. Pour le dessin seulement ; les règles n'en savent rien.
 */

type Matiere = 'bois' | 'pierre' | 'metal' | 'paille' | 'argile' | 'etoffe';
const PAR_MATIERE: Record<Matiere, Partial<Record<IdRessource, number>>> = {
  // Clous, cire et charbon servent à l'ouvrage : ils ne disent rien de sa matière. L'étoffe et l'or habillent plus souvent qu'ils ne portent.
  pierre: { pierre: 1, pierre_taillee: 1, marbre: 1, marbre_poli: 1, gres: 1, calcaire: 1, briques: 1, tuiles: 1, ardoise: 1, chaux: 1 },
  metal: { fer: 1, acier: 1, cuivre: 1, bronze: 1, etain: 1, plomb: 1, argent: 1, or: 0.75, verre: 0.5 },
  paille: { paille: 1, osier: 1, fourrage: 1 },
  argile: { argile: 1, poterie: 1 },
  etoffe: { tissu: 0.5, laine: 0.5, tapis: 0.5, cuir: 0.5, peaux: 0.5, fourrures: 0.5, teinture: 0.25, plumes: 0.25 },
  // En dernier : à égalité, le bois n'est que le support.
  bois: { bois: 1, planches: 1, bois_precieux: 1 },
};
/** À égalité ou presque, le métier tranche. */
const DU_METIER: Partial<Record<IdMetier, Matiere>> = {
  forgeron: 'metal', fondeur: 'metal', orfevre: 'metal', macon: 'pierre', tailleur_pierre: 'pierre', marbrier: 'pierre', carrier: 'pierre',
  vannier: 'paille', potier: 'argile', tisserand: 'etoffe', tapissier: 'etoffe', brodeur: 'etoffe', tanneur: 'etoffe', copiste: 'etoffe',
  menuisier: 'bois', charpentier: 'bois', ebeniste: 'bois', bucheron: 'bois',
};
const AVANTAGE = 1.3;

function recetteDe(genre: 'meuble' | 'exterieur', type: string): Recette | null {
  try {
    return genre === 'meuble' ? recetteMeuble(type) : recetteExterieur(type);
  } catch {
    return Object.hasOwn(ABRIS, type) ? ABRIS[type]!.recette : Object.hasOwn(RECETTES_OBJETS, type) ? RECETTES_OBJETS[type]! : null;
  }
}

export interface Ouvree {
  facon: Facon;
  /** Bâti à sa place ; sinon fabriqué à côté. */
  surPlace: boolean;
  /** Ce dont la pierre a la couleur : 0 pierre, 1 brique ou terre cuite, 2 marbre ou calcaire. */
  ton: number;
}
const connues = new Map<string, Ouvree | null>();
/** Null : rien à montrer (une bête que l'on fait venir). */
export function faconDe(genre: 'meuble' | 'exterieur', type: string): Ouvree | null {
  const cle = `${genre}/${type}`;
  let r = connues.get(cle);
  if (r === undefined) connues.set(cle, (r = lire(genre, type)));
  return r;
}
function lire(genre: 'meuble' | 'exterieur', type: string): Ouvree | null {
  const recette = recetteDe(genre, type);
  if (!recette || recette.metier === 'eleveur') return null;
  const { materiaux, metier } = recette;
  const q = (id: IdRessource): number => materiaux[id] ?? 0;
  const dehors = genre === 'exterieur';
  // Aucun matériau ne dit que l'on creuse : le nom, si.
  if (dehors && /^(puits|fosse)/.test(type)) return { facon: 'creuse', surPlace: true, ton: 0 };
  if (metier === 'jardinier') return { facon: 'plantation', surPlace: dehors, ton: 0 };
  const parts = (Object.keys(PAR_MATIERE) as Matiere[]).map((m) => [m, Object.entries(PAR_MATIERE[m]).reduce((n, [id, k]) => n + q(id as IdRessource) * k, 0) * (DU_METIER[metier] === m ? AVANTAGE : 1)] as const);
  const [matiere, part] = parts.reduce((a, b) => (b[1] > a[1] ? b : a));
  if (!part) return null;
  // Un feu se maçonne toujours là où il brûlera.
  const feu = !dehors && MEUBLES[type]?.categorie === 'cuisson';
  if (feu || matiere === 'pierre') {
    const claire = q('marbre_poli') + q('marbre') + q('calcaire');
    const cuite = q('briques') + q('tuiles');
    const grise = q('pierre') + q('pierre_taillee') + q('gres');
    const ton = cuite > Math.max(claire, grise) ? 1 : claire > grise ? 2 : 0;
    const surPlace = feu || (dehors && metier !== 'carrier');
    return { facon: surPlace ? 'maconnerie' : 'taille', surPlace, ton };
  }
  if (matiere === 'bois') return { facon: q('planches') + q('bois_precieux') > 0 ? 'menuiserie' : 'rondin', surPlace: false, ton: 0 };
  return { facon: ({ metal: 'forge', paille: 'paille', argile: 'poterie', etoffe: 'etoffe' } as const)[matiere], surPlace: false, ton: 0 };
}
