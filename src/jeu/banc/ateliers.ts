import type { IdMetier } from '../../donnees/metiers';
import type { IdRessource } from '../../donnees/ressources';
import type { EtatJeu } from '../contrat';
import * as M from '../../modele';
import * as S from '../../simulation';
import { type P, avecSim, batiTout, batirPiece, donner, engager, ferme } from './ferme';

/**
 * Un pays avec ses ateliers bâtis, pour les essais de leur fenêtre (`tests/`, `scripts/essai-jeu.mjs`). Les réglages sont ceux d'une vraie partie (`peupler`, dans `ferme`).
 * Le jeu lui-même ne s'en sert pas : ce fichier n'est pas dans la page.
 */
export interface PaysAteliers { e: EtatJeu; /** Où est chaque atelier, dans le monde. */ ou: Readonly<Record<string, P & { id: string }>>; /** La maison où sont les ateliers du dedans. */ maison: string; o: P }
const DEHORS: readonly (readonly [string, number, number])[] = [['four_banal', 3, 14], ['four_fondeur', 9, 14], ['bas_fourneau', 15, 14], ['cuve_tanneur', 5, 22], ['puits', 11, 22], ['meule_charbon', 17, 22]];
const DEDANS: readonly (readonly [string, number, number])[] = [['foyer', 1.6, 1], ['enclume', 4.2, 1.2], ['metier_tisser', 7.4, 1.4], ['egouttoir', 1.2, 4.7], ['metier_tapisserie', 7.4, 4.6], ['coffre', 3.4, 5.2], ['perche_peaux', 4.4, 3.2]];
const MATIERES: Partial<Record<IdRessource, number>> = { farine: 6, bois: 120, laine: 24, teinture: 1, fer: 5, charbon_bois: 20, minerai_fer: 30, minerai_cuivre: 40, cuivre: 3, etain: 6, peaux: 9, fil: 3, lait: 3, planches: 60 };
export function paysDAteliers({ metiers = [] as readonly IdMetier[], matieres = MATIERES, heure = 8, babillard = false } = {}): PaysAteliers {
  const f = ferme({ l: 24, h: 30, etable: 0, meule: false });
  const { o } = f;
  let e = batirPiece(f.e, { x: o.x + 1, y: o.y + 2 }, { x: o.x + 10, y: o.y + 8 });
  const poser = (r: M.ResultatDetaille, quoi: string): void => { if (!r.ok) throw new Error(`${quoi} : ${r.raison}`); e = r.etat; };
  poser(M.poserOuvertureAuPoint(e, 'porte', { x: o.x + 5.5, y: o.y + 8 }, 1), 'porte');
  for (const [type, x, y] of DEDANS) poser(M.poserMeuble(e, { type, point: { x: o.x + 1 + x, y: o.y + 2 + y }, angle: 0 }), type);
  for (const [type, x, y] of DEHORS) poser(M.poserExterieur(e, { type, point: { x: o.x + x, y: o.y + y }, angle: 0 }), type);
  // Un second coffre, dans le logis à côté : une quantité peut se garder à deux endroits.
  poser(M.poserMeuble(e, { type: 'coffre', point: { x: o.x + f.l + 7 + 4, y: o.y + 1 + 3.6 }, angle: 0 }), 'coffre du logis');
  // De quoi faire venir quelqu'un : un babillard, et deux lits de plus.
  if (babillard) for (const [type, x, y] of [['babillard', 14, 18], ['hutte_branches', 20, 17], ['hutte_branches', 20, 22]] as const) poser(M.poserExterieur(e, { type, point: { x: o.x + x, y: o.y + y }, angle: 0 }), type);
  e = batiTout(e);
  // De quoi manger, et les matières à terre, le long du mur.
  e = donner(e, 'pain', 300, { x: o.x + 2, y: o.y + 9.5 });
  (Object.entries(matieres) as [IdRessource, number][]).forEach(([r, q], i) => { e = donner(e, r, q, { x: o.x + 3.5 + (i % 9) * 1.6, y: o.y + 9.6 + Math.floor(i / 9) * 1.2 }); });
  metiers.forEach((x, i) => { e = engager(e, x, { x: o.x + 7 + i * 1.2, y: o.y + 11.6 }); });
  e = avecSim(e, { pas: 20 * 1440 + heure * 60, personnes: e.simulation!.personnes.map((p) => (p.id === S.ID_JOUEUR ? { ...p, x: o.x + 20, y: o.y + 10, chemin: [], ordres: [] } : p)) });
  e = { ...e, horloge: { ...e.horloge, jour: 20, heure } };
  const maison = e.maisons.at(-1)!.id;
  const ou = Object.fromEntries([...DEDANS.map(([type, x, y]) => [type, { x: o.x + 1 + x, y: o.y + 2 + y, id: e.meubles.find((m) => m.type === type && m.maisonId === maison)!.id }]), ...DEHORS.map(([type, x, y]) => [type, { x: o.x + x, y: o.y + y, id: e.exterieurs.find((m) => m.type === type)!.id }])]) as PaysAteliers['ou'];
  return { e, ou, maison, o };
}
