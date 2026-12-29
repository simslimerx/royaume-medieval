import { describe, expect, it, vi } from 'vitest';
import { avecSim, donner } from '../../src/jeu/banc/ferme';
import { type Domaine, domaine, engagerA, sansSouci, vider } from '../../src/jeu/banc/entrepots';
import type { EtatJeu } from '../../src/jeu/contrat';
import { ficheDe } from '../../src/jeu/interface/fiches';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { brancher, ok } from './joueur';

/** La récolte se dépose à côté du champ, du côté où on la portera (décision du créateur). */
brancher();
vi.setConfig({ testTimeout: 120_000 });
const D: Domaine = domaine();
type P = { x: number; y: number };
const p = (x: number, y: number): P => ({ x: D.o.x + x, y: D.o.y + y });
const cases = (x: number, y: number, l: number, h: number): P[] => Array.from({ length: l * h }, (_, i) => ({ x: D.o.x + x + (i % l), y: D.o.y + y + Math.floor(i / l) }));
const moi = (e: EtatJeu): S.Personne => e.simulation!.personnes.find((q) => q.statut === 'joueur')!;
const depart = (): EtatJeu => { const e = donner(sansSouci(vider({ ...D.e, horloge: { ...D.e.horloge, jour: 30, heure: 8, vitesse: 1 } })), 'outils', 5, p(30, 30)); return avecSim(e, { rangeSeul: false, pas: 30 * 1440 + 480, personnes: e.simulation!.personnes.map((q) => (q.statut === 'joueur' ? { ...q, ...p(20, 14), chemin: [], autonome: true, activite: { genre: 'oisif', etape: 'faire' } } : q)) }); };
/** Un champ mûr, là. */
function mur(e: EtatJeu, ou: P[], culture: S.IdCulture = 'legumes'): EtatJeu {
  const r = ok(S.creerChamp(e, ou, culture)).etat;
  return avecSim(r, { parcelles: r.simulation!.parcelles.map((q, i, l) => (i === l.length - 1 ? { ...q, phase: 'mure' as const, croissance: 1, soin: 1, fait: 0, depuis: r.simulation!.pas } : q)) });
}
const tas = (e: EtatJeu) => e.simulation!.stocks.filter((s) => s.genre === 'sol' && (s.contenu.legumes ?? 0) > 0);
const dansLeChamp = (e: EtatJeu, s: P): boolean => e.simulation!.parcelles.some((q) => q.cases.some((c) => c.x === Math.floor(s.x) && c.y === Math.floor(s.y)));
/** Joue jusqu'à ce que le premier champ soit vide. */
function moissonner(e: EtatJeu, heures = 60): EtatJeu {
  for (let h = 0; h < heures && e.simulation!.parcelles[0]!.phase === 'mure'; h += 0.5) e = S.avancer(e, 0.5);
  expect(e.simulation!.parcelles[0]!.phase).not.toBe('mure');
  return e;
}

describe('ce que l’on moissonne', () => {
  it('se pose hors du champ, sur la bordure la plus proche du rangement qui en veut', () => {
    // Le grenier est au nord-est du champ : le tas aussi.
    const e = moissonner(mur(depart(), cases(20, 16, 6, 5)));
    const l = tas(e);
    expect(l.length).toBeGreaterThan(0);
    for (const s of l) expect(dansLeChamp(e, s), JSON.stringify(s)).toBe(false);
    const [s] = l;
    const c = e.simulation!.parcelles[0]!;
    expect(c.cases.some((q) => Math.abs(q.x + 0.5 - s!.x) + Math.abs(q.y + 0.5 - s!.y) === 1), 'contre le champ').toBe(true);
    // Le plus proche des deux rangements qui en veulent : le tas en est plus près que le milieu du champ.
    const [g] = [p(12, 9.3), p(22, 7)].sort((u, v) => Math.hypot(u.x - c.x, u.y - c.y) - Math.hypot(v.x - c.x, v.y - c.y));
    expect(Math.hypot(s!.x - g!.x, s!.y - g!.y)).toBeLessThan(Math.hypot(c.x - g!.x, c.y - g!.y));
    expect(e.simulation!.bilan.recolte.legumes).toBeGreaterThan(0);
  });
  it('toute la moisson va au même endroit, minute après minute', () => {
    let e = mur(depart(), cases(20, 16, 6, 5));
    const vus = new Set<string>();
    for (let k = 0; k < 60 * 20 && e.simulation!.parcelles[0]!.phase === 'mure'; k += 5) { e = S.avancer(e, 5 / 60); for (const s of tas(e)) vus.add(`${s.x},${s.y}`); }
    expect(vus.size).toBe(1);
  });
  it('jamais sur un autre champ, ni sur la terre d’une famille', () => {
    let e = mur(depart(), cases(20, 16, 6, 5));
    // Un voisin au nord, là où le tas irait.
    e = ok(S.creerChamp(e, cases(19, 13, 9, 3), 'ble')).etat;
    e = avecSim(e, { familles: { familles: [], venues: 0, laissees: [{ id: 'laissee-1', de: 'Brive', depuis: e.simulation!.pas, maison: { ...e.maisons[0]!, id: 'laissee-1-maison', x: 2, y: 2 }, meubles: [], exterieurs: [], traces: [], terre: { facon: 'loue', depuis: 0, parcelle: { ...p(26, 13), l: 4, h: 12 } } }] } as unknown as S.EtatFamilles });
    e = moissonner(e);
    for (const s of tas(e)) { expect(dansLeChamp(e, s)).toBe(false); expect(s.x).toBeLessThan(D.o.x + 26); }
  });
  it('sans une case libre autour, elle reste dans le champ, comme avant', () => {
    // Un coin où dix mètres sur dix se cultivent d'un seul tenant : le champ au milieu, d'autres tout autour.
    const base = depart();
    const coin = Array.from({ length: 40 * 30 }, (_, i) => ({ x: i % 40, y: Math.floor(i / 40) })).find((q) => { const r = S.creerChamp(base, cases(q.x, q.y, 10, 10), 'ble'); return r.ok && r.etat.simulation!.parcelles[0]!.surface === 100; })!;
    let e = mur(base, cases(coin.x + 3, coin.y + 3, 4, 4));
    for (const [x, y, l, h] of [[0, 0, 10, 3], [0, 7, 10, 3], [0, 3, 3, 4], [7, 3, 3, 4]] as const) e = ok(S.creerChamp(e, cases(coin.x + x, coin.y + y, l, h), 'ble')).etat;
    e = moissonner(e);
    const c = e.simulation!.parcelles[0]!;
    expect(tas(e).map((s) => [s.x, s.y])).toContainEqual([c.x, c.y]);
  });
  it('un tas déjà dans un champ y reste, et garde son menu à sections', () => {
    let e = mur(depart(), cases(20, 16, 6, 5));
    const c = e.simulation!.parcelles[0]!;
    e = avecSim(e, { stocks: [...e.simulation!.stocks, { id: 'sol-ancien', genre: 'sol', x: c.x, y: c.y, contenu: { legumes: 3 } }] });
    const r = M.deserialiser(M.serialiser(e));
    if (!r.ok) throw new Error(r.raison);
    const f = moissonner(r.etat);
    expect(f.simulation!.stocks.find((s) => s.id === 'sol-ancien')).toMatchObject({ x: c.x, y: c.y });
    expect(ficheDe(f, { tasId: 'sol-ancien', dessous: { parcelleId: c.id } })!.lignes.map((l) => l.id)).toEqual(expect.arrayContaining(['tas-ranger', '~titre']));
  });
});
describe('et se range', () => {
  const reste = (e: EtatJeu): number => tas(e).reduce((n, s) => n + (s.contenu.legumes ?? 0), 0);
  const pret = (): EtatJeu => moissonner(mur(depart(), cases(20, 16, 5, 4)));
  it('par « Tout ranger »', () => {
    let e = pret();
    expect(reste(e)).toBeGreaterThan(0);
    e = ok(S.ordonner(e, S.ID_JOUEUR, { genre: 'ranger' })).etat;
    for (let h = 0; h < 14 && reste(e) > 0; h++) e = S.avancer(e, 1);
    expect(reste(e)).toBe(0);
  });
  it('tout seul, quand le personnage n’a rien d’autre à faire', () => {
    let e = ok(S.reglerRangementAuto(pret(), true)).etat;
    expect(moi(e).autonome).toBe(true);
    for (let h = 0; h < 30 && reste(e) > 0; h++) e = S.avancer(e, 1);
    expect(reste(e)).toBe(0);
  });
  it('par un transporteur', () => {
    let e = engagerA(pret(), 'transporteur', p(20, 13));
    for (let h = 0; h < 30 && reste(e) > 0; h++) e = S.avancer(e, 1);
    expect(reste(e)).toBe(0);
  });
});
