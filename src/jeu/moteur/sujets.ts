import type { PlanMaison } from '../../modele/plan';
import type { Couche, Vec } from '../../rendu/contrat';
import { type Boite, boite, tourner } from '../../rendu/formes';
import type { ExterieurPose, Terrain, TracePose } from '../contrat';
import type { PlaceMeuble } from './placement';

/**
 * Un SUJET décrit une chose à dessiner, sans sa position : deux coffres identiques n'ont qu'une image,
 * et déplacer un meuble ne redessine rien. L'angle en fait partie, parce que la lumière peinte vient
 * toujours du haut-gauche de l'écran. Un sujet n'est fait que de données : il voyage jusqu'aux ouvriers.
 */
export type Sujet =
  | { genre: 'sol'; largeur: number; hauteur: number; graine: number }
  | { genre: 'meuble'; type: string; modele: number; graine: number; angle: number; l?: number; h?: number; teinte?: string }
  | { genre: 'exterieur'; type: string; modele: number; graine: number; angle: number; echelle: number; heure?: number }
  | { genre: 'trace'; type: string; modele: number; graine: number; ferme: boolean; trace: Vec[] }
  | { genre: 'maison'; plan: PlanMaison; puissances: number[] }
  | { genre: 'cheminee'; angle: number; graine: number }
  | { genre: 'fumee'; angle: number; graine: number };

/** Angle auquel un sujet est peint : ses images le portent déjà. */
export const angleDe = (s: Sujet): number => ('angle' in s ? s.angle : s.genre === 'maison' ? s.plan.angle : 0);

export interface Pose {
  /** Identifiant stable dans l'état : c'est lui qui relie l'ancienne image à la nouvelle. */
  id: string;
  cle: string;
  /** Clé sans l'angle : si elle seule est égale, l'ancienne image tournée convient en attendant. */
  cleSansAngle: string;
  sujet: Sujet;
  /** Change tout seul avec l'heure : ce n'est pas un geste du joueur. */
  suitHeure?: boolean;
  x: number;
  y: number;
  angle: number;
}

/** Un demi-degré : en dessous, la différence de lumière peinte ne se voit pas. */
const PAS_ANGLE = Math.PI / 360;
const arrondirAngle = (a: number): number => {
  const n = Math.round(a / PAS_ANGLE) % 720;
  return (n < 0 ? n + 720 : n) * PAS_ANGLE;
};
const m3 = (v: number): number => Math.round(v * 1000) / 1000;

export function poseMeuble(p: PlaceMeuble): Pose {
  const { type, modele, graine, l, h, teinte } = p.meuble;
  const angle = arrondirAngle(p.angle);
  const cleSansAngle = `m|${type}|${modele}|${graine}|${l === undefined ? '' : m3(l)}|${h === undefined ? '' : m3(h)}|${teinte ?? ''}`;
  return { id: `m:${p.meuble.id}`, cle: `${cleSansAngle}|${angle.toFixed(4)}`, cleSansAngle, sujet: { genre: 'meuble', type, modele, graine, angle, l, h, teinte }, x: p.x, y: p.y, angle: p.angle };
}

/** Objets dont le dessin suit l'heure (aiguilles), repeints toutes les cinq minutes de jeu. */
const SELON_HEURE: ReadonlySet<string> = new Set(['horloge_publique']);
export const CRANS_HEURE = 12;

export function poseExterieur(e: ExterieurPose, heure = 12): Pose {
  const h = SELON_HEURE.has(e.type) ? Math.floor(heure * CRANS_HEURE) / CRANS_HEURE : undefined;
  const angle = arrondirAngle(e.angle);
  const echelle = m3(e.echelle ?? 1);
  // Le texte d'une pancarte n'entre pas dans la clé : il ne se lit que dans sa bulle, écrire ne repeint donc rien.
  const cleSansAngle = `e|${e.type}|${e.modele}|${e.graine}|${echelle}`;
  return { id: `e:${e.id}`, cle: `${cleSansAngle}|${angle.toFixed(4)}${h === undefined ? '' : `|${h.toFixed(2)}`}`, cleSansAngle, suitHeure: h !== undefined, sujet: { genre: 'exterieur', type: e.type, modele: e.modele, graine: e.graine, angle, echelle, heure: h }, x: e.x, y: e.y, angle: e.angle };
}

const posesTrace = new WeakMap<TracePose, Pose>();

/** Le tracé est ramené à son premier point : déplacer une clôture entière ne la redessine pas. */
export function poseTrace(t: TracePose): Pose {
  let p = posesTrace.get(t);
  if (!p) {
    const o = t.trace[0] ?? { x: 0, y: 0 };
    const trace = t.trace.map((q) => ({ x: m3(q.x - o.x), y: m3(q.y - o.y) }));
    const cle = `t|${t.type}|${t.modele}|${t.graine}|${t.ferme ? 1 : 0}|${trace.map((q) => `${q.x},${q.y}`).join(' ')}`;
    p = { id: `t:${t.id}`, cle, cleSansAngle: cle, sujet: { genre: 'trace', type: t.type, modele: t.modele, graine: t.graine, ferme: t.ferme, trace }, x: o.x, y: o.y, angle: 0 };
    posesTrace.set(t, p);
  }
  return p;
}

const clesPlan = new WeakMap<PlanMaison, { cle: string; sansAngle: string }>();

/** Clé du plan, sans sa position. */
export function clePlan(plan: PlanMaison): { cle: string; sansAngle: string } {
  let c = clesPlan.get(plan);
  if (!c) {
    const sansAngle = `h|${plan.toit}|${plan.graine}|${JSON.stringify([plan.pieces.map((p) => [p.id, p.sol, p.mur, p.contour.map((q) => [m3(q.x), m3(q.y)])]), plan.ouvertures.map((o) => [o.id, o.type, o.pieceId, o.cote, m3(o.position), m3(o.largeur), o.style ?? 0])])}`;
    c = { sansAngle, cle: `${sansAngle}|${arrondirAngle(plan.angle).toFixed(4)}` };
    clesPlan.set(plan, c);
  }
  return c;
}

export const suffixeLumiere = (puissances: readonly number[]): string => puissances.map((p) => p.toFixed(1)).join(',');

export function poseMaison(plan: PlanMaison, puissances: number[]): Pose {
  const { cle, sansAngle } = clePlan(plan);
  const s = suffixeLumiere(puissances);
  return {
    id: `h:${plan.id}`, cle: `${cle}|${s}`, cleSansAngle: `${sansAngle}|${s}`,
    sujet: { genre: 'maison', plan: { ...plan, x: 0, y: 0, angle: arrondirAngle(plan.angle) }, puissances },
    x: plan.x, y: plan.y, angle: plan.angle,
  };
}

/** Une cheminée fumante au-dessus de chaque âtre, un peu en avant de son dos. */
export function posesCheminee(p: PlaceMeuble, plan: PlanMaison, rang: number): [Pose, Pose] {
  const d = 0.2;
  const x = p.x - Math.sin(p.angle) * d;
  const y = p.y + Math.cos(p.angle) * d;
  const angle = arrondirAngle(plan.angle);
  const graine = plan.graine + rang;
  const pose = (genre: 'cheminee' | 'fumee'): Pose => ({ id: `${genre}:${p.meuble.id}`, cle: `${genre}|${graine}|${angle.toFixed(4)}`, cleSansAngle: `${genre}|${graine}`, sujet: { genre, angle, graine }, x, y, angle: plan.angle });
  return [pose('cheminee'), pose('fumee')];
}

export const MARGE_SOL = 1.6;

export function poseSol(t: Terrain): Pose {
  const cle = `sol|${t.largeur}|${t.hauteur}|${t.graine}`;
  return { id: 'sol', cle, cleSansAngle: cle, sujet: { genre: 'sol', largeur: t.largeur, hauteur: t.hauteur, graine: t.graine }, x: 0, y: 0, angle: 0 };
}

/** Quelle ombre au sol reçoit et projette une couche : les meubles entre eux (A), ou les murs, arbres et toits (B). */
export const groupeOmbre = (c: Couche): 'A' | 'B' => (c === 'sol' || c === 'plancher' || c === 'tapis' || c === 'meuble' ? 'A' : 'B');

/** Place, autour de l'origine, des pièces qui diffèrent entre deux plans ; null si presque tout a changé. */
export function zoneModifiee(a: PlanMaison, b: PlanMaison): Boite | null {
  if (a.angle !== b.angle || a.toit !== b.toit || a.graine !== b.graine || a.pieces.length !== b.pieces.length) return null;
  const pts: Vec[] = [];
  const dit = (p: PlanMaison, id: string): string => JSON.stringify([p.pieces.find((q) => q.id === id), p.ouvertures.filter((o) => o.pieceId === id)]);
  for (const p of b.pieces) {
    const avant = a.pieces.find((q) => q.id === p.id);
    if (!avant) return null;
    if (avant === p && a.ouvertures === b.ouvertures) continue;
    if (dit(a, p.id) !== dit(b, p.id)) pts.push(...avant.contour, ...p.contour);
  }
  if (!pts.length) return null;
  // Un mètre de plus : poteaux voisins, portes entrouvertes, marches du perron.
  const z = boite(pts.map((q) => tourner(q, b.angle)));
  return { x0: z.x0 - 1.2, y0: z.y0 - 1.2, x1: z.x1 + 1.2, y1: z.y1 + 1.2 };
}
