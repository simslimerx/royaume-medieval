import type { EtatJeu, ExterieurPose, MeublePose, TracePose } from '../jeu/contrat';
import type { PlanMaison } from '../modele/plan';
import type { BatiMaison, Fait } from './contrat';
import type { EtatFamilles, Famille, MaisonLaissee } from './familles-etat';
import { contientCase } from '../modele/masque';
import { etatMarche } from './agrandir';
import { venantDe } from './monde';
import { lesZones } from './terres';

/**
 * Les deux listes réunies : ce qui est au joueur, et ce que les familles ont bâti. SEULS le dessin (`avecFamilles`) et la marche (`avecObstacles`) les
 * lisent ensemble ; partout ailleurs, l'état ne connaît que le joueur. Sans rien de bâti par une famille, c'est l'état reçu lui-même : une partie sans
 * famille se joue donc exactement comme avant.
 */

/** Ce qu'une famille a déjà vraiment bâti, dans l'ordre : la maison dès la première heure, les meubles quand elle est finie, puis le jardin. */
export interface BatiFamille {
  maison?: PlanMaison;
  debout: boolean;
  meubles: readonly MeublePose[];
  exterieurs: readonly ExterieurPose[];
  traces: readonly TracePose[];
}
const RIEN: readonly never[] = [];
const vides = new WeakMap<MaisonLaissee, Famille>();
/** Une maison laissée se dessine, arrête les pas et se garde comme celle d'une famille où il n'y a plus personne. */
const sansPersonne = (l: MaisonLaissee): Famille => {
  let f = vides.get(l);
  if (!f) vides.set(l, (f = {
    id: l.id, numero: l.numero ?? 0, nom: l.de, metier: 'paysan', caractere: 'econome', gouts: { couleur: 'rouge', aime: 'jardin' }, bourse: 0, surface: 0, membres: [], etape: 'installee', depuis: l.depuis, sortie: l.entree ?? { x: l.maison.x, y: l.maison.y }, terre: l.terre,
    // Une maison que le joueur leur avait vendue est encore dans sa liste à lui : elle n'est pas dessinée deux fois.
    ...(l.terre.facon !== 'maison' && { maison: l.maison, meubles: l.meubles, exterieurs: l.exterieurs, traces: l.traces, chantier: { fait: 2, debout: 0, couverte: 0, maison: 1 } }), ...(l.entree && { chemins: { entree: [l.entree] } }),
  }));
  return f;
};
const ensembles = new WeakMap<EtatFamilles, readonly Famille[]>();
const PERSONNE_ICI: readonly Famille[] = [];
/** Les familles, et les maisons laissées : tout ce qui n'est pas au joueur. La liste des familles elle-même s'il n'y a rien de laissé. */
export function occupants(etat: Pick<EtatJeu, 'simulation'>): readonly Famille[] {
  const s = etat.simulation?.familles;
  if (!s?.laissees?.length) return s?.familles ?? PERSONNE_ICI;
  let r = ensembles.get(s);
  if (!r) ensembles.set(s, (r = [...s.familles, ...s.laissees.map(sansPersonne)]));
  return r;
}
const batis = new WeakMap<Famille, BatiFamille>();
/** Une journée de chantier pour chaque ouvrage du jardin, une fois la maison finie (`CHANTIER_FAMILLE.parJour`). */
const JOURNEE = 10;
/** Combien d'ouvrages du jardin sont finis. */
export const jardinFait = (f: Famille): number => (f.etape === 'installee' ? Infinity : f.chantier ? Math.max(0, Math.floor((f.chantier.fait - f.chantier.maison) / JOURNEE + 1e-6)) : 0);
/** Dernier état bâti de chaque famille : les mêmes listes tant que rien n'y a changé. */
const derniers = new Map<string, { de: readonly unknown[]; r: BatiFamille }>();
export function batiDeFamille(f: Famille): BatiFamille {
  let r = batis.get(f);
  if (r) return r;
  const c = f.chantier;
  const finie = !!c && c.fait >= c.maison - 1e-6;
  const n = jardinFait(f);
  const debout = !!c && c.fait >= c.debout - 1e-6;
  const de = [f.maison, f.meubles, f.exterieurs, f.traces, debout, finie, Math.min(9, n), !!c && c.fait > 0];
  const vu = derniers.get(f.id);
  if (vu && vu.de.every((x, i) => x === de[i])) r = vu.r;
  else {
    // La pancarte, plantée le premier jour, est en tête de `exterieurs` ; puis le potager (un paysan en a plusieurs), puis le tas de bois ; la clôture vient en dernier.
    const pose = !n ? 1 : n === 1 ? (f.exterieurs?.length ?? 1) - 1 : Infinity;
    r = !f.maison || !c ? { debout: false, meubles: RIEN, exterieurs: RIEN, traces: RIEN }
      : { ...(c.fait > 0 && { maison: f.maison }), debout, meubles: finie ? (f.meubles ?? RIEN) : RIEN, exterieurs: (f.exterieurs ?? RIEN).slice(0, pose), traces: n >= 3 ? (f.traces ?? RIEN) : RIEN };
    if (derniers.size > 500) derniers.clear();
    derniers.set(f.id, { de, r });
  }
  batis.set(f, r);
  return r;
}
/** Ce qui porte cet identifiant est à une famille. */
export const estDeFamille = (id: string): boolean => id.startsWith('famille-') || id.startsWith('laissee-');

/** Deux listes bout à bout : la première elle-même si l'autre est vide ; le même résultat tant que rien n'a changé. On retient les quatre dernières : l'état et son aperçu se demandent tour à tour. */
function reunir<T>(): (a: readonly T[], b: readonly (readonly T[])[]) => readonly T[] {
  const vus: { a: readonly T[]; b: readonly (readonly T[])[]; r: readonly T[] }[] = [];
  return (a, b) => {
    const pleines = b.filter((l) => l.length);
    if (!pleines.length) return a;
    const vu = vus.find((v) => v.a === a && v.b.length === pleines.length && v.b.every((l, i) => l === pleines[i]));
    if (vu) return vu.r;
    const r = [...a, ...pleines.flat()];
    vus.unshift({ a, b: pleines, r });
    if (vus.length > 4) vus.pop();
    return r;
  };
}
const seules = new WeakMap<object, readonly [unknown]>();
/** La liste d'un seul élément, toujours la même pour lui. */
const seule = <T extends object>(x: T | undefined): readonly T[] => {
  if (!x) return RIEN;
  let l = seules.get(x) as readonly [T] | undefined;
  if (!l) seules.set(x, (l = [x]));
  return l;
};
const faits = new WeakMap<object, readonly Fait[]>();
const faitsDe = (genre: Fait['genre'], l: readonly { id: string; type: string; x?: number; y?: number }[]): readonly Fait[] => {
  if (!l.length) return RIEN;
  let r = faits.get(l);
  if (!r) faits.set(l, (r = l.map((x) => ({ id: x.id, genre, type: x.type, x: x.x ?? 0, y: x.y ?? 0, qualite: 1 }))));
  return r;
};
const debouts = new WeakMap<PlanMaison, BatiMaison>();
/** De quoi dire aux règles de la marche que ses murs sont levés, et son toit posé. */
const batiPlein = (h: PlanMaison): BatiMaison => {
  let b = debouts.get(h);
  if (!b) debouts.set(h, (b = { id: h.id, pieces: h.pieces.map((p) => p.id), x: h.x, y: h.y, postes: { 'murs/mur/bois': 1, 'toit/toit/chaume': 1 } }));
  return b;
};
const closes = new WeakMap<PlanMaison, PlanMaison>();
/** Pour la marche, leur maison n'a pas de porte : les gens du joueur la contournent, au lieu de couper par chez eux. */
const sansPorte = (h: PlanMaison): PlanMaison => {
  let c = closes.get(h);
  if (!c) closes.set(h, (c = { ...h, ouvertures: h.ouvertures.filter((o) => o.type !== 'porte') }));
  return c;
};

const pourMarcher = { maisons: reunir<PlanMaison>(), exterieurs: reunir<ExterieurPose>(), traces: reunir<TracePose>(), faits: reunir<Fait>(), batis: reunir<BatiMaison>() };
let marche: { de: EtatJeu; r: EtatJeu } | null = null;
/** Pour la marche : ce qu'elles ont levé, en plus de ce qui est au joueur. Demandé plusieurs fois par minute de jeu pour le même état. */
export function avecObstacles(recu: EtatJeu): EtatJeu {
  const etat = etatMarche(recu);
  if (!occupants(etat).length) return etat;
  if (marche?.de !== etat) marche = { de: etat, r: lever(etat) };
  return marche.r;
}
function lever(etat: EtatJeu): EtatJeu {
  const l = occupants(etat);
  const b = l.map(batiDeFamille);
  const m = b.map((x) => (x.debout && x.maison ? sansPorte(x.maison) : undefined));
  const maisons = pourMarcher.maisons(etat.maisons, m.map(seule));
  const exterieurs = pourMarcher.exterieurs(etat.exterieurs, b.map((x) => x.exterieurs));
  const traces = pourMarcher.traces(etat.traces, b.map((x) => x.traces));
  if (maisons === etat.maisons && exterieurs === etat.exterieurs && traces === etat.traces) return etat;
  const s = etat.simulation!;
  return {
    ...etat, maisons, exterieurs, traces,
    simulation: {
      ...s,
      ...(s.batis && { batis: pourMarcher.batis(s.batis, m.map((h) => seule(h && batiPlein(h)))) }),
      ...(s.faits && { faits: pourMarcher.faits(s.faits, b.flatMap((x) => [faitsDe('exterieur', x.exterieurs), faitsDe('trace', x.traces)])) }),
    },
  };
}

const pourVoir = { maisons: reunir<PlanMaison>(), meubles: reunir<MeublePose>(), exterieurs: reunir<ExterieurPose>(), traces: reunir<TracePose>() };
/** Les portes que quelqu'un des familles passe en ce moment ; leurs volets, fermés ou ouverts. */
export interface BattantsTenus { readonly portes: readonly string[]; readonly fermes: readonly string[]; readonly ouverts: readonly string[] }
const PERSONNE: BattantsTenus = { portes: [], fermes: [], ouverts: [] };
let derniere: { de: EtatJeu; tenus: BattantsTenus; r: EtatJeu } | null = null;
/** Les mêmes portes, ou les mêmes volets, tant que rien ne bouge : le dessin les compare. */
const garder = <T>(): ((de: unknown, cle: string, faire: () => T) => T) => {
  let vu: { de: unknown; cle: string; r: T } | null = null;
  return (de, cle, faire) => { if (!vu || vu.de !== de || vu.cle !== cle) vu = { de, cle, r: faire() }; return vu.r; };
};
const [portesVues, voletsVus] = [garder<NonNullable<EtatJeu['portes']>>(), garder<NonNullable<EtatJeu['volets']>>()];
/** Pour le dessin : leurs maisons, leurs meubles et leurs jardins avec les tiens. */
export function avecFamilles(etat: EtatJeu, tenus: BattantsTenus = PERSONNE): EtatJeu {
  const l = occupants(etat);
  if (!l.length) return etat;
  if (derniere?.de === etat && derniere.tenus === tenus) return derniere.r;
  const b = l.map(batiDeFamille);
  const maisons = pourVoir.maisons(etat.maisons, b.map((x) => seule(x.maison)));
  const meubles = pourVoir.meubles(etat.meubles, b.map((x) => x.meubles));
  const exterieurs = pourVoir.exterieurs(etat.exterieurs, b.map((x) => x.exterieurs));
  const traces = pourVoir.traces(etat.traces, b.map((x) => x.traces));
  const { portes, fermes, ouverts } = tenus;
  let r = etat;
  if (portes.length || fermes.length || ouverts.length || maisons !== etat.maisons || meubles !== etat.meubles || exterieurs !== etat.exterieurs || traces !== etat.traces) r = venantDe({
    ...etat, maisons, meubles, exterieurs, traces,
    ...(portes.length && { portes: portesVues(etat.portes, portes.join(), () => ({ ...etat.portes, ...Object.fromEntries(portes.map((id) => [id, { ouverte: true as const }])) })) }),
    ...((fermes.length || ouverts.length) && { volets: voletsVus(etat.volets, `${fermes.join()}|${ouverts.join()}`, () => ({ ...etat.volets, ...Object.fromEntries([...fermes.map((id) => [id, 'ferme'] as const), ...ouverts.map((id) => [id, 'ouvert'] as const)]) })) }),
  }, etat);
  derniere = { de: etat, tenus, r };
  return r;
}
/** Les maisons que les familles ont bâties, même en chantier. */
export const maisonsDesFamilles = (etat: EtatJeu): readonly PlanMaison[] => occupants(etat).flatMap((f) => batiDeFamille(f).maison ?? []);

const [AUCUNE, prisesVues]: [ReadonlySet<string>, WeakMap<object, ReadonlySet<string>>] = [new Set(), new WeakMap()];
/** Les maisons du joueur où vit une famille : elles sont à lui, mais n'offrent plus ni lit ni toit à ses gens. */
let prises = AUCUNE;
export function maisonsPrises(etat: EtatJeu): ReadonlySet<string> {
  const l = occupants(etat);
  if (!l.length) return AUCUNE;
  let r = prisesVues.get(l);
  if (!r) {
    const neuves = new Set(l.flatMap((f) => f.terre?.maisonId ?? []));
    // Les mêmes maisons : le même objet, pour que rien de ce qui en dépend ne se recompte à chaque heure.
    if (neuves.size !== prises.size || [...neuves].some((id) => !prises.has(id))) prises = neuves.size ? neuves : AUCUNE;
    prisesVues.set(l, (r = prises));
  }
  return r;
}
/** Ce meuble posé est-il chez une famille, dans une maison louée ou vendue, ou sur sa parcelle ? Le joueur n'en dispose plus. */
export function meubleDeFamille(etat: EtatJeu, x: MeublePose): boolean {
  if (x.maisonId) return occupants(etat).some((f) => f.terre?.maisonId === x.maisonId);
  return chezUneFamille(etat, x.x, x.y);
}
/** Cette case est-elle dans la parcelle d'une famille, ou dans la zone peinte qu'elle a prise ? */
export const chezUneFamille = (etat: EtatJeu, x: number, y: number): boolean => occupants(etat).some(({ terre }) => { const p = terre?.parcelle; return !!p && x >= p.x && x < p.x + p.l && y >= p.y && y < p.y + p.h; }) || !!lesZones(etat)?.some((z) => z.famille !== undefined && contientCase(z.masque, Math.floor(x), Math.floor(y)));
