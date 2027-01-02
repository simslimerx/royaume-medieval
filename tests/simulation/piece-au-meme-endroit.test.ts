import { describe, expect, it, vi } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { domaine, sansSouci, vider } from '../../src/jeu/banc/entrepots';
import { auJour, batiTout } from '../../src/jeu/banc/ferme';
import * as M from '../../src/modele';
import { versMonde } from '../../src/modele/geometrie';
import * as S from '../../src/simulation';
import { planDe } from '../../src/simulation/chantiers';
import { tracerPiece } from '../modele/outils';
import { comparer, ecarts } from './comptes';
import { brancher, ok } from './joueur';

/**
 * Décision du créateur : une pièce ôtée puis remise EXACTEMENT où elle était, dans les six heures, revient gratuite et bâtie. Retracée ailleurs, même sur la
 * même maison, même d'une demi-case, elle se paie et se bâtit comme une pièce neuve ; l'ancienne se démolit et rend la moitié de ses matériaux.
 */
brancher();
vi.setConfig({ testTimeout: 60_000 });
const D = domaine();
const p = (x: number, y: number) => ({ x: D.o.x + x, y: D.o.y + y });
const O = { mur: 'bois', toit: 'chaume', sol: 'terre_battue' };
type Rect = readonly [number, number, number, number];
const tracer = (e: EtatJeu, [x0, y0, x1, y1]: Rect): EtatJeu => ok(tracerPiece(e, p(x0, y0), p(x1, y1), O)).etat;
const LA: Rect = [25, 20.5, 29, 24.5];
const nu = sansSouci(vider(auJour(D.e, 20, 7)));
for (const [partie, depart] of [['partie d’avant les murs au mètre', nu], ['partie d’aujourd’hui', ok(S.activerOuvrages(nu)).etat]] as const) describe(partie, () => {
/** Une maison de 5 m sur 5, et la même avec une pièce de 4 m sur 4 à l'est ; tout est bâti. */
const plan1 = tracer(depart, [20, 20, 25, 25]);
const plan2 = tracer(plan1, LA);
const [une, deux] = [batiTout(plan1), batiTout(plan2)];
const ID = plan1.maisons.at(-1)!.id;

/** Les murs dont un bout est dans ce rectangle, ôtés un à un, comme au doigt. `max` : pas plus. */
function oterMurs(e: EtatJeu, [x0, y0, x1, y1]: Rect, max = 20): EtatJeu {
  for (let k = 0; k < max; k++) {
    const vise = [...e.maisons, ...(e.enceintes ?? [])].flatMap((h) => (h.murs ?? []).filter((w) => [w.a, w.b].some((c) => {
      const q = versMonde(h, h.coins!.find((x) => x.id === c)!);
      return q.x > D.o.x + x0 && q.x < D.o.x + x1 && q.y > D.o.y + y0 && q.y < D.o.y + y1;
    })).map((w) => [h.id, w.id] as const))[0];
    if (!vise) return e;
    e = ok(M.supprimerMur(e, vise[0], vise[1])).etat;
  }
  return e;
}
const EST: Rect = [25.1, 19, 32, 27];
const sans = oterMurs(deux, EST);
/** « Annuler » : le plan d'avant revient, le temps passé reste passé. */
const annuler = (avant: EtatJeu, e: EtatJeu): EtatJeu => ({ ...avant, horloge: e.horloge, simulation: e.simulation! });
const bati = (e: EtatJeu, id: string) => e.simulation!.batis!.find((b) => b.id === id)?.postes ?? {};
/** Mètres, mètres carrés et heures encore à faire dans tout le domaine. */
function aFaire(e: EtatJeu): { quantites: Record<string, number>; heures: number } {
  const quantites: Record<string, number> = {};
  let heures = 0;
  for (const h of e.maisons) for (const x of planDe(h).values()) {
    const q = x.quantite - (bati(e, h.id)[x.cle] ?? 0);
    if (q <= 0.01) continue;
    quantites[x.cle] = +((quantites[x.cle] ?? 0) + q).toFixed(3);
    heures += q * x.heures;
  }
  return { quantites, heures: +heures.toFixed(3) };
}
const rendu = (avant: EtatJeu, e: EtatJeu): Record<string, number> => Object.fromEntries(Object.entries(e.simulation!.bilan.rendu)
  .map(([r, q]) => [r, +(q! - ((avant.simulation!.bilan.rendu as Record<string, number>)[r] ?? 0)).toFixed(2)] as const).filter(([, q]) => q > 0.001));
/** Une minute : assez pour comparer le plan et le bâti, trop peu pour bâtir. */
const minute = (e: EtatJeu): EtatJeu => S.avancer(e, 1 / 60);
const heures = (e: EtatJeu, n: number): EtatJeu => { for (let i = 0; i < n; i++) e = S.avancer(e, 1); return e; };
/** Ce que coûte la même pièce, neuve, sur une maison qui n'en a jamais eu. */
const neuve = (r: Rect) => aFaire(minute(tracer(une, r)));
/** Ce que rend la pièce ôtée, une fois ses six heures passées. */
const RENDU = rendu(deux, heures(sans, 8));

describe('une pièce ôtée puis retracée', () => {
  it('le décor : elle est bâtie, et l’ôter rend la moitié de ses matériaux', () => {
    expect(aFaire(deux).heures).toBe(0);
    expect(sans.maisons.find((h) => h.id === ID)!.pieces).toHaveLength(1);
    expect(Object.keys(RENDU).length).toBeGreaterThan(1);
    expect(neuve(LA).heures).toBeGreaterThan(10);
  });
  for (const [quand, attendre] of [['d’un coup', 0], ['cinq heures après', 5]] as const) {
    it(`au même endroit, ${quand} : gratuite et bâtie`, () => {
      const e = minute(tracer(heures(sans, attendre), LA));
      expect(aFaire(e)).toEqual({ quantites: {}, heures: 0 });
      const f = heures(e, 8);
      expect(aFaire(f).heures).toBe(0);
      expect(rendu(deux, f)).toEqual({});
      expect(S.pourDessin(f)).toBe(f);
    });
    for (const [ou, r] of [
      ['décalée d’une case', [25, 21, 29, 25]], ['décalée d’une demi-case', [25, 20.75, 29, 24.75]], ['plus grande', [25, 20.5, 30, 24.5]], ['plus grande des trois côtés', [25, 20, 30, 25]],
      ['plus petite', [25, 20.5, 28, 24.5]], ['plus petite, au milieu', [25, 21, 28, 24]], ['de l’autre côté de la maison', [20.5, 25, 24.5, 29]],
    ] as const satisfies readonly (readonly [string, Rect])[]) {
      it(`${ou}, ${quand} : elle se paie comme une neuve, et l’ancienne rend sa moitié`, () => {
        const e = minute(tracer(heures(sans, attendre), r));
        // Plus grande que la maison, la pièce neuve lui donne son nom : c'est toujours une seule maison de deux pièces.
        expect(e.maisons.map((h) => h.pieces.length)).toEqual(deux.maisons.map((h) => h.pieces.length));
        expect(aFaire(e)).toEqual(neuve(r));
        // Personne n'a de quoi bâtir : ce qui revient est exactement ce que rend l'ancienne pièce.
        const f = heures(e, 8);
        expect(rendu(deux, f)).toEqual(RENDU);
      });
    }
    it(`sur une autre maison, ${quand} : pareil`, () => {
      const avec = (e: EtatJeu) => tracer(e, [34, 26, 39, 31]);
      const deuxMaisons = batiTout(avec(plan2));
      const e = minute(tracer(heures(oterMurs(deuxMaisons, EST), attendre), [35, 31, 39, 35]));
      expect(aFaire(e)).toEqual(aFaire(minute(tracer(batiTout(avec(plan1)), [35, 31, 39, 35]))));
      expect(rendu(deuxMaisons, heures(e, 8))).toEqual(RENDU);
    });
  }
  it('seule, à part : elle se paie comme une maison neuve', () => {
    const e = minute(tracer(sans, [34, 26, 38, 30]));
    expect(aFaire(e)).toEqual(neuve([34, 26, 38, 30]));
    expect(rendu(deux, heures(e, 8))).toEqual(RENDU);
  });
  it('« Annuler », même après l’avoir retracée ailleurs et laissé passer cinq heures : tout revient, bâti', () => {
    const e = heures(tracer(sans, [20.5, 25, 24.5, 29]), 5);
    expect(aFaire(e).heures).toBeGreaterThan(10);
    const f = heures(annuler(deux, e), 8);
    expect(aFaire(f)).toEqual({ quantites: {}, heures: 0 });
    expect(rendu(deux, f)).toEqual({});
    expect(bati(f, ID)).toEqual(bati(deux, ID));
  });
  it('remise à sa place alors qu’une autre est tracée ailleurs : la première est gratuite, l’autre se paie', () => {
    const sud: Rect = [20.5, 25, 24.5, 29];
    const e = minute(tracer(heures(tracer(sans, sud), 3), LA));
    expect(aFaire(e)).toEqual(aFaire(minute(tracer(deux, sud))));
    expect(rendu(deux, heures(e, 8))).toEqual({});
    // Et l'on y entre aussitôt, sans attendre que l'autre soit finie.
    expect(S.pourDessin(e).maisons.map((h) => h.pieces.length)).toEqual(deux.maisons.map((h) => h.pieces.length));
  });
  it('au bout de six heures, il est trop tard : même au même endroit, elle se paie', () => {
    expect(aFaire(minute(tracer(heures(sans, 8), LA)))).toEqual(neuve(LA));
  });
  it('un seul mur ôté, puis la pièce retracée de l’autre côté : le toit et le sol ne suivent pas', () => {
    const ouverte = oterMurs(deux, [28.9, 19, 32, 27], 1);
    expect(ouverte.maisons.find((h) => h.id === ID)!.pieces).toHaveLength(1);
    const sud: Rect = [20.5, 25, 24.5, 29];
    for (const attendre of [0, 3]) expect(aFaire(minute(tracer(heures(ouverte, attendre), sud))).heures).toBeCloseTo(neuve(sud).heures, 1);
  });
  it('un mur ôté puis remis au même endroit : rien à refaire', () => {
    const ouverte = oterMurs(deux, [28.9, 19, 32, 27], 1);
    expect(aFaire(minute(tracer(heures(ouverte, 3), LA))).heures).toBe(0);
  });
});

describe('mur par mur', () => {
  const coins: Record<string, readonly (readonly [number, number])[]> = { 'au même endroit': [[25, 20.5], [29, 20.5], [29, 24.5], [25, 24.5]], 'au sud': [[24.5, 25], [24.5, 29], [20.5, 29], [20.5, 25]] };
  const parMurs = (e: EtatJeu, ou: string, attendre: boolean): EtatJeu => {
    const c = coins[ou]!;
    for (let i = 0; i < 3; i++) {
      e = ok(M.poserMur(e, p(...c[i]!), p(...c[i + 1]!), { mur: 'bois', toit: 'chaume', sol: 'terre_battue' })).etat;
      if (attendre) e = minute(e);
    }
    return minute(e);
  };
  for (const attendre of [false, true]) {
    it(`au même endroit${attendre ? ', le temps passant entre deux' : ''} : rien à refaire`, () => expect(aFaire(parMurs(heures(sans, 2), 'au même endroit', attendre)).heures).toBe(0));
    it(`ailleurs${attendre ? ', le temps passant entre deux' : ''} : tout se paie`, () => expect(aFaire(parMurs(sans, 'au sud', attendre)).heures).toBeCloseTo(aFaire(parMurs(une, 'au sud', attendre)).heures, 1));
    it(`ailleurs avant d’ôter l’ancienne${attendre ? ', le temps passant entre deux' : ''} : tout se paie`, () => {
      const e = minute(oterMurs(parMurs(deux, 'au sud', attendre), EST));
      expect(aFaire(e).heures).toBeCloseTo(aFaire(parMurs(une, 'au sud', attendre)).heures, 1);
    });
  }
  it('des murs seuls, ailleurs, ne prennent pas ceux de la pièce ôtée', () => {
    const e = minute(ok(M.poserMur(sans, p(24.5, 25), p(24.5, 29), { mur: 'bois', toit: 'chaume', sol: 'terre_battue' })).etat);
    const bouts = (e.simulation!.ouvrages?.bouts ?? []).filter((b) => b.cle.startsWith('mur/') && Math.max(b.a.y, b.b.y) > D.o.y + 25.1);
    expect(bouts).toEqual([]);
  });
});

/** Tout ce qui se voit d'un plan, à sa place : ses pièces, ses portes, ses fenêtres. */
const trousDe = (e: EtatJeu) => e.maisons.flatMap((h) => M.placerOuvertures(h).map((o) => ({ type: o.ouverture.type, ...versMonde(h, o.centre) })));
const rond = (n: number): number => Math.round(n * 20) / 20 + 0;
const portrait = (e: EtatJeu): string => JSON.stringify([
  e.maisons.flatMap((h) => M.contoursMonde(h).map((c) => c.map((q) => `${rond(q.x)},${rond(q.y)}`).sort().join(' '))).sort(), trousDe(e).map((o) => `${o.type} ${rond(o.x)},${rond(o.y)}`).sort(),
]);
/** Un trou dans un mur, en ce point. */
const percer = (e: EtatJeu, type: 'porte' | 'fenetre', x: number, y: number): EtatJeu => ok(M.poserOuvertureAuPoint(e, type, p(x, y), 1)).etat;
describe('remettre à l’identique, en plusieurs gestes et dans n’importe quel ordre', () => {
  it('la porte et la fenêtre reposées après la pièce, une minute ou trois heures plus tard : rien à payer', () => {
    const pleine = batiTout(percer(percer(plan2, 'porte', 29, 22.5), 'fenetre', 27, 20.5));
    for (const attendre of [0, 3]) {
      let e = minute(tracer(heures(oterMurs(pleine, EST), 1), LA));
      if (attendre) e = heures(e, attendre);
      e = minute(percer(e, 'porte', 29, 22.5));
      expect(aFaire(e)).toEqual({ quantites: {}, heures: 0 });
      e = minute(percer(e, 'fenetre', 27, 20.5));
      expect(aFaire(e)).toEqual({ quantites: {}, heures: 0 });
      expect(rendu(pleine, heures(e, 8))).toEqual({});
    }
  });
  it.each([['fenetre', 22.5, 20], ['porte', 20, 22.5]] as const)('un mur de la rallonge ôté, puis toute la maison, puis tout remis, avec la %s de l’autre pièce : rien à payer', (type, x, y) => {
    const pleine = batiTout(percer(plan2, type, x, y));
    const [trou] = trousDe(pleine).filter((o) => Math.hypot(o.x - p(x, y).x, o.y - p(x, y).y) < 1);
    for (const zone of [EST, [19, 19, 24.9, 26]] as const satisfies readonly Rect[]) {
      let e = heures(oterMurs(pleine, zone, 1), 1);
      for (const h of e.maisons.filter((q) => q.id === ID || !deux.maisons.some((z) => z.id === q.id))) e = ok(M.supprimerMaison(e, h.id)).etat;
      e = heures(e, 1);
      for (const h of (e.enceintes ?? [])) e = ok(M.supprimerMaison(e, h.id)).etat;
      e = minute(tracer(minute(tracer(minute(e), [20, 20, 25, 25])), LA));
      e = minute(ok(M.poserOuvertureAuPoint(e, type, trou!, 0.1)).etat);
      expect(portrait(e)).toBe(portrait(pleine));
      expect(aFaire(e)).toEqual({ quantites: {}, heures: 0 });
    }
  });
  it('la porte reposée ailleurs sur la pièce revenue se paie', () => {
    const pleine = batiTout(percer(plan2, 'porte', 29, 22.5));
    const e = minute(percer(minute(tracer(heures(oterMurs(pleine, EST), 1), LA)), 'porte', 27, 24.5));
    expect(Object.keys(aFaire(e).quantites).every((k) => k.startsWith('portes/'))).toBe(true);
    expect(aFaire(e).heures).toBeGreaterThan(1);
  });
  for (const B of [[29, 20.5, 32, 24], [29, 20.5, 32, 24.5], [25.5, 24.5, 29, 27.5]] as const satisfies readonly Rect[]) {
    it(`deux pièces accolées ôtées (${B.join(', ')}) : l’une, l’autre, ou les deux, tout est gratuit`, () => {
      const trois = batiTout(tracer(plan2, B));
      const nue = oterMurs(trois, [25.1, 19, 33, 29]);
      expect(nue.maisons.find((h) => h.id === ID)!.pieces).toHaveLength(1);
      for (const ordre of [[LA], [LA, B], [B, LA]]) for (const attendre of [0, 1]) {
        let e = heures(nue, 1);
        for (const r of ordre) {
          e = tracer(e, r);
          expect(aFaire(minute(e)), JSON.stringify([ordre, r, attendre])).toEqual({ quantites: {}, heures: 0 });
          if (attendre) e = heures(e, attendre);
        }
        if (ordre.length === 2) expect(rendu(trois, heures(e, 8))).toEqual({});
      }
    });
  }
  it('au hasard : ôter, puis tout remettre à l’identique, ordre et délais tirés au sort : toujours zéro', () => {
    const ajouts: readonly Rect[] = [LA, [29, 20.5, 32, 24], [20.5, 25, 24.5, 29], [16, 21, 20, 25], [25.5, 24.5, 29, 27.5]];
    const trous = [['porte', 29, 23], ['fenetre', 27, 20.5], ['porte', 32, 22], ['porte', 22.5, 29], ['fenetre', 24.5, 27], ['porte', 16, 23], ['fenetre', 27, 27.5]] as const;
    let remises = 0;
    for (let graine = 1; graine <= 80; graine++) {
      let g = graine * 7919;
      const de = (n: number) => { g = (g * 1103515245 + 12345) % 2147483648; return Math.floor(g / 65536) % n; };
      const melanger = <T,>(l: readonly T[]): T[] => l.map((x) => [de(1e4), x] as const).sort(([a], [b]) => a - b).map(([, x]) => x);
      const siennes = melanger(ajouts).slice(0, 1 + de(4));
      let voulue: EtatJeu = plan1;
      const bonnes = siennes.filter((r) => { const t = tracerPiece(voulue, p(r[0], r[1]), p(r[2], r[3]), O); if (t.ok) voulue = t.etat; return t.ok; });
      for (const [t, x, y] of trous) { const r = M.poserOuvertureAuPoint(voulue, t, p(x, y), 0.4); if (r.ok) voulue = r.etat; }
      const perces = trousDe(voulue);
      const pleine = batiTout(voulue);
      const but = portrait(pleine);
      // Ôter, mur par mur, tout ou partie de ce qui dépasse de la première pièce, avec du temps de temps en temps.
      let e = pleine;
      let passees = 0;
      const attendre = () => { const n = de(3) ? 0 : 1; if (n && passees < 5) { passees++; e = heures(e, 1); } else if (!de(2)) e = minute(e); };
      for (const zone of melanger([[25.1, 19, 33, 29], [19, 25.1, 24.9, 31], [15, 19, 19.9, 27]] as const satisfies readonly Rect[]).slice(0, 1 + de(3))) for (let k = 0; k < 12; k++) {
        const x = oterMurs(e, zone, 1);
        if (x === e) break;
        e = x;
        attendre();
      }
      // Remettre : à chaque tour, ce qui se laisse poser parmi ce qui manque.
      let reste: (() => { ok: boolean })[] = [];
      const essais = [...bonnes.map((r) => () => tracerPiece(e, p(r[0], r[1]), p(r[2], r[3]), O)), ...perces.map((o) => () => {
        const la = (e: EtatJeu) => trousDe(e).some((q) => q.type === o.type && Math.hypot(q.x - o.x, q.y - o.y) < 0.02);
        const r = la(e) ? { ok: false as const } : M.poserOuvertureAuPoint(e, o.type, o, 0.1);
        return r.ok && la(r.etat) ? r : { ok: false };
      })];
      reste = melanger(essais);
      for (let tour = 0; tour < 6; tour++) for (const x of reste) {
        const r = x() as { ok: boolean; etat?: EtatJeu };
        if (!r.ok) continue;
        e = r.etat!;
        attendre();
      }
      e = minute(e);
      if (portrait(e) !== but) continue;
      remises++;
      expect(aFaire(e), `graine ${graine}`).toEqual({ quantites: {}, heures: 0 });
      expect(rendu(pleine, heures(e, 8)), `graine ${graine}`).toEqual({});
    }
    expect(remises).toBeGreaterThan(35);
  });
});

describe('ce qui ne change pas', () => {
  it('tirer un mur ne demande que ce qui s’ajoute', () => {
    const h = deux.maisons.find((x) => x.id === ID)!;
    const mur = h.murs!.find((w) => [w.a, w.b].every((c) => Math.abs(versMonde(h, h.coins!.find((x) => x.id === c)!).x - D.o.x - 29) < 0.01))!;
    const [large, etroite] = [1, -1].map((d) => aFaire(minute(ok(M.deplacerPan(deux, ID, mur.id, d)).etat)).heures).sort((a, b) => b - a);
    expect(large).toBeGreaterThan(0);
    expect(large).toBeLessThan(neuve(LA).heures / 2);
    expect(etroite).toBe(0);
  });
  it('une pièce jamais finie : ôtée puis remise, son avance revient ; ailleurs, non', () => {
    const b = une.simulation!.batis!.find((x) => x.id === ID)!;
    // La moitié des fondations de la rallonge est faite.
    const entame = minute(tracer(une, LA));
    const e = { ...entame, simulation: { ...entame.simulation!, batis: entame.simulation!.batis!.map((x) => (x.id === ID ? { ...x, postes: { ...x.postes, 'piquets/mur/bois': b.postes['piquets/mur/bois']! + 8, 'fondations/mur/bois': b.postes['fondations/mur/bois']! + 4 } } : x)) } } as EtatJeu;
    const avant = aFaire(e);
    const otee = heures(oterMurs(e, EST), 3);
    expect(aFaire(minute(tracer(otee, LA)))).toEqual(avant);
    const sud: Rect = [20.5, 25, 24.5, 29];
    expect(aFaire(minute(tracer(otee, sud)))).toEqual(neuve(sud));
    expect(aFaire(minute(tracer(oterMurs(e, EST), sud)))).toEqual(neuve(sud));
  });
  it('sauvée et relue pendant les six heures : la même chose', () => {
    const relire = (e: EtatJeu) => ok(M.deserialiser(M.serialiser(e)) as { ok: true; etat: EtatJeu }).etat;
    const e = relire(heures(sans, 3));
    expect(aFaire(minute(tracer(e, LA))).heures).toBe(0);
    const sud: Rect = [20.5, 25, 24.5, 29];
    const travaux = relire(minute(tracer(e, sud)));
    expect(aFaire(travaux)).toEqual(neuve(sud));
    // Pendant les travaux, l'ancienne maison tient debout, sans la pièce ôtée.
    expect(S.pourDessin(travaux).maisons.find((h) => h.id === ID)!.pieces).toHaveLength(1);
  });
});

it('ni bois ni pierre n’apparaissent ni ne disparaissent, à travers cent gestes au hasard', () => {
  const places: Rect[] = [LA, [25, 21, 29, 25], [25, 20.5, 30, 24.5], [20.5, 25, 24.5, 29], [16, 20.5, 20, 24.5], [34, 26, 38, 30]];
  let g = 7;
  const de = (n: number) => (g = (g * 1103515245 + 12345) % 2147483648) % n;
  let e = deux;
  let compte = ecarts(e);
  const passes: EtatJeu[] = [];
  const total = (x: EtatJeu) => x.simulation!.batis!.reduce((n, b) => n + (b.postes['toit/toit/chaume'] ?? 0), 0);
  for (let k = 0; k < 100; k++) {
    const bati0 = total(e);
    const rendu0 = e.simulation!.bilan.rendu.paille ?? 0;
    passes.push(e);
    switch (de(4)) {
      case 0: { const c = places[de(6)]!; const t = tracerPiece(e, p(c[0], c[1]), p(c[2], c[3]), O); if (t.ok) e = t.etat; break; }
      case 1: e = oterMurs(e, EST, 1 + de(4)); break;
      case 2: e = oterMurs(e, [19, 25.1, 26, 31], 1 + de(4)); break;
      default: e = annuler(passes[Math.max(0, passes.length - 1 - de(5))]!, e);
    }
    e = heures(e, de(4));
    compte = comparer(compte, e, `geste ${k}`);
    // Le bâti ne grandit jamais tout seul : personne ici n'a de quoi bâtir un toit.
    expect(total(e), `geste ${k}`).toBeLessThanOrEqual(bati0 + 1e-6);
    if (total(e) < bati0 - 1e-6) expect(e.simulation!.bilan.rendu.paille ?? 0, `geste ${k}`).toBeGreaterThan(rendu0);
  }
});
});
