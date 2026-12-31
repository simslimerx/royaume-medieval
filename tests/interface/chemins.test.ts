import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { contexte } from '../../src/jeu/interface/actions';
import { changerModele, decalerDe } from '../../src/jeu/interface/edition';
import { consigneSol } from '../../src/jeu/interface/outils/brosse';
import { battantDe, solPeintEn } from '../../src/modele';
import { telephone } from './outils';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

type Tel = ReturnType<typeof telephone>;
const etat = (t: Tel) => t.s.partie.etat;
const sol = (t: Tel, x: number, y: number) => solPeintEn(etat(t), { x, y });
const faire = (t: Tel, id: string): void => { contexte(t.s).actions.find((x) => x.id === id)!.faire(); };
const portails = (t: Tel) => etat(t).traces.flatMap((x) => x.portails ?? []);
/** Une clôture de (5, 9) à (13, 9). */
const cloture = () => {
  const t = telephone();
  t.s.changerOutil('jardin');
  t.s.prendre({ genre: 'trace', type: 'cloture_piquets', modele: 0 });
  t.toucher(5, 9);
  t.toucher(13, 9);
  t.s.terminer();
  t.bati();
  t.s.ouvrir(null);
  t.s.selection.choisir(null);
  return t;
};

describe('chemin de point en point', () => {
  it('chaque point peint un trait droit ; Annuler recule d’un point, Refaire le rend', () => {
    const t = telephone();
    t.s.prendreSol('gravier');
    t.toucher(5, 6);
    expect([etat(t).dallages, consigneSol(t.s.brosse, t.s.trace.coins)]).toEqual([undefined, 'Gravier : touche le point suivant.']);
    t.toucher(11, 6);
    t.toucher(11, 12);
    expect([sol(t, 8, 6), sol(t, 11, 10), sol(t, 8, 10)]).toEqual(['gravier', 'gravier', null]);
    t.s.annuler();
    expect([sol(t, 8, 6), sol(t, 11, 10), t.s.trace.coins]).toEqual(['gravier', null, 2]);
    t.s.refaire();
    expect(sol(t, 11, 10)).toBe('gravier');
    t.s.terminer();
    expect([t.s.trace.coins, t.s.main?.genre]).toEqual([0, 'sol']);
  });
  it('se mêle au pinceau libre : on annule dans l’ordre', () => {
    const t = telephone();
    t.s.prendreSol('gravier');
    t.toucher(5, 6);
    t.toucher(11, 6);
    t.glisser([[5, 11], [11, 11]]);
    expect([sol(t, 8, 6), sol(t, 8, 11), t.s.trace.coins]).toEqual(['gravier', 'gravier', 0]);
    t.s.annuler();
    expect([sol(t, 8, 6), sol(t, 8, 11)]).toEqual(['gravier', null]);
    t.s.annuler();
    expect(sol(t, 8, 6)).toBeNull();
    t.s.refaire();
    t.s.refaire();
    expect([sol(t, 8, 6), sol(t, 8, 11)]).toEqual(['gravier', 'gravier']);
  });
  it('jusqu’au pied d’une maison, il ne peint pas dedans', () => {
    const t = telephone();
    t.piece(6, 7, 11, 11);
    t.s.prendreSol('gravier');
    t.toucher(8.5, 15);
    t.toucher(8.5, 11.4);
    expect([sol(t, 8.5, 13), sol(t, 8.5, 10.4), etat(t).maisons[0]!.dalles]).toEqual(['gravier', null, undefined]);
  });
  it('à la souris, le trait se voit avant le clic, sans rien changer', () => {
    const t = telephone();
    t.s.souris = true;
    t.s.prendreSol('gravier');
    t.toucher(5, 6);
    t.s.survoler(t.px(9, 6));
    expect([t.s.trace.visee?.trait.longueur, t.s.guides.apercu, etat(t).dallages]).toEqual([4, undefined, undefined]);
    faire(t, 'gommer');
    expect([t.s.trace.visee, t.s.trace.coins]).toEqual([null, 0]);
  });
});

describe('portails', () => {
  it('un chemin de point en point en ouvre un dans la clôture qu’il traverse ; le pinceau libre aussi, et l’avis le dit', () => {
    const t = cloture();
    t.s.prendreSol('gravier');
    t.glisser([[6.5, 6.5], [6.5, 12]], () => {
      t.s.avancer(0.05);
      expect(consigneSol(t.s.brosse)).toMatch(/un portail$/);
    });
    expect([portails(t).length, t.s.message?.texte]).toEqual([1, 'Un portail est posé dans la clôture.']);
    t.toucher(10, 6.5);
    t.toucher(10, 12);
    expect([portails(t).length, t.s.message?.texte]).toEqual([2, 'Un portail est posé dans la clôture.']);
  });
  it('un muret tracé en travers d’un chemin s’ouvre d’un passage, et l’avis le dit', () => {
    const t = telephone();
    t.s.prendreSol('gravier');
    t.toucher(9, 5);
    t.toucher(9, 13);
    t.bati();
    t.s.hauteur = 'muret';
    t.s.prendreMur();
    t.murs([[5, 9], [13, 9]]);
    expect([etat(t).enceintes![0]!.ouvertures.map((o) => !!o.libre), t.s.message?.texte]).toEqual([[true], 'Un passage est ouvert dans le muret, pour le chemin.']);
  });
  it('à la main : posé là où l’on a touché, il glisse, change, et s’enlève', () => {
    const t = cloture();
    t.toucher(7, 9);
    faire(t, 'portail');
    expect(portails(t)[0]!.ou).toBeCloseTo(2, 0);
    expect(contexte(t.s)).toMatchObject({ titre: 'Portail', sous: '1,6 m de large' });
    t.glisser([[7, 9], [10, 9]]);
    expect(portails(t)[0]!.ou).toBeCloseTo(5, 0);
    expect(etat(t).traces[0]!.trace[0]).toMatchObject({ x: 5, y: 9 });
    const { ou } = portails(t)[0]!;
    decalerDe(t.s, { x: -0.5, y: 0 });
    expect(portails(t)[0]!.ou).toBeCloseTo(ou - 0.5);
    changerModele(t.s, 1);
    faire(t, 'largeur-portail');
    expect(portails(t)[0]).toMatchObject({ modele: 1, largeur: 2.4 });
    faire(t, 'portail');
    expect(t.s.tiroir).toBe('portail');
    t.s.ouvrir(null);
    faire(t, 'supprimer');
    expect([portails(t).length, etat(t).traces.length, t.s.selection.cible?.genre]).toEqual([0, 1, 'trace']);
    t.s.annuler();
    expect(portails(t)).toHaveLength(1);
  });
  it('annuler sa pose oublie le portail choisi ; la clôture reste', () => {
    const t = cloture();
    t.toucher(7, 9);
    faire(t, 'portail');
    t.s.annuler();
    expect([t.s.selection.portail, t.s.selection.cible?.genre]).toEqual([null, 'trace']);
  });
  it('en Regarder, un toucher l’ouvre ou le ferme, hors d’Annuler ; l’appui long le choisit', () => {
    const t = cloture();
    t.toucher(9, 9);
    faire(t, 'portail');
    const [p] = portails(t);
    const pas = t.pas();
    t.s.changerOutil('regarder');
    const ouvert = () => battantDe(etat(t), p!.id)?.ouverte;
    expect(ouvert()).toBe(true);
    t.toucher(9, 9);
    expect(ouvert()).toBe(false);
    t.toucher(9, 9);
    expect([ouvert(), t.pas()]).toEqual([true, pas]);
    t.s.modifier(t.px(9, 9));
    expect([t.s.outil, t.s.selection.portail]).toEqual(['jardin', p!.id]);
    faire(t, 'barrer');
    t.s.changerOutil('regarder');
    t.toucher(9, 9);
    expect([ouvert(), t.s.message?.texte]).toEqual([true, 'Portail débarré et ouvert.']);
  });
});
