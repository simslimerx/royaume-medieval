import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import { RAISONS_BALCON, coinDeBalcon, rendreOutils, tirerCoinDroit } from '../../src/modele/balcon-pose';
import { BALCON_OCCUPE } from '../../src/modele/balcon-suivi';
import * as C from '../../src/modele/chantier-etages';
import { longueurBalustrade } from '../../src/modele/balustrade';
import type { ResultatDetaille } from '../../src/modele/resultat';
import { avecPieces, geler, ok, p } from './outils';

const fait = (r: ResultatDetaille): EtatJeu => geler(ok(r).etat);
const non = (r: ResultatDetaille): string => { if (r.ok) throw new Error('Aurait dû être refusé'); return r.raison; };
const plan = (e: EtatJeu): M.PlanMaison => e.maisons[0]!;
/** 8 × 6 m (de 3, 3 à 11, 9), de pierre, avec son étage. */
const maison = (n = 1): EtatJeu => {
  let e = geler(avecPieces([3, 3, 11, 9]));
  e = fait(M.changerMateriauMur(e, plan(e).id, 'pierre'));
  for (let k = 1; k <= n; k++) e = fait(C.ajouterNiveau(e, plan(e).id, k as M.Niveau));
  return e;
};
const peindre = (e: EtatJeu, x0: number, y0: number, x1: number, y1: number, n: M.Niveau = 1, sol = 'bois'): ResultatDetaille => {
  const l = Math.round((x1 - x0) * 2);
  return rendreOutils(e, n, ok(M.peindreSol(C.vueOutils(e, n), Array.from({ length: l * Math.round((y1 - y0) * 2) }, (_, i) => ({ x: Math.round(x0 * 2) + (i % l), y: Math.round(y0 * 2) + Math.floor(i / l) })), sol)).etat);
};
const poteaux = (e: EtatJeu, n = 0): number => M.segmentsMur(M.planDuNiveau(plan(e), n)!).filter((s) => s.genre === 'poteaux').reduce((t, s) => t + Math.hypot(s.a.x - s.b.x, s.a.y - s.b.y), 0);
const surface = (e: EtatJeu, n = 1): number => C.balconsDe(plan(e), n).reduce((t, b) => t + b.cases.length / 4, 0);
const rendu = (e: EtatJeu): void => { const r = M.deserialiser(M.serialiser(e)); expect(r.ok && [r.etat.maisons, r.reparations]).toEqual([e.maisons, []]); };

describe('le sol d’un balcon plante ses poteaux', () => {
  it('contre la maison : un rectangle, ses poteaux dessous, en un seul geste', () => {
    const e = fait(peindre(maison(), 5, 9, 9, 11));
    expect([surface(e), poteaux(e)]).toEqual([8, 8]);
    expect(M.tientDessus(plan(e), 1)).toBe(true);
    expect(e.maisons).toHaveLength(1);
    rendu(e);
    const ids = M.tousLesIds(e);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('un trait de travers est redressé, un mètre de profondeur au moins, et va jusqu’à l’angle tout proche', () => {
    expect(surface(fait(peindre(maison(), 5, 9, 9, 9.5)))).toBe(4);
    // Parti à un demi-mètre du mur, et fini à un demi-mètre de l'angle.
    expect(surface(fait(peindre(maison(), 5, 9.5, 10.5, 11)))).toBe(12);
    for (const [a, b, c, d] of [[5, 1, 9, 3], [1, 4, 3, 8], [11, 4, 13, 8]] as const) expect(surface(fait(peindre(maison(), a, b, c, d)))).toBe(8);
  });
  it('sur un balcon déjà là : moins d’un mètre s’efface ; au-delà il grandit, ses poteaux avec lui', () => {
    const e = fait(peindre(maison(), 5, 9, 9, 11));
    const meme = fait(peindre(e, 4.5, 9, 9.5, 11.5, 1, 'pierre'));
    expect([surface(meme), poteaux(meme)]).toEqual([8, 8]);
    const large = fait(peindre(e, 5, 9, 11, 11));
    expect([surface(large), poteaux(large)]).toEqual([12, 10]);
    const profond = fait(peindre(e, 5, 9, 9, 13));
    expect([surface(profond), poteaux(profond)]).toEqual([16, 12]);
    // Un trait étroit fait une avancée, sans tirer tout le balcon.
    const avancee = fait(peindre(e, 6, 10, 8, 13));
    expect(surface(avancee)).toBe(12);
    for (const x of [large, profond, avancee]) { expect(M.tientDessus(plan(x), 1)).toBe(true); rendu(x); }
  });
  it('loin de la maison, sur son toit, ou avant d’avoir fermé l’étage : une phrase, la vraie raison', () => {
    expect(non(peindre(maison(), 5, 12, 9, 14))).toBe(C.RAISONS_ETAGE.poteaux);
    let e = geler(avecPieces([3, 3, 11, 9]));
    e = fait(C.choisirDessus(fait(C.poserLiaison(e, 0, { forme: 'echelle', richesse: 3, point: p(5, 6) })), plan(e).id, 'etage'));
    expect(non(peindre(e, 5, 9, 9, 11))).toBe(C.RAISONS_ETAGE.ferme);
  });
  it('un arbre à la place des poteaux : on le dit, et rien n’est posé', () => {
    const e = fait(M.poserExterieur(maison(), { type: 'pommier', point: p(7, 10) }));
    const r = non(peindre(e, 5, 9, 9, 11));
    expect(r).toMatch(/arbre|pommier/i);
    expect(r).not.toContain('poteaux');
  });
  it('au deuxième étage, il faut un balcon ou des poteaux juste dessous', () => {
    const e = maison(2);
    expect(non(peindre(e, 5, 9, 9, 11, 2))).toBe(RAISONS_BALCON.sous);
    const un = fait(peindre(e, 5, 9, 9, 11));
    const deux = fait(peindre(un, 5, 9, 9, 11, 2));
    expect([surface(deux, 1), surface(deux, 2), poteaux(deux, 1)]).toEqual([8, 8, 8]);
    rendu(deux);
  });
});

describe('les poteaux se tirent, et le balcon suit', () => {
  const rangee = (e: EtatJeu): string => { const m = plan(e); return M.segmentsMur(m).filter((s) => s.genre === 'poteaux').map((s) => ({ s, y: M.versMonde(m, { x: (s.a.x + s.b.x) / 2, y: (s.a.y + s.b.y) / 2 }).y })).sort((a, b) => b.y - a.y)[0]!.s.murId!; };
  const tirer = (e: EtatJeu, d: number): ResultatDetaille => { const r = M.deplacerPan(e, plan(e).id, rangee(e), d); const q = M.deplacerPan(e, plan(e).id, rangee(e), -d); const bas = (x: ResultatDetaille): number => (x.ok ? surface(x.etat) : NaN); return d > 0 === bas(r) > bas(q) ? r : q; };
  it('la rangée du bout, d’un mètre : le plancher et la balustrade suivent ; et l’on peut le raccourcir', () => {
    const e = fait(peindre(maison(), 5, 9, 9, 11));
    const grand = fait(tirer(e, 1));
    expect([surface(grand), longueurBalustrade(plan(grand), 1)]).toEqual([12, longueurBalustrade(plan(e), 1) + 2]);
    const petit = fait(tirer(e, -1));
    expect([surface(petit), M.tientDessus(plan(petit), 1)]).toEqual([4, true]);
    rendu(grand);
    rendu(petit);
  });
  it('un banc sur le bout que l’on ôterait arrête le geste', () => {
    let e = fait(peindre(maison(), 5, 9, 9, 12));
    e = fait(rendreOutils(e, 1, ok(M.poserExterieur(C.vueOutils(e, 1), { type: 'banc_jardin', point: p(7, 11.4) })).etat));
    const m = plan(e);
    const essais = [1.5, -1.5].map((d) => M.deplacerPan(e, m.id, rangee(e), d, { bloquer: false }));
    expect(essais.filter((r) => !r.ok).map((r) => !r.ok && r.raison)).toContain(BALCON_OCCUPE);
    // Le même geste, au doigt : il s'arrête avant le banc.
    for (const d of [1.5, -1.5]) { const r = M.deplacerPan(e, m.id, rangee(e), d); if (r.ok) expect(M.etageDe(plan(r.etat), 1)!.dehors).toHaveLength(1); }
  });
  it('un coin emmène ses deux rangées : le balcon reste un rectangle', () => {
    const e = fait(peindre(maison(), 5, 9, 9, 11));
    const m = plan(e);
    const c = m.coins!.find((x) => { const q = M.versMonde(m, x); return Math.abs(q.x - 9) < 0.01 && Math.abs(q.y - 11) < 0.01; })!;
    expect(coinDeBalcon(e, m.id, c.id)).toBe(true);
    const grand = fait(tirerCoinDroit(e, m.id, c.id, p(10.1, 12.4), 0.5) as ResultatDetaille);
    expect([surface(grand), poteaux(grand)]).toEqual([17.5, 12]);
    const petit = fait(tirerCoinDroit(e, m.id, c.id, p(8, 10), 0.5) as ResultatDetaille);
    expect(surface(petit)).toBe(3);
    rendu(grand);
  });
});
