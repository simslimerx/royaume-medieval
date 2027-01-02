import { describe, expect, it } from 'vitest';
import { aNiveau, logis, monter } from '../../src/jeu/banc/etages';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import { rendreOutils } from '../../src/modele/balcon-pose';
import * as C from '../../src/modele/chantier-etages';
import { RAISONS_TERRAIN, casesDuSousSol } from '../../src/modele/sous-sol-terrain';
import { brancher } from '../simulation/joueur';

brancher();
type P = { x: number; y: number };
const cases = (o: P, x: number, y: number, l: number, h: number): P[] => Array.from({ length: l * h * 4 }, (_, i) => ({ x: Math.round((o.x + x) * 2) + (i % (l * 2)), y: Math.round((o.y + y) * 2) + Math.floor(i / (l * 2)) }));
const peindre = (e: EtatJeu, n: M.Niveau, c: P[], sol = 'bois'): ReturnType<typeof rendreOutils> => { const r = M.peindreSol(C.vueOutils(e, n), c, sol); return r.ok ? rendreOutils(e, n, r.etat) : r; };
const descendre = () => { const L = logis(); return monter(L, { point: { x: L.o.x + 2, y: L.o.y + 2 }, mene: 'soussol' }); };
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
  it('une deuxième zone contre la première : une pièce de plus, avec sa porte', () => {
    const L = descendre();
    const e = aNiveau(aNiveau(L.e, -1, (v) => M.peindreSol(v, cases(L.o, 0, 0, 5, 4), 'bois')), -1, (v) => M.peindreSol(v, cases(L.o, 5, 0, 6, 4), 'terre_battue'));
    const s = M.planDuNiveau(maison(e, L.id), -1)!;
    expect(s.pieces).toHaveLength(2);
    expect(s.ouvertures).toMatchObject([{ type: 'porte' }]);
    expect(casesDuSousSol(maison(e, L.id), -1).size).toBe(176);
  });
  it('les murs se tracent aussi un à un, même plus loin que la maison', () => {
    const L = descendre();
    let { e } = L;
    const coins = [[-2, -1], [12, -1], [12, 5], [-2, 5]].map(([x, y]) => ({ x: L.o.x + x!, y: L.o.y + y! }));
    coins.forEach((a, i) => { e = aNiveau(e, -1, (v) => M.poserMur(v, a, coins[(i + 1) % 4]!, { mur: 'pierre' })); });
    expect(casesDuSousSol(maison(e, L.id), -1).size).toBe(14 * 6 * 4);
  });
  it('l’escalier doit arriver dans la pièce', () => {
    const L = descendre();
    expect(peindre(L.e, -1, cases(L.o, 4, 3, 4, 3))).toMatchObject({ ok: false, raison: C.RAISONS_ETAGE.arrivee });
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
  it('à moins de trois mètres de l’eau ; juste à trois mètres, oui', () => {
    const L = descendre();
    const canal = (x: number): EtatJeu => ({ ...L.e, simulation: { ...L.e.simulation!, terrassement: { canaux: Array.from({ length: 20 }, (_, i) => ({ x: L.o.x + x, y: L.o.y - 5 + i })), fosses: [], remblais: [], projets: [], deblais: 0 } as never } });
    expect(peindre(canal(8), -1, cases(L.o, 0, 0, 5, 4)).ok).toBe(true);
    expect(peindre(canal(7), -1, cases(L.o, 0, 0, 5, 4))).toMatchObject({ ok: false, raison: RAISONS_TERRAIN.eau });
  });
});
