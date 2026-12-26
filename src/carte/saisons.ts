import { JOURS_ANNEE, JOURS_SAISON, SAISONS, type Climat, type ClimatPour, type Saison } from './contrat';
import { marche } from './outils';

/** Durée du fondu d'une saison à la suivante, en jours, centré sur le changement de date. */
export const JOURS_FONDU = 6;

/** Premier jour de chaque saison dans l'année, et début de l'année suivante. */
const DEBUTS: readonly number[] = SAISONS.reduce<number[]>((d, s) => [...d, d[d.length - 1]! + JOURS_SAISON[s]], [0]);
const DEBUT_HIVER = DEBUTS[3]!;

/** Trapèze lisse : monte de `a` à `b`, redescend de `c` à `d`. */
const bosse = (t: number, a: number, b: number, c: number, d: number): number => marche(a, b, t) - marche(c, d, t);

/**
 * Le climat à un instant. `jour` = jours écoulés depuis le début de la partie, fractionnaire (0 = premier matin de printemps).
 * La toute première année commence en plein printemps : il n'y a pas eu d'hiver avant elle.
 */
export const climatPour: ClimatPour = (jour) => {
  const j = Number.isFinite(jour) && jour > 0 ? jour : 0;
  const annee = Math.floor(j / JOURS_ANNEE);
  const t = j - annee * JOURS_ANNEE;
  let rang = 0;
  while (rang < 3 && t >= DEBUTS[rang + 1]!) rang++;

  const poids: Record<Saison, number> = { printemps: 0, ete: 0, automne: 0, hiver: 0 };
  const demi = JOURS_FONDU / 2;
  const avant = SAISONS[(rang + 3) % 4]!;
  const apres = SAISONS[(rang + 1) % 4]!;
  const ici = SAISONS[rang]!;
  // Le changement le plus proche décide du mélange ; les fondus ne se chevauchent pas (la plus courte saison dure 10 jours).
  const entree = annee === 0 && rang === 0 ? 1 : marche(-demi, demi, t - DEBUTS[rang]!);
  const sortie = marche(-demi, demi, t - DEBUTS[rang + 1]!);
  poids[avant] = 1 - entree;
  poids[apres] = sortie;
  poids[ici] = entree - sortie;

  // L'hiver déborde sur le début de l'année suivante : on regarde aussi l'hiver d'avant.
  const autour = (a: number, b: number, c: number, d: number): number => {
    const u = t - DEBUT_HIVER;
    return Math.max(bosse(u, a, b, c, d), annee > 0 ? bosse(u + JOURS_ANNEE, a, b, c, d) : 0);
  };
  const climat: Climat = {
    saison: ici,
    jourDeSaison: Math.floor(t - DEBUTS[rang]!) + 1,
    annee: annee + 1,
    poids,
    // La neige tombe dès la veille de l'hiver et a fini de fondre au 3e jour du printemps ; la glace suit d'environ un jour.
    neige: autour(-1, 3.5, 7.5, 12),
    gel: autour(0, 4.5, 8.5, 13),
  };
  return climat;
};
