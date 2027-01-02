/**
 * Finitions des meubles, de la plus simple à la plus riche. Une finition ne change jamais la forme ni la taille :
 * seulement le bois, le métal et les ornements. Chaque meuble des niveaux 5 à 9 en porte une (champ `finition`
 * de sa fiche) ; plusieurs fiches partagent le même dessin avec des finitions différentes. Aucun dessin ici.
 */
export interface Finition {
  id: string;
  nom: string;
  /** Niveau de richesse où elle paraît naturelle. */
  niveau: number;
  /** Bois du corps, puis bois plus clair des moulures. */
  bois: string;
  moulure: string;
  /** Ferrures, clous, filets, boutons. */
  metal: string;
  /** 0..1 : force des reflets du vernis. */
  lustre: number;
  /** 0 = lisse, 1 = filets, 2 = sculpture, 3 = sculpture et incrustations, 4 = cadres dorés, 5 = or partout et pierres. */
  ornement: 0 | 1 | 2 | 3 | 4 | 5;
  /** Bois précieux incrustés : clair, sombre, accent. */
  marqueterie?: readonly [clair: string, sombre: string, accent: string];
  /** Deux teintures possibles du bois, au choix de la graine. */
  teintes?: readonly [string, string];
  /** Filet peint ou teinté le long des chants, quand il n'est pas de métal. */
  filet?: string;
  /** Peinture à la caséine, au choix du modèle ou de la graine : rouge sang de bœuf, vert, bleu charron. */
  peinture?: readonly [string, string, string];
  /** Pierres serties : principale, seconde, petits éclats. */
  pierres?: readonly [string, string, string];
}

/** Couleurs des pierres précieuses et des métaux nobles. */
export const PIERRES = { emeraude: '#1f9a66', lapis: '#2b58bd', diamant: '#d3eef4', rubis: '#bf2440' } as const;
export const METAUX = { fer: '#5f5e68', ferNoirci: '#45424c', ferForge: '#74727d', laiton: '#d9a441', cuivre: '#c8743f', etain: '#a3a8b1', argent: '#cfd0cf', or: '#eab63f' } as const;

export const FINITIONS = {
  brut: { id: 'brut', nom: 'Bois brut', niveau: 1, bois: '#9b8262', moulure: '#ad9472', metal: METAUX.fer, lustre: 0, ornement: 0 },
  huile: { id: 'huile', nom: 'Raboté et huilé', niveau: 2, bois: '#bd8142', moulure: '#cf9756', metal: METAUX.fer, lustre: 0.1, ornement: 0 },
  peint: { id: 'peint', nom: 'Peint', niveau: 3, bois: '#99633a', moulure: '#b17a49', metal: METAUX.ferNoirci, lustre: 0.06, ornement: 1, peinture: ['#8f2f2a', '#4f7350', '#3f6690'] },
  verni: { id: 'verni', nom: 'Teinté et verni', niveau: 4, bois: '#87402c', moulure: '#a05a3c', teintes: ['#87402c', '#6a4630'], filet: '#33201d', metal: METAUX.ferForge, lustre: 0.18, ornement: 1 },
  cire: { id: 'cire', nom: 'Bois ciré, ferrures de laiton', niveau: 5, bois: '#8a4f2a', moulure: '#a9693a', metal: METAUX.laiton, lustre: 0.26, ornement: 1 },
  sculpte: { id: 'sculpte', nom: 'Bois sculpté', niveau: 6, bois: '#74391f', moulure: '#94532c', metal: METAUX.laiton, lustre: 0.3, ornement: 2 },
  marquete: { id: 'marquete', nom: 'Marqueté de bois précieux', niveau: 7, bois: '#5c2c24', moulure: '#80452c', metal: METAUX.laiton, lustre: 0.34, ornement: 3, marqueterie: ['#e2b469', '#3a2026', '#a5492d'] },
  dore: { id: 'dore', nom: 'Sculpté et doré', niveau: 8, bois: '#4a2330', moulure: '#6d3340', metal: METAUX.or, lustre: 0.36, ornement: 4, marqueterie: ['#ecc987', '#33202e', '#3f7a5c'] },
  serti: { id: 'serti', nom: 'Doré et serti de pierres', niveau: 9, bois: '#3a1d33', moulure: '#5b2c49', metal: METAUX.or, lustre: 0.4, ornement: 5, marqueterie: ['#f3d68c', '#241a3d', '#2b58bd'], pierres: [PIERRES.emeraude, PIERRES.lapis, PIERRES.diamant] },
} as const satisfies Record<string, Finition>;

export type IdFinition = keyof typeof FINITIONS;
