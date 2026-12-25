import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { ENTRETIEN, TEMPETE } from '../../src/simulation/donnees/usure';
import { fuiteDuToit, tempetesDe } from '../../src/simulation/usure';
import { tracerPiece } from '../modele/outils';
import { brancher, nouvelle, ok, phrases, pret, refus } from './joueur';
import { verifierComptes } from './verifier';

brancher();
S.lecturesSeveres(true);
const relue = (e: EtatJeu): EtatJeu => ok(M.deserialiser(M.serialiser(e)) as { ok: true; etat: EtatJeu }).etat;
/** Une maison de 4 m sur 3 déjà bâtie. */
const bati = (toit = 'chaume', graine = 1): EtatJeu => {
  let e = nouvelle(graine);
  const d = M.carteDe(e)!.depart;
  const o = { x: d.x + 24, y: d.y + 10 };
  e = ok(tracerPiece(e, o, { x: o.x + 4, y: o.y + 3 }, { mur: 'bois', toit, sol: 'terre_battue' })).etat;
  e = ok(M.poserOuvertureAuPoint(e, 'porte', { x: o.x + 2, y: o.y + 3 }, 1, undefined, 'porte_planches')).etat;
  return pret(e);
};
const use = (e: EtatJeu, etat: number, trous = 0): EtatJeu => ({ ...e, simulation: { ...e.simulation!, usure: { ...e.simulation!.usure!, toits: e.simulation!.usure!.toits.map((t) => ({ ...t, etat, trous })) } } });
const auJour = (e: EtatJeu, jour: number, heure = 6): EtatJeu => ({ ...e, horloge: { ...e.horloge, jour, heure } });

describe('un toit vieillit', { timeout: 120_000 }, () => {
  it('éteint, rien ne change et rien ne se montre', () => {
    const e = bati();
    const h = e.maisons[0]!.id;
    expect([S.etatToit(e, h), S.aReparer(e), S.degats(e), S.tempete(e), S.etatCloture(e, 'x')]).toEqual([null, [], [], null, 1]);
    expect(S.avancer(e, 30).simulation!.usure).toBeUndefined();
    expect(fuiteDuToit(e.simulation!, h)).toBe(0);
    expect(refus(S.designer(e, { genre: 'reparer', maisonId: h }))).toBe('Rien ne s’use encore ici.');
  });
  it('le chaume et les bardeaux en deux à trois ans, la tuile et l’ardoise en bien plus', () => {
    const perte = (toit: string): number => {
      const e = ok(S.activerUsure(bati(toit))).etat;
      return 1 - S.etatToit(S.avancer(e, 48), e.maisons[0]!.id)!.etat;
    };
    const annees = (toit: string): number => 2 / perte(toit) / 48;
    for (const t of ['chaume', 'bardeaux']) { expect(annees(t)).toBeGreaterThanOrEqual(2); expect(annees(t)).toBeLessThan(3.01); }
    for (const t of ['tuiles', 'ardoise']) expect(annees(t)).toBeGreaterThan(8);
  });
  it('par paliers ; on prévient bien avant que cela gêne, et la gêne reste petite', () => {
    const e = ok(S.activerUsure(bati())).etat;
    const h = e.maisons[0]!.id;
    expect([1, 0.6, 0.4, 0.2].map((x) => S.etatToit(use(e, x), h)!.palier)).toEqual(['neuf', 'patine', 'vieilli', 'troue']);
    expect(phrases(use(e, 0.6)).some((p) => /toit de chaume/.test(p))).toBe(false);
    expect(phrases(use(e, 0.4))).toContain('Le toit de chaume vieillit : quelques heures suffisent pour le remettre à neuf.');
    expect(S.etatToit(use(e, 0.4), h)!.abri).toBe(1);
    expect(fuiteDuToit(use(e, 0).simulation!, h)).toBe(ENTRETIEN.fuite);
    expect(ENTRETIEN.alerte).toBeGreaterThan(ENTRETIEN.gene + 0.1);
  });
  it('« Réparer le toit » : quelques bottes, une demi-journée, et il est neuf', { timeout: 60_000 }, () => {
    let e = use(ok(S.activerUsure(bati())).etat, 0.4, 2);
    const h = e.maisons[0]!.id;
    const r = S.aReparer(e)[0]!;
    expect(r).toMatchObject({ genre: 'toit', maisonId: h, possible: true, presse: true, materiaux: [['paille', 5]] });
    expect(r.heures).toBeLessThan(4);
    e = ok(S.ordonner(e, S.ID_JOUEUR, r.demande)).etat;
    expect(relue(e).simulation).toEqual(e.simulation);
    for (let i = 0; i < 10 && S.etatToit(e, h)!.etat < 0.9; i++) e = S.avancer(e, 1);
    expect(S.etatToit(e, h)).toMatchObject({ palier: 'neuf', trous: 0 });
    expect(e.simulation!.bilan.utilise.paille).toBeCloseTo(5);
    expect(refus(S.designer(e, { genre: 'reparer', maisonId: h }))).toMatch(/presque neuf/);
    verifierComptes(e);
  });
  it('une clôture de piquets penche après des années : elle se redresse aussi, et ne gêne jamais rien', () => {
    let e = bati();
    const d = M.carteDe(e)!.depart;
    e = ok(S.activerUsure(pret(ok(M.creerTraceObjet(e, { type: 'cloture_piquets', points: [{ x: d.x + 4, y: d.y + 34 }, { x: d.x + 14, y: d.y + 34 }] })).etat))).etat;
    const { id } = e.traces.at(-1)!;
    expect(S.etatCloture(e, id)).toBe(1);
    e = { ...e, simulation: { ...e.simulation!, usure: { ...e.simulation!.usure!, clotures: [{ id, etat: 0.3 }] } } };
    expect(phrases(e)).toContain('Cette clôture penche : redresse-la.');
    e = S.avancer(ok(S.ordonner(e, S.ID_JOUEUR, S.aReparer(e).find((x) => x.traceId === id)!.demande)).etat, 6);
    expect(S.etatCloture(e, id)).toBe(1);
    verifierComptes(e);
  });
  it('une grande réparation se fait en plusieurs voyages, et s’arrête faute de matériaux', { timeout: 60_000 }, () => {
    const e = use(ok(S.activerUsure(bati('ardoise'))).etat, 0.1);
    expect(S.aReparer(e)[0]).toMatchObject({ possible: false, raison: 'Il manque l’ardoise pour cette réparation.' });
    const s = { ...e.simulation!, bilan: { ...e.simulation!.bilan, depart: { ...e.simulation!.bilan.depart, ardoise: 9 } }, stocks: e.simulation!.stocks.map((x) => (x.baluchon ? { ...x, contenu: { ...x.contenu, ardoise: 9 } } : x)), taches: [] };
    let f: EtatJeu = ok(S.designer({ ...e, simulation: s }, { genre: 'reparer', maisonId: e.maisons[0]!.id })).etat;
    // Comme pour une bien plus grande maison.
    f = { ...f, simulation: { ...f.simulation!, taches: f.simulation!.taches.map((t) => ({ ...t, besoin: { ardoise: 9 } })) } };
    f = S.avancer(f, 24);
    expect(f.simulation!.bilan.utilise.ardoise).toBeCloseTo(9);
    expect(f.simulation!.usure!.toits[0]!.etat).toBeGreaterThan(0.95);
    verifierComptes(f);
  });
});

describe('la tempête', { timeout: 120_000 }, () => {
  it('jamais la première année, au plus deux par an, toujours les mêmes', () => {
    let n = 0;
    for (let g = 1; g <= 200; g++) {
      expect(tempetesDe(g, 1)).toEqual([]);
      for (let a = 2; a < 6; a++) {
        const t = tempetesDe(g, a);
        expect(t.length).toBeLessThanOrEqual(2);
        expect(t).toEqual(tempetesDe(g, a));
        for (const j of t) expect(Math.floor(j / 48)).toBe(a - 1);
        n += t.length;
      }
    }
    expect(n / 800).toBeGreaterThan(0.6);
    expect(n / 800).toBeLessThan(1.3);
  });
  it('annoncée la veille ; elle ôte quelques bottes, couche un bout de clôture, et ne perd rien', { timeout: 120_000 }, () => {
    const graine = [1, 2, 3, 4, 5, 6, 7, 8].find((g) => tempetesDe(g, 2).length > 0)!;
    const jour = tempetesDe(graine, 2)[0]!;
    let e = bati('chaume', graine);
    const d = M.carteDe(e)!.depart;
    e = ok(M.creerTraceObjet(e, { type: 'cloture_piquets', points: [{ x: d.x + 4, y: d.y + 34 }, { x: d.x + 14, y: d.y + 34 }] })).etat;
    e = pret(ok(M.poserExterieur(e, { type: 'epouvantail', point: { x: d.x + 8, y: d.y + 28 } })).etat);
    e = auJour(ok(S.activerUsure(auJour(e, jour - 3))).etat, jour - 3);
    expect(S.tempete(e)).toBeNull();
    e = S.avancer(e, 52);
    expect(S.tempete(e)).toMatchObject({ phase: 'annoncee', force: 0 });
    expect(phrases(e).some((p) => /Une tempête approche/.test(p))).toBe(true);
    const h = e.maisons[0]!.id;
    const veille = S.etatToit(e, h)!.etat;
    const [a, b] = [S.avancer(e, 40), [10, 13, 9, 8].reduce((x, n) => S.avancer(x, n), e)];
    expect(b.simulation!.usure).toEqual(a.simulation!.usure);
    e = S.avancer(e, 30);
    expect(S.tempete(e)?.phase).toBe('en_cours');
    e = a;
    expect(S.tempete(e)).toBeNull();
    const t = S.etatToit(e, h)!;
    expect(veille - t.etat).toBeLessThan(TEMPETE.toits.chaume!.ote[1] + 0.03);
    expect(t.trous).toBeGreaterThan(0);
    expect(e.maisons.length).toBe(1);
    expect(S.degats(e).some((x) => x.genre === 'cloture')).toBe(true);
    expect(relue(e).simulation).toEqual(e.simulation);
    const c = S.aReparer(e).find((x) => x.genre === 'cloture')!;
    expect(c).toMatchObject({ phrase: 'Un bout de clôture est couché.', materiaux: [['bois', 1]] });
    e = ok(S.ordonner(auJour(e, jour + 1, 8), S.ID_JOUEUR, c.demande)).etat;
    for (let i = 0; i < 10 && S.degats(e).some((x) => x.genre === 'cloture'); i++) { e = S.avancer(e, 1); }
    expect(S.degats(e).some((x) => x.genre === 'cloture')).toBe(false);
    verifierComptes(e);
  });
});
