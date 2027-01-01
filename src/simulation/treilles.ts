import { solEn } from '../carte/lecture';
import type { EtatJeu, TracePose } from '../jeu/contrat';
import { carteDe } from '../modele';
import { longeUnRang } from '../modele/regles';
import type { Vec } from '../rendu/contrat';
import { estFait } from './bati';
import type { Personne } from './contrat';
import { DELAI_DEMOLITION } from './donnees/chantiers';
import { lieuFerme } from './atteindre';
import { TRAVAUX } from './donnees/travaux';
import { CONSEIL_VIGNE, VIGNE } from './donnees/vigne';
import type { Monde } from './monde';
import { type Travail, auTravail, estInaccessible, raisonBlocage } from './travaux';
import type { BoutDeRang, Ceps, EtatTreilles } from './treilles-etat';
import { partDe, plagesCouvertes, plagesNues, traceVoulue } from './troncons';
import { campagne, joursAvantPremierRaisin, tempsDeTailler } from './vigne';

/**
 * LA VIGNE se plante en rangs, et seulement ainsi (décision du créateur) : ce sont les « rangs de vigne » du Jardin, au mètre, dans une ancienne partie comme
 * dans une neuve. On les taille l'hiver, on les vendange à l'automne ; ils ne meurent jamais, et ne réclament rien : ce travail n'est pas dans
 * `tousLesTravaux`. Y vont un vigneron de métier, à la solde du joueur (`rangDuVigneron`), qui n'a vraiment plus rien d'autre à faire (`rangAuRepos`), et
 * qui en reçoit l'ordre.
 *
 * TOUT SE COMPTE PAR MÈTRE DE TERRAIN (`treilles-etat.ts`), jamais par tracé : un tracé dit seulement où le joueur veut de la vigne. Ce qu'il en veut et qui
 * n'est pas encore en terre est un chantier (`chantiers.ts`), au prix de la recette. Arrachés depuis `DELAI_DEMOLITION`, les ceps sont perdus : au même
 * endroit, on replante, on paie et l'on attend un hiver. Avant, le rang revient tel qu'il était, vendange déjà cueillie comprise.
 */
export const RANG = 'rang_vigne';
type Ouvrage = 'tailler_vigne' | 'vendanger';
type Bout = BoutDeRang;
const LISTE: Readonly<Record<Ouvrage, 'taille' | 'vendange'>> = { tailler_vigne: 'taille', vendanger: 'vendange' };
const CLE = `trace/${RANG}`;
/** En dessous (m), un bout ne se voit pas : `troncons.ts` le laisse aussi. */
const MIETTE = 0.05;
/** Un chantier plante au plus tant de mètres : le rang se remplit à mesure. */
const PAR_CHANTIER = 10;
/** Il manque moins que cela : le rang est planté. */
const RESTE = 0.3;
const long = ({ a, b }: Bout): number => Math.hypot(b.x - a.x, b.y - a.y);
const metresDe = (l: readonly Bout[]): number => l.reduce((s, x) => s + long(x), 0);
const couverts = (b: Bout, par: readonly Bout[]): Bout[] => plagesCouvertes(b, par).map((p) => partDe({ a: b.a, b: b.b }, p));
const nus = (b: Bout, par: readonly Bout[]): Bout[] => plagesNues(b, par).map((p) => partDe({ a: b.a, b: b.b }, p));
/** Ces bouts, chaque mètre une seule fois. */
const uneFois = (l: readonly Bout[], deja: readonly Bout[] = []): Bout[] => l.reduce<Bout[]>((res, v) => [...res, ...nus(v, [...deja, ...res])], []);
/** Ajoute un bout, soudé au dernier s'il le prolonge tout droit. */
function ajouter<T extends Bout>(l: readonly T[], x: T): T[] {
  const d = l.at(-1);
  if (d && (d as Ceps).an === (x as Ceps).an && !(d as Ceps).serre && Math.hypot(d.b.x - x.a.x, d.b.y - x.a.y) < 1e-6) {
    const croix = (d.b.x - d.a.x) * (x.b.y - x.a.y) - (d.b.y - d.a.y) * (x.b.x - x.a.x);
    if (Math.abs(croix) < 1e-6 * Math.max(1, long(d) * long(x)) && (d.b.x - d.a.x) * (x.b.x - x.a.x) + (d.b.y - d.a.y) * (x.b.y - x.a.y) > 0) return [...l.slice(0, -1), { ...d, b: x.b }];
  }
  return [...l, x];
}
const estRang = (t: TracePose): boolean => t.type === RANG;

/** Le pas auquel on regarde si un vieux rang en serre un autre (m). */
const PAS_SERRE = 0.25;
/**
 * Des rangs que l'on n'a pas plantés soi-même, chaque mètre de terrain une seule fois. On pouvait autrefois les serrer pour décorer : à moins de l'écart que
 * la pose exige aujourd'hui (`longeUnRang`), seul le premier donne ; les autres restent là, `serre`.
 */
function vieuxRangs(traces: readonly TracePose[], deja: readonly Ceps[] = []): Ceps[] {
  const res: Ceps[] = [];
  const paires: (readonly [Vec, Vec])[] = deja.filter((c) => !c.serre).map(({ a, b }) => [a, b] as const);
  for (const v of uneFois(traces.flatMap(traceVoulue), deja)) {
    const n = Math.max(1, Math.ceil(long(v) / PAS_SERRE));
    const neufs: Ceps[] = [];
    for (let i = 0; i < n; i++) {
      const x = partDe({ a: v.a, b: v.b }, [(long(v) * i) / n, (long(v) * (i + 1)) / n]);
      const serre = longeUnRang({ x: (x.a.x + x.b.x) / 2, y: (x.a.y + x.b.y) / 2 }, v.a, v.b, paires);
      const d = neufs.at(-1);
      if (d && !!d.serre === serre) neufs[neufs.length - 1] = { ...d, b: x.b };
      else neufs.push({ ...x, ...(serre && { serre: true as const }) });
    }
    res.push(...neufs);
    paires.push(...neufs.filter((c) => !c.serre).map(({ a, b }) => [a, b] as const));
  }
  return res;
}

// ───────────── Ce qui est en terre ─────────────

interface Terre { vieux: readonly Bout[]; jeunes: readonly Bout[]; serres: readonly Bout[] }
let enTerre: { cles: readonly unknown[]; k: number; t: Terre } | null = null;
/** Tous les ceps du pays, là où ils sont vraiment : ceux qui donnent cette année, et les trop jeunes. */
function terre(etat: EtatJeu, k: number): Terre {
  const s = etat.simulation;
  const bouts = s?.ouvrages?.bouts;
  const ceps = s?.treilles?.ceps;
  const cles = [bouts, bouts ? null : ceps, bouts || ceps ? null : etat.traces, bouts || ceps ? null : s?.faits];
  if (enTerre?.k === k && enTerre.cles.every((x, i) => x === cles[i])) return enTerre.t;
  const tous: (Bout & { jeune: boolean; serre?: true })[] = bouts ? bouts.filter((b) => b.cle === CLE && b.enTrop === undefined).map((b) => ({ ...b, jeune: b.plante !== undefined }))
    : ceps ? ceps.map((c) => ({ ...c, jeune: c.an !== undefined && c.an >= k }))
      : vieuxRangs(etat.traces.filter((t) => estRang(t) && estFait(etat, t.id))).map((b) => ({ ...b, jeune: false }));
  const donnent = tous.filter((b) => !b.serre);
  const t = { vieux: donnent.filter((b) => !b.jeune), jeunes: donnent.filter((b) => b.jeune), serres: tous.filter((b) => b.serre) };
  enTerre = { cles, k, t };
  return t;
}
/** Ce qui est debout de ce rang. */
interface Debout { vieux: readonly Bout[]; metres: number; jeunes: number; serres: number }
const debouts = new WeakMap<TracePose, { t: Terre; d: Debout }>();
function debout(etat: EtatJeu, t: TracePose, k: number): Debout {
  const la = terre(etat, k);
  const vu = debouts.get(t);
  if (vu?.t === la) return vu.d;
  const voulus = traceVoulue(t);
  // Le long du rang, pour que l'on avance d'un bout à l'autre.
  const rang = (b: Bout): number => { const m = { x: (b.a.x + b.b.x) / 2, y: (b.a.y + b.b.y) / 2 }; return voulus.reduce((mieux, v) => { const l = long(v) || 1; const s = Math.max(0, Math.min(l, ((m.x - v.a.x) * (v.b.x - v.a.x) + (m.y - v.a.y) * (v.b.y - v.a.y)) / l)); const d = Math.hypot(v.a.x + ((v.b.x - v.a.x) * s) / l - m.x, v.a.y + ((v.b.y - v.a.y) * s) / l - m.y); return d < mieux.d - 1e-9 ? { d, s: v.de + s } : mieux; }, { d: Infinity, s: 0 }).s; };
  const vieux = la.vieux.flatMap((b) => couverts(b, voulus)).map((b) => ({ b, s: rang(b) })).sort((x, y) => x.s - y.s).map((x) => x.b);
  const d = { vieux, metres: metresDe(vieux), jeunes: metresDe(la.jeunes.flatMap((b) => couverts(b, voulus))), serres: metresDe(la.serres.flatMap((b) => couverts(b, voulus))) };
  debouts.set(t, { t: la, d });
  return d;
}
const traceDe = (m: Pick<Monde, 'etat'>, id: string): TracePose | undefined => m.etat.traces.find((x) => x.id === id && estRang(x));
function rang(m: Monde, id: string): Debout | null {
  const t = traceDe(m, id);
  const d = t && debout(m.etat, t, campagne(m.jour));
  return d && d.metres + d.jeunes + d.serres > 0 ? d : null;
}

// ───────────── Planter, arracher ─────────────

const ecrire = (m: Monde, e: Partial<EtatTreilles>): void => {
  m.sim.treilles = { ...m.sim.treilles, ...e };
  m.etat = { ...m.etat, simulation: { ...m.etat.simulation!, treilles: m.sim.treilles } };
};
/** Les rangs déjà debout sont de vieux rangs : à l'ouverture d'une ancienne partie, une fois pour toutes. Sans effet s'il n'y a pas de vigne, ou si c'est fait. */
export function recenserLesRangs(m: Monde): void {
  if (m.sim.ouvrages || m.sim.treilles?.ceps || !m.etat.traces.some(estRang)) return;
  ecrire(m, { ceps: vieuxRangs(m.etat.traces.filter((t) => estRang(t) && m.sim.faits?.some((f) => f.id === t.id))) });
}
/** Ceux d'une maison que l'on reprend, jardin compris : déjà en terre. */
export function reprendreDesRangs(m: Monde, traces: readonly TracePose[]): void {
  if (m.sim.treilles?.ceps) ecrire(m, { ceps: [...m.sim.treilles.ceps, ...vieuxRangs(traces.filter(estRang), m.sim.treilles.ceps)] });
}
/** Tout est tenu pour planté depuis longtemps (`toutEstFait`). */
export function rangsTousFaits(m: Monde): void {
  if (!m.sim.treilles?.ceps) return;
  const { ceps: _ceps, ...reste } = m.sim.treilles;
  m.sim.treilles = reste;
  recenserLesRangs(m);
}
/** Ce que ce tracé veut et qui n'est pas encore en terre. */
const aPlanter = (m: Pick<Monde, 'sim'>, t: TracePose): Bout[] => uneFois(traceVoulue(t), m.sim.treilles?.ceps ?? []);
/** De quoi ouvrir le chantier de ce rang : ses prochains mètres, et où se tenir. Null : tout est planté. */
export function plantation(m: Pick<Monde, 'sim'>, t: TracePose): { mesure: number; ou: Vec } | null {
  const l = aPlanter(m, t);
  const n = metresDe(l);
  return n <= RESTE ? null : { mesure: Math.round(Math.min(n, PAR_CHANTIER) * 100) / 100, ou: { x: (l[0]!.a.x + l[0]!.b.x) / 2, y: (l[0]!.a.y + l[0]!.b.y) / 2 } };
}
/** Le chantier est fini : ces mètres sont en terre. */
export function planterLeRang(m: Monde, t: TracePose, mesure: number): void {
  let reste = mesure;
  let ceps = m.sim.treilles?.ceps ?? [];
  for (const b of aPlanter(m, t)) {
    if (reste <= 1e-6) break;
    const n = Math.min(long(b), reste);
    ceps = ajouter(ceps, { ...partDe({ a: b.a, b: b.b }, [0, n]), an: campagne(m.jour) });
    reste -= n;
  }
  ecrire(m, { ceps });
}
/** Les mètres de vigne que ces tracés veulent et qui ne sont pas en terre : ce qu'il faudra planter, et payer. Des ceps effacés depuis moins de `DELAI_DEMOLITION` y sont encore. */
export function metresAPlanter(etat: EtatJeu): number {
  const s = etat.simulation;
  if (!s) return 0;
  const la = s.ouvrages ? s.ouvrages.bouts.filter((b) => b.cle === CLE) : s.treilles?.ceps ?? vieuxRangs(etat.traces.filter((t) => estRang(t) && estFait(etat, t.id)));
  return metresDe(uneFois(etat.traces.filter(estRang).flatMap(traceVoulue), la));
}
/** Tous les mètres de vigne que le joueur a tracés, en terre ou pas encore, chacun une seule fois. */
export const metresDeVigne = (etat: EtatJeu): number => metresDe(uneFois(etat.traces.filter(estRang).flatMap(traceVoulue)));
/** Mètres qu'il faut pour presser chaque année : un de plus quand il n'y a pas de vigneron parmi ses gens. */
export const metresPourPresser = (etat: EtatJeu): number => (etat.simulation?.personnes.some((p) => p.statut === 'solde' && p.vocation === 'vigneron') ? VIGNE.metresPourPresser : VIGNE.metresSeul);
/** Trop peu de vigne pour une cuvée par an : ce qu'il en faut, en une phrase. Null : il y en a assez. */
export const vigneTropCourte = (etat: EtatJeu): string | null => (metresDeVigne(etat) < metresPourPresser(etat) - RESTE ? CONSEIL_VIGNE : null);
export const cepsEnTrop = (m: Pick<Monde, 'sim'>): boolean => !!m.sim.treilles?.ceps?.some((c) => c.ote !== undefined);
/** Ce que plus aucun rang ne veut attend quelques heures, puis s'arrache ; retracé avant, il est rendu tel quel. */
export function arracherLesRangs(m: Monde): void {
  const ceps = m.sim.treilles?.ceps;
  if (!ceps?.length) return;
  const voulus = m.etat.traces.filter(estRang).flatMap(traceVoulue);
  const heure = m.sim.pas % 60 === 0;
  const suite = ceps.flatMap((c): Ceps[] => {
    const { ote, ...cep } = c;
    const garde = couverts(c, voulus);
    if (garde.length === 1 && long(garde[0]!) > long(c) - MIETTE) return ote === undefined ? [c] : [cep];
    const depuis = ote ?? m.sim.pas;
    const perdu = heure && m.sim.pas - depuis >= DELAI_DEMOLITION * 60;
    const libres = nus(c, voulus);
    if (!garde.length && !perdu && ote !== undefined) return [c];
    return [...garde.map((g) => ({ ...cep, ...g })), ...(perdu ? [] : libres.map((g) => ({ ...cep, ...g, ote: depuis })))];
  });
  if (suite.length !== ceps.length || suite.some((c, i) => c !== ceps[i])) ecrire(m, { ceps: suite });
}

// ───────────── Tailler, vendanger ─────────────

/** Ce qui est fait cette campagne-ci. */
const faits = (m: Pick<Monde, 'sim'>, k: number): { taille: readonly Bout[]; vendange: readonly Bout[] } => (m.sim.treilles?.an === k ? { taille: m.sim.treilles.taille ?? [], vendange: m.sim.treilles.vendange ?? [] } : { taille: [], vendange: [] });
const restes = new WeakMap<Debout, Map<readonly Bout[], readonly Bout[]>>();
/** Les mètres de ce rang que cet ouvrage n'a pas encore vus. */
function resteDe(d: Debout, liste: readonly Bout[]): readonly Bout[] {
  if (!liste.length) return d.vieux;
  let par = restes.get(d);
  if (!par) restes.set(d, (par = new Map()));
  let r = par.get(liste);
  if (!r) { par.clear(); par.set(liste, (r = d.vieux.flatMap((b) => nus(b, liste)))); }
  return r;
}
/** Paniers que donnent ces mètres en un an, taillés comme ils le sont ; tant qu'il en est temps, comme s'ils allaient l'être. */
function paniers(m: Monde, bouts: readonly Bout[], taille: readonly Bout[]): number {
  const carte = carteDe(m.etat);
  const temps = tempsDeTailler(m.jour);
  let s = 0;
  for (const b of bouts) {
    const l = long(b);
    const n = Math.max(1, Math.ceil(l));
    for (let i = 0; i < n; i++) {
      const bout = partDe({ a: b.a, b: b.b }, [(l * i) / n, (l * (i + 1)) / n]);
      const sol = carte ? (VIGNE.sols[solEn(carte, (bout.a.x + bout.b.x) / 2, (bout.a.y + bout.b.y) / 2)] ?? VIGNE.sinon) : 1;
      const part = temps ? 1 : Math.min(1, metresDe(couverts(bout, taille)) / (l / n || 1));
      s += (l / n) * VIGNE.paniers * sol * (VIGNE.sansTaille + (1 - VIGNE.sansTaille) * part);
    }
  }
  return s;
}
function ouvrageDuMoment(m: Monde, d: Debout): { genre: Ouvrage; reste: readonly Bout[] } | null {
  const f = faits(m, campagne(m.jour));
  const genre: Ouvrage | null = m.climat.saison === 'automne' ? 'vendanger' : tempsDeTailler(m.jour) ? 'tailler_vigne' : null;
  const reste = genre ? resteDe(d, f[LISTE[genre]]) : [];
  return genre && metresDe(reste) > MIETTE ? { genre, reste } : null;
}
/** Ce qu'il y a à faire à ce rang maintenant ; null : rien. */
export function travailDuRang(m: Monde, id: string): Travail | null {
  const d = rang(m, id);
  const o = d && d.metres > 0 ? ouvrageDuMoment(m, d) : null;
  if (!d || !o) return null;
  const h = VIGNE.heures[o.genre];
  return { cle: `f:${id}`, genre: o.genre, priorite: 2, ...o.reste[0]!.a, portee: 1.6, heures: d.metres * h, fait: (d.metres - metresDe(o.reste)) * h, ensemble: TRAVAUX[o.genre].ensemble };
}
/** Des heures d'ouvrage à ce rang. Rend les paniers à poser à terre : à mesure, pour qu'un hiver ne prenne que ce qui reste sur les ceps. */
export function avancerRang(m: Monde, t: Travail, heures: number, fini: boolean): number {
  const d = rang(m, t.cle.slice(2));
  const genre = t.genre as Ouvrage;
  if (!d) return 0;
  const k = campagne(m.jour);
  const f = faits(m, k);
  let metres = fini ? Infinity : heures / VIGNE.heures[genre];
  const pris: Bout[] = [];
  let liste = f[LISTE[genre]];
  for (const b of resteDe(d, liste)) {
    if (metres <= 0) break;
    // Un bout trop court ne resterait plus à personne : on le prend avec.
    const n = metres >= long(b) - MIETTE ? long(b) : metres;
    const x = partDe({ a: b.a, b: b.b }, [0, n]);
    pris.push(x);
    liste = ajouter(liste, x);
    metres -= n;
  }
  ecrire(m, { an: k, ...f, [LISTE[genre]]: liste });
  return genre === 'vendanger' ? paniers(m, pris, f.taille) : 0;
}
/** Le rang le plus proche où il y a à faire. */
function leRang(m: Monde, p: Personne, portee: number, ensemble: (t: Travail) => number): Travail | null {
  if (!p.autonome || (m.climat.saison !== 'automne' && !tempsDeTailler(m.jour))) return null;
  const loin = (t: Travail): number => Math.hypot(t.x - p.x, t.y - p.y);
  return m.etat.traces.flatMap((t) => (estRang(t) ? (travailDuRang(m, t.id) ?? []) : []))
    .filter((t) => loin(t) <= portee && auTravail(m, t.cle, p.id) < ensemble(t) && !estInaccessible(m, t.cle) && !raisonBlocage(m, t, p.id)).sort((a, b) => loin(a) - loin(b) || (a.cle < b.cle ? -1 : 1))[0] ?? null;
}
/** Le vigneron à la solde du joueur soigne tous les rangs de lui-même, avant le reste. */
export const rangDuVigneron = (m: Monde, p: Personne): Travail | null => (p.statut === 'solde' && p.vocation === 'vigneron' ? leRang(m, p, Infinity, (t) => t.ensemble) : null);
/** Qui n'a vraiment plus rien à faire s'occupe du rang le plus proche. */
export const rangAuRepos = (m: Monde, p: Personne): Travail | null => leRang(m, p, VIGNE.auRepos, () => 1);
/** Quelqu'un vendange-t-il un rang en ce moment ? */
export const onVendange = (m: Monde): boolean => m.climat.saison === 'automne' && m.sim.personnes.some((p) => p.statut !== 'libre' && p.activite.genre === 'travailler' && !!p.activite.cle?.startsWith('f:') && !!traceDe(m, p.activite.cle.slice(2)));
/** Y a-t-il ici un rang de vigne debout ? */
export const aDesRangs = (m: Monde): boolean => m.etat.traces.some((t) => { const d = estRang(t) ? rang(m, t.id) : null; return !!d && d.metres + d.jeunes > 0; });
/** En a-t-on planté ou soigné soi-même ? */
export const seSoigneDesRangs = (m: Pick<Monde, 'sim'>): boolean => m.sim.treilles?.an !== undefined || !!m.sim.treilles?.ceps?.some((c) => c.an !== undefined) || !!m.sim.ouvrages?.bouts.some((b) => b.cle === CLE && b.plante !== undefined);

export interface VueRang {
  travail: Ouvrage | null;
  /** Part de cet ouvrage déjà faite. */
  avancement: number;
  /** Paniers encore à prendre à la prochaine vendange ; 0 : rien avant l'hiver. */
  paniers: number;
  /** Plus une grappe : tout est vendangé. */
  vendange: boolean;
  dit: string;
}
/** Où en est ce rang de vigne ; null : ce n'en est pas un, ou rien n'en est encore planté. */
export function vueRang(m: Monde, id: string): VueRang | null {
  const d = rang(m, id);
  if (!d) return null;
  const f = faits(m, campagne(m.jour));
  const t = travailDuRang(m, id);
  const travail = (t?.genre ?? null) as Ouvrage | null;
  const reste = resteDe(d, f.vendange);
  const vendange = d.metres > 0 && metresDe(reste) <= MIETTE;
  const n = vendange ? 0 : paniers(m, reste, f.taille);
  const q = Math.max(1, Math.round(n));
  const raisin = `environ ${q} panier${q > 1 ? 's' : ''} de raisin`;
  const attente = joursAvantPremierRaisin(m.jour);
  const dans = `dans ${attente} jours, à l’automne`;
  const taille = d.metres > 0 && metresDe(resteDe(d, f.taille)) <= MIETTE;
  const court = d.metres + d.jeunes > 0 ? vigneTropCourte(m.etat) : null;
  const ferme = t && lieuFerme(m, t);
  return {
    travail, avancement: t && t.heures > 0 ? t.fait / t.heures : 0, paniers: n, vendange,
    dit: d.metres + d.jeunes <= 0 ? 'Trop serré contre un autre rang : il décore, et ne donne pas de raisin.' : d.metres <= 0 ? `Tout jeune : premier raisin ${dans}.` : (vendange ? 'Vendangé : il se repose jusqu’à l’hiver.' : travail === 'vendanger' ? `Raisin mûr : ${raisin}, à prendre avant l’hiver.`
      : travail === 'tailler_vigne' ? 'À tailler avant le printemps, pour avoir tout son raisin.' : `Donnera ${raisin} à l’automne${taille ? '' : ' : il n’a pas été bien taillé'}.`) + (d.jeunes > 0.5 ? ` Les mètres ajoutés donneront ${dans}.` : '') + (court ? ` ${court}` : '') + (ferme ? ` ${ferme}` : ''),
  };
}
/** Ce qui est planté et ce qui ne l'est pas encore, le long du rang, pour le dessin. Null : tout l'est. */
export function rangEnChantier(m: Monde, id: string): { a: Vec; b: Vec; de: number; fait: boolean }[] | null {
  const t = traceDe(m, id);
  if (!t || m.sim.ouvrages || !m.sim.treilles?.ceps || !plantation(m, t)) return null;
  const ceps = m.sim.treilles.ceps;
  return traceVoulue(t).flatMap((v) => [...plagesCouvertes(v, ceps).map((p) => ({ p, fait: true })), ...plagesNues(v, ceps).map((p) => ({ p, fait: false }))].map(({ p, fait }) => ({ ...partDe({ a: v.a, b: v.b }, p), de: v.de + p[0], fait }))).sort((x, y) => x.de - y.de);
}
