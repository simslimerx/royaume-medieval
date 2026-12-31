import { trouverOu } from './lieux';
import { interditParLAge } from './ages';
import type { Personne } from './contrat';
import { FACONS } from './donnees/outils';
import { ajouterTache, preparer } from './designation';
import type { Monde } from './monde';
import { quantite } from './monde';
import { outilDuTravail, raisonOutil, seTailler } from './outils';
import { travailDeLOrdre } from './outils-attente';
import { type Travail, auTravail, raisonBlocage, repondA, travailDe } from './travaux';

/**
 * CHACUN SON OUTIL (décision du créateur). Personne ne prête le sien. Celui à qui il en manque un le taille en bois : deux bûches, même parmi
 * celles que l'on garde ; s'il n'y en a pas, il part en ramasser. Un à la fois. Le personnage du joueur, lui, a son bouton.
 */

/** Il lui manque un outil, et il peut se le faire. */
const seLeFait = (m: Monde, p: Personne, t: Travail): boolean =>
  !!m.sim.outils && p.statut === 'solde' && !'jn'.includes(t.cle[0]!) && m.sim.importances.fabriquer_outil !== 0 && !(p.vie && interditParLAge(m, p, { genre: 'fabriquer_outil' } as Travail)) && raisonOutil(m, t, p.id) !== null;
/** Assez de gens y sont déjà, ou se taillent en ce moment le même outil : pas la peine d'en faire un de plus. Ce qui est dans sa liste, il le fait quand même. */
function deTrop(m: Monde, p: Personne, t: Travail): boolean {
  if (p.consignes.some((c) => repondA(t, c))) return false;
  const { outil } = outilDuTravail(m, t)!;
  const taillent = m.sim.outils!.commandes.filter((c) => c.pour !== undefined && c.pour !== p.id && c.outil === outil && m.sim.personnes.some((q) => q.id === c.pour && q.activite.cle === `j:${c.id}`)).length;
  return taillent + auTravail(m, t.cle, p.id) >= t.ensemble;
}
/** Ce travail peut-il être le sien ? Oui aussi quand il n'y manque que son outil. */
export const faisable = (m: Monde, p: Personne, t: Travail): boolean => !raisonBlocage(m, t, p.id) || (seLeFait(m, p, t) && !deTrop(m, p, t) && !raisonBlocage(m, t, p.id, false));
/** Ce travail, ou d'abord ce qu'il faut pour s'en faire l'outil : le tailler, ou en ramasser les bûches. */
export function outiller(m: Monde, p: Personne, t: Travail | null): Travail | null {
  if (!t || !seLeFait(m, p, t)) return t;
  const w = seTailler(m, p, outilDuTravail(m, t)!.outil);
  if (w && !raisonBlocage(m, w, p.id)) return w;
  return deuxBuches(m, p);
}
/** Pas une bûche à prendre : il va chercher des branches au pied de l'arbre le plus proche. */
function deuxBuches(m: Monde, p: Personne): Travail | null {
  const deja = m.sim.taches.find((x) => x.genre === 'glaner' && x.pour === p.id && quantite(x.produit, 'bois') > 0);
  if (deja) return travailDe(m, `t:${deja.id}`);
  const ou = trouverOu(m.etat, 'bois');
  const n = ou && preparer(m.etat, { genre: 'glaner', ressource: 'bois', point: { x: ou.x, y: ou.y }, quantite: FACONS.bois.materiaux.bois!, ...('sauvageId' in ou.cible && { sauvageId: ou.cible.sauvageId }) });
  return n && !('raison' in n) ? travailDe(m, `t:${ajouterTache(m, n, 3, p.id)}`) : null;
}
/** Un ordre du joueur attend son outil : le tailler passe avant tout le reste. */
export function outilDeSesOrdres(m: Monde, p: Personne): Travail | null {
  const o = p.ordres.find((x) => x.transmis && x.attend !== undefined);
  const t = o && travailDeLOrdre(m, o);
  return t && seLeFait(m, p, t) ? outiller(m, p, t) : null;
}
