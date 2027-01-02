import type { EtatJeu } from '../contrat';
import * as M from '../../modele';
import * as S from '../../simulation';
import { domaine as rangements } from './entrepots';
import { type P, batirPiece, batiTout } from './ferme';

/**
 * Une ferme de chaque sorte de lieu que l'on nomme, pour les essais (`tests/`, `scripts/essai-jeu.mjs`) : deux halles, deux maisons, un four dehors, un enclos, un champ et une
 * zone commune, loin les uns des autres, sans aucune pancarte. Le jeu lui-même ne s'en sert pas : ce fichier n'est pas dans la page.
 */
function ok<T extends { ok: boolean }>(r: T): Extract<T, { ok: true }> {
  if (!r.ok) throw new Error(`refusé : ${(r as unknown as { raison: string }).raison}`);
  return r as Extract<T, { ok: true }>;
}
export interface Lieux { e: EtatJeu; o: P; /** Leurs clés (`cleMaison`, « champ/… »). */ halle1: string; halle2: string; maison1: string; maison2: string; four: string; enclos: string; champ: string; zone: string }
let base: Lieux | null = null;
/** Halle 1 de (4, 4) à (14, 11), halle 2 de (30, 4) à (38, 10), maison 1 de (17, 14) à (23, 19), maison 2 de (28, 14) à (33, 19), four en (46, 7), champ de (4, 18) à (12, 24), zone de (16, 24) à (26, 31), enclos de (34, 24) à (46, 36). */
export function lieux(): Lieux {
  if (base) return base;
  const d = rangements();
  const p = (x: number, y: number): P => ({ x: d.o.x + x, y: d.o.y + y });
  let e = d.e;
  const coins = [p(30, 4), p(38, 4), p(38, 10), p(30, 10), p(30, 4)];
  for (let i = 1; i < coins.length; i++) e = ok(M.poserMur(e, coins[i - 1]!, coins[i]!, { genre: 'poteaux' })).etat;
  const halle2 = M.pieceSous(e, p(34, 7))!.maison.id;
  const logis = (x: number, y: number, l: number, h: number): string => {
    e = batirPiece(e, p(x, y), p(x + l, y + h));
    const { id } = e.maisons.at(-1)!;
    e = ok(M.poserOuvertureAuPoint(e, 'porte', p(x + l / 2, y + h), 1)).etat;
    e = ok(M.poserMeuble(e, { type: 'foyer', point: p(x + l / 2, y + 0.9), angle: 0 })).etat;
    e = ok(M.poserMeuble(e, { type: 'paillasse', point: p(x + 0.8, y + 1.6), angle: 0 })).etat;
    return id;
  };
  const [maison1, maison2] = [logis(17, 14, 6, 5), logis(28, 14, 5, 5)];
  e = ok(M.poserExterieur(e, { type: 'four_banal', point: p(46, 7) })).etat;
  const four = e.exterieurs.at(-1)!.id;
  e = ok(M.creerTraceObjet(e, { type: 'cloture_piquets', points: [p(34, 24), p(46, 24), p(46, 36), p(34, 36), p(34, 24)] })).etat;
  e = batiTout(ok(M.poserPortail(e, { traceId: e.traces.at(-1)!.id, ou: p(40, 36) })).etat);
  e = ok(S.creerEnclos(e, p(40, 30))).etat;
  const champ = ok(S.creerChamp(e, carre(p(4, 18), 8, 6), 'ble'));
  e = ok(S.creerZoneCommune(champ.etat, { ...p(16, 24), l: 10, h: 7 })).etat;
  base = { e, o: d.o, halle1: `maison/${d.halle}`, halle2: `maison/${halle2}`, maison1: `maison/${maison1}`, maison2: `maison/${maison2}`, four: `objet/${four}`, enclos: `enclos/${e.simulation!.elevage!.enclos[0]!.id}`, champ: `champ/${champ.parcelleId}`, zone: `zone/${e.simulation!.familles!.village!.zones![0]!.id}` };
  return base;
}
export const carre = (a: P, l: number, h: number): M.Case[] => Array.from({ length: l * h }, (_, i) => ({ x: a.x + (i % l), y: a.y + Math.floor(i / l) }));
