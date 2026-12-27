import { COFFRE_ATTENDU } from './commerce';
import type { IdMetier } from '../../donnees/metiers';
import type { Quantites } from '../../donnees/recettes';
import type { IdRessource } from '../../donnees/ressources';

/**
 * Meules et fours (`activerFours`). Aucune logique ici. LE MODÈLE des ateliers qui transforment : un objet posé, une matière, un combustible,
 * une durée, un produit, et mieux avec le bon métier. Pour le pain, la bière ou le tissu : un atelier et ses recettes de plus dans ces tables.
 * À PART de `TRANSFORMATIONS` (`src/donnees/recettes.ts`), qui ne sert qu'aux PRIX : rien ici n'entre dans un prix.
 */

export type IdAtelier = 'meule_charbon' | 'meule_briques' | 'bas_fourneau' | 'four_fondeur';
export interface FicheAtelier {
  nom: string;
  /** « ta meule à charbon ». */
  ton: string;
  feminin: boolean;
  /** Mètres à laisser entre lui et un toit : il couve deux jours, et les étincelles volent. */
  loinDesToits: number;
}
export const ATELIERS: Readonly<Record<IdAtelier, FicheAtelier>> = {
  meule_charbon: { nom: 'Meule à charbon', ton: 'ta meule à charbon', feminin: true, loinDesToits: 4 },
  meule_briques: { nom: 'Meule à briques', ton: 'ta meule à briques', feminin: true, loinDesToits: 4 },
  bas_fourneau: { nom: 'Bas fourneau', ton: 'ton bas fourneau', feminin: false, loinDesToits: 0 },
  four_fondeur: { nom: 'Four de fondeur', ton: 'ton four de fondeur', feminin: false, loinDesToits: 0 },
};

/** Ce que chauffe un panier. Celui de la mine vaut deux fois celui de bois, et coûte deux fois plus. Dans l'ordre où on les brûle. */
export const CHALEUR = { charbon_bois: 1, charbon: 2 } as const satisfies Partial<Record<IdRessource, number>>;
export type Combustible = keyof typeof CHALEUR;
export const COMBUSTIBLES = Object.keys(CHALEUR) as readonly Combustible[];

export interface RecetteFour {
  atelier: IdAtelier;
  /** Ce qu'on touche à l'écran. */
  nom: string;
  materiaux: Quantites;
  /** En paniers de charbon de bois. 0 : le bois de la meule brûle tout seul. */
  chaleur: number;
  /** Heures d'ouvrage pour empiler, couvrir et allumer. */
  ouvrage: number;
  /** Heures au feu. */
  cuisson: number;
  /** Combien de fois il faut y passer pendant la cuisson, et heures chaque fois. */
  visites: number;
  visite: number;
  /** Heures pour l'ouvrir et sortir ce qui est cuit. */
  sortir: number;
  /** Ce qu'en tire un homme du métier, sans négligence. */
  produit: { ressource: IdRessource; quantite: number };
  /** Ceux qui savent le faire. */
  metiers: readonly IdMetier[];
  /** Personne d'autre ne sait l'allumer. */
  metierObligatoire?: true;
  /** Part cassée ou mal cuite quand on n'est pas du métier. */
  casse: number;
}
const meule = (r: Omit<RecetteFour, 'cuisson' | 'visites' | 'visite' | 'sortir' | 'casse'>): RecetteFour => ({ ...r, cuisson: 48, visites: 3, visite: 0.5, sortir: 1, casse: 0.2 });
/** Un jour, et beaucoup de soufflet. Il perd déjà du métal dans les scories : n'importe qui en tire autant, plus lentement. */
const bas = (nom: string, materiaux: Quantites, chaleur: number, ressource: IdRessource, quantite: number): RecetteFour =>
  ({ atelier: 'bas_fourneau', nom, materiaux, chaleur, ouvrage: 2, cuisson: 24, visites: 3, visite: 1, sortir: 0.5, produit: { ressource, quantite }, metiers: ['fondeur'], casse: 0 });
const grand = (nom: string, materiaux: Quantites, chaleur: number, ressource: IdRessource, quantite: number, plus: Partial<RecetteFour> = {}): RecetteFour =>
  ({ atelier: 'four_fondeur', nom, materiaux, chaleur, ouvrage: 1.5, cuisson: 12, visites: 1, visite: 1, sortir: 0.5, produit: { ressource, quantite }, metiers: ['fondeur'], metierObligatoire: true, casse: 0, ...plus });

/** Les clés s'écrivent dans la sauvegarde : on ne les renomme pas. */
export const RECETTES_FOUR = {
  charbon_bois: meule({ atelier: 'meule_charbon', nom: 'Charbon de bois', materiaux: { bois: 12 }, chaleur: 0, ouvrage: 2, produit: { ressource: 'charbon_bois', quantite: 26 }, metiers: ['charbonnier'] }),
  // Mêmes quantités que les recettes des prix.
  briques: meule({ atelier: 'meule_briques', nom: 'Briques', materiaux: { argile: 12, bois: 6 }, chaleur: 0, ouvrage: 3, produit: { ressource: 'briques', quantite: 12 }, metiers: ['tuilier', 'potier'] }),
  tuiles: meule({ atelier: 'meule_briques', nom: 'Tuiles', materiaux: { argile: 12, bois: 8 }, chaleur: 0, ouvrage: 4, produit: { ressource: 'tuiles', quantite: 12 }, metiers: ['tuilier', 'potier'] }),
  chaux: meule({ atelier: 'meule_briques', nom: 'Chaux', materiaux: { calcaire: 8 }, chaleur: 8, ouvrage: 3, produit: { ressource: 'chaux', quantite: 8 }, metiers: ['chaufournier', 'macon'] }),

  // Quatre minerais de fer pour une barre, au lieu de trois ; quatre et demi pour les autres, au lieu de quatre.
  bas_fer: bas('Fer', { minerai_fer: 12 }, 3, 'fer', 3),
  bas_cuivre: bas('Cuivre', { minerai_cuivre: 18 }, 2, 'cuivre', 4),
  bas_etain: bas('Étain', { minerai_etain: 18 }, 2, 'etain', 4),
  bas_plomb: bas('Plomb', { minerai_plomb: 18 }, 2, 'plomb', 4),

  fer: grand('Fer', { minerai_fer: 12 }, 3, 'fer', 4),
  cuivre: grand('Cuivre', { minerai_cuivre: 16 }, 2, 'cuivre', 4),
  etain: grand('Étain', { minerai_etain: 16 }, 2, 'etain', 4),
  plomb: grand('Plomb', { minerai_plomb: 16 }, 2, 'plomb', 4),
  argent: grand('Argent', { minerai_argent: 16 }, 4, 'argent', 2),
  or: grand('Or', { minerai_or: 24 }, 4, 'or', 2),
  // Deux fois les recettes des prix, où un charbon de la mine compte pour deux.
  bronze: grand('Bronze', { cuivre: 8, etain: 2 }, 4, 'bronze', 10),
  acier: grand('Acier', { fer: 6 }, 16, 'acier', 6, { cuisson: 24, visites: 2, metiers: ['fondeur', 'forgeron'] }),
} as const satisfies Record<string, RecetteFour>;
export type IdRecetteFour = keyof typeof RECETTES_FOUR;
export const IDS_RECETTES_FOUR = Object.keys(RECETTES_FOUR) as readonly IdRecetteFour[];

/** Tenir un feu couvert : boucher les trous de la meule, souffler au four. */
export const SURVEILLER = {
  /** Part de la fournée perdue si personne n'y passe jamais. */
  perte: 0.3,
  /** Le feu couve encore tant d'heures après la cuisson si quelqu'un doit y passer : allumé le soir, il attend le matin. */
  sursis: 12,
  /** On prévient quand une visite a tant d'heures de retard. */
  alerte: 4,
};
/** Fournées que l'on peut demander à la suite. */
export const ENCORE_MAX = 9;

/** Une pierre fine se dégrossit à terre, là où sont les brutes : ni four, ni établi. */
export interface RecettePierre { brute: IdRessource; nombre: number; heures: number }
export const PIERRES = {
  lapis_lazuli: { brute: 'lapis_brut', nombre: 6, heures: 4 },
  emeraude: { brute: 'emeraude_brute', nombre: 12, heures: 4 },
  diamant: { brute: 'diamant_brut', nombre: 23, heures: 4 },
} as const satisfies Partial<Record<IdRessource, RecettePierre>>;
export type IdPierre = keyof typeof PIERRES;
export const IDS_PIERRES = Object.keys(PIERRES) as readonly IdPierre[];
export const METIERS_PIERRES: readonly IdMetier[] = ['orfevre', 'tailleur_pierre'];
export const PIERRES_MAX = 99;

/**
 * Où vont les minéraux (décision du créateur) : le minerai au parc, le charbon à l'appentis, les barres au râtelier, les gemmes à l'écrin. Ce que
 * chacun garde est dans sa fiche. Le chiffre multiplie la distance : on marche plus loin pour les mettre à leur place.
 */
export const RANGEMENTS_MINERAUX: Readonly<Record<string, number>> = { appentis_charbon: 0.1, parc_minerai: 0.15, ratelier_barres: 0.15, ecrin_gemmes: 0.15 };
/** Fours allumés, une caisse garde aussi les barres. Éteints, le fer reste à terre comme avant. */
export const BARRES: readonly IdRessource[] = ['fer', 'cuivre', 'etain', 'plomb', 'bronze', 'acier'];
export const CAISSE_A_BARRES = 'caisse';

/** Où trouver ce qui manque, après deux points, fours allumés. Le bois, l'argile : `OU_TROUVER`. Pour les deux à la fois : `ouTrouver` (`fours.ts`). */
export const D_OU_VIENT: Readonly<Partial<Record<IdRessource, string>>> = {
  briques: 'cuis-en dans une meule à briques, avec de l’argile et du bois', tuiles: 'cuis-en dans une meule à briques, avec de l’argile et du bois', chaux: 'cuis du calcaire dans une meule à briques', charbon_bois: 'fais-en dans une meule à charbon, avec du bois',
  calcaire: 'ouvre une carrière dans un massif de calcaire', minerai_fer: 'un mineur en trouve sous la montagne', minerai_cuivre: 'un mineur en trouve plus bas sous la montagne', minerai_etain: 'un mineur en trouve plus bas sous la montagne',
  minerai_plomb: 'un mineur en trouve plus bas sous la montagne', minerai_argent: 'il faut creuser profond sous la montagne', minerai_or: 'il faut creuser très profond sous la montagne',
  bois_precieux: 'le marchand en apporte une fois par saison', cuir: 'le marchand en apporte une fois par saison',
  ...(Object.fromEntries(COFFRE_ATTENDU.map(([r]) => [r, 'le marchand en apporte de temps en temps'])) as Partial<Record<IdRessource, string>>),
  cuivre: 'fonds d’abord du minerai de cuivre', etain: 'fonds d’abord du minerai d’étain', fer: 'fonds d’abord du minerai de fer',
};
