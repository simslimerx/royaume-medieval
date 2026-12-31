import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { SEUILS_SENTIER } from '../../src/rendu/terrain/sentiers';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import type { Mene, Personne } from '../../src/simulation/contrat';
import { MARCHE_SENTIER, PASSAGES_MAX, SEUILS_PASSAGES } from '../../src/simulation/donnees/sentiers';
import { MARCHE } from '../../src/simulation/donnees/travaux';
import { coutCase, grilleDe, voieLibre } from '../../src/simulation/grille';
import { type Monde, fermer, ouvrir } from '../../src/simulation/monde';
import { marcher } from '../../src/simulation/gens';
import { fouler, herbeANu, vieillirSentiers } from '../../src/simulation/sentiers';
import { SENTIERS_MAX, etatPour } from '../../src/simulation/sentiers-etat';
import { foulureDe } from '../../src/jeu/moteur/empreintes';
import { avecPortails } from '../../src/modele/portails';
import { tracerPiece } from '../modele/outils';
import { avec, brancher, jours, ok, pret, rect } from './joueur';
import { menage } from './sentiers-outils';

brancher();
S.lecturesSeveres(true);
const allume = (e: EtatJeu): EtatJeu => ok(S.activerSentiers(e)).etat;
/** Une ligne de vingt cases d'herbe, près du départ. */
function pre(e: EtatJeu): { x: number; y: number } {
  const { depart: d } = M.carteDe(e)!;
  const nue = herbeANu(e);
  for (let y = Math.floor(d.y) + 4; y < d.y + 34; y++) for (let x = Math.floor(d.x) + 2; x < d.x + 16; x++) if (Array.from({ length: 40 }, (_, i) => [x + (i % 20), y + (i > 19 ? 1 : 0)] as const).every(([u, v]) => nue(u + 0.5, v + 0.5) && coutCase(grilleDe(e), u, v) === 1)) return { x, y };
  throw new Error('pas de pré');
}
const { e: E0 } = avec();
const E = allume(E0);
const P = pre(E);
const moi = E.simulation!.personnes[0]!;
const cote = M.carteDe(E)!.cote;
const lire = (e: EtatJeu, x: number, y: number): number => { const { cases } = e.simulation!.sentiers!; for (let i = 0; i < cases.length; i += 2) if (cases[i] === y * cote + x) return cases[i + 1]!; return 0; };
const passer = (m: Monde, p: Personne = moi, l = 20): void => fouler(m, p, { x: P.x, y: P.y + 0.5 }, { x: P.x + l, y: P.y + 0.5 });
/** `n` passages chaque jour, pendant `j` jours. */
function user(e: EtatJeu, n: number, j: number): EtatJeu {
  for (let k = 0; k < j; k++) {
    const m = ouvrir(e);
    for (let i = 0; i < n; i++) passer(m);
    vieillirSentiers(m);
    e = fermer(m);
  }
  return e;
}
const foule = (n: number, e = E): EtatJeu => ({ ...e, simulation: { ...e.simulation!, sentiers: { cases: Array.from({ length: 20 }, (_, i) => [P.y * cote + P.x + i, n]).flat(), jour: [] } } });
const ici = (e: EtatJeu): number => lire(e, P.x + 10, P.y);

describe('l’herbe se foule', () => {
  it('éteint : rien ne change ni ne s’écrit ; allumé deux fois : l’état lui-même', () => {
    const e = jours(menage().e, 3);
    expect('sentiers' in e.simulation!).toBe(false);
    expect(S.sentiersHerbe(e)).toEqual([]);
    expect(M.serialiser(e)).not.toContain('sentiers');
    expect(ok(S.activerSentiers(E)).etat).toBe(E);
  });
  it('un passage par jour la tient couchée ; deux, clairsemée ; quatre, terre battue en trois semaines', () => {
    expect(etatPour(ici(user(E, 1, 60)))).toBe(1);
    expect(etatPour(ici(user(E, 2, 60)))).toBe(2);
    expect(etatPour(ici(user(E, 4, 19)))).toBe(2);
    expect(etatPour(ici(user(E, 4, 23)))).toBe(3);
    expect(ici(user(E, 30, 10))).toBe(PASSAGES_MAX);
  });
  it('délaissée, la terre battue se referme en 28 jours environ : une saison ou deux', () => {
    const jusque = (n: number, etat: number): number => { let e = foule(n); for (let j = 1; ; j++) { e = user(e, 0, 1); if (etatPour(ici(e)) <= etat) return j; } };
    expect(jusque(45, 0)).toBeGreaterThanOrEqual(26);
    expect(jusque(PASSAGES_MAX, 0)).toBeLessThanOrEqual(31);
    expect(jusque(PASSAGES_MAX, 2)).toBeLessThanOrEqual(3);
    // Puis plus rien n'est gardé.
    expect(user(foule(PASSAGES_MAX), 0, 70).simulation!.sentiers).toEqual({ cases: [], jour: [] });
  });
  it('le compte ne dépend pas du découpage du trait, ni du sens', () => {
    const [a, b] = [ouvrir(E), ouvrir(E)];
    const [de, vers] = [{ x: P.x + 0.2, y: P.y + 0.1 }, { x: P.x + 17.7, y: P.y + 1.9 }];
    fouler(a, moi, de, vers);
    const en = (t: number) => ({ x: de.x + (vers.x - de.x) * t, y: de.y + (vers.y - de.y) * t });
    for (let i = 0; i < 37; i++) fouler(b, moi, en(i / 37), en((i + 1) / 37));
    expect(b.sim.sentiers!.jour).toEqual(a.sim.sentiers!.jour);
    expect(a.sim.sentiers!.jour.filter((_, i) => i % 2)).toEqual(Array(18).fill(1));
  });
  it('à un pas près, on met les pieds dans les traces des autres', () => {
    const m = ouvrir(foule(10));
    fouler(m, moi, { x: P.x, y: P.y + 1.5 }, { x: P.x + 20, y: P.y + 1.5 });
    expect(m.sim.sentiers!.jour).toHaveLength(40);
    expect(m.sim.sentiers!.jour[0]).toBe(P.y * cote + P.x);
  });
  it('seuls les gens tracent : ni celui qui mène une bête, ni le marchand et sa charrette', () => {
    const m = ouvrir(E);
    passer(m, { ...moi, mene: { bete: 'ane', avec: 'charrette' } as Mene });
    passer(m, { ...moi, mene: { bete: 'cheval', avec: 'selle' } as Mene });
    passer(m, { ...moi, etal: {} as NonNullable<Personne['etal']> });
    expect(m.sim.sentiers!.jour).toEqual([]);
  });
  it('l’état reçu n’est jamais touché, même quand on y ajoute deux fois', () => {
    const m = ouvrir(E);
    passer(m);
    const e = fermer(m);
    const avant = JSON.stringify(e.simulation!.sentiers);
    const n = ouvrir(e);
    passer(n);
    expect(JSON.stringify(e.simulation!.sentiers)).toBe(avant);
    expect(fermer(n).simulation!.sentiers!.jour[1]).toBe(2);
    // Une autre suite du même état repart du même compte.
    const o = ouvrir(e);
    passer(o);
    expect(o.sim.sentiers!.jour).toEqual(n.sim.sentiers!.jour);
  });
});

describe('seulement sur l’herbe', () => {
  const a = (e: EtatJeu): number => { const m = ouvrir(e); for (let i = 0; i < 9; i++) passer(m); vieillirSentiers(m); return ici(fermer(m)); };
  it('un champ, une maison, un sol peint : rien, et ce qui y était s’en va', () => {
    expect(a(foule(20))).toBeGreaterThan(20);
    const champ = ok(S.creerChamp(foule(20), rect(P.x + 8, P.y, 6, 2), 'legumes')).etat;
    const laboure = { ...champ, simulation: { ...champ.simulation!, parcelles: champ.simulation!.parcelles.map((p) => ({ ...p, phase: 'laboure' as never })) } };
    expect(a(laboure)).toBe(0);
    const maison = pret(ok(tracerPiece(foule(20), { x: P.x + 7, y: P.y - 1 }, { x: P.x + 13, y: P.y + 3 })).etat);
    expect(a(maison)).toBe(0);
    expect(coutCase(grilleDe(maison), P.x + 10, P.y)).toBe(MARCHE.dedans);
    const peint = pret(ok(M.peindreSol(foule(20), rect((P.x + 8) * 2, P.y * 2, 10, 4), 'gravier')).etat);
    expect(a(peint)).toBe(0);
    // Le vrai chemin peint par-dessus garde sa vitesse à lui.
    expect(coutCase(grilleDe(peint), P.x + 10, P.y)).toBeCloseTo(0.7);
  });
  it('ni la roche, ni le bois, ni l’eau, ni la rive', () => {
    const { sols } = M.carteDe(E)!;
    const vus = new Map<number, number>();
    sols.forEach((s, k) => { if (!vus.has(s) && k % cote > 1 && k % cote < cote - 1) vus.set(s, k); });
    const nue = herbeANu(E);
    const herbes = [...vus].filter(([, k]) => nue((k % cote) + 0.5, Math.floor(k / cote) + 0.5)).map(([s]) => s);
    expect(vus.size).toBeGreaterThan(4);
    expect(herbes.every((s) => s === 0 || s === 2)).toBe(true);
    const roche = [...vus].find(([s]) => s === 5)?.[1];
    if (roche !== undefined) {
      const m = ouvrir(E);
      const [x, y] = [roche % cote, Math.floor(roche / cote)];
      fouler(m, moi, { x: x + 0.4, y: y + 0.5 }, { x: x + 0.6, y: y + 0.5 });
      expect(m.sim.sentiers!.jour).toEqual([]);
    }
  });
});

describe('on y marche un peu plus vite', () => {
  it('mieux que dans l’herbe, moins bien que sur de la terre battue peinte, du gravier ou des pavés', () => {
    expect(SEUILS_PASSAGES.map((n) => coutCase(grilleDe(foule(n)), P.x + 10, P.y))).toEqual(MARCHE_SENTIER.slice(1));
    expect(coutCase(grilleDe(foule(SEUILS_PASSAGES[0] - 1)), P.x + 10, P.y)).toBe(1);
    expect(MARCHE_SENTIER[3]).toBeGreaterThan(MARCHE.pave);
  });
  it('vingt mètres de terre battue font gagner un septième du temps', () => {
    const va = (e: EtatJeu): number => marcher(ouvrir(e), { ...moi, x: P.x + 0.5, y: P.y + 0.5, ordres: [], chemin: [{ x: P.x + 19.5, y: P.y + 0.5 }] }).x - P.x - 0.5;
    expect(va(E)).toBeGreaterThan(0.4);
    expect(va(foule(50)) / va(E)).toBeCloseTo(1 / 0.85, 2);
  });
});

describe('une fois par nuit', () => {
  const { e: m0, maison, reserves } = menage(1, 3);
  it('le jour, ni la grille ni le dessin ne changent ; la nuit, si', () => {
    let e = S.avancer(allume(m0), 24 - m0.horloge.heure + 4);
    const [g, l, cases] = [grilleDe(e), S.sentiersHerbe(e), e.simulation!.sentiers!.cases];
    for (let h = 0; h < 22; h++) {
      e = S.avancer(e, 1);
      expect(e.simulation!.sentiers!.cases).toBe(cases);
      expect(S.sentiersHerbe(e)).toBe(l);
    }
    expect(grilleDe(e).labours).toBe(g.labours);
    expect(e.simulation!.sentiers!.jour.length).toBeGreaterThan(20);
    e = S.avancer(e, 2);
    expect(e.simulation!.sentiers!.cases).not.toBe(cases);
  });
  it('un grand pas vaut tous ses petits, et une partie relue garde ses sentiers', () => {
    const e = allume(m0);
    let petits = e;
    for (let i = 0; i < 31 * 6; i++) petits = S.avancer(petits, 1 / 6);
    const grand = S.avancer(e, 31);
    expect(petits.simulation!.sentiers).toEqual(grand.simulation!.sentiers);
    const relu = M.deserialiser(M.serialiser(grand)) as { ok: true; etat: EtatJeu };
    expect(relu.etat.simulation!.sentiers).toEqual(grand.simulation!.sentiers);
  });
  it('après deux semaines, un sentier relie la maison aux réserves', () => {
    const e = jours(allume(m0), 14);
    const l = S.sentiersHerbe(e);
    // Un bout de sentier au moins couché à chaque tiers du trajet.
    for (const t of [0.2, 0.5, 0.8]) {
      const p = { x: maison.x + (reserves.x - maison.x) * t, y: maison.y + (reserves.y - maison.y) * t };
      expect(l.some((s) => s.chemin.some((q, i) => s.passages[i]! >= SEUILS_PASSAGES[0] && Math.hypot(q.x - p.x, q.y - p.y) < 3)), `à ${t}`).toBe(true);
    }
    for (const s of l) {
      expect(s.passages).toHaveLength(s.chemin.length);
      for (let i = 1; i < s.chemin.length; i++) expect(Math.hypot(s.chemin[i]!.x - s.chemin[i - 1]!.x, s.chemin[i]!.y - s.chemin[i - 1]!.y)).toBeLessThan(1.6);
    }
  }, 30_000);
  it('un trajet compté avec des trous se lit d’un seul tenant, et de deux pistes voisines il n’en reste qu’une', () => {
    // Cinquante passages, une case sur trois manquée ; à trois mètres, une piste plus faible, qui part et revient.
    const c = (x: number, y: number, n: number): [number, number] => [(P.y + y) * cote + P.x + x, n];
    const cases = [...Array.from({ length: 18 }, (_, i) => c(i, 0, 50)).filter((_, i) => i % 3 !== 1 || i > 15), ...[[4, 1], [5, 2], [6, 3], [7, 3], [8, 3], [9, 2], [10, 1]].map(([x, y]) => c(x!, y!, 8))].sort((a, b) => a[0] - b[0]);
    const l = S.sentiersHerbe({ ...E, simulation: { ...E.simulation!, sentiers: { cases: cases.flat(), jour: [] } } });
    expect(l).toHaveLength(1);
    expect(l[0]!.joints).toEqual([false, false]);
    expect(Math.min(...l[0]!.passages)).toBe(50);
    expect(Math.max(...l[0]!.chemin.map((p) => Math.abs(p.y - P.y - 0.5)))).toBeLessThan(1.1);
  });
  it('jamais plus de 4 000 cases : les moins foulées s’oublient d’abord', () => {
    const { sols } = M.carteDe(E)!;
    const nue = herbeANu(E);
    const herbes = Array.from(sols, (_, k) => k).filter((k) => nue((k % cote) + 0.5, Math.floor(k / cote) + 0.5) && coutCase(grilleDe(E), k % cote, Math.floor(k / cote)) > 0).slice(0, 7000);
    expect(herbes.length).toBe(7000);
    const m = ouvrir({ ...E, simulation: { ...E.simulation!, sentiers: { cases: herbes.slice(0, 4000).flatMap((k) => [k, 5]), jour: herbes.slice(3500, 7000).flatMap((k, i) => [k, i % 2 ? 9 : 1]) } } });
    vieillirSentiers(m);
    const { cases } = m.sim.sentiers!;
    expect(cases).toHaveLength(2 * SENTIERS_MAX);
    // 250 passées deux fois, 1 500 du jour à neuf passages : toutes gardées.
    const n = cases.filter((_, i) => i % 2);
    expect(n.filter((x) => x >= 9)).toHaveLength(1750);
    expect(Math.min(...n)).toBeGreaterThan(4);
    expect(JSON.stringify(m.sim.sentiers).length).toBeLessThan(60_000);
  });
});

it('une seule échelle, celle des règles : à chaque seuil, le dessin est dans l’état dit', () => {
  const [a, b, c] = SEUILS_PASSAGES.map(foulureDe) as [number, number, number];
  for (const [f, e] of [[a, 'couchee'], [b, 'clairsemee'], [c, 'terre']] as const) {
    expect(f).toBeGreaterThan(SEUILS_SENTIER[e][0]);
    expect(f).toBeLessThan(SEUILS_SENTIER[e][1]);
  }
  expect(foulureDe(0)).toBe(0);
  expect(foulureDe(PASSAGES_MAX)).toBeGreaterThan(SEUILS_SENTIER.terre[1]);
  const suite = Array.from({ length: 60 }, (_, n) => foulureDe(n));
  expect(suite.every((f, i) => !i || f >= suite[i - 1]!)).toBe(true);
});

describe('ce que l’on a bâti par-dessus', () => {
  const dedans = (e: EtatJeu, x0: number, y0: number, x1: number, y1: number): number => S.sentiersHerbe(e).flatMap((t) => t.chemin).filter((p) => p.x > x0 && p.x < x1 && p.y > y0 && p.y < y1).length;
  const bouts = (e: EtatJeu): number[] => S.sentiersHerbe(e).flatMap((t) => [t.chemin[0]!.x, t.chemin.at(-1)!.x]).map((x) => Math.round((x - P.x) * 10) / 10).sort((a, b) => a - b);
  const batir = (e: EtatJeu, porte = false): EtatJeu => {
    let x = ok(tracerPiece(e, { x: P.x + 8, y: P.y - 2 }, { x: P.x + 13, y: P.y + 3 })).etat;
    if (porte) x = ok(M.poserOuvertureAuPoint(x, 'porte', { x: P.x + 8, y: P.y + 0.5 }, 1, undefined, 'porte_planches')).etat;
    return x;
  };
  it('une maison sur un vieux sentier : le jour même, plus rien dessous, et aucun bout ne fonce dans ses murs', () => {
    const avant = foule(30);
    expect(dedans(avant, P.x + 8, P.y - 2, P.x + 13, P.y + 3)).toBeGreaterThan(3);
    const e = pret(batir(avant));
    expect(dedans(e, P.x + 7, P.y - 3, P.x + 14, P.y + 4)).toBe(0);
    expect(S.sentiersHerbe(e)).toHaveLength(2);
    // La partie, elle, n'a pas changé : la nuit s'en chargera, comme avant.
    expect(e.simulation!.sentiers).toBe(avant.simulation!.sentiers);
  });
  it('par sa porte, le sentier va jusqu’au seuil', () => {
    const e = pret(batir(foule(30), true));
    expect(dedans(e, P.x + 8, P.y - 2, P.x + 13, P.y + 3)).toBe(0);
    expect(bouts(e).filter((x) => x < 8).at(-1)).toBeGreaterThan(6.9);
    expect(bouts(e).find((x) => x > 13)).toBeGreaterThan(14.9);
  });
  const avecTrace = (e: EtatJeu): EtatJeu => ({ ...e, traces: [...e.traces, { id: 'trace-9001', type: 'palissade', trace: [{ x: P.x + 10, y: P.y - 5 }, { x: P.x + 10, y: P.y + 6 }], graine: 3 } as never] });
  it('une palissade l’arrête, un portail le laisse passer', () => {
    const tete = avecTrace(foule(30));
    const e = pret(tete);
    expect(S.sentiersHerbe(e)).toHaveLength(2);
    expect(dedans(e, P.x + 8, P.y - 1, P.x + 12, P.y + 2)).toBe(0);
    const t = tete.traces.at(-1)!;
    const ouvert = pret({ ...tete, traces: [...tete.traces.slice(0, -1), avecPortails(t, [{ id: 'portail-1', ou: 5.5, largeur: 2, modele: 0 }])] });
    expect(S.sentiersHerbe(ouvert)).toHaveLength(1);
  });
  it('il frôle un coin de maison ou de clôture : la ligne le contourne, sans se couper', () => {
    for (const [bas, x] of [[P.y + 0.55, 10], [P.y + 1.2, 10], [P.y + 0.5, 10.5]] as const) {
      const tete = { ...foule(30), traces: [{ id: 'trace-9002', type: 'palissade', modele: 0, graine: 3, ferme: false, trace: [{ x: P.x + x, y: P.y - 5 }, { x: P.x + x, y: bas }] }] };
      const l = S.sentiersHerbe(pret(tete));
      expect(l, `jusqu’à ${bas}`).toHaveLength(1);
      const g = grilleDe(pret(tete));
      l[0]!.chemin.forEach((p, i) => { if (i) expect(voieLibre(g, l[0]!.chemin[i - 1]!, p, true)).toBe(true); });
    }
  });
  it('un gué, un pont : rien ne coupe la ligne', () => {
    const e = foule(30);
    const pont = { ...e, ponts: [{ id: 'pont-1', a: { x: P.x + 6, y: P.y + 0.5 }, b: { x: P.x + 12, y: P.y + 0.5 }, largeur: 2, sol: 'bois', graine: 1 }] };
    expect(S.sentiersHerbe(pont)).toEqual(S.sentiersHerbe(e));
  });
  it('rien de bâti dessus : la même liste, au même objet, qu’un état relu ou non', () => {
    const e = foule(30);
    const l = S.sentiersHerbe(e);
    expect(l).toHaveLength(1);
    expect(S.sentiersHerbe({ ...e, meubles: [...e.meubles] })).toBe(l);
    const loin = pret(ok(tracerPiece(e, { x: P.x + 4, y: P.y + 8 }, { x: P.x + 9, y: P.y + 12 })).etat);
    expect(S.sentiersHerbe(loin)).toEqual(l);
  });
});

describe('dans la neige aussi', () => {
  const a = (dx: number): { x: number; y: number } => ({ x: P.x + dx, y: P.y + 0.5 });
  // Un seul long trait : ses deux bouts sont de part et d'autre de la maison.
  const enneige = (e: EtatJeu): EtatJeu => ({ ...e, simulation: { ...e.simulation!, trajets: [{ id: 'essai', chemin: [a(0), a(20)], passages: 5, pas: e.simulation!.pas }], pistes: [{ id: 'p', qui: 'joueur', graine: 1, depart: 3, points: [{ ...a(0), pas: e.simulation!.pas }, { ...a(20), pas: e.simulation!.pas }] }] } });
  const maison = (porte = false): EtatJeu => {
    let x = ok(tracerPiece(enneige(E), { x: P.x + 8, y: P.y - 2 }, { x: P.x + 13, y: P.y + 3 })).etat;
    if (porte) x = ok(M.poserOuvertureAuPoint(x, 'porte', { x: P.x + 8, y: P.y + 0.5 }, 1, undefined, 'porte_planches')).etat;
    return pret(x);
  };
  it('rien de bâti : la trace telle quelle', () => {
    const e = enneige(E);
    const t = S.traces(e);
    expect(t.sentiers.map((x) => x.chemin)).toEqual([[a(0), a(20)]]);
    expect(t.sentiers[0]!.chemin).toBe(e.simulation!.trajets![0]!.chemin);
    expect(t.pistes).toHaveLength(1);
  });
  it('une maison bâtie dessus : deux morceaux, rien dessous', () => {
    for (const porte of [false, true]) {
      const e = maison(porte);
      const t = S.traces(e);
      for (const l of [t.sentiers, t.pistes]) {
        expect(l).toHaveLength(2);
        const [g, d] = [l[0]!.chemin, l[1]!.chemin].map((c) => [c[0]!.x - P.x, c.at(-1)!.x - P.x]) as [number[], number[]];
        expect(g[0]).toBe(0);
        expect(g[1]).toBeGreaterThan(7);
        expect(g[1]).toBeLessThanOrEqual(8);
        expect(d[0]).toBeGreaterThanOrEqual(13);
        expect(d[1]).toBe(20);
      }
      for (const q of t.pistes) expect(q.age).toHaveLength(q.chemin.length);
      // Le pas continue de compter depuis le départ : pied gauche, pied droit.
      expect(t.pistes[1]!.depart).toBeCloseTo(3 + t.pistes[1]!.chemin[0]!.x - P.x);
      expect(e.simulation!.trajets).toEqual(enneige(E).simulation!.trajets);
    }
  });
  it('une palissade la coupe', () => {
    const e = pret({ ...enneige(E), traces: [{ id: 'trace-9003', type: 'palissade', modele: 0, graine: 3, ferme: false, trace: [{ x: P.x + 10, y: P.y - 5 }, { x: P.x + 10, y: P.y + 6 }] }] });
    expect(S.traces(e).sentiers).toHaveLength(2);
  });
});
