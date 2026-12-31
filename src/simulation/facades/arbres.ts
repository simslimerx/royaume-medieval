/** Ce que `src/simulation/index.ts` montre d'un arbre planté. */
import type { EtatJeu } from '../../jeu/contrat';
import { ageDe, arbresDates, croissanceDe } from '../../modele/croissance';
import { parIdentifiant } from '../../modele/index-spatial';
import { boisPlante } from '../designation';
import { FRUITIERS } from '../donnees/travaux';
import { entameDe } from '../entames';
import { sure } from '../lectures';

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
export interface JeuneVu { id: string; x: number; y: number; couronne: number; branches: number; sec: boolean }
