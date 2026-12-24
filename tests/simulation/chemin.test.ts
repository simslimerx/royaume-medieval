import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import type { Vec } from '../../src/rendu/contrat';
import { climatPour, generateur } from '../../src/carte';
import { CASES_MAX, chercherChemin, longueurChemin, toutDroit } from '../../src/simulation/chemin';
import { batiDe, coutEn, grilleDe } from '../../src/simulation/grille';
import { RIVIERE, brancher } from '../modele/fausse-carte';
import { ok, pret } from './joueur';
import { croise } from './verifier';
import { tracerPiece } from '../modele/outils';

brancher();
const neuve = (): { e: EtatJeu; d: Vec } => {
  const e = ok(S.commencer(M.nouvellePartieCarte({ taille: 'petite', graine: 3 }))).etat;
  return { e, d: M.carteDe(e)!.depart };
};
const p = (d: Vec, x: number, y: number): Vec => ({ x: d.x + x, y: d.y + y });
const aller = (e: EtatJeu, a: Vec, b: Vec, portee = 1) => chercherChemin(grilleDe(e), a, { ...b, portee });
/** Suit le trajet, un point tous les 10 cm. */
function longer(a: Vec, points: readonly Vec[], f: (p: Vec) => void): void {
  let q = a;
  for (const r of points) {
    const n = Math.max(1, Math.ceil(Math.hypot(r.x - q.x, r.y - q.y) / 0.1));
    for (let i = 0; i <= n; i++) f({ x: q.x + ((r.x - q.x) * i) / n, y: q.y + ((r.y - q.y) * i) / n });
    q = r;
  }
}

describe('trouver son chemin', () => {
  it('va tout droit dans un pré, et ne bouge pas s’il y est déjà', () => {
    const { e, d } = neuve();
    const [a, b] = [p(d, 5.5, 20.5), p(d, 9.5, 20.5)];
    expect(longueurChemin(a, aller(e, a, b).points!)).toBeLessThan(4.2);
    expect(aller(e, p(d, 5, 20), p(d, 5.5, 20.5)).points).toEqual([]);
  });

  it('ne traverse ni l’eau ni la montagne ; un pont relie les deux rives', () => {
    let { e, d } = neuve();
    const [ici, la] = [p(d, 38.5, 25.5), p(d, RIVIERE.x + RIVIERE.l + 3.5, 25.5)];
    expect(aller(e, ici, la).points).toBeNull();
    e = ok(M.agrandirTerrain(e, M.casesDuPinceau(e, [p(d, 36, 25), p(d, 43.4, 25)], 3))).etat;
    // La rive d'en face ne touche pas le terrain : on la donne au joueur pour l'essai.
    const possede = { ...e.carte!.possede, lignes: e.carte!.possede.lignes.map((l, y) => (Math.abs(y - (d.y + 25)) < 4 ? [...l, d.x + 52, d.x + 58] : l)) };
    e = { ...e, carte: { ...e.carte!, possede } };
    e = ok(M.creerTraceObjet(e, { type: 'route_terre', points: [p(d, 40, 25.5), p(d, 56, 25.5)] })).etat;
    e = pret(e);
    expect(e.traces[0]!.ponts).toHaveLength(1);
    const r = aller(e, ici, la);
    expect(r.points).not.toBeNull();
    longer(ici, r.points!, (q) => expect(coutEn(grilleDe(e), q)).toBeGreaterThan(0));
  });

  it('préfère la route quand le détour est petit', () => {
    let { e, d } = neuve();
    e = ok(M.creerTraceObjet(e, { type: 'route_terre', points: [p(d, 3, 12), p(d, 37, 12)] })).etat;
    e = pret(e);
    let max = 0;
    const a = p(d, 4.5, 15.5);
    longer(a, aller(e, a, p(d, 36.5, 15.5)).points!, (q) => (max = Math.max(max, d.y + 15.5 - q.y)));
    expect(max).toBeGreaterThan(1.5);
  });

  it.each([0, 0.4, 1.1])('entre dans une maison tournée de %f par sa porte, jamais à travers un mur', (angle) => {
    let { e, d } = neuve();
    e = ok(tracerPiece(e, p(d, 15.5, 15.5), p(d, 20, 19.5), { angle })).etat;
    e = pret(e);
    const h = e.maisons[0]!;
    const c = M.centreMaison(h);
    const dehors = p(d, 5.5, 30.5);
    expect(aller(e, dehors, c).points).toBeNull();
    e = ok(M.poserOuverture(e, { type: 'porte', maisonId: h.id, pieceId: h.pieces[0]!.id, cote: 0, ou: 0.4 })).etat;
    e = pret(e);
    const r = aller(e, dehors, c);
    expect(r.points).not.toBeNull();
    let avant = dehors;
    for (const q of r.points!) {
      for (const [u, v] of batiDe(e.maisons[0]!).murs) expect(croise(avant, q, u, v)).toBe(false);
      avant = q;
    }
    // Une porte qu'on n'a pas le droit de passer arrête.
    expect(chercherChemin(grilleDe(e), dehors, { ...c, portee: 1 }, () => false).points).toBeNull();
  });

  it('un lieu clos ou séparé par l’eau se reconnaît sans fouiller le pays', () => {
    let { e, d } = neuve();
    expect(aller(e, p(d, 38.5, 25.5), p(d, 60.5, 25.5)).cases).toBe(0);
    e = ok(tracerPiece(e, p(d, 15, 15), p(d, 20, 19))).etat;
    e = pret(e);
    expect(aller(e, p(d, 5.5, 30.5), M.centreMaison(e.maisons[0]!)).cases).toBeLessThan(100);
  });

  it('une ligne droite ne passe pas l’eau', () => {
    const { e, d } = neuve();
    expect(toutDroit(grilleDe(e), p(d, 40.5, 20.5), p(d, 60.5, 20.5))).toBe(false);
    expect(toutDroit(grilleDe(e), p(d, 5.5, 20.5), p(d, 5.5, 20.5))).toBe(true);
  });
});

describe('sur une vraie grande carte', () => {
  it('chaque recherche reste bornée, et les trajets restent directs', { timeout: 30000 }, () => {
    M.brancherCarte(generateur, climatPour);
    try {
      const e = ok(S.commencer(M.nouvellePartieCarte({ taille: 'grande', graine: 1 }))).etat;
      const d = M.carteDe(e)!.depart;
      const o = p(d, 20.5, 20.5);
      let trouves = 0;
      for (let i = 0; i < 60; i++) {
        const b = p(d, 20.5 + Math.cos(i * 2.4) * (20 + i * 5), 20.5 + Math.sin(i * 2.4) * (20 + i * 5));
        const r = aller(e, o, b, 1.5);
        expect(r.cases).toBeLessThanOrEqual(CASES_MAX + 1000);
        if (!r.points) continue;
        trouves++;
        expect(longueurChemin(o, r.points)).toBeLessThan(Math.hypot(b.x - o.x, b.y - o.y) * 3 + 10);
        longer(o, r.points, (q) => expect(coutEn(grilleDe(e), q)).toBeGreaterThan(0));
      }
      expect(trouves).toBeGreaterThan(12);
    } finally {
      brancher();
    }
  });
});
