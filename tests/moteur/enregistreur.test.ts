import { describe, expect, it } from 'vitest';
import { sansMursLibres } from '../../src/jeu/moteur/atelier';
import { enregistrerPastilles, repere } from '../../src/jeu/moteur/enregistreur';
import type { PlanMaison, PlanMurs } from '../../src/modele/plan';
import { accorder } from '../../src/modele/pont';
import type { ObjetScene } from '../../src/rendu/contrat';
import { envPourHeure } from '../../src/rendu/env';
import { creerMaison } from '../../src/rendu/maison';

describe('faux canevas', () => {
  it('rend une matrice complète, comme DOMMatrix', () => {
    const m = repere([2, 1, -1, 3, 5, 7]);
    const p = m.transformPoint({ x: 4, y: -2 });
    expect(p).toEqual({ x: 15, y: 5 });
    const q = m.inverse().transformPoint(p);
    expect(q.x).toBeCloseTo(4, 12);
    expect(q.y).toBeCloseTo(-2, 12);
    const { a, b, c, d, e, f } = m.multiply(m.inverse());
    [a, b, c, d, e, f].forEach((v, i) => expect(v).toBeCloseTo([1, 0, 0, 1, 0, 0][i]!, 12));
    expect(repere([1, 2, 2, 4, 0, 0]).inverse().a).toBeNaN();
  });

  it('la donne aux dessins qui la lisent', () => {
    let vu = { x: 0, y: 0 };
    const o: ObjetScene = { couche: 'mur', dessiner(ctx) { ctx.translate(3, 4); ctx.scale(2, 2); vu = ctx.getTransform().inverse().transformPoint({ x: 5, y: 8 }); } };
    enregistrerPastilles(o, envPourHeure(0));
    expect(vu).toEqual({ x: 1, y: 2 });
  });
});

describe('maison prolongée d’un mur libre', () => {
  const plan = (libre: boolean): PlanMurs => {
    let n = 0;
    const id = (g: string): string => `${g}-${++n}`;
    const coins = [[0, 0], [6, 0], [6, 4], [0, 4], [11, 4]].slice(0, libre ? 5 : 4).map(([x, y], i) => ({ id: `c${i}`, x: x!, y: y! }));
    const murs = [[0, 1], [1, 2], [2, 3], [3, 0], [2, 4]].slice(0, libre ? 5 : 4).map(([a, b], i) => ({ id: `m${i}`, a: `c${a}`, b: `c${b}`, materiau: 'pierre' }));
    const nu = accorder({ id: 'm', x: 0, y: 0, angle: 0, graine: 5, toit: 'chaume', pieces: [], ouvertures: [], coins, murs, salles: [] }, id, null, 'bois');
    return accorder({ ...nu, ouvertures: [{ id: 'o', type: 'fenetre', pieceId: '', cote: 0, position: 0, largeur: 1, murId: 'm0', surMur: 0.5 }] }, id, nu);
  };
  const lueurs = (p: PlanMaison) => {
    const lampe: ObjetScene = { couche: 'meuble', dessiner() {}, lumieres: () => [{ x: 0, y: 0, rayon: 4, couleur: '#fff', intensite: 1 }] };
    const ids = p.pieces.map((q) => q.id);
    return enregistrerPastilles(creerMaison(p, { opaciteToit: 1, piecesEclairees: ids, meubles: Object.fromEntries(ids.map((i) => [i, [lampe]])) }).find((o) => o.couche === 'mur')!, envPourHeure(0));
  };

  it('ne prend pas les pierres du mur libre pour des fenêtres', () => {
    const attendues = lueurs(plan(false));
    expect(attendues.length).toBeGreaterThan(0);
    expect(lueurs(sansMursLibres(plan(true)))).toEqual(attendues);
  });
});
