import type { EtatJeu } from '../jeu/contrat';
import type { PlanMaison } from '../modele';
import * as actions from './actions';
import * as alerte from './alertes';
import * as hiver from './avant-hiver';
import * as chariot from './caravane';
import * as champ from './champs';
import * as chantier from './chantiers';
import * as commerce from './commerce';
import * as gestion from './gestion';
import * as lecture from './lecture';
import * as mobilier from './mobilier';
import * as montagne from './montagne';
import * as ouvrage from './ouvrages';
import * as piste from './pistes';
import { type Provisions, provisions } from './provisions';
import * as visite from './visites';

/**
 * Les lectures que fait l'écran. AUCUNE ne lève d'exception : une phrase de moins vaut mieux qu'une partie qui ne s'ouvre plus. Une faute
 * se dit une fois dans la console et la lecture rend « rien ». Dans les essais, `lecturesSeveres(true)` la laisse passer, pour la voir.
 */
let severe = false;
export const lecturesSeveres = (oui: boolean): void => void (severe = oui);
const dites = new Set<string>();
/** `quoi` est une fonction : ces modules se chargent les uns les autres, on ne les lit qu'à l'appel. */
const sure = <A extends unknown[], R>(nom: string, quoi: () => (...a: A) => R, rien: (...a: A) => NoInfer<R>) => (...a: A): R => {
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
export const marquesAuSol = sure('marquesAuSol', () => lecture.marquesAuSol, vide);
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
export const faisable = sure('faisable', () => chantier.faisable, () => ({ possible: true }));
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
export const roche = sure('roche', () => montagne.roche, nul);
export const actionsRoche = sure('actionsRoche', () => montagne.actionsRoche, vide);
export const reserveDeMeubles = sure('reserveDeMeubles', () => mobilier.reserveDeMeubles, nul);
export const prixDuMeuble = sure('prixDuMeuble', () => mobilier.prixDuMeuble, nul);
