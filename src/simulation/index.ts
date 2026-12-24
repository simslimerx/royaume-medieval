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
export type { ARamasser, ActionRecolte, CibleRecolte } from './actions';
export { aRamasserAuPied, actionsSur, soucheSous } from './actions';
export type { Abattage, Champ, EtapeDeMaison, Gens, VueChantier, Marquee, OuvrageDuJoueur, Pose, VueStock } from './lecture';
export { aDuFeu, avisAffiches, besoinsActifs, champs, chantierDe, chantiers, etapeMaison, feux, gens, inventaire, joursDeNourriture, marquesAuSol, ouvrageDuJoueur, pieces, quantiteDe, recolteActive, stockDeLObjet, stocks, tachesMarquees } from './lecture';
export { type Pillage, type TriChamp, casesProtegees, pillages, trierChamp } from './champs';
export { type Faisable, type Ouvrage, faisable } from './chantiers';
export { estCouverte, estDebout, estFait, faitDe } from './bati';
export { finitionDe } from './chantiers';
export { ABRIS, ETAPES_CHANTIER } from './donnees/chantiers';
export type { DevisAchat, LettreLue } from './visites';
export { acheterTerrain, devisAchat, lettres, lireLettre } from './visites';
export type { PisteDessin, SentierDessin } from './pistes';
export { traces } from './pistes';
export type { Alerte, NiveauAlerte } from './alertes';
export { alertes } from './alertes';
export type { ResultatAller } from './promenade';
export { RAISONS_PROMENADE, allerA, arreterJoueur, avisJoueur, destination, placerJoueur, preparerMarche } from './promenade';
export type { Porte, ReglesPortes } from './portes';
export { brancherPortes } from './portes';
export { accepte, capaciteDe, reserveConseillee } from './stocks';
export type { Feu } from './gens';
export type { Signe } from './dessin';
export { CHARGES_PAR_TAS, CULTURES, EPOUVANTAIL, GLANAGE, TRAVAUX } from './donnees/travaux';
