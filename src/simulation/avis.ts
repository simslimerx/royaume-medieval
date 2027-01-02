import type { EtatJeu } from '../jeu/contrat';
import type { IdMetier } from '../donnees/metiers';
import type { Avis, Consigne, Personne } from './contrat';
import { ID_JOUEUR } from './donnees/depart';
import { FEUILLE } from './donnees/embauche';
import { TRAVAUX } from './donnees/travaux';
import { BABILLARD } from './donnees/vocations';
import { oublierLaFeuille } from './collecte';
import { rayonGenant } from '../modele/regles';
import type { Monde } from './monde';
import type { Travail } from './travaux';

/**
 * Les feuilles d'un babillard : préparées par le joueur, clouées par son personnage ou par l'intendant du panneau, lues puis prises par ses gens.
 * Ce fichier ne choisit pas le travail (voir `travailAffiche`, `ordres.ts`) : il tient les feuilles et les gestes devant le panneau.
 */

export const panneau = (etat: EtatJeu, id: string): EtatJeu['exterieurs'][number] | undefined => etat.exterieurs.find((e) => e.id === id && e.type === BABILLARD.type);
/** Qui cloue sur ce panneau : l'intendant s'il est toujours à la solde du joueur, sinon le joueur lui-même. */
export function responsable(m: Pick<Monde, 'sim'>, babillardId: string): string {
  const id = m.sim.intendants?.[babillardId];
  return id !== undefined && m.sim.personnes.some((p) => p.id === id && p.statut === 'solde') ? id : ID_JOUEUR;
}
const attend = (a: Avis): boolean => a.etat !== 'affiche';
const devant = (e: EtatJeu['exterieurs'][number]): Pick<Travail, 'x' | 'y' | 'portee'> => ({ x: e.x, y: e.y, portee: rayonGenant(e) + 1.1 });
/** Des feuilles à clouer ou à retirer sur ce panneau (`v:`). */
export function affichage(m: Monde, babillardId: string): Travail | null {
  const e = panneau(m.etat, babillardId);
  if (!e || !m.sim.avis?.some((a) => a.babillardId === babillardId && attend(a))) return null;
  return { cle: `v:${babillardId}`, genre: 'afficher', priorite: 2, ...devant(e), heures: FEUILLE.clouer, fait: 0, ensemble: TRAVAUX.afficher.ensemble, pour: responsable(m, babillardId) };
}
export const affichages = (m: Monde): Travail[] => [...new Set((m.sim.avis ?? []).filter(attend).map((a) => a.babillardId))].flatMap((id) => affichage(m, id) ?? []);
/** Aller lire une feuille, et la prendre (`l:`). */
export function lecture(m: Monde, avisId: string): Travail | null {
  const a = m.sim.avis?.find((x) => x.id === avisId && x.etat === 'affiche');
  const e = a && panneau(m.etat, a.babillardId);
  return a && e ? { cle: `l:${a.id}`, genre: 'lire_avis', priorite: a.priorite, ...devant(e), heures: FEUILLE.lire, fait: 0, ensemble: 99 } : null;
}
/** Le geste est fini : une feuille de plus ou de moins, ou un avis pris. Rend vrai s'il en reste à clouer. */
export function finirDevant(m: Monde, p: Personne, cle: string): boolean {
  const id = cle.slice(2);
  const avis = m.sim.avis ?? [];
  if (cle[0] === 'l') {
    m.sim.avis = avis.map((a) => (a.id === id && a.pris.length < a.bras && !a.pris.includes(p.id) ? { ...a, pris: [...a.pris, p.id], entame: true as const } : a));
    return false;
  }
  const a = avis.find((x) => x.babillardId === id && attend(x));
  if (!a) return false;
  if (a.etat === 'a_retirer') for (const q of a.pris) oublierLaFeuille(m, q, consigneDe(m, a));
  m.sim.avis = a.etat === 'a_retirer' ? avis.filter((x) => x !== a) : avis.map((x) => (x === a ? { ...a, etat: 'affiche' as const } : x));
  return m.sim.avis.some((x) => x.babillardId === id && attend(x));
}
/** Il lâche cet avis : rien à y faire pour l'instant. `fini` : le travail est fait, la feuille s'en va, sauf si elle vaut chaque jour. */
export function lacher(m: Monde, p: Personne, a: Avis, fini: boolean): void {
  const pris = a.pris.filter((x) => x !== p.id);
  m.sim.avis = fini && !a.permanent && !pris.length ? m.sim.avis!.filter((x) => x.id !== a.id) : m.sim.avis!.map((x) => (x.id === a.id ? { ...x, pris } : x));
}
/** Le travail d'une feuille, borné à la zone du panneau s'il n'en dit pas plus. */
export function consigneDe(m: Pick<Monde, 'etat'>, a: Avis): Consigne {
  const e = panneau(m.etat, a.babillardId);
  return a.travail.zone || a.travail.parcelleId !== undefined || !e ? a.travail : { ...a.travail, zone: { x: e.x, y: e.y, rayon: BABILLARD.zone } };
}
/** Le métier que demandent les feuilles clouées, chacune à son tour ; null : aucune. */
export function metierCherche(m: Pick<Monde, 'sim'>, tour: number): IdMetier | null {
  const l = (m.sim.avis ?? []).flatMap((a) => (a.etat === 'affiche' && a.cherche ? [a.cherche] : []));
  return l.length ? l[tour % l.length]! : null;
}
/** Quelqu'un qui connaît ce métier est engagé, ou l'apprend : on ne le cherche plus. */
export function trouve(m: Pick<Monde, 'sim'>, metiers: Personne['metiers']): void {
  if (m.sim.avis?.some((a) => a.cherche)) m.sim.avis = m.sim.avis.filter((a) => !a.cherche || metiers[a.cherche] === undefined);
}
/** Un panneau enlevé emporte ses feuilles. */
export function accorderAvis(m: Monde): void {
  if (!m.sim.avis?.length) return;
  const reste = m.sim.avis.filter((a) => panneau(m.etat, a.babillardId));
  if (reste.length === m.sim.avis.length) return;
  for (const a of m.sim.avis) if (!reste.includes(a)) for (const q of a.pris) oublierLaFeuille(m, q, a.travail);
  m.sim.avis = reste;
}
