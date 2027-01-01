import type { Climat, Saison } from '../carte/contrat';
import { SAISONS } from '../carte/contrat';
import type { IdRessource } from '../donnees/ressources';
import type { EtatJeu } from '../jeu/contrat';
import { climatBranche } from '../modele/monde';
import { ETE } from '../modele/horloge';
import type { Cause, Contenu, Personne, Simulation, Stock } from './contrat';
import { FROID, JOURNEE } from './donnees/besoins';
import { type Grille, type Labours, grilleDe, laboursDe } from './grille';

/** Un pas de simulation : une minute de jeu. Tout se calcule pas à pas : le découpage du temps ne change donc rien. */
export const MINUTES_JOUR = 1440;
export const DT = 1 / 60;

type Modifiable<T> = { -readonly [K in keyof T]: T[K] };
/**
 * Plan de travail d'un appel : une copie de surface de la simulation, dont on REMPLACE les éléments sans jamais les modifier.
 * L'état reçu n'est donc jamais touché, et ce qui n'a pas changé garde sa référence.
 */
export interface Monde {
  etat: EtatJeu;
  /** La simulation reçue. */
  origine: Simulation;
  sim: Modifiable<Omit<Simulation, 'personnes' | 'stocks' | 'taches' | 'parcelles' | 'fruitiers' | 'marques' | 'chantiers'>> & {
    /** En lecture seule pour le compilateur : on ne les change que par `mettre`, `ajouter`, `remplacer` et `retirer`, qui tiennent leur `version`. */
    personnes: readonly Personne[];
    stocks: readonly Stock[];
    taches: Simulation['taches'];
    parcelles: Simulation['parcelles'];
    fruitiers: Simulation['fruitiers'];
    marques: Simulation['marques'];
    chantiers: Simulation['chantiers'];
  };
  /** Heure 0..24, jours écoulés avec fraction, climat du moment. */
  heure: number;
  jour: number;
  climat: Climat;
  /** Cases que la recherche de chemin peut encore examiner pendant ce pas. */
  budget: number;
  /** Champs cultivés au début du pas : on évite de les piétiner. */
  labours: Labours;
  /** Maisons déjà chauffées pendant ce pas : 0 sans feu, 1 et plus selon la cheminée. */
  feux: Map<string, number>;
}

/** Les climats déjà lus : chacun regarde son champ et demande dans combien de jours il gèle, plusieurs fois par minute. */
let lus: { de: unknown; par: Map<number, Climat> } = { de: null, par: new Map() };
function climatLe(jour: number): Climat {
  const de = climatBranche();
  if (lus.de !== de || lus.par.size > 2000) lus = { de, par: new Map() };
  let c = lus.par.get(jour);
  if (!c) lus.par.set(jour, (c = de?.(jour) ?? ETE));
  return c;
}
export const saisonLe = (jour: number): Climat => climatLe(jour);

export function ouvrir(etat: EtatJeu): Monde {
  const s = etat.simulation!;
  const m: Monde = {
    etat,
    sim: { ...s, personnes: [...s.personnes], stocks: [...s.stocks], taches: [...s.taches], parcelles: [...s.parcelles], fruitiers: [...s.fruitiers], marques: [...s.marques], chantiers: [...s.chantiers] },
    origine: s,
    heure: 0, jour: 0, climat: ETE, budget: 0, labours: laboursDe(s.parcelles), feux: new Map(),
  };
  situer(m, (etat.horloge.jour ?? 0) * MINUTES_JOUR + etat.horloge.heure * 60);
  // Lire ou commander ne fait pas passer le temps.
  m.etat = etat;
  return m;
}
/** Place le plan de travail à une minute donnée, comptée depuis le début de la partie. */
export function situer(m: Monde, minutes: number): void {
  // Les portes et les volets lisent l'heure dans l'état : elle suit minute par minute.
  m.etat = { ...m.etat, horloge: { ...m.etat.horloge, heure: (minutes % MINUTES_JOUR) / 60, jour: Math.floor(minutes / MINUTES_JOUR) } };
  m.jour = minutes / MINUTES_JOUR;
  m.heure = (minutes % MINUTES_JOUR) / 60;
  m.climat = climatLe(m.jour);
  m.feux.clear();
  m.labours = laboursDe(m.sim.parcelles);
}
/** L'état tel qu'il est à cet instant du calcul, gens compris : pour les règles du modèle qui regardent où ils sont. */
export const vue = (m: Pick<Monde, 'etat' | 'sim'>): EtatJeu => ({ ...m.etat, simulation: m.sim as Simulation });
function memes(a: readonly unknown[], b: readonly unknown[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}
/** Referme le plan de travail : l'état qui en sort, avec les anciennes listes là où rien n'a bougé. */
export function fermer(m: Monde): EtatJeu {
  const avant = m.origine;
  const sim = { ...m.sim } as Simulation;
  let change = false;
  for (const k of Object.keys(sim) as (keyof Simulation)[]) {
    const [v, w] = [sim[k], avant[k]];
    if (Array.isArray(v) && Array.isArray(w) && memes(v, w)) (sim as unknown as Record<string, unknown>)[k] = w;
    else if (v !== w) change = true;
  }
  return change ? { ...m.etat, simulation: sim } : m.etat.simulation === avant ? m.etat : { ...m.etat, simulation: avant };
}
/** Ce qui est bâti a changé : l'état de travail le sait aussitôt, car les règles de passage et d'abri le lisent. */
export function publier(m: Monde): void {
  const { faits, batis, jeunes } = m.sim;
  m.etat = { ...m.etat, simulation: { ...m.etat.simulation!, ...(faits && { faits }), ...(batis && { batis }), ...(jeunes && { jeunes }) } };
}

export const grille = (m: Monde): Grille => grilleDe(m.etat, m.labours);
export const nouvelId = (m: Monde, genre: string): string => `${genre}-${++m.sim.numero}`;

// ───────────── Les listes, et ce qu'on en retient ─────────────

/**
 * Les listes du plan de travail changent sur place. Chaque changement passe par une des quatre fonctions ci-dessous et compte un cran de plus :
 * une même liste, au même cran, a donc exactement le même contenu, et ce qu'on en a tiré vaut toujours.
 */
const versions = new WeakMap<readonly unknown[], number>();
export const version = (liste: readonly unknown[]): number => versions.get(liste) ?? 0;
const changee = (liste: readonly unknown[]): void => void versions.set(liste, version(liste) + 1);
export function mettre<T>(liste: readonly T[], i: number, x: T): void {
  if (liste[i] === x) return;
  (liste as T[])[i] = x;
  changee(liste);
}
export function ajouterA<T>(liste: readonly T[], x: T): void {
  (liste as T[]).push(x);
  changee(liste);
}
const rangs = new Map<string, number>();
/** Le rang de cet identifiant dans la liste, −1 s'il n'y est pas. On regarde d'abord là où il était la dernière fois : les listes bougent peu. */
export function rangDe(liste: readonly { id: string }[], id: string): number {
  const la = rangs.get(id);
  if (la !== undefined && liste[la]?.id === id) return la;
  for (let i = 0; i < liste.length; i++) if (liste[i]!.id === id) {
    if (rangs.size > 50000) rangs.clear();
    rangs.set(id, i);
    return i;
  }
  return -1;
}
export function remplacer<T extends { id: string }>(liste: readonly T[], x: T): void {
  const i = rangDe(liste, x.id);
  if (i >= 0) mettre(liste, i, x);
}
export function retirer<T extends { id: string }>(liste: readonly T[], id: string): void {
  const i = rangDe(liste, id);
  if (i < 0) return;
  (liste as T[]).splice(i, 1);
  changee(liste);
}
/** Enlève tout ce qui suit les `n` premiers. */
export function raccourcir(liste: readonly unknown[], n: number): void {
  if (liste.length <= n) return;
  (liste as unknown[]).length = n;
  changee(liste);
}

const cachets = new WeakMap<object, { noms: string[]; vus: unknown[]; n: number }>();
let cachet = 0;
/**
 * Un nombre qui change dès que quoi que ce soit a changé dans le plan de travail : l'heure, le bâti, un morceau de la simulation, un seul élément
 * d'une de ses listes. Deux appels qui rendent le même nombre voient exactement le même monde. Tout y est comparé par référence.
 */
export function cachetDe(m: Monde): number {
  const sim = m.sim as Readonly<Record<string, unknown>>;
  let c = cachets.get(m);
  if (!c) cachets.set(m, (c = { noms: [], vus: [], n: ++cachet }));
  const { noms, vus } = c;
  let i = 0;
  let pareil = true;
  const voir = (nom: string, x: unknown): void => {
    if (noms[i] !== nom || vus[i] !== x) [pareil, noms[i], vus[i]] = [false, nom, x];
    i++;
  };
  voir('etat', m.etat);
  voir('jour', m.jour);
  voir('climat', m.climat);
  voir('labours', m.labours);
  for (const k in sim) {
    voir(k, sim[k]);
    if (Array.isArray(sim[k])) voir(k, version(sim[k] as unknown[]));
  }
  if (noms.length !== i) [pareil, noms.length, vus.length] = [false, i, i];
  if (!pareil) c.n = ++cachet;
  return c.n;
}

/**
 * Retient le dernier résultat d'un calcul tant que rien de ce qu'il a lu (`de`) n'a changé : des références, car tout l'état est immuable, et
 * des nombres. Pour une liste du plan de travail, donner la liste ET sa `version`. Le calcul ne doit rien changer, ni lire autre chose que `de`.
 */
export function memoire<R>(): (de: readonly unknown[], calcul: () => R) => R {
  let vu: readonly unknown[] | null = null;
  let r: R;
  return (de, calcul) => {
    if (vu && memes(vu, de)) return r;
    const neuf = calcul();
    [vu, r] = [de, neuf];
    return neuf;
  };
}

/** La même chose, une réponse par objet immuable de l'état : elle s'en va avec lui. */
export function memoireDe<O extends object, R>(): (o: O, de: readonly unknown[], calcul: () => R) => R {
  const vus = new WeakMap<O, { de: readonly unknown[]; r: R }>();
  return (o, de, calcul) => {
    const v = vus.get(o);
    if (v && memes(v.de, de)) return v.r;
    const r = calcul();
    vus.set(o, { de, r });
    return r;
  };
}

/**
 * L'état du joueur d'où vient un état « avec les familles » (`familles-union.ts`) : celui-là ne sert qu'à dessiner. Toute lecture des règles se fait sur
 * le vrai : une maison de famille n'y est jamais prise pour celle du joueur.
 */
const sources = new WeakMap<EtatJeu, EtatJeu>();
export const venantDe = (reuni: EtatJeu, vrai: EtatJeu): EtatJeu => { sources.set(reuni, sourceDe(vrai)); return reuni; };
export const sourceDe = (etat: EtatJeu): EtatJeu => sources.get(etat) ?? etat;

/**
 * Garde une lecture avec l'état d'où elle vient : l'écran pose dix fois la même question sur la même image, et en pause l'état ne change plus.
 * Une lecture ne dépend que de l'état, qui est immuable ; ce qu'elle rend ne se modifie donc jamais non plus. On ne garde que les derniers états :
 * ceux que retient « Annuler » n'ont pas à traîner leurs lectures avec eux.
 */
export function parEtat<R>(lecture: (etat: EtatJeu) => R): (etat: EtatJeu) => R {
  const vues: { etat: EtatJeu; r: R }[] = [];
  return (recu) => {
    const etat = sourceDe(recu);
    for (const v of vues) if (v.etat === etat) return v.r;
    const r = lecture(etat);
    vues.unshift({ etat, r });
    if (vues.length > 3) vues.pop();
    return r;
  };
}

// ───────────── Quantités ─────────────

/** En dessous, il n'y a plus rien. */
export const RIEN = 1e-9;
export const entrees = (c: Contenu): [IdRessource, number][] => Object.entries(c) as [IdRessource, number][];
export const estVide = (c: Contenu): boolean => Object.keys(c).length === 0;
export const quantite = (c: Contenu, r: IdRessource): number => c[r] ?? 0;
export const total = (c: Contenu): number => entrees(c).reduce((s, [, q]) => s + q, 0);

/** Ajoute (ou retire, si négatif) une quantité. Jamais de reste négatif : on ne retire que ce qu'on a vérifié. */
export function changer(c: Contenu, r: IdRessource, q: number): Contenu {
  const reste = quantite(c, r) + q;
  if (reste < -1e-6) throw new Error(`Quantité négative de ${r}`);
  if (reste > RIEN) return { ...c, [r]: reste };
  const { [r]: _parti, ...autres } = c;
  return autres;
}
/** Tient le compte de ce qui entre et sort, avec la raison. */
export function noter(m: Monde, cause: Cause, r: IdRessource, q: number): void {
  if (q > 0) m.sim.bilan = { ...m.sim.bilan, [cause]: changer(m.sim.bilan[cause], r, q) };
}

// ───────────── Le moment ─────────────

/** Moyenne d'une valeur par saison, fondue comme le paysage. */
export const selonSaison = (climat: Climat, f: (s: Saison) => number): number => SAISONS.reduce((s, x) => s + climat.poids[x] * f(x), 0);
export const lever = (m: Monde): number => selonSaison(m.climat, (s) => JOURNEE[s].lever);
export const coucher = (m: Monde): number => selonSaison(m.climat, (s) => JOURNEE[s].coucher);
/**
 * Les gens sont-ils à l'heure du repos ? C'est leur HORAIRE, qui suit la saison ; ce n'est pas la nuit. La nuit (froid, portes, volets)
 * n'a qu'une source, `faitNuit` du modèle, la même que la lumière à l'écran.
 */
export const heureDeRepos = (m: Monde): boolean => m.heure < lever(m) || m.heure >= coucher(m);
/** Rigueur du froid, 0 (doux) à 1 (plein hiver). */
export const froideur = (m: Pick<Monde, 'climat'>): number => selonSaison(m.climat, (s) => FROID.saisons[s]);
