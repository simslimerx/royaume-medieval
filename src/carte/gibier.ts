import { longueur } from './outils';
import { graineTexte, hacher } from '../rendu/alea';
import type { AnimalSauvage, Carte } from './contrat';
import { distanceDepart, solEn } from './lecture';

/**
 * Le gibier : quelle bête est VRAIMENT ce groupe d'animaux de la carte. Même tour que le lièvre (`estLievre`) : la carte ne connaît que ses huit espèces et n'est pas
 * retirée au sort ; l'identité du groupe, et l'endroit où il vit, disent si ces oiseaux sont des perdrix, cette biche un chevreuil, ce renard un loup. Sans dessin ni
 * simulation : les règles et le moteur posent la même question et ont la même réponse.
 */
export type Gibier = 'lapin' | 'lievre' | 'oiseau' | 'perdrix' | 'canard' | 'faisan' | 'renard' | 'chevreuil' | 'biche' | 'cerf' | 'sanglier' | 'loup' | 'ours';
export const GIBIERS: readonly Gibier[] = ['lapin', 'lievre', 'oiseau', 'perdrix', 'canard', 'faisan', 'renard', 'chevreuil', 'biche', 'cerf', 'sanglier', 'loup', 'ours'];

/** Part des groupes de la carte qui deviennent cette bête-là. */
export const PARTS_GIBIER = { lievre: 0.2, perdrix: 1 / 4, faisan: 1 / 5, chevreuil: 1 / 3, loup: 1 / 6, ours: 1 / 4 } as const;
/** Le loup et l'ours ne vivent jamais à moins de tant de mètres du terrain de départ ni d'une maison ; l'ours, à tant de mètres au plus de la montagne. */
export const LOIN_DES_MAISONS = 150;
const PRES_DE_LA_MONTAGNE = 60;

const tirage = (id: string): number => hacher(graineTexte(id), 77, 19);
const EN_BIAIS = Math.sqrt(0.5);
/** Les huit directions, sans cosinus : le même calcul sur tous les navigateurs. */
const HUIT = [[1, 0], [EN_BIAIS, EN_BIAIS], [0, 1], [-EN_BIAIS, EN_BIAIS], [-1, 0], [-EN_BIAIS, -EN_BIAIS], [0, -1], [EN_BIAIS, -EN_BIAIS]] as const;
const montagneProche = (carte: Carte, x: number, y: number): boolean => {
  for (let r = 15; r <= PRES_DE_LA_MONTAGNE; r += 15) for (const [c, s] of HUIT) if (solEn(carte, x + c * r, y + s * r) === 'montagne') return true;
  return false;
};
const connus = new WeakMap<AnimalSauvage, Gibier | null>();
/** Ce groupe, sans regarder les maisons ; null : ce n'est pas du gibier (un poisson). Retenu : un groupe ne change jamais. */
export function gibierSauvage(carte: Carte, a: AnimalSauvage): Gibier | null {
  let g = connus.get(a);
  if (g === undefined) connus.set(a, (g = lire(carte, a)));
  return g;
}
function lire(carte: Carte, a: AnimalSauvage): Gibier | null {
  const t = tirage(a.id);
  const P = PARTS_GIBIER;
  switch (a.espece) {
    case 'poisson': return null;
    case 'lapin': return t < P.lievre ? 'lievre' : 'lapin';
    case 'oiseau': { const sol = solEn(carte, a.x, a.y); return sol === 'plaine' && t < P.perdrix ? 'perdrix' : sol === 'foret' && t < P.faisan ? 'faisan' : 'oiseau'; }
    case 'biche': return t < P.chevreuil ? 'chevreuil' : 'biche';
    case 'renard': return t < P.loup && distanceDepart(carte, a.x, a.y) >= LOIN_DES_MAISONS ? 'loup' : 'renard';
    case 'sanglier': return t < P.ours && distanceDepart(carte, a.x, a.y) >= LOIN_DES_MAISONS && montagneProche(carte, a.x, a.y) ? 'ours' : 'sanglier';
    default: return a.espece;
  }
}
/** Combien ils sont : un loup ou un ours vit seul, un chevreuil à trois au plus, une compagnie de faisans aussi. */
const AU_PLUS: Readonly<Partial<Record<Gibier, number>>> = { loup: 1, ours: 1, chevreuil: 3, faisan: 3 };
export const nombreDe = (g: Gibier | null, a: Pick<AnimalSauvage, 'nombre'>): number => Math.min(a.nombre, (g && AU_PLUS[g]) ?? a.nombre);
/** Les bêtes dangereuses reculent devant les maisons : tant qu'il y en a une à moins de 150 m, on ne voit là que ce que la carte y mettait. */
export function gibierDe(carte: Carte, a: AnimalSauvage, maisons: readonly { x: number; y: number }[]): Gibier | null {
  const g = gibierSauvage(carte, a);
  if (g !== 'loup' && g !== 'ours') return g;
  return maisons.some((h) => longueur(h.x - a.x, h.y - a.y) < LOIN_DES_MAISONS) ? (g === 'loup' ? 'renard' : 'sanglier') : g;
}
