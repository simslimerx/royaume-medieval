import { PALETTE, assombrir, eclaircir, melanger } from '../rendu/palette';

/** Matériaux de construction : noms, niveaux et paramètres de dessin. Aucune logique ici. */
interface Materiau {
  id: string;
  nom: string;
  /** Rang à partir duquel le matériau est disponible (1 = paysan). */
  niveau: number;
  teinte: string;
  /** 0 = neuf, 1 = très usé. */
  usure: number;
}

export interface MateriauSol extends Materiau {
  texture: 'terre' | 'planches' | 'dalles' | 'carreaux' | 'parquet' | 'damier' | 'emailles' | 'marbre' | 'mosaique' | 'cabochons' | 'panneaux' | 'marqueterie' | 'marqueterie_doree' | 'dalles_polies' | 'marbres' | 'gravier' | 'paves';
  /** Largeur d'une planche, taille d'une dalle ou d'un carreau (m). */
  taille: number;
  /** Coût d'un mètre à pied dehors, l'herbe valant 1 : plus c'est petit, plus on va vite. */
  marche: number;
  /** Fait d'abord pour les cours et les allées : permis dans une pièce, mais le jeu ne l'y met pas de lui-même. */
  dehors?: true;
  /** Seconde couleur : pose en damier. */
  teinte2?: string;
  /** Pose décalée, comme des briques. */
  decale?: boolean;
  irregularite?: number;
  /**
   * Couleurs d'accompagnement, selon la texture. Parquet : cadre. Damier : carreaux noirs. Émaillés : ocre, brun.
   * Cabochons : petits carreaux d'angle, mortier. Marbre : filets, cabochons, veines, dalles alternées. Mosaïque : or, bleu clair, crème.
   * Panneaux : carrés, cadres. Marqueterie : seconde essence claire, essence moyenne, essence sombre. Marqueterie dorée : seconde essence, sombre, claire, or.
   * Dalles polies : cabochons, veines. Marbres : vert, rouge, jaune, gris, filets.
   */
  teintes?: readonly string[];
  /** Largeur de la bordure le long des murs (m). */
  bordure?: number;
}

export interface MateriauMur extends Materiau {
  texture: 'madriers' | 'blocs' | 'terre' | 'colombages' | 'brique' | 'taille' | 'marbre';
  /** Épaisseur des murs extérieurs (m). */
  epaisseur: number;
  /** Les cloisons sont en poutres de bois, plus minces. */
  epaisseurCloison: number;
  teinteCloison: string;
  /** Cloisons bâties d'une autre façon que les poutres de bois. */
  cloison?: MateriauMur['texture'];
  /** Longueur d'un bloc, d'une brique, d'un madrier ou d'une travée de colombages (m). */
  longueur: number;
  poteau: { taille: number; teinte: string; /** Écart maximal entre deux poteaux d'un long mur (m). */ ecart: number; /** Absent : poteau de bois équarri. */ style?: 'rondin' | 'bloc' | 'moulure' | 'pilastre' };
  /** Pierre des chaînages d'angle, des appuis et des jambages ; absent : pas de chaînage. */
  teinteChainage?: string;
  /** Joints de la brique. */
  teinteJoint?: string;
  /** Veines du marbre. */
  teinteVeine?: string;
  /** Filet de métal incrusté. */
  filet?: string;
  /** Hauteur du mur (m) : longueur de l'ombre dehors. */
  hauteur: number;
}

export interface MateriauToit extends Materiau {
  texture: 'chaume' | 'bardeaux' | 'tuiles' | 'ardoise' | 'tuiles_plates' | 'lauzes' | 'vernissees' | 'plomb' | 'cuivre' | 'ecailles_dorees';
  /** Couleur des pans tournés vers la lumière. */
  teinteClaire: string;
  /** Débord au-delà de l'axe des murs (m). */
  debord: number;
  faitage: 'pierre' | 'tuiles' | 'paille' | 'planches' | 'lauzes' | 'metal';
  aretier: 'pierre' | 'tuiles' | 'paille' | 'planches' | 'lauzes' | 'metal';
  /** Couleur des faîtages et arêtiers en tuiles ou en métal ; à défaut, `teinteClaire`. */
  teinteFaitage?: string;
  /** Couleur des épis aux bouts du faîtage ; absent : pas d'épi. */
  epis?: string;
  /** Écaille ou lauze : pureau dans la pente et largeur (m). Métal : longueur et largeur d'une feuille. */
  pose?: readonly [number, number];
  /** Couleurs d'accompagnement. Lauzes : autres pierres. Vernissées : filets, cœurs. Métal : plaques et coulures. Écailles dorées : or. */
  teintes?: readonly string[];
  /** Taille du motif, en écailles. */
  motif?: number;
  /** Nombre moyen de rapiéçages pour 10 m². */
  rapiecages: number;
  /** 0..1 */
  mousse: number;
}

const parId = <T extends { id: string }>(liste: T[]): Readonly<Record<string, T>> => Object.fromEntries(liste.map((m) => [m.id, m]));

export const SOLS = parId<MateriauSol>([
  { id: 'terre_battue', nom: 'Terre battue', niveau: 1, marche: 0.8, texture: 'terre', teinte: melanger(PALETTE.terre, PALETTE.terreClaire, 0.55), usure: 0.45, taille: 1 },
  { id: 'gravier', nom: 'Gravier', niveau: 1, marche: 0.7, texture: 'gravier', teinte: '#c4b18d', usure: 0.3, taille: 0.1, dehors: true },
  { id: 'bois', nom: 'Plancher de bois', niveau: 2, marche: 0.75, texture: 'planches', teinte: PALETTE.boisDore, usure: 0.35, taille: 0.27 },
  { id: 'pierre', nom: 'Dalles de pierre', niveau: 3, marche: 0.6, texture: 'dalles', teinte: PALETTE.pierre, usure: 0.4, taille: 0.55, irregularite: 0.75 },
  { id: 'brique', nom: 'Brique', niveau: 4, marche: 0.6, texture: 'carreaux', teinte: PALETTE.brique, usure: 0.45, taille: 0.2, decale: true },
  { id: 'paves', nom: 'Pavés de pierre', niveau: 4, marche: 0.6, texture: 'paves', teinte: PALETTE.pave, usure: 0.35, taille: 0.24, dehors: true },
  { id: 'parquet', nom: 'Parquet ciré', niveau: 5, marche: 0.75, texture: 'parquet', teinte: '#c98a3e', teintes: ['#7d4a28'], usure: 0.2, taille: 0.62, bordure: 0.3 },
  { id: 'carreaux', nom: 'Carreaux', niveau: 6, marche: 0.65, texture: 'cabochons', teinte: '#bd6d47', teintes: ['#383440', '#d8bf97'], usure: 0.35, taille: 0.5, bordure: 0.24 },
  { id: 'damier', nom: 'Damier de pierre', niveau: 7, marche: 0.65, texture: 'damier', teinte: '#ddd3bd', teintes: ['#3d3842'], usure: 0.25, taille: 0.52, bordure: 0.36 },
  { id: 'carreaux_emailles', nom: 'Carreaux émaillés à motifs', niveau: 7, marche: 0.65, texture: 'emailles', teinte: '#99422d', teintes: ['#d9a349', '#642a20'], usure: 0.25, taille: 0.4, bordure: 0.34 },
  { id: 'parquet_panneaux', nom: 'Parquet à panneaux', niveau: 7, marche: 0.75, texture: 'panneaux', teinte: '#c08a50', teintes: ['#a87342', '#8f5d36'], usure: 0.2, taille: 1.05, bordure: 0.28 },
  { id: 'dalles_cabochons', nom: 'Dalles polies à cabochons', niveau: 7, marche: 0.65, texture: 'dalles_polies', teinte: '#d9ccb0', teintes: ['#4a434c', '#a8957c'], usure: 0.2, taille: 0.86, bordure: 0.32 },
  { id: 'marbre', nom: 'Marbre', niveau: 8, marche: 0.65, texture: 'marbre', teinte: PALETTE.marbre, teintes: ['#66806f', '#b06a5c', '#8f7c78', '#d8c4ac'], usure: 0.15, taille: 1.02, bordure: 0.3 },
  { id: 'parquet_marquete', nom: 'Parquet marqueté', niveau: 8, marche: 0.75, texture: 'marqueterie', teinte: '#cfa264', teintes: ['#c08f52', '#a06a3c', '#6b4229'], usure: 0.15, taille: 0.9, bordure: 0.32 },
  { id: 'mosaique_lapis', nom: 'Mosaïque de lapis-lazuli', niveau: 9, marche: 0.65, texture: 'mosaique', teinte: '#2a56a4', teintes: [PALETTE.or, '#6fa9cf', '#f0e4c4'], usure: 0.15, taille: 0.1, bordure: 0.5 },
  { id: 'parquet_royal', nom: 'Parquet royal', niveau: 9, marche: 0.75, texture: 'marqueterie_doree', teinte: '#a45c38', teintes: ['#94502f', '#57301f', '#cf9d5c', PALETTE.or], usure: 0.1, taille: 1.25, bordure: 0.42 },
  { id: 'marbre_couleurs', nom: 'Marbre de couleurs', niveau: 9, marche: 0.65, texture: 'marbres', teinte: '#e0d6c2', teintes: ['#7f9682', '#b07a68', '#c9b189', '#aaa08f', '#d3c6ad'], usure: 0.1, taille: 1.15, bordure: 0.4 },
]);

export const MURS = parId<MateriauMur>([
  {
    id: 'bois', nom: 'Murs de bois', niveau: 1, texture: 'madriers', teinte: PALETTE.bois, usure: 0.6,
    epaisseur: 0.27, epaisseurCloison: 0.18, teinteCloison: PALETTE.bois, longueur: 2.4, hauteur: 2.1,
    poteau: { taille: 0.38, teinte: melanger(PALETTE.bois, PALETTE.boisClair, 0.35), ecart: 9 },
  },
  {
    id: 'torchis', nom: 'Torchis', niveau: 1, texture: 'terre', teinte: '#bd9a68', usure: 0.8,
    epaisseur: 0.34, epaisseurCloison: 0.22, teinteCloison: '#bd9a68', cloison: 'terre', longueur: 1, hauteur: 2,
    poteau: { taille: 0.48, teinte: PALETTE.bois, ecart: 9, style: 'rondin' },
  },
  {
    id: 'colombages', nom: 'Colombages et torchis', niveau: 2, texture: 'colombages', teinte: '#e6d8b9', usure: 0.45,
    epaisseur: 0.3, epaisseurCloison: 0.2, teinteCloison: '#e6d8b9', cloison: 'colombages', longueur: 0.82, hauteur: 2.4,
    poteau: { taille: 0.4, teinte: melanger(PALETTE.boisFonce, PALETTE.bois, 0.3), ecart: 9 },
  },
  {
    id: 'pierre', nom: 'Murs de pierre', niveau: 3, texture: 'blocs', teinte: PALETTE.pierreClaire, usure: 0.4,
    epaisseur: 0.36, epaisseurCloison: 0.2, teinteCloison: melanger(PALETTE.bois, PALETTE.boisFonce, 0.35), longueur: 0.48, hauteur: 2.6,
    poteau: { taille: 0.46, teinte: melanger(PALETTE.bois, PALETTE.boisClair, 0.6), ecart: 3.4 },
  },
  {
    id: 'brique', nom: 'Murs de brique', niveau: 4, texture: 'brique', teinte: PALETTE.brique, teinteJoint: '#dfc9a4', usure: 0.35, teinteChainage: PALETTE.pierreClaire,
    epaisseur: 0.38, epaisseurCloison: 0.24, teinteCloison: PALETTE.brique, cloison: 'brique', longueur: 0.3, hauteur: 2.7,
    poteau: { taille: 0.5, teinte: PALETTE.pierreClaire, ecart: 9, style: 'bloc' },
  },
  {
    id: 'pierre_taille', nom: 'Pierre de taille', niveau: 6, texture: 'taille', teinte: '#cdb386', usure: 0.2, teinteChainage: '#e4d3ae',
    epaisseur: 0.4, epaisseurCloison: 0.24, teinteCloison: '#cdb386', cloison: 'taille', longueur: 0.82, hauteur: 2.8,
    poteau: { taille: 0.54, teinte: '#dcc79e', ecart: 4.2, style: 'moulure' },
  },
  {
    id: 'marbre', nom: 'Murs de marbre', niveau: 8, texture: 'marbre', teinte: '#ebe5da', teinteVeine: '#9a8f94', filet: PALETTE.or, usure: 0.1,
    epaisseur: 0.42, epaisseurCloison: 0.26, teinteCloison: '#e2d9cb', cloison: 'marbre', longueur: 1.05, hauteur: 3,
    poteau: { taille: 0.58, teinte: '#efe9dd', ecart: 2.9, style: 'pilastre' },
  },
]);

export const TOITS = parId<MateriauToit>([
  {
    id: 'chaume', nom: 'Chaume', niveau: 1, texture: 'chaume', teinte: PALETTE.toitChaume, teinteClaire: eclaircir(PALETTE.toitChaume, 0.18),
    usure: 0.55, debord: 0.42, faitage: 'paille', aretier: 'paille', rapiecages: 1.1, mousse: 0.35,
  },
  {
    id: 'bardeaux', nom: 'Bardeaux de bois', niveau: 2, texture: 'bardeaux', teinte: PALETTE.toitBardeau, teinteClaire: eclaircir(PALETTE.toitBardeau, 0.12),
    usure: 0.5, debord: 0.42, faitage: 'planches', aretier: 'planches', rapiecages: 0.5, mousse: 0.4,
  },
  {
    id: 'tuiles_brunes', nom: 'Tuiles plates brunes', niveau: 4, texture: 'tuiles_plates', teinte: '#94602f', teinteClaire: '#b27c40', teinteFaitage: '#b8643c',
    usure: 0.5, debord: 0.43, faitage: 'tuiles', aretier: 'tuiles', rapiecages: 0, mousse: 0.35, pose: [0.23, 0.19],
  },
  {
    id: 'lauzes', nom: 'Lauzes', niveau: 3, texture: 'lauzes', teinte: '#837c74', teinteClaire: '#a29a8c', teintes: ['#96785a', '#6c6b70', '#b09c7c'],
    usure: 0.5, debord: 0.45, faitage: 'lauzes', aretier: 'lauzes', rapiecages: 0, mousse: 0.45, pose: [0.5, 0.66],
  },
  {
    id: 'tuiles', nom: 'Tuiles rouges', niveau: 3, texture: 'tuiles', teinte: assombrir(PALETTE.toitRouge, 0.04), teinteClaire: PALETTE.toitRougeClair,
    usure: 0.35, debord: 0.44, faitage: 'pierre', aretier: 'tuiles', rapiecages: 0.6, mousse: 0.3,
  },
  {
    id: 'ardoise', nom: 'Ardoise', niveau: 5, texture: 'ardoise', teinte: PALETTE.toitArdoise, teinteClaire: PALETTE.toitArdoiseClair,
    usure: 0.35, debord: 0.44, faitage: 'pierre', aretier: 'pierre', rapiecages: 0.3, mousse: 0.35,
  },
  {
    id: 'tuiles_vernissees', nom: 'Tuiles vernissées', niveau: 6, texture: 'vernissees', teinte: '#3a7350', teinteClaire: '#4d8c62', teintes: ['#e2b344', '#93332b'], teinteFaitage: '#dca93e',
    usure: 0.15, debord: 0.44, faitage: 'tuiles', aretier: 'tuiles', rapiecages: 0, mousse: 0, pose: [0.2, 0.19], motif: 6, epis: '#3a7350',
  },
  {
    id: 'plomb', nom: 'Plomb', niveau: 7, texture: 'plomb', teinte: '#7b8796', teinteClaire: '#98a4b0', teintes: ['#c3c6c4'], teinteFaitage: '#8f9aa6',
    usure: 0.4, debord: 0.45, faitage: 'metal', aretier: 'metal', rapiecages: 0, mousse: 0, pose: [2.1, 0.62], epis: '#aab2ba',
  },
  {
    id: 'cuivre', nom: 'Cuivre vert-de-gris', niveau: 8, texture: 'cuivre', teinte: '#5f9f8b', teinteClaire: '#83bda6', teintes: [PALETTE.cuivre], teinteFaitage: '#bf7a48',
    usure: 0.35, debord: 0.45, faitage: 'metal', aretier: 'metal', rapiecages: 0, mousse: 0, pose: [1.7, 0.52], epis: '#c98550',
  },
  {
    id: 'toit_dore', nom: 'Ardoise et or', niveau: 9, texture: 'ecailles_dorees', teinte: '#35405c', teinteClaire: '#465677', teintes: [PALETTE.or], teinteFaitage: PALETTE.or,
    usure: 0.1, debord: 0.46, faitage: 'metal', aretier: 'metal', rapiecages: 0, mousse: 0, pose: [0.22, 0.23], motif: 6, epis: PALETTE.or,
  },
]);
