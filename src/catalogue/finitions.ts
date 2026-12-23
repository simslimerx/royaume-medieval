import { FINITIONS, type IdFinition } from '../donnees/finitions';
import { MEUBLES } from '../donnees/meubles';
import { RECETTES_FINITIONS } from '../donnees/recettes';
import { coutRecette, recetteMeuble } from '../economie';
import type { Addition } from './couts';
import { filtreTexte } from './index';

/** Les finitions de meuble, pour l'onglet « Finitions » du catalogue. */
export interface EntreeFinition {
  id: IdFinition;
  ancre: string;
  nom: string;
  niveau: number;
}

/** Du bois brut aux pierres serties. */
export const listerFinitions = (): EntreeFinition[] =>
  Object.values(FINITIONS).map(({ id, nom, niveau }) => ({ id, ancre: `finition-${id}`, nom, niveau })).sort((a, b) => a.niveau - b.niveau);

/** Meuble de taille moyenne qui sert d'exemple, dessiné avec une chaise dans chaque finition. */
export const TEMOIN = 'buffet';
export const CHAISE_TEMOIN = 'chaise_haut_dossier';

/** Ce que coûte une finition sur le meuble témoin, qui porte déjà la précédente. Le bois brut est le point de départ : pas de prix. */
export function coutFinition(id: IdFinition): Addition | undefined {
  if (id === 'brut') return undefined;
  const r = RECETTES_FINITIONS[id];
  const cout = coutRecette(r, recetteMeuble(TEMOIN).ouvrage!);
  return { recette: { materiaux: cout.materiaux, jours: cout.jours, metier: r.metier }, cout };
}

/** Niveaux des meubles dont le dessin change avec la finition. */
export function niveauxVisibles(): [number, number] {
  const n = Object.values(MEUBLES).filter((m) => m.finition).map((m) => m.niveau);
  return [Math.min(...n), Math.max(...n)];
}

export function chercherFinitions(texte: string): EntreeFinition[] {
  const correspond = filtreTexte(texte);
  return listerFinitions().filter((f) => correspond(f.nom));
}
