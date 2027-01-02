import {
  aimanterCoin, aimanterPan, batiDe, bordsOuverture, changerMeuble, contourCible, contourMur, deplacerCoin, deplacerMeuble, deplacerPan, distanceMur, estEnMurs, glisserPortail, memeTouche, mursSous, poignees, poigneesMurs, poseMonde,
  reglerLargeur, tailleMeuble,
} from '../../../modele';
import { coinDeBalcon, tirerCoinDroit } from '../../../modele/balcon-pose';
import { distance, projeter } from '../../../modele/geometrie';
import type { Vec } from '../../../rendu/contrat';
import { boite, rectangle, tourner } from '../../../rendu/formes';
import type { Cible, CibleMur, EtatJeu, Marque } from '../../contrat';
import { peutDeplacerMaison } from '../lectures';
import { type Choisie, enMaison, nombrePieces, portailDe } from '../selection';
import type { Session } from '../session';
import { deplacer } from './deplacer';
import { estAccroche } from './mural';
import { Suivi, direAimants, enMetres, largeurDoigt } from './suivi';
import { rotationAuDoigt } from './tourner';
import type { Essai, GesteOutil } from './types';

/** Poignées de la chose choisie : où elles sont, laquelle est sous le doigt, et ce qu'elles font quand on les tire. */
export type Prise =
  | { genre: 'coin' | 'pan'; point: Vec; cible: CibleMur }
  /** Bord d'une porte ou d'une fenêtre : règle sa largeur. `vue` : un peu à côté, pour que les deux se prennent. */
  | { genre: 'bord'; point: Vec; vue: Vec; bord: 'a' | 'b'; cible: Extract<Cible, { genre: 'ouverture' }> }
  | { genre: 'ouverture'; point: Vec; cible: Extract<Cible, { genre: 'ouverture' }> }
  /** Portail d'une clôture : il glisse le long d'elle. */
  | { genre: 'portail'; point: Vec; portailId: string }
  | { genre: 'rotation'; point: Vec; pivot: Vec }
  /** Coin d'un tapis ; `sens` : de quel côté du centre il se trouve. */
  | { genre: 'taille'; point: Vec; sens: Vec };

/** Un mur plus court que cela à l'écran (px) n'a pas de rond au milieu : il toucherait ceux des coins. On le tire quand même. */
const MUR_MIN = 58;
/** Écart entre les deux ronds d'une ouverture (px), même toute petite. */
const ECART_BORDS = 56;
/** Portée d'un coin ou d'un mur sous le doigt (px) ; plus large pour celui qui est choisi. */
const PORTEE = 18;
const PORTEE_CHOISI = 26;

/** Murs de la pièce choisie ; null : toute la maison. */
function mursDe(etat: EtatJeu, c: Choisie): Set<string> | null {
  const m = c.genre === 'piece' ? batiDe(etat, c.maisonId) : null;
  const salle = c.genre === 'piece' && m?.salles?.find((x) => x.id === c.pieceId.split('~')[0]);
  return salle ? new Set(salle.murs) : null;
}

/** Tire-t-on ici les coins et les murs ? Pas quand on bouge la maison d'un bloc. */
const seRetouche = (s: Session, c: Choisie): c is Extract<Choisie, { maisonId: string }> => s.outil === 'batir' && !s.maisonEntiere && 'maisonId' in c;

const milieu = (a: Vec, b: Vec): Vec => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

export function prises(s: Session, etat: EtatJeu, cible: Choisie): Prise[] {
  const res: Prise[] = [];
  const e = s.camera.vue.echelle;
  if (cible.genre === 'ouverture') {
    const b = s.outil === 'batir' ? bordsOuverture(etat, cible.maisonId, cible.ouvertureId) : null;
    if (!b) return res;
    const l = distance(b.a, b.b) || 1;
    const k = Math.max(0, ECART_BORDS / e - l) / 2 / l;
    const dehors = (p: Vec, q: Vec): Vec => ({ x: p.x + (p.x - q.x) * k, y: p.y + (p.y - q.y) * k });
    res.push({ genre: 'bord', bord: 'a', point: b.a, vue: dehors(b.a, b.b), cible }, { genre: 'bord', bord: 'b', point: b.b, vue: dehors(b.b, b.a), cible });
    return res;
  }
  if (s.selection.portail) {
    const p = portailDe(etat, s.selection.portail);
    return p ? [{ genre: 'portail', point: milieu(p.a, p.b), portailId: p.portail.id }] : [];
  }
  if (seRetouche(s, cible)) {
    const murs = mursDe(etat, cible);
    const m = batiDe(etat, cible.maisonId);
    const coins = murs && m && estEnMurs(m) ? new Set(m.murs.filter((x) => murs.has(x.id)).flatMap((x) => [x.a, x.b])) : null;
    for (const p of poigneesMurs(etat, cible.maisonId)) {
      if (p.cible.genre === 'coin') {
        if (!coins || coins.has(p.cible.coinId)) res.push({ genre: 'coin', point: p.point, cible: p.cible });
        continue;
      }
      if (murs && !murs.has(p.cible.murId)) continue;
      const choisi = !!s.selection.partie && memeTouche(etat, s.selection.partie, p.cible);
      // Pas deux ronds l'un sur l'autre : le bout d'une cloison tombe souvent au milieu d'un mur.
      const libre = !res.some((q) => q.genre === 'coin' && distance(q.point, p.point) * e < 24);
      if (choisi || (libre && (p.longueur ?? 0) * e >= MUR_MIN)) res.push({ genre: 'pan', point: p.point, cible: p.cible });
    }
  }
  // Une maison d'une seule pièce, ou des murs libres, se tournent sans passer par « Déplacer ».
  const bloc = enMaison(cible);
  if (!s.selection.partie && (cible.genre !== 'piece' || nombrePieces(etat, cible.maisonId) === 1) && !estAccroche(etat, cible) && (!('maisonId' in cible) || peutDeplacerMaison(etat, cible.maisonId).possible)) {
    for (const p of poignees(etat, bloc, 36 / e)) if (p.genre === 'rotation') res.push({ genre: 'rotation', pivot: p.pivot, point: ramenerAlEcran(s, etat, bloc, p.point) });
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

/** Poignée sous le doigt (px), ou null. Un coin ou un mur se prend partout, pas seulement par son rond. */
export function attraper(s: Session, doigt: Vec): Prise | null {
  const { cible, partie } = s.selection;
  if (!cible || s.main) return null;
  const { etat } = s.partie;
  const p = s.camera.versMonde(doigt);
  const loin = (v: Vec): number => distance(v, p) * s.camera.vue.echelle;
  const toutes = prises(s, etat, cible);
  if (cible.genre === 'ouverture') {
    const bords = toutes.filter((q) => q.genre === 'bord');
    if (bords.length < 2) return null;
    const [a, b] = bords as [Prise, Prise];
    const { t, d } = projeter(p, a.point, b.point);
    const mieux = loin(vuePrise(a)) < loin(vuePrise(b)) ? a : b;
    // Le milieu de l'ouverture la fait glisser ; ses bouts, et les ronds, règlent sa largeur.
    const milieu = Math.abs(t - 0.5) < 1 / 6 || (t > 0 && t < 1 && loin(a.point) + loin(b.point) < 44);
    if (!milieu && Math.min(loin(vuePrise(mieux)), loin(mieux.point)) <= 24) return mieux;
    return d * s.camera.vue.echelle <= 22 ? { genre: 'ouverture', point: { x: (a.point.x + b.point.x) / 2, y: (a.point.y + b.point.y) / 2 }, cible } : null;
  }
  const portail = portailDe(etat, s.selection.portail);
  if (portail) return projeter(p, portail.a, portail.b).d * s.camera.vue.echelle <= 24 ? (toutes[0] ?? null) : null;
  for (const q of toutes) if ((q.genre === 'rotation' && loin(q.point) <= 26) || (q.genre === 'taille' && loin(q.point) <= 20)) return q;
  if (!seRetouche(s, cible)) return null;
  const murs = mursDe(etat, cible);
  for (const x of mursSous(etat, p, { tolerance: s.camera.metres(PORTEE_CHOISI), preferer: partie, toitsOuverts: s.toitsOuverts(), maisonId: cible.maisonId })) {
    const point = contourMur(etat, x)?.points;
    if (!point) continue;
    if (x.genre === 'ouverture') {
      if (loin(point[0]!) + loin(point[1]!) <= distance(point[0]!, point[1]!) * s.camera.vue.echelle + 16) return { genre: 'ouverture', point: { x: (point[0]!.x + point[1]!.x) / 2, y: (point[0]!.y + point[1]!.y) / 2 }, cible: x };
      continue;
    }
    if (x.genre === 'bord') continue;
    const choisi = !!partie && memeTouche(etat, partie, x);
    const pres = x.genre === 'coin' ? loin(point[0]!) : projeter(p, point[0]!, point[1]!).d * s.camera.vue.echelle;
    if (pres > (choisi ? PORTEE_CHOISI : PORTEE)) continue;
    if (x.genre === 'pan' && murs && !murs.has(x.murId)) continue;
    return { genre: x.genre, cible: x, point: x.genre === 'coin' ? point[0]! : projeter(p, point[0]!, point[1]!).point };
  }
  return null;
}

/** Longueur des murs qui arrivent à ces coins, celui qu'on tire excepté. */
function cotes(etat: EtatJeu, maisonId: string, coins: readonly string[], sauf: readonly string[] = []): Marque[] {
  const m = batiDe(etat, maisonId);
  if (!m || !estEnMurs(m)) return [];
  const vus: CibleMur[] = [];
  return m.murs.filter((x) => (coins.includes(x.a) || coins.includes(x.b)) && !sauf.includes(x.id)).flatMap((x): Marque[] => {
    const cible = { genre: 'pan', maisonId, murId: x.id } as const;
    if (vus.some((v) => memeTouche(etat, v, cible))) return [];
    vus.push(cible);
    const c = contourMur(etat, cible);
    return c?.longueur ? [{ style: 'aimant', points: c.points, texte: enMetres(c.longueur) }] : [];
  });
}

/** Ce que donne un coin tiré en `voulu`. */
export function essaiCoin(s: Session, base: EtatJeu, c: Extract<CibleMur, { genre: 'coin' }>, voulu: Vec, aimant = s.aimant, balcon = coinDeBalcon(base, c.maisonId, c.coinId)): Essai {
  // Un coin de balcon emmène ses deux rangées : le balcon reste droit.
  const droit = balcon ? tirerCoinDroit(base, c.maisonId, c.coinId, voulu, aimant ? 0.5 : 0) : null;
  const a = droit ? { point: voulu, aimants: [] } : aimanterCoin(base, c.maisonId, c.coinId, voulu, { ...s.optionsAimant(), aimant, doigt: largeurDoigt(s) });
  const r = droit ?? deplacerCoin(base, c.maisonId, c.coinId, a.point);
  const id = r.ok ? (r.maisonId ?? c.maisonId) : c.maisonId;
  const ici = r.ok ? contourMur(r.etat, { ...c, maisonId: id })?.points[0] : null;
  return { r, aimants: a.aimants, marques: [...(r.ok ? cotes(r.etat, id, [c.coinId]) : []), { style: 'poigneeActive', points: [ici ?? a.point], texte: direAimants(a.aimants.map((x) => x.sens)).join(' · ') }] };
}
/** Ce que donne un mur tiré de `voulue` mètres. */
export function essaiPan(s: Session, base: EtatJeu, c: Extract<CibleMur, { genre: 'pan' }>, voulue: number, aimant = s.aimant): Essai {
  const a = aimanterPan(base, c.maisonId, c.murId, voulue, { ...s.optionsAimant(), aimant, doigt: largeurDoigt(s) });
  const r = deplacerPan(base, c.maisonId, c.murId, a.distance);
  const id = r.ok ? (r.maisonId ?? c.maisonId) : c.maisonId;
  const etat = r.ok ? r.etat : base;
  const mur = contourMur(etat, { ...c, maisonId: id })?.points;
  const m = batiDe(etat, id);
  const bouts = mur && m && estEnMurs(m) ? poigneesMurs(etat, id).flatMap((x) => (x.cible.genre === 'coin' && mur.some((p) => distance(p, x.point) < 0.01) ? [x.cible.coinId] : [])) : [];
  return {
    r, aimants: a.aimants,
    marques: [
      ...(mur ? [
        { style: 'selection' as const, points: mur }, ...cotes(etat, id, bouts, [c.murId]),
        { style: 'poigneeActive' as const, points: [{ x: (mur[0]!.x + mur[1]!.x) / 2, y: (mur[0]!.y + mur[1]!.y) / 2 }], texte: direAimants(a.aimants.map((x) => x.sens)).join(' · ') },
      ] : []),
    ],
  };
}

const decale = (doigt: Vec, e: Vec): Vec => ({ x: doigt.x + e.x, y: doigt.y + e.y });

/** Geste qui tire la poignée. L'écart entre le doigt et la poignée est gardé : elle ne saute pas au départ. */
export function tirer(s: Session, q: Prise, depart: Vec): GesteOutil {
  const base = s.partie.etat;
  const p0 = s.camera.versMonde(depart);
  const ecart = { x: q.point.x - p0.x, y: q.point.y - p0.y };
  const viser = (doigt: Vec): Vec => decale(s.camera.versMonde(doigt), ecart);

  if (q.genre === 'rotation') return rotationAuDoigt(s, enMaison(s.selection.cible!), q.pivot, p0);
  if (q.genre === 'portail') return new Suivi(s, base, (doigt) => {
    const r = glisserPortail(base, q.portailId, viser(doigt));
    const p = portailDe(r.ok ? r.etat : base, q.portailId);
    return { r, marques: p ? [{ style: 'selection', points: [p.a, p.b] }, { style: 'poigneeActive', points: [milieu(p.a, p.b)] }] : [] };
  }, { garder: true });
  if (q.genre === 'ouverture') {
    s.selection.choisir(q.cible);
    return deplacer(s, q.cible, depart);
  }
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

  s.selection.choisir(q.cible);
  if (q.genre === 'bord') return new Suivi(s, base, (doigt) => {
    const { maisonId, ouvertureId } = q.cible;
    const r = reglerLargeur(base, maisonId, ouvertureId, q.bord, viser(doigt));
    const b = bordsOuverture(r.ok ? r.etat : base, maisonId, ouvertureId);
    return { r, marques: b ? [{ style: 'poigneeActive', points: [b[q.bord]], texte: enMetres(distance(b.a, b.b)) }] : [] };
  }, { garder: true });
  const { cible } = q;
  return new Suivi(s, base, (doigt) => (cible.genre === 'coin' ? essaiCoin(s, base, cible, viser(doigt)) : essaiPan(s, base, cible, distanceMur(base, cible.maisonId, cible.murId, viser(doigt)))), { garder: true });
}

export const cadreMeuble = (p: Vec, l: number, h: number, angle: number): Vec[] => rectangle(p.x, p.y, l, h, angle);
