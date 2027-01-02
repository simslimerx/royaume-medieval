import type { EtatJeu } from '../contrat';
import type { IdRessource } from '../../donnees/ressources';
import type { ResultatDetaille } from '../../modele/resultat';
import * as M from '../../modele';
import * as C from '../../modele/chantier-etages';
import { activerDemeures } from '../../simulation';
import { type P, batiTout, batirPiece, donner } from './ferme';
import { domaine, sansSouci, vider } from './entrepots';

/** Un pays déblayé et une maison finie, pour les essais des étages (`tests/`, `scripts/essai-jeu.mjs`). Ce fichier n'est pas dans la page. */
function ok(r: ResultatDetaille): EtatJeu {
  if (!r.ok) throw new Error(`refusé : ${r.raison}`);
  return r.etat;
}
export interface Logis { e: EtatJeu; id: string; /** Le coin de la maison, dans le monde. */ o: P }
/** Une maison de `l` × `h` m, sa porte au sud, un lit en bas si on le veut, et le joueur devant. */
export function logis({ l = 8, h = 6, mur = 'pierre', lit = false, galerie = false, sansBesoins = true }: { l?: number; h?: number; mur?: string; lit?: boolean; /** Des poteaux sur trois mètres, devant. */ galerie?: boolean; sansBesoins?: boolean } = {}): Logis {
  const D = domaine();
  const o = { x: D.o.x + 26, y: D.o.y + 16 };
  let e = vider(D.e);
  const d = activerDemeures(e);
  if (d.ok) e = d.etat;
  if (sansBesoins) e = sansSouci(e);
  e = batirPiece(e, o, { x: o.x + l, y: o.y + h });
  const id = M.pieceSous(e, { x: o.x + 1, y: o.y + 1 })!.maison.id;
  e = ok(M.changerMateriauMur(e, id, mur));
  e = ok(M.poserOuvertureAuPoint(e, 'porte', { x: o.x + l / 2, y: o.y + h }, 1, 1, 'porte_planches'));
  e = ok(M.poserOuvertureAuPoint(e, 'fenetre', { x: o.x + l / 4, y: o.y }, 1, 0.9, 'volet_bois'));
  if (galerie) for (const [a, b] of [[{ x: o.x, y: o.y + h }, { x: o.x, y: o.y + h + 3 }], [{ x: o.x, y: o.y + h + 3 }, { x: o.x + l, y: o.y + h + 3 }], [{ x: o.x + l, y: o.y + h + 3 }, { x: o.x + l, y: o.y + h }]] as const) e = ok(M.poserMur(e, a, b, { genre: 'poteaux' }));
  if (lit) e = ok(M.poserMeuble(e, { type: 'lit_planches', point: { x: o.x + 1.2, y: o.y + 1.8 }, angle: 0 }));
  e = batiTout(e);
  return { e: { ...e, simulation: { ...e.simulation!, personnes: e.simulation!.personnes.map((p) => (p.statut === 'joueur' ? { ...p, x: o.x + l / 2, y: o.y + h + (galerie ? 5 : 2), chemin: [] } : p)) } }, id, o };
}
/** Un geste à un niveau, avec les outils de Construire. */
export function aNiveau(e: EtatJeu, n: M.Niveau, f: (vue: EtatJeu) => ResultatDetaille): EtatJeu {
  return ok(C.rendreOutils(e, n, ok(f(C.vueOutils(e, n)))));
}
export const ajouter = (L: Logis, n: M.Niveau): Logis => ({ ...L, e: ok(C.ajouterNiveau(L.e, L.id, n)) });
export const monter = (L: Logis, q: Partial<C.PoseLiaison> & { point: P }, n = 0): Logis => ({ ...L, e: ok(C.poserLiaison(L.e, n, { forme: 'echelle', richesse: 1, ...q })) });
export const fini = (L: Logis): Logis => ({ ...L, e: batiTout(L.e) });
/** De quoi bâtir tout cela, en tas à côté. */
export function garnirChantier(L: Logis, q: Readonly<Partial<Record<IdRessource, number>>> = { bois: 300, planches: 300, pierre: 400, paille: 600, clous: 60, outils: 12 }): Logis {
  // Les outils ne s'usent pas : l'essai porte sur le chantier.
  const { outils: _o, ...simulation } = L.e.simulation!;
  let e: EtatJeu = { ...L.e, simulation };
  Object.entries(q).forEach(([r, n], i) => { e = donner(e, r as IdRessource, n, { x: L.o.x + 12 + i * 1.6, y: L.o.y + 2 }); });
  return { ...L, e };
}
