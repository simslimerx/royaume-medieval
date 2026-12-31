import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { contexte } from '../../src/jeu/interface/actions';
import { creerCommandes } from '../../src/jeu/interface/commandes';
import { contourMur, versMonde } from '../../src/modele';
import { telephone } from './outils';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

type Tel = ReturnType<typeof telephone>;
const etat = (t: Tel) => t.s.partie.etat;
const faire = (t: Tel, id: string): void => { contexte(t.s).actions.find((x) => x.id === id)!.faire(); };
const clavier = (t: Tel) => creerCommandes(t.s, { catalogue() {}, aide() {}, royaume() {}, diagnostic() {}, heure() {}, pointeur: () => t.px(3, 3), fermerCouche: () => false, abandonnerGeste: () => false, repondre: () => false, alerte() {} });
const RECTANGLE: [number, number][] = [[4, 7], [12, 7], [12, 12], [4, 12], [4, 7]];

describe('« Ajouter une porte ici ? » au clavier', () => {
  const question = () => {
    const t = telephone();
    t.murs(RECTANGLE);
    expect(t.s.trace.questions).toHaveLength(1);
    return t;
  };
  it('Entrée dit oui, et ne commence pas de mur', () => {
    const t = question();
    clavier(t)['valider']!();
    expect([etat(t).maisons[0]!.ouvertures.length, t.s.trace.questions.length, t.s.trace.coins]).toEqual([1, 0, 0]);
  });
  it('Échap dit non, et garde l’outil Mur', () => {
    const t = question();
    clavier(t)['echapper']!();
    expect([etat(t).maisons[0]!.ouvertures.length, t.s.trace.questions.length, t.s.trace.coins, t.s.main?.genre]).toEqual([0, 0, 0, 'mur']);
  });
});

describe('Couper', () => {
  /** Une maison dont le mur du haut (y = 7) porte une porte au milieu, en x = 8. */
  const maison = () => {
    const t = telephone();
    t.murs(RECTANGLE);
    faire(t, 'oui-porte');
    t.bati();
    t.s.selection.choisir(null);
    const m = etat(t).maisons[0]!;
    const o = m.ouvertures[0]!;
    const mur = contourMur(etat(t), { genre: 'pan', maisonId: m.id, murId: o.murId! })!.points;
    expect([mur[0]!.y, mur[1]!.y]).toEqual([7, 7]);
    return { t, largeur: o.largeur };
  };
  const coinsDuHaut = (t: Tel): number[] => {
    const m = etat(t).maisons[0]!;
    return m.coins!.map((c) => versMonde(m, c)).filter((p) => Math.abs(p.y - 7) < 0.01).map((p) => p.x).sort((a, b) => a - b);
  };
  it('coupe à l’endroit touché, la porte reste', () => {
    const { t } = maison();
    t.toucher(5.5, 7);
    faire(t, 'couper');
    expect(coinsDuHaut(t)[1]).toBeCloseTo(5.5);
    expect(etat(t).maisons[0]!.ouvertures).toHaveLength(1);
    expect(t.s.selection.partie?.genre).toBe('coin');
  });
  it('dans l’ouverture, ou sans endroit touché : juste à côté d’elle', () => {
    for (const x of [8.2, null]) {
      const { t, largeur } = maison();
      t.toucher(5.5, 7);
      t.s.selection.ici = x === null ? null : { x, y: 7 };
      faire(t, 'couper');
      const [, coupe] = coinsDuHaut(t);
      expect(coinsDuHaut(t)).toHaveLength(3);
      const ecart = Math.abs(coupe! - 8) - largeur / 2;
      expect(ecart).toBeGreaterThan(0.3);
      expect(ecart).toBeLessThan(0.36);
      if (x) expect(coupe).toBeGreaterThan(8);
      expect(etat(t).maisons[0]!.ouvertures).toHaveLength(1);
    }
  });
});

it('la copie d’une maison se voit en entier', () => {
  const t = telephone();
  t.murs([[4, 7], [9, 7], [9, 12], [4, 12], [4, 7]]);
  faire(t, 'sans-porte');
  t.bati();
  t.s.camera.recadrer({ x0: 3, y0: 6, x1: 10, y1: 13 }, { anime: false });
  t.s.passerEnMaison();
  t.s.selection.choisir({ genre: 'maison', maisonId: etat(t).maisons[0]!.id });
  faire(t, 'dupliquer');
  expect([etat(t).maisons.length, t.s.guides.apercu!.maisons.length]).toEqual([1, 2]);
  for (let i = 0; i < 60; i++) t.s.camera.avancer(0.05);
  faire(t, 'batir');
  expect(etat(t).maisons).toHaveLength(2);
  const b = t.s.boiteDe(t.s.selection.cible)!;
  const [p, q, z] = [t.px(b.x0, b.y0), t.px(b.x1, b.y1), t.s.camera.zone];
  expect([p.x >= z.x0, p.y >= z.y0, q.x <= z.x1, q.y <= z.y1]).toEqual([true, true, true, true]);
});
