/** Ce que `src/simulation/index.ts` montre des familles. La lecture : `lireFamilles`, `trierParcelle`. */
export {
  type TriParcelle, type VueFamille, type VueFamilles, type VueMembre, activerFamilles, appelerFamille, empieteChezEux, familleDansMaison, familleEn, famillesPermises, installerFamille, logerFamille, maisonsVides, nommerFamille, prixDeMaison, rectangleEntre,
  refuserFamille, refusLogement,
} from '../familles';
export type { EtatFamilles, EtapeFamille, FaconFamille, Famille, MaisonLaissee, Membre, TerreFamille } from '../familles-etat';
export { avecFamilles, estDeFamille, maisonsDesFamilles } from '../familles-union';
export { type VueCharretteFamille, charrettesDesFamilles, etapeDeLeurMaison, foyersDesFamilles, portesTenues, tentesDesFamilles } from '../familles-vie';
