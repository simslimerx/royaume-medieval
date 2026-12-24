/**
 * LA SIMULATION (étape 3) : des gens qui marchent, travaillent, mangent et dorment. Fonctions pures, sans écran.
 *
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
export { ameliorer, annulerOrdres, annulerTache, changerCulture, commencer, creerChamp, depenser, designer, designerZone, donnerConsignes, ordonner, prioriser, reglerAutonomie, reglerImportance, supprimerChamp } from './taches';
export type { Champ, Gens, VueChantier, Marquee, Pose, VueStock } from './lecture';
export { aDuFeu, avisAffiches, champs, chantierDe, chantiers, gens, inventaire, joursDeNourriture, marquesAuSol, pieces, quantiteDe, stockDeLObjet, stocks, tachesMarquees } from './lecture';
export { estCouverte, estDebout, estFait, faitDe } from './bati';
export { finitionDe } from './chantiers';
export type { DevisAchat, LettreLue } from './visites';
export { acheterTerrain, devisAchat, lettres, lireLettre } from './visites';
export type { PisteDessin, SentierDessin } from './pistes';
export { traces } from './pistes';
export type { Alerte, NiveauAlerte } from './alertes';
export { alertes } from './alertes';
export type { Porte, ReglesPortes } from './portes';
export { brancherPortes } from './portes';
export { accepte, capaciteDe, reserveConseillee } from './stocks';
export { CULTURES, GLANAGE, TRAVAUX } from './donnees/travaux';
