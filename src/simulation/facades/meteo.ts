/** Ce que `src/simulation/index.ts` montre de la météo. Des noms qui se reconnaissent : `index.ts` les reprend tous. */
import type { EtatJeu } from '../../jeu/contrat';
import { lire } from '../lecture';
import { sure } from '../lectures';
import { parEtat } from '../monde';
import * as meteo from '../meteo';

export { type CielVu, type VueJour, type VueMeteo, activerMeteo, couvrirChamp } from '../meteo';
export type { EtatMeteo } from '../meteo-etat';
export type { Temps } from '../donnees/meteo';
const vue = parEtat((etat: EtatJeu): meteo.VueMeteo | null => { const m = etat.simulation?.meteo ? lire(etat) : null; return m && meteo.vueMeteo(m); });
/** Aujourd'hui et demain, en mots ; null : pas de météo dans ce pays. */
export const lireMeteo = sure('lireMeteo', () => vue, (): null => null);
/** Ce qui tombe en ce moment, pour le dessin : quelques fois par seconde. */
export const cielVu = sure('cielVu', () => meteo.cielVu, (): meteo.CielVu => ({ temps: 'beau', force: 0, vers: 0 }));
/** Une gelée menace ce champ : quand, ce qu'il faut de paille, et où l'on en est ; null : rien à craindre. */
export const gelDuChamp = sure('gelDuChamp', () => (etat: EtatJeu, parcelleId: string) => { const m = etat.simulation?.meteo ? lire(etat) : null; return m && meteo.gelDuChamp(m, parcelleId); }, (): null => null);
