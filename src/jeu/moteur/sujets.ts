import type { Climat, Lieu, Sauvage } from '../../carte/contrat';
import { type PlanMaison, estEnMurs } from '../../modele/plan';
import { ficheExterieur } from '../../donnees/exterieur';
import { PORTEE_CARREFOUR } from '../../rendu/exterieur';
import type { Couche, Vec } from '../../rendu/contrat';
import { type Boite, boite, tourner } from '../../rendu/formes';
import type { Dallage, ExterieurPose, Terrain, TracePose } from '../contrat';
import { type Ilot, cleIlots, ilotsDe, pourAtelier } from './dallages';
import type { Etape } from './etapes';
import type { PlaceMeuble } from './placement';

/**
 * Un SUJET décrit une chose à dessiner, sans sa position : deux coffres identiques n'ont qu'une image,
 * et déplacer un meuble ne redessine rien. L'angle en fait partie, parce que la lumière peinte vient
 * toujours du haut-gauche de l'écran. Un sujet n'est fait que de données : il voyage jusqu'aux ouvriers.
 */
/** État des portes et des volets, par identifiant d'ouverture. */
export type Etats = Readonly<Record<string, { ouverture: number; barree: boolean }>>;
export const FERME: Etats[string] = { ouverture: 0, barree: false };

export type Sujet =
  | { genre: 'sol'; largeur: number; hauteur: number; graine: number; ilots?: Ilot[] }
  | { genre: 'meuble'; type: string; modele: number; graine: number; angle: number; l?: number; h?: number; teinte?: string; decroche?: boolean }
  | { genre: 'exterieur'; type: string; modele: number; graine: number; angle: number; echelle: number; heure?: number; decroche?: boolean; climat?: Climat }
  | { genre: 'trace'; type: string; modele: number; graine: number; ferme: boolean; trace: Vec[]; climat?: Climat;
      /** Route : les autres routes proches, dans le même repère ; leurs matières se mêlent aux croisements. */ voisins?: readonly Voisine[];
      /** Route : morceau à peindre, en parts de longueur. */ portion?: { debut: number; fin: number };
      /** À la place de la route, le pont qui la porte entre ces deux points. */ pont?: { a: Vec; b: Vec } }
  | { genre: 'maison'; plan: PlanMaison; puissances: number[]; /** Portes et volets, ouverts ou fermés : la lumière qui sort et les ombres en dépendent. Peints à part. */ etats?: Etats; climat?: Climat }
  /** Murs libres : enclos, ruine, bout de mur. Ni toit ni sol, et sans leurs battants, qui sont à part pour bouger. */
  | { genre: 'murs'; plan: PlanMaison; etats: Etats }
  /** Une porte ou des volets, seuls. `etat.ouverture` : 0 fermé, 1 ouvert, par huitièmes pendant le mouvement. */
  | { genre: 'battant'; plan: PlanMaison; ouvertureId: string; etat: Etats[string] }
  | { genre: 'sauvage'; type: string; modele: number; graine: number; angle: number; echelle: number; climat?: Climat }
  | { genre: 'lieu'; lieu: Lieu; angle: number; climat?: Climat }
  | { genre: 'cheminee'; angle: number; graine: number }
  | { genre: 'fumee'; angle: number; graine: number };

/** Angle auquel un sujet est peint : ses images le portent déjà. */
export const angleDe = (s: Sujet): number => ('angle' in s ? s.angle : 'plan' in s ? s.plan.angle : 0);

export interface Pose {
  /** Identifiant stable dans l'état : c'est lui qui relie l'ancienne image à la nouvelle. */
  id: string;
  cle: string;
  /** Clé sans l'angle : si elle seule est égale, l'ancienne image tournée convient en attendant. */
  cleSansAngle: string;
  sujet: Sujet;
  /** Change tout seul avec l'heure : ce n'est pas un geste du joueur. */
  suitHeure?: boolean;
  /** Clé sans ce qui change tout seul (portes, volets) : la maison garde alors sa finesse, ce n'est pas un chantier. */
  fixe?: string;
  /** La même pose sans climat, si celui-ci change son dessin. */
  nue?: Pose;
  /** Agrandissement de l'image (1 par défaut) : arbres et rochers sauvages partagent quelques dessins. */
  taille?: number;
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
  const cleSansAngle = `m|${type}|${modele}|${graine}|${l === undefined ? '' : m3(l)}|${h === undefined ? '' : m3(h)}|${teinte ?? ''}${p.decroche ? '|terre' : ''}`;
  return { id: `m:${p.meuble.id}`, cle: `${cleSansAngle}|${angle.toFixed(4)}`, cleSansAngle, sujet: { genre: 'meuble', type, modele, graine, angle, l, h, teinte, ...(p.decroche && { decroche: true }) }, x: p.x, y: p.y, angle: p.angle };
}

/** Objets dont le dessin suit l'heure (aiguilles), repeints toutes les cinq minutes de jeu. */
const SELON_HEURE: ReadonlySet<string> = new Set(['horloge_publique']);
export const CRANS_HEURE = 12;

export function poseExterieur(e: ExterieurPose, heure = 12, decroche = false): Pose {
  const h = SELON_HEURE.has(e.type) ? Math.floor(heure * CRANS_HEURE) / CRANS_HEURE : undefined;
  const angle = arrondirAngle(e.angle);
  const echelle = m3(e.echelle ?? 1);
  // Le texte d'une pancarte n'entre pas dans la clé : il ne se lit que dans sa bulle, écrire ne repeint donc rien.
  const cleSansAngle = `e|${e.type}|${e.modele}|${e.graine}|${echelle}${decroche ? '|terre' : ''}`;
  return { id: `e:${e.id}`, cle: `${cleSansAngle}|${angle.toFixed(4)}${h === undefined ? '' : `|${h.toFixed(2)}`}`, cleSansAngle, suitHeure: h !== undefined, sujet: { genre: 'exterieur', type: e.type, modele: e.modele, graine: e.graine, angle, echelle, heure: h, ...(decroche && { decroche }) }, x: e.x, y: e.y, angle: e.angle };
}

/** Largeur d'une route, ou 0 si ce tracé n'en est pas une. */
export function largeurRoute(type: string): number {
  const f = ficheExterieur(type);
  return f?.mode === 'trace' && f.categorie === 'route' ? f.largeur : 0;
}

export interface Voisine {
  type: string;
  modele: number;
  graine: number;
  ferme: boolean;
  trace: Vec[];
}

const texteDe = (pts: readonly Vec[]): string => pts.map((q) => `${q.x},${q.y}`).join(' ');
const longueurDe = (pts: readonly Vec[]): number => pts.reduce((l, p, i) => (i ? l + Math.hypot(p.x - pts[i - 1]!.x, p.y - pts[i - 1]!.y) : 0), 0);

/** Portion d'un tracé entre deux distances depuis son premier point. */
export function portion(trace: readonly Vec[], debut: number, fin: number): Vec[] {
  const res: Vec[] = [];
  let s = 0;
  for (let i = 0; i + 1 < trace.length; i++) {
    const [a, b] = [trace[i]!, trace[i + 1]!];
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    const en = (d: number): Vec => ({ x: a.x + ((b.x - a.x) * (d - s)) / l, y: a.y + ((b.y - a.y) * (d - s)) / l });
    if (l > 1e-9 && s + l > debut && s < fin) {
      if (!res.length) res.push(en(Math.max(debut, s)));
      res.push(en(Math.min(fin, s + l)));
    }
    s += l;
  }
  return res;
}

/** Une route se peint par tronçons de cette longueur (m) : une longue rue ne coûte que ce qu'on en voit. */
const TRONCON = 10;

/** Le tracé est ramené à son premier point : déplacer une clôture entière ne la redessine pas. */
export function poseTrace(t: TracePose, voisines: readonly TracePose[] = []): Pose {
  const o = t.trace[0] ?? { x: 0, y: 0 };
  const ici = (pts: readonly Vec[]): Vec[] => pts.map((q) => ({ x: m3(q.x - o.x), y: m3(q.y - o.y) }));
  const trace = ici(t.trace);
  const voisins = voisines.map((v): Voisine => ({ type: v.type, modele: v.modele, graine: v.graine, ferme: v.ferme, trace: ici(v.trace) }));
  const cle = `t|${t.type}|${t.modele}|${t.graine}|${t.ferme ? 1 : 0}|${texteDe(trace)}${voisins.map((v) => `|+${v.type}|${v.modele}|${v.graine}|${v.ferme ? 1 : 0}|${texteDe(v.trace)}`).join('')}`;
  return { id: `t:${t.id}`, cle, cleSansAngle: cle, sujet: { genre: 'trace', type: t.type, modele: t.modele, graine: t.graine, ferme: t.ferme, trace, ...(voisins.length ? { voisins } : {}) }, x: o.x, y: o.y, angle: 0 };
}

const boiteDe = (pts: readonly Vec[], d: number): Boite => {
  const b = boite(pts);
  return { x0: b.x0 - d, y0: b.y0 - d, x1: b.x1 + d, y1: b.y1 + d };
};
const separees = (a: Boite, b: Boite): boolean => a.x0 >= b.x1 || a.x1 <= b.x0 || a.y0 >= b.y1 || a.y1 <= b.y0;

/** Un tracé prêt à dessiner : une ou plusieurs poses, chacune avec la place qu'elle prend dans le monde. */
export type PosesTrace = readonly { pose: Pose; place: Boite }[];
let posees: { traces: readonly TracePose[]; carte: boolean; poses: readonly PosesTrace[] } | null = null;
const deja = new WeakMap<TracePose, { voisines: readonly TracePose[]; carte: boolean; poses: PosesTrace }>();

/**
 * Tous les tracés de l'état. Une route connaît celles qui passent près d'elle : poser, déplacer ou effacer une route
 * repeint donc ses voisines, et elles seules. Sur la carte, elle est peinte par tronçons, et enjambe l'eau sur des ponts.
 */
export function posesTraces(traces: readonly TracePose[], carte: boolean): readonly PosesTrace[] {
  if (posees?.traces === traces && posees.carte === carte) return posees.poses;
  const routes = traces.filter((t) => t.trace.length > 1 && largeurRoute(t.type)).map((t) => ({ t, b: boiteDe(t.trace, 0) }));
  const poses = traces.map((t): PosesTrace => {
    const large = t.trace.length > 1 ? largeurRoute(t.type) : 0;
    const autour = large ? boiteDe(t.trace, PORTEE_CARREFOUR) : null;
    const voisines = autour ? routes.filter((r) => r.t !== t && !separees(autour, r.b)).map((r) => r.t) : [];
    const d = deja.get(t);
    if (d && d.carte === carte && d.voisines.length === voisines.length && d.voisines.every((v, i) => v === voisines[i])) return d.poses;
    const p = large && carte ? troncons(t, voisines, large) : [{ pose: poseTrace(t, voisines), place: boiteDe(t.trace, large ? large + 2 : 2) }];
    deja.set(t, { voisines, carte, poses: p });
    return p;
  });
  posees = { traces, carte, poses };
  return poses;
}

function troncons(t: TracePose, voisines: readonly TracePose[], large: number): PosesTrace {
  const ligne = t.ferme && t.trace.length > 2 ? [...t.trace, t.trace[0]!] : t.trace;
  const total = longueurDe(ligne);
  const res: { pose: Pose; place: Boite }[] = [];
  const o = t.trace[0]!;
  const terre = (de: number, a: number): void => {
    const n = Math.max(1, Math.round((a - de) / TRONCON));
    for (let i = 0; i < n; i++) {
      const [d, f] = [de + ((a - de) * i) / n, de + ((a - de) * (i + 1)) / n];
      const bout = portion(ligne, d, f);
      if (bout.length < 2) continue;
      const place = boiteDe(bout, large / 2 + 2.5);
      const zone = boiteDe(bout, PORTEE_CARREFOUR + 1);
      // Seules comptent les routes proches de CE tronçon : en poser une ailleurs ne le repeint pas.
      const p = poseTrace(t, voisines.filter((v) => !separees(zone, boiteDe(v.trace, 0))));
      const part = { debut: m3(d / total), fin: m3(f / total) };
      const cle = `${p.cle}|[${part.debut}-${part.fin}]`;
      res.push({ place, pose: { ...p, id: `${p.id}/${m3(d)}`, cle, cleSansAngle: cle, sujet: { ...p.sujet, portion: part } as Sujet } });
    }
  };
  let d = 0;
  for (const q of t.ponts ?? []) {
    // La route s'arrête sous l'appui du pont.
    if (q.debut - d > 0.3) terre(d, Math.min(total, q.debut + 0.3));
    const passage = portion(ligne, q.debut, q.fin);
    const [a, b] = [passage[0], passage[passage.length - 1]];
    if (a && b) {
      const [la, lb] = [{ x: m3(a.x - o.x), y: m3(a.y - o.y) }, { x: m3(b.x - o.x), y: m3(b.y - o.y) }];
      const cle = `t|pont|${t.type}|${t.graine}|${texteDe([la, lb])}`;
      res.push({ place: boiteDe([a, b], large / 2 + 3), pose: { id: `t:${t.id}/pont${m3(q.debut)}`, cle, cleSansAngle: cle, sujet: { genre: 'trace', type: t.type, modele: t.modele, graine: t.graine, ferme: false, trace: [la, lb], pont: { a: la, b: lb } }, x: o.x, y: o.y, angle: 0 } });
    }
    d = q.fin - 0.3;
  }
  if (total - d > 0.3) terre(Math.max(0, d), total);
  return res;
}

const clesPlan = new WeakMap<PlanMaison, { cle: string; sansAngle: string }>();

/** Clé du plan, sans sa position. */
export function clePlan(plan: PlanMaison): { cle: string; sansAngle: string } {
  let c = clesPlan.get(plan);
  if (!c) {
    const dalles = (plan.dalles ?? []).map((d) => [d.sol, d.x, d.y, d.cases.lignes]);
    const sansAngle = `h|${plan.toit}|${plan.graine}|${JSON.stringify([...(dalles.length ? [dalles] : []), plan.pieces.map((p) => [p.id, p.sol, p.mur, p.contour.map((q) => [m3(q.x), m3(q.y)])]), plan.ouvertures.map((o) => [o.id, o.type, o.pieceId, o.cote, m3(o.position), m3(o.largeur), o.style ?? 0, ...(o.murId ? [o.murId, m3(o.surMur ?? 0), o.libre ? 1 : 0] : [])]), ...(estEnMurs(plan) ? [plan.coins.map((q) => [q.id, m3(q.x), m3(q.y)]), plan.murs.map((q) => [q.a, q.b, q.materiau, q.genre ?? 0]), plan.salles.map((q) => [q.id, q.sol, q.cour ? 1 : 0]), (plan.souvenirs ?? []).map((q) => [q.sol, q.contour.map((c) => [m3(c.x), m3(c.y)])])] : [])])}`;
    c = { sansAngle, cle: `${sansAngle}|${arrondirAngle(plan.angle).toFixed(4)}` };
    clesPlan.set(plan, c);
  }
  return c;
}

export const suffixeLumiere = (puissances: readonly number[]): string => puissances.map((p) => p.toFixed(1)).join(',');

export function poseMaison(plan: PlanMaison, puissances: number[], etats?: Etats): Pose {
  const { cle, sansAngle } = clePlan(plan);
  const p = suffixeLumiere(puissances);
  const ouverts = etats && Object.keys(etats).filter((id) => etats[id]!.ouverture > 0);
  const s = etats ? `${p}|${ouverts!.join()}` : p;
  return {
    id: `h:${plan.id}`, fixe: `${cle}|${p}`, cle: `${cle}|${s}`, cleSansAngle: `${sansAngle}|${s}`,
    sujet: { genre: 'maison', plan: { ...plan, x: 0, y: 0, angle: arrondirAngle(plan.angle) }, puissances, ...(etats && { etats }) },
    x: plan.x, y: plan.y, angle: plan.angle,
  };
}

/** Crans du mouvement d'un battant : autant d'images, faites à la demande. */
export const CRANS_BATTANT = 8;

const aLorigine = (plan: PlanMaison): PlanMaison => ({ ...plan, x: 0, y: 0, angle: arrondirAngle(plan.angle) });

/** Une enceinte. L'ombre d'un portillon suit son état : lui seul entre dans la clé, l'image des murs n'en dépend pas. */
export function poseMurs(plan: PlanMaison, etats: Etats): Pose {
  const { cle, sansAngle } = clePlan(plan);
  const murets = new Set((plan.murs ?? []).filter((m) => m.genre === 'muret').map((m) => m.id));
  const utiles = Object.fromEntries(plan.ouvertures.filter((o) => o.type === 'porte' && !o.libre && murets.has(o.murId ?? '')).map((o) => [o.id, etats[o.id] ?? FERME]));
  const s = Object.entries(utiles).map(([id, e]) => `${id}:${e.ouverture}`).join();
  return { id: `n:${plan.id}`, cle: `n|${cle}|${s}`, cleSansAngle: `n|${sansAngle}|${s}`, sujet: { genre: 'murs', plan: aLorigine(plan), etats: utiles }, x: plan.x, y: plan.y, angle: plan.angle };
}

export function poseBattant(plan: PlanMaison, ouvertureId: string, etat: Etats[string]): Pose {
  const { cle, sansAngle } = clePlan(plan);
  const s = `${ouvertureId}|${etat.ouverture}|${etat.barree ? 1 : 0}`;
  return { id: `b:${plan.id}/${ouvertureId}`, cle: `b|${cle}|${s}`, cleSansAngle: `b|${sansAngle}|${s}`, sujet: { genre: 'battant', plan: aLorigine(plan), ouvertureId, etat }, x: plan.x, y: plan.y, angle: plan.angle };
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

export function poseSol(t: Terrain, dallages: readonly Dallage[] = []): Pose {
  const nu = `sol|${t.largeur}|${t.hauteur}|${t.graine}`;
  const ilots = dallages.length ? pourAtelier(ilotsDe(dallages)) : [];
  const cle = nu + cleIlots(ilots);
  return { id: 'sol', cle, fixe: nu, cleSansAngle: cle, sujet: { genre: 'sol', largeur: t.largeur, hauteur: t.hauteur, graine: t.graine, ...(ilots.length && { ilots }) }, x: 0, y: 0, angle: 0 };
}

/** Quelle ombre au sol reçoit et projette une couche : les meubles entre eux (A), ou les murs, arbres et toits (B). */
export const groupeOmbre = (c: Couche): 'A' | 'B' => (c === 'sol' || c === 'plancher' || c === 'tapis' || c === 'meuble' ? 'A' : 'B');

/** Place, autour de l'origine, des pièces qui diffèrent entre deux plans ; null si presque tout a changé. */
export function zoneModifiee(a: PlanMaison, b: PlanMaison): Boite | null {
  if (a.angle !== b.angle || a.toit !== b.toit || a.graine !== b.graine || a.pieces.length !== b.pieces.length || a.murs !== b.murs || a.coins !== b.coins || a.dalles !== b.dalles) return null;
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

// ---------------------------------------------------------------- La carte

/** La même chose à une étape de l'année. Ce qui vit à l'abri garde sa pose. */
export function saisonner(p: Pose, etape: Etape): Pose {
  const { genre } = p.sujet;
  if (genre === 'meuble' || genre === 'sol' || genre === 'fumee' || genre === 'cheminee' || genre === 'murs' || genre === 'battant') return p;
  return { ...p, nue: p, cle: `${p.cle}${etape.cle}`, cleSansAngle: `${p.cleSansAngle}${etape.cle}`, sujet: { ...p.sujet, climat: etape.climat } as Sujet };
}

/** Des milliers d'arbres, mais peu de dessins : deux par modèle, posés à des tailles et sous des angles variés. */
const VARIANTES = 2;
/** Chacun tourne un peu autour de l'angle peint (radians) : assez pour ne pas se répéter, trop peu pour que la lumière sonne faux. */
const ECART_ANGLE = 0.6;
/** Taille à laquelle ils sont peints : la carte graphique les réduit ou les agrandit un peu. */
const TAILLE_PEINTE = 1.25;
const nombreDe = (id: string): number => {
  let h = 7;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return h;
};
const posesSauvages = new WeakMap<Sauvage, Pose>();

export function poseSauvage(s: Sauvage): Pose {
  let p = posesSauvages.get(s);
  if (!p) {
    const n = nombreDe(s.id);
    const v = n % VARIANTES;
    const angle = 0.6 + v * 2.1;
    const cle = `w|${s.type}|${s.modele}|${v}`;
    p = { id: `w:${s.id}`, cle, cleSansAngle: cle, taille: m3(s.echelle / TAILLE_PEINTE), sujet: { genre: 'sauvage', type: s.type, modele: s.modele, graine: 101 + v * 37, angle, echelle: TAILLE_PEINTE }, x: s.x, y: s.y, angle: angle + ECART_ANGLE * (((n >>> 4) % 1021) / 510 - 1) };
    posesSauvages.set(s, p);
  }
  return p;
}

export function poseLieu(l: Lieu): Pose {
  const cle = `l|${l.id}|${l.type}|${l.modele}|${m3(l.rayon)}|${l.angle.toFixed(4)}`;
  return { id: `l:${l.id}`, cle, cleSansAngle: cle, sujet: { genre: 'lieu', lieu: { ...l, x: 0, y: 0 }, angle: l.angle }, x: l.x, y: l.y, angle: l.angle };
}
