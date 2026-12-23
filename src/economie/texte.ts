import { METIERS } from '../donnees/metiers';
import type { Quantites, Recette, RecetteExterieur } from '../donnees/recettes';
import { RESSOURCES, type IdRessource } from '../donnees/ressources';

/** Mise en mots des quantités et des recettes, pour le tableau des coûts et plus tard le catalogue. */

/** Deux décimales au plus, à la française. */
export const nombre = (x: number, decimales = 2): string => String(Number(x.toFixed(decimales))).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))(?<!,\d*)/g, '\u202f');

/** Une décimale sous 10 pièces, un nombre entier au-delà. */
export const pieces = (x: number): string => nombre(x, x < 10 ? 1 : 0);

/** En français, le pluriel commence à 2. */
const accorder = (n: number, [un, plusieurs]: readonly [string, string]): string => (n >= 2 ? plusieurs : un);

export const quantiteEnClair = (id: IdRessource, q: number): string => `${nombre(q)} ${accorder(q, RESSOURCES[id].compte)}`;

const FRACTIONS: Readonly<Record<string, string>> = { '0.25': '¼ de jour', '0.5': '½ jour', '0.75': '¾ de jour' };
export const joursEnClair = (jours: number): string => FRACTIONS[String(jours)] ?? `${nombre(jours)} ${jours >= 2 ? 'jours' : 'jour'}`;

export const materiauxEnClair = (m: Quantites): string[] => (Object.entries(m) as [IdRessource, number][]).map(([id, q]) => quantiteEnClair(id, q));

/** « de menuisier », « d’éleveur » */
const de = (nom: string): string => (/^[aeiouyéèêœ]/i.test(nom) ? `d’${nom}` : `de ${nom}`);

/** « 4 planches, 2 poignées de clous, 1 jour de menuisier » */
export function recetteEnClair(r: Recette & Pick<RecetteExterieur, 'plant'>): string {
  return [...(r.plant ? [r.plant] : []), ...materiauxEnClair(r.materiaux), `${joursEnClair(r.jours)} ${de(METIERS[r.metier].nom)}`].join(', ');
}
