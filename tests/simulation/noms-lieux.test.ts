import { describe, expect, it } from 'vitest';
import { carre, lieux } from '../../src/jeu/banc/lieux';
import type { EtatJeu } from '../../src/jeu/contrat';
import { Partie } from '../../src/jeu/interface/magasin';
import { lireRoyaume } from '../../src/jeu/interface/royaume/donnees';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { brancher, ok } from './joueur';

brancher();
S.lecturesSeveres(true);
const L = lieux();
const p = (x: number, y: number): { x: number; y: number } => ({ x: L.o.x + x, y: L.o.y + y });
const id = (cle: string): string => cle.slice(cle.indexOf('/') + 1);
const nom = (e: EtatJeu, cle: string): string => S.nomDuLieu(e, cle);
/** Comme dans le jeu : un geste du joueur passe par `Partie`. */
const demolir = (e: EtatJeu, cle: string): Partie => { const q = new Partie(e); q.valider(ok(M.supprimerMaison(q.etat, id(cle))).etat); return q; };
const relu = (e: EtatJeu): EtatJeu => { const r = M.deserialiser(M.serialiser(e)); if (!r.ok) throw new Error(r.raison); return r.etat; };

describe('le numéro d’un lieu (défaut 1, décisions 5 et 19)', () => {
  it('se compte par sorte, et le même se lit partout', () => {
    expect([L.halle1, L.halle2, L.maison1, L.maison2].map((c) => nom(L.e, c))).toEqual(['Halle 1', 'Halle 2', 'Maison 1', 'Maison 2']);
    // Réserves, Maisons, Quantités à garder : une seule fonction.
    expect(S.reserves(L.e).map((x) => x.nom)).toContain('Halle 1');
    expect(S.lireEntrepots(L.e).map((x) => x.nom)).toContain('Halle 1');
    expect(lireRoyaume(L.e)!.logements.map((x) => x.nom)).toEqual(['Maison 1', 'Maison 2']);
  });
  it('ne paraît pas quand un lieu est seul de sa sorte, ni sur le lieu lui-même', () => {
    expect([L.four, L.enclos, L.champ, L.zone].map((c) => nom(L.e, c))).toEqual(['Four du village', 'Enclos', 'Champ de blé', 'Zone commune']);
    expect([L.halle1, L.maison2].map((c) => S.nomSurPlace(L.e, c))).toEqual(['Halle', 'Maison']);
    expect(S.leLieu(L.e, L.halle2)).toBe('la halle 2');
    expect(S.leLieu(L.e, L.enclos)).toBe('l’enclos');
  });
  it('un lieu démoli ne change pas celui des autres, et « Annuler » rend tout', () => {
    const q = demolir(L.e, L.halle1);
    expect(nom(q.etat, L.halle2)).toBe('Halle 2');
    expect(nom(relu(S.avancer(q.etat, 10)), L.halle2)).toBe('Halle 2');
    q.annuler();
    expect([nom(q.etat, L.halle1), nom(q.etat, L.halle2)]).toEqual(['Halle 1', 'Halle 2']);
    q.refaire();
    expect(nom(q.etat, L.halle2)).toBe('Halle 2');
  });
  it('le numéro du dernier démoli ne ressert pas', () => {
    const q = demolir(L.e, L.halle2);
    expect(nom(q.etat, L.halle1)).toBe('Halle 1');
    let e = q.etat;
    const c = [p(30, 4), p(38, 4), p(38, 10), p(30, 10), p(30, 4)];
    for (let i = 1; i < c.length; i++) e = ok(M.poserMur(e, c[i - 1]!, c[i]!, { genre: 'poteaux' })).etat;
    expect(nom(e, S.cleMaison(M.pieceSous(e, p(34, 7))!.maison.id))).toBe('Halle 3');
  });
  it('un champ, une zone, un enclos retirés non plus', () => {
    let e = ok(S.creerChamp(L.e, carre(p(4, 28), 6, 5), 'legumes')).etat;
    const second = `champ/${e.simulation!.parcelles.at(-1)!.id}`;
    expect([nom(e, L.champ), nom(e, second)]).toEqual(['Champ de blé 1', 'Champ de légumes 2']);
    e = ok(S.supprimerChamp(e, id(L.champ))).etat;
    expect(nom(e, second)).toBe('Champ de légumes 2');
    e = ok(S.creerZoneCommune(e, { ...p(48, 24), l: 6, h: 6 })).etat;
    expect(nom(e, 'zone/zone-2')).toBe('Zone commune 2');
    e = ok(S.retirerZoneCommune(e, 'zone-2')).etat;
    // Défaut 6 : l'identifiant ne ressert pas non plus.
    e = relu(ok(S.creerZoneCommune(e, { ...p(48, 24), l: 6, h: 6 })).etat);
    expect(e.simulation!.familles!.village!.zones!.map((z) => z.id)).toEqual(['zone-1', 'zone-3']);
    expect(nom(e, 'zone/zone-3')).toBe('Zone commune 3');
  });
  it('tant que rien ne s’en va, la partie ne retient rien de plus', () => {
    expect(L.e.simulation!.lieux).toBeUndefined();
    expect(S.avancer(L.e, 30).simulation!.lieux).toBeUndefined();
  });
  it('seul de sa sorte, il s’en va sans laisser de numéro', () => {
    const q = new Partie(L.e);
    q.valider(ok(M.supprimerExterieur(q.etat, id(L.four))).etat);
    expect(q.etat.simulation!.lieux).toBeUndefined();
  });
});
