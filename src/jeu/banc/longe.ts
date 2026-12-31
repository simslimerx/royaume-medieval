import type { EtatJeu } from '../contrat';
import * as S from '../../simulation';
import { domaine, sansSouci, vider } from './entrepots';
import { type P, avecSim, donner } from './ferme';

/**
 * Le joueur va chercher sa bête, puis fait des allers et retours entre des tas éloignés et la halle : de quoi regarder la corde qu'il tient
 * (`tests/`, `scripts/essai-jeu.mjs`). Le jeu ne s'en sert pas : ce fichier n'est pas dans la page.
 */
export function betesMenees(espece: 'ane' | 'cheval' = 'ane'): { e: EtatJeu; o: P } {
  const d = domaine();
  const p = (x: number, y: number): P => ({ x: d.o.x + x, y: d.o.y + y });
  const base = sansSouci(vider({ ...d.e, horloge: { ...d.e.horloge, heure: 8, vitesse: 1 } }), true);
  const { attelage, personnes } = base.simulation!;
  const e = avecSim(base, {
    attelage: { ...attelage!, betes: attelage!.betes.map((b) => ({ ...b, espece, faim: 0, fatigue: 0 })) },
    personnes: personnes.map((q) => (q.statut === 'joueur' ? { ...q, ...p(20, 14), chemin: [], autonome: true } : q)),
  });
  return { e: donner(donner(donner(e, 'bois', 200, p(34, 26)), 'pierre', 120, p(38, 6)), 'bois', 120, p(6, 30)), o: d.o };
}
/** Le premier instant de la journée où il s'arrête, sa bête à la main, sans rien de haut autour d'eux. */
export function arretes(depart: EtatJeu): EtatJeu {
  for (let e = depart; e.horloge.heure < 18; e = S.avancer(e, 1 / 240)) {
    const g = S.gens(e);
    const b = S.attelage(e, g)!.betes[0]!;
    const j = g.find((q) => q.id === b.meneur);
    if (j && b.allure === 'arret' && Math.hypot(j.x - b.x, j.y - b.y) < 2.2 && !j.perche && !e.exterieurs.some((q) => Math.hypot(q.x - j.x, q.y - j.y) < 5)) return e;
  }
  throw new Error('il ne s’arrête jamais à découvert');
}
