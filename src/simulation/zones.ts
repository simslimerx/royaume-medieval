import { contientCase, difference, masqueVide, nombreCases, unir } from '../modele/masque';
import type { Masque } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';

/**
 * À qui sont les choses : le joueur PEINT des zones, et la zone dit qui s'y sert. Des règles pures : rien ne les appelle encore.
 * Une case n'est jamais dans deux zones. Une terre louée ou vendue ne se recouvre pas, ne s'efface pas et ne se repeint pas.
 * Les décisions du créateur : `docs/DECISIONS-EMPLOYES-ZONES.md`. À ne pas confondre avec la zone de TRAVAIL d'un employé, qui dit où il fait une tâche.
 */
export type SorteZone = 'commune' | 'personnelle' | 'louer' | 'vendre';
export interface Zone {
  id: string;
  sorte: SorteZone;
  masque: Masque;
  /** Zone personnelle : la personne à qui elle est. */
  a?: string;
  /** À louer : le loyer d'un an. À vendre : le prix. */
  prix?: number;
  /** La famille qui l'a louée ou achetée. Absente : la terre est encore au joueur. */
  famille?: string;
  /** À louer : la famille y a bâti sa maison elle-même. Elle seule en change les murs. */
  leurMaison?: true;
}
export type Qui =
  | { genre: 'joueur' }
  | { genre: 'employe'; id: string }
  /** `sansRien` : elle n'a plus rien chez elle, et se sert au commun en dernier recours. */
  | { genre: 'famille'; id: string; sansRien: boolean };
/** Traverser dehors est toujours permis, et n'est donc pas ici. `entrer` : dans un bâtiment. `batir` : la terre et les murs, jamais les meubles d'un locataire. */
export interface Droits {
  servir: boolean;
  batir: boolean;
  entrer: boolean;
}
type Resultat = { zones: readonly Zone[] } | { raison: string };

const TOUT: Droits = { servir: true, batir: true, entrer: true };
const RIEN: Droits = { servir: false, batir: false, entrer: false };
const prise = (z: Zone): boolean => z.famille !== undefined;
const DEJA = { louer: 'Cette terre est louée : elle ne change pas tant que la famille y est.', vendre: 'Cette terre est vendue : elle n’est plus à toi.' } as const;
const direPrise = (z: Zone): string => DEJA[z.sorte === 'vendre' ? 'vendre' : 'louer'];

const sans = (m: Masque, retire: Masque): Masque => {
  const lignes = difference(m, retire);
  // `difference` saute les lignes identiques des deux côtés : elles n'ont plus rien.
  return { ...m, lignes: masqueVide(m.largeur, m.hauteur).lignes.map((vide, y) => lignes.get(y) ?? vide) };
};

export const zoneDe = (zones: readonly Zone[], p: Vec): Zone | null => zones.find((z) => contientCase(z.masque, Math.floor(p.x), Math.floor(p.y))) ?? null;

/** Pose cette zone, ou la remplace si elle existe. Ce qu'elle couvre quitte les autres ; sur une terre prise, le pinceau ne marque pas. */
export function peindreZone(zones: readonly Zone[], zone: Omit<Zone, 'masque' | 'famille'>, geste: Masque): Resultat {
  const avant = zones.find((z) => z.id === zone.id);
  if (avant && prise(avant)) return { raison: direPrise(avant) };
  if (!nombreCases(geste)) return { raison: 'Peins au moins une case.' };
  const prises = zones.filter(prise);
  const masque = prises.reduce((m, z) => sans(m, z.masque), geste);
  if (!nombreCases(masque)) return { raison: direPrise(prises.find((z) => nombreCases(sans(geste, z.masque)) < nombreCases(geste))!) };
  const autres = zones.filter((z) => z.id !== zone.id).map((z) => (prise(z) ? z : { ...z, masque: sans(z.masque, masque) })).filter((z) => nombreCases(z.masque));
  return { zones: [...autres, { ...zone, masque }] };
}
/** Effacée, sa terre revient au joueur seul. */
export function effacerZone(zones: readonly Zone[], id: string): Resultat {
  const z = zones.find((q) => q.id === id);
  if (!z) return { raison: 'Cette zone n’existe plus.' };
  return prise(z) ? { raison: direPrise(z) } : { zones: zones.filter((q) => q !== z) };
}
/** Une famille loue ou achète cette terre. */
export const prendreZone = (zones: readonly Zone[], id: string, famille: string, leurMaison = false): readonly Zone[] =>
  zones.map((z) => (z.id === id && (z.sorte === 'louer' || z.sorte === 'vendre') ? { ...z, famille, ...(leurMaison && z.sorte === 'louer' && { leurMaison: true as const }) } : z));
/** La famille s'en va, ou le joueur a racheté : la terre est de nouveau à lui, et reste à louer ou à vendre. */
export const rendreZone = (zones: readonly Zone[], id: string): readonly Zone[] =>
  zones.map((z) => { if (z.id !== id) return z; const { famille: _partie, leurMaison: _maison, ...reste } = z; return reste; });

/** Une nouvelle partie : tout le terrain de départ est commun. Le terrain acheté ensuite ne l'est pas. */
export const zonesDeDepart = (id: string, terrain: Masque): readonly Zone[] => [{ id, sorte: 'commune', masque: terrain }];
/** Sa première maison sort du commun et devient à lui. */
export function laisserLaMaison(zones: readonly Zone[], id: string, maison: Masque, joueur: string): readonly Zone[] {
  const deja = zones.find((z) => z.id === id);
  const r = peindreZone(zones, { id, sorte: 'personnelle', a: joueur }, deja ? unir(deja.masque, maison) : maison);
  return 'raison' in r ? zones : r.zones;
}

/** Ce que cette personne peut faire à cet endroit. Une tâche confiée donne en plus accès au lieu de sa zone de travail : ce n'est pas ici. */
export function droits(zones: readonly Zone[], qui: Qui, p: Vec): Droits {
  const z = zoneDe(zones, p);
  if (z && prise(z)) {
    if (qui.genre === 'famille' && qui.id === z.famille) return { servir: true, batir: z.sorte === 'vendre' || !!z.leurMaison, entrer: true };
    return qui.genre === 'joueur' && z.sorte === 'louer' ? { servir: false, batir: !z.leurMaison, entrer: true } : RIEN;
  }
  if (qui.genre === 'joueur') return TOUT;
  if (z?.sorte === 'commune') return { servir: qui.genre === 'employe' || qui.sansRien, batir: false, entrer: true };
  if (z?.sorte === 'personnelle') return qui.genre === 'employe' && qui.id === z.a ? { servir: true, batir: false, entrer: true } : RIEN;
  return RIEN;
}
