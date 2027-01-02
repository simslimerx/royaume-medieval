import type { Lumiere } from '../../rendu/contrat';
import { type OptionsEnv, envPourHeure } from '../../rendu/env';
import type { Env } from '../../rendu/contrat';
import { PALETTE } from '../../rendu/palette';
import { VOILE_NUIT } from '../../rendu/pipeline';
import { DANS_LE_NOIR, lumierePortee, porteeDeLumiere } from '../../simulation';
import type { Affichage, EtatJeu, MeublePose } from '../contrat';
import type { LumierePosee } from './lumieres-gl';

/** Le noir des sous-sols, et les flammes qui dansent. Seulement avec la mise à jour des maisons (`Simulation.demeures`). */

/** 0 : au jour. 1 : un sous-sol, on devine à peine. 2 : le deuxième, noir noir. */
export type Noir = 0 | 1 | 2;
/** Le niveau montré, quand c'est celui d'une maison ; la mine a sa propre lumière. */
export const noirDe = (e: Affichage['etage']): Noir => (!e || e.lieu === 'montagne' || !(e.n < 0) ? 0 : e.n <= -2 ? 2 : 1);

/** Ce qui reste d'une couleur sans aucune lumière ; le voile par-dessus ; et le vide autour. */
const TONS = { 1: { ambiance: '#120e16', voile: '#040206', fond: '#07040b' }, 2: { ambiance: '#000000', voile: '#000000', fond: '#000000' } } as const;
export const voileDe = (n: Noir): string => (n ? TONS[n].voile : VOILE_NUIT);
export const fondDe = (n: 1 | 2): string => TONS[n].fond;
/** Sous terre, ni heure ni saison : toujours la nuit, sans lune ni ombre portée. */
export const envDuNoir = (n: 1 | 2, options?: OptionsEnv): Env => ({ ...envPourHeure(0, options), nuit: 1, ambiance: TONS[n].ambiance, ombre: { dx: 0, dy: 0, force: 0 } });

/** Le feu est nu : sa lumière danse beaucoup. Derrière une vitre, ou une petite mèche : un peu. */
const NUES: ReadonlySet<string> = new Set(['torche', 'torchere', 'torche_jardin', 'brasero', 'foyer', 'atre_pierre', 'feu_camp', 'four_pain', 'four_double', 'cheminee_tournebroche', 'grande_cheminee', 'cheminee_calcaire']);
export const VIF = { nue: 1, vitre: 0.35 } as const;
/** De combien la lumière de cette chose danse, 0..1 ; une lumière qui ne scintille pas n'est pas une flamme. */
export const vifDe = (type: string | undefined, l: Pick<Lumiere, 'scintille' | 'remplit'>): number => (!l.scintille || l.remplit ? 0 : type !== undefined && NUES.has(type) ? VIF.nue : VIF.vitre);

/** Une belle lanterne éclaire plus loin qu'une simple, posée aussi. */
export const grandeurDe = (m: Pick<MeublePose, 'type' | 'richesse'> | undefined): number => (m?.type === 'lanterne' && m.richesse ? porteeDeLumiere(m) / porteeDeLumiere({ type: 'lanterne' }) : 1);

/** Ce qu'éclaire quelqu'un sous terre : sa torche ou sa lanterne ; le personnage du joueur, sans rien, voit à ses pieds. */
export function lueurSousTerre(etat: EtatJeu, qui: { id: string; x: number; y: number }, joueur: boolean): LumierePosee | null {
  const p = etat.simulation?.personnes.find((q) => q.id === qui.id);
  const l = p && lumierePortee(etat, p);
  if (!l && !joueur) return null;
  const portee = l?.portee ?? DANS_LE_NOIR.portee;
  const vif = l ? (l.sorte === 'torche' ? VIF.nue : VIF.vitre) : 0;
  return { l: { x: qui.x, y: qui.y, rayon: portee * (l ? 1 : 1.5), couleur: l ? PALETTE.lumiereChaude : '#b9b2c8', intensite: l ? 1 : 0.45 }, part: 1, piece: true, ...(vif && { vif, franche: true as const }) };
}
/** Dehors, la nuit : sa lumière allumée remplace la petite lueur du personnage. Elle meurt peu à peu, comme celle d'un lampadaire ; `portee` est l'endroit où l'on y voit encore. */
export function lueurDehors(etat: EtatJeu, qui: { id: string; x: number; y: number }): LumierePosee | null {
  const p = etat.simulation?.personnes.find((q) => q.id === qui.id);
  const l = p && lumierePortee(etat, p);
  return l ? { l: { x: qui.x, y: qui.y, rayon: l.portee * 1.5, couleur: PALETTE.lumiereChaude, intensite: 1 }, part: 1, vif: l.sorte === 'torche' ? VIF.nue : VIF.vitre } : null;
}
/** Dans le noir, rien d'autre que les flammes : ni clarté répandue dans la pièce, ni lueur de fenêtre ; et chaque flamme est franche. */
export const dansLeNoir = (l: readonly LumierePosee[]): LumierePosee[] => l.filter((q) => q.l.scintille && !q.l.remplit).map((q) => ({ ...q, franche: true as const, l: { ...q.l, intensite: Math.min(1, q.l.intensite * 1.15) } }));
