/** API publique du modèle. Mode d'emploi : GUIDE.md. */
export type { EtatModele } from './etat'; // = EtatJeu, gardé pour compatibilité
export { contoursMonde, etatInitial, maisonDe, pieceDe, pieceDuMeuble, pieceSous, poseMonde, tailleMeuble, tousLesIds } from './etat';
export { etatDeDemonstration } from './demonstration';
export type { Faute, ResultatDetaille } from './resultat';
export type { Ouverture, OuverturePlacee, Piece, PlanMaison, SegmentMur } from './plan';
export { placerOuvertures, segmentsMur } from './plan';
export { versLocal, versMonde } from './geometrie';
export { LARGEURS } from './assemblage';
export { PORTEE_MURALE, estMeubleMural } from './muraux';
export { JEU_OBJET, empriseObjet } from './regles';
export { ANGLE_MIN, ARETE_MIN, LARGEUR_MIN, SURFACE_MIN } from './regles';

export type { Aimant, OptionsAimant, OptionsRotation } from './aimants';
export { PAS_GRILLE, PAS_ROTATION, PORTEES, aimanterAngle, aimanterArete, aimanterContours, aimanterDeplacement, aimanterExterieur, aimanterMeuble, aimanterPoint, aimanterRotation, aimanterSommet } from './aimants';

export type { OptionsEtirement, OptionsGeste } from './pieces';
export {
  JOUR_MIN, angleDeTrace, changerMur, changerPiece, changerSol, couperCoin, creerPiece, deplacerArete, deplacerPiece, deplacerSommet, detacherPiece, distanceAuMur, dupliquerPiece,
  insererSommet, rectangleTrace, supprimerPiece, supprimerSommet,
} from './pieces';
export { centreMaison, changerToit, deplacerMaison, dupliquerMaison, supprimerMaison, tournerMaison, tournerPiece } from './maisons';
export type { DemandeOuverture, EndroitMur } from './ouvertures';
export { typeDuStyle } from './styles';
export { changerOuverture, changerStyleOuverture, deplacerOuverture, murSous, poserOuverture, poserOuvertureAuPoint, supprimerOuverture } from './ouvertures';
export type { ApparenceMeuble } from './meubles';
export { TAILLE_TAPIS, changerMeuble, deplacerMeuble, dupliquerMeuble, poserMeuble, supprimerMeuble, tournerMeuble } from './meubles';
export {
  ECHELLES, changerExterieur, changerTrace, creerTraceObjet, deplacerExterieur, deplacerTrace, dupliquerExterieur, dupliquerTrace, poserExterieur,
  supprimerExterieur, supprimerTrace, tournerExterieur,
} from './exterieur';
export { lisserTrace } from './trace';
export type { TraceEcrite } from './texte';
export { changerTexte, longueurTexte, nettoyerTexte, porteUnTexte, texteDe } from './texte';

export type { OptionsRecherche, Poignee } from './cibles';
export { TOLERANCE_MUR_MAX, centreCible, contourCible, contourMaison, memeCible, contourNature, mesuresPiece, natureSous, poignees, quoiSous } from './cibles';

export type { Case } from './masque';
export { boiteMasque, contientCase, contientPlage, nombreCases } from './masque';
export {
  LIEU_PROTEGE, PHRASES_SAUVAGES, animauxDuBloc, brancherCarte, carteBranchee, carteDe, constructible, eauEn, estAMoi, estBuisson, estDecouvert, estEau, genererCarte, lieuxDe, lieuxDecouverts, modeDe, sauvageDe,
  sauvagesDuBloc,
} from './monde';
export type { Devis, DevisDebroussaillage } from './territoire';
export { agrandirTerrain, blocsVisibles, boiteTerrain, casesDuPinceau, debroussailler, deplacerSauvage, devisDebroussaillage, devisTerrain, enleverSauvage, nouvellePartieCarte, rendreTerrain, surfaceTerrain } from './territoire';
export { prixCase, prixZone } from './prix-terrain';
export { PONT_MAX, estRoute } from './ponts';

export type { Historique } from './historique';
export { annuler, annulerGeste, creerHistorique, debutGeste, finGeste, peutAnnuler, peutRefaire, pousser, refaire } from './historique';
export { ALLURES, avancer, climatDe, facteurVitesse, jourDe, reglerHeure, reglerJour, reglerVitesse } from './horloge';

export type { PlanTout } from '../donnees/plans';
export { PLANS } from '../donnees/plans';
export type { PlanPersonnel, ResultatPlans } from './plans';
export { contoursPlan, deserialiserPlans, enregistrerPlan, planToutFait, poserPlan, serialiserPlans, supprimerPlan } from './plans';

export type { Lecture, Migrations } from './sauvegarde';
export { MIGRATIONS, deserialiser, serialiser } from './sauvegarde';
export type { AjoutPays, CollectionPays, FichePays, OuverturePays } from './pays';
export { PAYS_MAX, creerCollectionPays, nomDePays } from './pays';
export type { Magasin, Support } from './stockage';
export { SECOURS_MAX, creerMagasin, magasinCarte, magasinPartie, magasinPlans, supportIndexedDB, supportLocal, supportMemoire, supportsDisponibles } from './stockage';
