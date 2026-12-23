import { contourCible, quoiSous } from '../../../modele';
import { distancePolygone } from '../../../modele/geometrie';
import type { Cible } from '../../contrat';
import type { Session } from '../session';
import { deplacer } from './deplacer';
import type { Outil } from './types';
import type { Vec } from '../../../rendu/contrat';

/** Le doigt est-il sur la chose choisie (ou tout près) ? */
export function surSelection(s: Session, p: Vec): boolean {
  const c = s.selection.cible && contourCible(s.partie.etat, s.selection.cible);
  return !!c && c.ferme && distancePolygone(c.points, p) <= s.camera.metres(14);
}

/** Meubler : toucher un meuble le choisit, le tirer le déplace. */
export const meubler: Outil = {
  viser: (s, ecran) => quoiSous(s.partie.etat, s.camera.versMonde(ecran), { tolerance: s.camera.metres(24), genres: ['meuble'], preferer: s.selection.cible })[0] ?? null,
  toucher: (s, ecran) => s.selection.choisir(meubler.viser(s, ecran)),
  saisir(s, depart) {
    const p = s.camera.versMonde(depart);
    const { cible } = s.selection;
    if (cible?.genre === 'meuble' && surSelection(s, p)) return deplacer(s, cible, depart);
    const c: Cible | undefined = quoiSous(s.partie.etat, p, { tolerance: s.camera.metres(10), genres: ['meuble'] })[0];
    // Un grand tapis non choisi ne doit pas partir quand on veut seulement bouger la carte.
    if (c?.genre !== 'meuble' || s.partie.etat.meubles.find((m) => m.id === c.meubleId)?.type === 'tapis') return null;
    s.selection.choisir(c);
    return deplacer(s, c, depart);
  },
};
