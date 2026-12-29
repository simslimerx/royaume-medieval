import { MEUBLES } from '../../../donnees/meubles';
import { contourCible, quoiSous } from '../../../modele';
import { distancePolygone } from '../../../modele/geometrie';
import type { Vec } from '../../../rendu/contrat';
import type { Cible, EtatJeu } from '../../contrat';
import { pourDessin } from '../lectures';

/** Ce que l'interface sait des meubles posés les uns sur les autres. */

/** Posé à plat sur le sol (tapis, peau de bête) : les autres meubles vont dessus. Lu dans sa fiche : sa hauteur. */
export const aPlat = (type: string): boolean => (MEUBLES[type]?.hauteur ?? 1) < 0.05;

/** Meuble sous le doigt. Une table passe avant la peau de bête qui dépasse dessous, même si elle est plus grande. */
export function meubleSous(recu: EtatJeu, p: Vec, options: Parameters<typeof quoiSous>[2]): Extract<Cible, { genre: 'meuble' }> | null {
  // Là où on le voit : le trophée d'un mur que l'on tire tient encore à l'ancien.
  const { meubles } = pourDessin(recu);
  const etat = meubles === recu.meubles ? recu : { ...recu, meubles };
  const type = (c: Cible): string => (c.genre === 'meuble' && etat.meubles.find((m) => m.id === c.meubleId)?.type) || '';
  const liste = quoiSous(etat, p, { ...options, genres: ['meuble'] });
  const premier = liste[0];
  if (premier?.genre !== 'meuble') return null;
  const { preferer } = options;
  if (!aPlat(type(premier)) || (preferer?.genre === 'meuble' && preferer.meubleId === premier.meubleId)) return premier;
  const dessus = liste.find((c) => !aPlat(type(c)) && distancePolygone(contourCible(etat, c)?.points ?? [], p) === 0);
  return dessus?.genre === 'meuble' ? dessus : premier;
}
