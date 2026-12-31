import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { ficheDe } from '../../src/jeu/interface/fiches';
import { sousLigne } from '../../src/jeu/interface/deuxLignes';
import { litSous, pastillesDesLits } from '../../src/jeu/interface/lits';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { avec, brancher, ok, pret } from '../simulation/joueur';
import { tracerPiece } from '../modele/outils';
import { telephone } from './outils';

/** À qui est ce lit : les menus et la pastille, dans la maquette que le créateur a choisie (`maquettes-lits/DECISIONS-LITS.md`). */
const J = S.ID_JOUEUR;
let e: EtatJeu;
let [fini, chantier]: string[] = [];
let o = { x: 0, y: 0 };
beforeAll(() => {
  brancher();
  const { e: e0, d } = avec();
  e = e0;
  for (let i = 0; i < 900 && !e.maisons.length; i++) { o = { x: d.x + 1 + (i % 30), y: d.y + 1 + Math.floor(i / 30) }; const r = tracerPiece(e0, o, { x: o.x + 8, y: o.y + 6 }); if (r.ok) e = r.etat; }
  e = ok(M.poserOuvertureAuPoint(e, 'porte', { x: o.x + 4, y: o.y + 6 }, 1, undefined, 'porte_planches')).etat;
  const poser = (x: number): void => { e = ok(M.poserMeuble(e, { type: 'paillasse', point: { x: o.x + x, y: o.y + 1.4 }, angle: 0 })).etat; };
  poser(1); e = pret(e); poser(6);
  [fini, chantier] = e.meubles.filter((f) => f.type === 'paillasse').map((f) => f.id);
  const p = e.simulation!.personnes[0]!;
  const autre = (id: string, nom: string): S.Personne => ({ ...p, id, nom, statut: 'solde', contrat: { salaire: 3, payeJusqua: e.simulation!.pas + 1e6, depuis: 0, abrite: e.simulation!.pas }, x: o.x + 3, y: o.y + 4, ordres: [], porte: {} });
  e = S.avancer({ ...e, simulation: { ...e.simulation!, personnes: [{ ...p, x: o.x + 4, y: o.y + 5, ordres: [] }, autre('aubin', 'Aubin'), { ...autre('perrine', 'Perrine'), lit: fini! }] } }, 1 / 60);
});
const ligne = (x: EtatJeu, c: Parameters<typeof ficheDe>[1], id: string) => { const l = ficheDe(x, c)!.lignes.find((y) => y.id === id); return l && [l.nom, sousLigne(l, id), l.sorte]; };

describe('« À qui ? »', () => {
  it('dans le menu d’un lit fini, et d’un lit en chantier', () => {
    expect(ligne(e, { meubleId: fini! }, 'a-qui')).toEqual(['À qui ?', 'À Perrine', 'proposee']);
    expect(ligne(e, { meubleId: chantier! }, 'a-qui')).toEqual(['À qui ?', 'Au premier venu', 'proposee']);
    expect(ligne(e, { meubleId: chantier! }, 'batir')?.[2]).not.toBeUndefined();
  });
  it('une liste de noms, puis « Au premier venu » ; on donne, et le jeu dit qui n’a plus de lit', () => {
    const f = ficheDe(e, { lit: fini! })!;
    expect(f.lignes.map((l) => [l.nom, l.sous, !!l.choisie])).toEqual([['Toi', 'Sans lit', false], ['Aubin', 'Sans lit', false], ['Perrine', 'C’est son lit', true], ['Au premier venu', 'Qui n’en a pas y dort', false]]);
    const t = telephone(e);
    t.s.changerOutil('agir');
    const dits: string[] = [];
    vi.spyOn(t.s, 'avis').mockImplementation((x) => void dits.push(x));
    t.s.recolte.ouvrirMenu({ meubleId: fini! });
    t.s.recolte.faire('a-qui');
    t.s.recolte.faire('a-qui-aubin');
    expect(S.aQuiEstLeLit(t.s.partie.etat, fini!)).toMatchObject({ nom: 'Aubin', donne: true });
    expect(dits.join(' ')).toContain('Perrine n’a plus de lit.');
  });
});

describe('« Son lit », dans la fiche', () => {
  it('à la place de « Son eau » parmi les premières, et chez le personnage aussi', () => {
    expect(ligne(e, { personneId: 'perrine' }, 'son-lit')).toEqual(['Son lit', 'Paillasse', 'proposee']);
    expect(ligne(e, { personneId: 'aubin' }, 'son-lit')).toEqual(['Son lit', 'Aucun', 'proposee']);
    expect(ligne(e, { personneId: J }, 'son-lit')?.[0]).toBe('Mon lit');
    expect(ligne({ ...e, meubles: [] }, { personneId: 'aubin' }, 'son-lit')).toEqual(['Son lit', 'Pose d’abord un lit', 'refusee']);
  });
  it('« Changer », puis un lit touché sur la carte ; à côté, le geste attend encore', () => {
    const t = telephone(e);
    t.s.changerOutil('agir');
    t.s.recolte.ouvrirMenu({ personneId: 'aubin' });
    t.s.recolte.faire('son-lit');
    expect(t.s.recolte.pointage?.texte).toBe('Touche un lit, fini ou en chantier.');
    // Le toit s'ouvre : on voit ce que l'on touche.
    expect(t.s.toits.has(e.maisons[0]!.id)).toBe(true);
    t.s.recolte.pointer({ x: o.x + 4, y: o.y + 4 });
    expect(t.s.recolte.pointage).not.toBeNull();
    t.s.recolte.pointer({ x: o.x + 6, y: o.y + 1.4 });
    expect(t.s.recolte.pointage).toBeNull();
    expect(S.sonLit(t.s.partie.etat, 'aubin')).toEqual({ meubleId: chantier, fini: false });
  });
});

describe('la pastille au pied du lit', () => {
  const maison = (): Set<string> => new Set([e.maisons[0]!.id]);
  it('l’initiale de son dormeur, sous un toit ouvert seulement ; pâle tant que le lit est en chantier', () => {
    expect(pastillesDesLits(e, new Set())).toEqual([]);
    expect(pastillesDesLits(e, maison()).map((l) => [l.initiale, l.pale])).toEqual([['P', false]]);
    const f = ok(S.donnerLeLit(e, chantier!, 'aubin')).etat;
    expect(pastillesDesLits(f, maison()).map((l) => [l.initiale, l.pale])).toEqual([['P', false], ['A', true]]);
    // Au pied, pas sur l'oreiller.
    const [p] = pastillesDesLits(f, maison());
    expect(p!.y).toBeGreaterThan(o.y + 1.8);
  });
  it('deux noms qui commencent pareil prennent deux lettres', () => {
    const f = { ...e, simulation: { ...e.simulation!, personnes: e.simulation!.personnes.map((p) => (p.id === 'aubin' ? { ...p, nom: 'Pierre' } : p)) } };
    expect(pastillesDesLits(f, maison())[0]!.initiale).toBe('Pe');
  });
  it('le doigt trouve le lit à un demi-mètre près', () => {
    expect([litSous(e, { x: o.x + 1, y: o.y + 1.4 }), litSous(e, { x: o.x + 4, y: o.y + 4 })]).toEqual([fini, null]);
  });
});

describe('un menu plus haut que l’écran, à la souris', () => {
  it('passer sur une ligne à demi cachée ne fait pas glisser la liste sous le pointeur ; la molette, si', () => {
    const t = telephone(e);
    t.s.camera.tailler(900, 420, { haut: 56, bas: 60, gauche: 0, droite: 0 });
    t.s.changerOutil('agir');
    t.s.recolte.ouvrirMenu({ personneId: 'aubin' });
    const { roulette: r } = t.s;
    r.viserId('soif');
    const [avant, dernier] = [r.defil, r.crans.filter((c) => c.ou === 'ligne').at(-1)!.id];
    r.survoler(dernier);
    expect([r.visee?.id, r.defil]).toEqual([dernier, avant]);
    r.viserId(dernier);
    expect(r.defil).toBeGreaterThan(avant);
  });
});
