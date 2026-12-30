import type { Pose } from '../../rendu/personnages/poses';

/** Qui fait quoi sur un chantier, dans un champ, autour d'un arbre. Aucune logique ici. */
export type RoleChantier =
  | 'mur' | 'mur_face' | 'mur_suite' | 'mur_haut' | 'piquet' | 'cordeau' | 'tranchee' | 'tranchee_face' | 'tranchee_suite' | 'scier' | 'raboter' | 'matiere' | 'toit' | 'toit_second' | 'passeur' | 'porte' | 'fenetre' | 'navette'
  | 'sol' | 'sol_2' | 'sol_3' | 'sol_4'
  /** Pas de place à lui : il travaille là où l'ouvrage avance. */
  | 'base';
export const ROLES_CHANTIER: Readonly<Record<RoleChantier, string>> = {
  mur: 'monte le mur', mur_face: 'monte le mur d’en face', mur_suite: 'ajuste le mur', mur_haut: 'monte le haut du mur', piquet: 'plante les piquets', cordeau: 'tend le cordeau', tranchee: 'creuse la tranchée', tranchee_face: 'creuse en face', tranchee_suite: 'pose les fondations',
  scier: 'scie les pièces', raboter: 'ajuste les portes et les volets', matiere: 'prépare les matériaux', toit: 'travaille sur le toit', toit_second: 'travaille sur le toit', passeur: 'monte les pièces à l’échelle', porte: 'pose la porte', fenetre: 'pose les fenêtres', navette: 'porte les pièces de la caravane',
  base: 'travaille à un ouvrage', sol: 'fait le sol', sol_2: 'fait le sol', sol_3: 'fait le sol', sol_4: 'fait le sol',
};
/** Par étape, le premier rôle est celui sans lequel rien n'avance ; les suivants, dans l'ordre où l'on arrive. */
export const ROLES_MAISON = {
  piquets: ['piquet', 'cordeau', 'mur_suite', 'matiere'],
  fondations: ['tranchee', 'tranchee_face', 'tranchee_suite', 'matiere'],
  murs_bas: ['mur', 'scier', 'mur_face', 'matiere'],
  murs: ['mur', 'scier', 'mur_haut', 'mur_face', 'matiere'],
  charpente: ['toit', 'scier', 'passeur', 'toit_second'],
  toit_bas: ['toit', 'passeur', 'matiere', 'toit_second'],
  toit: ['toit', 'passeur', 'matiere', 'toit_second'],
  portes: ['toit', 'porte', 'raboter', 'passeur'],
  fenetres: ['toit', 'fenetre', 'raboter', 'passeur'],
  sols: ['sol', 'sol_2', 'sol_3', 'sol_4'],
  retouche: ['mur', 'mur_face', 'mur_suite', 'matiere'],
} as const satisfies Record<string, readonly RoleChantier[]>;

/** Gestes que les personnages n'ont pas encore, et celui qui les remplace d'ici là. Dès que la pose existe dans `POSES`, elle sert. */
export const GESTES_REPLI = {
  grimper_echelle: 'marcher', couvrir_toit: 'cueillir', clouer_charpente: 'marteler', monter_piece: 'donner', tendre_cordeau: 'cueillir', gacher_torchis: 'becher', maconner: 'marteler', tailler_pierre: 'marteler', botteler: 'cueillir', ebrancher: 'bucheronner', rateler: 'becher',
} as const satisfies Record<string, Pose>;
export type Geste = Pose | keyof typeof GESTES_REPLI;

/** L'échelle du dessin (`creerEchelle`, 2,3 m) : longueur vue de dessus = base + haut × pente. */
export const ECHELLE = { haut: 2.3, base: 0.55, pente: 0.36 };
/** Comme le dessin : seules la pierre et les grandes demeures ont un échafaudage. */
export const ECHAFAUDAGE = { surface: 70, textures: new Set<string>(['blocs', 'taille', 'brique', 'marbre']) };
/** Minutes de jeu pour gravir l'échelle : 6 s à ×1, le pas de `grimper_echelle` (1,6 s pour deux barreaux). Et mètres par minute sur un toit. */
export const MONTEE = 18;
export const PAS_TOIT = 0.3;
/** À partir du quatrième, on se marche sur les pieds : son heure ne vaut plus qu'une part. */
export const A_L_ETROIT = { des: 3, part: 0.35 };
/** Le passeur monte et redescend par tours de tant de minutes. */
export const TOUR_PASSEUR = 36;

/** À plusieurs dans un champ : part du champ dont on se décale, et geste. */
export const ROLES_CHAMP = {
  becher: [{ decalage: 0, geste: 'becher' }, { decalage: -0.06, geste: 'rateler' }, { decalage: 0.5, geste: 'becher' }, { decalage: 0.44, geste: 'rateler' }],
  semer: [{ decalage: 0, geste: 'semer' }, { decalage: -0.06, geste: 'rateler' }, { decalage: 0.5, geste: 'semer' }, { decalage: 0.44, geste: 'rateler' }],
  recolter: [{ decalage: 0, geste: 'faucher' }, { decalage: -0.06, geste: 'botteler' }, { decalage: 0.5, geste: 'faucher' }, { decalage: 0.44, geste: 'botteler' }],
  vendanger: [{ decalage: 0, geste: 'cueillir' }, { decalage: 0.5, geste: 'cueillir' }, { decalage: 0.25, geste: 'cueillir' }, { decalage: 0.75, geste: 'cueillir' }],
  desherber: [{ decalage: 0, geste: 'cueillir' }, { decalage: 0.5, geste: 'cueillir' }],
} as const;
/** La planche d'un potager posé, en parts de son rayon (celle du dessin, `rendu/exterieur/potager.ts`), et le pas de côté de qui la travaille du bord (m). */
export const PLANCHE = { long: 1.664, large: 1.109, bord: 0.4 };
