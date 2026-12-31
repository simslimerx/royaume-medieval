import type { EntreeCatalogue } from '../../../catalogue/index';
import { typeDuStyle } from '../../../modele';
import type { Main } from './types';

/** Transforme une fiche du catalogue en objet à prendre en main. Sans `modele`, il changera à chaque pose. */
export function enMain(e: EntreeCatalogue, modele?: number): Main {
  const choix = modele === undefined ? { modele: 0 } : { modele, fixe: true };
  switch (e.source) {
    case 'meuble': return { genre: 'meuble', type: e.id, ...choix };
    case 'sol': return { genre: 'sol' };
    case 'mur': case 'toit': return { genre: 'materiau', source: e.source, id: e.id };
    case 'ouverture': return { genre: 'ouverture', type: typeDuStyle(e.id) ?? 'porte', style: e.id };
    default: return { genre: e.taille?.forme === 'trace' ? 'trace' : 'exterieur', type: e.id, ...choix };
  }
}
