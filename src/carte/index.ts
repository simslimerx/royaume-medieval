/** La carte : générateur, lecture, vie sauvage, saisons. Fonctions pures, sans DOM. */
import { animauxDuBloc } from './animaux';
import type { Carte, Generateur, TailleCarte } from './contrat';
import { fabriquer } from './generateur';
import { retenirRivieres } from './gues';
import { constructible, solEn } from './lecture';
import { sauvagesDuBloc } from './sauvages';

export function genererCarte(graine: number, taille: TailleCarte): Carte {
  const { carte, pays } = fabriquer(graine, taille);
  retenirRivieres(carte, pays.rivieres);
  return carte;
}

export const generateur: Generateur = { genererCarte, sauvagesDuBloc, animauxDuBloc, solEn, constructible };

export { animauxDuBloc, constructible, sauvagesDuBloc, solEn };
export { champDistanceEau, distanceDepart, distanceEau, lieuEn, resumerZone, type ResumeZone } from './lecture';
export { gueSous, guesDe, guesOuverts, type Gue } from './gues';
export { climatPour } from './saisons';
export * from './contrat';
