import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleTenue, entrerDans, noterPointeur, noterTouche, rendreLeClavier, revenirA } from '../../src/jeu/interface/tenirClavier';
import { creerCommandes } from '../../src/jeu/interface/commandes';
import { Clavier } from '../../src/jeu/interface/ecouteClavier';
import { telephone } from './outils';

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
describe('Espace dans la page Royaume', () => {
  it('arrête et relance le temps, sauf sur un bouton choisi au clavier, et jamais sous une question', () => {
    const { s, gestes } = telephone();
    const clavier = new Clavier(s, creerCommandes(s, { catalogue: () => {}, aide: () => {}, royaume: () => {}, diagnostic: () => {}, heure: () => {}, pointeur: () => ({ x: 0, y: 0 }), fermerCouche: () => false, repondre: () => false, alerte() {}, abandonnerGeste: () => gestes.abandonner() }));
    const espace = { key: ' ', code: 'Space', ctrlKey: false, metaKey: false, shiftKey: false, altKey: false };
    const frapper = (o: { commande: 'bouton' | null; tempsQuiCourt: boolean }): boolean => { const v = s.partie.etat.horloge.vitesse; clavier.appuyer(espace, { champ: false, couche: true, ...o }); clavier.relacher('Space'); return s.partie.etat.horloge.vitesse !== v; };
    expect(frapper({ commande: null, tempsQuiCourt: true })).toBe(true);
    expect(frapper({ commande: 'bouton', tempsQuiCourt: true })).toBe(false);
    expect(frapper({ commande: null, tempsQuiCourt: false })).toBe(false);
  });
});
