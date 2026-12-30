import { describe, expect, it } from 'vitest';
import type { Manque } from '../../src/jeu/interface/royaume/donnees';
import { DEHORS, aFaireDuJour, onTAttend } from '../../src/jeu/interface/royaume/jour';

/** « Aujourd'hui » : les phrases de la simulation, en une ligne par sorte de problème. */
const m = (id: string, phrase: string, plus: Partial<Manque> = {}): Manque => ({ id, niveau: 'attention', phrase, ...plus });
const vu = (l: ReturnType<typeof aFaireDuJour>): unknown[] => l.map((x) => [x.titre ?? '', typeof x.sous === 'object' ? x.sous.court : x.sous ?? '', x.geste, x.bouton]);
const dort = (nom: string, j: number): Manque => m(`plainte:${nom}`, `${nom} dort dehors et travaille mal : pose-lui un lit sous un toit, ou il partira dans ${j} jour${j > 1 ? 's' : ''}.`);

describe('« À faire »', () => {
  it('ceux qui dorment dehors : une seule ligne, le délai le plus court, et le lit qui manque s’y fond', () => {
    const lits = m('lits', 'Il manque 1 lit : bâtis une maison et pose un lit dedans.');
    expect(vu(aFaireDuJour([dort('Colin', 3), lits]))).toEqual([['Colin dort dehors', 'Un lit ou une hutte avant 3 jours', 'loger', 'Loger']]);
    expect(vu(aFaireDuJour([dort('Aubin', 3), dort('Colin', 1), dort('Margot', 2)]))).toEqual([['3 ouvriers dorment dehors', 'Un lit ou une hutte avant 1 jour', 'loger', 'Loger']]);
    expect(vu(aFaireDuJour([lits]))).toEqual([['Il manque 1 lit', 'Pose un lit sous un toit', 'loger', 'Loger']]);
  });
  it('les rangements pleins et ceux qui manquent, réunis ; dehors et dedans séparés', () => {
    expect(vu(aFaireDuJour([m('travail:g:1', 'Plus de place pour le bois : pose encore un bûcher.'), m('travail:g:2', 'Plus de place pour la pierre : pose encore un tas de pierres.'), m('travail:g:3', 'Pas de réserve pour le fer : pose un râtelier à barres.')]))).toEqual([
      ['Plus de place : bois et pierre', 'Pose un bûcher et un tas de pierres', 'abris', 'Poser'], ['Pas de réserve : fer', 'Pose un râtelier à barres', 'ranger', 'Poser'],
    ]);
    expect(vu(aFaireDuJour([m('a', 'Plus de place pour le bois : pose encore un bûcher.'), m('b', 'Plus de place pour les outils : pose encore un coffre.')]))).toHaveLength(2);
  });
  it('« dehors » ou « dedans », d’après les tables du jeu', () => {
    expect(['un bûcher', 'un tas de pierres', 'un râtelier à barres', 'un coffre'].map((x) => DEHORS.has(x))).toEqual([true, true, false, false]);
  });
  it('l’hiver : « Ramasser » quand il y a des baies, sinon le conseil du jeu', () => {
    const debut = 'L’hiver arrive dans 3 jours : il faut 22 jours de nourriture pour tenir jusqu’aux récoltes. Tu en as 15 et tes champs en donneront 2. ';
    expect(vu(aFaireDuJour([m('provisions', `${debut}Ramasse 9 paniers de baies.`)]))).toEqual([['L’hiver arrive dans 3 jours', 'Il manque 5 jours de nourriture', 'ramasser', 'Ramasser']]);
    expect(vu(aFaireDuJour([m('provisions', `${debut}Achète du pain au marchand, il passe dans 2 jours.`)]))).toEqual([['L’hiver arrive dans 3 jours', 'Il manque 5 jours de nourriture. Achète du pain au marchand, il passe dans 2 jours', 'alerte', 'Voir']]);
    expect(vu(aFaireDuJour([m('nourriture', 'Il reste 4 jours de nourriture : récolte ce qui est mûr.')]))).toEqual([['Il reste 4 jours de nourriture', 'Récolte ce qui est mûr', 'alerte', 'Voir']]);
  });
  it('ce que l’on ne reconnaît pas garde sa phrase', () => {
    const x = m('gel:1', 'Moissonne ton blé avant le gel : il arrive dans 2 jours.');
    expect(aFaireDuJour([x])).toEqual([{ alerte: x, phrase: x.phrase, geste: 'alerte', bouton: 'Voir' }]);
  });
});

it('« On t’attend » : la phrase en court, entière pour la voix, et un bouton qui dit ce qu’il fait', () => {
  const l = onTAttend([
    m('lettre', 'Une lettre t’attend : lis-la.'), m('marchand', 'Le marchand est là jusqu’à 17 h : va le voir pour vendre et acheter.'), m('couleurs', 'Te voilà paysan libre : choisis les couleurs de ta maison, dans Ma famille.'),
    m('famille_bras:famille-1', 'Les Noël ont trop d’ouvrage. « Nous prêterais-tu Colin 4 jours ? Nous te donnerions 50 pièces. »'), m('nommer:e1', 'Tu as un fils ! Choisis son prénom.'), m('metier:p2', 'Thomas a 12 ans. Que va-t-il apprendre ?'),
    m('sous_le_seuil', 'Ta fortune baisse : tes toits vieillissent. Répare-les, et ils reprennent leur valeur. Il te manque 40 pièces pour rester Métayer.'), m('oisif', 'Il n’y a rien à faire : tiens le doigt sur un arbre à couper.'), m('marchand', 'Le marchand passe demain : prépare ce que tu veux vendre.'),
  ]);
  expect(l.map((x) => [typeof x.phrase === 'object' ? x.phrase.court : x.phrase, x.bouton])).toEqual([
    ['Une lettre t’attend', 'Lire'], ['Le marchand est là jusqu’à 17 h', 'Y aller'], ['Choisis tes couleurs', 'Choisir'], ['Les Noël veulent Colin 4 jours, pour 50 pièces', 'Répondre'], ['Tu as un fils : son prénom ?', 'Choisir'], ['Thomas, 12 ans : son métier ?', 'Choisir'],
    ['Ta fortune baisse : répare tes toits', 'Voir'], ['Le marchand passe demain : prépare ce que tu veux vendre.', 'Y aller'],
  ]);
  expect((l[1]!.phrase as { entier: string }).entier).toContain('pour vendre et acheter');
});
