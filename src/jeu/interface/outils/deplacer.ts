import {
  aimanterDeplacement, aimanterMeuble, centreCible, contourCible, contourMaison, deplacerExterieur, deplacerMaison, deplacerMeuble, deplacerOuverture, deplacerPiece, deplacerTrace, maisonDe,
  poseMonde, tailleMeuble,
} from '../../../modele';
import type { Vec } from '../../../rendu/contrat';
import type { EtatJeu } from '../../contrat';
import type { Choisie } from '../selection';
import type { Session } from '../session';
import { dansLeTerrain, verifierEmprise } from './emprise';
import { cadreMeuble } from './poignees';
import { Suivi } from './suivi';
import type { Essai, GesteOutil } from './types';

const plus = (a: Vec, d: Vec): Vec => ({ x: a.x + d.x, y: a.y + d.y });

/** Contours d'une chose décalés de `d`. */
function decales(etat: EtatJeu, c: Choisie, d: Vec): Vec[][] {
  const maison = c.genre === 'maison' ? maisonDe(etat, c.maisonId) : null;
  const contours = maison ? contourMaison(maison) : [contourCible(etat, c)?.points ?? []];
  return contours.filter((k) => k.length > 2).map((k) => k.map((p) => plus(p, d)));
}

/** La chose décalée de `d` mètres depuis `base`. */
export function essaiDeplacer(s: Session, base: EtatJeu, cible: Choisie, d: Vec, aimant: boolean): Essai | null {
  const options = { ...s.optionsAimant(), aimant };
  switch (cible.genre) {
    case 'maison':
    case 'piece': {
      const quoi = cible.genre === 'piece' ? { maisonId: cible.maisonId, pieceId: cible.pieceId } : { maisonId: cible.maisonId };
      const a = aimanterDeplacement(base, quoi, d, options);
      const r = cible.genre === 'piece' ? deplacerPiece(base, cible.maisonId, cible.pieceId, a.d) : deplacerMaison(base, cible.maisonId, a.d);
      return { r, aimants: a.aimants, fantomes: decales(base, cible, d) };
    }
    case 'ouverture': {
      const c = centreCible(base, cible);
      return c && { r: deplacerOuverture(base, cible.maisonId, cible.ouvertureId, plus(c, d)) };
    }
    case 'meuble': {
      const m = base.meubles.find((x) => x.id === cible.meubleId);
      if (!m) return null;
      const pose = poseMonde(base, m);
      const voulu = plus(pose, d);
      const a = aimanterMeuble(base, m, voulu, pose.angle, { aimant, distance: 0.4 });
      const t = tailleMeuble(m);
      return { r: deplacerMeuble(base, m.id, a.point, a.angle), aimants: a.aimants, fantomes: [cadreMeuble(voulu, t.l, t.h, pose.angle)] };
    }
    case 'exterieur': {
      const e = base.exterieurs.find((x) => x.id === cible.exterieurId);
      return e ? { r: verifierEmprise(base, deplacerExterieur(base, e.id, dansLeTerrain(base, { ...e, ...plus(e, d) }))), fantomes: decales(base, cible, d) } : null;
    }
    case 'trace':
      return { r: deplacerTrace(base, cible.traceId, d), fantomes: decales(base, cible, d) };
  }
}

/** Déplace une chose posée avec un doigt parti de `depart` (px). L'écart entre le doigt et la chose est gardé. */
export function deplacer(s: Session, cible: Choisie, depart: Vec): GesteOutil {
  const base = s.partie.etat;
  const p0 = s.camera.versMonde(depart);
  return new Suivi(s, base, (doigt) => {
    const p = s.camera.versMonde(doigt);
    return essaiDeplacer(s, base, cible, { x: p.x - p0.x, y: p.y - p0.y }, s.aimant);
  });
}
