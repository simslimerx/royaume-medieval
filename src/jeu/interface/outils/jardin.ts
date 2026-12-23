import { quoiSous } from '../../../modele';
import { deplacer } from './deplacer';
import { surSelection } from './meubler';
import type { Outil } from './types';

/** Jardin : arbres, fleurs, bancs, lampadaires et clôtures. */
export const jardin: Outil = {
  viser: (s, ecran) => quoiSous(s.partie.etat, s.camera.versMonde(ecran), { tolerance: s.camera.metres(24), genres: ['exterieur', 'trace'], preferer: s.selection.cible })[0] ?? null,
  toucher: (s, ecran) => s.selection.choisir(jardin.viser(s, ecran)),
  saisir(s, depart) {
    const p = s.camera.versMonde(depart);
    const { cible } = s.selection;
    if ((cible?.genre === 'exterieur' || cible?.genre === 'trace') && surSelection(s, p)) return deplacer(s, cible, depart);
    const c = quoiSous(s.partie.etat, p, { tolerance: s.camera.metres(12), genres: ['exterieur'] })[0];
    const e = c?.genre === 'exterieur' && s.partie.etat.exterieurs.find((x) => x.id === c.exterieurId);
    // Pris par le pied seulement : la couronne d'un grand arbre couvre trop de carte.
    if (!c || c.genre !== 'exterieur' || !e || Math.hypot(e.x - p.x, e.y - p.y) > Math.max(0.6, s.camera.metres(18))) return null;
    s.selection.choisir(c);
    return deplacer(s, c, depart);
  },
};
