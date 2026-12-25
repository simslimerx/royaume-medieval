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
export { ameliorer, annulerOrdres, annulerTache, changerCulture, commencer, commencerRecolte, creerChamp, depenser, designer, designerZone, donnerConsignes, ordonner, prioriser, reglerAutonomie, reglerImportance, supprimerChamp } from './taches';
export type { ARamasser, ActionRecolte, CibleRecolte, CibleSol } from './actions';
export { soucheSous } from './actions';
export type { Abattage, Champ, EtapeDeMaison, Gens, VueChantier, Marquee, OuvrageDuJoueur, Pose, VueStock } from './lecture';
export { aDuFeu, avisAffiches, besoinsActifs, pieces, recolteActive, stockDeLObjet } from './lecture';
export { type Pillage, type TriChamp, trierChamp } from './champs';
export { type DevisChantier, type Faisable, type LigneDevis, type MaisonConseillee, type Ouvrage, maisonConseillee, peutDeplacerMaison } from './chantiers';
export { estCouverte, estDebout, estFait, faitDe } from './bati';
export { finitionDe } from './chantiers';
export { ABRIS, ETAPES_CHANTIER } from './donnees/chantiers';
export type { DevisAchat, LettreLue } from './visites';
export { acheterTerrain, devisAchat, lireLettre } from './visites';
export type { PisteDessin, SentierDessin } from './pistes';
export type { Alerte, NiveauAlerte } from './alertes';
export type { ResultatAller } from './promenade';
export { RAISONS_PROMENADE, allerA, arreterJoueur, avisJoueur, destination, placerJoueur, preparerMarche } from './promenade';
export type { Porte, ReglesPortes } from './portes';
export { brancherPortes } from './portes';
export { activerOuvrages, activerVisiteurs, visiteursActifs } from './taches';
export { type ActionRoche, type Filon, type TriRoche, type VueRoche, activerMontagne, annulerCreusement, casesGalerie, creuser, meublerDemeure, reglerTaille, trierRoche } from './montagne';
export { TRAVAUX_ROCHE } from './donnees/embauche';
export { type MeubleEnReserve, acheterMeuble, activerMobilier, niveauDuMarchand, peutRanger, rangerMeuble, ressortirMeuble, richesseDe, vendreMeuble } from './mobilier';
export { type OuvrageAuMetre, devisAuMetre } from './chantiers';
export { type Troncon } from './ouvrages';
export { accepte, capaciteDe, reserveConseillee } from './stocks';
export type { Attrait } from './embauche';
export { couchages } from './embauche';
export { type DemandeAvis, attrait, ceQuOnDoit, engager, nommerIntendant, payer, preparerAvis, reglerSalaire, renvoyer, retirerAvis, zoneAuDoigt } from './gestion';
export { type OffreMarchand, type VueMarchand, compter, echanger, ilAchete, prixAchat, prixVente, prochainPassage, recette } from './commerce';
export { MARCHAND } from './donnees/commerce';
export { BOUQUETS, TRAVAUX_A_CONFIER } from './donnees/embauche';
export { BABILLARD } from './donnees/vocations';
export { type VueAvis } from './lecture';
export { type Endroit, trouverOu } from './lieux';
export type { Feu } from './gens';
export type { Signe } from './dessin';
export { CHARGES_PAR_TAS, CULTURES, EPOUVANTAIL, GLANAGE, TRAVAUX } from './donnees/travaux';
// Les lectures de l'écran : gardées, elles ne lèvent jamais d'exception (`lectures.ts`).
export { caravane, devisTrace, aFaireDans, aRamasserAuPied, actionsRoche, actionsSur, alertes, avantHiver, babillard, bientotDemolis, casesProtegees, champs, champsSous, chantierDe, chantiers, devisChantier, disponible, etapeMaison, faisable, fauchee, feuilles, feux, filons, gens, inventaire, joursDeNourriture, lecturesSeveres, lettres, lireCommerce, manqueEnTout, marquesAuSol, nourritureApres, ouvrageDuJoueur, ouvragesDe, pillages, prixDuMeuble, quantiteDe, reserveDeMeubles, roche, solsDehors, stocks, tachesMarquees, traces, troncons, vivres } from './lectures';
export type { AvantHiver } from './avant-hiver';
export type { Provisions } from './provisions';
export type { VueCaravane } from './caravane';
export { recevoirCaravane } from './caravane';
export type { DevisTrace } from './chantiers';
