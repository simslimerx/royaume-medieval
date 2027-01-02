import { type IdRessource, estBrute } from '../donnees/ressources';
import { PALIERS, RESSOURCES_DE_CASE } from '../donnees/cases';
import { MEUBLES } from '../donnees/meubles';
import { MOBILIER } from '../donnees/mobilier';
import type { EtatJeu } from '../jeu/contrat';
import { poseMonde } from '../modele';
import type { Vec } from '../rendu/contrat';
import { type Case, repartirCases } from './cases';
import { abandonner, besoinPalier, faisable, nouveauChantier, tarifDe } from './chantiers';
import type { Chantier, Contenu, Personne } from './contrat';
import { caseLibre, grilleDe } from './grille';
import { type Monde, ajouterA, entrees, quantite } from './monde';
import { nomDuRangement } from './rangement';
import { estOffert } from './richesse';
import { type Conteneur, aDesCases, capaciteIci, casesDe, conteneursDe, enTout, poserASol, prendre, stockDe } from './stocks';
import { type ResultatTache, commander } from './taches';

/** Les rangements à cases, côté joueur : lire ce qu'il y a dans chacune, et choisir ce qu'on y met. Le compte des cases : `cases.ts` ; ce qu'elles valent pour qui range : `stocks.ts`, `rangement.ts`, `entrepots.ts`. */

export interface VueCases {
  objetId: string;
  /** « Aire de dépôt ». */
  nom: string;
  /** Ce que garde une case. */
  par: number;
  /** Dans l'ordre du dessin : la rangée du fond d'abord, de gauche à droite. */
  cases: readonly Case[];
}
const cesCases = (m: Pick<Monde, 'etat'>, objetId: string): { k: Conteneur; choix: readonly (IdRessource | null)[]; par: number } | null => {
  const k = conteneursDe(m.etat).get(`k:${objetId}`);
  const x = k && casesDe(m.etat, k);
  return x ? { k: k!, ...x } : null;
};
export function vueCases(m: Pick<Monde, 'etat' | 'sim'>, objetId: string): VueCases | null {
  const x = cesCases(m, objetId);
  return x && { objetId, nom: nomDuRangement(x.k.type), par: x.par, cases: repartirCases(stockDe(m, x.k.id)?.contenu ?? {}, x.choix, x.par).cases };
}
/** Ce que l'on peut choisir dans CE pays, ce que l'on a d'abord : rien de ce qui n'existe pas encore ici, sauf si l'on en a. */
export function choixDeCase(m: Monde): IdRessource[] {
  const mineraux = !!(m.sim.fours ?? m.sim.montagne?.filons);
  const la = (r: IdRessource): number => enTout(m, r) + m.sim.personnes.reduce((n: number, p: Personne) => n + quantite(p.porte, r), 0);
  const vues = RESSOURCES_DE_CASE.map((r) => ({ r, q: la(r) })).filter(({ r, q }) => q > 0 || (estBrute(r) ? mineraux : !/mithril|runite/.test(r) || !!m.sim.legendes));
  return [...vues.filter((x) => x.q >= 1).sort((a, b) => b.q - a.q), ...vues.filter((x) => x.q < 1)].map((x) => x.r);
}
/** « Ici, de la paille. » Null : libre, la première chose apportée y va. Ce qui ne tient plus dans les cases se retrouve en tas, juste à côté. */
export const reglerCase = (etat: EtatJeu, objetId: string, rang: number, r: IdRessource | null): ResultatTache =>
  commander(etat, (m) => {
    const x = cesCases(m, objetId);
    if (!x) return { raison: 'Ce rangement n’a pas de cases à régler.' };
    if (!Number.isInteger(rang) || rang < 0 || rang >= x.choix.length) return { raison: 'Cette case n’existe pas.' };
    if (r !== null && !RESSOURCES_DE_CASE.includes(r)) return { raison: 'Cela ne se garde pas dans une case.' };
    if (x.choix[rang] === r) return undefined;
    const choix = x.choix.map((c, i) => (i === rang ? r : c));
    const { [objetId]: _avant, ...autres } = m.sim.cases ?? {};
    const cases = { ...garder(m, autres), ...(choix.some((c) => c !== null) && { [objetId]: choix }) };
    m.sim.cases = Object.keys(cases).length ? cases : undefined;
    const s = stockDe(m, x.k.id);
    const sorti = entrees(s ? repartirCases(s.contenu, choix, x.par).reste : {});
    for (const [q, n] of sorti) { prendre(m, stockDe(m, x.k.id)!, q, n); poserASol(m, q, n, x.k.x, x.k.y + x.k.rayon + 0.8); }
    return sorti.length ? { avis: 'Ce qui n’a plus sa case est posé juste à côté.' } : undefined;
  });
/** Sans ce qui n'existe plus du tout, posé ou rangé. */
const garder = (m: Monde, l: NonNullable<Monde['sim']['cases']>): NonNullable<Monde['sim']['cases']> =>
  Object.fromEntries(Object.entries(l).filter(([id]) => m.etat.exterieurs.some((e) => e.id === id) || m.etat.meubles.some((e) => e.id === id) || m.sim.ranges?.some((x) => x.id === id)));
/** Les rangements à cases d'un lieu où l'on range (`lieuxDeRangement`). */
export const casesDuLieu = (m: Pick<Monde, 'etat' | 'sim'>, meubles: readonly Conteneur[]): VueCases[] => meubles.flatMap((k) => (aDesCases(k.type) ? (vueCases(m, k.objetId) ?? []) : []));

// ───────────── Améliorer sur place ─────────────

export interface VueAmelioration {
  /** Ce qu'il va devenir. */
  type: string;
  nom: string;
  /** Ce que gardera une case ; sans cases, le meuble entier. */
  par: number;
  materiaux: Contenu;
  /** On y travaille déjà : où l'on en est, 0..1. */
  avancement?: number;
  /** Pourquoi on ne peut pas encore. */
  raison?: string;
}
const enCours = (m: Pick<Monde, 'sim'>, objetId: string): Chantier | undefined => m.sim.chantiers.find((c) => c.id === objetId && c.genre === 'amelioration' && !c.vers);
/** Le palier suivant de ce rangement ; null : il n'y en a pas, ou il ne se montre pas encore. */
export function vueAmelioration(m: Pick<Monde, 'etat' | 'sim'>, objetId: string): VueAmelioration | null {
  const k = conteneursDe(m.etat).get(`k:${objetId}`);
  const c = enCours(m, objetId);
  const type = c?.type ?? (k && PALIERS[k.type]);
  if (!k || !type) return null;
  const genre = m.etat.meubles.some((x) => x.id === objetId) ? 'meuble' as const : 'exterieur' as const;
  const offre = estOffert(m.etat, type);
  if (!c && !offre.visible) return null;
  const f = c ? null : faisable(m.etat, { genre, type });
  const raison = c ? undefined : !offre.permis ? 'Ton rang ne le permet pas encore.' : f?.possible === false ? f.raison : undefined;
  const par = casesDe(m.etat, { objetId, type })?.par ?? capaciteIci(m.etat, type)?.quantite ?? 0;
  return { type, nom: nomDuRangement(type), par, materiaux: besoinPalier(genre, k.type, type, tarifDe(m.etat, objetId))?.materiaux ?? {}, ...(c && { avancement: c.total > 0 ? Math.min(1, c.fait / c.total) : 0 }), ...(raison && { raison }) };
}
/** Où déposer les matériaux : devant, puisqu'on ne marche pas dans un rangement déjà bâti. */
function devant(m: Monde, objetId: string, k: Conteneur): Vec {
  const e = m.etat.exterieurs.find((x) => x.id === objetId);
  const f = m.etat.meubles.find((x) => x.id === objetId);
  const angle = e?.angle ?? (f ? poseMonde(m.etat, f).angle : 0);
  const loin = (MOBILIER as Readonly<Record<string, { h?: number }>>)[k.type]?.h ?? MEUBLES[k.type]?.h ?? 1;
  const p = { x: k.x - Math.sin(angle) * (loin / 2 + 1), y: k.y + Math.cos(angle) * (loin / 2 + 1) };
  return caseLibre(grilleDe(m.etat, m.labours), p) ?? p;
}
/** Commande le palier suivant. On s'en sert pendant les travaux ; il n'en sort que les matériaux qu'il gardait et qu'il faut pour l'améliorer. */
export const ameliorerDepot = (etat: EtatJeu, objetId: string): ResultatTache =>
  commander(etat, (m) => {
    const v = vueAmelioration(m, objetId);
    if (!v) return { raison: 'Ce rangement ne s’améliore plus.' };
    if (v.raison) return { raison: v.raison };
    if (m.sim.chantiers.some((c) => c.id === objetId)) return { raison: 'On y travaille déjà.' };
    const k = conteneursDe(m.etat).get(`k:${objetId}`)!;
    ajouterA(m.sim.chantiers, { ...nouveauChantier(objetId, 'amelioration', 'ouvrage', devant(m, objetId, k)), type: v.type });
    return undefined;
  });
/** Y renoncer : ce qu'on avait apporté revient, comme pour tout chantier. */
export const annulerAmelioration = (etat: EtatJeu, objetId: string): ResultatTache =>
  commander(etat, (m) => {
    const c = enCours(m, objetId);
    return c ? abandonner(m, c) : { raison: 'On n’y travaille plus.' };
  });
