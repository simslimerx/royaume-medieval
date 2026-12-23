/** La carte : générateur, lecture, vie sauvage, saisons. Fonctions pures, sans DOM. */
import { animauxDuBloc } from './animaux';
import type { Carte, Generateur, TailleCarte } from './contrat';
import { fabriquer } from './generateur';
import { constructible, solEn } from './lecture';
import { sauvagesDuBloc } from './sauvages';

export const genererCarte = (graine: number, taille: TailleCarte): Carte => fabriquer(graine, taille).carte;

export const generateur: Generateur = { genererCarte, sauvagesDuBloc, animauxDuBloc, solEn, constructible };

export { animauxDuBloc, constructible, sauvagesDuBloc, solEn };
export { champDistanceEau, distanceDepart, distanceEau, lieuEn, resumerZone, type ResumeZone } from './lecture';
export { climatPour } from './saisons';
export * from './contrat';
