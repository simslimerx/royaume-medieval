import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { type Logis, aNiveau, ajouter, fini, logis } from '../../src/jeu/banc/etages';
import * as M from '../../src/modele';
import * as B from '../../src/modele/balustrade';
import { brancher, ok } from '../simulation/joueur';

brancher();
/** Une maison de 8 × 6, un étage, et un balcon de 8 × 3 au sud. */
export function balcon(): Logis {
  const L = ajouter(logis({ mur: 'pierre', galerie: true }), 1);
  const cases = Array.from({ length: 96 }, (_, i) => ({ x: L.o.x * 2 + (i % 16), y: (L.o.y + 6) * 2 + Math.floor(i / 16) }));
  return fini({ ...L, e: aNiveau(L.e, 1, (v) => M.peindreSol(v, cases, 'bois')) });
}
const la = (L: Logis, e: EtatJeu) => e.maisons.find((h) => h.id === L.id)!;
const relire = (e: EtatJeu) => { const r = M.deserialiser(M.serialiser(e)); if (!r.ok) throw new Error('illisible'); return r; };
const L = balcon();
const pans = B.balconDe(la(L, L.e), 1)!.pans;

describe('la balustrade', () => {
  it('toute seule sur les trois bords ouverts, pan par pan ; rien de plus dans la partie', () => {
    expect(pans.map((p) => Math.round(Math.hypot(p.b.x - p.a.x, p.b.y - p.a.y) * 10) / 10).reduce((a, b) => a + b, 0)).toBeCloseTo(14, 0);
    expect(new Set(pans.map((p) => p.bord)).size).toBe(3);
    expect(la(L, L.e).etages![0]).not.toHaveProperty('balustrade');
    expect(B.bordsGardes(la(L, L.e), 1)).toHaveLength(3);
  });
  it('un pan s’ôte et se remet ; les autres ne bougent pas ; remis et en bois simple, plus un mot dans la partie', () => {
    const avant = B.longueurBalustrade(la(L, L.e), 1);
    const p = pans.find((x) => x.bord === pans.at(-1)!.bord)!;
    const e = ok(B.oterPan(L.e, L.id, 1, p)).etat;
    expect(B.longueurBalustrade(la(L, e), 1)).toBeCloseTo(avant - Math.hypot(p.b.x - p.a.x, p.b.y - p.a.y), 6);
    expect(B.balconDe(la(L, e), 1)!.pans.filter((x) => B.estOte(la(L, e), 1, x))).toHaveLength(1);
    expect(la(L, ok(B.remettrePan(e, L.id, 1, p)).etat).etages).toEqual(la(L, L.e).etages);
    expect(la(L, ok(B.changerBalustrade(ok(B.changerBalustrade(L.e, L.id, 1, 'fer')).etat, L.id, 1, 'simple')).etat).etages).toEqual(la(L, L.e).etages);
  });
  const choisie = (): EtatJeu => ok(B.oterPan(ok(B.changerBalustrade(L.e, L.id, 1, 'pierre')).etat, L.id, 1, pans[0]!)).etat;
  it('elle se relit sans réparation, suit la maison déplacée et copiée, et survit à ce que l’on fait à l’étage', () => {
    const e = choisie();
    const r = relire(e);
    expect(r.reparations).toEqual([]);
    expect(la(L, r.etat).etages).toEqual(la(L, e).etages);
    const c = ok(M.dupliquerMaison(e, L.id, { x: 0, y: -14 })).etat;
    const copie = c.maisons.find((h) => !e.maisons.some((x) => x.id === h.id))!;
    expect(copie.etages![0]!.balustrade).toEqual(la(L, e).etages![0]!.balustrade);
    const mur = aNiveau(e, 1, (v) => M.poserMur(v, { x: L.o.x + 4, y: L.o.y }, { x: L.o.x + 4, y: L.o.y + 6 }));
    expect(la(L, mur).etages![0]!.balustrade).toEqual(la(L, e).etages![0]!.balustrade);
    const sans = aNiveau(e, 1, (v) => ({ ok: true, etat: { ...v, dallages: [] } }));
    expect(la(L, sans).etages![0]).not.toHaveProperty('balustrade');
  });
  it('réunie à une voisine, puis coupée : elle reste à son balcon', () => {
    const e = choisie();
    let f = e;
    for (const [a, b] of [[[8, 0], [12, 0]], [[12, 0], [12, 6]], [[12, 6], [8, 6]]] as const) f = ok(M.poserMur(f, { x: L.o.x + a[0], y: L.o.y + a[1] }, { x: L.o.x + b[0], y: L.o.y + b[1] })).etat;
    const h = f.maisons.find((x) => x.etages?.some((y) => y.balustrade))!;
    expect(h.etages![0]!.balustrade!.modele).toBe('pierre');
    expect(B.balconDe(h, 1)!.pans.filter((x) => B.estOte(h, 1, x))).toHaveLength(1);
  });
  it('abîmée dans le fichier, elle se répare et la partie s’ouvre', () => {
    const casser = (balustrade: unknown): EtatJeu => ({ ...L.e, maisons: L.e.maisons.map((h) => (h.id === L.id ? ({ ...h, etages: h.etages!.map((x) => ({ ...x, balustrade })) } as M.PlanMaison) : h)) });
    for (const b of [null, 3, [], { modele: 'or' }, { otes: 'x' }, { otes: [{ x: 'a' }] }]) { const r = relire(casser(b)); expect(r.reparations.length).toBeGreaterThan(0); expect(la(L, r.etat).etages![0]).not.toHaveProperty('balustrade'); }
    expect(la(L, relire(casser({ modele: 'fer', otes: [{ x: null }, { x: 1, y: 2 }] })).etat).etages![0]!.balustrade).toEqual({ modele: 'fer', otes: [{ x: 1, y: 2 }] });
  });
});
