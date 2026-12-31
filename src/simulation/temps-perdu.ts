import type { Personne } from './contrat';
import type { Monde } from './monde';
import { remplacer } from './monde';

/**
 * LA PART DE SON TEMPS OÙ IL NE FAIT RIEN (demande du créateur), pour chacun de ses gens. On regarde une fois par heure ce qu'il fait : dormir ne
 * compte pas ; manger, boire, se chauffer et souffler ne sont pas ne rien faire. Le passé s'efface peu à peu : ce sont les derniers jours qui comptent.
 */
const RIEN: ReadonlySet<Personne['activite']['genre']> = new Set(['oisif', 'vaquer']);
/** RÉGLAGE. Ce qu'il reste d'une heure à la suivante : à peu près cinq jours en mémoire. Et heures d'éveil avant d'en parler. */
const [GARDE, ASSEZ] = [0.9875, 10] as const;

export function noterTempsPerdu(m: Monde): void {
  for (const p of [...m.sim.personnes]) {
    if (p.statut !== 'solde' || p.activite.genre === 'dormir') continue;
    const { heures, rien } = p.eveil ?? { heures: 0, rien: 0 };
    remplacer(m.sim.personnes, { ...p, eveil: { heures: heures * GARDE + 1, rien: rien * GARDE + (RIEN.has(p.activite.genre) ? 1 : 0) } });
  }
}
/** De 0 à 100 ; null : il est là depuis trop peu de temps pour le dire. */
export const partSansRienFaire = (p: Pick<Personne, 'eveil'>): number | null => (p.eveil && p.eveil.heures >= ASSEZ ? Math.round((100 * p.eveil.rien) / p.eveil.heures) : null);
