/** Ce que `src/simulation/index.ts` montre des niveaux et des rangs. Des noms qui se reconnaissent : `index.ts` les reprend tous. */
export {
  type Ouverture, type QuoiBaisse, type VueRichesse, NOMS_AVOIR, accepterRang, dispenserDesLivres, achetableAuNiveau, activerNiveaux, estOffert, lancerFete, niveauDesChoses, niveauObjet, niveauPour, ouvertesAuNiveau, rangDuNiveau, refuserRang, visibleAuNiveau,
} from '../richesse';
export { type Avoir, type DetailAvoir, type FamilleAvoir, avoirDe, detaillerAvoir } from '../avoir';
export { NIVEAUX_RICHESSE, RANGS } from '../donnees/richesse';
export type { FamilleObjet } from '../donnees/niveaux-objets';
export type { EtatRichesse, TerresComptees } from '../richesse-etat';
