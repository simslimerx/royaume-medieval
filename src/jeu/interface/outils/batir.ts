import { angleDeTrace, aimanterPoint, contourCible, contoursMonde, creerPiece, memeCible, pieceSous, quoiSous, rectangleTrace } from '../../../modele';
import { contient, cote, distancePolygone, projeter } from '../../../modele/geometrie';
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

  saisir(s, depart, ici) {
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
    const lieu = pieceSous(etat, p);
    const choisie = cible?.genre === 'piece' && lieu?.piece.id === cible.pieceId;
    if (s.tracer) {
      const i = s.camera.versMonde(ici);
      const mur = murAAccoler(s, p, { x: i.x - p.x, y: i.y - p.y }, !!lieu);
      if (mur) return tracerPiece(s, mur);
      if (!lieu) return tracerPiece(s, p);
    }
    // Au cœur d'une pièce : on déplace celle qui est choisie, sinon la carte.
    return choisie ? deplacer(s, cible, depart) : null;
  },
};

/** Un départ à cette distance d'un mur (px) s'y accole, dedans comme dehors. Les bornes en mètres laissent toute sa place au doigt quand le terrain entier est affiché (17 à 19 px par mètre au téléphone). */
const ACCOLER_DEHORS = 34;
const ACCOLER_DEDANS = 26;
const ACCOLER_MAX = 2;
const ACCOLER_MAX_DEDANS = 1.5;

/**
 * Point du mur auquel accoler une pièce tracée depuis `p` dans la direction `d`, ou null.
 * Seuls comptent les murs que le doigt quitte vers l'extérieur, et derrière lesquels il n'y a pas déjà une pièce.
 */
function murAAccoler(s: Session, p: Vec, d: Vec, dedans: boolean): Vec | null {
  if (!dedans && !s.aimant) return null;
  const { etat } = s.partie;
  const l = Math.hypot(d.x, d.y) || 1;
  let mieux: { point: Vec; ecart: number } | null = null;
  for (const m of etat.maisons) for (const contour of contoursMonde(m)) {
    const b = boite(contour);
    const petit = Math.min(b.x1 - b.x0, b.y1 - b.y0);
    const portee = dedans ? Math.min(s.camera.metres(ACCOLER_DEDANS), ACCOLER_MAX_DEDANS, petit * 0.28) : Math.min(s.camera.metres(ACCOLER_DEHORS), ACCOLER_MAX);
    if (dedans && !contient(contour, p)) continue;
    contour.forEach((_, i) => {
      const c = cote(contour, i);
      if ((c.n.x * d.x + c.n.y * d.y) / l < 0.12) return;
      const q = projeter(p, c.a, c.b);
      if (q.d > portee || (mieux && q.d >= mieux.ecart)) return;
      const derriere = { x: q.point.x + c.n.x * 0.3 + (d.x / l) * 0.1, y: q.point.y + c.n.y * 0.3 + (d.y / l) * 0.1 };
      if (!pieceSous(etat, derriere)) mieux = { point: q.point, ecart: q.d };
    });
  }
  return (mieux as { point: Vec } | null)?.point ?? null;
}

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
    const mesure = (i: number, v: number): Marque[] => (v > 0.3 ? [{ style: 'aimant', points: [rect[i]!, rect[i + 1]!], texte: enMetres(v) }] : []);
    return { r, aimants: b.aimants, discret: petit, fantomes: [rect], marques: [...(petit ? [{ style: 'fantome', points: rect, ferme: true } as const] : []), ...mesure(0, l), ...mesure(1, h)] };
  }, { creation: true });
}
