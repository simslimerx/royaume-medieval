import { MURS } from '../donnees/materiaux';
import { ficheExterieur } from '../donnees/exterieur';
import type { EtatJeu, ExterieurPose, MeublePose } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import { contoursMonde, pieceSous, poseMonde, rattacherA, tailleMeuble } from './etat';
import { contient, distance, fois, moins, normaliserAngle, plus, projeter, rectangle, scalaire, segmentDans, versMonde } from './geometrie';
import { facade } from './halles';
import type { Boite } from '../rendu/formes';
import { batisAutour, boitePoint } from './index-spatial';
import { mursMonde } from './murs-monde';
import { estMeubleMural } from './muraux';
import { type PlanMaison, placerOuvertures, segmentsMur } from './plan';
import type { Faute } from './resultat';
import { dansPolygone } from './segments-graphe';
import { estMural, noyau } from './regles';

/**
 * Ce qui tient à un mur (trophée, torche sur support, enseigne, lanterne murale). Sans mur derrière lui, l'objet est décroché : posé par
 * terre là où il était, éteint, jusqu'à ce que le joueur le remette sur un mur, ou que le sien revienne au même endroit. Rien n'est
 * enregistré, c'est sa place qui le dit. Quand on tire un mur, ses objets le suivent.
 */

/** Écart au mur (m) sous lequel un objet y est accroché. */
const JEU = 0.12;
/** On préfère un mur tourné comme l'ancien, même un peu plus loin (m). */
const AUTRE_SENS = 5;

interface Face {
  a: Vec;
  b: Vec;
  /** Vers l'objet. */
  n: Vec;
  demi: number;
  /** Portes, fenêtres et passages de ce mur : de tant à tant depuis `a` (m). On n'y accroche rien. */
  trous: readonly (readonly [number, number])[];
}
/** Faces de mur où l'on peut accrocher : des deux côtés pour un meuble, la façade seule pour un objet du dehors. */
function faces(m: PlanMaison, dehors: boolean): Face[] {
  const ouvertures = placerOuvertures(m).map((o) => ({ o, c: versMonde(m, o.centre) }));
  return segmentsMur(m).flatMap((s): Face[] => {
    if (s.genre === 'poteaux') return [];
    // Un mur libre (enclos, maison rouverte) porte des deux côtés.
    const uneFace = dehors && s.type !== 'libre';
    const f = uneFace ? facade(m, s) : s;
    if (!f) return [];
    const [a, b] = [versMonde(m, f.a), versMonde(m, f.b)];
    const o = versMonde(m, f.normale);
    const n = moins(o, versMonde(m, { x: 0, y: 0 }));
    const mat = MURS[s.mur] ?? MURS['bois']!;
    const demi = (s.type === 'cloison' && !facade(m, s) ? mat.epaisseurCloison : mat.epaisseur) / 2;
    const trous = ouvertures.filter(({ c }) => projeter(c, a, b).d < 0.05).map(({ o, c }) => { const x = distance(c, a); return [x - o.largeur / 2, x + o.largeur / 2] as const; });
    return uneFace ? [{ a, b, n, demi, trous }] : [{ a, b, n, demi, trous }, { a, b, n: fois(n, -1), demi, trous }];
  });
}
/** Direction que regarde un objet dont le dos est au mur. */
const devant = (angle: number): Vec => ({ x: -Math.sin(angle), y: Math.cos(angle) });
const angleFace = (n: Vec): number => normaliserAngle(Math.atan2(-n.x, n.y)) || 0;
interface Pose extends Vec {
  angle: number;
}

/** Faces auxquelles l'objet a le dos. */
function auDos(liste: readonly Face[], p: Pose, h: number): Face[] {
  const d = devant(p.angle);
  const dos = plus(p, fois(d, -h / 2));
  return liste.filter((f) => scalaire(f.n, d) > 0.99 && projeter(dos, f.a, f.b).d <= f.demi + JEU);
}
/** Un objet large de `l` serait-il devant une porte, une fenêtre ou un passage ? */
const surTrou = (f: Face, p: Vec, l: number): boolean => { const s = projeter(p, f.a, f.b).t * distance(f.a, f.b); return f.trous.some(([x, y]) => s + l / 2 > x + 1e-6 && s - l / 2 < y - 1e-6); };
/** `dessus` : il pend au-dessus de l'entrée, une ouverture ne le gêne pas. */
const tientAu = (liste: readonly Face[], p: Pose, h: number, dessus = false): boolean => auDos(liste, p, h).some((f) => dessus || !surTrou(f, p, 0));
/** Une enseigne pend au-dessus de la porte. */
const pend = (type: string): boolean => type === 'enseigne';
const large = (type: string): number => (ficheExterieur(type) as { l?: number } | undefined)?.l ?? 0.4;

const PLACE_PRISE = 'Un autre objet est déjà à cette place.';
const SUR_OUVERTURE = 'Il y a une porte, une fenêtre ou un passage ici : choisis un bout de mur.';
/** Une torche sur pied se range contre le mur comme l'autre : ni dans une porte, ni l'une dans l'autre. */
export const veutSaPlace = (m: Pick<MeublePose, 'type' | 'modele'>): boolean => estMeubleMural(m) || m.type === 'torche';
/** Ce qui empêche de mettre là un meuble qui veut sa place (monde), ou null. */
export function geneMeubleMural(etat: EtatJeu, m: MeublePose, p: Pose): Faute | null {
  const { l, h } = tailleMeuble(m);
  const zone = rectangle(p.x, p.y, l, h, p.angle);
  if (auDos(autourDe(etat, p, false), p, h).some((f) => surTrou(f, p, l))) return { raison: SUR_OUVERTURE, zone };
  const pris = etat.meubles.some((x) => {
    if (x.id === m.id || (x.auNiveau ?? 0) !== (m.auNiveau ?? 0) || !veutSaPlace(x)) return false;
    const q = poseMonde(etat, x);
    return (Math.cos(q.angle - p.angle) > 0.9 || !estMeubleMural(x) || !estMeubleMural(m)) && distance(q, p) < (tailleMeuble(x).l + l) / 2 - 0.02;
  });
  return pris ? { raison: PLACE_PRISE, zone } : null;
}
/**
 * Une ouverture vient d'être percée ou déplacée : ce qui était posé là et veut sa place (une torche sur pied) glisse juste à côté, contre
 * le même mur. `coince` : il n'y a pas de place pour l'un d'eux.
 */
export function ecarterDesOuvertures(avant: EtatJeu, etat: EtatJeu): { etat: EtatJeu; ranges: number; coince: boolean } {
  let suite = etat;
  let ranges = 0;
  for (const m of etat.meubles) {
    if (m.auNiveau || !veutSaPlace(m) || estMeubleMural(m)) continue;
    const p = poseMonde(suite, m);
    const { l, h } = tailleMeuble(m);
    const devantTrou = (e: EtatJeu): Face[] => auDos(autourDe(e, p, false), p, h).filter((f) => surTrou(f, p, l));
    const la = devantTrou(suite);
    if (!la.length || devantTrou(avant).length) continue;
    const murs = batisAutour(suite, boitePoint(p), 3).flatMap(mursMonde);
    const chez = pieceSous(suite, p)?.piece.id;
    const places = la.flatMap((f) => {
      const [long, s] = [distance(f.a, f.b), projeter(p, f.a, f.b).t * distance(f.a, f.b)];
      const u = fois(moins(f.b, f.a), 1 / long);
      return f.trous.flatMap(([x, y]) => [x - l / 2 - 0.05, y + l / 2 + 0.05]).filter((v) => v > l / 2 + 0.15 && v < long - l / 2 - 0.15).map((v): Pose => ({ ...plus(p, fois(u, v - s)), angle: p.angle }));
    }).sort((x, y) => distance(x, p) - distance(y, p));
    const q = places.find((v) => distance(v, p) < 4 && pieceSous(suite, v)?.piece.id === chez && !murs.some(([a, b]) => segmentDans(noyau(v, v.angle, l, h), a, b)) && !geneMeubleMural(suite, m, v));
    if (!q) return { etat, ranges: 0, coince: true };
    suite = { ...suite, meubles: suite.meubles.map((x) => (x.id === m.id ? rattacherA(x, pieceSous(suite, q)?.maison ?? null, q) : x)) };
    ranges++;
  }
  return { etat: suite, ranges, coince: false };
}
/** Le même, pour un objet de façade. */
export function geneObjetMural(etat: EtatJeu, e: ExterieurPose): Faute | null {
  const l = large(e.type) * (e.echelle ?? 1);
  if (!pend(e.type) && auDos(autourDe(etat, e, true), e, 0).some((f) => surTrou(f, e, l))) return { raison: SUR_OUVERTURE, zone: [{ x: e.x, y: e.y }] };
  const pris = etat.exterieurs.some((x) => x.id !== e.id && estMural(x.type) && Math.cos(x.angle - e.angle) > 0.9 && distance(x, e) < (large(x.type) * (x.echelle ?? 1) + l) / 2 - 0.02);
  return pris ? { raison: PLACE_PRISE, zone: [{ x: e.x, y: e.y }] } : null;
}
function plusProche(liste: readonly Face[], p: Pose, l: number, h: number, bon: (q: Pose) => boolean): Pose | null {
  const d = devant(p.angle);
  let mieux: { q: Pose; note: number } | null = null;
  for (const f of liste) {
    const long = distance(f.a, f.b);
    if (long < Math.min(l, 0.5)) continue;
    const t = Math.max(Math.min(0.5, l / 2 / long), Math.min(Math.max(0.5, 1 - l / 2 / long), projeter(p, f.a, f.b).t));
    const q = { ...plus(plus(f.a, fois(moins(f.b, f.a), t)), fois(f.n, f.demi + h / 2)), angle: angleFace(f.n) };
    const note = distance(p, q) + (scalaire(f.n, d) > 0.99 ? 0 : AUTRE_SENS);
    if ((!mieux || note < mieux.note - 1e-9) && !surTrou(f, q, l) && bon(q)) mieux = { q, note };
  }
  return mieux && (mieux as { q: Pose }).q;
}

/** Ce point est-il dans une pièce rouverte ? */
export const enAttente = (maisons: readonly PlanMaison[], p: Vec): boolean => maisons.some((m) => (m.souvenirs ?? []).some((s) => {
  const c = s.contour.map((v) => versMonde(m, v));
  return dansPolygone(c, p);
}));

const memoFaces = new WeakMap<PlanMaison, { dedans: Face[]; dehors: Face[] }>();
function facesDe(m: PlanMaison): { dedans: Face[]; dehors: Face[] } {
  let r = memoFaces.get(m);
  if (!r) memoFaces.set(m, (r = { dedans: faces(m, false), dehors: faces(m, true) }));
  return r;
}
const autourDe = (etat: EtatJeu, p: Vec, dehors: boolean): Face[] => batisAutour(etat, boitePoint(p), 2).flatMap((m) => facesDe(m)[dehors ? 'dehors' : 'dedans']);

const memo = new WeakMap<EtatJeu['meubles'], { de: EtatJeu; r: ReadonlySet<string> }>();
/** Identifiants des meubles et objets du dehors décrochés. Même référence tant que rien n'a bougé. */
export function objetsDecroches(etat: EtatJeu): ReadonlySet<string> {
  const vu = memo.get(etat.meubles);
  if (vu && vu.de.maisons === etat.maisons && vu.de.enceintes === etat.enceintes && vu.de.exterieurs === etat.exterieurs) return vu.r;
  const r = new Set<string>();
  for (const m of etat.meubles) {
    if (m.auNiveau || !estMeubleMural(m)) continue;
    const p = poseMonde(etat, m);
    if (!tientAu(autourDe(etat, p, false), p, tailleMeuble(m).h)) r.add(m.id);
  }
  for (const e of etat.exterieurs) if (estMural(e.type) && !tientAu(autourDe(etat, e, true), e, 0, pend(e.type))) r.add(e.id);
  memo.set(etat.meubles, { de: etat, r });
  return r;
}

const NOMS: Readonly<Record<string, string>> = { torche: 'Une torche', enseigne: 'Une enseigne', lanterne_murale: 'Une lanterne', trophee_chasse: 'Un trophée', bois_cerf: 'Un trophée', hure_sanglier: 'Un trophée' };
/** Ce qui vient de perdre son mur, en une phrase ; rien si rien. */
export function direDecroches(avant: EtatJeu, apres: EtatJeu): string | undefined {
  const deja = objetsDecroches(avant);
  const neufs = [...objetsDecroches(apres)].filter((id) => !deja.has(id));
  if (!neufs.length) return undefined;
  if (neufs.length > 1) return `${neufs.length} objets n’ont plus de mur : ils sont posés par terre.`;
  const type = (apres.meubles.find((m) => m.id === neufs[0]) ?? apres.exterieurs.find((e) => e.id === neufs[0]))!.type;
  const nom = NOMS[type] ?? 'Un objet';
  return `${nom} n’a plus de mur : ${nom.startsWith('Une ') ? 'elle est posée' : 'il est posé'} par terre.`;
}

/** On a tiré un mur : ses objets d'intérieur le suivent. `avant` : l'état d'avant le geste ; `nouveaux` : les maisons changées, dans `etat`. */
export function suivreMurs(avant: EtatJeu, etat: EtatJeu, nouveaux: readonly PlanMaison[], zone: Boite): EtatJeu {
  const poses = new Map(avant.meubles.map((m) => [m.id, m]));
  const deja = objetsDecroches(avant);
  const maintenant = objetsDecroches(etat);
  const changes = new Map<MeublePose, MeublePose>();
  let murs: (readonly [Vec, Vec])[] | null = null;
  for (const m of etat.meubles) {
    if (!maintenant.has(m.id) || deja.has(m.id) || !poses.has(m.id)) continue;
    murs ??= batisAutour(etat, zone, 3).flatMap(mursMonde);
    const { l, h } = tailleMeuble(m);
    const p = poseMonde(etat, m);
    const dansPiece = poses.get(m.id)!.maisonId !== null;
    const bon = (q: Pose): boolean => !murs!.some(([a, b]) => segmentDans(noyau(q, q.angle, l, h), a, b)) && (!dansPiece || nouveaux.some((x) => contoursMonde(x).some((c) => contient(c, q))));
    const q = plusProche(nouveaux.flatMap((x) => facesDe(x).dedans), p, l, h, bon);
    if (q) changes.set(m, rattacherA(m, pieceSous(etat, q)?.maison ?? null, q));
  }
  return changes.size ? { ...etat, meubles: etat.meubles.map((m) => changes.get(m) ?? m) } : etat;
}
