import type { IdRessource } from '../../donnees/ressources';
import { DUREE_JOUR_S, type EtatJeu } from '../contrat';
import { avancerPartie, chantiers, devisChantier } from './lectures';

/**
 * Annuler et Refaire remettent le plan comme il était. Ce qui a été démoli entre-temps serait alors à refaire, et la simulation le commanderait
 * aussitôt. Ici, de quoi le savoir avant. La règle de la démolition reste à elle : on lui donne une copie, où une minute passe, et l'on regarde ce
 * qu'elle ouvre comme chantiers.
 */

type Quantites = Partial<Record<IdRessource, number>>;
/** Tout ce que demandent encore les chantiers : leurs heures, ce qu'il y faut, et ce qu'il reste à y porter. En tout : un mur que l'on coupe change de nom, pas d'ouvrage. */
interface Du { heures: number; voulu: Quantites; reste: Quantites }
/** Une minute de jeu, en secondes à la vitesse 1 : la simulation s'y accorde au plan. */
const UNE_MINUTE = (DUREE_JOUR_S / 1440) * 1.001;
function dus(etat: EtatJeu): Du {
  const e = avancerPartie({ ...etat, horloge: { ...etat.horloge, vitesse: 1 } }, UNE_MINUTE);
  const du: Du = { heures: 0, voulu: {}, reste: {} };
  for (const { id } of chantiers(e)) {
    const d = devisChantier(e, id);
    if (!d) continue;
    du.heures += d.heures;
    for (const l of d.materiaux) for (const k of ['voulu', 'reste'] as const) du[k][l.ressource] = (du[k][l.ressource] ?? 0) + l[k];
  }
  return du;
}
/** Un coup de main donné pendant cette minute ne compte pas. */
const [HEURE, MATIERE] = [0.5, 0.05];
/** Ce que `a` a de plus que `b`. */
const enPlus = (a: Quantites, b: Quantites): Quantites => Object.fromEntries((Object.entries(a) as [IdRessource, number][]).map(([r, q]) => [r, q - (b[r] ?? 0)] as const).filter(([, q]) => q > MATIERE));

/** Ce que porte le plan, liste par liste. */
const PLAN = ['maisons', 'enceintes', 'meubles', 'exterieurs', 'traces', 'dallages', 'ponts'] as const;
/** Tout ce que veut `cible` est-il déjà là, tel quel ? Défaire une pose ne fait qu'ôter : rien à calculer. */
const neFaitQuOter = (present: EtatJeu, cible: EtatJeu): boolean => PLAN.every((k) => {
  const [la, voulu]: (readonly unknown[])[] = [present[k] ?? [], cible[k] ?? []];
  if (la === voulu) return true;
  const deja = new Set(la);
  return voulu!.every((x) => deja.has(x));
});

/** Ce qu'il faudrait redonner, ressource par ressource. */
export type Repaye = Readonly<Quantites>;
/**
 * `cible` : le plan que rendrait Annuler ou Refaire, tel qu'on l'avait gardé, avec la partie d'alors. `tard` : on ne rend plus rien tel quel.
 * Null : il n'y a rien à refaire, ou seulement ce qui était déjà en travaux et n'a rien perdu.
 */
export function aRepayer(present: EtatJeu, cible: EtatJeu, tard: boolean): Repaye | null {
  if (!present.simulation || !cible.simulation || neFaitQuOter(present, cible)) return null;
  const voulu = dus({ ...cible, simulation: present.simulation, horloge: present.horloge });
  if (!voulu.heures) return null;
  const la = dus(present);
  if (voulu.heures <= la.heures + HEURE && !Object.keys(enPlus(voulu.voulu, la.voulu)).length) return null;
  // Une étape à peine commencée se reprend de zéro : ce n'est pas une démolition.
  if (!tard && voulu.heures <= dus(cible).heures + cible.simulation.chantiers.reduce((n, c) => n + c.fait, 0) + HEURE) return null;
  return enPlus(voulu.reste, la.reste);
}
