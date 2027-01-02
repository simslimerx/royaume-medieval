import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import {
  EAUX, animauxDuBloc, climatPour, constructible, genererCarte, gueSous, guesDe, guesOuverts, sauvagesDuBloc, type Carte, type TailleCarte,
} from '../../src/carte';
import { fabriquer } from '../../src/carte/generateur';
import { RIVIERE_LONGUE } from '../../src/carte/gues';
import { TAILLES } from './outils-carte';

vi.setConfig({ testTimeout: 60_000 });

/** Relevées AVANT l'arrivée des gués : les pays des joueurs ne doivent pas bouger d'un octet, sauvages et animaux compris. */
const AVANT: readonly (readonly [TailleCarte, number, string])[] = [
  ['petite', 37, '8c77cec932292ddd'], ['petite', 74, 'c0b62dfd3584ea0f'], ['petite', 111, '6b668c0fe0f7764c'],
  ['petite', 148, '8ae07cc3b86a85a7'], ['petite', 185, '7d81e38830ee7b8c'], ['petite', 222, '33b6e3ef90f47a4c'],
  ['petite', 259, 'e6b3bd9fbdd83f78'], ['petite', 296, '501a8dca2ac3be70'], ['petite', 333, 'ed1f9e392ae72671'],
  ['petite', 370, '0434f4303e50d0d6'], ['petite', 407, '45b0d0a902591070'], ['petite', 444, '5ba8718a011f24a6'],
  ['moyenne', 481, '119fcf09d2b761d6'], ['moyenne', 518, '24cf2110d9846c15'], ['moyenne', 555, '4d9a1aef6d6de1b4'],
  ['moyenne', 592, 'd391c5b05419a62d'], ['moyenne', 629, '3ec6cae806dd1f3c'], ['moyenne', 666, 'eb3740fd3fd15722'],
  ['grande', 703, '6e35ce176aea6b48'], ['grande', 740, '3bfeb987fd87993d'],
];
function empreinte(c: Carte): string {
  const h = createHash('sha256');
  for (const t of [c.sols, c.eaux, c.relief, c.varietes]) h.update(t);
  const vie: unknown[] = [];
  for (let y = 0; y * 32 < c.cote; y++) for (let x = 0; x * 32 < c.cote; x++) vie.push(sauvagesDuBloc(c, x, y), animauxDuBloc(c, x, y));
  return h.update(JSON.stringify([Object.keys(c), c.depart, c.lieux, c.gisements, vie])).digest('hex').slice(0, 16);
}

it('les gués ne changent aucun pays, ni en les générant ni en les lisant', () => {
  for (const [taille, graine, attendue] of AVANT) {
    const c = genererCarte(graine, taille);
    guesDe(c);
    expect(empreinte(c), `${taille} ${graine}`).toBe(attendue);
  }
});

describe.each(TAILLES)('gués de la carte %s', (taille) => {
  const cartes = Array.from({ length: { petite: 40, moyenne: 12, grande: 4, immense: 2 }[taille] }, (_, k) => fabriquer(k * 41 + 3, taille));

  it('sur une rivière seulement, praticables, les deux têtes au sec', () => {
    let vus = 0;
    for (const { carte: c } of cartes) {
      for (const g of guesDe(c)) {
        const ou = `graine ${c.graine} ${g.id}`;
        vus++;
        expect(g.largeur, ou).toBeGreaterThanOrEqual(2);
        expect(g.largeur, ou).toBeLessThanOrEqual(5);
        expect(g.profondeur, ou).toBeGreaterThanOrEqual(0.2);
        expect(g.profondeur, ou).toBeLessThanOrEqual(0.7);
        expect(Math.hypot(g.b.x - g.a.x, g.b.y - g.a.y), ou).toBeCloseTo(g.longueur, 6);
        const eaux = new Set<string>();
        for (let t = 0; t <= 1; t += 0.02) {
          for (const cote of [-0.5, 0, 0.5]) {
            const x = g.a.x + (g.b.x - g.a.x) * t - Math.sin(g.angle) * cote * g.largeur;
            const y = g.a.y + (g.b.y - g.a.y) * t + Math.cos(g.angle) * cote * g.largeur;
            eaux.add(EAUX[c.eaux[Math.floor(y) * c.cote + Math.floor(x)]!]!);
          }
        }
        expect([...eaux].sort(), ou).toEqual(['aucune', 'riviere']);
        for (const p of [g.a, g.b]) expect(constructible(c, p.x, p.y), ou).toBe(true);
      }
    }
    expect(vus).toBeGreaterThan(cartes.length / 2);
  });

  it('loin des cascades et des vieux ponts, espacés, et présents sur les rivières longues', () => {
    let longues = 0;
    let sansGue = 0;
    let metres = 0;
    let nombre = 0;
    for (const { carte: c, pays } of cartes) {
      const liste = guesDe(c);
      nombre += liste.length;
      expect(new Set(liste.map((g) => g.id)).size).toBe(liste.length);
      for (const g of liste) {
        for (const l of c.lieux) if (l.type === 'cascade' || l.type === 'vieux_pont') expect(Math.hypot(l.x - g.x, l.y - g.y), `graine ${c.graine} ${g.id}`).toBeGreaterThan(l.rayon);
        for (const h of liste) if (h !== g) expect(Math.hypot(h.x - g.x, h.y - g.y)).toBeGreaterThan(40);
      }
      pays.rivieres.forEach((r, i) => {
        metres += r.xs.length;
        if (r.xs.length < RIVIERE_LONGUE) return;
        longues++;
        if (!liste.some((g) => g.id.startsWith(`g:${i}:`))) sansGue++;
      });
    }
    // Rare exception : une rivière qui ne quitte la montagne que près du bord de la carte.
    expect(sansGue).toBeLessThanOrEqual(longues * 0.04);
    expect(metres / nombre).toBeGreaterThan(130);
    expect(metres / nombre).toBeLessThan(340);
  });
});

it('toujours les mêmes, y compris sur une copie de la carte venue d’un ouvrier', () => {
  for (const [graine, taille] of [[2, 'petite'], [3, 'moyenne'], [5, 'moyenne'], [30098, 'petite']] as const) {
    const c = genererCarte(graine, taille);
    expect(guesDe(c)).toBe(guesDe(c));
    expect(guesDe(genererCarte(graine, taille))).toEqual(guesDe(c));
    expect(guesDe(structuredClone(c))).toEqual(guesDe(c));
  }
});

it('sous un point : le passage entier, têtes comprises, et rien à côté', () => {
  const c = genererCarte(3, 'moyenne');
  const liste = guesDe(c);
  expect(liste.length).toBeGreaterThan(1);
  for (const g of liste) {
    for (const t of [0.001, 0.5, 0.999]) expect(gueSous(c, { x: g.a.x + (g.b.x - g.a.x) * t, y: g.a.y + (g.b.y - g.a.y) * t })).toBe(g);
    expect(gueSous(c, { x: g.x - Math.sin(g.angle) * (g.largeur / 2 + 0.1), y: g.y + Math.cos(g.angle) * (g.largeur / 2 + 0.1) })).toBeNull();
  }
  expect(gueSous(c, { x: c.depart.x + 20, y: c.depart.y + 20 })).toBeNull();
});

it('un pays sans rivière n’a pas de gué', () => {
  const secs = Array.from({ length: 60 }, (_, k) => genererCarte(k + 1, 'petite')).filter((c) => !c.eaux.includes(EAUX.indexOf('riviere')));
  expect(secs.length).toBeGreaterThan(0);
  for (const c of secs) expect(guesDe(c)).toEqual([]);
});

it('ouverts du printemps à l’automne, fermés tout l’hiver et tant qu’il reste de la glace', () => {
  for (const jour of [0, 11, 20, 37.9, 52, 60]) expect(guesOuverts(climatPour(jour)), `jour ${jour}`).toBe(true);
  for (const jour of [38, 43, 47.9, 48, 49.5]) expect(guesOuverts(climatPour(jour)), `jour ${jour}`).toBe(false);
});
