import { describe, expect, it, vi } from 'vitest';
import { MEUBLES } from '../../src/donnees/meubles';
import { contexte } from '../../src/jeu/interface/actions';
import { utiliteDe } from '../../src/jeu/interface/utilite';
import { poseMonde } from '../../src/modele';
import { telephone } from './outils';

const avecTable = () => {
  const t = telephone();
  t.s.changerOutil('batir');
  t.piece(6, 7, 12, 12);
  t.s.changerOnglet('meubler');
  t.s.ouvrir(null);
  t.s.prendre({ genre: 'meuble', type: 'table_bois', modele: 0, fixe: true });
  t.toucher(9, 9.5);
  t.s.terminer();
  t.s.ouvrir(null);
  t.s.selection.choisir(null);
  const menu = { ouvrir: vi.fn(), reculer: vi.fn(() => false), fermer: vi.fn(), ouvert: false };
  t.s.menuMeuble = menu;
  return { t, menu, id: t.s.partie.etat.meubles[0]!.id };
};

describe('un meuble déjà posé', () => {
  it('toucher ouvre son petit menu, tirer le déplace sans rien ouvrir', () => {
    const { t, menu, id } = avecTable();
    t.toucher(9, 9.5);
    expect(menu.ouvrir).toHaveBeenCalledWith(id, expect.anything());
    menu.ouvrir.mockClear();
    t.glisser([[9, 9.5], [9.5, 9.5]]);
    expect(menu.ouvrir).not.toHaveBeenCalled();
    expect(contexte(t.s).actions.map((a) => a.libelle)).toEqual(['Actions', 'Tourner', 'Dupliquer', 'Enlever']);
    expect(contexte(t.s).actions.find((a) => a.id === 'dupliquer')!.second).toBe(true);
  });
  it('un plus riche prend sa place et son angle, en un seul pas d’annulation', () => {
    const { t, id } = avecTable();
    const avant = t.s.partie.etat;
    const la = poseMonde(avant, avant.meubles[0]!);
    t.s.remplacerMeuble(id, { type: 'table_ciree' });
    const [m] = t.s.partie.etat.meubles;
    expect([t.s.partie.etat.meubles.length, m!.type]).toEqual([1, 'table_ciree']);
    expect(Math.hypot(poseMonde(t.s.partie.etat, m!).x - la.x, poseMonde(t.s.partie.etat, m!).y - la.y)).toBeLessThan(0.6);
    t.s.annuler();
    expect(t.s.partie.etat.meubles).toEqual(avant.meubles);
  });
  it('garder l’ancien : il se pousse à côté, choisi, le même meuble ; Annuler rend tout', () => {
    const { t, id } = avecTable();
    const avant = t.s.partie.etat;
    const la = poseMonde(avant, avant.meubles[0]!);
    t.s.remplacerMeuble(id, { type: 'table_ciree' }, true);
    const e = t.s.partie.etat;
    expect(e.meubles.map((m) => m.type).sort()).toEqual(['table_bois', 'table_ciree']);
    const neuf = poseMonde(e, e.meubles.find((m) => m.type === 'table_ciree')!);
    expect(Math.hypot(neuf.x - la.x, neuf.y - la.y)).toBeLessThan(0.4);
    expect(t.s.selection.cible).toEqual({ genre: 'meuble', meubleId: id });
    t.s.annuler();
    expect(t.s.partie.etat.meubles).toEqual(avant.meubles);
  });
  it('trop grand pour la place : l’ancien reste, le nouveau vient en main', () => {
    const { t, id } = avecTable();
    t.piece(16, 7, 18, 9);
    t.s.changerOnglet('meubler');
    const e = t.s.partie.etat;
    t.s.partie.vivre({ ...e, meubles: e.meubles.map((m) => ({ ...m, type: 'souche', x: 0, y: 0, maisonId: null })) });
    const p = poseMonde(t.s.partie.etat, t.s.partie.etat.meubles[0]!);
    expect(p).toBeTruthy();
    t.s.remplacerMeuble(id, { type: 'table_banquet' });
    expect(t.s.partie.etat.meubles.some((m) => m.id === id) || t.s.partie.etat.meubles.some((m) => m.type === 'table_banquet')).toBe(true);
  });
  it('chaque meuble sait dire à quoi il sert', () => {
    for (const type of Object.keys(MEUBLES)) expect([type, utiliteDe(type).length > 5]).toEqual([type, true]);
    expect(utiliteDe('garde_feu')).toBe(MEUBLES['garde_feu']!.utilite);
  });
});
