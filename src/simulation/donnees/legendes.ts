import type { Metal } from '../../donnees/legendes';

/** Où dorment le mithril et la runite, et qui sait les travailler. Aucune logique ici. */
export interface VeineLegende {
  /** Mètres de roche entre la veine et le pied de la montagne, au moins et au plus. */
  de: number;
  a: number;
  /** Une veine pour tant de mètres carrés de roche à cette profondeur ; jamais moins d'une si la montagne est assez épaisse, ni plus de `max`. */
  surface: number;
  max: number;
  rayon: readonly [number, number];
  /** Chance qu'une case en donne un bloc. */
  chance: number;
  /** La roche y est tant de fois plus longue à ouvrir. */
  dur: number;
}
export const VEINES_LEGENDE: Readonly<Record<Metal, VeineLegende>> = {
  mithril: { de: 22, a: 36, surface: 6000, max: 6, rayon: [1.6, 2.6], chance: 0.55, dur: 3 },
  runite: { de: 30, a: 38, surface: 12000, max: 3, rayon: [1.4, 2.2], chance: 0.45, dur: 4 },
};
/** Mètres au moins entre deux veines de légende. */
export const ECART_VEINES = 14;
/**
 * Un maître : son habileté dans son métier. Un artisan engagé commence à 1,05 et gagne un millième par heure d'ouvrage : environ vingt-cinq
 * jours. `niveau` : au-dessus des neuf niveaux de richesse, il marque un ouvrage que seul un maître peut faire.
 */
export const MAITRE = { habilete: 1.25, niveau: 10 };
/** Commandes au plus à la fois. */
export const COMMANDES_MAX = 12;
