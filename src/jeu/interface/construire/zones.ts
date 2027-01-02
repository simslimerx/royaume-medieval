import { type SorteZone, lesZones } from '../lectures';
import type { Session } from '../session';
import { COMMUN, LOUER, PERSO, VENDRE } from './sections';

/** Peindre une zone depuis Construire, puis y revenir. Dans une partie sans zones peintes, la zone commune se trace en rectangle, comme avant. `id` : celle que l'on repeint. */
export function tracerZone(s: Session, sorte: SorteZone = 'commune', id?: string): void {
  if (!lesZones(s.partie.etat)) return s.familles.tracerCommun(true);
  const c = { commune: COMMUN, personnelle: PERSO, louer: LOUER, vendre: VENDRE }[sorte];
  s.dictee.peindreTerres(sorte, id, (faite) => {
    if (faite) s.construire.noter(c);
    s.ouvrirCase(c);
  });
}
