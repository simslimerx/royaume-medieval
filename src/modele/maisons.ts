import { TOITS } from '../donnees/materiaux';
import type { EtatJeu } from '../jeu/contrat';
import { maisonDe, oublierBattants, remplacerMaison } from './etat';
import { direDecroches } from './raccrocher';
import { INTROUVABLE, type ResultatDetaille, echec } from './resultat';

/** Commandes sur une maison entière. La bouger, la tourner, la copier : `retouches.ts`. */

/** Change le toit d'une maison (id de `donnees/materiaux.ts`). */
export function changerToit(etat: EtatJeu, maisonId: string, toit: string): ResultatDetaille {
  const libre = etat.enceintes?.find((m) => m.id === maisonId);
  // Une maison rouverte retient le toit qu'elle aura.
  if (libre && Object.hasOwn(TOITS, toit)) return { ok: true, etat: libre.toit === toit ? etat : { ...etat, enceintes: etat.enceintes!.map((m) => (m === libre ? { ...m, toit } : m)) } };
  const maison = maisonDe(etat, maisonId);
  if (!maison && !libre) return echec(INTROUVABLE.maison);
  if (!maison || !Object.hasOwn(TOITS, toit)) return echec('Ce toit n’existe pas.');
  return { ok: true, etat: maison.toit === toit ? etat : { ...etat, maisons: remplacerMaison(etat, { ...maison, toit }) }, cible: { genre: 'maison', maisonId } };
}

const partie = (avant: EtatJeu, sans: EtatJeu): ResultatDetaille => {
  const etat = oublierBattants(sans);
  const avis = direDecroches(avant, etat);
  return { ok: true, etat, ...(avis && { avis }) };
};
/** Supprime une maison et tout ce qu'elle contient, ou une enceinte. */
export function supprimerMaison(etat: EtatJeu, maisonId: string): ResultatDetaille {
  if (etat.enceintes?.some((m) => m.id === maisonId)) {
    const { enceintes, ...reste } = etat;
    const autres = enceintes!.filter((m) => m.id !== maisonId);
    return partie(etat, { ...reste, ...(autres.length && { enceintes: autres }) });
  }
  if (!maisonDe(etat, maisonId)) return echec(INTROUVABLE.maison);
  const meubles = etat.meubles.some((m) => m.maisonId === maisonId) ? etat.meubles.filter((m) => m.maisonId !== maisonId) : etat.meubles;
  return partie(etat, { ...etat, maisons: etat.maisons.filter((m) => m.id !== maisonId), meubles });
}
