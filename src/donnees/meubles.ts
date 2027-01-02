import { TAPIS, TAPIS_MIN } from '../simulation/donnees/roles';
import { RESSOURCES_DE_CASE } from './cases';
import type { IdFinition } from './finitions';
import type { GroupeRessource, IdRessource } from './ressources';

/**
 * Catalogue des meubles, lu par le dessin et par le jeu. Aucun dessin ici.
 * Ajouter un meuble = une fiche ici + une fonction dans le registre de `src/rendu/meubles/index.ts`.
 */
/** Ce que l'on rapporte de la grande chasse : ni recette d'artisan, ni prix de marchand. */
export const TROPHEES: ReadonlySet<string> = new Set(['bois_cerf', 'hure_sanglier', 'peau_loup', 'peau_ours']);
/** Ce qui se range à la perche et dans les armoires : peaux, cuirs, fourrures, étoffes, et ce qui sert à les faire. */
const ETOFFES: readonly IdRessource[] = ['peaux', 'cuir', 'fourrures', 'laine', 'lin', 'fil', 'tissu', 'vetements', 'habits_paysan', 'habits_chauds', 'habits_metier', 'beaux_habits', 'habits_noblesse', 'habits_cour', 'manteaux', 'capuchons', 'chapeaux', 'chaperons', 'tapis', 'plumes', 'teinture', 'cire'];
/** Les bijoux (`BIJOUX`, `recettes.ts`) : ce qui en garde un les garde tous. */
const BIJOUX_GARDES: readonly IdRessource[] = ['bijoux_anneau_cuivre', 'bijoux_bracelet_cuivre', 'bijoux_argent', 'bijoux_bracelet_argent', 'bijoux_anneau_or', 'bijoux_collier_argent', 'bijoux', 'bijoux_bracelet_or', 'bijoux_diademe_lapis', 'bijoux_emeraude', 'bijoux_collier_lapis', 'bijoux_bracelet_emeraude', 'bijoux_diamant', 'bijoux_couronne'];
/** Les montures (`MONTURES`) vont où l'on garde ses bijoux, et à l'écrin avec l'or et les pierres ; ni sur la console du miroir, ni dans la nef. */
const MONTURES_GARDEES: readonly IdRessource[] = ['monture_cercle_argent', 'monture_anneau', 'monture_chaine', 'monture_cercle_or'];
/** Ce qu'un atelier de la maison fait naître tout fait : ni commandé, ni acheté. */
export const D_ATELIER: ReadonlySet<string> = new Set(['tapisserie']);
/** Où chacun se fait, pour le dire dans Construire : « elle se tisse au métier à tapisser ». */
export const OU_SE_FAIT: Readonly<Record<string, string>> = { tapisserie: 'elle se tisse au métier à tapisser' };
/** Des peaux et des tapis de taille fixe, étendus par terre : on marche dessus, et un tas peut s'y poser à côté. */
export const PEAUX_AU_SOL: ReadonlySet<string> = new Set(['peau_bete', 'peau_loup', 'peau_ours', 'tapis_noue', 'tapis_haute_laine', 'tapis_apparat']);
/** Ce qui se pose à plat sous le reste, tapis de taille libre compris : rien ne s'y cogne. */
export const estAPlat = (type: string): boolean => type === 'tapis' || PEAUX_AU_SOL.has(type);
/** Ce que fait un tapis, avec les nombres des règles. */
const direTapis = (type: keyof typeof TAPIS): string => {
  const { bois, froid, entrain } = TAPIS[type];
  const p = (x: number): string => `${Math.round(x * 1000) / 10} %`.replace('.', ',');
  return `Il garde la chaleur : le feu de la maison brûle ${p(bois)} de bois en moins, et sans feu le froid y mord ${p(froid)} de moins. Chaque soir, +${p(entrain)} d’entrain pour ceux qui y dorment. Seul le plus beau tapis de la maison compte${type === 'tapis' ? `, à partir de ${TAPIS_MIN} m²` : ''}.`;
};
export type CategorieMeuble = 'lit' | 'rangement' | 'cuisson' | 'table' | 'siege' | 'bureau' | 'bain' | 'lumiere' | 'decor' | 'tresor' | 'reserve' | 'preparation';

export interface FicheMeuble {
  id: string;
  nom: string;
  categorie: CategorieMeuble;
  /** 1 à 9. */
  niveau: number;
  /** Largeur au sol, en mètres. */
  l: number;
  /** Profondeur au sol, en mètres. Le dos du meuble (tête de lit, dossier, fond) est le bord y négatif. */
  h: number;
  /** Hauteur réelle, en mètres. */
  hauteur: number;
  /** Un nom par modèle visuel : même taille, même prix, seul le dessin change. */
  modeles: readonly string[];
  /** Se pose le dos (bord y négatif) contre un mur. */
  contreMur: boolean;
  /** Rien d'autre de tel ne se pose dessus ni dessous : on s'en sert debout, tout près. */
  seul?: true;
  /** Éclaire la nuit. */
  lumiere: boolean;
  /** Puissance de la lumière ; présent si et seulement si `lumiere`. La clarté d'une pièce est la somme de ses sources. */
  eclairage?: Eclairage;
  /** Ce que le meuble met à l'abri : des ressources (`stocks.ts`), ou des pièces hors d'atteinte d'un prêteur (`roles.ts`). */
  capacite?: CapaciteTresor | CapaciteReserve;
  /**
   * À quoi sert le plan de travail : combien de personnes de plus peuvent aider au plat que l'on cuit au feu d'à côté (`postesPres`, `cuisine.ts`).
   */
  usage?: { postes: number };
  /** Pend du plafond : se pose au-dessus des autres meubles et ne gêne pas le passage. */
  suspendu?: boolean;
  /** Matières et ornements (voir `finitions.ts`) ; absent : le dessin a les siens. */
  finition?: IdFinition;
  /**
   * Comment le meuble s'améliore. `bati` (par défaut) : bois, ferrures et ornements plus riches. `garniture` : meuble de pierre
   * ou de métal, qui garde son dessin et reçoit en plus des accessoires (batterie de cuivre, tapis, parfums, guirlandes...).
   */
  amelioration?: 'bati' | 'garniture';
  /** `false` : rien à améliorer, ne pas le proposer (pot caché, sacs de grain, jarre, billot, animaux, armure...). */
  finitionVisible?: boolean;
  /** À quoi sert le meuble dans le jeu, en une phrase : seulement ce que les règles font DÉJÀ (réserve, chaleur, lumière, valeur). */
  utilite?: string;
  /** Avantages voulus, EN ATTENTE d'une règle dans `src/simulation` : rien ne les lit encore, et la fiche ne les annonce donc pas. */
  effets?: readonly EffetMeuble[];
}

/** Un petit avantage que donnera le meuble. `valeur` : part en plus ou en moins (0,1 = 10 %), sauf `support`, un nombre d'objets. */
export interface EffetMeuble {
  /**
   * `epargne_bois` : bois en moins au feu voisin ; `rations` : rations en plus par plat ; `aromates` : herbes en moins par plat ; `entrain_boisson` :
   * entrain au repas quand on sert bière ou vin ; `gout` : goût en plus du plat servi ; `temps_cuisine` : temps en moins pour cuisiner ; `entrain_reveil` :
   * entrain au lever ; `support` : objets que l'on pose dessus ; `chaleur` : chaleur en plus du foyer ; `sante` : guérison en plus ; `prestige` : prestige de la salle.
   */
  genre: 'epargne_bois' | 'rations' | 'aromates' | 'entrain_boisson' | 'gout' | 'temps_cuisine' | 'entrain_reveil' | 'support' | 'chaleur' | 'sante' | 'prestige';
  valeur: number;
  /** Portée, en mètres autour du meuble ; absent : toute la pièce, ou le meuble lui-même pour `support` et `chaleur`. */
  rayon?: number;
}

/** Trésor : nombre de pièces. */
export interface CapaciteTresor {
  or: number;
}

/** Réserve : nombre d'unités, toutes ressources confondues, et ce qu'elle accepte (ids, ou groupes entiers). */
export interface CapaciteReserve {
  quantite: number;
  ressources: readonly IdRessource[];
  groupes?: readonly GroupeRessource[];
  /** Partagé en tant de cases, une seule sorte dans chacune, au choix du joueur (`src/simulation/cases.ts`). Absent : tout se mêle. */
  cases?: number;
}

export interface Eclairage {
  /** Portée de la tache de lumière, en mètres. */
  rayon: number;
  /** Éclat près de la source : environ 0,8 pour une bougie, 1 pour un foyer. */
  intensite: number;
}

type Fiche = Omit<FicheMeuble, 'id' | 'contreMur' | 'lumiere'> & { contreMur?: boolean; lumiere?: boolean };

/** Profondeur commune, en mètres, à tous les plans de travail : on mélange les niveaux le long d'un mur sans décrochement. */
export const PROFONDEUR_PLAN = 0.65;

const FICHES = {
  paillasse: { nom: 'Paillasse', categorie: 'lit', niveau: 1, l: 0.9, h: 1.9, hauteur: 0.2, modeles: ['Tas de paille sur toile', 'Sac de toile rapiécé', 'Cadre de rondins'] },
  // Ma famille (chapitre 5, partie B) : un couple partage tout lit d'au moins 1,40 m.
  grande_paillasse: { nom: 'Grande paillasse', categorie: 'lit', niveau: 1, l: 1.5, h: 1.95, hauteur: 0.2, modeles: ['Toile et couverture de laine', 'Toile et couverture rouge'] },
  berceau: { nom: 'Berceau', categorie: 'decor', niveau: 1, l: 0.55, h: 0.95, hauteur: 0.45, modeles: ['Couverture bleue', 'Couverture rouge', 'Couverture verte'] },
  lit_bois: { nom: 'Lit en bois', categorie: 'lit', niveau: 3, l: 1.2, h: 2.0, hauteur: 0.55, modeles: ['Couverture rouge', 'Couverture verte à carreaux', 'Couverture bleue à rayures'] },
  coffre: { nom: 'Coffre', categorie: 'rangement', niveau: 2, l: 0.9, h: 0.5, hauteur: 0.5, modeles: ['Ferré', 'Couvercle bombé', 'Peint à cornières'], contreMur: true, capacite: { quantite: 24, ressources: ['tissu', 'vetements', 'habits_paysan', 'habits_chauds', 'habits_metier', 'beaux_habits', 'habits_noblesse', 'habits_cour', 'manteaux', 'capuchons', 'chapeaux', 'chaperons', 'fil', 'cuir', 'fourrures', 'tapis', 'teinture', 'bougies', 'livres', ...BIJOUX_GARDES, ...MONTURES_GARDEES, 'cuivre', 'etain', 'argent', 'or', 'lapis_lazuli', 'emeraude', 'diamant'] }, utilite: 'Met au sec tes étoffes et tes choses de prix. Un prêteur ne peut rien y prendre.' },
  etagere: { nom: 'Étagère', categorie: 'rangement', niveau: 3, l: 1.2, h: 0.4, hauteur: 1.6, modeles: ['Livres', 'Pots et bocaux', 'Paniers'], contreMur: true, capacite: { quantite: 16, ressources: ['poterie', 'bouteilles', 'bougies', 'livres', 'miel', 'cire'] }, utilite: 'Garde les pots, les livres, les bougies et le miel.' },
  foyer: { nom: 'Foyer', categorie: 'cuisson', niveau: 1, l: 0.8, h: 0.8, hauteur: 0.15, modeles: ['Cercle de galets', 'Braises sous une grille'], lumiere: true, eclairage: { rayon: 3, intensite: 1 } },
  atre_pierre: { nom: 'Âtre en pierre', categorie: 'cuisson', niveau: 2, l: 1.4, h: 0.7, hauteur: 1.4, modeles: ['À piliers carrés', 'Arrondi avec chaudron'], contreMur: true, lumiere: true, eclairage: { rayon: 4.2, intensite: 1.15 } },
  souche: { nom: 'Souche', categorie: 'table', niveau: 1, l: 0.6, h: 0.6, hauteur: 0.45, modeles: ['Billot rond', 'Souche à racines'] },
  table_bois: { nom: 'Table en bois', categorie: 'table', niveau: 3, l: 1.8, h: 0.9, hauteur: 0.75, modeles: ['Nue', 'Avec nappe', 'Dressée'] },
  chaise: { nom: 'Chaise', categorie: 'siege', niveau: 3, l: 0.5, h: 0.5, hauteur: 0.8, modeles: ['Assise paillée', 'Dossier courbe et coussin'] },
  bougie: { nom: 'Bougie', categorie: 'lumiere', niveau: 1, l: 0.2, h: 0.2, hauteur: 0.2, modeles: ['Bougeoir de cuivre', 'Sur soucoupe', 'Chandelle en pot'], lumiere: true, eclairage: { rayon: 1.8, intensite: 0.8 } },
  lanterne: { nom: 'Lanterne', categorie: 'lumiere', niveau: 3, l: 0.3, h: 0.3, hauteur: 0.35, modeles: ['Carrée en fer', 'Octogonale en cuivre'], lumiere: true, eclairage: { rayon: 3, intensite: 0.9 } },
  tapis: { nom: 'Tapis', categorie: 'decor', niveau: 2, l: 2.0, h: 1.4, hauteur: 0.01, modeles: ['Rouge à médaillon', 'À losanges', 'Tressé paysan'], utilite: direTapis('tapis') },
  // Chapitre 6 : de plus en plus beaux, de taille fixe. Leurs mètres carrés se tissent au métier à tisser, ou s'achètent au marchand.
  tapis_noue: { nom: 'Tapis noué', categorie: 'decor', niveau: 4, l: 2.4, h: 1.6, hauteur: 0.02, modeles: ['Étoiles sur fond bleu', 'Étoiles sur fond garance'], finitionVisible: false, utilite: direTapis('tapis_noue') },
  tapis_haute_laine: { nom: 'Tapis de haute laine', categorie: 'decor', niveau: 6, finition: 'sculpte', l: 3, h: 2, hauteur: 0.04, modeles: ['Rosaces crème et verte', 'Rosaces crème et prune'], finitionVisible: false, utilite: direTapis('tapis_haute_laine') },
  tapis_apparat: { nom: 'Tapis d’apparat', categorie: 'decor', niveau: 8, finition: 'dore', l: 3.6, h: 2.4, hauteur: 0.03, modeles: ['Rinceaux d’or sur pourpre', 'Rinceaux d’or sur bleu nuit'], finitionVisible: false, utilite: direTapis('tapis_apparat') },
  tonneau: { nom: 'Tonneau', categorie: 'rangement', niveau: 2, l: 0.7, h: 0.7, hauteur: 0.85, modeles: ['Debout, fermé', 'Ouvert, plein de pommes', 'Couché sur chevalet'], capacite: { quantite: 16, ressources: ['biere', 'vin', 'poisson', 'viande', 'sel'] }, utilite: 'Garde longtemps la bière, le vin, la viande et le poisson.' },
  banc: { nom: 'Banc', categorie: 'siege', niveau: 2, l: 1.6, h: 0.4, hauteur: 0.45, modeles: ['Planche sur deux pieds', 'À dossier', 'Coussin long'] },
  baquet: { nom: 'Baquet', categorie: 'bain', niveau: 3, l: 1.0, h: 1.0, hauteur: 0.6, modeles: ['Rond, eau fumante', 'Ovale avec drap', 'Avec seau et brosse'] },
  plante_pot: { nom: 'Plante en pot', categorie: 'decor', niveau: 2, l: 0.5, h: 0.5, hauteur: 0.7, modeles: ['Fougère en terre cuite', 'Arbuste taillé en bac', 'Plante fleurie'] },
  // Échelons ajoutés pour que chaque famille monte du niveau 1 au niveau 4.
  lit_planches: { nom: 'Lit de planches', categorie: 'lit', niveau: 2, l: 1.0, h: 1.9, hauteur: 0.4, modeles: ['Cadre brut et paillasse', 'Couverture de laine grise', 'Peau en couverture'] },
  lit_sculpte: { nom: 'Lit sculpté', categorie: 'lit', niveau: 4, l: 1.4, h: 2.1, hauteur: 0.7, modeles: ['Prune à médaillon', 'Émeraude à rinceaux', 'Bleu nuit à semis de fleurs'] },
  panier: { nom: 'Panier', categorie: 'rangement', niveau: 1, l: 0.5, h: 0.5, hauteur: 0.3, modeles: ['Osier rond, vide', 'Plein de légumes', 'Hotte ovale à anse'], capacite: { quantite: 8, ressources: ['legumes', 'legumes_serre', 'fruits', 'raisin', 'oeufs'] }, utilite: 'Petit, il se pose partout, même dehors : ta récolte s’y abîme moins que par terre.' },
  armoire: { nom: 'Armoire', categorie: 'rangement', niveau: 4, l: 1.3, h: 0.6, hauteur: 1.9, modeles: ['Portes à panneaux', 'Portes ferrées', 'Porte entrouverte sur le linge'], contreMur: true, capacite: { quantite: 50, ressources: ['tissu', 'vetements', 'habits_paysan', 'habits_chauds', 'habits_metier', 'beaux_habits', 'habits_noblesse', 'habits_cour', 'manteaux', 'capuchons', 'chapeaux', 'chaperons', 'fil', 'laine', 'lin', 'cuir', 'peaux', 'fourrures', 'cire', 'plumes', 'teinture', 'tapis'] }, utilite: 'Range les étoffes, le fil, le cuir, la cire et les fourrures.' },
  four_pain: { nom: 'Four à pain', categorie: 'cuisson', niveau: 3, l: 1.4, h: 1.4, hauteur: 1.3, modeles: ['Dôme de brique', 'Dôme enduit de chaux'], contreMur: true, lumiere: true, eclairage: { rayon: 3, intensite: 0.95 } },
  four_double: { nom: 'Four double', categorie: 'cuisson', niveau: 4, l: 2.2, h: 1.4, hauteur: 1.4, modeles: ['Dômes de brique cerclés de cuivre', 'Dômes de pierre claire'], contreMur: true, lumiere: true, eclairage: { rayon: 3.4, intensite: 1.05 } },
  treteaux: { nom: 'Table à tréteaux', categorie: 'table', niveau: 2, l: 1.6, h: 0.8, hauteur: 0.75, modeles: ['Nue', 'Avec cruche et pain', 'Avec toile'] },
  table_ciree: { nom: 'Table cirée', categorie: 'table', niveau: 4, l: 2.0, h: 1.0, hauteur: 0.78, modeles: ['Lustrée à filets', 'Avec chemin de table', 'Avec chandelier et coupes'] },
  buche: { nom: 'Bûche', categorie: 'siege', niveau: 1, l: 0.4, h: 0.4, hauteur: 0.4, modeles: ['Rondin debout', 'Rondin couché', 'Demi-rondin'] },
  tabouret: { nom: 'Tabouret', categorie: 'siege', niveau: 2, l: 0.4, h: 0.4, hauteur: 0.45, modeles: ['Rond à trois pieds', 'Carré à quatre pieds', 'Assise de corde'] },
  banc_coussins: { nom: 'Banc à coussins', categorie: 'siege', niveau: 4, l: 1.6, h: 0.5, hauteur: 0.85, modeles: ['Deux coussins grenat', 'Trois coussins bleus et or', 'Matelas vert et coussins'] },
  tablette: { nom: 'Tablette', categorie: 'bureau', niveau: 1, l: 0.8, h: 0.4, hauteur: 0.4, modeles: ['Planche sur deux pierres', 'Planche sur deux billots'], contreMur: true },
  ecritoire: { nom: 'Écritoire', categorie: 'bureau', niveau: 2, l: 0.8, h: 0.5, hauteur: 0.9, modeles: ['Pupitre à feuille', 'Pupitre à registre'] },
  bureau_simple: { nom: 'Bureau simple', categorie: 'bureau', niveau: 3, l: 1.3, h: 0.7, hauteur: 0.76, modeles: ['Aux parchemins', 'Au livre ouvert', 'Tiroir entrouvert'] },
  comptoir: { nom: 'Comptoir', categorie: 'bureau', niveau: 4, l: 2.0, h: 0.7, hauteur: 1.0, modeles: ['Balance et registre', 'Bourse et tapis de compte', 'Étoffes et aune'] },
  seau: { nom: 'Seau', categorie: 'bain', niveau: 1, l: 0.35, h: 0.35, hauteur: 0.35, modeles: ["Plein d'eau", 'Avec louche', 'Avec chiffon'] },
  bassine: { nom: 'Bassine', categorie: 'bain', niveau: 2, l: 0.6, h: 0.6, hauteur: 0.3, modeles: ['De bois', 'De terre cuite', 'Avec cruche'] },
  baignoire_bois: { nom: 'Baignoire en bois', categorie: 'bain', niveau: 4, l: 1.6, h: 0.8, hauteur: 0.7, modeles: ['Longue cuve fumante', 'Drap sur le bord', 'Tabouret et savon'] },
  torche: { nom: 'Torche', categorie: 'lumiere', niveau: 2, l: 0.25, h: 0.25, hauteur: 1.5, modeles: ['Sur pied de fer', 'Dans un support mural'], contreMur: true, lumiere: true, eclairage: { rayon: 2.2, intensite: 0.85 } },
  chandelier: { nom: 'Chandelier', categorie: 'lumiere', niveau: 4, l: 0.5, h: 0.5, hauteur: 1.4, modeles: ['À trois bougies', 'À cinq bougies'], lumiere: true, eclairage: { rayon: 3.4, intensite: 0.8 } },
  // Niveaux 5 à 9 : négociant, bourgeois, notable, noble, royal. Souvent le même meuble qu'au niveau précédent, dans une finition plus riche.
  lit_colonnes: { nom: 'Lit à colonnes', categorie: 'lit', niveau: 5, finition: 'cire', l: 1.5, h: 2.1, hauteur: 1.8, modeles: ['Courtepointe brique', 'Courtepointe verte', 'Courtepointe bleue'] },
  lit_rideaux: { nom: 'Lit à rideaux', categorie: 'lit', niveau: 6, finition: 'sculpte', l: 1.6, h: 2.15, hauteur: 2, modeles: ['Rideaux garance', 'Rideaux vert sauge', 'Rideaux bleu pastel'] },
  lit_courtines: { nom: 'Lit à courtines de velours', categorie: 'lit', niveau: 7, finition: 'marquete', l: 1.7, h: 2.2, hauteur: 2.1, modeles: ['Velours vert sapin', 'Velours cramoisi', 'Velours violet'] },
  baldaquin: { nom: 'Baldaquin', categorie: 'lit', niveau: 8, finition: 'dore', l: 1.85, h: 2.3, hauteur: 2.3, modeles: ['Damas rouge', 'Damas bleu', 'Damas vert'] },
  baldaquin_dore: { nom: 'Baldaquin doré', categorie: 'lit', niveau: 9, finition: 'serti', l: 2.0, h: 2.4, hauteur: 2.5, modeles: ['Lapis et hermine', 'Pourpre et hermine', 'Émeraude et hermine'] },
  buffet: { nom: 'Buffet', categorie: 'rangement', niveau: 5, finition: 'cire', l: 1.4, h: 0.6, hauteur: 1, modeles: ['Vaisselle d’étain', 'Chemin brodé et faïence', 'Fruits et carafe'], contreMur: true, capacite: { quantite: 24, ressources: ['poterie', 'pain', 'fromage', 'miel', 'bougies'] }, utilite: 'Garde la vaisselle, le pain et le fromage près de la table.' },
  commode: { nom: 'Commode', categorie: 'rangement', niveau: 6, finition: 'sculpte', l: 1.45, h: 0.65, hauteur: 0.95, modeles: ['Soie rose, tiroir de soieries', 'Soie bleue, tiroir de linge fin', 'Soie verte, coffret à bijoux'], contreMur: true, capacite: { quantite: 60, ressources: ['tissu', 'vetements', 'habits_paysan', 'habits_chauds', 'habits_metier', 'beaux_habits', 'habits_noblesse', 'habits_cour', 'manteaux', 'capuchons', 'chapeaux', 'chaperons', 'fil', 'laine', 'lin', 'cuir', 'peaux', 'fourrures', 'cire', 'plumes', 'teinture', 'tapis'] }, utilite: 'Range les étoffes, le fil, le cuir, la cire et les fourrures.' },
  cabinet_tiroirs: { nom: 'Cabinet à tiroirs', categorie: 'rangement', niveau: 7, finition: 'marquete', l: 1.5, h: 0.65, hauteur: 1.5, modeles: ['Sablier et aigle de bronze', 'Mappemonde et coquillage'], contreMur: true, capacite: { quantite: 40, ressources: ['fil', 'teinture', 'cire', 'plumes', 'livres', ...BIJOUX_GARDES, ...MONTURES_GARDEES, 'bougies'] }, utilite: 'Des tiroirs pour le fil, la teinture, la cire et les petites choses.' },
  armoire_marquetee: { nom: 'Armoire marquetée', categorie: 'rangement', niveau: 8, finition: 'dore', l: 1.65, h: 0.72, hauteur: 2.2, modeles: ['Rosaces, porcelaine bleue', 'Soleils, porcelaine rouge', 'Rinceaux, porcelaine verte'], contreMur: true, capacite: { quantite: 90, ressources: ['tissu', 'vetements', 'habits_paysan', 'habits_chauds', 'habits_metier', 'beaux_habits', 'habits_noblesse', 'habits_cour', 'manteaux', 'capuchons', 'chapeaux', 'chaperons', 'fil', 'laine', 'lin', 'cuir', 'peaux', 'fourrures', 'cire', 'plumes', 'teinture', 'tapis'] }, utilite: 'Range les étoffes, le fil, le cuir, la cire et les fourrures de toute une maison.' },
  armoire_joyaux: { nom: 'Armoire à joyaux', categorie: 'rangement', niveau: 9, finition: 'serti', l: 1.8, h: 0.78, hauteur: 2.3, modeles: ['Émeraudes', 'Lapis-lazuli', 'Diamants'], contreMur: true, capacite: { quantite: 40, ressources: [...BIJOUX_GARDES, ...MONTURES_GARDEES, 'lapis_lazuli', 'emeraude', 'diamant', 'or', 'argent'] }, utilite: 'Garde les bijoux, les pierres fines, l’or et l’argent.' },
  fourneau_brique: { nom: 'Fourneau de brique', categorie: 'cuisson', niveau: 5, finition: 'cire', amelioration: 'garniture', l: 1.8, h: 0.95, hauteur: 0.95, modeles: ['Marmite et poêle', 'Chaudron et bouilloire'], contreMur: true, lumiere: true, eclairage: { rayon: 3.6, intensite: 1.05 } },
  cuisiniere_pierre: { nom: 'Cuisinière en pierre', categorie: 'cuisson', niveau: 6, finition: 'sculpte', amelioration: 'garniture', l: 2.1, h: 1.0, hauteur: 1, modeles: ['Pierre blonde et cuivres', 'Pierre grise et cuivres'], contreMur: true, lumiere: true, eclairage: { rayon: 3.8, intensite: 1.1 } },
  cheminee_tournebroche: { nom: 'Cheminée à tournebroche', categorie: 'cuisson', niveau: 7, finition: 'marquete', amelioration: 'garniture', l: 2.3, h: 1.0, hauteur: 2.2, modeles: ['Cochon à la broche', 'Volailles à la broche'], contreMur: true, lumiere: true, eclairage: { rayon: 4.5, intensite: 1.15 } },
  grande_cheminee: { nom: 'Grande cheminée', categorie: 'cuisson', niveau: 8, finition: 'dore', amelioration: 'garniture', l: 2.6, h: 1.0, hauteur: 2.6, modeles: ['Marbre blanc et écu', 'Marbre vert et écu'], contreMur: true, lumiere: true, eclairage: { rayon: 5, intensite: 1.2 } },
  cuisine_marbre: { nom: 'Cuisine en marbre', categorie: 'cuisson', niveau: 9, finition: 'serti', amelioration: 'garniture', l: 3.0, h: 1.1, hauteur: 1.1, modeles: ['Marbre blanc et or', 'Marbre vert et or'], contreMur: true, lumiere: true, eclairage: { rayon: 5.2, intensite: 1.2 } },
  table_ronde: { nom: 'Table ronde', categorie: 'table', niveau: 5, finition: 'cire', l: 1.5, h: 1.5, hauteur: 0.78, modeles: ['Rose des vents et goûter', 'Napperon et fruits', 'Dressée pour quatre'] },
  table_sculptee: { nom: 'Table sculptée', categorie: 'table', niveau: 6, finition: 'sculpte', l: 2.2, h: 1.1, hauteur: 0.8, modeles: ['Argenterie et volaille', 'Chemin à glands', 'Chandelier et coupes'] },
  table_marquetee: { nom: 'Table marquetée', categorie: 'table', niveau: 7, finition: 'marquete', l: 2.4, h: 1.15, hauteur: 0.8, modeles: ['Rosaces et porcelaine', 'Échiquier', 'Bouquet et coupes'] },
  table_marbre: { nom: 'Table en marbre', categorie: 'table', niveau: 8, finition: 'dore', l: 2.6, h: 1.2, hauteur: 0.8, modeles: ['Marbre blanc', 'Marbre vert', 'Marbre rose'] },
  table_banquet: { nom: 'Table de banquet', categorie: 'table', niveau: 9, finition: 'serti', l: 3.6, h: 1.25, hauteur: 0.82, modeles: ['Nappe lapis, cochon rôti', 'Nappe pourpre, faisans', 'Nappe ivoire, pièce montée'] },
  chaise_haut_dossier: { nom: 'Chaise à haut dossier', categorie: 'siege', niveau: 5, finition: 'cire', l: 0.58, h: 0.62, hauteur: 1.2, modeles: ['Cuir clouté', 'Drap vert à galon'] },
  fauteuil: { nom: 'Fauteuil', categorie: 'siege', niveau: 6, finition: 'sculpte', l: 0.8, h: 0.8, hauteur: 1.1, modeles: ['Rouge', 'Cuir brun', 'Vert et coussin'] },
  canape: { nom: 'Canapé', categorie: 'siege', niveau: 7, finition: 'marquete', l: 2.0, h: 0.85, hauteur: 1, modeles: ['Velours cramoisi', 'Velours bleu nuit', 'Velours prune'] },
  fauteuil_brode: { nom: 'Fauteuil brodé', categorie: 'siege', niveau: 8, finition: 'dore', l: 0.9, h: 0.9, hauteur: 1.25, modeles: ['Soie ivoire aux roses', 'Soie bleue aux lys', 'Soie verte aux rinceaux'] },
  trone: { nom: 'Trône', categorie: 'siege', niveau: 9, finition: 'serti', amelioration: 'garniture', l: 1.25, h: 1.25, hauteur: 1.9, modeles: ['Pourpre', 'Lapis', 'Émeraude'] },
  bureau_casiers: { nom: 'Bureau à casiers', categorie: 'bureau', niveau: 5, finition: 'cire', l: 1.5, h: 0.85, hauteur: 1.2, modeles: ['Rouleaux et registres', 'Lettres et bourse'], contreMur: true },
  secretaire: { nom: 'Secrétaire', categorie: 'bureau', niveau: 6, finition: 'sculpte', l: 1.55, h: 0.88, hauteur: 1.4, modeles: ['Cuir vert', 'Cuir rouge'], contreMur: true },
  table_ecriture: { nom: 'Table d’écriture marquetée', categorie: 'bureau', niveau: 7, finition: 'marquete', l: 1.8, h: 0.9, hauteur: 0.8, modeles: ['Losanges et longue-vue', 'Étoiles et mappemonde'] },
  bureau_marbre: { nom: 'Bureau en marbre', categorie: 'bureau', niveau: 8, finition: 'dore', l: 2.0, h: 1.0, hauteur: 0.82, modeles: ['Marbre blanc et chartes', 'Marbre vert et carte'] },
  cabinet_royal: { nom: 'Cabinet royal', categorie: 'bureau', niveau: 9, finition: 'serti', l: 2.4, h: 1.2, hauteur: 1.6, modeles: ['Lapis et chartes royales', 'Émeraude et carte du royaume'], contreMur: true },
  cuve_drap: { nom: 'Cuve doublée de drap', categorie: 'bain', niveau: 5, finition: 'cire', l: 1.7, h: 0.95, hauteur: 0.75, modeles: ['Drap blanc à liseré rouge', 'Drap écru à liseré bleu'] },
  baignoire_cuivre: { nom: 'Baignoire en cuivre', categorie: 'bain', niveau: 6, finition: 'sculpte', amelioration: 'garniture', l: 1.8, h: 0.95, hauteur: 0.75, modeles: ['Cuivre martelé', 'Cuivre rouge et serviette'] },
  baignoire_etain: { nom: 'Baignoire d’étain', categorie: 'bain', niveau: 7, finition: 'marquete', amelioration: 'garniture', l: 1.9, h: 1.0, hauteur: 0.78, modeles: ['Bord à perles', 'Frise gravée et pétales'] },
  bain_pierre: { nom: 'Bain en pierre', categorie: 'bain', niveau: 8, finition: 'dore', amelioration: 'garniture', l: 2.1, h: 1.45, hauteur: 0.7, modeles: ['Pierre blonde', 'Pierre grise et mosaïque'] },
  bassin_marbre: { nom: 'Bassin en marbre', categorie: 'bain', niveau: 9, finition: 'serti', amelioration: 'garniture', l: 2.5, h: 1.85, hauteur: 0.6, modeles: ['Fond de lapis', 'Fond d’émeraude'] },
  lampe_huile: { nom: 'Lampe à huile', categorie: 'lumiere', niveau: 5, finition: 'cire', amelioration: 'garniture', l: 0.36, h: 0.36, hauteur: 0.3, modeles: ['À un bec', 'À trois becs'], lumiere: true, eclairage: { rayon: 3.1, intensite: 0.92 } },
  candelabre: { nom: 'Candélabre', categorie: 'lumiere', niveau: 6, finition: 'sculpte', amelioration: 'garniture', l: 0.7, h: 0.7, hauteur: 1.6, modeles: ['À sept bougies', 'À neuf bougies'], lumiere: true, eclairage: { rayon: 4, intensite: 0.85 } },
  torchere: { nom: 'Torchère', categorie: 'lumiere', niveau: 7, finition: 'marquete', amelioration: 'garniture', l: 0.6, h: 0.6, hauteur: 1.8, modeles: ['Vasque de bronze', 'Vasque d’argent'], lumiere: true, eclairage: { rayon: 4.4, intensite: 1 } },
  lustre: { nom: 'Lustre', categorie: 'lumiere', niveau: 8, finition: 'dore', l: 1.2, h: 1.2, hauteur: 2.2, modeles: ['Roue de bois et laiton', 'Couronne dorée'], lumiere: true, eclairage: { rayon: 6, intensite: 0.9 }, suspendu: true },
  lustre_diamants: { nom: 'Lustre à diamants', categorie: 'lumiere', niveau: 9, finition: 'serti', amelioration: 'garniture', l: 1.5, h: 1.5, hauteur: 2.2, modeles: ['Diamants', 'Diamants et saphirs'], lumiere: true, eclairage: { rayon: 7.5, intensite: 1 }, suspendu: true },
  // Trésor : où la famille garde son or. Capacités proposées (en pièces), à régler avec l'économie.
  pot_cache: { nom: 'Pot de terre caché', categorie: 'tresor', niveau: 1, l: 0.35, h: 0.35, hauteur: 0.1, modeles: ['Sous une pierre plate', 'Sous une lame de plancher'], finitionVisible: false, capacite: { or: 50 } },
  bourse_cuir: { nom: 'Bourse et coffret', categorie: 'tresor', niveau: 2, finition: 'huile', l: 0.4, h: 0.3, hauteur: 0.18, modeles: ['Coffret ouvert et bourse', 'Coffret fermé et deux bourses'], capacite: { or: 150 } },
  cassette: { nom: 'Cassette ferrée', categorie: 'tresor', niveau: 3, finition: 'huile', l: 0.5, h: 0.35, hauteur: 0.28, modeles: ['Fermée au cadenas', 'Ouverte sur les pièces'], capacite: { or: 500 } },
  coffre_serrure: { nom: 'Coffre à serrure', categorie: 'tresor', niveau: 4, finition: 'verni', l: 0.9, h: 0.55, hauteur: 0.55, modeles: ['Fermé, gros cadenas', 'Entrouvert', 'Ouvert et plein'], contreMur: true, capacite: { or: 1500 } },
  coffre_cloute: { nom: 'Coffre clouté', categorie: 'tresor', niveau: 5, finition: 'cire', l: 1.0, h: 0.6, hauteur: 0.6, modeles: ['Fermé, deux cadenas', 'Entrouvert', 'Ouvert et plein'], contreMur: true, capacite: { or: 4000 } },
  coffre_fort: { nom: 'Coffre-fort', categorie: 'tresor', niveau: 6, finition: 'sculpte', amelioration: 'garniture', l: 1.0, h: 0.7, hauteur: 0.7, modeles: ['Fermé, trois serrures et clé', 'Entrouvert', 'Ouvert sur les bourses'], contreMur: true, capacite: { or: 10000 } },
  coffre_fort_scelle: { nom: 'Coffre-fort scellé', categorie: 'tresor', niveau: 7, finition: 'marquete', amelioration: 'garniture', l: 1.1, h: 0.75, hauteur: 0.75, modeles: ['Chaînes croisées', 'Ouvert sur les lingots'], contreMur: true, capacite: { or: 25000 } },
  armoire_forte: { nom: 'Armoire forte', categorie: 'tresor', niveau: 8, finition: 'dore', amelioration: 'garniture', l: 1.4, h: 0.7, hauteur: 2, modeles: ['Vantaux clos', 'Ouverte sur les sacs d’or'], contreMur: true, capacite: { or: 50000 } },
  tresor_royal: { nom: 'Trésor royal', categorie: 'tresor', niveau: 9, finition: 'serti', l: 2.0, h: 1.2, hauteur: 0.8, modeles: ['Tapis pourpre', 'Tapis lapis', 'Tapis émeraude'], capacite: { or: 100000 } },
  // Réserves : où la maison garde ses ressources. Capacités proposées (en unités de ressource).
  sacs_grain: { nom: 'Sacs de grain', categorie: 'reserve', niveau: 1, l: 0.8, h: 0.6, hauteur: 0.55, modeles: ['Trois sacs', 'Deux gros sacs', 'Blé et riz'], finitionVisible: false, capacite: { quantite: 12, ressources: ['ble', 'riz', 'farine', 'graines_plants'] } },
  // Une seule sorte par case, au choix. On en aligne autant qu'on veut le long d'un mur : un entrepôt sous un toit.
  casier_bois: { nom: 'Casier de rangement', categorie: 'decor', niveau: 2, l: 1, h: 1, hauteur: 1, modeles: ['Planches claires', 'Planches brunes'], finitionVisible: false, contreMur: true, capacite: { quantite: 60, cases: 1, ressources: RESSOURCES_DE_CASE }, utilite: 'Garde soixante unités d’une seule sorte, celle que tu choisis, à l’abri de la pluie.' },
  rangee_bois: { nom: 'Rangée de casiers', categorie: 'decor', niveau: 2, l: 5, h: 1, hauteur: 1, modeles: ['Planches claires', 'Planches brunes'], finitionVisible: false, contreMur: true, capacite: { quantite: 300, cases: 5, ressources: RESSOURCES_DE_CASE }, utilite: 'Cinq cases de soixante, une seule sorte dans chacune, celle que tu choisis, à l’abri de la pluie.' },
  casier_pierre: { nom: 'Casier de pierre', categorie: 'decor', niveau: 4, l: 1, h: 1, hauteur: 1, modeles: ['Pierre blonde', 'Pierre grise'], finitionVisible: false, contreMur: true, capacite: { quantite: 100, cases: 1, ressources: RESSOURCES_DE_CASE }, utilite: 'Garde cent unités d’une seule sorte, celle que tu choisis, à l’abri de la pluie.' },
  rangee_pierre: { nom: 'Rangée de casiers de pierre', categorie: 'decor', niveau: 4, l: 5, h: 1, hauteur: 1, modeles: ['Pierre blonde', 'Pierre grise'], finitionVisible: false, contreMur: true, capacite: { quantite: 500, cases: 5, ressources: RESSOURCES_DE_CASE }, utilite: 'Cinq cases de cent, une seule sorte dans chacune, celle que tu choisis, à l’abri de la pluie.' },
  casier_marbre: { nom: 'Casier de marbre', categorie: 'decor', niveau: 7, finition: 'marquete', l: 1, h: 1, hauteur: 1, modeles: ['Marbre blanc', 'Marbre vert'], finitionVisible: false, contreMur: true, capacite: { quantite: 140, cases: 1, ressources: RESSOURCES_DE_CASE }, utilite: 'Garde cent quarante unités d’une seule sorte, celle que tu choisis, à l’abri de la pluie.' },
  rangee_marbre: { nom: 'Rangée de casiers de marbre', categorie: 'decor', niveau: 7, finition: 'marquete', l: 5, h: 1, hauteur: 1, modeles: ['Marbre blanc', 'Marbre vert'], finitionVisible: false, contreMur: true, capacite: { quantite: 700, cases: 5, ressources: RESSOURCES_DE_CASE }, utilite: 'Cinq cases de cent quarante, une seule sorte dans chacune, celle que tu choisis, à l’abri de la pluie.' },
  jarre: { nom: 'Jarre de terre', categorie: 'reserve', niveau: 1, l: 0.5, h: 0.5, hauteur: 0.7, modeles: ['Fermée d’un linge', 'Pleine d’eau', 'Pleine d’olives'], finitionVisible: false, capacite: { quantite: 6, ressources: ['lait', 'miel', 'fruits', 'legumes', 'suif', 'oeufs'] } },
  caisse: { nom: 'Caisse de bois', categorie: 'reserve', niveau: 2, finition: 'huile', l: 0.7, h: 0.7, hauteur: 0.5, modeles: ['Clouée', 'Légumes dans la paille', 'Pleine de pommes'], capacite: { quantite: 20, ressources: ['legumes', 'legumes_serre', 'fruits', 'raisin', 'paille', 'poterie', 'clous', 'charbon', 'oeufs'] } },
  huche_pain: { nom: 'Huche à pain', categorie: 'reserve', niveau: 2, finition: 'huile', l: 1.0, h: 0.5, hauteur: 0.8, modeles: ['Miches rondes', 'Pains longs et miches'], contreMur: true, capacite: { quantite: 16, ressources: ['pain', 'farine'] } },
  saloir: { nom: 'Saloir', categorie: 'reserve', niveau: 3, finition: 'huile', l: 0.8, h: 0.6, hauteur: 0.6, modeles: ['Jambons et lard', 'Poissons au sel'], capacite: { quantite: 18, ressources: ['viande', 'poisson', 'poisson_fume', 'sel'] }, utilite: 'La viande et le poisson s’y gardent un à deux ans, et moitié plus avec un peu de sel.' },
  ratelier_outils: { nom: 'Râtelier à outils', categorie: 'reserve', niveau: 3, finition: 'huile', l: 1.4, h: 0.3, hauteur: 1.7, modeles: ['Outils des champs', 'Outils du bâtiment'], contreMur: true, capacite: { quantite: 12, ressources: ['outils'] } },
  garde_manger: { nom: 'Garde-manger', categorie: 'reserve', niveau: 4, finition: 'verni', l: 1.3, h: 0.6, hauteur: 1.8, modeles: ['Porte droite ouverte', 'Porte gauche ouverte'], contreMur: true, capacite: { quantite: 40, ressources: ['poisson', 'oeufs'], groupes: ['nourriture'] } },
  casier_vin: { nom: 'Casier à vin', categorie: 'reserve', niveau: 4, finition: 'verni', l: 1.4, h: 0.5, hauteur: 1.2, modeles: ['Tonnelets à droite', 'Tonnelets à gauche'], contreMur: true, capacite: { quantite: 24, ressources: ['vin', 'vin_bouteille', 'biere', 'bouteilles'] } },
  coffre_grain: { nom: 'Maie à grain', categorie: 'reserve', niveau: 5, finition: 'cire', l: 1.6, h: 0.7, hauteur: 0.9, modeles: ['Fermée, mesure et pelle', 'Ouverte sur le blé'], contreMur: true, capacite: { quantite: 80, ressources: ['ble', 'riz', 'farine', 'graines_plants'] } },
  cellier: { nom: 'Rayonnage de cellier', categorie: 'reserve', niveau: 6, finition: 'sculpte', l: 2.0, h: 0.6, hauteur: 2, modeles: ['Jarres d’abord', 'Sacs d’abord', 'Paniers d’abord'], contreMur: true, capacite: { quantite: 120, ressources: ['ble', 'riz', 'legumes', 'fruits', 'raisin', 'lait', 'poisson', 'sel', 'poterie', 'bouteilles', 'bougies', 'suif', 'cire', 'oeufs'], groupes: ['nourriture'] } },
// Peaux, cuirs, fourrures et étoffes : quatre paliers de même emprise, qui s'améliorent sur place (`PALIERS`, `cases.ts`).
  perche_peaux: { nom: 'Perche à peaux', categorie: 'reserve', niveau: 1, l: 1.6, h: 0.7, hauteur: 1.4, modeles: ['Grandes peaux', 'Petites peaux'], finitionVisible: false, contreMur: true, capacite: { quantite: 16, ressources: ETOFFES }, utilite: 'Tes premières peaux y pendent au sec, avec le cuir, la laine et les étoffes.' },
  armoire_peaux: { nom: 'Armoire à peaux', categorie: 'reserve', niveau: 3, finition: 'huile', l: 1.6, h: 0.7, hauteur: 1.8, modeles: ['Fourrures à gauche', 'Fourrures à droite'], contreMur: true, capacite: { quantite: 50, ressources: ETOFFES }, utilite: 'Des planches et un toit : peaux, fourrures, laine et étoffes s’y gardent longtemps.' },
  armoire_etoffes: { nom: 'Armoire à étoffes', categorie: 'reserve', niveau: 7, finition: 'marquete', l: 1.6, h: 0.7, hauteur: 2, modeles: ['Du rouge au violet', 'Du violet au rouge'], contreMur: true, capacite: { quantite: 100, ressources: ETOFFES }, utilite: 'Cent peaux, cuirs ou coupons rangés par couleur. Le tissu s’y garde mieux que partout ailleurs.' },
  armoire_apparat: { nom: 'Armoire d’apparat', categorie: 'reserve', niveau: 8, finition: 'dore', l: 1.6, h: 0.7, hauteur: 2.2, modeles: ['Hermine et velours rouge', 'Hermine et velours bleu'], contreMur: true, capacite: { quantite: 160, ressources: ETOFFES }, utilite: 'La plus belle : cent soixante peaux, fourrures ou étoffes, sous des dorures.' },
  // Conserver : sécher, pendre à la fumée, tenir au frais. Le fumoir est dehors, dans `mobilier.ts`.
  sechoir_herbes: { nom: 'Séchoir à herbes', categorie: 'reserve', niveau: 1, l: 1.2, h: 0.6, hauteur: 1.5, modeles: ['Deux perches', 'Claie d’osier'], finitionVisible: false, capacite: { quantite: 5, ressources: ['legumes'] } },
  crochets_cheminee: { nom: 'Crochets de cheminée', categorie: 'reserve', niveau: 3, finition: 'huile', l: 1.4, h: 0.45, hauteur: 2, modeles: ['Barre de bois', 'Tringle de fer'], contreMur: true, suspendu: true, capacite: { quantite: 12, ressources: ['viande', 'poisson_fume'] } },
  cave_voutee: { nom: 'Cave voûtée', categorie: 'reserve', niveau: 5, finition: 'cire', l: 2.0, h: 1.4, hauteur: 0.2, modeles: ['Trappe à droite, pierre blonde', 'Trappe à gauche, voûte de brique'], contreMur: true, capacite: { quantite: 100, ressources: ['legumes', 'legumes_serre', 'fruits', 'raisin', 'lait', 'fromage', 'biere', 'vin', 'vin_bouteille', 'viande', 'poisson', 'poisson_fume', 'miel', 'oeufs'] } },
  // Les minéraux : le minerai et le charbon sont dehors (`mobilier.ts`). Cachés tant que les fours sont éteints.
  ratelier_barres: { nom: 'Râtelier à barres', categorie: 'decor', niveau: 2, l: 1.6, h: 0.5, hauteur: 1.3, modeles: ['Six casiers de planches', 'Montants ferrés'], finitionVisible: false, seul: true, capacite: { quantite: 60, ressources: ['fer', 'cuivre', 'etain', 'plomb', 'bronze', 'acier'] }, utilite: 'Garde soixante barres, chaque métal dans son casier.' },
  // L'étable : la pièce couverte où il est posé en devient une (`src/simulation/elevage.ts`). Rangé parmi les décors, comme le râtelier à barres.
  ratelier_foin: { nom: 'Râtelier à foin', categorie: 'decor', niveau: 2, l: 1.8, h: 0.5, hauteur: 1, modeles: ['Paille au pied', 'Paille et cloison', 'Seul'], finitionVisible: false, contreMur: true, seul: true, capacite: { quantite: 24, ressources: ['fourrage', 'paille'] }, utilite: 'Fait d’une pièce couverte une étable : moutons, chèvres, cochons et vaches de l’enclos voisin y dorment au chaud.' },
  // Les ateliers de l'élevage (`src/simulation/fours.ts`) : dans une pièce couverte. Rangés parmi les décors, comme le râtelier.
  rouet: { nom: 'Rouet', categorie: 'decor', niveau: 2, l: 2, h: 1.1, hauteur: 0.9, modeles: ['Bois blond', 'Bois brun'], finitionVisible: false, seul: true, utilite: 'File la laine : huit toisons donnent dix pelotes à une fileuse, huit à qui n’est pas du métier.' },
  egouttoir: { nom: 'Égouttoir à fromage', categorie: 'decor', niveau: 2, l: 1.5, h: 0.7, hauteur: 0.8, modeles: ['Claie d’osier', 'Table à rigole'], finitionVisible: false, contreMur: true, seul: true, utilite: 'Six seaux de lait y font deux fromages en deux jours. Un éleveur ou un fromager n’en perd rien.' },
  moule_chandelles: { nom: 'Moule à chandelles', categorie: 'decor', niveau: 2, l: 0.9, h: 0.6, hauteur: 0.8, modeles: ['Moule de fer', 'Baguettes à tremper'], finitionVisible: false, seul: true, utilite: 'Du suif, ou de la cire, et une mèche de laine : huit bougies. À poser à moins de huit mètres d’un feu.' },
  // Les ateliers du village (chapitre 5, lot A6), dans une pièce couverte aussi. Moudre, brasser, tisser.
  meule_bras: { nom: 'Meule à bras', categorie: 'decor', niveau: 2, l: 1.2, h: 1.2, hauteur: 0.7, modeles: ['Bois clair', 'Bois sombre'], finitionVisible: false, seul: true, utilite: 'Quatre gerbes de blé y donnent un sac de farine, en trois heures. Tout le monde sait moudre.' },
  cuve_biere: { nom: 'Cuve à bière', categorie: 'decor', niveau: 4, l: 1.8, h: 1.8, hauteur: 1, modeles: ['Chaudron de cuivre', 'Chaudron d’étain'], finitionVisible: false, seul: true, utilite: 'Douze gerbes et quatre bûches : huit tonnelets de bière, après deux jours d’ouvrage et quatre de repos. Un brasseur n’en perd rien.' },
  metier_tisser: { nom: 'Métier à tisser', categorie: 'decor', niveau: 3, l: 1.8, h: 2, hauteur: 0.9, modeles: ['Toile rouge', 'Toile bleue'], finitionVisible: false, seul: true, utilite: 'Quatre toisons, quatre pelotes de fil ou quatre bottes de lin à filer : quatre coupons de tissu. Le fil se tisse plus vite. On y fait aussi des tapis. Un tisserand n’en perd rien.' },
  // Chapitre 6 : la couture. Sept habits, le manteau et trois coiffes, que l'on donne à quelqu'un depuis sa fiche (`src/simulation/habits.ts`).
  table_couture: { nom: 'Table de couture', categorie: 'decor', niveau: 3, l: 1.6, h: 0.85, hauteur: 0.8, modeles: ['Drap bleu', 'Drap rouge'], finitionVisible: false, seul: true, utilite: 'On y coupe et l’on y coud des vêtements, des habits chauds, et un habit pour chaque catégorie de gens, du paysan libre à la haute noblesse, des manteaux de fourrure et de quoi se couvrir la tête. Ils se donnent à quelqu’un depuis sa fiche, ou se vendent au marchand. Ils ne s’usent pas.' },
  // Chapitre 6 : les livres. On les écrit au pupitre, on les range à la bibliothèque ; l'un et l'autre font la réputation d'une maison (`LIVRES`, `roles.ts`).
  pupitre_copiste: { nom: 'Pupitre de copiste', categorie: 'decor', niveau: 5, finition: 'cire', l: 1.2, h: 0.75, hauteur: 1, modeles: ['Reliure rouge', 'Reliure bleue'], finitionVisible: false, seul: true, utilite: 'Deux peaux et une pièce de cuir y deviennent un livre, en quatre jours d’ouvrage. Il faut un copiste.' },
  bibliotheque: { nom: 'Bibliothèque', categorie: 'reserve', niveau: 5, finition: 'cire', l: 1.6, h: 0.45, hauteur: 2.1, modeles: ['Rayons simples', 'Écusson rouge'], contreMur: true, capacite: { quantite: 40, ressources: ['livres'] }, utilite: 'Garde quarante livres. Ceux que l’on range chez toi te font mieux estimer du village.' },
  // Et les bijoux : l'orfèvre les fait à son établi, d'argent, d'or et de pierres.
  etabli_orfevre: { nom: 'Établi d’orfèvre', categorie: 'decor', niveau: 5, finition: 'cire', l: 1.4, h: 0.8, hauteur: 0.9, modeles: ['Tablier de cuir roux', 'Tablier de cuir noir'], finitionVisible: false, seul: true, utilite: 'L’argent, l’or et les pierres dégrossies y deviennent des bijoux. Il faut un orfèvre, et un feu à moins de huit mètres.' },
  // Ses chefs-d'œuvre : une pièce à exposer chez soi, sur son présentoir. La première de chaque sorte compte pour l'estime, avec les bijoux (`BIJOUX_CHEZ_SOI`).
  coffret_etoiles: { nom: 'Coffret aux étoiles', categorie: 'decor', niveau: 7, finition: 'marquete', l: 0.8, h: 0.6, hauteur: 1.15, modeles: ['Ciel de nuit', 'Ciel du matin'], finitionVisible: false, seul: true, utilite: 'Un chef-d’œuvre d’orfèvre, d’argent et de lapis-lazuli. Exposé chez toi, le premier te fait mieux estimer du village.' },
  arbre_oiseaux: { nom: 'Arbre aux oiseaux', categorie: 'decor', niveau: 8, finition: 'dore', l: 0.9, h: 0.9, hauteur: 1.7, modeles: ['Oiseaux blancs', 'Oiseaux bleus'], finitionVisible: false, seul: true, utilite: 'Un chef-d’œuvre d’orfèvre : branches d’or, feuilles d’émeraude. Exposé chez toi, le premier te fait mieux estimer du village.' },
  oeuf_nid: { nom: 'Œuf au nid', categorie: 'decor', niveau: 8, finition: 'dore', l: 0.75, h: 0.75, hauteur: 1.3, modeles: ['Nid rond', 'Nid fleuri'], finitionVisible: false, seul: true, utilite: 'Un chef-d’œuvre d’orfèvre : un œuf bleu semé de diamants, dans un nid d’or. Exposé chez toi, le premier te fait mieux estimer du village.' },
  couronne_fete: { nom: 'Couronne de fête', categorie: 'decor', niveau: 9, finition: 'serti', l: 0.8, h: 0.8, hauteur: 1.25, modeles: ['Coussin pourpre', 'Coussin bleu'], finitionVisible: false, seul: true, utilite: 'Le plus beau chef-d’œuvre d’orfèvre, sur son coussin. Exposé chez toi, le premier te fait mieux estimer du village.' },
  ecrin_gemmes: { nom: 'Écrin à gemmes', categorie: 'decor', niveau: 7, finition: 'marquete', l: 0.6, h: 0.4, hauteur: 0.3, modeles: ['Velours rouge', 'Velours bleu'], finitionVisible: false, seul: true, capacite: { quantite: 40, ressources: ['lapis_brut', 'emeraude_brute', 'diamant_brut', 'lapis_lazuli', 'emeraude', 'diamant', 'or', 'argent', ...MONTURES_GARDEES] }, utilite: 'Garde quarante pierres fines, brutes ou taillées, avec un peu d’or, d’argent et des montures.' },
  // Plans de travail : dos au mur, bords droits, pour s'aligner et former une cuisine. Nombre de postes proposé.
  billot: { nom: 'Billot de cuisine', categorie: 'preparation', niveau: 1, l: PROFONDEUR_PLAN, h: PROFONDEUR_PLAN, hauteur: 0.9, modeles: ['Tronc scié', 'Bloc de bois debout'], contreMur: true, finitionVisible: false, usage: { postes: 1 } },
  table_cuisine: { nom: 'Table de cuisine', categorie: 'preparation', niveau: 2, finition: 'huile', l: 1.2, h: PROFONDEUR_PLAN, hauteur: 0.9, modeles: ['Légumes et torchon', 'Pain et oignons'], contreMur: true, usage: { postes: 1 } },
  etabli_cuisine: { nom: 'Plan de travail à étagère', categorie: 'preparation', niveau: 3, finition: 'huile', l: 1.4, h: PROFONDEUR_PLAN, hauteur: 0.9, modeles: ['Marmites et pain', 'Herbes séchées et fromage'], contreMur: true, usage: { postes: 1 } },
  comptoir_cuisine: { nom: 'Comptoir à tiroirs', categorie: 'preparation', niveau: 4, finition: 'verni', l: 1.6, h: PROFONDEUR_PLAN, hauteur: 0.9, modeles: ['Volaille', 'Poissons'], contreMur: true, usage: { postes: 2 } },
  plan_carrele: { nom: 'Plan de travail carrelé', categorie: 'preparation', niveau: 5, finition: 'cire', l: 1.6, h: PROFONDEUR_PLAN, hauteur: 0.9, modeles: ['Terre cuite et cuivres', 'Damier et épices'], contreMur: true, usage: { postes: 2 } },
  pierre_eau: { nom: 'Comptoir de pierre à évier', categorie: 'preparation', niveau: 6, finition: 'sculpte', l: 1.8, h: PROFONDEUR_PLAN, hauteur: 0.9, modeles: ['Pierre blonde, évier à gauche', 'Pierre grise, évier à droite'], contreMur: true, usage: { postes: 2 } },
  comptoir_patissier: { nom: 'Comptoir de pâtissier', categorie: 'preparation', niveau: 7, finition: 'marquete', l: 2.0, h: PROFONDEUR_PLAN, hauteur: 0.9, modeles: ['Pâte étalée et tartes', 'Brioches et crème'], contreMur: true, usage: { postes: 3 } },
  comptoir_marbre: { nom: 'Comptoir de marbre', categorie: 'preparation', niveau: 8, finition: 'dore', l: 2.2, h: PROFONDEUR_PLAN, hauteur: 0.9, modeles: ['Marbre blanc et faisans', 'Marbre vert et volaille', 'Marbre rose et faisan'], contreMur: true, usage: { postes: 3 } },
  office_royal: { nom: 'Office royal', categorie: 'preparation', niveau: 9, finition: 'serti', l: 2.6, h: PROFONDEUR_PLAN, hauteur: 0.9, modeles: ['Marbre blanc et or', 'Marbre de nuit et or'], contreMur: true, usage: { postes: 4 } },
  // Décor : accessoires et animaux. Les animaux et les objets sans bâti ne s'améliorent pas ; les autres changent de cadre ou de caisse.
  balai_seau: { nom: 'Balai et seau', categorie: 'decor', niveau: 1, l: 0.6, h: 0.55, hauteur: 1.2, modeles: ['Balai de paille, seau plein', 'Balai de genêt et serpillière'], finitionVisible: false },
  cruche_bols: { nom: 'Cruche et bols', categorie: 'decor', niveau: 1, l: 0.45, h: 0.38, hauteur: 0.25, modeles: ['Terre cuite', 'Grès bleu', 'Grès clair, trois bols'], finitionVisible: false },
  chat: { nom: 'Chat', categorie: 'decor', niveau: 1, l: 0.5, h: 0.4, hauteur: 0.2, modeles: ['Roux tigré, roulé en rond', 'Noir à gants blancs, assis', 'Tricolore, à plat ventre'], finitionVisible: false, utilite: 'Une compagnie pour la maison. Il ne demande rien.' },
  chien: { nom: 'Chien', categorie: 'decor', niveau: 1, l: 0.9, h: 0.6, hauteur: 0.35, modeles: ['Berger noir et blanc', 'Limier roulé en rond', 'Lévrier allongé'], finitionVisible: false, utilite: 'Une compagnie pour la maison. Il ne demande rien.' },
  peau_bete: { nom: 'Peau de bête', categorie: 'decor', niveau: 2, l: 1.6, h: 1.2, hauteur: 0.02, modeles: ['Mouton', 'Vache tachetée', 'Ours brun'], finitionVisible: false },
  vase_fleurs: { nom: 'Vase de fleurs', categorie: 'decor', niveau: 3, l: 0.4, h: 0.4, hauteur: 0.9, modeles: ['Fleurs des champs', 'Roses', 'Lilas et lys'], finitionVisible: false },
  trophee_chasse: { nom: 'Trophée de chasse', categorie: 'decor', niveau: 4, l: 0.9, h: 0.5, hauteur: 2, modeles: ['Cerf', 'Sanglier', 'Bouquetin'], contreMur: true, finitionVisible: false },
  // Rapportés de la chasse au gros gibier (`src/simulation/chasse.ts`) : ils ne se fabriquent ni ne s'achètent, et attendent parmi les meubles en réserve.
  bois_cerf: { nom: 'Ramure de cerf', categorie: 'decor', niveau: 4, l: 0.95, h: 0.5, hauteur: 2, modeles: ['Grands bois sur écusson'], contreMur: true, finitionVisible: false, utilite: 'Un trophée : tu l’as rapporté de la chasse.' },
  hure_sanglier: { nom: 'Hure de sanglier', categorie: 'decor', niveau: 4, l: 0.7, h: 0.5, hauteur: 2, modeles: ['Défenses et crinière'], contreMur: true, finitionVisible: false, utilite: 'Un trophée : tu l’as rapporté de la chasse.' },
  peau_loup: { nom: 'Peau de loup', categorie: 'decor', niveau: 4, l: 1.7, h: 1.1, hauteur: 0.02, modeles: ['Échine sombre'], finitionVisible: false, utilite: 'Un trophée : tu l’as rapporté de la chasse.' },
  peau_ours: { nom: 'Peau d’ours', categorie: 'decor', niveau: 4, l: 2.2, h: 1.6, hauteur: 0.02, modeles: ['Grand ours brun'], finitionVisible: false, utilite: 'Un trophée : tu l’as rapporté de la chasse.' },
  cage_oiseau: { nom: 'Cage à oiseau', categorie: 'decor', niveau: 4, l: 0.5, h: 0.5, hauteur: 1.4, modeles: ['Serin, cage ronde', 'Pie, cage carrée', 'Deux perruches'], finitionVisible: false, utilite: 'Une compagnie pour la maison. Elle ne demande rien.' },
  instrument: { nom: 'Instrument de musique', categorie: 'decor', niveau: 5, finition: 'cire', l: 0.9, h: 0.45, hauteur: 0.45, modeles: ['Luth', 'Vièle et archet'], finitionVisible: false, utilite: 'Le soir, on en joue : une veillée en musique met de bonne humeur les gens de la maison.' },
  miroir: { nom: 'Miroir sur pied', categorie: 'decor', niveau: 5, finition: 'cire', l: 0.8, h: 0.5, hauteur: 1.7, modeles: ['Glace ovale', 'Glace carrée'] },
  metier_tapisserie: { nom: 'Métier à tapisser', categorie: 'decor', niveau: 6, finition: 'sculpte', l: 1.5, h: 0.75, hauteur: 0.9, modeles: ['Arbre et oiseaux', 'Lys et écu'], utilite: 'Dix pelotes de fil et deux pots de teinture y deviennent une tapisserie, à pendre chez toi, à vendre ou à offrir.' },
  horloge: { nom: 'Horloge astronomique', categorie: 'decor', niveau: 7, finition: 'marquete', l: 0.7, h: 0.7, hauteur: 0.9, modeles: ['Ciel bleu', 'Ciel pourpre'] },
  portrait: { nom: 'Portrait sur chevalet', categorie: 'decor', niveau: 7, finition: 'marquete', l: 0.8, h: 0.7, hauteur: 1.7, modeles: ['La dame', 'Le seigneur'] },
  // Elle sort du métier à tapisser (`src/simulation/fours.ts`) : elle ne se commande pas, et attend parmi les meubles en réserve.
  tapisserie: { nom: 'Tapisserie', categorie: 'decor', niveau: 6, finition: 'sculpte', l: 1.6, h: 0.45, hauteur: 2, modeles: ['Arbre et oiseaux', 'Lys et écu'], contreMur: true, finitionVisible: false, utilite: 'Tissée à la main, elle embellit la maison. Elle se vend un bon prix, ou s’offre.' },
  armure: { nom: 'Armure d’apparat', categorie: 'decor', niveau: 8, finition: 'dore', l: 0.8, h: 0.6, hauteur: 2, modeles: ['Épée, plumet rouge', 'Hallebarde et écu, plumet bleu'], finitionVisible: false },
  buste: { nom: 'Buste lauré', categorie: 'decor', niveau: 8, finition: 'dore', l: 0.55, h: 0.55, hauteur: 1.8, modeles: ['Marbre blanc', 'Bronze'], finitionVisible: false },
  harpe: { nom: 'Harpe de cour', categorie: 'decor', niveau: 9, finition: 'serti', l: 1.1, h: 0.7, hauteur: 1.7, modeles: ['Velours violet', 'Velours vert'], utilite: 'Le soir, on en joue : une veillée en musique met de très bonne humeur les gens de la maison.' },
  // Les métaux et les belles pierres : chacun sert à quelque chose dès aujourd'hui (`utilite`) ; `effets` attend ses règles.
  garde_feu: { nom: 'Garde-feu de fer', categorie: 'decor', niveau: 3, l: 1.2, h: 0.45, hauteur: 0.6, modeles: ['Droit à volutes', 'Bombé à fleurons', 'Trois volets à lys'], finitionVisible: false, capacite: { quantite: 6, ressources: ['bois'] }, utilite: 'Garde six bûches au sec, à côté du feu.', effets: [{ genre: 'epargne_bois', valeur: 0.15, rayon: 2 }] },
  chaudron_cuivre: { nom: 'Chaudron de cuivre', categorie: 'decor', niveau: 4, l: 0.75, h: 0.75, hauteur: 0.8, modeles: ['Sur trépied, soupe et louche', 'Pendu à la crémaillère', 'Sur trépied, couvert'], finitionVisible: false, capacite: { quantite: 4, ressources: ['legumes'] }, utilite: 'Garde quatre paniers de légumes près du feu, prêts pour la soupe.', effets: [{ genre: 'rations', valeur: 0.1, rayon: 5 }] },
  mortier_bronze: { nom: 'Mortier de bronze', categorie: 'decor', niveau: 4, l: 0.5, h: 0.5, hauteur: 0.85, modeles: ['Herbes fraîches', 'Épices', 'Racines'], finitionVisible: false, capacite: { quantite: 2, ressources: ['sel', 'teinture'] }, utilite: 'Garde deux sacs de sel ou de teinture, prêts à piler.', effets: [{ genre: 'aromates', valeur: 0.5, rayon: 5 }] },
  pichets_etain: { nom: 'Pichets d’étain', categorie: 'decor', niveau: 4, l: 0.8, h: 0.45, hauteur: 0.85, modeles: ['Trois mesures', 'Plateau et gobelets', 'Vin et fruits'], finitionVisible: false, capacite: { quantite: 2, ressources: ['biere', 'vin'] }, utilite: 'Garde deux tonnelets de bière ou de vin, déjà tirés pour la table.', effets: [{ genre: 'entrain_boisson', valeur: 0.02, rayon: 5 }] },
  vaisselier_etain: { nom: 'Vaisselier d’étain', categorie: 'rangement', niveau: 5, finition: 'cire', l: 1.5, h: 0.6, hauteur: 2, modeles: ['Plats, gobelets et cuillères', 'Pichets et soupière', 'Piles d’assiettes et linge'], contreMur: true, capacite: { quantite: 20, ressources: ['poterie', 'pain', 'fromage'] }, utilite: 'Garde la vaisselle de terre, le pain et le fromage.', effets: [{ genre: 'gout', valeur: 0.05, rayon: 5 }] },
  evier_gres: { nom: 'Évier de grès', categorie: 'preparation', niveau: 5, finition: 'cire', l: 1.4, h: PROFONDEUR_PLAN, hauteur: 0.9, modeles: ['Grande cuve, seau à gauche', 'Deux cuves, seau à droite'], contreMur: true, usage: { postes: 2 }, capacite: { quantite: 10, ressources: ['legumes', 'poisson', 'lait'] }, utilite: 'Garde les légumes, le poisson et le lait du jour : ils s’y perdent moins vite qu’en tas.', effets: [{ genre: 'temps_cuisine', valeur: 0.1, rayon: 5 }] },
  coutellerie_acier: { nom: 'Coutellerie d’acier', categorie: 'decor', niveau: 5, finition: 'cire', l: 0.7, h: 0.4, hauteur: 0.9, modeles: ['Râtelier de six lames', 'Bloc de hêtre et fendoir'], contreMur: true, capacite: { quantite: 4, ressources: ['outils'] }, utilite: 'Garde quatre outils, à portée de la cuisine.', effets: [{ genre: 'temps_cuisine', valeur: 0.15, rayon: 5 }] },
  miroir_argent: { nom: 'Miroir d’argent', categorie: 'decor', niveau: 6, finition: 'sculpte', l: 0.8, h: 0.45, hauteur: 1.3, modeles: ['Glace ovale', 'Glace carrée'], contreMur: true, capacite: { quantite: 4, ressources: [...BIJOUX_GARDES, 'vetements', 'habits_paysan', 'habits_chauds', 'habits_metier', 'beaux_habits', 'habits_noblesse', 'habits_cour', 'manteaux', 'capuchons', 'chapeaux', 'chaperons'] }, utilite: 'Sa console garde quatre bijoux ou beaux habits.', effets: [{ genre: 'entrain_reveil', valeur: 0.03 }] },
  gueridon_marbre: { nom: 'Guéridon de marbre', categorie: 'table', niveau: 6, finition: 'sculpte', l: 0.8, h: 0.8, hauteur: 0.75, modeles: ['Marbre blanc, étoile', 'Marbre vert, rosace', 'Marbre rose, losanges'], capacite: { quantite: 4, ressources: ['fruits', 'fromage'] }, utilite: 'Son marbre garde quatre parts de fruits ou de fromage.', effets: [{ genre: 'support', valeur: 1 }] },
  cheminee_calcaire: { nom: 'Cheminée de calcaire sculpté', categorie: 'cuisson', niveau: 6, finition: 'sculpte', amelioration: 'garniture', l: 2.2, h: 0.95, hauteur: 2.4, modeles: ['Frise de feuillages', 'Arcatures'], contreMur: true, lumiere: true, eclairage: { rayon: 4.3, intensite: 1.12 }, utilite: 'Un vrai feu : garnie de bûches, elle chauffe et éclaire la maison, et l’on y cuit rôtis et ragoûts.', effets: [{ genre: 'chaleur', valeur: 0.25 }, { genre: 'prestige', valeur: 0.03 }] },
  aiguiere_argent: { nom: 'Aiguière d’argent', categorie: 'decor', niveau: 7, finition: 'marquete', l: 0.75, h: 0.5, hauteur: 0.95, modeles: ['Bassin perlé', 'Bassin à godrons'], capacite: { quantite: 4, ressources: ['tissu'] }, utilite: 'Sa table garde quatre coupons de tissu, au sec.', effets: [{ genre: 'sante', valeur: 0.1, rayon: 8 }] },
  nef_or: { nom: 'Nef de table en or', categorie: 'decor', niveau: 8, finition: 'dore', l: 1.15, h: 0.7, hauteur: 1.2, modeles: ['Grande voile, velours pourpre', 'Deux mâts, velours bleu'], capacite: { quantite: 4, ressources: ['sel', ...BIJOUX_GARDES] }, utilite: 'Garde le sel du seigneur et ses bijoux. C’est surtout une fortune : elle compte dans la richesse du domaine, que regarde le marchand.', effets: [{ genre: 'prestige', valeur: 0.1 }] },
  // La mise à jour des maisons (`MEUBLES_MAISONS`) : les réserves que l'on voit, et l'or. Cachés tant qu'elle est éteinte.
  tonneau_gros: { nom: 'Gros tonneau ouvert', categorie: 'reserve', niveau: 3, l: 1, h: 1, hauteur: 1.1, modeles: ['Chêne clair', 'Chêne brun'], finitionVisible: false, capacite: { quantite: 40, ressources: ['biere', 'vin', 'poisson', 'viande', 'sel', 'fruits'] }, utilite: 'Quarante places : la viande, le poisson et les fruits s’y empilent en couches, la bière et le vin s’y voient baisser.' },
  tonneau_robinet: { nom: 'Tonneau à robinet', categorie: 'reserve', niveau: 4, l: 1.05, h: 1.25, hauteur: 1, modeles: ['Chêne clair', 'Chêne brun'], finitionVisible: false, capacite: { quantite: 40, ressources: ['vin', 'biere'] }, utilite: 'Pour le vin et la bière : quarante mesures. Sa trappe vitrée et sa jauge disent ce qu’il en reste.' },
  barre_viande: { nom: 'Barre à viande', categorie: 'reserve', niveau: 2, l: 2.4, h: 0.5, hauteur: 2, modeles: ['Barre claire', 'Barre brune'], finitionVisible: false, contreMur: true, suspendu: true, capacite: { quantite: 12, ressources: ['viande', 'poisson_fume'] }, utilite: 'Douze crochets le long du mur, un par quartier de viande ou par poisson fumé.' },
  couronne_viande: { nom: 'Couronne à viande', categorie: 'reserve', niveau: 3, l: 1.6, h: 1.6, hauteur: 2.2, modeles: ['Fer noir', 'Fer poli'], finitionVisible: false, suspendu: true, capacite: { quantite: 12, ressources: ['viande', 'poisson_fume'] }, utilite: 'Un cercle de fer au plafond : douze crochets, la viande tout autour. On passe dessous.' },
  cordes_viande: { nom: 'Cordes à viande', categorie: 'reserve', niveau: 1, l: 2.8, h: 1.4, hauteur: 2.2, modeles: ['Corde blonde', 'Corde brune'], finitionVisible: false, suspendu: true, capacite: { quantite: 12, ressources: ['viande', 'poisson_fume'] }, utilite: 'Deux cordes tendues au-dessus de la pièce, six crochets sur chacune. On passe dessous.' },
  table_fromages: { nom: 'Table à fromages', categorie: 'reserve', niveau: 4, l: 1.65, h: 0.75, hauteur: 0.9, modeles: ['Claies claires', 'Claies brunes'], finitionVisible: false, capacite: { quantite: 30, ressources: ['fromage'] }, utilite: 'Trente meules sur trois étages, chacune à sa place.' },
  tas_or: { nom: 'Tas d’or', categorie: 'decor', niveau: 1, l: 2.7, h: 1.78, hauteur: 0.4, modeles: ['Grand sommet à gauche', 'Grand sommet à droite'], finitionVisible: false, utilite: 'Montre les pièces qui ne tiennent pas dans tes coffres : plus tu en as, plus il grossit. Il n’est pas à l’abri du prêteur.' },
  sac_pieces: { nom: 'Sac de pièces', categorie: 'decor', niveau: 2, l: 0.42, h: 0.42, hauteur: 0.3, modeles: ['Cuir brun', 'Cuir rouge', 'Cuir fauve'], finitionVisible: false, utilite: 'Garde 1 500 pièces, posé sur une table ou un autre meuble plat. Il se remplit après les coffres, et n’est pas à l’abri du prêteur.' },
  pile_lingots: { nom: 'Pile de lingots', categorie: 'decor', niveau: 1, l: 2.6, h: 1.9, hauteur: 0.35, modeles: ['Bien alignée', 'Empilée à la main'], finitionVisible: false, capacite: { quantite: 30, ressources: ['lingot_or'] }, utilite: 'Trente lingots d’or par terre, empilés en croix. Elle n’est pas à l’abri du prêteur.' },
  // La forge du joueur : l'une et l'autre à moins de 4 m d'un foyer (`FORGE`, dans `src/simulation/donnees/outils.ts`).
  enclume: { nom: 'Enclume', categorie: 'decor', niveau: 2, l: 0.6, h: 0.4, hauteur: 0.75, modeles: ['À une corne, billot brut', 'À deux cornes, billot cerclé'], finitionVisible: false, utilite: 'Avec un foyer, on y forge des clous ; avec un soufflet en plus, tu peux forger tes outils.' },
  soufflet_forge: { nom: 'Soufflet de forge', categorie: 'decor', niveau: 2, l: 0.6, h: 1.2, hauteur: 0.9, modeles: ['Cuir brun, clous de fer', 'Cuir rouge, clous de laiton'], finitionVisible: false, utilite: 'Avec un foyer et une enclume, permet de forger tes outils.' },
} satisfies Record<string, Fiche>;

export type IdMeuble = keyof typeof FICHES;
/** Ceux que la mise à jour des maisons apporte : ni montrés, ni proposés, ni conseillés tant qu'elle est éteinte (`simulation.demeures` absent). */
export const MEUBLES_MAISONS: ReadonlySet<string> = new Set<IdMeuble>(['tonneau_gros', 'tonneau_robinet', 'barre_viande', 'couronne_viande', 'cordes_viande', 'table_fromages', 'tas_or', 'sac_pieces', 'pile_lingots']);
const JOYAUX: readonly IdRessource[] = [...BIJOUX_GARDES, ...MONTURES_GARDEES, 'lapis_lazuli', 'emeraude', 'diamant', 'lingot_or'];
const joyaux = (quantite: number): CapaciteReserve => ({ quantite, ressources: JOYAUX });
/** Ce que ces meubles gardent une fois les maisons allumées (`capaciteIci`, `stocks.ts`) ; éteintes, leur fiche seule compte. Aux coffres d'argent : des places À PART, pour les bijoux et les pierres ; ils gardent autant de pièces qu'avant. */
export const CAPACITES_MAISONS: Readonly<Record<string, CapaciteReserve>> = {
  tonneau: { quantite: 18, ressources: [...FICHES.tonneau.capacite.ressources, 'fruits'] },
  caisse: { quantite: 40, ressources: [...FICHES.caisse.capacite.ressources, 'pain'] },
  // Décidé par le créateur : les bougies vont aussi dans la commode.
  commode: { quantite: FICHES.commode.capacite.quantite, ressources: [...FICHES.commode.capacite.ressources, 'bougies'] },
  pot_cache: joyaux(1), bourse_cuir: joyaux(2), cassette: joyaux(3), coffre_serrure: joyaux(4), coffre_cloute: joyaux(8), coffre_fort: joyaux(13), coffre_fort_scelle: joyaux(16), armoire_forte: joyaux(20), tresor_royal: joyaux(30),
};

export const MEUBLES: Readonly<Record<string, FicheMeuble>> = Object.fromEntries(
  Object.entries<Fiche>(FICHES).map(([id, f]) => [id, { contreMur: false, lumiere: false, ...f, id }]),
);

/** Toutes les fiches, ou celles d'une catégorie, du plus bas au plus haut niveau. */
export function listerMeubles(categorie?: CategorieMeuble): FicheMeuble[] {
  return Object.values(MEUBLES)
    .filter((f) => !categorie || f.categorie === categorie)
    .sort((a, b) => a.niveau - b.niveau);
}
