import { COFFRE_ATTENDU } from './commerce';
import type { IdMetier } from '../../donnees/metiers';
import { BIJOUX, IDS_BIJOUX, IDS_MONTURES, type IdBijou, type IdMonture, MONTURES, type Quantites, RECETTES_MEUBLES } from '../../donnees/recettes';
import { type IdRessource, PIECES_DU_LINGOT } from '../../donnees/ressources';
import type { IdCulture } from '../contrat';

/**
 * Meules et fours (`activerFours`). Aucune logique ici. LE MODÈLE des ateliers qui transforment : un objet posé, une matière, un combustible,
 * une durée, un produit, et mieux avec le bon métier. Pour le pain, la bière ou le tissu : un atelier et ses recettes de plus dans ces tables.
 * À PART de `TRANSFORMATIONS` (`src/donnees/recettes.ts`), qui ne sert qu'aux PRIX : rien ici n'entre dans un prix.
 */

export type IdAtelier = 'meule_charbon' | 'meule_briques' | 'bas_fourneau' | 'four_fondeur' | 'cuve_tanneur' | 'rouet' | 'egouttoir' | 'moule_chandelles'
  | 'meule_bras' | 'moulin_eau' | 'moulin_vent' | 'four_banal' | 'cuve_biere' | 'metier_tisser' | 'four_potier' | 'enclume' | 'metier_tapisserie' | 'banc_polisseur'
  | 'four_verrier' | 'petite_serre' | 'grande_serre' | 'table_couture' | 'pupitre_copiste' | 'etabli_orfevre' | 'pressoir';
/** Les mots d'un atelier sans feu : ce que l'on y fait, et ce que l'on en sort. Absents : ceux d'un four. */
export interface MotsAtelier {
  /** Un tour d'ouvrage : « une cuvée ». */
  tour: string;
  /** Pendant l'attente : « Dans la cuve ». Absent : tout se fait à la main, d'un trait. */
  attente?: string;
  /** Une fois tout apporté : « Tout est là : il reste à mettre les peaux à tremper. » */
  commencer: string;
  /** « il reste à sortir les cuirs ». */
  sortir: string;
  /** Ce que fait qui y passe pendant l'attente : « remuer les peaux ». */
  passer?: string;
  /** Lancé : ce qu'il fera. */
  lance: string;
}
export interface FicheAtelier {
  nom: string;
  /** « ta meule à charbon ». */
  ton: string;
  feminin: boolean;
  /** Mètres à laisser entre lui et un toit : il couve deux jours, et les étincelles volent. */
  loinDesToits: number;
  /** Pourquoi, quand ce n'est pas le feu. */
  raisonDesToits?: string;
  /** Un meuble, à poser dans une pièce couverte. Absent : dehors. */
  dedans?: true;
  /** Mètres au plus jusqu'à l'eau (puits ou rive), ou jusqu'à un feu de la maison ; et pourquoi ce feu. */
  eau?: number;
  feu?: number;
  raisonDuFeu?: string;
  /** Sa roue doit tremper : tant de mètres du centre, du côté droit. Elle s'arrête quand l'eau gèle. */
  roue?: number;
  /** Il lui faut du vent : aucun arbre à moins de tant de mètres. */
  vent?: number;
  /** Qui a le métier le fait marcher tout seul, sans un ordre, tant qu'il y a de quoi (`SEULS`). */
  seul?: true;
  mots?: MotsAtelier;
}
const MOUDRE: MotsAtelier = { tour: 'une mouture', attente: 'Le moulin tourne', commencer: 'il reste à remplir la trémie', sortir: 'il reste à ensacher la farine', passer: 'remplir la trémie', lance: 'il y porte le blé, puis la meule tourne toute seule' };
/** Une serre : on sème, cela pousse, on arrose, on récolte. */
const SOUS_VERRE: MotsAtelier = { tour: 'une culture', attente: 'Ça pousse', commencer: 'il reste à semer', sortir: 'il reste à récolter', passer: 'arroser', lance: 'il y porte ce qu’il faut, puis il sème' };
export const ATELIERS: Readonly<Record<IdAtelier, FicheAtelier>> = {
  meule_charbon: { nom: 'Meule à charbon', ton: 'ta meule à charbon', feminin: true, loinDesToits: 4 },
  meule_briques: { nom: 'Meule à briques', ton: 'ta meule à briques', feminin: true, loinDesToits: 4 },
  bas_fourneau: { nom: 'Bas fourneau', ton: 'ton bas fourneau', feminin: false, loinDesToits: 0 },
  four_fondeur: { nom: 'Four de fondeur', ton: 'ton four de fondeur', feminin: false, loinDesToits: 0 },
  // Les ateliers de l'élevage (chapitre 5, lot 3).
  cuve_tanneur: {
    nom: 'Cuve de tanneur', ton: 'ta cuve de tanneur', feminin: true, loinDesToits: 12, raisonDesToits: 'à cause de l’odeur', eau: 40, seul: true,
    mots: { tour: 'une cuvée', attente: 'Dans la cuve', commencer: 'il reste à mettre les peaux à tremper', sortir: 'il reste à sortir les cuirs', passer: 'remuer les peaux', lance: 'il y porte ce qu’il faut, puis il met les peaux à tremper' },
  },
  rouet: { nom: 'Rouet', ton: 'ton rouet', feminin: false, loinDesToits: 0, dedans: true, seul: true, mots: { tour: 'un tour', commencer: 'il reste à filer', sortir: 'il reste à ranger le fil', lance: 'il y porte la laine, puis il file' } },
  egouttoir: {
    nom: 'Égouttoir à fromage', ton: 'ton égouttoir', feminin: false, loinDesToits: 0, dedans: true, seul: true,
    mots: { tour: 'un tour', attente: 'Il s’égoutte', commencer: 'il reste à cailler le lait', sortir: 'il reste à démouler les fromages', passer: 'retourner les fromages', lance: 'il y porte le lait, puis il le caille' },
  },
  moule_chandelles: { nom: 'Moule à chandelles', ton: 'ton moule à chandelles', feminin: false, loinDesToits: 0, dedans: true, feu: 8, raisonDuFeu: 'pour fondre le suif', seul: true, mots: { tour: 'un tour', commencer: 'il reste à fondre et à couler', sortir: 'il reste à démouler', lance: 'il y porte ce qu’il faut, puis il coule les chandelles' } },
  // Les ateliers du village (chapitre 5, lot A6).
  meule_bras: { nom: 'Meule à bras', ton: 'ta meule à bras', feminin: true, loinDesToits: 0, dedans: true, seul: true, mots: { tour: 'un tour', commencer: 'il reste à moudre', sortir: 'il reste à ramasser la farine', lance: 'il y porte le blé, puis il moud' } },
  moulin_eau: { nom: 'Moulin à eau', ton: 'ton moulin', feminin: false, loinDesToits: 0, roue: 2.2, seul: true, mots: MOUDRE },
  moulin_vent: { nom: 'Moulin à vent', ton: 'ton moulin', feminin: false, loinDesToits: 0, vent: 15, seul: true, mots: MOUDRE },
  four_banal: { nom: 'Four du village', ton: 'ton four', feminin: false, loinDesToits: 2, seul: true, mots: { tour: 'une fournée', attente: 'Au four', commencer: 'il reste à pétrir et à enfourner', sortir: 'il reste à sortir les miches', passer: 'regarder le pain', lance: 'il y porte la farine et le bois, puis il pétrit' } },
  cuve_biere: { nom: 'Cuve à bière', ton: 'ta cuve à bière', feminin: true, loinDesToits: 0, dedans: true, seul: true, mots: { tour: 'un brassin', attente: 'La bière repose', commencer: 'il reste à brasser', sortir: 'il reste à remplir les tonnelets', passer: 'goûter la bière', lance: 'il y porte le blé et le bois, puis il brasse' } },
  metier_tisser: { nom: 'Métier à tisser', ton: 'ton métier à tisser', feminin: false, loinDesToits: 0, dedans: true, seul: true, mots: { tour: 'une toile', commencer: 'il reste à tisser', sortir: 'il reste à plier la toile', lance: 'il y porte la laine, le fil ou le lin, puis il tisse' } },
  // Chapitre 6 : la couture.
  table_couture: { nom: 'Table de couture', ton: 'ta table de couture', feminin: true, loinDesToits: 0, dedans: true, seul: true, mots: { tour: 'un habit', commencer: 'il reste à couper et à coudre', sortir: 'il reste à plier l’habit', lance: 'il y porte ce qu’il faut, puis il coud' } },
  four_potier: { nom: 'Four de potier', ton: 'ton four de potier', feminin: false, loinDesToits: 4, seul: true, mots: { tour: 'une fournée', attente: 'Au feu', commencer: 'il reste à tourner les pots et à les enfourner', sortir: 'il reste à sortir les pots', passer: 'nourrir le feu', lance: 'il y porte l’argile et le bois, puis il tourne les pots' } },
  // Le vin (chapitre 6). La cuve du pressoir : le jus y travaille tout seul, on y passe deux fois enfoncer le marc.
  pressoir: { nom: 'Pressoir', ton: 'ton pressoir', feminin: false, loinDesToits: 0, seul: true, mots: { tour: 'une cuvée', attente: 'Le vin se fait dans la cuve', commencer: 'il reste à fouler et à presser', sortir: 'il reste à remplir les tonnelets', passer: 'enfoncer le marc', lance: 'il y porte le raisin, puis il foule et il presse' } },
  // Des choses que l'on avait déjà, et qui servent maintenant : rien n'y commence sans un ordre, pour ne pas prendre le fer ni le fil de qui les gardait.
  enclume: { nom: 'Enclume', ton: 'ton enclume', feminin: false, loinDesToits: 0, feu: 4, raisonDuFeu: 'pour chauffer le fer', mots: { tour: 'une tournée', commencer: 'il reste à forger les clous', sortir: 'il reste à ramasser les clous', lance: 'il y porte le fer et le charbon, puis il forge' } },
  metier_tapisserie: { nom: 'Métier à tapisser', ton: 'ton métier à tapisser', feminin: false, loinDesToits: 0, dedans: true, mots: { tour: 'une tapisserie', commencer: 'il reste à tisser le dessin', sortir: 'il reste à la décrocher', lance: 'il y porte le fil et la teinture, puis il tisse le dessin' } },
  // Chapitre 6.
  four_verrier: { nom: 'Four de verrier', ton: 'ton four de verrier', feminin: false, loinDesToits: 4, seul: true, mots: { tour: 'une fournée', attente: 'Au feu', commencer: 'il reste à enfourner le sable et à souffler', sortir: 'il reste à sortir ce qui a refroidi', passer: 'nourrir le feu', lance: 'il y porte le sable et le charbon, puis il fond le verre' } },
  // Elles étaient là pour le décor. Comme l'enclume : rien n'y commence sans un ordre, pour ne pas prendre les graines ni le charbon de qui les avait posées. Ni gel, ni gelée, ni paille à étendre.
  petite_serre: { nom: 'Petite serre', ton: 'ta serre', feminin: true, loinDesToits: 0, mots: SOUS_VERRE },
  grande_serre: { nom: 'Grande serre', ton: 'ta grande serre', feminin: true, loinDesToits: 0, mots: SOUS_VERRE },
  banc_polisseur: { nom: 'Banc de polisseur', ton: 'ton banc de polisseur', feminin: false, loinDesToits: 0, seul: true, mots: { tour: 'un tour', commencer: 'il reste à polir', sortir: 'il reste à ramasser les dalles', lance: 'il y porte le marbre, puis il le polit' } },
  // Chapitre 6.
  pupitre_copiste: { nom: 'Pupitre de copiste', ton: 'ton pupitre', feminin: false, loinDesToits: 0, dedans: true, seul: true, mots: { tour: 'un livre', commencer: 'il reste à écrire et à relier', sortir: 'il reste à ranger le livre', lance: 'il y porte les peaux et le cuir, puis il écrit' } },
  // Rien n'y commence sans un ordre : l'or et les pierres servent aussi aux beaux meubles.
  etabli_orfevre: { nom: 'Établi d’orfèvre', ton: 'ton établi d’orfèvre', feminin: false, loinDesToits: 0, dedans: true, feu: 8, raisonDuFeu: 'pour fondre l’or et l’argent', mots: { tour: 'un ouvrage', commencer: 'il reste à s’y mettre', sortir: 'il reste à ranger l’ouvrage', lance: 'il y porte le métal et les pierres, puis il s’y met' } },
};
/** Ce que l'on n'entame jamais de soi-même, sans un ordre du joueur : de quoi faire encore un lit, un banc ou un canapé (8 toisons au plus), et un feu. */
export const SEULS: { readonly garde: Quantites; /** Un tour d'avance pour chaque atelier, jamais plus. */ readonly heures: readonly [number, number]; /** Seaux avec lesquels un fromager commence. */ readonly lait: number; /** Paniers de raisin avec lesquels on commence à remplir le pressoir. */ readonly raisin: number } = { garde: { laine: 8, suif: 1, peaux: 2, bois: 12 }, heures: [6, 18], lait: 0.5, raisin: 0.5 };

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
  /** Le produit se compte à tant près. Absent : à l'unité. */
  pas?: number;
  /** Ce que l'on garde de plus que d'ordinaire avant de s'y mettre sans un ordre (`SEULS`). */
  garde?: Quantites;
  /** Jamais commencée sans un ordre du joueur. */
  surOrdre?: true;
  /** Le produit vient de cette culture : le garde-manger le saura (`entrer`, `garde-manger.ts`). */
  culture?: IdCulture;
  /** Personne ne la commence de lui-même : il faut un ordre, ou une quantité à garder qui manque (`production.ts`). */
  jamaisSeule?: true;
  /** « famille/identifiant » de `NIVEAUX_OBJETS` : elle attend ce niveau, si les niveaux sont allumés. */
  ouvre?: string;
  /** Une façon de faire d'avant : ce qui est commencé ou commandé ainsi se finit, mais on ne la propose plus et rien ne s'y commence. Sa clé reste pour toujours. */
  ancienne?: true;
  /** Il lui faut plusieurs pièces de ce même atelier : s'il en manque plus d'une, on les propose ensemble (« Le tout »). */
  ensemble?: true;
  /** Elle se fait à côté de l'atelier, pas dedans : elle n'attend pas l'ouvrage qui l'occupe, et ne le fait pas attendre. Un seul à la fois de chaque côté. Ce qu'il reste à faire une fois tout apporté : « il reste à remplir les bouteilles ». */
  aCote?: string;
  /** Ce qu'elle prend dans la bourse, à la commande. Gardées pour elle jusqu'au bout de la cuisson : y renoncer, ou perdre le four, les rend (`lingots.ts`). */
  pieces?: number;
  /** Si le four disparaît pendant la cuisson, sa matière se retrouve à terre ; seul le charbon est perdu. */
  rendue?: true;
  /** Apportée par la mise à jour des maisons : elle n'existe que si elles sont allumées (`simulation.demeures`). */
  maisons?: true;
  /** Elle donne un meuble tout fait, mis en réserve sous le toit, et non une matière. */
  meuble?: string;
}
const meule = (r: Omit<RecetteFour, 'cuisson' | 'visites' | 'visite' | 'sortir' | 'casse'>): RecetteFour => ({ ...r, cuisson: 48, visites: 3, visite: 0.5, sortir: 1, casse: 0.2 });
/** Un jour, et beaucoup de soufflet. Il perd déjà du métal dans les scories : n'importe qui en tire autant, plus lentement. */
const bas = (nom: string, materiaux: Quantites, chaleur: number, ressource: IdRessource, quantite: number): RecetteFour =>
  ({ atelier: 'bas_fourneau', nom, materiaux, chaleur, ouvrage: 2, cuisson: 24, visites: 3, visite: 1, sortir: 0.5, produit: { ressource, quantite }, metiers: ['fondeur'], casse: 0 });
const grand = (nom: string, materiaux: Quantites, chaleur: number, ressource: IdRessource, quantite: number, plus: Partial<RecetteFour> = {}): RecetteFour =>
  ({ atelier: 'four_fondeur', nom, materiaux, chaleur, ouvrage: 1.5, cuisson: 12, visites: 1, visite: 1, sortir: 0.5, produit: { ressource, quantite }, metiers: ['fondeur'], metierObligatoire: true, casse: 0, ...plus });

/** Une pierre fine se dégrossit à terre, là où sont les brutes : ni four, ni établi. Ou à l'établi d'orfèvre, mêmes quantités et mêmes heures (`RECETTES_FOUR.taille_lapis`). */
export interface RecettePierre { brute: IdRessource; nombre: number; heures: number }
export const PIERRES = {
  lapis_lazuli: { brute: 'lapis_brut', nombre: 6, heures: 4 },
  emeraude: { brute: 'emeraude_brute', nombre: 12, heures: 4 },
  diamant: { brute: 'diamant_brut', nombre: 23, heures: 4 },
} as const satisfies Partial<Record<IdRessource, RecettePierre>>;
export type IdPierre = keyof typeof PIERRES;
export const IDS_PIERRES = Object.keys(PIERRES) as readonly IdPierre[];
/** Un bijou à la fois : les quantités de la recette qui fixe son prix, et dix heures par jour d'ouvrage. Il s'ouvre à son niveau (`NIVEAUX_OBJETS.bijou`). */
const joyau = (id: IdBijou): RecetteFour =>
  ({ atelier: 'etabli_orfevre', nom: BIJOUX[id].nom, materiaux: BIJOUX[id].materiaux, chaleur: 0, ouvrage: BIJOUX[id].jours * 10, cuisson: 0, visites: 0, visite: 0, sortir: 0, produit: { ressource: id, quantite: 1 }, metiers: ['orfevre'], metierObligatoire: true, casse: 0, ouvre: `bijou/${id}` });
/** Combien de montures pour chaque bijou à pierre. Les pierres, et le total des heures, sont ceux de `BIJOUX` : rien ne coûte plus qu'avant, on le fait en deux fois. */
export const MONTAGES = {
  bijoux_diademe_lapis: ['monture_cercle_argent', 1], bijoux: ['monture_anneau', 1], bijoux_collier_lapis: ['monture_chaine', 2], bijoux_emeraude: ['monture_chaine', 1],
  bijoux_bracelet_emeraude: ['monture_cercle_or', 2], bijoux_couronne: ['monture_cercle_or', 3], bijoux_diamant: ['monture_cercle_or', 1],
} as const satisfies Partial<Record<IdBijou, readonly [IdMonture, number]>>;
/** La monture, puis la pierre : il reste à sertir. */
const monte = (id: keyof typeof MONTAGES): RecetteFour => {
  const [monture, n] = MONTAGES[id];
  const pierres = Object.fromEntries(Object.entries(BIJOUX[id].materiaux).filter(([x]) => Object.hasOwn(PIERRES, x))) as Quantites;
  return { ...joyau(id), materiaux: { [monture]: n, ...pierres }, ouvrage: BIJOUX[id].jours * 10 - n * MONTURES[monture].jours * 10, ensemble: true };
};
/** D'un trait, comme avant les montures : pour finir ce qu'une partie a déjà commencé ou commandé. */
const dUnTrait = (id: keyof typeof MONTAGES): RecetteFour => ({ ...joyau(id), ancienne: true });
const pieceDOrfevre = (ressource: IdRessource, nom: string, materiaux: Quantites, ouvrage: number, ouvre: string): RecetteFour =>
  ({ atelier: 'etabli_orfevre', nom, materiaux, chaleur: 0, ouvrage, cuisson: 0, visites: 0, visite: 0, sortir: 0, produit: { ressource, quantite: 1 }, metiers: ['orfevre'], metierObligatoire: true, casse: 0, ouvre });
/** Elle paraît avec le premier bijou qui s'en sert. */
const monture = (id: IdMonture, premier: IdBijou): RecetteFour => pieceDOrfevre(id, MONTURES[id].nom, MONTURES[id].materiaux, MONTURES[id].jours * 10, `bijou/${premier}`);
const taille = (id: IdPierre, nom: string): RecetteFour => pieceDOrfevre(id, nom, { [PIERRES[id].brute]: PIERRES[id].nombre }, PIERRES[id].heures, `matiere/${id}`);
/** La meule tourne toute seule un jour durant : on ne fait que remplir la trémie et ensacher. */
const moulin = (atelier: IdAtelier): RecetteFour => ({ atelier, nom: 'Farine', materiaux: { ble: 16 }, chaleur: 0, ouvrage: 1, cuisson: 20, visites: 1, visite: 0.5, sortir: 0.5, produit: { ressource: 'farine', quantite: 4 }, metiers: ['meunier'], casse: 0.2, garde: { ble: 24 } });

/**
 * Une culture sous serre (chapitre 6), en toute saison : douze jours sans feu, huit si l'on chauffe. `n` : trois fois plus dans la grande, pour deux fois et demie l'ouvrage. Les légumes suivent la recette
 * qui fixe leur prix (graines, charbon) ; les herbes vont avec les légumes, comme celles des champs, et servent aux plats du cuisinier.
 */
const sousSerre = (atelier: 'petite_serre' | 'grande_serre', quoi: 'legumes' | 'herbes', chaleur = 0): RecetteFour => {
  const [n, k] = atelier === 'petite_serre' ? [1, 1] : [3, 2.5];
  const base = { atelier, cuisson: chaleur ? 192 : 288, chaleur: chaleur * n, visites: 4, metiers: ['jardinier'] as const, casse: 0.25 };
  return quoi === 'legumes'
    ? { ...base, nom: chaleur ? 'Légumes, serre chauffée' : 'Légumes', materiaux: { graines_plants: 4 * n }, ouvrage: 8 * k, visite: 2 * k, sortir: 4 * k, produit: { ressource: 'legumes_serre', quantite: 8 * n } }
    // Sur ordre seulement : ce ne sont que des légumes dans les comptes, et « garder des légumes » ne doit pas faire pousser du persil.
    : { ...base, nom: 'Herbes', materiaux: { graines_plants: 3 * n }, ouvrage: 5 * k, visite: 0.5 * k, sortir: 3 * k, produit: { ressource: 'legumes', quantite: 4 * n }, culture: 'herbes', surOrdre: true };
};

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

  // Le lingot d'or : mille pièces, ou huit pépites. Jamais sans un ordre : personne ne fond la bourse du joueur de lui-même.
  lingot_pieces: grand('Lingot de pièces', {}, 2, 'lingot_or', 1, { pieces: PIECES_DU_LINGOT, surOrdre: true, rendue: true, maisons: true }),
  lingot_pepites: grand('Lingot de pépites', { or: 8 }, 2, 'lingot_or', 1, { surOrdre: true, rendue: true, maisons: true }),

  // Chapitre 5. Les heures d'ouvrage en tout : 5 pour les cuirs, 6 pour le fil, 3 pour le fromage, 1,5 pour les chandelles. Les prix ne lisent rien ici.
  cuir: { atelier: 'cuve_tanneur', nom: 'Cuir', materiaux: { peaux: 4, bois: 2 }, chaleur: 0, ouvrage: 3.5, cuisson: 96, visites: 2, visite: 0.5, sortir: 0.5, produit: { ressource: 'cuir', quantite: 4 }, metiers: ['tanneur'], casse: 0.25 },
  fil: { atelier: 'rouet', nom: 'Fil de laine', materiaux: { laine: 8 }, chaleur: 0, ouvrage: 6, cuisson: 0, visites: 0, visite: 0, sortir: 0, produit: { ressource: 'fil', quantite: 10 }, metiers: ['fileuse'], casse: 0.2 },
  fromage: { atelier: 'egouttoir', nom: 'Fromage', materiaux: { lait: 6 }, chaleur: 0, ouvrage: 2, cuisson: 48, visites: 1, visite: 0.5, sortir: 0.5, produit: { ressource: 'fromage', quantite: 2 }, metiers: ['fromager', 'eleveur'], casse: 0.2, pas: 0.1 },
  chandelles_suif: { atelier: 'moule_chandelles', nom: 'Chandelles de suif', materiaux: { suif: 4, laine: 1 }, chaleur: 0, ouvrage: 1.5, cuisson: 0, visites: 0, visite: 0, sortir: 0, produit: { ressource: 'bougies', quantite: 8 }, metiers: ['cirier'], casse: 0.25 },
  chandelles_cire: { atelier: 'moule_chandelles', nom: 'Bougies de cire', materiaux: { cire: 2, laine: 1 }, chaleur: 0, ouvrage: 1.5, cuisson: 0, visites: 0, visite: 0, sortir: 0, produit: { ressource: 'bougies', quantite: 8 }, metiers: ['cirier'], casse: 0.25, surOrdre: true },

  // Les ateliers du village : exactement les quantités des recettes qui fixent les prix (table A13 de la conception). Heures : dix par jour d'ouvrage.
  farine_bras: { atelier: 'meule_bras', nom: 'Farine', materiaux: { ble: 4 }, chaleur: 0, ouvrage: 3, cuisson: 0, visites: 0, visite: 0, sortir: 0, produit: { ressource: 'farine', quantite: 1 }, metiers: ['meunier'], casse: 0, garde: { ble: 24 } },
  farine_eau: moulin('moulin_eau'),
  farine_vent: moulin('moulin_vent'),
  pain: { atelier: 'four_banal', nom: 'Pain', materiaux: { farine: 2, bois: 2 }, chaleur: 0, ouvrage: 6, cuisson: 8, visites: 1, visite: 0.5, sortir: 0.5, produit: { ressource: 'pain', quantite: 20 }, metiers: ['boulanger'], casse: 0.2 },
  biere: { atelier: 'cuve_biere', nom: 'Bière', materiaux: { ble: 12, bois: 4 }, chaleur: 0, ouvrage: 18, cuisson: 96, visites: 1, visite: 0.5, sortir: 1.5, produit: { ressource: 'biere', quantite: 8 }, metiers: ['brasseur'], casse: 0.2, garde: { ble: 60 } },
  vin: { atelier: 'pressoir', nom: 'Vin', materiaux: { raisin: 16 }, chaleur: 0, ouvrage: 17.5, cuisson: 96, visites: 2, visite: 0.5, sortir: 1.5, produit: { ressource: 'vin', quantite: 8 }, metiers: ['vigneron'], casse: 0.25 },
  // Un tonnelet remplit quatre bouteilles. À côté de la cuve : ni le raisin qui attend, ni le vin qui se fait ne l'arrêtent. Sur ordre, ou pour une quantité à garder.
  vin_bouteille: { atelier: 'pressoir', nom: 'Vin en bouteilles', materiaux: { vin: 1, bouteilles: 4 }, chaleur: 0, ouvrage: 1.5, cuisson: 0, visites: 0, visite: 0, sortir: 0, produit: { ressource: 'vin_bouteille', quantite: 4 }, metiers: ['vigneron'], casse: 0.25, jamaisSeule: true, aCote: 'il reste à les remplir et à les boucher' },
  // Le fil d'abord, s'il y en a : le plus long est fait, et il ne sert encore qu'à cela.
  tissu_fil: { atelier: 'metier_tisser', nom: 'Tissu de fil', materiaux: { fil: 4 }, chaleur: 0, ouvrage: 7, cuisson: 0, visites: 0, visite: 0, sortir: 0, produit: { ressource: 'tissu', quantite: 4 }, metiers: ['tisserand'], casse: 0.2 },
  tissu_laine: { atelier: 'metier_tisser', nom: 'Tissu de laine', materiaux: { laine: 4 }, chaleur: 0, ouvrage: 10, cuisson: 0, visites: 0, visite: 0, sortir: 0, produit: { ressource: 'tissu', quantite: 4 }, metiers: ['tisserand'], casse: 0.2 },
  tissu_lin: { atelier: 'metier_tisser', nom: 'Toile de lin', materiaux: { lin: 4 }, chaleur: 0, ouvrage: 10, cuisson: 0, visites: 0, visite: 0, sortir: 0, produit: { ressource: 'tissu', quantite: 4 }, metiers: ['tisserand'], casse: 0.2 },
  // Les tapis (chapitre 6) : la recette qui fixe le prix ; et une autre, toute de laine, pour qui n'a pas de teinture. Ni l'une ni l'autre ne se commence toute seule : la laine irait toute là.
  tapis: { atelier: 'metier_tisser', nom: 'Tapis', materiaux: { tissu: 3, laine: 3, teinture: 1 }, chaleur: 0, ouvrage: 20, cuisson: 0, visites: 0, visite: 0, sortir: 0, produit: { ressource: 'tapis', quantite: 3 }, metiers: ['tisserand'], casse: 0.2, jamaisSeule: true },
  tapis_laine: { atelier: 'metier_tisser', nom: 'Tapis tout en laine', materiaux: { laine: 10 }, chaleur: 0, ouvrage: 24, cuisson: 0, visites: 0, visite: 0, sortir: 0, produit: { ressource: 'tapis', quantite: 3 }, metiers: ['tisserand'], casse: 0.2, jamaisSeule: true },
  poterie: { atelier: 'four_potier', nom: 'Pots', materiaux: { argile: 8, bois: 4 }, chaleur: 0, ouvrage: 18, cuisson: 24, visites: 2, visite: 0.5, sortir: 1, produit: { ressource: 'poterie', quantite: 16 }, metiers: ['potier'], casse: 0.2 },
  // La couture (chapitre 6) : les recettes qui fixent les prix, un habit à la fois. Qui n'est pas tailleur n'y perd rien : il va seulement moins vite.
  vetements: { atelier: 'table_couture', nom: 'Vêtements', materiaux: { tissu: 2 }, chaleur: 0, ouvrage: 10, cuisson: 0, visites: 0, visite: 0, sortir: 0, produit: { ressource: 'vetements', quantite: 1 }, metiers: ['tailleur'], casse: 0, ouvre: 'habit/vetements', garde: { tissu: 8 } },
  habits_paysan: { atelier: 'table_couture', nom: 'Habit de paysan libre', materiaux: { tissu: 2, laine: 2 }, chaleur: 0, ouvrage: 12.5, cuisson: 0, visites: 0, visite: 0, sortir: 0, produit: { ressource: 'habits_paysan', quantite: 1 }, metiers: ['tailleur'], casse: 0, ouvre: 'habit/habits_paysan', jamaisSeule: true },
  habits_chauds: { atelier: 'table_couture', nom: 'Habit chaud', materiaux: { peaux: 2, laine: 3, tissu: 1 }, chaleur: 0, ouvrage: 15, cuisson: 0, visites: 0, visite: 0, sortir: 0, produit: { ressource: 'habits_chauds', quantite: 1 }, metiers: ['tailleur'], casse: 0, ouvre: 'habit/habits_chauds', jamaisSeule: true },
  habits_metier: { atelier: 'table_couture', nom: 'Habit de gens de métier', materiaux: { tissu: 3, cuir: 1, teinture: 1 }, chaleur: 0, ouvrage: 15, cuisson: 0, visites: 0, visite: 0, sortir: 0, produit: { ressource: 'habits_metier', quantite: 1 }, metiers: ['tailleur'], casse: 0, ouvre: 'habit/habits_metier', jamaisSeule: true },
  beaux_habits: { atelier: 'table_couture', nom: 'Habit de bourgeois', materiaux: { tissu: 4, laine: 1, teinture: 2 }, chaleur: 0, ouvrage: 25, cuisson: 0, visites: 0, visite: 0, sortir: 0, produit: { ressource: 'beaux_habits', quantite: 1 }, metiers: ['tailleur'], casse: 0, ouvre: 'habit/beaux_habits', jamaisSeule: true },
  habits_noblesse: { atelier: 'table_couture', nom: 'Habit de petite noblesse', materiaux: { tissu: 5, teinture: 2, fourrures: 2 }, chaleur: 0, ouvrage: 40, cuisson: 0, visites: 0, visite: 0, sortir: 0, produit: { ressource: 'habits_noblesse', quantite: 1 }, metiers: ['tailleur'], casse: 0, ouvre: 'habit/habits_noblesse', jamaisSeule: true },
  habits_cour: { atelier: 'table_couture', nom: 'Habit de haute noblesse', materiaux: { tissu: 6, teinture: 4, fourrures: 3, or: 1 }, chaleur: 0, ouvrage: 60, cuisson: 0, visites: 0, visite: 0, sortir: 0, produit: { ressource: 'habits_cour', quantite: 1 }, metiers: ['tailleur'], casse: 0, ouvre: 'habit/habits_cour', jamaisSeule: true },
  // Le manteau se cousait en le mettant ; depuis le chapitre 6, il se fait ici, puis se met et s'enlève.
  manteaux: { atelier: 'table_couture', nom: 'Manteau de fourrure', materiaux: { fourrures: 2 }, chaleur: 0, ouvrage: 10, cuisson: 0, visites: 0, visite: 0, sortir: 0, produit: { ressource: 'manteaux', quantite: 1 }, metiers: ['tailleur'], casse: 0, ouvre: 'habit/manteaux', jamaisSeule: true },
  capuchons: { atelier: 'table_couture', nom: 'Capuchon', materiaux: { tissu: 1, laine: 1 }, chaleur: 0, ouvrage: 5, cuisson: 0, visites: 0, visite: 0, sortir: 0, produit: { ressource: 'capuchons', quantite: 1 }, metiers: ['tailleur'], casse: 0, ouvre: 'habit/capuchons', jamaisSeule: true },
  chapeaux: { atelier: 'table_couture', nom: 'Chapeau de feutre', materiaux: { laine: 3 }, chaleur: 0, ouvrage: 7.5, cuisson: 0, visites: 0, visite: 0, sortir: 0, produit: { ressource: 'chapeaux', quantite: 1 }, metiers: ['tailleur'], casse: 0, ouvre: 'habit/chapeaux', jamaisSeule: true },
  chaperons: { atelier: 'table_couture', nom: 'Chaperon', materiaux: { tissu: 2, teinture: 1 }, chaleur: 0, ouvrage: 7.5, cuisson: 0, visites: 0, visite: 0, sortir: 0, produit: { ressource: 'chaperons', quantite: 1 }, metiers: ['tailleur'], casse: 0, ouvre: 'habit/chaperons', jamaisSeule: true },
  // Lot « un rôle pour chaque meuble » : les quantités des recettes qui fixent les prix, là aussi.
  clous: { atelier: 'enclume', nom: 'Clous', materiaux: { fer: 2 }, chaleur: 4, ouvrage: 10, cuisson: 0, visites: 0, visite: 0, sortir: 0, produit: { ressource: 'clous', quantite: 12 }, metiers: ['forgeron'], casse: 0.25 },
  marbre_poli: { atelier: 'banc_polisseur', nom: 'Marbre poli', materiaux: { marbre: 2 }, chaleur: 0, ouvrage: 20, cuisson: 0, visites: 0, visite: 0, sortir: 0, produit: { ressource: 'marbre_poli', quantite: 4 }, metiers: ['marbrier', 'tailleur_pierre'], casse: 0.25 },
  // Chapitre 6 : les quantités des recettes qui fixent les prix, où un charbon de la mine compte pour deux. Le verre à vitres d'abord ; ce qu'il faut pour une fournée de verre ne part pas en bouteilles.
  verre: { atelier: 'four_verrier', nom: 'Verre à vitres', materiaux: { sable: 9 }, chaleur: 12, ouvrage: 12, cuisson: 24, visites: 2, visite: 1, sortir: 1, produit: { ressource: 'verre', quantite: 6 }, metiers: ['verrier'], casse: 0.25 },
  bouteilles: { atelier: 'four_verrier', nom: 'Bouteilles et flacons', materiaux: { sable: 6 }, chaleur: 8, ouvrage: 7, cuisson: 24, visites: 2, visite: 1, sortir: 1, produit: { ressource: 'bouteilles', quantite: 16 }, metiers: ['verrier'], casse: 0.25, garde: { sable: 9 } },
  serre_legumes: sousSerre('petite_serre', 'legumes'),
  serre_legumes_feu: sousSerre('petite_serre', 'legumes', 4),
  serre_herbes: sousSerre('petite_serre', 'herbes'),
  grande_legumes: sousSerre('grande_serre', 'legumes'),
  grande_legumes_feu: sousSerre('grande_serre', 'legumes', 4),
  grande_herbes: sousSerre('grande_serre', 'herbes'),
  tapisserie: { atelier: 'metier_tapisserie', nom: 'Tapisserie', materiaux: { fil: 10, teinture: 2 }, chaleur: 0, ouvrage: 60, cuisson: 0, visites: 0, visite: 0, sortir: 0, produit: { ressource: 'meubles', quantite: 1 }, metiers: ['tapissier'], casse: 0, meuble: 'tapisserie' },
  // Chapitre 6. Il faut savoir écrire : personne d'autre que le copiste ne s'y met. Il laisse de quoi coudre une outre et monter un four.
  livre: { atelier: 'pupitre_copiste', nom: 'Livre', materiaux: { peaux: 2, cuir: 1 }, chaleur: 0, ouvrage: 40, cuisson: 0, visites: 0, visite: 0, sortir: 0, produit: { ressource: 'livres', quantite: 1 }, metiers: ['copiste'], metierObligatoire: true, casse: 0, garde: { cuir: 2 } },
  bijou_anneau_cuivre: joyau('bijoux_anneau_cuivre'),
  bijou_bracelet_cuivre: joyau('bijoux_bracelet_cuivre'),
  anneau_argent: joyau('bijoux_argent'),
  bijou_bracelet_argent: joyau('bijoux_bracelet_argent'),
  bijou_anneau_or: joyau('bijoux_anneau_or'),
  bijou_collier_argent: joyau('bijoux_collier_argent'),
  bijou_lapis_monte: monte('bijoux'),
  bijou_bracelet_or: joyau('bijoux_bracelet_or'),
  bijou_emeraude_montee: monte('bijoux_emeraude'),
  bijou_collier_lapis_monte: monte('bijoux_collier_lapis'),
  bijou_bracelet_emeraude_monte: monte('bijoux_bracelet_emeraude'),
  bijou_diamant_monte: monte('bijoux_diamant'),
  bijou_diademe_lapis_monte: monte('bijoux_diademe_lapis'),
  bijou_couronne_montee: monte('bijoux_couronne'),
  // Ce que l'on fait d'abord : les montures, et les pierres, qui se taillent aussi à terre.
  monture_cercle_argent: monture('monture_cercle_argent', 'bijoux_diademe_lapis'),
  monture_anneau: monture('monture_anneau', 'bijoux'),
  monture_chaine: monture('monture_chaine', 'bijoux_collier_lapis'),
  monture_cercle_or: monture('monture_cercle_or', 'bijoux_bracelet_emeraude'),
  taille_lapis: taille('lapis_lazuli', 'Lapis-lazuli'),
  taille_emeraude: taille('emeraude', 'Émeraude'),
  taille_diamant: taille('diamant', 'Diamant'),
  // Ces sept clés sont dans des sauvegardes : elles restent, pour finir ce qui y est commencé ou commandé.
  bijou_lapis: dUnTrait('bijoux'),
  bijou_emeraude: dUnTrait('bijoux_emeraude'),
  bijou_collier_lapis: dUnTrait('bijoux_collier_lapis'),
  bijou_bracelet_emeraude: dUnTrait('bijoux_bracelet_emeraude'),
  bijou_diamant: dUnTrait('bijoux_diamant'),
  bijou_diademe_lapis: dUnTrait('bijoux_diademe_lapis'),
  bijou_couronne: dUnTrait('bijoux_couronne'),
} as const satisfies Record<string, RecetteFour>;
export type IdRecetteFour = keyof typeof RECETTES_FOUR;
/**
 * Un meuble précieux que l'on fait à l'atelier plutôt qu'à sa place : mêmes matières et mêmes jours que sa recette de meuble (dix heures d'ouvrage par jour), son artisan obligatoire, son niveau.
 * Fini, il attend sous ce toit parmi les meubles en réserve. L'inscrire aussi dans `D_ATELIER` (`donnees/meubles.ts`) : Construire n'en commence plus de neuf.
 */
export function meubleDAtelier(atelier: IdAtelier, id: string, nom: string): RecetteFour {
  const r = RECETTES_MEUBLES[id as keyof typeof RECETTES_MEUBLES] as { materiaux: Quantites; jours: number; metier: IdMetier };
  return { atelier, nom, materiaux: r.materiaux, chaleur: 0, ouvrage: r.jours * 10, cuisson: 0, visites: 0, visite: 0, sortir: 0, produit: { ressource: 'meubles', quantite: 1 }, metiers: [r.metier], metierObligatoire: true, casse: 0, meuble: id };
}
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
  calcaire: 'ouvre une carrière dans un massif de calcaire', marbre: 'creuse un filon de marbre, dans un massif de calcaire', minerai_fer: 'un mineur en trouve sous la montagne', minerai_cuivre: 'un mineur en trouve plus bas sous la montagne', minerai_etain: 'un mineur en trouve plus bas sous la montagne',
  minerai_plomb: 'un mineur en trouve plus bas sous la montagne', minerai_argent: 'il faut creuser profond sous la montagne', minerai_or: 'il faut creuser très profond sous la montagne',
  bois_precieux: 'le marchand en apporte une fois par saison', cuir: 'tanne des peaux dans une cuve, ou attends le marchand : il en apporte une fois par saison',
  ...(Object.fromEntries(COFFRE_ATTENDU.map(([r]) => [r, 'le marchand en apporte de temps en temps'])) as Partial<Record<IdRessource, string>>),
  legumes_serre: 'fais-en pousser dans une serre, avec des graines',
  verre: 'fonds du sable dans un four de verrier, ou attends le marchand', bouteilles: 'souffle-en au four de verrier, avec du sable et du charbon',
  fil: 'fais filer de la laine au rouet', fromage: 'fais-en avec du lait, à l’égouttoir', bougies: 'coule du suif dans un moule à chandelles', farine: 'mouds du blé à la meule à bras ou au moulin', pain: 'cuis-en au four du village, avec de la farine', biere: 'brasse-en dans une cuve à bière, avec du blé', vin: 'presse du raisin au pressoir', vin_bouteille: 'mets-en au pressoir : un tonnelet de vin et quatre bouteilles vides en donnent quatre', raisin: 'plante des rangs de vigne : ils en donnent à l’automne, dès la deuxième année', poterie: 'fais-en au four de potier, avec de l’argile', clous: 'forge-en à l’enclume, avec du fer et du charbon', livres: 'un copiste en écrit à son pupitre, avec des peaux et du cuir', marbre_poli: 'polis du marbre brut sur un banc de polisseur, ou attends le marchand', tissu: 'tisse de la laine, du fil ou du lin sur un métier à tisser', tapis: 'tisses-en sur un métier à tisser, ou attends le marchand', vetements: 'couds-en sur une table de couture, avec du tissu', habits_paysan: 'couds-en sur une table de couture, avec du tissu et de la laine', habits_chauds: 'couds-en sur une table de couture, avec des peaux, de la laine et du tissu', habits_metier: 'couds-en sur une table de couture, avec du tissu, du cuir et de la teinture', beaux_habits: 'couds-en sur une table de couture, avec du tissu, de la laine et de la teinture', habits_noblesse: 'couds-en sur une table de couture, avec du tissu, de la teinture et des fourrures', habits_cour: 'couds-en sur une table de couture, avec du tissu, de la teinture, des fourrures et de l’or', manteaux: 'couds-en sur une table de couture, avec des fourrures', capuchons: 'couds-en sur une table de couture, avec du tissu et de la laine', chapeaux: 'foules-en sur une table de couture, avec de la laine', chaperons: 'couds-en sur une table de couture, avec du tissu et de la teinture', lin: 'sème du lin : avec un métier à tisser, on le moissonne à filer', miel: 'les ruches en donnent à la fin de l’été',
  ...(Object.fromEntries([...IDS_BIJOUX, ...IDS_MONTURES].map((r) => [r, 'un orfèvre en fait à son établi'])) as Partial<Record<IdRessource, string>>),
  cuivre: 'fonds d’abord du minerai de cuivre', etain: 'fonds d’abord du minerai d’étain', fer: 'fonds d’abord du minerai de fer',
};
