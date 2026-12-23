import { contourCible, contourMur, mursSous, pieceSous, quoiSous } from '../../../modele';
import { contient } from '../../../modele/geometrie';
import type { Vec } from '../../../rendu/contrat';
import { type Choisie, nombrePieces } from '../selection';
import type { Session } from '../session';
import { deplacer } from './deplacer';
import { attraper } from './poignees';
import type { Outil } from './types';

/** Maison ou enclos à bouger d'un bloc, sous ce point : dedans pour une maison, sur un mur pour des murs libres. */
export function blocSous(s: Session, p: Vec): Extract<Choisie, { genre: 'maison' }> | null {
  const { etat } = s.partie;
  const lieu = pieceSous(etat, p);
  if (lieu) return { genre: 'maison', maisonId: lieu.maison.id };
  const c = s.selection.cible;
  // Un enclos déjà choisi se prend aussi par son milieu.
  if (c?.genre === 'maison' && etat.enceintes?.some((m) => m.id === c.maisonId) && contient(contourCible(etat, c)?.points ?? [], p)) return c;
  const [t] = mursSous(etat, p, { tolerance: s.camera.metres(20), toitsOuverts: s.toitsOuverts() });
  return t ? { genre: 'maison', maisonId: t.maisonId } : null;
}

/** Bâtir, sans outil en main : choisir et tirer un coin, un mur ou une ouverture ; ou bouger la maison entière. Les murs se tracent avec `tracer.ts`. */
export const batir: Outil = {
  viser(s, ecran) {
    const { etat } = s.partie;
    const p = s.camera.versMonde(ecran);
    if (s.maisonEntiere) return blocSous(s, p);
    const { cible, partie } = s.selection;
    const preferer = partie ?? (cible?.genre === 'ouverture' ? cible : null);
    for (const t of mursSous(etat, p, { tolerance: s.camera.metres(22), toitsOuverts: s.toitsOuverts(), preferer })) {
      if (t.genre !== 'bord') return t;
      return { genre: 'ouverture', maisonId: t.maisonId, ouvertureId: t.ouvertureId };
    }
    const [c] = quoiSous(etat, p, { tolerance: 0, genres: ['piece'], toitsOuverts: s.toitsOuverts(), preferer: cible });
    return c?.genre === 'piece' ? { ...c, pieceId: c.pieceId.split('~')[0]! } : null;
  },
  toucher(s, ecran) {
    const c = batir.viser(s, ecran);
    s.selection.choisir(c);
    if (c?.genre === 'ouverture') s.ouvrir('ouverture');
  },

  saisir(s, depart) {
    const p = s.camera.versMonde(depart);
    const { cible } = s.selection;
    if (s.maisonEntiere) {
      const bloc = blocSous(s, p);
      if (!bloc) return null;
      s.selection.choisir(bloc);
      return deplacer(s, bloc, depart);
    }
    // Les coins, les murs et les ouvertures ont déjà eu leur chance (`attraper`). Au cœur d'une maison d'une seule pièce choisie, on la bouge.
    const lieu = pieceSous(s.partie.etat, p);
    const seule = cible?.genre === 'piece' && lieu?.maison.id === cible.maisonId && nombrePieces(s.partie.etat, cible.maisonId) === 1;
    return seule && !attraper(s, depart) ? deplacer(s, cible, depart) : null;
  },
};

/** Longueur d'un mur (m). */
export const longueurMur = (s: Session, maisonId: string, murId: string): number => contourMur(s.partie.etat, { genre: 'pan', maisonId, murId })?.longueur ?? 0;
