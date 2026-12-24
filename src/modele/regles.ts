import { type ExterieurPose as DefPose, ficheExterieur } from '../donnees/exterieur';
import type { EtatJeu, ExterieurPose, MeublePose, Terrain, TracePose } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import { type Boite, polygoneRegulier } from '../rendu/formes';
import { boiteMaison, contoursMonde, tailleMeuble } from './etat';
import { batisAutour, maisonsAutour, objetsAutour, tracesAutour } from './index-spatial';
import { type Trait, contoursFermes, croise, estAjoure, mursLibres, mursObstacles } from './murs-monde';
import { LIEU_PROTEGE, PHRASES_SAUVAGES, chezSoi, gene, lieuxDe, maisonsPres, rayonSauvage, sauvagesPres, zoneLieu, zoneSauvage } from './monde';
import { estRoute, examinerTrace } from './ponts';
import { aire, boite, cote, croix, distance, distancePolygone, enfoncement, intersection, largeurMin, moins, penetration, plus, projeter, rectangle, scalaire, segmentDans } from './geometrie';
import { type PlanMaison, TOLERANCE, estConvexe } from './plan';
import type { Faute } from './resultat';

/** Limites de construction. Elles ne bloquent que ce qui serait impossible ou visiblement absurde. */

/** Largeur minimale d'une pièce, dans tous les sens (m). */
export const LARGEUR_MIN = 1;
/** Surface minimale d'une pièce (m²). */
export const SURFACE_MIN = 2;
/** Longueur minimale d'une arête (m) : un pan coupé peut être plus court que la pièce n'est large. */
export const ARETE_MIN = 0.4;
/** Angle intérieur minimal d'un coin (radians). */
export const ANGLE_MIN = Math.PI / 6;
/** Une clôture peut entrer d'autant dans une maison (l'épaisseur du mur, à peu près). */
const JEU_TRACE = 0.3;
/** Un objet du dehors peut dépasser d'autant du terrain, entrer d'autant dans une maison ou dans un autre grand objet. */
export const JEU_OBJET = 0.35;
/** À partir de cette longueur (m), un objet du dehors est « grand » : deux grands objets ne se chevauchent pas. */
export const GRAND_OBJET = 2;
/** Un meuble peut mordre d'autant sur l'axe d'un mur. */
const JEU_MEUBLE = 0.05;
const EPS = 1e-6;

export const RAISONS = {
  terrain: 'La pièce sort du terrain.',
  convexe: 'Ce coin rentrerait dans la pièce : une pièce n’a pas de creux. Pour une maison en L, accole deux pièces.',
  petite: 'Une pièce doit faire au moins 1 m de large.',
  surface: 'Une pièce doit faire au moins 2 m².',
  arete: 'Ce mur serait trop court.',
  aigu: 'Ce coin serait trop pointu.',
  voisine: 'Cette pièce chevaucherait la pièce voisine.',
  maison: 'Cette maison chevaucherait la maison voisine.',
  arbre: 'Un arbre ou un objet se trouve à cet endroit.',
  trace: 'Une clôture passe à cet endroit.',
  route: 'Une route passe à cet endroit.',
  chezSoi: 'La pièce sort de ton terrain.',
  objetDehors: 'Cet objet sort de ton terrain.',
  objet: 'Un autre objet occupe déjà cette place.',
} as const;

export const dansTerrain = (t: Terrain, p: Vec, marge = 0): boolean =>
  p.x >= marge - EPS && p.y >= marge - EPS && p.x <= t.largeur - marge + EPS && p.y <= t.hauteur - marge + EPS;

export const borner = (t: Terrain, p: Vec, marge = 0): Vec => ({
  x: Math.max(marge, Math.min(t.largeur - marge, p.x)),
  y: Math.max(marge, Math.min(t.hauteur - marge, p.y)),
});

/** Décalage qui ramène des points dans le terrain (nul s'ils y sont). */
export function ramener(t: Terrain, points: readonly Vec[]): Vec {
  const b = boite(points);
  const axe = (min: number, max: number, taille: number): number => (min < 0 ? -min : max > taille ? Math.max(-min, taille - max) : 0);
  return { x: axe(b.x0, b.x1, t.largeur), y: axe(b.y0, b.y1, t.hauteur) };
}

/** Vrai si le contour se recoupe lui-même : un mur est passé de l'autre côté d'un autre. */
export function seCroise(contour: readonly Vec[]): boolean {
  const n = contour.length;
  const cotes = contour.map((a, i) => [a, contour[(i + 1) % n]!] as const);
  const cote = (a: Vec, b: Vec, p: Vec): number => croix(moins(b, a), moins(p, a));
  return cotes.some(([a, b], i) => cotes.some(([c, d], j) => {
    if (j <= i + 1 || (i === 0 && j === n - 1)) return false;
    return cote(a, b, c) * cote(a, b, d) < 0 && cote(c, d, a) * cote(c, d, b) < 0;
  }));
}

/** Vérifie la forme d'une pièce (contour dans n'importe quel repère ; la zone est rendue dans le même). */
export function fauteDeForme(contour: readonly Vec[]): Faute | null {
  const n = contour.length;
  const zone = [...contour];
  if (n < 3) return { raison: RAISONS.convexe, zone };
  // Un trait plat est « trop petit », pas « creux ».
  if (Math.abs(aire(contour)) < EPS) return { raison: RAISONS.petite, zone };
  if (!estConvexe(contour)) return { raison: RAISONS.convexe, zone };
  const s = Math.sign(aire(contour));
  let tour = 0;
  let pointu: Vec | null = null;
  for (let i = 0; i < n; i++) {
    const u = moins(contour[(i + 1) % n]!, contour[i]!);
    const v = moins(contour[(i + 2) % n]!, contour[(i + 1) % n]!);
    const virage = Math.atan2(croix(u, v) * s, scalaire(u, v));
    tour += virage;
    if (virage > Math.PI - ANGLE_MIN + EPS) pointu = contour[(i + 1) % n]!;
  }
  // Un contour qui fait deux tours sur lui-même (étoile) n'a que des virages du même côté, mais n'est pas une pièce.
  if (Math.abs(tour - 2 * Math.PI) > 0.01) return { raison: RAISONS.convexe, zone };
  if (largeurMin(contour) < LARGEUR_MIN - EPS) return { raison: RAISONS.petite, zone };
  if (Math.abs(aire(contour)) < SURFACE_MIN - EPS) return { raison: RAISONS.surface, zone };
  if (pointu) return { raison: RAISONS.aigu, zone: [pointu] };
  for (let i = 0; i < n; i++) {
    const c = cote(contour, i);
    if (c.l < ARETE_MIN - EPS) return { raison: RAISONS.arete, zone: [c.a, c.b] };
  }
  return null;
}

/** Rayon de ce qui gêne vraiment au pied d'un objet d'extérieur. */
export function rayonPied(e: Pick<ExterieurPose, 'type' | 'echelle'>): number {
  const f = ficheExterieur(e.type) as DefPose;
  return (f.rayonPied ?? f.rayon * 0.6) * (e.echelle ?? 1);
}
/** Objet qui se fixe à un mur (enseigne, lanterne murale) : une maison ne le gêne pas, elle le porte. */
export const estMural = (type: string): boolean => !!(ficheExterieur(type) as { contreMur?: boolean } | undefined)?.contreMur;
export const rayonTotal = (e: Pick<ExterieurPose, 'type' | 'echelle'>): number => (ficheExterieur(e.type) as DefPose).rayon * (e.echelle ?? 1);

/** Rejet rapide : deux ensembles de points sont-ils loin l'un de l'autre, à en juger par leurs boîtes (gardées en mémoire) ? */
const boites = new WeakMap<readonly Vec[], Boite>();
const boiteDe = (c: readonly Vec[]): Boite => {
  let b = boites.get(c);
  if (!b) boites.set(c, (b = boite(c)));
  return b;
};
const loin = (contour: readonly Vec[], points: readonly Vec[], marge: number): boolean => {
  const a = boiteDe(contour);
  const b = boiteDe(points);
  return Math.max(a.x0 - b.x1, b.x0 - a.x1, a.y0 - b.y1, b.y0 - a.y1) > marge;
};

export const eloignes = (a: readonly Vec[], b: readonly Vec[]): boolean => loin(a, b, 0);

export const touchePied = (contour: readonly Vec[], e: ExterieurPose): boolean => toucheRond(contour, e, rayonPied(e));
const toucheRond = (contour: readonly Vec[], e: Vec, rayon: number): boolean => {
  const r = rayon - TOLERANCE;
  const a = boiteDe(contour);
  if (e.x < a.x0 - r || e.x > a.x1 + r || e.y < a.y0 - r || e.y > a.y1 + r) return false;
  return distancePolygone(contour, e) < r;
};

type Place = Pick<ExterieurPose, 'type' | 'x' | 'y' | 'angle' | 'echelle'>;

/** Longueur et profondeur au sol d'un objet du dehors ; null pour un arbre (sa couronne surplombe) ou un objet fixé à un mur. */
export function tailleObjet(e: Pick<ExterieurPose, 'type' | 'echelle'>): { l: number; h: number } | null {
  const f = ficheExterieur(e.type) as (DefPose & { l?: number; h?: number; contreMur?: boolean }) | undefined;
  if (!f?.l || !f.h || f.contreMur) return null;
  const k = e.echelle ?? 1;
  return { l: f.l * k, h: f.h * k };
}

const emprises = new WeakMap<Place, Vec[] | null>();
/** Rectangle qu'occupe un objet du dehors, tourné avec lui ; null s'il n'a pas de dimensions (voir `tailleObjet`). */
export function empriseObjet(e: Place): Vec[] | null {
  let res = emprises.get(e);
  if (res === undefined) {
    const t = tailleObjet(e);
    emprises.set(e, (res = t && rectangle(e.x, e.y, t.l, t.h, e.angle)));
  }
  return res;
}
/** Objet du dehors d'au moins `GRAND_OBJET` mètres de long : il compte par son rectangle, pas par son pied. */
export const estGrand = (e: Place): boolean => {
  const t = tailleObjet(e);
  return !!t && Math.max(t.l, t.h) >= GRAND_OBJET - EPS;
};
/** Rayon du cercle qui contient tout ce qui gêne d'un objet. */
export function rayonGenant(e: ExterieurPose): number {
  const t = tailleObjet(e);
  return Math.max(rayonPied(e), t ? Math.hypot(t.l, t.h) / 2 : 0);
}
export const mord = (a: readonly Vec[], b: readonly Vec[]): boolean => !loin(a, b, -JEU_OBJET) && penetration(a, b).profondeur > JEU_OBJET;

/** Segments d'un tracé, y compris celui qui le ferme. */
export function segmentsTrace(t: Pick<TracePose, 'trace' | 'ferme'>): [Vec, Vec][] {
  const res = t.trace.slice(1).map((p, i): [Vec, Vec] => [t.trace[i]!, p]);
  if (t.ferme && t.trace.length > 2) res.push([t.trace[t.trace.length - 1]!, t.trace[0]!]);
  return res;
}

export function traverse(contour: readonly Vec[], t: Pick<TracePose, 'trace' | 'ferme'>): [Vec, Vec] | null {
  if (loin(contour, t.trace, 0)) return null;
  for (const [a, b] of segmentsTrace(t)) {
    const s = segmentDans(contour, a, b, JEU_TRACE);
    if (s) return s;
  }
  return null;
}

// ───────────────────────────── Sur la carte ─────────────────────────────

/** Emprise d'un objet du dehors qui doit être chez soi : son rectangle au jeu près, ou son pied. */
function solOccupe(e: ExterieurPose): Vec[] {
  const t = tailleObjet(e);
  const r = Math.max(0.05, rayonPied(e) - TOLERANCE);
  if (!t || Math.min(t.l, t.h) < 2 * JEU_OBJET + 0.1) return polygoneRegulier(e.x, e.y, r, 8, Math.PI / 8);
  return rectangle(e.x, e.y, t.l - 2 * JEU_OBJET, t.h - 2 * JEU_OBJET, e.angle);
}

/** Ce qui, d'une chose posée, n'est pas sur son terrain ; null si tout va bien (toujours, en Atelier). */
export function horsDeChezSoi(etat: EtatJeu, x: { maison?: PlanMaison; objet?: ExterieurPose; meuble?: MeublePose; trace?: TracePose }): Vec[] | null {
  if (!etat.carte) return null;
  if (x.maison) return contoursMonde(x.maison).find((c) => !chezSoi(etat, c)) ?? mursLibres(x.maison).find(([a, b]) => !murChezSoi(etat, a, b))?.slice() ?? null;
  if (x.objet && estMural(x.objet.type)) return null;
  if (x.objet) return chezSoi(etat, solOccupe(x.objet)) ? null : (empriseObjet(x.objet) ?? solOccupe(x.objet));
  if (x.meuble) {
    const { l, h } = tailleMeuble(x.meuble);
    const c = noyau(x.meuble, x.meuble.angle, l, h);
    return chezSoi(etat, c) ? null : c;
  }
  if (!x.trace) return null;
  const r = examinerTrace(etat, x.trace);
  return 'ponts' in r ? null : (r.zone ?? x.trace.trace);
}

/** Un mur droit est-il chez soi d'un bout à l'autre ? Par petits bouts : un trait posé juste sur la limite n'a pas d'épaisseur. */
export function murChezSoi(etat: EtatJeu, a: Vec, b: Vec): boolean {
  if (!etat.carte) return true;
  const pas = Math.max(1, Math.ceil(distance(a, b) * 2));
  const en = (t: number): Vec => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  return Array.from({ length: pas }, (_, k) => chezSoi(etat, [en(k / pas), en((k + 1) / pas)])).every(Boolean);
}
const MUR_LA = 'Il y a un mur à cet endroit.';
const POTEAUX_LA = 'Il y a des poteaux à cet endroit.';
const arbre = (e: ExterieurPose): boolean => ficheExterieur(e.type)?.categorie === 'arbre';
const mursAutour = (etat: EtatJeu, c: Vec, r: number): Trait[] => batisAutour(etat, boite([c]), r + 1).flatMap(mursObstacles);

/** Ce que la nature interdit sous un contour convexe : arbres et rochers sauvages, lieux à découvrir. */
export function fauteNature(etat: EtatJeu, contour: readonly Vec[]): Faute | null {
  if (!etat.carte) return null;
  const s = sauvagesPres(etat, boiteDe(contour)).find((x) => gene(x) && toucheRond(contour, x, rayonSauvage(x)));
  if (s) return { raison: PHRASES_SAUVAGES[s.sorte], zone: zoneSauvage(s) };
  const lieu = lieuxDe(etat).find((x) => toucheRond(contour, x, x.rayon));
  return lieu ? { raison: LIEU_PROTEGE, zone: zoneLieu(lieu) } : null;
}

/**
 * Vérifie les pièces `touchees` (identifiants) d'un ensemble de maisons : terrain, forme, chevauchements, arbres, clôtures.
 * Les autres pièces ne servent que d'obstacles : un défaut ancien ailleurs ne bloque jamais un geste.
 * `tolerance` : chevauchement accepté (m). `rigide` : simple déplacement, la forme n'a pas à être revue.
 */
export function verifierPieces(etat: EtatJeu, maisons: readonly PlanMaison[], touchees: ReadonlySet<string>, tolerance = TOLERANCE, rigide = false): Faute | null {
  const cibles = maisons.filter((m) => m.pieces.some((p) => touchees.has(p.id)));
  if (!cibles.length) return null;
  // Seules les maisons proches comptent : sur la carte, il y en a des centaines.
  const zone = boite(cibles.flatMap((m) => { const b = boiteMaison(m); return [{ x: b.x0, y: b.y0 }, { x: b.x1, y: b.y1 }]; }));
  const toutes = maisonsPres(maisons, zone, 1).flatMap((m) => contoursMonde(m).map((contour, i) => ({ contour, id: m.pieces[i]!.id, maison: m.id })));
  const actives = toutes.filter((p) => touchees.has(p.id));
  for (const { contour } of actives) {
    const dehors = contour.filter((p) => !dansTerrain(etat.terrain, p));
    if (dehors.length) return { raison: RAISONS.terrain, zone: contour };
    if (!chezSoi(etat, contour)) return { raison: RAISONS.chezSoi, zone: [...contour] };
    const f = rigide ? null : fauteDeForme(contour);
    if (f) return f;
  }
  for (const p of actives) {
    for (const q of toutes) {
      if (q.id === p.id || (touchees.has(q.id) && q.id < p.id)) continue;
      if (loin(p.contour, q.contour, -tolerance)) continue;
      if (penetration(p.contour, q.contour).profondeur > tolerance) {
        return { raison: q.maison === p.maison || actives.length === 1 ? RAISONS.voisine : RAISONS.maison, zone: intersection(p.contour, q.contour) };
      }
    }
    for (const e of objetsAutour(etat, boiteDe(p.contour))) {
      if (!estMural(e.type) && touchePied(p.contour, e)) return { raison: RAISONS.arbre, zone: empriseObjet(e) ?? polygoneRegulier(e.x, e.y, rayonPied(e), 12) };
      const emprise = empriseObjet(e);
      if (!emprise || !mord(p.contour, emprise)) continue;
      // Ils se chevauchaient déjà (ancienne partie) : ce geste n'y est pour rien, et il faut pouvoir les séparer.
      const deja = etat.maisons.some((m) => m.pieces.some((x, i) => x.id === p.id && mord(contoursMonde(m)[i]!, emprise)));
      if (!deja) return { raison: RAISONS.arbre, zone: emprise };
    }
    for (const t of tracesAutour(etat, boiteDe(p.contour))) {
      const s = traverse(p.contour, t);
      if (s) return { raison: estRoute(t.type) ? RAISONS.route : RAISONS.trace, zone: s };
    }
    const nature = fauteNature(etat, p.contour);
    if (nature) return nature;
  }
  return null;
}

/** Le pied d'un objet d'extérieur reste sur le terrain et hors des pièces fermées ; sous une halle, il est dehors. */
function fautePied(etat: EtatJeu, e: ExterieurPose): Faute | null {
  const r = rayonPied(e);
  const zone = polygoneRegulier(e.x, e.y, r, 12);
  if (!dansTerrain(etat.terrain, e, r)) return { raison: 'Cet objet sort du terrain.', zone };
  if (estMural(e.type)) return null;
  const maisons = maisonsAutour(etat, boite([e]), r + 1);
  for (const m of maisons) for (const c of contoursFermes(m)) if (touchePied(c, e)) return { raison: 'Il y a une maison à cet endroit.', zone };
  if (arbre(e) && maisons.some((m) => contoursMonde(m).some((c) => touchePied(c, e)))) return { raison: 'Un arbre ne pousse pas sous un toit.', zone };
  const mur = mursAutour(etat, e, r).find(([a, b]) => projeter(e, a, b).d < r - TOLERANCE);
  if (mur) return { raison: estAjoure(mur) ? POTEAUX_LA : MUR_LA, zone };
  if (!etat.carte) return null;
  if (horsDeChezSoi(etat, { objet: e })) return { raison: RAISONS.objetDehors, zone: empriseObjet(e) ?? zone };
  // On ne pose rien EN PLEIN sur un arbre ou un rocher sauvage ; à côté, si.
  const s = sauvagesPres(etat, boite([e])).find((x) => gene(x) && distance(x, e) < rayonSauvage(x));
  if (s) return { raison: PHRASES_SAUVAGES[s.sorte], zone: zoneSauvage(s) };
  const lieu = lieuxDe(etat).find((x) => distance(x, e) < x.rayon + r - JEU_OBJET);
  return lieu ? { raison: LIEU_PROTEGE, zone: zoneLieu(lieu) } : null;
}

/** L'emprise entière tient sur le terrain, hors des maisons et des autres grands objets, à `JEU_OBJET` près. */
export function fauteEmprise(etat: EtatJeu, e: ExterieurPose): Faute | null {
  const emprise = empriseObjet(e);
  if (!emprise) return null;
  if (emprise.some((p) => !dansTerrain(etat.terrain, p, -JEU_OBJET))) return { raison: 'Cet objet sort du terrain.', zone: emprise };
  if (horsDeChezSoi(etat, { objet: e })) return { raison: RAISONS.objetDehors, zone: emprise };
  if (maisonsAutour(etat, boiteDe(emprise), 1).some((m) => contoursFermes(m).some((c) => mord(c, emprise)))) return { raison: 'Il y a une maison à cet endroit.', zone: emprise };
  const mur = mursAutour(etat, e, rayonGenant(e)).find(([a, b]) => segmentDans(emprise, a, b, JEU_OBJET));
  if (mur) return { raison: estAjoure(mur) ? POTEAUX_LA : MUR_LA, zone: emprise };
  if (voisinsGrands(etat, e).some((c) => mord(c, emprise))) return { raison: RAISONS.objet, zone: emprise };
  return estGrand(e) ? fauteNature(etat, solOccupe(e)) : null;
}
const voisinsGrands = (etat: EtatJeu, e: ExterieurPose): Vec[][] => (estGrand(e) ? objetsAutour(etat, boite([e])).filter((x) => x.id !== e.id && estGrand(x)).map((x) => empriseObjet(x)!) : []);

export const fauteExterieur = (etat: EtatJeu, e: ExterieurPose): Faute | null => fauteEmprise(etat, e) ?? fautePied(etat, e);

/** Place franche : rien ne gêne, l'objet entier est sur le terrain et ne touche aucun autre grand objet, sans profiter du jeu. */
export function placeFranche(etat: EtatJeu, e: ExterieurPose): boolean {
  const c = empriseObjet(e);
  if (fauteExterieur(etat, e)) return false;
  return !c || (c.every((p) => dansTerrain(etat.terrain, p)) && !voisinsGrands(etat, e).some((v) => penetration(v, c).profondeur > EPS));
}

/**
 * Position valable la plus proche pour un objet d'extérieur, ou null : son pied s'écarte des maisons, et l'objet entier
 * rentre sur le terrain (sauf si `rentrer` est faux). Une emprise qui gêne encore est un refus : on n'emmène pas une serre ailleurs.
 */
export function calerExterieur(etat: EtatJeu, e: ExterieurPose, rentrer = true): Vec | null {
  let p = calerPied(etat, e);
  if (!p) return null;
  const emprise = rentrer ? empriseObjet({ ...e, ...p }) : null;
  if (emprise) p = plus(p, ramener(etat.terrain, emprise));
  return fauteExterieur(etat, { ...e, ...p }) ? null : p;
}

/** Position la plus proche où le PIED de l'objet ne gêne pas, ou null. C'est tout ce qu'on exige d'une ancienne sauvegarde. */
export function calerPied(etat: EtatJeu, e: ExterieurPose): Vec | null {
  const r = rayonPied(e);
  let p = borner(etat.terrain, e, r);
  for (let k = 0; k < 8; k++) {
    if (!fautePied(etat, { ...e, ...p })) return p;
    for (const c of maisonsAutour(etat, boite([p]), r + 1).flatMap((m) => (arbre(e) ? contoursMonde(m) : contoursFermes(m)))) {
      if (!touchePied(c, { ...e, ...p })) continue;
      const d = enfoncement(c, p);
      const face = c.map((_, i) => cote(c, i)).find((f) => Math.abs(scalaire(moins(p, f.a), f.n) - d) < 1e-9)!;
      p = borner(etat.terrain, plus(p, { x: face.n.x * (r - d), y: face.n.y * (r - d) }), r);
    }
    for (const [a, b] of mursAutour(etat, p, r)) {
      const q = projeter(p, a, b);
      if (q.d >= r - TOLERANCE) continue;
      const l = distance(a, b);
      const u = q.d > 1e-6 ? { x: (p.x - q.point.x) / q.d, y: (p.y - q.point.y) / q.d } : { x: (b.y - a.y) / l, y: (a.x - b.x) / l };
      p = borner(etat.terrain, plus(q.point, { x: u.x * r, y: u.y * r }), r);
    }
  }
  return null;
}

/** `relu` : un tracé d'une sauvegarde, déjà accepté. Il frôlait peut-être l'angle d'une pièce ouverte depuis : ses murs ne le font pas perdre. */
export function fauteTrace(etat: EtatJeu, t: Pick<TracePose, 'type' | 'trace' | 'ferme'>, relu = false): Faute | null {
  const dehors = t.trace.filter((p) => !dansTerrain(etat.terrain, p));
  if (dehors.length) return { raison: 'Le tracé sort du terrain.', zone: dehors };
  for (const m of maisonsAutour(etat, boite(t.trace), 1)) {
    for (const c of contoursFermes(m)) {
      const s = traverse(c, t);
      if (s) return { raison: 'Le tracé traverse une maison.', zone: s };
    }
  }
  // Une clôture peut s'arrêter contre un mur, pas passer au travers ; entre des poteaux, si.
  for (const [a, b] of relu ? [] : batisAutour(etat, boite(t.trace), 1).flatMap(mursObstacles).filter((x) => !estAjoure(x))) {
    const s = segmentsTrace(t).find(([c, d]) => croise(a, b, c, d) && Math.min(projeter(c, a, b).d, projeter(d, a, b).d) > JEU_OBJET);
    if (s) return { raison: 'Le tracé traverse un mur.', zone: s };
  }
  if (!etat.carte) return null;
  const r = examinerTrace(etat, t);
  if (!('ponts' in r)) return r;
  // Une route mène à un lieu à découvrir et peut le traverser ; une clôture, non.
  const lieu = estRoute(t.type) ? undefined : lieuxDe(etat).find((l) => segmentsTrace(t).some(([a, b]) => projeter(l, a, b).d < l.rayon - JEU_OBJET));
  return lieu ? { raison: LIEU_PROTEGE, zone: zoneLieu(lieu) } : null;
}

/** Emprise d'un meuble réduite du jeu accepté. */
export const noyau = (c: Vec, angle: number, l: number, h: number): Vec[] => rectangle(c.x, c.y, Math.max(0.02, l - 2 * JEU_MEUBLE), Math.max(0.02, h - 2 * JEU_MEUBLE), angle);

/** Vrai si le meuble tient dans la pièce sans traverser un mur. */
export const tientDans = (contour: readonly Vec[], c: Vec, angle: number, l: number, h: number): boolean => noyau(c, angle, l, h).every((p) => enfoncement(contour, p) <= EPS);

/** Pousse un meuble vers l'intérieur d'une pièce convexe ; null s'il n'y tient pas. */
export function calerDansPiece(contour: readonly Vec[], centre: Vec, angle: number, l: number, h: number): Vec | null {
  let c = centre;
  const cotes = contour.map((_, i) => cote(contour, i));
  for (let k = 0; k < 40; k++) {
    let bouge = false;
    for (const f of cotes) {
      const d = Math.max(...noyau(c, angle, l, h).map((p) => scalaire(moins(p, f.a), f.n)));
      if (d <= EPS / 2) continue;
      c = { x: c.x - f.n.x * d, y: c.y - f.n.y * d };
      bouge = true;
    }
    if (!bouge) return c;
  }
  return tientDans(contour, c, angle, l, h) ? c : null;
}

/** Vrai si un mur de la pièce passe à travers le meuble (qu'il soit dedans ou dehors). */
export const mordSur = (contour: readonly Vec[], c: Vec, angle: number, l: number, h: number): boolean =>
  penetration(contour, noyau(c, angle, l, h)).profondeur > EPS && !tientDans(contour, c, angle, l, h);

/**
 * Vrai si le meuble est en travers d'un mur : il doit tenir dans une pièce qui contient son centre, ou rester dehors.
 * (Deux pièces accolées peuvent se recouvrir de quelques centimètres : seuls les murs de SA pièce comptent.)
 */
export function enTravers(contours: readonly (readonly Vec[])[], c: Vec, angle: number, l: number, h: number): boolean {
  const siennes = contours.filter((k) => enfoncement(k, c) <= EPS);
  return siennes.length ? !siennes.some((k) => tientDans(k, c, angle, l, h)) : contours.some((k) => mordSur(k, c, angle, l, h));
}

/** Position valable la plus proche pour un meuble (monde), dans la pièce sous son centre ou dehors ; null s'il ne tient pas. */
export function calerMeuble(etat: EtatJeu, centre: Vec, angle: number, l: number, h: number): Vec | null {
  const contours = maisonsAutour(etat, boite([centre]), Math.max(l, h) * 2 + 3).flatMap((m) => contoursMonde(m));
  const piece = contours.find((c) => enfoncement(c, centre) <= 0);
  return piece ? calerDansPiece(piece, centre, angle, l, h) : calerDehors(etat, contours, centre, angle, l, h);
}

/** Pousse un meuble hors des maisons, sans quitter le terrain ; null s'il faudrait l'emmener trop loin. */
export function calerDehors(etat: EtatJeu, contours: readonly (readonly Vec[])[], centre: Vec, angle: number, l: number, h: number): Vec | null {
  const { terrain } = etat;
  const depart = plus(centre, ramener(terrain, rectangle(centre.x, centre.y, l, h, angle)));
  let c = depart;
  const proches = contours.filter((p) => !loin(p, [centre], Math.max(l, h) * 2 + 2));
  for (let k = 0; k < 12; k++) {
    c = plus(c, ramener(terrain, rectangle(c.x, c.y, l, h, angle)));
    let bouge = false;
    for (const p of proches) {
      const { profondeur, sortie } = penetration(p, noyau(c, angle, l, h));
      if (profondeur <= EPS) continue;
      c = plus(c, { x: sortie.x * (1 + 1e-6), y: sortie.y * (1 + 1e-6) });
      bouge = true;
    }
    if (bouge) continue;
    if (!rectangle(c.x, c.y, l, h, angle).every((p) => dansTerrain(terrain, p)) || distance(c, depart) >= Math.max(l, h) + 1) return null;
    const sol = noyau(c, angle, l, h);
    return chezSoi(etat, sol) && !fauteNature(etat, sol) ? c : null;
  }
  return null;
}
