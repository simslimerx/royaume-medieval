import type { Quantites } from './recettes';
import type { IdRessource } from './ressources';

/**
 * L'échelle des matériaux : à chaque palier de richesse, ce qui sort de terre et ce qu'on en tire (décision du créateur : de vrais matériaux du
 * Moyen Âge, et une offre de meubles répartie selon la richesse). Aucune logique, sauf la lecture d'une recette.
 */
export interface Palier {
  id: string;
  nom: string;
  /** Niveaux de richesse, du premier au dernier. */
  niveaux: readonly [number, number];
  /** Du plus modeste au plus riche : c'est le plus riche d'une recette qui la caractérise. */
  materiaux: readonly IdRessource[];
  /** Ce qu'on en fait, en quelques mots. */
  usage: string;
}
export const PALIERS: readonly Palier[] = [
  { id: 'pauvre', nom: 'Pauvre', niveaux: [1, 1], materiaux: ['bois', 'pierre', 'argile'], usage: 'tout ce qu’il faut pour vivre : foyer, jarre, billot' },
  { id: 'modeste', nom: 'Modeste', niveaux: [2, 3], materiaux: ['charbon', 'clous', 'fer', 'sable', 'briques', 'pierre_taillee', 'verre'], usage: 'clous, ferrures, outils, premières vitres' },
  { id: 'aise', nom: 'Aisé', niveaux: [4, 4], materiaux: ['plomb', 'cuivre', 'etain', 'bronze'], usage: 'chandeliers, poignées, mesures d’étain, vitres serties' },
  { id: 'riche', nom: 'Riche', niveaux: [5, 5], materiaux: ['gres', 'calcaire', 'ardoise', 'acier'], usage: 'coffres à serrure d’acier, fourneaux et éviers de grès' },
  { id: 'tres_riche', nom: 'Très riche', niveaux: [6, 6], materiaux: ['marbre', 'marbre_poli', 'argent'], usage: 'argenterie, marbre' },
  { id: 'noble', nom: 'Noble', niveaux: [7, 9], materiaux: ['bois_precieux', 'or', 'lapis_lazuli', 'emeraude', 'diamant'], usage: 'marqueterie, dorures, pierres serties' },
];
const RANGS: ReadonlyMap<string, number> = new Map(PALIERS.flatMap((p) => p.materiaux).map((r, i) => [r, i]));
/** Le matériau qui fait le rang d'un objet : le plus riche de sa recette. Null : ni terre, ni pierre, ni métal (paille, osier, tissu…). */
export function materiauCaracteristique(materiaux: Quantites): { materiau: IdRessource; palier: Palier } | null {
  const l = (Object.keys(materiaux) as IdRessource[]).map((r) => (r === 'planches' ? 'bois' : r === 'poterie' ? 'argile' : r)).filter((r) => RANGS.has(r)).sort((a, b) => RANGS.get(b)! - RANGS.get(a)!);
  return l[0] ? { materiau: l[0], palier: PALIERS.find((p) => p.materiaux.includes(l[0]!))! } : null;
}
