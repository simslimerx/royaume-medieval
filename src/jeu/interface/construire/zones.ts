import { lesZones } from '../lectures';
import type { Session } from '../session';
import { COMMUN, PERSO } from './sections';

/** Peindre une zone depuis Construire, puis y revenir. Dans une partie sans zones peintes, la zone commune se trace en rectangle, comme avant. `id` : celle que l'on repeint. */
export function tracerZone(s: Session, sorte: 'commune' | 'personnelle' = 'commune', id?: string): void {
  if (!lesZones(s.partie.etat)) return s.familles.tracerCommun(true);
  const c = sorte === 'commune' ? COMMUN : PERSO;
  s.dictee.peindreTerres(sorte, id, (faite) => {
    if (faite) s.construire.noter(c);
    s.ouvrirCase(c);
  });
}
