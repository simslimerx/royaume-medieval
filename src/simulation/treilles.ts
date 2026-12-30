import type { EtatJeu, TracePose } from '../jeu/contrat';
import { longueurTrace } from '../modele/trace';
import type { Vec } from '../rendu/contrat';
import { estFait } from './bati';
import type { Personne } from './contrat';
import { TOUTES_CULTURES, VIGNE } from './donnees/cultures';
import { TRAVAUX } from './donnees/travaux';
import type { Monde } from './monde';
import { type Travail, auTravail, estInaccessible, raisonBlocage } from './travaux';
import type { Treille } from './treilles-etat';
import { traceFaite } from './troncons';
import { campagne, tempsDeTailler } from './vigne';

/**
 * Les rangs de vigne du jardin (décision du créateur) : ils donnent du raisin comme la vigne d'un champ, un rang valant une bande d'un mètre de large.
 * Rien ne s'écrit tant que personne n'y a mis la main : `simulation.treilles` ne retient que ce qui a été taillé, vendangé ou planté depuis. Ils ne
 * réclament rien : ce travail n'est pas dans `tousLesTravaux`, seul qui n'a plus rien d'autre à faire y va (`rangAuRepos`), ou sur ordre. Négligés, ils
 * donnent moins ou rien, et n'en souffrent jamais.
 */
export const RANG = 'rang_vigne';
const DEUX_COTES = 1.6;
const f = TOUTES_CULTURES;
const etatDuRang = (m: Pick<Monde, 'sim'>, id: string): Treille => m.sim.treilles?.find((x) => x.id === id) ?? { id };
const rangBati = (etat: EtatJeu, t: TracePose): boolean => (etat.simulation?.ouvrages ? traceFaite(etat, t) : estFait(etat, t.id));
const metres = (t: TracePose): number => longueurTrace(t.trace, t.ferme);
/** Un point à cette part du rang. */
function lelong(t: TracePose, part: number): Vec {
  const pts = t.ferme ? [...t.trace, t.trace[0]!] : t.trace;
  let reste = metres(t) * part;
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1]!, pts[i]!];
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    if (reste <= d && d > 0) return { x: a.x + ((b.x - a.x) * reste) / d, y: a.y + ((b.y - a.y) * reste) / d };
    reste -= d;
  }
  return pts.at(-1)!;
}
/** Planté cette campagne-ci : il ne donnera qu'après l'hiver. */
const jeune = (x: Treille, k: number): boolean => x.plantee !== undefined && x.plantee >= k;
/** Paniers que ce rang donnera à sa vendange. */
const paniers = (t: TracePose, x: Treille, k: number, jour: number): number => metres(t) * f.vigne.recolte.raisin! * (x.taillee === k || tempsDeTailler(jour) ? 1 : VIGNE.sansTaille);
/** Ce qu'il y a à faire à ce rang maintenant ; null : rien. */
export function travailDuRang(m: Monde, id: string): Travail | null {
  const t = m.etat.traces.find((x) => x.id === id && x.type === RANG);
  if (!t || !rangBati(m.etat, t)) return null;
  const [x, k] = [etatDuRang(m, id), campagne(m.jour)];
  if (jeune(x, k)) return null;
  const genre = m.climat.saison === 'automne' && x.vendangee !== k ? 'vendanger' : tempsDeTailler(m.jour) && x.taillee !== k ? 'tailler_vigne' : null;
  if (!genre) return null;
  const heures = metres(t) * (genre === 'vendanger' ? f.vigne.heures.recolter : f.vigne.heures.tailler!);
  const fait = x.quoi === genre && x.an === k ? Math.min(heures, x.fait ?? 0) : 0;
  return { cle: `f:${id}`, genre, priorite: 1, ...lelong(t, heures > 0 ? fait / heures : 0), portee: DEUX_COTES, heures, fait, ensemble: TRAVAUX[genre].ensemble };
}
/** Des heures d'ouvrage à ce rang. Rend les paniers à poser à terre, une fois la vendange finie. */
export function avancerRang(m: Monde, t: Travail, fait: number, fini: boolean): number {
  const id = t.cle.slice(2);
  const k = campagne(m.jour);
  const { quoi: _quoi, an: _an, fait: _fait, ...x } = etatDuRang(m, id);
  const trace = m.etat.traces.find((y) => y.id === id)!;
  const vendange = t.genre === 'vendanger';
  const suite: Treille = !fini ? { ...x, quoi: vendange ? 'vendanger' : 'tailler_vigne', an: k, fait } : vendange ? { ...x, vendangee: k } : { ...x, taillee: k };
  m.sim.treilles = [...(m.sim.treilles ?? []).filter((y) => y.id !== id && m.etat.traces.some((z) => z.id === y.id)), suite];
  return fini && vendange ? paniers(trace, x, k, m.jour) : 0;
}
/** Un rang tout neuf vient d'être fini (`ouvrages.ts`). */
export function planterRang(m: Monde, id: string): void {
  if (m.etat.traces.find((t) => t.id === id)?.type !== RANG) return;
  m.sim.treilles = [...(m.sim.treilles ?? []).filter((x) => x.id !== id), { id, plantee: campagne(m.jour) }];
}
/** Qui n'a vraiment plus rien à faire s'occupe du rang le plus proche. */
export function rangAuRepos(m: Monde, p: Personne): Travail | null {
  if (!p.autonome || (m.climat.saison !== 'automne' && !tempsDeTailler(m.jour))) return null;
  const loin = (t: Travail): number => Math.hypot(t.x - p.x, t.y - p.y);
  return m.etat.traces.flatMap((t) => (t.type === RANG ? (travailDuRang(m, t.id) ?? []) : []))
    .filter((t) => loin(t) <= VIGNE.auRepos && auTravail(m, t.cle, p.id) < 1 && !estInaccessible(m, t.cle) && !raisonBlocage(m, t, p.id)).sort((a, b) => loin(a) - loin(b) || (a.cle < b.cle ? -1 : 1))[0] ?? null;
}

export interface VueRang { travail: 'tailler_vigne' | 'vendanger' | null; /** Paniers à la prochaine vendange ; 0 : rien cette année. */ paniers: number; dit: string }
/** Où en est ce rang de vigne ; null : ce n'en est pas un, ou il n'est pas encore planté. */
export function vueRang(m: Monde, id: string): VueRang | null {
  const t = m.etat.traces.find((x) => x.id === id && x.type === RANG);
  if (!t || !rangBati(m.etat, t)) return null;
  const [x, k] = [etatDuRang(m, id), campagne(m.jour)];
  const travail = (travailDuRang(m, id)?.genre ?? null) as VueRang['travail'];
  const n = jeune(x, k) || x.vendangee === k ? 0 : paniers(t, x, k, m.jour);
  const q = Math.max(1, Math.round(n));
  const raisin = `environ ${q} panier${q > 1 ? 's' : ''} de raisin`;
  return {
    travail, paniers: n,
    dit: jeune(x, k) ? 'Tout jeune : du raisin après l’hiver.' : x.vendangee === k ? 'Vendangé : il se repose jusqu’à l’hiver.' : travail === 'vendanger' ? `Raisin mûr : ${raisin}, à prendre avant l’hiver.`
      : travail === 'tailler_vigne' ? 'À tailler avant le printemps, pour avoir tout son raisin.' : `Donnera ${raisin} à l’automne${x.taillee === k ? '' : ' : il n’a pas été taillé'}.`,
  };
}
