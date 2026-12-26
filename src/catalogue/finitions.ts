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

/** Meuble dont le prix sert d'exemple : de taille moyenne parmi tout ce qui s'améliore. */
export const TEMOIN_PRIX = 'table_ronde';
/** Meuble qui montre le mieux chaque finition, dessiné avec une chaise. */
export const TEMOIN = 'buffet';
export const CHAISE_TEMOIN = 'chaise_haut_dossier';

/** Ce que coûte une finition sur le meuble d'exemple, qui porte déjà la précédente. Le bois brut est le point de départ : pas de prix. */
export function coutFinition(id: IdFinition): Addition | undefined {
  if (id === 'brut') return undefined;
  const r = RECETTES_FINITIONS[id];
  const cout = coutRecette(r, recetteMeuble(TEMOIN_PRIX).ouvrage!);
  return { recette: { materiaux: cout.materiaux, jours: cout.jours, metier: r.metier }, cout };
}

/** Niveaux où le dessin de tous les meubles change avec la finition ; au-dessous, seuls certains le font. */
export function niveauxVisibles(): [number, number] {
  const tous = Object.values(MEUBLES).filter((m) => m.finitionVisible !== false);
  return [Math.max(...tous.filter((m) => !m.finition).map((m) => m.niveau)) + 1, Math.max(...tous.map((m) => m.niveau))];
}

/** Meuble de métal qui montre les garnitures : tel qu'acheté, puis enrichi jusqu'au niveau royal. */
export const TEMOIN_GARNITURE = 'baignoire_cuivre';
/** Les finitions qui lui ajoutent des accessoires. */
export const cransGarniture = (): EntreeFinition[] => listerFinitions().filter((f) => f.niveau > MEUBLES[TEMOIN_GARNITURE]!.niveau);

export function chercherFinitions(texte: string): EntreeFinition[] {
  const correspond = filtreTexte(texte);
  return listerFinitions().filter((f) => correspond(f.nom));
}
