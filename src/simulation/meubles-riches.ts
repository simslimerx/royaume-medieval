import { BOIS_DU_POELE, MIEUX, MONTEE_POULIE, PLACES_DU_LIT, RAYON_DU_CHAT, type Richesse, sorteRiche } from '../donnees/richesses-meubles';
import type { EtatJeu, MeublePose } from '../jeu/contrat';
import { poseMonde } from '../modele';
import { maisonDeLaPoulie } from '../modele/poulies';
import type { Vec } from '../rendu/contrat';
import { estFait } from './bati';
import { logementDe } from './roche';

/**
 * Ce que font les sept meubles neufs (mise à jour des maisons), chacun dans ses quatre richesses. Les nombres : `donnees/richesses-meubles.ts`. Rien ne dépend de l'interrupteur : sans
 * lui, aucun de ces meubles n'est proposé, donc aucun n'est posé.
 */

/** La richesse d'un meuble, de 0 (simple) à 3 (superbe) : celle de sa fiche pour les sept meubles neufs, sinon `MeublePose.richesse` (les lanternes). */
export const richesseDuMeuble = (m: Pick<MeublePose, 'type' | 'richesse'>): Richesse => sorteRiche(m.type)?.richesse ?? (Math.max(0, Math.min(3, m.richesse ?? 0)) as Richesse);

/** Combien de personnes dorment dans ce lit, chacune pour soi : deux dans des lits superposés. Un couple dans un grand lit, c'est `litPourDeux`. */
export const placesDuLit = (type: string): number => (sorteRiche(type)?.famille === 'lits_superposes' ? PLACES_DU_LIT.lits_superposes : 1);
/** Ce lit, une fois par place. */
export const parPlace = <T extends Pick<MeublePose, 'type'>>(f: T): T[] => Array.from({ length: placesDuLit(f.type) }, () => f);
/** Ce que l'on y récupère, par rapport à un lit de planches ; absent : ce n'en est pas un. */
export const sommeilRiche = (type: string): number | undefined => { const s = sorteRiche(type); return s?.famille === 'lits_superposes' ? 1 + MIEUX[s.richesse] : undefined; };

/** Part du bois que brûle ce feu, par rapport à un autre : la moitié pour un poêle. */
export const partDuBois = (type: string | undefined): number => (sorteRiche(type)?.famille === 'poele' ? BOIS_DU_POELE : 1);

const deux = (etat: EtatJeu, famille: 'panier_chat' | 'poulie'): { m: MeublePose; richesse: Richesse }[] => etat.meubles.flatMap((m) => { const s = sorteRiche(m.type); return s?.famille === famille && estFait(etat, m.id) ? [{ m, richesse: s.richesse }] : []; });
/** Le panier du chat tient-il les souris loin d'ici ? `logement` : la maison où est le grain ; le chat ne garde que la sienne. */
export const gardeParLeChat = (etat: EtatJeu, ici: Vec, logement: string | null): boolean =>
  logement !== null && deux(etat, 'panier_chat').some(({ m, richesse }) => { if (logementDe(etat, m) !== logement) return false; const p = poseMonde(etat, m); return Math.hypot(p.x - ici.x, p.y - ici.y) <= RAYON_DU_CHAT * (1 + MIEUX[richesse]) + 1e-9; });
/** Combien de fois plus vite une charge monte à l'étage et au grenier de cette maison : 1 sans poulie. */
export const monteeDeCharge = (etat: EtatJeu, maisonId: string): number =>
  deux(etat, 'poulie').reduce((n, { m, richesse }) => (maisonDeLaPoulie(etat, m) === maisonId ? Math.max(n, MONTEE_POULIE * (1 + MIEUX[richesse])) : n), 1);
