/** API publique du modèle. Mode d'emploi : GUIDE.md. */
export type { EtatModele } from './etat'; // = EtatJeu, gardé pour compatibilité
export { batiDe, batis, contoursMonde, etatInitial, maisonDe, pieceDe, pieceDuMeuble, pieceSous, poseMonde, tailleMeuble, tousLesIds } from './etat';
export { etatDeDemonstration } from './demonstration';
export type { Faute, ResultatDetaille } from './resultat';
export type { Coin, GenreMur, Habitude, HabitudeVolets, Mur, Ouverture, OuverturePlacee, Piece, PlanMaison, PlanMurs, Salle, SalleOuverte, SegmentMur } from './plan';
export { SANS_SOL, estEnMurs, placerOuvertures, segmentsMur } from './plan';
export { estHalle, facade } from './halles';
export { versLocal, versMonde } from './geometrie';
export { LARGEURS } from './assemblage';
export { PORTEE_MURALE, estMeubleMural } from './muraux';
export { JEU_OBJET, empriseObjet } from './regles';
export { ANGLE_MIN, ARETE_MIN, LARGEUR_MIN, SURFACE_MIN } from './regles';

export type { Aimant, OptionsAimant, OptionsRotation, SensAimant } from './aimants';
export { PAS_GRILLE, PAS_ROTATION, PORTEES, aimanterAngle, aimanterArete, aimanterContours, aimanterDeplacement, aimanterExterieur, aimanterMeuble, aimanterPoint, aimanterRotation, aimanterSommet } from './aimants';

export type { OptionsEtirement, OptionsGeste } from './pieces';
export {
  changerMur, changerOuverture, changerPiece, changerSol, changerStyleOuverture, couperCoin, creerPiece, deplacerArete, deplacerMaison, deplacerOuverture, deplacerPiece, deplacerSommet, detacherPiece,
  dupliquerMaison, dupliquerPiece, insererSommet, poserPlan, poserOuverture, poserOuvertureAuPoint, supprimerOuverture, supprimerPiece, supprimerSommet, tournerMaison, tournerPiece,
} from './anciennes';
export { JOUR_MIN, angleDeTrace, distanceAuMur, rectangleTrace } from './pieces';
export { centreBati as centreMaison } from './retouches';
export { changerToit, supprimerMaison } from './maisons';
export { changerGenreMur, changerMateriauMur, deplacerCoin, deplacerPan, distanceMur, normaleMur } from './retouches';
export type { OptionsMur, ResultatMur } from './murs';
export type { CibleBord, OptionsToucheMur, ToucheMur } from './toucher-murs';
export { PORTEES_MUR, contourMur, memeTouche, mursSous, poigneesMurs } from './toucher-murs';
export type { OptionsTrait, TraitAimante } from './aimants-traits';
export { NOMS_AIMANT, aimanterCoin, aimanterPan, aimanterTrait } from './aimants-traits';
export type { Chaine, OutilChaine, ResultatChaine } from './chaine';
export { avancerChaine, nouvelleChaine, reculerChaine, viserChaine } from './chaine';
export { RAISONS_MUR, couperMur, fermerMurs, murExiste, poserMur, supprimerMur } from './murs';
export type { EndroitMur } from './ouvertures';
export type { DemandeOuverture } from './anciennes';
export type { DemandeOuvertureMur } from './ouvertures-murs';
export { RAISONS_OUVERTURE, bordsOuverture, bornesLargeur, glisserOuverture, piecesSansEntree, reglerLargeur } from './ouvertures-murs';
export type { PieceSansEntree } from './entrees';
export { estPortillon, typeDuStyle } from './styles';
export { murSous } from './ouvertures';
export type { BattantLu, EtatsOuvertures, Moment, OuvertSurDehors, Passant } from './portes';
export {
  HABITUDES, HABITUDES_VOLETS, HABITUDE_DEFAUT, HABITUDE_VOLETS_DEFAUT, PROPRIETAIRE_JOUEUR, REGLES_PORTES, aDesVolets, barreeSelon, barrerPorte, basculerBattant, battantDe, battantSous, battantsDe, debarrerPorte,
  estHabitant, etatsOuvertures, faitNuit, fermerBattant, habitudeDe, habitudeVoletsDe, heureCoucher, lieuSous, maisonOccupee, ouvertSurDehors, ouvrirBattant, ouvrirPour, peutPasser, proprietaireDe, refermerApres,
  reglerHabitude, reglerHabitudeVolets, voletsFermesSelon,
} from './portes';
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
export type { DevisSol } from './dallage';
export { PINCEAUX_SOL, RAISONS_SOL, boiteDallage, casesPinceauSol, casesZone, coutSol, devisDallages, devisSol, gommerSol, peindreSol, remplirSol, solPeintEn } from './dallage';
export { PONT_MAX, estRoute } from './ponts';

export type { Historique } from './historique';
export { annuler, annulerGeste, creerHistorique, debutGeste, finGeste, passerLeTemps, peutAnnuler, peutRefaire, pousser, refaire } from './historique';
export { ALLURES, auMatin, avancer, climatDe, facteurVitesse, jourDe, reglerHeure, reglerJour, reglerVitesse } from './horloge';

export type { PlanTout } from '../donnees/plans';
export { PLANS } from '../donnees/plans';
export type { PlanPersonnel, ResultatPlans } from './plans';
export { contoursPlan, deserialiserPlans, enregistrerPlan, planToutFait, serialiserPlans, supprimerPlan } from './plans';

export type { Lecture, Migrations } from './sauvegarde';
export { MIGRATIONS, deserialiser, mettreEnMurs, serialiser } from './sauvegarde';
export type { AjoutPays, CollectionPays, FichePays, OuverturePays, PaysRetires } from './pays';
export { PAYS_MAX, creerCollectionPays, nomDePays } from './pays';
export type { Magasin, Support } from './stockage';
export { SECOURS_MAX, creerMagasin, magasinCarte, magasinPartie, magasinPlans, supportIndexedDB, supportLocal, supportMemoire, supportsDisponibles } from './stockage';
