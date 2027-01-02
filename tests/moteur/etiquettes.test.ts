import { describe, expect, it } from 'vitest';
import { type Etiquette, DESSOUS, LARGEUR_MAX, MARGES_DEFAUT, PIED, couperTexte, mesurerEtiquette, opaciteZoom, rangerEtiquettes } from '../../src/jeu/moteur/etiquettes';
import { poseExterieur } from '../../src/jeu/moteur/sujets';

const mesurer = (t: string): number => [...t].length * 7;
const creer = (id: string, x: number, y: number, texte = 'Le moulin'): Etiquette => ({
  id, texte, mesure: mesurerEtiquette(texte, mesurer), x, y, haut: 0.1, choisie: false, active: false, placee: false, etage: 0, presence: 0, opacite: 0, pied: 0, gauche: 0, sommet: 0, px: 0, py: 0, distance: 0,
});
const vue = (echelle: number, cx = 0, cy = 0) => ({ cx, cy, echelle, largeur: 390, hauteur: 844, marges: MARGES_DEFAUT });
const poses = (l: Etiquette[]) => l.filter((e) => e.placee);
const gene = (a: Etiquette, b: Etiquette) => a.gauche < b.gauche + b.mesure.l && b.gauche < a.gauche + a.mesure.l && a.sommet < b.sommet + b.mesure.h && b.sommet < a.sommet + a.mesure.h;

describe('seuils', () => {
  it('apparaît vers 28 px/m, en fondu, et reste quand on est tout près', () => {
    expect(opaciteZoom('auto', false, 20)).toBe(0);
    expect(opaciteZoom('auto', false, 28)).toBeCloseTo(0.5, 1);
    expect(opaciteZoom('auto', false, 60)).toBe(1);
    expect(opaciteZoom('auto', false, 170)).toBe(1);
    for (let e = 10; e < 200; e += 0.5) expect(Math.abs(opaciteZoom('auto', false, e) - opaciteZoom('auto', false, e + 0.5))).toBeLessThan(0.15);
  });
  it('respecte les réglages et l’objet choisi', () => {
    expect(opaciteZoom('toujours', false, 10)).toBe(1);
    expect(opaciteZoom('jamais', true, 60)).toBe(0);
    expect(opaciteZoom('auto', true, 10)).toBe(1);
  });
  it('ne clignote pas quand le zoom tremble autour du seuil', () => {
    const l = [creer('a', 0, 0)];
    for (let i = 0; i < 20; i++) rangerEtiquettes(l, vue(28), 'auto', 30);
    let bascules = 0;
    let avant = l[0]!.active;
    for (let i = 0; i < 100; i++) {
      rangerEtiquettes(l, vue(26.3 + (i % 2) * 0.5), 'auto', 16);
      if (l[0]!.active !== avant) bascules++;
      avant = l[0]!.active;
    }
    expect(bascules).toBeLessThanOrEqual(1);
  });
});

describe('le nom d’un lieu, en Regarder', () => {
  const nom = (id: string, x: number, y: number): Etiquette => ({ ...creer(id, x, y, 'La Grande Halle'), nom: true });
  it('se lit de plus loin qu’un texte libre, mais pas de tout là-haut', () => {
    expect([opaciteZoom('auto', false, 12, true), opaciteZoom('auto', false, 12), opaciteZoom('auto', false, 6, true)]).toEqual([1, 0, 0]);
  });
  it('deux pancartes côte à côte : la seconde passe dessous, puis d’un côté, puis plus haut ; sans place, elle se cache', () => {
    const l = Array.from({ length: 8 }, (_, i) => nom(`n${i}`, i * 0.2, 0));
    for (let i = 0; i < 20; i++) rangerEtiquettes(l, vue(14), 'auto', 30);
    const la = poses(l);
    expect(la.map((e) => e.etage)).toEqual(expect.arrayContaining([0, DESSOUS]));
    expect(la.length).toBeGreaterThan(2);
    expect(la.length).toBeLessThan(8);
    for (const a of la) for (const b of la) if (a !== b) expect(gene(a, b)).toBe(false);
  });
  it('d’un côté, son pied reste en face de la pancarte', () => {
    const l = [nom('a', 0, 0), nom('b', 5, 0.2), nom('c', 5, -0.2)];
    for (let i = 0; i < 20; i++) rangerEtiquettes(l, vue(14), 'auto', 30);
    for (const e of poses(l)) { expect(e.pied).toBeGreaterThanOrEqual(e.gauche); expect(e.pied).toBeLessThanOrEqual(e.gauche + e.mesure.l); expect(Math.abs(e.pied - e.px)).toBeLessThan(1); }
  });
});

describe('découpe du texte', () => {
  it('tient sur une ligne, sinon deux, sinon finit par des points de suspension', () => {
    expect(couperTexte('Le moulin', mesurer)).toEqual(['Le moulin']);
    expect(couperTexte('Auberge de la Couronne et du Cerf', mesurer)).toEqual(['Auberge de la Couronne et', 'du Cerf']);
    const long = couperTexte('Défense de nourrir les oies du seigneur après la tombée de la nuit', mesurer);
    expect(long).toHaveLength(2);
    expect(long[1]!.endsWith('…')).toBe(true);
    for (const t of long) expect(mesurer(t)).toBeLessThanOrEqual(LARGEUR_MAX);
  });
  it('abrège un mot interminable et ignore les blancs', () => {
    const [mot, ...reste] = couperTexte('x'.repeat(60), mesurer);
    expect(reste).toEqual([]);
    expect(mesurer(mot!)).toBeLessThanOrEqual(LARGEUR_MAX);
    expect(couperTexte('   ', mesurer)).toEqual([]);
  });
});

describe('étiquettes qui se gênent', () => {
  const serrees = () => [creer('a', 0, 0), creer('b', 0.4, 0.05), creer('c', -0.4, 0.1), creer('d', 0.2, -0.1), creer('e', 0.1, 0.2)];
  it('ne se recouvrent jamais, et montent d’un étage quand il y a la place', () => {
    const l = serrees();
    rangerEtiquettes(l, vue(50), 'auto', 500);
    const p = poses(l);
    expect(p.length).toBeGreaterThan(1);
    expect(p.length).toBeLessThan(5);
    for (const a of p) for (const b of p) if (a !== b) expect(gene(a, b)).toBe(false);
  });
  it('gardent leur place quand la carte glisse', () => {
    const l = serrees();
    rangerEtiquettes(l, vue(50), 'auto', 500);
    const avant = new Map(l.map((e) => [e.id, `${e.placee}${e.etage}`]));
    for (let i = 0; i < 60; i++) {
      rangerEtiquettes(l, vue(50, Math.sin(i / 9) * 1.2, i * 0.04), 'auto', 16);
      for (const e of l) expect(`${e.placee}${e.etage}`).toBe(avant.get(e.id));
    }
  });
  it('laissent toujours paraître l’objet choisi', () => {
    const l = serrees();
    rangerEtiquettes(l, vue(50), 'auto', 500);
    const cachee = l.find((e) => !e.placee)!;
    cachee.choisie = true;
    rangerEtiquettes(l, vue(50), 'auto', 500);
    expect(cachee.placee).toBe(true);
    expect(l[0]).toBe(cachee);
  });
  it('n’en montrent pas hors de l’écran', () => {
    const l = [creer('a', 30, 0)];
    rangerEtiquettes(l, vue(50), 'toujours', 500);
    expect(l[0]!.opacite).toBe(0);
  });
});

describe('bords de l’écran', () => {
  const long = 'Auberge du Chêne vert, chez Léonie';
  it('une bulle reste toujours entière dans la zone libre, son pied en face de la pancarte', () => {
    const l = Array.from({ length: 24 }, (_, i) => creer(`p${i}`, (i % 6) * 1.6 - 4, Math.floor(i / 6) * 4 - 7, i % 2 ? long : 'Puits'));
    let vues = 0;
    let dessous = 0;
    for (let i = 0; i < 400; i++) {
      const v = vue(50, Math.sin(i / 17) * 5, Math.cos(i / 29) * 9);
      rangerEtiquettes(l, v, 'auto', 16);
      for (const e of poses(l)) {
        vues++;
        if (e.etage === DESSOUS) dessous++;
        expect(e.gauche).toBeGreaterThanOrEqual(MARGES_DEFAUT.gauche);
        expect(e.gauche + e.mesure.l).toBeLessThanOrEqual(390 - MARGES_DEFAUT.droite);
        expect(e.sommet).toBeGreaterThanOrEqual(MARGES_DEFAUT.haut);
        expect(e.sommet + e.mesure.h).toBeLessThanOrEqual(844 - MARGES_DEFAUT.bas);
        expect(e.pied).toBeGreaterThan(e.gauche);
        expect(e.pied).toBeLessThan(e.gauche + e.mesure.l);
        expect(Math.abs(e.pied - e.px)).toBeLessThan(45);
      }
    }
    expect(vues).toBeGreaterThan(500);
    expect(dessous).toBeGreaterThan(0);
  });
  it('bascule sous la pancarte quand le haut manque, et suit les marges données', () => {
    const l = [creer('a', 0, 0, long)];
    const marges = { haut: 100, droite: 0, bas: 0, gauche: 150 };
    rangerEtiquettes(l, { ...vue(50, 0, 6.2), marges }, 'auto', 500);
    expect(l[0]!.etage).toBe(DESSOUS);
    expect(l[0]!.sommet).toBeGreaterThan(l[0]!.py + PIED);
    expect(l[0]!.gauche).toBeGreaterThanOrEqual(150);
  });
});

it('écrire sur une pancarte ne repeint rien', () => {
  const e = { id: 'p', type: 'pancarte_piquet', modele: 0, graine: 1, x: 0, y: 0, angle: 0, texte: 'Puits' };
  expect(poseExterieur({ ...e, texte: 'Four' }).cle).toBe(poseExterieur(e).cle);
  expect(poseExterieur({ ...e, x: 4 }).cle).toBe(poseExterieur(e).cle);
});
