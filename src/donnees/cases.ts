import { type IdRessource, RESSOURCES } from './ressources';

/** Les rangements à cases : dans chaque case, une seule sorte, choisie par le joueur ou laissée libre. Aucune logique ici ; leur contenance est dans leur fiche (`capacite.cases`). */

/** Ce qui coule ne se met pas en tas. */
const LIQUIDES: readonly IdRessource[] = ['lait', 'biere', 'vin'];
/** Tout ce qu'une case peut garder. */
export const RESSOURCES_DE_CASE: readonly IdRessource[] = (Object.keys(RESSOURCES) as IdRessource[]).filter((r) => !LIQUIDES.includes(r));
/** Le palier suivant d'un rangement à cases : même emprise, mêmes cases. On l'améliore sur place, sans rien en sortir. */
export const PALIERS: Readonly<Record<string, string>> = {
  aire_depot: 'aire_couverte', aire_couverte: 'depot_bois', depot_bois: 'depot_pierre', depot_pierre: 'depot_marbre',
  casier_bois: 'casier_pierre', casier_pierre: 'casier_marbre', rangee_bois: 'rangee_pierre', rangee_pierre: 'rangee_marbre',
};
