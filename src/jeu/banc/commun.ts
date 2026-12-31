import type { EtatJeu } from '../contrat';
import * as S from '../../simulation';

/** Tout le terrain est commun, comme dans une ancienne partie que l'on ouvre : l'essai qui agrandit son terrain ne porte pas sur les zones. Sans zones, l'état lui-même. */
export function toutCommun(e: EtatJeu): EtatJeu {
  if (!e.simulation?.terres) return e;
  const { terres: _terres, ...sim } = e.simulation;
  const { pas } = sim;
  const r = S.activerTerres({ ...e, simulation: { ...sim, pas: Math.max(1, pas) } });
  return r.ok ? { ...r.etat, simulation: { ...r.etat.simulation!, pas } } : e;
}
