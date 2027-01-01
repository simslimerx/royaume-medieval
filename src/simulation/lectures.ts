import { TRAVAUX_A_CONFIER } from './donnees/embauche';
import * as zonesDeTravail from './zone-de-travail';
import * as listes from './ses-travaux';
import type { EtatJeu } from '../jeu/contrat';
import type { PlanMaison } from '../modele';
import * as actions from './actions';
import * as betes from './attelage';
import * as alerte from './alertes';
import * as hiver from './avant-hiver';
import * as chariot from './caravane';
import * as champ from './champs';
import * as autres from './alternatives';
import * as chantier from './chantiers';
import * as commerce from './commerce';
import * as cuisine from './cuisine';
import * as culture from './cultures';
import * as eau from './eau';
import * as rangement from './rangement';
import type { IdRessource } from '../donnees/ressources';
import * as gestion from './gestion';
import * as lecture from './lecture';
import * as legende from './legendes';
import * as mobilier from './mobilier';
import * as montagne from './montagne';
import * as nature from './nature';
import * as lecon from './lecons';
import * as outil from './outils';
import * as ouvrage from './ouvrages';
import * as piste from './pistes';
import { type Provisions, provisions } from './provisions';
import * as visite from './visites';
import * as terrasse from './terrassement';
import * as terre from './terre';
import type { IdCulture } from './contrat';
import { parEtat } from './monde';
import * as avoir from './richesse';
import * as etage from './etages';
import * as four from './fours';
import * as boisson from './soif';
import * as sentier from './sentiers';
import * as elevage from './elevage';
import * as ruche from './ruches';
import * as entrepot from './entrepots';
import type { LieuEntrepot } from './entrepots-etat';
import * as depot from './depots';
import * as ramassage from './ramassage';
import * as chasse from './chasse';
import * as clos from './clos';
import * as famille from './familles';
import type { Vec } from '../rendu/contrat';
import type { EtatSentiers } from './sentiers-etat';
import { TOUTES_CULTURES } from './donnees/cultures';

/**
 * Les lectures que fait l'écran. AUCUNE ne lève d'exception : une phrase de moins vaut mieux qu'une partie qui ne s'ouvre plus. Une faute
 * se dit une fois dans la console et la lecture rend « rien ». Dans les essais, `lecturesSeveres(true)` la laisse passer, pour la voir.
 */
let severe = false;
export const lecturesSeveres = (oui: boolean): void => void (severe = oui);
const dites = new Set<string>();
/** Pour chaque façade (`facades/`) aussi. `quoi` est une fonction : ces modules se chargent les uns les autres, on ne les lit qu'à l'appel. */
export const sure = <A extends unknown[], R>(nom: string, quoi: () => (...a: A) => R, rien: (...a: A) => NoInfer<R>) => (...a: A): R => {
  try {
    return quoi()(...a);
  } catch (faute) {
    if (severe) throw faute;
    if (!dites.has(nom)) console.error(`Lecture « ${nom} » impossible.`, faute);
    dites.add(nom);
    return rien(...a);
  }
};
const vide = (): never[] => [];
const nul = (): null => null;
const zero = (): number => 0;

export const alertes = sure('alertes', () => alerte.alertes, vide);
export const direLesListes = sure('direLesListes', () => listes.direLesListes, nul);
export const travauxAConfier = sure('travauxAConfier', () => zonesDeTravail.travauxAConfier, () => TRAVAUX_A_CONFIER);
export const travauxSansMetier = sure('travauxSansMetier', () => zonesDeTravail.travauxSansMetier, vide);
export const travauxIci = sure('travauxIci', () => zonesDeTravail.travauxIci, vide);
export const sesTravaux = sure('sesTravaux', () => listes.sesTravaux, vide);
export const avantHiver = sure('avantHiver', () => hiver.avantHiver, nul);
/** De quoi manger jusqu'au printemps : ce qu'on a, ce qui pousse, ce qu'il faut encore semer. */
export const vivres = sure('vivres', () => (etat: EtatJeu): Provisions | null => { const m = lecture.lire(etat); return m && !m.sim.seulement ? provisions(m) : null; }, nul);
export const gens = sure('gens', () => lecture.gens, vide);
export const chantiers = sure('chantiers', () => lecture.chantiers, vide);
export const chantierDe = sure('chantierDe', () => lecture.chantierDe, nul);
export const etapeMaison = sure('etapeMaison', () => lecture.etapeMaison, nul);
export const champs = sure('champs', () => lecture.champs, vide);
export const feux = sure('feux', () => lecture.feux, vide);
export const stocks = sure('stocks', () => lecture.stocks, vide);
export const tachesMarquees = sure('tachesMarquees', () => lecture.tachesMarquees, vide);
export const arbresLaisses = sure('arbresLaisses', () => lecture.arbresLaisses, vide);
export const marquesAuSol = sure('marquesAuSol', () => lecture.marquesAuSol, vide);
export const aideAuChamp = sure('aideAuChamp', () => lecture.aideAuChamp, nul);
export const pourquoiAttend = sure('pourquoiAttend', () => lecture.pourquoiAttend, nul);
export const ouvrageDuJoueur = sure('ouvrageDuJoueur', () => lecture.ouvrageDuJoueur, nul);
export const babillard = sure('babillard', () => lecture.babillard, () => ({ avis: [], aClouer: 0 }));
export const feuilles = sure('feuilles', () => lecture.feuilles, vide);
export const inventaire = sure('inventaire', () => lecture.inventaire, () => ({}));
export const disponible = inventaire;
export const quantiteDe = sure('quantiteDe', () => lecture.quantiteDe, zero);
export const joursDeNourriture = sure('joursDeNourriture', () => lecture.joursDeNourriture, zero);
/** Le devis d'un chantier, même tout juste posé, temps arrêté. */
export const devisChantier = sure('devisChantier', () => lecture.devisDuChantier, nul);
export const manqueEnTout = sure('manqueEnTout', () => lecture.toutCeQuiManque, vide);
/** Ce que donne la caravane pour cette maison qu'on trace, et ce qu'il faut en plus. */
export const devisTrace = sure('devisTrace', () => (etat: EtatJeu, plan: PlanMaison): chantier.DevisTrace | null => chantier.devisTrace(lecture.lire(etat)?.etat ?? etat, plan), nul);
export const caravane = sure('caravane', () => (etat: EtatJeu) => chariot.caravane(lecture.lire(etat)?.etat ?? etat), nul);
export const faisable = sure('faisable', () => (etat: EtatJeu, o: Parameters<typeof chantier.faisable>[1]): chantier.Faisable => chantier.faisable(lecture.lire(etat)?.etat ?? etat, o), () => ({ possible: true }));
/** Le devis d'un modèle seul, ce que la caravane donne déduit. */
export const devisOuvrage = sure('devisOuvrage', () => (etat: EtatJeu, o: chantier.Ouvrage, quantite?: number): chantier.DevisOuvrage | null => chantier.devisOuvrage(lecture.lire(etat)?.etat ?? etat, o, quantite), nul);
/** Ce qui bloque ou retarde cette maison, et ce qu'on peut mettre à la place d'un seul geste (`choisirAlternative`). */
export const alternatives = sure('alternatives', () => (etat: EtatJeu, maisonId: string) => autres.alternatives(lecture.lire(etat)?.etat ?? etat, maisonId), vide);
export const pillages = sure('pillages', () => champ.pillages, vide);
export const casesProtegees = sure('casesProtegees', () => champ.casesProtegees, vide);
export const champsSous = sure('champsSous', () => champ.champsSous, zero);
export const lireCommerce = sure('lireCommerce', () => commerce.lireCommerce, nul);
export const nourritureApres = sure('nourritureApres', () => commerce.nourritureApres, zero);
export const actionsSur = sure('actionsSur', () => actions.actionsSur, vide);
export const aRamasserAuPied = sure('aRamasserAuPied', () => actions.aRamasserAuPied, nul);
export const fauchee = sure('fauchee', () => actions.fauchee, zero);
export const lettres = sure('lettres', () => visite.lettres, vide);
export const traces = sure('traces', () => piste.traces, () => ({ pistes: [], sentiers: [] }) as unknown as ReturnType<typeof piste.traces>);
export const aFaireDans = sure('aFaireDans', () => gestion.aFaireDans, vide as unknown as typeof gestion.aFaireDans);
export const troncons = sure('troncons', () => ouvrage.troncons, nul);
export const solsDehors = sure('solsDehors', () => ouvrage.solsDehors, nul);
export const bientotDemolis = sure('bientotDemolis', () => ouvrage.bientotDemolis, vide);
export const ouvragesDe = sure('ouvragesDe', () => ouvrage.ouvragesDe, vide);
export const filons = sure('filons', () => montagne.filons, vide);
/** Mithril et runite : null tant qu'`activerLegendes` n'est pas appelé. */
export const legendes = sure('legendes', () => (etat: EtatJeu): legende.VueLegendes | null => { const m = etat.simulation?.legendes ? lecture.lire(etat) : null; return m && legende.legendes(m); }, nul);
export const offresFinition = sure('offresFinition', () => (etat: EtatJeu, meubleId: string): legende.OffreLegende[] => { const m = etat.simulation?.legendes ? lecture.lire(etat) : null; return m ? legende.offresFinition(m, meubleId) : []; }, vide);
/** Les vrais outils ; éteints : `null`, liste vide, `null`. */
export const outils = sure('outils', () => outil.outils, nul);
export const trousse = sure('trousse', () => outil.trousse, vide);
/** Le bouton « Tailler un outil de bois » : faisable, raison, coût, heures. */
export const tailleOutil = sure('tailleOutil', () => outil.tailleOutil, nul);
/** Les leçons que l'on peut recevoir aujourd'hui. */
export const lecons = sure('lecons', () => lecon.lecons, vide);
export const sesOutils = sure('sesOutils', () => outil.sesOutils, nul);
export const outilTenu = sure('outilTenu', () => outil.outilTenu, nul);
/** L'âne, le cheval et la charrette (`activerAttelage`) ; null : éteint. */
export const attelage = sure('attelage', () => lecture.attelage, nul);
export const demandesBete = sure('demandesBete', () => (etat: EtatJeu, id: string): betes.DemandeBete[] => { const m = etat.simulation?.attelage ? lecture.lire(etat) : null; return m ? betes.demandesBete(m, id) : []; }, vide);
export const roche = sure('roche', () => montagne.roche, nul);
// Creuser et remblayer (`terrassement.ts`).
export const eauxCreusees = sure('eauxCreusees', () => terrasse.eauxCreusees, () => ({ canaux: [], fosses: [], remblais: [], enCours: [], front: [] }));
export const devisTerrassement = sure('devisTerrassement', () => terrasse.devisTerrassement, () => ({ bonnes: [], refusees: [], aAcheter: [], valide: false, heures: 0, jours: 0, deblais: { donne: 0, prend: 0, reserve: 0, manque: 0 }, enEau: 0, champ: 0, chemin: 0 }));
export const terrassements = sure('terrassements', () => terrasse.terrassements, vide);
export const deblais = sure('deblais', () => terrasse.deblais, zero);
export const creuseSous = sure('creuseSous', () => terrasse.creuseSous, vide);
export const estEau = sure('estEau', () => terre.estEau, () => false);
export const terreEn = sure('terreEn', () => terre.terreEn, nul);
export const roulable = sure('roulable', () => terre.roulable, () => true);
export const eauLaPlusProche = sure('eauLaPlusProche', () => terre.eauLaPlusProche, nul);
export const peuplement = sure('peuplement', () => terre.peuplement, zero);
export const actionsRoche = sure('actionsRoche', () => montagne.actionsRoche, vide);
export const reserveDeMeubles = sure('reserveDeMeubles', () => mobilier.reserveDeMeubles, nul);
export const prixDuMeuble = sure('prixDuMeuble', () => mobilier.prixDuMeuble, nul);

// Cultures, cuisine et eau (`activerCultures`).
export const cultures = sure('cultures', () => (etat: EtatJeu): culture.VueCulture[] => { const m = lecture.lire(etat); return m ? culture.listerCultures(m) : []; }, vide);
/** Celle que le jeu propose d'office, et pourquoi. Seul, toujours la plus facile. */
export const cultureConseillee = sure('cultureConseillee', () => (etat: EtatJeu): culture.Conseil => { const m = lecture.lire(etat); return m ? culture.conseiller(m) : { culture: 'legumes', phrase: TOUTES_CULTURES.legumes.phrase }; }, () => ({ culture: 'legumes' as IdCulture, phrase: '' }));
/** Le dernier repas de quelqu'un, et ce qu'il lui apporte encore. */
export const repasDe = sure('repasDe', () => (etat: EtatJeu, personneId: string): cuisine.VueRepas | null => { const m = lecture.lire(etat); return m && cuisine.repasDe(m, personneId); }, nul);
/** Les recettes pour cette personne (le joueur par défaut), possibles ou non, et pourquoi. */
export const recettes = sure('recettes', () => (etat: EtatJeu, personneId?: string, tous?: boolean): cuisine.VueRecette[] => { const m = lecture.lire(etat); return m ? cuisine.listerRecettes(m, personneId, tous) : []; }, vide);
/** Le menu du jour, les plats prêts, les cuisiniers et le garde-manger ; null : réglage éteint. */
export const cuisineDuJour = sure('cuisineDuJour', () => (etat: EtatJeu): cuisine.VueCuisine | null => { const m = lecture.lire(etat); return m && cuisine.vueCuisine(m); }, nul);
/** La période sèche en cours ou annoncée ; null : rien en vue. */
export const secheresse = sure('secheresse', () => (etat: EtatJeu): eau.Secheresse | null => { const m = lecture.lire(etat); return m && eau.secheresseDe(m); }, nul);
// Pêche, collets et usure : « rien » tant que `activerPeche` et `activerUsure` n'ont pas été appelés.
export const peche = sure('peche', () => nature.peche, nul);
export const collets = sure('collets', () => nature.collets, vide);
export const lapinsPris = sure('lapinsPris', () => nature.lapinsPris, () => ({}));
export const lignesTendues = sure('lignesTendues', () => nature.lignesTendues, vide);
export const etatToit = sure('etatToit', () => nature.etatToit, nul);
export const etatCloture = sure('etatCloture', () => nature.etatCloture, () => 1);
export const aReparer = sure('aReparer', () => nature.aReparer, vide);
export const degats = sure('degats', () => nature.degats, vide);
export const tempete = sure('tempete', () => nature.tempete, nul);
export const feuDeToit = sure('feuDeToit', () => nature.feuDeToit, nul);
/** La page Réserves : chaque maison puis dehors, avec ce que garde chaque meuble, sa part remplie (`plein`) et combien de temps cela tient. */
export const reserves = sure('reserves', () => (etat: EtatJeu): rangement.LieuReserves[] => { const m = lecture.lire(etat); return m ? rangement.reservesParLieu(m) : []; }, vide);
/** Un seul meuble, ou objet du dehors ; null : il ne garde rien. */
export const reserveDe = sure('reserveDe', () => (etat: EtatJeu, objetId: string): rangement.VueReserve | null => { const m = lecture.lire(etat); const s = m?.sim.stocks.find((x) => x.objetId === objetId && x.genre !== 'foyer'); return m && s ? rangement.vueReserve(m, s) : null; }, nul);
/** Où est cette denrée, la plus grosse quantité d'abord. */
export const ouEstRangee = sure('ouEstRangee', () => (etat: EtatJeu, r: IdRessource): rangement.VueReserve[] => { const m = lecture.lire(etat); return m ? rangement.ouEstRangee(m, r) : []; }, vide);
/** Ce qui se perd, où, et quel meuble y remédierait. */
export const seGate = sure('seGate', () => (etat: EtatJeu): rangement.SePerd[] => { const m = lecture.lire(etat); return m ? rangement.seGate(m) : []; }, vide);
/** Quoi se range où, et pour combien de temps. Ne dépend pas de la partie. */
export const tableRangement = sure('tableRangement', () => rangement.tableRangement, vide);
/** La dernière culture choisie, déjà en valeur au prochain champ (à défaut, la plus facile du moment). */
export const derniereCulture = sure('derniereCulture', () => (etat: EtatJeu): IdCulture => { const m = lecture.lire(etat); return m ? culture.derniereDe(m) : 'legumes'; }, () => 'legumes' as IdCulture);
/** Ce que l'on perdrait en changeant la culture de ce champ (`changerCulture`) : `question` dit s'il faut demander avant. */
export const perteSiChange = sure('perteSiChange', () => (etat: EtatJeu, parcelleId: string): culture.PerteChange | null => { const m = lecture.lire(etat); return m && culture.perteDe(m, parcelleId); }, nul);
/** La fenêtre d'un fumoir ou d'un séchoir ; null : ce n'en est pas un, ou les cultures sont éteintes. */
export const lireConserves = sure('lireConserves', () => (etat: EtatJeu, objetId: string): rangement.VueConserves | null => { const m = etat.simulation?.cuisine ? lecture.lire(etat) : null; return m && rangement.vueConserves(m, objetId); }, nul);
/** Un fumoir ou un séchoir touché. */
export const fournee = sure('fournee', () => (etat: EtatJeu, objetId: string): rangement.VueFournee | null => { const m = lecture.lire(etat); return m && rangement.vueFournee(m, objetId); }, nul);

// Premier lot du chapitre 4 : null tant que le réglage de chacun n'est pas là.
export const lireRichesse = sure('lireRichesse', () => (etat: EtatJeu): avoir.VueRichesse | null => { const m = etat.simulation?.richesse ? lecture.lire(etat) : null; return m && avoir.vueRichesse(m); }, nul);
export const lireEtages = sure('lireEtages', () => (etat: EtatJeu): etage.VueEtages | null => { const m = etat.simulation?.montagne?.filons ? lecture.lire(etat) : null; return m && etage.vueEtages(m); }, nul);
/** « Les faire d'abord » : ce qui manque à cet ouvrage, et que son atelier sait faire ; null : rien à proposer. */
export const lireDabord = sure('lireDabord', () => (etat: EtatJeu, demande: { recette: string; combien?: number; pour?: string }): four.Dabord | null => { const m = etat.simulation?.fours ? lecture.lire(etat) : null; return m && four.dabordPour(m, demande); }, nul);
/** Trop de bouteilles pour une cuvée : ce que l'on peut demander, en une phrase ; null : rien à en dire. */
export const direUneCuvee = sure('direUneCuvee', () => (etat: EtatJeu, demande: { recette: string; combien?: number; pour?: string }): string | null => { const m = etat.simulation?.fours ? lecture.lire(etat) : null; return m && four.direUneCuvee(m, demande); }, nul);
export const lireFours = sure('lireFours', () => (etat: EtatJeu): four.VueFours | null => { const m = etat.simulation?.fours ? lecture.lire(etat) : null; return m && four.vueFours(m); }, nul);
export const lireSoif = sure('lireSoif', () => (etat: EtatJeu): boisson.VueSoif | null => { const m = etat.simulation?.soif ? lecture.lire(etat) : null; return m && boisson.vueSoif(m); }, nul);
export const lireSentiers = sure('lireSentiers', () => (etat: EtatJeu): EtatSentiers | null => { const m = etat.simulation?.sentiers ? lecture.lire(etat) : null; return m && sentier.vueSentiers(m); }, nul);

// Chapitre 5 : l'élevage. Gardé avec les derniers états : la fiche, le moteur et la page Royaume posent la même question sur la même image.
const vueElevage = parEtat((etat: EtatJeu): elevage.VueElevage | null => { const m = etat.simulation?.elevage ? lecture.lire(etat) : null; return m && elevage.vueElevage(m); });
export const lireElevage = sure('lireElevage', () => vueElevage, nul);
// La chasse. Rien n'est écrit tant que personne ne chasse ; la page et les fiches, elles, répondent toujours.
const vueChasse = parEtat((etat: EtatJeu): chasse.VueChasse | null => { const m = lecture.lire(etat); return m && chasse.vueChasse(m); });
export const lireChasse = sure('lireChasse', () => vueChasse, nul);
/** Un groupe d'animaux touché (`AnimalSauvage.id`). Null : ce n'est pas du gibier. */
export const lireGibier = sure('lireGibier', () => (etat: EtatJeu, groupeId: string): chasse.VueGibier | null => { const m = lecture.lire(etat); return m && chasse.vueGibier(m, groupeId); }, nul);
/** Ce groupe, sa bête et ce qu'il en reste. Null : ce n'est pas du gibier. */
export const groupeDe = sure('groupeDe', () => chasse.groupeDe, nul);
/** Pour l'image : les parties en cours et les affûts. Null : personne n'a jamais chassé ici. */
const scenes = parEtat(chasse.scenesDeChasse);
export const scenesDeChasse = sure('scenesDeChasse', () => scenes, nul);
/** Bêtes prises il y a peu, au collet comme à la chasse, par groupe : l'écran en montre autant de moins. */
export const prisesDuGibier = sure('prisesDuGibier', () => chasse.prisesDuGibier, () => ({}));
// Les entrepôts et les transporteurs.
const vueEntrepots = parEtat((etat: EtatJeu): entrepot.VueEntrepot[] => { const m = lecture.lire(etat); return m ? entrepot.vueEntrepots(m) : []; });
/** Tous les lieux où l'on range, chacun avec ses quantités tenues : une pastille par lieu. */
export const lireEntrepots = sure('lireEntrepots', () => vueEntrepots, vide);
/** Les dépôts qu'on peut mettre dans la liste d'un employé. */
export const lireDepotsAConfier = sure('lireDepotsAConfier', () => (etat: EtatJeu): entrepot.DepotAConfier[] => { const m = lecture.lire(etat); return m ? entrepot.depotsAConfier(m) : []; }, vide);
/** Le dépôt d'un de ses travaux, et son nom d'aujourd'hui. */
export const lireDepotConfie = sure('lireDepotConfie', () => (etat: EtatJeu, lieu: LieuEntrepot): Pick<entrepot.DepotAConfier, 'cle' | 'nom' | 'transit'> | null => { const m = lecture.lire(etat); return m && entrepot.depotConfie(m, lieu); }, nul);
/** Un seul lieu, ressource par ressource, et pourquoi il en manque. `cle` : celle de `lireEntrepots`. Null : on n'y range rien. */
export const lireEntrepot = sure('lireEntrepot', () => (etat: EtatJeu, cle: string): entrepot.FicheEntrepot | null => { const m = lecture.lire(etat); return m && entrepot.ficheEntrepot(m, cle); }, nul);
const vuesCases = parEtat((etat: EtatJeu) => { const m = lecture.lire(etat); return m && entrepot.lieuxDeRangement(m.etat).size ? { m, par: new Map<string, depot.VueCases | null>() } : null; });
/** Ce qu'il y a dans chaque case de ce rangement, et ce que le joueur y a choisi. Null : il n'a pas de cases. */
export const lireCases = sure('lireCases', () => (etat: EtatJeu, objetId: string): depot.VueCases | null => {
  const l = vuesCases(etat);
  if (l && !l.par.has(objetId)) l.par.set(objetId, depot.vueCases(l.m, objetId));
  return l?.par.get(objetId) ?? null;
}, nul);
/** Ce que ce rangement à cases peut devenir, sur place ; null : rien de plus. */
export const lireAmelioration = sure('lireAmelioration', () => (etat: EtatJeu, objetId: string): depot.VueAmelioration | null => { const m = lecture.lire(etat); return m && depot.vueAmelioration(m, objetId); }, nul);
/** Tous les rangements à cases d'un lieu ; `cle` : celle de `lireEntrepots`. */
export const lireCasesDuLieu = sure('lireCasesDuLieu', () => (etat: EtatJeu, cle: string): depot.VueCases[] => { const m = lecture.lire(etat); const l = m && entrepot.lieuxDeRangement(m.etat).get(cle); return l ? depot.casesDuLieu(m, l.meubles) : []; }, vide);
/** Ce que l'on peut mettre dans une case, ce que l'on a d'abord. */
export const lireChoixDeCase = sure('lireChoixDeCase', () => (etat: EtatJeu): IdRessource[] => { const m = lecture.lire(etat); return m ? depot.choixDeCase(m) : []; }, vide);
/** À qui ce tas est promis (« Colin vient le chercher. ») ; null : à personne, ou aucun transporteur ne s'en soucie. */
export const promisA = sure('promisA', () => (etat: EtatJeu, stockId: string): string | null => {
  if (!etat.simulation?.entrepots && !etat.simulation?.personnes.some((p) => p.vocation === 'transporteur')) return null;
  const m = lecture.lire(etat);
  const s = m?.sim.stocks.find((x) => x.id === stockId);
  return m && s ? ramassage.phrasePromise(m, s) : null;
}, nul);
/** Une ruche touchée : pleine, ou ce qu'elle attend. */
export const lireRuche = sure('lireRuche', () => (etat: EtatJeu, objetId: string): ruche.VueRuche | null => { const m = etat.simulation?.elevage ? lecture.lire(etat) : null; return m && ruche.vueRuche(m, objetId); }, nul);
/** Au milieu d'une clôture fermée qui n'est pas encore un enclos : peut-elle en devenir un ? Null : rien ne l'entoure. */
export const candidatEnclos = sure('candidatEnclos', () => (etat: EtatJeu, p: Vec): clos.Candidat | null => (etat.simulation?.elevage ? clos.candidat(etat, p) : null), nul);
/** L'enclos où se trouve ce point. */
export const enclosA = sure('enclosA', () => (etat: EtatJeu, p: Vec): string | null => (etat.simulation?.elevage?.enclos.length ? (clos.enclosSous(etat, p)?.id ?? null) : null), nul);
/** Les cases d'un demi-mètre d'un enclos : pour l'entourer, et pour y promener les bêtes. Le même objet tant que rien n'est bâti. */
export const regionEnclos = sure('regionEnclos', () => (etat: EtatJeu, o: Vec): clos.Region | null => clos.regionDe(etat, o), nul);

/** Les familles : qui demande, qui vit ici, quand viendra la prochaine. Null : réglage éteint. */
export const lireFamilles = sure('lireFamilles', () => famille.lireFamilles, nul);
/** À chaque mouvement du doigt pendant qu'on trace leur parcelle. */
export const trierParcelle = sure('trierParcelle', () => famille.trierParcelle, nul);
