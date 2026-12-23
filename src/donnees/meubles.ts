/**
 * Catalogue des meubles, lu par le dessin et par le jeu. Aucun dessin ici.
 * Ajouter un meuble = une fiche ici + une fonction dans le registre de `src/rendu/meubles/index.ts`.
 */
export type CategorieMeuble = 'lit' | 'rangement' | 'cuisson' | 'table' | 'siege' | 'lumiere' | 'bain' | 'decor';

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
