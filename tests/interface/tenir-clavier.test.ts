import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleTenue, entrerDans, noterPointeur, noterTouche, rendreLeClavier, revenirA } from '../../src/jeu/interface/tenirClavier';

/** Une fenêtre de boutons, juste ce qu'il faut : qui tient le clavier, et qui le reçoit. */
let page: { activeElement: unknown };
const bouton = (cle: string) => { const b = { dataset: { cle }, closest: () => b, focus: () => { page.activeElement = b; }, click: vi.fn() }; return b; };
const fenetre = (l: ReturnType<typeof bouton>[]) => { const f = { tabIndex: 0, style: {}, onkeydown: null as null | ((e: unknown) => void), contains: (e: unknown) => l.includes(e as never), querySelectorAll: () => l, focus: () => { page.activeElement = f; } }; return f; };
const el = (x: unknown): HTMLElement => x as HTMLElement;
beforeEach(() => { page = { activeElement: null }; vi.stubGlobal('document', page); noterPointeur(); });
afterEach(() => { vi.unstubAllGlobals(); });

describe('à qui est le clavier quand une fenêtre se redessine', () => {
  const redessiner = (): string | undefined => {
    const [avant, apres] = [bouton('commander'), bouton('commander')];
    avant.focus();
    const cle = cleTenue(el(fenetre([avant])));
    page.activeElement = null;
    rendreLeClavier(el(fenetre([bouton('autre'), apres])), cle);
    return (page.activeElement as { dataset: { cle: string } } | null)?.dataset.cle;
  };
  it('après un clic, à personne ; avec Tab, au même bouton', () => {
    expect(redessiner()).toBeUndefined();
    noterTouche('Tab', false);
    expect(redessiner()).toBe('commander');
    noterPointeur();
    expect(redessiner()).toBeUndefined();
  });
  it('Espace dans le vide, Échap et les raccourcis ne sont pas de la navigation ; Espace sur un bouton, si', () => {
    for (const k of [' ', 'Enter']) noterTouche(k, false);
    for (const k of ['Escape', 'r']) noterTouche(k, true);
    expect(redessiner()).toBeUndefined();
    noterTouche(' ', true);
    expect(redessiner()).toBe('commander');
  });
  it('sa ligne a disparu : le clavier va où l’on dit', () => {
    noterTouche('Tab', false);
    const b = bouton('rubrique');
    rendreLeClavier(el(fenetre([])), 'commander', el(b));
    expect(page.activeElement).toBe(b);
  });
  it('une fenêtre s’ouvre à la souris : elle prend le clavier, pas son bouton ; Entrée vaut encore ce bouton', () => {
    const b = bouton('oui');
    const f = fenetre([b]);
    entrerDans(el(f), el(b), true);
    expect(page.activeElement).toBe(f);
    f.onkeydown!({ key: ' ', target: f, preventDefault: () => {} });
    expect(b.click).not.toHaveBeenCalled();
    f.onkeydown!({ key: 'Enter', target: f, preventDefault: () => {} });
    expect(b.click).toHaveBeenCalledTimes(1);
    revenirA(el(b));
    expect(page.activeElement).toBe(f);
    noterTouche('Tab', false);
    entrerDans(el(f), el(b), true);
    expect(page.activeElement).toBe(b);
  });
});
