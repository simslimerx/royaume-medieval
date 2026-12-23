import { describe, expect, it } from 'vitest';
import { MEUBLES } from '../../src/donnees/meubles';
import { SOLS } from '../../src/donnees/materiaux';
import { contexte } from '../../src/jeu/interface/actions';
import type { Session } from '../../src/jeu/interface/session';
import { RAYONS_JARDIN, entrees } from '../../src/jeu/interface/tiroirs/contenus';
import { poseMonde } from '../../src/modele';
import { telephone } from './outils';

const appuyer = (s: Session, id: string): void => { contexte(s).actions.find((a) => a.id === id)!.faire(); };
const avecPiece = () => {
  const t = telephone();
  t.s.changerOutil('batir');
  t.glisser([[6, 7], [11, 11]]);
  return t;
};

describe('nouveaux contenus dans les tiroirs', () => {
  it('les sols sont tous là, du plus modeste au plus riche', () => {
    const sols = entrees.filter((e) => e.source === 'sol');
    expect(sols.map((e) => e.id).sort()).toEqual(Object.keys(SOLS).sort());
    for (const id of ['parquet_panneaux', 'dalles_cabochons', 'parquet_marquete', 'parquet_royal', 'marbre_couleurs']) expect(sols.map((e) => e.id)).toContain(id);
    const niveaux = sols.map((e) => e.niveau!);
    expect(niveaux).toEqual([...niveaux].sort((a, b) => a - b));
  });
  it('chaque objet du dehors a son onglet, ruches, serres et réserves à part', () => {
    const rayon = (titre: string): string[] => entrees.filter((e) => RAYONS_JARDIN.find((r) => r.titre === titre)!.prend(e)).map((e) => e.id).sort();
    expect(rayon('Ruches et serres')).toEqual(['grande_serre', 'petite_serre', 'ruche_paille', 'ruche_tronc', 'rucher_planches']);
    expect(rayon('Réserves')).toEqual(['bucher', 'grenier_pilotis', 'meule_foin', 'tas_pierres', 'tas_sable']);
    for (const e of entrees.filter((x) => x.source === 'exterieur' || x.source === 'mobilier')) expect(RAYONS_JARDIN.some((r) => r.prend(e)), e.id).toBe(true);
    expect(rayon('Mobilier urbain')).not.toContain('bucher');
  });
});

describe('peau de bête', () => {
  it('on y pose une table, et chacun se saisit ; non choisie, elle laisse bouger la carte', () => {
    const t = avecPiece();
    const { s } = t;
    s.changerOutil('meubler');
    s.prendre({ genre: 'meuble', type: 'peau_bete', modele: 0, fixe: true });
    t.toucher(8.5, 9);
    s.prendre({ genre: 'meuble', type: 'table_banquet', modele: 0, fixe: true });
    t.toucher(8.5, 9);
    s.prendre(null);
    s.selection.choisir(null);
    const [peau, table] = s.partie.etat.meubles;
    expect(s.partie.etat.meubles).toHaveLength(2);
    expect(MEUBLES['table_banquet']!.l * MEUBLES['table_banquet']!.h).toBeGreaterThan(MEUBLES['peau_bete']!.l * MEUBLES['peau_bete']!.h);
    // La table est plus grande que la peau : c'est quand même elle qu'on touche.
    t.toucher(8.5, 9);
    expect(s.selection.cible).toEqual({ genre: 'meuble', meubleId: table!.id });
    t.glisser([[8.5, 9], [8.5, 10.3]]);
    s.selection.choisir(null);
    // Le bord de la peau dépasse : un glissement bouge la carte, un toucher la choisit, puis elle se déplace.
    const cx = s.camera.vue.cx;
    t.glisser([[8.5, 8.5], [8.9, 8.5]]);
    expect(s.camera.vue.cx).not.toBe(cx);
    t.toucher(8.5, 8.5);
    expect(s.selection.cible).toEqual({ genre: 'meuble', meubleId: peau!.id });
    t.glisser([[8.5, 8.5], [7.7, 8.5]]);
    expect(poseMonde(s.partie.etat, s.partie.etat.meubles[0]!).x).toBeCloseTo(7.7, 1);
  });
  it('un trophée s’accroche au mur, dos contre lui', () => {
    const t = avecPiece();
    t.s.changerOutil('meubler');
    t.s.prendre({ genre: 'meuble', type: 'trophee_chasse', modele: 0 });
    t.toucher(8, 7.55);
    t.s.prendre(null);
    const m = poseMonde(t.s.partie.etat, t.s.partie.etat.meubles[0]!);
    expect(m.angle).toBeCloseTo(0, 5);
    expect(m.y - MEUBLES['trophee_chasse']!.h / 2 - 7).toBeLessThan(0.25);
  });
});

describe('grande serre de 6 × 3,6 m', () => {
  const poser = (x: number, y: number, piece = false) => {
    const t = piece ? avecPiece() : telephone();
    t.s.camera.recadrerTerrain(false);
    t.s.changerOutil('jardin');
    t.s.prendre({ genre: 'exterieur', type: 'grande_serre', modele: 0, fixe: true });
    t.toucher(x, y);
    t.s.prendre(null);
    return t;
  };
  it('au bord, elle rentre en entier dans le terrain', () => {
    const { s } = poser(0.6, 0.6);
    expect(s.partie.etat.exterieurs[0]).toMatchObject({ x: expect.closeTo(3, 5), y: expect.closeTo(1.8, 5) });
  });
  it('sur une maison ou à moitié dedans, elle est refusée', () => {
    for (const [x, y] of [[8.5, 9], [13, 9]] as const) {
      const { s } = poser(x, y, true);
      expect(s.partie.etat.exterieurs, `${x}`).toHaveLength(0);
      expect(s.message?.texte ?? 'maison').toMatch(/maison/);
    }
    expect(poser(14.3, 9, true).s.partie.etat.exterieurs).toHaveLength(1);
  });
  it('tourne au milieu, pas contre le bord ; se déplace, se duplique, s’annule', () => {
    const t = poser(9, 9);
    const angle = (): number => t.s.partie.etat.exterieurs[0]!.angle;
    appuyer(t.s, 'tourner');
    expect(angle()).toBeCloseTo(Math.PI / 2, 5);
    t.glisser([[9, 9], [9, 25]]);
    expect(t.s.partie.etat.exterieurs[0]!.y).toBeCloseTo(17, 1);
    t.s.annuler();
    t.s.annuler();
    expect(angle()).toBe(0);
    t.s.refaire();
    expect(angle()).toBeCloseTo(Math.PI / 2, 5);
    const bord = poser(9, 1);
    appuyer(bord.s, 'tourner');
    expect(bord.s.partie.etat.exterieurs[0]!.angle).toBe(0);
    expect(bord.s.message?.texte).toBe('Cet objet sort du terrain.');
  });
});

it('les bulles de pancarte laissent la place aux ronds d’une maison choisie', () => {
  const t = avecPiece();
  expect(t.s.affichage().etiquettes).toBe('jamais');
  t.s.selection.choisir(null);
  expect(t.s.affichage().etiquettes).toBeUndefined();
});
