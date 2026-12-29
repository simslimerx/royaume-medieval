import { describe, expect, it } from 'vitest';
import { ANIMAUX } from '../src/donnees/nature';
import { FUITE, Fuites, type ContexteFuite } from '../src/jeu/moteur/fuite';
import { FICHES_VIVANTES, type PositionAnimal, positionAnimal } from '../src/rendu/nature';

const harde = { id: 'a:4:4:0', espece: 'biche' as const, x: 200, y: 200, nombre: 4, domaine: 10 };
const pas = (f: Fuites, a: typeof harde, t: number, c: Partial<ContexteFuite>, fiche = ANIMAUX.biche): readonly PositionAnimal[] => {
  const p = Array.from({ length: a.nombre }, (_, k) => positionAnimal(a, k, t, fiche));
  return f.suivre(a, fiche, p, t, { gens: () => [], sol: () => true, tir: null, ...c }) ?? p;
};
const loinDe = (l: readonly PositionAnimal[], p: { x: number; y: number }): number => Math.min(...l.map((q) => Math.hypot(q.x - p.x, q.y - p.y)));

describe('les bêtes ont peur des gens', () => {
  it('sans personne, rien ne change', () => {
    const f = new Fuites();
    const p = [positionAnimal(harde, 0, 5)];
    expect(f.suivre(harde, ANIMAUX.biche, p, 5, { gens: () => [], sol: () => true, tir: null })).toBeNull();
    expect(f.suivre(harde, ANIMAUX.biche, p, 5, { gens: () => [{ id: 'a', x: 400, y: 400 }], sol: () => true, tir: null })).toBeNull();
  });
  it('quelqu’un approche : elles détalent sans saut ni téléportation, puis reviennent chez elles', () => {
    const f = new Fuites();
    const lui = { id: 'a', x: 200, y: 200 };
    let avant = pas(f, harde, 0, {});
    let pire = 0;
    let plusLoin = 0;
    for (let i = 1; i < 900; i++) {
      const t = i * 0.1;
      const l = pas(f, harde, t, { gens: () => (t < 8 ? [lui] : []) });
      l.forEach((q, k) => { pire = Math.max(pire, Math.hypot(q.x - avant[k]!.x, q.y - avant[k]!.y)); });
      plusLoin = Math.max(plusLoin, loinDe(l, lui));
      avant = l;
    }
    expect(plusLoin).toBeGreaterThan(FUITE.peur);
    // Jamais plus vite que la course.
    expect(pire).toBeLessThan((FUITE.vitesse + 2) * 0.1 * 1.05);
    expect(f.ailleurs(harde.id)).toBe(false);
    avant.forEach((q, k) => expect(Math.hypot(q.x - positionAnimal(harde, k, 89.9).x, q.y - positionAnimal(harde, k, 89.9).y)).toBeLessThan(1e-9));
  });
  it('jamais dans l’eau ni dans la montagne ; cernées, elles restent là', () => {
    const f = new Fuites();
    // De la terre dans une bande étroite, l'eau de part et d'autre.
    const sol = (_x: number, y: number): boolean => Math.abs(y - 200) < 14;
    for (let i = 0; i < 400; i++) for (const q of pas(f, harde, i * 0.1, { sol, gens: () => [{ id: 'a', x: 192, y: 200 }] })) expect(sol(q.x, q.y)).toBe(true);
    const g = new Fuites();
    for (let i = 0; i < 50; i++) pas(g, harde, i * 0.1, { sol: () => false, gens: () => [{ id: 'a', x: 200, y: 200 }] });
    expect(g.ailleurs(harde.id)).toBe(false);
  });
  it('les perdrix s’envolent ; un tir parti de l’affût fait partir tout le monde', () => {
    const f = new Fuites();
    const bande = { ...harde, id: 'a:5:5:0', espece: 'biche' as const, nombre: 6 };
    let haut = 0;
    for (let i = 0; i < 60; i++) haut = Math.max(haut, ...pas(f, bande, i * 0.1, { tir: i === 2 ? { x: 215, y: 200 } : null }, FICHES_VIVANTES.perdrix).map((q) => q.pose.vol));
    expect(haut).toBeGreaterThan(0.9);
    expect(f.ailleurs(bande.id)).toBe(true);
  });
});
