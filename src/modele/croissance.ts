import { JOURS_ANNEE, JOURS_SAISON, SAISONS } from '../carte/contrat';
import { CROISSANCE, type JeuneArbre, TAILLES_ARBRE, type TailleArbre } from '../donnees/croissance';
import { ficheExterieur } from '../donnees/exterieur';
import type { EtatJeu, ExterieurPose } from '../jeu/contrat';
import type { JeuneEau } from '../simulation/contrat';
import { jourDe } from './horloge';

/**
 * L'âge et la taille d'un arbre planté. Rien ne s'accumule : tout se calcule à partir du jour où il a été mis en terre, que garde son ouvrage
 * (`Fait.plante`, dans la simulation). Sans cette date, l'arbre est adulte : ceux du pays, ceux d'avant ce changement, ceux de l'Atelier.
 * La soif ne retient que son RETARD (`Simulation.jeunes`, tenu par `src/simulation/arbres-eau.ts`) : la taille est celle de son âge, moins ce retard.
 */
const MINUTES = 24 * 60;
const DEBUT = SAISONS.slice(0, SAISONS.indexOf(CROISSANCE.repos)).reduce((s, x) => s + JOURS_SAISON[x], 0);
const REPOS = JOURS_SAISON[CROISSANCE.repos];
/** Jours où il grandit, dans une année et jusqu'à l'âge adulte. */
const PAR_AN = JOURS_ANNEE - REPOS;
export const JOURS_ADULTE = CROISSANCE.annees * PAR_AN;
const ADULTE = TAILLES_ARBRE.length;
/** Jours de croissance d'une taille à la suivante. */
export const JOURS_TAILLE = JOURS_ADULTE / (ADULTE - 1);
const EPS = 1e-9;

/** Jours de croissance écoulés depuis le début du calendrier. */
function pousses(jour: number): number {
  const annee = Math.floor(jour / JOURS_ANNEE);
  const t = jour - annee * JOURS_ANNEE;
  return annee * PAR_AN + t - Math.max(0, Math.min(REPOS, t - DEBUT));
}
/** Le premier jour où l'on en compte autant. */
function jourOu(p: number): number {
  const annee = Math.floor((p - EPS) / PAR_AN);
  const t = p - annee * PAR_AN;
  return annee * JOURS_ANNEE + t + (t > DEBUT + EPS ? REPOS : 0);
}

export interface Croissance {
  /** 1 (la pousse) à 6 (adulte). */
  taille: number;
  fiche: TailleArbre;
  /** Part de la couronne adulte, par petits pas. */
  couronne: number;
  /** Jours depuis la plantation. */
  age: number;
  /** Jours avant la taille suivante, puis avant l'âge adulte ; 0 : il l'est. */
  suivante: number;
  adulte: number;
  /** Part de la récolte d'un adulte : celle de sa taille, ou rien s'il a trop manqué d'eau cette année. */
  fruits: number;
  /** Il a soif en ce moment ; il a trop manqué d'eau cette année. */
  soif?: true;
  sec?: true;
  /** Branches à son pied ; absent : ce que donne un arbre adulte. */
  branches?: number;
}
/** Ce que l'on retient de l'eau d'un arbre ; absent : il n'a jamais eu soif. */
export type EauArbre = Pick<JeuneEau, 'mouille' | 'retard' | 'sec'>;
/** Au plus cette part de sa croissance se perd par la soif. */
const PERTE_MAX = 1 - CROISSANCE.annees / CROISSANCE.soif.anneesAuPire;
const annee = (jour: number): number => Math.floor(jour / JOURS_ANNEE);
/** Le retard d'un arbre, en jours de croissance, et sa soif. Tout se déduit du dernier moment où il a eu de l'eau. */
export function soifAu(plante: number, eau: EauArbre, jour: number): { retard: number; soif: boolean; sec: boolean } {
  const mouille = Math.max(plante, eau.mouille / MINUTES);
  // L'hiver, il dort : il n'a pas soif.
  const manque = Math.max(0, pousses(Math.max(jour, mouille)) - pousses(mouille));
  const grandi = Math.max(0, pousses(jour) - pousses(plante));
  const dort = jour - annee(jour) * JOURS_ANNEE >= DEBUT;
  return {
    retard: Math.min(eau.retard / MINUTES + (1 - CROISSANCE.soif.vitesse) * manque, grandi * PERTE_MAX),
    soif: jour >= mouille && !dort,
    sec: eau.sec === annee(jour) || manque > CROISSANCE.soif.sansFruits,
  };
}
/** On lui donne de l'eau à cet instant : son retard s'arrête là. En minutes entières, arrondies en sa faveur : il ne rapetisse jamais. */
export function mouiller(plante: number, j: JeuneEau, instant: number): JeuneEau {
  const s = soifAu(plante / MINUTES, j, instant / MINUTES);
  return { id: j.id, mouille: instant + CROISSANCE.soif.jours * MINUTES, retard: Math.floor(s.retard * MINUTES), ...(s.sec && { sec: annee(instant / MINUTES) }) };
}

/** La croissance d'un arbre planté le jour `plante`, vue le jour `jour` (jours du calendrier, avec fraction). */
export function croissanceAu(plante: number, jour: number, eau?: EauArbre): Croissance {
  const age = Math.max(0, jour - plante);
  const s = eau && soifAu(plante, eau, plante + age);
  // Son retard le fait partir plus tard, tout simplement.
  const p = pousses(plante) + (s?.retard ?? 0);
  const fait = Math.max(0, pousses(plante + age) - p);
  const taille = Math.min(ADULTE, 1 + Math.floor(fait / JOURS_TAILLE + EPS));
  const fiche = TAILLES_ARBRE[taille - 1]!;
  if (taille === ADULTE) return { taille, fiche, couronne: 1, age, suivante: 0, adulte: 0, fruits: fiche.fruits };
  const cran = Math.min(CROISSANCE.crans - 1, Math.floor((fait / JOURS_TAILLE - taille + 1) * CROISSANCE.crans + EPS)) / CROISSANCE.crans;
  return {
    taille, fiche, age, fruits: s?.sec ? 0 : fiche.fruits, ...(s?.soif && { soif: true as const }), ...(s?.sec && { sec: true as const }),
    couronne: fiche.couronne + (TAILLES_ARBRE[taille]!.couronne - fiche.couronne) * cran,
    suivante: jourOu(p + taille * JOURS_TAILLE) - plante - age,
    adulte: jourOu(p + JOURS_ADULTE) - plante - age,
    branches: CROISSANCE.branches[Math.min(CROISSANCE.branches.length - 1, Math.floor(age / JOURS_ANNEE + EPS))]!,
  };
}

/** Le jour du calendrier, à retenir quand on met un arbre en terre : en minutes entières. */
export const instantDe = (etat: EtatJeu): number => Math.floor(jourDe(etat) * MINUTES + 1e-6);

type Faits = NonNullable<NonNullable<EtatJeu['simulation']>['faits']>;
function parListe<L extends object, T>(faire: (liste: L) => T): (liste: L) => T {
  const connus = new WeakMap<L, T>();
  return (faits) => {
    let r = connus.get(faits);
    if (!r) connus.set(faits, (r = faire(faits)));
    return r;
  };
}
const eauxDe = parListe((l: readonly JeuneEau[]): ReadonlyMap<string, JeuneEau> => new Map(l.map((x) => [x.id, x])));
const datesDe = parListe((faits: Faits): ReadonlyMap<string, number> => new Map(faits.flatMap((f) => (f.plante === undefined ? [] : [[f.id, f.plante] as const]))));
const faitsDe = parListe((faits: Faits): ReadonlySet<string> => new Set(faits.map((f) => f.id)));
/** L'arbre du jardin d'une famille est à elle, et adulte (`familles-union.ts`). */
const DE_FAMILLE = /^(famille|laissee)-/;
/** Les arbres dont on connaît la date de plantation. */
export const arbresDates = (etat: EtatJeu): Iterable<string> => (etat.simulation?.faits ? datesDe(etat.simulation.faits).keys() : []);
/** L'instant où cet arbre a été mis en terre ; undefined : on ne l'a pas vu planter. */
export const planteLe = (etat: EtatJeu, id: string): number | undefined => (etat.simulation?.faits ? datesDe(etat.simulation.faits).get(id) : undefined);
/** Celle d'un arbre dont on connaît la date, adulte compris ; null : on ne l'a pas vu planter. Tombé, il ne grandit plus. */
export function ageDe(etat: EtatJeu, id: string): Croissance | null {
  const faits = etat.simulation?.faits;
  const plante = faits && datesDe(faits).get(id);
  if (plante === undefined) return null;
  const { entames, jeunes } = etat.simulation!;
  const tombe = entames?.find((x) => x.id === id)?.tombe;
  return croissanceAu(plante / MINUTES, Math.min(instantDe(etat), tombe ?? Infinity) / MINUTES, jeunes && eauxDe(jeunes).get(id));
}
/** Seulement s'il grandit encore ; null : adulte, donc rien à changer aux règles ni au dessin de toujours. */
export function croissanceDe(etat: EtatJeu, id: string): Croissance | null {
  const c = ageDe(etat, id);
  return c && c.taille < ADULTE ? c : null;
}
const POUSSE: JeuneArbre = { taille: 1, couronne: TAILLES_ARBRE[0]!.couronne };
/** Comment dessiner cet arbre du joueur. Pas encore en terre, il se montre déjà tout petit. Undefined : adulte, ou pas un arbre. */
export function jeuneDe(etat: EtatJeu, e: Pick<ExterieurPose, 'id' | 'type'>): JeuneArbre | undefined {
  if (ficheExterieur(e.type)?.categorie !== 'arbre') return undefined;
  const c = croissanceDe(etat, e.id);
  if (c) return { taille: c.taille, couronne: c.couronne, ...(c.sec && { sansFruits: true as const }) };
  const sim = etat.simulation;
  return sim?.faits && !sim.seulement && !faitsDe(sim.faits).has(e.id) && !DE_FAMILLE.test(e.id) ? POUSSE : undefined;
}
