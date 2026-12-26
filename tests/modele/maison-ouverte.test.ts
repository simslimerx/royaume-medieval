import { describe, expect, it } from 'vitest';
import type { EtatJeu, MeublePose } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import { normaliserAngle, projeter } from '../../src/modele/geometrie';
import { type PlanMurs, estEnMurs, segmentsMur } from '../../src/modele/plan';
import { creerAlea } from '../../src/rendu/alea';
import { geler, ok, p, refus } from './outils';

type Pt = [number, number];
const vide = (): EtatJeu => geler({ ...M.etatInitial(), terrain: { largeur: 40, hauteur: 40, graine: 1 } });
const tracer = (e: EtatJeu, pts: Pt[]): EtatJeu => pts.slice(1).reduce((r, [x, y], i) => ok(M.poserMur(r, p(...pts[i]!), p(x, y))).etat, e);
const carre = (x0: number, y0: number, x1: number, y1: number): Pt[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]];
const murEn = (e: EtatJeu, x: number, y: number): [string, string] => {
  const tous = M.batis(e).flatMap((m) => segmentsMur(m).map((s) => ({ m: m.id, id: s.murId!, c: M.versMonde(m, p((s.a.x + s.b.x) / 2, (s.a.y + s.b.y) / 2)) })));
  const { m, id } = tous.sort((a, b) => Math.hypot(a.c.x - x, a.c.y - y) - Math.hypot(b.c.x - x, b.c.y - y))[0]!;
  return [m, id];
};
const poser = (e: EtatJeu, type: string, x: number, y: number, plus: { modele?: number; angle?: number } = {}): EtatJeu => ok(M.poserMeuble(e, { type, point: p(x, y), ...plus })).etat;
const pose = (e: EtatJeu, m: MeublePose) => M.poseMonde(e, m);
const parType = (e: EtatJeu, type: string): MeublePose => e.meubles.find((m) => m.type === type)!;
/** Une maison (4..12, 4..10) avec une table, un âtre et un trophée contre le mur du haut, une étagère à gauche, et une lanterne dehors, sur le mur du haut. */
function meublee(): EtatJeu {
  let e = tracer(vide(), carre(4, 4, 12, 10));
  e = poser(e, 'table_bois', 8, 7);
  e = poser(e, 'atre_pierre', 6, 4.6);
  e = poser(e, 'trophee_chasse', 9, 4.4);
  e = poser(e, 'etagere', 4.5, 8, { angle: -Math.PI / 2 });
  const a = M.aimanterExterieur(e, { type: 'lanterne_murale' }, p(10, 3.8), 0, { aimant: true, distance: 1 });
  return geler(ok(M.poserExterieur(e, { type: 'lanterne_murale', point: a.point, angle: a.angle })).etat);
}
const ouvrir = (e: EtatJeu, x = 8, y = 4): EtatJeu => geler(ok(M.supprimerMur(e, ...murEn(e, x, y))).etat);
const memes = (a: EtatJeu, b: EtatJeu, sauf: string[] = []): void => {
  expect(b.meubles.map((m) => m.id)).toEqual(a.meubles.map((m) => m.id));
  a.meubles.forEach((m, i) => {
    if (sauf.includes(m.type)) return;
    const [u, v] = [pose(a, m), pose(b, b.meubles[i]!)];
    expect(Math.hypot(u.x - v.x, u.y - v.y), m.type).toBeLessThan(1e-6);
    expect(Math.abs(normaliserAngle(u.angle - v.angle)), m.type).toBeLessThan(1e-6);
  });
};
/** Écart entre un objet et le mur le plus proche. */
const auMur = (e: EtatJeu, q: { x: number; y: number }): number => Math.min(...M.batis(e).flatMap((m) => segmentsMur(m).map((s) => projeter(q, M.versMonde(m, s.a), M.versMonde(m, s.b)).d)));
const relire = (e: EtatJeu): void => expect(M.deserialiser(M.serialiser(e))).toEqual({ ok: true, etat: e, reparations: [] });

describe('dans une maison rouverte', () => {
  it('ouvrir ne bouge rien : ni meuble, ni objet accroché', () => {
    const e = meublee();
    const o = ouvrir(e);
    expect([o.maisons.length, o.enceintes!.length]).toEqual([0, 1]);
    memes(e, o);
    expect(o.exterieurs).toEqual(e.exterieurs);
    relire(o);
  });
  it('ce qui était accroché est posé par terre, et le jeu le dit ; le mur revenu, il y est de nouveau', () => {
    const e = meublee();
    expect(M.objetsDecroches(e).size).toBe(0);
    const r = ok(M.supprimerMur(e, ...murEn(e, 8, 4)));
    expect(M.objetsDecroches(r.etat).size).toBe(2);
    expect([r.avis, ...(r.autresAvis ?? [])]).toContain('2 objets n’ont plus de mur : ils sont posés par terre.');
    expect(M.objetsDecroches(ok(M.poserMur(r.etat, p(4, 4), p(12, 4))).etat).size).toBe(0);
    const seul = tracer(vide(), carre(4, 4, 12, 10));
    const t = poser(seul, 'torche', 11.6, 7, { modele: 1 });
    const s = ok(M.supprimerMur(t, ...murEn(t, 12, 7)));
    expect(s.autresAvis).toContain('Une torche n’a plus de mur : elle est posée par terre.');
    // Un autre mur que le sien enlevé : rien ne tombe.
    expect(M.objetsDecroches(ok(M.supprimerMur(e, ...murEn(e, 8, 10))).etat).size).toBe(0);
    // La maison partie, sa lanterne reste, par terre aussi.
    expect(ok(M.supprimerMaison(e, e.maisons[0]!.id))).toMatchObject({ avis: 'Une lanterne n’a plus de mur : elle est posée par terre.', etat: { exterieurs: e.exterieurs } });
  });
  it('un meuble se touche, se déplace, se tourne, change de modèle, se copie et s’enlève', () => {
    const o = ouvrir(meublee());
    const { id } = parType(o, 'table_bois');
    expect(M.quoiSous(o, p(8, 7), { tolerance: 0.3, genres: ['meuble'], toitsOuverts: [] })[0]).toEqual({ genre: 'meuble', meubleId: id });
    let e = ok(M.deplacerMeuble(o, id, p(9.5, 8.2))).etat;
    expect(pose(e, parType(e, 'table_bois'))).toMatchObject(p(9.5, 8.2));
    e = ok(M.tournerMeuble(e, id, 0.7)).etat;
    expect(pose(e, parType(e, 'table_bois')).angle).toBeCloseTo(0.7);
    e = ok(M.changerMeuble(e, id, { modele: 1 })).etat;
    expect(parType(e, 'table_bois').modele).toBe(1);
    e = ok(M.dupliquerMeuble(e, id)).etat;
    expect(e.meubles.filter((m) => m.type === 'table_bois')).toHaveLength(2);
    relire(e);
    expect(ok(M.supprimerMeuble(e, id)).etat.meubles).toHaveLength(4);
    expect(ok(M.poserMeuble(o, { type: 'coffre', point: p(10, 8) })).etat.meubles).toHaveLength(5);
  });
  it('il va là où passait le mur, dehors, à travers les murs qui restent, et dans une autre maison', () => {
    const o = tracer(ouvrir(meublee()), carre(20, 4, 26, 10));
    const { id } = parType(o, 'table_bois');
    for (const [x, y, dedans] of [[8, 4, false], [8, 2, false], [15, 7, false], [23, 7, true]] as const) {
      const e = ok(M.deplacerMeuble(o, id, p(x, y))).etat;
      expect(pose(e, parType(e, 'table_bois')), `${x}`).toMatchObject(p(x, y));
      expect(parType(e, 'table_bois').maisonId, `${x}`).toBe(dedans ? o.maisons[0]!.id : null);
      relire(e);
    }
  });
});

describe('à la refermeture', () => {
  it('même forme : tout est à sa place, et rien n’est « du jardin »', () => {
    const e = meublee();
    const r = ok(M.poserMur(ouvrir(e), p(4, 4), p(12, 4)));
    memes(e, r.etat);
    expect(r.etat.exterieurs).toEqual(e.exterieurs);
    expect(r.etat.meubles.every((m) => m.maisonId === r.etat.maisons[0]!.id)).toBe(true);
    expect([r.avis, ...(r.autresAvis ?? [])].join()).not.toMatch(/jardin|perdu/);
    relire(r.etat);
  });
  it('plus grande : rien ne bouge ; ce qui était accroché est par terre, et se remet à la main', () => {
    const e = meublee();
    let r = ok(M.poserMur(ouvrir(e), p(4, 4), p(4, 2)));
    r = ok(M.poserMur(r.etat, p(4, 2), p(12, 2)));
    r = ok(M.poserMur(r.etat, p(12, 2), p(12, 4)));
    memes(e, r.etat);
    expect(r.etat.exterieurs).toEqual(e.exterieurs);
    const [t, l] = [parType(r.etat, 'trophee_chasse'), r.etat.exterieurs[0]!];
    expect([...M.objetsDecroches(r.etat)].sort()).toEqual([t.id, l.id].sort());
    expect(M.objetsDecroches(r.etat)).toBe(M.objetsDecroches(r.etat));
    const remis = ok(M.deplacerExterieur(ok(M.deplacerMeuble(r.etat, t.id, p(9, 2.4))).etat, l.id, p(10, 1.8))).etat;
    expect(M.objetsDecroches(remis).size).toBe(0);
    expect(r.etat.meubles.every((m) => m.maisonId === r.etat.maisons[0]!.id)).toBe(true);
    relire(r.etat);
  });
  it('plus petite : ce qui tient reste, ce qui est dans le mur se range, le reste est dehors ; le jeu le dit', () => {
    let o = poser(ouvrir(meublee()), 'coffre', 9, 6.1);
    o = tracer(geler(o), [[4, 6], [12, 6]]);
    expect(o.maisons).toHaveLength(1);
    const r = ok(M.poserMur(tracer(ouvrir(poser(meublee(), 'coffre', 9, 6.1)), []), p(4, 6), p(12, 6)));
    const [id] = r.etat.maisons.map((m) => m.id);
    expect(r.etat.meubles).toHaveLength(5);
    expect(['table_bois', 'etagere', 'coffre'].map((t) => parType(r.etat, t).maisonId)).toEqual([id, id, id]);
    expect(['atre_pierre', 'trophee_chasse'].map((t) => parType(r.etat, t).maisonId)).toEqual([null, null]);
    const dits = [r.avis, ...(r.autresAvis ?? [])];
    expect(dits).toContain('Un meuble gênait le mur, il est rangé juste à côté.');
    expect(dits).toContain('2 meubles sont maintenant dehors, à côté de la maison.');
    expect(M.objetsDecroches(r.etat).has(parType(r.etat, 'trophee_chasse').id)).toBe(true);
    relire(r.etat);
  });
  it('un objet accroché suit le mur qu’on tire, sans le dire à chaque pas', () => {
    const e = meublee();
    const [m, mur] = murEn(e, 8, 4);
    const s = Math.sign(M.normaleMur(e, m, mur)!.y);
    const r = ok(M.deplacerPan(e, m, mur, -1.5 * s));
    const t = pose(r.etat, parType(r.etat, 'trophee_chasse'));
    expect([auMur(r.etat, t) < 0.6, auMur(r.etat, r.etat.exterieurs[0]!) < 0.3, r.avis]).toEqual([true, true, undefined]);
    memes(e, r.etat, ['trophee_chasse']);
    expect(M.objetsDecroches(r.etat).size).toBe(0);
    // Une maison rouverte aussi : le mur tiré emmène ce qu'il porte.
    const o = ouvrir(e, 12, 7);
    const [n, haut] = murEn(o, 8, 4);
    const q = ok(M.deplacerPan(o, n, haut, -1.5 * Math.sign(M.normaleMur(o, n, haut)!.y))).etat;
    expect(M.objetsDecroches(q).size).toBe(0);
  });
  it('un objet accroché ne se déplace que vers un autre mur', () => {
    const o = ouvrir(meublee());
    const { id } = parType(o, 'trophee_chasse');
    const r = ok(M.deplacerMeuble(o, id, p(11.6, 7))).etat;
    expect(auMur(r, pose(r, parType(r, 'trophee_chasse')))).toBeLessThan(0.6);
    expect(ok(M.deplacerMeuble(o, id, p(8, 7))).etat).toBe(o);
    expect(refus(M.poserMeuble(o, { type: 'trophee_chasse', point: p(8, 7) })).raison).toMatch(/mur/);
    expect(ok(M.supprimerMeuble(o, id)).etat.meubles).toHaveLength(3);
  });
});

describe('au hasard', () => {
  it.each([1, 2, 3, 4, 10, 25])('ouvrir, déménager et refaire ne perd jamais un meuble (graine %i)', { timeout: 120000 }, (graine) => {
    const a = creerAlea(graine);
    let e: EtatJeu = meublee();
    const vus = { ouvertes: 0, bougesOuvert: 0, refermees: 0 };
    for (let k = 0; k < 140; k++) {
      const batis = M.batis(e);
      const m = batis.length ? (a.choix(batis) as PlanMurs) : null;
      if (m && !estEnMurs(m)) throw new Error('en murs');
      const pt = () => p(Math.round(a.entre(1, 18) * 2) / 2, Math.round(a.entre(1, 16) * 2) / 2);
      const meuble = e.meubles.length ? a.choix(e.meubles).id : '';
      const gestes: Record<string, () => M.ResultatDetaille> = {
        bouger: () => M.deplacerMeuble(e, meuble, pt()), bouger2: () => M.deplacerMeuble(e, meuble, p(a.entre(4, 12), a.entre(3, 10))),
        tourner: () => M.tournerMeuble(e, meuble, a.entre(-3, 3)),
        neuf: () => (e.meubles.length < 14 ? M.poserMeuble(e, { type: a.choix(['coffre', 'trophee_chasse', 'torche', 'lit_bois', 'etagere']), modele: 1, point: pt() }) : { ok: true, etat: e }),
        carre: () => { const [x, y] = [a.entier(2, 9), a.entier(2, 7)]; let s: EtatJeu = e; const c = carre(x, y, x + a.entier(4, 8), y + a.entier(4, 7)); for (let i = 0; i < 4; i++) { const t = M.poserMur(s, p(...c[i]!), p(...c[i + 1]!)); if (t.ok) s = t.etat; } return { ok: true, etat: s }; },
        ...(m && {
          oter: () => M.supprimerMur(e, m.id, a.choix(m.murs).id), oter2: () => M.supprimerMur(e, m.id, a.choix(m.murs).id),
          relier: () => M.poserMur(e, M.versMonde(m, a.choix(m.coins)), M.versMonde(m, a.choix(m.coins))), relier2: () => M.poserMur(e, M.versMonde(m, a.choix(m.coins)), M.versMonde(m, a.choix(m.coins))),
          relier3: () => M.poserMur(e, M.versMonde(m, a.choix(m.coins)), pt()),
          pan: () => M.deplacerPan(e, m.id, a.choix(m.murs).id, a.entre(-2, 2)),
          coin: () => { const c = a.choix(m.coins); const w = M.versMonde(m, c); return M.deplacerCoin(e, m.id, c.id, p(w.x + a.entre(-2, 2), w.y + a.entre(-2, 2))); },
          maison: () => M.deplacerMaison(e, m.id, p(a.entre(-2, 2), a.entre(-2, 2))),
        }),
      };
      const nom = a.choix(Object.keys(gestes));
      const contexte = `graine ${graine}, pas ${k}, ${nom}`;
      const r = gestes[nom]!();
      if (!r.ok) { expect(r.raison, contexte).toMatch(/\.$/); continue; }
      if (r.etat === e) continue;
      const attendait = !!e.enceintes?.some((x) => x.souvenirs?.length);
      geler(r.etat);
      if (nom !== 'neuf') expect(r.etat.meubles.map((x) => x.id), contexte).toEqual(e.meubles.map((x) => x.id));
      expect(r.etat.exterieurs, contexte).toHaveLength(1);
      for (const x of r.etat.meubles) expect(x.maisonId, contexte).toBe(M.pieceSous(r.etat, M.poseMonde(r.etat, x))?.maison.id ?? null);
      relire(r.etat);
      if (attendait) vus.ouvertes++;
      if (attendait && nom.startsWith('bouger')) vus.bougesOuvert++;
      if (attendait && r.etat.maisons.length > e.maisons.length) vus.refermees++;
      e = r.etat;
    }
    expect(vus.ouvertes + vus.bougesOuvert + vus.refermees).toBeGreaterThan(0);
  });
});

it('on n’enlève pas le seul mur qui relie une pièce posée au milieu d’une autre', () => {
  let e = tracer(vide(), carre(2, 2, 14, 12));
  e = tracer(e, [[2, 5], [6, 5], [10, 5], [10, 9], [6, 9], [6, 5]]);
  expect(refus(M.supprimerMur(ok(M.couperMur(e, ...murEn(e, 4, 5), 0.5)).etat, ...murEn(e, 4, 5))).raison).toBe(M.RAISONS_MUR.relie);
});
