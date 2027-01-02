import type { IdRessource } from '../../donnees/ressources';
import type { GenreIncident } from '../incidents-etat';
import type { EtatMaison, MatiereMaison } from './demeures';
import { HEURES_JOURNEE } from './travaux';

/** Réglages des maisons qui vieillissent, de leurs ruines et de leurs incidents. Aucune logique ici. Les durées de vie sont dans `demeures.ts`. Une année compte 48 jours. */

/** La visite de l'année : une demi-journée, du temps seulement. */
export const VISITE = { heures: HEURES_JOURNEE / 2, ensemble: 1 };
/** Un toit troué fait vieillir les murs deux fois plus vite. */
export const TOIT_TROUE = 2;
/**
 * Le plein prix d'une réparation : cette part de ce que les murs ont demandé. Une petite maison de torchis délabrée : 11 paniers d'argile et 7 bottes
 * de paille ; de pierre : 21 pierres ; de marbre : 7 dalles (quantités montrées au créateur). L'or des murs de marbre ne s'use pas.
 */
export const PART_DES_MURS: Readonly<Record<MatiereMaison, number>> = { torchis: 0.2, bois: 0.2, colombage: 0.12, brique: 0.15, pierre: 0.14, pierre_taille: 0.05, marbre: 0.035 };
export const NE_S_USE_PAS: readonly IdRessource[] = ['or'];
/** Délabrée, ses meubles sont abîmés : les remettre en état demande un peu de leur bois. */
export const MEUBLES_ABIMES = { part: 0.1, ressources: ['bois', 'planches'] as readonly IdRessource[] };
/** Combien de gens y sont utiles ensemble : le joueur peut aider. */
export const BRAS_REPARATION = 3;

/** Ce que l'on perd dans une maison usée ou délabrée. Neuve ou patinée : rien. */
export const PERTES: Readonly<Record<EtatMaison, {
  /** Comptée comme une part de porte ouverte. */
  readonly froid: number;
  /** Part du sommeil qu'un lit y donne en moins ; délabrée, le lit est abîmé aussi. */
  readonly confort: number;
  readonly loyer: number;
  readonly valeur: number;
}>> = {
  neuve: { froid: 0, confort: 0, loyer: 0, valeur: 0 }, patinee: { froid: 0, confort: 0, loyer: 0, valeur: 0 },
  usee: { froid: 0.15, confort: 0.05, loyer: 0.15, valeur: 0.15 }, delabree: { froid: 0.35, confort: 0.15, loyer: 0.35, valeur: 0.4 }, ruine: { froid: 1, confort: 1, loyer: 1, valeur: 1 },
};

export const RUINE = {
  /** Part des affaires perdues en bas, et en haut : elles tombent de plus haut. */
  perdu: { bas: 0.25, haut: 0.5 },
  /** Part des matériaux que rend le déblaiement. */
  rend: 1 / 3,
  /** Heures pour ramasser ; pour déblayer, par mètre carré de plancher, et au moins. */
  ramasser: HEURES_JOURNEE / 2,
  deblayer: { parMetre: 0.5, min: HEURES_JOURNEE },
  ensemble: 3,
  /** Ce que la friche montre, en jours depuis la chute : deux, cinq et dix ans. */
  friche: [96, 240, 480] as const,
  /** Points d'estime par jour et par ruine, et ruines comptées au plus. */
  estime: -0.05,
  comptees: 3,
};
/** Part des vivres qui se gâtent chaque jour dans une maison délabrée où plus personne ne vit, et sous une ruine. Sans avertissement : décision du créateur. */
export const VIVRES_ABANDONNES = { delabree: 0.05, ruine: 0.1, miettes: 0.5 };

export const INCIDENTS = {
  /** Un pays qui vient de recevoir ce lot a tant de jours tranquilles. */
  repit: 24,
  /** Chance qu'une année en ait deux ; sinon, un seul. */
  deux: 0.5,
  /** Heures pour le régler. */
  heures: { souris: 1, eau: 4, neige: 3, fumee: 2, vitre: 1.5 } as Readonly<Record<GenreIncident, number>>,
  /** Ce qu'une souris mange par jour, et ce qu'il faut de grain pour les attirer. */
  souris: { parJour: 0.5, attire: 5, grains: ['ble', 'farine'] as readonly IdRessource[] },
  /** La neige lourde use le toit tant de fois plus vite. */
  neige: 3,
  /** Froid en plus, compté comme une part de porte ouverte. */
  froid: { fumee: 0.25, vitre: 0.25 } as Readonly<Partial<Record<GenreIncident, number>>>,
};
/** Ce que le jeu en dit, et le bouton pour s'en occuper soi-même. */
export const MOTS_INCIDENT: Readonly<Record<GenreIncident, { nom: string; mal: string; remede: string }>> = {
  souris: { nom: 'Souris', mal: 'Des souris mangent un peu de grain chaque jour', remede: 'Chasser les souris' },
  eau: { nom: 'Eau au sous-sol', mal: 'L’eau entre au sous-sol', remede: 'Écoper au seau' },
  neige: { nom: 'Neige lourde', mal: 'La neige pèse sur le toit : il s’use plus vite', remede: 'Déneiger le toit' },
  fumee: { nom: 'Cheminée bouchée', mal: 'La cheminée est bouchée : le feu chauffe moins', remede: 'Ramoner' },
  vitre: { nom: 'Fenêtre cassée', mal: 'Une fenêtre est cassée : le froid entre', remede: 'Poser un volet' },
};
export const NOMS_ETAT: Readonly<Record<EtatMaison, string>> = { neuve: 'neuve', patinee: 'patinée', usee: 'usée', delabree: 'délabrée', ruine: 'en ruine' };
