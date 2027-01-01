import { JOURS_ANNEE } from '../carte/contrat';
import { APAISEMENT, CHARGEMENT, DEPARTS, IMPOTS, IMPOTS_FAMILLE, type IdImpot, type ImpotFamille, JOURS_VERSEMENT, PATIENCE, POIDS, PREAVIS } from './donnees/impots';

/**
 * Les impôts et les départs : des règles pures, prêtes pour les familles. Rien ne les appelle encore, rien ne s'écrit dans la sauvegarde. Le jeu ne
 * plafonne rien : il montre ce qui arrive. L'estime et la réputation sont dans `estime.ts`.
 */

/** Pourcentages voulus par le joueur, de 0 à 100. Absent : 0. */
export type Taux = Readonly<Partial<Record<IdImpot, number>>>;
/** Un pourcentage entier entre 0 et 100 ; illisible : 0. */
export const tauxLu = (n: unknown): number => (typeof n === 'number' && Number.isFinite(n) ? Math.min(100, Math.max(0, Math.round(n))) : 0);
/** Ceux que ce rang a le droit de lever ; `grace` : on fait grâce, les familles ne doivent rien. */
export const tauxLeves = (taux: Taux, rang: number, grace = false): Taux =>
  Object.fromEntries((Object.keys(IMPOTS) as IdImpot[]).filter((i) => IMPOTS[i].rang <= rang && !(grace && estDeFamille(i))).map((i) => [i, tauxLu(taux[i])]).filter(([, t]) => (t as number) > 0));
const estDeFamille = (i: IdImpot): boolean => (IMPOTS_FAMILLE as readonly IdImpot[]).includes(i);

/** Ce qu'une famille a gagné depuis le dernier versement, en pièces ; dont ce qu'elle a moulu ou cuit chez toi, et vendu au marché. */
export interface Gains {
  revenu: number;
  banalites?: number;
  marche?: number;
}
export interface Versement {
  /** Dans l'ordre où ils se prennent. `base` : ce sur quoi porte le taux. */
  lignes: readonly { impot: ImpotFamille; taux: number; base: number; pris: number }[];
  pris: number;
  /** Ce qui lui reste de ce qu'elle a gagné. Ses économies ne sont jamais touchées. */
  reste: number;
  /** Part prise en tout, 0 à 100. */
  poids: number;
}
/** Les impôts d'une famille, l'un après l'autre, chacun sur ce qu'il lui reste : jamais plus qu'elle n'a gagné, même à 100 % partout. */
export function leverImpots(gains: Gains, taux: Taux): Versement {
  const revenu = Math.max(0, gains.revenu);
  let reste = revenu;
  const lignes = IMPOTS_FAMILLE.flatMap((impot) => {
    // Sans l'arrondir : un loyer convenu à l'année fait une part qui ne tombe pas juste.
    const voulu = taux[impot];
    const t = typeof voulu === 'number' && Number.isFinite(voulu) ? Math.min(100, Math.max(0, voulu)) : 0;
    if (!t) return [];
    const base = impot === 'banalites' || impot === 'marche' ? Math.min(reste, Math.max(0, gains[impot] ?? 0)) : reste;
    const pris = (base * t) / 100;
    reste -= pris;
    return [{ impot, taux: t, base, pris }];
  });
  return { lignes, pris: revenu - reste, reste, poids: revenu ? ((revenu - reste) / revenu) * 100 : 0 };
}
/** Combien de versements tombent entre deux instants, en jours depuis le début de la partie (le premier non compris). */
export const versementsEntre = (de: number, a: number): number => Math.max(0, Math.floor(a / JOURS_VERSEMENT + 1e-9) - Math.floor(de / JOURS_VERSEMENT + 1e-9));
/** Ce que rapporterait un an à ces taux, si tout le monde restait. `gains` : ceux d'une période de six jours, par famille. */
export const rapporteParAn = (familles: readonly Gains[], taux: Taux): number => (familles.reduce((s, f) => s + leverImpots(f, taux).pris, 0) * JOURS_ANNEE) / JOURS_VERSEMENT;

export type Jugement = 'libre' | 'supportable' | 'lourd' | 'insoutenable';
/** Le mot de la page « Impôts ». */
export const jugementDe = (poids: number): Jugement => (poids <= 1e-9 ? 'libre' : poids <= POIDS.supportable ? 'supportable' : poids <= POIDS.lourd ? 'lourd' : 'insoutenable');

/** Entre deux lignes d'un tableau croissant [x, y], la valeur du milieu ; aux bouts, celle du bout. `log` : par proportions, pour des durées. */
export function lireTable(table: readonly (readonly [number, number])[], x: number, log = false): number {
  const i = table.findIndex(([v]) => v >= x);
  if (i === 0) return table[0]![1];
  if (i < 0) return table[table.length - 1]![1];
  const [[x0, y0], [x1, y1]] = [table[i - 1]!, table[i]!];
  const t = (x - x0) / (x1 - x0);
  return log ? y0 * (y1 / y0) ** t : y0 + (y1 - y0) * t;
}

/**
 * Jours avant qu'une famille parte, si l'on ne change rien, à compter du premier versement ; null : elle reste. `patience` : son caractère, de 0 (la
 * plus pressée) à 1 (la plus patiente).
 */
export function joursAvantDeMenager(poids: number, patience = 0): number | null {
  if (poids <= POIDS.supportable) return null;
  const ouvert = Math.min(1, (100 - poids) / (100 - PATIENCE.pleine));
  return lireTable(DEPARTS, poids, true) * (1 + (PATIENCE.facteur - 1) * Math.min(1, Math.max(0, patience))) ** ouvert;
}
/**
 * La colère d'une famille, de 0 à 1 : à 1, elle part. Elle monte d'autant plus vite que l'on prend, et retombe si l'on revient sous le supportable :
 * baisser à temps, ou faire grâce, peut la retenir. `poids` : ce qu'on lui prend aujourd'hui, 0 tant que rien n'a été versé.
 */
export function avancerColere(colere: number, poids: number, jours: number, patience = 0): number {
  const n = joursAvantDeMenager(poids, patience);
  const pas = n === null ? -(1 - poids / POIDS.supportable) / APAISEMENT : 1 / n;
  return Math.min(1, Math.max(0, colere + pas * jours));
}
/** Faut-il prévenir le joueur ? Jours qu'il lui reste pour changer d'avis, ou null. */
export function preavis(colere: number, poids: number, patience = 0): number | null {
  const n = joursAvantDeMenager(poids, patience);
  if (n === null) return null;
  const reste = (1 - colere) * n;
  return reste <= PREAVIS.jours || 1 - colere <= PREAVIS.part ? reste : null;
}

/** Ce que possède une famille. `poids` : celui d'une unité ; les bêtes marchent, les pièces tiennent dans une bourse. */
export interface Bien {
  id: string;
  genre: 'pieces' | 'bete' | 'outil' | 'reserve' | 'petit_meuble' | 'gros_meuble' | 'maison';
  quantite: number;
  poids?: number;
}
const ORDRE_BAGAGES = ['outil', 'reserve', 'petit_meuble'] as const;
/** Elle emporte ce qu'elle peut : ses économies et ses bêtes, puis ses outils, ses réserves et ses petits meubles tant qu'il y a de la place. La maison et les gros meubles restent, vides. */
export function bagages(biens: readonly Bien[], place = CHARGEMENT): { emporte: Bien[]; laisse: Bien[] } {
  const [emporte, laisse]: [Bien[], Bien[]] = [[], []];
  for (const b of biens) if (b.genre === 'pieces' || b.genre === 'bete') emporte.push(b);
  for (const genre of ORDRE_BAGAGES) for (const b of biens) if (b.genre === genre) {
    const poids = b.poids ?? 1;
    // Un meuble ou un outil s'emporte entier ; un sac se vide à moitié.
    const tient = genre === 'reserve' ? place / poids : Math.floor(place / poids + 1e-9);
    const q = Math.min(b.quantite, Math.max(0, tient));
    place -= q * poids;
    if (q > 0) emporte.push({ ...b, quantite: q });
    if (b.quantite - q > 1e-9) laisse.push({ ...b, quantite: b.quantite - q });
  }
  for (const b of biens) if (b.genre === 'gros_meuble' || b.genre === 'maison') laisse.push(b);
  return { emporte, laisse };
}
