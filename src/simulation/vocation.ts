import type { Vec } from '../rendu/contrat';
import { solEn } from '../carte/lecture';
import { graineTexte, hacher } from '../rendu/alea';
import type { Activite, Personne } from './contrat';
import { ACCUEIL } from './donnees/embauche';
import { HALTE_VOCATION, RAYON_VOCATION, VOCATIONS, VOCATION_ORDINAIRE } from './donnees/vocations';
import { coutCase, grilleDe } from './grille';
import { COTE_DEPART } from '../carte/contrat';
import { type Monde, froideur } from './monde';
import { petitAide } from './ages';

/**
 * Ce qu'une personne fait d'elle-même : la routine de son métier, à ses heures. Le dernier recours de la hiérarchie.
 * Elle rend une INTENTION (une occupation) ; les étapes suivantes y ajouteront l'ouvrage produit, l'atelier et le marché.
 */
export function intention(m: Monde, p: Personne): Activite | null {
  if (p.statut === 'joueur') return null; // il attend qu'on lui dise quoi faire
  if (p.vie && petitAide(m, p)) {
    const jeu = m.heure >= 7 && m.heure < 20 ? lieuDeVocation(m, p, 'maison') : null;
    return jeu && { genre: 'vaquer', etape: 'aller', lieu: { ...jeu, portee: 1.5 }, reste: HALTE_VOCATION / 2 };
  }
  // Il cherche du travail : il reste là, à attendre qu'on lui parle.
  const f = p.venue ? { ...VOCATION_ORDINAIRE, heures: [[6, 20]] as const } : (VOCATIONS[p.vocation] ?? VOCATION_ORDINAIRE);
  if (!f.heures.some(([a, b]) => m.heure >= a && m.heure < b)) return null;
  const lieu = lieuDeVocation(m, p, f.lieu);
  return lieu && { genre: 'vaquer', etape: 'aller', lieu: { ...lieu, portee: 1.5 }, reste: HALTE_VOCATION };
}

/** Un endroit du métier, pas toujours le même : il change à chaque halte, à graine fixe. */
function lieuDeVocation(m: Monde, p: Personne, lieu: (typeof VOCATION_ORDINAIRE)['lieu']): Vec | null {
  const g = grilleDe(m.etat);
  const graine = graineTexte(p.id);
  const tour = Math.floor(m.sim.pas / (HALTE_VOCATION * 60));
  // Ses gens restent autour du domaine, et plus près encore quand il gèle : on ne flâne pas à une heure du feu.
  const { depart } = g.carte;
  // Un enfant ne s'éloigne pas de la maison.
  const chez = p.vie && m.sim.lignee?.maisonId !== undefined ? m.etat.maisons.find((h) => h.id === m.sim.lignee!.maisonId) : undefined;
  const o = p.venue?.attente ?? chez ?? (p.statut === 'solde' ? { x: depart.x + COTE_DEPART / 2, y: depart.y + COTE_DEPART / 2 } : p);
  const rayon = p.venue ? ACCUEIL.rayon : lieu === 'maison' ? 10 : p.statut === 'solde' && froideur(m) > 0.5 ? RAYON_VOCATION / 3 : RAYON_VOCATION;
  let mieux: Vec | null = null;
  let d = Infinity;
  for (let k = 0; k < 24; k++) {
    const angle = 2 * Math.PI * hacher(graine, tour, k, 1);
    const r = rayon * Math.sqrt(hacher(graine, tour, k, 2));
    const [x, y] = [Math.floor(o.x + Math.cos(angle) * r), Math.floor(o.y + Math.sin(angle) * r)];
    if (!coutCase(g, x, y) || (lieu !== 'maison' && !lieu.includes(solEn(g.carte, x, y)))) continue;
    if (r < d) [mieux, d] = [{ x: x + 0.5, y: y + 0.5 }, r];
  }
  return mieux;
}
export const phraseVocation = (p: Personne): string => (VOCATIONS[p.vocation] ?? VOCATION_ORDINAIRE).fait;
