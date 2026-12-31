import type { IdRessource } from '../../donnees/ressources';
import { DUREE_JOUR_S, type EtatJeu } from '../contrat';
import { avancerPartie, chantiers, devisAuMetre, devisChantier, metresAPlanter } from './lectures';

/**
 * Annuler et Refaire remettent le plan comme il était. Ce qui a été démoli entre-temps serait alors à refaire, et la simulation le commanderait
 * aussitôt. Ici, de quoi le savoir avant. La règle de la démolition reste à elle : on lui donne une copie, où une minute passe, et l'on regarde ce
 * qu'elle ouvre comme chantiers.
 */

type Quantites = Partial<Record<IdRessource, number>>;
/** Tout ce que demandent encore les chantiers : leurs heures, ce qu'il y faut, et ce qu'il reste à y porter. En tout : un mur que l'on coupe change de nom, pas d'ouvrage. */
interface Du { heures: number; voulu: Quantites; reste: Quantites; /** Mètres de vigne qui ne sont pas en terre. */ vigne: number }
const RANG = 'rang_vigne';
/** Une minute de jeu, en secondes à la vitesse 1 : la simulation s'y accorde au plan. */
const UNE_MINUTE = (DUREE_JOUR_S / 1440) * 1.001;
function dus(etat: EtatJeu): Du {
  const e = avancerPartie({ ...etat, horloge: { ...etat.horloge, vitesse: 1 } }, UNE_MINUTE);
  const du: Du = { heures: 0, voulu: {}, reste: {}, vigne: metresAPlanter(e) };
  if (du.vigne > METRE) {
    // Son chantier n'en montre qu'un morceau à la fois : la vigne se compte au mètre, toute entière.
    const d = devisAuMetre(e, { genre: 'trace', type: RANG }, du.vigne);
    if (d) {
      du.heures += d.heures;
      for (const l of d.materiaux) for (const k of ['voulu', 'reste'] as const) du[k][l.ressource] = (du[k][l.ressource] ?? 0) + l.voulu;
    }
  }
  for (const { id, type } of chantiers(e)) {
    if (type === RANG || type === `trace/${RANG}`) continue;
    const d = devisChantier(e, id);
    if (!d) continue;
    du.heures += d.heures;
    for (const l of d.materiaux) for (const k of ['voulu', 'reste'] as const) du[k][l.ressource] = (du[k][l.ressource] ?? 0) + l[k];
  }
  return du;
}
/** Un coup de main donné pendant cette minute ne compte pas. */
const [HEURE, MATIERE, METRE] = [0.5, 0.05, 0.05];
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

/** Rien ne les distingue pour qui bâtit. */
export const memePlan = (a: EtatJeu, b: EtatJeu): boolean => a.terrain === b.terrain && a.carte?.possede === b.carte?.possede && neFaitQuOter(a, b) && neFaitQuOter(b, a);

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
  if (voulu.heures <= la.heures + HEURE && voulu.vigne <= la.vigne + METRE && !Object.keys(enPlus(voulu.voulu, la.voulu)).length) return null;
  // Une étape à peine commencée se reprend de zéro : ce n'est pas une démolition.
  if (!tard && voulu.heures <= dus(cible).heures + cible.simulation.chantiers.reduce((n, c) => n + c.fait, 0) + HEURE) return null;
  return enPlus(voulu.reste, la.reste);
}

/** Ce que `cible` a de plus que `present` n'est-il que des rangs de vigne ? */
export const queDeLaVigne = (present: EtatJeu, cible: EtatJeu): boolean => {
  const sans = (e: EtatJeu): EtatJeu => ({ ...e, traces: e.traces.filter((t) => t.type !== RANG) });
  return neFaitQuOter(sans(present), sans(cible));
};
/** Le même prix, tel qu'il se lit : des quantités entières. */
export const memePrix = (a: Repaye, b: Repaye): boolean => [...new Set([...Object.keys(a), ...Object.keys(b)] as IdRessource[])].every((r) => Math.ceil((a[r] ?? 0) - 1e-6) === Math.ceil((b[r] ?? 0) - 1e-6));

/** La liste voulue si l'on peut n'en prendre que ce qui est déjà là ; ce qui manque reste comme aujourd'hui. */
const garderLa = <T extends { id: string }>(la: readonly T[], voulu: readonly T[]): readonly T[] => {
  const ici = new Map(la.map((x) => [x.id, x]));
  return voulu.flatMap((x) => ici.get(x.id) ?? []);
};
/**
 * De `present` à `voulu`, rien que ce qui s'en va : ce qu'il faudrait bâtir ou rebâtir n'y est pas. Les maisons, les murs libres et les sols se tiennent
 * entre eux (un mur ôté fait d'une maison des murs libres) : ils changent tous ensemble, ou pas du tout.
 */
export function sansAjouts(present: EtatJeu, voulu: EtatJeu): EtatJeu {
  const suite = { ...voulu, meubles: garderLa(present.meubles, voulu.meubles), exterieurs: garderLa(present.exterieurs, voulu.exterieurs), traces: garderLa(present.traces, voulu.traces) } as Record<string, unknown>;
  const murs = ['maisons', 'enceintes', 'dallages', 'ponts'] as const;
  if (!murs.every((k) => { const la = new Set<unknown>(present[k] ?? []); return (voulu[k] ?? []).every((x) => la.has(x)); })) {
    for (const k of murs) if (present[k] === undefined) delete suite[k]; else suite[k] = present[k];
    // Un meuble ne quitte pas une maison qui reste.
    suite['meubles'] = [...garderLa(present.meubles, voulu.meubles), ...present.meubles.filter((m) => m.maisonId && !voulu.maisons.some((h) => h.id === m.maisonId))];
  }
  return suite as unknown as EtatJeu;
}
