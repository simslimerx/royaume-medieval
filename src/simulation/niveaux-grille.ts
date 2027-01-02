import type { EtatJeu } from '../jeu/contrat';
import { contient, versLocal, versMonde } from '../modele/geometrie';
import { balconsDe, empriseLiaison, niveauxDeLiaison } from '../modele/chantier-etages';
import { etageDe, niveauDuMeuble, planDuNiveau } from '../modele/etages-maison';
import { type PlanMaison } from '../modele/plan';
import type { Vec } from '../rendu/contrat';
import { lireNom, niveauPret, niveauxBatis, origineDe } from './etages-maisons';
import { batiMaisonDe } from './bati';
import type { Personne } from './contrat';
import { avecPassages, enTravaux } from './sous-sols';
import { creusementsDe, trouDe } from './trous';

/**
 * Les niveaux d'une maison, pour la marche (`grille.ts`, qui ne connaît que ce fichier). Un lieu se dit par un seul nombre, `etage` : de −2 à −5 la
 * mine, comme toujours ; au-dessus de zéro, un niveau de maison. Ainsi tout ce qui portait déjà l'étage d'un but porte aussi le niveau.
 */
const BASE = 10;
export const solDuNiveau = (n: number | undefined): number | undefined => (n ? BASE + n : undefined);
export const niveauDuSol = (etage: number | undefined): number => (etage !== undefined && etage > 0 ? etage - BASE : 0);
/** Le lieu de quelqu'un ou de quelque chose ; rien : la surface. */
export const solDe = (p: { etage?: number | undefined; auNiveau?: number | undefined }): number | undefined => (p.auNiveau ? BASE + p.auNiveau : p.etage);
/** À ajouter à un but : le niveau d'un meuble. Rien pour le bas. */
export const auSol = (n: number | undefined): { etage?: number } => (n ? { etage: BASE + n } : {});
export const memeSol = (a: Pick<Personne, 'etage' | 'auNiveau'>, b: Pick<Personne, 'etage' | 'auNiveau'>): boolean => solDe(a) === solDe(b);

const MOTIF = /^niveau\/(-?[1-3])$/;
/** Dans une occupation ou un ordre, le niveau où l'on va s'écrit dans `vers`, comme l'étage de la mine : « niveau/1 ». */
export const versLeNiveau = (etage: number | undefined): { vers?: string } => (etage !== undefined && etage > 0 ? { vers: `niveau/${etage - BASE}` } : {});
export const niveauVise = (a: { vers?: string | undefined }): number | undefined => { const n = a.vers === undefined ? null : MOTIF.exec(a.vers); return n ? BASE + Number(n[1]) : undefined; };

let vue: { maisons: unknown; meubles: unknown; batis: unknown; creusements: unknown; par: Map<number, Pick<EtatJeu, 'maisons' | 'meubles'>> } | null = null;
const RIEN: readonly never[] = [];
/** La partie à ce niveau : les planchers bâtis, leurs murs et leurs meubles. Pendant qu'on le change, tel qu'il tenait debout. */
export function etatDuNiveau(etat: EtatJeu, etage: number): EtatJeu {
  const n = niveauDuSol(etage);
  const batis = etat.simulation?.batis;
  if (!vue || vue.maisons !== etat.maisons || vue.meubles !== etat.meubles || vue.batis !== batis || vue.creusements !== creusementsDe(etat)) vue = { maisons: etat.maisons, meubles: etat.meubles, batis, creusements: creusementsDe(etat), par: new Map() };
  let r = vue.par.get(n);
  if (!r) {
    const trou: Vec[] = [];
    const maisons = etat.maisons.flatMap((h): PlanMaison[] => {
      // Un sous-sol en travaux : on marche aussi dans ce qui est déjà creusé.
      const ouverts = n < 0 && enTravaux(etat, h, n) ? trouDe(etat, h, n) : [];
      trou.push(...ouverts);
      if (!etageDe(h, n) || !niveauPret(etat, h, n)) return [];
      const v = niveauxBatis(h).find((x) => origineDe(x)!.n === n)!;
      const debout = batiMaisonDe(etat, v.id)?.debout;
      const la = debout && debout.pieces.length && debout !== v ? leMeme(debout, h) : planDuNiveau(h, n)!;
      return [ouverts.length ? avecPassages(la, h, n, ouverts) : la];
    });
    if (trou.length) trous.set(maisons, trou);
    const la = new Map(maisons.map((h) => [h.id, h]));
    vue.par.set(n, (r = { maisons, meubles: etat.meubles.filter((m) => niveauDuMeuble(m) === n && m.maisonId !== null && la.has(m.maisonId)) }));
    etat.maisons.forEach((h) => { const v = la.get(h.id); if (v) entiers.set(v, { plan: h, n }); });
  }
  const { enceintes: _e, dallages: _d, ponts: _p, ...reste } = etat;
  return { ...reste, ...r, exterieurs: RIEN, traces: RIEN };
}
const trous = new WeakMap<object, readonly Vec[]>();
const AUCUN: readonly Vec[] = [];
/** Les carrés d'un mètre ouverts sous la terre, hors des pièces finies, dans une partie vue à un niveau (`etatDuNiveau`). */
export const carresOuverts = (etat: Pick<EtatJeu, 'maisons'>): readonly Vec[] => trous.get(etat.maisons) ?? AUCUN;
const reprises = new WeakMap<PlanMaison, PlanMaison>();
/** Un niveau debout porte le nom de sa maison. */
function leMeme(debout: PlanMaison, h: PlanMaison): PlanMaison {
  let r = reprises.get(debout);
  if (!r || r.id !== h.id) reprises.set(debout, (r = { ...debout, id: lireNom(debout.id)?.maisonId ?? h.id }));
  return r;
}
/** La maison entière d'un plan vu à un niveau. */
const entiers = new WeakMap<PlanMaison, { plan: PlanMaison; n: number }>();
/** Les cases (d'un mètre, dans le monde) du plancher des balcons de ce niveau. */
export function plancherDehors(m: PlanMaison): Vec[] {
  const o = entiers.get(m);
  const res = new Map<string, Vec>();
  for (const b of o ? balconsDe(o.plan, o.n) : []) for (const q of b.cases) {
    const p = versMonde(m, q);
    const c = { x: Math.floor(p.x), y: Math.floor(p.y) };
    // Le milieu de la case doit être au-dessus d'un plancher : au bord, on tomberait.
    const la = versLocal(m, { x: c.x + 0.5, y: c.y + 0.5 });
    if (b.pieces.some((x) => contient(x.contour, la)) && b.cases.some((d) => Math.hypot(d.x - la.x, d.y - la.y) < 0.5)) res.set(`${c.x},${c.y}`, c);
  }
  return [...res.values()];
}
/** La place au sol des échelles et des escaliers à ce niveau, dans le monde. */
export function placesDesVolees(m: PlanMaison): Vec[][] {
  const o = entiers.get(m) ?? { plan: m, n: 0 };
  return (o.plan.liaisons ?? []).filter((x) => (x.dehors ? o.n === 0 || o.n === x.de : niveauxDeLiaison(o.plan, x).includes(o.n))).map((x) => empriseLiaison(x).map((p) => versMonde(o.plan, p)));
}
