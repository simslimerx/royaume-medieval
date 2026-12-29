import type { EtatJeu, Masque } from '../contrat';
import { peupler } from '../interface/morceaux';
import * as M from '../../modele';
import * as S from '../../simulation';
import type { IdRessource } from '../../donnees/ressources';
import { groupesAutour } from '../../simulation/chasse';
import { CHASSE_VIDE, type EtatChasse } from '../../simulation/chasse-etat';
import { type Gibier } from '../../carte/gibier';
import { avecSim, auJour, batiTout, donner, engager, ferme } from './ferme';

/**
 * Un pays préparé pour essayer la chasse (`tests/`, `scripts/essai-jeu.mjs`, les mesures) : un logis chauffé, des vivres, tout le pays découvert, l'équipement que l'on veut, et un
 * titre si on le demande. Peu de parties arrivent au niveau 21 : c'est ici que la grande chasse se joue. Le jeu lui-même ne s'en sert pas.
 */
type P = { x: number; y: number };
const tout = (m: Masque): Masque => ({ ...m, lignes: Array.from({ length: m.hauteur }, () => [0, m.largeur]) });
export const decouvrirTout = (e: EtatJeu): EtatJeu => ({ ...e, carte: { ...e.carte!, decouvert: tout(e.carte!.decouvert) } });
export const chasseDe = (e: EtatJeu): EtatChasse => e.simulation!.chasse ?? CHASSE_VIDE;
export const avecChasse = (e: EtatJeu, c: Partial<EtatChasse>): EtatJeu => avecSim(e, { chasse: { ...chasseDe(e), ...c } });
/** L'équipement, tout fait. */
export const equiper = (e: EtatJeu, ...types: readonly S.IdEquipement[]): EtatJeu => avecChasse(e, { equipement: [...chasseDe(e).equipement, ...types.map((type, i) => ({ id: `equipement-${900 + chasseDe(e).equipement.length + i}`, type, usure: 0 }))] });
/** Écuyer, ou un rang et un niveau donnés. */
export const annoblir = (e: EtatJeu, rang = 5, niveau = 21): EtatJeu => avecSim(e, { richesse: { ...e.simulation!.richesse!, rang, niveau } });
export interface PaysDeChasse { e: EtatJeu; logis: P }
export function paysDeChasse({ jour = 20, heure = 7, graine = 31, taille = 'moyenne' as 'petite' | 'moyenne', gens = 0, noble = false, pain = 300 } = {}): PaysDeChasse {
  const f = ferme({ etable: 0, meule: false, taille, graine });
  const logis = { x: f.o.x + f.l + 9.5, y: f.o.y + 4.6 };
  let e = decouvrirTout(avecSim(f.e, { elevage: { enclos: [], pres: [] } }));
  e = donner(donner(e, 'pain', pain, logis), 'bois', 160, { x: logis.x + 1, y: logis.y });
  const range = S.activerMobilier(e);
  if (range.ok) e = range.etat;
  e = auJour(e, jour, heure);
  for (let i = 0; i < gens; i++) e = engager(e, 'paysan', { x: logis.x - 1 + i, y: logis.y + 3 }, `ouvrier-${i + 1}`);
  if (noble) e = annoblir(e);
  return { e, logis };
}
/** Le groupe le plus proche du joueur, de cette sorte. */
export function legroupe(e: EtatJeu, gibier: Gibier, rayon = 450): { id: string; x: number; y: number } | null {
  const p = e.simulation!.personnes.find((q) => q.id === S.ID_JOUEUR)!;
  const g = groupesAutour(e, p, rayon).find((x) => x.gibier === gibier && x.nombre > 0);
  return g ? { id: g.animal.id, x: g.animal.x, y: g.animal.y } : null;
}
/** Le met tout près de là, pour ne pas jouer la route. */
export const poserLeJoueur = (e: EtatJeu, p: P): EtatJeu => avecSim(e, { personnes: e.simulation!.personnes.map((q) => (q.id === S.ID_JOUEUR ? { ...q, x: p.x, y: p.y, chemin: [] } : q)) });
export const contenu = (e: EtatJeu, r: IdRessource): number => S.inventaire(e)[r] ?? 0;
export { batiTout, engager, donner, auJour, avecSim, peupler, M };
