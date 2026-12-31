import { describe, expect, it } from 'vitest';
import { type Personne, creerApparence, dessinerPersonne } from '../../src/rendu/personnages';
import { COIFFES, IDS_HABITS } from '../../src/simulation/donnees/habits';
import { relever } from './faux-contexte';

/** L'habit porté se voit sur la carte (choix du créateur : la couleur et la coupe). */
const image = (p: Personne, o: object = {}): string => { const r = relever((c) => dessinerPersonne(c, p, { pose: 'marcher', phase: 0.2, objetPorte: null, ...o })); return JSON.stringify(r); };
const joueur: Personne = { graine: 7, role: 'paysan', joueur: true, sexe: 'homme', niveau: 1 };
const menuisier: Personne = { graine: 21, role: 'charpentier', sexe: 'homme', variante: 0 };
const femme: Personne = { graine: 12, role: 'paysanne', sexe: 'femme' };

describe('ce que l’on porte se voit', () => {
  it.each([['le joueur', joueur], ['un ouvrier', menuisier], ['une femme', femme]] as const)('%s : huit allures différentes, l’été comme l’hiver', (_nom, p) => {
    for (const hiver of [false, true]) {
      const l = [undefined, ...IDS_HABITS].map((habit) => image({ ...p, ...(habit && { porte: { habit } }) }, { hiver }));
      expect(new Set(l).size, hiver ? 'hiver' : 'été').toBe(8);
    }
  });
  it('un ouvrier garde le chapeau de son métier, sauf vêtu en noble', () => {
    const son = creerApparence(menuisier).coiffe;
    const avec = (habit: string): string => creerApparence({ ...menuisier, porte: { habit } }).coiffe;
    for (const h of IDS_HABITS.slice(0, 5)) expect(avec(h), h).toBe(son);
    expect([avec('habits_noblesse'), avec('habits_cour')]).toEqual(['beret', 'fourree']);
  });
  it('ce qui est mis sur la tête passe devant tout, et le joueur garde son rouge', () => {
    for (const tete of Object.keys(COIFFES)) for (const p of [joueur, menuisier, femme]) for (const habit of ['vetements', 'habits_cour']) expect(creerApparence({ ...p, porte: { habit, tete } }).coiffe).toBe({ capuchons: 'capuchon', chapeaux: 'feutre', chaperons: 'chaperon' }[tete]);
    const a = creerApparence({ ...joueur, porte: { habit: 'habits_cour' } });
    expect([a.foulard, a.ruban.m]).toEqual([true, '#d42d24']);
  });
  it('le manteau de fourrure se voit par-dessus ; la peau, les cheveux et la taille ne changent jamais', () => {
    for (const p of [joueur, menuisier, femme]) {
      expect(image({ ...p, porte: { habit: 'habits_metier', manteau: true } })).not.toBe(image({ ...p, porte: { habit: 'habits_metier' } }));
      const [a, b] = [creerApparence(p), creerApparence({ ...p, porte: { habit: 'beaux_habits', manteau: true, tete: 'chaperons' } })];
      expect([b.peau, b.cheveux, b.taille, b.coupe, b.objets]).toEqual([a.peau, a.cheveux, a.taille, a.coupe, a.objets]);
    }
  });
});
