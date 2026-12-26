import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { ENTRETIEN, FEU_DE_TOIT, TEMPETE } from '../../src/simulation/donnees/usure';
import { feuPrevu, fuiteDuToit, tempetesDe } from '../../src/simulation/usure';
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
    expect([S.etatToit(e, h), S.aReparer(e), S.degats(e), S.tempete(e), S.feuDeToit(e), S.etatCloture(e, 'x')]).toEqual([null, [], [], null, null, 1]);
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

describe('un petit feu de toit', { timeout: 180_000 }, () => {
  /** Un pays où il est prévu dès la deuxième année. */
  const graine = Array.from({ length: 50 }, (_, i) => i + 1).find((g) => feuPrevu(g, 2) !== null)!;
  const jour = feuPrevu(graine, 2)!;
  /** Une maison habitée, son lit et son foyer garni, la veille du jour prévu. */
  const habitee = (toit = 'chaume', plus: readonly string[] = [], quand = jour - 1): EtatJeu => {
    let e = bati(toit, graine);
    const d = M.carteDe(e)!.depart;
    const poser = (type: string, x: number, y: number): void => void (e = ok(M.poserMeuble(e, { type, point: { x: d.x + 24 + x, y: d.y + 10 + y }, angle: 0 })).etat);
    poser('foyer', 3.2, 0.7);
    poser('paillasse', 0.8, 1.2);
    if (plus.includes('garde_feu')) poser('garde_feu', 3.1, 1.75);
    e = pret(e);
    const s = e.simulation!;
    const foyer = (x: S.Stock): boolean => x.genre === 'foyer';
    e = { ...e, simulation: { ...s, bilan: { ...s.bilan, depart: { ...s.bilan.depart, bois: s.bilan.depart.bois! + 48, pain: s.bilan.depart.pain! + 20 } }, stocks: s.stocks.map((x) => (foyer(x) ? { ...x, contenu: { bois: 8 } } : x.baluchon ? { ...x, contenu: { ...x.contenu, bois: x.contenu.bois! + 40, pain: x.contenu.pain! + 20 } } : x)) } };
    // Le réglage est en route depuis longtemps.
    const a = ok(S.activerUsure(e)).etat;
    return auJour({ ...a, simulation: { ...a.simulation!, pas: 21_600 } }, quand, 20);
  };
  /** Heure par heure, jusqu'à ce qu'il prenne ou que les jours prévus soient passés. */
  const attendre = (e: EtatJeu): EtatJeu => { for (let i = 0; i < 24 * (FEU_DE_TOIT.fenetre + 1) && !S.feuDeToit(e); i++) e = S.avancer(e, 1); return e; };

  it('jamais la première année, et deux ou trois ans entre deux, toujours les mêmes', () => {
    for (let g = 1; g <= 200; g++) {
      const annees = Array.from({ length: 30 }, (_, i) => i + 1).filter((a) => feuPrevu(g, a) !== null);
      expect(annees[0]).toBeGreaterThanOrEqual(2);
      for (const [i, a] of annees.entries()) {
        expect(Math.floor(feuPrevu(g, a)! / 48)).toBe(a - 1);
        expect(Math.floor((feuPrevu(g, a)! + FEU_DE_TOIT.fenetre) / 48)).toBe(a - 1);
        if (i) expect([2, 3]).toContain(a - annees[i - 1]!);
      }
    }
  });
  it('prend au foyer sous le chaume, s’éteint en moins d’une heure, n’abîme que le toit, et se répare', () => {
    const avant = habitee();
    const h = avant.maisons[0]!.id;
    expect(S.feuDeToit(avant)).toBeNull();
    let e = attendre(avant);
    const f = S.feuDeToit(e)!;
    expect(f).toMatchObject({ maisonId: h, eteint: false, gens: [S.ID_JOUEUR] });
    expect(phrases(e)).toContain('Une étincelle a pris dans le toit ! On accourt avec des seaux.');
    expect(phrases(e).some((p) => /a brûlé/.test(p))).toBe(false);
    expect(relue(e).simulation).toEqual(e.simulation);
    const { minutes } = e.simulation!.usure!.feu!;
    expect(minutes).toBeGreaterThanOrEqual(FEU_DE_TOIT.min);
    expect(minutes).toBeLessThan(60);
    const { etat } = S.etatToit(e, h)!;
    expect(1 - etat).toBeGreaterThanOrEqual(FEU_DE_TOIT.ote[0] - 1e-9);
    expect(1 - etat).toBeLessThanOrEqual(FEU_DE_TOIT.ote[1] + 0.06); // quelques jours d'âge en plus
    e = S.avancer(e, 0.25);
    expect(S.feuDeToit(e)!.force).toBeGreaterThan(0.5);
    expect(phrases(e)).toContain('Une étincelle a pris dans le toit ! On l’éteint déjà, à pleins seaux.');
    e = S.avancer(e, 0.75);
    expect(S.feuDeToit(e)).toMatchObject({ eteint: true, part: 1, force: 0, gens: [] });
    expect(phrases(e)).toContain('Le feu est éteint : seul le toit a souffert, il faudra le réparer.');
    // Rien d'autre n'a bougé.
    expect(e.maisons).toEqual(avant.maisons);
    expect(e.meubles).toEqual(avant.meubles);
    expect(e.simulation!.personnes[0]!.sante).toBeCloseTo(1);
    verifierComptes(e);
    expect(phrases(e)).toContain('Le toit de chaume a brûlé par endroits : quelques heures suffisent pour le remettre à neuf.');
    e = S.avancer(e, 6);
    expect(S.feuDeToit(e)).toBeNull();
    e = ok(S.ordonner(e, S.ID_JOUEUR, S.aReparer(e)[0]!.demande)).etat;
    for (let i = 0; i < 24 && S.etatToit(e, h)!.brule; i++) e = S.avancer(e, 1);
    expect(S.etatToit(e, h)).toMatchObject({ palier: 'neuf', trous: 0 });
    expect(S.etatToit(e, h)!.brule).toBeUndefined();
    // Un seul, même si le foyer brûle encore les jours suivants.
    const { depuis } = e.simulation!.usure!.feu!;
    expect(S.avancer(e, 48).simulation!.usure!.feu!.depuis).toBe(depuis);
  });
  it('en un grand pas ou en petits, le même feu', () => {
    const e = habitee();
    let b = e;
    for (let i = 0; i < 12; i++) b = S.avancer(b, 3);
    const a = S.avancer(e, 36);
    expect(a.simulation!.usure!.feu).toBeDefined();
    expect(b.simulation!.usure).toEqual(a.simulation!.usure);
  });
  it('un garde-feu l’empêche ; la tuile aussi ; et rien la première année', () => {
    for (const e of [habitee('chaume', ['garde_feu']), habitee('tuiles'), habitee('chaume', [], jour - 49)]) {
      const fin = attendre(e);
      expect(S.feuDeToit(fin)).toBeNull();
      expect(fin.simulation!.usure!.toits[0]!.brule).toBeUndefined();
    }
  });
  it('de l’eau tout près, il est éteint plus vite et abîme moins', () => {
    const sec = habitee();
    const d = M.carteDe(sec)!.depart;
    const puits = auJour(pret(ok(M.poserExterieur(sec, { type: 'puits', point: { x: d.x + 18, y: d.y + 20 } })).etat), jour - 1, 20);
    const [a, b] = [attendre(sec), attendre(puits)].map((e) => ({ minutes: e.simulation!.usure!.feu!.minutes, etat: S.etatToit(e, e.maisons[0]!.id)!.etat }));
    expect(b!.minutes).toBeLessThanOrEqual(a!.minutes);
    expect(b!.minutes).toBe(30);
    expect(b!.etat).toBeGreaterThanOrEqual(a!.etat);
  });
});
