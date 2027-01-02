import { ficheExterieur } from '../donnees/exterieur';
import type { EtatJeu, TracePose } from '../jeu/contrat';
import { distance } from './geometrie';
import { pointChezSoi } from './monde';
import type { Faute } from './resultat';

/** Longueur maximale d'un pont (m). Au-delà, il faut chercher un endroit plus étroit. */
export const PONT_MAX = 30;
/** Un tracé peut dépasser d'autant de son terrain (m) : le tremblement du doigt le long de la limite. */
export const JEU = 0.35;
const PAS = 0.25;
export const PLUS_DE_ROUTES = 'Un chemin se peint maintenant avec l’outil Sol.';

/** Une route d'autrefois ? On n'en trace plus : à la lecture d'une vieille partie, elle devient un sol (`conversion-routes.ts`). */
export const estRoute = (type: string): boolean => ficheExterieur(type)?.categorie === 'route';

/** Ce qui fait sortir un tracé de chez soi, ou null. En Atelier : pas de limite. */
export function sortie(etat: EtatJeu, t: Pick<TracePose, 'trace' | 'ferme'>): Faute | null {
  if (!etat.carte) return null;
  const pts = t.ferme && t.trace.length > 2 ? [...t.trace, t.trace[0]!] : t.trace;
  for (const [i, p] of pts.entries()) {
    const o = pts[i - 1] ?? p;
    const n = Math.max(1, Math.ceil(distance(o, p) / PAS));
    for (let k = 1; k <= n; k++) {
      const q = { x: o.x + ((p.x - o.x) * k) / n, y: o.y + ((p.y - o.y) * k) / n };
      if (!pointChezSoi(etat, q, JEU)) return { raison: 'Ce tracé sort de ton terrain.', zone: [q] };
    }
  }
  return null;
}
