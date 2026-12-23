import type { EtatJeu } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import { LARGEURS, fractionSur, longueurSegment, placeLibre, pointSur } from './assemblage';
import { contoursMonde, maisonDe, numeros } from './etat';
import { estPoint, projeter, versMonde } from './geometrie';
import { remplacerMaison } from './pieces';
import { type Ouverture, type PlanMaison, placerOuvertures, segmentsMur } from './plan';
import { INTROUVABLE, POSITION_ILLISIBLE, type ResultatDetaille, echec } from './resultat';

/** Commandes sur les portes et les fenêtres. */

export interface EndroitMur {
  maisonId: string;
  pieceId: string;
  cote: number;
  /** 0..1 le long de l'arête. */
  position: number;
  /** Point du mur le plus proche, dans le monde. */
  point: Vec;
  distance: number;
}

/** Mur le plus proche d'un point du monde, à `rayon` mètres au plus. */
export function murSous(etat: EtatJeu, point: Vec, rayon: number, maisonId?: string): EndroitMur | null {
  let mieux: EndroitMur | null = null;
  for (const m of etat.maisons) {
    if (maisonId && m.id !== maisonId) continue;
    contoursMonde(m).forEach((c, i) => c.forEach((a, k) => {
      const p = projeter(point, a, c[(k + 1) % c.length]!);
      if (p.d <= rayon && (!mieux || p.d < mieux.distance - 1e-6)) mieux = { maisonId: m.id, pieceId: m.pieces[i]!.id, cote: k, position: p.t, point: p.point, distance: p.d };
    }));
  }
  return mieux;
}

type Type = Ouverture['type'];
const nom = (t: Type): string => (t === 'porte' ? 'une porte' : 'une fenêtre');

/** Range une ouverture à la place libre la plus proche de sa position ; `autres` : les ouvertures déjà là. */
function ranger(maison: PlanMaison, autres: readonly Ouverture[], o: Ouverture): Ouverture | { raison: string; zone: Vec[] } {
  const piece = maison.pieces.find((p) => p.id === o.pieceId)!;
  const zone = [piece.contour[o.cote]!, piece.contour[(o.cote + 1) % piece.contour.length]!].map((p) => versMonde(maison, p));
  const placees = placerOuvertures({ ...maison, ouvertures: [...autres, o] }, segmentsMur(maison));
  const moi = placees.find((p) => p.ouverture === o);
  const { min } = LARGEURS[o.type];
  // `placerOuvertures` réduit la largeur à celle du mur : la place minimale est vérifiée ici.
  const pris = placees.filter((p) => p !== moi && p.segment === moi?.segment).map((p): [number, number] => [p.s, p.largeur]);
  const libre = moi && placeLibre(longueurSegment(moi.segment), pris, moi.s, o.largeur, min);
  if (!libre) return { raison: `Il n’y a pas assez de place sur ce mur pour ${nom(o.type)}.`, zone };
  return { ...o, position: fractionSur(piece, o.cote, pointSur(moi.segment, libre.s)), largeur: libre.largeur };
}

const borner = (type: Type, largeur: number | undefined): number => {
  const l = LARGEURS[type];
  return Math.max(l.min, Math.min(l.max, largeur ?? l.defaut));
};

export interface DemandeOuverture {
  type: Type;
  maisonId: string;
  pieceId: string;
  cote: number;
  /** Où, le long du mur : un point du monde (l'endroit touché) ou une position 0..1. */
  ou: Vec | number;
  largeur?: number;
}

function positionVoulue(maison: PlanMaison, pieceId: string, cote: number, ou: Vec | number): number | null {
  const i = maison.pieces.findIndex((p) => p.id === pieceId);
  const c = contoursMonde(maison)[i];
  const a = c?.[cote];
  if (!c || !a) return null;
  if (typeof ou === 'number') return Number.isFinite(ou) ? Math.max(0, Math.min(1, ou)) : null;
  return estPoint(ou) ? projeter(ou, a, c[(cote + 1) % c.length]!).t : null;
}

/** Pose une porte ou une fenêtre sur un mur, au plus près de l'endroit demandé (rétrécie si la place manque un peu). */
export function poserOuverture(etat: EtatJeu, demande: DemandeOuverture): ResultatDetaille {
  const maison = maisonDe(etat, demande.maisonId);
  const position = maison && positionVoulue(maison, demande.pieceId, demande.cote, demande.ou);
  if (!maison || position === null || position === undefined) return echec('Il n’y a pas de mur à cet endroit.');
  const n = numeros(etat);
  const o: Ouverture = { id: n.id('ouverture'), type: demande.type, pieceId: demande.pieceId, cote: demande.cote, position, largeur: borner(demande.type, demande.largeur) };
  const r = ranger(maison, maison.ouvertures, o);
  if ('raison' in r) return echec(r.raison, r.zone);
  return { ok: true, etat: { ...conclu(etat, maison, [...maison.ouvertures, r]), compteur: n.compteur } as EtatJeu, cible: { genre: 'ouverture', maisonId: maison.id, ouvertureId: o.id } };
}

/** Pose une ouverture sur le mur le plus proche du point touché. */
export function poserOuvertureAuPoint(etat: EtatJeu, type: Type, point: Vec, rayon: number, largeur?: number): ResultatDetaille {
  const mur = estPoint(point) ? murSous(etat, point, rayon) : null;
  if (!mur) return echec(`Touche un mur pour y poser ${nom(type)}.`, estPoint(point) ? [point] : undefined);
  return poserOuverture(etat, { type, maisonId: mur.maisonId, pieceId: mur.pieceId, cote: mur.cote, ou: mur.point, largeur });
}

const conclu = (etat: EtatJeu, maison: PlanMaison, ouvertures: Ouverture[]): EtatJeu => ({ ...etat, maisons: remplacerMaison(etat, { ...maison, ouvertures }) });

function trouver(etat: EtatJeu, maisonId: string, id: string): { maison: PlanMaison; o: Ouverture } | null {
  const maison = maisonDe(etat, maisonId);
  const o = maison?.ouvertures.find((x) => x.id === id);
  return maison && o ? { maison, o } : null;
}

/** Fait glisser une ouverture vers le point du monde donné : le long de son mur, ou sur le mur le plus proche (même d'une autre maison). */
export function deplacerOuverture(etat: EtatJeu, maisonId: string, ouvertureId: string, point: Vec, rayon = Infinity): ResultatDetaille {
  const t = trouver(etat, maisonId, ouvertureId);
  if (!t) return echec(INTROUVABLE.ouverture);
  const mur = estPoint(point) ? murSous(etat, point, rayon) : null;
  if (!mur) return echec('Il n’y a pas de mur à cet endroit.', estPoint(point) ? [point] : undefined);
  const but = maisonDe(etat, mur.maisonId)!;
  const autres = but.ouvertures.filter((o) => o !== t.o);
  const r = ranger(but, autres, { ...t.o, pieceId: mur.pieceId, cote: mur.cote, position: mur.position });
  if ('raison' in r) return echec(r.raison, r.zone);
  const depart = but === t.maison ? etat : conclu(etat, t.maison, t.maison.ouvertures.filter((o) => o !== t.o));
  const ouvertures = but === t.maison ? but.ouvertures.map((o) => (o === t.o ? r : o)) : [...autres, r];
  return { ok: true, etat: conclu(depart, but, ouvertures), cible: { genre: 'ouverture', maisonId: but.id, ouvertureId } };
}

/** Change la largeur (m), ou transforme une porte en fenêtre et inversement. */
export function changerOuverture(etat: EtatJeu, maisonId: string, ouvertureId: string, choix: { largeur?: number; type?: Type }): ResultatDetaille {
  const t = trouver(etat, maisonId, ouvertureId);
  if (!t) return echec(INTROUVABLE.ouverture);
  if (choix.largeur !== undefined && !Number.isFinite(choix.largeur)) return echec(POSITION_ILLISIBLE);
  const { maison, o } = t;
  const type = choix.type ?? o.type;
  const r = ranger(maison, maison.ouvertures.filter((x) => x !== o), { ...o, type, largeur: borner(type, choix.largeur ?? o.largeur) });
  if ('raison' in r) return echec(r.raison, r.zone);
  return { ok: true, etat: conclu(etat, maison, maison.ouvertures.map((x) => (x === o ? r : x))), cible: { genre: 'ouverture', maisonId, ouvertureId } };
}

export function supprimerOuverture(etat: EtatJeu, maisonId: string, ouvertureId: string): ResultatDetaille {
  const t = trouver(etat, maisonId, ouvertureId);
  if (!t) return echec(INTROUVABLE.ouverture);
  return { ok: true, etat: conclu(etat, t.maison, t.maison.ouvertures.filter((o) => o !== t.o)) };
}

