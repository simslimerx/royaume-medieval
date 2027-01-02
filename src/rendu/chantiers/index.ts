/**
 * Ce qui se bâtit, se cultive et se récolte (étape 3). Chaque fonction rend des `ObjetScene` centrés sur (0, 0), à poser
 * avec `placer` ; les champs et les maisons en chantier sont déjà à leur place dans le monde. Saisons et nuit : tout
 * suit `env.climat` et `env.nuit`, rien à refaire quand ils changent. Stable par graine.
 *
 *   creerMaisonEnChantier(plan, avancement)      un nombre 0..1, ou une part par étape (`avancementDe` la lit de la simulation)
 *                                                dix étapes visibles, un dixième chacune (`etapesChantier`, `etapeEnCours`)
 *   creerChamp(cases, { culture, phase, ... })   phases d'une `Parcelle`, plus `moisson` ; `creerGerbes`.
 *                                                cultures : `CULTURES_DESSINEES` ; `vignetteCulture(id)` pour un menu ; eau : `soif`, `arrose`
 *   creerArbreEntame, creerArbreCouche, creerSouche, creerFagots, creerBranchages, creerStere
 *                                                une souche reste (`age` 0 à 1) jusqu'à ce qu'on l'arrache
 *   creerRocherExploite(k)                       du rocher intact aux blocs taillés
 *   creerFacon                                  ce que l'on fabrique ou bâtit, selon sa matière
 *   creerHutte, creerFeuDeCamp, creerSiege       `hutte_branches` et le feu du premier soir
 *   creerBabillard(graine, { avis, marque })     les feuilles s'accumulent ; le jeu donne la couleur de la zone
 *                                                (`MARQUES_BABILLARD`), le joueur peut la changer
 *   creerOutil(type, graine, { matiere }), creerBaluchon, creerSacGraines, creerLettre
 *   etatDuChamp(vue) → carreauxDuChamp(cases, etat, graine) → creerCarreau(sujet)   un champ par morceaux de 8 m, chacun sa clé
 *   creerPilleurs(ou, graine, temps, { espece, quoi, envol })   corneilles et moineaux dans un champ semé
 *   creerApercuChamp, creerBornage(cases, graine)   le tracé en cours ; piquets et cordeau
 *   creerTasAuSol(ressource, quantite, graine)  petit tas à terre, pour toute ressource : un élément de plus à chaque charge déposée
 *   creerBranchesAuSol, creerPierresAuSol, creerBaiesDeBuisson(graine, { reste, rayon })   ce qu'on peut ramasser
 *   creerCollet(graine, { etat, espece }), creerLigne(graine, { etat }), creerFilDePeche(graine, { de, vers, etat }) ; `temps` les anime
 *   creerPoissons(graine, { nombre, pose }), creerGibier(graine, { espece, nombre }), creerTrouDansLaGlace, vignettePeche(quoi)
 *   creerTerreNue(graine, { rayon, reste })     terre remuée qui reverdit (marque `terre_nue`)
 *   creerCaravane(graine, { reste, plein })      le chariot du départ et sa maison en pièces, qui partent une à une ; `cleCaravane`
 *   creerTas(ressource, graine, plein), creerEchafaudage, creerEchelle, creerEtabli
 */
export { type AvancementMaison, type EtapeChantier, type EtapeMaison, type OptionsChantier, avancementDe, avancementGlobal, creerMaisonEnChantier, etapeEnCours, etapesChantier, partPortes } from './maison';
export { type OptionsMenuiseries, TAILLE_TAS, TAS, type TypeTas, creerEchafaudage, creerEchelle, creerEtabli, creerMenuiseries, creerTas, estTas } from './materiaux';
export { CULTURES_DESSINEES, type CultureDessinee, type EtatChamp, type PhaseChamp, COTE_CARREAU, type Carreau, type Friche, type OptionsApercuChamp, type SujetCarreau, type VueChamp, carreauxDuChamp, creerApercuChamp, creerBornage, creerCarreau, creerChamp, creerGerbes, DEMI_VIGNETTE_CULTURE, etatDuChamp, vignetteCulture } from './champs';
export { ESSENCES_ABATTUES, type OptionsArbre, creerArbreCouche, creerArbreEntame, creerBranchages, creerEntaille, creerFagots, creerSouche, creerStere } from './abattage';
export { type OptionsRocherExploite, creerRocherExploite } from './carriere';
export { type Facon, type OptionsFacon, creerFacon } from './facons';
export { type EtatFeu, type OptionsFeu, type OptionsHutte, creerFeuDeCamp, creerHutte, creerSiege } from './abri';
export { type FeuilletAffiche, MARQUES_BABILLARD, type OptionsBabillard, creerBabillard, marqueDe } from './babillard';
export { type MatiereOutil, OUTILS_DESSINES, type OptionsOutil, type OutilDessine, type SorteGraines, creerBaluchon, creerLettre, creerOutil, creerSacGraines } from './outillage';
export { CHARGES_MAX, type OptionsTerreNue, SORTES_TAS, type SorteTas, type TailleTas, chargeDUnVoyage, creerCrouteDeSel, creerTasAuSol, creerTerreNue, paliersDeTas, quantiteDuPalier, sorteDeTas, tailleDeTas } from './recoltes';
export { type OptionsRamassage, creerBaiesDeBuisson, creerBranchesAuSol, creerPierresAuSol, piecesQuiRestent } from './ramassage';
export { type EspecePilleur, type OptionsPilleurs, PILLEURS, creerPilleurs, positionPilleur } from './pilleurs';
export { EMPRISE_HALTE, PLACE_CLIENT, PLACE_MARCHAND, creerHalteMarchand } from './marchand';
export { CHARGE_PLEINE, type ChargeCaravane, EMPRISE_CARAVANE, EMPRISE_CHARIOT, type OptionsCaravane, PLACE_DECHARGE, cleCaravane, creerCaravane, piecesDeCaravane } from './caravane';
export { ETATS_COLLET, ETATS_LIGNE, type EtatCollet, type EtatLigne, type OptionsCollet, type OptionsFil, type OptionsGibier, type OptionsLigne, type OptionsPoissons, type OptionsTrouGlace, RAYON_TROU_GLACE, VIGNETTES_PECHE, type VignettePeche, creerCollet, creerFilDePeche, creerGibier, creerLigne, creerPoissons, creerTrouDansLaGlace, optionsDuCollet, vignettePeche } from './peche';
export { type EspeceGibier } from './prises';
export { creerAffut, creerFilet } from './affut';
