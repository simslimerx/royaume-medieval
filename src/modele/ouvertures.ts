import type { Cible, EtatJeu } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import { LARGEURS, fractionSur, longueurSegment, placeLibre, pointSur } from './assemblage';
import { contoursMonde, maisonDe, numeros, oublierBattants } from './etat';
import { cote, estPoint, projeter, versMonde } from './geometrie';
import { boitePoint, maisonsAutour } from './index-spatial';
import { remplacerMaison } from './pieces';
import { erreurStyle, largeurDuStyle } from './styles';
import { type Ouverture, type PlanMaison, placerOuvertures, segmentsMur } from './plan';
import { IMMOBILE, INTROUVABLE, POSITION_ILLISIBLE, type ResultatDetaille, echec, surPlace } from './resultat';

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
  return mursPres(etat, point, rayon, maisonId)[0] ?? null;
}

/** Tous les murs à `rayon` mètres au plus, du plus proche au plus lointain. */
function mursPres(etat: EtatJeu, point: Vec, rayon: number, maisonId?: string): EndroitMur[] {
  const res: EndroitMur[] = [];
  for (const m of Number.isFinite(rayon) ? maisonsAutour(etat, boitePoint(point), rayon) : etat.maisons) {
    if (maisonId && m.id !== maisonId) continue;
    contoursMonde(m).forEach((c, i) => c.forEach((a, k) => {
      const p = projeter(point, a, c[(k + 1) % c.length]!);
      if (p.d <= rayon) res.push({ maisonId: m.id, pieceId: m.pieces[i]!.id, cote: k, position: p.t, point: p.point, distance: p.d });
    }));
  }
  // À égalité (mur commun), l'ordre des pièces décide : le tri est stable.
  return res.sort((a, b) => (Math.abs(a.distance - b.distance) < 1e-6 ? 0 : a.distance - b.distance));
}

type Type = Ouverture['type'];
const nom = (t: Type): string => (t === 'porte' ? 'une porte' : 'une fenêtre');

/** Range une ouverture à la place libre la plus proche de sa position ; `autres` : les ouvertures déjà là. */
function ranger(maison: PlanMaison, autres: readonly Ouverture[], voulue: Ouverture): Ouverture | { raison: string; zone: Vec[] } {
  const piece = maison.pieces.find((p) => p.id === voulue.pieceId)!;
  // Pas tout au bout : au coin même, on ne saurait plus de quel mur il s'agit.
  const bout = Math.min(0.5, 0.15 / cote(piece.contour, voulue.cote).l);
  const o = { ...voulue, position: Math.max(bout, Math.min(1 - bout, voulue.position)) };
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
  /** Id de style ; absent : dessin par défaut. Il donne aussi la largeur, si elle n'est pas précisée. */
  style?: string;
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
  const erreur = demande.style === undefined ? null : erreurStyle(demande.type, demande.style);
  if (erreur) return echec(erreur);
  const n = numeros(etat);
  const o: Ouverture = { id: n.id('ouverture'), type: demande.type, pieceId: demande.pieceId, cote: demande.cote, position, largeur: borner(demande.type, demande.largeur ?? largeurDuStyle(demande.style)), ...(demande.style !== undefined && { style: demande.style }) };
  const r = ranger(maison, maison.ouvertures, o);
  if ('raison' in r) return echec(r.raison, r.zone);
  return { ok: true, etat: { ...conclu(etat, maison, [...maison.ouvertures, r]), compteur: n.compteur } as EtatJeu, cible: { genre: 'ouverture', maisonId: maison.id, ouvertureId: o.id } };
}

/** Distance (m) au-delà du rayon demandé où l'on cherche encore un mur, si le plus proche est trop court. */
const VOISINAGE = 0.7;

/** Pose une ouverture sur le mur le plus proche du point touché ; s'il n'y a pas la place, sur le mur voisin le plus proche qui l'a. */
export function poserOuvertureAuPoint(etat: EtatJeu, type: Type, point: Vec, rayon: number, largeur?: number, style?: string): ResultatDetaille {
  const murs = estPoint(point) ? mursPres(etat, point, rayon + VOISINAGE) : [];
  const premier = murs[0];
  if (!premier || premier.distance > rayon) return echec(`Touche un mur pour y poser ${nom(type)}.`, estPoint(point) ? [point] : undefined);
  const poser = (m: EndroitMur): ResultatDetaille => poserOuverture(etat, { type, maisonId: m.maisonId, pieceId: m.pieceId, cote: m.cote, ou: m.point, largeur, style });
  const refus = poser(premier);
  if (refus.ok) return refus;
  for (const m of murs.slice(1)) {
    const r = poser(m);
    if (r.ok) return r;
  }
  return refus;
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
  const cible: Cible = { genre: 'ouverture', maisonId, ouvertureId };
  if (!estPoint(point)) return echec(POSITION_ILLISIBLE);
  if (!mur) return surPlace(etat, cible, { raison: 'Il n’y a pas de mur à cet endroit.', zone: [point] });
  const but = maisonDe(etat, mur.maisonId)!;
  const autres = but.ouvertures.filter((o) => o !== t.o);
  const r = ranger(but, autres, { ...t.o, pieceId: mur.pieceId, cote: mur.cote, position: mur.position });
  if ('raison' in r) return surPlace(etat, cible, r);
  if (but === t.maison && r.pieceId === t.o.pieceId && r.cote === t.o.cote && Math.abs(r.position - t.o.position) < IMMOBILE && r.largeur === t.o.largeur) return surPlace(etat, cible);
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
  // Une porte qui devient fenêtre perd son style de porte.
  const { style: _style, ...nu } = o;
  const r = ranger(maison, maison.ouvertures.filter((x) => x !== o), { ...(type === o.type ? o : nu), type, largeur: borner(type, choix.largeur ?? o.largeur) });
  if ('raison' in r) return echec(r.raison, r.zone);
  return { ok: true, etat: oublierBattants(conclu(etat, maison, maison.ouvertures.map((x) => (x === o ? r : x)))), cible: { genre: 'ouverture', maisonId, ouvertureId } };
}

/** Change le style d'une porte ou d'une fenêtre ; `null` revient au dessin par défaut. */
export function changerStyleOuverture(etat: EtatJeu, cible: Extract<Cible, { genre: 'ouverture' }>, style: string | null): ResultatDetaille {
  const t = trouver(etat, cible.maisonId, cible.ouvertureId);
  if (!t) return echec(INTROUVABLE.ouverture);
  const { maison, o } = t;
  const erreur = style === null ? null : erreurStyle(o.type, style);
  if (erreur) return echec(erreur, contourOuverture(maison, o));
  if ((o.style ?? null) === style) return surPlace(etat, cible);
  const { style: _ancien, ...nu } = o;
  const nouvelle: Ouverture = style === null ? nu : { ...nu, style };
  return { ok: true, etat: conclu(etat, maison, maison.ouvertures.map((x) => (x === o ? nouvelle : x))), cible };
}

/** Point du mur où se trouve l'ouverture, dans le monde. */
const contourOuverture = (maison: PlanMaison, o: Ouverture): Vec[] => placerOuvertures(maison).filter((p) => p.ouverture === o).map((p) => versMonde(maison, p.centre));

export function supprimerOuverture(etat: EtatJeu, maisonId: string, ouvertureId: string): ResultatDetaille {
  const t = trouver(etat, maisonId, ouvertureId);
  if (!t) return echec(INTROUVABLE.ouverture);
  return { ok: true, etat: oublierBattants(conclu(etat, t.maison, t.maison.ouvertures.filter((o) => o !== t.o))) };
}

