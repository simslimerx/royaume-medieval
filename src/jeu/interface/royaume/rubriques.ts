import type { NomIcone } from '../icones';
import type { NomIconeRoyaume } from './icones';

/** Où tout se range dans la page Royaume (`docs/maquettes/D`). Aucun dessin ici : la page lit cette table, et l'essai la compare à celle d'avant. */

/** Les cinq onglets d'avant les niveaux : ce sont aussi les adresses que donne le reste du jeu (`page.ouvrir(etat, 'Réserves')`). */
export type OngletRoyaume = 'Aujourd’hui' | 'Réserves' | 'Gens' | 'Logements' | 'Commerce';
export const ONGLETS_ROYAUME: readonly OngletRoyaume[] = ['Aujourd’hui', 'Réserves', 'Gens', 'Logements', 'Commerce'];
/** Un écran de la page. Ceux d'avant gardent leur nom, quelle que soit la rubrique qui les accueille. */
export type EcranRoyaume = OngletRoyaume | 'Mon rang' | 'Échelle' | 'Métiers' | 'Outils' | 'Bêtes' | 'Familles' | 'Impôts' | 'Prêts' | 'Estime et réputation' | 'Ma famille' | 'Chronique' | 'Chasse';

export interface FicheEcran {
  /** Absent : pas encore dans le jeu. Montré en gris, sans réponse au doigt. */
  ecran?: EcranRoyaume;
  nom: string;
  /** Ce qui viendra se ranger au bas de cet écran, en gris. */
  bientot?: readonly string[];
}
export interface FicheRubrique {
  nom: string;
  icone: NomIcone | NomIconeRoyaume;
  ecrans: readonly FicheEcran[];
}
const seul = (ecran: OngletRoyaume, icone: NomIcone): FicheRubrique => ({ nom: ecran, icone, ecrans: [{ ecran, nom: ecran }] });
const AVANT: readonly FicheRubrique[] = [seul('Aujourd’hui', 'soleil'), seul('Réserves', 'reserve'), seul('Gens', 'moi'), seul('Logements', 'maison'), seul('Commerce', 'commerce')];

const ouvert = (oui: boolean, ecran: 'Impôts' | 'Prêts' | 'Estime et réputation'): FicheEcran => (oui ? { ecran, nom: ecran } : { nom: ecran });
/** Toujours cinq rubriques. `metiers`, `familles`, `mienne` (Ma famille et la chronique), `chasse` : ces listes sont branchées. */
export const rubriquesRoyaume = (niveaux: boolean, metiers: boolean, familles = false, mienne = false, chasse = false): readonly FicheRubrique[] => (!niveaux ? AVANT : [
  { nom: 'Aujourd’hui', icone: 'soleil', ecrans: [{ ecran: 'Aujourd’hui', nom: 'Aujourd’hui', bientot: ['Justice'] }] },
  { nom: 'Mon rang', icone: 'royaume', ecrans: [{ ecran: 'Mon rang', nom: 'Rang', bientot: ['Vassaux'] }, { ecran: 'Échelle', nom: 'Échelle' }, ouvert(familles, 'Estime et réputation'), mienne ? { ecran: 'Chronique', nom: 'Chronique' } : { nom: 'Chronique' }] },
  { nom: 'Gens', icone: 'gens', ecrans: [{ ecran: 'Gens', nom: 'Ouvriers' }, ...(metiers ? [{ ecran: 'Métiers', nom: 'Métiers' } as const] : []), familles ? { ecran: 'Familles', nom: 'Familles' } : { nom: 'Familles' }, mienne ? { ecran: 'Ma famille', nom: 'Ma famille' } : { nom: 'Ma famille' }] },
  { nom: 'Biens', icone: 'coffre', ecrans: [{ ecran: 'Réserves', nom: 'Réserves' }, { ecran: 'Outils', nom: 'Outils' }, { ecran: 'Bêtes', nom: 'Bêtes' }, ...(chasse ? [{ ecran: 'Chasse', nom: 'Chasse' } as const] : []), { ecran: 'Logements', nom: 'Maisons', ...(!familles && { bientot: ['Lieux communs'] }) }] },
  { nom: 'Argent', icone: 'commerce', ecrans: [{ ecran: 'Commerce', nom: 'Commerce', bientot: ['Marché'] }, ouvert(familles, 'Impôts'), ouvert(familles, 'Prêts')] },
]);
