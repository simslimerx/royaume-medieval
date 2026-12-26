import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import { creerAlea } from '../../src/rendu/alea';
import type { Vec } from '../../src/rendu/contrat';
import { p } from './outils';

const grand = (): EtatJeu => ({ ...M.etatInitial(), terrain: { largeur: 60, hauteur: 60, graine: 1 } });
const MUR: M.OutilChaine = { genre: 'mur', options: { mur: 'bois' } };

/** Ce que fait l'interface d'un toucher à `erreur` pixels du point visé : premier coin et murs voisins d'abord, puis l'aimant. */
function tracer(e: EtatJeu, pts: readonly Vec[], vue: number, erreur: number, a: ReturnType<typeof creerAlea>, options: Partial<M.OptionsAimant> = {}): { etat: EtatJeu; finie: boolean } {
  const m = vue / 390;
  let r = M.avancerChaine(e, M.nouvelleChaine(MUR), pts[0]!);
  let chaine = M.nouvelleChaine(MUR);
  let etat = e;
  let finie = false;
  for (const q of pts) {
    const t = a.entre(0, 2 * Math.PI);
    let doigt = p(q.x + Math.cos(t) * erreur * m, q.y + Math.sin(t) * erreur * m);
    const premier = chaine.points[0];
    if (premier && chaine.points.length > 2 && Math.hypot(doigt.x - premier.x, doigt.y - premier.y) <= Math.min(1.5, 26 * m)) doigt = premier;
    r = M.avancerChaine(etat, chaine, M.viserChaine(etat, chaine, doigt, { aimant: true, distance: Math.min(0.35, 14 * m), ...options }).point);
    if (!r.ok) continue;
    ({ etat, finie } = r);
    chaine = r.chaine;
    if (finie) break;
  }
  return { etat, finie };
}
const travers = (e: EtatJeu): number[] => M.batis(e).flatMap((h) => {
  const c = new Map(h.coins!.map((x) => [x.id, M.versMonde(h, x)]));
  return h.murs!.map((w) => { const [u, v] = [c.get(w.a)!, c.get(w.b)!]; const d = Math.abs((Math.atan2(v.y - u.y, v.x - u.x) * 180) / Math.PI) % 90; return Math.min(d, 90 - d); });
});

describe('un doigt imprécis trace droit', () => {
  it.each([[40, 4], [40, 8], [26, 4], [26, 8], [14, 4], [14, 8]])('rectangle de 8 × 6 m, vue de %i m, doigt à %i px', (vue, erreur) => {
    for (const options of [{}, { doigt: (14 * vue) / 390 }]) {
    const a = creerAlea(7);
    let [droits, murs, fermees] = [0, 0, 0];
    for (let k = 0; k < 400; k++) {
      const [x, y] = [20 + a.entre(-1, 1), 20 + a.entre(-1, 1)];
      const r = tracer(grand(), [p(x, y), p(x + 8, y), p(x + 8, y + 6), p(x, y + 6), p(x, y)], vue, erreur, a, options);
      if (r.finie) fermees++;
      for (const d of travers(r.etat)) { murs++; if (d < 0.1) droits++; }
    }
    expect(droits / murs).toBeGreaterThan(0.85);
    expect(fermees).toBeGreaterThan(330);
    }
  });
  it.each([[20, 8], [12, 8], [26, 4]])('une pièce accolée se ferme, vue de %i m, doigt à %i px', (vue, erreur) => {
    const a = creerAlea(3);
    const e = tracer(grand(), [p(20, 20), p(25, 20), p(25, 24), p(20, 24), p(20, 20)], 14, 0, a).etat;
    let ok = 0;
    for (let k = 0; k < 400; k++) {
      const r = tracer(e, k % 2 ? [p(25, 20), p(29, 20), p(29, 24), p(25, 24)] : [p(25, 21), p(29, 21), p(29, 23), p(25, 23)], vue, erreur, a, { doigt: (14 * vue) / 390 });
      if (r.etat.maisons[0]!.salles!.length === 2) ok++;
    }
    expect(ok).toBeGreaterThan(370);
  });
  const vers = (degres: number, l: number, o: Partial<M.OptionsAimant> = {}) => {
    const r = M.aimanterTrait(grand(), p(20 + l * Math.cos((degres * Math.PI) / 180), 20 + l * Math.sin((degres * Math.PI) / 180)), { aimant: true, distance: 0.35, chaine: [p(12, 20), p(20, 20)], ...o });
    return (Math.atan2(r.point.y - 20, r.point.x - 20) * 180) / Math.PI;
  };
  it('un biais voulu reste libre, et l’aimant coupé ne redresse rien', () => {
    for (const l of [3, 6, 10]) {
      for (const base of [0, 90]) {
        expect(vers(base + 7, l, { doigt: 0.3 })).toBeCloseTo(base, 6);
        expect(vers(base + 9, l, { doigt: 0.3 })).toBeCloseTo(base + 9, 6);
        expect(vers(base + 13, l)).toBeCloseTo(base + 13, 6);
        expect(vers(base + 3, l, { aimant: false })).toBeCloseTo(base + 3, 6);
      }
      for (const d of [20, 30, 38, 60, 70]) expect(vers(d, l)).toBeCloseTo(d, 6);
      expect(vers(47, l)).toBeCloseTo(45, 6);
    }
  });
  it('un mur voisin n’attire que ce qui va vers lui, d’une largeur de doigt', () => {
    const e = tracer(grand(), [p(20, 20), p(26, 20), p(26, 25), p(20, 25), p(20, 20)], 14, 0, creerAlea(1)).etat;
    for (const vue of [16, 8]) {
      const o = { aimant: true, distance: Math.min(0.35, (14 * vue) / 390), doigt: (14 * vue) / 390 };
      const pose = (a: Vec, b: Vec) => {
        const un = M.avancerChaine(e, M.nouvelleChaine(MUR), M.viserChaine(e, M.nouvelleChaine(MUR), a, o).point);
        if (!un.ok) throw new Error(un.raison);
        const but = M.viserChaine(e, un.chaine, b, o).point;
        const r = M.avancerChaine(e, un.chaine, but);
        return { but, raison: r.ok ? null : r.raison };
      };
      // Le long de chaque côté, à toute distance, plus court, égal ou plus long : posé, et parallèle.
      for (const d of [0.5, 0.6, 0.7, 0.8, 1]) for (const [u, v] of [[0, 0], [1, -1], [-1, 1], [0, 1], [0.3, -0.3]] as const) {
        for (const [a, b] of [[p(26 + d, 20 + u), p(26 + d, 25 + v)], [p(20 - d, 20 + u), p(20 - d, 25 + v)], [p(20 + u, 20 - d), p(26 + v, 20 - d)], [p(26 + v, 25 + d), p(20 + u, 25 + d)]] as const) {
          const r = pose(a, b);
          expect(r.raison, `${vue} ${d} ${u} ${JSON.stringify([a, b])}`).toBeNull();
          expect(Math.min(...[r.but.x - 26, 20 - r.but.x, 20 - r.but.y, r.but.y - 25].map((q) => Math.abs(Math.abs(q) - d))), `${vue} ${d}`).toBeLessThan(0.36);
        }
      }
      expect(pose(p(30, 22), p(26.7, 22)).but.x).toBeGreaterThan(26.4);
      expect(pose(p(30, 22), p(26 + (10 * vue) / 390, 22)).but.x).toBeCloseTo(26);
    }
    // De près, on s'arrête à un demi-mètre d'un coin ; de loin, on le prend.
    const vers = (vue: number) => M.viserChaine(e, { ...M.nouvelleChaine(MUR), points: [p(30, 20.5)] }, p(26.05, 20.5), { aimant: true, distance: Math.min(0.35, (14 * vue) / 390), doigt: (14 * vue) / 390 }).point.y;
    expect([vers(8), vers(20)]).toEqual([20.5, 20]);
  });
  it('un coin qu’on tire suit le doigt sans sauter', () => {
    for (const vue of [18, 9]) {
      const e = tracer({ ...M.etatInitial() }, [p(7, 7), p(12, 7), p(12, 11), p(7, 11), p(7, 7)], 14, 0, creerAlea(1)).etat;
      const m = e.maisons[0]!;
      const c = m.coins!.find((x) => { const q = M.versMonde(m, x); return q.x > 11 && q.y > 10; })!;
      const px = vue / 390;
      const pts = Array.from({ length: 60 }, (_, i) => p(12 + (i + 1) * 1.2 * px, 11 + (i + 1) * 0.9 * px));
      const la = pts.map((q) => M.aimanterCoin(e, m.id, c.id, q, { aimant: true, distance: Math.min(0.35, 14 * px), doigt: 14 * px }).point);
      expect(Math.max(...la.slice(1).map((q, i) => Math.hypot(q.x - la[i]!.x, q.y - la[i]!.y))), `${vue}`).toBeLessThanOrEqual(vue === 18 ? 0.5 : 0.3);
    }
  });
});
