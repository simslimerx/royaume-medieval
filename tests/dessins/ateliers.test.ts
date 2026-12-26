import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { creerTasAuSol, sorteDeTas } from '../../src/rendu/chantiers';
import { envPourHeure } from '../../src/rendu/env';
import { ETATS_ATELIERS, TAILLES_ATELIERS, type EtatAtelier, type TypeAtelier, creerMobilier } from '../../src/rendu/mobilier';
import { TEINTES_BRUTES } from '../../src/rendu/ressources/minerais';
import { enregistrerOmbre } from '../../src/jeu/moteur/enregistreur';
import { climatEssai } from '../terrain/cartes';
import { poserFauxNavigateur, relever } from './faux-contexte';

beforeAll(() => poserFauxNavigateur((nom, valeur) => vi.stubGlobal(nom, valeur)));
afterAll(() => void vi.unstubAllGlobals());

const JOUR = envPourHeure(15, { pxParM: 100, temps: 1.3, climat: climatEssai({ ete: 1 }) });
const HIVER = envPourHeure(15, { pxParM: 100, temps: 1.3, climat: climatEssai({ hiver: 1 }, 1, 1) });
/** `coulee` est la fin de `cuire`. Rien d'autre n'éclaire. */
const ALLUMES: ReadonlySet<EtatAtelier> = new Set(['cuire', 'coulee']);
const types = Object.keys(ETATS_ATELIERS) as TypeAtelier[];

describe('ateliers du dehors', () => {
  for (const type of types) for (const atelier of ETATS_ATELIERS[type]) it(`${type}, ${atelier} : se dessine, tient dans sa place, n’éclaire que s’il brûle`, () => {
    for (const modele of [0, 1]) for (const avance of [undefined, 0.1, 0.6, 1]) {
      const faire = () => creerMobilier(type, 0, 0, 0, { graine: 7, modele, atelier, avance });
      const objets = faire();
      const dessin = objets.map((o) => relever((c) => o.dessiner(c, JOUR)));
      expect(dessin[0]!.gestes.length).toBeGreaterThan(20);
      expect(faire().map((o) => relever((c) => o.dessiner(c, JOUR)).gestes)).toEqual(dessin.map((d) => d.gestes));
      const { l, h } = TAILLES_ATELIERS[type];
      const [mx, my] = [Math.max(...dessin[0]!.points.map((p) => Math.abs(p[0]))), Math.max(...dessin[0]!.points.map((p) => Math.abs(p[1])))];
      expect(mx).toBeLessThan(l / 2 + 0.45);
      expect(my).toBeLessThan(h / 2 + 0.45);
      expect(objets.some((o) => o.lumieres?.(JOUR).length)).toBe(ALLUMES.has(atelier));
      // Seul le second objet bouge : le corps peut rester en mémoire.
      const plusTard = objets.map((o) => relever((c) => o.dessiner(c, { ...JOUR, temps: 2.1 })).gestes);
      expect(plusTard[0]).toEqual(dessin[0]!.gestes);
      if (ALLUMES.has(atelier)) expect(plusTard[1]).not.toEqual(dessin[1]!.gestes);
      for (const o of objets) relever((c) => o.dessiner(c, HIVER));
      const { maillage, tampons } = enregistrerOmbre(objets, JOUR);
      if (type !== 'meule_charbon' || atelier !== 'chantier') expect((maillage?.sommets.length ?? 0) + tampons.length).toBeGreaterThan(0);
      expect(maillage?.sommets.every(Number.isFinite) ?? true).toBe(true);
    }
  });
  it('chaque état a son dessin ; un état d’un autre atelier donne celui du catalogue ; le produit se voit', () => {
    const image = (type: TypeAtelier, atelier?: EtatAtelier, contenu?: string): string => creerMobilier(type, 0, 0, 0, { graine: 7, modele: 0, atelier, contenu }).map((o) => relever((c) => o.dessiner(c, JOUR)).gestes.join()).join();
    for (const type of types) {
      const l = ETATS_ATELIERS[type].map((e) => image(type, e));
      expect(new Set(l).size).toBe(l.length);
      expect(l).toContain(image(type));
    }
    expect(image('bas_fourneau', 'couverte')).toBe(image('bas_fourneau'));
    expect(new Set(['briques', 'tuiles', 'chaux'].map((q) => image('meule_briques', 'prete', q))).size).toBe(3);
    expect(new Set(['fer', 'cuivre', 'etain', 'plomb', 'argent', 'or', 'bronze', 'acier'].map((q) => image('four_fondeur', 'prete', q))).size).toBe(8);
  });
});

describe('minerais à terre', () => {
  it('des tas différents, stables, qui grandissent', () => {
    const image = (r: string, q: number): string[] => creerTasAuSol(r, q, 4).flatMap((o) => relever((c) => o.dessiner(c, JOUR)).gestes);
    const ids = [...Object.keys(TEINTES_BRUTES), 'charbon'];
    expect(ids).toHaveLength(11);
    for (const r of ids) {
      expect(sorteDeTas(r)).toBe('mineraux');
      expect(image(r, 60)).toEqual(image(r, 60));
      expect(image(r, 60).length).toBeGreaterThan(image(r, 2).length);
    }
    expect(new Set(ids.map((r) => image(r, 60).join())).size).toBe(ids.length);
  });
});
