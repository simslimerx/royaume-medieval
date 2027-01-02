import * as S from '../../simulation';
import { lire as lireMonde } from '../../simulation/lecture';
import { alertesSoif } from '../../simulation/soif';
import { noterIncident } from './incidents';

/**
 * La simulation, vue par l'interface. Tout s'importe d'ici plutôt que de `../../simulation` : une lecture qui échoue laisse sa rubrique vide
 * et se note au diagnostic, un ordre qui échoue se refuse avec une phrase. Rien de tout cela ne doit fermer le pays du joueur.
 */
export * from '../../simulation';

let fautes = 0;
/** Lectures et ordres ratés depuis l'ouverture de la page. */
export const lecturesRatees = (): number => fautes;
const dites = new Set<string>();
function noter(nom: string, e: unknown): void {
  fautes++;
  const texte = `${nom} : ${String(e)}`;
  noterIncident(texte);
  if (dites.has(texte)) return;
  dites.add(texte);
  console.error('Lecture impossible', nom, e);
}
/** La même fonction, qui rend `vide` si elle échoue. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function sure<F extends (...a: any[]) => unknown>(nom: string, f: F, vide: NoInfer<ReturnType<F>>): F {
  return ((...a: Parameters<F>) => {
    try {
      return f(...a);
    } catch (e) {
      noter(nom, e);
      return vide;
    }
  }) as F;
}
const REFUS = { ok: false as const, raison: 'Cela n’a pas marché. Essaie autrement, ou un peu plus tard.' };

// ───────────── Lectures ─────────────
const VIDES: ReturnType<typeof S.eauxCreusees> = { canaux: [], fosses: [], remblais: [], enCours: [], front: [] };
export const casesProtegees = sure('casesProtegees', S.casesProtegees, []);
export const alertes = sure('alertes', S.alertes, []);
export const alternatives = sure('alternatives', S.alternatives, []);
export const gens = sure('gens', S.gens, []);
export const champs = sure('champs', S.champs, []);
export const chantiers = sure('chantiers', S.chantiers, []);
export const stocks = sure('stocks', S.stocks, []);
export const feux = sure('feux', S.feux, []);
export const lettres = sure('lettres', S.lettres, []);
export const tachesMarquees = sure('tachesMarquees', S.tachesMarquees, []);
export const actionsSur = sure('actionsSur', S.actionsSur, []);
export const manqueEnTout = sure('manqueEnTout', S.manqueEnTout, []);
export const inventaire = sure('inventaire', S.inventaire, {});
export const disponible = sure('disponible', S.disponible, {});
export const pieces = sure('pieces', S.pieces, 0);
export const joursDeNourriture = sure('joursDeNourriture', S.joursDeNourriture, 0);
export const nourritureApres = sure('nourritureApres', S.nourritureApres, 0);
export const champsSous = sure('champsSous', S.champsSous, 0);
export const aFaireDans = sure('aFaireDans', S.aFaireDans, 0);
export const ceQuOnDoit = sure('ceQuOnDoit', S.ceQuOnDoit, 0);
export const richesseDe = sure('richesseDe', S.richesseDe, 0);
export const attrait = sure('attrait', S.attrait, null);
export const chercherMetier = sure('chercherMetier', S.chercherMetier, REFUS);
export const lireCommerce = sure('lireCommerce', S.lireCommerce, null);
export const devisChantier = sure('devisChantier', S.devisChantier, null);
export const etapeMaison = sure('etapeMaison', S.etapeMaison, null);
export const chantierDe = sure('chantierDe', S.chantierDe, null);
export const stockDeLObjet = sure('stockDeLObjet', S.stockDeLObjet, null);
export const aideAuChamp = sure('aideAuChamp', S.aideAuChamp, null);
export const pourquoiAttend = sure('pourquoiAttend', S.pourquoiAttend, null);
export const ouvrageDuJoueur = sure('ouvrageDuJoueur', S.ouvrageDuJoueur, null);
export const soucheSous = sure('soucheSous', S.soucheSous, null);
export const avisJoueur = sure('avisJoueur', S.avisJoueur, null);
export const destination = sure('destination', S.destination, null);
export const voyageDuJoueur = sure('voyageDuJoueur', S.voyageDuJoueur, null);
export const babillard = sure('babillard', S.babillard, { avis: [], aClouer: 0 });
export const faisable = sure('faisable', S.faisable, { possible: true });
export const peutDeplacerMaison = sure('peutDeplacerMaison', S.peutDeplacerMaison, { possible: true });
export const trierChamp = sure('trierChamp', S.trierChamp, { bonnes: [], refusees: [], valide: false, jours: 0, graines: 0 });
export const devisAchat = sure('devisAchat', S.devisAchat, { acceptees: [], refusees: [], offerts: 0, resteDuBon: 0, pieces: 0, assez: false });
export const estFait = sure('estFait', S.estFait, true);
export const estCouverte = sure('estCouverte', S.estCouverte, true);
export const aSesOuvertures = sure('aSesOuvertures', S.aSesOuvertures, true);
/** Les maisons telles qu'elles tiennent debout : une rallonge en chantier n'y est pas. */
export const { pourDessin } = S;

export const cultures = sure('cultures', S.cultures, []);
export const cultureConseillee = sure('cultureConseillee', S.cultureConseillee, { culture: 'legumes', phrase: '' });
export const derniereCulture = sure('derniereCulture', S.derniereCulture, 'legumes');
export const perteSiChange = sure('perteSiChange', S.perteSiChange, null);
export const recettes = sure('recettes', S.recettes, []);
export const cuisineDuJour = sure('cuisineDuJour', S.cuisineDuJour, null);
export const repasDe = sure('repasDe', S.repasDe, null);
export const secheresse = sure('secheresse', S.secheresse, null);
export const reserves = sure('reserves', S.reserves, []);
export const lireSel = sure('lireSel', S.lireSel, null);
export const recenserVignes = sure('recenserVignes', S.recenserVignes, REFUS);
export const lireVitres = sure('lireVitres', S.lireVitres, null);
export { estVitree, SANS_SABLE } from '../../simulation';
export type { Gisement } from '../../simulation';
export const manquesDuPays = sure('manquesDuPays', S.manquesDuPays, new Set());
export const direPasIci = sure('direPasIci', S.direPasIci, '');
export const paysSansSable = sure('paysSansSable', S.paysSansSable, false);
export const lireRang = sure('lireRang', S.lireRang, null);
export const metresAPlanter = sure('metresAPlanter', S.metresAPlanter, 0);
export const metresDeVigne = sure('metresDeVigne', S.metresDeVigne, 0);
export const metresPourPresser = sure('metresPourPresser', S.metresPourPresser, 0);
export { CONSEIL_VIGNE, VIGNE } from '../../simulation';
export const lireVinDeFete = sure('lireVinDeFete', S.lireVinDeFete, null);
export const choisirVinDesNoces = sure('choisirVinDesNoces', S.choisirVinDesNoces, REFUS);
export const direLeVin = sure('direLeVin', S.direLeVin, null);
export const reserveDe = sure('reserveDe', S.reserveDe, null);
export const seGate = sure('seGate', S.seGate, []);
export const fournee = sure('fournee', S.fournee, null);
export const lireConserves = sure('lireConserves', S.lireConserves, null);
export const [commanderConserve, oublierConserve, presserConserve, avancerConserve] = [sure('commanderConserve', S.commanderConserve, REFUS), sure('oublierConserve', S.oublierConserve, REFUS), sure('presserConserve', S.presserConserve, REFUS), sure('avancerConserve', S.avancerConserve, REFUS)];
export type { Conserve, OffreConserve, VueConserves } from '../../simulation';
/** Les lits qu'il faut, et ceux que l'on a sous la montagne. */
export const comptesDeLits = sure('comptesDeLits', S.comptesDeLits, { voulus: 0, roche: 0 });
/** À qui est chaque lit. */
export const quiDortLa = sure('quiDortLa', S.quiDortLa, []);
export const { parPlace, placesDuLit } = S;
export const aQuiEstLeLit = sure('aQuiEstLeLit', S.aQuiEstLeLit, null);
export const sonLit = sure('sonLit', S.sonLit, null);
export const litADonner = sure('litADonner', S.litADonner, false);
export const donnerLeLit = sure('donnerLeLit', S.donnerLeLit, REFUS);
export const peche = sure('peche', S.peche, null);
export const collets = sure('collets', S.collets, []);
export type VueCollet = ReturnType<typeof S.collets>[number];
export const outils = sure('outils', S.outils, null);
export const trousse = sure('trousse', S.trousse, []);
export const tailleOutil = sure('tailleOutil', S.tailleOutil, null);
export const lecons = sure('lecons', S.lecons, []);
export const etatToit = sure('etatToit', S.etatToit, null);
export const aReparer = sure('aReparer', S.aReparer, []);
export const tempete = sure('tempete', S.tempete, null);
export const feuDeToit = sure('feuDeToit', S.feuDeToit, null);
export const eauxCreusees = sure('eauxCreusees', S.eauxCreusees, VIDES);
export const creuseSous = sure('creuseSous', S.creuseSous, []);
export const terrassements = sure('terrassements', S.terrassements, []);
export const deblais = sure('deblais', S.deblais, 0);
export const devisTerrassement = sure('devisTerrassement', S.devisTerrassement, { bonnes: [], refusees: [], aAcheter: [], valide: false, heures: 0, jours: 0, deblais: { donne: 0, prend: 0, reserve: 0, manque: 0 }, enEau: 0, champ: 0, chemin: 0 });
export const attelage = sure('attelage', S.attelage, null);
export const confieDe = sure('confieDe', S.confieDe, undefined);
export const detenteur = sure('detenteur', S.detenteur, undefined);
export const confier = sure('confier', S.confier, REFUS);
export const reprendre = sure('reprendre', S.reprendre, REFUS);
export const demandesBete = sure('demandesBete', S.demandesBete, []);
export const roche = sure('roche', S.roche, null);
export const filons = sure('filons', S.filons, []);
export const actionsRoche = sure('actionsRoche', S.actionsRoche, []);
export const lireRichesse = sure('lireRichesse', S.lireRichesse, null);
export const lireEtages = sure('lireEtages', S.lireEtages, null);
export const lireFours = sure('lireFours', S.lireFours, null);
export const direUneCuvee = sure('direUneCuvee', S.direUneCuvee, null);
export const lireDabord = sure('lireDabord', S.lireDabord, null);
export const commanderAvecDabord = sure('commanderAvecDabord', S.commanderAvecDabord, REFUS);
export const [finirAvecCelleCi, commanderOuvrage, avancerOuvrage, oublierOuvrage] = [sure('finirAvecCelleCi', S.finirAvecCelleCi, REFUS), sure('commanderOuvrage', S.commanderOuvrage, REFUS), sure('avancerOuvrage', S.avancerOuvrage, REFUS), sure('oublierOuvrage', S.oublierOuvrage, REFUS)];
export const lireRuche = sure('lireRuche', S.lireRuche, null);
export const lireSoif = sure('lireSoif', S.lireSoif, null);
export const lireSentiers = sure('lireSentiers', S.lireSentiers, null);
export const culturesActives = sure('culturesActives', S.culturesActives, false);

// ───────────── Ordres ─────────────
export const reglerAtelier = sure('reglerAtelier', S.reglerAtelier, REFUS);
export const ordonner = sure('ordonner', S.ordonner, REFUS);
export const annulerOrdres = sure('annulerOrdres', S.annulerOrdres, REFUS);
export const annulerTache = sure('annulerTache', S.annulerTache, REFUS);
export const allerA = sure('allerA', S.allerA, REFUS);
export const finirLaHalte = S.finirLaHalte;
export const prolongerLaHalte = S.prolongerLaHalte;
export const HALTE_ORDRE = S.HALTE_ORDRE;
export const quitterLEtal = S.quitterLEtal;
export const sArreterALEtal = S.sArreterALEtal;
export const arreterJoueur = sure('arreterJoueur', S.arreterJoueur, REFUS);
export const recollerOutils = sure('recollerOutils', S.recollerOutils, REFUS);
export const separerChamps = sure('separerChamps', S.separerChamps, REFUS);
export const creerChamp = sure('creerChamp', S.creerChamp, REFUS);
export const changerCulture = sure('changerCulture', S.changerCulture, REFUS);
export const supprimerChamp = sure('supprimerChamp', S.supprimerChamp, REFUS);
export const designer = sure('designer', S.designer, REFUS);
export const designerZone = sure('designerZone', S.designerZone, REFUS);
export const ameliorer = sure('ameliorer', S.ameliorer, REFUS);
export const { aPlacer, ressortirMeuble } = S;
export const rangerMeuble = sure('rangerMeuble', S.rangerMeuble, REFUS);
export const prioriser = sure('prioriser', S.prioriser, REFUS);
export const choisirAlternative = sure('choisirAlternative', S.choisirAlternative, REFUS);
export const engager = sure('engager', S.engager, REFUS);
export const payer = sure('payer', S.payer, REFUS);
export const reglerSalaire = sure('reglerSalaire', S.reglerSalaire, REFUS);
export const renvoyer = sure('renvoyer', S.renvoyer, REFUS);
export const donnerConsignes = sure('donnerConsignes', S.donnerConsignes, REFUS);
export const reglerAutonomie = sure('reglerAutonomie', S.reglerAutonomie, REFUS);
export const reglerFabrication = sure('reglerFabrication', S.reglerFabrication, REFUS);
/** Cette personne fabrique-t-elle d'elle-même ce qui manque aux entrepôts ? */
export const veutFabriquer = (etat: Parameters<typeof S.lireEntrepots>[0], id: string): boolean => { const s = etat.simulation; const p = s?.personnes.find((x) => x.id === id); return !!s && !!p && S.veutFabriquer(s, p); };
export const reglerRangementAuto = sure('reglerRangementAuto', S.reglerRangementAuto, REFUS);
export const reglerTravailAuto = sure('reglerTravailAuto', S.reglerTravailAuto, REFUS);
export const preparerAvis = sure('preparerAvis', S.preparerAvis, REFUS);
export const retirerAvis = sure('retirerAvis', S.retirerAvis, REFUS);
export const nommerIntendant = sure('nommerIntendant', S.nommerIntendant, REFUS);
export const conclureMarche = sure('conclureMarche', S.conclureMarche, REFUS);
export const echanger = sure('echanger', S.echanger, REFUS);
export const acheterTerrain = sure('acheterTerrain', S.acheterTerrain, REFUS);
export const activerPeche = sure('activerPeche', S.activerPeche, REFUS);
export const activerOutils = sure('activerOutils', S.activerOutils, REFUS);
export const activerUsure = sure('activerUsure', S.activerUsure, REFUS);
export const taillerOutilDeBois = sure('taillerOutilDeBois', S.taillerOutilDeBois, REFUS);
export const reparerOutil = sure('reparerOutil', S.reparerOutil, REFUS);
export const commanderOutil = sure('commanderOutil', S.commanderOutil, REFUS);
export const annulerCommandeOutil = sure('annulerCommandeOutil', S.annulerCommandeOutil, REFUS);
export const prendreLecon = sure('prendreLecon', S.prendreLecon, REFUS);
export const activerTerrassement = sure('activerTerrassement', S.activerTerrassement, REFUS);
export const terrasser = sure('terrasser', S.terrasser, REFUS);
export const annulerTerrassement = sure('annulerTerrassement', S.annulerTerrassement, REFUS);
export const effacerTerrassement = sure('effacerTerrassement', S.effacerTerrassement, REFUS);
export const ponterCanal = sure('ponterCanal', S.ponterCanal, REFUS);
export const activerNiveaux = sure('activerNiveaux', S.activerNiveaux, REFUS);
export const activerEtages = sure('activerEtages', S.activerEtages, REFUS);
export const activerFours = sure('activerFours', S.activerFours, REFUS);
export const activerSoif = sure('activerSoif', S.activerSoif, REFUS);
export const activerMetiers = sure('activerMetiers', S.activerMetiers, REFUS);
export const activerSentiers = sure('activerSentiers', S.activerSentiers, REFUS);
export const activerAttelage = sure('activerAttelage', S.activerAttelage, REFUS);
export const acheterBete = sure('acheterBete', S.acheterBete, REFUS);
export const acheterCharrette = sure('acheterCharrette', S.acheterCharrette, REFUS);
export const fabriquerEquipement = sure('fabriquerEquipement', S.fabriquerEquipement, REFUS);
export const placerPiquet = sure('placerPiquet', S.placerPiquet, REFUS);
export const reglerAttelage = sure('reglerAttelage', S.reglerAttelage, REFUS);
export const activerMontagne = sure('activerMontagne', S.activerMontagne, REFUS);
export const creuser = sure('creuser', S.creuser, REFUS);
export const annulerCreusement = sure('annulerCreusement', S.annulerCreusement, REFUS);
export const meublerDemeure = sure('meublerDemeure', S.meublerDemeure, REFUS);
export const reglerTaille = sure('reglerTaille', S.reglerTaille, REFUS);
export const activerCultures = sure('activerCultures', S.activerCultures, REFUS);
export const imposerPlat = sure('imposerPlat', S.imposerPlat, REFUS);
export const nommerCuisinier = sure('nommerCuisinier', S.nommerCuisinier, REFUS);

// Les niveaux et les rangs, pour la page Royaume.
export const detaillerAvoir = sure('detaillerAvoir', S.detaillerAvoir, null);
export const avoirDe = sure('avoirDe', S.avoirDe, { total: 0, familles: { maisons: 0, meubles: 0, terres: 0, betes: 0, reserves: 0, pieces: 0 }, use: { toits: 0, outils: 0, clotures: 0 } });
export const dispenserDesLivres = sure('dispenserDesLivres', S.dispenserDesLivres, REFUS);
export const accepterRang = sure('accepterRang', S.accepterRang, REFUS);
export const refuserRang = sure('refuserRang', S.refuserRang, REFUS);
export const lancerFete = sure('lancerFete', S.lancerFete, REFUS);

// La soif et les métiers.
/** Les alertes de la soif seules : bien moins de travail que toutes les relire. */
export const alertesDeSoif = sure('alertesDeSoif', (etat: Parameters<typeof S.alertes>[0]): S.Alerte[] => { const m = etat.simulation?.soif && !etat.simulation.seulement ? lireMonde(etat) : null; return m ? alertesSoif(m) : []; }, []);
export const jaugeDeSoif = sure('jaugeDeSoif', S.jaugeDeSoif, null);
export const boireMaintenant = sure('boireMaintenant', S.boireMaintenant, REFUS);
export const rentrerParLeGue = sure('rentrerParLeGue', S.rentrerParLeGue, REFUS);
export const remplirOutre = sure('remplirOutre', S.remplirOutre, REFUS);
export const remplirCruche = sure('remplirCruche', S.remplirCruche, REFUS);
export const faireOutre = sure('faireOutre', S.faireOutre, REFUS);
export const faireCruche = sure('faireCruche', S.faireCruche, REFUS);
export const creuserPuitsDeFortune = sure('creuserPuitsDeFortune', S.creuserPuitsDeFortune, REFUS);
export const annulerPuits = sure('annulerPuits', S.annulerPuits, REFUS);
export const changerMetier = sure('changerMetier', S.changerMetier, REFUS);
export { estFemme, metierPour } from '../../simulation/embauche';
export { jugementDe } from '../../simulation/impots';

// Les entrepôts et les transporteurs.
export const lireEntrepots = sure('lireEntrepots', S.lireEntrepots, []);
export const lireEntrepot = sure('lireEntrepot', S.lireEntrepot, null);
export const promisA = sure('promisA', S.promisA, null);
export const lireAmelioration = sure('lireAmelioration', S.lireAmelioration, null);
export const ameliorerDepot = sure('ameliorerDepot', S.ameliorerDepot, REFUS);
export const annulerAmelioration = sure('annulerAmelioration', S.annulerAmelioration, REFUS);
export const lireCases = sure('lireCases', S.lireCases, null);
export const lireCasesDuLieu = sure('lireCasesDuLieu', S.lireCasesDuLieu, []);
export const lireChoixDeCase = sure('lireChoixDeCase', S.lireChoixDeCase, []);
export const reglerCase = sure('reglerCase', S.reglerCase, REFUS);
export const reglerEntrepot = sure('reglerEntrepot', S.reglerEntrepot, REFUS);
export const limiterEntrepot = sure('limiterEntrepot', S.limiterEntrepot, REFUS);
export const prioriteEntrepot = sure('prioriteEntrepot', S.prioriteEntrepot, REFUS);
export const garderAujourdhui = sure('garderAujourdhui', S.garderAujourdhui, REFUS);

// La chasse.
export const lireChasse = sure('lireChasse', S.lireChasse, null);
export const lireGibier = sure('lireGibier', S.lireGibier, null);
export const commanderEquipement = sure('commanderEquipement', S.commanderEquipement, REFUS);
export const annulerEquipement = sure('annulerEquipement', S.annulerEquipement, REFUS);

// L'élevage.
export const lireElevage = sure('lireElevage', S.lireElevage, null);
export const candidatEnclos = sure('candidatEnclos', S.candidatEnclos, null);
export const enclosA = sure('enclosA', S.enclosA, null);
export const regionEnclos = sure('regionEnclos', S.regionEnclos, null);
export const activerElevage = sure('activerElevage', S.activerElevage, REFUS);
export const creerEnclos = sure('creerEnclos', S.creerEnclos, REFUS);
export const retirerEnclos = sure('retirerEnclos', S.retirerEnclos, REFUS);
export const reglerEnclos = sure('reglerEnclos', S.reglerEnclos, REFUS);
export const garderBetes = sure('garderBetes', S.garderBetes, REFUS);
export const acheterVolaille = sure('acheterVolaille', S.acheterVolaille, REFUS);
export const vendreVolaille = sure('vendreVolaille', S.vendreVolaille, REFUS);
export const menerBoucher = sure('menerBoucher', S.menerBoucher, REFUS);
export const fumerChamp = sure('fumerChamp', S.fumerChamp, REFUS);
export const couvrirChamp = sure('couvrirChamp', S.couvrirChamp, REFUS);
export const lireMeteo = sure('lireMeteo', S.lireMeteo, null);
export const gelDuChamp = sure('gelDuChamp', S.gelDuChamp, null);
export const creerPre = sure('creerPre', S.creerPre, REFUS);
export const supprimerPre = sure('supprimerPre', S.supprimerPre, REFUS);
export const prioriserPre = sure('prioriserPre', S.prioriserPre, REFUS);

// Les familles.
export const lireFamilles = sure('lireFamilles', S.lireFamilles, null);
export const trierParcelle = sure('trierParcelle', S.trierParcelle, null);
export const maisonsVides = sure('maisonsVides', S.maisonsVides, []);
export const maisonsDesFamilles = sure('maisonsDesFamilles', S.maisonsDesFamilles, []);
export const familleEn = sure('familleEn', S.familleEn, null);
export const laisseeEn = sure('laisseeEn', S.laisseeEn, null);
export const lireLaissees = sure('lireLaissees', S.lireLaissees, []);
export const lireCommuns = sure('lireCommuns', S.lireCommuns, null);
export const lireImpots = sure('lireImpots', S.lireImpots, null);
export const lireEstime = sure('lireEstime', S.lireEstime, null);
export const venteMaison = sure('venteMaison', S.venteMaison, null);
export const essayerImpots = sure('essayerImpots', S.essayerImpots, { parAn: 0, lignes: {}, poids: 0, jugement: 'libre', partiraient: 0, premiere: null, estime: 0 });
export const trierZone = sure('trierZone', S.trierZone, { zone: { x: 0, y: 0, l: 1, h: 1 }, surface: 1, lieux: [], raison: 'Cet endroit ne se lit pas.' });
export const reglerImpots = sure('reglerImpots', S.reglerImpots, REFUS);
export const faireGrace = sure('faireGrace', S.faireGrace, REFUS);
export const donnerVivres = sure('donnerVivres', S.donnerVivres, REFUS);
export const refuserAide = sure('refuserAide', S.refuserAide, REFUS);
export { type IdBijou, type VueBijou, lireBijoux } from '../../simulation';
export const offrirCadeau = sure('offrirCadeau', S.offrirCadeau, REFUS);
/** La roue du moulin se tourne vers l'eau. */
export const versLEau = sure('versLEau', S.versLEau, null);
/** Emprunter, prêter (page Royaume, Argent, Prêts). */
export const [emprunter, rendrePret, prolongerPret, repondreEmprunt, effacerDette] = [sure('emprunter', S.emprunter, REFUS), sure('rendrePret', S.rendrePret, REFUS), sure('prolongerPret', S.prolongerPret, REFUS), sure('repondreEmprunt', S.repondreEmprunt, REFUS), sure('effacerDette', S.effacerDette, REFUS)];
export const lirePrets = sure('lirePrets', S.lirePrets, null);
export const devisPret = sure('devisPret', S.devisPret, null);
export const toucheAuGage = sure('toucheAuGage', S.toucheAuGage, null);
export type { IdPreteur, VueGage, VuePret, VuePrets } from '../../simulation';
export const [acheterAuVillage, commanderMeuble, reglerEtal, repondreBras, rappelerBras] = [sure('acheterAuVillage', S.acheterAuVillage, REFUS), sure('commanderMeuble', S.commanderMeuble, REFUS), sure('reglerEtal', S.reglerEtal, REFUS), sure('repondreBras', S.repondreBras, REFUS), sure('rappelerBras', S.rappelerBras, REFUS)];
export const renvoyerFamille = sure('renvoyerFamille', S.renvoyerFamille, REFUS);
export const reparerLeurToit = sure('reparerLeurToit', S.reparerLeurToit, REFUS);
export const racheterMaison = sure('racheterMaison', S.racheterMaison, REFUS);
export const creerZoneCommune = sure('creerZoneCommune', S.creerZoneCommune, REFUS);
export const retirerZoneCommune = sure('retirerZoneCommune', S.retirerZoneCommune, REFUS);
export const reparerCommun = sure('reparerCommun', S.reparerCommun, REFUS);
export const refusLogement = sure('refusLogement', S.refusLogement, 'Touche une de tes maisons.');
export const prixDeMaison = sure('prixDeMaison', S.prixDeMaison, 0);
export const empieteChezEux = sure('empieteChezEux', S.empieteChezEux, null);
export const activerMobilier = sure('activerMobilier', S.activerMobilier, REFUS);
export const activerFamilles = sure('activerFamilles', S.activerFamilles, REFUS);
export const refuserFamille = sure('refuserFamille', S.refuserFamille, REFUS);
export const installerFamille = sure('installerFamille', S.installerFamille, REFUS);
export const accepterFamille = sure('accepterFamille', S.accepterFamille, REFUS);
export const racheterTerre = sure('racheterTerre', S.racheterTerre, REFUS);
export const essayerZone = sure('essayerZone', S.essayerZone, null as unknown as ReturnType<typeof S.essayerZone>);
export const conseilPrix = sure('conseilPrix', S.conseilPrix, { conseille: 1, auPlus: 1, plafond: 1 });
export const changerLoyer = sure('changerLoyer', S.changerLoyer, REFUS);
export const offreProposee = sure('offreProposee', S.offreProposee, null);
export const chancesTemoins = sure('chancesTemoins', S.chancesTemoins, { modeste: 0, aisee: 0 });
export const chanceDeRachat = sure('chanceDeRachat', S.chanceDeRachat, 0);
export const chanceDuLoyer = sure('chanceDuLoyer', S.chanceDuLoyer, 0);
export const accueilDe = sure('accueilDe', S.accueilDe, { raison: '' });
export { aPayer } from '../../simulation';
export type { OffreDeZone, VueRachat } from '../../simulation';
export const logerFamille = sure('logerFamille', S.logerFamille, REFUS);
export const nommerFamille = sure('nommerFamille', S.nommerFamille, REFUS);
export const appelerFamille = sure('appelerFamille', S.appelerFamille, REFUS);
export { CHIEN, EQUIPEMENTS_CHASSE, FICHES_GIBIER, type IdEquipement, type OffreDeChasse, type VueChasse, type VueEquipement, type VueGibier } from '../../simulation';

// ───────────── Les lieux que l'on nomme ─────────────
export const nomDuBatiment = sure('nomDuBatiment', S.nomDuBatiment, 'Maison');
export const nomDuLieu = sure('nomDuLieu', S.nomDuLieu, 'Ce lieu');
export const nomSurPlace = sure('nomSurPlace', S.nomSurPlace, 'Ce lieu');
export const sorteDuLieu = sure('sorteDuLieu', S.sorteDuLieu, 'Ce lieu');
export const nomDonne = sure('nomDonne', S.nomDonne, undefined);
export const leLieu = sure('leLieu', S.leLieu, 'ce lieu');
export const aCeLieu = sure('aCeLieu', S.aCeLieu, '');
export const lieuxDe = sure('lieuxDe', S.lieuxDe, new Map());
export const lieuDe = sure('lieuDe', S.lieuDe, undefined);
export const habitants = sure('habitants', S.habitants, undefined);
export const pancarteDuLieu = sure('pancarteDuLieu', S.pancarteDuLieu, undefined);
export const lieuDeLaPancarte = sure('lieuDeLaPancarte', S.lieuDeLaPancarte, undefined);
export const lieuxPossibles = sure('lieuxPossibles', S.lieuxPossibles, []);
export const aPorteeDuLieu = sure('aPorteeDuLieu', S.aPorteeDuLieu, true);
export const essayerNom = sure('essayerNom', S.essayerNom, { nom: '' });
export const nomsPerdus = sure('nomsPerdus', S.nomsPerdus, []);
export const nomsReunis = sure('nomsReunis', S.nomsReunis, []);
export const nommerLieu = sure('nommerLieu', S.nommerLieu, REFUS);
export const rattacherPancarte = sure('rattacherPancarte', S.rattacherPancarte, REFUS);
export const cleDeLeurMaison = sure('cleDeLeurMaison', S.cleDeLeurMaison, null);
export const peutSeNommer = sure('peutSeNommer', S.peutSeNommer, false);
export const offrirPancartes = sure('offrirPancartes', S.offrirPancartes, REFUS);
/** Un geste n'échoue jamais pour un numéro : au pire, on garde son résultat tel quel. */
export const suivreNumeros: typeof S.suivreNumeros = (avant, apres) => sure('suivreNumeros', S.suivreNumeros, apres)(avant, apres);
/** Ni pour un nom que l'on oublie, ou que « Annuler » rend. */
export const oublierNoms: typeof S.oublierNoms = (avant, apres) => sure('oublierNoms', S.oublierNoms, apres)(avant, apres);
export const rendreNoms: typeof S.rendreNoms = (avant, apres, cible) => sure('rendreNoms', S.rendreNoms, apres)(avant, apres, cible);
