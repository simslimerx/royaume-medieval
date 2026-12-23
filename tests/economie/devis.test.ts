import { describe, expect, it } from 'vitest';
import { PLANS } from '../../src/donnees/plans';
import { OUVRIERS_HABITUELS, RECETTES_MURS, RECETTES_OUVERTURES, RECETTES_SOLS, RECETTES_TOITS } from '../../src/donnees/recettes';
import { type Devis, type PlanAChiffrer, coutRecette, devisMaison, valeurDemolition } from '../../src/economie';

const rect = (x: number, y: number, l: number, h: number): { x: number; y: number }[] => [{ x, y }, { x: x + l, y }, { x: x + l, y: y + h }, { x, y: y + h }];
const poste = (d: Devis, p: string, materiau?: string): number => d.postes.find((x) => x.poste === p && x.materiau === materiau)?.quantite ?? 0;

/** Deux pièces de 3 × 4 m côte à côte : 6 × 4 m dehors (20 m de murs), 4 m de cloison commune, 24 m². */
const DEUX: PlanAChiffrer = {
  toit: 'chaume',
  pieces: [
    { id: 'a', contour: rect(0, 0, 3, 4), sol: 'terre_battue', mur: 'bois' },
    { id: 'b', contour: rect(3, 0, 3, 4), sol: 'bois', mur: 'bois' },
  ],
  ouvertures: [
    { id: 'p1', type: 'porte', pieceId: 'a', cote: 3, position: 0.5, largeur: 0.9 },
    { id: 'p2', type: 'porte', pieceId: 'a', cote: 1, position: 0.5, largeur: 0.9 },
    { id: 'f1', type: 'fenetre', pieceId: 'b', cote: 1, position: 0.5, largeur: 0.8 },
  ],
};

describe('devisMaison', () => {
  it('mesure une petite maison comme à la main, la cloison partagée comptée une fois', () => {
    const d = devisMaison(DEUX);
    expect(poste(d, 'mur', 'bois')).toBeCloseTo(20);
    expect(poste(d, 'cloison', 'bois')).toBeCloseTo(4);
    expect(poste(d, 'sol', 'terre_battue')).toBeCloseTo(12);
    expect(poste(d, 'sol', 'bois')).toBeCloseTo(12);
    expect(poste(d, 'toit', 'chaume')).toBeCloseTo(24);
    expect(poste(d, 'porte')).toBe(2);
    expect(poste(d, 'fenetre')).toBe(1);
    expect(d.surface).toBeCloseTo(24);
    expect(d.postes.map((p) => p.unite)).toEqual(['m', 'm', 'm²', 'm²', 'm²', 'pièce', 'pièce']);
  });

  it('a pour total la somme des recettes', () => {
    const d = devisMaison(DEUX);
    const attendu = [
      coutRecette(RECETTES_MURS.bois!.exterieur, 20), coutRecette(RECETTES_MURS.bois!.cloison, 4), coutRecette(RECETTES_SOLS.terre_battue!, 12),
      coutRecette(RECETTES_SOLS.bois!, 12), coutRecette(RECETTES_TOITS.chaume!, 24), coutRecette(RECETTES_OUVERTURES.porte, 2), coutRecette(RECETTES_OUVERTURES.fenetre),
    ];
    expect(d.total).toBeCloseTo(attendu.reduce((s, c) => s + c.total, 0));
    expect(d.total).toBeCloseTo(d.coutMateriaux + d.mainDoeuvre);
    expect(d.jours).toBeCloseTo(attendu.reduce((s, c) => s + c.jours, 0));
    // Bûches : murs 20 × 4, cloison 4 × 3, chaume 24 × 0,5, portes 2 × 4, fenêtre 2.
    expect(d.materiaux.bois).toBeCloseTo(80 + 12 + 12 + 8 + 2);
  });

  it('gère un mur partagé en partie et des murs de deux matériaux', () => {
    const d = devisMaison({
      toit: 'tuiles',
      pieces: [
        { id: 'a', contour: rect(0, 0, 4, 4), sol: 'pierre', mur: 'pierre' },
        { id: 'b', contour: rect(4, 1, 2, 2), sol: 'pierre', mur: 'bois' },
      ],
      ouvertures: [],
    });
    expect(poste(d, 'mur', 'pierre')).toBeCloseTo(16 - 2);
    expect(poste(d, 'mur', 'bois')).toBeCloseTo(8 - 2);
    expect(poste(d, 'cloison', 'pierre') + poste(d, 'cloison', 'bois')).toBeCloseTo(2);
    expect(poste(d, 'sol', 'pierre')).toBeCloseTo(20);
  });

  it('ne dépend pas du sens du contour et ignore une ouverture sans mur', () => {
    const inverse: PlanAChiffrer = {
      ...DEUX,
      pieces: DEUX.pieces.map((p) => ({ ...p, contour: [...p.contour].reverse() })),
      ouvertures: [{ id: 'x', type: 'porte', pieceId: 'absente', cote: 0, position: 0.5, largeur: 1 }],
    };
    const d = devisMaison(inverse);
    expect(d.surface).toBeCloseTo(24);
    expect(poste(d, 'mur', 'bois')).toBeCloseTo(20);
    expect(poste(d, 'porte')).toBe(0);
  });

  it('va plus vite avec plus d’ouvriers, pour le même prix', () => {
    const [un, trois] = [devisMaison(DEUX, { ouvriers: 1 }), devisMaison(DEUX, { ouvriers: 3 })];
    expect(un.joursChantier).toBe(Math.ceil(un.jours - 1e-6));
    expect(trois.joursChantier).toBe(Math.ceil(un.jours / 3 - 1e-6));
    expect(trois.total).toBe(un.total);
    expect(devisMaison(DEUX).ouvriers).toBe(OUVRIERS_HABITUELS);
    expect(() => devisMaison(DEUX, { ouvriers: 0 })).toThrow('ouvrier');
  });

  it('suit les prix du marché, et la démolition rend une part des matériaux', () => {
    const d = devisMaison(DEUX);
    const rare = devisMaison(DEUX, { prix: { bois: 3 } });
    expect(rare.coutMateriaux).toBeGreaterThan(d.coutMateriaux);
    expect(rare.mainDoeuvre).toBe(d.mainDoeuvre);
    const rendu = valeurDemolition(d, { taux: 0.5 });
    expect(rendu.valeur).toBeCloseTo(d.coutMateriaux / 2);
    expect(rendu.materiaux.verre).toBe(0.5);
  });

  it('chiffre un plan vide à zéro et refuse un matériau inconnu', () => {
    expect(devisMaison({ toit: 'chaume', pieces: [], ouvertures: [] })).toMatchObject({ total: 0, surface: 0, joursChantier: 0, postes: [] });
    expect(() => devisMaison({ ...DEUX, toit: 'nuages' })).toThrow('nuages');
  });

  it('chiffre tous les plans tout faits, avec toutes leurs ouvertures', () => {
    for (const p of PLANS) {
      const d = devisMaison(p.maison);
      expect(d.total, p.id).toBeGreaterThan(0);
      expect(poste(d, 'porte') + poste(d, 'fenetre'), p.id).toBe(p.maison.ouvertures.length);
    }
  });
});
