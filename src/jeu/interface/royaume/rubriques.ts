import type { NomIcone } from '../icones';
import type { NomIconeRoyaume } from './icones';

/** Où tout se range dans la page Royaume (`docs/maquettes/D`). Aucun dessin ici : la page lit cette table, et l'essai la compare à celle d'avant. */

/** Les cinq onglets d'avant les niveaux : ce sont aussi les adresses que donne le reste du jeu (`page.ouvrir(etat, 'Réserves')`). */
export type OngletRoyaume = 'Aujourd’hui' | 'Réserves' | 'Gens' | 'Logements' | 'Commerce';
export const ONGLETS_ROYAUME: readonly OngletRoyaume[] = ['Aujourd’hui', 'Réserves', 'Gens', 'Logements', 'Commerce'];
/** Un écran de la page. Ceux d'avant gardent leur nom, quelle que soit la rubrique qui les accueille. */
export type EcranRoyaume = OngletRoyaume | 'Mon rang' | 'Échelle' | 'Métiers' | 'Équipement' | 'Bêtes' | 'Familles' | 'Impôts' | 'Prêts' | 'Estime et réputation' | 'Ma famille' | 'Chronique' | 'Chasse' | 'Lieux';

export interface FicheEcran {
  /** Absent : pas encore dans le jeu. Montré en gris, sans réponse au doigt. */
  ecran?: EcranRoyaume;
  nom: string;
  /** Son dessin dans la bulle. */
  icone: NomIcone | NomIconeRoyaume;
  /** Ce qui viendra se ranger au bas de cet écran, en gris. */
  bientot?: readonly string[];
}
export interface FicheRubrique {
  nom: string;
  icone: NomIcone | NomIconeRoyaume;
  ecrans: readonly FicheEcran[];
}
const seul = (ecran: OngletRoyaume, icone: NomIcone): FicheRubrique => ({ nom: ecran, icone, ecrans: [{ ecran, nom: ecran, icone }] });
const AVANT: readonly FicheRubrique[] = [seul('Aujourd’hui', 'soleil'), seul('Réserves', 'reserve'), seul('Gens', 'moi'), seul('Logements', 'maison'), seul('Commerce', 'commerce')];

/** Les noms que lit le joueur, quand ce n'est pas celui du code. Le seul endroit où ils s'écrivent : la bulle, le haut des pages et l'Aide les prennent ici (`cheminDe`). */
const NOMS: Partial<Record<EcranRoyaume, string>> = { 'Mon rang': 'Rang', Échelle: 'Niveaux', 'Estime et réputation': 'Réputation', Gens: 'Mes gens', Familles: 'Voisins', Logements: 'Maisons' };
export const nomDePage = (ecran: EcranRoyaume): string => NOMS[ecran] ?? ecran;
/** `la` : il est dans le jeu ; sinon, montré en gris. */
const fiche = (la: boolean, ecran: EcranRoyaume, icone: FicheEcran['icone'], plus: Partial<FicheEcran> = {}): FicheEcran => ({ ...(la && { ecran }), nom: nomDePage(ecran), icone, ...plus });
/** Toujours cinq rubriques. `metiers`, `familles`, `mienne` (Ma famille et la chronique), `chasse` : ces listes sont branchées. */
export const rubriquesRoyaume = (niveaux: boolean, metiers: boolean, familles = false, mienne = false, chasse = false): readonly FicheRubrique[] => (!niveaux ? AVANT : [
  { nom: 'Aujourd’hui', icone: 'soleil', ecrans: [fiche(true, 'Aujourd’hui', 'soleil')] },
  { nom: 'Mon rang', icone: 'royaume', ecrans: [fiche(true, 'Mon rang', 'royaume'), fiche(true, 'Échelle', 'monter'), fiche(familles, 'Estime et réputation', 'estime'), fiche(mienne, 'Chronique', 'plume'), { nom: 'Vassaux', icone: 'ecu' }] },
  { nom: 'Gens', icone: 'gens', ecrans: [fiche(true, 'Gens', 'moi'), ...(metiers ? [fiche(true, 'Métiers', 'marteau')] : []), fiche(familles, 'Familles', 'gens'), fiche(mienne, 'Ma famille', 'sante')] },
  { nom: 'Domaine', icone: 'coffre', ecrans: [fiche(true, 'Réserves', 'reserve'), fiche(true, 'Équipement', 'marteau'), fiche(true, 'Bêtes', 'poule'), ...(chasse ? [fiche(true, 'Chasse', 'arc')] : []), fiche(true, 'Logements', 'maison', !familles ? { bientot: ['Lieux communs'] } : {}), fiche(true, 'Lieux', 'lieux')] },
  { nom: 'Argent', icone: 'commerce', ecrans: [fiche(true, 'Commerce', 'commerce'), fiche(familles, 'Impôts', 'coffre'), fiche(familles, 'Prêts', 'bourse'), { nom: 'Marché', icone: 'reserve' }] },
]);
/** « Royaume, Domaine, Chasse » : le chemin d'une page, pour les phrases qui y renvoient. */
export function cheminDe(ecran: EcranRoyaume): string {
  const r = rubriquesRoyaume(true, true, true, true, true).find((x) => x.ecrans.some((e) => e.ecran === ecran))!;
  return ['Royaume', r.nom, ...(r.ecrans.length > 1 ? [nomDePage(ecran)] : [])].join(', ');
}
