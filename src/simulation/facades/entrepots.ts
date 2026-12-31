/** Ce que `src/simulation/index.ts` montre des entrepôts et des transporteurs. Des noms qui se reconnaissent : `index.ts` les reprend tous. Les lectures : `lireEntrepots`, `lireEntrepot`. */
export { type FicheEntrepot, type LigneEntrepot, type VueEntrepot, garderAujourdhui, lieuDuStockId, limiterEntrepot, prioriteEntrepot, reglerEntrepot } from '../entrepots';
export { reglerFabrication, veutFabriquer } from '../production';
export type { Entrepot, LieuEntrepot, RegleEntrepot } from '../entrepots-etat';
export type { Case } from '../cases';
export { type VueAmelioration, type VueCases, ameliorerDepot, annulerAmelioration, reglerCase } from '../depots';
export { lireAmelioration, lireCases, lireCasesDuLieu, lireChoixDeCase } from '../lectures';
export { ENTREPOTS } from '../donnees/entrepots';
export { direLesListes, sesTravaux } from '../lectures';
export type { Couleur, Pastille } from '../sommaire';
export { collecteSeul, reglerCollecte } from '../collecte';
export { type CasePeinte, casesPeintes, dansLaZone, nombreDeCases, zonePeinte } from '../zone-peinte';
export { travauxAConfier, travauxIci, travauxSansMetier } from '../lectures';
export type { ZoneDeTravail } from '../contrat';
export { donnerListeLaissee } from '../listes-laissees';
export type { ListeLaissee } from '../contrat';
export { type DemandeDeTerre, activerTerres, effacerTerre, lesZones, peindreTerre } from '../terres';
export type { Terre } from '../contrat';
export { type SorteZone, type Zone, zoneDe } from '../zones';
