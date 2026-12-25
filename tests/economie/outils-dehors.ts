import { EXTERIEUR } from '../../src/donnees/exterieur';
import { MOBILIER } from '../../src/donnees/mobilier';

/** Une pièce de 4 m sur 4. */
export const carre = { pieces: [{ id: 'p', contour: [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 4 }, { x: 0, y: 4 }], sol: 'terre_battue', mur: 'bois' }], toit: 'chaume', ouvertures: [] };
/** Tout ce qui se trace en clôture, avec son nombre de modèles. */
export const CLOTURES_DU_DEHORS = [...Object.entries(EXTERIEUR), ...Object.entries(MOBILIER)].filter(([, f]) => f.categorie === 'cloture').map(([id, f]) => ({ id, modeles: f.modeles.length }));
