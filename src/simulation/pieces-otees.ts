import { modeleOuverture } from '../economie';
import { PART_POTEAUX } from '../donnees/recettes';
import { facade } from '../modele/halles';
import { solsDedans } from '../modele/sols-dedans';
import { type PlanMaison, type PlanMurs, estEnMurs, placerOuvertures, segmentsMur } from '../modele/plan';
import { contient, distance, intersection, aire, projeter, versMonde } from '../modele/geometrie';
import { contoursMonde } from '../modele/etat';
import { contourSalle } from '../modele/segments-graphe';
import { deriver } from '../modele/pont';
import type { Vec } from '../rendu/contrat';
import type { BatiMaison, Bout } from './contrat';

/**
 * Une pièce qu'on ôte d'une maison (décision du créateur). Remise EXACTEMENT où elle était dans les six heures, elle revient gratuite et bâtie ; retracée
 * ailleurs, même sur la même maison, même d'une demi-case, elle est neuve. `BatiMaison.postes` compte pour toute la maison, sans dire où : ce qui est bâti
 * d'une pièce ôtée doit donc quitter ce compte, avec le plan de la maison d'alors, avant que la pièce neuve n'y puise. Tout ce qui revient à sa place y
 * reprend sa part, en autant de gestes qu'on veut et dans n'importe quel ordre. Géométrie seule ; les comptes sont dans `chantiers.ts`.
 */

/** La même place, à cinq centimètres près : la soudure de deux murs peut décaler un coin d'autant. */
const PRES = 0.05;
type Polygones = readonly (readonly Vec[])[];

const salles = (h: PlanMaison): string[] => (estEnMurs(h) ? h.salles.filter((s) => !s.cour).map((s) => s.id) : []);
const contourDe = (h: PlanMurs, id: string): Vec[] => { const s = h.salles.find((x) => x.id === id); return s ? contourSalle(h, s).map((c) => versMonde(h, c)) : []; };
/** Les morceaux convexes de cette salle, dans le monde. */
const formeDe = (h: PlanMaison, id: string): Polygones => { const c = contoursMonde(h); return h.pieces.flatMap((p, i) => (p.id === id || p.salle === id ? [c[i]!] : [])); };
const commun = (p: Polygones, q: Polygones): number => p.reduce((n, a) => n + q.reduce((t, b) => t + Math.abs(aire(intersection(a, b))), 0), 0);
const surface = (p: Polygones): number => p.reduce((n, a) => n + Math.abs(aire(a)), 0);
const auBord = (contour: readonly Vec[], p: Vec): boolean => contour.some((a, i) => projeter(p, a, contour[(i + 1) % contour.length]!).d <= PRES);
/** Les coins des murs de cette salle. */
function coinsDe(h: PlanMurs, id: string): Set<string> {
  const murs = new Set(h.salles.find((s) => s.id === id)?.murs);
  return new Set(h.murs.flatMap((m) => (murs.has(m.id) ? [m.a, m.b] : [])));
}
/** Ceux qu'elle ne partage avec aucune autre : tous partis, il ne reste rien de ses murs à elle. */
function coinsAElle(h: PlanMurs, id: string): Record<string, Vec> {
  const autres = new Set(salles(h).filter((s) => s !== id).flatMap((s) => [...coinsDe(h, s)]));
  const siens = coinsDe(h, id);
  return Object.fromEntries(h.coins.filter((c) => siens.has(c.id) && !autres.has(c.id)).map((c) => [c.id, versMonde(h, c)]));
}

/** La maison sans ces salles, ni les murs qui ne bordaient qu'elles. */
export function sansSalles(h: PlanMaison, otees: ReadonlySet<string>): PlanMaison {
  if (!estEnMurs(h) || !h.salles.some((s) => otees.has(s.id))) return h;
  const restent = h.salles.filter((s) => !otees.has(s.id));
  const [tenus, partis] = [restent, h.salles.filter((s) => otees.has(s.id))].map((l) => new Set(l.flatMap((s) => s.murs))) as [Set<string>, Set<string>];
  const murs = h.murs.filter((m) => tenus.has(m.id) || !partis.has(m.id));
  const [la, bouts] = [new Set(murs.map((m) => m.id)), new Set(murs.flatMap((m) => [m.a, m.b]))];
  const { souvenirs: _souvenirs, ...reste } = h;
  return deriver(reste, { coins: h.coins.filter((c) => bouts.has(c.id)), murs, ouvertures: h.ouvertures.filter((o) => la.has(o.murId!)) }, restent);
}

export interface Otee {
  /** Les pièces parties. */
  ids: readonly string[];
  /** Leurs coins à elles, et tous ceux de la maison ou de leurs contours. */
  reperes: Readonly<Record<string, Vec>>;
  place: readonly Vec[];
  /** Les salles qui n'étaient pas bâties quand on les a ôtées, à ne pas servir avec ce qui était à elles. */
  neuves: ReadonlySet<string>;
  /** La maison juste avant et juste après, pour savoir ce qui était à elles. Absent (rallonge jamais finie) : on ne sait que ce que le plan ne veut plus. */
  avant?: PlanMaison;
  apres?: PlanMaison;
}
/**
 * Ce qui a quitté la maison `b` depuis la dernière fois, avec les salles neuves de `h`, qui n'ont pas à en profiter. `ailleurs` : les pièces des autres maisons.
 * Une pièce coupée, réunie à sa voisine, passée dans une autre maison ou dont on tire un mur n'est pas ôtée.
 */
export function piecesOtees(h: PlanMaison, b: BatiMaison, ailleurs: ReadonlySet<string>): readonly Otee[] {
  if (!estEnMurs(h) || !b.reperes) return [];
  const connues = new Set(b.pieces.filter((id) => !id.includes('~')));
  const toutes = new Set(h.salles.map((s) => s.id));
  const avant = b.debout && estEnMurs(b.debout) ? b.debout : null;
  const sue = (id: string): boolean => !!avant?.salles.some((s) => s.id === id);
  const memes = (id: string): boolean => memePlace(contourDe(avant!, id), contourDe(h, id));
  // Une pièce rouverte garde son nom pour celle qu'on referme là : si plus aucun coin n'est à elle, c'est une autre.
  const retracees = new Set([...connues].filter((id) => {
    if (!toutes.has(id) || !sue(id) || memes(id)) return false;
    const [siens, la] = [Object.keys(coinsAElle(avant!, id)), new Set(h.coins.map((c) => c.id))];
    return siens.length > 0 && !siens.some((c) => la.has(c));
  }));
  const parties = [...connues].filter((id) => retracees.has(id) || (!toutes.has(id) && !ailleurs.has(id)));
  if (!parties.length) return [];
  const gardees = salles(h).filter((id) => connues.has(id) && !retracees.has(id));
  const tenu = gardees.flatMap((id) => formeDe(h, id));
  const couverte = (forme: Polygones): boolean => commun(forme, tenu) > surface(forme) / 2;
  // Une part de ce qui était déjà à une pièce gardée est bâtie : on l'a seulement coupée.
  const anciennes = avant ? gardees.flatMap((id) => formeDe(avant, id)) : [];
  const neuves = new Set(salles(h).filter((id) => (!connues.has(id) || retracees.has(id)) && !(commun(formeDe(h, id), anciennes) > surface(formeDe(h, id)) / 2)));
  // Tracée avant d'ôter l'ancienne, la neuve est déjà connue, mais encore en travaux.
  const enTravaux = new Set([...neuves, ...gardees.filter((id) => avant && !sue(id) && !(commun(formeDe(h, id), anciennes) > surface(formeDe(h, id)) / 2))]);
  const otees: Otee[] = [];
  const sues = parties.filter((x) => sue(x) && (retracees.has(x) || !couverte(formeDe(avant!, x))));
  if (sues.length) otees.push({
    ids: sues, reperes: Object.fromEntries(sues.flatMap((id) => Object.entries(coinsAElle(avant!, id)))), place: sues.flatMap((id) => contourDe(avant!, id)), neuves: enTravaux, avant: avant!, apres: sansSalles(avant!, new Set(sues)),
  });
  const inconnues = parties.filter((id) => !sue(id));
  if (inconnues.length && ![...connues].some((id) => ailleurs.has(id))) {
    const la = new Set(h.coins.map((c) => c.id));
    const deja = otees.flatMap((o) => Object.keys(o.reperes));
    const perdus = Object.entries(b.reperes).filter(([id, p]) => !la.has(id) && !deja.includes(id) && !tenu.some((c) => contient(c, p, PRES)));
    if (perdus.length) otees.push({ ids: inconnues, reperes: Object.fromEntries(perdus), place: Object.values(b.reperes), neuves });
  }
  return otees;
}

const memePlace = (x: readonly Vec[], y: readonly Vec[]): boolean => x.length > 0 && y.length > 0 && x.every((p) => auBord(y, p)) && y.every((p) => auBord(x, p));
/**
 * Une pièce ôtée est-elle revenue tout entière dans cette maison : refermée avec un mur qui était resté, ou, pour une rallonge jamais finie, sur ses
 * anciens coins ? La maison reprend alors tout, comme si l'on n'y avait pas touché.
 */
export function estRefermee(h: PlanMaison, b: BatiMaison): boolean {
  if (!b.ote?.length || !estEnMurs(h)) return false;
  const siens = Object.entries(b.reperes ?? {});
  if (salles(h).some((id) => b.pieces.includes(id) && siens.some(([c]) => coinsDe(h, id).has(c)))) return true;
  return !b.debout && salles(h).map((id) => contourDe(h, id)).some((c) => c.every((p) => b.ote!.some((q) => distance(p, q) <= PRES)) && siens.some(([, p]) => auBord(c, p)));
}

/** Les salles de `h` qui sont exactement où il y en avait une dans `d`, ou qui en étaient déjà : les autres sont neuves, même à cheval sur une ancienne. */
export function sallesEnPlace(h: PlanMaison, d: PlanMaison, restees: ReadonlySet<string>): ReadonlySet<string> {
  if (!estEnMurs(h) || !estEnMurs(d)) return new Set();
  const anciennes = salles(d).map((id) => contourDe(d, id));
  return new Set(salles(h).filter((id) => restees.has(id) || anciennes.some((c) => memePlace(contourDe(h, id), c))));
}
const mursDe = (h: PlanMaison) => segmentsMur(h).filter((s) => s.type !== 'libre').map((s) => ({
  cle: `${s.genre === 'poteaux' || facade(h, s) ? 'mur' : 'cloison'}/${s.mur}`, matiere: `${s.mur}/${s.genre ?? ''}`, part: s.genre === 'poteaux' ? PART_POTEAUX : 1, a: versMonde(h, s.a), b: versMonde(h, s.b),
}));
/** Mètres de `x` qui sont sur `y`. */
function long(x: { a: Vec; b: Vec }, y: { a: Vec; b: Vec }): number {
  const l = distance(x.a, x.b);
  if (l < 1e-6) return 0;
  const u = { x: (x.b.x - x.a.x) / l, y: (x.b.y - x.a.y) / l };
  const [s, t] = [y.a, y.b].map((p) => ({ le: (p.x - x.a.x) * u.x + (p.y - x.a.y) * u.y, loin: Math.abs((p.x - x.a.x) * u.y - (p.y - x.a.y) * u.x) })) as [{ le: number; loin: number }, { le: number; loin: number }];
  if (s.loin > PRES || t.loin > PRES) return 0;
  return Math.max(0, Math.min(l, Math.max(s.le, t.le)) - Math.max(0, Math.min(s.le, t.le)));
}
const trousDe = (h: PlanMaison) => placerOuvertures(h).map((o) => ({ cle: `${o.ouverture.type}/${modeleOuverture(o.ouverture)}`, p: versMonde(h, o.centre) }));
/** Ses portes et ses fenêtres qui étaient déjà là dans `ref`, au même point, quelle que soit la pièce : en défaisant une pièce, la fenêtre reste un moment sur un mur libre. */
export function trousEnPlace(x: PlanMaison, ref: readonly PlanMaison[]): Record<string, number> {
  const r: Record<string, number> = {};
  const trous = ref.flatMap(trousDe);
  for (const o of trousDe(x)) if (trous.some((y) => y.cle === o.cle && distance(o.p, y.p) <= PRES)) r[o.cle] = (r[o.cle] ?? 0) + 1;
  return r;
}
/** Ce que `x` a de pareil et au même endroit que `ref`, en quantités : « mur/bois » → mètres. Un mur du dehors devenu cloison, ou l'inverse, est toujours là ; `cloisons` : pas l'inverse, la cloison est alors de trop. */
export function enPlace(x: PlanMaison, ref: readonly PlanMaison[], cloisons = false): Record<string, number> {
  const r: Record<string, number> = {};
  const compter = (cle: string, q: number): void => { if (q > 1e-9) r[cle] = (r[cle] ?? 0) + q; };
  const murs = ref.flatMap(mursDe);
  for (const s of mursDe(x)) compter(s.cle, Math.min(distance(s.a, s.b), murs.reduce((n, y) => n + (y.matiere === s.matiere && !(cloisons && s.cle.startsWith('cloison') && y.cle !== s.cle) ? long(s, y) : 0), 0)) * s.part);
  Object.assign(r, trousEnPlace(x, ref));
  const lieux = ref.flatMap((h) => solsDedans({ ...h, souvenirs: undefined }).map((l) => ({ toit: h.toit, l, forme: formeDe(h, l.salleId) })));
  for (const l of solsDedans({ ...x, souvenirs: undefined })) {
    const forme = formeDe(x, l.salleId);
    for (const y of lieux) {
      const a = commun(forme, y.forme);
      if (a < 1e-6) continue;
      if (x.toit === y.toit) compter(`toit/${x.toit}`, a);
      for (const [sol, q] of Object.entries(l.surfaces)) compter(`sol/${sol}`, Math.min(a, q, y.l.surfaces[sol] ?? 0));
    }
  }
  return r;
}
/** Ce qui tient encore des murs de `d`, à part, depuis qu'ils ne bordent plus aucune pièce. */
export function restesAPart(d: PlanMaison, bouts: readonly Bout[]): Record<string, number> {
  const r: Record<string, number> = {};
  const [murs, trous] = [mursDe(d), trousDe(d)];
  for (const b of bouts) {
    const [famille, genre, matiere] = b.cle.split('/') as [string, string, string | undefined];
    const cle = famille === 'mur' ? `mur/${matiere}` : b.cle;
    const n = famille === 'mur' ? murs.reduce((t, y) => t + (y.matiere === `${matiere}/${genre === 'plein' ? '' : genre}` ? long(b, y) * y.part : 0), 0) : trous.filter((o) => o.cle === b.cle && distance(o.p, { x: (b.a.x + b.b.x) / 2, y: (b.a.y + b.b.y) / 2 }) <= PRES).length;
    if (n > 1e-9) r[cle] = (r[cle] ?? 0) + n;
  }
  return r;
}
/** Y avait-il déjà un mur à cet endroit de la maison `h` ? Un mur libre tracé ailleurs ne prend pas ceux d'une pièce ôtée. Dans le doute (maison jamais finie) : oui. */
export function etaitLa(h: PlanMaison, b: BatiMaison, p: Vec): boolean {
  const { debout, reperes } = b;
  if (!debout || !reperes || !estEnMurs(debout) || !estEnMurs(h)) return true;
  const passe = (m: PlanMurs, garde: (x: PlanMurs['murs'][number]) => boolean): boolean => {
    const coins = new Map(m.coins.map((c) => [c.id, versMonde(m, c)]));
    return m.murs.some((x) => garde(x) && projeter(p, coins.get(x.a)!, coins.get(x.b)!).d <= PRES);
  };
  return passe(debout, () => true) || passe(h, (x) => !!reperes[x.a] && !!reperes[x.b]);
}
