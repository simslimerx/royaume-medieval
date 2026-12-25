import { type ResultatDetaille, aimanterAngle, batiDe, centreCible, poseMonde, tournerExterieur, tournerMaison, tournerMeuble } from '../../../modele';
import type { Vec } from '../../../rendu/contrat';
import { peutDeplacerMaison } from '../lectures';
import type { EtatJeu, Marque } from '../../contrat';
import type { Choisie } from '../selection';
import type { Session } from '../session';
import { Suivi, enDegres } from './suivi';
import type { Essai, GesteOutil } from './types';

const PAS = Math.PI / 12;
/** Aimant léger : 4 degrés de part et d'autre de chaque cran de 15 degrés. */
const PRISE = (4 * Math.PI) / 180;

const auCran = (a: number): number | null => {
  const c = Math.round(a / PAS) * PAS;
  return Math.abs(c - a) <= PRISE ? c : null;
};

/** Angle actuel de la chose dans le monde. */
export function angleDe(etat: EtatJeu, c: Choisie): number {
  if (c.genre === 'meuble') {
    const m = etat.meubles.find((x) => x.id === c.meubleId);
    return m ? poseMonde(etat, m).angle : 0;
  }
  if (c.genre === 'exterieur') return etat.exterieurs.find((x) => x.id === c.exterieurId)?.angle ?? 0;
  return 'maisonId' in c ? (batiDe(etat, c.maisonId)?.angle ?? 0) : 0;
}

/** Tourne la chose de `delta` depuis `base`, avec l'aimant si demandé. */
export function essaiTourner(s: Session, base: EtatJeu, cible: Choisie, delta: number): Essai {
  const depart = angleDe(base, cible);
  let voulu = delta;
  let aimants: Essai['aimants'] = [];
  if (s.aimant) {
    if (cible.genre === 'maison' || cible.genre === 'piece') ({ delta: voulu, aimants } = aimanterAngle(base, cible.maisonId, delta, { aimant: true, tolerance: 0.09 }));
    const cran = aimants?.length ? null : auCran(depart + delta);
    if (cran !== null) {
      voulu = cran - depart;
      const c = centreCible(base, cible);
      // Rien à dessiner de plus que l'angle écrit, mais le doigt doit sentir le cran.
      if (c) aimants = [{ genre: 'angle', points: [{ x: c.x + Math.cos(cran) * 1e-3, y: c.y + Math.sin(cran) * 1e-3 }] }];
    }
  }
  const r = appliquerRotation(base, cible, depart, voulu);
  return { r, aimants };
}

/** Tourne la chose de `delta`, sans aimant. */
export function appliquerRotation(base: EtatJeu, c: Choisie, depart: number, delta: number): ResultatDetaille {
  if (c.genre === 'meuble') return tournerMeuble(base, c.meubleId, depart + delta);
  if (c.genre === 'exterieur') return tournerExterieur(base, c.exterieurId, depart + delta);
  if (c.genre === 'maison' || c.genre === 'piece') {
    const p = peutDeplacerMaison(base, c.maisonId);
    return p.possible ? tournerMaison(base, c.maisonId, delta) : { ok: false, raison: p.raison! };
  }
  return { ok: true, etat: base, cible: c };
}

/** Marque ronde avec l'angle écrit. */
function etiquette(e: Essai, base: EtatJeu, cible: Choisie, point: Vec): Marque {
  const angle = e.r.ok ? angleDe(e.r.etat, (e.r.cible as Choisie | undefined) ?? cible) : angleDe(base, cible);
  return { style: 'poigneeActive', points: [point], texte: enDegres(angle) };
}

/** Rotation avec un seul doigt, en tirant la poignée ronde autour du pivot. */
export function rotationAuDoigt(s: Session, cible: Choisie, pivot: Vec, p0: Vec): GesteOutil {
  const base = s.partie.etat;
  const vers = (p: Vec): number => Math.atan2(p.y - pivot.y, p.x - pivot.x);
  let avant = vers(p0);
  let parcouru = 0;
  return new Suivi(s, base, (doigt) => {
    const p = s.camera.versMonde(doigt);
    const a = vers(p);
    parcouru += Math.atan2(Math.sin(a - avant), Math.cos(a - avant));
    avant = a;
    const e = essaiTourner(s, base, cible, parcouru);
    return { ...e, marques: [{ style: 'aimant', points: [pivot, p] }, etiquette(e, base, cible, p)] };
  }, { defile: false });
}

/** Rotation à deux doigts : on lui donne l'angle parcouru par les doigts. */
export class RotationDeux {
  private readonly suivi: Suivi;
  private readonly base: EtatJeu;

  constructor(private readonly s: Session, private readonly cible: Choisie) {
    this.base = s.partie.etat;
    this.suivi = new Suivi(s, this.base, () => null, { defile: false });
  }
  tourner(angle: number, centre: Vec): void {
    const e = essaiTourner(this.s, this.base, this.cible, angle);
    this.suivi.montrer({ ...e, marques: [etiquette(e, this.base, this.cible, this.s.camera.versMonde({ x: centre.x, y: centre.y - 54 }))] });
  }
  finir(): void {
    this.suivi.finir();
  }
}
