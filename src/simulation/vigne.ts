import { JOURS_ANNEE, JOURS_SAISON } from '../carte/contrat';
import type { IdCulture, Parcelle } from './contrat';
import { TOUTES_CULTURES, VIGNE } from './donnees/cultures';

/**
 * La vigne : une parcelle comme les autres, tracée au même pinceau, mais qui reste en place. Après la vendange, ou quand le gel prend le raisin
 * oublié, elle s'endort (`endormir`) au lieu de redevenir friche. Elle ne donne rien avant son premier hiver. Aucune de ces fonctions ne change le monde.
 */

export const estVivace = (c: IdCulture): boolean => TOUTES_CULTURES[c].vivace === true;
const HIVER = JOURS_SAISON.hiver;
/** La campagne de ce jour : elle commence avec l'hiver, par la taille, et finit avec l'automne suivant. */
export const campagne = (jour: number): number => Math.floor((jour + HIVER) / JOURS_ANNEE);
/** Est-ce le moment de tailler ? Tout l'hiver, et les premiers jours du printemps. */
export const tempsDeTailler = (jour: number): boolean => (jour + HIVER) % JOURS_ANNEE < HIVER + VIGNE.tailleAuPrintemps;
export const aTailler = (p: Pick<Parcelle, 'culture' | 'phase' | 'jeune' | 'taillee'>, jour: number): boolean =>
  estVivace(p.culture) && p.phase === 'pousse' && !p.jeune && tempsDeTailler(jour) && (p.taillee ?? -1) < campagne(jour);
/** Plus rien n'y viendra avant la campagne suivante : elle est toute jeune, ou déjà vendangée. */
export const auRepos = (p: Pick<Parcelle, 'culture' | 'jeune' | 'finie'>, jour: number): boolean => estVivace(p.culture) && (!!p.jeune || (p.finie ?? -1) >= campagne(jour));
/** Jours avant la campagne suivante. */
export const joursAvantCampagne = (jour: number): number => (campagne(jour) + 1) * JOURS_ANNEE - HIVER - jour;
/** Elle a donné son raisin, ou le gel l'a pris : les ceps attendent le printemps. */
export function endormir(p: Parcelle, pas: number, jour: number): Parcelle {
  const { jeune: _jeune, pille: _pille, soif: _soif, arrose: _arrose, araire: _araire, fume: _fume, origine: _origine, risque: _risque, ...reste } = p;
  return { ...reste, phase: 'pousse', depuis: pas, croissance: 0, herbes: 0, soin: 1, fait: 0, finie: tempsDeTailler(jour) ? campagne(jour) - 1 : campagne(jour) };
}
/** Le temps de tailler est passé : ce qu'il en coûte de ne pas l'avoir fait. L'objet reçu s'il n'y a rien à changer. */
export function apresLaTaille(p: Parcelle, jour: number): Parcelle {
  const k = campagne(jour);
  if (tempsDeTailler(jour) || p.jeune || (p.taillee ?? -1) >= k) return p;
  // Retenue comme taillée : on ne le compte qu'une fois. Le travail à moitié fait ne vaut rien.
  return { ...p, taillee: k, fait: 0, soin: p.soin * VIGNE.sansTaille };
}
