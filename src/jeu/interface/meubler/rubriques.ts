import { type EntreeCatalogue, entreesDe, listerCatalogue } from '../../../catalogue/index';
import { MEUBLES } from '../../../donnees/meubles';
import { coutExterieur, coutMeuble } from '../../../economie';
import { estRoute } from '../../../modele';
import { CACHES } from '../ajouts';

/** Le rangement du tiroir : six rubriques par usage, et une carte par sorte de meuble. Sans DOM. */

export interface Sorte {
  id: string;
  /** Sur la carte et en tête du menu : « Lit ». */
  nom: string;
  /** Meubles de cette sorte ; l'ordre ne compte pas, on les montre du plus simple au plus riche. */
  types: readonly string[];
  /** Des choses différentes (un chat, un chien) : la suivante n'est pas la même en plus riche. */
  melange?: true;
  /** Se pose dehors, depuis le tiroir Jardin. */
  dehors?: true;
}
export type IdRubrique = IdRubriqueJardin | 'dormir' | 'manger' | 'ranger' | 'cuisiner' | 'travailler' | 'decorer';
export type IdRubriqueJardin = 'abris' | 'champs' | 'arbres' | 'vegetation' | 'clotures' | 'village';
export interface Rubrique {
  id: IdRubrique;
  nom: string;
  sortes: readonly Sorte[];
}

/** Chaque meuble de `src/donnees/meubles.ts` est ici une fois et une seule : un test le vérifie. */
export const RUBRIQUES: readonly Rubrique[] = [
  { id: 'dormir', nom: 'Dormir', sortes: [
    { id: 'lit', nom: 'Lit', types: ['paillasse', 'lit_planches', 'lit_bois', 'lit_sculpte', 'lit_colonnes', 'lit_rideaux', 'lit_courtines', 'baldaquin', 'baldaquin_dore'] },
    // Le bain se prend dans la chambre : c'est là que l'on se prépare pour la nuit.
    { id: 'baignoire', nom: 'Baignoire', types: ['seau', 'bassine', 'baquet', 'baignoire_bois', 'cuve_drap', 'baignoire_cuivre', 'baignoire_etain', 'bain_pierre', 'bassin_marbre'] },
  ] },
  { id: 'manger', nom: 'Manger et s’asseoir', sortes: [
    { id: 'table', nom: 'Table', types: ['souche', 'treteaux', 'table_bois', 'table_ciree', 'table_ronde', 'table_sculptee', 'gueridon_marbre', 'table_marquetee', 'table_marbre', 'table_banquet'] },
    { id: 'chaise', nom: 'Chaise', types: ['buche', 'tabouret', 'chaise', 'chaise_haut_dossier', 'fauteuil', 'fauteuil_brode', 'trone'] },
    { id: 'banc', nom: 'Banc', types: ['banc', 'banc_coussins', 'canape'] },
  ] },
  { id: 'ranger', nom: 'Ranger', sortes: [
    { id: 'coffre', nom: 'Coffre', types: ['panier', 'caisse', 'coffre', 'tonneau'] },
    { id: 'armoire', nom: 'Armoire', types: ['etagere', 'armoire', 'buffet', 'vaisselier_etain', 'commode', 'cabinet_tiroirs', 'armoire_etoffes', 'armoire_marquetee', 'armoire_joyaux'] },
    { id: 'provisions', nom: 'Provisions', types: ['jarre', 'sacs_grain', 'huche_pain', 'saloir', 'casier_vin', 'garde_manger', 'coffre_grain', 'cellier', 'sechoir_herbes', 'crochets_cheminee', 'cave_voutee'] },
    { id: 'tresor', nom: 'Trésor', types: ['pot_cache', 'bourse_cuir', 'cassette', 'coffre_serrure', 'coffre_cloute', 'coffre_fort', 'coffre_fort_scelle', 'armoire_forte', 'tresor_royal'] },
    { id: 'mineraux', nom: 'Minéraux', types: ['ratelier_barres', 'ecrin_gemmes'], melange: true },
  ] },
  { id: 'cuisiner', nom: 'Chauffer et cuisiner', sortes: [
    { id: 'foyer', nom: 'Foyer', types: ['foyer', 'atre_pierre', 'cheminee_calcaire', 'cheminee_tournebroche', 'grande_cheminee'] },
    { id: 'four', nom: 'Four', types: ['four_pain', 'four_double', 'fourneau_brique', 'cuisiniere_pierre', 'cuisine_marbre'] },
    { id: 'plan', nom: 'Plan de travail', types: ['billot', 'table_cuisine', 'etabli_cuisine', 'comptoir_cuisine', 'plan_carrele', 'evier_gres', 'pierre_eau', 'comptoir_patissier', 'comptoir_marbre', 'office_royal'] },
    { id: 'ustensiles', nom: 'Ustensiles', types: ['garde_feu', 'chaudron_cuivre', 'mortier_bronze', 'coutellerie_acier'], melange: true },
  ] },
  { id: 'travailler', nom: 'Travailler', sortes: [
    { id: 'bureau', nom: 'Bureau', types: ['tablette', 'ecritoire', 'bureau_simple', 'comptoir', 'bureau_casiers', 'secretaire', 'table_ecriture', 'bureau_marbre', 'cabinet_royal'] },
    { id: 'outils', nom: 'Outils', types: ['enclume', 'soufflet_forge', 'ratelier_outils', 'metier_tapisserie'], melange: true },
  ] },
  { id: 'decorer', nom: 'Décorer', sortes: [
    { id: 'eclairer', nom: 'Éclairer', types: ['bougie', 'torche', 'lanterne', 'chandelier', 'lampe_huile', 'candelabre', 'torchere', 'lustre', 'lustre_diamants'] },
    { id: 'tapis', nom: 'Tapis', types: ['peau_bete', 'tapis'], melange: true },
    { id: 'fleurs', nom: 'Fleurs', types: ['plante_pot', 'vase_fleurs'], melange: true },
    { id: 'murs', nom: 'Au mur', types: ['trophee_chasse', 'miroir', 'miroir_argent', 'portrait'], melange: true },
    { id: 'animaux', nom: 'Animaux', types: ['chat', 'chien', 'cage_oiseau'], melange: true },
    { id: 'musique', nom: 'Musique', types: ['instrument', 'harpe'], melange: true },
    { id: 'objets', nom: 'Objets', types: ['balai_seau', 'cruche_bols', 'pichets_etain', 'horloge', 'aiguiere_argent', 'armure', 'buste', 'nef_or'], melange: true },
  ] },
];

const seul = (id: string, nom: string, ...types: string[]): Sorte => ({ id: `d-${id}`, nom, types: types.length ? types : [id], dehors: true });
const mele = (id: string, nom: string, ...types: string[]): Sorte => ({ ...seul(id, nom, ...types), melange: true });
/** Le tiroir Jardin, rangé de même. Chaque objet du dehors est ici une fois et une seule : un test le vérifie. */
export const RUBRIQUES_JARDIN: readonly Rubrique[] = [
  // Où dormir d'abord : c'est la première chose qu'il faut à un nouveau venu. Puis ce qui met le reste à l'abri.
  { id: 'abris', nom: 'Abris', sortes: [
    seul('hutte_branches', 'Hutte'), mele('reserves', 'Réserves', 'bucher', 'meule_foin', 'tas_pierres', 'tas_sable', 'grenier_pilotis', 'parc_minerai', 'appentis_charbon'), seul('fumoir', 'Fumoir'), seul('serre', 'Serre', 'petite_serre', 'grande_serre'),
  ] },
  { id: 'champs', nom: 'Champs', sortes: [
    seul('potager', 'Potager'), seul('epouvantail', 'Épouvantail'), seul('puits', 'Puits', 'puits_fortune', 'puits'), seul('abreuvoir', 'Abreuvoir'), seul('ruche', 'Ruche', 'ruche_paille', 'ruche_tronc', 'rucher_planches'),
  ] },
  { id: 'arbres', nom: 'Arbres', sortes: [
    seul('chene', 'Chêne'), seul('bouleau', 'Bouleau'), seul('sapin', 'Sapin'), seul('hetre', 'Hêtre'), seul('pin', 'Pin'), seul('saule', 'Saule'), seul('pommier', 'Pommier'), seul('cerisier', 'Cerisier'), seul('olivier', 'Olivier'), seul('arbre_bleu', 'Arbre bleu'),
  ] },
  { id: 'vegetation', nom: 'Végétation', sortes: [
    seul('buisson', 'Buisson'), mele('fleurs', 'Fleurs', 'marguerites', 'coquelicots', 'massif_fleurs', 'roses', 'lavande', 'tulipes', 'tournesols'), seul('bac_fleurs', 'Bac de fleurs'), mele('herbes', 'Herbes', 'fougere', 'herbes_hautes', 'roseaux'), seul('rocher', 'Rocher'),
  ] },
  { id: 'clotures', nom: 'Clôtures', sortes: [
    seul('cloture', 'Clôture', 'cloture_piquets', 'cloture_tressee', 'palissade', 'muret_pierre', 'grille_fer'), seul('haie', 'Haie'), seul('bordure_fleurs', 'Bordure'), seul('rang_vigne', 'Vigne'),
  ] },
  { id: 'village', nom: 'Village', sortes: [
    seul('banc_jardin', 'Banc'), seul('eclairage', 'Lumière', 'torche_jardin', 'brasero', 'lanterne_jardin', 'lampadaire', 'lanterne_murale', 'guirlande_lanternes'),
    mele('pancartes', 'Pancarte', 'panneau', 'pancarte_piquet', 'pancarte_poteaux', 'ecriteau_suspendu', 'ardoise_chevalet', 'pierre_gravee', 'plaque_bronze', 'enseigne'), seul('babillard', 'Babillard'),
    seul('etal', 'Étal'), seul('fontaine', 'Fontaine'), seul('statue', 'Statue'), seul('kiosque', 'Kiosque'), seul('horloge_publique', 'Horloge'), mele('fete', 'Fête', 'fanions', 'banderole'), seul('meule_affuter', 'Meule à affûter'), mele('fours', 'Fours', 'meule_charbon', 'meule_briques', 'bas_fourneau', 'four_fondeur'), mele('charrois', 'Charrois', 'charrette', 'tonneaux_caisses'),
  ] },
];

const toutes = listerCatalogue().sections.flatMap(entreesDe);
const parTypeDehors = new Map<string, EntreeCatalogue>(toutes.filter((e) => (e.source === 'exterieur' || e.source === 'mobilier') && !estRoute(e.id)).map((e) => [e.id, e]));
const parType = new Map<string, EntreeCatalogue>(toutes.filter((e) => e.source === 'meuble').map((e) => [e.id, e]));
/** La fiche du catalogue d'un meuble ; absente si ce type n'existe pas. */
export const entreeMeuble = (type: string): EntreeCatalogue | undefined => parType.get(type);
export const entreeDehors = (type: string): EntreeCatalogue | undefined => parTypeDehors.get(type);

const RANGES = new Set(RUBRIQUES.flatMap((r) => r.sortes.flatMap((s) => s.types)));
/** Un meuble ajouté aux données sans être rangé ici reste accessible : sous « Autres », dans Décorer. */
const AUTRES: Sorte = { id: 'autres', nom: 'Autres', types: Object.keys(MEUBLES).filter((t) => !RANGES.has(t)), melange: true };
const RANGES_DEHORS = new Set(RUBRIQUES_JARDIN.flatMap((r) => r.sortes.flatMap((s) => s.types)));
const AUTRES_DEHORS: Sorte = { ...mele('autres', 'Autres'), types: [...parTypeDehors.keys()].filter((t) => !RANGES_DEHORS.has(t)) };
/** Ce que coûte un meuble neuf, ou un objet du dehors (au mètre pour un tracé), en pièces ; 0 s'il n'a pas de recette. */
export function prixNeuf(type: string, dehors = false): number {
  try {
    return (dehors ? coutExterieur(type) : coutMeuble(type)).total;
  } catch {
    return 0;
  }
}
/** Les meubles d'une sorte, du plus simple au plus riche ; à richesse égale, le moins cher d'abord. Ceux dont les règles attendent leur tour (`../ajouts.ts`) n'y sont pas. */
export const versionsDe = (s: Sorte, caches: ReadonlySet<string> = CACHES): EntreeCatalogue[] =>
  s.types.filter((t) => !caches.has(t)).flatMap((t) => (s.dehors ? parTypeDehors : parType).get(t) ?? []).sort((a, b) => (a.niveau ?? 0) - (b.niveau ?? 0) || prixNeuf(a.id, s.dehors) - prixNeuf(b.id, s.dehors));
/** Les cartes d'une rubrique ; une sorte dont tout est caché n'a pas de carte. */
export const sortesDe = (r: Rubrique, caches: ReadonlySet<string> = CACHES): readonly Sorte[] => (r.id === 'decorer' ? [...r.sortes, AUTRES] : r.id === 'village' ? [...r.sortes, AUTRES_DEHORS] : r.sortes).filter((s) => versionsDe(s, caches).length > 0);
/** Toutes, même cachées : un meuble déjà posé garde son menu. */
const SORTES: readonly Sorte[] = [...RUBRIQUES.flatMap((r) => r.sortes), AUTRES, ...RUBRIQUES_JARDIN.flatMap((r) => r.sortes), AUTRES_DEHORS];
export const sorte = (id: string): Sorte | undefined => SORTES.find((s) => s.id === id);
export const sorteDuMeuble = (type: string): Sorte | undefined => SORTES.find((s) => !s.dehors && s.types.includes(type));
export const sorteDehors = (type: string): Sorte | undefined => SORTES.find((s) => s.dehors && s.types.includes(type));
export const rubriqueDe = (sorteId: string): Rubrique | undefined => [...RUBRIQUES, ...RUBRIQUES_JARDIN].find((r) => sortesDe(r).some((s) => s.id === sorteId));
