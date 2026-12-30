import { JOURS_ANNEE } from '../carte/contrat';
import { BIENVEILLANCE, BRUIT_DEPART, EFFETS_REPUTATION, ESTIME_COMMUNS, ESTIME_EVENEMENTS, ESTIME_IMPOTS, type EvenementEstime, type EvenementReputation, JAUGE, OUBLI_REPUTATION, PERTE_DEPARTS, PERTE_UN_DEPART, REPUTATION_EVENEMENTS, SOINS } from './donnees/estime';
import { lireTable } from './impots';

/** L'estime et la réputation : deux jauges de 0 à 100, et ce qu'elles changent. Des règles pures : rien ne les appelle encore (voir `impots.ts`). */

const borner = (n: number): number => Math.min(JAUGE.max, Math.max(0, n));

// ───────────── L'estime : ceux qui vivent chez toi ─────────────

/** Ce qui la fait bouger de jour en jour. `gratuits` et `pannes` : lieux communs gratuits qui marchent, et ceux qui sont cassés. */
export interface VieDuVillage {
  /** Part prise en tout à une famille, 0 à 100. */
  poids: number;
  gratuits?: number;
  pannes?: number;
  /** Points que donnent les beaux meubles et les livres du joueur (`estimeDeLaMaison`, `roles.ts`), et les beaux habits de ses gens (`habits.ts`). */
  meubles?: number;
  /** Points que donnent ses maisons toutes vitrées (`roles.ts`). */
  vitres?: number;
}
export const estimeParJour = ({ poids, gratuits = 0, pannes = 0, meubles = 0, vitres = 0 }: VieDuVillage): number =>
  lireTable(ESTIME_IMPOTS, poids) + Math.min(ESTIME_COMMUNS.lieux, gratuits) * ESTIME_COMMUNS.gratuit + Math.min(ESTIME_COMMUNS.lieux, pannes) * ESTIME_COMMUNS.panne + meubles + vitres;
export const avancerEstime = (estime: number, vie: VieDuVillage, jours: number): number => borner(estime + estimeParJour(vie) * jours);
export const marquerEstime = (estime: number, quoi: EvenementEstime): number => borner(estime + ESTIME_EVENEMENTS[quoi]);

// ───────────── La réputation : ce qu'on dit ailleurs ─────────────

const parAnnee = JAUGE.depart / OUBLI_REPUTATION.annees;
/** Points que coûtent en tout `n` départs dans un village de `total` familles. */
const perteTotale = (n: number, total: number): number => (n <= 0 ? 0 : Math.max(PERTE_UN_DEPART, Math.min(PERTE_UN_DEPART * n, lireTable(PERTE_DEPARTS, n / Math.max(n, total)))));
/**
 * Une famille part, à cause des impôts, de la faim ou du froid. `deja` : combien d'autres sont parties avant elle (depuis que la réputation n'est plus
 * ordinaire), dans un village qui en comptait `total`. `poids` : ce qu'on lui prenait. Partir une par une ou toutes ensemble coûte autant.
 */
export const marquerDepart = (reputation: number, deja: number, total: number, poids: number): number =>
  borner(reputation - (perteTotale(deja + 1, total) - perteTotale(deja, total)) * lireTable(BRUIT_DEPART, poids));
export const marquerReputation = (reputation: number, quoi: EvenementReputation): number => borner(reputation + REPUTATION_EVENEMENTS[quoi]);
/** De 0 à 1 : à quel point on traite bien les gens. `fetes`, `dons`, `hotes` : dans l'année. */
export const bonsTraitements = (v: { estime: number; poids: number; fetes?: number; dons?: number; hotes?: number }): number =>
  Math.min(1, SOINS.estime * Math.max(0, (v.estime - JAUGE.depart) / JAUGE.depart) + SOINS.impots * Math.max(0, 1 - v.poids / 25) + SOINS.fete * Math.min(2, v.fetes ?? 0) + SOINS.don * Math.min(2, v.dons ?? 0) + SOINS.hote * Math.min(2, v.hotes ?? 0));
/** Le temps passe. Mauvaise, elle s'oublie lentement, au mieux deux fois plus vite. Bonne, elle se mérite : elle va vers ce que valent les soins, en deux fois plus de temps. */
export function avancerReputation(reputation: number, soins: number, jours: number): number {
  const pas = (parAnnee * jours) / JOURS_ANNEE;
  const s = Math.min(1, Math.max(0, soins));
  if (reputation < JAUGE.depart) return Math.min(JAUGE.depart, reputation + pas * (1 + (OUBLI_REPUTATION.soins - 1) * s));
  const but = JAUGE.depart * (1 + s);
  return but > reputation ? Math.min(but, reputation + pas / 2) : Math.max(but, reputation - pas / 2);
}
/** Années avant qu'on n'en parle plus. */
export const anneesDOubli = (reputation: number, soins = 0): number => Math.max(0, JAUGE.depart - reputation) / (parAnnee * (1 + (OUBLI_REPUTATION.soins - 1) * Math.min(1, Math.max(0, soins))));
export type MotReputation = 'tres_mauvaise' | 'mauvaise' | 'ordinaire' | 'bonne' | 'tres_bonne';
/** Le même partage que les mots de la page « Réputation » : on lit la note arrondie. Des mots seulement, aucune règle n'en dépend. */
export function motDeReputation(r: number): MotReputation {
  const n = Math.round(r);
  return n < 25 ? 'tres_mauvaise' : n < 45 ? 'mauvaise' : n < 55 ? 'ordinaire' : n < 75 ? 'bonne' : 'tres_bonne';
}
/** La phrase de la page. */
export function phraseDeReputation(r: number): string {
  const ans = Math.max(1, Math.round(anneesDOubli(r)));
  const phrases: Record<MotReputation, string> = {
    tres_mauvaise: 'On fait un détour pour t’éviter. Il faudra des années pour l’oublier.',
    mauvaise: `On dit du mal de toi dans le pays : peu de gens viendront avant ${ans > 1 ? `${ans} ans` : 'un an'}.`,
    ordinaire: 'On te connaît peu, et l’on n’en dit pas de mal.',
    bonne: 'On dit du bien de toi dans le pays.',
    tres_bonne: 'On parle de toi en bien jusqu’au bout du pays.',
  };
  return phrases[motDeReputation(r)];
}

// ───────────── Ce que cela change ─────────────

export interface Attraits {
  /** Combien de familles, de gens de métier et de visiteurs se présentent, par rapport à l'ordinaire. */
  familles: number;
  metiers: number;
  visiteurs: number;
  /** Part des passages du marchand qu'il fait vraiment, 0,5 à 1. */
  marchand: number;
  /** Habileté des ouvriers qui se présentent, par rapport à l'ordinaire. */
  habilete: number;
  /** Ce qu'il fait payer, et ce qu'il donne de tes marchandises, par rapport au prix. */
  achat: number;
  vente: number;
}
export function attraitsDe(estime: number, reputation: number): Attraits {
  // Il faut les deux : la plus basse décide.
  const haut = Math.max(0, (Math.min(estime, reputation) - BIENVEILLANCE.seuil) / (JAUGE.max - BIENVEILLANCE.seuil));
  return {
    familles: lireTable(EFFETS_REPUTATION.familles, reputation) * (1 + BIENVEILLANCE.familles * haut), metiers: lireTable(EFFETS_REPUTATION.metiers, reputation), visiteurs: lireTable(EFFETS_REPUTATION.visiteurs, reputation),
    marchand: lireTable(EFFETS_REPUTATION.marchand, reputation), habilete: 1 + BIENVEILLANCE.habilete * haut, achat: 1 - BIENVEILLANCE.prix * haut, vente: 1 + BIENVEILLANCE.prix * haut,
  };
}
/** Vient-il cette fois ? `passage` : le rang de ce passage, depuis le premier (0). À la moitié, un sur deux, sans tirage au sort. */
export const marchandVient = (reputation: number, passage: number): boolean => { const p = lireTable(EFFETS_REPUTATION.marchand, reputation); return Math.ceil((passage + 1) * p - 1e-9) > Math.ceil(passage * p - 1e-9); };
