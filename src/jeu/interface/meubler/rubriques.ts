import { estVitree } from '../lectures';
import { type EntreeCatalogue, entreesDe, listerCatalogue } from '../../../catalogue/index';
import { JOURS_ANNEE } from '../../../carte/contrat';
import { MEUBLES } from '../../../donnees/meubles';
import { type IdRessource, RESSOURCES } from '../../../donnees/ressources';
import { SOLS } from '../../../donnees/materiaux';
import { coutExterieur, coutMeuble, coutRecette, nombre, recettePoste } from '../../../economie';
import { estRoute, typeDuStyle } from '../../../modele';
import { TOITS_USES } from '../../../simulation/donnees/usure';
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
  /** Une matière ou un modèle de Bâtir : ses versions sont des sols, des murs, des toits, des portes ou des fenêtres. */
  batir?: SourceBatir;
}
export type SourceBatir = 'sol' | 'mur' | 'toit' | 'ouverture';
export type IdRubriqueBatir = 'sols' | 'murs' | 'toits' | 'portes' | 'fenetres';
export type IdRubrique = IdRubriqueJardin | IdRubriqueBatir | 'dormir' | 'manger' | 'ranger' | 'cuisiner' | 'etablis' | 'betes' | 'decorer';
export type IdRubriqueJardin = 'abris' | 'ateliers' | 'champs' | 'arbres' | 'vegetation' | 'clotures' | 'village';
export interface Rubrique {
  id: IdRubrique;
  nom: string;
  sortes: readonly Sorte[];
}

/** Chaque meuble de `src/donnees/meubles.ts` est ici une fois et une seule : un test le vérifie. */
export const RUBRIQUES: readonly Rubrique[] = [
  { id: 'dormir', nom: 'Dormir', sortes: [
    { id: 'lit', nom: 'Lit', types: ['paillasse', 'grande_paillasse', 'lit_planches', 'lit_bois', 'lit_sculpte', 'lit_colonnes', 'lit_rideaux', 'lit_courtines', 'baldaquin', 'baldaquin_dore'] },
    { id: 'lits_superposes', nom: 'Lits superposés', types: ['lits_superposes', 'lits_superposes_bon', 'lits_superposes_beau', 'lits_superposes_superbe'] },
    { id: 'berceau', nom: 'Berceau', types: ['berceau'] },
    // Le bain se prend dans la chambre : c'est là que l'on se prépare pour la nuit.
    { id: 'baignoire', nom: 'Baignoire', types: ['seau', 'bassine', 'baquet', 'baignoire_bois', 'cuve_drap', 'baignoire_cuivre', 'baignoire_etain', 'bain_pierre', 'bassin_marbre'] },
  ] },
  { id: 'manger', nom: 'Manger', sortes: [
    { id: 'table', nom: 'Table', types: ['souche', 'treteaux', 'table_bois', 'table_ciree', 'table_ronde', 'table_sculptee', 'gueridon_marbre', 'table_marquetee', 'table_marbre', 'table_banquet'] },
    { id: 'chaise', nom: 'Chaise', types: ['buche', 'tabouret', 'chaise', 'chaise_haut_dossier', 'fauteuil', 'fauteuil_brode', 'trone'] },
    { id: 'banc', nom: 'Banc', types: ['banc', 'banc_coussins', 'canape'] },
  ] },
  { id: 'ranger', nom: 'Ranger', sortes: [
    { id: 'coffre', nom: 'Coffre', types: ['panier', 'caisse', 'coffre', 'tonneau'] },
    { id: 'malle_basse', nom: 'Malle basse', types: ['malle_basse', 'malle_basse_bon', 'malle_basse_beau', 'malle_basse_superbe'] },
    { id: 'banc_coffre', nom: 'Banc-coffre', types: ['banc_coffre', 'banc_coffre_bon', 'banc_coffre_beau', 'banc_coffre_superbe'] },
    { id: 'casiers', nom: 'Casier', types: ['casier_bois', 'casier_pierre', 'casier_marbre'] },
    { id: 'rangees', nom: 'Casiers', types: ['rangee_bois', 'rangee_pierre', 'rangee_marbre'] },
    { id: 'peaux', nom: 'Peaux', types: ['perche_peaux', 'armoire_peaux', 'armoire_etoffes', 'armoire_apparat'] },
    { id: 'armoire', nom: 'Armoire', types: ['etagere', 'armoire', 'buffet', 'vaisselier_etain', 'commode', 'cabinet_tiroirs', 'armoire_marquetee', 'armoire_joyaux', 'bibliotheque'] },
    { id: 'provisions', nom: 'Provisions', types: ['jarre', 'sacs_grain', 'huche_pain', 'saloir', 'casier_vin', 'garde_manger', 'coffre_grain', 'cellier', 'sechoir_herbes', 'crochets_cheminee', 'cave_voutee', 'tonneau_gros', 'tonneau_robinet', 'barre_viande', 'couronne_viande', 'cordes_viande', 'table_fromages'] },
    { id: 'tresor', nom: 'Trésor', types: ['pot_cache', 'bourse_cuir', 'cassette', 'coffre_serrure', 'coffre_cloute', 'coffre_fort', 'coffre_fort_scelle', 'armoire_forte', 'tresor_royal', 'sac_pieces', 'tas_or'] },
    { id: 'mineraux', nom: 'Minéraux', types: ['ratelier_barres', 'ecrin_gemmes'], melange: true },
    { id: 'outils', nom: 'Râtelier à outils', types: ['ratelier_outils'] },
    { id: 'presentoirs', nom: 'Présentoirs', types: ['presentoir_outils', 'presentoir_table', 'presentoir_ratelier', 'presentoir_armurier'], melange: true },
    { id: 'poulie', nom: 'Poulie', types: ['poulie', 'poulie_bon', 'poulie_beau', 'poulie_superbe'] },
  ] },
  { id: 'cuisiner', nom: 'Cuisiner', sortes: [
    { id: 'foyer', nom: 'Foyer', types: ['foyer', 'atre_pierre', 'cheminee_calcaire', 'cheminee_tournebroche', 'grande_cheminee'] },
    { id: 'poele', nom: 'Poêle', types: ['poele', 'poele_bon', 'poele_beau', 'poele_superbe'] },
    { id: 'four', nom: 'Four', types: ['four_pain', 'four_double', 'fourneau_brique', 'cuisiniere_pierre', 'cuisine_marbre'] },
    { id: 'plan', nom: 'Plan de travail', types: ['billot', 'table_cuisine', 'etabli_cuisine', 'comptoir_cuisine', 'plan_carrele', 'evier_gres', 'pierre_eau', 'comptoir_patissier', 'comptoir_marbre', 'office_royal'] },
    { id: 'ustensiles', nom: 'Ustensiles', types: ['garde_feu', 'chaudron_cuivre', 'mortier_bronze', 'coutellerie_acier'], melange: true },
  ] },
  // Où l'on transforme, dans une pièce ; dehors, c'est « Ateliers ».
  { id: 'etablis', nom: 'Établis', sortes: [
    { id: 'bureau', nom: 'Bureau', types: ['tablette', 'ecritoire', 'bureau_simple', 'comptoir', 'bureau_casiers', 'secretaire', 'table_ecriture', 'bureau_marbre', 'cabinet_royal'] },
    { id: 'rouet', nom: 'Rouet', types: ['rouet'] }, { id: 'metier_tisser', nom: 'Métier à tisser', types: ['metier_tisser'] }, { id: 'metier_tapisserie', nom: 'Métier à tapisser', types: ['metier_tapisserie'] }, { id: 'enclume', nom: 'Enclume', types: ['enclume'] }, { id: 'soufflet_forge', nom: 'Soufflet de forge', types: ['soufflet_forge'] },
    { id: 'meule_bras', nom: 'Meule à bras', types: ['meule_bras'] }, { id: 'egouttoir', nom: 'Égouttoir à fromage', types: ['egouttoir'] }, { id: 'cuve_biere', nom: 'Cuve à bière', types: ['cuve_biere'] }, { id: 'moule_chandelles', nom: 'Moule à chandelles', types: ['moule_chandelles'] },
    { id: 'table_couture', nom: 'Table de couture', types: ['table_couture'] }, { id: 'pupitre_copiste', nom: 'Pupitre de copiste', types: ['pupitre_copiste'] }, { id: 'etabli_orfevre', nom: 'Établi d’orfèvre', types: ['etabli_orfevre'] },
  ] },
  // Ce qui va dans une maison ou une étable ; ce qui se pose dehors (basse-cour, abreuvoir, ruche) passe devant (`../construire/sections.ts`).
  { id: 'betes', nom: 'Animaux', sortes: [
    { id: 'ratelier_foin', nom: 'Râtelier à foin', types: ['ratelier_foin'] },
    { id: 'animaux', nom: 'Familiers', types: ['chat', 'chien', 'cage_oiseau'], melange: true },
    { id: 'panier_chat', nom: 'Panier du chat', types: ['panier_chat', 'panier_chat_bon', 'panier_chat_beau', 'panier_chat_superbe'] },
  ] },
  { id: 'decorer', nom: 'Décorer', sortes: [
    { id: 'eclairer', nom: 'Éclairer', types: ['bougie', 'torche', 'lanterne', 'lanterne_bon', 'lanterne_beau', 'lanterne_superbe', 'chandelier', 'lampe_huile', 'candelabre', 'torchere', 'lustre', 'lustre_diamants'] },
    { id: 'tapis', nom: 'Tapis', types: ['peau_bete', 'peau_loup', 'peau_ours', 'tapis', 'tapis_noue', 'tapis_haute_laine', 'tapis_apparat'], melange: true },
    { id: 'paravent', nom: 'Paravent', types: ['paravent', 'paravent_bon', 'paravent_beau', 'paravent_superbe'] },
    { id: 'fleurs', nom: 'Fleurs', types: ['plante_pot', 'vase_fleurs'], melange: true },
    { id: 'murs', nom: 'Au mur', types: ['trophee_chasse', 'bois_cerf', 'hure_sanglier', 'miroir', 'miroir_argent', 'portrait', 'tapisserie'], melange: true },
    { id: 'musique', nom: 'Musique', types: ['instrument', 'harpe'], melange: true },
    { id: 'objets', nom: 'Objets', types: ['balai_seau', 'cruche_bols', 'pichets_etain', 'horloge', 'aiguiere_argent', 'armure', 'buste', 'nef_or', 'coffret_etoiles', 'arbre_oiseaux', 'oeuf_nid', 'couronne_fete'], melange: true },
  ] },
];

const seul = (id: string, nom: string, ...types: string[]): Sorte => ({ id: `d-${id}`, nom, types: types.length ? types : [id], dehors: true });
const mele = (id: string, nom: string, ...types: string[]): Sorte => ({ ...seul(id, nom, ...types), melange: true });
/** Le tiroir Jardin, rangé de même. Chaque objet du dehors est ici une fois et une seule : un test le vérifie. */
export const RUBRIQUES_JARDIN: readonly Rubrique[] = [
  // Pas une section du tiroir : la hutte est dans Maison, les dépôts et les réserves à la suite de Ranger, ce qui sert aux bêtes dans Animaux (`../construire/sections.ts`).
  { id: 'abris', nom: 'Abris', sortes: [
    seul('hutte_branches', 'Hutte'), seul('depots', 'Dépôts', 'aire_depot', 'aire_couverte', 'depot_bois', 'depot_pierre', 'depot_marbre'), mele('reserves', 'Réserves', 'bucher', 'meule_foin', 'tas_pierres', 'tas_sable', 'grenier_pilotis', 'parc_minerai', 'appentis_charbon'),
    mele('basse-cour', 'Basse-cour', 'poulailler', 'mangeoire'), seul('abreuvoir', 'Abreuvoir'), seul('ruche', 'Ruche', 'ruche_paille', 'ruche_tronc', 'rucher_planches'),
  ] },
  // Où l'on transforme : ce qui se posait avant dans Village et dans Champs.
  { id: 'ateliers', nom: 'Ateliers', sortes: [
    mele('fours', 'Fours', 'meule_charbon', 'meule_briques', 'bas_fourneau', 'four_fondeur', 'four_banal', 'four_potier', 'four_verrier'), mele('moulins', 'Moulin', 'moulin_eau', 'moulin_vent'), seul('cuve_tanneur', 'Tannerie'), seul('pressoir', 'Pressoir'),
    seul('banc_polisseur', 'Marbrerie'), mele('charrois', 'Charrois', 'charrette', 'tonneaux_caisses'), seul('meule_affuter', 'Meule à affûter'), seul('chevalet_sciage', 'Sciage'), seul('fumoir', 'Fumoir'),
  ] },
  { id: 'champs', nom: 'Champs', sortes: [
    seul('potager', 'Potager'), seul('epouvantail', 'Épouvantail'), seul('puits', 'Puits', 'puits_fortune', 'puits'), seul('serre', 'Serre', 'petite_serre', 'grande_serre'), seul('rang_vigne', 'Vigne'),
  ] },
  { id: 'arbres', nom: 'Arbres', sortes: [
    seul('chene', 'Chêne'), seul('bouleau', 'Bouleau'), seul('sapin', 'Sapin'), seul('hetre', 'Hêtre'), seul('pin', 'Pin'), seul('saule', 'Saule'), seul('pommier', 'Pommier'), seul('cerisier', 'Cerisier'), seul('olivier', 'Olivier'), seul('arbre_bleu', 'Arbre bleu'),
  ] },
  { id: 'vegetation', nom: 'Fleurs', sortes: [
    seul('buisson', 'Buisson'), mele('fleurs', 'Fleurs', 'marguerites', 'coquelicots', 'massif_fleurs', 'roses', 'lavande', 'tulipes', 'tournesols'), seul('bac_fleurs', 'Bac de fleurs'), mele('herbes', 'Herbes', 'fougere', 'herbes_hautes', 'roseaux'), seul('rocher', 'Rocher'),
  ] },
  { id: 'clotures', nom: 'Clôtures', sortes: [
    seul('cloture', 'Clôture', 'cloture_piquets', 'cloture_tressee', 'palissade', 'muret_pierre', 'grille_fer'), seul('haie', 'Haie'), seul('bordure_fleurs', 'Bordure'),
  ] },
  { id: 'village', nom: 'Village', sortes: [
    seul('banc_jardin', 'Banc'), seul('eclairage', 'Lumière', 'torche_jardin', 'brasero', 'lanterne_jardin', 'lampadaire', 'lanterne_murale', 'guirlande_lanternes'),
    mele('pancartes', 'Pancarte', 'panneau', 'pancarte_piquet', 'pancarte_poteaux', 'ecriteau_suspendu', 'ardoise_chevalet', 'pierre_gravee', 'plaque_bronze', 'enseigne'), seul('babillard', 'Babillard'), seul('pierre_souvenir', 'Pierre du souvenir'),
    seul('etal', 'Étal'), seul('fontaine', 'Fontaine'), seul('statue', 'Statue'), seul('kiosque', 'Kiosque'), seul('horloge_publique', 'Horloge'), mele('fete', 'Fête', 'fanions', 'banderole'),
  ] },
];

const bati = (batir: SourceBatir) => (id: string, nom: string, ...types: string[]): Sorte => ({ id: `b-${batir}-${id}`, nom, types, batir });
const [unSol, unMur, unToit, uneOuverture] = [bati('sol'), bati('mur'), bati('toit'), bati('ouverture')];
/** Les tiroirs de Bâtir, rangés de même : chaque matière et chaque modèle est ici une fois et une seule, un test le vérifie. */
export const RUBRIQUES_BATIR: Readonly<Record<IdRubriqueBatir, Rubrique>> = {
  sols: { id: 'sols', nom: 'Sols', sortes: [
    unSol('terre', 'Terre', 'terre_battue'), unSol('bois', 'Bois', 'bois', 'parquet', 'parquet_panneaux', 'parquet_marquete', 'parquet_royal'), unSol('pierre', 'Pierre', 'pierre', 'damier', 'dalles_cabochons'),
    unSol('carreaux', 'Carreaux', 'brique', 'carreaux', 'carreaux_emailles'), unSol('marbre', 'Marbre', 'marbre', 'marbre_couleurs'), unSol('mosaique', 'Mosaïque', 'mosaique_lapis'),
    // Faites pour dehors : en dernier dans une maison, en tête quand on peint le terrain.
    unSol('allee', 'Allée', 'gravier', 'paves'),
  ] },
  murs: { id: 'murs', nom: 'Murs', sortes: [
    unMur('torchis', 'Torchis', 'torchis', 'colombages'), unMur('bois', 'Bois', 'bois'), unMur('pierre', 'Pierre', 'pierre', 'pierre_taille'), unMur('brique', 'Brique', 'brique'), unMur('marbre', 'Marbre', 'marbre'),
  ] },
  toits: { id: 'toits', nom: 'Toits', sortes: [
    unToit('chaume', 'Chaume', 'chaume'), unToit('bardeaux', 'Bardeaux', 'bardeaux'), unToit('tuiles', 'Tuiles', 'tuiles', 'tuiles_brunes', 'tuiles_vernissees'), unToit('pierre', 'Pierre', 'lauzes', 'ardoise', 'toit_dore'), unToit('metal', 'Métal', 'plomb', 'cuivre'),
  ] },
  portes: { id: 'portes', nom: 'Portes', sortes: [
    // Le portillon ne va que dans un muret, et là il vient en premier.
    uneOuverture('portillon', 'Portillon', 'portillon_lattes', 'portillon_barreaux', 'grille_forgee'), uneOuverture('porte', 'Porte', 'porte_planches', 'porte_cloutee', 'porte_chene', 'porte_double', 'porte_ferree'),
  ] },
  fenetres: { id: 'fenetres', nom: 'Fenêtres', sortes: [
    uneOuverture('fenetre', 'Fenêtre', 'volet_bois', 'toile_ciree', 'fenetre_croisillons', 'fenetre_losanges', 'fenetre_saillie'), uneOuverture('vitrail', 'Vitrail', 'vitrail'),
  ] },
};
export const PORTILLON = 'b-ouverture-portillon';
export const ALLEE = 'b-sol-allee';

const toutes = listerCatalogue().sections.flatMap(entreesDe);
const parTypeDehors = new Map<string, EntreeCatalogue>(toutes.filter((e) => (e.source === 'exterieur' || e.source === 'mobilier') && !estRoute(e.id)).map((e) => [e.id, e]));
const parType = new Map<string, EntreeCatalogue>(toutes.filter((e) => e.source === 'meuble').map((e) => [e.id, e]));
const parMatiere = new Map<string, EntreeCatalogue>(toutes.filter((e) => e.source === 'sol' || e.source === 'mur' || e.source === 'toit' || e.source === 'ouverture').map((e) => [`${e.source}/${e.id}`, e]));
/** La fiche du catalogue d'un meuble ; absente si ce type n'existe pas. */
export const entreeMeuble = (type: string): EntreeCatalogue | undefined => parType.get(type);
export const entreeDehors = (type: string): EntreeCatalogue | undefined => parTypeDehors.get(type);

const RANGES = new Set(RUBRIQUES.flatMap((r) => r.sortes.flatMap((s) => s.types)));
/** Un meuble ajouté aux données sans être rangé ici reste accessible : sous « Autres », dans Décorer. */
const AUTRES: Sorte = { id: 'autres', nom: 'Autres', types: Object.keys(MEUBLES).filter((t) => !RANGES.has(t)), melange: true };
const RANGES_DEHORS = new Set(RUBRIQUES_JARDIN.flatMap((r) => r.sortes.flatMap((s) => s.types)));
const AUTRES_DEHORS: Sorte = { ...mele('autres', 'Autres'), types: [...parTypeDehors.keys()].filter((t) => !RANGES_DEHORS.has(t)) };
const RANGES_BATIR = new Set(Object.values(RUBRIQUES_BATIR).flatMap((r) => r.sortes.flatMap((s) => s.types.map((t) => `${s.batir}/${t}`))));
/** Dans quelle rubrique de Bâtir va cette fiche. */
const rubriqueBatir = (e: EntreeCatalogue): IdRubriqueBatir => (e.source === 'ouverture' ? (typeDuStyle(e.id) === 'fenetre' ? 'fenetres' : 'portes') : `${e.source as 'sol' | 'mur' | 'toit'}s`);
const AUTRES_BATIR = Object.values(RUBRIQUES_BATIR).map((r): Sorte => {
  const perdus = [...parMatiere.values()].filter((e) => rubriqueBatir(e) === r.id && !RANGES_BATIR.has(`${e.source}/${e.id}`));
  return { ...bati(r.sortes[0]!.batir!)(`autres-${r.id}`, 'Autres', ...perdus.map((e) => e.id)), melange: true };
});
/** Ce que coûte un meuble neuf, un objet du dehors (au mètre pour un tracé), ou un mètre d'une matière, en pièces ; 0 s'il n'a pas de recette. */
export function prixNeuf(type: string, dehors = false, batir?: SourceBatir): number {
  try {
    if (batir) return coutRecette(recettePoste(batir === 'ouverture' ? typeDuStyle(type) ?? 'porte' : batir, type)).total;
    return (dehors ? coutExterieur(type) : coutMeuble(type)).total;
  } catch {
    return 0;
  }
}
/** Les meubles d'une sorte, du plus simple au plus riche ; à richesse égale, le moins cher d'abord. Ceux dont les règles attendent leur tour (`../ajouts.ts`) n'y sont pas. */
export const versionsDe = (s: Sorte, caches: ReadonlySet<string> = CACHES): EntreeCatalogue[] =>
  s.types.filter((t) => !caches.has(t)).flatMap((t) => (s.batir ? parMatiere.get(`${s.batir}/${t}`) : (s.dehors ? parTypeDehors : parType).get(t)) ?? []).sort((a, b) => (a.niveau ?? 0) - (b.niveau ?? 0) || prixNeuf(a.id, s.dehors, s.batir) - prixNeuf(b.id, s.dehors, s.batir));
/** Les cartes d'une rubrique ; une sorte dont tout est caché n'a pas de carte. */
export const sortesDe = (r: Rubrique, caches: ReadonlySet<string> = CACHES): readonly Sorte[] => (r.id === 'decorer' ? [...r.sortes, AUTRES] : r.id === 'village' ? [...r.sortes, AUTRES_DEHORS] : [...r.sortes, ...AUTRES_BATIR.filter((s) => s.id === `b-${s.batir}-autres-${r.id}`)]).filter((s) => versionsDe(s, caches).length > 0);
/** Toutes, même cachées : un meuble déjà posé garde son menu. */
const SORTES: readonly Sorte[] = [...RUBRIQUES.flatMap((r) => r.sortes), AUTRES, ...RUBRIQUES_JARDIN.flatMap((r) => r.sortes), AUTRES_DEHORS, ...Object.values(RUBRIQUES_BATIR).flatMap((r) => r.sortes), ...AUTRES_BATIR];
export const sorte = (id: string): Sorte | undefined => SORTES.find((s) => s.id === id);
export const sorteDuMeuble = (type: string): Sorte | undefined => SORTES.find((s) => !s.dehors && !s.batir && s.types.includes(type));
export const sorteDehors = (type: string): Sorte | undefined => SORTES.find((s) => s.dehors && s.types.includes(type));
export const sorteBatir = (source: SourceBatir, type: string): Sorte | undefined => SORTES.find((s) => s.batir === source && s.types.includes(type));
/** La carte où est rangée cette fiche, quel que soit son tiroir. */
export const sorteDe = (e: EntreeCatalogue): Sorte | undefined =>
  e.source === 'meuble' ? sorteDuMeuble(e.id) : e.source === 'sol' || e.source === 'mur' || e.source === 'toit' || e.source === 'ouverture' ? sorteBatir(e.source, e.id) : sorteDehors(e.id);
/** Toute sa recette, en une phrase : « 5 bois, 2 argile, 1 paille le mètre ». */
export function recetteBatir(source: SourceBatir, id: string): string {
  const l = (Object.entries(recettePoste(source === 'ouverture' ? typeDuStyle(id) ?? 'porte' : source, id).materiaux) as [IdRessource, number][]).sort((a, b) => b[1] - a[1]);
  return l.length ? `${l.map(([r, q]) => `${nombre(q)} ${RESSOURCES[r].nom.toLowerCase()}`).join(', ')}${{ mur: ' le mètre', sol: ' le m²', toit: ' le m²', ouverture: '' }[source]}` : 'Rien : c’est gratuit';
}
/** À quoi sert une matière ou un modèle de Bâtir. */
export function utiliteBatir(source: SourceBatir, id: string): string {
  if (source === 'mur') return 'Mur, muret ou cloison à tracer.';
  if (source === 'sol') return SOLS[id]?.dehors ? 'Sol, chemin, route ou cour à peindre dehors. On y marche plus vite que dans l’herbe.' : 'Sol de la maison.';
  if (source === 'ouverture') return typeDuStyle(id) === 'fenetre' ? (estVitree(id) ? 'Vitrée : fait entrer la lumière et garde la chaleur. On s’y réveille de meilleure humeur.' : 'Sans vitre : fait entrer la lumière.') : sorteBatir(source, id)?.id === PORTILLON ? 'Pour entrer et sortir, dans un muret.' : 'Pour entrer et sortir.';
  const dure = TOITS_USES[id]?.jours;
  return `Couvre la maison.${dure ? ` Neuf, il tient environ ${String(Math.round((dure / JOURS_ANNEE) * 2) / 2).replace('.', ',')} ans.` : ''}`;
}
export const rubriqueDe = (sorteId: string): Rubrique | undefined => [...RUBRIQUES, ...RUBRIQUES_JARDIN, ...Object.values(RUBRIQUES_BATIR)].find((r) => sortesDe(r).some((s) => s.id === sorteId));
