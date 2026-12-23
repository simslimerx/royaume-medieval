import type { Cible, EtatJeu, MeublePose } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import { type EtatModele, type Numeros, contoursMonde, poseMonde, rattacherA, tailleMeuble } from './etat';
import { aire, boite, contient, distance, moins, plus, scalaire, versLocal } from './geometrie';
import { type Ouverture, type Piece, type PlanMaison, type SegmentMur, TOLERANCE, placerOuvertures, segmentsMur } from './plan';
import { calerDansPiece, tientDans } from './regles';
import type { ResultatDetaille } from './resultat';

/**
 * Remise en ordre après chaque commande de construction :
 *  1. regrouper les pièces : celles qui partagent un bout de mur forment UNE maison ;
 *  2. garder ou retirer les ouvertures selon la place sur leur mur ;
 *  3. rattacher les meubles à la maison qui les contient.
 */

/** Distance entre une ouverture et un angle (la même que le dessin). */
export const MARGE_ANGLE = 0.32;
/** Écart minimal entre deux ouvertures d'un même mur. */
const ENTRE_OUVERTURES = 0.15;
export const LARGEURS = {
  porte: { min: 0.6, defaut: 0.95, max: 2.4 },
  fenetre: { min: 0.3, defaut: 0.8, max: 2.4 },
} as const;

/** Deux contours (même repère) partagent-ils un bout de mur ? */
export function accolees(p: readonly Vec[], q: readonly Vec[]): boolean {
  const a = boite(p);
  const b = boite(q);
  if (Math.max(a.x0 - b.x1, b.x0 - a.x1, a.y0 - b.y1, b.y0 - a.y1) > TOLERANCE) return false;
  const piece = (id: string, contour: readonly Vec[]): Piece => ({ id, contour: [...contour], sol: '', mur: '' });
  return segmentsMur({ pieces: [piece('p', p), piece('q', q)] }).some((s) => s.type === 'cloison');
}

interface Groupe {
  maison: PlanMaison;
  indices: number[];
  contours: Vec[][];
  surface: number;
  touche: boolean;
}

function groupes(maison: PlanMaison, touche: boolean): Groupe[] {
  const contours = contoursMonde(maison);
  const faire = (indices: number[]): Groupe => {
    const c = indices.map((i) => contours[i]!);
    return { maison, indices, contours: c, surface: c.reduce((s, p) => s + Math.abs(aire(p)), 0), touche };
  };
  if (!touche) return [faire(contours.map((_, i) => i))];
  const reste = new Set(contours.keys());
  const res: Groupe[] = [];
  while (reste.size) {
    const file = [reste.values().next().value!];
    reste.delete(file[0]!);
    for (const i of file) for (const j of [...reste]) if (accolees(contours[i]!, contours[j]!)) { reste.delete(j); file.push(j); }
    res.push(faire(file.sort((x, y) => x - y)));
  }
  return res;
}

/** Pièces et ouvertures d'un groupe, exprimées dans le repère de `hote`. */
function verser(g: Groupe, hote: PlanMaison): { pieces: Piece[]; ouvertures: Ouverture[] } {
  const ids = new Set(g.indices.map((i) => g.maison.pieces[i]!.id));
  const memeRepere = g.maison.x === hote.x && g.maison.y === hote.y && g.maison.angle === hote.angle;
  return {
    pieces: g.indices.map((i, k) => (memeRepere ? g.maison.pieces[i]! : { ...g.maison.pieces[i]!, contour: g.contours[k]!.map((p) => versLocal(hote, p)) })),
    ouvertures: g.maison.ouvertures.filter((o) => ids.has(o.pieceId)),
  };
}

function regrouper(maisons: readonly PlanMaison[], touchees: ReadonlySet<string>, n: Numeros): { maisons: PlanMaison[]; scissions: number } {
  const liste = maisons.flatMap((m) => groupes(m, touchees.has(m.id)));
  const paquets: Groupe[][] = [];
  const vus = new Set<Groupe>();
  let scissions = 0;
  for (const g of liste) {
    if (vus.has(g)) continue;
    vus.add(g);
    const paquet = [g];
    for (const p of paquet) {
      for (const q of liste) {
        if (vus.has(q) || p.maison === q.maison || (!p.touche && !q.touche)) continue;
        if (p.contours.some((a) => q.contours.some((b) => accolees(a, b)))) { vus.add(q); paquet.push(q); }
      }
    }
    paquets.push(paquet);
  }
  // Le groupe hôte garde son repère, son toit et son identifiant : une maison déjà là d'abord, puis la plus grande.
  const plans = paquets.map((paquet) => ({ paquet, hote: [...paquet].sort((a, b) => Number(a.touche) - Number(b.touche) || b.surface - a.surface)[0]! }));
  const titulaire = new Map<string, Groupe>();
  for (const { hote } of plans) {
    const t = titulaire.get(hote.maison.id);
    if (!t || hote.surface > t.surface + 1e-9) titulaire.set(hote.maison.id, hote);
  }
  const res = plans.map(({ paquet, hote }): PlanMaison => {
    const garde = titulaire.get(hote.maison.id) === hote;
    if (!garde) scissions++;
    if (garde && paquet.length === 1 && hote.indices.length === hote.maison.pieces.length) return hote.maison;
    const id = garde ? hote.maison.id : n.id('maison');
    const corps = [hote, ...paquet.filter((g) => g !== hote)].map((g) => verser(g, hote.maison));
    return { ...hote.maison, id, graine: garde ? hote.maison.graine : n.graine(id), pieces: corps.flatMap((c) => c.pieces), ouvertures: corps.flatMap((c) => c.ouvertures) };
  });
  return { maisons: res, scissions };
}

/** Cherche sur un mur de longueur `l` la place la plus proche de `s` pour une ouverture ; `occupes` : [centre, largeur]. */
export function placeLibre(l: number, occupes: readonly (readonly [number, number])[], s: number, largeur: number, min: number): { s: number; largeur: number } | null {
  let libres: [number, number][] = [[MARGE_ANGLE, l - MARGE_ANGLE]];
  for (const [c, w] of occupes) {
    const [a, b] = [c - w / 2 - ENTRE_OUVERTURES, c + w / 2 + ENTRE_OUVERTURES];
    libres = libres.flatMap(([x, y]): [number, number][] => (b <= x || a >= y ? [[x, y]] : [[x, a], [b, y]]));
  }
  let mieux: { s: number; largeur: number } | null = null;
  for (const [x, y] of libres) {
    if (y - x < Math.min(min, largeur) - 1e-6) continue;
    const w = Math.min(largeur, y - x);
    const c = Math.max(x + w / 2, Math.min(y - w / 2, s));
    if (!mieux || Math.abs(c - s) < Math.abs(mieux.s - s) - 1e-9) mieux = { s: c, largeur: w };
  }
  return mieux;
}

/** Position 0..1 d'un point (repère de la maison) le long de l'arête `cote` d'une pièce. */
export function fractionSur(piece: Piece, cote: number, p: Vec): number {
  const a = piece.contour[cote]!;
  const ab = moins(piece.contour[(cote + 1) % piece.contour.length]!, a);
  return Math.max(0, Math.min(1, scalaire(moins(p, a), ab) / scalaire(ab, ab)));
}

export const longueurSegment = (s: SegmentMur): number => distance(s.a, s.b);
export const pointSur = (s: SegmentMur, d: number): Vec => {
  const l = longueurSegment(s);
  return plus(s.a, { x: ((s.b.x - s.a.x) * d) / l, y: ((s.b.y - s.a.y) * d) / l });
};

/** Écarte les ouvertures qui se gênent, retire celles qui n'ont plus de place. */
function ajusterOuvertures(maison: PlanMaison): { maison: PlanMaison; retirees: Ouverture[] } {
  if (!maison.ouvertures.length) return { maison, retirees: [] };
  const segments = segmentsMur(maison);
  const placees = new Map(placerOuvertures(maison, segments).map((p) => [p.ouverture.id, p]));
  const occupes = new Map<SegmentMur, [number, number][]>();
  const retirees: Ouverture[] = [];
  let change = false;
  const ouvertures = maison.ouvertures.flatMap((o) => {
    const p = placees.get(o.id);
    const pris = p ? (occupes.get(p.segment) ?? []) : [];
    // `p.largeur` est la largeur dessinée, déjà réduite si le mur est court : la vraie largeur reste mémorisée.
    const min = Math.min(o.largeur, LARGEURS[o.type].min);
    const libre = p && p.largeur >= min - 1e-6 ? placeLibre(longueurSegment(p.segment), pris, p.s, p.largeur, min) : null;
    if (!p || !libre) {
      retirees.push(o);
      change = true;
      return [];
    }
    occupes.set(p.segment, [...pris, [libre.s, libre.largeur]]);
    if (Math.abs(libre.s - p.s) < 1e-6 && Math.abs(libre.largeur - p.largeur) < 1e-6) return [o];
    change = true;
    const piece = maison.pieces.find((q) => q.id === o.pieceId)!;
    return [{ ...o, position: fractionSur(piece, o.cote, pointSur(p.segment, libre.s)), largeur: libre.largeur }];
  });
  return { maison: change ? { ...maison, ouvertures } : maison, retirees };
}

/** Rattache chaque meuble à la maison qui le contient, et le pousse si un mur vient de lui passer dessus. */
function rattacherMeubles(avant: EtatJeu, brouillon: Brouillon, maisons: readonly PlanMaison[]): readonly MeublePose[] {
  let change = brouillon.meubles !== avant.meubles;
  const meubles = brouillon.meubles.map((m) => {
    const ancienne = avant.maisons.find((h) => h.id === m.maisonId);
    const nouvelle = maisons.find((h) => h.id === m.maisonId);
    // Une maison déplacée ou tournée garde les mêmes pièces : ses meubles suivent sans rien changer.
    if (m.maisonId !== null && nouvelle && ancienne?.pieces === nouvelle.pieces) return m;
    const pose = poseMonde(brouillon, m);
    const { l, h } = tailleMeuble(m);
    const dedans = (p: Vec, idPrefere?: string): { maison: PlanMaison; contour: Vec[]; id: string } | null => {
      let trouve: { maison: PlanMaison; contour: Vec[]; id: string } | null = null;
      for (const maison of maisons) {
        for (const [i, contour] of contoursMonde(maison).entries()) {
          const id = maison.pieces[i]!.id;
          if (idPrefere ? id === idPrefere : contient(contour, p) && !trouve) trouve = { maison, contour, id };
        }
      }
      return trouve;
    };
    let lieu = dedans(pose);
    if (!lieu || !tientDans(lieu.contour, pose, pose.angle, l, h)) {
      const original = avant.meubles.find((x) => x.id === m.id);
      const origine = original && ancienne?.pieces.find((p) => contient(p.contour, original, 1e-6));
      for (const candidat of [origine ? dedans(pose, origine.id) : null, lieu]) {
        const c = candidat && calerDansPiece(candidat.contour, pose, pose.angle, l, h);
        if (!c) continue;
        Object.assign(pose, c);
        lieu = candidat;
        break;
      }
    }
    if (!lieu && m.maisonId === null) return m;
    if (lieu && lieu.maison.id === m.maisonId) {
      const local = versLocal(lieu.maison, pose);
      if (distance(local, m) < 1e-9) return m;
    }
    change = true;
    return rattacherA(m, lieu?.maison ?? null, pose);
  });
  return change ? meubles : avant.meubles;
}

export interface Brouillon {
  maisons: readonly PlanMaison[];
  meubles: readonly MeublePose[];
  n: Numeros;
}

/** Termine une commande de construction. `touchees` : maisons du brouillon à réexaminer. `cible` : ce qu'il faut sélectionner ensuite. */
export function conclure(
  avant: EtatJeu,
  brouillon: Brouillon,
  touchees: ReadonlySet<string>,
  options: { cible?: (maisonDe: (pieceId: string) => string) => Cible | undefined; annoncerScission?: boolean; avis?: string; zone?: Vec[]; bloque?: boolean } = {},
): ResultatDetaille {
  const { maisons: groupees, scissions } = regrouper(brouillon.maisons, touchees, brouillon.n);
  const retirees: Ouverture[] = [];
  const maisons = groupees.map((m) => {
    // Une maison intacte ou seulement déplacée n'a rien à revoir.
    if (avant.maisons.some((a) => a.pieces === m.pieces && a.ouvertures === m.ouvertures)) return m;
    const r = ajusterOuvertures(m);
    retirees.push(...r.retirees);
    return r.maison;
  });
  const etat: EtatModele = { ...avant, maisons, meubles: rattacherMeubles(avant, brouillon, maisons), compteur: brouillon.n.compteur };
  const avis = [options.avis];
  if (retirees.length === 1) avis.push(retirees[0]!.type === 'porte' ? 'Une porte n’avait plus de place, elle est retirée.' : 'Une fenêtre n’avait plus de place, elle est retirée.');
  else if (retirees.length) avis.push(`${retirees.length} ouvertures n’avaient plus de place, elles sont retirées.`);
  if (scissions && options.annoncerScission !== false) avis.push('La maison est maintenant en plusieurs parties séparées.');
  const texte = avis.filter(Boolean).join(' ');
  const cible = options.cible?.((pieceId) => maisons.find((m) => m.pieces.some((p) => p.id === pieceId))?.id ?? '');
  return {
    ok: true,
    etat,
    ...(cible && { cible }),
    ...(texte && { avis: texte }),
    ...(options.zone && { zone: options.zone }),
    ...(options.bloque && { bloque: true }),
    ...(retirees.length && { ouverturesRetirees: retirees.map((o) => o.id) }),
  };
}

/** Remet tout l'état en ordre (après une lecture de sauvegarde). Un état déjà en ordre ressort identique. */
export function normaliser(etat: EtatJeu, n: Numeros): EtatJeu {
  const propre = etat.maisons.map((m) => ajusterOuvertures(m).maison);
  const base = { ...etat, maisons: propre };
  const r = conclure(base, { maisons: propre, meubles: etat.meubles, n }, new Set(propre.map((m) => m.id)), {});
  return r.ok ? r.etat : etat;
}
