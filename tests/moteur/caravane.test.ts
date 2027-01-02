import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { aneDeCaravane, boiteChariot, objetsCaravane, piecesATerre } from '../../src/jeu/moteur/caravane-dessin';
import { chargeDe } from '../../src/jeu/moteur/caravane';
import { poseCaravane } from '../../src/jeu/moteur/sujets';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { brancher, depart, ok } from '../simulation/joueur';
import { tracerPiece } from '../modele/outils';

brancher();
const pieces = (e: EtatJeu): number[] => chargeDe(e)!.charge.split('.').map(Number);

describe('la caravane du départ', { timeout: 60000 }, () => {
  it('se vide à mesure qu’on monte la maison, jamais au seul tracé, et ne se remplit pas', () => {
    let e = depart(1);
    const d = M.carteDe(e)!.depart;
    const plein = pieces(e);
    expect(plein).toEqual([8, 10, 8, 1, 2, 1]);
    const o = { x: d.x + 8, y: d.y + 8 };
    e = ok(tracerPiece(e, o, { x: o.x + 4, y: o.y + 3 }, { mur: 'bois', toit: 'chaume', sol: 'bois' })).etat;
    e = ok(M.poserOuvertureAuPoint(e, 'porte', { x: o.x + 2, y: o.y + 3 }, 1, undefined, 'porte_planches')).etat;
    for (const x of [1, 3]) e = ok(M.poserOuvertureAuPoint(e, 'fenetre', { x: o.x + x, y: o.y }, 1, undefined, 'volet_bois')).etat;
    e = ok(M.poserMeuble(e, { type: 'lit_planches', point: { x: d.x + 9, y: d.y + 9.6 } })).etat;
    expect(pieces(e)).toEqual(plein);
    const vues = new Set<string>();
    let avant = plein;
    for (let i = 0; i < 24 * 6 && (!i || S.chantiers(e).length); i++) {
      e = S.avancer(e, 1);
      const p = pieces(e);
      p.forEach((n, k) => expect(n).toBeLessThanOrEqual(avant[k]!));
      avant = p;
      vues.add(p.join('.'));
    }
    expect(S.chantiers(e)).toEqual([]);
    expect(vues.size).toBeGreaterThan(5);
    // Il reste la marge du lot : un bout de mur, quelques planches, une botte de chaume.
    expect(avant.slice(3)).toEqual([0, 0, 0]);
    expect(Math.max(...avant.slice(0, 3))).toBeLessThanOrEqual(2);
    // Le chariot enlevé, ce qui reste est à terre ; tout pris, il n'y a plus rien à voir.
    const sans = { ...e, exterieurs: [] };
    expect(chargeDe(sans)).toMatchObject({ charge: avant.join('.'), x: e.simulation!.caravane!.x });
    expect(chargeDe(sans)!.objetId).toBeUndefined();
    const c = e.simulation!.caravane!;
    const vide = { mur: 0, plancher: 0, toit: 0, porte: 0, fenetre: 0, lit: 0 };
    expect(chargeDe({ ...sans, simulation: { ...e.simulation!, caravane: { ...c, lot: vide, maisons: [], lits: [] } } })).toBeNull();
  });
  it('un chargement se dessine tel qu’il est compté ; l’âne suit le chariot tourné', () => {
    expect(objetsCaravane('3.4.0.1.1.0', 5)).toHaveLength(2);
    expect(piecesATerre('0.4.0.0.0.0', 5).length).toBe(1);
    expect(piecesATerre('0.0.0.0.0.0', 5)).toEqual([]);
    expect(piecesATerre('0.0.0.0.2.0', 5)).toHaveLength(1);
    const e = { id: 'caravane', type: 'charrette', modele: 0, graine: 5, x: 10, y: 20, angle: Math.PI / 2 };
    expect(poseCaravane(e, '8.10.8.1.2.1').cle).not.toBe(poseCaravane(e, '7.10.8.1.2.1').cle);
    expect(poseCaravane(e, '8.10.8.1.2.1').fixe).toBe(poseCaravane(e, '7.10.8.1.2.1').fixe);
    const { ou } = aneDeCaravane(e, 0);
    expect([ou.x, ou.y]).toEqual([expect.closeTo(11.55), expect.closeTo(22.35)]);
    const b = boiteChariot(Math.PI / 2);
    expect(b.x1 - b.x0).toBeGreaterThan(b.y1 - b.y0);
  });
});
