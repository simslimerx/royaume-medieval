import { describe, expect, it } from 'vitest';
import { devisMaison } from '../../src/economie/couts';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import { type PlanMaison, SANS_SOL, estEnMurs, segmentsMur } from '../../src/modele/plan';
import { caseDe, centreCase, lieuEn, lireCarreaux, surfaceSol } from '../../src/modele/sols-dedans';
import { creerAlea } from '../../src/rendu/alea';
import { geler, ok, p, refus, tracerPiece } from './outils';

const vide = (): EtatJeu => geler(M.etatInitial());
type Pt = [number, number];
const tracer = (e: EtatJeu, pts: Pt[], o: M.OptionsMur = {}): EtatJeu => geler(pts.slice(1).reduce((r, [x, y], i) => ok(M.poserMur(r, p(...pts[i]!), p(x, y), o)).etat, e));
const carre = (x0: number, y0: number, x1: number, y1: number): Pt[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]];
const maison = (): EtatJeu => tracer(vide(), carre(2, 2, 10, 8), { sol: 'bois' });
const trait = (e: EtatJeu, sol: string | null, largeur: number, ...pts: Pt[]): EtatJeu => {
  const c = M.casesPinceauSol(e, pts.map((q) => p(...q)), largeur);
  return geler(ok(sol === null ? M.gommerSol(e, c) : M.peindreSol(e, c, sol)).etat);
};
const rect = (x0: number, y0: number, x1: number, y1: number): M.Case[] => { const r: M.Case[] = []; for (let y = y0 * 2; y < y1 * 2; y++) for (let x = x0 * 2; x < x1 * 2; x++) r.push({ x, y }); return r; };
const peindre = (e: EtatJeu, sol: string, ...z: [number, number, number, number]): EtatJeu => geler(ok(M.peindreSol(e, rect(...z), sol)).etat);
const sols = (e: EtatJeu, ...pts: Pt[]) => pts.map((q) => M.solPeintEn(e, p(...q)));
const murEn = (e: EtatJeu, x: number, y: number): [string, string] => {
  const tous = M.batis(e).flatMap((m) => segmentsMur(m).map((s) => ({ m: m.id, id: s.murId!, c: M.versMonde(m, p((s.a.x + s.b.x) / 2, (s.a.y + s.b.y) / 2)) })));
  const { m, id } = tous.sort((a, b) => Math.hypot(a.c.x - x, a.c.y - y) - Math.hypot(b.c.x - x, b.c.y - y))[0]!;
  return [m, id];
};
const surface = (m: PlanMaison): number => m.pieces.filter((q) => q.sol !== SANS_SOL).reduce((s, q) => s + Math.abs(q.contour.reduce((t, a, i) => { const b = q.contour[(i + 1) % q.contour.length]!; return t + (a.x * b.y - b.x * a.y) / 2; }, 0)), 0);

function verifier(e: EtatJeu, contexte = ''): void {
  for (const m of M.batis(e)) {
    if (m.dalles) expect(m.dalles.length, contexte).toBeGreaterThan(0);
    const vues = new Set<number>();
    for (const d of m.dalles ?? []) {
      // Un masque serré, une case un seul sol, toujours dans une pièce.
      expect(d.cases.lignes, contexte).toHaveLength(d.cases.hauteur);
      for (const k of lireCarreaux([d]).keys()) {
        expect(vues.has(k), contexte).toBe(false);
        vues.add(k);
        const c = caseDe(k);
        expect(lieuEn(m, centreCase(c.x, c.y)), contexte).toBeDefined();
      }
    }
    if (!m.pieces.length) continue;
    const vus = M.solsDedans(m).filter((s) => !s.ouverte);
    const total = vus.flatMap((s) => Object.values(s.surfaces)).reduce((s, v) => s + v, 0);
    expect(total, `surface ${contexte}`).toBeCloseTo(surface(m), 4);
    expect(devisMaison(m).postes.filter((x) => x.poste === 'sol').reduce((s, x) => s + x.quantite, 0), contexte).toBeCloseTo(total, 4);
  }
  expect(M.deserialiser(M.serialiser(e)), contexte).toEqual({ ok: true, etat: e, reparations: [] });
}

describe('peindre dans une pièce', () => {
  it('la moitié en dalles, par-dessus le sol de base ; la gomme le rend', () => {
    const e = peindre(maison(), 'pierre', 2, 2, 6, 8);
    expect(sols(e, [3, 3], [7, 3])).toEqual(['pierre', null]);
    expect(e.dallages).toBeUndefined();
    const m = e.maisons[0]!;
    expect(M.solsDedans(m)).toMatchObject([{ fond: 'bois', surfaces: { pierre: 24, bois: 24 }, peints: [{ sol: 'pierre' }] }]);
    expect(devisMaison(m).postes.filter((x) => x.poste === 'sol').map((x) => [x.materiau, x.quantite]).sort()).toEqual([['bois', 24], ['pierre', 24]]);
    verifier(e);
    const g = trait(e, null, 1, [3, 3], [4, 3]);
    expect(sols(g, [3, 3], [3, 6])).toEqual([null, 'pierre']);
    verifier(g);
    // Peindre avec le sol de la pièce, c'est gommer : plus rien n'est gardé.
    expect(peindre(e, 'bois', 0, 0, 12, 12).maisons[0]!.dalles).toBeUndefined();
    expect(M.solsDedans(m)).toBe(M.solsDedans({ ...m, x: m.x + 1 } as PlanMaison));
  });
  it('gravier et pavés aussi', () => {
    expect(sols(peindre(peindre(maison(), 'gravier', 3, 3, 5, 5), 'paves', 6, 3, 8, 5), [4, 4], [7, 4])).toEqual(['gravier', 'paves']);
  });
  it('un gros pinceau ne traverse pas le mur ; un trait qui passe dehors peint les deux côtés', () => {
    const e = tracer(maison(), [[6, 2], [6, 8]]);
    const a = trait(e, 'pierre', 4, [5, 5], [5, 5]);
    expect(sols(a, [5, 5], [5.9, 5], [6.4, 5])).toEqual(['pierre', 'pierre', null]);
    const b = trait(e, 'pierre', 2, [9.5, 5], [9.6, 5]);
    expect([...sols(b, [9.9, 5], [10.3, 5]), b.dallages]).toEqual(['pierre', null, undefined]);
    const c = trait(e, 'pierre', 1, [8, 5], [12, 5]);
    expect(sols(c, [8, 5], [9.9, 5], [10.1, 5], [12, 5])).toEqual(['pierre', 'pierre', 'pierre', 'pierre']);
    // Du dehors, contre le mur : rien dedans.
    expect(sols(trait(e, 'pierre', 2, [10.4, 5], [10.4, 6]), [9.8, 5], [10.5, 5])).toEqual([null, 'pierre']);
    verifier(c);
  });
  it('jusque sous les murs, même de biais', () => {
    const e = tracer(vide(), [[3, 2], [11, 4], [9, 11], [2, 9], [3, 2]]);
    const s = peindre(e, 'pierre', 0, 0, 14, 14);
    expect(M.solsDedans(s.maisons[0]!)[0]!.surfaces).toEqual({ pierre: expect.closeTo(surface(s.maisons[0]!), 4) });
    verifier(s);
  });
  it('le devis dit ce qui change ; remplir change toute la pièce, vide efface', () => {
    const e = peindre(maison(), 'pierre', 2, 2, 6, 8);
    expect(M.devisSol(e, rect(5, 2, 7, 4), 'pierre')).toMatchObject({ surface: 2, refusees: [] });
    expect(M.devisSol(e, rect(5, 2, 7, 4), null).surface).toBe(2);
    expect(M.devisSol(e, rect(8, 2, 9, 4), null).raison).toBe(M.RAISONS_SOL.vide);
    const r = ok(M.remplirSol(e, p(8, 5), 'brique')).etat;
    expect([r.maisons[0]!.pieces[0]!.sol, r.maisons[0]!.dalles]).toEqual(['brique', undefined]);
    verifier(r);
    const v = ok(M.remplirSol(e, p(8, 5), null)).etat;
    expect([v.maisons[0]!.pieces[0]!.sol, v.maisons[0]!.dalles]).toEqual(['bois', undefined]);
    expect(ok(M.remplirSol(v, p(8, 5), null)).etat).toBe(v);
  });
  it('changer le sol d’une pièce la remet à neuf, elle seule, en un pas', () => {
    const e = peindre(tracer(maison(), [[6, 2], [6, 8]]), 'pierre', 4, 4, 8, 6);
    const piece = M.pieceSous(e, p(3, 3))!.piece.id;
    for (const sol of ['brique', 'bois']) {
      let h = M.pousser(M.creerHistorique(e), ok(M.changerSol(e, e.maisons[0]!.id, piece, sol)).etat);
      expect([M.pieceSous(h.present, p(3, 3))!.piece.sol, ...sols(h.present, [5, 5], [7, 5])]).toEqual([sol, null, 'pierre']);
      verifier(h.present);
      expect(h.passe).toHaveLength(1);
      h = M.annuler(h);
      expect([h.present.maisons, h.passe.length]).toEqual([e.maisons, 0]);
      expect(sols(M.refaire(h).present, [5, 5], [7, 5])).toEqual([null, 'pierre']);
    }
  });
  it('pas chez les autres', () => {
    const e = maison();
    const autre = { ...e, maisons: e.maisons.map((m) => ({ ...m, proprietaire: 'voisin' })) };
    expect(refus(M.peindreSol(autre, M.casesPinceauSol(autre, [p(5, 5)], 1), 'pierre')).raison).toBe(M.RAISONS_SOL.autrui);
    expect(refus(M.peindreSol(autre, rect(4, 4, 6, 6), 'pierre')).raison).toBe(M.RAISONS_SOL.autrui);
    expect(refus(M.remplirSol(autre, p(5, 5), 'pierre')).raison).toBe(M.RAISONS_SOL.autrui);
  });
  it('une vieille maison faite de pièces se peint aussi', () => {
    const e = geler(ok(tracerPiece(M.etatInitial(), p(2, 2), p(8, 6))).etat);
    const r = peindre(e, 'pierre', 3, 3, 5, 5);
    expect([...sols(r, [4, 4]), r.maisons[0]!.id]).toEqual(['pierre', e.maisons[0]!.id]);
    verifier(r);
  });
  it('un trait est un pas, qui s’annule', () => {
    const e = maison();
    let h = M.pousser(M.creerHistorique(e), peindre(e, 'pierre', 3, 3, 5, 5));
    expect(h.passe).toHaveLength(1);
    h = M.annuler(h);
    expect(sols(h.present, [4, 4])).toEqual([null]);
    expect(sols(M.refaire(h).present, [4, 4])).toEqual(['pierre']);
  });
});

describe('la vie de la maison', () => {
  const tapis = () => peindre(maison(), 'pierre', 4, 4, 8, 6);
  it('une cloison ajoutée puis retirée ne le dérange pas', () => {
    const e = tracer(tapis(), [[6, 2], [6, 8]]);
    expect([e.maisons[0]!.dalles, M.solsDedans(e.maisons[0]!).map((s) => s.surfaces['pierre'])]).toEqual([tapis().maisons[0]!.dalles, [4, 4]]);
    verifier(e);
    const r = ok(M.supprimerMur(e, ...murEn(e, 6, 5))).etat;
    expect(r.maisons[0]!.dalles).toEqual(tapis().maisons[0]!.dalles);
  });
  it('un mur tiré vers l’intérieur : ce qui sort devient un sol du dehors', () => {
    const e = tapis();
    const [m, mur] = murEn(e, 10, 5);
    const s = Math.sign(M.normaleMur(e, m, mur)!.x);
    const r = ok(M.deplacerPan(e, m, mur, -4 * s)).etat;
    expect([...sols(r, [5, 5], [7, 5]), r.dallages!.length, surfaceSol(r.maisons[0]!, 'pierre')]).toEqual(['pierre', 'pierre', 1, 4]);
    verifier(r);
  });
  it('déplacée, tournée, copiée, gardée en plan : il la suit', () => {
    const e = peindre(tapis(), 'brique', 11, 2, 13, 4);
    const id = e.maisons[0]!.id;
    const d = ok(M.deplacerMaison(e, id, p(1.3, 5.2))).etat;
    expect(sols(d, [6.4, 10], [12, 3])).toEqual(['pierre', 'brique']);
    const t = ok(M.tournerMaison(e, id, 0.4)).etat;
    expect(surfaceSol(t.maisons[0]!, 'pierre')).toBeCloseTo(8);
    const grand = { ...e, terrain: { ...e.terrain, largeur: 60, hauteur: 60 }, dallages: undefined };
    const c = ok(M.dupliquerMaison(geler(JSON.parse(JSON.stringify(grand)) as EtatJeu), id)).etat;
    expect(c.maisons.map((m) => surfaceSol(m, 'pierre'))).toEqual([8, 8]);
    const plans = M.enregistrerPlan([], e, id, 'La mienne');
    if (!plans.ok) throw new Error(plans.raison);
    const relus = M.deserialiserPlans(M.serialiserPlans(plans.plans));
    expect(relus).toEqual({ ok: true, valeur: plans.plans });
    const pose = ok(M.poserPlan({ ...vide(), terrain: { largeur: 40, hauteur: 40, graine: 1 } }, plans.plans[0]!, p(20, 20), 0.3)).etat;
    expect(surfaceSol(pose.maisons[0]!, 'pierre')).toBeCloseTo(8);
    for (const x of [d, t, pose]) verifier(x);
    expect(sols(ok(M.supprimerMaison(e, id)).etat, [6, 5], [12, 3])).toEqual([null, 'brique']);
  });
  it('deux maisons réunies gardent chacune le leur', () => {
    let e = tapis();
    e = tracer(e, carre(12, 2, 16, 8), { sol: 'bois' });
    e = peindre(e, 'brique', 13, 3, 15, 5);
    const r = tracer(e, [[10, 2], [12, 2]]);
    expect([r.maisons.length, ...sols(r, [5, 5], [14, 4])]).toEqual([1, 'pierre', 'brique']);
    verifier(r);
  });
  it('rouverte puis refermée : il attend avec elle', () => {
    const e = tapis();
    const r = ok(M.supprimerMur(e, ...murEn(e, 6, 2))).etat;
    expect(M.solsDedans(r.enceintes![0]!)).toMatchObject([{ ouverte: true, fond: 'bois', peints: [{ sol: 'pierre' }] }]);
    verifier(r);
    const f = tracer(r, [[2, 2], [10, 2]]);
    expect([...sols(f, [5, 5]), f.dallages]).toEqual(['pierre', undefined]);
  });
  it('halle : par terre comme dehors ; fermée, elle le garde ; un sol neuf le cache', () => {
    let e = tracer(vide(), carre(2, 2, 10, 8), { genre: 'poteaux' });
    e = peindre(e, 'paves', 2, 2, 5, 8);
    expect([e.dallages!.length, e.maisons[0]!.dalles]).toEqual([1, undefined]);
    const [id, piece] = [e.maisons[0]!.id, e.maisons[0]!.pieces[0]!.id];
    const s = ok(M.changerSol(e, id, piece, 'bois')).etat;
    expect([...sols(s, [3, 3], [7, 3]), s.maisons[0]!.pieces[0]!.sol]).toEqual([null, null, 'bois']);
    verifier(s);
    const nu = ok(M.changerSol(peindre(s, 'brique', 6, 3, 8, 5), id, piece, SANS_SOL)).etat;
    expect([...sols(nu, [3, 3], [7, 3]), nu.maisons[0]!.dalles]).toEqual(['paves', null, undefined]);
    verifier(nu);
    for (const [x, y] of [[6, 2], [6, 8], [2, 5], [10, 5]] as const) e = ok(M.changerGenreMur(e, ...murEn(e, x, y), null)).etat;
    expect([...sols(e, [3, 3], [7, 3]), e.dallages, e.maisons[0]!.pieces[0]!.sol]).toEqual(['paves', null, undefined, 'terre_battue']);
    verifier(e);
  });
  it('une sauvegarde abîmée garde la maison', () => {
    const b = JSON.parse(M.serialiser(tapis())) as { maisons: { dalles: Record<string, unknown>[] }[] };
    for (const [abimer, reste] of [[{ x: 40 }, null], [{ cases: 'x' }, null], [{ sol: 'nuage' }, null], [{ largeur: 1e9 }, null], [{ x: 12 }, 'pierre']] as const) {
      const c = structuredClone(b);
      Object.assign(c.maisons[0]!.dalles[0]!, abimer);
      const r = M.deserialiser(JSON.stringify(c));
      if (!r.ok) throw new Error(r.raison);
      expect(r.etat.maisons).toHaveLength(1);
      expect(r.etat.maisons[0]!.dalles?.[0]!.sol ?? null).toBe(reste);
      expect(r.reparations).toEqual(['Un sol peint abîmé a été réparé.']);
      verifier(r.etat);
    }
  });
});

describe('au hasard', () => {
  it.each([1, 2, 3, 4, 5])('150 gestes gardent des sols sains (graine %i)', { timeout: 120000 }, (graine) => {
    const a = creerAlea(graine);
    let e: EtatJeu = geler({ ...M.etatInitial(graine), terrain: { largeur: 30, hauteur: 30, graine } });
    const demi = (): number => Math.round(a.entre(0, 30) * 2) / 2;
    const sol = () => a.choix(['pierre', 'brique', 'bois', 'gravier', 'terre_battue']);
    let dedans = 0;
    for (let k = 0; k < 150; k++) {
      const batis = M.batis(e);
      const m = batis.length ? a.choix(batis) : null;
      if (m && !estEnMurs(m)) throw new Error('en murs');
      const forme = () => { const c = carre(demi(), demi(), 0, 0); const [x, y, l, h] = [c[0]![0], c[0]![1], a.entier(3, 8), a.entier(3, 8)]; let s: EtatJeu = e; const o = carre(x, y, x + l, y + h); for (let i = 0; i < 4; i++) { const t = M.poserMur(s, p(...o[i]!), p(...o[i + 1]!), { ...(a.chance(0.3) && { genre: 'poteaux' as const }) }); if (!t.ok) return t; s = t.etat; } return { ok: true as const, etat: s }; };
      const peinture = (): M.ResultatDetaille => {
        const c = m && a.chance(0.8) ? M.versMonde(m, a.choix(m.coins)) : p(demi(), demi());
        const cases = M.casesPinceauSol(e, [c, p(c.x + a.entre(-6, 6), c.y + a.entre(-6, 6))], a.choix(M.PINCEAUX_SOL));
        const s = sol();
        const [d, r] = [M.devisSol(e, cases, s), M.peindreSol(e, cases, s)];
        if (r.ok) expect(r.etat === e, `graine ${graine}, pas ${k}`).toBe(!d.acceptees.length);
        return r;
      };
      const gestes: Record<string, () => M.ResultatDetaille> = {
        forme, peinture, peinture2: peinture, peinture3: peinture,
        gomme: () => M.gommerSol(e, M.casesPinceauSol(e, [p(demi(), demi()), p(demi(), demi())], 2)),
        remplir: () => M.remplirSol(e, p(demi(), demi()), a.chance(0.7) ? sol() : null),
        ...(m && {
          poser: () => M.poserMur(e, M.versMonde(m, a.choix(m.coins)), a.chance(0.6) ? M.versMonde(m, a.choix(m.coins)) : p(demi(), demi())),
          coin: () => { const c = a.choix(m.coins); const w = M.versMonde(m, c); return M.deplacerCoin(e, m.id, c.id, p(w.x + a.entre(-3, 3), w.y + a.entre(-3, 3))); },
          pan: () => M.deplacerPan(e, m.id, a.choix(m.murs).id, a.entre(-3, 3)),
          oter: () => M.supprimerMur(e, m.id, a.choix(m.murs).id),
          genre: () => M.changerGenreMur(e, m.id, a.choix(m.murs).id, a.choix(['poteaux' as const, null, null])),
          sol: () => (m.pieces.length ? M.changerSol(e, m.id, a.choix(m.pieces).id, a.choix(['pierre', 'bois', SANS_SOL])) : { ok: true, etat: e }),
          bouger: () => M.deplacerMaison(e, m.id, p(a.entre(-6, 6), a.entre(-6, 6))),
          tourner: () => M.tournerMaison(e, m.id, a.entre(-1, 1)),
          copier: () => (batis.length < 5 ? M.dupliquerMaison(e, m.id) : M.supprimerMaison(e, m.id)),
        }),
      };
      const nom = a.choix(Object.keys(gestes));
      const contexte = `graine ${graine}, pas ${k}, ${nom}`;
      const r = gestes[nom]!();
      if (!r.ok) { expect(r.raison, contexte).toMatch(/\.$/); continue; }
      if (r.etat === e) continue;
      // Bouger une maison ne perd rien de ce qui y est peint.
      if (m && ['bouger', 'tourner'].includes(nom) && r.etat.maisons.length === e.maisons.length && !e.enceintes) {
        expect(r.etat.maisons.find((x) => x.id === m.id)?.dalles, contexte).toEqual(m.dalles);
      }
      e = geler(r.etat);
      verifier(e, contexte);
      if (e.maisons.some((x) => x.dalles)) dedans++;
    }
    expect(dedans).toBeGreaterThan(10);
  });
});
