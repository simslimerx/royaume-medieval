import { SCENES } from '../../src/jeu/interface/scenesAide';
import { describe, expect, it } from 'vitest';
import { SUJETS, chercherGestes, gestesDe } from '../../src/jeu/interface/aide';

const tous = gestesDe(true).map(([titre, texte]) => ({ titre, texte }));
const trouver = (x: string): string[] => chercherGestes(tous, x).map((g) => g.titre);

describe('l’Aide, par sujet', () => {
  it('chaque geste est dans un sujet, et un seul ; aucun sujet ne nomme un geste absent', () => {
    const ranges = SUJETS.flatMap((s) => s.gestes);
    expect(SUJETS).toHaveLength(10);
    expect(new Set(ranges).size).toBe(ranges.length);
    expect([...ranges].sort()).toEqual(tous.map((g) => g.titre).sort());
  });
  it('chaque geste a son morceau de vraie carte, et aucune scène ne reste sans geste', () => {
    expect(Object.keys(SCENES).sort()).toEqual(tous.map((g) => g.titre).sort());
    for (const [titre, scene] of Object.entries(SCENES)) {
      const s = scene();
      expect(s.large, titre).toBeGreaterThan(2);
      expect(s.signes, titre).not.toMatch(/undefined|NaN/);
    }
  });
  it('cherche sans accents ni majuscules, au pluriel aussi, et les titres d’abord', () => {
    expect(trouver('CLOTURES')[0]).toBe('Tracer une clôture');
    expect(trouver('impôts')[0]).toBe('Les impôts');
    expect(trouver('pain')[0]).toBe('Farine, pain, bière, toile et pots');
    expect(trouver('pain').length).toBeGreaterThan(1);
    expect(trouver('porte fenetre')[0]).toBe('Porte ou fenêtre');
    expect(trouver('d’argile')).toContain('Paille, osier, argile, racines');
  });
  it('pardonne une faute de frappe, et rien d’autre', () => {
    expect(trouver('cloutre')).toContain('Tracer une clôture');
    expect(trouver('zommer')).toEqual(['Zoomer', ...trouver('zommer').slice(1)]);
    expect(trouver('troupeuax')).toContain('Élever des troupeaux');
    expect(trouver('dragon')).toEqual([]);
    expect(trouver('  ')).toEqual([]);
    expect(trouver('!!')).toEqual([]);
  });
  it('dit comment faire entrer ses bêtes jusqu’aux réserves, là où l’on confie son âne, et une seule fois', () => {
    const quand = tous.filter((g) => /allée large et dégagée/.test(g.texte));
    expect(quand.map((g) => g.titre)).toEqual(['Les transporteurs']);
    expect(quand[0]!.texte).toContain('Laisse une allée large et dégagée jusqu’à tes réserves : tes bêtes y entreront avec leur meneur. Sinon, elles attendent au bord. Dans une cour close, elles entrent par le portail avec lui.');
    expect(trouver('allée')).toContain('Les transporteurs');
  });
});
