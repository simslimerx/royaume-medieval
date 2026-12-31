import { describe, expect, it } from 'vitest';
import { contientCase, masqueRectangle, nombreCases } from '../../src/modele/masque';
import { type Qui, type Zone, droits, effacerZone, laisserLaMaison, peindreZone, prendreZone, rendreZone, zoneDe, zonesDeDepart } from '../../src/simulation/zones';

const [L, H] = [60, 60];
const rect = (x: number, y: number, l: number, h: number) => masqueRectangle(L, H, x, y, l, h);
const bon = (r: { zones: readonly Zone[] } | { raison: string }): readonly Zone[] => {
  if ('raison' in r) throw new Error(r.raison);
  return r.zones;
};
const JOUEUR: Qui = { genre: 'joueur' };
const ROBIN: Qui = { genre: 'employe', id: 'robin' };
const ANCEL: Qui = { genre: 'employe', id: 'ancel' };
const caron = (sansRien = false): Qui => ({ genre: 'famille', id: 'caron', sansRien });
const noel: Qui = { genre: 'famille', id: 'noel', sansRien: false };
const en = (x: number, y: number) => ({ x: x + 0.5, y: y + 0.5 });

describe('peindre', () => {
  it('une case n’est jamais dans deux zones : la dernière peinte la prend', () => {
    let z = zonesDeDepart('c', rect(0, 0, 40, 40));
    z = bon(peindreZone(z, { id: 'p', sorte: 'personnelle', a: 'robin' }, rect(5, 5, 4, 4)));
    expect(zoneDe(z, en(6, 6))?.id).toBe('p');
    expect(z.map((q) => nombreCases(q.masque))).toEqual([1584, 16]);
    expect(z.filter((q) => contientCase(q.masque, 6, 6))).toHaveLength(1);
  });
  it('tout un terrain de départ tient dans une zone commune : 1 600 cases', () => {
    expect(nombreCases(zonesDeDepart('c', rect(10, 10, 40, 40))[0]!.masque)).toBe(1600);
  });
  it('rien ne recouvre une terre louée ou vendue ; le reste du geste compte', () => {
    let z = bon(peindreZone([], { id: 'v', sorte: 'vendre', prix: 180 }, rect(10, 10, 6, 6)));
    z = prendreZone(z, 'v', 'noel');
    const r = bon(peindreZone(z, { id: 'c', sorte: 'commune' }, rect(8, 10, 6, 6)));
    expect(zoneDe(r, en(12, 12))?.id).toBe('v');
    expect(nombreCases(r.find((q) => q.id === 'c')!.masque)).toBe(12);
    expect(peindreZone(z, { id: 'c', sorte: 'commune' }, rect(11, 11, 2, 2))).toHaveProperty('raison');
  });
  it('une zone à louer que personne n’a prise peut encore être recouverte', () => {
    const z = bon(peindreZone([], { id: 'l', sorte: 'louer', prix: 20 }, rect(0, 0, 4, 4)));
    expect(bon(peindreZone(z, { id: 'c', sorte: 'commune' }, rect(0, 0, 4, 4))).map((q) => q.id)).toEqual(['c']);
  });
  it('repeindre une zone la remplace ; un geste vide est refusé', () => {
    const z = bon(peindreZone([], { id: 'c', sorte: 'commune' }, rect(0, 0, 4, 4)));
    expect(bon(peindreZone(z, { id: 'c', sorte: 'commune' }, rect(2, 0, 4, 4))).map((q) => nombreCases(q.masque))).toEqual([16]);
    expect(peindreZone(z, { id: 'd', sorte: 'commune' }, rect(0, 0, 0, 0))).toHaveProperty('raison');
  });
  it('une terre prise ne s’efface pas et ne se repeint pas', () => {
    const z = prendreZone(bon(peindreZone([], { id: 'l', sorte: 'louer' }, rect(0, 0, 4, 4))), 'l', 'caron');
    expect(effacerZone(z, 'l')).toHaveProperty('raison');
    expect(peindreZone(z, { id: 'l', sorte: 'commune' }, rect(0, 0, 4, 4))).toHaveProperty('raison');
    expect(bon(effacerZone(rendreZone(z, 'l'), 'l'))).toEqual([]);
  });
});

describe('la première maison', () => {
  it('sort du commun et devient au joueur ; les suivantes ne changent rien', () => {
    const z = laisserLaMaison(zonesDeDepart('c', rect(0, 0, 40, 40)), 'moi', rect(10, 10, 5, 4), 'joueur');
    expect(zoneDe(z, en(11, 11))).toMatchObject({ sorte: 'personnelle', a: 'joueur' });
    expect(droits(z, ROBIN, en(11, 11)).servir).toBe(false);
    expect(droits(z, ROBIN, en(20, 20)).servir).toBe(true);
  });
});

describe('à qui sont les choses', () => {
  let z = zonesDeDepart('c', rect(0, 0, 10, 10));
  z = bon(peindreZone(z, { id: 'r', sorte: 'personnelle', a: 'robin' }, rect(20, 0, 5, 5)));
  z = prendreZone(bon(peindreZone(z, { id: 'l', sorte: 'louer' }, rect(30, 0, 5, 5))), 'l', 'caron');
  z = prendreZone(bon(peindreZone(z, { id: 'v', sorte: 'vendre' }, rect(40, 0, 5, 5))), 'v', 'noel');
  const [commun, chezRobin, louee, vendue, rien] = [en(1, 1), en(21, 1), en(31, 1), en(41, 1), en(50, 50)];

  it('hors de toute zone : au joueur seul', () => {
    expect(droits(z, JOUEUR, rien)).toEqual({ servir: true, batir: true, entrer: true });
    expect(droits(z, ROBIN, rien).servir).toBe(false);
    expect(droits(z, caron(true), rien).servir).toBe(false);
  });
  it('dans le commun : les employés toujours, une famille seulement quand elle n’a plus rien', () => {
    expect(droits(z, ROBIN, commun).servir).toBe(true);
    expect(droits(z, caron(false), commun).servir).toBe(false);
    expect(droits(z, caron(true), commun).servir).toBe(true);
  });
  it('chez Robin : lui, et le joueur qui y fait tout', () => {
    expect(droits(z, ROBIN, chezRobin)).toMatchObject({ servir: true, entrer: true });
    expect(droits(z, ANCEL, chezRobin)).toEqual({ servir: false, batir: false, entrer: false });
    expect(droits(z, JOUEUR, chezRobin)).toEqual({ servir: true, batir: true, entrer: true });
  });
  it('terre louée : le joueur y va et change les murs, sans toucher à leurs affaires', () => {
    expect(droits(z, JOUEUR, louee)).toEqual({ servir: false, batir: true, entrer: true });
    expect(droits(z, caron(), louee).servir).toBe(true);
    expect(droits(z, noel, louee).servir).toBe(false);
    expect(droits(z, ROBIN, louee)).toEqual({ servir: false, batir: false, entrer: false });
  });
  it('terre louée où la famille a bâti sa maison : elle seule change les murs', () => {
    const a = prendreZone(bon(peindreZone([], { id: 'x', sorte: 'louer' }, rect(0, 0, 9, 9))), 'x', 'caron', true);
    expect(droits(a, JOUEUR, en(1, 1))).toEqual({ servir: false, batir: false, entrer: true });
    expect(droits(a, caron(), en(1, 1)).batir).toBe(true);
    expect(rendreZone(a, 'x')[0]).not.toHaveProperty('leurMaison');
  });
  it('terre vendue : le joueur n’y fait plus rien et n’entre pas', () => {
    expect(droits(z, JOUEUR, vendue)).toEqual({ servir: false, batir: false, entrer: false });
    expect(droits(z, noel, vendue)).toEqual({ servir: true, batir: true, entrer: true });
    expect(droits(z, caron(true), vendue).servir).toBe(false);
  });
  it('à vendre mais pas encore vendue : elle est toujours au joueur', () => {
    const a = bon(peindreZone([], { id: 'x', sorte: 'vendre' }, rect(0, 0, 4, 4)));
    expect(droits(a, JOUEUR, en(1, 1))).toEqual({ servir: true, batir: true, entrer: true });
    expect(droits(a, ROBIN, en(1, 1)).servir).toBe(false);
  });
  it('rachetée, elle redevient au joueur', () => {
    expect(droits(rendreZone(z, 'v'), JOUEUR, vendue).batir).toBe(true);
  });
});
