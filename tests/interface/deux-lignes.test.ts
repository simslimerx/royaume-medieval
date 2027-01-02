import { describe, expect, it } from 'vitest';
import type { LigneFiche } from '../../src/jeu/interface/fiches';
import { lesPremieres, raccourcir, sousLigne } from '../../src/jeu/interface/deuxLignes';
import { nouer } from '../../src/jeu/interface/mode';
import { sansMarque } from '../../src/jeu/interface/tas';

const ligne = (l: Partial<LigneFiche>): LigneFiche => ({ id: 'x', nom: 'X', bouton: 'X', detail: '', sorte: 'proposee', ...l });
const sous = (l: Partial<LigneFiche>): string => sousLigne(ligne(l), l.id ?? 'x');

describe('la deuxième ligne d’une action', () => {
  it('dit ce que cela donne et combien de temps, sans rien inventer', () => {
    expect(raccourcir('Donne 7 bûches · 12 h de travail')).toBe('7 bûches, 12 h');
    expect(sous({ detail: 'Donne 7 bûches · 12 h de travail' })).toBe('7 bûches, 12 h');
    expect(sous({ id: 'conduire', detail: 'Touche ensuite l’endroit où la mener.' })).toBe('Puis touche l’endroit');
    // Ni gain ni durée connus : rien n'est écrit.
    expect(sous({ id: 'battant' })).toBe('');
  });
  it('un nombre ne se sépare ni de son signe, ni de ce qu’il compte', () => {
    const vu = (t: string): string => nouer(t).replace(/\u00a0/g, '_');
    expect(['Récolte −6 % ce mois', '7 bûches, 12 h', '45 j de vivres, mûr en 9 j', 'Étape 3 sur 10', '3 à 5 jours', 'Une récolte'].map(vu)).toEqual(['Récolte −6_% ce mois', '7_bûches, 12_h', '45_j de vivres, mûr en 9_j', 'Étape 3 sur 10', '3 à 5_jours', 'Une récolte']);
  });
  it('un refus garde sa raison, en court', () => {
    const non = (detail: string, court?: string): string => sous({ sorte: 'refusee', detail, ...(court && { court }), sous: '7 bûches, 12 h' });
    expect(non('On a déjà tout ramassé ici : reviens dans 3 jours.')).toBe('Dans 3 j');
    expect(non('Tu n’as plus de bois : coupe un arbre, ou ramasse des branches.')).toBe('Tu n’as plus de bois');
    expect(non('Elle est déjà pleine.', 'Pleine')).toBe('Pleine');
    expect(non('Il te manque 6 pièces pour cette leçon.', '36 pièces')).toBe('Il te manque 6 pièces pour cette leçon');
    expect(non('Pour commencer, il lui faut un quartier de viande.', 'Pas possible')).toBe('Il lui faut un quartier de viande');
    expect(non('Le gros gibier est aux nobles : dès Écuyer, niveau 21. Le chevreuil, lui, est à tous.', 'Écuyer')).toBe('Dès Écuyer, niveau 21');
  });
  it('déjà demandé : où cela en est', () => {
    expect(sous({ sorte: 'demandee', bouton: 'Arrêter', detail: '24 % fait', avancement: 0.24 })).toBe('24 % fait');
    expect(sous({ sorte: 'demandee', bouton: 'Arrêter', detail: 'Il s’en charge.', avancement: 0.3 })).toBe('Il s’en charge, 30 %');
    expect(sous({ sorte: 'demandee', bouton: 'Arrêter', detail: 'Il y va', avancement: 0 })).toBe('Il y va');
  });
});

describe('les quatre plus utiles', () => {
  const vus = (l: LigneFiche[]): string => [...lesPremieres(l, sansMarque)].sort((a, b) => l.findIndex((x) => x.id === a) - l.findIndex((x) => x.id === b)).join();
  const l = (...ids: string[]): LigneFiche[] => ids.map((id) => ligne({ id }));
  it('jusqu’à cinq actions, toutes', () => expect(vus(l('a', 'b', 'c', 'd', 'e'))).toBe('a,b,c,d,e'));
  it('un ouvrier : un travail, son lit, chaque jour, salaire ; ce qu’on lui doit passe avant', () => {
    const gens = l('montrer', 'son-lit', 'soif', 'confier', 'carriere', 'lecons', 'trousse', 'travaux', 'salaire', 'renvoyer');
    expect(vus(gens)).toBe('montrer,son-lit,travaux,salaire');
    expect(vus([ligne({ id: 'payer' }), ...gens])).toBe('payer,montrer,son-lit,travaux');
  });
  it('ce qui se fait déjà et le choix en place d’abord ; ce qui est refusé, puis ce qui défait, en dernier ; l’ordre reste celui du menu', () => {
    const a = [...l('supprimer', 'a', 'b'), ligne({ id: 'non', sorte: 'refusee' }), ...l('c', 'd', 'e'), ligne({ id: 'fait', sorte: 'demandee', bouton: 'Arrêter' })];
    expect(vus(a)).toBe('a,b,c,fait');
    expect(vus([...l('a', 'b', 'c', 'd', 'e'), ligne({ id: 'f', choisie: true })])).toBe('a,b,c,f');
  });
  it('un tas sur un champ : les actions du tas, puis celles du champ', () => {
    const t = [ligne({ id: 'tas-ranger', sorte: 'refusee' }), ligne({ id: 'scier' }), ligne({ id: '~titre', section: true }), ligne({ id: '~champ', sorte: 'demandee', bouton: 'Arrêter' }), ...l('~arroser', '~changer', '~supprimer')];
    expect(vus(t)).toBe('tas-ranger,scier,~champ,~arroser');
  });
});
