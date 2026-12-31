import { describe, expect, it, vi } from 'vitest';
import { domaine } from '../../src/jeu/banc/domaine';
import { avecSim, batiTout, batirPiece, donner, engager } from '../../src/jeu/banc/ferme';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { detacher, placeDeBete } from '../../src/simulation/attelage';
import { chercherChemin } from '../../src/simulation/chemin';
import { coutCase, grilleDe } from '../../src/simulation/grille';
import { MARCHE } from '../../src/simulation/donnees/travaux';
import { PLACE, TRAIN } from '../../src/simulation/donnees/attelage';
import { fermer, mettre, ouvrir } from '../../src/simulation/monde';
import { brancher, ok } from './joueur';
import { verifierComptes } from './verifier';

/** Décision du créateur : une bête menée ou qui attend ne se tient jamais sur un tas, un objet, un champ ni dans un chantier ; elle se range à côté. */
brancher();
S.lecturesSeveres(true);
vi.setConfig({ testTimeout: 180_000 });

const relue = (e: EtatJeu): EtatJeu => ok(M.deserialiser(M.serialiser(e)) as { ok: true; etat: EtatJeu }).etat;
type P = { x: number; y: number };
/** Des tas côte à côte, deux réserves, un champ, une maison, un transporteur et son âne. */
function transport(graine: number, tas = true): { e: EtatJeu; p: (x: number, y: number) => P } {
  const d = domaine({ graine });
  const p = (x: number, y: number): P => ({ x: d.o.x + x, y: d.o.y + y });
  let e = ok(S.activerAttelage(d.e)).etat;
  for (const [type, x, y] of [['bucher', 6, 14], ['tas_pierres', 10, 14]] as const) e = ok(M.poserExterieur(e, { type, point: p(x, y) })).etat;
  e = batiTout(e);
  if (tas) for (const [r, q, x, y] of [['bois', 40, 31, 30], ['bois', 40, 32.4, 30], ['bois', 40, 31, 31.4], ['pierre', 40, 27, 31], ['pierre', 40, 28.4, 31]] as const) e = donner(e, r, q, p(x, y));
  return { e: engager(donner(e, 'pain', 200, p(9, 9)), 'transporteur', p(12, 12)), p };
}
const tasDe = (e: EtatJeu): readonly S.Stock[] => e.simulation!.stocks.filter((s) => s.genre === 'sol' && !s.charrette && Object.values(s.contenu).some((q) => q! > 0));

describe('l’âne et les tas', () => {
  it('dix mille instants de transport : jamais arrêtée ni laissée sur un tas, jamais un saut, et le bois rentre', () => {
    let [instants, menes] = [0, 0];
    for (const graine of [1, 5, 34]) {
      let { e } = transport(graine);
      const bois = (x: EtatJeu): number => x.simulation!.stocks.filter((s) => s.genre === 'reserve' && !s.baluchon).reduce((n, s) => n + (s.contenu.bois ?? 0), 0);
      const vues = new Map<string, { x: number; y: number; dessous: number }>();
      for (let i = 0; i < 1200; i++) {
        // Entre deux minutes aussi, vingt images par minute : c'est ce que l'on voit.
        for (let k = 0; k < 20; k += e.simulation!.attelage!.betes.some((b) => b.meneur || b.va) ? 1 : 20) {
          const x = { ...e, horloge: { ...e.horloge, heure: e.horloge.heure + k / 1200 } };
          for (const b of S.attelage(x)!.betes) {
            instants++;
            if (b.meneur) menes++;
            const avant = vues.get(b.id);
            // Une image : 0,07 m à son pas ; prise ou lâchée, elle passe à droite ou à gauche de la longe.
            if (avant) expect(Math.hypot(b.x - avant.x, b.y - avant.y), `pays ${graine}, minute ${i}, image ${k}`).toBeLessThan(0.5);
            const surTas = b.allure === 'arret' && tasDe(e).some((s) => Math.hypot(s.x - b.x, s.y - b.y) < 0.85);
            // À l'arrêt sur un tas : le temps d'une minute, pas plus.
            const dessous = surTas ? (avant?.dessous ?? 0) + 1 : 0;
            expect(dessous, `pays ${graine}, minute ${i}`).toBeLessThan(41);
            vues.set(b.id, { x: b.x, y: b.y, dessous });
          }
        }
        const avant = e.simulation!.attelage!.betes;
        e = S.avancer(e, 1 / 60);
        // Jamais plus que son pas, dans la partie elle-même.
        e.simulation!.attelage!.betes.forEach((b, k) => expect(Math.hypot(b.x - avant[k]!.x, b.y - avant[k]!.y), `pays ${graine}, minute ${i}`).toBeLessThanOrEqual(TRAIN.pas + 1e-9));
      }
      expect(bois(e)).toBeGreaterThan(30);
      verifierComptes(e);
    }
    expect(instants).toBeGreaterThan(10_000);
    expect(menes).toBeGreaterThan(500);
  });
  it.each([
    ['un tas', (e: EtatJeu, b: P) => donner(donner(e, 'bois', 40, b), 'bois', 40, { x: b.x + 1.2, y: b.y })],
    ['un champ semé', (e: EtatJeu, b: P) => ok(S.creerChamp(e, Array.from({ length: 25 }, (_, i) => ({ x: Math.floor(b.x) - 2 + (i % 5), y: Math.floor(b.y) - 2 + Math.floor(i / 5) })), 'legumes')).etat],
    ['un chantier', (e: EtatJeu, b: P) => batirPiece(e, { x: Math.floor(b.x) - 2, y: Math.floor(b.y) - 2 }, { x: Math.floor(b.x) + 3, y: Math.floor(b.y) + 3 })],
  ] as const)('lâchée sur %s : elle attend à côté, sur du sol libre', (_nom, dessous) => {
    const { e: e0, p } = transport(1);
    const la = p(20, 28);
    let e = dessous(e0, la);
    const id = e.simulation!.attelage!.betes[0]!.id;
    e = avecSim(e, { attelage: { ...e.simulation!.attelage!, betes: e.simulation!.attelage!.betes.map((b) => ({ ...b, ...la, meneur: 'joueur' })) }, personnes: e.simulation!.personnes.map((q) => (q.id === 'joueur' ? { ...q, x: la.x + 1.6, y: la.y, chemin: [], mene: { bete: id, avec: 'bat' } } : q)) });
    const m = ouvrir(e);
    expect(placeDeBete(m, la, id)).toBe(false);
    const lui = detacher(m, m.sim.personnes.find((q) => q.id === 'joueur')!);
    expect(lui.mene).toBeUndefined();
    mettre(m.sim.personnes, 0, lui);
    // Rien ne bouge au moment où il la lâche ; puis elle y marche.
    expect(m.sim.attelage!.betes[0]).toMatchObject(la);
    let x = fermer(m);
    expect(relue(x).simulation!.attelage).toEqual(x.simulation!.attelage);
    let avant = x.simulation!.attelage!.betes[0]!;
    for (let i = 0; i < 30 && avant.va; i++) {
      x = S.avancer(x, 1 / 60);
      const b = x.simulation!.attelage!.betes[0]!;
      expect(Math.hypot(b.x - avant.x, b.y - avant.y)).toBeLessThanOrEqual(TRAIN.pas + 1e-9);
      avant = b;
    }
    expect(avant.va).toBeUndefined();
    expect(placeDeBete(ouvrir(x), avant, id)).toBe(true);
    expect(Math.hypot(avant.x - la.x, avant.y - la.y)).toBeLessThan(8);
  });
  it('pas de sol libre là où il va : elle s’arrête un peu avant, il finit à pied, et tout rentre', () => {
    const { e: e0, p } = transport(1, false);
    // Un seul gros tas, au milieu d'un petit champ semé ; et de la place pour le ranger.
    let e = e0;
    for (const y of [19, 24]) e = batiTout(ok(M.poserExterieur(e, { type: 'bucher', point: p(6, y) })).etat);
    e = ok(S.creerChamp(e, Array.from({ length: 49 }, (_, i) => ({ x: Math.floor(p(28, 26).x) + (i % 7), y: Math.floor(p(28, 26).y) + Math.floor(i / 7) })), 'legumes')).etat;
    e = avecSim(e, { parcelles: e.simulation!.parcelles.map((c) => ({ ...c, phase: 'semee' as never, croissance: 0.2 })) });
    e = donner(e, 'bois', 60, p(31.5, 29.5));
    const champ = new Set(e.simulation!.parcelles[0]!.cases.map((c) => `${c.x},${c.y}`));
    let [avant, arrets] = [0, 0];
    for (let i = 0; i < 30 * 60; i++) {
      e = S.avancer(e, 1 / 60);
      for (const b of S.attelage(e)!.betes) {
        const lui = e.simulation!.personnes.find((q) => q.id === b.meneur);
        if (!lui || lui.chemin.length || b.allure !== 'arret') continue;
        arrets++;
        expect(champ.has(`${Math.floor(b.x)},${Math.floor(b.y)}`), `minute ${i}`).toBe(false);
        const loin = Math.hypot(lui.x - b.x, lui.y - b.y);
        expect(loin).toBeLessThan(PLACE.avant + 2.5);
        if (loin > PLACE.longe + 0.5) avant++;
      }
    }
    expect(arrets).toBeGreaterThan(10);
    expect(avant).toBeGreaterThan(0);
    expect(e.simulation!.stocks.filter((s) => s.genre === 'reserve' && !s.baluchon).reduce((n, s) => n + (s.contenu.bois ?? 0), 0)).toBeGreaterThan(80);
    verifierComptes(e);
  });
  it('sur du sol libre, elle ne bouge pas d’un pas quand on la lâche', () => {
    const { e: e0, p } = transport(1);
    const la = p(20, 28);
    const id = e0.simulation!.attelage!.betes[0]!.id;
    const e = avecSim(e0, { attelage: { ...e0.simulation!.attelage!, betes: e0.simulation!.attelage!.betes.map((b) => ({ ...b, ...la, meneur: 'joueur' })) }, personnes: e0.simulation!.personnes.map((q) => (q.id === 'joueur' ? { ...q, x: la.x + 1.6, y: la.y, chemin: [], mene: { bete: id, avec: 'bat' } } : q)) });
    const m = ouvrir(e);
    detacher(m, m.sim.personnes.find((q) => q.id === 'joueur')!);
    expect(m.sim.attelage!.betes[0]).toMatchObject(la);
  });
});

describe('avec une bête, on prend les chemins', () => {
  const o = domaine({ graine: 1 });
  const [a, b] = [{ x: o.o.x + 3.5, y: o.o.y + 32.5 }, { x: o.o.x + 33.5, y: o.o.y + 32.5 }];
  /** Un chemin de terre battue, parallèle au trajet, à `k` mètres de côté. */
  const route = (k: number): EtatJeu => batiTout(ok(M.peindreSol(o.e, Array.from({ length: 240 }, (_, i) => ({ x: (o.o.x + 3) * 2 + (i % 60), y: (o.o.y + 32 - k) * 2 + Math.floor(i / 60) })), 'terre_battue')).etat);
  const trajet = (e: EtatJeu, chemins: boolean): { part: number; metres: number; champ: number } => {
    const g = grilleDe(e);
    const l = chercherChemin(g, a, { ...b, portee: 0.8 }, () => true, 0, { chemins }).points!;
    const r = { part: 0, metres: 0, champ: 0 };
    l.reduce((p: P, q) => {
      const n = Math.hypot(q.x - p.x, q.y - p.y);
      for (let i = 0; i < 40; i++) { const c = coutCase(g, Math.floor(p.x + ((q.x - p.x) * (i + 0.5)) / 40), Math.floor(p.y + ((q.y - p.y) * (i + 0.5)) / 40)); r.metres += n / 40; if (c < 0.99) r.part += n / 40; if (Math.abs(c - MARCHE.champ) < 0.03) r.champ += n / 40; }
      return q;
    }, a);
    return { ...r, part: r.part / r.metres };
  };
  it('un chemin à six mètres vaut le détour ; à quatorze, non', () => {
    expect(trajet(route(6), false).part).toBe(0);
    const t = trajet(route(6), true);
    expect(t.part).toBeGreaterThan(0.4);
    expect(t.metres).toBeLessThan(36);
    expect(trajet(route(14), true).part).toBe(0);
  });
  it('elle fait le tour d’un champ semé', () => {
    const e0 = ok(S.creerChamp(o.e, Array.from({ length: 80 }, (_, i) => ({ x: o.o.x + 14 + (i % 8), y: o.o.y + 26 + Math.floor(i / 8) })), 'legumes')).etat;
    const e = avecSim(e0, { parcelles: e0.simulation!.parcelles.map((c) => ({ ...c, phase: 'semee' as never, croissance: 0.2 })) });
    expect(trajet(e, false).champ).toBeGreaterThan(2);
    expect(trajet(e, true).champ).toBeLessThan(1);
  });
  it('sans bête, le même trajet qu’avant, au même point', () => {
    const e = route(6);
    const g = grilleDe(e);
    expect(chercherChemin(g, a, { ...b, portee: 0.8 }, () => true, 0, { chemins: false }).points).toEqual(chercherChemin(g, a, { ...b, portee: 0.8 }).points);
  });
});
