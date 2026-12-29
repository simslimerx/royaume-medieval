import * as l from '../lignee-lire';
import { sure } from '../lectures';

/** Ma famille et la chronique (chapitre 5, partie B). Les lectures ne lèvent jamais d'exception. */
export const lireLignee = sure('lireLignee', () => l.lireLignee, () => null);
export const lirePromis = sure('lirePromis', () => l.lirePromis, () => null);
export const peutPlaire = sure('peutPlaire', () => l.peutPlaire, () => false);
export const lireChronique = sure('lireChronique', () => l.lireChronique, () => null);
export const ageAffiche = sure('ageAffiche', () => l.ageAffiche, () => null);
export const questionsLignee = sure('questionsLignee', () => l.questionsLignee, () => []);
export const prenomPropose = sure('prenomPropose', () => l.prenomPropose, () => '');
export const nomDeMaisonPropose = sure('nomDeMaisonPropose', () => l.nomDeMaisonPropose, () => '');
export type { LigneChronique, VueChronique, VueEnfant, VueLignee, VuePromis } from '../lignee-lire';
export { adopter, choisirMetierEnfant, choisirSexe, demanderEnMariage, fixerNoces, neplusSouhaiter, nommerMaison, offrirA, renommer, repondreAuParti, sePromener, souhaiterUnEnfant } from '../lignee';
export type { EtatLignee, Vie } from '../lignee-etat';
export { LONGUEUR_NOM } from '../donnees/lignee';
