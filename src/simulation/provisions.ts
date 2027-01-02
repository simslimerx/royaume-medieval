import { bouchesDesPetits } from './ages';
import { JOURS_ANNEE, JOURS_SAISON } from '../carte/contrat';
import { MEUBLES } from '../donnees/meubles';
import type { EtatJeu } from '../jeu/contrat';
import { climatBranche } from '../modele/monde';
import { attenteSemis, peutSemer, perduAuGel, recolteDe } from './champs';
import { disponible } from './chantiers';
import type { IdCulture, Parcelle } from './contrat';
import { rationsPretes } from './cuisine';
import { cultureVivriere } from './cultures';
import { TOUTES_CULTURES } from './donnees/cultures';
import { CHAMP } from './donnees/travaux';
import { conteneursDe, rationsDe } from './stocks';
import { type Monde, memoire, memoireDe } from './monde';

/** De quoi manger jusqu'aux prochaines récoltes : ce qu'on a, ce qui pousse, ce qu'il faut encore semer. */

export const DEBUT_HIVER = JOURS_ANNEE - JOURS_SAISON.hiver;
/** Jours d'hiver, puis de printemps avant les premières récoltes. */
export const SOUDURE = JOURS_SAISON.hiver + 14;

export interface Provisions {
  /** Jours de nourriture en réserve, puis dans les champs semés ou mûrs, pour toutes les bouches. */
  jours: number;
  enTerre: number;
  /** Jours à tenir jusqu'aux premières récoltes du printemps prochain, et ce qui manque encore. */
  voulu: number;
  manque: number;
  /** Mètres carrés de légumes à semer en plus pour y arriver ; 0 : assez, ou trop tard. */
  aSemer: number;
  /** Semer des légumes donne-t-il encore quelque chose cette année ? Et jours qu'il reste pour s'y mettre. */
  semable: boolean;
  delai: number;
}
export const joursJusquauxRecoltes = (jour: number): number => {
  const j = jour % JOURS_ANNEE;
  return j >= DEBUT_HIVER ? SOUDURE - (j - DEBUT_HIVER) : Math.ceil(DEBUT_HIVER - j) + SOUDURE;
};
/** Rations d'un mètre carré de cette culture, moins ce qui se perd. */
const parMetre = (feu: boolean, culture: IdCulture): number => rationsDe({ legumes: TOUTES_CULTURES[culture].recolte.legumes! }, feu) * CHAMP.garde;
const feuBati = memoire<boolean>();
const recoltesVues = memoireDe<Parcelle, number>();
const delaiVu = memoire<number>();
export function provisions(m: Pick<Monde, 'etat' | 'sim' | 'jour'>): Provisions {
  const n = Math.max(1, m.sim.personnes.filter((p) => p.statut !== 'libre').length + bouchesDesPetits(m.sim));
  const etat = { ...m.etat, simulation: m.sim } as EtatJeu;
  // Un foyer commandé cuira ce blé d'ici là.
  const conteneurs = conteneursDe(m.etat);
  const feu = feuBati([conteneurs], () => [...conteneurs.values()].some((k) => k.genre === 'foyer')) || m.sim.chantiers.some((c) => c.genre === 'meuble' && MEUBLES[c.type ?? '']?.categorie === 'cuisson');
  const jours = (rationsDe(disponible(etat), feu) + rationsPretes(m.sim)) / n;
  const viendra = (p: Parcelle): boolean => p.phase === 'mure' || (p.phase === 'pousse' && !perduAuGel(p, m.jour));
  /** Les rations qu'un champ donnera ; 0 : rien n'en viendra. */
  const donnera = (p: Parcelle): number => recoltesVues(p, [m.jour, feu, climatBranche()], () => (viendra(p) ? rationsDe(Object.fromEntries(recolteDe(p)), feu) : 0));
  const enTerre = (m.sim.parcelles.reduce((s, p) => s + donnera(p), 0) * CHAMP.garde) / n;
  const voulu = joursJusquauxRecoltes(m.jour);
  const manque = Math.max(0, voulu - jours - enTerre);
  const culture = cultureVivriere(m);
  const semable = peutSemer(culture, m.jour);
  // Ne dépend que de la culture, du jour et du climat du pays.
  const delai = delaiVu([culture, m.jour, semable, climatBranche()], () => {
    let d = 0;
    while (semable && d < JOURS_ANNEE && attenteSemis(culture, m.jour + d + 1) === 0) d++;
    return d;
  });
  return { jours, enTerre, voulu, manque, aSemer: semable && manque > 1 ? Math.ceil((manque * n) / parMetre(feu, culture) / 5) * 5 : 0, semable, delai };
}
