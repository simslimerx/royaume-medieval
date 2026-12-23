import type { IdFinition } from './finitions';

/**
 * Catalogue des meubles, lu par le dessin et par le jeu. Aucun dessin ici.
 * Ajouter un meuble = une fiche ici + une fonction dans le registre de `src/rendu/meubles/index.ts`.
 */
export type CategorieMeuble = 'lit' | 'rangement' | 'cuisson' | 'table' | 'siege' | 'bureau' | 'bain' | 'lumiere' | 'decor';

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
  /** Éclaire la nuit. */
  lumiere: boolean;
  /** Puissance de la lumière ; présent si et seulement si `lumiere`. La clarté d'une pièce est la somme de ses sources. */
  eclairage?: Eclairage;
  /** Pend du plafond : se pose au-dessus des autres meubles et ne gêne pas le passage. */
  suspendu?: boolean;
  /** Matières et ornements (voir `finitions.ts`) ; absent : le dessin a les siens. */
  finition?: IdFinition;
  /** `false` : meuble de pierre ou de métal, sans bâti à embellir ; une autre finition n'y change rien, ne pas proposer de l'améliorer. */
  finitionVisible?: boolean;
}

export interface Eclairage {
  /** Portée de la tache de lumière, en mètres. */
  rayon: number;
  /** Éclat près de la source : environ 0,8 pour une bougie, 1 pour un foyer. */
  intensite: number;
}

type Fiche = Omit<FicheMeuble, 'id' | 'contreMur' | 'lumiere'> & { contreMur?: boolean; lumiere?: boolean };

const FICHES = {
  paillasse: { nom: 'Paillasse', categorie: 'lit', niveau: 1, l: 0.9, h: 1.9, hauteur: 0.2, modeles: ['Tas de paille sur toile', 'Sac de toile rapiécé', 'Cadre de rondins'] },
  lit_bois: { nom: 'Lit en bois', categorie: 'lit', niveau: 3, l: 1.2, h: 2.0, hauteur: 0.55, modeles: ['Couverture rouge', 'Couverture verte à carreaux', 'Couverture bleue à rayures'] },
  coffre: { nom: 'Coffre', categorie: 'rangement', niveau: 2, l: 0.9, h: 0.5, hauteur: 0.5, modeles: ['Ferré', 'Couvercle bombé', 'Peint à cornières'], contreMur: true },
  etagere: { nom: 'Étagère', categorie: 'rangement', niveau: 3, l: 1.2, h: 0.4, hauteur: 1.6, modeles: ['Livres', 'Pots et bocaux', 'Paniers'], contreMur: true },
  foyer: { nom: 'Foyer', categorie: 'cuisson', niveau: 1, l: 0.8, h: 0.8, hauteur: 0.15, modeles: ['Cercle de galets', 'Braises sous une grille'], lumiere: true, eclairage: { rayon: 3, intensite: 1 } },
  atre_pierre: { nom: 'Âtre en pierre', categorie: 'cuisson', niveau: 2, l: 1.4, h: 0.7, hauteur: 1.4, modeles: ['À piliers carrés', 'Arrondi avec chaudron'], contreMur: true, lumiere: true, eclairage: { rayon: 4.2, intensite: 1.15 } },
  souche: { nom: 'Souche', categorie: 'table', niveau: 1, l: 0.6, h: 0.6, hauteur: 0.45, modeles: ['Billot rond', 'Souche à racines'] },
  table_bois: { nom: 'Table en bois', categorie: 'table', niveau: 3, l: 1.8, h: 0.9, hauteur: 0.75, modeles: ['Nue', 'Avec nappe', 'Dressée'] },
  chaise: { nom: 'Chaise', categorie: 'siege', niveau: 3, l: 0.5, h: 0.5, hauteur: 0.8, modeles: ['Assise paillée', 'Dossier courbe et coussin'] },
  bougie: { nom: 'Bougie', categorie: 'lumiere', niveau: 1, l: 0.2, h: 0.2, hauteur: 0.2, modeles: ['Bougeoir de cuivre', 'Sur soucoupe', 'Chandelle en pot'], lumiere: true, eclairage: { rayon: 1.8, intensite: 0.8 } },
  lanterne: { nom: 'Lanterne', categorie: 'lumiere', niveau: 3, l: 0.3, h: 0.3, hauteur: 0.35, modeles: ['Carrée en fer', 'Octogonale en cuivre'], lumiere: true, eclairage: { rayon: 3, intensite: 0.9 } },
  tapis: { nom: 'Tapis', categorie: 'decor', niveau: 2, l: 2.0, h: 1.4, hauteur: 0.01, modeles: ['Rouge à médaillon', 'À losanges', 'Tressé paysan'] },
  tonneau: { nom: 'Tonneau', categorie: 'rangement', niveau: 2, l: 0.7, h: 0.7, hauteur: 0.85, modeles: ['Debout, fermé', 'Ouvert, plein de pommes', 'Couché sur chevalet'] },
  banc: { nom: 'Banc', categorie: 'siege', niveau: 2, l: 1.6, h: 0.4, hauteur: 0.45, modeles: ['Planche sur deux pieds', 'À dossier', 'Coussin long'] },
  baquet: { nom: 'Baquet', categorie: 'bain', niveau: 3, l: 1.0, h: 1.0, hauteur: 0.6, modeles: ['Rond, eau fumante', 'Ovale avec drap', 'Avec seau et brosse'] },
  plante_pot: { nom: 'Plante en pot', categorie: 'decor', niveau: 2, l: 0.5, h: 0.5, hauteur: 0.7, modeles: ['Fougère en terre cuite', 'Arbuste taillé en bac', 'Plante fleurie'] },
  // Échelons ajoutés pour que chaque famille monte du niveau 1 au niveau 4.
  lit_planches: { nom: 'Lit de planches', categorie: 'lit', niveau: 2, l: 1.0, h: 1.9, hauteur: 0.4, modeles: ['Cadre brut et paillasse', 'Couverture de laine grise', 'Peau en couverture'] },
  lit_sculpte: { nom: 'Lit sculpté', categorie: 'lit', niveau: 4, l: 1.4, h: 2.1, hauteur: 0.7, modeles: ['Prune à médaillon', 'Émeraude à rinceaux', 'Bleu nuit à semis de fleurs'] },
  panier: { nom: 'Panier', categorie: 'rangement', niveau: 1, l: 0.5, h: 0.5, hauteur: 0.3, modeles: ['Osier rond, vide', 'Plein de légumes', 'Hotte ovale à anse'] },
  armoire: { nom: 'Armoire', categorie: 'rangement', niveau: 4, l: 1.3, h: 0.6, hauteur: 1.9, modeles: ['Portes à panneaux', 'Portes ferrées', 'Porte entrouverte sur le linge'], contreMur: true },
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
  buffet: { nom: 'Buffet', categorie: 'rangement', niveau: 5, finition: 'cire', l: 1.4, h: 0.6, hauteur: 1, modeles: ['Vaisselle d’étain', 'Chemin brodé et faïence', 'Fruits et carafe'], contreMur: true },
  commode: { nom: 'Commode', categorie: 'rangement', niveau: 6, finition: 'sculpte', l: 1.45, h: 0.65, hauteur: 0.95, modeles: ['Soie rose, tiroir de soieries', 'Soie bleue, tiroir de linge fin', 'Soie verte, coffret à bijoux'], contreMur: true },
  cabinet_tiroirs: { nom: 'Cabinet à tiroirs', categorie: 'rangement', niveau: 7, finition: 'marquete', l: 1.5, h: 0.65, hauteur: 1.5, modeles: ['Sablier et aigle de bronze', 'Mappemonde et coquillage'], contreMur: true },
  armoire_marquetee: { nom: 'Armoire marquetée', categorie: 'rangement', niveau: 8, finition: 'dore', l: 1.65, h: 0.72, hauteur: 2.2, modeles: ['Rosaces, porcelaine bleue', 'Soleils, porcelaine rouge', 'Rinceaux, porcelaine verte'], contreMur: true },
  armoire_joyaux: { nom: 'Armoire à joyaux', categorie: 'rangement', niveau: 9, finition: 'serti', l: 1.8, h: 0.78, hauteur: 2.3, modeles: ['Émeraudes', 'Lapis-lazuli', 'Diamants'], contreMur: true },
  fourneau_brique: { nom: 'Fourneau de brique', categorie: 'cuisson', niveau: 5, finition: 'cire', finitionVisible: false, l: 1.8, h: 0.95, hauteur: 0.95, modeles: ['Marmite et poêle', 'Chaudron et bouilloire'], contreMur: true, lumiere: true, eclairage: { rayon: 3.6, intensite: 1.05 } },
  cuisiniere_pierre: { nom: 'Cuisinière en pierre', categorie: 'cuisson', niveau: 6, finition: 'sculpte', finitionVisible: false, l: 2.1, h: 1.0, hauteur: 1, modeles: ['Pierre blonde et cuivres', 'Pierre grise et cuivres'], contreMur: true, lumiere: true, eclairage: { rayon: 3.8, intensite: 1.1 } },
  cheminee_tournebroche: { nom: 'Cheminée à tournebroche', categorie: 'cuisson', niveau: 7, finition: 'marquete', finitionVisible: false, l: 2.3, h: 1.0, hauteur: 2.2, modeles: ['Cochon à la broche', 'Volailles à la broche'], contreMur: true, lumiere: true, eclairage: { rayon: 4.5, intensite: 1.15 } },
  grande_cheminee: { nom: 'Grande cheminée', categorie: 'cuisson', niveau: 8, finition: 'dore', finitionVisible: false, l: 2.6, h: 1.0, hauteur: 2.6, modeles: ['Marbre blanc et écu', 'Marbre vert et écu'], contreMur: true, lumiere: true, eclairage: { rayon: 5, intensite: 1.2 } },
  cuisine_marbre: { nom: 'Cuisine en marbre', categorie: 'cuisson', niveau: 9, finition: 'serti', finitionVisible: false, l: 3.0, h: 1.1, hauteur: 1.1, modeles: ['Marbre blanc et or', 'Marbre vert et or'], contreMur: true, lumiere: true, eclairage: { rayon: 5.2, intensite: 1.2 } },
  table_ronde: { nom: 'Table ronde', categorie: 'table', niveau: 5, finition: 'cire', l: 1.5, h: 1.5, hauteur: 0.78, modeles: ['Rose des vents et goûter', 'Napperon et fruits', 'Dressée pour quatre'] },
  table_sculptee: { nom: 'Table sculptée', categorie: 'table', niveau: 6, finition: 'sculpte', l: 2.2, h: 1.1, hauteur: 0.8, modeles: ['Argenterie et volaille', 'Chemin à glands', 'Chandelier et coupes'] },
  table_marquetee: { nom: 'Table marquetée', categorie: 'table', niveau: 7, finition: 'marquete', l: 2.4, h: 1.15, hauteur: 0.8, modeles: ['Rosaces et porcelaine', 'Échiquier', 'Bouquet et coupes'] },
  table_marbre: { nom: 'Table en marbre', categorie: 'table', niveau: 8, finition: 'dore', l: 2.6, h: 1.2, hauteur: 0.8, modeles: ['Marbre blanc', 'Marbre vert', 'Marbre rose'] },
  table_banquet: { nom: 'Table de banquet', categorie: 'table', niveau: 9, finition: 'serti', l: 3.6, h: 1.25, hauteur: 0.82, modeles: ['Nappe lapis, cochon rôti', 'Nappe pourpre, faisans', 'Nappe ivoire, pièce montée'] },
  chaise_haut_dossier: { nom: 'Chaise à haut dossier', categorie: 'siege', niveau: 5, finition: 'cire', l: 0.58, h: 0.62, hauteur: 1.2, modeles: ['Cuir clouté', 'Drap vert à galon'] },
  fauteuil: { nom: 'Fauteuil', categorie: 'siege', niveau: 6, finition: 'sculpte', l: 0.8, h: 0.8, hauteur: 1.1, modeles: ['Rouge', 'Cuir brun', 'Vert et coussin'] },
  canape: { nom: 'Canapé', categorie: 'siege', niveau: 7, finition: 'marquete', l: 2.0, h: 0.85, hauteur: 1, modeles: ['Velours cramoisi', 'Velours bleu nuit', 'Velours prune'] },
  fauteuil_brode: { nom: 'Fauteuil brodé', categorie: 'siege', niveau: 8, finition: 'dore', l: 0.9, h: 0.9, hauteur: 1.25, modeles: ['Soie ivoire aux roses', 'Soie bleue aux lys', 'Soie verte aux rinceaux'] },
  trone: { nom: 'Trône', categorie: 'siege', niveau: 9, finition: 'serti', finitionVisible: false, l: 1.25, h: 1.25, hauteur: 1.9, modeles: ['Pourpre', 'Lapis', 'Émeraude'] },
  bureau_casiers: { nom: 'Bureau à casiers', categorie: 'bureau', niveau: 5, finition: 'cire', l: 1.5, h: 0.85, hauteur: 1.2, modeles: ['Rouleaux et registres', 'Lettres et bourse'], contreMur: true },
  secretaire: { nom: 'Secrétaire', categorie: 'bureau', niveau: 6, finition: 'sculpte', l: 1.55, h: 0.88, hauteur: 1.4, modeles: ['Cuir vert', 'Cuir rouge'], contreMur: true },
  table_ecriture: { nom: 'Table d’écriture marquetée', categorie: 'bureau', niveau: 7, finition: 'marquete', l: 1.8, h: 0.9, hauteur: 0.8, modeles: ['Losanges et longue-vue', 'Étoiles et mappemonde'] },
  bureau_marbre: { nom: 'Bureau en marbre', categorie: 'bureau', niveau: 8, finition: 'dore', l: 2.0, h: 1.0, hauteur: 0.82, modeles: ['Marbre blanc et chartes', 'Marbre vert et carte'] },
  cabinet_royal: { nom: 'Cabinet royal', categorie: 'bureau', niveau: 9, finition: 'serti', l: 2.4, h: 1.2, hauteur: 1.6, modeles: ['Lapis et chartes royales', 'Émeraude et carte du royaume'], contreMur: true },
  cuve_drap: { nom: 'Cuve doublée de drap', categorie: 'bain', niveau: 5, finition: 'cire', l: 1.7, h: 0.95, hauteur: 0.75, modeles: ['Drap blanc à liseré rouge', 'Drap écru à liseré bleu'] },
  baignoire_cuivre: { nom: 'Baignoire en cuivre', categorie: 'bain', niveau: 6, finition: 'sculpte', finitionVisible: false, l: 1.8, h: 0.95, hauteur: 0.75, modeles: ['Cuivre martelé', 'Cuivre rouge et serviette'] },
  baignoire_etain: { nom: 'Baignoire d’étain', categorie: 'bain', niveau: 7, finition: 'marquete', finitionVisible: false, l: 1.9, h: 1.0, hauteur: 0.78, modeles: ['Bord à perles', 'Frise gravée et pétales'] },
  bain_pierre: { nom: 'Bain en pierre', categorie: 'bain', niveau: 8, finition: 'dore', finitionVisible: false, l: 2.1, h: 1.45, hauteur: 0.7, modeles: ['Pierre blonde', 'Pierre grise et mosaïque'] },
  bassin_marbre: { nom: 'Bassin en marbre', categorie: 'bain', niveau: 9, finition: 'serti', finitionVisible: false, l: 2.5, h: 1.85, hauteur: 0.6, modeles: ['Fond de lapis', 'Fond d’émeraude'] },
  lampe_huile: { nom: 'Lampe à huile', categorie: 'lumiere', niveau: 5, finition: 'cire', finitionVisible: false, l: 0.36, h: 0.36, hauteur: 0.3, modeles: ['À un bec', 'À trois becs'], lumiere: true, eclairage: { rayon: 3.1, intensite: 0.92 } },
  candelabre: { nom: 'Candélabre', categorie: 'lumiere', niveau: 6, finition: 'sculpte', finitionVisible: false, l: 0.7, h: 0.7, hauteur: 1.6, modeles: ['À sept bougies', 'À neuf bougies'], lumiere: true, eclairage: { rayon: 4, intensite: 0.85 } },
  torchere: { nom: 'Torchère', categorie: 'lumiere', niveau: 7, finition: 'marquete', finitionVisible: false, l: 0.6, h: 0.6, hauteur: 1.8, modeles: ['Vasque de bronze', 'Vasque d’argent'], lumiere: true, eclairage: { rayon: 4.4, intensite: 1 } },
  lustre: { nom: 'Lustre', categorie: 'lumiere', niveau: 8, finition: 'dore', l: 1.2, h: 1.2, hauteur: 2.2, modeles: ['Roue de bois et laiton', 'Couronne dorée'], lumiere: true, eclairage: { rayon: 6, intensite: 0.9 }, suspendu: true },
  lustre_diamants: { nom: 'Lustre à diamants', categorie: 'lumiere', niveau: 9, finition: 'serti', finitionVisible: false, l: 1.5, h: 1.5, hauteur: 2.2, modeles: ['Diamants', 'Diamants et saphirs'], lumiere: true, eclairage: { rayon: 7.5, intensite: 1 }, suspendu: true },
} satisfies Record<string, Fiche>;

export type IdMeuble = keyof typeof FICHES;

export const MEUBLES: Readonly<Record<string, FicheMeuble>> = Object.fromEntries(
  Object.entries<Fiche>(FICHES).map(([id, f]) => [id, { contreMur: false, lumiere: false, ...f, id }]),
);

/** Toutes les fiches, ou celles d'une catégorie, du plus bas au plus haut niveau. */
export function listerMeubles(categorie?: CategorieMeuble): FicheMeuble[] {
  return Object.values(MEUBLES)
    .filter((f) => !categorie || f.categorie === categorie)
    .sort((a, b) => a.niveau - b.niveau);
}
