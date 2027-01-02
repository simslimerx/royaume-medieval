import { describe, expect, it } from 'vitest';
import { FAMILLES_RICHES, MIEUX, PRESENTOIRS, idRiche } from '../../src/donnees/richesses-meubles';
import { MEUBLES } from '../../src/donnees/meubles';
import { creerMeuble } from '../../src/rendu/meubles';
import { auComptoir, outilsVus, placesArmurier, placesTable } from '../../src/rendu/meubles/presentoirs';
import { envPourHeure } from '../../src/rendu/env';
import { contient } from '../../src/jeu/moteur/placement';

/** Chaque chose gardée se voit, une seule fois, à sa place. */
describe('les présentoirs montrent ce qu’ils gardent', () => {
  it('le comptoir et le râtelier : un outil par place, jamais plus que de places', () => {
    for (const n of [0, 1, 7, 12]) expect(auComptoir(outilsVus({ outils: n }, 12)).filter(Boolean)).toHaveLength(n);
    for (const n of [0, 1, 15, 16, 40]) expect(outilsVus({ outils: n }, 16)).toHaveLength(Math.min(16, n));
    const l = outilsVus({ 'hache/acier': 2, 'marteau/fer': 1, outils: 1, 'araire/fer': 1 }, 12);
    expect(l.filter((o) => o.type === 'hache' && o.qualite === 'acier')).toHaveLength(2);
    // L'araire est trop gros : il reste à terre.
    expect(l).toHaveLength(4);
    expect(auComptoir(outilsVus({ 'marteau/fer': 12 }, 12)).filter(Boolean)).toHaveLength(12);
  });
  it('la table : dix choses, dix places', () => {
    const p = placesTable({ fromage: 4, tissu: 3, bijoux: 3 });
    expect(new Set(p.map((q) => `${q.x}/${q.y}`)).size).toBe(10);
    expect(placesTable({})).toEqual([]);
  });
  it.each([[{ habits_paysan: 12 }], [{ bijoux: 12 }], [{ chapeaux: 12 }], [{ manteaux: 12 }], [{ habits_cour: 2, manteaux: 3, chapeaux: 1, bijoux: 5, capuchons: 1 }], [{ habits_cour: 1 }], [{}]])('l’armurier : chacun à sa place (%o)', (stock) => {
    const n = Object.values(stock as Record<string, number>).reduce((a, b) => a + b, 0); const p = placesArmurier(stock);
    expect(p).toHaveLength(n);
    expect(new Set(p.map((q) => `${q.mannequin}/${q.place}`)).size).toBe(n);
  });
});

describe('le poêle', () => {
  const nuit = envPourHeure(23);
  it.each([0, 1, 2, 3] as const)('richesse %i : quatre lumières, une par face, jamais sur lui ; éteint, aucune', (r) => {
    const l = creerMeuble(idRiche('poele', r), 10, 10, 0).flatMap((o) => o.lumieres?.(nuit) ?? []);
    expect(l).toHaveLength(4);
    const vu = (x: number, y: number): number => l.filter((q) => contient(q.decoupe!, { x, y })).length;
    expect([vu(10, 12), vu(10, 7.5), vu(12, 9.84), vu(8, 9.84), vu(10, 9.84)]).toEqual([1, 1, 1, 1, 0]);
    for (const feu of ['vide', 'garni'] as const) expect(creerMeuble(idRiche('poele', r), 10, 10, 0, { feu }).flatMap((o) => o.lumieres?.(nuit) ?? [])).toEqual([]);
  });
});

it('chaque richesse a la même emprise que la simple, et la place annoncée', () => {
  for (const f of FAMILLES_RICHES) for (const r of [1, 2, 3] as const) {
    const [a, b] = [MEUBLES[f]!, MEUBLES[idRiche(f, r)]!];
    expect([b.l, b.h, b.categorie, b.contreMur]).toEqual([a.l, a.h, a.categorie, a.contreMur]);
    const q = (x: typeof a): number => (x.capacite && 'quantite' in x.capacite ? x.capacite.quantite : 0);
    expect(q(b)).toBe(Math.round(q(a) * (1 + MIEUX[r])));
  }
  expect(Object.entries(PRESENTOIRS).map(([id, p]) => [id, p.capacite.quantite])).toEqual([['presentoir_outils', 12], ['presentoir_armurier', 12], ['presentoir_table', 10], ['presentoir_ratelier', 16]]);
});
