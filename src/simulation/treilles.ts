import { solEn } from '../carte/lecture';
import type { EtatJeu, TracePose } from '../jeu/contrat';
import { carteDe } from '../modele';
import type { Vec } from '../rendu/contrat';
import { estFait } from './bati';
import type { Personne } from './contrat';
import { TRAVAUX } from './donnees/travaux';
import { VIGNE } from './donnees/vigne';
import type { Monde } from './monde';
import { type Travail, auTravail, estInaccessible, raisonBlocage } from './travaux';
import type { Treille } from './treilles-etat';
import { partDe, plagesCouvertes, traceVoulue } from './troncons';
import { campagne, tempsDeTailler } from './vigne';

/**
 * LA VIGNE se plante en rangs, et seulement ainsi (décision du créateur) : ce sont les « rangs de vigne » du Jardin, au mètre, dans une ancienne partie comme
 * dans une neuve. On les taille l'hiver, on les vendange à l'automne ; ils ne meurent jamais. Rien ne s'écrit tant que personne n'y a mis la main :
 * `simulation.treilles` ne retient que ce qui a été soigné ; l'âge de chaque mètre est dans `simulation.ouvrages` (`Bout.plante`), comme celui des haies : allonger un rang ne rajeunit pas
 * ce qui était là, et un rang ne se déplace pas (`deplacerTrace`) : arraché puis replanté, il recommence. Ils ne réclament rien : ce travail n'est pas dans `tousLesTravaux`. Y vont un
 * vigneron de métier, à la solde du joueur (`rangDuVigneron`), qui n'a vraiment plus rien d'autre à faire (`rangAuRepos`), et qui en reçoit l'ordre.
 */
export const RANG = 'rang_vigne';
type Ouvrage = 'tailler_vigne' | 'vendanger';
const PART: Readonly<Record<Ouvrage, 'taille' | 'vendange'>> = { tailler_vigne: 'taille', vendanger: 'vendange' };
/** Ce que l'on en sait, cette campagne-ci. */
function etatDuRang(m: Pick<Monde, 'sim'>, id: string, k: number): Treille {
  const x = m.sim.treilles?.find((y) => y.id === id);
  return !x ? { id, an: k } : x.an === k ? x : { id, an: k };
}
type Bout = { a: Vec; b: Vec };
const CLE = `trace/${RANG}`;
const metresDe = (l: readonly Bout[]): number => l.reduce((s, { a, b }) => s + Math.hypot(b.x - a.x, b.y - a.y), 0);
/** Ce qui est debout de ce rang : les bouts qui donnent, et les mètres trop jeunes. Un rang que l'on allonge continue de donner par son vieux bout. */
interface Debout { vieux: readonly Bout[]; metres: number; jeunes: number }
const debouts = new WeakMap<TracePose, { bouts: unknown; faits: unknown; d: Debout }>();
function debout(etat: EtatJeu, t: TracePose): Debout {
  const s = etat.simulation;
  const bouts = s?.ouvrages?.bouts;
  const la = debouts.get(t);
  if (la && la.bouts === bouts && la.faits === s?.faits) return la.d;
  const voulus = traceVoulue(t);
  const couverts = (l: readonly Bout[]): Bout[] => voulus.flatMap((v) => plagesCouvertes(v, l).map((p) => partDe({ a: v.a, b: v.b }, p)));
  const siens = bouts?.filter((b) => b.cle === CLE && b.enTrop === undefined);
  const vieux = siens ? couverts(siens.filter((b) => b.plante === undefined)) : estFait(etat, t.id) ? voulus.map(({ a, b }) => ({ a, b })) : [];
  const d = { vieux, metres: metresDe(vieux), jeunes: siens ? metresDe(couverts(siens.filter((b) => b.plante !== undefined))) : 0 };
  debouts.set(t, { bouts, faits: s?.faits, d });
  return d;
}
/** Un point à cette part de ce qui donne. */
function lelong({ vieux, metres }: Debout, part: number): Vec {
  let reste = metres * part;
  for (const { a, b } of vieux) {
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    if (reste <= d && d > 0) return { x: a.x + ((b.x - a.x) * reste) / d, y: a.y + ((b.y - a.y) * reste) / d };
    reste -= d;
  }
  return vieux.at(-1)!.b;
}
/** La terre sous le rang, prise tous les deux mètres environ. */
function solDuRang(etat: EtatJeu, d: Debout): number {
  const carte = carteDe(etat);
  if (!carte) return 1;
  const n = Math.max(1, Math.round(d.metres / 2));
  let s = 0;
  for (let i = 0; i < n; i++) { const p = lelong(d, (i + 0.5) / n); s += VIGNE.sols[solEn(carte, p.x, p.y)] ?? VIGNE.sinon; }
  return s / n;
}
/** Paniers que donne ce rang en un an, taillé comme il l'est ; tant qu'il en est temps, comme s'il allait l'être. */
const paniers = (etat: EtatJeu, d: Debout, x: Treille, jour: number): number => (d.metres <= 0 ? 0 : d.metres * VIGNE.paniers * solDuRang(etat, d)) * (tempsDeTailler(jour) ? 1 : VIGNE.sansTaille + (1 - VIGNE.sansTaille) * (x.taille ?? 0));
function rang(m: Pick<Monde, 'etat'>, id: string): Debout | null {
  const t = m.etat.traces.find((x) => x.id === id && x.type === RANG);
  const d = t && debout(m.etat, t);
  return d && d.metres + d.jeunes > 0 ? d : null;
}
/** Ce qu'il y a à faire à ce rang maintenant ; null : rien. */
export function travailDuRang(m: Monde, id: string): Travail | null {
  const d = rang(m, id);
  if (!d || d.metres <= 0) return null;
  const x = etatDuRang(m, id, campagne(m.jour));
  const genre: Ouvrage | null = m.climat.saison === 'automne' && (x.vendange ?? 0) < 1 ? 'vendanger' : tempsDeTailler(m.jour) && (x.taille ?? 0) < 1 ? 'tailler_vigne' : null;
  if (!genre) return null;
  const heures = d.metres * VIGNE.heures[genre];
  const part = x[PART[genre]] ?? 0;
  return { cle: `f:${id}`, genre, priorite: 2, ...lelong(d, part), portee: 1.6, heures, fait: part * heures, ensemble: TRAVAUX[genre].ensemble };
}
/** Des heures d'ouvrage à ce rang. Rend les paniers à poser à terre : à mesure, pour qu'un hiver ne prenne que ce qui reste sur les ceps. */
export function avancerRang(m: Monde, t: Travail, fait: number, fini: boolean): number {
  const id = t.cle.slice(2);
  const x = etatDuRang(m, id, campagne(m.jour));
  const quoi = PART[t.genre as Ouvrage];
  const part = fini ? 1 : Math.min(1, fait / t.heures);
  const avant = x[quoi] ?? 0;
  m.sim.treilles = [...(m.sim.treilles ?? []).filter((y) => y.id !== id && m.etat.traces.some((z) => z.id === y.id)), { ...x, [quoi]: part }];
  return quoi === 'vendange' ? paniers(m.etat, rang(m, id)!, x, m.jour) * (part - avant) : 0;
}
/** Le rang le plus proche où il y a à faire. */
function leRang(m: Monde, p: Personne, portee: number, ensemble: (t: Travail) => number): Travail | null {
  if (!p.autonome || (m.climat.saison !== 'automne' && !tempsDeTailler(m.jour))) return null;
  const loin = (t: Travail): number => Math.hypot(t.x - p.x, t.y - p.y);
  return m.etat.traces.flatMap((t) => (t.type === RANG ? (travailDuRang(m, t.id) ?? []) : []))
    .filter((t) => loin(t) <= portee && auTravail(m, t.cle, p.id) < ensemble(t) && !estInaccessible(m, t.cle) && !raisonBlocage(m, t, p.id)).sort((a, b) => loin(a) - loin(b) || (a.cle < b.cle ? -1 : 1))[0] ?? null;
}
/** Le vigneron à la solde du joueur soigne tous les rangs de lui-même, avant le reste. */
export const rangDuVigneron = (m: Monde, p: Personne): Travail | null => (p.statut === 'solde' && p.vocation === 'vigneron' ? leRang(m, p, Infinity, (t) => t.ensemble) : null);
/** Qui n'a vraiment plus rien à faire s'occupe du rang le plus proche. */
export const rangAuRepos = (m: Monde, p: Personne): Travail | null => leRang(m, p, VIGNE.auRepos, () => 1);
/** Y a-t-il ici un rang de vigne debout ? */
export const aDesRangs = (m: Pick<Monde, 'etat'>): boolean => m.etat.traces.some((t) => t.type === RANG && rang(m, t.id) !== null);
/** En a-t-on planté ou soigné soi-même ? */
export const seSoigneDesRangs = (m: Pick<Monde, 'sim'>): boolean => !!m.sim.treilles?.length || !!m.sim.ouvrages?.bouts.some((b) => b.cle === CLE && b.plante !== undefined);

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
/** Où en est ce rang de vigne ; null : ce n'en est pas un, ou il n'est pas encore planté. */
export function vueRang(m: Monde, id: string): VueRang | null {
  const d = rang(m, id);
  if (!d) return null;
  const x = etatDuRang(m, id, campagne(m.jour));
  const travail = (travailDuRang(m, id)?.genre ?? null) as Ouvrage | null;
  const vendange = (x.vendange ?? 0) >= 1;
  const n = paniers(m.etat, d, x, m.jour) * (1 - (x.vendange ?? 0));
  const q = Math.max(1, Math.round(n));
  const raisin = `environ ${q} panier${q > 1 ? 's' : ''} de raisin`;
  return {
    travail, avancement: travail ? (x[PART[travail]] ?? 0) : 0, paniers: n, vendange,
    dit: d.metres <= 0 ? 'Tout jeune : du raisin après l’hiver.' : (vendange ? 'Vendangé : il se repose jusqu’à l’hiver.' : travail === 'vendanger' ? `Raisin mûr : ${raisin}, à prendre avant l’hiver.`
      : travail === 'tailler_vigne' ? 'À tailler avant le printemps, pour avoir tout son raisin.' : `Donnera ${raisin} à l’automne${(x.taille ?? 0) < 1 ? ' : il n’a pas été bien taillé' : ''}.`) + (d.jeunes > 0.5 ? ' Les mètres ajoutés donneront après l’hiver.' : ''),
  };
}
