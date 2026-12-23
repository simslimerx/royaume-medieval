import { contoursMonde, contourCible, distanceAuMur, aimanterArete, aimanterSommet, deplacerArete, deplacerSommet, maisonDe, mesuresPiece, poignees, poseMonde, tailleMeuble, changerMeuble, deplacerMeuble } from '../../../modele';
import { contient, cote, distancePolygone, projeter } from '../../../modele/geometrie';
import type { Vec } from '../../../rendu/contrat';
import { boite, rectangle, tourner } from '../../../rendu/formes';
import type { Cible, EtatJeu, Marque } from '../../contrat';
import type { Choisie } from '../selection';
import type { Session } from '../session';
import { estAccroche } from './mural';
import { Suivi, enMetres } from './suivi';
import { rotationAuDoigt } from './tourner';
import type { GesteOutil } from './types';

/** Un point tiré vers l'intérieur de la pièce (px) : la poignée est dedans, le dehors reste libre pour tracer. */
const RETRAIT = 22;
const RETRAIT_COURT = 27;

/** Poignées de la chose choisie : où elles sont, laquelle est sous le doigt, et ce qu'elles font quand on les tire. */
export type Prise =
  | { genre: 'sommet'; point: Vec; vue: Vec; cible: Extract<Cible, { genre: 'sommet' }> }
  | { genre: 'mur'; point: Vec; vue: Vec; cible: Extract<Cible, { genre: 'mur' }> }
  | { genre: 'rotation'; point: Vec; pivot: Vec }
  /** Coin d'un tapis ; `sens` : de quel côté du centre il se trouve. */
  | { genre: 'taille'; point: Vec; sens: Vec };

/** Portée d'une poignée sous le doigt (px) : 24 de chaque côté, soit plus de 44 px de large. */
const PORTEE = 24;
/** Un mur plus court que cela à l'écran n'a pas de poignée au milieu : elle toucherait celles des coins. */
const MUR_MIN = 58;

export function prises(s: Session, etat: EtatJeu, cible: Choisie): Prise[] {
  const res: Prise[] = [];
  const e = s.camera.vue.echelle;
  const etirable = s.outil === 'batir' && cible.genre === 'piece';
  const contour = etirable ? (contourCible(etat, cible)?.points ?? []) : [];
  const b = contour.length ? boite(contour) : null;
  const petit = b ? Math.min(b.x1 - b.x0, b.y1 - b.y0) * e : 0;
  const milieu = b ? { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 } : { x: 0, y: 0 };
  const rentrer = (p: Vec, px: number): Vec => {
    const d = { x: milieu.x - p.x, y: milieu.y - p.y };
    const k = Math.min(px, petit * 0.28) / e / (Math.hypot(d.x, d.y) || 1);
    return { x: p.x + d.x * k, y: p.y + d.y * k };
  };
  for (const p of poignees(etat, cible, 36 / e)) {
    if (p.genre === 'rotation' && estAccroche(etat, cible)) continue;
    if (p.genre === 'rotation') res.push({ genre: 'rotation', pivot: p.pivot, point: ramenerAlEcran(s, etat, cible, p.point) });
    else if (!etirable) continue;
    else if (p.genre === 'sommet') res.push({ genre: 'sommet', point: p.point, vue: rentrer(p.point, RETRAIT * 1.2), cible: p.cible });
    else {
      const choisi = s.selection.partie?.genre === 'mur' && s.selection.partie.cote === p.cible.cote;
      const court = p.longueur * e < MUR_MIN;
      // Un mur court (pan coupé) a sa poignée plus loin dans la pièce, à l'écart de celles des coins.
      if (court && !choisi && petit < 80) continue;
      const n = contour.length ? cote(contour, p.cible.cote).n : { x: 0, y: 0 };
      const r = Math.min(court ? RETRAIT_COURT : RETRAIT, petit * (court ? 0.35 : 0.24)) / e;
      res.push({ genre: 'mur', point: p.point, vue: { x: p.point.x - n.x * r, y: p.point.y - n.y * r }, cible: p.cible });
    }
  }
  const tapis = cible.genre === 'meuble' && etat.meubles.find((m) => m.id === cible.meubleId && m.type === 'tapis');
  if (tapis) {
    const p = poseMonde(etat, tapis);
    const t = tailleMeuble(tapis);
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
      const q = tourner({ x: (x * t.l) / 2, y: (y * t.h) / 2 }, p.angle);
      res.push({ genre: 'taille', point: { x: p.x + q.x, y: p.y + q.y }, sens: { x, y } });
    }
  }
  return res;
}

/** La poignée ronde passe sous la chose quand le haut est caché par la barre. */
function ramenerAlEcran(s: Session, etat: EtatJeu, cible: Cible, point: Vec): Vec {
  const z = s.camera.zone;
  const c = contourCible(etat, cible);
  if (!c || s.camera.versEcran(point).y >= z.y0 + 14) return point;
  const dessous = { x: point.x, y: boite(c.points).y1 + s.camera.metres(36) };
  return s.camera.versEcran(dessous).y <= z.y1 - 14 ? dessous : point;
}

/** Centre dessiné d'une poignée. */
export const vuePrise = (q: Prise): Vec => ('vue' in q ? q.vue : q.point);

/** Jusqu'où l'on attrape une poignée depuis le dehors de la pièce (px), quand glisser dehors ne trace pas. */
const DEHORS = 14;
/** Rayon de prise d'un rond quand glisser ailleurs trace une pièce (px). */
const ROND = 15;
const loin2 = (s: Session, a: Vec, b: Vec): number => Math.hypot(a.x - b.x, a.y - b.y) * s.camera.vue.echelle;

/** Distance au mur le plus proche (m), dedans comme dehors. */
const auMur = (contour: readonly Vec[], p: Vec): number => Math.min(...contour.map((a, i) => projeter(p, a, contour[(i + 1) % contour.length]!).d));

/**
 * Poignée sous le doigt (px), ou null. Quand un glissement dehors trace une pièce, les poignées ne s'attrapent
 * que de l'intérieur : sinon la pièce voisine déformerait la première. `toucher` : simple toucher, plus tolérant.
 */
export function attraper(s: Session, doigt: Vec, toucher = false): Prise | null {
  const cible = s.selection.cible;
  if (!cible || s.main) return null;
  const { etat } = s.partie;
  const p = s.camera.versMonde(doigt);
  const contour = cible.genre === 'piece' && s.outil === 'batir' ? contourCible(etat, cible)?.points : null;
  let portee = PORTEE;
  let murs = true;
  let strict = false;
  if (contour) {
    const b = boite(contour);
    const e = s.camera.vue.echelle;
    // Le milieu d'une petite pièce reste libre pour la déplacer.
    portee = Math.max(11, Math.min(PORTEE, Math.min(b.x1 - b.x0, b.y1 - b.y0) * e * 0.3));
    murs = contient(contour, p) || ((!s.tracer || toucher) && distancePolygone(contour, p) * e <= DEHORS);
    strict = s.tracer && !toucher;
  }
  let mieux: { q: Prise; d: number } | null = null;
  const loin = (v: Vec): number => {
    const e = s.camera.versEcran(v);
    return Math.hypot(e.x - doigt.x, e.y - doigt.y);
  };
  for (const q of prises(s, etat, cible)) {
    if (!murs && q.genre !== 'rotation') continue;
    // Outil Tracer armé : un coin ou un mur ne se tire que par son rond, tout le reste du bord sert à accoler.
    if (strict && 'vue' in q) {
      // Près du mur, c'est le tracé qui l'emporte : vu de loin, le rond est si petit et si serré qu'il le touche.
      if (contour && auMur(contour, p) < auMur(contour, q.vue) / 2) continue;
      const d = loin(q.vue);
      const rond = Math.max(9, Math.min(ROND, loin2(s, q.vue, q.point) * 0.85));
      if (d <= rond && (!mieux || d < mieux.d)) mieux = { q, d };
      continue;
    }
    const d = Math.min(loin(vuePrise(q)), loin(q.point));
    if (d <= (q.genre === 'rotation' ? (contour ? 22 : 28) : q.genre === 'taille' ? 20 : portee) && (!mieux || d < mieux.d)) mieux = { q, d };
  }
  return mieux?.q ?? null;
}

/** Mur de la pièce choisie tout près du doigt : le toucher ne doit pas la désélectionner. */
export function murTouche(s: Session, doigt: Vec): Extract<Cible, { genre: 'mur' }> | null {
  const { cible } = s.selection;
  const c = cible?.genre === 'piece' ? contourCible(s.partie.etat, cible)?.points : null;
  if (!c || cible?.genre !== 'piece') return null;
  const p = s.camera.versMonde(doigt);
  const portee = s.camera.metres(contient(c, p) ? 8 : DEHORS);
  const ecarts = c.map((a, i) => projeter(p, a, c[(i + 1) % c.length]!).d);
  const i = ecarts.indexOf(Math.min(...ecarts));
  return ecarts[i]! <= portee ? { genre: 'mur', maisonId: cible.maisonId, pieceId: cible.pieceId, cote: i } : null;
}

/** Cotes d'une pièce : tous ses murs, ou seulement le haut et la droite d'un rectangle. */
export function cotes(etat: EtatJeu, maisonId: string, pieceId: string, seulement?: readonly number[]): Marque[] {
  const m = mesuresPiece(etat, maisonId, pieceId);
  const c = contourCible(etat, { genre: 'piece', maisonId, pieceId })?.points;
  if (!m || !c) return [];
  const n = c.length;
  let quels = seulement ?? m.cotes.map((_, i) => i);
  if (!seulement && n === 4) {
    const rang = (f: (i: number) => number): number => [0, 1, 2, 3].reduce((a, b) => (f(b) < f(a) ? b : a));
    const haut = rang((i) => m.cotes[i]!.milieu.y);
    quels = [haut, rang((i) => (i % 2 === haut % 2 ? 1e6 : -m.cotes[i]!.milieu.x))];
  }
  return quels.map((i) => ({ style: 'aimant', points: [c[i]!, c[(i + 1) % n]!], texte: enMetres(m.cotes[i]!.longueur) }));
}

const decale = (doigt: Vec, e: Vec): Vec => ({ x: doigt.x + e.x, y: doigt.y + e.y });

/** Geste qui tire la poignée. L'écart entre le doigt et la poignée est gardé : elle ne saute pas au départ. */
export function tirer(s: Session, q: Prise, depart: Vec): GesteOutil {
  const base = s.partie.etat;
  const p0 = s.camera.versMonde(depart);
  const ecart = { x: q.point.x - p0.x, y: q.point.y - p0.y };
  const viser = (doigt: Vec): Vec => decale(s.camera.versMonde(doigt), ecart);

  if (q.genre === 'rotation') return rotationAuDoigt(s, s.selection.cible!, q.pivot, p0);

  if (q.genre === 'taille') {
    const cible = s.selection.cible as Extract<Cible, { genre: 'meuble' }>;
    const m = base.meubles.find((x) => x.id === cible.meubleId)!;
    const pose = poseMonde(base, m);
    const t = tailleMeuble(m);
    const fixe = decale({ x: pose.x, y: pose.y }, tourner({ x: (-q.sens.x * t.l) / 2, y: (-q.sens.y * t.h) / 2 }, pose.angle));
    return new Suivi(s, base, (doigt) => {
      const v = viser(doigt);
      const l = tourner({ x: v.x - fixe.x, y: v.y - fixe.y }, -pose.angle);
      const pas = s.aimant ? 0.1 : 0.01;
      const cale = (x: number): number => Math.max(0.4, Math.min(8, Math.round(x / pas) * pas));
      const [largeur, hauteur] = [cale(l.x * q.sens.x), cale(l.y * q.sens.y)];
      const demi = tourner({ x: (q.sens.x * largeur) / 2, y: (q.sens.y * hauteur) / 2 }, pose.angle);
      const centre = decale(fixe, demi);
      const r1 = changerMeuble(base, m.id, { l: largeur, h: hauteur });
      const r = r1.ok ? deplacerMeuble(r1.etat, m.id, centre) : r1;
      return { r, marques: [{ style: 'poigneeActive', points: [decale(fixe, { x: 2 * demi.x, y: 2 * demi.y })], texte: `${enMetres(largeur)} × ${enMetres(hauteur)}` }] };
    });
  }

  const { maisonId, pieceId } = q.cible;
  const maison = maisonDe(base, maisonId)!;
  const contour = contoursMonde(maison)[maison.pieces.findIndex((x) => x.id === pieceId)]!;
  const n = contour.length;
  const mesures = (etat: EtatJeu, c: Cible | undefined, quels: number[]): Marque[] => (c && 'pieceId' in c && 'maisonId' in c ? cotes(etat, c.maisonId, c.pieceId, quels) : []);

  if (q.genre === 'sommet') {
    const { index } = q.cible;
    return new Suivi(s, base, (doigt) => {
      const voulu = viser(doigt);
      const { point, aimants } = aimanterSommet(base, maisonId, pieceId, index, voulu, s.optionsAimant());
      const r = deplacerSommet(base, maisonId, pieceId, index, point);
      const ici = r.ok && contourCible(r.etat, r.cible?.genre === 'sommet' ? r.cible : { genre: 'sommet', maisonId, pieceId, index })?.points[0];
      return {
        r, aimants, fantomes: [contour.map((v, i) => (i === index ? voulu : v))],
        marques: [...(r.ok ? mesures(r.etat, r.cible, [(index + n - 1) % n, index]) : []), { style: 'poigneeActive', points: [ici || point] }],
      };
    });
  }

  const cot = q.cible.cote;
  const { n: normale } = cote(contour, cot);
  return new Suivi(s, base, (doigt) => {
    const voulu = distanceAuMur(base, maisonId, pieceId, cot, viser(doigt));
    const { distance, aimants } = aimanterArete(base, maisonId, pieceId, cot, voulu, s.optionsAimant());
    const r = deplacerArete(base, maisonId, pieceId, cot, distance);
    const mur = r.ok && contourCible(r.etat, r.cible?.genre === 'mur' ? r.cible : { genre: 'mur', maisonId, pieceId, cote: cot })?.points;
    const milieu = mur && mur.length === 2 ? { x: (mur[0]!.x + mur[1]!.x) / 2, y: (mur[0]!.y + mur[1]!.y) / 2 } : q.point;
    return {
      r, aimants,
      fantomes: [contour.map((v, i) => (i === cot || i === (cot + 1) % n ? { x: v.x + normale.x * voulu, y: v.y + normale.y * voulu } : v))],
      marques: [...(r.ok ? mesures(r.etat, r.cible, [(cot + n - 1) % n, (cot + 1) % n]) : []), { style: 'poigneeActive', points: [milieu] }],
    };
  });
}

export const cadreMeuble = (p: Vec, l: number, h: number, angle: number): Vec[] => rectangle(p.x, p.y, l, h, angle);
