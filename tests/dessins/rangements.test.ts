import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { enregistrerOmbre } from '../../src/jeu/moteur/enregistreur';
import type { ObjetScene } from '../../src/rendu/contrat';
import { envPourHeure } from '../../src/rendu/env';
import { creerMeuble } from '../../src/rendu/meubles';
import { creerMobilier } from '../../src/rendu/mobilier';
import { creerCruche, creerOutre } from '../../src/rendu/mobilier/soif';
import { dessinerPersonne } from '../../src/rendu/personnages';
import { dessinerImageSoif } from '../../src/rendu/ressources';
import { dessinerSentiersHerbe, etatSentier, foulure } from '../../src/rendu/terrain';
import { climatEssai } from '../terrain/cartes';
import { poserFauxNavigateur, relever } from './faux-contexte';

beforeAll(() => poserFauxNavigateur((nom, valeur) => vi.stubGlobal(nom, valeur)));
afterAll(() => void vi.unstubAllGlobals());
const JOUR = envPourHeure(15, { pxParM: 100, climat: climatEssai({ ete: 1 }) });
const HIVER = envPourHeure(15, { pxParM: 100, climat: climatEssai({ hiver: 1 }, 1, 1) });
const image = (objets: ObjetScene[], env = JOUR): string[] => objets.flatMap((o) => relever((c) => o.dessiner(c, env)).gestes);

describe('rangements des minéraux', () => {
  const faire = { parc_minerai: creerMobilier, appentis_charbon: creerMobilier, ratelier_barres: creerMeuble, ecrin_gemmes: creerMeuble } as const;
  for (const [type, creer] of Object.entries(faire)) it(`${type} : de vide à plein, par sorte, stable`, () => {
    for (const modele of [0, 1]) {
      const un = (o: object): string[] => image(creer(type, 0, 0, 0, { graine: 4, modele, ...o }));
      const tailles = [0, 0.25, 0.5, 0.75, 1].map((plein) => un({ plein }).length);
      for (let i = 1; i < 5; i++) expect(tailles[i]!).toBeGreaterThan(tailles[i - 1]!);
      expect(un({})).toEqual(un({ plein: 1 }));
      expect(un({ plein: 0.5 })).toEqual(un({ plein: 0.5 }));
      expect(un({ stock: {} })).toEqual(un({ plein: 0 }));
    }
    const sorte = { parc_minerai: ['minerai_or', 'charbon'], appentis_charbon: ['charbon', 'charbon_bois'], ratelier_barres: ['fer', 'cuivre'], ecrin_gemmes: ['diamant', 'or'] }[type]!;
    const [a, b] = sorte.map((s) => image(creer(type, 0, 0, 0, { graine: 4, modele: 0, stock: { [s]: 1000 } })).join());
    expect(a).not.toBe(b);
    image(creer(type, 0, 0, 0, { graine: 4 }), HIVER);
    expect(enregistrerOmbre(creer(type, 0, 0, 0, { graine: 4 }), JOUR).maillage?.sommets.every(Number.isFinite)).toBe(true);
  });
  it('le parc et l’appentis se bâtissent peu à peu', () => {
    for (const type of ['parc_minerai', 'appentis_charbon']) {
      const l = [0.1, 0.5, 0.9].map((avance) => image(creerMobilier(type, 0, 0, 0, { graine: 4, modele: 0, atelier: 'chantier', avance })).join());
      expect(new Set(l).size).toBe(3);
    }
  });
});

describe('de quoi boire', () => {
  it('outre et cruche : pleines, vides, à terre, sur une table', () => {
    for (const creer of [creerOutre, creerCruche]) {
      expect(image(creer(3, { plein: 0 }))).not.toEqual(image(creer(3)));
      expect(image(creer(3))).toEqual(image(creer(3)));
      image(creer(3), HIVER);
      expect(creer(3, { sur: 'table' })[0]!.couche).toBe('meuble');
      expect(creer(3, { sur: 'table' })[0]!.dessinerOmbre).toBeUndefined();
    }
    for (const id of ['outre', 'outre_vide', 'cruche', 'cruche_vide'] as const) relever((c) => dessinerImageSoif(c, id, 1));
  });
  it('l’outre pend à la taille, sauf quand on la boit', () => {
    const p = { role: 'paysan', graine: 4 } as const;
    const gens = (o: object): string => relever((c) => dessinerPersonne(c, p, o)).gestes.join();
    expect(new Set([gens({}), gens({ outre: 0 }), gens({ outre: 1 })]).size).toBe(3);
    expect(gens({ pose: 'boire_outre', phase: 0.5, outre: 1 })).toBe(gens({ pose: 'boire_outre', phase: 0.5 }));
  });
});

describe('sentiers dans l’herbe', () => {
  const chemin = Array.from({ length: 20 }, (_, i) => ({ x: i * 0.5, y: 2 + Math.sin(i * 0.5) }));
  const zone = { x0: 0, y0: 0, x1: 10, y1: 5 };
  const peindre = (passages: number, o = {}, z = zone, c = chemin): string[] => relever((x) => dessinerSentiersHerbe(x, [{ graine: 5, chemin: c, passages }], z, { echelle: 40, ...o })).gestes;
  it('trois états, dans l’ordre des passages', () => {
    expect([2, 15, 45, 150].map((n) => etatSentier(foulure(n)))).toEqual([null, 'couchee', 'clairsemee', 'terre']);
    const n = [15, 45, 150].map((p) => peindre(foulure(p)).filter((g) => g.startsWith('fill')).length);
    expect(n[1]!).toBeGreaterThan(n[0]!);
    expect(n[2]!).toBeGreaterThan(n[1]!);
    expect(peindre(1)).toEqual(peindre(1));
  });
  it('rien hors de l’herbe, rien sous la neige', () => {
    expect(peindre(1, { herbe: () => 0 }).filter((g) => g.startsWith('fill'))).toEqual([]);
    expect(peindre(1, { climat: climatEssai({ hiver: 1 }, 1, 1) })).toEqual([]);
  });
  it('tourne toujours dans le même sens : un croisement, même à contresens, ne se creuse pas', () => {
    const aire = (g: string): number => {
      const p = g.split(' ').slice(2).filter((q) => q.includes(',')).map((q) => q.split(',').map(Number) as [number, number]).slice(0, 4);
      return p.reduce((s, a, i) => { const b = p[(i + 1) % 4]!; return s + a[0] * b[1] - b[0] * a[1]; }, 0);
    };
    const [aller, retour] = [chemin, [...chemin].reverse()].map((c) => peindre(1, {}, zone, c).filter((g) => g.startsWith('fill #a5') || g.includes('165,131,90')).map((g) => Math.sign(aire(g))));
    expect(aller!.length).toBeGreaterThan(0);
    expect(new Set([...aller!, ...retour!]).size).toBe(1);
  });
});
