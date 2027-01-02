/** Ce que `src/simulation/index.ts` montre du vin. Des noms qui se reconnaissent : `index.ts` les reprend tous. */
import type { EtatJeu } from '../../jeu/contrat';
import { lire } from '../lecture';
import { convivesDeLaFete } from '../richesse';
import { sure } from '../lectures';
import { type ResultatTache, commander } from '../taches';
import * as treilles from '../treilles';
import * as vin from '../vin';

export type { ChoixVin, OffreVin, VueVin } from '../vin';
/** Ce que l'on peut servir à la fête d'un niveau, et ce que cela coûte ; null : il n'y a jamais eu de vin ici. */
export const lireVinDeFete = sure('lireVinDeFete', () => (etat: EtatJeu): vin.OffreVin[] | null => { const m = etat.simulation?.vin ? lire(etat) : null; return m && vin.offresDeVin(m, convivesDeLaFete(m)); }, (): null => null);
export type { EtatVin, Millesime } from '../vin-etat';
export type { EtatTreilles } from '../treilles-etat';
/** Le vin du joueur, année par année ; null : il n'y en a jamais eu dans ce pays. */
export const lireVin = sure('lireVin', () => (etat: EtatJeu): vin.VueVin | null => { const m = etat.simulation?.vin ? lire(etat) : null; return m && vin.vueVin(m); }, (): null => null);
/** Ce que gagne le vin d'un tonneau touché, en une phrase ; null : rien à en dire. */
export const direLeVin = sure('direLeVin', () => (etat: EtatJeu, objetId: string): string | null => { const m = etat.simulation?.vin ? lire(etat) : null; return m && vin.direVin(m, objetId); }, (): null => null);
export type { VueRang } from '../treilles';
/** À l'ouverture d'un pays : ses rangs de vigne déjà debout sont de vieux rangs. L'état lui-même s'il n'y a rien à écrire. */
export const recenserVignes = (etat: EtatJeu): ResultatTache => (!etat.simulation || etat.simulation.seulement || etat.simulation.ouvrages || etat.simulation.treilles?.ceps || !etat.traces.some((t) => t.type === treilles.RANG) ? { ok: true, etat } : commander(etat, (m) => treilles.recenserLesRangs(m)));
/** Ce qui est planté d'un rang et ce qui ne l'est pas encore, pour le dessin ; null : tout l'est. */
export const lireRangEnChantier = sure('lireRangEnChantier', () => (etat: EtatJeu, traceId: string): ReturnType<typeof treilles.rangEnChantier> => { const m = etat.simulation && !etat.simulation.seulement ? lire(etat) : null; return m && treilles.rangEnChantier(m, traceId); }, (): null => null);
/** Combien de mètres de vigne sont tracés et pas encore en terre : ce que « Bâtir » fera planter. */
export const metresAPlanter = sure('metresAPlanter', () => (etat: EtatJeu): number => treilles.metresAPlanter(etat), (): number => 0);
/** Un rang de vigne : ce qu'il donnera, ce qu'il demande ; null : ce n'en est pas un. Le travail s'ordonne par `{ genre: 'cueillir', exterieurId: <le tracé> }`. */
export const lireRang = sure('lireRang', () => (etat: EtatJeu, traceId: string): treilles.VueRang | null => { const m = etat.simulation && !etat.simulation.seulement ? lire(etat) : null; return m && treilles.vueRang(m, traceId); }, (): null => null);
/** Tous les mètres de vigne tracés, en terre ou pas encore. */
export const metresDeVigne = sure('metresDeVigne', () => (etat: EtatJeu): number => treilles.metresDeVigne(etat), (): number => 0);
/** Ce qu'il en faut pour presser chaque année, selon qu'un vigneron est de ses gens ou non. */
export const metresPourPresser = sure('metresPourPresser', () => (etat: EtatJeu): number => treilles.metresPourPresser(etat), (): number => 0);
export { CONSEIL_VIGNE, VIGNE } from '../donnees/vigne';
