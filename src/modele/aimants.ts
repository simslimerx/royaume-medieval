import { MEUBLES } from '../donnees/meubles';
import { MURS } from '../donnees/materiaux';
import { ficheExterieur } from '../donnees/exterieur';
import type { Cible, EtatJeu } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import { decalerCotes } from '../rendu/maison/geometrie-toit';
import { boite } from '../rendu/formes';
import { enPieces } from './en-pieces';
import { batisAutour, boitePoint, maisonsAutour } from './index-spatial';
import { mursLibres } from './murs-monde';
import { contourSalle } from './segments-graphe';
import { facade } from './halles';
import { batiDe, batis, boiteMaison, contoursMonde, maisonDe, pieceSous, poseMonde, tailleMeuble } from './etat';
import { type Repere, contient, cote, croiser, distance, fois, moins, normaliserAngle, plus, projeter, scalaire, tourner, versLocal, versMonde } from './geometrie';
import { JOUR_MIN, memeMur } from './pieces';
import { type PlanMaison, TOLERANCE, estEnMurs, segmentsMur } from './plan';
import { calerDansPiece, estMural, rayonTotal } from './regles';

/**
 * Aimantation : ramène un point ou un déplacement sur la grille, un mur, un coin, un angle ou un alignement.
 * Rien ici ne modifie l'état : on aimante d'abord, on appelle la commande ensuite avec la valeur rendue.
 */

export interface Aimant {
  genre: 'sommet' | 'arete' | 'angle' | 'alignement' | 'grille' | 'mur';
  /** À dessiner tel quel dans une `Marque` de style « aimant » : un point ou un trait, dans le monde. */
  points: Vec[];
  /** Pour un trait qu'on trace : ce que cet aimant veut dire (voir `NOMS_AIMANT`). */
  sens?: SensAimant;
}
/** Ce qu'un aimant de tracé a reconnu. */
export type SensAimant = 'premier' | 'coin' | 'mur' | 'equerre' | 'biais' | 'prolongement' | 'parallele' | 'aligne' | 'longueur';

export interface OptionsAimant {
  /** Faux : aucun aimant, dessin totalement libre. */
  aimant: boolean;
  /**
   * Distance de capture en mètres (dépend du zoom : par exemple 14 px / échelle).
   * Elle est plafonnée par genre d'aimant (`PORTEES`), pour qu'un réglage fin reste possible en vue large.
   */
  distance: number;
  /** Pas de la grille (m). */
  pas?: number;
  /** Repère de la grille et des alignements : celui d'une maison… */
  maisonId?: string;
  /** … ou un simple angle (voir `angleDeTrace`). Sans rien : les axes du terrain. */
  angle?: number;
  /** Pièces à ignorer (celles qu'on est en train de bouger). */
  ignorer?: readonly string[];
}

export const PAS_GRILLE = 0.5;

/** Droite sur laquelle le point veut se poser. `a`, `b` : bouts d'un vrai mur. */
export interface Ligne {
  sens?: SensAimant;
  genre: Aimant['genre'];
  p: Vec;
  u: Vec;
  bouts?: [Vec, Vec];
  guide: (q: Vec) => Vec[];
}
export interface Fixe {
  sens?: SensAimant;
  p: Vec;
  guide: Vec[];
}

/** Ce que coûte chaque aimant, en part de la distance de capture : à égalité, le plus parlant gagne. */
const COUT: Record<Aimant['genre'], number> = { sommet: 0, arete: 0, mur: 0, angle: 0.1, alignement: 0.15, grille: 0.35 };
/** Surcoût d'un aimant qui ne fixe qu'une direction : deux valent mieux qu'un. */
const SEUL = 1;

/**
 * Portée maximale de chaque aimant (m). La grille de 0,5 m reste sous 0,25 : sinon elle capturerait partout.
 * Les murs ont aussi une portée minimale : un jour plus étroit que `JOUR_MIN` entre deux pièces se comble toujours.
 */
export const PORTEES: Record<Aimant['genre'], number> = { sommet: 0.35, arete: 0.35, mur: 0.35, angle: 0.25, alignement: 0.25, grille: 0.2 };
const portee = (genre: Aimant['genre'], distance: number): number => Math.max(genre === 'arete' ? JOUR_MIN : 0, Math.min(PORTEES[genre], distance));

export function resoudre(p: Vec, fixes: readonly Fixe[], lignes: readonly Ligne[], capture: number): { point: Vec; aimants: Aimant[] } {
  const d = portee('sommet', capture);
  const proche = fixes.map((f) => ({ f, e: distance(f.p, p) })).filter((x) => x.e <= d).sort((x, y) => x.e - y.e)[0];
  if (proche) return { point: { ...proche.f.p }, aimants: [{ genre: 'sommet', points: proche.f.guide, ...(proche.f.sens && { sens: proche.f.sens }) }] };
  const surBouts = (l: Ligne, q: Vec): boolean => !l.bouts || projeter(q, ...l.bouts).d < 1e-6;
  const candidates = lignes
    .map((l) => {
      const q = l.bouts ? projeter(p, ...l.bouts).point : plus(l.p, fois(l.u, scalaire(moins(p, l.p), l.u)));
      return { l, q, e: distance(p, q), cout: distance(p, q) + COUT[l.genre] * d };
    })
    .filter((c) => c.e <= portee(c.l.genre, capture))
    .sort((x, y) => x.cout - y.cout)
    .slice(0, 14);
  if (!candidates.length) return { point: p, aimants: [] };
  // Un vrai mur à portée l'emporte : le point s'y pose, puis cherche le long de lui.
  const murs = candidates.filter((c) => c.l.genre === 'arete');
  const base = murs.length ? murs : candidates;
  let mieux = { q: base[0]!.q, cout: base[0]!.cout + SEUL * d, lignes: [base[0]!.l] };
  for (const x of base) {
    for (const y of candidates) {
      if (x === y) continue;
      const q = croiser(x.l.p, x.l.u, y.l.p, y.l.u, 0.25);
      if (!q || distance(q, p) > Math.max(d, portee(x.l.genre, capture)) || !surBouts(x.l, q) || !surBouts(y.l, q)) continue;
      const cout = distance(q, p) + (COUT[x.l.genre] + COUT[y.l.genre]) * d;
      if (cout < mieux.cout - 1e-9) mieux = { q, cout, lignes: [x.l, y.l] };
    }
  }
  return { point: mieux.q, aimants: mieux.lignes.map((l) => ({ genre: l.genre, points: l.guide(mieux.q), ...(l.sens && { sens: l.sens }) })) };
}

/** Repère de travail : la grille du terrain, ou celle de la maison si elle est de biais. */
export function repereDe(etat: EtatJeu, o: OptionsAimant): Repere {
  const maison = o.maisonId ? batiDe(etat, o.maisonId) : undefined;
  const angle = o.angle ?? maison?.angle ?? 0;
  const droit = Math.abs(Math.sin(2 * angle)) < 1e-9;
  if (droit) return { x: 0, y: 0, angle: 0 };
  const origine = maison ?? batis(etat).find((m) => Math.abs(Math.sin(m.angle - angle)) < 1e-9);
  return { x: origine?.x ?? 0, y: origine?.y ?? 0, angle };
}

export function grille(p: Vec, r: Repere, pas: number, decalage: Vec = { x: 0, y: 0 }): Ligne[] {
  // `decalage` : point porté par le déplacement ; c'est lui qui doit tomber sur la grille.
  const l = versLocal(r, plus(p, decalage));
  const q = moins(versMonde(r, { x: Math.round(l.x / pas) * pas, y: Math.round(l.y / pas) * pas }), decalage);
  const [ux, uy] = [tourner({ x: 1, y: 0 }, r.angle), tourner({ x: 0, y: 1 }, r.angle)];
  return [uy, ux].map((u) => ({
    genre: 'grille',
    p: q,
    u,
    guide: (v) => { const w = plus(v, decalage); return [moins(w, fois(u, pas)), plus(w, fois(u, pas))]; },
  }));
}

/** Même x ou même y (dans le repère) qu'un sommet : un trait par direction, vers le sommet le plus proche. */
export function alignements(p: Vec, porte: readonly Vec[], sommets: readonly Vec[], r: Repere, d: number): Ligne[] {
  const res: Ligne[] = [];
  for (const [u, v] of [[{ x: 1, y: 0 }, { x: 0, y: 1 }], [{ x: 0, y: 1 }, { x: 1, y: 0 }]] as const) {
    const n = tourner(u, r.angle);
    const dir = tourner(v, r.angle);
    const mieux = new Map<number, { s: Vec; o: Vec; loin: number }>();
    for (const o of porte) {
      const ici = plus(p, o);
      for (const s of sommets) {
        const e = scalaire(moins(s, ici), n);
        if (Math.abs(e) > d) continue;
        const cle = Math.round(e * 1e4);
        const loin = distance(s, ici);
        if (loin < (mieux.get(cle)?.loin ?? Infinity)) mieux.set(cle, { s, o, loin });
      }
    }
    for (const { s, o } of mieux.values()) res.push({ genre: 'alignement', p: moins(s, o), u: dir, guide: (q) => [s, plus(q, o)] });
  }
  return res;
}

/** Au-delà (m), une maison n'attire plus : on ne s'aligne pas sur ce qu'on ne voit pas. */
export const HORIZON = 40;

const formes = new WeakMap<PlanMaison, { id: string; contour: Vec[] }[]>();
/** Contours qui attirent, dans le monde : les pièces entières (jamais la découpe d'une pièce en L), et chaque mur libre, au nom de sa maison. */
export function formesDe(m: PlanMaison): { id: string; contour: Vec[] }[] {
  let r = formes.get(m);
  if (!r) {
    r = estEnMurs(m) && !enPieces(m)
      ? [
        ...m.salles.filter((s) => !s.cour).map((s) => ({ id: s.id, contour: contourSalle(m, s).map((p) => versMonde(m, p)) })),
        ...mursLibres(m).map(([a, b]) => ({ id: m.id, contour: [a, b] })),
      ]
      : contoursMonde(m).map((contour, i) => ({ id: m.pieces[i]!.id, contour }));
    formes.set(m, r);
  }
  return r;
}

export function obstacles(etat: EtatJeu, pres: readonly Vec[], ignorer: readonly string[] = []): { contours: Vec[][]; sommets: Vec[] } {
  const contours = batisAutour(etat, boite(pres), HORIZON).flatMap((m) => formesDe(m).filter((f) => !ignorer.includes(f.id)).map((f) => f.contour));
  return { contours, sommets: contours.flat() };
}
export const lignesDeMur = (contours: readonly Vec[][]): Ligne[] =>
  contours.flatMap((c) => c.map((a, i): Ligne => {
    const b = c[(i + 1) % c.length]!;
    return { genre: 'arete', p: a, u: cote(c, i).u, bouts: [a, b], guide: () => [a, b] };
  }));

/** Aimante un point libre : début ou fin d'une pièce qu'on trace, bout d'une clôture… */
export function aimanterPoint(etat: EtatJeu, point: Vec, options: OptionsAimant): { point: Vec; aimants: Aimant[] } {
  if (!options.aimant) return { point, aimants: [] };
  const { contours, sommets } = obstacles(etat, [point], options.ignorer);
  const r = repereDe(etat, options);
  return resoudre(point, sommets.map((p) => ({ p, guide: [p] })), [
    ...lignesDeMur(contours),
    ...alignements(point, [{ x: 0, y: 0 }], sommets, r, options.distance),
    ...grille(point, r, options.pas ?? PAS_GRILLE),
  ], options.distance);
}

/** Aimante un coin qu'on tire : coins et murs des autres pièces, angles de 45° en 45°, alignements, grille. */
export function aimanterSommet(etat: EtatJeu, maisonId: string, pieceId: string, index: number, point: Vec, options: OptionsAimant): { point: Vec; aimants: Aimant[] } {
  const maison = maisonDe(etat, maisonId);
  const i = maison?.pieces.findIndex((p) => p.id === pieceId) ?? -1;
  if (!options.aimant || !maison || i < 0) return { point, aimants: [] };
  const moi = contoursMonde(maison)[i]!;
  const n = moi.length;
  const depart = moi[index % n]!;
  const en = (k: number): Vec => moi[(index + k + 2 * n) % n]!;
  const r = repereDe(etat, { ...options, maisonId });
  const { contours } = obstacles(etat, [point], [...(options.ignorer ?? []), pieceId]);
  // Les coins confondus avec celui qu'on tire le suivent : ils n'attirent pas, ni les murs qui y arrivent.
  const libre = (p: Vec): boolean => distance(p, depart) > TOLERANCE;
  const sommets = contours.flat().filter(libre);
  const angles: Ligne[] = [];
  for (const [voisin, suivant] of [[en(-1), en(-2)], [en(1), en(2)]] as const) {
    const u = moins(voisin, suivant);
    const vus: number[] = [];
    for (const base of [maison.angle, Math.atan2(u.y, u.x)]) {
      for (let k = 0; k < 4; k++) {
        const a = base + (k * Math.PI) / 4;
        if (vus.some((b) => Math.abs(Math.sin(a - b)) < 1e-6)) continue;
        vus.push(a);
        angles.push({ genre: 'angle', p: voisin, u: { x: Math.cos(a), y: Math.sin(a) }, guide: (q) => [voisin, q] });
      }
    }
  }
  return resoudre(point, sommets.map((p) => ({ p, guide: [p] })), [
    ...lignesDeMur(contours).filter((l) => l.bouts!.every(libre)),
    ...angles.filter((l) => distance(l.p, point) > 0.3),
    ...alignements(point, [{ x: 0, y: 0 }], [...sommets, ...moi.filter((p) => p !== depart)], r, options.distance),
    ...grille(point, r, options.pas ?? PAS_GRILLE),
  ], options.distance);
}

/** Aimante un mur qu'on pousse (`distanceM` : voir `deplacerArete`) : à hauteur d'un autre coin, ou sur la grille. */
export function aimanterArete(etat: EtatJeu, maisonId: string, pieceId: string, index: number, distanceM: number, options: OptionsAimant): { distance: number; aimants: Aimant[] } {
  const maison = maisonDe(etat, maisonId);
  const i = maison?.pieces.findIndex((p) => p.id === pieceId) ?? -1;
  if (!options.aimant || !maison || i < 0) return { distance: distanceM, aimants: [] };
  const e = cote(contoursMonde(maison)[i]!, index);
  const bloc = memeMur(maison, pieceId, index);
  const proches = maisonsAutour(etat, boite([e.a, e.b, plus(e.a, fois(e.n, distanceM)), plus(e.b, fois(e.n, distanceM))]), HORIZON);
  const fixes = proches.flatMap((m) => contoursMonde(m).flatMap((c, k) => {
    if (options.ignorer?.includes(m.pieces[k]!.id)) return [];
    const mobiles = m === maison ? bloc.get(m.pieces[k]!.id) : undefined;
    return c.filter((_, v) => !mobiles?.has(v) && !mobiles?.has((v - 1 + c.length) % c.length));
  }));
  let mieux = { d: distanceM, cout: options.distance, aimant: null as Aimant | null };
  const essayer = (d: number, genre: Aimant['genre'], points: (a: Vec, b: Vec) => Vec[]): void => {
    const ecart = Math.abs(d - distanceM);
    // Le mur d'en face l'emporte sur tout : la grille ne doit pas laisser un jour devant lui.
    const cout = ecart + COUT[genre] * options.distance * 0.99 - (genre === 'arete' ? 1000 : 0);
    if (ecart > portee(genre, options.distance) || (mieux.aimant && cout >= mieux.cout - 1e-9)) return;
    mieux = { d, cout, aimant: { genre, points: points(plus(e.a, fois(e.n, d)), plus(e.b, fois(e.n, d))) } };
  };
  // Un mur d'en face, même tout près : les deux se collent plutôt que de laisser un jour.
  for (const m of proches) {
    contoursMonde(m).forEach((c, k) => {
      if ((m === maison && bloc.has(m.pieces[k]!.id)) || options.ignorer?.includes(m.pieces[k]!.id)) return;
      c.forEach((_, v) => {
        const f = cote(c, v);
        if (scalaire(e.n, f.n) > -0.99999) return;
        const [t0, t1] = [f.a, f.b].map((p) => scalaire(moins(p, e.a), e.u)).sort((x, y) => x - y) as [number, number];
        if (Math.min(t1, e.l) - Math.max(t0, 0) > TOLERANCE) essayer(scalaire(moins(f.a, e.a), e.n), 'arete', () => [f.a, f.b]);
      });
    });
  }
  for (const s of fixes) {
    essayer(scalaire(moins(s, e.a), e.n), 'alignement', (a, b) => {
      const q = projeter(s, a, b).point;
      return distance(q, s) < 0.01 ? [a, b] : [s, distance(a, s) > distance(b, s) ? a : b];
    });
  }
  const r = repereDe(etat, { ...options, maisonId });
  const pas = options.pas ?? PAS_GRILLE;
  const nl = tourner(e.n, -r.angle);
  if (Math.min(Math.abs(nl.x), Math.abs(nl.y)) < 1e-6) {
    const p = scalaire(versLocal(r, plus(e.a, fois(e.n, distanceM))), nl);
    essayer(distanceM + Math.round(p / pas) * pas - p, 'grille', (a, b) => [a, b]);
  }
  return { distance: mieux.d, aimants: mieux.aimant ? [mieux.aimant] : [] };
}

/** Aimante le déplacement `d` d'un ensemble de contours (monde) : mur contre mur, coin sur coin, alignement, grille. */
export function aimanterContours(etat: EtatJeu, contours: readonly (readonly Vec[])[], d: Vec, options: OptionsAimant): { d: Vec; aimants: Aimant[] } {
  if (!options.aimant || !contours.length) return { d, aimants: [] };
  const miens = contours.flat();
  const autres = obstacles(etat, miens.map((v) => plus(v, d)), options.ignorer);
  const r = repereDe(etat, options);
  // Tout se passe dans l'espace des déplacements : un coin sur un coin fixe `d`, un mur contre un mur le laisse glisser.
  const fixes: Fixe[] = [];
  for (const v of miens) for (const s of autres.sommets) if (distance(moins(s, v), d) <= portee('sommet', options.distance)) fixes.push({ p: moins(s, v), guide: [s] });
  const lignes: Ligne[] = [];
  for (const c of contours) {
    c.forEach((_, i) => {
      const e = cote(c, i);
      for (const o of autres.contours) {
        o.forEach((_p, k) => {
          const f = cote(o, k);
          if (scalaire(e.n, f.n) > -0.99999) return;
          const ecart = scalaire(moins(plus(e.a, d), f.a), f.n);
          const [t0, t1] = [e.a, e.b].map((p) => scalaire(moins(plus(p, d), f.a), f.u)).sort((x, y) => x - y) as [number, number];
          if (Math.abs(ecart) > portee('arete', options.distance) || Math.min(t1, f.l) - Math.max(t0, 0) < 0.2) return;
          lignes.push({ genre: 'arete', p: moins(d, fois(f.n, ecart)), u: f.u, guide: () => [f.a, f.b] });
        });
      }
    });
  }
  const res = resoudre(d, fixes, [
    ...lignes,
    ...alignements(d, miens, autres.sommets, r, options.distance),
    ...grille(d, r, options.pas ?? PAS_GRILLE, miens[0]!),
  ], options.distance);
  return { d: res.point, aimants: res.aimants };
}

/** Aimante le déplacement d'une maison entière, ou d'une seule de ses pièces si `pieceId` est donné. */
export function aimanterDeplacement(etat: EtatJeu, cible: { maisonId: string; pieceId?: string }, d: Vec, options: OptionsAimant): { d: Vec; aimants: Aimant[] } {
  const maison = batiDe(etat, cible.maisonId);
  if (!maison) return { d, aimants: [] };
  const choisies = formesDe(maison).filter((f) => !cible.pieceId || f.id === cible.pieceId);
  return aimanterContours(etat, choisies.map((x) => x.contour), d, { maisonId: maison.id, ...options, ignorer: [...(options.ignorer ?? []), ...choisies.map((x) => x.id)] });
}

export interface OptionsRotation {
  aimant: boolean;
  /** Écart rattrapé (radians) ; jamais plus du tiers du pas, pour laisser des angles libres. */
  tolerance?: number;
  /** Écart entre deux crans (radians). */
  pas?: number;
}
const pasValable = (pas: number | undefined): number | undefined => (pas !== undefined && pas > 1e-3 && Number.isFinite(pas) ? pas : undefined);
/** Crans des meubles et des objets : 15°. */
export const PAS_ROTATION = Math.PI / 12;

/**
 * Aimante la rotation de n'importe quelle chose, de `delta` radians depuis `etat`.
 * Maison, ou pièce seule : comme `aimanterAngle`. Meuble et objet : crans de 15° (`pas`), comptés depuis les murs
 * de la maison pour un meuble d'intérieur, depuis les axes du terrain sinon.
 */
export function aimanterRotation(etat: EtatJeu, cible: Cible, delta: number, options: OptionsRotation): { delta: number; aimants: Aimant[] } {
  if (cible.genre === 'maison' || cible.genre === 'piece') return aimanterAngle(etat, cible.maisonId, delta, options);
  if (!options.aimant) return { delta, aimants: [] };
  let chose: { x: number; y: number; angle: number; base: number; rayon: number } | null = null;
  if (cible.genre === 'meuble') {
    const m = etat.meubles.find((x) => x.id === cible.meubleId);
    if (m) {
      const { l, h } = tailleMeuble(m);
      chose = { ...poseMonde(etat, m), base: (m.maisonId && maisonDe(etat, m.maisonId)?.angle) || 0, rayon: Math.hypot(l, h) / 2 };
    }
  } else if (cible.genre === 'exterieur') {
    const e = etat.exterieurs.find((x) => x.id === cible.exterieurId);
    if (e) chose = { x: e.x, y: e.y, angle: e.angle, base: 0, rayon: rayonTotal(e) };
  }
  if (!chose) return { delta, aimants: [] };
  const pas = pasValable(options.pas) ?? PAS_ROTATION;
  const a = chose.angle + delta;
  const cran = chose.base + Math.round((a - chose.base) / pas) * pas;
  if (Math.abs(cran - a) > Math.min(options.tolerance ?? 0.06, pas / 3)) return { delta, aimants: [] };
  const u = tourner({ x: chose.rayon + 0.3, y: 0 }, cran);
  return { delta: cran - chose.angle, aimants: [{ genre: 'angle', points: [moins(chose, u), plus(chose, u)] }] };
}

/**
 * Aimante la rotation d'une maison (`delta`, voir `tournerMaison`) : angles de 45° en 45° du terrain,
 * et orientation des autres maisons. `tolerance` en radians (0,09 = 5°), `pas` : écart entre deux crans (radians, 45° par défaut).
 */
export function aimanterAngle(etat: EtatJeu, maisonId: string, delta: number, options: OptionsRotation): { delta: number; aimants: Aimant[] } {
  const maison = batiDe(etat, maisonId);
  if (!options.aimant || !maison) return { delta, aimants: [] };
  const pas = pasValable(options.pas) ?? Math.PI / 4;
  const reglable = [{ base: 0, pas }, ...batisAutour(etat, boiteMaison(maison), HORIZON).filter((m) => m !== maison).map((m) => ({ base: m.angle, pas: Math.PI / 2 }))];
  let mieux = Math.min(options.tolerance ?? 0.09, pas / 3);
  let res = delta;
  for (const { base, pas: cran } of reglable) {
    const a = maison.angle + delta;
    const ecart = base + Math.round((a - base) / cran) * cran - a;
    if (Math.abs(ecart) < mieux - 1e-9) [mieux, res] = [Math.abs(ecart), delta + ecart];
  }
  if (res === delta) return { delta, aimants: [] };
  const sommets = formesDe(maison).flatMap((f) => f.contour);
  const c = fois(sommets.reduce(plus), 1 / sommets.length);
  const u = tourner({ x: Math.max(...sommets.map((p) => distance(p, c))) + 1, y: 0 }, maison.angle + res);
  return { delta: res, aimants: [{ genre: 'angle', points: [moins(c, u), plus(c, u)] }] };
}

/** Épaisseur du mur au point `p` d'une arête (repère de la maison). */
function epaisseurAu(maison: PlanMaison, pieceId: string, a: Vec, b: Vec, p: Vec): number {
  const q = projeter(p, a, b).point;
  const s = segmentsMur(maison)
    .filter((x) => x.piece === pieceId || x.autre === pieceId)
    .map((x) => ({ x, d: projeter(q, x.a, x.b).d }))
    .sort((x, y) => x.d - y.d)[0]?.x;
  const m = MURS[s?.mur ?? ''] ?? MURS['bois']!;
  return s?.type === 'cloison' ? m.epaisseurCloison : m.epaisseur;
}

/** Angle qui tourne le dos (bord y négatif) vers la direction `n`. */
const dosVers = (n: Vec): number => normaliserAngle(Math.atan2(n.x, -n.y));

/**
 * Fixe un objet d'extérieur à la façade la plus proche, s'il se pose contre un mur (enseigne, lanterne murale).
 * Le point rendu est SUR la face du mur côté dehors, l'objet avance vers l'extérieur ; le doigt peut être d'un côté
 * ou de l'autre du mur. `distance` : écart accepté entre le point et la façade.
 */
export function aimanterExterieur(
  etat: EtatJeu, objet: { type: string }, point: Vec, angle: number, options: { aimant: boolean; distance: number },
): { point: Vec; angle: number; aimants: Aimant[] } {
  let mieux: { point: Vec; angle: number; aimants: Aimant[] } = { point, angle, aimants: [] };
  if (!options.aimant || !estMural(objet.type)) return mieux;
  const demi = ((ficheExterieur(objet.type) as { l?: number }).l ?? 0) / 2;
  let ecart = options.distance;
  for (const maison of maisonsAutour(etat, boitePoint(point), options.distance + 2)) {
    for (const x of segmentsMur(maison)) {
      const s = facade(maison, x);
      if (!s || s.genre === 'poteaux') continue;
      const recul = (MURS[s.mur] ?? MURS['bois']!).epaisseur / 2;
      const [a, b] = [s.a, s.b].map((p) => versMonde(maison, plus(p, fois(s.normale, recul)))) as [Vec, Vec];
      const l = distance(a, b);
      const marge = Math.min(demi, l / 2) / l;
      const t = Math.max(marge, Math.min(1 - marge, projeter(point, a, b).t));
      const q = plus(a, fois(moins(b, a), t));
      const d = distance(q, point);
      if (d > ecart || (d === ecart && mieux.aimants.length)) continue;
      ecart = d;
      mieux = { point: q, angle: dosVers(tourner(fois(s.normale, -1), maison.angle)), aimants: [{ genre: 'mur', points: [a, b] }] };
    }
  }
  return mieux;
}

/** Contre le mur le plus proche, du côté où se trouve le point : quand ce sont les murs qui comptent, et non la forme des pièces. */
function contreUnMur(autour: readonly PlanMaison[], point: Vec, h: number, l: number, portee: number): { point: Vec; angle: number; aimants: Aimant[] } | null {
  let mieux: { ecart: number; recul: number; n: Vec; a: Vec; b: Vec } | null = null;
  for (const m of autour) {
    for (const s of segmentsMur(m)) {
      if (s.genre === 'poteaux') continue;
      const [a, b] = [versMonde(m, s.a), versMonde(m, s.b)];
      const d = moins(b, a);
      const long = Math.hypot(d.x, d.y);
      const t = scalaire(moins(point, a), d) / long;
      if (t < 0 || t > long || long < Math.min(l, 0.5)) continue;
      const cote = scalaire(moins(point, a), { x: d.y / long, y: -d.x / long }) < 0 ? -1 : 1;
      const n = { x: (cote * d.y) / long, y: (-cote * d.x) / long };
      const recul = scalaire(moins(point, a), n);
      const mat = MURS[s.mur] ?? MURS['bois']!;
      const ecart = recul - h / 2 - (s.type === 'cloison' && !facade(m, s) ? mat.epaisseurCloison : mat.epaisseur) / 2;
      if (ecart <= portee && (!mieux || recul < mieux.recul)) mieux = { ecart, recul, n, a, b };
    }
  }
  return mieux && { point: plus(point, fois(mieux.n, -mieux.ecart)), angle: dosVers(fois(mieux.n, -1)), aimants: [{ genre: 'mur', points: [mieux.a, mieux.b] }] };
}

/**
 * Colle un meuble au mur le plus proche et tourne son dos vers lui, s'il s'y prête (`contreMur` du catalogue, ou forcé).
 * Position et angle dans le monde ; `distance` : écart accepté entre le dos du meuble et le mur.
 */
export function aimanterMeuble(
  etat: EtatJeu, meuble: { type: string; l?: number; h?: number }, point: Vec, angle: number, options: { aimant: boolean; distance: number; contreMur?: boolean },
): { point: Vec; angle: number; aimants: Aimant[] } {
  const libre = { point, angle, aimants: [] };
  if (!options.aimant || !(options.contreMur ?? MEUBLES[meuble.type]?.contreMur)) return libre;
  const { l, h } = tailleMeuble(meuble);
  const autour = batisAutour(etat, boitePoint(point), options.distance + h + 2);
  if (autour.some((m) => estEnMurs(m) && !enPieces(m))) return contreUnMur(autour, point, h, l, options.distance) ?? libre;
  const lieu = pieceSous(etat, point);
  if (lieu) {
    const contour = contoursMonde(lieu.maison)[lieu.index]!;
    const local = lieu.piece.contour;
    const p = versLocal(lieu.maison, point);
    const face = decalerCotes(contour, contour.map((_, i) => -epaisseurAu(lieu.maison, lieu.piece.id, local[i]!, local[(i + 1) % local.length]!, p) / 2));
    let mieux: { n: Vec; a: Vec; b: Vec; recul: number; ecart: number } | null = null;
    face.forEach((_, i) => {
      const c = cote(face, i);
      const recul = -scalaire(moins(point, c.a), c.n);
      const ecart = recul - h / 2;
      if (ecart > options.distance || c.l < Math.min(l, 0.5)) return;
      if (!mieux || recul < mieux.recul) mieux = { n: c.n, a: c.a, b: c.b, recul, ecart };
    });
    if (!mieux) return libre;
    const m = mieux as { n: Vec; a: Vec; b: Vec; ecart: number };
    const a = dosVers(m.n);
    const colle = plus(point, fois(m.n, m.ecart));
    // Le jeu accepté dans les murs (5 cm de chaque côté) est rendu : ici, on veut toucher sans mordre.
    const c = calerDansPiece(face, colle, a, l + 0.1, h + 0.1);
    return c ? { point: c, angle: a, aimants: [{ genre: 'mur', points: [m.a, m.b] }] } : libre;
  }
  let mieux: { d: number; n: Vec; a: Vec; b: Vec } | null = null;
  for (const maison of maisonsAutour(etat, boitePoint(point), options.distance + h + 2)) {
    contoursMonde(maison).forEach((c, i) => c.forEach((_, k) => {
      const e = cote(c, k);
      const s = scalaire(moins(point, e.a), e.u);
      const recul = scalaire(moins(point, e.a), e.n);
      if (recul < 0 || s < 0 || s > e.l || contoursMonde(maison).some((x) => contient(x, plus(point, fois(e.n, -recul + 0.1))))) return;
      const ecart = recul - h / 2 - (MURS[maison.pieces[i]!.mur]?.epaisseur ?? 0.3) / 2;
      if (ecart <= options.distance && (!mieux || ecart < mieux.d)) mieux = { d: ecart, n: fois(e.n, -1), a: e.a, b: e.b };
    }));
  }
  if (!mieux) return libre;
  const m = mieux as { d: number; n: Vec; a: Vec; b: Vec };
  return { point: plus(point, fois(m.n, m.d)), angle: dosVers(m.n), aimants: [{ genre: 'mur', points: [m.a, m.b] }] };
}
