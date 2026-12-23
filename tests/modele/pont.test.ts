import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { devisMaison } from '../../src/economie';
import * as M from '../../src/modele';
import { creerVillage } from '../../src/jeu/interface/essai/village';
import { aire, distance } from '../../src/modele/geometrie';
import type { Numeroteur } from '../../src/modele/graphe';
import { type Piece, type PlanMaison, type PlanMurs, placerOuvertures, segmentsMur } from '../../src/modele/plan';
import { accorder, versMurs } from '../../src/modele/pont';
import { batiments } from '../../src/apercu/plans-village';
import { creerAlea } from '../../src/rendu/alea';
import type { Vec } from '../../src/rendu/contrat';
import { envPourHeure } from '../../src/rendu/env';
import { creerMaison } from '../../src/rendu/maison';
import { brancherCarte } from '../../src/modele';
import { climatPour, generateur } from '../../src/carte';
import { geler, p } from './outils';

const compteur = (): Numeroteur => {
  let n = 5000;
  return (genre) => `${genre}-${++n}`;
};
const murer = (plan: PlanMaison): PlanMurs => {
  const m = versMurs(geler(plan), compteur());
  if (!m) throw new Error('conversion impossible');
  return m;
};
const net = (c: readonly Vec[]): Vec[] => c.filter((q, i) => {
  const [a, b] = [c[(i - 1 + c.length) % c.length]!, c[(i + 1) % c.length]!];
  return Math.abs((q.x - a.x) * (b.y - a.y) - (q.y - a.y) * (b.x - a.x)) > 1e-3 * distance(a, b);
});

/** La maison convertie dit exactement la même chose que l'ancienne à tous ses lecteurs. */
function comparer(plan: PlanMaison, contexte: string, tolerance = 1e-6): PlanMurs {
  const m = murer(plan);
  expect(m.pieces.map((q) => [q.id, q.sol, q.salle]), contexte).toEqual(plan.pieces.map((q) => [q.id, q.sol, undefined]));
  m.pieces.forEach((q, i) => {
    const [x, y] = [net(q.contour), net(plan.pieces[i]!.contour)];
    expect(x.length, `coins de ${q.id}, ${contexte}`).toBe(y.length);
    x.forEach((c, k) => expect(distance(c, y[k]!), `contour de ${q.id}, ${contexte}`).toBeLessThanOrEqual(tolerance));
  });
  const [a, b] = [segmentsMur(plan), segmentsMur(m)];
  // Une maison peut enfermer une cour : ses murs y sont déjà, elle n'en ajoute aucun.
  expect(b.map((s) => [s.type, s.piece, s.autre, s.mur]), contexte).toEqual(a.map((s) => [s.type, s.piece, s.autre, s.mur]));
  b.forEach((s, i) => {
    for (const k of ['a', 'b', 'normale'] as const) expect(distance(s[k], a[i]![k]), `mur ${i}, ${contexte}`).toBeLessThanOrEqual(tolerance);
  });
  const [c, d] = [placerOuvertures(plan, a), placerOuvertures(m, b)];
  expect(d.map((o) => [o.ouverture.id, o.ouverture.type, o.ouverture.style, b.indexOf(o.segment)]), contexte).toEqual(c.map((o) => [o.ouverture.id, o.ouverture.type, o.ouverture.style, a.indexOf(o.segment)]));
  d.forEach((o, i) => {
    expect(distance(o.centre, c[i]!.centre), contexte).toBeLessThanOrEqual(tolerance);
    expect(Math.abs(o.largeur - c[i]!.largeur), contexte).toBeLessThanOrEqual(tolerance);
  });
  // Remettre d'accord une maison déjà d'accord ne change rien.
  expect(accorder(m, () => { throw new Error('identifiant neuf inutile'); }), contexte).toEqual(m);
  return m;
}

const piece = (id: string, pts: [number, number][], mur = 'bois'): Piece => ({ id, sol: 'bois', mur, contour: pts.map(([x, y]) => p(x, y)) });
const rect = (id: string, x0: number, y0: number, x1: number, y1: number, mur?: string): Piece => piece(id, [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], mur);
const maison = (...pieces: Piece[]): PlanMaison => ({ id: 'm', x: 3, y: 2, angle: 0.3, toit: 'chaume', graine: 7, pieces, ouvertures: [] });

describe('une vieille maison devient une maison faite de murs', () => {
  it('tous les plans tout faits, à l’identique, au même prix', () => {
    for (const plan of M.PLANS) {
      const vieux = { id: 'm', x: 0, y: 0, angle: 0, graine: 3, ...plan.maison };
      const m = comparer(vieux, plan.nom);
      const rond = (x: unknown): unknown => JSON.parse(JSON.stringify(x, (_, v: unknown) => (typeof v === 'number' ? Math.round(v * 1e6) / 1e6 : v)));
      expect(rond(devisMaison(m)), plan.nom).toEqual(rond(devisMaison(vieux)));
      expect(segmentsMur(m).map((s) => s.cote), plan.nom).toEqual(segmentsMur(vieux).map((s) => s.cote));
      expect(m.toit).toBe(vieux.toit);
    }
  });

  it('les bâtiments du village d’aperçu', () => {
    for (const b of batiments()) comparer({ id: 'm', x: 0, y: 0, angle: 0, graine: 3, ...b.maison }, b.nom);
  });

  it('toutes les maisons du pays d’essai', { timeout: 60000 }, async () => {
    brancherCarte(generateur, climatPour);
    const etat = await creerVillage();
    expect(etat.maisons.length).toBeGreaterThan(5);
    for (const m of etat.maisons) comparer(m, m.id);
  });

  it('matériaux différents, contour à l’envers, sommet voulu, cour intérieure', () => {
    const deux = comparer(maison(rect('a', 0, 0, 4, 4, 'pierre'), rect('b', 4, 0, 8, 4, 'bois')), 'deux matériaux');
    expect(deux.murs.map((m) => m.materiau).sort()).toEqual(['bois', 'bois', 'bois', 'pierre', 'pierre', 'pierre', 'pierre']);
    const envers = rect('b', 4, 1, 8, 3);
    envers.contour.reverse();
    comparer(maison(rect('a', 0, 0, 4, 4), envers), 'à l’envers');
    const voulu = comparer(maison(piece('a', [[0, 0], [2, 0], [4, 0], [4, 4], [0, 4]])), 'sommet voulu');
    expect(voulu.pieces[0]!.contour).toHaveLength(5);
    const cour = comparer(maison(rect('a', 0, 0, 10, 3), rect('b', 0, 3, 3, 8), rect('c', 7, 3, 10, 8), rect('d', 0, 8, 10, 11)), 'cour');
    expect(cour.salles.filter((s) => s.cour)).toHaveLength(1);
  });

  it('des pièces jointes à quelques centimètres près se recollent', () => {
    const m = comparer(maison(rect('a', 0, 0, 4, 4), rect('b', 4.03, 1.02, 8, 3)), 'écart', 0.08);
    // La façade de la première pièce reste bien droite.
    expect(m.pieces[0]!.contour).toEqual([p(0, 0), p(4, 0), p(4, 4), p(0, 4)]);
  });

  it('une maison déjà faite de murs est rendue telle quelle', () => {
    const m = murer(maison(rect('a', 0, 0, 4, 4)));
    expect(versMurs(m, compteur())).toBe(m);
  });
});

/** Maisons bâties et déformées par les commandes d'aujourd'hui. */
function maisonsAuHasard(graine: number): readonly PlanMaison[] {
  const a = creerAlea(graine);
  let etat = M.etatInitial(graine);
  const essayer = (r: M.ResultatDetaille): void => { if (r.ok) etat = r.etat; };
  for (let k = 0; k < 40; k++) {
    const m = etat.maisons.length ? a.choix(etat.maisons) : null;
    const q = m && a.choix(m.pieces);
    const t = a.suivant();
    if (!m || !q || t < 0.35) {
      const d = p(a.entre(0, 20), a.entre(0, 20));
      const angle = M.angleDeTrace(etat, d);
      const o = { aimant: a.chance(0.8), distance: 0.4, angle };
      const u = M.aimanterPoint(etat, d, o).point;
      essayer(M.creerPiece(etat, u, M.aimanterPoint(etat, p(u.x + a.entre(-6, 6), u.y + a.entre(-6, 6)), o).point, { angle, mur: a.choix(['bois', 'pierre']) }));
    } else if (t < 0.5) essayer(M.deplacerArete(etat, m.id, q.id, a.entier(0, q.contour.length - 1), a.entre(-2, 2)));
    else if (t < 0.6) essayer(M.couperCoin(etat, m.id, q.id, a.entier(0, q.contour.length - 1), a.entre(0.5, 1.5)));
    else if (t < 0.65) essayer(M.insererSommet(etat, m.id, q.id, a.entier(0, q.contour.length - 1)));
    else if (t < 0.75) essayer(M.changerMur(etat, m.id, q.id, a.choix(['bois', 'pierre'])));
    else essayer(M.poserOuverture(etat, { type: a.choix(['porte', 'fenetre']), maisonId: m.id, pieceId: q.id, cote: a.entier(0, q.contour.length - 1), ou: a.suivant() }));
  }
  return etat.maisons;
}

describe('maisons au hasard', () => {
  it('se convertissent toutes, sans perdre ni pièce, ni sol, ni ouverture', { timeout: 60000 }, () => {
    let [vues, exactes] = [0, 0];
    for (let g = 1; g <= 150; g++) {
      for (const m of maisonsAuHasard(g)) {
        vues++;
        const contexte = `graine ${g}, ${m.id}`;
        const n = murer(m);
        expect(n.pieces.map((q) => [q.id, q.sol]), contexte).toEqual(m.pieces.map((q) => [q.id, q.sol]));
        n.pieces.forEach((q, i) => expect(Math.abs(Math.abs(aire(q.contour)) - Math.abs(aire(m.pieces[i]!.contour))), contexte).toBeLessThan(0.6));
        expect(placerOuvertures(n).map((o) => o.ouverture.id), contexte).toEqual(placerOuvertures(m).map((o) => o.ouverture.id));
        try {
          comparer(m, contexte);
          exactes++;
        } catch { /* pièces jointes à quelques centimètres près : elles se recollent */ }
      }
    }
    expect(vues).toBeGreaterThan(200);
    expect(exactes / vues).toBeGreaterThan(0.97);
  });
});

describe('le dessin ne voit pas la différence', () => {
  /** Note tout ce qui se dessine, au centième de millimètre. */
  const enregistrer = (journal: string[]): CanvasRenderingContext2D => {
    const dire = (v: unknown): unknown => (typeof v === 'number' ? Math.round(v * 1e5) / 1e5 + 0 : v instanceof Chemin ? v.dit : typeof v === 'object' ? 'objet' : v);
    const base: Record<string, unknown> = {
      canvas: { width: 900, height: 900 }, globalAlpha: 1,
      getTransform: () => ({ a: 48, b: 0, c: 0, d: 48, e: 0, f: 0, inverse: () => ({ a: 1 / 48, b: 0, c: 0, d: 1 / 48, e: 0, f: 0 }) }),
      createLinearGradient: () => ({ addColorStop: () => undefined }), createRadialGradient: () => ({ addColorStop: () => undefined }), createPattern: () => ({ setTransform: () => undefined }),
      getImageData: (_x: number, _y: number, l: number, h: number) => ({ data: new Uint8ClampedArray(l * h * 4) }),
    };
    return new Proxy(base, {
      get: (c, cle: string) => (cle in c ? c[cle] : (...args: unknown[]) => void journal.push(`${cle} ${args.map(dire).join(' ')}`)),
      set: (c, cle: string, v) => { c[cle] = v; journal.push(`${cle}= ${String(dire(v))}`); return true; },
    }) as unknown as CanvasRenderingContext2D;
  };
  class Chemin {
    dit = '';
    constructor() {
      return new Proxy(this, { get: (c, cle: string) => (cle === 'dit' ? c.dit : (...args: unknown[]) => { c.dit += `${cle} ${args.map((v) => (typeof v === 'number' ? Math.round(v * 1e5) / 1e5 : '')).join(' ')};`; }) });
    }
  }
  beforeAll(() => {
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => enregistrer([]) }) });
    vi.stubGlobal('DOMMatrix', class {});
    vi.stubGlobal('Path2D', Chemin);
  });
  afterAll(() => void vi.unstubAllGlobals());

  const dessiner = (plan: PlanMaison, opaciteToit: number): string[] => {
    const journal: string[] = [];
    const ctx = enregistrer(journal);
    for (const heure of [14, 23]) {
      const env = envPourHeure(heure);
      for (const o of creerMaison(plan, { opaciteToit, piecesEclairees: plan.pieces.map((q) => q.id) })) {
        journal.push(`— ${o.couche}`);
        o.dessinerOmbre?.(ctx, env);
        o.dessiner(ctx, env);
        journal.push(JSON.stringify(o.lumieres?.(env) ?? [], (_, v: unknown) => (typeof v === 'number' ? Math.round(v * 1e5) / 1e5 + 0 : v)));
      }
    }
    return journal;
  };
  it.each(M.PLANS.map((x) => [x.nom, x] as const))('%s', { timeout: 60000 }, (_, plan) => {
    const vieux = { id: 'm', x: 4, y: 3, angle: 0.4, graine: 21, ...plan.maison };
    for (const opacite of [0, 1]) {
      const [a, b] = [dessiner(vieux, opacite), dessiner(murer(vieux), opacite)];
      expect(a.length).toBeGreaterThan(500);
      expect(b.length).toBe(a.length);
      expect(b.findIndex((x, i) => x !== a[i])).toBe(-1);
    }
  });
});
