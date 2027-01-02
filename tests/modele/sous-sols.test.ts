import { describe, expect, it } from 'vitest';
import { aNiveau, logis, monter } from '../../src/jeu/banc/etages';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import { rendreOutils } from '../../src/modele/balcon-pose';
import * as C from '../../src/modele/chantier-etages';
import { RAISONS_TERRAIN, casesDuSousSol, refusIci } from '../../src/modele/sous-sol-terrain';
import { devisTerrassement } from '../../src/simulation/terrassement';
import { enPlages } from '../../src/simulation/trous';
import { brancher } from '../simulation/joueur';

brancher();
type P = { x: number; y: number };
const cases = (o: P, x: number, y: number, l: number, h: number): P[] => Array.from({ length: l * h * 4 }, (_, i) => ({ x: Math.round((o.x + x) * 2) + (i % (l * 2)), y: Math.round((o.y + y) * 2) + Math.floor(i / (l * 2)) }));
const peindre = (e: EtatJeu, n: M.Niveau, c: P[], sol = 'bois'): ReturnType<typeof rendreOutils> => { const r = M.peindreSol(C.vueOutils(e, n), c, sol); return r.ok ? rendreOutils(e, n, r.etat) : r; };
const descendre = () => { const L = logis(); return monter(L, { point: { x: L.o.x + 2, y: L.o.y + 2 }, mene: 'soussol' }); };
/** Une famille à qui ce rectangle est donné. */
const avecZoneDeFamille = (e: EtatJeu, parcelle: P & { l: number; h: number }): EtatJeu => ({ ...e, simulation: { ...e.simulation!, familles: { familles: [{ id: 'f', nom: 'Gagné', terre: { parcelle } }] } as never } });
const maison = (e: EtatJeu, id: string): M.PlanMaison => e.maisons.find((h) => h.id === id)!;

describe('choisir la zone d’un sous-sol', () => {
  it('une échelle « Sous-sol » commence un niveau vide, et rien ne change en bas', () => {
    const L = logis();
    const A = monter(L, { point: { x: L.o.x + 2, y: L.o.y + 2 }, mene: 'soussol' });
    const h = maison(A.e, A.id);
    expect(h.etages).toMatchObject([{ n: -1, commence: 'soussol', murs: [] }]);
    expect(h.liaisons).toMatchObject([{ de: -1, vers: 0 }]);
    expect(h.pieces).toEqual(maison(L.e, L.id).pieces);
  });
  it('on peint la zone : les murs se dressent autour, comme ceux d’en bas', () => {
    const L = descendre();
    const r = peindre(L.e, -1, cases(L.o, 0, 0, 5, 4));
    if (!r.ok) throw new Error(r.raison);
    const s = M.planDuNiveau(maison(r.etat, L.id), -1)!;
    expect(s.pieces).toHaveLength(1);
    expect(casesDuSousSol(maison(r.etat, L.id), -1).size).toBe(80);
    expect(new Set(s.murs!.map((m) => m.materiau))).toEqual(new Set(['pierre']));
  });
  it('au pinceau, en plusieurs traits et dans l’ordre que l’on veut : une seule pièce, aux coins nets', () => {
    const L = logis();
    let { e } = monter(L, { point: { x: L.o.x + 2, y: L.o.y + 4 }, mene: 'soussol' });
    const vus = [1, 2.9, 4.8].map((y) => {
      const r = peindre(e, -1, M.casesPinceauSol(C.vueOutils(e, -1), [{ x: L.o.x + 1, y: L.o.y + y }, { x: L.o.x + 6, y: L.o.y + y }], 2));
      if (!r.ok) throw new Error(r.raison);
      e = r.etat;
      const h = maison(e, L.id);
      expect(h.liaisons).toHaveLength(1);
      const s = M.planDuNiveau(h, -1)!;
      return [!!h.etages![0]!.commence, s.salles!.length, s.murs!.length, casesDuSousSol(h, -1).size];
    });
    // Tant que la zone ne va pas jusqu'à l'échelle, elle reste à finir.
    expect(vus).toEqual([[true, 1, 4, 56], [true, 1, 4, 112], [false, 1, 4, 168]]);
    const lu = M.deserialiser(M.serialiser(e));
    expect(lu.ok && lu.etat.maisons).toEqual(e.maisons);
  });
  it('une deuxième zone contre une pièce déjà creusée : une pièce de plus, avec sa porte', () => {
    const L = descendre();
    const un = aNiveau(L.e, -1, (v) => M.peindreSol(v, cases(L.o, 0, 0, 5, 4), 'bois'));
    const creusee = { ...un, simulation: { ...un.simulation!, demeures: { ...un.simulation!.demeures!, creusements: { trous: [{ n: -1, plages: enPlages(casesDuSousSol(maison(un, L.id), -1)) }] } } } } as EtatJeu;
    const e = aNiveau(creusee, -1, (v) => M.peindreSol(v, cases(L.o, 5, 0, 6, 4), 'terre_battue'));
    const s = M.planDuNiveau(maison(e, L.id), -1)!;
    expect(s.salles).toHaveLength(2);
    expect(s.ouvertures).toMatchObject([{ type: 'porte' }]);
    expect(casesDuSousSol(maison(e, L.id), -1).size).toBe(176);
  });
  it('à l’étage, rien de tout cela : la carte vue est la même, et une pièce trop loin est refusée', () => {
    const L = logis();
    const e = monter(L, { point: { x: L.o.x + 2, y: L.o.y + 2 } }).e;
    for (const n of [0, 1, M.GRENIER] as const) expect(C.vueOutils(e, n).carte).toBe(e.carte);
    expect(C.vueOutils(e, -1).carte).toMatchObject({ sousTerre: true });
    let v = C.vueOutils(e, 1);
    const coins = [[20, 0], [24, 0], [24, 4], [20, 4]].map(([x, y]) => ({ x: L.o.x + x!, y: L.o.y + y! }));
    coins.forEach((a, i) => { const r = M.poserMur(v, a, coins[(i + 1) % 4]!, {}); if (!r.ok) throw new Error(r.raison); v = r.etat; });
    expect(rendreOutils(e, 1, v).ok).toBe(false);
  });
  it('les murs se tracent aussi un à un, même plus loin que la maison', () => {
    const L = descendre();
    let { e } = L;
    const coins = [[-2, -1], [12, -1], [12, 5], [-2, 5]].map(([x, y]) => ({ x: L.o.x + x!, y: L.o.y + y! }));
    coins.forEach((a, i) => { e = aNiveau(e, -1, (v) => M.poserMur(v, a, coins[(i + 1) % 4]!, { mur: 'pierre' })); });
    expect(casesDuSousSol(maison(e, L.id), -1).size).toBe(14 * 6 * 4);
  });
  it('l’escalier doit arriver dans la pièce : sinon la zone reste à finir, et rien ne se creuse', () => {
    const L = descendre();
    const e = aNiveau(L.e, -1, (v) => M.peindreSol(v, cases(L.o, 4, 3, 4, 3), 'bois'));
    expect(maison(e, L.id).etages).toMatchObject([{ n: -1, commence: 'soussol' }]);
    expect(maison(e, L.id).liaisons).toHaveLength(1);
  });
  it('un bord tremblé se redresse, un vrai décrochement reste', () => {
    const L = descendre();
    const murs = (c: P[]): number => M.planDuNiveau(maison(aNiveau(L.e, -1, (v) => M.peindreSol(v, c, 'bois')), L.id), -1)!.murs!.length;
    expect(murs([...cases(L.o, 0, 0, 5, 2), ...cases(L.o, 0, 2, 5.5, 2)])).toBe(4);
    expect(murs([...cases(L.o, 0, 0, 5, 2), ...cases(L.o, 0, 2, 6, 2)])).toBe(6);
  });
  it('une fenêtre est refusée, et l’on dit pourquoi', () => {
    const L = descendre();
    const e = aNiveau(L.e, -1, (v) => M.peindreSol(v, cases(L.o, 0, 0, 5, 4), 'bois'));
    const v = M.poserOuvertureAuPoint(C.vueOutils(e, -1), 'fenetre', { x: L.o.x + 2.5, y: L.o.y }, 1, 0.9, 'volet_bois');
    expect(v.ok && rendreOutils(e, -1, v.etat)).toMatchObject({ ok: false, raison: 'Il n’y a pas de fenêtre sous la terre.' });
  });
  it('deux sous-sols au plus, et le deuxième sous le premier', () => {
    const L = descendre();
    expect(C.poserLiaison(L.e, 0, { forme: 'echelle', richesse: 1, point: { x: L.o.x + 6, y: L.o.y + 2 }, mene: 'etage' }).ok).toBe(true);
    let e = aNiveau(L.e, -1, (v) => M.peindreSol(v, cases(L.o, 0, 0, 7, 4), 'bois'));
    const r = C.poserLiaison(e, -1, { forme: 'echelle', richesse: 1, point: { x: L.o.x + 5, y: L.o.y + 2 }, mene: 'soussol' });
    if (!r.ok) throw new Error(r.raison);
    e = aNiveau(r.etat, -2, (v) => M.peindreSol(v, cases(L.o, 2, 0, 5, 4), 'bois'));
    expect(maison(e, L.id).etages!.map((x) => x.n)).toEqual([-2, -1]);
    expect(C.destinations(maison(e, L.id), -2).soussol).toBe(C.RAISONS_ETAGE.deuxSous);
  });
});
describe('où l’on ne creuse pas', () => {
  it('hors de son terrain', () => {
    const L = descendre();
    const p = L.e.carte!.possede;
    const lignes = p.lignes.map((l, y) => (y >= L.o.y + 9 ? [] : l));
    const e = { ...L.e, carte: { ...L.e.carte!, possede: { ...p, lignes } } };
    expect(peindre(e, -1, cases(L.o, 0, 0, 5, 8)).ok).toBe(true);
    const r = M.poserMur(C.vueOutils(e, -1), { x: L.o.x, y: L.o.y }, { x: L.o.x, y: L.o.y + 12 }, {});
    expect(r.ok).toBe(false);
  });
  it('sous la terre d’une famille, jamais ; ni dans le sous-sol d’une autre de ses maisons', () => {
    const L = descendre();
    const e = avecZoneDeFamille(L.e, { x: L.o.x + 4, y: L.o.y, l: 6, h: 6 });
    expect(peindre(e, -1, cases(L.o, 0, 0, 4, 4)).ok).toBe(true);
    expect(peindre(e, -1, cases(L.o, 0, 0, 5, 4))).toMatchObject({ ok: false, raison: RAISONS_TERRAIN.famille });
    // Une copie de la maison, à douze mètres, avec son sous-sol qui dépasse vers elle.
    const un = aNiveau(L.e, -1, (v) => M.peindreSol(v, cases(L.o, 0, 0, 5, 4), 'bois'));
    const h = maison(un, L.id);
    const deux = { ...un, maisons: [...un.maisons, { ...h, id: 'autre', x: h.x + 5, pieces: h.pieces }] } as EtatJeu;
    const r = refusIci(deux, -1, { x: L.o.x + 6, y: L.o.y + 1 }, L.id);
    expect(r).toBe(RAISONS_TERRAIN.voisin);
    expect(refusIci(deux, -1, { x: L.o.x + 2, y: L.o.y + 7 }, L.id)).toBeNull();
  });
  it('à moins de trois mètres de l’eau ; juste à trois mètres, oui', () => {
    const L = descendre();
    const canal = (x: number): EtatJeu => ({ ...L.e, simulation: { ...L.e.simulation!, terrassement: { canaux: Array.from({ length: 20 }, (_, i) => ({ x: L.o.x + x, y: L.o.y - 5 + i })), fosses: [], remblais: [], projets: [], deblais: 0 } as never } });
    expect(peindre(canal(8), -1, cases(L.o, 0, 0, 5, 4)).ok).toBe(true);
    expect(peindre(canal(7), -1, cases(L.o, 0, 0, 5, 4))).toMatchObject({ ok: false, raison: RAISONS_TERRAIN.eau });
  });
});
describe('ce que l’on fait au-dessus d’un sous-sol', () => {
  const dessous = () => { const L = descendre(); return { ...L, e: aNiveau(L.e, -1, (v) => M.peindreSol(v, cases(L.o, 0, 0, 7, 12), 'bois')) }; };
  it('la terre du dessus ne se rend pas ; celle d’à côté, oui', () => {
    const L = dessous();
    const p = L.e.carte!.possede;
    const bande = (y: number): P[] => p.lignes.flatMap((l, j) => (j >= y ? Array.from({ length: l[1]! - l[0]! }, (_, i) => ({ x: l[0]! + i, y: j })) : []));
    expect(M.rendreTerrain(L.e, bande(L.o.y + 11))).toMatchObject({ ok: false, raison: RAISONS_TERRAIN.rendre });
    const r = M.rendreTerrain(L.e, bande(L.o.y + 12));
    expect(r.ok || r.raison).not.toBe(RAISONS_TERRAIN.rendre);
  });
  it('un puits le percerait', () => {
    const L = dessous();
    expect(M.poserExterieur(L.e, { type: 'puits', point: { x: L.o.x + 3, y: L.o.y + 9 } })).toMatchObject({ ok: false, raison: RAISONS_TERRAIN.puits });
    expect(M.poserExterieur(L.e, { type: 'puits', point: { x: L.o.x + 12, y: L.o.y + 9 } }).ok).toBe(true);
  });
  it('un canal reste à trois mètres, comme le sous-sol reste à trois mètres de l’eau', () => {
    const L = dessous();
    const e = { ...L.e, simulation: { ...L.e.simulation!, terrassement: { canaux: [], fosses: [], remblais: [], projets: [], deblais: 0 } as never } };
    const a = (x: number) => devisTerrassement(e, [{ x: L.o.x + x, y: L.o.y + 9 }], 'creuser').raison;
    expect([7, 9].map(a)).toEqual([RAISONS_TERRAIN.canal, RAISONS_TERRAIN.canal]);
    expect(a(10)).not.toBe(RAISONS_TERRAIN.canal);
  });
});
