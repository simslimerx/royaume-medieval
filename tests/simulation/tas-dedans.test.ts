import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import type { Vec } from '../../src/rendu/contrat';
import { Vie } from '../../src/jeu/moteur/vie';
import { objetsRecolte } from '../../src/jeu/moteur/recolte-dessin';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { DANS, deposer, foyerEntame, maisonAuLit } from './feu-dedans';
import { ok } from './joueur';
import { fermer, ouvrir } from '../../src/simulation/monde';
import { poserASol } from '../../src/simulation/stocks';

/** Signalé sur la v5.052 : un tas sur le lit où l'on dort, et les pierres du feu de camp sur le mur. */
S.lecturesSeveres(true);
const dansRect = (p: Vec, c: Vec, l: number, h: number, marge: number): boolean => Math.abs(p.x - c.x) < l / 2 + marge && Math.abs(p.y - c.y) < h / 2 + marge;
const auSol = (e: EtatJeu) => e.simulation!.stocks.filter((s) => s.genre === 'sol');
/** Dans la pièce, à un demi-mètre au moins de l'axe des murs. */
const dansLaPiece = (p: Vec, coin: Vec, m = 0.5): boolean => p.x > coin.x + m && p.x < coin.x + DANS.l - m && p.y > coin.y + m && p.y < coin.y + DANS.h - m;
const total = (e: EtatJeu, r: string): number => e.simulation!.stocks.reduce((n, s) => n + ((s.contenu as Record<string, number>)[r] ?? 0), 0);
const LIT = { l: 1, h: 1.9 };

describe('ce que l’on pose dans une maison', { timeout: 120_000 }, () => {
  it('ne va ni sur le lit, ni sur un mur, ni dans la porte, et reste dans la pièce', () => {
    const { e, coin, lit } = maisonAuLit();
    const taille = M.tailleMeuble(e.meubles[0]!);
    const la = new Set(auSol(e).map((s) => s.id));
    for (const p of [lit, { x: lit.x + 0.4, y: lit.y - 0.7 }, { x: coin.x + 0.2, y: coin.y + 2 }, { x: coin.x + DANS.l - 0.2, y: coin.y + 3 }, { x: coin.x + 1.2, y: coin.y + DANS.h - 0.25 }]) {
      const f = deposer(e, 'planches', 12, p);
      const neufs = auSol(f).filter((s) => !la.has(s.id));
      expect(neufs.length).toBe(1);
      for (const s of neufs) {
        expect(dansRect(s, lit, taille.l, taille.h, 0.4), `sur le lit : ${s.x},${s.y}`).toBe(false);
        expect(dansLaPiece(s, coin), `mur : ${p.x},${p.y} -> ${s.x},${s.y}`).toBe(true);
        expect(Math.hypot(s.x - coin.x - 1.2, s.y - coin.y - DANS.h), 'porte').toBeGreaterThan(0.95);
      }
      expect(total(f, 'planches')).toBe(total(e, 'planches') + 12);
    }
  });
  it('un gros dépôt fait plusieurs tas, aucun sur le lit', () => {
    const { e, lit } = maisonAuLit();
    const f = deposer(e, 'bois', 300, lit);
    expect(total(f, 'bois')).toBe(total(e, 'bois') + 300);
    for (const s of auSol(f)) expect(dansRect(s, lit, LIT.l, LIT.h, 0.1), `${s.x},${s.y}`).toBe(false);
  });
  it('poignée après poignée là où un épouvantail est commandé, un seul tas, et non deux cents', () => {
    const { e, coin } = maisonAuLit();
    const ou = { x: coin.x - 6, y: coin.y + 8 };
    const f = ok(M.poserExterieur(e, { type: 'epouvantail', point: ou })).etat;
    const m = ouvrir(f);
    for (let i = 0; i < 200; i++) poserASol(m, i % 2 ? 'legumes' : 'graines_plants', 0.03, ou.x, ou.y);
    const neufs = fermer(m).simulation!.stocks.filter((s) => !f.simulation!.stocks.some((x) => x.id === s.id));
    expect(neufs).toHaveLength(1);
    expect(neufs[0]!.contenu.legumes).toBeCloseTo(3, 6);
  });
  it('une partie d’avant : le tas laissé sur le lit descend à côté, entier, sans une alerte', () => {
    const { e, coin, lit } = maisonAuLit();
    const s = e.simulation!;
    const vieux: EtatJeu = { ...e, simulation: { ...s, stocks: [...s.stocks, { id: 'sol-vieux', genre: 'sol', x: lit.x, y: lit.y, contenu: { planches: 12, bois: 3 } }] } };
    const ouvert = ok(S.placerJoueur(ok(M.deserialiser(M.serialiser(vieux)) as { ok: true; etat: EtatJeu }).etat)).etat;
    for (const f of [ouvert, S.avancer(vieux, 0.05)]) {
      const t = f.simulation!.stocks.find((x) => x.id === 'sol-vieux')!;
      expect(t.contenu).toEqual({ planches: 12, bois: 3 });
      expect(dansRect(t, lit, LIT.l, LIT.h, 0.3)).toBe(false);
      expect(dansLaPiece(t, coin)).toBe(true);
      expect(f.simulation!.tasDegage).toBeUndefined();
      // Il ne se promène pas d'une minute à l'autre.
      const g = S.avancer(f, 0.2).simulation!.stocks.find((x) => x.id === 'sol-vieux');
      if (g) expect([g.x, g.y]).toEqual([t.x, t.y]);
    }
  });
  it('un lit posé sur un tas le pousse à côté', () => {
    const { e, coin } = maisonAuLit();
    const ou = { x: coin.x + 1.2, y: coin.y + 1.5 };
    const a = deposer(e, 'pierre', 6, ou);
    expect(auSol(a).at(-1)).toMatchObject(ou);
    const b = S.avancer(ok(M.poserMeuble(a, { type: 'lit_planches', point: ou, angle: 0 })).etat, 0.05);
    expect(dansRect(b.simulation!.stocks.find((s) => s.id === auSol(a).at(-1)!.id)!, ou, LIT.l, LIT.h, 0.2)).toBe(false);
  });
});

describe('le chantier d’un feu', { timeout: 120_000 }, () => {
  const { e: depart, coin, lit } = maisonAuLit();
  const { e, id } = foyerEntame(depart, coin);
  const vie = new Vie();
  vie.suivre(e, 1e6, 0);
  const poses = vie.abords.map((q) => q.pose).filter((p) => p.id.includes(id));
  it('se dessine en cercle de pierres, à sa place, et non à l’établi', () => {
    const f = poses.find((p) => p.id === `b:${id}`)!;
    const m = M.poseMonde(e, e.meubles.find((x) => x.id === id)!);
    expect(f.sujet).toMatchObject({ genre: 'recolte', quoi: 'facon', type: 'maconnerie/meuble/foyer' });
    expect([f.x, f.y]).toEqual([m.x, m.y]);
    if (f.sujet.genre === 'recolte') expect(objetsRecolte(f.sujet)).toHaveLength(1);
  });
  it('ses matériaux sont dans la pièce, ni sur le mur, ni sur le lit, ni sur le feu, ni l’un sur l’autre', () => {
    const tas = poses.filter((p) => p.id.startsWith('a:'));
    expect(tas).toHaveLength(2);
    const f = poses.find((p) => p.id === `b:${id}`)!;
    for (const t of tas) {
      expect(dansLaPiece(t, coin, 0.7), `${t.x - coin.x},${t.y - coin.y}`).toBe(true);
      expect(dansRect(t, lit, LIT.l, LIT.h, 0.4)).toBe(false);
      expect(dansRect(t, f, 0.8, 0.8, 0.3)).toBe(false);
    }
    expect(Math.hypot(tas[0]!.x - tas[1]!.x, tas[0]!.y - tas[1]!.y)).toBeGreaterThan(0.85);
  });
  it('un autre meuble garde son établi, qui ne chevauche pas le mur', () => {
    let f = ok(M.poserMeuble(depart, { type: 'tabouret', point: { x: coin.x + 4.3, y: coin.y + 3 }, angle: 0 })).etat;
    const s = f.simulation!;
    const tid = f.meubles.at(-1)!.id;
    // Un vieux chantier dont l'établi est contre le mur.
    f = S.avancer(f, 0.02);
    f = { ...f, simulation: { ...s, ...f.simulation!, chantiers: f.simulation!.chantiers.map((c) => (c.id === tid ? { ...c, x: coin.x + DANS.l - 0.5, y: coin.y + 2, fait: 0.1, apporte: { planches: 2 } } : c)) } };
    const v = new Vie();
    v.suivre(f, 1e6, 0);
    const b = v.abords.map((q) => q.pose).find((p) => p.id === `b:${tid}`)!;
    expect(b.sujet).toMatchObject({ quoi: 'facon', type: 'menuiserie' });
    expect(b.x).toBeLessThan(coin.x + DANS.l - 1.1);
  });
});
