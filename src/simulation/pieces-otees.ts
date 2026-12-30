import { type PlanMaison, type PlanMurs, estEnMurs } from '../modele/plan';
import { contient, distance, intersection, aire, projeter, versMonde } from '../modele/geometrie';
import { contoursMonde } from '../modele/etat';
import { contourSalle } from '../modele/segments-graphe';
import { deriver } from '../modele/pont';
import type { Vec } from '../rendu/contrat';
import type { BatiMaison } from './contrat';

/**
 * Une pièce qu'on ôte d'une maison (décision du créateur). Remise EXACTEMENT où elle était dans les six heures, elle revient gratuite et bâtie ; retracée
 * ailleurs, même sur la même maison, même d'une demi-case, elle est neuve. `BatiMaison.postes` compte pour toute la maison, sans dire où : ce qui est bâti
 * d'une pièce ôtée doit donc quitter ce compte, avec sa place, avant que la pièce neuve n'y puise. Géométrie seule ; les comptes sont dans `chantiers.ts`.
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
  /** Les pièces parties : une seule, sauf dans une rallonge jamais finie, dont on ne sait plus que les coins. */
  ids: readonly string[];
  /** Ses coins à elle, et tous ceux de son contour. */
  reperes: Readonly<Record<string, Vec>>;
  place: readonly Vec[];
  /** Les salles qui n'étaient pas bâties quand on l'a ôtée, à ne pas servir avec ce qui était à elle. */
  neuves: ReadonlySet<string>;
  /** La maison juste avant et juste après, pour savoir ce qui était à elle. Absent : on ne sait que ce que le plan ne veut plus. */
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
  let reste: PlanMaison | null = avant;
  for (const id of parties.filter((x) => sue(x) && (retracees.has(x) || !couverte(formeDe(avant!, x))))) {
    const apres = sansSalles(reste!, new Set([id]));
    otees.push({ ids: [id], reperes: coinsAElle(avant!, id), place: contourDe(avant!, id), neuves: enTravaux, avant: reste!, apres });
    reste = apres;
  }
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
/** Les salles de cette maison où la pièce ôtée est revenue : au même endroit, ou refermée avec un mur qui était resté. */
export function sallesRevenues(h: PlanMaison, b: BatiMaison): readonly string[] {
  if (!b.ote?.length || !estEnMurs(h)) return [];
  const siens = Object.entries(b.reperes ?? {});
  const refermees = salles(h).filter((id) => b.pieces.includes(id) && siens.some(([c]) => coinsDe(h, id).has(c)));
  if (refermees.length) return refermees;
  const la = salles(h).map((id) => ({ id, c: contourDe(h, id) })).filter(({ c }) => c.every((p) => b.ote!.some((q) => distance(p, q) <= PRES)) && siens.some(([, p]) => auBord(c, p)));
  return siens.every(([, p]) => la.some(({ c }) => auBord(c, p))) ? la.map((x) => x.id) : [];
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
