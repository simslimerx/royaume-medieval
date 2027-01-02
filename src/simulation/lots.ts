import { carteDe } from '../modele';
import type { EtatJeu } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import { enRangs, milieuDe, solMoyen } from './champs';
import type { Consigne, Ordre, Parcelle, Personne } from './contrat';
import { FUMIER } from './donnees/elevage';
import { CHAMP } from './donnees/travaux';
import { type Monde, MINUTES_JOUR, ajouterA, fermer, nouvelId, ouvrir, remplacer, retirer, version } from './monde';
import { couperNoms, reunirNoms } from './noms-lieux';
import type { ResultatTache } from './taches';

/**
 * Un champ est d'un seul tenant (décision du créateur) : des bandes de terre qui ne se touchent pas sont autant de champs, chacun avec sa semence.
 * Deux cases se touchent par un CÔTÉ ; par un coin, non. Un bout de moins de `CHAMP.min` m² ne fait pas un champ : il reste avec son voisin le plus proche.
 * À l'inverse, de la terre peinte ou rendue entre deux champs les réunit, s'ils ont la même semence et en sont au même point (`memePoint`).
 */

const COTES = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
const cle = (x: number, y: number): string => `${x},${y}`;

/** Les morceaux d'un seul tenant, du plus grand au plus petit. */
function morceaux(cases: readonly Vec[]): Vec[][] {
  const reste = new Map(cases.map((c) => [cle(c.x, c.y), c]));
  const res: Vec[][] = [];
  for (const [k, c] of reste) {
    reste.delete(k);
    const l = [c];
    for (let i = 0; i < l.length; i++) for (const [dx, dy] of COTES) {
      const v = cle(l[i]!.x + dx, l[i]!.y + dy);
      const q = reste.get(v);
      if (q) { reste.delete(v); l.push(q); }
    }
    res.push(l);
  }
  return res.sort((a, b) => b.length - a.length);
}
const ecart = (l: readonly Vec[], c: Vec): number => l.reduce((d, q) => Math.min(d, Math.hypot(q.x - c.x, q.y - c.y)), Infinity);
const plusPres = (lots: readonly (readonly Vec[])[], de: readonly Vec[]): number => {
  let [mieux, d] = [0, Infinity];
  lots.forEach((l, i) => { const e = Math.min(...de.map((c) => ecart(l, c))); if (e < d) [mieux, d] = [i, e]; });
  return mieux;
};
const lotsVus = new WeakMap<readonly Vec[], readonly (readonly Vec[])[]>();
/** Les champs que font ces cases, le plus grand d'abord. Un seul : la liste reçue, telle quelle. */
export function lotsDe(cases: readonly Vec[]): readonly (readonly Vec[])[] {
  let r = lotsVus.get(cases);
  if (r) return r;
  const tous = morceaux(cases);
  const grands = tous.filter((l) => l.length >= CHAMP.min);
  if (grands.length < 2) r = [cases];
  else {
    const avec = grands.map((l) => [...l]);
    for (const l of tous) if (l.length < CHAMP.min) avec[plusPres(grands, l)]!.push(...l);
    r = avec.map(enRangs);
    for (const l of r) lotsVus.set(l, [l]);
  }
  lotsVus.set(cases, r);
  return r;
}

/** Les charges de fumier qu'il faut pour un champ. */
export const chargesDeFumier = (surface: number): number => Math.max(1, Math.ceil(surface / FUMIER.couvre - 1e-6));

const CLES = ['p:', 's:', 'w:', 'd:meteo/paille/', 'd:elevage/fumier/'];
/** La même clé de travail, pour chacun de ces champs ; null : elle ne parle pas de `de`. */
const clesPour = (c: string | undefined, de: string, vers: readonly string[]): string[] | null => {
  const t = c === undefined ? undefined : CLES.find((x) => c === x + de);
  return t === undefined ? null : vers.map((id) => t + id);
};
/** Tout ce que l'on a promis au champ `de` vaut pour `vers` : ordres, travail en cours, ordres permanents, avis. */
function renvoyer(m: Monde, de: string, vers: readonly string[], autour?: Parcelle): void {
  const [premier] = vers as [string];
  const consignes = (l: readonly Consigne[]): readonly Consigne[] => (l.some((c) => c.parcelleId === de) ? l.flatMap((c) => (c.parcelleId === de ? vers.map((parcelleId) => ({ ...c, parcelleId })) : [c])) : l);
  const ordres = (l: readonly Ordre[]): readonly Ordre[] => (l.some((o) => clesPour(o.cle, de, vers)) ? l.flatMap((o) => (clesPour(o.cle, de, vers) ?? [null]).map((k, i): Ordre => {
    if (k === null) return o;
    if (!i) return { ...o, cle: k };
    // Le premier a déjà remplacé ceux d'avant.
    const { remplace: _remplace, entame: _entame, ...reste } = o;
    return { ...reste, id: nouvelId(m, 'ordre'), cle: k };
  })) : l);
  for (const p of [...m.sim.personnes]) {
    const a = p.activite;
    const travail = clesPour(a.cle, de, vers)?.[0];
    const q: Personne = {
      ...p, ordres: ordres(p.ordres), consignes: consignes(p.consignes),
      ...(p.consignesEnAttente && { consignesEnAttente: { ...p.consignesEnAttente, liste: consignes(p.consignesEnAttente.liste) } }),
      ...((travail !== undefined || a.vers === de) && { activite: { ...a, ...(travail !== undefined && { cle: travail }), ...(a.vers === de && { vers: premier }) } }),
    };
    if (q.ordres !== p.ordres || q.consignes !== p.consignes || q.activite !== p.activite || (p.consignesEnAttente && q.consignesEnAttente!.liste !== p.consignesEnAttente.liste)) remplacer(m.sim.personnes, q);
  }
  // Une feuille du babillard ne porte qu'un travail : coupé en plusieurs, le champ y devient un endroit.
  if (m.sim.avis?.some((a) => a.travail.parcelleId === de)) m.sim.avis = m.sim.avis.map((a) => {
    if (a.travail.parcelleId !== de) return a;
    const { parcelleId: _de, ...travail } = a.travail;
    return { ...a, travail: autour ? { ...travail, zone: { x: autour.x, y: autour.y, rayon: Math.max(...autour.cases.map((c) => Math.hypot(c.x + 0.5 - autour.x, c.y + 0.5 - autour.y))) + 1 } } : { ...travail, parcelleId: premier } };
  });
}
/** L'eau et la paille déjà portées là, par champ. Undefined : on l'oublie. */
function porterSoins(m: Monde, eau: Readonly<Record<string, number | undefined>>, paille: Readonly<Record<string, NonNullable<NonNullable<Monde['sim']['meteo']>['paille']>[string] | undefined>>): void {
  const sans = <T>(o: Readonly<Record<string, T | undefined>>): Record<string, T> => Object.fromEntries(Object.entries(o).filter((x): x is [string, T] => x[1] !== undefined));
  if (m.sim.cuisine && Object.keys(eau).length) m.sim.cuisine = { ...m.sim.cuisine, arrosages: sans({ ...m.sim.cuisine.arrosages, ...eau }) };
  if (m.sim.meteo && Object.keys(paille).length) {
    const { paille: avant, ...reste } = m.sim.meteo;
    const apres = sans({ ...avant, ...paille });
    m.sim.meteo = { ...reste, ...(Object.keys(apres).length && { paille: apres }) };
  }
}

/** Un champ en plusieurs morceaux devient plusieurs champs. Ce qui se compte (graines, travail fait, eau, paille) se partage selon la surface ; le reste est le même partout. Le plus grand garde l'identifiant. */
function separer(m: Monde, p: Parcelle): void {
  const lots = p.exterieurId === undefined ? lotsDe(p.cases) : [p.cases];
  if (lots.length < 2) return;
  const cachees = lots.map((): Vec[] => []);
  for (const c of p.cachees ?? []) cachees[plusPres(lots, [c])]!.push(c);
  // La bonté de la terre change d'un morceau à l'autre, mais leur total est celui d'avant.
  const total = solMoyen(m.etat, p.culture, p.cases);
  const { cachees: _cachees, epandu, ...reste } = p;
  const neufs = lots.map((cases, i): Parcelle => {
    const part = cases.length / p.surface;
    return {
      ...reste, id: i ? nouvelId(m, 'parcelle') : p.id, cases, ...milieuDe(cases), surface: cases.length, sol: total > 0 ? (solMoyen(m.etat, p.culture, cases) * p.sol) / total : p.sol,
      fait: p.fait * part, graines: p.graines * part, ...(epandu !== undefined && { epandu: (epandu * chargesDeFumier(cases.length)) / chargesDeFumier(p.surface) }), ...(cachees[i]!.length && { cachees: cachees[i]! }),
    };
  });
  neufs.forEach((q, i) => (i ? ajouterA(m.sim.parcelles, q) : remplacer(m.sim.parcelles, q)));
  const [eau, paille] = [m.sim.cuisine?.arrosages[p.id], m.sim.meteo?.paille?.[p.id]];
  const chacun = <T>(f: (part: number) => T): Record<string, T> => Object.fromEntries(neufs.map((q) => [q.id, f(q.surface / p.surface)]));
  porterSoins(m, eau === undefined ? {} : chacun((k) => eau * k), paille === undefined ? {} : chacun((k) => ({ ...paille, fait: paille.fait * k })));
  couperNoms(m, neufs);
  renvoyer(m, p.id, neufs.map((q) => q.id), p);
}

/** Ont-ils la même semence, au même stade ? Encore à semer, seul compte le travail qui reste ; ce qui pousse doit avoir été semé le même jour et avoir poussé pareil. */
function memePoint(m: Monde, a: Parcelle, b: Parcelle): boolean {
  if (a.culture !== b.culture || a.ensuite !== b.ensuite || a.phase !== b.phase || !!a.fume !== !!b.fume || !!a.fumer !== !!b.fumer || !!a.risque !== !!b.risque) return false;
  const [x, y] = [m.sim.meteo?.paille?.[a.id], m.sim.meteo?.paille?.[b.id]];
  if ((x || y) && !(x?.couvert && y?.couvert)) return false;
  if (a.phase === 'friche' || a.phase === 'bechee') return true;
  return Math.abs(a.croissance - b.croissance) < 0.01 && Math.abs(a.depuis - b.depuis) < MINUTES_JOUR && a.avant === b.avant && (a.araire ?? 0) >= 0.5 === (b.araire ?? 0) >= 0.5;
}
function seTouchent(a: Parcelle, b: Parcelle): boolean {
  const la = new Set(a.cases.map((c) => cle(c.x, c.y)));
  return b.cases.some((c) => COTES.some(([dx, dy]) => la.has(cle(c.x + dx, c.y + dy))));
}
/** `b` rejoint `a`. Ce qui se compte s'ajoute ; une part se fond selon la surface, et la récolte attendue reste la somme des deux. */
function fondre(m: Monde, a: Parcelle, b: Parcelle): Parcelle {
  const surface = a.surface + b.surface;
  const cases = enRangs([...a.cases, ...b.cases]);
  const cachees = [...(a.cachees ?? []), ...(b.cachees ?? [])];
  const moyen = (f: (p: Parcelle) => number, poids: (p: Parcelle) => number = (p) => p.surface): number => { const n = poids(a) + poids(b); return n > 0 ? (f(a) * poids(a) + f(b) * poids(b)) / n : f(a); };
  const grand = b.surface > a.surface ? b : a;
  const { pille: _pille, soif: _soif, araire: _araire, arrose: _arrose, epandu: _epandu, avant: _avant, origine: _origine, cachees: _cachees, ...reste } = a;
  const parts = Object.fromEntries((['pille', 'soif', 'araire'] as const).flatMap((k) => ((v) => (v > 0 ? [[k, v]] : []))(moyen((p) => p[k] ?? 0))));
  const arrose = Math.min(a.arrose ?? 0, b.arrose ?? 0);
  const epandu = moyen((p) => (p.epandu ?? 0) / chargesDeFumier(p.surface)) * chargesDeFumier(surface);
  const r: Parcelle = {
    ...reste, ...milieuDe(cases), cases, surface, ...(cachees.length && { cachees }), priorite: a.priorite > b.priorite ? a.priorite : b.priorite, depuis: grand.depuis, ...(grand.origine && { origine: grand.origine }), ...(grand.avant && { avant: grand.avant }),
    sol: moyen((p) => p.sol), soin: moyen((p) => p.soin, (p) => p.surface * p.sol), croissance: moyen((p) => p.croissance), herbes: moyen((p) => p.herbes), fait: a.fait + b.fait, graines: a.graines + b.graines,
    ...parts, ...(arrose > 0 && { arrose }), ...(epandu > 0 && { epandu }), ...(b.aReunir && { aReunir: true as const }),
  };
  retirer(m.sim.parcelles, b.id);
  remplacer(m.sim.parcelles, r);
  const eaux = m.sim.cuisine?.arrosages ?? {};
  const [x, y] = [m.sim.meteo?.paille?.[a.id], m.sim.meteo?.paille?.[b.id]];
  porterSoins(m, eaux[a.id] === undefined && eaux[b.id] === undefined ? {} : { [a.id]: (eaux[a.id] ?? 0) + (eaux[b.id] ?? 0), [b.id]: undefined }, x && y ? { [a.id]: { ...x, fait: x.fait + y.fait }, [b.id]: undefined } : {});
  reunirNoms(m, `champ/${a.id}`, `champ/${b.id}`, b.surface > a.surface);
  renvoyer(m, b.id, [a.id]);
  return r;
}
/** Réunit ce champ à ceux qu'il touche, s'ils en sont au même point. Le plus ancien garde l'identifiant ; il est rendu. Le joueur vient de les relier : ceux qui n'en sont pas encore au même point attendront. */
export function reunir(m: Monde, id: string): string {
  for (;;) {
    const p = m.sim.parcelles.find((x) => x.id === id);
    if (!p) return id;
    // Une miette qui touche un voisin ne réunit pas deux champs : il faudrait les séparer aussitôt.
    const q = m.sim.parcelles.find((x) => x !== p && x.exterieurId === undefined && x.surface + p.surface <= CHAMP.max && memePoint(m, p, x) && seTouchent(p, x) && lotsDe([...p.cases, ...x.cases]).length === 1);
    if (!q) return id;
    const [a, b] = m.sim.parcelles.indexOf(q) < m.sim.parcelles.indexOf(p) ? [q, p] : [p, q];
    id = fondre(m, a, b).id;
  }
}
/** Met d'accord tous les champs avec cette règle. Rend vrai si quelque chose a changé. */
export function accorderLots(m: Monde): boolean {
  const avant = version(m.sim.parcelles);
  for (const p of [...m.sim.parcelles]) separer(m, p);
  for (const id of m.sim.parcelles.filter((p) => p.aReunir).map((p) => p.id)) reunir(m, id);
  return version(m.sim.parcelles) !== avant;
}
/** Le champ qu'on vient de tracer : ses lots, réunis aux voisins de même semence. Rend les champs où sont ces cases. */
export function rangerLeTrace(m: Monde, id: string): string[] {
  const p = m.sim.parcelles.find((x) => x.id === id)!;
  const { length } = m.sim.parcelles;
  separer(m, p);
  const lots = [id, ...m.sim.parcelles.slice(length).map((x) => x.id)];
  for (const l of lots) {
    const reuni = reunir(m, l);
    const q = m.sim.parcelles.find((x) => x.id === reuni);
    if (q && m.sim.parcelles.some((x) => x !== q && x.exterieurId === undefined && x.culture === q.culture && seTouchent(q, x))) remplacer(m.sim.parcelles, { ...q, aReunir: true });
  }
  const la = new Set(p.cases.map((c) => cle(c.x, c.y)));
  return m.sim.parcelles.filter((x) => x.cases.some((c) => la.has(cle(c.x, c.y)))).map((x) => x.id);
}
/** À l'ouverture d'une partie : les champs tracés en plusieurs morceaux se séparent. L'état lui-même si chacun est déjà d'un seul tenant. */
export function separerChamps(etat: EtatJeu): ResultatTache {
  if (!etat.simulation || !carteDe(etat) || !etat.simulation.parcelles.some((p) => p.exterieurId === undefined && lotsDe(p.cases).length > 1)) return { ok: true, etat };
  const m = ouvrir(etat);
  for (const p of [...m.sim.parcelles]) separer(m, p);
  return { ok: true, etat: fermer(m) };
}
