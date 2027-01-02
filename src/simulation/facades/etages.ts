/** Ce que `src/simulation/index.ts` montre des étages de la mine. Des noms qui se reconnaissent : `index.ts` les reprend tous. */
import * as etages from '../etages';
import { sure } from '../lectures';

export { type ActionEtage, type ApercuEffondrement, type NiveauDeLieu, type SelecteurDEtage, type VueEtage, type VueEtages, type VueFilon, activerEtages, annulerEffondrement, envoyerAEtage, exploiterFilon, faireEffondrer, fleches } from '../etages';
/** L'entrée d'une mine, pour dessiner son éboulis. */
export const seuilDeMine = sure('seuilDeMine', () => etages.seuilDeMine, (_e, p) => ({ x: p.x, y: p.y, angle: 0, largeur: 1 }));
export { BRUT_SANS_MINEUR, FILONS_MINE } from '../donnees/montagne';
export { creuserPuits, trierPuits } from '../montagne';
export type { FilonOuvert, PuitsMine } from '../etages-etat';

const RIEN: etages.ApercuEffondrement = { possible: false, rendu: {}, tas: {}, restes: {}, galeries: [], puits: 0, traverse: false, dedans: [] };
/** Ce que l'on propose en touchant une galerie, à cet étage. Vide : rien, ou réglage éteint. */
export const actionsEtage = sure('actionsEtage', () => etages.actionsEtage, () => []);
/** Ce que l'on récupère et ce que l'on perd à faire tomber une mine : à montrer avant la confirmation. */
export const apercuEffondrement = sure('apercuEffondrement', () => etages.apercuEffondrement, () => RIEN);
