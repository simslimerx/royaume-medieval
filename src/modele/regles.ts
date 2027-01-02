import { type ExterieurPose as DefPose, ficheExterieur } from '../donnees/exterieur';
import type { EtatJeu, ExterieurPose, MeublePose, Terrain, TracePose } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import { type Boite, polygoneRegulier } from '../rendu/formes';
import { SOLS } from '../carte/contrat';
import { MEUBLES } from '../donnees/meubles';
import { boiteMaison, contoursMonde, poseMonde, tailleMeuble } from './etat';
import { batisAutour, elargir, maisonsAutour, meublesDehorsAutour, objetsAutour, tracesAutour } from './index-spatial';
import { type Trait, contoursFermes, croise, estAjoure, mursLibres, mursObstacles } from './murs-monde';
import { LIEU_PROTEGE, PHRASES_SAUVAGES, carteDe, chezSoi, gene, lieuxDe, maisonsPres, rayonSauvage, sauvagesPres, zoneLieu, zoneSauvage } from './monde';
import { sortie } from './ponts';
import { aire, boite, contient, cote, croix, distance, distancePolygone, enfoncement, intersection, largeurMin, moins, penetration, plus, projeter, rectangle, scalaire, segmentDans, versMonde } from './geometrie';
import { type PlanMaison, TOLERANCE, estConvexe, placerOuvertures } from './plan';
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
  chezSoi: 'La pièce sort de ton terrain.',
  objetDehors: 'Cet objet sort de ton terrain.',
  objet: 'Un autre objet occupe déjà cette place.',
  abord: 'Il n’y aurait pas la place de se tenir à côté : laisse un mètre libre.',
  porte: 'Cet objet boucherait la porte : laisse un mètre libre devant.',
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
/** Il garde sa place pour lui : un grand objet, ou un atelier dont on se sert debout, même petit (`seul`). Deux objets de cette sorte ne se chevauchent pas. */
const estSeul = (type: string): boolean => !!(ficheExterieur(type) as { seul?: boolean } | undefined)?.seul;
const tientSaPlace = (e: Place): boolean => estGrand(e) || (estSeul(e.type) && !!tailleObjet(e));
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

/** Ce dont une partie pend au-dessus de l'eau : seul le reste, dans son repère, doit être sur la terre ferme et chez soi. */
const AU_SEC: Readonly<Record<string, { x: number; l: number; h: number }>> = { moulin_eau: { x: -0.6, l: 3.8, h: 3.8 } };
/** La partie d'un tel objet qui touche terre ; null : c'est un objet comme les autres. */
export function partieAuSec(e: Place): Vec[] | null {
  const s = AU_SEC[e.type];
  const a = e.angle ?? 0;
  return s ? rectangle(e.x + s.x * Math.cos(a), e.y + s.x * Math.sin(a), s.l, s.h, a) : null;
}
/** Emprise d'un objet du dehors qui doit être chez soi : son rectangle au jeu près, ou son pied. */
function solOccupe(e: ExterieurPose): Vec[] {
  const sec = partieAuSec(e);
  if (sec) return sec;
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
  const r = sortie(etat, x.trace);
  return r && (r.zone ?? x.trace.trace);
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
      if (s) return { raison: RAISONS.trace, zone: s };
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
  // Un atelier ou un rangement de minéraux n'en touche pas un autre ; les anciens objets gardent leur jeu.
  const seul = estSeul(e.type);
  if (voisinsGrands(etat, e).some((v) => (seul || estSeul(v.type) ? penetration(empriseObjet(v)!, emprise).profondeur > TOLERANCE : mord(empriseObjet(v)!, emprise)))) return { raison: RAISONS.objet, zone: emprise };
  if (tientSaPlace(e) && meublesDehorsAutour(etat, boiteDe(emprise)).some((m) => MEUBLES[m.type]?.seul && m.maisonId === null && penetration(empriseMeuble(m), emprise).profondeur > TOLERANCE)) return { raison: RAISONS.objet, zone: emprise };
  if (estGrand(e)) { const nature = fauteNature(etat, solOccupe(e)); if (nature) return nature; }
  if (fermeraitUnAbord(etat, e)) return { raison: RAISONS.abord, zone: emprise };
  return boucheraitLaPorte(etat, e) ? { raison: RAISONS.porte, zone: emprise } : null;
}
const voisinsGrands = (etat: EtatJeu, e: ExterieurPose): ExterieurPose[] => (tientSaPlace(e) ? objetsAutour(etat, boite([e])).filter((x) => x.id !== e.id && tientSaPlace(x)) : []);
export const empriseMeuble = (m: MeublePose): Vec[] => { const t = tailleMeuble(m); return rectangle(m.x, m.y, t.l, t.h, m.angle); };

// ───────────── La place de se tenir à côté ─────────────

/** À cette distance de tout ce qui gêne d'un objet, on peut le bâtir et s'en servir (m) : comme `posteDeTravail`, dans la simulation. */
const ABORD = 1.1;
const FERMES: ReadonlySet<number> = new Set([SOLS.indexOf('eau'), SOLS.indexOf('montagne')]);
/**
 * Peut-on se tenir à `portee` de ce point, et en repartir ? Par cases d'un mètre, comme les gens marchent : ni dans un objet, ni dans une maison, ni dans
 * l'eau, et sans mur entre les deux. `objets` : ceux des alentours, bâtis ou non.
 */
function abordable(etat: EtatJeu, o: Vec, portee: number, objets: readonly ExterieurPose[]): boolean {
  const large = portee + 4;
  const zone = { x0: o.x - large, y0: o.y - large, x1: o.x + large, y1: o.y + large };
  const emprises = objets.flatMap((x) => { const c = empriseObjet(x); return c && distance(x, o) < large + rayonGenant(x) ? [c] : []; });
  const pieces = maisonsAutour(etat, zone, 1).flatMap(contoursFermes);
  const murs: (readonly [Vec, Vec])[] = [...pieces.flatMap((c) => c.map((p, i) => [p, c[(i + 1) % c.length]!] as const)), ...mursAutour(etat, o, large)];
  const { carte, terrain } = etat;
  const rochers = carte ? sauvagesPres(etat, zone).filter((s) => s.sorte === 'rocher') : [];
  const connues = new Map<string, boolean>();
  const libre = (x: number, y: number): boolean => {
    const cle = `${x},${y}`;
    let r = connues.get(cle);
    if (r === undefined) {
      const p = { x: x + 0.5, y: y + 0.5 };
      r = x >= 0 && y >= 0 && x < terrain.largeur && y < terrain.hauteur && !(carte && FERMES.has(carteDe(etat)!.sols[y * carteDe(etat)!.cote + x]!)) && ![...emprises, ...pieces].some((c) => contient(c, p)) && !rochers.some((s) => distance(s, p) < rayonSauvage(s));
      connues.set(cle, r);
    }
    return r;
  };
  const passe = (a: Vec, b: Vec): boolean => !murs.some(([c, d]) => croise(a, b, c, d));
  const vues = new Map<string, Vec>();
  for (let y = Math.floor(o.y - portee); y <= o.y + portee; y++) for (let x = Math.floor(o.x - portee); x <= o.x + portee; x++) {
    const p = { x: x + 0.5, y: y + 0.5 };
    if (distance(p, o) <= portee && libre(x, y) && passe(p, o)) vues.set(`${x},${y}`, { x, y });
  }
  // Une poche fermée de tous côtés ne compte pas : il faut pouvoir en sortir.
  for (const c of vues.values()) {
    if (Math.max(Math.abs(c.x + 0.5 - o.x), Math.abs(c.y + 0.5 - o.y)) > portee + 2) return true;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const v = { x: c.x + dx, y: c.y + dy };
      if (!vues.has(`${v.x},${v.y}`) && libre(v.x, v.y) && passe({ x: c.x + 0.5, y: c.y + 0.5 }, { x: v.x + 0.5, y: v.y + 0.5 })) vues.set(`${v.x},${v.y}`, v);
    }
  }
  return false;
}
const porteeDe = (e: ExterieurPose): number => rayonGenant(e) + ABORD;
/** Posé là, n'aurait-il plus de côté libre, ou en ôterait-il le dernier à un voisin ? */
function fermeraitUnAbord(etat: EtatJeu, e: ExterieurPose): boolean {
  if (!tientSaPlace(e)) return false;
  const autour = objetsAutour(etat, elargir(boite([e]), 6)).filter((x) => x.id !== e.id);
  const avec = [...autour, e];
  if (!abordable(etat, e, porteeDe(e), avec)) return true;
  return autour.some((x) => tientSaPlace(x) && distance(x, e) < porteeDe(x) + rayonGenant(e) + 1 && !abordable(etat, x, porteeDe(x), avec) && abordable(etat, x, porteeDe(x), autour))
    || meublesDehorsAutour(etat, boite([e])).some((m) => { const p = porteeMeuble(m); return !!MEUBLES[m.type]?.seul && m.maisonId === null && distance(m, e) < p + rayonGenant(e) + 1 && !abordable(etat, m, p, avec) && abordable(etat, m, p, autour); });
}
/** Au plus près d'une porte, dehors (m), et à quelle distance de là on doit pouvoir poser le pied : ce que demande le passage d'une porte (`liensDe`, dans la simulation). */
const SEUIL = { devant: 0.45, portee: 1 };
/** Juste devant chacune de ses portes sur le dehors, où l'on doit pouvoir poser le pied. `pieces` : les pièces fermées d'alentour. */
function seuilsDehors(h: PlanMaison, pieces: readonly (readonly Vec[])[]): Vec[] {
  const o = versMonde(h, { x: 0, y: 0 });
  return placerOuvertures(h).filter((x) => x.ouverture.type === 'porte').flatMap((x) => {
    const [c, n] = [versMonde(h, x.centre), versMonde(h, x.segment.normale)];
    return [1, -1].map((s) => ({ x: c.x + (n.x - o.x) * s * SEUIL.devant, y: c.y + (n.y - o.y) * s * SEUIL.devant }));
  }).filter((p) => !pieces.some((c) => contient(c, p)));
}
/** Posé là, enfermerait-il les gens d'une maison ? Il prend le devant de sa dernière porte sur le dehors. */
function boucheraitLaPorte(etat: EtatJeu, e: ExterieurPose): boolean {
  const pres = rayonGenant(e) + SEUIL.devant + SEUIL.portee + 3;
  const maisons = maisonsAutour(etat, boite([e]), pres);
  if (!maisons.length) return false;
  const pieces = maisons.flatMap(contoursFermes);
  const objets = objetsAutour(etat, elargir(boite([e]), pres + 6)).filter((x) => x.id !== e.id);
  return maisons.some((h) => {
    const seuils = seuilsDehors(h, pieces);
    // Le plus souvent, il est loin de toutes : rien à chercher.
    if (!seuils.some((p) => distance(p, e) < pres)) return false;
    const libre = (l: readonly ExterieurPose[]): boolean => seuils.some((p) => abordable(etat, p, SEUIL.portee, l));
    return !libre([...objets, e]) && libre(objets);
  });
}
/** L'objet qui, à lui seul, bouche la sortie de cette maison ; null : c'est autre chose, ou plusieurs. `porte` : où elle donne dehors. */
export function boucheLaPorte(etat: EtatJeu, h: PlanMaison): { objet: ExterieurPose | null; porte: Vec | null } {
  const autour = elargir(boite(contoursFermes(h).flat()), 8);
  const seuils = seuilsDehors(h, maisonsAutour(etat, autour, 0).flatMap(contoursFermes));
  const objets = objetsAutour(etat, autour);
  const libre = (l: readonly ExterieurPose[]): boolean => seuils.some((p) => abordable(etat, p, SEUIL.portee, l));
  const loin = (e: ExterieurPose): number => Math.min(...seuils.map((p) => distance(p, e)));
  const objet = seuils.length && !libre(objets) ? [...objets].sort((x, y) => loin(x) - loin(y)).find((e) => libre(objets.filter((x) => x !== e))) : undefined;
  return { objet: objet ?? null, porte: seuils[0] ?? null };
}
const porteeMeuble = (m: MeublePose): number => { const t = tailleMeuble(m); return Math.hypot(t.l, t.h) / 2 + 1; };
/** Un meuble qui se tient `seul`, posé à l'air libre ou dans une maison : ni dans un objet, ni dans un autre meuble de cette sorte, et avec un côté libre. */
export function geneMeubleSeul(etat: EtatJeu, m: MeublePose, p: Vec & { angle: number }): Faute | null {
  if (!MEUBLES[m.type]?.seul) return null;
  const t = tailleMeuble(m);
  const zone = rectangle(p.x, p.y, t.l, t.h, p.angle);
  const autres = etat.meubles.filter((x) => x.id !== m.id && MEUBLES[x.type]?.seul).map((x) => { const q = poseMonde(etat, x); const u = tailleMeuble(x); return rectangle(q.x, q.y, u.l, u.h, q.angle); });
  if (autres.some((c) => penetration(c, zone).profondeur > TOLERANCE)) return { raison: 'Un autre meuble occupe déjà cette place.', zone };
  if (batisAutour(etat, boiteDe(zone), 1).some((h) => contoursMonde(h).some((c) => contient(c, p)))) return null;
  const objets = objetsAutour(etat, elargir(boite([p]), 6));
  if (objets.some((x) => tientSaPlace(x) && penetration(empriseObjet(x)!, zone).profondeur > TOLERANCE)) return { raison: RAISONS.objet, zone };
  return abordable(etat, p, porteeMeuble(m), objets) ? null : { raison: RAISONS.abord, zone };
}

export const fauteExterieur = (etat: EtatJeu, e: ExterieurPose): Faute | null => fauteEmprise(etat, e) ?? fautePied(etat, e);

/** Place franche : rien ne gêne, l'objet entier est sur le terrain et ne touche aucun autre grand objet, sans profiter du jeu. */
export function placeFranche(etat: EtatJeu, e: ExterieurPose): boolean {
  const c = empriseObjet(e);
  if (fauteExterieur(etat, e)) return false;
  return !c || (c.every((p) => dansTerrain(etat.terrain, p)) && !voisinsGrands(etat, e).some((v) => penetration(empriseObjet(v)!, c).profondeur > EPS));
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
/** Entre deux rangs de vigne côte à côte (m), au moins. */
const ENTRE_RANGS = 0.7;
/** Ce point d'un trait de `a` vers `b` longe-t-il l'un de ces rangs de vigne, trop près et entre ses deux bouts ? Le croiser ou le prolonger n'est pas le longer. */
export function longeUnRang(p: Vec, a: Vec, b: Vec, rangs: readonly (readonly [Vec, Vec])[]): boolean {
  return rangs.some(([c, d]) => {
    const cd = moins(d, c);
    if (Math.abs(croix(moins(b, a), cd)) >= 0.5 * distance(a, b) * distance(c, d)) return false;
    const k = scalaire(moins(p, c), cd);
    return k > 1e-6 && k < scalaire(cd, cd) - 1e-6 && projeter(p, c, d).d < ENTRE_RANGS;
  });
}
/**
 * Deux rangs de vigne ne partagent pas la même terre : ni l'un sur l'autre, ni collés, ni un rang revenu sur lui-même. Ils peuvent se croiser, ou se suivre
 * bout à bout. Ce qui était déjà tracé n'est pas rejugé : on peut toujours allonger un vieux rang trop serré.
 */
function vigneSurVigne(etat: EtatJeu, t: Pick<TracePose, 'trace' | 'ferme'> & { id?: string }): Vec[] {
  const siens = segmentsTrace(t);
  const autres = tracesAutour(etat, elargir(boite(t.trace), 1)).filter((x) => x.type === 'rang_vigne' && x.id !== t.id).flatMap(segmentsTrace);
  const avant = etat.traces.filter((x) => x.id === t.id).flatMap(segmentsTrace);
  const pres = (p: Vec, q: Vec): boolean => distance(p, q) < 0.01;
  const serres: Vec[] = [];
  siens.forEach(([a, b], i) => {
    // Ce trait-là était déjà tracé ; un trait neuf qui revient dessus, lui, se juge.
    if (avant.some(([c, d]) => (pres(a, c) && pres(b, d)) || (pres(a, d) && pres(b, c)))) return;
    const n = Math.max(1, Math.ceil(distance(a, b) / 0.2));
    for (let k = 0; k < n; k++) {
      const p = plus(a, { x: ((b.x - a.x) * (k + 0.5)) / n, y: ((b.y - a.y) * (k + 0.5)) / n });
      if (longeUnRang(p, a, b, [...autres, ...siens.filter((_, j) => j !== i)])) serres.push(p);
    }
  });
  // Un frôlement ne compte pas.
  return serres.length > 1 ? serres : [];
}
export function fauteTrace(etat: EtatJeu, t: Pick<TracePose, 'type' | 'trace' | 'ferme'> & { id?: string }, relu = false): Faute | null {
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
  const hors = sortie(etat, t);
  if (hors) return hors;
  const serres = t.type === 'rang_vigne' && !relu ? vigneSurVigne(etat, t) : [];
  if (serres.length) return { raison: 'Une vigne pousse déjà là : laisse un mètre entre deux rangs.', zone: serres };
  const lieu = lieuxDe(etat).find((l) => segmentsTrace(t).some(([a, b]) => projeter(l, a, b).d < l.rayon - JEU_OBJET));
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
