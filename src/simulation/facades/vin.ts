/** Ce que `src/simulation/index.ts` montre du vin. Des noms qui se reconnaissent : `index.ts` les reprend tous. */
import type { EtatJeu } from '../../jeu/contrat';
import { lire } from '../lecture';
import { sure } from '../lectures';
import * as treilles from '../treilles';
import * as vin from '../vin';

export type { VueVin } from '../vin';
export type { EtatVin, Millesime } from '../vin-etat';
/** Le vin du joueur, année par année ; null : il n'y en a jamais eu dans ce pays. */
export const lireVin = sure('lireVin', () => (etat: EtatJeu): vin.VueVin | null => { const m = etat.simulation?.vin ? lire(etat) : null; return m && vin.vueVin(m); }, (): null => null);
/** Ce que gagne le vin d'un tonneau touché, en une phrase ; null : rien à en dire. */
export const direLeVin = sure('direLeVin', () => (etat: EtatJeu, objetId: string): string | null => { const m = etat.simulation?.vin ? lire(etat) : null; return m && vin.direVin(m, objetId); }, (): null => null);
export type { VueRang } from '../treilles';
/** Un rang de vigne du jardin : ce qu'il donnera, ce qu'il demande ; null : ce n'en est pas un. Le travail s'ordonne par `{ genre: 'cueillir', exterieurId: <le tracé> }`. */
export const lireRang = sure('lireRang', () => (etat: EtatJeu, traceId: string): treilles.VueRang | null => { const m = etat.simulation && !etat.simulation.seulement ? lire(etat) : null; return m && treilles.vueRang(m, traceId); }, (): null => null);
