/** Ce que `src/simulation/index.ts` montre du rôle des meubles. Des noms qui se reconnaissent : `index.ts` les reprend tous. */
import type { EtatJeu } from '../../jeu/contrat';
import { lire } from '../lecture';
import { sure } from '../lectures';
import * as lieux from '../lieux';
import * as habits from '../habits';
import * as roles from '../roles';
import * as tenue from '../tenue';
import { HABITS, type IdHabit } from '../donnees/habits';

export { activerRoles, estVitree } from '../roles';
export type { EtatRoles } from '../roles-etat';
export { type VueHabits, enlever, mettreSurLui } from '../habits';
export { COIFFES, HABITS, type IdCoiffe, type IdHabit, type IdPorte, MANTEAU, PLACES, PORTABLES, type Place } from '../donnees/habits';
export { type ObjetPorte, type VueAccueil, type VuePlaces, type VuePlace, activerTenue } from '../tenue';
/** Où l'on est bien reçu dans cet habit (sans habit : la tenue de tous les jours) ; null : personne n'y regarde encore. */
export const direTenue = sure('direTenue', () => (etat: EtatJeu, habit?: IdHabit): string | null => (etat.simulation?.roles?.tenue ? tenue.direOu({ sim: etat.simulation }, habit ? HABITS[habit].cran : 1) : null), (): null => null);
/** L'habit de quelqu'un, et ceux que l'on peut lui donner ; null : rien à en dire. */
export const lireHabits = sure('lireHabits', () => (etat: EtatJeu, id: string): habits.VueHabits | null => { const m = etat.simulation?.roles ? lire(etat) : null; return m && habits.vueHabits(m, id); }, (): null => null);
/** Les six places de quelqu'un de chez toi : ce qu'il porte, ce qui irait là, et ce que cela change. Null : ce n'est pas l'un des tiens. */
export const lirePlaces = sure('lirePlaces', () => (etat: EtatJeu, id: string): tenue.VuePlaces | null => { const m = etat.simulation?.roles ? lire(etat) : null; return m && tenue.vuePlaces(m, id); }, (): null => null);
/** Pièces à l'abri d'un prêteur dans les cachettes et les coffres-forts, et ce que l'on a en tout ; null : ces règles n'existent pas dans ce pays. */
export const lireTresor = sure('lireTresor', () => (etat: EtatJeu): { abri: number; pieces: number } | null => { const m = etat.simulation?.roles ? lire(etat) : null; return m && { abri: roles.piecesALAbri(m), pieces: Math.floor(m.sim.pieces) }; }, (): null => null);
/** Ce que le sel change à ce saloir ou à ce tonneau, en une phrase ; null : ce n'en est pas un. */
export const lireSel = sure('lireSel', () => (etat: EtatJeu, objetId: string): string | null => { const m = etat.simulation?.roles ? lire(etat) : null; return m && roles.direSel(m, objetId); }, (): null => null);
/** Les fenêtres de cette maison, et combien ont vraiment leurs vitres ; null : aucune fenêtre, ou ces règles n'existent pas dans ce pays. */
export const lireVitres = sure('lireVitres', () => roles.lireVitres, (): null => null);
/** Les croûtes de sel du bord de mer, pour le dessin. */
export const croutesDeSel = sure('croutesDeSel', () => lieux.croutesDeSel, (): never[] => []);
