import { CAPACITES_MAISONS, MEUBLES } from '../donnees/meubles';
import type { EtatJeu, MeublePose } from '../jeu/contrat';
import { estFait } from './bati';
import { AUSSI_OUVRABLES, CRANS_OR, MODELES_OUVERTS, MODELE_FERME, OR_A_DECOUVERT, SE_VOIENT } from './donnees/tresors';
import { maisonsPrises } from './familles-union';
import { type Monde, entrees, memoire, parEtat, total } from './monde';
import type { ResultatTache } from './taches';

/**
 * L'or que l'on voit, et les coffres que l'on ouvre (mise à jour des maisons).
 * LES PIÈCES SONT UN SEUL NOMBRE (`Simulation.pieces`) : rien n'est jamais « dans » un coffre. Ici, on dit seulement OÙ on les montre : les coffres d'abord, du plus petit
 * au plus grand, puis les sacs, puis les tas ; le reste est sur soi. Ce qui se voit est donc toujours ce que l'on a, à la pièce près, et ouvrir, déplacer, ranger ou
 * vendre un coffre ne peut ni en perdre ni en doubler. Dépenser fait baisser le tas d'abord. Les coffres montrent au plus ce qu'ils mettent à l'abri (`piecesALAbri`).
 * Les BIJOUX et les PIERRES d'un coffre, eux, sont de vrais objets, dans le stock de ce coffre (`CAPACITES_MAISONS`), à part des pièces.
 */
type Lu = Pick<EtatJeu, 'meubles' | 'maisons' | 'simulation'>;
const allume = (etat: Pick<EtatJeu, 'simulation'>): boolean => !!etat.simulation?.demeures;
/** Pièces que garde à l'abri un coffre de cette sorte ; 0 : ce n'en est pas un. */
export const gardeDuCoffre = (type: string): number => { const c = MEUBLES[type]?.capacite; return c && 'or' in c ? c.or : 0; };
export const estCoffreDArgent = (type: string): boolean => gardeDuCoffre(type) > 0;
export const sOuvre = (type: string): boolean => estCoffreDArgent(type) || AUSSI_OUVRABLES.includes(type);
/** Laissé ouvert par le joueur, ou posé d'avance avec un modèle ouvert. */
export const estOuvert = (m: Pick<MeublePose, 'type' | 'modele' | 'ouvert'>): boolean => !!m.ouvert || !!MODELES_OUVERTS[m.type]?.includes(m.modele);

const rang = (m: MeublePose): number => (estCoffreDArgent(m.type) ? 0 : m.type === 'sac_pieces' ? 1 : 2);
const montres = memoire<readonly { id: string; garde: number }[]>();
/** Ce qui montre de l'or, dans l'ordre où il s'y met : seulement ce qui est fini, et chez soi. */
function quiMontre(etat: EtatJeu): readonly { id: string; garde: number }[] {
  const prises = maisonsPrises(etat);
  return montres([etat.meubles, etat.simulation?.faits, prises], () => etat.meubles
    .filter((m) => (estCoffreDArgent(m.type) || Object.hasOwn(OR_A_DECOUVERT, m.type)) && estFait(etat, m.id) && !(m.maisonId !== null && prises.has(m.maisonId)))
    .map((m) => ({ m, garde: gardeDuCoffre(m.type) || OR_A_DECOUVERT[m.type]! }))
    .sort((a, b) => rang(a.m) - rang(b.m) || a.garde - b.garde || (a.m.id < b.m.id ? -1 : 1))
    .map(({ m, garde }) => ({ id: m.id, garde })));
}
export interface OrMontre { /** Pièces montrées par chaque coffre, sac et tas. */ par: ReadonlyMap<string, number>; /** Le reste, que l'on a sur soi. */ surSoi: number }
/** Où se voient les pièces. La somme de tout est exactement ce que l'on a, en pièces entières. */
export const lireOr = parEtat((etat: EtatJeu): OrMontre => {
  let reste = Math.max(0, Math.floor((etat.simulation?.pieces ?? 0) + 1e-9));
  const par = new Map<string, number>();
  if (allume(etat)) for (const { id, garde } of quiMontre(etat)) { const n = Math.min(reste, garde); par.set(id, n); reste -= n; }
  return { par, surSoi: reste };
});
/** Un bijou ou une pierre dans un coffre d'argent : le prêteur n'y touche pas. */
export const auCoffre = (m: Pick<Monde, 'etat'>, objetId: string | undefined): boolean => { const x = objetId === undefined ? undefined : m.etat.meubles.find((f) => f.id === objetId); return !!x && estCoffreDArgent(x.type); };

/** « Ouvrir » et « Fermer » : il reste comme on l'a laissé. C'est pour l'œil : ni l'argent ni ce qu'il garde n'y changent rien. Seul le meuble change, jamais la simulation : le geste vaut aussi sur la vue d'un étage, qui n'a pas tous les meubles. */
export function ouvrirCoffre(etat: EtatJeu, id: string, ouvert = true): ResultatTache {
  const x = allume(etat) ? etat.meubles.find((f) => f.id === id) : undefined;
  if (!x || !sOuvre(x.type)) return { ok: false, raison: 'Cela ne s’ouvre pas.' };
  if (!estFait(etat, id)) return { ok: false, raison: 'Il n’est pas encore fini.' };
  if (estOuvert(x) === ouvert) return { ok: true, etat };
  const { ouvert: _o, ...nu } = x;
  const ferme: MeublePose = MODELES_OUVERTS[x.type]?.includes(x.modele) ? { ...nu, modele: MODELE_FERME[x.type] ?? 0 } : nu;
  return { ok: true, etat: { ...etat, meubles: etat.meubles.map((f) => (f === x ? (ouvert ? { ...ferme, ouvert: true as const } : ferme) : f)) } };
}

/** Un nombre de pièces ramené au cran que l'œil distingue ; jamais zéro tant qu'il y en a, jamais plein tant qu'il en manque. */
export function auCran(n: number, garde: number, crans: number): number {
  if (n <= 0) return 0;
  if (n >= garde) return garde;
  const pas = garde / crans;
  return Math.round(Math.max(1, Math.min(crans - 1, Math.round(n / pas))) * pas);
}
/** Un tas grossit vite au début : ses crans suivent sa largeur, pas son nombre. */
const auCranDuTas = (n: number, garde: number): number => (n <= 0 ? 0 : Math.max(1, Math.round(garde * (Math.max(1, Math.ceil(Math.cbrt(Math.min(1, n / garde)) * CRANS_OR.tas)) / CRANS_OR.tas) ** 3)));
/**
 * Ce que le dessin reçoit (`OptionsMeuble.stock`), meuble par meuble : tant de chaque ressource ; pour un coffre, `pieces` sur `garde`, `places` et `ouvert`.
 * Éteint : rien, et chaque meuble garde son dessin d'avant.
 */
export const reservesVues = parEtat((etat: EtatJeu): ReadonlyMap<string, Readonly<Record<string, number>>> => {
  const r = new Map<string, Readonly<Record<string, number>>>();
  if (!allume(etat)) return r;
  const dedans = new Map((etat.simulation!.stocks ?? []).flatMap((s) => (s.objetId === undefined ? [] : [[s.objetId, s.contenu] as const])));
  const { par } = lireOr(etat);
  // À l'unité, comme les comptes : une demi-bouteille ne fait pas changer l'image.
  const entiers = (id: string): Record<string, number> => Object.fromEntries(entrees(dedans.get(id) ?? {}).filter(([, q]) => q > 1e-6).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, q]) => [k, Math.max(1, Math.floor(q + 1e-6))]));
  for (const m of etat.meubles) {
    const garde = gardeDuCoffre(m.type);
    if (garde) r.set(m.id, estOuvert(m) ? { ...entiers(m.id), pieces: auCran(par.get(m.id) ?? 0, garde, CRANS_OR.coffre), garde, places: CAPACITES_MAISONS[m.type]?.quantite ?? 0, ouvert: 1 } : {});
    else if (m.type === 'tas_or') r.set(m.id, { pieces: auCranDuTas(par.get(m.id) ?? 0, OR_A_DECOUVERT[m.type]!) });
    else if (m.type === 'sac_pieces') r.set(m.id, { pieces: auCran(par.get(m.id) ?? 0, OR_A_DECOUVERT[m.type]!, 20) });
    else if (m.type === 'coffre') r.set(m.id, m.ouvert ? { ...entiers(m.id), ouvert: 1 } : {});
    else if (SE_VOIENT.has(m.type)) r.set(m.id, entiers(m.id));
  }
  return r;
});

export interface VueTresor {
  /** Il s'ouvre et se ferme ; et il est ouvert maintenant. */
  ouvrable: boolean;
  ouvert: boolean;
  /** Pièces qu'il montre, et ce qu'il peut en montrer ; absents : il ne garde pas de pièces. */
  pieces?: number;
  garde?: number;
  /** Places à part pour les bijoux et les pierres, et celles qui sont prises. */
  places?: number;
  prises?: number;
  abri: boolean;
}
/** Ce que dit la fiche d'un coffre, d'un sac ou d'un tas ; null : ce n'en est pas un, ou les maisons sont éteintes. */
export function lireCoffre(etat: EtatJeu, id: string): VueTresor | null {
  const x = allume(etat) ? etat.meubles.find((m) => m.id === id) : undefined;
  if (!x || !(sOuvre(x.type) || Object.hasOwn(OR_A_DECOUVERT, x.type)) || !estFait(etat as Lu as EtatJeu, id)) return null;
  const [abri, garde] = [estCoffreDArgent(x.type), gardeDuCoffre(x.type) || OR_A_DECOUVERT[x.type]];
  const s = etat.simulation!.stocks.find((y) => y.objetId === id);
  return { ouvrable: sOuvre(x.type), ouvert: estOuvert(x), abri, ...(garde !== undefined && { pieces: lireOr(etat).par.get(id) ?? 0, garde }), ...(abri && { places: CAPACITES_MAISONS[x.type]!.quantite, prises: s ? Math.floor(total(s.contenu) + 1e-6) : 0 }) };
}
