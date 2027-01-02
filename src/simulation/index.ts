/**
 * LA SIMULATION (étape 3) : des gens qui marchent, travaillent, mangent et dorment. Fonctions pures, sans écran.
 *
 *   placerJoueur, allerA            le premier morceau du chapitre 3 : le personnage du joueur, qui ne fait que marcher
 *   commencerRecolte, actionsSur    le deuxième : récolter et ranger
 *   commencer(etat)                 une fois, sur une partie « carte » neuve ou d'avant l'étape 3 : le joueur et son baluchon
 *   avancerPartie(etat, secondes)   à chaque image, à la place de `avancer` du modèle ; puis `passerLeTemps(historique, etat)`
 *   gens, tachesMarquees, champs, marquesAuSol, stocks   ce que le moteur dessine
 *   inventaire, pieces, joursDeNourriture, alertes       ce que l'interface affiche
 *   ordonner, donnerConsignes, annulerOrdres             ordres directs et permanents, à son personnage et aux gens à sa solde
 *   designer, designerZone, creerChamp, prioriser…       ce que le joueur désigne : un `Resultat`, comme dans le modèle
 *
 * Mode d'emploi et règles : GUIDE.md. Réglages : `donnees/`. Un pas vaut une minute de jeu ; l'ordre des gens et des listes décide seul des égalités, il n'y a aucun hasard.
 */
export type * from './contrat';
export { avancer, avancerPartie } from './temps';
export type { Designation } from './designation';
export type { Demande, ResultatTache } from './taches';
export { ID_JOUEUR } from './donnees/depart';
export { separerChamps } from './lots';
export { ameliorer, annulerOrdres, annulerTache, changerCulture, commencer, commencerRecolte, creerChamp, depenser, designer, designerZone, donnerConsignes, ordonner, rentrerParLeGue, prioriser, reglerAutonomie, reglerImportance, reglerRangementAuto, reglerTravailAuto, supprimerChamp } from './taches';
export type { ARamasser, ActionRecolte, CibleRecolte, CibleSol } from './actions';
export { soucheSous } from './actions';
export type { Abattage, Champ, EtapeDeMaison, Gens, VueChantier, Marquee, OuvrageDuJoueur, Pose, VueStock } from './lecture';
export { aDuFeu, avisAffiches, besoinsActifs, pieces, recolteActive, stockDeLObjet } from './lecture';
export { type Pillage, type TriChamp, trierChamp } from './champs';
export { type DevisChantier, type Faisable, type LigneDevis, type MaisonConseillee, type Ouvrage, maisonConseillee, peutDeplacerMaison } from './chantiers';
export { apercuPourDessin, pourDessin } from './agrandir';
export { aSesOuvertures, estCouverte, estDebout, estFait, faitDe } from './bati';
export { finitionDe } from './chantiers';
export { ABRIS, ETAPES_CHANTIER } from './donnees/chantiers';
export type { DevisAchat, LettreLue } from './visites';
export { acheterTerrain, devisAchat, lireLettre } from './visites';
export type { PisteDessin, SentierDessin } from './pistes';
export type { Alerte, Court, NiveauAlerte } from './alertes';
export type { ResultatAller } from './promenade';
export { RAISONS_PROMENADE, allerA, arreterJoueur, avisJoueur, destination, finirLaHalte, prolongerLaHalte, quitterLEtal, sArreterALEtal, placerJoueur, preparerMarche } from './promenade';
export { type VueVoyage, voyageDuJoueur } from './voyage';
export type { Porte, ReglesPortes } from './portes';
export { brancherPortes } from './portes';
export { activerOuvrages, activerVisiteurs, visiteursActifs } from './taches';
export { type ActionRoche, type Filon, type TriRoche, type VueRoche, activerMontagne, annulerCreusement, casesGalerie, creuser, meublerDemeure, reglerTaille, trierRoche } from './montagne';
export { type OffreLegende, type VueLegendes, activerLegendes, annulerCommandeLegende, batirFourLegende, commanderLegende } from './legendes';
export { type MeubleAVendre, type MeubleEnReserve, aPlacer, conclureMarche, acheterMeuble, activerMobilier, niveauDuMarchand, peutRanger, rangerMeuble, ressortirMeuble, richesseDe, vendreMeuble } from './mobilier';
export { type OuvrageAuMetre, devisAuMetre } from './chantiers';
export { type Troncon } from './ouvrages';
export { accepte, capaciteDe, reserveConseillee } from './stocks';
export type { Attrait } from './embauche';
export { comptesDeLits, couchages } from './embauche';
export { aQuiEstLeLit, donnerLeLit, litADonner, sonLit } from './lits';
export { type DemandeAvis, attrait, ceQuOnDoit, chercherMetier, engager, nommerIntendant, payer, preparerAvis, reglerSalaire, renvoyer, retirerAvis, zoneAuDoigt } from './gestion';
export { type OffreMarchand, type VueMarchand, compter, direDette, echanger, peutPayer, ilAchete, prixAchat, prixVente, prochainPassage, recette } from './commerce';
export { MARCHAND } from './donnees/commerce';
export { BOUQUETS, CATEGORIES_TRAVAUX, SE_PEINT, TRAVAUX_A_CONFIER, ZONE_VOULUE } from './donnees/embauche';
export { BABILLARD, HALTE_ORDRE } from './donnees/vocations';
export { type VueAvis } from './lecture';
export { type Endroit, commeSauvage, piedDe, trouverOu } from './lieux';
export type { Feu } from './gens';
export type { Signe } from './dessin';
export { CHARGES_PAR_TAS, CULTURES, EPOUVANTAIL, GLANAGE, TRAVAUX } from './donnees/travaux';
// Les lectures de l'écran : gardées, elles ne lèvent jamais d'exception (`lectures.ts`).
export { aideAuChamp, pourquoiAttend, alternatives, caravane, devisOuvrage, devisTrace, aFaireDans, aRamasserAuPied, arbresLaisses, actionsRoche, actionsSur, alertes, avantHiver, babillard, bientotDemolis, casesProtegees, champs, champsSous, chantierDe, chantiers, devisChantier, disponible, etapeMaison, faisable, fauchee, feuilles, feux, filons, gens, inventaire, joursDeNourriture, lecturesSeveres, legendes, offresFinition, lettres, lireCommerce, manqueEnTout, marquesAuSol, nourritureApres, ouvrageDuJoueur, ouvragesDe, pillages, prixDuMeuble, quantiteDe, reserveDeMeubles, roche, solsDehors, stocks, tachesMarquees, traces, troncons, vivres } from './lectures';
export type { AvantHiver } from './avant-hiver';
export { type DemandeBete, type OffreBete, type VueAttelage, type VueBete, type VueBrouette, type VueCharrette, confieDe, confier, detenteur, reprendre, acheterBete, acheterCharrette, acheterCheval, activerAttelage, fabriquerEquipement, placerPiquet, reglerAttelage } from './attelage';
export { attelage, demandesBete } from './lectures';
export type { Provisions } from './provisions';
export type { VueCaravane } from './caravane';
export { demande as demandeDeCaravane, recevoirCaravane } from './caravane';
export type { DevisOuvrage, DevisTrace } from './chantiers';
export { type Alternative, choisirAlternative, solConseille } from './alternatives';
export { appuisDuChantier } from './postes';
export { tarifSciage } from './chantiers';
export { type OrdreDeScier, lireSciage } from './travaux';
export { depotsDuChantier } from './tas';
export { DON_MAX, donnerCeQuiManque, donnerRessource, reglerTriche, toutRemplir } from './triche';
export { ALLURES_TRICHE, type EtatTriche, direTriche } from './triche-etat';
export { estUneBache, retirerLeSac } from './taches';
export { type ActionOuvrage, actionDe, avecUn, direOuvrage, faitOuvrage, verbeOuvrage } from './libelles';
export { type Geste, GESTES_REPLI, ROLES_CHANTIER, type RoleChantier } from './donnees/postes';
// Cultures, cuisine et eau : éteintes tant qu'on n'appelle pas `activerCultures`.
export { type Conseil, type PerteChange, type VueCulture, activerCultures, culturesActives, declarerCommun, estCommun } from './cultures';
export { type VueCuisine, type VueRecette, type VueRepas, imposerPlat, nommerCuisinier } from './cuisine';
export type { Secheresse } from './eau';
export { CULTURES_PLUS_TARD, type Difficulte, ORDRE_CULTURES, TOUTES_CULTURES } from './donnees/cultures';
export { type IdRecette, PALIERS, type Palier, RECETTES_CUISINE } from './donnees/cuisine';
export type { DenreeRangee, LieuReserves, LigneRangement, SePerd, VueFournee, VueReserve } from './rangement';
export { type LieuGarde, MEUBLES_A_AJOUTER } from './donnees/rangement';
export { cultureConseillee, cuisineDuJour, cultures, derniereCulture, fournee, lireConserves, perteSiChange, ouEstRangee, recettes, repasDe, reserveDe, reserves, secheresse, seGate, tableRangement } from './lectures';
// Pêche, collets et usure douce (`nature.ts`), éteints par défaut.
export { activerPeche, type Berge } from './peche';
export { type AReparer, type PalierToit, type VueFeuDeToit, type VueTempete, type VueToit, activerUsure } from './usure';
export { type VueCollet, type VuePeche } from './nature';
export { aReparer, collets, degats, etatCloture, etatToit, feuDeToit, lapinsPris, lignesTendues, peche, tempete } from './lectures';
// Creuser et remblayer la terre, éteint par défaut.
export { activerTerrassement, annulerTerrassement, effacerTerrassement, ponterCanal, terrasser, terrassementActif, type DevisTerrassement, type VueTerrassement } from './terrassement';
export type { EauProche, EauxCreusees } from './terre';
export type { CaseCanal, CaseTerre, GenreTerre, ProjetTerre, Terrassement } from './terrassement-etat';
export { TERRASSEMENT } from './donnees/terrassement';
export { creuseSous, deblais, devisTerrassement, eauLaPlusProche, eauxCreusees, estEau, peuplement, roulable, terrassements, terreEn } from './lectures';
// De vrais outils (`outils.ts`), éteints par défaut.
export { type VueSesOutils, type FamilleOutil, type OffreOutil, type VueOutil, type VueOutils, type VueTaille, activerOutils, annulerCommandeOutil, commanderOutil, donnerOutil, qualitePermise, recollerOutils, reglerQualite, reparerOutil, taillerOutilDeBois } from './outils';
export { type OffreLecon, prendreLecon } from './lecons';
export { LECON } from './donnees/lecons';
export { FACONS as FACONS_OUTILS, IDS_OUTILS, type IdOutil, type IdQualite, NOM_QUALITE, OBJETS_A_PART, OUTILS_VRAIS, OUTIL_DU_GESTE, QUALITES as QUALITES_OUTILS } from './donnees/outils';
export { lecons, outilTenu, outils, sesOutils, tailleOutil, trousse } from './lectures';
// Premier lot du chapitre 4, éteint par défaut. Chaque morceau tient sa façade et y ajoute ce qu'il montre : ce fichier ne change plus.
export * from './facades/niveaux';
export * from './facades/etages';
export * from './facades/fours';
export * from './facades/conserves';
export * from './facades/soif';
export * from './facades/metiers';
export * from './facades/sentiers';
// Chapitre 5.
export * from './facades/elevage';
export * from './facades/chasse';
export * from './facades/entrepots';
export * from './facades/noms-lieux';
export { groupeDe, lireChasse, lireGibier, prisesDuGibier, scenesDeChasse } from './lectures';
export * from './facades/meteo';
export * from './facades/demeures';
export * from './facades/roles';
export * from './facades/bijoux';
export * from './facades/vin';
export * from './facades/arbres';
export { lireEntrepot, lireEntrepots, promisA } from './lectures';
export * from './facades/familles';
export * from './facades/prets';
export * from './facades/lignee';
export { lireFamilles, trierParcelle } from './lectures';
export { candidatEnclos, enclosA, lireElevage, lireRuche, regionEnclos } from './lectures';
export { direUneCuvee, lireDabord, lireEtages, lireFours, lireRichesse, lireSentiers, lireSoif } from './lectures';
export { niveauPret, recetteLiaison, sansMontee } from './etages-maisons';
export { niveauDuSol, solDuNiveau } from './niveaux-grille';
export { niveauxDuPays, peutYMonter, plancherSous, volees } from './niveaux-marche';
export type { Volee } from './niveaux-marche';
