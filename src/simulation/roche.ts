import { ROCHES, SOLS } from '../carte/contrat';
import type { Carte, Gisement } from '../carte/contrat';
import { type IdRessource, RESSOURCES } from '../donnees/ressources';
import type { EtatJeu, MeublePose } from '../jeu/contrat';
import { coutRessource } from '../economie';
import { carteDe } from '../modele';
import { hacher } from '../rendu/alea';
import type { Vec } from '../rendu/contrat';
import type { CaseCreusee, Contenu, FormeRoche, ProjetRoche } from './contrat';
import { METAUX_LEGENDE, type Metal } from '../donnees/legendes';
import { ECART_VEINES, MAITRE, VEINES_LEGENDE } from './donnees/legendes';
import { BELLE_PIERRE, BRUT, DEMEURE, ETAGES_MINE, FILON, PAR_PROFONDEUR, POCHES, PORTE_ROCHE, PUITS_MINE, ROCHE, SANS_MINEUR } from './donnees/montagne';
import { HEURES_JOURNEE } from './donnees/travaux';
import { changer, entrees } from './monde';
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
const AUCUNE: readonly CaseCreusee[] = [];
const parEtage = new WeakMap<readonly CaseCreusee[], Map<number, readonly CaseCreusee[]>>();
/** La dernière liste de chaque étage : la même tant que l'on n'y a rien creusé, même si l'on a creusé ailleurs. */
const dernieres = new Map<number, readonly CaseCreusee[]>();
/** Les cases creusées à cet étage. −1 : la mine de plain-pied, les carrières et les demeures, comme avant les étages. */
export function creuseesA(etat: EtatJeu, etage = -1): readonly CaseCreusee[] {
  const l = etat.simulation?.montagne?.creusees;
  if (!l?.length) return AUCUNE;
  let par = parEtage.get(l);
  if (!par) {
    par = new Map();
    parEtage.set(l, par);
    if (!l.some((c) => c.etage !== undefined)) par.set(-1, l);
    else for (const n of new Set([-1, ...l.map((c) => c.etage ?? -1)])) {
      const siennes = l.filter((c) => (c.etage ?? -1) === n);
      const avant = dernieres.get(n);
      const liste = avant && avant.length === siennes.length && avant.every((c, i) => c === siennes[i]) ? avant : siennes;
      dernieres.set(n, liste);
      par.set(n, liste);
    }
  }
  return par.get(etage) ?? AUCUNE;
}
/** Les étages sont-ils allumés dans ce pays ? */
export const aDesEtages = (etat: EtatJeu): boolean => etat.simulation?.montagne?.filons !== undefined;
/** Ce point n'est que de la roche au premier étage, mais on a creusé dessous : l'étage où l'on est vraiment. Rien : dehors, ou au premier. */
export function etageSous(etat: EtatJeu, x: number, y: number): number | undefined {
  if (!aDesEtages(etat) || !estRoche(etat, Math.floor(x), Math.floor(y))) return undefined;
  const cle = cleRoche(Math.floor(x), Math.floor(y));
  if (creuseDe(etat).cases.has(cle)) return undefined;
  return [-2, -3, -4, -5].find((n) => creuseDe(etat, n).cases.has(cle));
}
export function creuseDe(etat: EtatJeu, etage = -1): Creuse {
  const l = creuseesA(etat, etage);
  if (!l.length) return RIEN;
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
  const l = creuseesA(etat);
  const carte = carteDe(etat);
  if (!l.length || !carte) return SANS_FACADE;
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
export const creuseEn = (etat: EtatJeu, p: Vec, etage = -1): CaseCreusee | undefined => creuseDe(etat, etage).cases.get(cleRoche(Math.floor(p.x), Math.floor(p.y)));
/** La demeure où se trouve ce point. */
export function demeureEn(etat: EtatJeu, p: Vec): Demeure | undefined {
  const c = creuseEn(etat, p);
  return c?.forme === 'salle' ? creuseDe(etat).demeures.find((d) => d.cases.includes(c)) : undefined;
}
/** La maison ou la demeure qui abrite ce meuble ; null dehors. */
export const logementDe = (etat: EtatJeu, f: Pick<MeublePose, 'maisonId' | 'x' | 'y'>): string | null => f.maisonId ?? (etat.simulation?.montagne ? demeureEn(etat, f)?.id ?? null : null);

// ───────────── Ce que donne une case ─────────────

const profondeurs = new WeakMap<Carte, Uint8Array>();
/** Mètres de roche entre chaque case et le pied de la montagne, 0 dehors, 255 au plus. */
export function profondeursDe(carte: Carte): Uint8Array {
  let d = profondeurs.get(carte);
  if (d) return d;
  const { cote, sols } = carte;
  d = new Uint8Array(sols.length).fill(255);
  let bord: number[] = [];
  sols.forEach((s, i) => { if (s !== MONTAGNE) [d![i], bord[bord.length]] = [0, i]; });
  for (let k = 1; k < 255 && bord.length; k++) {
    const suite: number[] = [];
    const voir = (i: number): void => { if (d![i] === 255) { d![i] = k; suite.push(i); } };
    for (const i of bord) {
      const x = i % cote;
      if (x) voir(i - 1);
      if (x < cote - 1) voir(i + 1);
      if (i >= cote) voir(i - cote);
      if (i < sols.length - cote) voir(i + cote);
    }
    bord = suite;
  }
  profondeurs.set(carte, d);
  return d;
}
const legendaires = new WeakMap<Carte, readonly Gisement[]>();
/** Les veines de mithril et de runite de ce pays : toujours les mêmes pour le même numéro, sans rien demander à la carte. */
export function veinesLegende(carte: Carte): readonly Gisement[] {
  const connues = legendaires.get(carte);
  if (connues) return connues;
  const d = profondeursDe(carte);
  const res: Gisement[] = [];
  METAUX_LEGENDE.forEach((metal, n) => {
    const v = VEINES_LEGENDE[metal];
    const notes: { i: number; note: number }[] = [];
    let surface = 0;
    d.forEach((p, i) => {
      if (p < v.de || p > v.a) return;
      surface++;
      const [x, y] = [i % carte.cote, Math.floor(i / carte.cote)];
      if (x > 8 && y > 8 && x < carte.cote - 9 && y < carte.cote - 9) notes.push({ i, note: hacher(carte.graine, x, y, 71 + n) });
    });
    if (!surface) return;
    const voulues = Math.max(1, Math.min(v.max, Math.round(surface / v.surface)));
    let posees = 0;
    for (const { i, note } of notes.sort((a, b) => a.note - b.note || a.i - b.i)) {
      const [x, y] = [(i % carte.cote) + 0.5, Math.floor(i / carte.cote) + 0.5];
      if (carte.lieux.some((l) => Math.hypot(l.x - x, l.y - y) < l.rayon + 4) || res.some((g) => Math.hypot(g.x - x, g.y - y) < ECART_VEINES)) continue;
      const part = (note * 7919) % 1;
      res.push({ ressource: `minerai_${metal}`, x, y, rayon: v.rayon[0] + (v.rayon[1] - v.rayon[0]) * part, richesse: 0.4 + 0.5 * part });
      if (++posees >= voulues) break;
    }
  });
  legendaires.set(carte, res);
  return res;
}
const complets = new WeakMap<Carte, readonly Gisement[]>();
/** Les gisements de ce pays. Les veines de légende viennent à la suite, et seulement si elles sont allumées : les rangs des autres ne changent pas. */
export function gisementsDe(etat: EtatJeu): readonly Gisement[] {
  const carte = carteDe(etat);
  if (!carte) return [];
  if (!etat.simulation?.legendes) return carte.gisements;
  let l = complets.get(carte);
  if (!l) complets.set(carte, (l = [...carte.gisements, ...veinesLegende(carte)]));
  return l;
}
const metalDe = (r: string): Metal | null => METAUX_LEGENDE.find((m) => r === `minerai_${m}`) ?? null;

/** Un bloc de roche de 3 m de côté : « colonne,rangée ». */
export const blocDe = (c: Vec): string => `${Math.floor(c.x / POCHES.cote)},${Math.floor(c.y / POCHES.cote)}`;
/** Combien de fois ce bloc s'est effondré : à chaque fois, il se tire au sort de nouveau. */
export const tirageDe = (etat: EtatJeu, etage: number, bloc: string): number => etat.simulation?.montagne?.tirages?.[`${etage}/${bloc}`] ?? 0;
/** Au premier étage de la mine, les étages allumés n'y laissent que le charbon, le fer et la pierre, et ce que le joueur avait déjà trouvé. */
export function gisementCompte(etat: EtatJeu, i: number, g: Pick<Gisement, 'ressource'>): boolean {
  if (!aDesEtages(etat) || etat.simulation!.montagne!.gardes?.includes(i)) return true;
  const brut = BRUT[g.ressource as IdRessource];
  return brut === undefined ? !metalDe(g.ressource) : brut === 'charbon' || brut === 'minerai_fer';
}
/** Le gisement où tombe cette case : le plus proche de son cœur. */
export function gisementEn(etat: EtatJeu, c: Vec): { i: number; g: Gisement } | null {
  let mieux: { i: number; g: Gisement } | null = null;
  let d = 1;
  // Une roche effondrée est neuve : la carte n'y dit plus que la nature de la pierre.
  const neuve = aDesEtages(etat) && tirageDe(etat, -1, blocDe(c)) > 0;
  gisementsDe(etat).forEach((g, i) => {
    const e = Math.hypot(c.x + 0.5 - g.x, c.y + 0.5 - g.y) / g.rayon;
    if (e < d && Object.hasOwn(RESSOURCES, g.ressource) && gisementCompte(etat, i, g) && !(neuve && BRUT[g.ressource as IdRessource])) [mieux, d] = [{ i, g }, e];
  });
  return mieux;
}
/** La poche où tombe cette case, loin dans une galerie. */
function pocheEn(etat: EtatJeu, forme: FormeRoche, c: Vec): Pick<Gisement, 'ressource' | 'richesse'> | null {
  const carte = carteDe(etat)!;
  const [x, y] = [Math.floor(c.x / POCHES.cote), Math.floor(c.y / POCHES.cote)];
  if (forme !== 'galerie' || hacher(carte.graine, x, y, 61) >= POCHES.chance) return null;
  const p = profondeursDe(carte)[c.y * carte.cote + c.x]!;
  const l = PAR_PROFONDEUR.filter((q) => q.de <= p);
  let reste = hacher(carte.graine, x, y, 62) * l.reduce((s, q) => s + q.poids, 0);
  const q = l.find((o) => (reste -= o.poids) < 0);
  return q ? { ressource: q.ressource, richesse: POCHES.richesse } : null;
}
function filonEn(etat: EtatJeu, forme: FormeRoche, c: Vec, etage = -1): Pick<Gisement, 'ressource' | 'richesse'> | null {
  if (!aDesEtages(etat)) return gisementEn(etat, c)?.g ?? pocheEn(etat, forme, c);
  // Avec les étages, creuser ne donne que des blocs ; le minerai se frappe ensuite, coup par coup (`filons.ts`).
  const g = etage === -1 ? gisementEn(etat, c)?.g : undefined;
  return g && !BRUT[g.ressource as IdRessource] ? g : null;
}
/** Dans un massif de grès ou de calcaire, une carrière rend aussi de la belle pierre, prise sur la pierre ordinaire. */
function blocs(etat: EtatJeu, forme: FormeRoche, c: Vec, pierre: number): Contenu {
  const carte = carteDe(etat)!;
  const belle = forme === 'carriere' ? BELLE_PIERRE.massifs[ROCHES[carte.varietes[c.y * carte.cote + c.x]!]!] : undefined;
  const n = belle ? Math.round(pierre * BELLE_PIERRE.part) : 0;
  return { pierre: pierre - n, ...(belle && n > 0 && { [belle]: n }) };
}
/** Ce qu'on tire d'une case, en unités entières : toujours pareil pour la même case du même pays. */
export function extrait(etat: EtatJeu, forme: FormeRoche, c: Vec, etage = -1): Contenu {
  const { pierre, heures } = ROCHE[forme];
  const la = filonEn(etat, forme, c, etage);
  if (!la) return blocs(etat, forme, c, pierre);
  const r = la.ressource as IdRessource;
  if (r === 'pierre') return blocs(etat, forme, c, Math.round(pierre * FILON.massif));
  const metal = metalDe(r);
  if (metal) return { pierre: 1, ...(hacher(carteDe(etat)!.graine, c.x, c.y, 73) < VEINES_LEGENDE[metal].chance && { [r]: 1 }) };
  const q = ((heures / HEURES_JOURNEE) * FILON.journee * (FILON.pauvre + FILON.riche * la.richesse)) / coutRessource(r);
  const n = Math.floor(q) + (hacher(carteDe(etat)!.graine, c.x, c.y, 47) < q % 1 ? 1 : 0);
  return { pierre: Math.max(1, Math.round(pierre * FILON.pierre)), ...(n > 0 && { [r]: n }) };
}
/** Ce que demande une case de galerie à cet étage : ses étais, et sa lumière. `i` : son rang dans le projet. */
export function materiauxDeCase(etage: number, i: number): Contenu {
  const f = ETAGES_MINE[etage]!;
  let r: Contenu = i % ROCHE.galerie.tous === 0 ? { bois: f.etais } : {};
  if (f.lumiere && i % f.lumiere.tous === 0) for (const [k, q] of entrees(f.lumiere.materiaux)) r = changer(r, k, q);
  return r;
}
/** Un puits, son échelle, et l'étage où il arrive. */
function morceauDuPuits(p: ProjetRoche): Morceau {
  const vers = (p.etage ?? -1) - 1;
  const o = { x: p.cases[0]!.x + 0.5, y: p.cases[0]!.y + 0.5 };
  return { cle: 'roche/puits', a: o, b: o, quantite: 1, heures: ETAGES_MINE[vers]!.heures * PUITS_MINE.facteur, materiaux: changer(materiauxDeCase(vers, 0), 'bois', PUITS_MINE.echelle), metier: 'mineur', niveau: 1, cases: [p.cases[0]!] };
}
const memoire = new WeakMap<ProjetRoche, { gisements: unknown; etages: boolean; morceaux: readonly Morceau[] }>();
/** Tout le projet, case par case, dans l'ordre où on l'ouvre. */
export function morceauxDuProjet(etat: EtatJeu, p: ProjetRoche): readonly Morceau[] {
  const gisements = gisementsDe(etat);
  const etages = aDesEtages(etat);
  const connu = memoire.get(p);
  if (connu && connu.gisements === gisements && connu.etages === etages) return connu.morceaux;
  const f = ROCHE[p.forme];
  const profond = p.etage === undefined ? null : ETAGES_MINE[p.etage]!;
  const morceaux = p.puits ? [morceauDuPuits(p)] : p.cases.map((c, i): Morceau => {
    const r = filonEn(etat, p.forme, c, p.etage)?.ressource as IdRessource | undefined;
    const metal = r ? metalDe(r) : null;
    const porte = p.porte && i === 0;
    const bois = (f.bois && i % f.tous === 0 ? f.bois : 0) + (porte ? PORTE_ROCHE.bois : 0);
    const o = { x: c.x + 0.5, y: c.y + 0.5 };
    return { cle: `roche/${p.forme}`, a: o, b: o, quantite: 1, heures: (profond?.heures ?? f.heures) * (metal ? VEINES_LEGENDE[metal].dur : 1) + (porte ? PORTE_ROCHE.heures : 0), materiaux: profond ? materiauxDeCase(p.etage!, i) : bois ? { bois } : {}, metier: metal || p.forme !== 'carriere' ? 'mineur' : 'carrier', niveau: metal ? MAITRE.niveau : !r || SANS_MINEUR.has(r) ? 1 : RESSOURCES[r].niveau, cases: [c] };
  });
  memoire.set(p, { gisements, etages, morceaux });
  return morceaux;
}
/** Ce qu'il reste à creuser d'un projet ; null s'il n'existe plus. */
export function resteDeRoche(etat: EtatJeu, id: string): readonly Morceau[] | null {
  const mt = etat.simulation?.montagne;
  const p = mt?.projets.find((x) => x.id === id);
  if (!p) return null;
  if (p.puits) return mt!.puits?.some((q) => q.x === p.cases[0]!.x && q.y === p.cases[0]!.y && q.de === (p.etage ?? -1)) ? [] : morceauxDuProjet(etat, p);
  const { cases } = creuseDe(etat, p.etage);
  return morceauxDuProjet(etat, p).filter((m) => !cases.has(cleRoche(m.cases![0]!.x, m.cases![0]!.y)));
}
