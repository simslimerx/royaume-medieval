import { type EtatJeu, type MeublePose, VERSION_ETAT } from '../jeu/contrat';
import { graineTexte } from '../rendu/alea';
import type { Vec } from '../rendu/contrat';
import { MEUBLES } from '../donnees/meubles';
import { contient, versLocal, versMonde } from './geometrie';
import type { Piece, PlanMaison } from './plan';

/**
 * L'état porte en plus un compteur d'identifiants, facultatif (absent : il se recalcule).
 * Un identifiant n'est donc jamais réutilisé, même après une suppression.
 */
export interface EtatModele extends EtatJeu {
  compteur?: number;
}

/** Le terrain de l'étape 1 : 20 × 20 m, vide, à 10 h du matin. */
export function etatInitial(graine = 1): EtatJeu {
  const etat: EtatModele = {
    version: VERSION_ETAT,
    terrain: { largeur: 20, hauteur: 20, graine },
    maisons: [],
    meubles: [],
    exterieurs: [],
    traces: [],
    horloge: { heure: 10, vitesse: 1 },
    compteur: 0,
  };
  return etat;
}

/** Tous les identifiants de l'état (maisons, pièces, ouvertures, meubles, objets, tracés). */
export function tousLesIds(etat: EtatJeu): string[] {
  return [
    ...etat.maisons.flatMap((m) => [m.id, ...m.pieces.map((p) => p.id), ...m.ouvertures.map((o) => o.id)]),
    ...etat.meubles.map((m) => m.id),
    ...etat.exterieurs.map((e) => e.id),
    ...etat.traces.map((t) => t.id),
  ];
}

export function compteurDe(etat: EtatModele): number {
  if (etat.compteur !== undefined) return etat.compteur;
  return Math.max(0, ...tousLesIds(etat).map((id) => Number(/-(\d+)$/.exec(id)?.[1] ?? 0)));
}

/** Distributeur d'identifiants : mêmes entrées, mêmes identifiants (un geste rejoué donne le même résultat). */
export interface Numeros {
  id(genre: string): string;
  graine(id: string): number;
  compteur: number;
}

export function numeros(etat: EtatJeu, depart = compteurDe(etat)): Numeros {
  const n: Numeros = {
    compteur: depart,
    id: (genre) => `${genre}-${++n.compteur}`,
    graine: (id) => graineTexte(`${id}/${etat.terrain.graine}`) % 100000,
  };
  return n;
}

export const maisonDe = (etat: EtatJeu, id: string): PlanMaison | undefined => etat.maisons.find((m) => m.id === id);
export const pieceDe = (etat: EtatJeu, maisonId: string, pieceId: string): Piece | undefined => maisonDe(etat, maisonId)?.pieces.find((p) => p.id === pieceId);

const memoire = new WeakMap<PlanMaison, Vec[][]>();

/** Contours des pièces d'une maison dans le monde, dans l'ordre de `maison.pieces` (gardés en mémoire : l'état est immuable). */
export function contoursMonde(maison: PlanMaison): readonly Vec[][] {
  let res = memoire.get(maison);
  if (!res) memoire.set(maison, (res = maison.pieces.map((p) => p.contour.map((v) => versMonde(maison, v)))));
  return res;
}

/** Maison et pièce sous un point du monde. */
export function pieceSous(etat: EtatJeu, point: Vec): { maison: PlanMaison; piece: Piece; index: number } | null {
  for (const maison of etat.maisons) {
    const index = contoursMonde(maison).findIndex((c) => contient(c, point));
    if (index >= 0) return { maison, piece: maison.pieces[index]!, index };
  }
  return null;
}

/** Position d'un meuble dans le monde, qu'il soit dans une maison ou dehors. */
export function poseMonde(etat: Pick<EtatJeu, 'maisons'>, m: MeublePose): { x: number; y: number; angle: number } {
  const maison = m.maisonId === null ? undefined : etat.maisons.find((h) => h.id === m.maisonId);
  if (!maison) return { x: m.x, y: m.y, angle: m.angle };
  return { ...versMonde(maison, m), angle: m.angle + maison.angle };
}

/** Pièce qui contient un meuble, ou null s'il est dehors. */
export function pieceDuMeuble(etat: EtatJeu, meubleId: string): { maisonId: string; pieceId: string } | null {
  const m = etat.meubles.find((x) => x.id === meubleId);
  const maison = m?.maisonId ? maisonDe(etat, m.maisonId) : undefined;
  if (!m || !maison) return null;
  const piece = maison.pieces.find((p) => contient(p.contour, m, 1e-6));
  return piece ? { maisonId: maison.id, pieceId: piece.id } : null;
}

/** Taille au sol d'un meuble : celle du catalogue, ou la taille libre d'un tapis. */
export function tailleMeuble(m: Pick<MeublePose, 'type' | 'l' | 'h'>): { l: number; h: number } {
  const f = MEUBLES[m.type]!;
  return m.type === 'tapis' ? { l: m.l ?? f.l, h: m.h ?? f.h } : { l: f.l, h: f.h };
}

/** Meuble dont la pose est donnée dans le monde, converti dans le repère de `maison` (null : dehors). */
export function rattacherA(m: MeublePose, maison: PlanMaison | null, pose: { x: number; y: number; angle: number }): MeublePose {
  if (!maison) return { ...m, maisonId: null, x: pose.x, y: pose.y, angle: pose.angle };
  return { ...m, maisonId: maison.id, ...versLocal(maison, pose), angle: pose.angle - maison.angle };
}
