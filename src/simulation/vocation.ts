import type { Vec } from '../rendu/contrat';
import { solEn } from '../carte/lecture';
import { graineTexte, hacher } from '../rendu/alea';
import type { Activite, Personne } from './contrat';
import { HALTE_VOCATION, RAYON_VOCATION, VOCATIONS, VOCATION_ORDINAIRE } from './donnees/vocations';
import { coutCase, grilleDe } from './grille';
import type { Monde } from './monde';

/**
 * Ce qu'une personne fait d'elle-même : la routine de son métier, à ses heures. Le dernier recours de la hiérarchie.
 * Elle rend une INTENTION (une occupation) ; les étapes suivantes y ajouteront l'ouvrage produit, l'atelier et le marché.
 */
export function intention(m: Monde, p: Personne): Activite | null {
  if (p.statut === 'joueur') return null; // il attend qu'on lui dise quoi faire
  const f = VOCATIONS[p.vocation] ?? VOCATION_ORDINAIRE;
  if (!f.heures.some(([a, b]) => m.heure >= a && m.heure < b)) return null;
  const lieu = lieuDeVocation(m, p, f.lieu);
  return lieu && { genre: 'vaquer', etape: 'aller', lieu: { ...lieu, portee: 1.5 }, reste: HALTE_VOCATION };
}

/** Un endroit du métier, pas toujours le même : il change à chaque halte, à graine fixe. */
function lieuDeVocation(m: Monde, p: Personne, lieu: (typeof VOCATION_ORDINAIRE)['lieu']): Vec | null {
  const g = grilleDe(m.etat);
  const graine = graineTexte(p.id);
  const tour = Math.floor(m.sim.pas / (HALTE_VOCATION * 60));
  const rayon = lieu === 'maison' ? 10 : RAYON_VOCATION;
  let mieux: Vec | null = null;
  let d = Infinity;
  for (let k = 0; k < 24; k++) {
    const angle = 2 * Math.PI * hacher(graine, tour, k, 1);
    const r = rayon * Math.sqrt(hacher(graine, tour, k, 2));
    const [x, y] = [Math.floor(p.x + Math.cos(angle) * r), Math.floor(p.y + Math.sin(angle) * r)];
    if (!coutCase(g, x, y) || (lieu !== 'maison' && !lieu.includes(solEn(g.carte, x, y)))) continue;
    if (r < d) [mieux, d] = [{ x: x + 0.5, y: y + 0.5 }, r];
  }
  return mieux;
}
export const phraseVocation = (p: Personne): string => (VOCATIONS[p.vocation] ?? VOCATION_ORDINAIRE).fait;
