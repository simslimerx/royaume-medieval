import { describe, expect, it } from 'vitest';
import { METIERS, type IdMetier } from '../../src/donnees/metiers';
import { RECETTES_EXTERIEUR, RECETTES_MEUBLES, TRANSFORMATIONS, type Transformation } from '../../src/donnees/recettes';
import { RESSOURCES, type IdFabriquee, type IdPrimaire, type IdRessource } from '../../src/donnees/ressources';
import {
  additionner, coutExterieur, coutMeuble, coutRecette, coutRessource, deplier, evaluateur, joursEnClair, nombre, pieces, quantiteEnClair, recetteEnClair, valeurDemolition,
} from '../../src/economie';
import { exterieurs, ids, meubles } from './outils';

const toutes = Object.keys(RESSOURCES) as IdRessource[];
const fabriquees = Object.keys(TRANSFORMATIONS) as IdFabriquee[];
const S = (m: IdMetier): number => METIERS[m].salaire;
const V = (id: IdPrimaire): number => RESSOURCES[id].valeur!;

describe('coutRessource', () => {
  it('vaut la valeur de base pour une ressource primaire', () => {
    for (const id of toutes) if (RESSOURCES[id].valeur !== undefined) expect(coutRessource(id)).toBe(RESSOURCES[id].valeur);
  });

  it('se vérifie à la main : planches, puis farine et pain', () => {
    expect(coutRessource('planches')).toBeCloseTo((2 * V('bois') + 0.25 * S('menuisier')) / 4);
    const farine = 4 * V('ble') + 0.25 * S('meunier');
    expect(coutRessource('farine')).toBeCloseTo(farine);
    expect(coutRessource('pain')).toBeCloseTo((farine + V('bois') + 0.5 * S('boulanger')) / 10);
  });

  it('n’ajoute que du travail : la valeur produite dépasse les entrées exactement du salaire versé', () => {
    for (const id of fabriquees) {
      const t = TRANSFORMATIONS[id];
      const entrees = ids(t.materiaux).reduce((s, e) => s + t.materiaux[e]! * coutRessource(e), 0);
      const ajout = coutRessource(id) * t.produit - entrees;
      expect(ajout, id).toBeCloseTo(t.jours * S(t.metier));
      expect(ajout, id).toBeGreaterThan(0);
    }
  });

  it('répercute un prix du marché sur toute la chaîne, et seulement sur elle', () => {
    for (const id of toutes) {
      const [avant, apres] = [coutRessource(id), coutRessource(id, { bois: V('bois') * 3 })];
      if (deplier({ [id]: 1 }).primaires.bois) expect(apres, id).toBeGreaterThan(avant);
      else expect(apres, id).toBe(avant);
    }
    expect(coutRessource('planches', { bois: V('bois') + 1 }) - coutRessource('planches')).toBeCloseTo(2 / 4);
    expect(coutRessource('planches')).toBe(evaluateur()('planches'));
  });

  it('refuse un prix illisible ou une ressource inconnue', () => {
    expect(() => coutRessource('bois', { bois: -1 })).toThrow('Prix illisible');
    expect(() => coutRessource('planches', { bois: NaN })).toThrow('Prix illisible');
    expect(() => coutRessource('licorne' as IdRessource)).toThrow('inconnue');
    expect(() => coutRessource('toString' as IdRessource)).toThrow('inconnue');
  });

  it('se calcule pour toutes les ressources (aucune boucle), et signale une boucle si on en crée une', () => {
    for (const id of toutes) expect(coutRessource(id), id).toBeGreaterThan(0);
    const boucle: Record<string, Transformation> = { ...TRANSFORMATIONS, farine: { ...TRANSFORMATIONS.farine, materiaux: { pain: 1 } } };
    expect(() => evaluateur({}, boucle)('pain')).toThrow('Boucle dans les recettes : pain → farine → pain');
  });
});

describe('coût d’un meuble ou d’un objet', () => {
  it('additionne matériaux et main-d’œuvre', () => {
    const c = coutMeuble('table_bois');
    const r = RECETTES_MEUBLES.table_bois!;
    expect(c.materiaux).toEqual(r.materiaux);
    expect(c.jours).toBe(r.jours);
    expect(c.mainDoeuvre).toBe(r.jours * S(r.metier));
    expect(c.coutMateriaux).toBeCloseTo(ids(r.materiaux).reduce((s, id) => s + r.materiaux[id]! * coutRessource(id), 0));
    expect(c.total).toBeCloseTo(c.coutMateriaux + c.mainDoeuvre);
  });

  it('tout ce qui est en bois renchérit quand le bois devient rare, pas le reste', () => {
    const rare = { bois: V('bois') * 4 };
    expect(coutMeuble('table_bois', rare).total).toBeGreaterThan(coutMeuble('table_bois').total);
    expect(coutMeuble('table_bois', rare).mainDoeuvre).toBe(coutMeuble('table_bois').mainDoeuvre);
    expect(coutExterieur('muret_pierre', 5, rare).total).toBe(coutExterieur('muret_pierre', 5).total);
  });

  it('compte au mètre les objets tracés, pas les objets posés', () => {
    expect(coutExterieur('muret_pierre', 7.5).total).toBeCloseTo(7.5 * coutExterieur('muret_pierre').total);
    expect(coutExterieur('muret_pierre', 7.5).materiaux.pierre).toBeCloseTo(7.5 * RECETTES_EXTERIEUR.muret_pierre!.materiaux.pierre!);
    expect(coutExterieur('chene', 7.5)).toEqual(coutExterieur('chene'));
    expect(coutExterieur('haie', 0).total).toBe(0);
    expect(() => coutExterieur('haie', NaN)).toThrow('Longueur illisible');
  });

  it('refuse un identifiant sans recette', () => {
    expect(() => coutMeuble('licorne')).toThrow('licorne');
    expect(() => coutExterieur('constructor')).toThrow('constructor');
  });

  it('s’additionne', () => {
    const c = additionner([coutMeuble('banc'), coutMeuble('banc'), coutMeuble('bougie')]);
    expect(c.total).toBeCloseTo(2 * coutMeuble('banc').total + coutMeuble('bougie').total);
    expect(c.materiaux.planches).toBe(2 * RECETTES_MEUBLES.banc!.materiaux.planches!);
    expect(additionner([]).total).toBe(0);
  });
});

describe('deplier', () => {
  it('remonte jusqu’à la récolte', () => {
    expect(deplier({ pain: 10 }).primaires).toEqual({ ble: 4, bois: 1 });
    expect(deplier({ pain: 10 }).travail).toEqual({ meunier: 0.25, boulanger: 0.5 });
    expect(deplier({ bois: 3 })).toEqual({ primaires: { bois: 3 }, travail: {} });
    expect(deplier({})).toEqual({ primaires: {}, travail: {} });
  });

  it('explique tout le coût de chaque objet du jeu : récoltes + travail', () => {
    for (const c of [...meubles.map((m) => coutMeuble(m.id)), ...exterieurs.map((e) => coutExterieur(e.id, 3))]) {
      const { primaires, travail } = deplier(c.materiaux);
      const recoltes = ids(primaires).reduce((s, id) => s + primaires[id as IdPrimaire]! * coutRessource(id), 0);
      const ateliers = (Object.keys(travail) as IdMetier[]).reduce((s, m) => s + travail[m]! * S(m), 0);
      expect(recoltes + ateliers + c.mainDoeuvre).toBeCloseTo(c.total);
    }
  });
});

describe('valeurDemolition', () => {
  it('rend une part des matériaux, jamais le travail', () => {
    const c = coutMeuble('coffre');
    const d = valeurDemolition(c, { taux: 0.5 });
    expect(d.materiaux.planches).toBe(c.materiaux.planches! / 2);
    expect(d.valeur).toBeCloseTo(c.coutMateriaux / 2);
    expect(valeurDemolition(c, { taux: 0 }).valeur).toBe(0);
    expect(() => valeurDemolition(c, { taux: 1.5 })).toThrow('Taux');
  });

  it('ne permet pas de gagner de l’argent en construisant pour démolir', () => {
    for (const m of meubles) expect(valeurDemolition(coutMeuble(m.id)).valeur, m.id).toBeLessThan(coutMeuble(m.id).total);
  });
});

describe('textes', () => {
  it('écrit les recettes en français', () => {
    expect(recetteEnClair({ materiaux: { planches: 4, clous: 2 }, jours: 1, metier: 'menuisier' })).toBe('4 planches, 2 poignées de clous, 1 jour de menuisier');
    expect(recetteEnClair({ plant: 'jeune chêne', materiaux: { bois: 1 }, jours: 1.5, metier: 'jardinier' })).toBe('jeune chêne, 1 bûche, 1,5 jour de jardinier');
    expect(recetteEnClair({ materiaux: {}, jours: 0.25, metier: 'macon' })).toBe('¼ de jour de maçon');
    expect(recetteEnClair({ materiaux: {}, jours: 3, metier: 'orfevre' })).toBe('3 jours d’orfèvre');
    expect(quantiteEnClair('peaux', 1.5)).toBe('1,5 peau');
    expect(joursEnClair(2)).toBe('2 jours');
  });

  it('arrondit les nombres à la française', () => {
    expect(nombre(1234.567)).toBe('1\u202f234,57');
    expect(nombre(0.12345, 4)).toBe('0,1235');
    expect(pieces(2.125)).toBe('2,1');
    expect(pieces(1999.6)).toBe('2\u202f000');
  });

  it('une recette exécutée n fois coûte n fois plus', () => {
    const r = RECETTES_MEUBLES.banc!;
    expect(coutRecette(r, 4).total).toBeCloseTo(4 * coutRecette(r).total);
  });
});
