import { describe, expect, it } from 'vitest';
import { contexte } from '../../src/jeu/interface/actions';
import { texteDe } from '../../src/modele';
import { telephone } from './outils';

const posee = () => {
  const t = telephone();
  t.s.changerOutil('jardin');
  t.s.prendre({ genre: 'exterieur', type: 'panneau', modele: 0 });
  t.toucher(9, 9);
  const cible = t.s.selection.cible!;
  return { ...t, cible, lire: () => texteDe(t.s.partie.etat, cible) };
};

describe('écrire sur une pancarte', () => {
  it('s’ouvre à la pose, montre l’aperçu, et ne fait qu’un pas à la validation', () => {
    const t = posee();
    expect(t.s.ecriture).not.toBeNull();
    for (const x of ['F', 'Fe', 'Ferme', 'Ferme des Tilleuls']) t.s.apercuTexte(x);
    expect(t.lire()).toBeUndefined();
    expect(texteDe(t.s.affichage().apercu!, t.cible)).toBe('Ferme des Tilleuls');
    t.s.finirEcriture(true);
    expect(t.lire()).toBe('Ferme des Tilleuls');
    expect(t.s.affichage().apercu).toBeUndefined();
    expect(t.pas()).toBe(2); // la pose, puis le texte
  });

  it('Échap laisse l’ancien texte ; toucher la carte valide', () => {
    const t = posee();
    t.s.apercuTexte('Un');
    t.toucher(3, 14);
    expect(t.lire()).toBe('Un');
    expect(t.s.selection.cible).toEqual(t.cible);
    contexte(t.s).actions.find((a) => a.id === 'ecrire')!.faire();
    t.s.apercuTexte('Deux');
    t.s.finirEcriture(false);
    expect(t.lire()).toBe('Un');
    expect(t.pas()).toBe(2);
  });

  it('le même texte ne fait aucun pas ; vide, il s’efface', () => {
    const t = posee();
    t.s.apercuTexte('Un');
    t.s.finirEcriture(true);
    t.s.ecrire(t.cible);
    t.s.apercuTexte('Un ');
    t.s.finirEcriture(true);
    expect(t.pas()).toBe(2);
    t.s.ecrire(t.cible);
    t.s.apercuTexte('');
    t.s.finirEcriture(true);
    expect(t.lire()).toBeUndefined();
  });

  it('les gestes sur la carte sont suspendus', () => {
    const t = posee();
    const vue = { ...t.s.camera.vue };
    t.glisser([[9, 9], [12, 11]]);
    t.deux({ x: 195, y: 400 }, 0.6, 1.5);
    expect(t.s.camera.vue).toEqual(vue);
    expect(t.s.ecriture).not.toBeNull();
    expect(t.pas()).toBe(1);
  });

  it('un arbre ne propose pas d’écrire', () => {
    const t = telephone();
    t.s.prendre({ genre: 'exterieur', type: 'chene', modele: 0 });
    t.toucher(9, 9);
    expect(t.s.ecriture).toBeNull();
    expect(contexte(t.s).actions.map((a) => a.id)).not.toContain('ecrire');
  });
});
