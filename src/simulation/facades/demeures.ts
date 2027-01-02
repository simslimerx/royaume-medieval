/** Ce que `src/simulation/index.ts` montre de la mise à jour des maisons. Chaque lot ajoute ici ses commandes et ses lectures. */
export { activerDemeures, demeuresActives, etatDeMaison, matiereDe, usureDeMaison } from '../demeures';
export type { EtatDemeures, Ruine, SoinMaison } from '../demeures-etat';
export { ETATS_MAISON, REPARATION, type EtatMaison, type MatiereMaison } from '../donnees/demeures';

// ── Lot 5 : les maisons qui vieillissent, leurs ruines, leurs petits ennuis.
import type { EtatJeu } from '../../jeu/contrat';
import { lire } from '../lecture';
import { sure } from '../lectures';
import { parEtat } from '../monde';
import { MOTS_INCIDENT } from '../donnees/vieillir';
import type { GenreIncident } from '../incidents-etat';
import * as ruines from '../ruines';
import * as vieillir from '../vieillir';
export { entretenirMoiMeme } from '../vieillir';
export type { VueVieillir } from '../vieillir';
export { demanderRuine } from '../ruines';
export type { VueRuine } from '../ruines';
export type { GenreIncident } from '../incidents-etat';
export { NOMS_ETAT } from '../donnees/vieillir';
/** Où en est cette maison ; null : elle n'est pas au joueur, ou ce lot n'est pas là. */
export const lireVieillir = sure('lireVieillir', () => (etat: EtatJeu, maisonId: string): vieillir.VueVieillir | null => { const m = etat.simulation?.demeures ? lire(etat) : null; return m && vieillir.vieillirDe(m, maisonId); }, (): null => null);
const ruinesVues = parEtat((etat: EtatJeu): readonly ruines.VueRuine[] => { const m = etat.simulation?.demeures?.ruines.length ? lire(etat) : null; return m ? ruines.ruinesDe(m.sim).map((r) => ruines.vueRuine(m, r)) : []; });
/** Toutes les ruines du pays. */
export const lireRuines = sure('lireRuines', () => ruinesVues, (): readonly ruines.VueRuine[] => []);
export interface VueIncident { id: string; quoi: GenreIncident; maisonId: string; nom: string; mal: string; remede: string; part: number; /** À passer à `ordonner(etat, ID_JOUEUR, { genre: 'reprendre', cle })`. */ cle: string }
/** Les petits ennuis en cours. */
export const lireIncidents = sure('lireIncidents', () => parEtat((etat: EtatJeu): readonly VueIncident[] => {
  const m = etat.simulation?.demeures?.incidents?.liste.length ? lire(etat) : null;
  return m ? m.sim.demeures!.incidents!.liste.flatMap((x) => { const t = vieillir.travailMaison(m, `incident/${x.id}`); return t ? [{ id: x.id, quoi: x.quoi, maisonId: x.maisonId, ...MOTS_INCIDENT[x.quoi], part: x.fait / t.heures, cle: t.cle }] : []; }) : [];
}), (): readonly VueIncident[] => []);
