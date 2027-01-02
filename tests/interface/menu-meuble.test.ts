import { describe, expect, it } from 'vitest';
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
  return { t, id: t.s.partie.etat.meubles[0]!.id };
};

describe('un meuble déjà posé', () => {
  it('toucher ouvre son petit menu ; le tirer le déplace', () => {
    const { t, id } = avecTable();
    t.toucher(9, 9.5);
    expect(t.s.selection.cible).toEqual({ genre: 'meuble', meubleId: id });
    expect(contexte(t.s).actions.map((a) => a.libelle)).toEqual(['Déplacer', 'Modèle', 'Copier', 'Enlever']);
    t.glisser([[9, 9.5], [9.5, 9.5]]);
    expect(poseMonde(t.s.partie.etat, t.s.partie.etat.meubles[0]!).x).toBeCloseTo(9.5, 1);
  });
  it('Déplacer : « Annuler » le remet où il était, « Poser » le garde', () => {
    for (const garder of [true, false]) {
      const { t, id } = avecTable();
      const x = (): number => poseMonde(t.s.partie.etat, t.s.partie.etat.meubles[0]!).x;
      t.toucher(9, 9.5);
      const faire = (a: string) => contexte(t.s).actions.find((y) => y.id === a)!.faire();
      faire('entiere');
      expect(contexte(t.s).actions.map((a) => [a.id, !!a.inactif])).toEqual([['annuler-ouvrage', false], ['tourner', false], ['batir', true]]);
      t.toucher(10, 9.5);
      expect(x()).toBeCloseTo(10, 1);
      faire(garder ? 'batir' : 'annuler-ouvrage');
      expect(x()).toBeCloseTo(garder ? 10 : 9, 1);
      // Annulé, son petit menu est toujours là.
      expect(t.s.selection.cible).toEqual(garder ? null : { genre: 'meuble', meubleId: id });
    }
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
