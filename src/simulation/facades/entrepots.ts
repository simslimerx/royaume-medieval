/** Ce que `src/simulation/index.ts` montre des entrepôts et des transporteurs. Des noms qui se reconnaissent : `index.ts` les reprend tous. Les lectures : `lireEntrepots`, `lireEntrepot`. */
export { type FicheEntrepot, type LigneEntrepot, type VueEntrepot, garderAujourdhui, lieuDuStockId, limiterEntrepot, prioriteEntrepot, reglerEntrepot } from '../entrepots';
export type { Entrepot, LieuEntrepot, RegleEntrepot } from '../entrepots-etat';
export { ENTREPOTS } from '../donnees/entrepots';
