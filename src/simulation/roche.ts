import { SOLS } from '../carte/contrat';
import type { Gisement } from '../carte/contrat';
import { type IdRessource, RESSOURCES } from '../donnees/ressources';
import type { EtatJeu, MeublePose } from '../jeu/contrat';
import { coutRessource } from '../economie';
import { carteDe } from '../modele';
import { hacher } from '../rendu/alea';
import type { Vec } from '../rendu/contrat';
import type { CaseCreusee, Contenu, FormeRoche, ProjetRoche } from './contrat';
import { DEMEURE, FILON, PORTE_ROCHE, ROCHE } from './donnees/montagne';
import { HEURES_JOURNEE } from './donnees/travaux';
import type { Morceau } from './troncons';

/** La roche creusée : ce qui l'est, ce qu'elle donne, les demeures. Lecture seule ; ce qui change l'état est dans `montagne.ts`. */

const MONTAGNE = SOLS.indexOf('montagne');
export const estRoche = (etat: EtatJeu, x: number, y: number): boolean => {
  const c = carteDe(etat);
  return !!c && x >= 0 && y >= 0 && x < c.cote && y < c.cote && c.sols[y * c.cote + x] === MONTAGNE;
};
export interface Creuse {
  /** « x,y » → la case. */
  cases: ReadonlyMap<string, CaseCreusee>;
  demeures: readonly Demeure[];
  /** Salles encore trop petites pour qu'on y vive. */
  ebauches: readonly Demeure[];
}
/** Une salle habitable : des cases d'un seul tenant. */
export interface Demeure {
  /** « demeure:x,y », d'après sa première case. */
  id: string;
  cases: readonly CaseCreusee[];
  centre: Vec;
}
const RIEN: Creuse = { cases: new Map(), demeures: [], ebauches: [] };
const lus = new WeakMap<readonly CaseCreusee[], Creuse>();
export const cleRoche = (x: number, y: number): string => `${x},${y}`;
const VOISINES = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
export const voisines = (c: Vec): Vec[] => VOISINES.map(([dx, dy]) => ({ x: c.x + dx, y: c.y + dy }));
export function creuseDe(etat: EtatJeu): Creuse {
  const l = etat.simulation?.montagne?.creusees;
  if (!l?.length) return RIEN;
  let r = lus.get(l);
  if (r) return r;
  const cases = new Map(l.map((c) => [cleRoche(c.x, c.y), c]));
  const vues = new Set<CaseCreusee>();
  const demeures: Demeure[] = [];
  const ebauches: Demeure[] = [];
  for (const c of l) {
    if (c.forme !== 'salle' || vues.has(c)) continue;
    const salle = new Set([c]);
    for (const q of salle) for (const v of voisines(q)) { const n = cases.get(cleRoche(v.x, v.y)); if (n?.forme === 'salle') salle.add(n); }
    for (const q of salle) vues.add(q);
    const liste = [...salle];
    const [mx, my] = [liste.reduce((s, q) => s + q.x, 0) / liste.length, liste.reduce((s, q) => s + q.y, 0) / liste.length];
    const milieu = liste.reduce((a, b) => (Math.hypot(b.x - mx, b.y - my) < Math.hypot(a.x - mx, a.y - my) - 1e-9 ? b : a));
    (salle.size < DEMEURE.min ? ebauches : demeures).push({ id: `demeure:${cleRoche(c.x, c.y)}`, cases: liste, centre: { x: milieu.x + 0.5, y: milieu.y + 0.5 } });
  }
  lus.set(l, (r = { cases, demeures, ebauches }));
  return r;
}
/** Un bord de case, du côté où l'on sort ; `x`, `y` : son milieu. */
export interface BordRoche extends Vec {
  angle: number;
}
/** La façade d'une demeure : une porte là où on l'a ouverte depuis dehors, et tout le reste maçonné. */
export interface Facades {
  portes: readonly BordRoche[];
  murs: readonly (BordRoche & { a: Vec; b: Vec })[];
}
const SANS_FACADE: Facades = { portes: [], murs: [] };
const EAU = SOLS.indexOf('eau');
const facades = new WeakMap<readonly CaseCreusee[], { carte: unknown; f: Facades }>();
export function facadesDe(etat: EtatJeu): Facades {
  const l = etat.simulation?.montagne?.creusees;
  const carte = carteDe(etat);
  if (!l?.length || !carte) return SANS_FACADE;
  const connu = facades.get(l);
  if (connu?.carte === carte) return connu.f;
  const rang = new Map(l.map((c, i) => [cleRoche(c.x, c.y), i]));
  const [portes, murs]: [BordRoche[], (BordRoche & { a: Vec; b: Vec })[]] = [[], []];
  l.forEach((c, i) => {
    if (c.forme !== 'salle') return;
    const autour = VOISINES.map(([dx, dy]) => ({ dx, dy, x: c.x + dx, y: c.y + dy, r: rang.get(cleRoche(c.x + dx, c.y + dy)) }));
    const dehors = autour.filter((v) => (v.r === undefined ? !estRoche(etat, v.x, v.y) : l[v.r]!.forme === 'carriere'));
    if (!dehors.length) return;
    // On est entré par ici s'il n'y avait encore rien d'ouvert à côté. L'ordre des cases le dit, et ne change plus.
    const entree = !autour.some((v) => v.r !== undefined && v.r < i && l[v.r]!.forme !== 'carriere');
    const porte = entree ? dehors.find((v) => (v.r === undefined ? carte.sols[v.y * carte.cote + v.x] !== EAU : v.r < i)) : undefined;
    for (const v of dehors) {
      const o = { x: c.x + 0.5 + v.dx / 2, y: c.y + 0.5 + v.dy / 2, angle: Math.atan2(v.dy, v.dx) };
      if (v === porte) portes.push(o);
      else murs.push({ ...o, a: { x: o.x - v.dy / 2, y: o.y - v.dx / 2 }, b: { x: o.x + v.dy / 2, y: o.y + v.dx / 2 } });
    }
  });
  const f = { portes, murs };
  facades.set(l, { carte, f });
  return f;
}
export const creuseEn = (etat: EtatJeu, p: Vec): CaseCreusee | undefined => creuseDe(etat).cases.get(cleRoche(Math.floor(p.x), Math.floor(p.y)));
/** La demeure où se trouve ce point. */
export function demeureEn(etat: EtatJeu, p: Vec): Demeure | undefined {
  const c = creuseEn(etat, p);
  return c?.forme === 'salle' ? creuseDe(etat).demeures.find((d) => d.cases.includes(c)) : undefined;
}
/** La maison ou la demeure qui abrite ce meuble ; null dehors. */
export const logementDe = (etat: EtatJeu, f: Pick<MeublePose, 'maisonId' | 'x' | 'y'>): string | null => f.maisonId ?? (etat.simulation?.montagne ? demeureEn(etat, f)?.id ?? null : null);

// ───────────── Ce que donne une case ─────────────

/** Le gisement où tombe cette case : le plus proche de son cœur. */
export function gisementEn(etat: EtatJeu, c: Vec): { i: number; g: Gisement } | null {
  let mieux: { i: number; g: Gisement } | null = null;
  let d = 1;
  carteDe(etat)?.gisements.forEach((g, i) => {
    const e = Math.hypot(c.x + 0.5 - g.x, c.y + 0.5 - g.y) / g.rayon;
    if (e < d && Object.hasOwn(RESSOURCES, g.ressource)) [mieux, d] = [{ i, g }, e];
  });
  return mieux;
}
/** Ce qu'on tire d'une case, en unités entières : toujours pareil pour la même case du même pays. */
export function extrait(etat: EtatJeu, forme: FormeRoche, c: Vec): Contenu {
  const { pierre, heures } = ROCHE[forme];
  const la = gisementEn(etat, c);
  if (!la) return { pierre };
  const r = la.g.ressource as IdRessource;
  if (r === 'pierre') return { pierre: Math.round(pierre * FILON.massif) };
  const q = ((heures / HEURES_JOURNEE) * FILON.journee * (FILON.pauvre + FILON.riche * la.g.richesse)) / coutRessource(r);
  const n = Math.floor(q) + (hacher(carteDe(etat)!.graine, c.x, c.y, 47) < q % 1 ? 1 : 0);
  return { pierre: Math.max(1, Math.round(pierre * FILON.pierre)), ...(n > 0 && { [r]: n }) };
}
const memoire = new WeakMap<ProjetRoche, { carte: unknown; morceaux: readonly Morceau[] }>();
/** Tout le projet, case par case, dans l'ordre où on l'ouvre. */
export function morceauxDuProjet(etat: EtatJeu, p: ProjetRoche): readonly Morceau[] {
  const carte = carteDe(etat);
  const connu = memoire.get(p);
  if (connu && connu.carte === carte) return connu.morceaux;
  const f = ROCHE[p.forme];
  const morceaux = p.cases.map((c, i): Morceau => {
    const la = gisementEn(etat, c);
    const r = la && la.g.ressource !== 'pierre' ? RESSOURCES[la.g.ressource as IdRessource] : null;
    const porte = p.porte && i === 0;
    const bois = (f.bois && i % f.tous === 0 ? f.bois : 0) + (porte ? PORTE_ROCHE.bois : 0);
    const o = { x: c.x + 0.5, y: c.y + 0.5 };
    return { cle: `roche/${p.forme}`, a: o, b: o, quantite: 1, heures: f.heures + (porte ? PORTE_ROCHE.heures : 0), materiaux: bois ? { bois } : {}, metier: p.forme === 'carriere' ? 'carrier' : 'mineur', niveau: r?.niveau ?? 1, cases: [c] };
  });
  memoire.set(p, { carte, morceaux });
  return morceaux;
}
/** Ce qu'il reste à creuser d'un projet ; null s'il n'existe plus. */
export function resteDeRoche(etat: EtatJeu, id: string): readonly Morceau[] | null {
  const p = etat.simulation?.montagne?.projets.find((x) => x.id === id);
  if (!p) return null;
  const { cases } = creuseDe(etat);
  return morceauxDuProjet(etat, p).filter((m) => !cases.has(cleRoche(m.cases![0]!.x, m.cases![0]!.y)));
}
