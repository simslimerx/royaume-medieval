/** Ce que `src/simulation/index.ts` montre des familles. La lecture : `lireFamilles`, `trierParcelle`. */
export {
  type TriParcelle, type VueFamille, type VueFamilles, type VueMembre, activerFamilles, appelerFamille, empieteChezEux, familleDansMaison, familleEn, famillesPermises, installerFamille, logerFamille, maisonsVides, nommerFamille, prixDeMaison, rectangleEntre,
  refuserFamille, refusLogement, venteMaison,
} from '../familles';
export {
  type EffetImpots, type LigneEstime, type TriZone, type VueCommun, type VueCommuns, type VueCompte, type VueEstime, type VueImpots, type VueLaissee, creerZoneCommune, donnerVivres, essayerImpots, etatLaissee, faireGrace, laisseeEn, lireCommuns, lireEstime, lireImpots, lireLaissees,
  offrirCadeau, racheterMaison, refuserAide, renvoyerFamille, reglerImpots, reparerCommun, reparerLeurToit, retirerZoneCommune, trierZone,
} from '../village';
export {
  type LigneEtal, type OffreMeuble, type OffreVillage, type VueArgent, type VueVillageMarche, acheterAuVillage, commanderMeuble, jourDesCourses, lireAuVillage, rappelerBras, planchesDeVente, reglerEtal, repondreBras, effacerDette, repondreEmprunt,
} from '../familles-marche';
export { valeurMaison } from '../familles-maisons';
export { type CauseBonheur, type LieuCommun, anneeDe, lieuxCommunsDe } from '../familles-compte';
export type { AnneeFamille, CauseDepart, CompteFamille, EtatVillage, LivreVillage, ZonePosee } from '../familles-etat';
export type { EtatFamilles, EtapeFamille, FaconFamille, Famille, MaisonLaissee, Membre, TerreFamille } from '../familles-etat';
export { avecFamilles, estDeFamille, maisonsDesFamilles, occupants } from '../familles-union';
export { type VueCharretteFamille, ateliersDesFamilles, charrettesDesFamilles, etapeDeLeurMaison, foyersDesFamilles, portesTenues, tentesDesFamilles } from '../familles-vie';
