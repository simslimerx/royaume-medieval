import { describe, expect, it, vi } from 'vitest';
import { domaine } from '../../src/jeu/banc/domaine';
import { avecSim, batiTout, batirPiece, donner, engager } from '../../src/jeu/banc/ferme';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { cloture, degage, detacher, encombre, placeDeBete, rangerLesBetes, trainer } from '../../src/simulation/attelage';
import { chercherChemin } from '../../src/simulation/chemin';
import { marcher } from '../../src/simulation/familles';
import { rejoindre } from '../../src/simulation/gens';
import { planifier } from '../../src/simulation/promenade';
import { rejoindreEnVisite } from '../../src/simulation/visites';
import { avecPortails } from '../../src/modele/portails';
import { caseLibre, coutCase, coutEn, grilleDe, voieLibre } from '../../src/simulation/grille';
import { MARCHE } from '../../src/simulation/donnees/travaux';
import { PLACE, TRAIN } from '../../src/simulation/donnees/attelage';
import { fermer, mettre, ouvrir } from '../../src/simulation/monde';
import { paysDeChasse } from '../../src/jeu/banc/chasse';
import { batirPonts } from '../../src/modele/tabliers';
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
        if (loin > PLACE.longe + 0.5) avant++;
      }
    }
    expect(arrets).toBeGreaterThan(10);
    expect(avant).toBeGreaterThan(0);
    expect(e.simulation!.stocks.filter((s) => s.genre === 'reserve' && !s.baluchon).reduce((n, s) => n + (s.contenu.bois ?? 0), 0)).toBeGreaterThan(80);
    verifierComptes(e);
  });
  it('une cour encombrée : elle attend à l’entrée, aussi loin qu’il faut ; un tas seul n’en fait pas une', () => {
    const { e: e1, p } = transport(1, false);
    let e0 = e1;
    for (const y of [19, 24]) e0 = batiTout(ok(M.poserExterieur(e0, { type: 'bucher', point: p(6, y) })).etat);
    const seul = donner(e0, 'bois', 60, p(30, 29));
    // Trente-six tas de bois, serrés, à quatre endroits : l'ordre des voyages change de l'un à l'autre.
    const cours = [[26, 25], [25, 27], [28, 24], [30, 26]].map(([x, y]) => {
      let cour = e0;
      for (let i = 0; i < 36; i++) cour = donner(cour, 'bois', 3, p(x! + (i % 6) * 1.4, y! + Math.floor(i / 6) * 1.4));
      return cour;
    });
    const plusLoin = (e: EtatJeu, heures: number): number => {
      let max = 0;
      const vues = new Map<string, P & { encombre: boolean }>();
      for (let i = 0; i < heures * 60; i++) {
        e = S.avancer(e, 1 / 60);
        for (const b of e.simulation!.attelage!.betes) {
          // Arrêtée, jamais là où c'était déjà encombré quand elle y est venue ; un tas posé près d'elle pendant qu'elle attend ne compte pas.
          const avant = vues.get(b.id);
          const la = avant?.x === b.x && avant.y === b.y ? avant : { x: b.x, y: b.y, encombre: encombre(ouvrir(e), b) };
          if (b.meneur && la === avant && la.encombre) expect(encombre(ouvrir(e), b), `minute ${i}`).toBe(false);
          vues.set(b.id, la);
          const lui = e.simulation!.personnes.find((q) => q.id === b.meneur);
          if (lui && !lui.chemin.length && Math.hypot(lui.x - p(30, 29).x, lui.y - p(30, 29).y) < 7) max = Math.max(max, Math.hypot(lui.x - b.x, lui.y - b.y));
          // Jamais au milieu des tas.
          if (lui) expect(e.simulation!.stocks.filter((s) => s.genre === 'sol' && Object.values(s.contenu).some((q) => q! > 0) && Math.hypot(s.x - b.x, s.y - b.y) < 1.9).length, `minute ${i}`).toBeLessThan(5);
        }
      }
      return max;
    };
    expect(plusLoin(seul, 12)).toBeLessThan(PLACE.detendue);
    expect(Math.max(...cours.map((e) => plusLoin(e, 30)))).toBeGreaterThan(3);
  });
  it('une cour serrée où tout se range : jamais arrêtée dedans, même s’il y a une petite place libre au milieu', () => {
    for (const graine of [1, 5]) {
      const d = domaine({ graine });
      const p = (x: number, y: number): P => ({ x: d.o.x + x, y: d.o.y + y });
      let e = ok(S.activerAttelage(d.e)).etat;
      for (let i = 0; i < 12; i++) { const r = M.poserExterieur(e, { type: 'bucher', point: p(3 + (i % 3) * 3, 11 + Math.floor(i / 3) * 2.6) }); if (r.ok) e = r.etat; }
      for (const [type, x, y] of [['tas_pierres', 12, 12], ['tas_pierres', 12, 16]] as const) { const r = M.poserExterieur(e, { type, point: p(x, y) }); if (r.ok) e = r.etat; }
      e = batiTout(e);
      for (let i = 0; i < 12; i++) e = donner(e, 'bois', 60, p(28 + (i % 3) * 5, 14 + (i >> 2) * 6));
      e = engager(donner(e, 'pain', 400, p(9, 9)), 'transporteur', p(12, 22));
      const { id } = e.simulation!.attelage!.betes[0]!;
      e = avecSim(e, { personnes: e.simulation!.personnes.map((q) => (q.vocation === 'transporteur' ? { ...q, confie: { bete: id } } : q)) });
      let [menes, attend, dedans] = [0, 0, 0];
      for (let i = 0; i < 3 * 1440; i++) {
        e = S.avancer(e, 1 / 60);
        const b = e.simulation!.attelage!.betes[0]!;
        const lui = e.simulation!.personnes.find((q) => q.mene?.bete === id && q.id === b.meneur);
        if (!lui) continue;
        menes++;
        if (Math.hypot(lui.x - b.x, lui.y - b.y) > PLACE.detendue) attend++;
        // Près des bûchers seulement : au loin, des tas de bois se touchent aussi.
        // En ressortant avec lui, elle peut frôler un coin, une minute ou deux.
        dedans = b.x < p(16, 0).x && encombre(ouvrir(e), b) ? dedans + 1 : 0;
        expect(dedans, `pays ${graine}, minute ${i}`).toBeLessThan(lui.chemin.length ? 3 : 1);
      }
      expect(menes).toBeGreaterThan(500);
      expect(attend).toBeGreaterThan(100);
      verifierComptes(e);
    }
  });
  it.each(['bat', 'charrette'] as const)('des réserves entourées de bacs de fleurs (%s) : la bête s’arrête à l’ouverture, et n’est jamais attelée d’un saut', (avec) => {
    for (const graine of [2, 7]) {
      const d = domaine({ graine });
      const p = (x: number, y: number): P => ({ x: d.o.x + x, y: d.o.y + y });
      let e = ok(S.activerAttelage(d.e)).etat;
      const poser = (type: string, x: number, y: number): void => { const r = M.poserExterieur(e, { type, point: p(x, y) }); if (r.ok) e = r.etat; };
      for (const [x, y] of [[6, 14], [6, 18], [10, 14], [10, 18]] as const) poser('bucher', x, y);
      const [x0, y0, x1, y1] = [2.5, 10.5, 14, 22];
      for (let t = 0; t <= x1 - x0; t += 1.7) for (const y of [y0, y1]) poser('bac_fleurs', x0 + t, y);
      // Une seule ouverture, à l'est.
      for (let t = 1.7; t < y1 - y0; t += 1.7) { poser('bac_fleurs', x0, y0 + t); if (Math.abs(y0 + t - 16.5) > 0.85) poser('bac_fleurs', x1, y0 + t); }
      e = batiTout(e);
      for (const [x, y] of [[28, 14], [34, 14], [28, 22], [34, 22]] as const) e = donner(e, 'bois', 60, p(x, y));
      e = engager(donner(e, 'pain', 400, p(9, 9)), 'transporteur', p(17, 17));
      const a = e.simulation!.attelage!;
      const { id } = a.betes[0]!;
      const charrette = avec === 'charrette' ? 'charrette-901' : undefined;
      e = avecSim(e, {
        ...(charrette && { attelage: { ...a, charrettes: [...a.charrettes, { ...p(20, 20), id: charrette, angle: 0 }] } }),
        personnes: e.simulation!.personnes.map((q) => (q.vocation === 'transporteur' ? { ...q, confie: { bete: id, ...(charrette && { charrette }) } } : { ...q, autonome: false })),
      });
      let menes = 0;
      for (let i = 0; i < 2 * 1440; i++) {
        const avant = e.simulation!.attelage!.betes[0]!;
        e = S.avancer(e, 1 / 60);
        const b = e.simulation!.attelage!.betes[0]!;
        expect(Math.hypot(b.x - avant.x, b.y - avant.y), `pays ${graine}, minute ${i}`).toBeLessThan(1.6);
        if (!b.meneur) continue;
        menes++;
        // L'ouverture elle-même : un demi-mètre de part et d'autre de la ligne des bacs.
        expect(b.x > p(x0, 0).x + 0.5 && b.x < p(x1, 0).x - 0.5 && b.y > p(0, y0).y + 0.5 && b.y < p(0, y1).y - 0.5, `pays ${graine}, minute ${i}`).toBe(false);
      }
      expect(menes).toBeGreaterThan(300);
      verifierComptes(e);
    }
  });
  it('la charrette aussi : menée à un tas, elle s’arrête avant, sans saut', () => {
    const { e: e0, p } = transport(1, false);
    let e = donner(donner(e0, 'pierre', 30, p(24, 28)), 'pierre', 30, p(25.4, 28));
    const a = e.simulation!.attelage!;
    e = avecSim(e, {
      attelage: { ...a, charrettes: [...a.charrettes, { ...p(14, 28), id: 'charrette-901', angle: 0 }], betes: a.betes.map((b) => ({ ...b, ...p(12, 24), piquet: p(12, 24) })) },
      personnes: e.simulation!.personnes.map((q) => ({ ...q, autonome: false, ...(q.id === 'joueur' && { ...p(12, 22), chemin: [] }) })),
    });
    e = ok(S.ordonner(e, 'joueur', { genre: 'conduire', point: p(24.5, 28.6), charretteId: 'charrette-901' }, { file: false })).etat;
    let roule = 0;
    for (let i = 0; i < 6 * 60 && e.simulation!.personnes[0]!.ordres.length; i++) {
      const avant = e.simulation!.attelage!.charrettes.find((c) => c.id === 'charrette-901')!;
      e = S.avancer(e, 1 / 60);
      const c = e.simulation!.attelage!.charrettes.find((x) => x.id === 'charrette-901')!;
      const l = Math.hypot(c.x - avant.x, c.y - avant.y);
      if (l > 0) roule++;
      expect(l, `minute ${i}`).toBeLessThan(TRAIN.pas + 0.1);
    }
    expect(e.simulation!.personnes[0]!.ordres).toEqual([]);
    expect(roule).toBeGreaterThan(5);
    const c = e.simulation!.attelage!.charrettes.find((x) => x.id === 'charrette-901')!;
    for (const s of tasDe(e)) for (const x of [c, e.simulation!.attelage!.betes[0]!]) expect(Math.hypot(s.x - x.x, s.y - x.y)).toBeGreaterThan(1.2);
    expect(Math.hypot(c.x - p(24.5, 0).x, c.y - p(0, 28.6).y)).toBeLessThan(9);
  });
  it('un tas posé sur elle pendant qu’elle attend : elle part dès la minute suivante', () => {
    const { e: e0, p } = transport(1, false);
    const la = p(20, 28);
    const a = e0.simulation!.attelage!;
    const e = avecSim(e0, { attelage: { ...a, betes: a.betes.map((b) => ({ ...b, ...la, piquet: la })) }, personnes: e0.simulation!.personnes.map((q) => ({ ...q, autonome: false })) });
    const calme = S.avancer(e, 1 / 60).simulation!.attelage!.betes[0]!;
    expect(calme).toMatchObject(la);
    expect(calme.va).toBeUndefined();
    let x = S.avancer(donner(e, 'bois', 20, la), 1 / 60);
    expect(x.simulation!.attelage!.betes[0]!.va).toBeDefined();
    for (let i = 0; i < 15; i++) x = S.avancer(x, 1 / 60);
    expect(placeDeBete(ouvrir(x), x.simulation!.attelage!.betes[0]!, a.betes[0]!.id)).toBe(true);
  });
  it('lâchée loin de lui pendant qu’il est dans une maison : on ne la pose pas dedans', () => {
    const { e: e0, p } = transport(1, false);
    const e1 = batiTout(batirPiece(e0, { x: Math.floor(p(18, 26).x), y: Math.floor(p(18, 26).y) }, { x: Math.floor(p(23, 31).x), y: Math.floor(p(23, 31).y) }));
    const lui = { x: Math.floor(p(20, 28).x) + 0.5, y: Math.floor(p(20, 28).y) + 0.5 };
    expect(M.lieuSous(e1, lui)).toBe('dedans');
    const a = e1.simulation!.attelage!;
    // À l'araire, trop loin de lui pour rester où elle est.
    const e = avecSim(e1, { attelage: { ...a, betes: a.betes.map((b) => ({ ...b, ...p(5, 28), meneur: 'joueur' })) }, personnes: e1.simulation!.personnes.map((q) => (q.id === 'joueur' ? { ...q, ...lui, chemin: [], mene: { bete: a.betes[0]!.id, avec: 'araire' } } : q)) });
    const m = ouvrir(e);
    detacher(m, m.sim.personnes.find((q) => q.id === 'joueur')!);
    const b = m.sim.attelage!.betes[0]!;
    expect(M.lieuSous(e1, b)).not.toBe('dedans');
    expect(Math.hypot(b.x - lui.x, b.y - lui.y)).toBeLessThan(12);
  });
  it('fermée ou non, dégagée ou non : la réponse ne dépend que du terrain, jamais de l’ordre des questions', () => {
    const d = domaine({ graine: 2 });
    const p = (x: number, y: number): P => ({ x: d.o.x + x, y: d.o.y + y });
    // Vingt-huit mètres de côté : du bord à l'autre bout, plus de trente ; du milieu, moins.
    const tour = [p(4, 4), p(32, 4), p(32, 32), p(4, 32), p(4, 4)];
    const e0 = ok(S.activerAttelage(d.e)).etat;
    let e = batiTout({ ...e0, traces: [...e0.traces, avecPortails({ id: 'trace-9010', type: 'palissade', modele: 0, graine: 3, ferme: true, trace: tour }, [{ id: 'portail-9010', ou: 14, largeur: 2, modele: 0 }])] });
    for (let i = 0; i < 40; i++) e = donner(e, 'bois', 3, p(8 + (i % 8) * 1.4, 10 + Math.floor(i / 8) * 1.4));
    const points = [p(18, 18), p(5.5, 5.5), p(30.5, 30.5), p(5.5, 30.5), p(13, 13), p(26, 9), p(1, 18), p(36, 18), p(22, 24)];
    // Une grille neuve, sans mémoire, à chaque ordre.
    const reponses = (ordre: readonly number[], quoi: typeof cloture): boolean[] => {
      const m = ouvrir(donner({ ...e }, 'pierre', 1, p(38, 38)));
      const r = points.map(() => false);
      for (const i of ordre) r[i] = quoi(m, points[i]!);
      return r;
    };
    const aller = points.map((_, i) => i);
    for (const quoi of [cloture, degage]) {
      const seules = aller.map((i) => reponses([i], quoi)[i]);
      for (const ordre of [aller, [...aller].reverse(), [4, 0, 8, 1, 5, 2, 7, 3, 6]]) expect(reponses(ordre, quoi), ordre.join()).toEqual(seules);
    }
    // Tout l'intérieur est fermé, tout l'extérieur ne l'est pas.
    expect(reponses(aller, cloture)).toEqual([true, true, true, true, true, true, false, false, true]);
  });
  it('un pré entouré d’eau : fermé, avec un pont comme sans ; comblé d’un côté, non', () => {
    const d = domaine({ graine: 2 });
    const o = { x: Math.floor(d.o.x) + 10, y: Math.floor(d.o.y) + 10 };
    const e0 = ok(S.activerTerrassement(ok(S.activerAttelage(d.e)).etat)).etat;
    const tour: { x: number; y: number }[] = [];
    // Des douves de deux mètres : elles ne s'enjambent pas.
    for (let i = 0; i < 18; i++) for (const [x, y] of [[i, 0], [i, 17], [0, i], [17, i], [i, 1], [i, 16], [1, i], [16, i]] as const) if (!tour.some((c) => c.x === o.x + x && c.y === o.y + y)) tour.push({ x: o.x + x, y: o.y + y });
    const creuser = (cases: typeof tour): EtatJeu => avecSim(e0, { terrassement: { ...e0.simulation!.terrassement!, canaux: cases.map((c) => ({ ...c, depuis: e0.simulation!.pas - 40_000 })) } });
    const [milieu, dehors] = [{ x: o.x + 9.5, y: o.y + 9.5 }, { x: o.x + 30.5, y: o.y + 9.5 }];
    const ferme = (e: EtatJeu): [boolean, boolean] => { const m = ouvrir(e); return [cloture(m, milieu), cloture(m, dehors)]; };
    const seul = creuser(tour);
    expect(ferme(seul)).toEqual([true, false]);
    const pont = batirPonts(seul, [{ a: { x: o.x + 14.5, y: o.y + 9 }, b: { x: o.x + 19.5, y: o.y + 9 } }], 2, 'bois').etat;
    const fini = batiTout(pont);
    // On y passe bien : ce n'est pas un pont pour rire.
    expect(chercherChemin(grilleDe(fini), dehors, { ...milieu, portee: 1 }).points).not.toBeNull();
    expect(chercherChemin(grilleDe(seul), dehors, { ...milieu, portee: 1 }).points).toBeNull();
    expect(ferme(fini)).toEqual([true, false]);
    expect(ferme(creuser(tour.filter((c) => c.x < o.x + 16 || c.y !== o.y + 9)))).toEqual([false, false]);
    // Un canal d'un mètre s'enjambe : il ne ferme rien.
    expect(ferme(creuser(tour.filter((c) => c.x === o.x || c.y === o.y || c.x === o.x + 17 || c.y === o.y + 17)))).toEqual([false, false]);
  });
  describe('une cour close de piquets, encombrée', () => {
    /** Quatre bûchers et des bacs de fleurs, une clôture autour ; un portail, ou une trouée de deux mètres. */
    const enclos = (graine: number, entree: 'portail' | 'trouee', tas: readonly (readonly [number, number])[] = [[27, 14], [33, 14], [27, 20], [33, 20]]): { e: EtatJeu; dedans: (q: P) => boolean } => {
      const d = domaine({ graine });
      const p = (x: number, y: number): P => ({ x: d.o.x + x, y: d.o.y + y });
      let e = ok(S.activerAttelage(d.e)).etat;
      const reserves = [[5, 14], [5, 19], [11, 14], [11, 19]] as const;
      for (const [x, y] of reserves) e = ok(M.poserExterieur(e, { type: 'bucher', point: p(x, y) })).etat;
      for (let y = 11.5; y < 22; y += 1.7) for (let x = 1.5; x < 14; x += 1.7) {
        if (reserves.some(([u, v]) => Math.hypot(u - x, v - y) < 2) || (x > 11.5 && Math.abs(y - 16.5) < 1.2)) continue;
        const r = M.poserExterieur(e, { type: 'bac_fleurs', point: p(x, y) });
        if (r.ok) e = r.etat;
      }
      const tour = [p(15, 17.5), p(15, 23), p(-0.5, 23), p(-0.5, 10.5), p(15, 10.5), p(15, 15.5)];
      e = ok(M.creerTraceObjet(e, { type: 'cloture_piquets', points: entree === 'portail' ? [...tour, tour[0]!] : tour })).etat;
      if (entree === 'portail') e = ok(M.poserPortail(e, { traceId: e.traces.at(-1)!.id, ou: p(15, 16.5) })).etat;
      e = batiTout(e);
      for (const [x, y] of tas) e = donner(e, 'bois', 40, p(x, y));
      e = engager(donner(e, 'pain', 400, p(20, 9)), 'transporteur', p(18, 16));
      const { id } = e.simulation!.attelage!.betes[0]!;
      e = avecSim(e, { personnes: e.simulation!.personnes.map((q) => (q.vocation === 'transporteur' ? { ...q, confie: { bete: id } } : { ...q, autonome: false })) });
      return { e, dedans: (q) => q.x > p(0, 0).x && q.x < p(14.5, 0).x && q.y > p(0, 11).y && q.y < p(0, 22.5).y };
    };
    /** Deux jours : ses arrêts dedans, ses entrées, et les voyages de son meneur dans la cour, la bête à la main. */
    const vivre = (graine: number, entree: 'portail' | 'trouee'): { arrets: number; entrees: number; voyages: number; oisive: number; bois: number } => {
      const { e: e0, dedans } = enclos(graine, entree);
      let e = e0;
      const r = { arrets: 0, entrees: 0, voyages: 0, oisive: 0, bois: 0 };
      let [elle, lui] = [false, false];
      for (let i = 0; i < 2 * 1440; i++) {
        e = S.avancer(e, 1 / 60);
        const b = e.simulation!.attelage!.betes[0]!;
        const q = e.simulation!.personnes.find((x) => x.id === b.meneur && x.mene?.bete === b.id);
        if (!q) continue;
        const [la, ici] = [dedans(b), dedans(q)];
        if (la && !elle) r.entrees++;
        if (ici && !lui) r.voyages++;
        [elle, lui] = [la, ici];
        if (!la || q.chemin.length) continue;
        r.arrets++;
        // À l'arrêt dedans : sur du sol libre, et seulement le temps de décharger.
        expect(tasDe(e).some((s) => Math.hypot(s.x - b.x, s.y - b.y) < PLACE.sous), `pays ${graine}, minute ${i}`).toBe(false);
        if (q.activite.genre !== 'porter' && !(q.activite.genre === 'oisif' && q.activite.reste !== undefined)) r.oisive++;
      }
      r.bois = e.simulation!.stocks.filter((s) => s.genre === 'reserve' && !s.baluchon).reduce((n, s) => n + (s.contenu.bois ?? 0), 0);
      verifierComptes(e);
      return r;
    };
    it.each([2, 7])('fermée, avec un portail : elle entre décharger, et repart avec lui (pays %i)', (graine) => {
      const r = vivre(graine, 'portail');
      expect(r.voyages).toBeGreaterThan(1);
      expect(r.arrets).toBeGreaterThan(0);
      expect(r.oisive).toBe(0);
      // Une entrée par voyage, pas davantage.
      expect(r.entrees).toBeLessThanOrEqual(r.voyages);
      expect(r.bois).toBeGreaterThan(100);
    });
    it('une partie rouverte se joue comme la partie d’un trait', () => {
      let trait = enclos(2, 'portail').e;
      let rouverte = trait;
      for (let i = 0; i < 24; i++) { trait = S.avancer(trait, 1); rouverte = S.avancer(relue(rouverte), 1); }
      expect(trait.simulation!.attelage!.betes[0]).not.toEqual(enclos(2, 'portail').e.simulation!.attelage!.betes[0]);
      expect(relue(rouverte)).toEqual(relue(trait));
    });
    it('des tas juste devant le portail : elle attend de son côté à lui, pas dedans', () => {
      const { e: e0, dedans } = enclos(2, 'portail', [[17.5, 15], [17.5, 18], [19.5, 16.5], [21, 14], [21, 19]]);
      let e = e0;
      let [charges, derriere] = [0, 0];
      for (let i = 0; i < 2 * 1440; i++) {
        e = S.avancer(e, 1 / 60);
        const b = e.simulation!.attelage!.betes[0]!;
        const q = e.simulation!.personnes.find((x) => x.id === b.meneur && x.mene?.bete === b.id);
        if (!q || q.chemin.length || dedans(q)) continue;
        charges++;
        if (dedans(b)) derriere++;
      }
      expect(charges).toBeGreaterThan(20);
      expect(derriere).toBe(0);
    });
    it('arrêtée contre une réserve, tous les tas devant le portail : elle sort avec lui, elle ne l’attend pas dedans', () => {
      // Tous les tas entre 1,3 et 4,3 m devant l'ouverture.
      const { e, dedans } = enclos(2, 'portail', Array.from({ length: 15 }, (_, i) => [16.3 + (i % 3) * 1.5, 13.9 + Math.floor(i / 3) * 1.3] as const));
      const g = grilleDe(e);
      const { o } = domaine({ graine: 2 });
      const but = { x: o.x + 17.5, y: o.y + 16.5, portee: 0.8 };
      const { id } = e.simulation!.attelage!.betes[0]!;
      let essais = 0;
      for (const reserve of e.exterieurs.filter((x) => x.type === 'bucher')) for (const [dx, dy] of [[0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5], [0.9, 0]] as const) {
        const la = { x: reserve.x + dx, y: reserve.y + dy };
        // Une case où l'on ne marche pas : le bord de la réserve.
        const lui = coutEn(g, la) ? null : caseLibre(g, { x: la.x + 1.4, y: la.y - 0.6 }, 2);
        const chemin = lui && chercherChemin(g, lui, but, () => true, 0, { presse: true }).points;
        if (!chemin) continue;
        essais++;
        const m = ouvrir(avecSim(e, { attelage: { ...e.simulation!.attelage!, betes: e.simulation!.attelage!.betes.map((b) => ({ ...b, ...la, angle: 0, meneur: 'joueur' })) } }));
        let p = { ...m.sim.personnes[0]!, ...lui, chemin, mene: { bete: id, avec: 'bat' as const } } as S.Personne;
        // Il marche d'un demi-mètre par minute jusqu'aux tas, puis y reste une heure à charger.
        for (let i = 0; i < 160; i++) {
          const avant = p;
          let [reste, ici, ch] = [0.46, { x: p.x, y: p.y }, [...p.chemin]];
          while (reste > 0 && ch.length) {
            const n = Math.hypot(ch[0]!.x - ici.x, ch[0]!.y - ici.y);
            const t = Math.min(1, reste / Math.max(n, 1e-9));
            ici = { x: ici.x + (ch[0]!.x - ici.x) * t, y: ici.y + (ch[0]!.y - ici.y) * t };
            reste -= n;
            if (t === 1) ch = ch.slice(1);
          }
          p = { ...p, ...ici, chemin: ch };
          trainer(m, p, avant);
        }
        expect(p.chemin).toEqual([]);
        expect(dedans(m.sim.attelage!.betes[0]!), `bûcher ${reserve.id}, ${dx},${dy}`).toBe(false);
      }
      expect(essais).toBeGreaterThan(4);
    });
    it.each([2, 7])('une trouée de deux mètres : ce n’est plus une cour fermée, elle reste dehors, toujours (pays %i)', (graine) => {
      const r = vivre(graine, 'trouee');
      expect(r.voyages).toBeGreaterThan(1);
      expect(r.entrees).toBe(0);
      expect(r.bois).toBeGreaterThan(100);
    });
  });
  it('attelée à la charrette : elle marche entre les brancards, image par image, sans un saut', () => {
    const d = domaine({ graine: 2 });
    const p = (x: number, y: number): P => ({ x: d.o.x + x, y: d.o.y + y });
    let e = ok(S.activerAttelage(d.e)).etat;
    for (let i = 0; i < 4; i++) e = donner(e, 'pierre', 30, p(30 + (i % 2) * 1.4, 30 + (i > 1 ? 1.4 : 0)));
    const a = e.simulation!.attelage!;
    // Derrière la charrette, du côté opposé aux brancards.
    const b0 = p(10, 29);
    e = avecSim(e, { attelage: { ...a, charrettes: [...a.charrettes, { ...p(18, 26), id: 'charrette-901', angle: Math.PI / 2 }], betes: a.betes.map((b) => ({ ...b, ...b0, piquet: b0 })) } });
    e = ok(S.ordonner(e, 'joueur', { genre: 'conduire', point: p(29, 31), charretteId: 'charrette-901' }, { file: false })).etat;
    let [avant, attelee]: [P | null, boolean] = [null, false];
    for (let i = 0; i < 200; i++) {
      for (let k = 0; k < 10; k++) {
        const b = S.attelage({ ...e, horloge: { ...e.horloge, heure: e.horloge.heure + k / 600 } })!.betes[0]!;
        if (avant) expect(Math.hypot(b.x - avant.x, b.y - avant.y), `minute ${i}, image ${k}`).toBeLessThan(0.5);
        avant = { x: b.x, y: b.y };
        if (b.avec === 'charrette') attelee = true;
      }
      e = S.avancer(e, 1 / 60);
    }
    expect(attelee).toBe(true);
  });
  it('des réserves espacées de quatre mètres ne font pas une cour : elle va jusqu’à côté', () => {
    const d = domaine({ graine: 2 });
    const p = (x: number, y: number): P => ({ x: d.o.x + x, y: d.o.y + y });
    let e = ok(S.activerAttelage(d.e)).etat;
    for (const [type, x, y] of [['bucher', 5, 14], ['bucher', 5, 18], ['bucher', 5, 22], ['tas_pierres', 10, 14], ['tas_pierres', 10, 18]] as const) e = ok(M.poserExterieur(e, { type, point: p(x, y) })).etat;
    e = donner(donner(batiTout(e), 'bois', 80, p(26, 16)), 'pain', 200, p(9, 9));
    e = engager(e, 'transporteur', p(12, 11));
    let [arrets, loin] = [0, 0];
    for (let i = 0; i < 1440; i++) {
      e = S.avancer(e, 1 / 60);
      const b = e.simulation!.attelage!.betes[0]!;
      const lui = e.simulation!.personnes.find((q) => q.id === b.meneur && q.mene?.bete === b.id);
      if (!lui || lui.chemin.length || lui.x > p(15, 0).x) continue;
      arrets++;
      loin = Math.max(loin, Math.hypot(lui.x - b.x, lui.y - b.y));
    }
    expect(arrets).toBeGreaterThan(0);
    expect(loin).toBeLessThan(5);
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

describe('on prend les chemins', () => {
  const o = domaine({ graine: 1 });
  const [a, b] = [{ x: o.o.x + 3.5, y: o.o.y + 32.5 }, { x: o.o.x + 33.5, y: o.o.y + 32.5 }];
  /** Un chemin de terre battue, parallèle au trajet, à `k` mètres de côté. */
  const route = (k: number): EtatJeu => batiTout(ok(M.peindreSol(o.e, Array.from({ length: 240 }, (_, i) => ({ x: (o.o.x + 3) * 2 + (i % 60), y: (o.o.y + 32 - k) * 2 + Math.floor(i / 60) })), 'terre_battue')).etat);
  const trajet = (e: EtatJeu, chemins: boolean): { part: number; metres: number; champ: number } => {
    const g = grilleDe(e);
    const l = chercherChemin(g, a, { ...b, portee: 0.8 }, () => true, 0, { presse: !chemins }).points!;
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
  it('à pied aussi ; qui a faim coupe au plus court', () => {
    const e0 = route(6);
    // Un pas après l'autre : quelle part du trajet il fait sur la terre battue.
    const part = (genre: 'se_deplacer' | 'manger'): number => {
      const m = ouvrir(e0);
      m.budget = 1e6;
      let lui = { ...m.sim.personnes[0]!, ...a, chemin: [], mene: undefined, activite: { genre, etape: 'aller' } } as unknown as S.Personne;
      let [n, sur] = [0, 0];
      for (let i = 0; i < 200; i++) {
        const r = rejoindre(m, lui, { ...b, portee: 0.8 });
        lui = r.p;
        if (r.ou !== 'route') break;
        n++;
        if (coutCase(grilleDe(e0), Math.floor(lui.x), Math.floor(lui.y)) < 0.99) sur++;
      }
      expect(Math.hypot(lui.x - b.x, lui.y - b.y)).toBeLessThan(1);
      return sur / n;
    };
    expect(part('se_deplacer')).toBeGreaterThan(0.4);
    expect(part('manger')).toBe(0);
  });
  it('les familles et les visiteurs aussi, et le personnage envoyé au doigt, qui finit au point touché', () => {
    const e = route(6);
    const m = ouvrir(e);
    m.budget = 1e6;
    const g = grilleDe(e);
    const part = (l: readonly P[]): number => { let [n, sur] = [0, 0]; l.reduce((x, y) => { for (let i = 0; i < 40; i++) { n++; if (coutCase(g, Math.floor(x.x + ((y.x - x.x) * i) / 40), Math.floor(x.y + ((y.y - x.y) * i) / 40)) < 0.99) sur++; } return y; }); return sur / n; };
    expect(part(marcher(m, a, { ...b, portee: 0.8 })!)).toBeGreaterThan(0.3);
    const visiteur = { ...m.sim.personnes[0]!, ...a, chemin: [] } as unknown as S.Personne;
    const parti = rejoindreEnVisite(m, visiteur, { ...b, portee: 0.8 }, (q) => q) as S.Personne;
    expect(part([a, ...parti.chemin])).toBeGreaterThan(0.3);
    const plan = planifier(e, g, a, b, () => true, m.climat);
    let r = plan.next();
    while (!r.done) r = plan.next();
    const points = r.value.points!;
    expect(part([a, ...points])).toBeGreaterThan(0.3);
    expect(Math.hypot(points.at(-1)!.x - b.x, points.at(-1)!.y - b.y)).toBeLessThan(0.05);
  });
  it('elle fait le tour d’un champ semé', () => {
    const e0 = ok(S.creerChamp(o.e, Array.from({ length: 80 }, (_, i) => ({ x: o.o.x + 14 + (i % 8), y: o.o.y + 26 + Math.floor(i / 8) })), 'legumes')).etat;
    const e = avecSim(e0, { parcelles: e0.simulation!.parcelles.map((c) => ({ ...c, phase: 'semee' as never, croissance: 0.2 })) });
    expect(trajet(e, false).champ).toBeGreaterThan(2);
    expect(trajet(e, true).champ).toBeLessThan(1);
  });
});

describe('ni à travers une clôture, ni par-dessus une rivière', () => {
  it('au coin d’un mur ou d’un bois : elle suit son meneur, elle ne tourne pas sur place', () => {
    const { e: e0, logis } = paysDeChasse({ jour: 20 });
    let e = batiTout(ok(M.poserExterieur(e0, { type: 'aire_depot', point: { x: logis.x, y: logis.y + 4 } })).etat);
    e = avecSim(donner(e, 'fourrures', 3, { x: logis.x + 1, y: logis.y + 2 }), { personnes: e.simulation!.personnes.map((q) => ({ ...q, autonome: true })) });
    let menes = 0;
    for (let i = 0; i < 11 * 60; i++) {
      e = S.avancer(e, 1 / 60);
      const lui = e.simulation!.personnes[0]!;
      const b = e.simulation!.attelage!.betes.find((x) => x.id === lui.mene?.bete);
      if (!b || !lui.chemin.length) continue;
      menes++;
      expect(Math.hypot(b.x - lui.x, b.y - lui.y), `minute ${i}`).toBeLessThan(4);
    }
    expect(menes).toBeGreaterThan(100);
  });
  it('des réserves dans un enclos à portail : elle ne passe que par le portail', () => {
    let pas = 0;
    for (const graine of [1, 5, 34]) {
      const { e: e0, p } = transport(graine);
      const trace = [p(3, 11), p(13, 11), p(13, 20), p(3, 20), p(3, 11)];
      let e: EtatJeu = batiTout({ ...e0, traces: [...e0.traces, avecPortails({ id: 'trace-9009', type: 'palissade', modele: 0, graine: 3, ferme: true, trace }, [{ id: 'portail-9009', ou: 14.5, largeur: 2, modele: 0 }])] });
      for (let i = 0; i < 5 * 1440; i++) {
        const avant = e.simulation!.attelage!.betes;
        e = S.avancer(e, 1 / 60);
        const g = grilleDe(e);
        e.simulation!.attelage!.betes.forEach((b, k) => {
          const a = avant[k]!;
          if (a.x === b.x && a.y === b.y) return;
          pas++;
          expect(voieLibre(g, a, b, true), `pays ${graine}, minute ${i}, de ${a.x},${a.y} à ${b.x},${b.y}`).toBe(true);
        });
      }
    }
    expect(pas).toBeGreaterThan(200);
  });
  it('lâchée les pieds au ras de l’eau : elle regagne la terre à son pas, on ne l’y pose pas', () => {
    const base = ok(S.activerAttelage(domaine({ graine: 5 }).e)).etat;
    const g = grilleDe(base);
    let vues = 0;
    for (let y = 12; y < g.cote - 12 && vues < 12; y += 7) for (let x = 12; x < g.cote - 12 && vues < 12; x++) {
      if (!coutCase(g, x - 1, y) || coutCase(g, x, y) || g.carte.eaux[y * g.cote + x] === 0) continue;
      const la = { x: x + 0.15, y: y + 0.5 };
      const a = base.simulation!.attelage!;
      const m = ouvrir(avecSim(base, { attelage: { ...a, betes: a.betes.map((b) => ({ ...b, ...la, meneur: 'joueur' })) }, personnes: base.simulation!.personnes.map((q) => (q.id === 'joueur' ? { ...q, x: la.x - 5, y: la.y, chemin: [], mene: { bete: a.betes[0]!.id, avec: 'bat' } } : q)) }));
      mettre(m.sim.personnes, 0, detacher(m, m.sim.personnes[0]!));
      vues++;
      let b = m.sim.attelage!.betes[0]!;
      expect(b, `rive ${x},${y}`).toMatchObject(la);
      for (let i = 0; i < 40 && b.va; i++) {
        const avant = b;
        rangerLesBetes(m);
        b = m.sim.attelage!.betes[0]!;
        expect(Math.hypot(b.x - avant.x, b.y - avant.y)).toBeLessThanOrEqual(TRAIN.pas + 1e-9);
      }
      expect(coutEn(g, b), `rive ${x},${y}`).toBeGreaterThan(0);
    }
    expect(vues).toBeGreaterThan(4);
  });
  it('lâchée sur un champ au bord d’une rivière : elle reste sur sa rive, à pied sec', () => {
    let vues = 0;
    for (const graine of [1, 5, 34, 114]) {
      const d = domaine({ graine });
      const base = ok(S.activerAttelage(d.e)).etat;
      const g = grilleDe(base);
      const sec = (x: number, y: number): boolean => coutCase(g, x, y) > 0;
      // Une rive dégagée : de l'eau d'un côté, et de la terre de l'autre côté de l'eau, à moins de sept mètres.
      for (let y = 12; y < g.cote - 12; y += 9) for (let x = 12; x < g.cote - 12; x++) {
        if (!sec(x, y) || sec(x + 1, y) || g.carte.eaux[y * g.cote + x + 1] === 0 || ![4, 5, 6, 7].some((n) => sec(x + n, y))) continue;
        const cases = Array.from({ length: 115 }, (_, i) => ({ x: x - (i % 10), y: y - 5 + Math.floor(i / 10) })).filter((c) => sec(c.x, c.y));
        if (cases.length < 80) continue;
        const la = { x: x - 0.5, y: y + 0.5 };
        const a = base.simulation!.attelage!;
        const e = avecSim(base, {
          parcelles: [{ id: 'parcelle-1', culture: 'legumes', cases, phase: 'semee', x: x - 5, y, surface: cases.length, fait: 0, herbes: 0, croissance: 0.2, priorite: 2, graines: 0 } as never],
          attelage: { ...a, betes: a.betes.map((b) => ({ ...b, ...la, meneur: 'joueur' })) },
          personnes: base.simulation!.personnes.map((q) => (q.id === 'joueur' ? { ...q, x: la.x - 1.6, y: la.y, chemin: [], mene: { bete: a.betes[0]!.id, avec: 'bat' } } : q)),
        });
        const m = ouvrir(e);
        detacher(m, m.sim.personnes[0]!);
        let b = m.sim.attelage!.betes[0]!;
        if (b.x !== la.x) continue;
        vues++;
        for (let i = 0; i < 40 && b.va; i++) {
          const avant = b;
          rangerLesBetes(m);
          b = m.sim.attelage!.betes[0]!;
          for (let k = 0; k <= 4; k++) expect(coutEn(g, { x: avant.x + ((b.x - avant.x) * k) / 4, y: avant.y + ((b.y - avant.y) * k) / 4 }), `pays ${graine}, rive ${x},${y}`).toBeGreaterThan(0);
        }
        expect(b.va).toBeUndefined();
        expect(chercherChemin(g, la, { x: b.x, y: b.y, portee: 0.8 }, () => false, 0).points).not.toBeNull();
      }
    }
    expect(vues).toBeGreaterThan(10);
  });
});
