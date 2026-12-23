import { angleDeTrace, aimanterPoint, contourCible, creerPiece, memeCible, pieceSous, quoiSous, rectangleTrace } from '../../../modele';
import { distancePolygone, contient } from '../../../modele/geometrie';
import type { Vec } from '../../../rendu/contrat';
import { boite, tourner } from '../../../rendu/formes';
import type { Marque } from '../../contrat';
import { enChoisie } from '../selection';
import type { Session } from '../session';
import { deplacer } from './deplacer';
import { attraper, cotes, murTouche } from './poignees';
import { enMaison } from './regarder';
import { Suivi, enMetres } from './suivi';
import type { GesteOutil, Outil } from './types';

/** Bâtir : tracer une pièce, tirer ses coins et ses murs, la déplacer ; ou bouger la maison entière. */
export const batir: Outil = {
  viser(s, ecran) {
    const prise = attraper(s, ecran, true);
    if (prise?.genre === 'sommet' || prise?.genre === 'mur') return prise.cible;
    const [c] = quoiSous(s.partie.etat, s.camera.versMonde(ecran), {
      tolerance: s.camera.metres(22), toleranceMur: s.camera.metres(16), genres: s.maisonEntiere ? ['piece', 'maison'] : ['ouverture', 'piece'], preferer: s.selection.cible,
    });
    // Une porte passe avant le mur qui la porte ; une autre pièce aussi.
    const mur = !s.maisonEntiere && c?.genre !== 'ouverture' && (!c || (s.selection.cible && memeCible(c, s.selection.cible))) ? murTouche(s, ecran) : null;
    if (mur) return mur;
    return c ? (s.maisonEntiere ? enMaison(enChoisie(c)) : c) : null;
  },
  toucher(s, ecran) {
    const c = batir.viser(s, ecran);
    s.selection.choisir(c);
    if (c?.genre === 'ouverture') s.ouvrir('ouverture');
  },

  saisir(s, depart) {
    const { etat } = s.partie;
    const { cible } = s.selection;
    const p = s.camera.versMonde(depart);
    if (s.maisonEntiere) {
      const lieu = pieceSous(etat, p);
      if (!lieu) return null;
      const maison = { genre: 'maison', maisonId: lieu.maison.id } as const;
      s.selection.choisir(maison);
      return deplacer(s, maison, depart);
    }
    if (cible?.genre === 'ouverture') {
      const c = contourCible(etat, cible);
      if (c && distancePolygone(c.points, p) <= s.camera.metres(22)) return deplacer(s, cible, depart);
    }
    if (cible?.genre === 'piece') {
      const c = contourCible(etat, cible);
      if (c && contient(c.points, p)) return deplacer(s, cible, depart);
    }
    if (!s.tracer) return null;
    // Au cœur d'une autre pièce, on déplace la carte ; près de son mur, on commence la pièce voisine.
    const lieu = pieceSous(etat, p);
    if (lieu) {
      const c = contourCible(etat, { genre: 'piece', maisonId: lieu.maison.id, pieceId: lieu.piece.id })!;
      const bord = Math.min(...c.points.map((a, i) => {
        const b = c.points[(i + 1) % c.points.length]!;
        const l = Math.hypot(b.x - a.x, b.y - a.y);
        return Math.abs((b.x - a.x) * (a.y - p.y) - (a.x - p.x) * (b.y - a.y)) / l;
      }));
      if (bord > Math.min(0.6, s.camera.metres(22))) return null;
    }
    return tracerPiece(s, p);
  },
};

function tracerPiece(s: Session, depart: Vec): GesteOutil {
  const base = s.partie.etat;
  const angle = angleDeTrace(base, depart);
  const a = aimanterPoint(base, depart, { ...s.optionsAimant(), angle });
  return new Suivi(s, base, (doigt) => {
    const b = aimanterPoint(base, s.camera.versMonde(doigt), { ...s.optionsAimant(), angle });
    const r = creerPiece(base, a.point, b.point, { angle, ...s.materiaux, aimant: s.aimant });
    if (r.ok && r.cible?.genre === 'piece') return { r, aimants: b.aimants, marques: cotes(r.etat, r.cible.maisonId, r.cible.pieceId) };
    const rect = rectangleTrace(a.point, b.point, angle);
    const t = boite(rect.map((q) => tourner(q, -angle)));
    const [l, h] = [t.x1 - t.x0, t.y1 - t.y0];
    const petit = l < 1 || h < 1 || l * h < 2;
    const cote = (i: number, v: number): Marque[] => (v > 0.3 ? [{ style: 'aimant', points: [rect[i]!, rect[i + 1]!], texte: enMetres(v) }] : []);
    return { r, aimants: b.aimants, discret: petit, fantomes: [rect], marques: [...(petit ? [{ style: 'fantome', points: rect, ferme: true } as const] : []), ...cote(0, l), ...cote(1, h)] };
  }, { creation: true });
}
