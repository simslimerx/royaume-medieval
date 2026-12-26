import { contourCible } from '../../../modele';
import { distancePolygone } from '../../../modele/geometrie';
import type { Session } from '../session';
import { deplacer } from './deplacer';
import { aPlat, meubleSous } from './emprise';
import type { Outil } from './types';
import type { Vec } from '../../../rendu/contrat';

/** Le doigt est-il sur la chose choisie (ou tout près) ? */
export function surSelection(s: Session, p: Vec): boolean {
  const c = s.selection.cible && contourCible(s.partie.etat, s.selection.cible);
  return !!c && c.ferme && distancePolygone(c.points, p) <= s.camera.metres(14);
}

/** Meubler : toucher un meuble le choisit, le tirer le déplace. */
export const meubler: Outil = {
  viser: (s, ecran) => meubleSous(s.partie.etat, s.camera.versMonde(ecran), { tolerance: s.camera.metres(24), preferer: s.selection.cible }),
  toucher: (s, ecran) => s.selection.choisir(meubler.viser(s, ecran)),
  saisir(s, depart) {
    const p = s.camera.versMonde(depart);
    const { cible } = s.selection;
    if (cible?.genre === 'meuble' && surSelection(s, p)) return deplacer(s, cible, depart);
    const c = meubleSous(s.partie.etat, p, { tolerance: s.camera.metres(10) });
    // Un tapis ou une peau non choisis ne doivent pas partir quand on veut seulement bouger la carte.
    if (!c || aPlat(s.partie.etat.meubles.find((m) => m.id === c.meubleId)?.type ?? '')) return null;
    s.selection.choisir(c);
    return deplacer(s, c, depart);
  },
};
