import { describe, expect, it } from 'vitest';
import { contexte } from '../../src/jeu/interface/actions';
import { SuiviFluidite, motFluidite } from '../../src/jeu/interface/fluidite';
import { telephone } from './outils';

describe('Retour : un cran à la fois', () => {
  it('objet en main, tiroir, onglets, barre principale', () => {
    const { s } = telephone();
    expect(s.peutRevenir).toBe(false);
    expect(s.revenir()).toBe(false);
    s.changerOnglet('meubler');
    s.prendreDuTiroir({ genre: 'meuble', type: 'chaise', modele: 0 });
    s.revenir();
    expect([s.main, s.tiroir, s.outil]).toEqual([null, 'meubles', 'meubler']);
    s.revenir();
    expect([s.tiroir, s.outil]).toEqual([null, 'meubler']);
    s.revenir();
    expect(s.outil).toBe('regarder');
    expect(s.peutRevenir).toBe(false);
  });
  it('Bâtir : la pièce choisie, puis les actions de l’outil, puis les onglets', () => {
    const t = telephone();
    const { s } = t;
    s.changerOnglet('batir');
    s.actionsOutil = true;
    expect(contexte(s).actions.map((a) => a.id)).toEqual(['tracer', 'bouger', 'aimant']);
    t.glisser([[6, 7], [11, 11]]);
    expect(s.selection.cible?.genre).toBe('piece');
    s.revenir();
    expect([s.selection.cible, s.actionsOutil]).toEqual([null, true]);
    s.revenir();
    expect([s.actionsOutil, s.outil]).toEqual([false, 'batir']);
    s.revenir();
    expect(s.outil).toBe('regarder');
  });
  it('Construire rouvre le dernier onglet, et la pause reste liée à Bâtir', () => {
    const { s } = telephone();
    s.changerOnglet('batir');
    expect(s.partie.enChantier).toBe(true);
    s.changerOnglet('routes');
    expect(s.partie.enChantier).toBe(false);
    expect([s.outil, s.tiroir]).toEqual(['jardin', 'routes']);
    s.changerOutil('regarder');
    s.changerOnglet();
    expect([s.onglet, s.tiroir]).toEqual(['routes', 'routes']);
  });
});

describe('mesure de la fluidité', () => {
  it('ne compte que les images des gestes', () => {
    const f = new SuiviFluidite();
    let t = 0;
    for (let i = 0; i < 100; i++) f.image((t += 200), false);
    expect(f.ips).toBeNull();
    for (let i = 0; i < 60; i++) f.image((t += 20), true);
    expect(f.ips).toBeCloseTo(50, 0);
    f.image((t += 120), true);
    expect(f.pire(t)).toBe(120);
    expect(f.pire(t + 5100)).toBe(0);
  });
  it('un mot simple', () => {
    expect(motFluidite(59, 34)).toBe('Fluide');
    expect(motFluidite(58, 120)).toBe('Correct');
    expect(motFluidite(24, 60)).toBe('Saccadé');
  });
});
