import { MURS, SOLS } from '../donnees/materiaux';
import type { Cible, EtatJeu, MeublePose } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import { type Brouillon, conclure } from './assemblage';
import { contoursMonde, maisonDe, numeros } from './etat';
import { aire, boite, contient, cote, croiser, croix, distance, distancePolygone, estPoint, fois, moins, penetration, plus, projeter, scalaire, versLocal, versMonde } from './geometrie';
import { type Ouverture, type Piece, type PlanMaison, TOLERANCE, placerOuvertures } from './plan';
import { boitePoint, maisonsAutour, objetsAutour, tracesAutour } from './index-spatial';
import { chezSoi, estAMoi } from './monde';
import { type Projet, rangerMeubles, verifierProjet } from './rangement';
import { ARETE_MIN, RAISONS, borner, eloignes, rayonGenant, seCroise, verifierPieces } from './regles';
import { type Faute, IMMOBILE, INTROUVABLE, POSITION_ILLISIBLE, type ResultatDetaille, echec, glisser, limiter, refuser, surPlace } from './resultat';

/** Commandes sur les pièces : créer, étirer, couper, déplacer, changer de matériau, supprimer, dupliquer. */

/** Pendant une recherche de limite, on s'arrête AU mur voisin, pas dans la tolérance. */
export const STRICT = 1e-4;

export interface OptionsGeste {
  /** Vrai (par défaut) : le geste s'arrête à la limite. Faux : il est refusé dès qu'il la dépasse. */
  bloquer?: boolean;
}
export interface OptionsEtirement extends OptionsGeste {
  /** Vrai (par défaut) : les pièces qui partagent ce coin ou ce mur suivent. */
  lie?: boolean;
}

export const cibleMaisonDe = (pieceId: string) => (maisonDe: (p: string) => string): Cible => ({ genre: 'maison', maisonId: maisonDe(pieceId) });
export const ciblePiece = (pieceId: string) => (maisonDe: (p: string) => string): Cible => ({ genre: 'piece', maisonId: maisonDe(pieceId), pieceId });

export const remplacerMaison = (etat: EtatJeu, maison: PlanMaison): PlanMaison[] => etat.maisons.map((m) => (m.id === maison.id ? maison : m));

function chercher(etat: EtatJeu, maisonId: string, pieceId: string): { maison: PlanMaison; piece: Piece } | null {
  const maison = maisonDe(etat, maisonId);
  const piece = maison?.pieces.find((p) => p.id === pieceId);
  return maison && piece ? { maison, piece } : null;
}

/** Distance (m) à laquelle une nouvelle pièce prend l'orientation d'une maison voisine. */
export const RAYON_REPERE = 1.5;

/** Angle (monde) sur lequel aligner une pièce qu'on commence à tracer en `depart` : celui de la maison toute proche, sinon 0. */
export function angleDeTrace(etat: EtatJeu, depart: Vec, rayon = RAYON_REPERE): number {
  let mieux = rayon;
  let angle = 0;
  for (const m of maisonsAutour(etat, boitePoint(depart), rayon + 1)) {
    const d = Math.min(...contoursMonde(m).map((c) => distancePolygone(c, depart)));
    if (d < mieux) [mieux, angle] = [d, m.angle];
  }
  return angle;
}

/** Rectangle (monde) tracé de `a` à `b` dans un repère tourné de `angle`. */
export function rectangleTrace(a: Vec, b: Vec, angle = 0): Vec[] {
  const r = { x: a.x, y: a.y, angle };
  const c = versLocal(r, b);
  const [x0, x1] = c.x < 0 ? [c.x, 0] : [0, c.x];
  const [y0, y1] = c.y < 0 ? [c.y, 0] : [0, c.y];
  return [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }].map((p) => versMonde(r, p));
}

/** Dépassement chez une voisine (m) que l'on rattrape en ramenant le mur contre elle, au lieu de refuser. */
const MORSURE = 0.6;
/** Jour (m) comblé entre deux murs face à face : plus étroit, les deux murs se recouvriraient à l'écran. */
export const JOUR_MIN = 0.2;

/**
 * Ajuste un rectangle qu'on trace contre ses voisines : un côté qui mord un peu recule jusqu'à leur mur,
 * un côté qui laisse un jour étroit avance (si `combler`). Un voisin de biais repousse tout le rectangle.
 */
function epouser(etat: EtatJeu, trace: Vec[], angle: number, combler: boolean): Vec[] {
  const repere = { ...trace[0]!, angle };
  const c = versLocal(repere, trace[2]!);
  /** Côtés : gauche, haut, droite, bas. */
  const r: [number, number, number, number] = [0, 0, c.x, c.y];
  const coins = (q: readonly number[]): Vec[] => [{ x: q[0]!, y: q[1]! }, { x: q[2]!, y: q[1]! }, { x: q[2]!, y: q[3]! }, { x: q[0]!, y: q[3]! }];
  let decalage: Vec = { x: 0, y: 0 };
  for (const voisine of maisonsAutour(etat, boite(trace), 1).flatMap((m) => contoursMonde(m).map((k) => k.map((p) => versLocal(repere, p))))) {
    // Murs de la voisine parallèles à un côté du rectangle et tournés vers lui : [côté du rectangle, position].
    const faces = voisine.flatMap((_, i): { k: number; pos: number; commun: number }[] => {
      const e = cote(voisine, i);
      const k = e.n.x > 0.99999 ? 0 : e.n.y > 0.99999 ? 1 : e.n.x < -0.99999 ? 2 : e.n.y < -0.99999 ? 3 : -1;
      if (k < 0) return [];
      const [x, y] = k % 2 ? [e.a.x, e.b.x] : [e.a.y, e.b.y];
      const autre = k % 2 ? 0 : 1;
      return [{ k, pos: k % 2 ? e.a.y : e.a.x, commun: Math.min(r[autre + 2]!, Math.max(x, y)) - Math.max(r[autre]!, Math.min(x, y)) }];
    });
    /** Avancée du côté `k` au-delà du mur : positive s'il mord. */
    const mord = (f: { k: number; pos: number }): number => (f.k < 2 ? f.pos - r[f.k]! : r[f.k]! - f.pos);
    const { profondeur, sortie } = penetration(voisine, coins(r));
    if (profondeur > 1e-6) {
      const f = faces.filter((x) => mord(x) > 0 && mord(x) <= MORSURE).sort((x, y) => mord(x) - mord(y))[0];
      if (f) r[f.k] = f.pos;
      else if (profondeur > TOLERANCE && profondeur <= MORSURE) decalage = plus(decalage, fois(sortie, 1 + 1e-6));
    } else if (combler) {
      for (const f of faces) if (f.commun > TOLERANCE && mord(f) < 0 && mord(f) > -JOUR_MIN) r[f.k] = f.pos;
    }
  }
  return coins(r).map((p) => versMonde(repere, plus(p, decalage)));
}

/**
 * Crée une pièce rectangulaire en glissant du point `a` au point `b` (monde). Accolée à une maison, elle la rejoint.
 * `aimant: false` : un jour étroit entre deux murs n'est pas comblé.
 */
export function creerPiece(etat: EtatJeu, a: Vec, b: Vec, options: { sol?: string; mur?: string; toit?: string; angle?: number; aimant?: boolean } = {}): ResultatDetaille {
  if (!estPoint(a) || !estPoint(b)) return echec(POSITION_ILLISIBLE);
  const { sol = 'terre_battue', mur = 'bois', toit = 'chaume' } = options;
  const inconnu = materiauInconnu({ sol, mur });
  if (inconnu) return echec(inconnu);
  const angle = options.angle ?? angleDeTrace(etat, a);
  const depart = borner(etat.terrain, a);
  // Sur la carte, le rectangle s'arrête à la limite de son terrain, comme au bord de l'Atelier.
  let fin = borner(etat.terrain, b);
  if (estAMoi(etat, depart.x, depart.y) && !chezSoi(etat, rectangleTrace(depart, fin, angle))) {
    fin = plus(depart, glisser(moins(fin, depart), (v) => chezSoi(etat, rectangleTrace(depart, plus(depart, v), angle)), angle));
  }
  const contour = epouser(etat, rectangleTrace(depart, fin, angle), angle, options.aimant !== false);
  const n = numeros(etat);
  const id = n.id('maison');
  const pieceId = n.id('piece');
  const origine = { ...contour[0]!, angle };
  const maison: PlanMaison = {
    id, ...origine, toit, graine: n.graine(id), ouvertures: [],
    pieces: [{ id: pieceId, sol, mur, contour: contour.map((p) => versLocal(origine, p)) }],
  };
  const maisons = [...etat.maisons, maison];
  const faute = verifierProjet(etat, { maisons, meubles: etat.meubles }, new Set([pieceId]));
  if (faute) return refuser(faute);
  return conclure(etat, { maisons, meubles: etat.meubles, n }, new Set([id]), { cible: ciblePiece(pieceId) });
}

export function materiauInconnu(o: { sol?: string; mur?: string }): string | null {
  if (o.sol !== undefined && !Object.hasOwn(SOLS, o.sol)) return 'Ce sol n’existe pas.';
  if (o.mur !== undefined && !Object.hasOwn(MURS, o.mur)) return 'Ce mur n’existe pas.';
  return null;
}

// ───────────────────────────── Étirer ─────────────────────────────

/** Remplace des contours dans une maison ; null si une pièce s'est retournée comme un gant. */
function avecContours(maison: PlanMaison, contours: ReadonlyMap<string, Vec[]>, placees: ReadonlyMap<string, Vec>): PlanMaison | null {
  for (const p of maison.pieces) {
    const c = contours.get(p.id);
    if (c && Math.sign(aire(c)) !== Math.sign(aire(p.contour))) return null;
  }
  const ouvertures = maison.ouvertures.map((o): Ouverture => {
    const contour = contours.get(o.pieceId);
    if (!contour) return o;
    // Une porte reste au même endroit du monde quand son mur s'allonge ou raccourcit : on recalcule sa place le long de lui.
    const avant = maison.pieces.find((p) => p.id === o.pieceId)!.contour;
    const [a, b] = [avant[o.cote]!, avant[(o.cote + 1) % avant.length]!];
    const [c, d] = [contour[o.cote]!, contour[(o.cote + 1) % contour.length]!];
    if (distance(a, c) < IMMOBILE && distance(b, d) < IMMOBILE) return o;
    const { t } = projeter(placees.get(o.id) ?? plus(a, fois(moins(b, a), o.position)), c, d);
    return Math.abs(t - o.position) < IMMOBILE ? o : { ...o, position: t };
  });
  const pieces = maison.pieces.map((p) => (contours.has(p.id) ? { ...p, contour: contours.get(p.id)! } : p));
  return { ...maison, pieces, ouvertures: ouvertures.some((o, i) => o !== maison.ouvertures[i]) ? ouvertures : maison.ouvertures };
}

/** Essaie un étirement ; s'il dépasse une limite, cherche la position permise la plus proche. */
function etirer(
  etat: EtatJeu, maison: PlanMaison, touchees: ReadonlySet<string>, voulu: Vec, options: OptionsEtirement,
  faire: (d: Vec) => ReadonlyMap<string, Vec[]>, cible: Cible, angle = maison.angle,
): ResultatDetaille {
  if (Math.hypot(voulu.x, voulu.y) < IMMOBILE) return surPlace(etat, cible);
  const placees = new Map(maison.ouvertures.length ? placerOuvertures(maison).map((o) => [o.ouverture.id, o.centre]) : []);
  const essayer = (d: Vec, tolerance?: number): { maison: PlanMaison } | Faute => {
    const m = avecContours(maison, faire(d), placees);
    // Un mur poussé trop loin écrase la pièce (ou n'a plus de longueur) ; un coin tiré trop loin la creuse.
    const ecrasee = cible.genre === 'mur' ? (d.x > 0 ? RAISONS.arete : RAISONS.petite) : null;
    if (!m) {
      const i = maison.pieces.findIndex((p) => touchees.has(p.id));
      return { raison: ecrasee ?? (maison.pieces[i]!.contour.length > 3 ? RAISONS.convexe : RAISONS.petite), zone: contoursMonde(maison)[i] };
    }
    const f = verifierProjet(etat, { maisons: remplacerMaison(etat, m), meubles: etat.meubles }, touchees, tolerance);
    if (f?.raison === RAISONS.convexe && ecrasee && f.zone && seCroise(f.zone)) return { ...f, raison: ecrasee };
    return f ?? { maison: m };
  };
  let r = essayer(voulu);
  let faute: Faute | null = null;
  if ('raison' in r) {
    faute = r;
    if (options.bloquer === false) return refuser(faute);
    const strict = 'maison' in essayer({ x: 0, y: 0 }, STRICT) ? STRICT : undefined;
    const d = glisser(voulu, (v) => 'maison' in essayer(v, strict), angle);
    if (Math.hypot(d.x, d.y) < 1e-3) return surPlace(etat, cible, faute);
    r = essayer(d);
    if ('raison' in r) return surPlace(etat, cible, faute);
  }
  const n = numeros(etat);
  return conclure(etat, { maisons: remplacerMaison(etat, r.maison), meubles: etat.meubles, n }, new Set([maison.id]), {
    cible: (de) => ('pieceId' in cible ? { ...cible, maisonId: de(cible.pieceId) } : cible),
    ...(faute && { avis: faute.raison, zone: faute.zone, bloque: true }),
  });
}

/** Déplace un coin jusqu'à `point` (monde). Les coins confondus des pièces voisines suivent, sauf si `lie` est faux. */
export function deplacerSommet(etat: EtatJeu, maisonId: string, pieceId: string, index: number, point: Vec, options: OptionsEtirement = {}): ResultatDetaille {
  const t = chercher(etat, maisonId, pieceId);
  const depart = t?.piece.contour[index];
  if (!t || !depart) return echec(INTROUVABLE.piece);
  if (!estPoint(point)) return echec(POSITION_ILLISIBLE);
  const { maison } = t;
  const suit = (p: Piece, v: Vec, i: number): boolean => (p.id === pieceId ? i === index : options.lie !== false && distance(v, depart) <= TOLERANCE);
  const touchees = new Set(maison.pieces.filter((p) => p.contour.some((v, i) => suit(p, v, i))).map((p) => p.id));
  const voulu = moins(point, versMonde(maison, depart));
  const faire = (d: Vec): Map<string, Vec[]> => {
    const but = versLocal(maison, plus(versMonde(maison, depart), d));
    return new Map(maison.pieces.filter((p) => touchees.has(p.id)).map((p) => [p.id, p.contour.map((v, i) => (suit(p, v, i) ? but : v))]));
  };
  return etirer(etat, maison, touchees, voulu, options, faire, { genre: 'sommet', maisonId, pieceId, index });
}

/** Arêtes de la maison qui sont dos à dos avec celle-ci, de proche en proche : tout le mur bouge d'un bloc. */
export function memeMur(maison: PlanMaison, pieceId: string, index: number): Map<string, Set<number>> {
  const res = new Map([[pieceId, new Set([index])]]);
  const file: [Piece, number][] = [[maison.pieces.find((p) => p.id === pieceId)!, index]];
  for (const [p, i] of file) {
    const e = cote(p.contour, i);
    for (const q of maison.pieces) {
      if (q === p) continue;
      q.contour.forEach((_, k) => {
        if (res.get(q.id)?.has(k)) return;
        const f = cote(q.contour, k);
        const ecart = (v: Vec): number => Math.abs(scalaire(moins(v, e.a), e.n));
        const long = (v: Vec): number => scalaire(moins(v, e.a), e.u);
        const commun = Math.min(e.l, Math.max(long(f.a), long(f.b))) - Math.max(0, Math.min(long(f.a), long(f.b)));
        if (scalaire(e.n, f.n) > -0.9 || ecart(f.a) > TOLERANCE || ecart(f.b) > TOLERANCE || commun <= TOLERANCE) return;
        res.set(q.id, (res.get(q.id) ?? new Set()).add(k));
        file.push([q, k]);
      });
    }
  }
  return res;
}

/** Pousse des arêtes de `d` (repère de la maison) ; leurs bouts glissent le long des murs voisins, dont l'angle ne change pas. */
function pousserAretes(contour: readonly Vec[], aretes: ReadonlySet<number>, d: Vec): Vec[] {
  const n = contour.length;
  return contour.map((v, i) => {
    const avant = (i - 1 + n) % n;
    const [a, b] = [aretes.has(avant), aretes.has(i)];
    if (!a && !b) return v;
    const but = plus(v, d);
    if (a && b) return but;
    const mobile = cote(contour, a ? avant : i);
    const fixe = cote(contour, a ? i : avant);
    return croiser(but, mobile.u, v, fixe.u, 0.25) ?? but;
  });
}

/** Déplace un mur parallèlement à lui-même, de `distanceM` mètres vers l'extérieur de la pièce (négatif : vers l'intérieur). */
export function deplacerArete(etat: EtatJeu, maisonId: string, pieceId: string, index: number, distanceM: number, options: OptionsEtirement = {}): ResultatDetaille {
  const t = chercher(etat, maisonId, pieceId);
  if (!t || !t.piece.contour[index]) return echec(INTROUVABLE.piece);
  if (!Number.isFinite(distanceM)) return echec(POSITION_ILLISIBLE);
  const { maison, piece } = t;
  const aretes = options.lie === false ? new Map([[pieceId, new Set([index])]]) : memeMur(maison, pieceId, index);
  const { n } = cote(piece.contour, index);
  // On raisonne le long de la normale : x = distance, y inutilisé.
  const faire = (d: Vec): Map<string, Vec[]> =>
    new Map([...aretes].map(([id, k]) => [id, pousserAretes(maison.pieces.find((p) => p.id === id)!.contour, k, fois(n, d.x))]));
  return etirer(etat, maison, new Set(aretes.keys()), { x: distanceM, y: 0 }, options, faire, { genre: 'mur', maisonId, pieceId, cote: index }, 0);
}

/** Distance signée (m) entre un mur et un point du monde, vers l'extérieur de la pièce : de quoi alimenter `deplacerArete`. */
export function distanceAuMur(etat: EtatJeu, maisonId: string, pieceId: string, index: number, point: Vec): number {
  const maison = maisonDe(etat, maisonId);
  const i = maison?.pieces.findIndex((p) => p.id === pieceId) ?? -1;
  if (!maison || i < 0) return 0;
  const c = cote(contoursMonde(maison)[i]!, index);
  return scalaire(moins(point, c.a), c.n);
}

// ───────────────────────────── Ajouter et retirer des coins ─────────────────────────────

/** Remplace le contour d'une pièce et reporte ses ouvertures : `versCotes(cote)` donne les nouvelles arêtes candidates. */
function refaireContour(etat: EtatJeu, maison: PlanMaison, piece: Piece, contour: Vec[], versCotes: (cote: number) => number[], cible: Cible, bloque?: Faute): ResultatDetaille {
  const ouvertures = maison.ouvertures.map((o): Ouverture => {
    if (o.pieceId !== piece.id) return o;
    const a = piece.contour[o.cote]!;
    const b = piece.contour[(o.cote + 1) % piece.contour.length]!;
    const p = plus(a, fois(moins(b, a), o.position));
    const choix = versCotes(o.cote).map((k) => ({ k, ...projeter(p, contour[k]!, contour[(k + 1) % contour.length]!) }));
    const { k, t } = choix.sort((x, y) => x.d - y.d)[0]!;
    return { ...o, cote: k, position: t };
  });
  const nouvelle: PlanMaison = { ...maison, ouvertures, pieces: maison.pieces.map((p) => (p === piece ? { ...p, contour } : p)) };
  const maisons = remplacerMaison(etat, nouvelle);
  const faute = verifierProjet(etat, { maisons, meubles: etat.meubles }, new Set([piece.id]));
  if (faute) return refuser(faute);
  return conclure(etat, { maisons, meubles: etat.meubles, n: numeros(etat) }, new Set([maison.id]), {
    cible: (de) => ({ ...cible, maisonId: de(piece.id) }) as Cible,
    ...(bloque && { avis: bloque.raison, zone: bloque.zone, bloque: true }),
  });
}

/** Coupe un coin : le sommet est remplacé par deux sommets, à `recul` mètres de lui sur chaque mur (moins si le mur est court). */
export function couperCoin(etat: EtatJeu, maisonId: string, pieceId: string, index: number, recul = 1): ResultatDetaille {
  const t = chercher(etat, maisonId, pieceId);
  const v = t?.piece.contour[index];
  if (!t || !v) return echec(INTROUVABLE.piece);
  if (!Number.isFinite(recul)) return echec(POSITION_ILLISIBLE);
  const { maison, piece } = t;
  const n = piece.contour.length;
  const avant = moins(piece.contour[(index - 1 + n) % n]!, v);
  const apres = moins(piece.contour[(index + 1) % n]!, v);
  const [la, lb] = [Math.hypot(avant.x, avant.y), Math.hypot(apres.x, apres.y)];
  const trop: Faute = { raison: 'Les murs sont trop courts pour couper davantage ce coin.', zone: [versMonde(maison, v)] };
  if (Math.abs(croix(avant, apres)) / (la * lb) < 0.05) return echec('Ce point est au milieu d’un mur droit : il n’y a pas de coin à couper.', [versMonde(maison, v)]);
  const contourAvec = (d: number): Vec[] => piece.contour.flatMap((p, i) => (i === index ? [plus(v, fois(avant, d / la)), plus(v, fois(apres, d / lb))] : [p]));
  const max = Math.min(la, lb) - ARETE_MIN;
  // Un pan coupé a lui aussi une longueur minimale : on ne coupe jamais moins que cela.
  const demiAngle = Math.acos(Math.max(-1, Math.min(1, scalaire(avant, apres) / (la * lb)))) / 2;
  const voulu = Math.min(Math.max(recul, (ARETE_MIN + 1e-6) / (2 * Math.sin(demiAngle))), max);
  if (voulu <= 0) return refuser(trop);
  const valable = (d: number): boolean => !verifierProjet(etat, { maisons: remplacerMaison(etat, { ...maison, pieces: maison.pieces.map((p) => (p === piece ? { ...p, contour: contourAvec(d) } : p)) }), meubles: etat.meubles }, new Set([pieceId]));
  // Trop petit, le pan serait un mur trop court ; trop grand, la pièce serait trop petite.
  const d = valable(voulu) ? voulu : voulu * limiter((k) => valable(voulu * k));
  if (!valable(d)) return refuser(trop);
  return refaireContour(etat, maison, piece, contourAvec(d), (k) => [k < index ? k : k + 1], { genre: 'sommet', maisonId, pieceId, index }, d < recul - 1e-6 ? trop : undefined);
}

/** Ajoute un coin sur un mur (au milieu par défaut) : il reste aligné tant qu'on ne le tire pas. */
export function insererSommet(etat: EtatJeu, maisonId: string, pieceId: string, index: number, position = 0.5): ResultatDetaille {
  const t = chercher(etat, maisonId, pieceId);
  if (!t || !t.piece.contour[index]) return echec(INTROUVABLE.piece);
  if (!Number.isFinite(position)) return echec(POSITION_ILLISIBLE);
  const { maison, piece } = t;
  const c = cote(piece.contour, index);
  if (c.l < 2 * ARETE_MIN) return echec('Ce mur est trop court pour y ajouter un coin.', [versMonde(maison, c.a), versMonde(maison, c.b)]);
  const k = ARETE_MIN / c.l;
  const v = plus(c.a, fois(moins(c.b, c.a), Math.max(k, Math.min(1 - k, position))));
  const contour = [...piece.contour.slice(0, index + 1), v, ...piece.contour.slice(index + 1)];
  return refaireContour(etat, maison, piece, contour, (i) => (i === index ? [i, i + 1] : [i < index ? i : i + 1]), { genre: 'sommet', maisonId, pieceId, index: index + 1 });
}

/** Retire un coin : ses deux murs n'en font plus qu'un. */
export function supprimerSommet(etat: EtatJeu, maisonId: string, pieceId: string, index: number): ResultatDetaille {
  const t = chercher(etat, maisonId, pieceId);
  const v = t?.piece.contour[index];
  if (!t || !v) return echec(INTROUVABLE.piece);
  const { maison, piece } = t;
  if (piece.contour.length <= 3) return echec('Une pièce garde au moins trois murs.', [versMonde(maison, v)]);
  const n = piece.contour.length - 1;
  const contour = piece.contour.filter((_, i) => i !== index);
  const fusion = (index - 1 + n) % n;
  return refaireContour(etat, maison, piece, contour, (i) => [i === index || i === (index + n) % (n + 1) ? fusion : i < index ? i : i - 1], { genre: 'piece', maisonId, pieceId });
}

// ───────────────────────────── Pièce entière ─────────────────────────────

/** Meubles d'une maison posés dans une pièce. */
export const meublesDe = (etat: EtatJeu, maisonId: string, piece: Piece): MeublePose[] => etat.meubles.filter((m) => m.maisonId === maisonId && contient(piece.contour, m, 1e-6));

/**
 * Déplace une pièce entière de `d` (monde) avec ses ouvertures et ses meubles.
 * Elle quitte sa maison dès que plus aucun mur ne les relie ; posée contre une autre maison, elle la rejoint.
 */
export function deplacerPiece(etat: EtatJeu, maisonId: string, pieceId: string, d: Vec, options: OptionsGeste = {}): ResultatDetaille {
  const t = chercher(etat, maisonId, pieceId);
  if (!t) return echec(INTROUVABLE.piece);
  if (!estPoint(d)) return echec(POSITION_ILLISIBLE);
  const { maison, piece } = t;
  const suivent = new Set(meublesDe(etat, maisonId, piece).map((m) => m.id));
  const avec = (v: Vec): Projet => {
    const l = moins(versLocal(maison, v), versLocal(maison, { x: 0, y: 0 }));
    return {
      maisons: remplacerMaison(etat, { ...maison, pieces: maison.pieces.map((p) => (p === piece ? { ...p, contour: p.contour.map((q) => plus(q, l)) } : p)) }),
      meubles: suivent.size ? etat.meubles.map((m) => (suivent.has(m.id) ? { ...m, x: m.x + l.x, y: m.y + l.y } : m)) : etat.meubles,
    };
  };
  const cible: Cible = { genre: 'piece', maisonId, pieceId };
  const r = bornerDeplacement(etat, avec, new Set([pieceId]), d, options, maison.angle);
  if (r.refus) return refuser(r.refus);
  if (!r.d) return surPlace(etat, cible, r.faute);
  return conclure(etat, { ...avec(r.d), n: numeros(etat) }, new Set([maisonId]), { cible: ciblePiece(pieceId), ...r.options });
}

/**
 * Détache une pièce de sa maison : la pose, seule, à la place libre la plus proche (1 m d'écart au moins).
 * Au doigt, il suffit de la tirer franchement : voir `deplacerPiece`.
 */
export function detacherPiece(etat: EtatJeu, maisonId: string, pieceId: string): ResultatDetaille {
  const t = chercher(etat, maisonId, pieceId);
  if (!t) return echec(INTROUVABLE.piece);
  const { maison, piece } = t;
  const contour = contoursMonde(maison)[maison.pieces.indexOf(piece)]!;
  if (maison.pieces.length === 1) return echec('Cette pièce est déjà une maison à part.', contour);
  // Au-delà de 60 m, la pièce serait perdue de vue.
  const portee = Math.min(60, Math.hypot(etat.terrain.largeur, etat.terrain.hauteur));
  const autres = maisonsAutour(etat, boite(contour), portee + 1).flatMap((m) => contoursMonde(m).filter((_, i) => m.pieces[i] !== piece));
  for (let l = 1; l <= portee; l += 0.5) {
    for (let k = 0; k < 8; k++) {
      const a = maison.angle + (k * Math.PI) / 4;
      const d = { x: Math.cos(a) * l, y: Math.sin(a) * l };
      const ici = contour.map((p) => plus(p, d));
      // Assez d'écart avec toutes les autres pièces : ni coin contre coin, ni passage trop étroit.
      if (autres.some((c) => penetration(c, ici).profondeur > -0.99)) continue;
      const r = deplacerPiece(etat, maisonId, pieceId, d, { bloquer: false });
      if (r.ok) return r;
    }
  }
  return echec('Il n’y a pas de place autour pour détacher cette pièce.', contour);
}

type Bornage =
  | { refus: Faute; d?: undefined; faute?: undefined }
  /** Rien n'a bougé : geste nul, ou arrêté dès le départ par `faute`. */
  | { refus?: undefined; d: null; faute: Faute | null }
  | { refus?: undefined; d: Vec; faute?: undefined; options: { avis?: string; zone?: Vec[]; bloque?: boolean } };

const rectangleDe = (points: readonly Vec[]): Vec[] => {
  const b = boite(points);
  return [{ x: b.x0, y: b.y0 }, { x: b.x1, y: b.y1 }];
};
const carre = (c: Vec, r: number): Vec[] => [{ x: c.x - r, y: c.y - r }, { x: c.x + r, y: c.y + r }];

/** Arrête un déplacement d'ensemble à la première limite. */
export function bornerDeplacement(etat: EtatJeu, avec: (d: Vec) => Projet, ids: ReadonlySet<string>, voulu: Vec, options: OptionsGeste, angle = 0): Bornage {
  if (Math.hypot(voulu.x, voulu.y) < IMMOBILE) return { d: null, faute: null };
  const faute = verifierProjet(etat, avec(voulu), ids);
  if (!faute) return { d: voulu, options: {} };
  if (options.bloquer === false) return { refus: faute };
  const strict = verifierProjet(etat, avec({ x: 0, y: 0 }), ids, STRICT) ? undefined : STRICT;
  // La recherche teste des dizaines de positions, toutes entre le départ et le but : on écarte d'avance ce qui est hors du trajet.
  const actifs = (p: Pick<Projet, 'maisons'>): Vec[] => p.maisons.filter((m) => m.pieces.some((x) => ids.has(x.id))).flatMap((m) => contoursMonde(m).filter((_, i) => ids.has(m.pieces[i]!.id)).flat());
  const trajet = rectangleDe([...actifs(etat), ...actifs(avec(voulu))]);
  const surTrajet = (contours: readonly (readonly Vec[])[]): boolean => contours.some((c) => !eloignes(trajet, c));
  const zone = boite(trajet);
  const utiles = new Set(etat.maisons.filter((m) => m.pieces.some((p) => ids.has(p.id)) || surTrajet(contoursMonde(m))).map((m) => m.id));
  const allege: EtatJeu = {
    ...etat,
    exterieurs: objetsAutour(etat, zone).filter((e) => surTrajet([carre(e, rayonGenant(e))])),
    traces: tracesAutour(etat, zone).filter((t) => surTrajet([t.trace])),
  };
  const permis = (v: Vec): boolean => {
    const projet = avec(v);
    return !verifierPieces(allege, projet.maisons.filter((m) => utiles.has(m.id)), ids, strict, true) && !rangerMeubles(etat, projet, true).faute;
  };
  const d = glisser(voulu, permis, angle);
  if (Math.hypot(d.x, d.y) < 1e-3 || verifierProjet(etat, avec(d), ids)) return { d: null, faute };
  return { d, options: { avis: faute.raison, zone: faute.zone, bloque: true } };
}

/** Change le sol ou le mur d'une pièce (ids de `donnees/materiaux.ts`). */
export function changerPiece(etat: EtatJeu, maisonId: string, pieceId: string, choix: { sol?: string; mur?: string }): ResultatDetaille {
  const t = chercher(etat, maisonId, pieceId);
  if (!t) return echec(INTROUVABLE.piece);
  const inconnu = materiauInconnu(choix);
  if (inconnu) return echec(inconnu);
  const { maison, piece } = t;
  const nouvelle = { ...piece, sol: choix.sol ?? piece.sol, mur: choix.mur ?? piece.mur };
  const cible: Cible = { genre: 'piece', maisonId, pieceId };
  if (nouvelle.sol === piece.sol && nouvelle.mur === piece.mur) return { ok: true, etat, cible };
  return { ok: true, etat: { ...etat, maisons: remplacerMaison(etat, { ...maison, pieces: maison.pieces.map((p) => (p === piece ? nouvelle : p)) }) }, cible };
}
export const changerSol = (etat: EtatJeu, maisonId: string, pieceId: string, sol: string): ResultatDetaille => changerPiece(etat, maisonId, pieceId, { sol });
export const changerMur = (etat: EtatJeu, maisonId: string, pieceId: string, mur: string): ResultatDetaille => changerPiece(etat, maisonId, pieceId, { mur });

/** Supprime une pièce, ses ouvertures et ses meubles. Ce qui reste peut devenir deux maisons. */
export function supprimerPiece(etat: EtatJeu, maisonId: string, pieceId: string): ResultatDetaille {
  const t = chercher(etat, maisonId, pieceId);
  if (!t) return echec(INTROUVABLE.piece);
  const { maison, piece } = t;
  const partis = new Set(meublesDe(etat, maisonId, piece).map((m) => m.id));
  const meubles = partis.size ? etat.meubles.filter((m) => !partis.has(m.id)) : etat.meubles;
  const reste = { ...maison, pieces: maison.pieces.filter((p) => p !== piece), ouvertures: maison.ouvertures.filter((o) => o.pieceId !== pieceId) };
  const maisons = reste.pieces.length ? remplacerMaison(etat, reste) : etat.maisons.filter((m) => m !== maison);
  return conclure(etat, { maisons, meubles, n: numeros(etat) }, new Set([maisonId]), { suppression: true });
}

/** Décalages essayés quand l'appelant n'en donne pas : à côté, à 1 m, dans les quatre directions puis en diagonale. */
export function decalagesPossibles(contours: readonly (readonly Vec[])[]): Vec[] {
  const b = boite(contours.flat());
  const [l, h] = [b.x1 - b.x0 + 1, b.y1 - b.y0 + 1];
  return [[l, 0], [0, h], [-l, 0], [0, -h], [l, h], [-l, h], [l, -h], [-l, -h]].map(([x, y]) => ({ x: x!, y: y! }));
}

/** Copie des pièces, ouvertures et meubles avec de nouveaux identifiants, dans une maison à part. */
export function copier(source: PlanMaison, pieces: readonly Piece[], meubles: readonly MeublePose[], n: Brouillon['n'], repere: { x: number; y: number; angle: number }): { maison: PlanMaison; meubles: MeublePose[] } {
  const id = n.id('maison');
  const nouveaux = new Map(pieces.map((p) => [p.id, n.id('piece')]));
  return {
    maison: {
      id, ...repere, toit: source.toit, graine: n.graine(id), ...(source.habitude && { habitude: source.habitude }), ...(source.habitudeVolets && { habitudeVolets: source.habitudeVolets }),
      pieces: pieces.map((p) => ({ ...p, id: nouveaux.get(p.id)! })),
      ouvertures: source.ouvertures.filter((o) => nouveaux.has(o.pieceId)).map((o) => ({ ...o, id: n.id('ouverture'), pieceId: nouveaux.get(o.pieceId)! })),
    },
    meubles: meubles.map((m) => {
      const mid = n.id('meuble');
      return { ...m, id: mid, graine: n.graine(mid), maisonId: id };
    }),
  };
}

/** Pose une copie (pièce ou maison entière) au décalage donné, ou au premier endroit libre à côté. */
export function poserCopie(etat: EtatJeu, source: PlanMaison, pieces: readonly Piece[], meubles: readonly MeublePose[], decalage: Vec | undefined, cible: 'maison' | 'piece'): ResultatDetaille {
  if (decalage && !estPoint(decalage)) return echec(POSITION_ILLISIBLE);
  const contours = pieces.map((p) => p.contour.map((v) => versMonde(source, v)));
  let faute: Faute | null = null;
  for (const d of decalage ? [decalage] : decalagesPossibles(contours)) {
    const n = numeros(etat);
    const copie = copier(source, pieces, meubles, n, { x: source.x + d.x, y: source.y + d.y, angle: source.angle });
    const maisons = [...etat.maisons, copie.maison];
    const f = verifierProjet(etat, { maisons, meubles: [...etat.meubles, ...copie.meubles] }, new Set(copie.maison.pieces.map((p) => p.id)));
    faute ??= f;
    if (f) continue;
    const premiere = copie.maison.pieces[0]!.id;
    return conclure(etat, { maisons, meubles: [...etat.meubles, ...copie.meubles], n }, new Set([copie.maison.id]), { cible: cible === 'maison' ? cibleMaisonDe(premiere) : ciblePiece(premiere) });
  }
  return decalage ? refuser(faute!) : echec('Il n’y a pas de place libre à côté pour la copie.', faute!.zone);
}

/** Duplique une pièce (ouvertures et meubles compris). Sans décalage : au premier endroit libre à côté. */
export function dupliquerPiece(etat: EtatJeu, maisonId: string, pieceId: string, decalage?: Vec): ResultatDetaille {
  const t = chercher(etat, maisonId, pieceId);
  if (!t) return echec(INTROUVABLE.piece);
  return poserCopie(etat, t.maison, [t.piece], meublesDe(etat, maisonId, t.piece), decalage, 'piece');
}
