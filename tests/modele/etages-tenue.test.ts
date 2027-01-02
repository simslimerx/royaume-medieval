import { describe, expect, it } from 'vitest';
import type { EtatJeu, ExterieurPose } from '../../src/jeu/contrat';
import { balconsDe, vueOutils } from '../../src/modele/chantier-etages';
import * as M from '../../src/modele';
import type { PlanMaison } from '../../src/modele/plan';
import { avecPieces, geler, ok, p } from './outils';

/** Ce que la relecture indépendante du socle avait trouvé : un étage ne reste jamais dans le vide, et rien de ce qu'on y fait ne se perd. */
type Coin = readonly [number, number];
function rendre(e: EtatJeu, n: M.Niveau, vue: EtatJeu): EtatJeu {
  const r = M.rendreNiveau(e, n, vue);
  if (!r.ok) throw new Error(r.raison);
  return geler(r.etat);
}
function tracer(e: EtatJeu, n: M.Niveau, contour: readonly Coin[]): ReturnType<typeof M.rendreNiveau> {
  let vue = M.vueDuNiveau(e, n);
  contour.forEach((c, i) => { vue = ok(M.poserMur(vue, p(...c), p(...contour[(i + 1) % contour.length]!), { mur: 'bois', sol: 'bois' })).etat; });
  return M.rendreNiveau(e, n, vue);
}
const carre = (x0: number, y0: number, x1: number, y1: number): Coin[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const avecEtage = (e: EtatJeu, n: M.Niveau, c: readonly Coin[]): EtatJeu => { const r = tracer(e, n, c); if (!r.ok) throw new Error(r.raison); return geler(r.etat); };
const murEn = (m: PlanMaison, a: Coin, b: Coin): string => {
  const la = (id: string, q: Coin): boolean => { const c = M.versMonde(m, m.coins!.find((x) => x.id === id)!); return Math.hypot(c.x - q[0], c.y - q[1]) < 0.01; };
  return m.murs!.find((x) => (la(x.a, a) && la(x.b, b)) || (la(x.a, b) && la(x.b, a)))!.id;
};
const raison = (r: { ok: true } | { ok: false; raison: string }): string => (r.ok ? 'accepté' : r.raison);
const DESSUS = 'L’étage du dessus ne tiendrait plus : change-le d’abord.';
const relire = (e: EtatJeu): { etat: EtatJeu; reparations: string[] } => { const r = M.deserialiser(M.serialiser(e)); if (!r.ok) throw new Error(r.raison); return r; };

describe('le bas change sous un étage', () => {
  const e = avecEtage(geler(avecPieces([3, 3, 11, 9])), 1, carre(3, 3, 11, 9));
  const m = e.maisons[0]!;
  it('tirer un mur ou un coin vers le dedans est refusé ; vers le dehors, non', () => {
    const pan = murEn(m, [11, 3], [11, 9]);
    const large = (x: EtatJeu): number => Math.max(...M.contoursMonde(x.maisons[0]!).flat().map((c) => c.x));
    const tire = (r: ReturnType<typeof M.deplacerPan>): number => { const x = ok(r).etat; expect(M.tientDessus(x.maisons[0]!, 1)).toBe(true); return Math.round(large(x) * 10) / 10; };
    // Comme devant un arbre : le mur suit le doigt tant qu'il peut, et s'arrête contre ce qui le retient. Un sens agrandit, l'autre rétrécirait.
    const [dedans, dehors] = [-3, 3].map((d) => tire(M.deplacerPan(e, m.id, pan, d))).sort((a, b) => a - b);
    expect(dedans).toBeGreaterThanOrEqual(10.9);
    expect(dehors).toBe(14);
    const coin = m.coins!.find((c) => { const q = M.versMonde(m, c); return Math.hypot(q.x - 11, q.y - 9) < 0.01; })!;
    expect(tire(M.deplacerCoin(e, m.id, coin.id, p(7, 7)))).toBeGreaterThanOrEqual(10.9);
  });
  it('ouvrir une des deux pièces du dessous est refusé', () => {
    const deux = avecEtage(ok(M.poserMur(geler(avecPieces([3, 3, 11, 9])), p(7, 3), p(7, 9), { mur: 'bois' })).etat, 1, carre(3, 3, 11, 9));
    const h = deux.maisons[0]!;
    expect(raison(M.supprimerMur(deux, h.id, murEn(h, [11, 3], [11, 9])))).toBe(DESSUS);
  });
  it('sans étage, les mêmes gestes passent', () => {
    const nu = geler(avecPieces([3, 3, 11, 9]));
    const h = nu.maisons[0]!;
    const pan = murEn(h, [11, 3], [11, 9]);
    expect([-3, 3].map((d) => M.deplacerPan(nu, h.id, pan, d).ok)).toEqual([true, true]);
  });
});
describe('un étage change sous un autre', () => {
  const e = avecEtage(avecEtage(geler(avecPieces([3, 3, 11, 9])), 1, carre(3, 3, 11, 9)), 2, carre(3, 3, 11, 9));
  it('le rétrécir ou l’ouvrir est refusé, et l’ôter aussi', () => {
    const vue = M.vueDuNiveau(e, 1);
    const h = vue.maisons[0]!;
    const pan = murEn(h, [11, 3], [11, 9]);
    const moins = [-3, 3].map((d) => M.deplacerPan(vue, h.id, pan, d)).filter((r) => r.ok).map((r) => raison(M.rendreNiveau(e, 1, r.etat)));
    expect(moins).toContain(DESSUS);
    expect(raison(M.rendreNiveau(e, 1, ok(M.supprimerMur(vue, h.id, pan)).etat))).toBe(DESSUS);
    expect(raison(M.rendreNiveau(e, 1, { ...vue, maisons: [] }))).toBe('Il y a encore un niveau plus loin : enlève-le d’abord.');
  });
  it('un grenier aussi a besoin de ce qui est dessous', () => {
    const g = avecEtage(avecEtage(geler(avecPieces([3, 3, 11, 9])), 1, carre(3, 3, 11, 9)), M.GRENIER as M.Niveau, carre(3, 3, 11, 9));
    const vue = M.vueDuNiveau(g, 1);
    expect(raison(M.rendreNiveau(g, 1, ok(M.supprimerMur(vue, vue.maisons[0]!.id, murEn(vue.maisons[0]!, [11, 3], [11, 9]))).etat))).toBe(DESSUS);
  });
});
it('un étage ne passe pas au-dessus de la cour d’une maison en U', () => {
  const u: Coin[] = [[3, 3], [15, 3], [15, 12], [11, 12], [11, 6], [7, 6], [7, 12], [3, 12]];
  let e = M.etatInitial(4);
  u.forEach((c, i) => { e = ok(M.poserMur(e, p(...c), p(...u[(i + 1) % u.length]!), { mur: 'bois', sol: 'bois' })).etat as typeof e; });
  geler(e);
  expect(raison(tracer(e, 1, carre(3, 3, 15, 12)))).toBe('Un étage ne dépasse pas la maison du dessous.');
  expect(raison(tracer(e, 1, u))).toBe('accepté');
  expect(raison(tracer(e, 1, carre(3, 3, 15, 6)))).toBe('accepté');
});
it('un étage meublé ne s’ouvre pas sous ses meubles', () => {
  let e = avecEtage(geler(avecPieces([3, 3, 11, 9])), 1, carre(3, 3, 11, 9));
  e = rendre(e, 1, ok(M.poserMeuble(M.vueDuNiveau(e, 1), { type: 'lit_planches', point: p(6, 6) })).etat);
  const vue = M.vueDuNiveau(e, 1);
  const r = ok(M.supprimerMur(vue, vue.maisons[0]!.id, murEn(vue.maisons[0]!, [11, 3], [11, 9])));
  expect(raison(M.rendreNiveau(e, 1, r.etat))).toBe('Ce meuble serait dans le vide : pose-le sur le plancher.');
});
it('niveau inconnu, fenêtre sous la terre : refusés', () => {
  const e = avecEtage(geler(avecPieces([3, 3, 11, 9])), -1, carre(3, 3, 11, 9));
  const vue = M.vueDuNiveau(e, -1);
  for (const n of [0, 4, 1.5, NaN]) expect(raison(M.rendreNiveau(e, n as M.Niveau, vue))).toBe('Ce niveau n’existe pas.');
  const h = vue.maisons[0]!;
  const f = { id: 'ouverture-900', type: 'fenetre' as const, pieceId: h.pieces[0]!.id, cote: 0, position: 0.5, largeur: 0.9, murId: h.murs![0]!.id, surMur: 0.5 };
  expect(raison(M.rendreNiveau(e, -1, { ...vue, maisons: [{ ...h, ouvertures: [f] }] }))).toBe('Il n’y a pas de fenêtre sous la terre.');
});

describe('les portes et les habitudes d’un étage', () => {
  it('une porte ouverte en haut le reste, à l’écran et à la relecture ; celles du bas ne bougent pas', () => {
    let e = avecEtage(geler(avecPieces([3, 3, 11, 9])), 1, carre(3, 3, 11, 9));
    e = rendre(e, 1, ok(M.poserMur(M.vueDuNiveau(e, 1), p(7, 3), p(7, 9), { mur: 'bois' })).etat);
    const vue = M.vueDuNiveau(e, 1);
    const h = vue.maisons[0]!;
    const haut = { id: 'ouverture-900', type: 'porte' as const, pieceId: h.pieces[0]!.id, cote: 0, position: 0.5, largeur: 0.9, murId: murEn(h, [7, 3], [7, 9]), surMur: 0.5 };
    const b = e.maisons[0]!;
    const basse = { ...haut, id: 'ouverture-901', pieceId: b.pieces[0]!.id, murId: b.murs![0]!.id };
    e = geler({ ...e, maisons: [{ ...b, ouvertures: [basse], etages: b.etages!.map((x) => ({ ...x, ouvertures: [haut] })) }], portes: { 'ouverture-901': { barree: true } } });
    const v = M.vueDuNiveau(e, 1);
    const apres = rendre(e, 1, { ...v, portes: { 'ouverture-900': { ouverte: true } } });
    expect(apres.portes).toEqual({ 'ouverture-901': { barree: true }, 'ouverture-900': { ouverte: true } });
    expect(relire(apres).etat.portes).toEqual(apres.portes);
  });
  it('une habitude réglée d’en haut vaut pour la maison', () => {
    const e = avecEtage(geler(avecPieces([3, 3, 11, 9])), 1, carre(3, 3, 11, 9));
    const r = rendre(e, 1, ok(M.reglerHabitude(M.vueDuNiveau(e, 1), e.maisons[0]!.id, 'jamais')).etat);
    expect(r.maisons[0]!.habitude).toBe('jamais');
  });
});

describe('le balcon', () => {
  /** Une pièce fermée, et une galerie à poteaux de 8 × 3 devant elle ; l'étage est sur la pièce. */
  const maison = (): EtatJeu => {
    let e = geler(avecPieces([3, 3, 11, 8]));
    for (const [a, b] of [[p(3, 8), p(3, 11)], [p(3, 11), p(11, 11)], [p(11, 11), p(11, 8)]] as const) e = ok(M.poserMur(e, a, b, { mur: 'bois', genre: 'poteaux' })).etat;
    return avecEtage(geler(e), 1, carre(3, 3, 11, 8));
  };
  const cases = (x0: number, y0: number, x1: number, y1: number): { x: number; y: number }[] => { const l = []; for (let y = y0 * 2; y < y1 * 2; y++) for (let x = x0 * 2; x < x1 * 2; x++) l.push({ x, y }); return l; };
  const avecPlancher = (): EtatJeu => { const e = maison(); return rendre(e, 1, ok(M.peindreSol(M.vueDuNiveau(e, 1), cases(4, 8, 10, 10), 'bois', { portails: false })).etat); };
  const banc: ExterieurPose = { id: 'objet-900', type: 'banc_jardin', modele: 0, graine: 3, x: 6, y: 9, angle: 0.5 };
  it('peint sur des poteaux : il reste, à la relecture aussi', () => {
    const e = avecPlancher();
    const m = e.maisons[0]!;
    expect(M.surBalcon(m, 1, M.versLocal(m, p(6, 9)))).toBe(true);
    expect(M.surBalcon(m, 1, M.versLocal(m, p(6, 5)))).toBe(false);
    expect(M.tientDessus(m, 1)).toBe(true);
    const r = relire(e);
    expect(r.reparations).toEqual([]);
    expect(r.etat.maisons).toEqual(e.maisons);
  });
  it('peint dans le vide : refusé', () => {
    const e = maison();
    expect(raison(M.rendreNiveau(e, 1, ok(M.peindreSol(M.vueDuNiveau(e, 1), cases(13, 13, 14, 14), 'bois', { portails: false })).etat))).toBe('Un balcon tient à la maison : commence contre un de ses murs.');
  });
  /** Le milieu, dans le repère de la maison, de chaque case de balcon gardée. */
  const gardees = (e: EtatJeu): number => balconsDe(e.maisons[0]!, 1).reduce((s, b) => s + b.cases.length, 0);
  it('un trait qui déborde des trois côtés et sur le mur : ce qui est sur les poteaux reste, le reste tombe', () => {
    const e0 = avecPlancher();
    // Dalles de pierre, par-dessus le plancher de bois : d'un mètre trop à gauche, à droite, en bas, et un peu sur la maison.
    const v = ok(M.peindreSol(M.vueDuNiveau(e0, 1), cases(2, 7.5, 12, 12), 'pierre', { portails: false })).etat;
    const e = rendre(e0, 1, { ...v, maisons: M.vueDuNiveau(e0, 1).maisons });
    expect(gardees(e)).toBe(8 * 3 * 4);
    expect([...balconsDe(e.maisons[0]!, 1)[0]!.sols.keys()]).toEqual(['pierre']);
    expect(M.tientDessus(e.maisons[0]!, 1)).toBe(true);
    // Un balcon déjà là n'excuse pas un trait tout entier dans le vide.
    expect(raison(M.rendreNiveau(e, 1, ok(M.peindreSol(vueOutils(e, 1), cases(13, 13, 14, 14), 'bois', { portails: false })).etat))).toBe('Un balcon tient à la maison : commence contre un de ses murs.');
  });
  it('un balcon de travers : pareil', () => {
    const droit = avecPlancher();
    const e0: EtatJeu = { ...droit, maisons: droit.maisons.map((m) => ({ ...m, x: 12, y: 8, angle: 0.5 })) };
    const e = rendre(e0, 1, ok(M.peindreSol(M.vueDuNiveau(e0, 1), cases(1, 1, 30, 24), 'pierre', { portails: false })).etat);
    expect(gardees(e)).toBeGreaterThan(8 * 3 * 4 * 0.85);
    expect(M.tientDessus(e.maisons[0]!, 1)).toBe(true);
  });
  it('un meuble et un banc s’y posent, se relisent, et suivent la maison', () => {
    const e0 = avecPlancher();
    const e1 = rendre(e0, 1, ok(M.poserMeuble(M.vueDuNiveau(e0, 1), { type: 'tabouret', point: p(8, 9) })).etat);
    const v = M.vueDuNiveau(e1, 1);
    const e = rendre(e1, 1, { ...v, exterieurs: [banc] });
    expect(e.exterieurs).toEqual([]);
    expect(e.meubles[0]).toMatchObject({ auNiveau: 1, maisonId: e.maisons[0]!.id });
    const [vu] = M.vueDuNiveau(e, 1).exterieurs;
    expect([vu!.x, vu!.y, vu!.angle].map((x) => Math.round(x * 1e6) / 1e6)).toEqual([6, 9, 0.5]);
    const r = relire(e);
    expect(r.reparations).toEqual([]);
    expect(r.etat.maisons).toEqual(e.maisons);
    expect(r.etat.meubles).toEqual(e.meubles);
    const d = ok(M.deplacerMaison(e, e.maisons[0]!.id, { x: e.maisons[0]!.x + 2, y: e.maisons[0]!.y + 1 })).etat;
    const la = M.vueDuNiveau(d, 1);
    const [dx, dy] = [la.exterieurs[0]!.x - vu!.x, la.exterieurs[0]!.y - vu!.y];
    const [a, b] = [M.poseMonde(d, d.meubles[0]!), M.poseMonde(e, e.meubles[0]!)];
    expect(Math.hypot(dx, dy)).toBeGreaterThan(0.5);
    expect([a.x - b.x, a.y - b.y].map((x) => Math.round(x * 1e6))).toEqual([dx, dy].map((x) => Math.round(x * 1e6)));
  });
  it('un banc dans le vide est refusé ; ôter les poteaux sous un balcon aussi', () => {
    const e = avecPlancher();
    expect(raison(M.rendreNiveau(e, 1, { ...M.vueDuNiveau(e, 1), exterieurs: [{ ...banc, y: 14 }] }))).toBe('Cet objet serait dans le vide : pose-le sur le plancher du balcon.');
    const m = e.maisons[0]!;
    expect(raison(M.supprimerMur(e, m.id, murEn(m, [3, 11], [11, 11])))).toBe(DESSUS);
  });
});
