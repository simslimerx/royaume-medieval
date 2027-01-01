import type { IdRessource } from '../../donnees/ressources';
import type { IdCulture } from '../contrat';

/**
 * Où ranger chaque denrée, et combien de temps elle s'y garde. Aucune logique ici. Allumé avec les cultures (`activerCultures`).
 * Les contenances restent celles des fiches (`src/donnees/meubles.ts`, `mobilier.ts`) : un meuble garde plusieurs denrées, dans une seule contenance.
 */

/** Où est une denrée : par terre dehors, en tas sous un toit, dans un bon meuble, au frais dans un cellier, dans le sac et la caravane du départ, ou dans une aire à ciel ouvert (`aire` : elle s'y garde comme en tas sous un toit). */
export type LieuGarde = 'dehors' | 'abri' | 'meuble' | 'frais' | 'depart' | 'aire';
export const NOMS_LIEUX: Readonly<Record<LieuGarde, string>> = { dehors: 'par terre, dehors', abri: 'en tas, sous un toit', meuble: 'dans un bon meuble', frais: 'au frais, dans un cellier', depart: 'dans le sac ou la caravane du départ', aire: 'dans une case, à ciel ouvert' };
/** Jours où cela se garde : chaque jour en perd une part de tant. `depart` : 0, rien ne s'y perd. */
export type Durees = Readonly<Record<Exclude<LieuGarde, 'depart' | 'aire'>, number>>;
const AN = 48;
/** `tete` : dans l'ordre où conseiller les meubles, du plus modeste au plus grand. */
export interface FicheRangement { durees: Durees; meubles: readonly string[] }
export const RANGEMENT: Readonly<Partial<Record<IdRessource, FicheRangement>>> = {
  ble: { durees: { dehors: 36, abri: 2 * AN, meuble: 8 * AN, frais: 8 * AN }, meubles: ['sacs_grain', 'grenier_pilotis', 'coffre_grain', 'cellier'] },
  riz: { durees: { dehors: 36, abri: 2 * AN, meuble: 8 * AN, frais: 8 * AN }, meubles: ['sacs_grain', 'grenier_pilotis', 'coffre_grain', 'cellier'] },
  farine: { durees: { dehors: 12, abri: AN, meuble: 3 * AN, frais: 3 * AN }, meubles: ['sacs_grain', 'huche_pain', 'grenier_pilotis', 'garde_manger', 'coffre_grain', 'cellier'] },
  graines_plants: { durees: { dehors: 50, abri: 2 * AN, meuble: 8 * AN, frais: 8 * AN }, meubles: ['sacs_grain', 'grenier_pilotis', 'coffre_grain'] },
  pain: { durees: { dehors: 4, abri: 8, meuble: 16, frais: 16 }, meubles: ['huche_pain', 'garde_manger', 'cellier'] },
  legumes: { durees: { dehors: 24, abri: AN, meuble: 2 * AN, frais: 4 * AN }, meubles: ['panier', 'jarre', 'caisse', 'cave_voutee', 'cellier'] },
  legumes_serre: { durees: { dehors: 12, abri: 24, meuble: AN, frais: 2 * AN }, meubles: ['caisse', 'garde_manger', 'cave_voutee', 'cellier'] },
  fruits: { durees: { dehors: 10, abri: 20, meuble: AN, frais: 2 * AN }, meubles: ['panier', 'jarre', 'caisse', 'cave_voutee', 'cellier'] },
  raisin: { durees: { dehors: 10, abri: 20, meuble: AN, frais: 2 * AN }, meubles: ['panier', 'caisse', 'cave_voutee', 'cellier'] },
  // On n'y propose un meuble que si sa fiche accepte la denrée : garde-manger et cellier refusent encore le poisson frais.
  poisson: { durees: { dehors: 3, abri: 5, meuble: 8, frais: 10 }, meubles: ['saloir', 'tonneau', 'fumoir', 'garde_manger', 'cave_voutee', 'cellier'] },
  viande: { durees: { dehors: 5, abri: 10, meuble: 14, frais: 18 }, meubles: ['saloir', 'tonneau', 'fumoir', 'crochets_cheminee', 'garde_manger', 'cave_voutee', 'cellier'] },
  poisson_fume: { durees: { dehors: 10, abri: 30, meuble: 2 * AN, frais: 2 * AN }, meubles: ['saloir', 'fumoir', 'crochets_cheminee', 'garde_manger', 'cave_voutee', 'cellier'] },
  lait: { durees: { dehors: 1, abri: 2, meuble: 4, frais: 6 }, meubles: ['jarre', 'cave_voutee', 'cellier'] },
  oeufs: { durees: { dehors: 5, abri: 8, meuble: 10, frais: 20 }, meubles: ['jarre', 'caisse', 'garde_manger', 'cave_voutee', 'cellier'] },
  fromage: { durees: { dehors: 10, abri: 24, meuble: AN, frais: 2 * AN }, meubles: ['garde_manger', 'cave_voutee', 'cellier'] },
  miel: { durees: { dehors: 50, abri: 4 * AN, meuble: 8 * AN, frais: 8 * AN }, meubles: ['jarre', 'garde_manger', 'cave_voutee', 'cellier'] },
  biere: { durees: { dehors: 12, abri: 24, meuble: 2 * AN, frais: 2 * AN }, meubles: ['tonneau', 'casier_vin', 'garde_manger', 'cave_voutee', 'cellier'] },
  vin: { durees: { dehors: 24, abri: AN, meuble: 8 * AN, frais: 8 * AN }, meubles: ['tonneau', 'casier_vin', 'garde_manger', 'cave_voutee', 'cellier'] },
  // Bouchée, elle ne perd rien nulle part (`perteDe`) : ces durées disent seulement quel meuble préférer.
  vin_bouteille: { durees: { dehors: 8 * AN, abri: 8 * AN, meuble: 8 * AN, frais: 8 * AN }, meubles: ['casier_vin', 'garde_manger', 'cave_voutee', 'cellier'] },
  paille: { durees: { dehors: 50, abri: 4 * AN, meuble: 4 * AN, frais: 4 * AN }, meubles: ['meule_foin', 'caisse'] },
  fourrage: { durees: { dehors: 50, abri: 2 * AN, meuble: 4 * AN, frais: 4 * AN }, meubles: ['meule_foin'] },
  tissu: { durees: { dehors: 24, abri: 4 * AN, meuble: 8 * AN, frais: 8 * AN }, meubles: ['perche_peaux', 'coffre', 'armoire_peaux', 'armoire', 'commode', 'armoire_etoffes', 'armoire_marquetee', 'armoire_apparat'] },
};
/** Au sel, dans la fumée, pendus : certains meubles gardent bien plus longtemps. Du sel au saloir ou au tonneau : plus longtemps encore (`SEL`, `roles.ts`). */
export const SALE: Readonly<Record<string, Readonly<Partial<Record<IdRessource, number>>>>> = {
  saloir: { viande: 2 * AN, poisson: AN },
  tonneau: { viande: 2 * AN, poisson: AN },
  fumoir: { viande: AN, poisson_fume: 2 * AN },
  crochets_cheminee: { viande: 30, poisson_fume: 2 * AN },
  sechoir_herbes: { legumes: 2 * AN },
  armoire_etoffes: { tissu: 12 * AN },
  armoire_apparat: { tissu: 16 * AN },
};
/**
 * Fumer et sécher : une fournée, c'est tant d'unités au plus, tant d'heures et tant de bois. On prend le frais (ou les herbes) dans les tas et les
 * réserves à moins de `rayon` mètres. Le poisson devient du poisson fumé, la viande reste pendue dans la fumée.
 */
export const FOURNEES: Readonly<Record<string, { quoi: 'frais' | 'herbes'; parFournee: number; heures: number; bois: number }>> = {
  fumoir: { quoi: 'frais', parFournee: 6, heures: 1.5, bois: 1 },
  sechoir_herbes: { quoi: 'herbes', parFournee: 5, heures: 0.4, bois: 0 },
};
export const FOURNEE = { rayon: 40, min: 0.25 };
/** Celles que l'on compte parmi les légumes ou le grain se gardent plus ou moins bien que l'ordinaire. */
export const TENUE: Readonly<Partial<Record<IdCulture, number>>> = { raves: 1.25, oignons: 1.5, choux: 0.75, pois: 2, herbes: 1.5, avoine: 0.75 };
/** Meubles où tout est au frais. */
export const AU_FRAIS: readonly string[] = ['cellier', 'cave_voutee', 'depot_pierre', 'depot_marbre'];
/** Rangements sans toit : mieux que par terre, moins bien qu'un vrai meuble. */
export const A_DECOUVERT: readonly string[] = ['aire_depot', 'panier', 'perche_peaux'];
/** Ils étaient là pour le décor, et gardent maintenant quelque chose : ils passent après un rangement où cela tient plus longtemps (`detourne`, `rangement.ts`). */
export const RANGEMENTS_NEUFS: readonly string[] = ['panier', 'tonneau', 'coffre', 'etagere', 'armoire', 'buffet', 'commode', 'cabinet_tiroirs', 'armoire_marquetee', 'armoire_joyaux'];
/** Mètres comptés alors en plus : plus loin que toutes les autres. */
export const DETOUR_NEUF = 1e4;
/** Dans quel lieu garde ce rangement, d'après sa sorte. */
export const lieuDuType = (type: string): 'frais' | 'abri' | 'meuble' => (AU_FRAIS.includes(type) ? 'frais' : A_DECOUVERT.includes(type) ? 'abri' : 'meuble');
/** On marche deux fois plus loin pour une case choisie pour cette chose ; une case libre passe après un rangement fait pour elle. Multiplie la distance. */
export const ATTRAIT_CASES = { choisie: 0.5, libre: 1.3 };
/** Quand il gèle, le froid garde le frais : part de la perte ordinaire. */
export const GEL_GARDE = { gel: 0.1, part: 0.25, quoi: ['poisson', 'viande', 'lait'] as readonly IdRessource[] };
/** Un garde-manger à moins de tant de mètres du feu : le plat s'y garde tant d'heures au lieu de `PLAT_SE_GARDE`. */
export const PLAT_AU_GARDE_MANGER = { types: ['garde_manger', 'cellier', 'cave_voutee'] as readonly string[], rayon: 10, heures: 72 };
/** On prévient quand une denrée perd plus que cela par jour, en unités. */
export const PERTE_A_DIRE = 0.4;
/** En dessous, ce sont des miettes : elles disparaissent. */
export const MIETTES = 0.02;
/** Ce qu'il faudrait ajouter, avec son niveau de richesse. `fiche` : le meuble existe et se pose déjà, mais il ne garde encore rien. */
export const MEUBLES_A_AJOUTER: readonly { nom: string; niveau: number; pour: string; fiche?: string }[] = [];
