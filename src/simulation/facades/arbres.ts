/** Ce que `src/simulation/index.ts` montre d'un arbre planté. */
import { ficheExterieur } from '../../donnees/exterieur';
import type { EtatJeu } from '../../jeu/contrat';
import { ageDe, arbresDates, croissanceDe } from '../../modele/croissance';
import { parIdentifiant } from '../../modele/index-spatial';
import { boisPlante } from '../designation';
import type { Vec } from '../../rendu/contrat';
import { ATELIERS, type IdAtelier } from '../donnees/fours';
import { FRUITIERS } from '../donnees/travaux';
import { arbrePres } from '../fours';
import { cleArbre, refusArroserArbre } from '../arbres-eau';
import { entameDe } from '../entames';
import { lire } from '../lecture';
import { sure } from '../lectures';

export { arbreDeLaCle } from '../arbres-eau';
export interface VueArbrePlante {
  /** « Jeune plant ». */
  taille: string;
  adulte: boolean;
  /** Bûches à la hache, aujourd'hui. */
  bois: number;
  /** Un fruitier : porte-t-il déjà ? */
  fruits?: boolean;
  /** Il a soif en ce moment. Un fruitier assez grand : il a trop manqué d'eau cette année, donc pas de fruits. */
  soif?: true;
  sec?: true;
}
/** Un arbre que l'on a vu planter ; null pour les autres, adultes depuis toujours. */
export const lireArbrePlante = sure('lireArbrePlante', () => (etat: EtatJeu, id: string): VueArbrePlante | null => {
  const [e, c] = [parIdentifiant(etat.exterieurs).get(id), ageDe(etat, id)];
  if (!e || !c) return null;
  return { taille: c.fiche.nom, adulte: !c.adulte, bois: boisPlante(e, c), ...(Object.hasOwn(FRUITIERS, e.type) && { fruits: c.fruits > 0 }), ...(c.soif && !entameDe(etat.simulation!, { exterieurId: id }) && { soif: true as const }), ...(c.sec && c.fiche.fruits > 0 && Object.hasOwn(FRUITIERS, e.type) && { sec: true as const }) };
}, (): null => null);
/** Ceux qui grandissent encore : le dessin change quand l'un d'eux s'élargit, ou laisse tomber une branche de plus. */
export const jeunesArbres = sure('jeunesArbres', () => (etat: EtatJeu): readonly JeuneVu[] => [...arbresDates(etat)].flatMap((id) => {
  const e = parIdentifiant(etat.exterieurs).get(id);
  const c = e && croissanceDe(etat, id);
  return c ? [{ id, x: e.x, y: e.y, couronne: c.couronne, branches: c.branches ?? 0, sec: !!c.sec }] : [];
}), (): never[] => []);
/** « Arroser » dans le petit menu d'un arbre : la clé de l'ordre. Null : la ligne n'a pas lieu d'être (arbre du pays, d'avant, ou tombé). */
export const ordreDArroser = sure('ordreDArroser', () => (etat: EtatJeu, id: string): { cle: string; soif: boolean } | null => {
  const m = lire(etat);
  const refus = m ? refusArroserArbre(m, id, m.sim.personnes.find((p) => p.statut === 'joueur')) : undefined;
  return refus === undefined ? null : { cle: cleArbre(id), soif: refus === null };
}, (): null => null);
/** Un arbre planté là prendra un jour le vent d'un moulin qui tourne aujourd'hui : à dire avant de le planter. */
export const prendraLeVent = sure('prendraLeVent', () => (etat: EtatJeu, type: string, p: Vec): boolean => {
  const m = ficheExterieur(type)?.categorie === 'arbre' ? lire(etat) : null;
  return !!m && etat.exterieurs.some((x) => { const d = ATELIERS[x.type as IdAtelier]?.vent; return !!d && Math.hypot(x.x - p.x, x.y - p.y) < d && !arbrePres(m, x, d); });
}, () => false);
export interface JeuneVu { id: string; x: number; y: number; couronne: number; branches: number; sec: boolean }
