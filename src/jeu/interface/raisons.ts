import { type IdMetier, METIERS } from '../../donnees/metiers';
import { prixLecon } from '../../simulation/lecons';
import type { EtatJeu } from '../contrat';
import type { IdRessource } from '../../donnees/ressources';
import { direPasIci, outils } from './lectures';

/** « … : seul, choisis un modèle plus simple », quand il n'y en a pas : on dit plutôt ce qui manque vraiment, et comment l'avoir. */
const PLUS_SIMPLE = / ?: (?:seul, )?choisis un modèle plus simple/;
export function raisonClaire(etat: EtatJeu, raison: string): string {
  if (!PLUS_SIMPLE.test(raison)) return raison;
  const nom = /^Il faut une? ([\p{L}’' -]+?) pour /u.exec(raison)?.[1];
  const metier = nom && (Object.keys(METIERS) as IdMetier[]).find((m) => METIERS[m].nom === nom);
  // Sans les vrais outils, personne ne donne encore de leçon.
  const comment = !metier ? '' : outils(etat) ? ` : engage-en un, ou prends sa leçon (${prixLecon(metier)} pièces)` : ' : engage-en un';
  return raison.replace(PLUS_SIMPLE, comment);
}
/** Ce que ce pays n'a pas passe avant tout : inutile d'engager un maçon quand la chaux n'existe pas ici. Le modèle conseillé (« choisis plutôt… ») reste derrière. */
export function selonLePays(etat: EtatJeu, manquent: readonly IdRessource[], raison?: string): string | undefined {
  const pas = direPasIci(etat, manquent);
  if (!pas) return raison;
  const conseil = /choisis plutôt [^.]+\.$/.exec(raison ?? '')?.[0];
  return conseil ? `${pas} C${conseil.slice(1)}` : pas;
}
/** Sur une carte : « Pas de calcaire ici ». */
export const enCourt = (raison: string): string => raison.replace(/^Ce pays n’a pas (de |d’)([^ .]+).*$/, 'Pas $1$2 ici').split(/ :|, et /)[0]!.replace(' pour cet ouvrage', '');
