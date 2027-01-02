import { ficheMobilier } from '../../../donnees/mobilier';
import { estMeubleMural } from '../../../modele';
import type { Cible, EtatJeu } from '../../contrat';
import type { EnSerie } from './types';

/** Ce qui s'accroche à un mur (trophée, torche sur support, enseigne, lanterne murale) : le mur décide de son sens, on ne le tourne pas. */
export function estMural(m: Pick<EnSerie, 'genre' | 'type' | 'modele'>): boolean {
  if (m.genre === 'meuble') return estMeubleMural(m);
  const f = ficheMobilier(m.type);
  return f?.mode === 'pose' && !!f.contreMur;
}

/** La même question pour une chose déjà posée. */
export function estAccroche(etat: EtatJeu, c: Cible): boolean {
  if (c.genre === 'meuble') return etat.meubles.some((m) => m.id === c.meubleId && estMeubleMural(m));
  return c.genre === 'exterieur' && etat.exterieurs.some((e) => e.id === c.exterieurId && estMural({ genre: 'exterieur', type: e.type, modele: e.modele }));
}
