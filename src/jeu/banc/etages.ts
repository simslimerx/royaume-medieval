import type { EtatJeu } from '../contrat';
import type { IdRessource } from '../../donnees/ressources';
import type { ResultatDetaille } from '../../modele/resultat';
import * as M from '../../modele';
import { rendreOutils } from '../../modele/balcon-pose';
import * as C from '../../modele/chantier-etages';
import { ID_JOUEUR, activerDemeures } from '../../simulation';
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
  return ok(rendreOutils(e, n, ok(f(C.vueOutils(e, n)))));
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

/** Le hameau de la vue `etagesmaison` : la maison du joueur, sans étage ; une voisine finie, avec étage et grenier ; une autre à balcon, avec son escalier du dehors ; et une chaumière basse. */
export function hameau(): { e: EtatJeu; chez: P; voisine: P; balcon: P; basse: P; ids: Readonly<Record<'chez' | 'voisine' | 'balcon' | 'basse', string>> } {
  const L = logis({ l: 7, h: 6, lit: true });
  let { e } = L;
  // La caravane du départ s'en va plus loin : on ne regarde que les maisons.
  const c = e.simulation!.caravane;
  const { caravane: _c, ...sansElle } = e.simulation!;
  // L'âne et sa charrette restent hors des maisons.
  const a = sansElle.attelage;
  const loin = { x: L.o.x - 12, y: L.o.y + 6 };
  const attelage = a && { ...a, betes: a.betes.map((b) => ({ ...b, ...loin, piquet: loin })), charrettes: a.charrettes.map((x) => ({ ...x, x: loin.x - 4, y: loin.y })) };
  e = { ...e, simulation: { ...sansElle, ...(attelage && { attelage }) }, exterieurs: e.exterieurs.filter((x) => x.id !== c?.objetId) };
  const maison = (x: number, y: number, l: number, h: number, mur: string, toit: string): { id: string; o: P } => {
    const o = { x: L.o.x + x, y: L.o.y + y };
    e = batirPiece(e, o, { x: o.x + l, y: o.y + h });
    const { id } = M.pieceSous(e, { x: o.x + 1, y: o.y + 1 })!.maison;
    e = ok(M.changerToit(ok(M.changerMateriauMur(e, id, mur)), id, toit));
    e = ok(M.poserOuvertureAuPoint(e, 'porte', { x: o.x + l / 2, y: o.y + h }, 1, 1, 'porte_planches'));
    return { id, o };
  };
  const V = maison(10, 0, 6, 5, 'colombages', 'tuiles');
  const B = maison(0, 10, 7, 5, 'pierre', 'ardoise');
  const C0 = maison(10, 9, 5, 4, 'torchis', 'chaume');
  for (const [a, b] of [[[0, 5], [0, 8]], [[0, 8], [7, 8]], [[7, 8], [7, 5]]] as const) e = ok(M.poserMur(e, { x: B.o.x + a[0], y: B.o.y + a[1] }, { x: B.o.x + b[0], y: B.o.y + b[1] }, { genre: 'poteaux' }));
  for (const [id, n] of [[V.id, 1], [V.id, M.GRENIER], [B.id, 1]] as const) e = ok(C.ajouterNiveau(e, id, n));
  e = ok(C.poserLiaison(e, 0, { forme: 'echelle', richesse: 3, point: { x: V.o.x + 1, y: V.o.y + 1 } }));
  e = ok(C.poserLiaison(e, 0, { forme: 'tournant', richesse: 4, point: { x: B.o.x + 5.4, y: B.o.y + 1.4 } }));
  e = aNiveau(e, 1, (v) => M.peindreSol(v, Array.from({ length: 84 }, (_, i) => ({ x: B.o.x * 2 + (i % 14), y: (B.o.y + 5) * 2 + Math.floor(i / 14) })), 'bois'));
  e = aNiveau(e, 1, (v) => M.poserOuvertureAuPoint(v, 'porte', { x: B.o.x + 2, y: B.o.y + 5 }, 1, 1, 'porte_planches'));
  e = aNiveau(e, 1, (v) => M.poserMeuble(v, { type: 'lit_planches', point: { x: V.o.x + 4.6, y: V.o.y + 1.6 }, angle: 0 }));
  e = aNiveau(e, M.GRENIER, (v) => M.poserMeuble(v, { type: 'coffre', point: { x: V.o.x + 4, y: V.o.y + 3.6 }, angle: 0 }));
  e = batiTout(e);
  e = garnirChantier({ ...L, e, o: { x: L.o.x - 26, y: L.o.y } }).e;
  const s = e.simulation!;
  e = { ...e, simulation: { ...s, ...(s.richesse && { richesse: { ...s.richesse, rang: 3, niveau: 12 } }), personnes: s.personnes.map((p) => (p.id === ID_JOUEUR ? { ...p, x: L.o.x + 8.5, y: L.o.y + 7.5, chemin: [] } : p)) } };
  const au = (o: P, l: number, h: number): P => ({ x: o.x + l / 2, y: o.y + h / 2 });
  return { e, chez: au(L.o, 7, 6), voisine: au(V.o, 6, 5), balcon: au(B.o, 7, 5), basse: au(C0.o, 5, 4), ids: { chez: L.id, voisine: V.id, balcon: B.id, basse: C0.id } };
}
