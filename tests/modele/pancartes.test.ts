import { describe, expect, it } from 'vitest';
import type { EtatJeu, ExterieurPose } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import { normaliserAngle } from '../../src/modele/geometrie';
import { estEnMurs, segmentsMur } from '../../src/modele/plan';
import { creerAlea } from '../../src/rendu/alea';
import { geler, ok, p, refus } from './outils';

type Pt = [number, number];
const vide = (): EtatJeu => geler({ ...M.etatInitial(), terrain: { largeur: 60, hauteur: 60, graine: 1 } });
const tracer = (e: EtatJeu, pts: Pt[], o: M.OptionsMur = {}): EtatJeu => pts.slice(1).reduce((r, [x, y], i) => ok(M.poserMur(r, p(...pts[i]!), p(x, y), o)).etat, e);
const carre = (x0: number, y0: number, x1: number, y1: number): Pt[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]];
const murEn = (e: EtatJeu, x: number, y: number): [string, string] => {
  const tous = M.batis(e).flatMap((m) => segmentsMur(m).map((s) => ({ m: m.id, id: s.murId!, c: M.versMonde(m, p((s.a.x + s.b.x) / 2, (s.a.y + s.b.y) / 2)) })));
  const { m, id } = tous.sort((a, b) => Math.hypot(a.c.x - x, a.c.y - y) - Math.hypot(b.c.x - x, b.c.y - y))[0]!;
  return [m, id];
};
const planter = (e: EtatJeu, x: number, y: number, texte = 'Chez Aline'): EtatJeu => ok(M.poserExterieur(e, { type: 'pancarte_piquet', point: p(x, y), texte })).etat;
const enseigne = (e: EtatJeu, x: number, y: number): EtatJeu => {
  const a = M.aimanterExterieur(e, { type: 'enseigne' }, p(x, y), 0, { aimant: true, distance: 1 });
  return ok(M.poserExterieur(e, { type: 'enseigne', point: a.point, angle: a.angle })).etat;
};
/** Maison (20..28, 20..26), une pancarte devant (24, 26.7), une enseigne au même mur, et une pancarte loin. */
const village = (): EtatJeu => geler(planter(enseigne(planter(tracer(vide(), carre(20, 20, 28, 26)), 24, 26.7), 26, 26.2), 40, 40, 'Loin'));
const relire = (e: EtatJeu): void => expect(M.deserialiser(M.serialiser(e))).toEqual({ ok: true, etat: e, reparations: [] });
/** Place dans le repère de la maison. */
const chez = (e: EtatJeu, i: number, id = e.maisons[0]!.id) => { const m = M.batiDe(e, id)!; const x = e.exterieurs[i]!; const q = M.versLocal(m, x); return [q.x, q.y, Math.cos(x.angle - m.angle), Math.sin(x.angle - m.angle)]; };
const proches = (a: number[], b: number[]) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i]!, 6));

it('attachée à moins de 60 cm d’un mur du dehors, détachée plus loin', () => {
  const e = village();
  const id = e.maisons[0]!.id;
  expect(e.exterieurs.map((x) => M.maisonDePancarte(e, x.id))).toEqual([id, id, null]);
  expect(M.pancartesDe(e, id).map((x) => x.type)).toEqual(['pancarte_piquet', 'enseigne']);
  const loin = ok(M.deplacerExterieur(e, e.exterieurs[0]!.id, p(24, 29))).etat;
  expect(M.maisonDePancarte(loin, e.exterieurs[0]!.id)).toBeNull();
  // Un arbre ou un banc contre le mur ne suivent pas.
  const b = ok(M.poserExterieur(e, { type: 'puits', point: p(30, 23) })).etat;
  expect(M.maisonDePancarte(b, b.exterieurs[3]!.id)).toBeNull();
});

it.each([['maison simple', false], ['avec un muret ailleurs', true]])('déplacée ou tournée, elle suit (%s)', (_, mele) => {
  const e = mele ? geler(tracer(village(), [[50, 50], [55, 50]], { genre: 'muret' })) : village();
  const id = e.maisons[0]!.id;
  for (const r of [M.deplacerMaison(e, id, p(3, 5)), M.deplacerMaison(e, id, p(0, 0.3)), M.tournerMaison(e, id, 0.8), M.tournerMaison(e, id, Math.PI)]) {
    const s = ok(r).etat;
    expect(r).not.toHaveProperty('mouvement');
    for (const i of [0, 1]) proches(chez(s, i), chez(e, i));
    expect(s.exterieurs[2]).toBe(e.exterieurs[2]);
    expect(s.exterieurs[0]!.texte).toBe('Chez Aline');
    relire(s);
    // Un seul pas, qui remet tout.
    const h = M.pousser(M.creerHistorique(e), s);
    expect([h.passe.length, M.annuler(h).present.exterieurs]).toEqual([1, e.exterieurs]);
  }
  expect(ok(M.deplacerMaison(e, id, p(0, 0))).etat).toBe(e);
});

it('sa place est prise : elle se met à côté, la maison passe', () => {
  const e = ok(M.poserExterieur(village(), { type: 'chene', point: p(34, 26.7) })).etat;
  const s = ok(M.deplacerMaison(e, e.maisons[0]!.id, p(10, 0))).etat;
  const x = s.exterieurs[0]!;
  expect(s.maisons[0]!.x - e.maisons[0]!.x).toBeCloseTo(10);
  expect([Math.hypot(x.x - 34, x.y - 26.7) < 1.5, Math.hypot(x.x - 34, x.y - 26.7) > 0.1]).toEqual([true, true]);
  relire(s);
});

it.each([['maison simple', false], ['avec un muret ailleurs', true]])('copiée, avec le même texte (%s)', (_, mele) => {
  const e = mele ? geler(tracer(village(), [[50, 50], [55, 50]], { genre: 'muret' })) : village();
  const r = ok(M.dupliquerMaison(e, e.maisons[0]!.id));
  expect(r).not.toHaveProperty('mouvement');
  const s = r.etat;
  expect(s.exterieurs.map((x) => x.texte ?? '')).toEqual(['Chez Aline', '', 'Loin', 'Chez Aline', '']);
  expect(s.exterieurs.slice(0, 3)).toEqual(e.exterieurs);
  proches(chez(s, 3, s.maisons[1]!.id), chez(e, 0));
  expect(new Set(M.tousLesIds(s)).size).toBe(M.tousLesIds(s).length);
  relire(s);
});

it('maison supprimée : tout reste là, détaché', () => {
  const e = village();
  const r = ok(M.supprimerMaison(e, e.maisons[0]!.id));
  expect(r.etat.exterieurs).toBe(e.exterieurs);
  expect(e.exterieurs.map((x) => M.maisonDePancarte(r.etat, x.id))).toEqual([null, null, null]);
  relire(r.etat);
});

it('un mur tiré emmène ses pancartes, pas celles des autres murs', () => {
  const e = geler(planter(village(), 28.7, 23, 'Côté'));
  const [m, mur] = murEn(e, 24, 26);
  const s = Math.sign(M.normaleMur(e, m, mur)!.y);
  for (const d of [2, -2]) {
    const r = ok(M.deplacerPan(e, m, mur, d * s)).etat;
    expect(r.exterieurs.map((x) => [x.x, x.y])).toEqual([[expect.closeTo(24), expect.closeTo(26.7 + d)], [expect.closeTo(e.exterieurs[1]!.x), expect.closeTo(e.exterieurs[1]!.y + d)], [40, 40], [28.7, 23]]);
    expect(r.exterieurs[3]).toBe(e.exterieurs[3]);
    relire(r);
  }
  const maison = e.maisons[0]!;
  if (!estEnMurs(maison)) throw new Error('en murs');
  const coin = maison.coins.find((c) => { const w = M.versMonde(maison, c); return Math.hypot(w.x - 28, w.y - 26) < 0.1; })!;
  const t = ok(M.deplacerCoin(e, m, coin.id, p(29, 30))).etat;
  expect(M.maisonDePancarte(t, e.exterieurs[0]!.id)).toBe(m);
  relire(t);
});

it('maison rouverte : elle reste, et suit encore', () => {
  const e = village();
  const o = ok(M.supprimerMur(e, ...murEn(e, 24, 20))).etat;
  expect(o.exterieurs).toEqual(e.exterieurs);
  const s = ok(M.deplacerMaison(o, o.enceintes![0]!.id, p(4, 4))).etat;
  expect(s.exterieurs[0]).toMatchObject({ x: expect.closeTo(28), y: expect.closeTo(30.7) });
  relire(s);
});

it('une maison à un autre, ou qui n’existe pas : rien ne bouge', () => {
  const e = village();
  refus(M.deplacerMaison(e, 'maison-999', p(1, 1)));
  refus(M.supprimerMaison(e, 'maison-999'));
  expect(M.maisonDePancarte(e, 'objet-999')).toBeNull();
});

describe('au hasard', () => {
  it.each([1, 2, 3, 96])('aucune pancarte ni aucun texte ne se perd (graine %i)', { timeout: 120000 }, (graine) => {
    const a = creerAlea(graine);
    let e = village();
    for (let k = 0; k < 120; k++) {
      const m = M.batis(e).length ? a.choix(M.batis(e)) : null;
      if (m && !estEnMurs(m)) throw new Error('en murs');
      const pt = () => p(a.entre(3, 57), a.entre(3, 57));
      const gestes: Record<string, () => M.ResultatDetaille> = {
        maison: () => { const q = pt(); let s = e; const c = carre(q.x, q.y, q.x + a.entier(3, 7), q.y + a.entier(3, 7)); for (let i = 0; i < 4; i++) { const t = M.poserMur(s, p(...c[i]!), p(...c[i + 1]!)); if (!t.ok) return t; s = t.etat; } return { ok: true, etat: s }; },
        pancarte: () => (e.exterieurs.length < 12 ? M.poserExterieur(e, { type: a.choix(['pancarte_piquet', 'pancarte_poteaux', 'ardoise_chevalet']), point: m ? (() => { const s = a.choix(segmentsMur(m)); return M.versMonde(m, p((s.a.x + s.b.x) / 2 + s.normale.x * 0.8, (s.a.y + s.b.y) / 2 + s.normale.y * 0.8)); })() : pt(), texte: `n${k}` }) : { ok: true, etat: e }),
        ...(m && {
          bouger: () => M.deplacerMaison(e, m.id, p(a.entre(-6, 6), a.entre(-6, 6))), tourner: () => M.tournerMaison(e, m.id, a.entre(-2, 2)),
          copier: () => (e.maisons.length < 5 ? M.dupliquerMaison(e, m.id) : { ok: true, etat: e }),
          pan: () => M.deplacerPan(e, m.id, a.choix(m.murs).id, a.entre(-2, 2)),
          coin: () => { const c = a.choix(m.coins); const w = M.versMonde(m, c); return M.deplacerCoin(e, m.id, c.id, p(w.x + a.entre(-2, 2), w.y + a.entre(-2, 2))); },
          oter: () => M.supprimerMur(e, m.id, a.choix(m.murs).id), refaire: () => M.poserMur(e, M.versMonde(m, a.choix(m.coins)), M.versMonde(m, a.choix(m.coins))),
        }),
      };
      const nom = a.choix(Object.keys(gestes));
      const contexte = `graine ${graine}, pas ${k}, ${nom}`;
      const r = gestes[nom]!();
      if (!r.ok) { expect(r.raison, contexte).toMatch(/\.$/); continue; }
      if (r.etat === e) continue;
      geler(r.etat);
      expect(r, contexte).not.toHaveProperty('mouvement');
      const cle = (x: ExterieurPose) => `${x.id} ${x.texte ?? ''}`;
      expect(r.etat.exterieurs.slice(0, e.exterieurs.length).map(cle), contexte).toEqual(e.exterieurs.map(cle));
      if (m && nom === 'bouger' && r.etat.maisons.length === e.maisons.length && M.batiDe(r.etat, m.id)) {
        const n = M.batiDe(r.etat, m.id)!;
        for (const x of M.pancartesDe(e, m.id)) {
          const y = r.etat.exterieurs.find((z) => z.id === x.id)!;
          if (Math.abs(normaliserAngle(n.angle - m.angle)) < 1e-9) expect(Math.hypot(y.x - x.x - (n.x - m.x), y.y - x.y - (n.y - m.y)), contexte).toBeLessThan(4.2);
        }
      }
      expect(M.deserialiser(M.serialiser(r.etat)), contexte).toEqual({ ok: true, etat: r.etat, reparations: [] });
      e = r.etat;
    }
  });
});
