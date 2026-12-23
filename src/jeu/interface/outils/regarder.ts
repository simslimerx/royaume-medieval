import { quoiSous } from '../../../modele';
import type { Choisie } from '../selection';
import { enChoisie } from '../selection';
import type { Outil } from './types';

/** Regarder : la carte bouge sous le doigt ; toucher une chose la choisit, toucher une maison ouvre son toit. */
export const regarder: Outil = {
  toucher: (s, ecran) => s.selection.choisir(regarder.viser(s, ecran)),
  viser(s, ecran) {
    const [c] = quoiSous(s.partie.etat, s.camera.versMonde(ecran), {
      tolerance: s.camera.metres(22), genres: ['meuble', 'exterieur', 'trace', 'piece', 'maison'], toitsOuverts: s.toitsOuverts(), preferer: s.selection.cible,
    });
    return c ? enMaison(enChoisie(c)) : null;
  },
  saisir: () => null,
};

/** Hors de la construction, une pièce vaut pour toute sa maison. */
export const enMaison = (c: Choisie): Choisie => (c.genre === 'piece' ? { genre: 'maison', maisonId: c.maisonId } : c);
