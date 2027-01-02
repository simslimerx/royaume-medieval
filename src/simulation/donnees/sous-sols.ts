import type { IdRessource } from '../../donnees/ressources';
import { HEURES_BATIES_PAR_JOUR, SANS_METIER } from './chantiers';

/** Les sous-sols : les nombres du créateur (`docs/DECISIONS-MAISONS.md`, tours 10 à 12). Aucune logique ici. */
export const CREUSER = {
  /** Journées d'une personne seule, par mètre carré ; le deuxième sous-sol demande deux fois plus. */
  jours: 0.25,
  deuxieme: 2,
  /** Personnes au plus, ensemble. */
  ensemble: 4,
} as const;
/** Heures d'ouvrage par mètre carré : ce qu'annonce le devis est ce que met une personne sans métier, marche et repas compris. */
export const heuresAuMetre = (n: number): number => CREUSER.jours * SANS_METIER.habilete * HEURES_BATIES_PAR_JOUR * (n < -1 ? CREUSER.deuxieme : 1);
/**
 * Ce qui sort d'un mètre carré. La pierre à coup sûr : trois blocs pour cinq mètres carrés, répartis toujours pareil, au moins un dans un carré de deux
 * mètres. Le reste se tire au sort, au même endroit toujours la même chose.
 */
export const SORTIE: { readonly pierre: { readonly sur: number; readonly blocs: number }; readonly autres: readonly { readonly ressource: IdRessource; readonly chance: number }[] } = {
  pierre: { sur: 5, blocs: 3 },
  autres: [{ ressource: 'argile', chance: 0.05 }, { ressource: 'sable', chance: 0.05 }, { ressource: 'charbon', chance: 0.008 }, { ressource: 'minerai_fer', chance: 0.006 }],
};
/**
 * Chaque réserve à sa place : le frais en bas, le sec en haut. Multiplie le temps où une denrée se garde ; au bas et aux étages, rien ne change. Une
 * réserve au mauvais endroit marche, mais garde moins longtemps.
 */
export const GARDE_A_SA_PLACE = { bonne: { frais: 2, sec: 1.5 }, mauvaise: 0.5 } as const;
export const AU_FRAIS: ReadonlySet<IdRessource> = new Set<IdRessource>(['vin', 'biere', 'legumes', 'legumes_serre', 'fruits', 'raisin', 'viande', 'poisson', 'poisson_fume', 'lait', 'oeufs', 'fromage']);
export const AU_SEC: ReadonlySet<IdRessource> = new Set<IdRessource>(['ble', 'riz', 'farine', 'graines_plants', 'paille', 'fourrage']);
/** Au séchoir, ce sont des herbes : au sec, elles aussi. */
export const HERBES_AU_SEC = 'sechoir_herbes';
/** Le vin s'y bonifie deux fois plus vite ; au grenier, il ne s'y bonifie pas. */
export const VIN_SOUS_TERRE = 2;
/** Dormir sans fenêtre : un peu moins d'entrain au réveil. */
export const SOMMEIL_SOUS_TERRE = 0.02;
/** Un poteau tous les tant de mètres, dans une pièce plus large que cela. */
export const POTEAUX = { ecart: 3.5, large: 5 } as const;
