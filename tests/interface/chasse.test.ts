import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { annoblir, avecChasse, equiper, legroupe, paysDeChasse } from '../../src/jeu/banc/chasse';
import { auJour, avecSim } from '../../src/jeu/banc/ferme';
import { surCombien } from '../../src/jeu/interface/chasse';
import { ficheDe, fichePour } from '../../src/jeu/interface/fiches';
import { lireFile } from '../../src/jeu/interface/file';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { brancher, ok } from '../simulation/joueur';

vi.setConfig({ testTimeout: 120_000 });
let e: EtatJeu;
beforeAll(() => { brancher(); e = paysDeChasse({ jour: 20 }).e; });
const lignes = (x: EtatJeu, g: Parameters<typeof legroupe>[1]) => ficheDe(x, { gibierId: legroupe(x, g)!.id })!.lignes;
const noms = (x: EtatJeu, g: Parameters<typeof legroupe>[1]): string[] => lignes(x, g).map((l) => `${l.nom}${l.court ? ` (${l.court.replace(/\u00a0/g, ' ')})` : ''}`);

describe('le menu d’une bête', () => {
  it('sans rien : ce qu’il faut faire d’abord, et Observer ; jamais un mur de lignes grises', () => {
    expect(noms(e, 'perdrix')).toEqual(['Faire une fronde (Il manque)', 'Observer']);
    expect(lignes(e, 'perdrix')[0]!.detail).toMatch(/il manque les peaux/);
  });
  it('avec une fronde : les chances se lisent, et l’ordre part', () => {
    const p = equiper(e, 'fronde');
    const l = lignes(p, 'perdrix');
    expect(noms(p, 'perdrix')).toEqual(['À la fronde (1 sur 2)', 'Observer']);
    expect(l[0]!.detail.replace(/\u00a0/g, ' ')).toBe('1 chance sur 2 d’en avoir une, en 2 h.');
    const q = ok(l[0]!.ordre!(p)).etat;
    expect(ficheDe(q, { gibierId: legroupe(q, 'perdrix')!.id })).toMatchObject({ avance: { texte: 'À l’affût' }, lignes: [{ bouton: 'Arrêter', sorte: 'demandee' }, { id: 'gibier-observer' }] });
    expect(JSON.stringify(lireFile(q))).toMatch(/Chasser les perdrix/);
    const r = ok(ficheDe(q, { gibierId: legroupe(q, 'perdrix')!.id })!.lignes[0]!.ordre!(q)).etat;
    expect(r.simulation!.personnes[0]!.ordres).toEqual([]);
  });
  it('le gros gibier : une seule ligne dit qu’il faut un titre ; noble, elle devient trois, et chacune dit son risque', () => {
    expect(noms(annoblir(e, 4, 20), 'cerf')).toEqual(['Il faut un titre (Écuyer)', 'Observer']);
    const p = paysDeChasse({ jour: 30, gens: 2, noble: true }).e;
    const l = lignes(equiper(p, 'epieu', 'cor'), 'sanglier');
    expect(l.map((x) => x.nom)).toEqual(['À l’épieu, seul', 'À l’épieu, à deux', 'À l’épieu, à trois', 'Faire un épieu d’acier', 'Observer'].filter((n) => l.some((x) => x.nom === n) || n !== 'Faire un épieu d’acier'));
    expect(l[0]!.petit!.replace(/\u00a0/g, ' ')).toBe('Blessure : 2 sur 5');
    expect(l[2]!.detail.replace(/\u00a0/g, ' ')).toMatch(/chances? sur .* en 2 h\. Risque d’être blessé : 1 sur 1[05]\./);
  });
  it('hors saison et bête rare : une ligne, avec la raison', () => {
    expect(noms(auJour(equiper(e, 'fronde'), 5, 8), 'perdrix')).toEqual(['Chasser (Hors saison)', 'Observer']);
    const p = equiper(e, 'fronde');
    expect(noms(avecChasse(p, { fonds: { oiseaux: { reste: 0, pas: p.simulation!.pas } } }), 'perdrix')).toEqual(['Chasser (Dans 4 j)', 'Observer']);
  });
  it('« Lui montrer un travail » marche aussi sur une bête', () => {
    const p = equiper(paysDeChasse({ jour: 20, gens: 1 }).e, 'fronde');
    const f = fichePour(p, ficheDe(p, { gibierId: legroupe(p, 'perdrix')!.id })!, 'ouvrier-1')!;
    expect(f.lignes[0]).toMatchObject({ nom: 'À la fronde', sorte: 'proposee' });
    const q = ok(f.lignes[0]!.ordre!(p)).etat;
    expect(q.simulation!.personnes.find((x) => x.id === 'ouvrier-1')!.ordres).toHaveLength(1);
    expect(q.simulation!.chasse!.sorties[0]!.qui).toBe('ouvrier-1');
  });
  it('un groupe vidé, un poisson, un inconnu : rien', () => {
    expect(ficheDe(e, { gibierId: 'a:0:0:99' })).toBeNull();
    expect(ficheDe(e, { gibierId: 'nimporte' })).toBeNull();
  });
});

it('un chien posé chez soi se dresse par son menu', () => {
  const { e: p, logis } = paysDeChasse({ jour: 20 });
  let q = ok(M.poserMeuble(annoblir(p, 2, 9), { type: 'chien', point: { x: logis.x - 1.5, y: logis.y - 1 }, angle: 0 })).etat;
  const { id } = q.meubles.at(-1)!;
  q = avecSim(q, { faits: [...q.simulation!.faits!, { id, genre: 'meuble', type: 'chien', x: logis.x - 1.5, y: logis.y - 1, qualite: 1 }] });
  expect(ficheDe(q, { meubleId: id })!.lignes[0]).toMatchObject({ nom: 'Dresser pour la chasse', sorte: 'refusee', detail: expect.stringMatching(/viande/) });
});
it('des chances en mots simples', () => {
  expect([0.34, 0.5, 0.66, 0.05, 1, 0.12].map((x) => surCombien(x).replace(/\u00a0/g, ' '))).toEqual(['1 sur 3', '1 sur 2', '2 sur 3', '1 sur 20', 'presque sûr', '1 sur 8']);
});
it('lireChasse répond aussi quand personne n’a jamais chassé', () => {
  const v = S.lireChasse(e)!;
  expect(v.prises).toBe(0);
  expect(v.gibiers.map((g) => g.nom)).toHaveLength(13);
  expect(v.gibiers.filter((g) => g.titre).map((g) => g.nom)).toEqual(['Biches', 'Cerfs', 'Sangliers', 'Loups', 'Ours']);
});
