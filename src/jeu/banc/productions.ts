import type { IdRessource } from '../../donnees/ressources';
import type { EtatJeu } from '../contrat';
import * as M from '../../modele';
import * as S from '../../simulation';
import { type P, auJour, avecSim, batiTout, donner, ferme } from './ferme';

/** Les productions du chapitre 6, au niveau 30 : leurs ateliers bâtis, un rang de vigne en terre, et de quoi les faire marcher (`scripts/essai-jeu.mjs`, `tests/`). Le jeu lui-même ne s'en sert pas. */
export interface Productions {
  e: EtatJeu;
  /** Où est chaque atelier. */
  lieux: Readonly<Record<string, P>>;
  /** Le rang de vigne déjà là, et où en tracer un autre. */
  rang: readonly [P, P];
  libre: readonly [P, P];
  /** Le milieu du logis. */
  logis: P;
}
export function productions(): Productions {
  const f = ferme();
  const c = { x: f.o.x + f.l + 7, y: f.o.y + 1 };
  const ou = (x: number, y: number): P => ({ x: c.x + x, y: c.y + y });
  let e = f.e;
  const poser = (r: M.ResultatDetaille, quoi: string): void => { if (!r.ok) throw new Error(`${quoi} : ${r.raison}`); e = r.etat; };
  const lieux: Record<string, P> = {};
  for (const [type, x, y] of [['petite_serre', 2.5, 10], ['pressoir', 6.4, 10], ['four_verrier', 2, 21]] as const) { lieux[type] = ou(x, y); poser(M.poserExterieur(e, { type, point: ou(x, y), angle: 0 }), type); }
  for (const [type, x, y] of [['table_couture', 1.2, 3.3], ['pupitre_copiste', 3.9, 2.9], ['etabli_orfevre', 3.9, 4.4]] as const) { lieux[type] = ou(x, y); poser(M.poserMeuble(e, { type, point: ou(x, y), angle: 0 }), type); }
  const rang = [ou(-1, 15), ou(6, 15)] as const;
  poser(M.creerTraceObjet(e, { type: 'rang_vigne', points: [...rang] }), 'vigne');
  e = S.avancer(batiTout(e), 1);
  // En hiver : la vigne est à tailler, et rien d'autre ne presse.
  e = auJour(e, 38, 8);
  const stock: readonly (readonly [IdRessource, number])[] = [['sable', 40], ['charbon', 40], ['tissu', 30], ['laine', 30], ['cuir', 12], ['peaux', 12], ['teinture', 12], ['fourrures', 8], ['argent', 6], ['or', 4], ['graines_plants', 80], ['raisin', 20], ['pain', 200], ['bois', 200]];
  stock.forEach(([r, q], i) => { e = donner(e, r, q, ou(-3 + (i % 7) * 1.5, 16.4 + Math.floor(i / 7) * 1.2)); });
  const s = e.simulation!;
  e = avecSim(e, { pieces: 2000, richesse: { ...s.richesse!, rang: 6, niveau: 30 }, personnes: s.personnes.map((p) => (p.id === S.ID_JOUEUR ? { ...p, ...ou(2.5, 6.6), chemin: [], ordres: [] } : p)) });
  return { e, lieux, rang, libre: [ou(-1, 13), ou(5, 13)], logis: ou(2.5, 2.5) };
}
