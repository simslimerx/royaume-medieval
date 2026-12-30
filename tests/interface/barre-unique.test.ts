import { describe, expect, it } from 'vitest';
import { contexte } from '../../src/jeu/interface/actions';
import { SuiviFluidite, motFluidite } from '../../src/jeu/interface/fluidite';
import { telephone } from './outils';

describe('Retour : un cran à la fois', () => {
  it('objet en main, liste, cases, puis Agir ou Regarder', () => {
    const { s } = telephone();
    expect(s.peutRevenir).toBe(false);
    expect(s.revenir()).toBe(false);
    s.ouvrirConstruire('manger');
    const table = s.construire.sections().find((x) => x.id === 'manger')!.cases[0]!;
    s.ouvrirCase(table);
    s.construire.infos = 'meuble/table_bois';
    s.revenir();
    expect([s.construire.infos, !!s.construire.liste]).toEqual([null, true]);
    s.placer({ genre: 'meuble', type: 'chaise', modele: 0 });
    expect([s.tiroir, contexte(s).actions.map((a) => a.id)]).toEqual([null, ['annuler-ouvrage', 'tourner', 'batir']]);
    s.revenir();
    expect([s.main, s.tiroir, s.outil, s.construire.section]).toEqual([null, 'construire', 'meubler', 'manger']);
    s.ouvrirCase(table);
    s.revenir();
    expect([s.construire.liste, s.tiroir]).toEqual([null, 'construire']);
    s.revenir();
    expect(s.outil).toBe('regarder');
    expect(s.peutRevenir).toBe(false);
  });
  it('le petit menu de ce qui est choisi, puis le tiroir', () => {
    const t = telephone();
    const { s } = t;
    s.changerOnglet('batir');
    t.piece(6, 7, 11, 11);
    expect(s.selection.cible?.genre).toBe('piece');
    s.revenir();
    expect([s.selection.cible, s.tiroir, s.outil]).toEqual([null, 'construire', 'batir']);
    s.revenir();
    expect(s.outil).toBe('regarder');
  });
  it('Construire rouvre la dernière section, et la pause reste liée à « Maison »', () => {
    const { s } = telephone();
    s.ouvrirConstruire('maison');
    expect(s.partie.enChantier).toBe(true);
    s.ouvrirConstruire('arbres');
    expect(s.partie.enChantier).toBe(false);
    expect([s.outil, s.tiroir]).toEqual(['jardin', 'construire']);
    s.changerOutil('regarder');
    s.ouvrirConstruire();
    expect([s.construire.section, s.tiroir]).toEqual(['arbres', 'construire']);
  });
  it('le Retour du téléphone fait comme « Effacer le tracé », d’un seul geste ; Refaire rend tout', () => {
    for (const telephoneRetour of [true, false]) {
      const t = telephone();
      t.s.ouvrirConstruire('maison');
      t.s.prendreMur();
      t.toucher(6, 7);
      t.toucher(11, 7);
      t.toucher(11, 11);
      expect(t.s.partie.etat.enceintes?.[0]?.murs).toHaveLength(2);
      if (telephoneRetour) t.s.revenir();
      else contexte(t.s).actions.find((a) => a.id === 'annuler-ouvrage')!.faire();
      expect([t.s.partie.etat.enceintes?.length ?? 0, t.s.main, t.s.tiroir]).toEqual([0, null, 'construire']);
      while (t.s.peutRefaire) t.s.refaire();
      expect(t.s.partie.etat.enceintes?.[0]?.murs).toHaveLength(2);
    }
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
