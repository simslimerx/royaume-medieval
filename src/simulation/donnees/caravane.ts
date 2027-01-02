import type { Pieces } from '../contrat';

/**
 * La caravane du départ (décision du créateur) : non des ressources, mais une maison en pièces toutes faites, à monter où l'on veut. Aucune
 * logique ici. Une maison de 4 m sur 3 demande 14 m de murs, 12 m² de plancher et de toit ; le reste est la marge pour une autre forme.
 */
export const LOT: Pieces = { mur: 16, plancher: 14, toit: 14, porte: 1, fenetre: 2, lit: 1 };
export const LOT_VIDE: Pieces = { mur: 0, plancher: 0, toit: 0, porte: 0, fenetre: 0, lit: 0 };
/** Ce que chaque pièce sait remplacer, par matériau ou modèle : murs de bois, plancher, panneaux de toit simples, porte de planches, volets. */
export const PIECES: Readonly<Record<Exclude<keyof Pieces, 'lit'>, { poste: string; materiaux: readonly string[] }>> = {
  mur: { poste: 'mur', materiaux: ['bois'] },
  plancher: { poste: 'sol', materiaux: ['bois'] },
  toit: { poste: 'toit', materiaux: ['chaume', 'bardeaux'] },
  porte: { poste: 'porte', materiaux: ['porte_planches'] },
  fenetre: { poste: 'fenetre', materiaux: ['volet_bois'] },
};
/** Le lit déjà monté : on le pose, rien à fabriquer. */
export const LIT_CARAVANE = 'lit_planches';
/** Monter une pièce prend cette part du temps qu'il faudrait pour la bâtir : deux jours pour toute la maison, seul. */
export const MONTAGE = 0.3;
/** Au premier jour, on déballe d'abord : ce chantier passe avant le reste, tant que tout vient de la caravane. */
export const URGENCE_MONTAGE = 30;
export const CARAVANE = {
  id: 'caravane',
  /** L'objet posé, tel que le catalogue le connaît ; le dessin montre la caravane à sa place. */
  type: 'charrette',
  /** Au sec sous la bâche : nourriture, graines, outils. */
  capacite: 60,
  /** Elle attend à tant de mètres du personnage au moins, au plus. */
  pres: 4,
  loin: 30,
} as const;
/**
 * Place qu'elle prend autour de son centre (m), âne compris, puis le chariot seul, et où se tient celui qui décharge. Les nombres du dessin
 * (`src/rendu/chantiers/caravane.ts`) : un essai vérifie qu'ils restent pareils, sans que les règles chargent les dessins.
 */
export const EMPRISE = { caravane: { x0: -1.6, y0: -3.3, x1: 3.5, y1: 2.35 }, chariot: { x0: -1.6, y0: -3.3, x1: 1.6, y1: 2.35 }, decharge: { x: 0.1, y: 2.75 } } as const;
