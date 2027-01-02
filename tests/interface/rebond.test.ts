import { expect, it } from 'vitest';
import { Rebond, garderLesTouchersDeLaCarte } from '../../src/jeu/interface/construire/rebond';
import { brancherCarte } from '../../src/modele';
import { climatPour, generateur } from '../../src/carte';
import { nouvellePartieCarte } from '../../src/modele';
import { telephone } from './outils';

it('le deuxième toucher d’un élan n’appuie pas sur ce qui a pris la place du bouton ; le troisième non plus', () => {
  let t = 0;
  const r = new Rebond(() => t);
  expect(r.toucher(300, 820, 'batir')).toBe(false);
  t += 150;
  expect(r.toucher(302, 818, 'terminer')).toBe(true);
  t += 300;
  expect(r.toucher(301, 821, 'royaume')).toBe(true);
  t += 200;
  expect(r.suit(300, 820)).toBe(true);
  // Le temps de lever le doigt et de viser : c'est voulu.
  t += 450;
  expect([r.suit(300, 820), r.toucher(300, 820, 'terminer')]).toEqual([false, false]);
});
it('retoucher vite le même bouton, ou un autre plus loin, reste permis', () => {
  let t = 0;
  const r = new Rebond(() => t);
  expect(r.toucher(120, 820, 'largeur')).toBe(false);
  t += 120;
  expect(r.toucher(121, 820, 'largeur')).toBe(false);
  t += 120;
  expect(r.toucher(220, 820, 'gomme')).toBe(false);
});
it('le pinceau repart à neuf : la gomme d’avant ne reste pas prise', () => {
  brancherCarte(generateur, climatPour);
  const { s } = telephone(nouvellePartieCarte({ taille: 'petite', graine: 7 }));
  s.prendreTerre('agrandir');
  s.pinceau.gomme = true;
  s.construire.renoncer();
  s.prendreTerre('agrandir');
  expect(s.pinceau.gomme).toBe(false);
});
it('le clic d’un doigt posé sur la carte ne touche rien de ce qui vient de paraître ; un toucher franc et le clavier passent', () => {
  const ecoutes = new Map<string, (e: unknown) => void>();
  const carte = new EventTarget();
  garderLesTouchersDeLaCarte(carte, {}, { addEventListener: (nom: string, f: (e: unknown) => void) => ecoutes.set(nom, f) } as unknown as EventTarget);
  const bouton = {};
  const poser = (target: unknown): void => ecoutes.get('pointerdown')!({ target });
  const passe = (target: unknown, detail = 1): boolean => {
    let arrete = 0;
    ecoutes.get('click')!({ target, detail, stopPropagation: () => arrete++, preventDefault: () => arrete++ });
    return arrete === 0;
  };
  poser(carte);
  expect([passe(bouton), passe(carte), passe(bouton, 0)]).toEqual([false, true, true]);
  poser(bouton);
  expect(passe(bouton)).toBe(true);
});
