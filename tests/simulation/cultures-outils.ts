import type { IdCulture } from '../../src/simulation';

/** Les phrases attendues, écrites à la main. */
export const FICHES_VERIFIEES: Partial<Record<IdCulture, { ton: string; ce: string; du: string; de: string; pasMur: string; perdu: string }>> = {
  ble: { ton: 'ton blé', ce: 'ce blé', du: 'du blé', de: 'de blé', pasMur: 'il ne sera pas mûr', perdu: 'il sera perdu' },
  legumes: { ton: 'tes légumes', ce: 'ces légumes', du: 'des légumes', de: 'de légumes', pasMur: 'ils ne seront pas mûrs', perdu: 'ils seront perdus' },
  raves: { ton: 'tes raves', ce: 'ces raves', du: 'des raves', de: 'de raves', pasMur: 'elles ne seront pas mûres', perdu: 'elles seront perdues' },
  oignons: { ton: 'tes oignons', ce: 'ces oignons', du: 'des oignons', de: 'd’oignons', pasMur: 'ils ne seront pas mûrs', perdu: 'ils seront perdus' },
  orge: { ton: 'ton orge', ce: 'cette orge', du: 'de l’orge', de: 'd’orge', pasMur: 'elle ne sera pas mûre', perdu: 'elle sera perdue' },
};
