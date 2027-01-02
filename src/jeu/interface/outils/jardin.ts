import { portailSous, quoiSous } from '../../../modele';
import { deplacer } from './deplacer';
import { surSelection } from './meubler';
import type { Outil } from './types';

/** Jardin : arbres, fleurs, bancs, lampadaires et clôtures, avec leurs portails. */
export const jardin: Outil = {
  viser: (s, ecran) => quoiSous(s.partie.etat, s.camera.versMonde(ecran), { tolerance: s.camera.metres(24), genres: ['exterieur', 'trace'], preferer: s.selection.cible })[0] ?? null,
  toucher(s, ecran) {
    const portail = portailSous(s.partie.etat, s.camera.versMonde(ecran), s.camera.metres(16));
    if (portail) s.selection.choisirPortail(portail);
    else s.selection.choisir(jardin.viser(s, ecran));
  },
  saisir(s, depart) {
    const p = s.camera.versMonde(depart);
    const { cible } = s.selection;
    // Autour d'un portail choisi, la clôture ne bouge pas : c'est lui qu'on fait glisser.
    if (s.selection.portail) return null;
    if ((cible?.genre === 'exterieur' || cible?.genre === 'trace') && surSelection(s, p)) return deplacer(s, cible, depart);
    const c = quoiSous(s.partie.etat, p, { tolerance: s.camera.metres(12), genres: ['exterieur'] })[0];
    const e = c?.genre === 'exterieur' && s.partie.etat.exterieurs.find((x) => x.id === c.exterieurId);
    // Pris par le pied seulement : la couronne d'un grand arbre couvre trop de carte.
    if (!c || c.genre !== 'exterieur' || !e || Math.hypot(e.x - p.x, e.y - p.y) > Math.max(0.6, s.camera.metres(18))) return null;
    s.selection.choisir(c);
    return deplacer(s, c, depart);
  },
};
