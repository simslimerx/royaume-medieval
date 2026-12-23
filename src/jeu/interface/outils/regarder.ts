import { quoiSous } from '../../../modele';
import type { Choisie } from '../selection';
import { enChoisie } from '../selection';
import { meubleSous } from './emprise';
import type { Outil } from './types';

/** Regarder : la carte bouge sous le doigt ; toucher une chose la choisit, toucher une maison ouvre son toit. */
export const regarder: Outil = {
  toucher: (s, ecran) => s.selection.choisir(regarder.viser(s, ecran)),
  viser(s, ecran) {
    const options = {
      tolerance: s.camera.metres(22), toitsOuverts: s.toitsOuverts(), preferer: s.selection.cible,
    };
    const { etat } = s.partie;
    const p = s.camera.versMonde(ecran);
    const [premier] = quoiSous(etat, p, { ...options, genres: ['meuble', 'exterieur', 'trace', 'piece', 'maison'] });
    const c = premier?.genre === 'meuble' ? meubleSous(etat, p, options) : premier;
    return c ? enMaison(enChoisie(c)) : null;
  },
  saisir: () => null,
};

/** Hors de la construction, une pièce vaut pour toute sa maison. */
export const enMaison = (c: Choisie): Choisie => (c.genre === 'piece' ? { genre: 'maison', maisonId: c.maisonId } : c);
