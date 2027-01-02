import { MEUBLES } from '../donnees/meubles';
import { MURS } from '../donnees/materiaux';
import { ficheExterieur } from '../donnees/exterieur';
import type { EtatJeu } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import { boite } from '../rendu/formes';
import { batisAutour, boitePoint, maisonsAutour } from './index-spatial';
import { mursLibres } from './murs-monde';
import { contourSalle } from './segments-graphe';
import { facade } from './halles';
import { batiDe, batis, boiteMaison, contoursMonde, tailleMeuble } from './etat';
import { type Repere, cote, croiser, distance, fois, moins, normaliserAngle, plus, projeter, scalaire, tourner, versLocal, versMonde } from './geometrie';
import { type PlanMaison, estEnMurs, segmentsMur } from './plan';
import { estMural } from './regles';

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
  /** Largeur du doigt sur le terrain (m), sans plafond : 14 px / échelle. Règle jusqu'à quel angle un mur tracé se redresse (`REDRESSE`). */
  doigt?: number;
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
  /** Sa propre portée (m), au lieu de celle de son genre et de la capture : un angle se juge en degrés, pas en mètres. */
  portee?: number;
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

/** Jour (m) toujours comblé entre deux murs face à face : plus étroit, ils se recouvriraient à l'écran. */
export const JOUR_MIN = 0.2;
/**
 * Portée maximale de chaque aimant (m). La grille de 0,5 m reste sous 0,25 : sinon elle capturerait partout.
 * Les murs ont aussi une portée minimale : un jour plus étroit que `JOUR_MIN` entre deux pièces se comble toujours.
 */
export const PORTEES: Record<Aimant['genre'], number> = { sommet: 0.35, arete: 0.35, mur: 0.35, angle: 0.25, alignement: 0.25, grille: 0.2 };
export const portee = (genre: Aimant['genre'], distance: number): number => Math.max(genre === 'arete' ? JOUR_MIN : 0, Math.min(PORTEES[genre], distance));

const porteeDe = (l: Ligne, capture: number): number => l.portee ?? portee(l.genre, capture);

export function resoudre(p: Vec, fixes: readonly Fixe[], lignes: readonly Ligne[], capture: number): { point: Vec; aimants: Aimant[] } {
  const d = portee('sommet', capture);
  const proche = fixes.map((f) => ({ f, e: distance(f.p, p) })).filter((x) => x.e <= d).sort((x, y) => x.e - y.e)[0];
  if (proche) return { point: { ...proche.f.p }, aimants: [{ genre: 'sommet', points: proche.f.guide, ...(proche.f.sens && { sens: proche.f.sens }) }] };
  const surBouts = (l: Ligne, q: Vec): boolean => !l.bouts || projeter(q, ...l.bouts).d < 1e-6;
  const candidates = lignes
    .map((l) => {
      const q = l.bouts ? projeter(p, ...l.bouts).point : plus(l.p, fois(l.u, scalaire(moins(p, l.p), l.u)));
      const e = distance(p, q);
      // Une portée large ne pèse pas plus lourd qu'une autre : on compare des parts de portée.
      return { l, q, e, cout: (l.portee ? (e / l.portee) * d : e) + COUT[l.genre] * d };
    })
    .filter((c) => c.e <= porteeDe(c.l, capture) + 1e-9)
    .sort((x, y) => x.cout - y.cout)
    .slice(0, 14);
  if (!candidates.length) return { point: p, aimants: [] };
  // Un vrai mur à portée l'emporte : le point s'y pose, puis cherche le long de lui.
  const murs = candidates.filter((c) => c.l.genre === 'arete');
  // Sinon une direction qui veut dire quelque chose : le trait est droit avant d'être aligné.
  const droits = candidates.filter((c) => c.l.genre === 'angle' && c.l.portee);
  const base = murs.length ? murs : droits.length ? droits : candidates;
  let mieux = { q: base[0]!.q, cout: base[0]!.cout + SEUL * d, lignes: [base[0]!.l] };
  for (const x of base) {
    for (const y of candidates) {
      if (x === y) continue;
      const q = croiser(x.l.p, x.l.u, y.l.p, y.l.u, 0.25);
      if (!q || distance(q, p) > (x.l.portee || y.l.portee ? Math.hypot(porteeDe(x.l, capture), porteeDe(y.l, capture)) * 1.05 : Math.max(d, portee(x.l.genre, capture))) || !surBouts(x.l, q) || !surBouts(y.l, q)) continue;
      const cout = (x.l.portee || y.l.portee ? Math.hypot(x.cout - COUT[x.l.genre] * d, y.cout - COUT[y.l.genre] * d) : distance(q, p)) + (COUT[x.l.genre] + COUT[y.l.genre]) * d;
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
    r = estEnMurs(m)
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
  return contreUnMur(autour, point, h, l, options.distance) ?? libre;
}
