import { CAPACITES_MAISONS, MEUBLES } from '../../donnees/meubles';
import type { IdRessource } from '../../donnees/ressources';
import * as M from '../../modele';
import * as S from '../../simulation';
import type { EtatJeu } from '../contrat';
import { domaine } from './domaine';
import { type P, avecSim, batiTout } from './ferme';

/** Les réserves que l'on voit, les coffres et l'or (`scripts/essai-jeu.mjs`, vue `reservespleines`, et les essais du lot). Le jeu lui-même ne s'en sert pas. */
export interface Rangee { type: string; quoi: Partial<Record<IdRessource, number>>; id: string; ou: P }
/** Ce que l'on met dans chacun, plein : une ressource, ou un mélange. */
const PLEINS: readonly (readonly [string, Partial<Record<IdRessource, number>>])[] = [
  ['casier_vin', { vin_bouteille: 14, vin: 6, biere: 4 }], ['tonneau', { poisson: 18 }], ['tonneau_gros', { viande: 40 }], ['tonneau_robinet', { vin: 40 }], ['caisse', { legumes: 24, pain: 8, oeufs: 8 }],
  ['panier', { legumes: 5, fruits: 3 }], ['coffre_grain', { ble: 80 }], ['table_fromages', { fromage: 30 }], ['barre_viande', { viande: 12 }], ['couronne_viande', { viande: 9, poisson_fume: 3 }], ['cordes_viande', { viande: 12 }], ['coffre', { tissu: 10, habits_paysan: 8, beaux_habits: 6 }],
];
const BIJOUX: readonly IdRessource[] = ['bijoux_couronne', 'diamant', 'bijoux_collier_argent', 'emeraude', 'bijoux', 'bijoux_diamant', 'lapis_lazuli', 'bijoux_bracelet_or', 'bijoux_emeraude', 'bijoux_anneau_cuivre', 'bijoux_bracelet_emeraude', 'bijoux_diademe_lapis', 'bijoux_collier_lapis'];
const COFFRES = ['pot_cache', 'bourse_cuir', 'cassette', 'coffre_serrure', 'coffre_cloute', 'coffre_fort'] as const;
const bon = <T extends { ok: boolean }>(r: T): Extract<T, { ok: true }> => { if (!r.ok) throw new Error((r as unknown as { raison: string }).raison); return r as Extract<T, { ok: true }>; };
export const allumer = (e: EtatJeu): EtatJeu => bon(S.activerDemeures(e)).etat;
const mettre = (e: EtatJeu, contenus: ReadonlyMap<string, Partial<Record<IdRessource, number>>>): EtatJeu => avecSim(e, { stocks: e.simulation!.stocks.map((s) => (s.objetId !== undefined && contenus.has(s.objetId) ? { ...s, contenu: contenus.get(s.objetId)! } : s)) });
/** Un tas d'or seul, sans coffre ni sac : tout l'or y est. */
export function tasSeul(pieces: number): { e: EtatJeu; ou: P } {
  const d = domaine(); const ou = { x: d.pre.x + 6, y: d.pre.y + 6 };
  const e = S.avancer(batiTout(bon(M.poserMeuble(allumer(d.e), { type: 'tas_or', point: ou, angle: 0 })).etat), 0.02);
  return { e: avecSim(e, { pieces }), ou };
}
/** Trois rangées de chaque réserve : vide, à moitié, pleine. */
export function troisRangees(): { e: EtatJeu; rangees: Rangee[][]; pre: { x: number; y: number; l: number; h: number } } {
  const d = domaine(); let e = allumer(d.e);
  const contenus = new Map<string, Partial<Record<IdRessource, number>>>();
  const rangees = [0, 0.5, 1].map((part, j) => {
    let x = d.pre.x + 2;
    return PLEINS.map(([type, plein]): Rangee => {
      const f = MEUBLES[type]!; const ou = { x: x + f.l / 2, y: d.pre.y + 2 + j * 3 }; x += f.l + 0.8;
      const r = bon(M.poserMeuble(e, { type, point: ou, angle: 0 })); e = r.etat; const id = e.meubles.at(-1)!.id;
      const quoi = Object.fromEntries(Object.entries(plein).map(([k, q]) => [k, Math.round(q! * part)]).filter(([, q]) => q)) as Partial<Record<IdRessource, number>>;
      contenus.set(id, quoi);
      return { type, quoi, id, ou };
    });
  });
  e = batiTout(e);
  e = S.avancer(e, 0.02);
  e = { ...mettre(e, contenus), meubles: e.meubles.map((m) => (m.type === 'coffre' && contenus.has(m.id) ? { ...m, ouvert: true as const } : m)) };
  return { e, rangees, pre: d.pre };
}
/** Six coffres ouverts et leurs bijoux, deux sacs et un tas d'or, avec tant de pièces. */
export function tresor(pieces: number, ouvert = true, melange = false): { e: EtatJeu; coffres: Rangee[]; sacs: Rangee[]; tas: Rangee } {
  const d = domaine(); let e = allumer(d.e); let x = d.pre.x + 2;
  const contenus = new Map<string, Partial<Record<IdRessource, number>>>();
  const poser = (type: string, ou: P, quoi = {}): Rangee => { e = bon(M.poserMeuble(e, { type, point: ou, angle: 0 })).etat; const id = e.meubles.at(-1)!.id; contenus.set(id, quoi); return { type, quoi, id, ou }; };
  // Pour les captures, une place reste libre au coffre-fort : son menu propose d'y ranger un bijou.
  const coffres = COFFRES.map((type) => { const f = MEUBLES[type]!; const libre = melange && type === 'coffre_fort' ? 1 : 0; x += f.l / 2; const r = poser(type, { x, y: d.pre.y + 3 }, Object.fromEntries(BIJOUX.slice(0, CAPACITES_MAISONS[type]!.quantite - libre).map((b) => [b, 1]))); x += f.l / 2 + 0.6; return r; });
  // `melange`, pour les captures : une caisse de barres et un coffre où tout se mêle, chaque chose s'y reconnaît.
  if (melange) poser('caisse', { x: d.pre.x + 11, y: d.pre.y + 5 }, { fer: 8, cuivre: 8, bronze: 8 });
  if (melange) poser('coffre', { x: d.pre.x + 11, y: d.pre.y + 6.5 }, { tissu: 5, livres: 4, bougies: 4, diamant: 3, bijoux_couronne: 2, or: 3 });
  poser('table_bois', { x: d.pre.x + 4, y: d.pre.y + 5.5 });
  const sacs = [-0.35, 0.35].map((k) => poser('sac_pieces', { x: d.pre.x + 4 + k, y: d.pre.y + 5.5 }));
  const tas = poser('tas_or', { x: d.pre.x + 8, y: d.pre.y + 6 });
  e = S.avancer(batiTout(e), 0.02);
  e = { ...avecSim(mettre(e, contenus), { pieces }), meubles: e.meubles.map((m) => (ouvert && (m.type === 'coffre' || coffres.some((c) => c.id === m.id)) ? { ...m, ouvert: true as const } : m)) };
  return { e, coffres, sacs, tas };
}
