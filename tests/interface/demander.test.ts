import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { SEUIL_OUI, direCout, fautDemander } from '../../src/jeu/interface/demander';
import { type QuestionStandard, creerStandard } from '../../src/jeu/interface/royaume/standard';
import { type FauxElement, faussePage } from './faux-dom';

/** « Demander Oui » : une dépense d'au moins cent pièces, ou un geste sans retour. */
beforeAll(() => { for (const [k, v] of Object.entries(faussePage())) vi.stubGlobal(k, v); });
afterAll(() => void vi.unstubAllGlobals());

it('la règle : cent pièces ou plus, ou sans retour', () => {
  expect(SEUIL_OUI).toBe(100);
  expect([{}, { cout: 0 }, { cout: 99 }, { cout: 100 }, { cout: 101 }, { sansRetour: true }, { cout: 5, sansRetour: true }].map(fautDemander)).toEqual([false, false, false, true, true, true, true]);
  expect([direCout(), direCout(0), direCout(1), direCout(240)]).toEqual(['', '', 'Pour 1 pièce', 'Pour 240 pièces']);
});

describe('dans une page', () => {
  let faits: string[];
  let peints: number;
  let std: ReturnType<typeof creerStandard>;
  beforeEach(() => { [faits, peints] = [[], 0]; std = creerStandard({ peindre: () => void peints++, voir: () => () => {} }); });
  const voir = (plus: Partial<QuestionStandard> = {}, cle = 'achat/cheval', inactif = false) => {
    const r = std.demanderOui({ question: 'Acheter le cheval ?', bouton: { texte: 'Acheter', cle, dit: 'Acheter le cheval', inactif, faire: () => void faits.push(cle) }, ...plus });
    const [q] = r.question as unknown as FauxElement[];
    return { b: r.bouton as unknown as FauxElement, texte: q?.textContent, oui: q?.tous().find((e) => e.balise === 'button') };
  };
  it('99 pièces : au premier toucher, sans question', () => {
    const v = voir({ cout: 99 });
    expect(v.b.getAttribute('aria-expanded')).toBeNull();
    v.b.click();
    expect(faits).toEqual(['achat/cheval']);
    expect(voir({ cout: 99 }).texte).toBeUndefined();
  });
  it('100 pièces : la question et son prix dessous ; « Oui » le fait une seule fois, et la referme', () => {
    voir({ cout: 100 }).b.click();
    expect([faits, peints]).toEqual([[], 1]);
    const v = voir({ cout: 100, sous: 'Il ira au piquet' });
    expect(v.b.getAttribute('aria-expanded')).toBe('true');
    expect(v.texte).toBe('Acheter le cheval ?Pour 100 pièces. Il ira au piquetOui');
    expect(v.oui!.dataset['cle']).toBe('oui/achat/cheval');
    expect(v.oui!.getAttribute('aria-label')).toBe('Oui. Acheter le cheval ? Pour 100 pièces. Il ira au piquet');
    v.oui!.click();
    expect(faits).toEqual(['achat/cheval']);
    expect(voir({ cout: 100 }).texte).toBeUndefined();
  });
  it('sans retour et sans prix : la question seule', () => {
    voir({ sansRetour: true }).b.click();
    expect(voir({ sansRetour: true }).texte).toBe('Acheter le cheval ?Oui');
  });
  it('retoucher le bouton, toucher ailleurs ou revenir en arrière l’annule', () => {
    const ouvrir = (): void => voir({ cout: 300 }).b.click();
    ouvrir();
    ouvrir();
    expect(voir({ cout: 300 }).texte).toBeUndefined();
    ouvrir();
    expect(std.oublierQuestion('achat/cheval')).toBe(false);
    expect(voir({ cout: 300 }).texte).toBeDefined();
    expect(std.oublierQuestion('autre')).toBe(true);
    expect(voir({ cout: 300 }).texte).toBeUndefined();
    ouvrir();
    expect([std.oublierQuestion(), std.oublierQuestion()]).toEqual([true, false]);
    expect(faits).toEqual([]);
  });
  it('une seule question à la fois ; plus possible, ou moins cher entre-temps : elle s’en va', () => {
    voir({ cout: 300 }).b.click();
    voir({ cout: 200 }, 'achat/ane').b.click();
    expect([voir({ cout: 300 }).texte, voir({ cout: 200 }, 'achat/ane').texte]).toEqual([undefined, expect.stringContaining('200')]);
    expect(voir({ cout: 200 }, 'achat/ane', true).texte).toBeUndefined();
    expect(voir({ cout: 80 }, 'achat/ane').texte).toBeUndefined();
  });
});
