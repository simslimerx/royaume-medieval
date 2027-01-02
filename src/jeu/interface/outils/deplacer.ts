import {
  aimanterDeplacement, aimanterMeuble, batiDe, centreCible, contourCible, contourMaison, contourMur, deplacerExterieur, deplacerMaison, deplacerMeuble, deplacerOuverture, deplacerTrace, glisserOuverture, maisonDe,
  poseMonde, tailleMeuble, tournerExterieur,
} from '../../../modele';
import type { Vec } from '../../../rendu/contrat';
import { projeter } from '../../../modele/geometrie';
import { refuserCreux } from '../creux';
import { meublerDemeure, peutDeplacerMaison, versLEau } from '../lectures';
import { demeureSous } from '../mine';
import type { EtatJeu } from '../../contrat';
import type { Choisie } from '../selection';
import type { Session } from '../session';
import { cadreMeuble } from './poignees';
import { Suivi } from './suivi';
import type { Essai, GesteOutil } from './types';

const plus = (a: Vec, d: Vec): Vec => ({ x: a.x + d.x, y: a.y + d.y });

/** Contours d'une chose décalés de `d`. */
export function decales(etat: EtatJeu, c: Choisie, d: Vec): Vec[][] {
  const maison = c.genre === 'maison' ? maisonDe(etat, c.maisonId) : null;
  const contours = maison ? contourMaison(maison) : [contourCible(etat, c)?.points ?? []];
  return contours.filter((k) => k.length > 2).map((k) => k.map((p) => plus(p, d)));
}

/** Une ouverture glisse le long de son mur ; emmenée franchement ailleurs, elle passe sur le mur le plus proche. */
function glisser(s: Session, base: EtatJeu, c: Extract<Choisie, { genre: 'ouverture' }>, p: Vec): Essai['r'] {
  const murId = batiDe(base, c.maisonId)?.ouvertures.find((o) => o.id === c.ouvertureId)?.murId;
  const mur = murId && contourMur(base, { genre: 'pan', maisonId: c.maisonId, murId })?.points;
  const loin = mur && projeter(p, mur[0]!, mur[1]!).d > Math.max(0.8, Math.min(1.5, s.camera.metres(40)));
  return loin ? deplacerOuverture(base, c.maisonId, c.ouvertureId, p) : glisserOuverture(base, c.maisonId, c.ouvertureId, p);
}

/** La chose décalée de `d` mètres depuis `base`. */
export function essaiDeplacer(s: Session, base: EtatJeu, cible: Choisie, d: Vec, aimant: boolean): Essai | null {
  const options = { ...s.optionsAimant(), aimant };
  switch (cible.genre) {
    case 'maison':
    case 'piece': {
      const p = peutDeplacerMaison(base, cible.maisonId);
      if (!p.possible) return { r: { ok: false, raison: p.raison! } };
      const a = aimanterDeplacement(base, { maisonId: cible.maisonId }, d, options);
      return { r: deplacerMaison(base, cible.maisonId, a.d), aimants: a.aimants, fantomes: decales(base, { genre: 'maison', maisonId: cible.maisonId }, d) };
    }
    case 'ouverture': {
      const c = centreCible(base, cible);
      return c && { r: glisser(s, base, cible, plus(c, d)) };
    }
    case 'meuble': {
      const m = base.meubles.find((x) => x.id === cible.meubleId);
      if (!m) return null;
      const pose = poseMonde(base, m);
      const voulu = plus(pose, d);
      const a = aimanterMeuble(base, m, voulu, pose.angle, { aimant, distance: 0.4 });
      const t = tailleMeuble(m);
      return { r: demeureSous(base, a.point) ? meublerDemeure(base, { type: m.type, point: a.point, angle: a.angle, meubleId: m.id }) : deplacerMeuble(base, m.id, a.point, a.angle), aimants: a.aimants, fantomes: [cadreMeuble(voulu, t.l, t.h, pose.angle)] };
    }
    case 'exterieur': {
      const e = base.exterieurs.find((x) => x.id === cible.exterieurId);
      if (!e) return null;
      // Le moulin à eau garde sa roue dans l'eau : il se tourne en suivant la rive.
      const vers = (p: Vec, a: number): Essai['r'] => { const t = tournerExterieur(base, e.id, a); const q = t.ok ? deplacerExterieur(t.etat, e.id, p) : deplacerExterieur(base, e.id, p); return refuserCreux(base, q); };
      const eau = versLEau(base, e.type, plus(e, d), e.angle, (p, a) => { const r = vers(p, a); const la = r.ok && r.etat.exterieurs.find((x) => x.id === e.id); return !!la && Math.hypot(la.x - p.x, la.y - p.y) < 0.02 && Math.abs(Math.sin((la.angle - a) / 2)) < 0.01; });
      return { r: eau ? vers(eau.point, eau.angle) : deplacerExterieur(base, e.id, plus(e, d)), fantomes: decales(base, cible, d) };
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
