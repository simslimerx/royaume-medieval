import { estAcheve } from './etages-acheve';
import type { Recette } from '../donnees/recettes';
import type { EtatJeu, ExterieurPose } from '../jeu/contrat';
import { versMonde } from '../modele/geometrie';
import { GRENIER, NIVEAUX, appuiDe, estCommence, niveauxFaits, planDuNiveau } from '../modele/etages-maison';
import { balconsDe, niveauxDeLiaison, partCouverte } from '../modele/chantier-etages';
import { longueurBalustrade, modeleBalustrade } from '../modele/balustrade';
import { type Liaison, MODELES_BALUSTRADE, type ModeleBalustrade, type PlanMaison } from '../modele/plan';
import { batiMaisonDe } from './bati';
import { BALUSTRADES, HAUSSE, PRIX_DOUBLE, RECETTES_ECHELLES, RECETTES_ESCALIERS, RECETTE_LUCARNE, RESTE_DE_TOIT } from './donnees/etages-maisons';

/**
 * Les étages d'une maison, pour de bon : ce qu'ils coûtent, s'ils sont bâtis, et comment on y monte. Pour les chantiers, chaque niveau est une
 * maison à part, de nom « <maison>^<niveau> » : mêmes étapes, même registre, même démolition que le bas. Sans étage, rien d'ici ne sert.
 */

// ───────────── Un niveau, comme une maison ─────────────

export const nomDuNiveauBati = (maisonId: string, n: number): string => `${maisonId}^${n}`;
/** « maison-1^2 » → la maison et le niveau ; null : le nom d'une maison entière. */
export function lireNom(id: string): { maisonId: string; n: number } | null {
  const i = id.lastIndexOf('^');
  const n = i < 0 ? NaN : Number(id.slice(i + 1));
  return Number.isInteger(n) && n !== 0 ? { maisonId: id.slice(0, i), n } : null;
}
/** Le niveau d'un registre, même mis de côté (« maison-1^2~piece-4~120 ») ; 0 : le bas. */
export const niveauDuNom = (id: string): number => lireNom(id.split('~')[0]!)?.n ?? 0;
const virtuels = new WeakMap<PlanMaison, readonly PlanMaison[]>();
const origines = new WeakMap<PlanMaison, { bas: PlanMaison; n: number }>();
const AUCUN: readonly PlanMaison[] = [];
/** Ses niveaux d'en haut et d'en dessous, chacun comme une maison, du premier bâti au dernier. */
export function niveauxBatis(bas: PlanMaison): readonly PlanMaison[] {
  if (!bas.etages) return AUCUN;
  let r = virtuels.get(bas);
  if (!r) {
    r = NIVEAUX.flatMap((n) => {
      // Un étage seulement commencé attend ses murs : il n'y a encore rien à y bâtir.
      const p = estCommence(bas, n) ? null : planDuNiveau(bas, n);
      if (!p) return [];
      const v = { ...p, id: nomDuNiveauBati(bas.id, n) };
      origines.set(v, { bas, n });
      return [v];
    });
    virtuels.set(bas, r);
  }
  return r;
}
const listes = new WeakMap<readonly PlanMaison[], readonly PlanMaison[]>();
/** Les maisons et tous leurs niveaux. La liste elle-même tant qu'aucune n'a d'étage. */
export function avecNiveaux(maisons: readonly PlanMaison[]): readonly PlanMaison[] {
  let r = listes.get(maisons);
  if (!r) listes.set(maisons, (r = maisons.some((h) => h.etages) ? maisons.flatMap((h) => [h, ...niveauxBatis(h)]) : maisons));
  return r;
}
/** Ce plan est-il celui d'un niveau ? Sa maison, et lequel. */
export const origineDe = (h: PlanMaison): { bas: PlanMaison; n: number } | undefined => origines.get(h);

// ───────────── Ce qu'il coûte ─────────────

export interface PosteHaut { cle: string; quantite: number; recette: Recette; niveau: number }
const fois = (r: Recette, k: number): Recette => ({ ...r, materiaux: Object.fromEntries(Object.entries(r.materiaux).map(([x, q]) => [x, q * k])) as Recette['materiaux'], jours: r.jours * k });
/** « droit-5-double » : le modèle d'une liaison, dans la clé de son poste. */
const modeleDe = (x: Pick<Liaison, 'forme' | 'richesse' | 'double'>): string => `${x.forme === 'echelle' ? 'echelle' : x.forme}-${x.richesse}${x.double ? '-double' : ''}`;
const MODELE = /^(echelle|droit|tournant|rond)-(\d)(-double)?$/;
/** La recette d'une échelle ou d'un escalier, pour un niveau franchi. */
export function recetteLiaison({ forme, richesse, double }: Pick<Liaison, 'forme' | 'richesse' | 'double'>): Recette {
  const t = forme === 'echelle' ? RECETTES_ECHELLES : RECETTES_ESCALIERS;
  const r = t[richesse] ?? Object.values(t)[0]!;
  return double ? fois(r, PRIX_DOUBLE) : r;
}
const CLE_LIAISON = 'sols/liaison/';
const CLE_BALUSTRADE = 'sols/balustrade/';
const CLE_LUCARNE = 'toit/lucarne/simple';
/** Une unité d'un poste propre aux étages, d'après sa clé ; null : ce n'en est pas un. Pour ce que rend une démolition. */
export function recetteHaute(cle: string): Recette | null {
  if (cle === CLE_LUCARNE) return RECETTE_LUCARNE;
  if (cle.startsWith(CLE_BALUSTRADE)) return BALUSTRADES[cle.slice(CLE_BALUSTRADE.length) as ModeleBalustrade]?.recette ?? null;
  const m = cle.startsWith(CLE_LIAISON) ? MODELE.exec(cle.slice(CLE_LIAISON.length)) : null;
  return m && recetteLiaison({ forme: m[1] as Liaison['forme'], richesse: Number(m[2]), ...(m[3] && { double: true as const }) });
}
/** À quel niveau se paie chaque volée : celui des deux qui est le plus loin du bas. */
const voleesDe = (bas: PlanMaison, n: number): Liaison[] => (bas.liaisons ?? []).filter((x) => { const l = niveauxDeLiaison(bas, x); if (x.bati !== undefined) return l.length > 0 && n === x.bati; return l.some((a, i) => i > 0 && (a > 0 ? a : l[i - 1]!) === n); });
/** Les postes qu'un niveau a en plus de ses murs, de ses sols et de son toit : ce qui y monte, et les lucarnes posées par le joueur sur le plus haut. */
export function postesHauts(h: PlanMaison): PosteHaut[] {
  const o = origines.get(h);
  if (!o) return [];
  const res = new Map<string, PosteHaut>();
  const ajouter = (cle: string, niveau: number, quantite = 1): void => { const p = res.get(cle); if (p) p.quantite += quantite; else res.set(cle, { cle, quantite, recette: recetteHaute(cle)!, niveau }); };
  for (const x of voleesDe(o.bas, o.n)) ajouter(`${CLE_LIAISON}${modeleDe(x)}`, x.richesse);
  if (o.bas.lucarnes?.length && o.n === Math.max(...niveauxFaits(o.bas))) ajouter(CLE_LUCARNE, 2, o.bas.lucarnes.length);
  const rampe = modeleBalustrade(o.bas, o.n);
  const metres = rampe === 'simple' ? 0 : longueurBalustrade(o.bas, o.n);
  if (rampe !== 'simple' && metres) ajouter(`${CLE_BALUSTRADE}${rampe}`, BALUSTRADES[rampe].niveau, metres);
  return [...res.values()];
}
/** La balustrade qui tient en ce moment : l'ancienne reste là jusqu'à ce que la neuve soit posée. */
export function balustradeDebout(etat: EtatJeu, bas: PlanMaison, n: number): ModeleBalustrade | 'simple' {
  const postes = etat.simulation?.batis && batiMaisonDe(etat, nomDuNiveauBati(bas.id, n))?.postes;
  const voulue = modeleBalustrade(bas, n);
  if (!postes || voulue === 'simple' || (postes[`${CLE_BALUSTRADE}${voulue}`] ?? 0) >= longueurBalustrade(bas, n) - 0.01) return voulue;
  return MODELES_BALUSTRADE.find((m) => m !== voulue && (postes[`${CLE_BALUSTRADE}${m}`] ?? 0) > 0.01) ?? 'simple';
}
/** Le plancher des balcons de ce niveau, par sol (m²). */
export function solsDesBalcons(h: PlanMaison): ReadonlyMap<string, number> {
  const o = origines.get(h);
  const res = new Map<string, number>();
  if (o) for (const b of balconsDe(o.bas, o.n)) for (const [sol, q] of b.sols) res.set(sol, (res.get(sol) ?? 0) + q);
  return res;
}
/** Combien coûte ce niveau par rapport au bas : 1, 1,1 ou 1,2. */
export const hausseDe = (h: PlanMaison): number => { const o = origines.get(h); return o ? (HAUSSE[o.n] ?? 1) : 1; };
export const hausseDuNom = (id: string): number => HAUSSE[niveauDuNom(id)] ?? 1;
/**
 * Un poste du devis ordinaire, tel qu'il compte vraiment : un grenier tient sous le toit de la maison et n'a pas de murs à lui ; le toit d'un niveau
 * n'est payé que là où rien n'est au-dessus. `surface` : tout le toit du plan (m²).
 */
export function quantiteReelle(h: PlanMaison, poste: string, quantite: number): number {
  const o = origines.get(h);
  if (o?.n === GRENIER && (poste === 'mur' || poste === 'toit')) return 0;
  if (poste !== 'toit' || (o ? o.n < 0 : !h.etages)) return o && o.n < 0 && poste === 'toit' ? 0 : quantite;
  const couvert = partCouverte(o?.bas ?? h, o?.n ?? 0);
  return couvert ? Math.max(RESTE_DE_TOIT, quantite * (1 - couvert)) : quantite;
}
/** Le toit d'un niveau sur lequel on a bâti est perdu : il ne rend rien. */
export const estToitPerdu = (h: PlanMaison | undefined, cle: string): boolean => !!h && /^(charpente|toit_bas|toit)\/toit\//.test(cle) && partCouverte(origines.get(h)?.bas ?? h, origines.get(h)?.n ?? 0) > 0;

// ───────────── Est-il bâti ? ─────────────

/** Ses murs, son toit et son plancher sont faits : on y va, on y dort, on y range. Une fois prêt, il le reste pendant qu'on le change. Le bas : toujours. */
export function niveauPret(etat: EtatJeu, maison: PlanMaison, n: number): boolean {
  if (n && estCommence(maison, n)) return false;
  // Le grenier monte avec le toit : tant que l'étage neuf qui le portera n'est pas bâti, on n'y a plus accès.
  const a = n > 0 ? appuiDe(maison, n) : 0;
  if (a && !niveauPret(etat, maison, a)) return false;
  if (n === 0 || !etat.simulation?.batis) return true;
  const v = niveauxBatis(maison).find((x) => origines.get(x)!.n === n);
  const b = v && batiMaisonDe(etat, v.id);
  if (!b) return false;
  if (b.debout?.pieces.length || estAcheve(v, b.postes)) return true;
  // Fini, et changé à l'instant : son chantier ne naît qu'à la prochaine minute. Le temps peut être arrêté bien plus longtemps.
  return !etat.simulation.chantiers.some((c) => c.id === v.id) && Object.keys(b.postes).some((k) => k.startsWith('sols/sol/'));
}
/** Un grenier bâti où plus rien ne monte, sous un étage venu s'intercaler : il faut un escalier de plus. */
export const sansMontee = (etat: EtatJeu, h: PlanMaison): boolean => !!h.etages?.some((e) => e.n === GRENIER) && h.etages.length > 1 && niveauPret(etat, h, GRENIER) && !(h.liaisons ?? []).some((x) => niveauxDeLiaison(h, x).includes(GRENIER));
/** Peut-on commencer ce niveau ? Seulement quand celui qui le porte est fini. */
export const peutCommencer = (etat: EtatJeu, h: PlanMaison, porteurFini: (porteur: PlanMaison) => boolean): boolean => {
  const o = origines.get(h);
  if (!o) return true;
  const a = appuiDe(o.bas, o.n);
  const porteur = a === 0 ? o.bas : niveauxBatis(o.bas).find((x) => origines.get(x)!.n === a);
  return !!porteur && porteurFini(porteur);
};
/** Cette échelle, cet escalier est-il bâti jusqu'à ce niveau ? Ceux d'un même modèle se bâtissent dans l'ordre où on les a posés. */
export function voleeFaite(etat: EtatJeu, maison: PlanMaison, x: Liaison, au: number): boolean {
  if (estCommence(maison, au)) return false;
  const n = x.bati ?? au;
  if (!etat.simulation?.batis) return true;
  return neuveFaite(etat, maison, x, n) || ancienneDebout(etat, maison, x, n) !== undefined;
}
const voleesBaties = (etat: EtatJeu, maison: PlanMaison, x: Pick<Liaison, 'forme' | 'richesse' | 'double'>, n: number): number => batiMaisonDe(etat, nomDuNiveauBati(maison.id, n))?.postes[`${CLE_LIAISON}${modeleDe(x)}`] ?? 0;
const neuveFaite = (etat: EtatJeu, maison: PlanMaison, x: Liaison, n: number): boolean => voleesBaties(etat, maison, x, n) > voleesDe(maison, n).filter((y) => modeleDe(y) === modeleDe(x)).indexOf(x) + 0.5;
/** Ce qu'il était, et qui tient encore : en trop dans le registre, pas à un autre. */
const ancienneDebout = (etat: EtatJeu, maison: PlanMaison, x: Liaison, n: number): number | undefined =>
  x.anciens?.find((richesse) => { const y = { ...x, richesse }; return voleesBaties(etat, maison, y, n) - voleesDe(maison, n).filter((z) => modeleDe(z) === modeleDe(y)).length > 0.5; });
/** L'escalier tel qu'on le voit : l'ancien, tant que le plus riche n'est pas bâti. */
export function liaisonDebout(etat: EtatJeu, maison: PlanMaison, x: Liaison): Liaison {
  const au = Math.max(x.vers, 0) || x.de;
  const n = x.bati ?? au;
  if (!x.anciens || !etat.simulation?.batis || neuveFaite(etat, maison, x, n)) return x;
  const richesse = ancienneDebout(etat, maison, x, n);
  return richesse === undefined ? x : { ...x, richesse };
}

// ───────────── Ce qui est posé sur les balcons ─────────────

type SurBalcon = ExterieurPose & { auNiveau: number };
const posesVues = new WeakMap<readonly PlanMaison[], readonly SurBalcon[]>();
/** Bancs, fleurs et linge des balcons, dans le monde. */
export function posesDesBalcons(maisons: readonly PlanMaison[]): readonly SurBalcon[] {
  let r = posesVues.get(maisons);
  if (!r) posesVues.set(maisons, (r = maisons.flatMap((h) => (h.etages ?? []).flatMap((e) => (e.dehors ?? []).map((x): SurBalcon => ({ ...x, ...versMonde(h, x), angle: x.angle + h.angle, auNiveau: e.n }))))));
  return r;
}
const partout = new WeakMap<object, { balcons: unknown; r: EtatJeu['exterieurs'] }>();
/** Tous les objets du dehors qui se bâtissent, ceux des balcons compris ; la liste même de la partie s'il n'y en a pas là-haut. */
export function exterieursPartout({ maisons, exterieurs }: Pick<EtatJeu, 'maisons' | 'exterieurs'>): EtatJeu['exterieurs'] {
  const balcons = posesDesBalcons(maisons);
  if (!balcons.length) return exterieurs;
  const vu = partout.get(exterieurs);
  if (vu?.balcons === balcons) return vu.r;
  const r = [...exterieurs, ...balcons];
  partout.set(exterieurs, { balcons, r });
  return r;
}
