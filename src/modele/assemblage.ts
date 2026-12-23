import type { Cible, EtatJeu, MeublePose } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import { boitePoint, registre } from './index-spatial';
import { maisonsPres } from './monde';
import { type Numeros, boiteMaison, contoursMonde, oublierBattants, poseMonde, rattacherA } from './etat';
import { aire, boite, contient, distance, fois, moins, plus, projeter, scalaire, unitaire, versLocal } from './geometrie';
import { type Ouverture, type Piece, type PlanMaison, type SegmentMur, TOLERANCE, placerOuvertures, segmentsMur } from './plan';
import { MEUBLE_COINCE, type Projet, rangerMeubles } from './rangement';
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
export const ENTRE_OUVERTURES = 0.15;
export const LARGEURS = {
  porte: { min: 0.6, defaut: 0.95, max: 2.4 },
  fenetre: { min: 0.3, defaut: 0.8, max: 2.4 },
} as const;

/** Deux contours (même repère) partagent-ils un bout de mur ? */
export function accolees(p: readonly Vec[], q: readonly Vec[], tolerance = TOLERANCE): boolean {
  const a = boite(p);
  const b = boite(q);
  if (Math.max(a.x0 - b.x1, b.x0 - a.x1, a.y0 - b.y1, b.y0 - a.y1) > tolerance) return false;
  const piece = (id: string, contour: readonly Vec[]): Piece => ({ id, contour: [...contour], sol: '', mur: '' });
  const [a1, b1] = [piece('p', p), piece('q', q)];
  // Presque parallèles, deux murs peuvent être « communs » vus de l'un et pas de l'autre : on exige les deux.
  return [[a1, b1], [b1, a1]].every((pieces) => segmentsMur({ pieces }, tolerance).some((s) => s.type === 'cloison'));
}

/** Déjà dans la même maison : juste à la limite, un arrondi de calcul ne doit pas les séparer. */
const restentAccolees = (p: readonly Vec[], q: readonly Vec[]): boolean => [0, 1e-6, -1e-6].some((d) => accolees(p, q, TOLERANCE + d));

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
    for (const i of file) for (const j of [...reste]) if (restentAccolees(contours[i]!, contours[j]!)) { reste.delete(j); file.push(j); }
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

function regrouper(maisons: readonly PlanMaison[], touchees: ReadonlySet<string>, n: Numeros): { maisons: PlanMaison[]; scissions: number; seule: boolean } {
  const liste = maisons.flatMap((m) => groupes(m, touchees.has(m.id)));
  const paquets: Groupe[][] = [];
  const vus = new Set<Groupe>();
  let scissions = 0;
  let seule = false;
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
    if (!garde) {
      scissions++;
      seule ||= hote.indices.length === 1 || titulaire.get(hote.maison.id)!.indices.length === 1;
    }
    if (garde && paquet.length === 1 && hote.indices.length === hote.maison.pieces.length) return hote.maison;
    const id = garde ? hote.maison.id : n.id('maison');
    const corps = [hote, ...paquet.filter((g) => g !== hote)].map((g) => verser(g, hote.maison));
    return { ...hote.maison, id, graine: garde ? hote.maison.graine : n.graine(id), pieces: corps.flatMap((c) => c.pieces), ouvertures: corps.flatMap((c) => c.ouvertures) };
  });
  return { maisons: res, scissions, seule };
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

type TypeMur = SegmentMur['type'];

/** Segments de mur portés par une arête d'une pièce (une cloison peut être notée du côté de la voisine). */
const segmentsDe = (segments: readonly SegmentMur[], piece: Piece, cote: number): SegmentMur[] => {
  const a = piece.contour[cote]!;
  const b = piece.contour[(cote + 1) % piece.contour.length]!;
  const u = unitaire(moins(b, a));
  const sur = (p: Vec): boolean => Math.abs((p.x - a.x) * u.y - (p.y - a.y) * u.x) <= TOLERANCE && projeter(p, a, b).d <= TOLERANCE * 1.5;
  return segments.filter((s) => (s.piece === piece.id && s.cote === cote) || (s.autre === piece.id && sur(s.a) && sur(s.b)));
};

/** Type de mur (dehors ou cloison) de chaque ouverture de l'état. */
function typesOuvertures(maisons: readonly PlanMaison[]): Map<string, TypeMur> {
  return new Map(maisons.flatMap((m) => (m.ouvertures.length ? placerOuvertures(m).map((p): [string, TypeMur] => [p.ouverture.id, p.segment.type]) : [])));
}

const phrase = (o: Ouverture, suite: string): string => `${o.type === 'porte' ? 'Une porte' : 'Une fenêtre'} ${suite}`;

/**
 * Écarte les ouvertures qui se gênent, garde dehors celles qui donnaient dehors (et dedans les autres) quand leur mur
 * le permet, retire celles qui n'ont plus de place.
 */
function ajusterOuvertures(maison: PlanMaison, avant: ReadonlyMap<string, TypeMur>): { maison: PlanMaison; retirees: Ouverture[]; avis: string[] } {
  const avis: string[] = [];
  if (!maison.ouvertures.length) return { maison, retirees: [], avis };
  const segments = segmentsMur(maison);
  const placees = new Map(placerOuvertures(maison, segments).map((p) => [p.ouverture.id, p]));
  const occupes = new Map<SegmentMur, [number, number][]>();
  const retirees: Ouverture[] = [];
  let change = false;
  const ouvertures = maison.ouvertures.flatMap((o) => {
    const piece = maison.pieces.find((q) => q.id === o.pieceId)!;
    const surMur = segmentsDe(segments, piece, o.cote);
    // Tout au coin, le dessin peut l'attribuer au mur d'à côté : ici, elle reste sur le sien.
    const place = placees.get(o.id);
    const p = place && surMur.includes(place.segment) ? place : undefined;
    const min = Math.min(o.largeur, LARGEURS[o.type].min);
    const voulu = avant.get(o.id);
    const arete = [piece.contour[o.cote]!, piece.contour[(o.cote + 1) % piece.contour.length]!] as const;
    const vise = p?.centre ?? plus(arete[0], fois(moins(arete[1], arete[0]), o.position));
    // `p.largeur` est la largeur dessinée, déjà réduite si le mur est court : la vraie largeur reste mémorisée.
    const essais = surMur.flatMap((segment) => {
      const l = longueurSegment(segment);
      const ici = p?.segment === segment;
      if (!ici && l < 2 * MARGE_ANGLE + min) return [];
      const s = ici ? p.s : projeter(vise, segment.a, segment.b).t * l;
      const libre = ici && p.largeur < min - 1e-6 ? null : placeLibre(l, occupes.get(segment) ?? [], s, ici ? p.largeur : o.largeur, min);
      return libre ? [{ segment, libre, ici, bon: voulu === undefined || segment.type === voulu, loin: distance(pointSur(segment, libre.s), vise) }] : [];
    });
    const choix = essais.sort((a, b) => Number(b.bon) - Number(a.bon) || Number(b.ici) - Number(a.ici) || a.loin - b.loin)[0];
    if (!choix) {
      retirees.push(o);
      change = true;
      return [];
    }
    const { segment, libre } = choix;
    occupes.set(segment, [...(occupes.get(segment) ?? []), [libre.s, libre.largeur]]);
    if (!choix.bon) avis.push(phrase(o, voulu === 'exterieur' ? 'donne maintenant sur une autre pièce.' : 'intérieure donne maintenant dehors.'));
    const position = fractionSur(piece, o.cote, pointSur(segment, libre.s));
    const memeLargeur = choix.ici && p && Math.abs(libre.largeur - p.largeur) < 1e-6;
    // À 2 mm près : sur deux murs communs mais pas tout à fait parallèles, la projection n'est pas exacte.
    if (memeLargeur && Math.abs(position - o.position) * distance(...arete) < 0.002) return [o];
    if (choix.bon && choix.loin > 0.05) avis.push(phrase(o, 'a glissé le long de son mur.'));
    change = true;
    return [{ ...o, position, largeur: memeLargeur ? o.largeur : libre.largeur }];
  });
  return { maison: change ? { ...maison, ouvertures } : maison, retirees, avis };
}

/** Rattache chaque meuble à la maison qui le contient, après l'avoir rangé si un mur le gênait. */
function rattacherMeubles(avant: EtatJeu, brouillon: Brouillon, maisons: readonly PlanMaison[], poses: ReadonlyMap<string, Vec>): readonly MeublePose[] {
  let change = brouillon.meubles !== avant.meubles;
  const [avantes, apres] = [registre(avant.maisons), registre(maisons)];
  const changees = maisons.filter((m) => !avantes.refs.has(m));
  const zone = changees.length ? boite(changees.flatMap((m) => { const b = boiteMaison(m); return [{ x: b.x0, y: b.y0 }, { x: b.x1, y: b.y1 }]; })) : null;
  const meubles = brouillon.meubles.map((m) => {
    const range = poses.get(m.id);
    // Un meuble du jardin loin de tout ce qui change ne change pas.
    if (m.maisonId === null && !range && (!zone || m.x < zone.x0 - 1 || m.y < zone.y0 - 1 || m.x > zone.x1 + 1 || m.y > zone.y1 + 1)) return m;
    const ancienne = m.maisonId === null ? undefined : avantes.ids.get(m.maisonId);
    const nouvelle = m.maisonId === null ? undefined : apres.ids.get(m.maisonId);
    // Une maison déplacée ou tournée garde les mêmes pièces : ses meubles suivent sans rien changer.
    if (!range && m.maisonId !== null && nouvelle && ancienne?.pieces === nouvelle.pieces) return m;
    const pose = { ...poseMonde(brouillon, m), ...range };
    const lieu = maisonsPres(maisons, boitePoint(pose), 1).find((x) => contoursMonde(x).some((c) => contient(c, pose))) ?? null;
    if (!lieu && m.maisonId === null && !range) return m;
    if (lieu && lieu.id === m.maisonId && distance(versLocal(lieu, pose), m) < 1e-9) return m;
    change = true;
    return rattacherA(m, lieu, pose);
  });
  return change ? meubles : avant.meubles;
}

export interface Brouillon extends Projet {
  n: Numeros;
}

const SEULE = 'Cette pièce ne touche plus la maison : elle devient une maison à part.';
const PLUSIEURS = 'La maison est maintenant en plusieurs parties séparées.';

/** Termine une commande de construction. `touchees` : maisons du brouillon à réexaminer. `cible` : ce qu'il faut sélectionner ensuite. */
export function conclure(
  avant: EtatJeu,
  brouillon: Brouillon,
  touchees: ReadonlySet<string>,
  options: { cible?: (maisonDe: (pieceId: string) => string) => Cible | undefined; suppression?: boolean; avis?: string; zone?: Vec[]; bloque?: boolean } = {},
): ResultatDetaille {
  const { poses } = rangerMeubles(avant, brouillon);
  const { maisons: groupees, scissions, seule } = regrouper(brouillon.maisons, touchees, brouillon.n);
  const { refs } = registre(avant.maisons);
  const revoir = groupees.map((m) => !refs.has(m) && !avant.maisons.some((a) => a.pieces === m.pieces && a.ouvertures === m.ouvertures));
  const types = revoir.some((r, i) => r && groupees[i]!.ouvertures.length) ? typesOuvertures(avant.maisons.filter((m) => !registre(groupees).refs.has(m))) : new Map<string, TypeMur>();
  const retirees: Ouverture[] = [];
  const ouverturesChangees: string[] = [];
  const maisons = groupees.map((m, i) => {
    // Une maison intacte ou seulement déplacée n'a rien à revoir.
    if (!revoir[i]) return m;
    const r = ajusterOuvertures(m, types);
    retirees.push(...r.retirees);
    ouverturesChangees.push(...r.avis);
    return r.maison;
  });
  const etat = oublierBattants({ ...avant, maisons, meubles: rattacherMeubles(avant, brouillon, maisons, poses), compteur: brouillon.n.compteur });
  // Du plus au moins important pour le joueur : il ne lira que la première phrase.
  const avis: (string | undefined)[] = [];
  if (retirees.length === 1) avis.push(phrase(retirees[0]!, 'n’avait plus de place, elle est retirée.'));
  else if (retirees.length) avis.push(`${retirees.length} portes et fenêtres n’avaient plus de place, elles sont retirées.`);
  // Une fusion : une maison qui existait a rejoint une autre, tout entière.
  const reunies = avant.maisons.filter((m) => !registre(maisons).ids.has(m.id) && brouillon.maisons.some((x) => x.id === m.id)).length;
  if (reunies) avis.push(reunies === 1 ? 'Les deux maisons n’en font plus qu’une, sous le même toit.' : 'Ces maisons n’en font plus qu’une, sous le même toit.');
  if (scissions) avis.push(scissions === 1 && seule && !options.suppression ? SEULE : PLUSIEURS);
  avis.push(options.avis, ...ouverturesChangees);
  const dehors = etat.meubles === avant.meubles ? null : new Set(avant.meubles.filter((m) => m.maisonId === null).map((m) => m.id));
  const entres = dehors ? etat.meubles.filter((m) => m.maisonId !== null && dehors.has(m.id)).length : 0;
  const deplaces = poses.size;
  // Bloqué par un meuble : la phrase le dit déjà.
  if (deplaces && options.avis !== MEUBLE_COINCE) avis.push(deplaces === 1 ? 'Un meuble gênait le mur, il est rangé juste à côté.' : `${deplaces} meubles gênaient le mur, ils sont rangés juste à côté.`);
  if (entres) avis.push(entres === 1 ? 'Un meuble du jardin est maintenant dans la maison.' : `${entres} meubles du jardin sont maintenant dans la maison.`);
  const [texte, ...autres] = [...new Set(avis.filter((a): a is string => !!a))];
  const cible = options.cible?.((pieceId) => maisons.find((m) => m.pieces.some((p) => p.id === pieceId))?.id ?? '');
  return {
    ok: true,
    etat,
    ...(cible && { cible }),
    ...(texte && { avis: texte }),
    ...(autres.length && { autresAvis: autres }),
    ...(options.zone && { zone: options.zone }),
    ...(options.bloque && { bloque: true }),
    ...(retirees.length && { ouverturesRetirees: retirees.map((o) => o.id) }),
  };
}

/** Remet tout l'état en ordre (après une lecture de sauvegarde). Un état déjà en ordre ressort identique. */
export function normaliser(etat: EtatJeu, n: Numeros): EtatJeu {
  const propre = etat.maisons.map((m) => ajusterOuvertures(m, new Map()).maison);
  const base = { ...etat, maisons: propre };
  const r = conclure(base, { maisons: propre, meubles: etat.meubles, n }, new Set(propre.map((m) => m.id)), {});
  return r.ok ? r.etat : etat;
}
