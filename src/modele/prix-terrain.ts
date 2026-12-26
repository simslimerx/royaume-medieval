import type { Carte, Sol } from '../carte/contrat';
import type { EtatJeu } from '../jeu/contrat';
import { SOLS } from '../carte/contrat';
import { contientCase, type Case } from './masque';
import { carteDe, constructible, estEau } from './monde';

/**
 * PROVISOIRE (étape 2) : le prix du terrain s'affiche, mais rien n'est payé. L'économie (étape 3) reprendra ces fonctions
 * avec de vraies valeurs ; elles ne servent à aucune règle.
 */
const PRIX_SOL: Record<Sol, number> = { plaine: 2, foret: 1.3, coteau: 1.7, humide: 1.7, rive: 2.7, montagne: 0, eau: 0 };
/** Au bord de l'eau, une case vaut moitié plus ; l'effet s'efface à cette distance (m). */
const PORTEE_EAU = 12;
/** Près du terrain de départ, une case vaut le double ; l'effet s'efface à cette distance (m). */
const PORTEE_DEPART = 200;

function distanceEau(c: Carte, x: number, y: number): number {
  for (const d of [1, 2, 4, 6, 9, 12]) {
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      const [u, v] = [x + Math.round(Math.cos(a) * d), y + Math.round(Math.sin(a) * d)];
      if (u >= 0 && v >= 0 && u < c.cote && v < c.cote && estEau(c, u, v)) return d;
    }
  }
  return Infinity;
}

/** Prix d'une case, en pièces, NON arrondi (les écarts entre sols sont de quelques dixièmes) ; 0 pour ce qui ne s'achète pas (eau, montagne, Atelier). */
export function prixCase(etat: EtatJeu, x: number, y: number): number {
  const c = carteDe(etat);
  if (!c || !constructible(c, x, y)) return 0;
  const base = PRIX_SOL[SOLS[c.sols[y * c.cote + x]!]!];
  const eau = 1 + 0.5 * Math.max(0, 1 - (distanceEau(c, x, y) - 1) / PORTEE_EAU);
  const proche = 1 + Math.max(0, 1 - Math.hypot(x - c.depart.x - 20, y - c.depart.y - 20) / PORTEE_DEPART);
  return base * eau * proche;
}

/** Prix total de cases, arrondi à la pièce, sans compter celles qu'on possède déjà. */
export function prixZone(etat: EtatJeu, cases: Iterable<Case>): number {
  if (!etat.carte) return 0;
  let s = 0;
  for (const { x, y } of cases) if (!contientCase(etat.carte.possede, x, y)) s += prixCase(etat, x, y);
  return s > 0 ? Math.max(1, Math.round(s)) : 0;
}
