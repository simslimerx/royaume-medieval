import type { EtatJeu } from '../jeu/contrat';
import type { Alerte } from './alertes';
import type { But } from './chemin';
import type { Activite, Besoins, Personne } from './contrat';
import type { Monde } from './monde';
import type { ResultatTache } from './taches';
import type { Travail } from './travaux';

/**
 * La soif, la cruche et l'outre. PRISES VIDES, posées par le socle du chapitre 4 : à remplir ici. Le reste du jeu ne les appelle que si
 * `simulation.soif` est là. État et relecture : `soif-etat.ts` ; la jauge : `Besoins.soif` ; sa gêne et son signe : `GENE`, `SIGNES`
 * (`donnees/besoins.ts`). Travaux : clés « d:soif/… » ; `id` est ce qui suit la barre. Ce que l'écran voit : `facades/soif.ts`.
 */

/** RÉGLAGE. L'état lui-même si c'est déjà fait. Va aux pays déjà créés, avec un répit. */
export const activerSoif = (etat: EtatJeu): ResultatTache => ({ ok: true, etat });
/** Le monde a changé (`accorder`, `temps.ts`) : une cruche enlevée, quelqu'un parti. */
export function accorderSoif(_m: Monde): void {}
/** À chaque minute, pour chacun (`subir`, `gens.ts`) : sa soif, 0..1. */
export const monterLaSoif = (_m: Monde, p: Personne): number => p.besoins.soif ?? 0;
/** Santé perdue par jour à cause de la soif (`subir`), 0..1. */
export const santeDeLaSoif = (_m: Monde, _b: Besoins): number => 0;
/** Part de ses moyens que lui laisse la soif (`vigueur`), 0..1. */
export const geneDeSoif = (_p: Personne): number => 1;
/** Un besoin qui passe avant l'ouvrage (`decider`), après la faim : l'activité `boire`, avec son `lieu` ; null : il n'a pas à y aller. */
export const allerBoire = (_m: Monde, _p: Personne): Activite | null => null;
/** Une minute de l'activité `boire` : y aller, puis boire. */
export const boireLEau = (_m: Monde, p: Personne, _rejoindre: (m: Monde, p: Personne, but: But) => { ou: 'la' | 'route' | 'impossible'; p: Personne }): Personne => ({ ...p, activite: { genre: 'oisif', etape: 'faire' }, chemin: [] });

/** Remplir une cruche, faire une outre… dans leur état du moment ; null : plus rien à y faire. */
export const travailSoif = (_m: Monde, _id: string): Travail | null => null;
/** Tous ceux du moment, y compris ceux qui sont bloqués. */
export const travauxSoif = (_m: Monde): Travail[] => [];
/** Ajoute des heures d'ouvrage. Vrai : fini, ou plus moyen d'avancer. */
export const ouvrerSoif = (_m: Monde, _t: Travail, _heures: number, _soin: number): boolean => true;
/** Pourquoi il n'avance pas, en une phrase ; null : il peut se faire. `sauf` : la personne qui demande. */
export const blocageSoif = (_m: Monde, _t: Travail, _sauf?: string): string | null => null;
export const alertesSoif = (_m: Monde): Alerte[] => [];

/** L'eau à boire, pour l'écran. À compléter. */
export interface VueSoif {
  cruches: Readonly<Record<string, number>>;
  outres: Readonly<Record<string, number>>;
}
/** Lue par `lireSoif` (`lectures.ts`). */
export const vueSoif = (m: Monde): VueSoif | null => (m.sim.soif ? { cruches: m.sim.soif.cruches, outres: m.sim.soif.outres } : null);
