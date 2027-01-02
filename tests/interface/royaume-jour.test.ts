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
  it('plusieurs alertes de la même sorte : une ligne, leur nombre, et la page où elles sont ; seule, sa phrase et son nom', () => {
    const faim = (nom: string): Manque => m(`faim:${nom}`, `${nom} a faim et travaille moins vite.`);
    expect(aFaireDuJour([faim('Colin')])[0]).toMatchObject({ phrase: 'Colin a faim et travaille moins vite.', bouton: 'Voir' });
    const deux = aFaireDuJour([m('faim:joueur', 'Tu as faim et travailles moins vite.'), m('froid:a', 'Margot a froid : il faut un toit et un feu.'), faim('Colin')]);
    expect(deux.map((x) => x.titre ?? x.phrase)).toEqual(['2 personnes ont faim', 'Margot a froid : il faut un toit et un feu.']);
    expect(deux[0]).toMatchObject({ vers: 'Gens', sous: { court: 'Toi et Colin' } });
    expect((aFaireDuJour(['Aubin', 'Colin', 'Margot', 'Perrin', 'Odile'].map(faim))[0]!.sous as { court: string }).court).toBe('Aubin, Colin et 3 autres');
    const plainte = (nom: string, j: number): Manque => m(`plainte:${nom}`, `${nom} a faim et travaille mal : il lui faut à manger, ou il partira dans ${j} jour${j > 1 ? 's' : ''}.`);
    expect(vu(aFaireDuJour([plainte('Aubin', 3), plainte('Colin', 1)]))).toEqual([['2 ouvriers ont faim', 'Le premier partira dans 1 jour', 'alerte', 'Voir']]);
    expect(vu(aFaireDuJour([m('gel:1', 'Moissonne ton blé avant le gel : il arrive dans 3 jours.'), m('gel:2', 'Moissonne tes légumes avant le gel : il arrive dans 2 jours.'), m('gel:3', 'Ton blé ne sera pas mûr avant le gel : il sera perdu.')]))).toEqual([['Moissonne 2 champs avant le gel', 'Il arrive dans 2 jours', 'alerte', 'Voir'], ['', '', 'alerte', 'Voir']]);
    expect(aFaireDuJour([m('famille_aide:1', 'Les Noël n’ont presque plus rien : « Il nous manque 3 jours de pain. »'), m('famille_aide:2', 'Les Caron n’ont presque plus rien : « Il nous manque 3 jours de pain. »')])[0]).toMatchObject({ titre: '2 familles n’ont presque plus rien', vers: 'Familles' });
  });
  it('les phrases que dit vraiment la simulation, pour quelqu’un et pour toi, se reconnaissent', () => {
    for (const [a, b, titre] of [
      ['Tu es enfermé : perce une porte dans cette maison.', 'Alix est enfermée : perce une porte dans cette maison.', 'sont enfermées'], ['Tu as froid : il faut un toit et un feu.', 'Colin a froid : il faut un toit et un feu.', 'ont froid'],
      ['Tu manques de sommeil et travailles moins vite.', 'Colin manque de sommeil et travaille moins vite.', 'manquent de sommeil'], ['Tu as soif et travailles moins bien : envoie-toi boire au puits.', 'Colin a soif : envoie-le boire au puits.', 'ont soif'],
      ['Tu es à bout de forces et travailles très lentement.', 'Colin est à bout de forces et travaille très lentement. La cause : la faim.', 'sont à bout de forces'], ['Tu t’affaiblis. La cause : la faim.', 'Colin s’affaiblit faute d’eau : envoie-le boire au puits.', 's’affaiblissent'],
      ['Tu es affaibli et travailles lentement : mange.', 'Alix est affaiblie et travaille lentement : qu’elle mange.', 'sont affaiblies'], ['Tu as faim, trop loin de tes vivres : rentre manger.', 'Colin a faim, trop loin de ses vivres : rappelle-le près de toi.', 'ont faim, loin de tes vivres'],
    ] as const) expect(aFaireDuJour([m('x:1', a), m('x:2', b)]).map((x) => x.titre), a).toEqual([`2 personnes ${titre}`]);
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

describe('ce qui s’use et se répare', () => {
  const r = (id: string, phrase: string): Manque => m(`reparer:${id}`, phrase, { niveau: 'info' });
  const vus = (l: readonly Manque[]): unknown[] => onTAttend(l).map((x) => [x.titre, typeof x.sous === 'object' ? x.sous.court : x.sous]);
  it('seul, il garde sa phrase ; à plusieurs, une ligne', () => {
    const chaume = 'Le toit de chaume vieillit : quelques heures suffisent pour le remettre à neuf.';
    expect(onTAttend([r('toit:a', chaume)])).toMatchObject([{ phrase: chaume, bouton: 'Voir' }]);
    expect(vus([r('toit:a', chaume), r('toit:b', chaume)])).toEqual([['2 toits de chaume vieillissent', 'Quelques heures suffisent pour chacun']]);
    expect(vus([r('toit:a', chaume), r('toit:b', 'Le toit de tuiles vieillit : il manque les tuiles pour cette réparation.')])).toEqual([['2 toits vieillissent', 'Il manque les tuiles pour les réparer']]);
  });
  it('clôtures, épouvantails, tempête, feu', () => {
    const deux = (a: string): Manque[] => [r('x:1', a), r('x:2', a)];
    expect(['Cette clôture penche : redresse-la.', 'Un bout de clôture est couché : redresse-le.', 'Un épouvantail est couché : redresse-le.', 'Le toit de chaume a perdu quelques bottes dans la tempête : quelques heures suffisent pour le remettre à neuf.', 'Le toit de bardeaux a brûlé par endroits : quelques heures suffisent pour le remettre à neuf.'].map((x) => vus(deux(x))[0])).toEqual([
      ['2 clôtures penchent', 'Redresse-les'], ['2 bouts de clôture sont couchés', 'Redresse-les'], ['2 épouvantails sont couchés', 'Redresse-les'], ['2 toits de chaume ont souffert de la tempête', 'Quelques heures suffisent pour chacun'], ['2 toits de bardeaux ont brûlé par endroits', 'Quelques heures suffisent pour chacun'],
    ]);
  });
  it('chez les voisins : leurs toits, leurs maisons, leurs fêtes, les lieux communs', () => {
    expect(vus([m('famille_toit:1', 'Le toit des Noël fuit : ils n’ont plus de quoi l’entretenir.'), m('famille_toit:2', 'Le toit des Huet fuit : ils n’ont plus de quoi l’entretenir.'), m('famille_panne:1', 'Le puits commun est en panne : remets-le en état.'), m('famille_panne:2', 'Le four commun est en panne : remets-le en état.')])).toEqual([['Le toit de 2 familles fuit', 'Noël et Huet'], ['2 lieux communs sont en panne', 'Remets-les en état']]);
    const mieux = (nom: string, quoi: string): Manque => m(`famille_maison:${nom}`, `Les ${nom} ont ${quoi} : leur maison s’améliore.`);
    expect(vus([mieux('Huet', 'un nouveau sol'), mieux('Huet', 'de quoi ranger')])[0]).toEqual(['Les Huet améliorent leur maison', undefined]);
    expect(vus([mieux('Huet', 'un nouveau sol'), mieux('Huet', 'de quoi ranger'), mieux('Noël', 'de meilleurs lits')])[0]).toEqual(['2 familles améliorent leur maison', 'Huet et Noël']);
  });
});
