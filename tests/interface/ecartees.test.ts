import { describe, expect, it, vi } from 'vitest';
import { Ecartees, aChange, cranDe } from '../../src/jeu/interface/ecartees';
import type { Alerte } from '../../src/jeu/interface/lectures';
import { telephone } from './outils';

const vivres = (jours: number, niveau: Alerte['niveau'] = 'attention'): Alerte => ({ id: 'nourriture', niveau, phrase: `Il reste ${jours} jours de nourriture : trace un champ de raves, elles poussent en 8 jours.` });
const reste = (de: Alerte, ...puis: Alerte[]): boolean => {
  const e = new Ecartees();
  e.ecarter(de, 0);
  puis.forEach((a, i) => e.suivre([a], i + 1));
  return e.a(de.id);
};

describe('une alerte écartée', () => {
  it('ne revient pas pour un jour de moins, mais au cran suivant', () => {
    expect(reste(vivres(5), vivres(5), vivres(4))).toBe(true);
    expect(reste(vivres(5), vivres(4), vivres(3))).toBe(false);
  });
  it('revient dès qu’elle devient grave ; grave, à chaque jour perdu', () => {
    expect(reste(vivres(2), { ...vivres(1), niveau: 'grave' })).toBe(false);
    const fin = (phrase: string): Alerte => ({ id: 'nourriture', niveau: 'grave', phrase });
    expect(reste(fin('Il reste 1 jour de nourriture : pêche.'), fin('Il reste moins d’un jour de nourriture : pêche.'))).toBe(false);
    expect(reste(fin('Il reste moins d’un jour de nourriture : pêche.'), fin('Il n’y a plus rien à manger : ton blé sera mûr dans 3 jours.'))).toBe(false);
  });
  it('le conseil peut changer sans la faire revenir', () => {
    expect(reste(vivres(5), { ...vivres(5), phrase: 'Il reste 5 jours de nourriture : ramasse des baies.' })).toBe(true);
  });
  it('quand les choses vont mieux, on compte à partir de là', () => {
    expect(reste(vivres(3), vivres(5), vivres(4))).toBe(true);
    expect(reste(vivres(3), vivres(5), vivres(3))).toBe(false);
  });
  it('sans jours, une autre cause la fait revenir', () => {
    const [faim, soif] = ['la faim', 'la soif'].map((x): Alerte => ({ id: 'sante:joueur', niveau: 'grave', phrase: `Tu t’affaiblis. La cause : ${x}.` })) as [Alerte, Alerte];
    expect(aChange(cranDe(faim), cranDe(faim))).toBe(false);
    expect(reste(faim, soif)).toBe(false);
  });
  it('disparue un moment, elle reste écartée ; disparue plus d’un jour, c’est une autre fois', () => {
    const e = new Ecartees();
    e.ecarter(vivres(5), 0);
    e.suivre([], 600);
    expect(e.a('nourriture')).toBe(true);
    e.suivre([vivres(5)], 700);
    e.suivre([], 700 + 24 * 60 + 1);
    expect(e.a('nourriture')).toBe(false);
  });
  it('se retient, et une mémoire abîmée ne gêne pas', () => {
    let garde: unknown;
    const e = new Ecartees([], (l) => { garde = JSON.parse(JSON.stringify(l)); });
    e.ecarter(vivres(5), 10);
    const relue = new Ecartees(garde);
    relue.suivre([vivres(4)], 20);
    expect(relue.a('nourriture')).toBe(true);
    relue.rappeler('nourriture');
    expect(relue.a('nourriture')).toBe(false);
    for (const abime of [null, 'x', 3, {}, [null], [['a']], [['a', null]], [['a', { niveau: 'rien', dit: '', vue: 0 }]], [['a', { niveau: 'grave', dit: 4, vue: 0 }]]]) expect(new Ecartees(abime).a('a')).toBe(false);
  });
});

describe('à l’écran', () => {
  const recolte = () => {
    vi.useFakeTimers();
    const { s } = telephone();
    const dites: string[] = [];
    s.avis = (texte: string) => void dites.push(texte);
    const ecouter = (...l: Alerte[]): void => (s.recolte as unknown as { ecouter(l: Alerte[]): void }).ecouter(l);
    return { r: s.recolte, ecouter, dites };
  };
  const gel: Alerte = { id: 'gel:p1', niveau: 'grave', phrase: 'Moissonne ton blé avant le gel : il arrive dans 3 jours.' };
  it('la suivante prend sa place ; grave, elle laisse une trace qui la remontre', () => {
    const { r, ecouter } = recolte();
    ecouter(gel, vivres(5));
    r.ecarter();
    expect([r.grave?.id, r.cachees.map((a) => a.id)]).toEqual(['nourriture', ['gel:p1']]);
    r.ecarter();
    expect([r.grave, r.cachees.length]).toEqual([null, 1]);
    r.remontrer();
    expect([r.grave?.id, r.cachees.length]).toEqual(['gel:p1', 0]);
    vi.useRealTimers();
  });
  it('ni affichée ni écartée, elle ne se redit dans la bulle', () => {
    const { r, ecouter, dites } = recolte();
    ecouter(vivres(5));
    // Relue, c'est un autre objet et la même alerte.
    ecouter(vivres(5));
    r.ecarter();
    ecouter(vivres(5));
    expect(dites).toEqual([]);
    vi.useRealTimers();
  });
});
