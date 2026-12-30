import { describe, expect, it } from 'vitest';
import { MEUBLES } from '../../src/donnees/meubles';
import { MOBILIER } from '../../src/donnees/mobilier';
import { METIERS, type IdMetier } from '../../src/donnees/metiers';
import { COPRODUCTIONS, CULTURE_SERRE, RECETTES_EXTERIEUR, RECETTES_MEUBLES, TRANSFORMATIONS } from '../../src/donnees/recettes';
import { RESSOURCES, type IdDeBase, type IdRessource } from '../../src/donnees/ressources';
import {
  additionner, bilanSerre, coutBijou, coutExterieur, coutMeuble, coutRecette, coutRessource, deplier, evaluateur, sourcesDe, joursEnClair, nombre, pieces, quantiteEnClair, recetteEnClair, valeurDemolition,
} from '../../src/economie';
import { exterieurs, ids, meubles } from './outils';

const toutes = Object.keys(RESSOURCES) as IdRessource[];
const fabriquees = Object.keys(TRANSFORMATIONS) as (keyof typeof TRANSFORMATIONS)[];
const S = (m: IdMetier): number => METIERS[m].salaire;
const V = (id: IdDeBase): number => RESSOURCES[id].valeur!;

describe('coutRessource', () => {
  it('vaut la valeur de base pour une ressource récoltée', () => {
    for (const id of toutes) if (RESSOURCES[id].valeur !== undefined) expect(coutRessource(id)).toBe(RESSOURCES[id].valeur);
  });

  it('se vérifie à la main : planches, puis farine et pain', () => {
    expect(coutRessource('planches')).toBeCloseTo((2 * V('bois') + 0.25 * S('menuisier')) / 4);
    const farine = 4 * coutRessource('ble') + 0.25 * S('meunier');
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
    const boucle = sourcesDe({ ...TRANSFORMATIONS, farine: { ...TRANSFORMATIONS.farine, materiaux: { pain: 1 } } }, COPRODUCTIONS);
    expect(() => evaluateur({}, boucle)('pain')).toThrow('Boucle dans les recettes : pain → farine → pain');
  });
});

describe('les coproduits', () => {
  it('portent à eux tous exactement ce que le travail commun a coûté', () => {
    for (const [nom, c] of Object.entries(COPRODUCTIONS)) {
      const valeur = ids(c.produits as Record<string, never>).reduce((s, id) => s + c.produits[id]!.quantite * coutRessource(id), 0);
      expect(valeur, nom).toBeCloseTo(coutRecette(c).total, 9);
      expect(ids(c.produits as Record<string, never>).length, nom).toBeGreaterThan(1);
    }
  });

  it('se vérifient à la main : la moisson donne le blé et la paille', () => {
    const { ble, paille } = COPRODUCTIONS.moisson!.produits;
    const journee = COPRODUCTIONS.moisson!.jours * S('paysan');
    expect(coutRessource('ble')).toBeCloseTo((journee * ble!.part) / ble!.quantite);
    expect(coutRessource('paille')).toBeCloseTo((journee * paille!.part) / paille!.quantite);
  });

  it('renchérissent ensemble quand le fourrage devient rare', () => {
    const rare = { fourrage: V('fourrage') * 3 };
    for (const id of ['viande', 'suif', 'peaux', 'lait', 'laine', 'plumes'] as const) expect(coutRessource(id, rare), id).toBeGreaterThan(coutRessource(id));
    expect(coutRessource('viande', rare) / coutRessource('viande')).toBeCloseTo(coutRessource('suif', rare) / coutRessource('suif'));
  });

  it('suivent leur propre prix de marché, sans changer celui de l’autre', () => {
    expect(coutRessource('farine', { ble: 5 })).toBeGreaterThan(coutRessource('farine'));
    expect(coutRessource('paille', { ble: 5 })).toBe(coutRessource('paille'));
  });

  it('refusent des parts qui ne font pas 1, ou une ressource à deux recettes', () => {
    const moisson = COPRODUCTIONS.moisson!;
    expect(() => sourcesDe({}, { moisson: { ...moisson, produits: { ble: { quantite: 4, part: 0.8 } } } })).toThrow('ne font pas 1');
    expect(() => sourcesDe({ ble: TRANSFORMATIONS.farine }, { moisson })).toThrow('Deux recettes pour ble');
  });
});

describe('les serres et les bijoux', () => {
  const SERRES = ['petite_serre', 'grande_serre'] as const;

  it('les légumes de serre viennent d’une petite ou d’une grande serre posée, toutes deux en verre', () => {
    expect(TRANSFORMATIONS.legumes_serre.objets).toEqual(SERRES);
    for (const id of SERRES) expect(coutExterieur(id).materiaux.verre, id).toBeGreaterThan(5);
  });

  it('un panier de serre revient à 4 à 6 pièces, un peu plus que ceux des champs', () => {
    expect(coutRessource('legumes_serre')).toBeGreaterThan(coutRessource('legumes'));
    expect(coutRessource('legumes_serre')).toBeGreaterThanOrEqual(4);
    expect(coutRessource('legumes_serre')).toBeLessThanOrEqual(6);
  });

  it('bien tenues, elles se remboursent en 2 à 3 ans, la petite un peu plus vite', () => {
    const [petite, grande] = SERRES.map((id) => bilanSerre(id));
    for (const [i, b] of [petite!, grande!].entries()) {
      expect(b.construction).toBe(coutExterieur(SERRES[i]!).total);
      expect(b.annees).toBeCloseTo(b.construction / b.gainParAn);
      expect(b.annees, SERRES[i]).toBeGreaterThanOrEqual(2);
    }
    expect(petite!.annees).toBeLessThan(grande!.annees);
    expect(grande!.annees).toBeLessThanOrEqual(2.75);
    expect(bilanSerre('grande_serre', { charbon: 500 }).annees).toBe(Infinity);
  });

  it('la grande produit nettement plus, en proportion de sa surface', () => {
    const [petite, grande] = SERRES.map((id) => bilanSerre(id));
    expect(grande!.paniers / petite!.paniers).toBeGreaterThan(3);
    expect(grande!.paniers / petite!.paniers).toBeCloseTo(grande!.surface / petite!.surface);
    for (const [i, b] of [petite!, grande!].entries()) expect(b.surface).toBeCloseTo(MOBILIER[SERRES[i]!].l * MOBILIER[SERRES[i]!].h);
  });

  it('elles ne vendent jamais à perte, et gagnent le plus en hiver', () => {
    const gain = Object.entries(CULTURE_SERRE).map(([id, s]) => ({ id, gain: s.rendement * (s.prixVente * coutRessource('legumes') - coutRessource('legumes_serre')) }));
    expect(gain.map((g) => g.id)).toEqual(['printemps', 'ete', 'automne', 'hiver']);
    for (const g of gain) expect(g.gain, g.id).toBeGreaterThanOrEqual(0);
    expect(Math.max(...gain.map((g) => g.gain))).toBe(gain.at(-1)!.gain);
    for (const id of SERRES) expect(gain.reduce((s, g) => s + g.gain, 0) * bilanSerre(id).surface).toBeCloseTo(bilanSerre(id).gainParAn);
  });

  it('les légumes de serre ne viennent pas avant la première serre, ni la serre avant le verre', () => {
    expect(RESSOURCES.legumes_serre.niveau).toBeGreaterThanOrEqual(MOBILIER.petite_serre.niveau);
    for (const id of SERRES) expect(MOBILIER[id].niveau, id).toBeGreaterThanOrEqual(RESSOURCES.verre.niveau);
  });

  it('les quatre bijoux montent de l’argent au lapis-lazuli, à l’émeraude, puis au diamant', () => {
    expect(coutBijou('argent').total).toBeCloseTo(V('argent') + S('orfevre'));
    expect(coutBijou('argent').total).toBeLessThan(100);
    expect(coutBijou('lapis_lazuli').total).toBeCloseTo(V('or') + V('lapis_lazuli') + 2 * S('orfevre'));
    expect(coutBijou('emeraude').total).toBeGreaterThan(coutBijou('lapis_lazuli').total);
    expect(coutBijou('diamant').total).toBeGreaterThan(coutBijou('emeraude').total);
    expect(coutRessource('bijoux')).toBeCloseTo(coutBijou('lapis_lazuli').total);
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
    expect(coutMeuble('table_bois', { prix: rare }).total).toBeGreaterThan(coutMeuble('table_bois').total);
    expect(coutMeuble('table_bois', { prix: rare }).mainDoeuvre).toBe(coutMeuble('table_bois').mainDoeuvre);
    expect(coutExterieur('muret_pierre', 5, rare).total).toBe(coutExterieur('muret_pierre', 5).total);
  });

  it('compte au mètre les objets tracés, pas les objets posés', () => {
    expect(coutExterieur('muret_pierre', 7.5).total).toBeCloseTo(7.5 * coutExterieur('muret_pierre').total);
    expect(coutExterieur('muret_pierre', 7.5).materiaux.pierre).toBeCloseTo(7.5 * RECETTES_EXTERIEUR.muret_pierre!.materiaux.pierre!);
    expect(coutExterieur('chene', 7.5)).toEqual(coutExterieur('chene'));
    expect(coutExterieur('haie', 0).total).toBe(0);
    expect(() => coutExterieur('haie', NaN)).toThrow('Longueur illisible');
  });

  it('paie un tapis au mètre carré, les autres meubles à la pièce', () => {
    const m2 = coutRecette(RECETTES_MEUBLES.tapis!).total;
    expect(coutMeuble('tapis', { l: 3, h: 2 }).total).toBeCloseTo(6 * m2);
    expect(coutMeuble('tapis', { l: 6, h: 2 }).total).toBeCloseTo(2 * coutMeuble('tapis', { l: 3, h: 2 }).total);
    expect(coutMeuble('tapis').total).toBeCloseTo(MEUBLES.tapis!.l * MEUBLES.tapis!.h * m2);
    expect(coutMeuble('table_bois', { l: 9, h: 9 })).toEqual(coutMeuble('table_bois'));
    expect(() => coutMeuble('tapis', { l: NaN })).toThrow('Taille illisible');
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
    expect(deplier({ suif: 2 }).primaires.fourrage).toBeCloseTo(COPRODUCTIONS.abattage!.materiaux.fourrage! * COPRODUCTIONS.abattage!.produits.suif!.part);
    expect(deplier({ bois: 3 })).toEqual({ primaires: { bois: 3 }, travail: {} });
    expect(deplier({})).toEqual({ primaires: {}, travail: {} });
  });

  it('explique tout le coût de chaque objet du jeu : récoltes + travail', () => {
    for (const c of [...meubles.map((m) => coutMeuble(m.id)), ...exterieurs.map((e) => coutExterieur(e.id, 3)), coutBijou('diamant')]) {
      const { primaires, travail } = deplier(c.materiaux);
      const recoltes = ids(primaires).reduce((s, id) => s + primaires[id as IdDeBase]! * coutRessource(id), 0);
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
    expect(recetteEnClair({ materiaux: { graines_plants: 3, bois: 1 }, jours: 1.5, metier: 'jardinier' })).toBe('3 lots de graines et plants, 1 bûche, 1,5 jour de jardinier');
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
