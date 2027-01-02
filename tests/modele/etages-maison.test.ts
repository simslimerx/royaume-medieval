import { describe, expect, it } from 'vitest';
import type { EtatJeu, MeublePose } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import { meublesDeMaison, meublesDuBas } from '../../src/modele/index-spatial';
import type { PlanMaison, PlanMurs } from '../../src/modele/plan';
import { accorder } from '../../src/modele/pont';
import { avecPieces, geler, ok, p } from './outils';

/** Trace une pièce à un niveau, par la vue, comme le fera Construire. */
function tracerEnHaut(e: EtatJeu, n: M.Niveau, a: [number, number], b: [number, number], maisonId?: string): EtatJeu {
  let vue = geler(M.vueDuNiveau(e, n, maisonId));
  const coins = [p(...a), p(b[0], a[1]), p(...b), p(a[0], b[1]), p(...a)];
  for (let i = 1; i < 5; i++) vue = ok(M.poserMur(vue, coins[i - 1]!, coins[i]!, { mur: 'bois', sol: 'bois' })).etat;
  return rendre(e, n, vue, maisonId);
}
function rendre(e: EtatJeu, n: M.Niveau, vue: EtatJeu, maisonId?: string): EtatJeu {
  const r = M.rendreNiveau(e, n, vue, maisonId);
  if (!r.ok) throw new Error(r.raison);
  return geler(r.etat);
}
const lit = (e: EtatJeu, n: M.Niveau, x: number, y: number): EtatJeu => rendre(e, n, ok(M.poserMeuble(M.vueDuNiveau(e, n), { type: 'lit_planches', point: p(x, y) })).etat);
/** Où sont, dans le monde, les coins de chaque niveau et les meubles d'en haut : ce qui ne doit jamais bouger tout seul. */
function enMonde(e: EtatJeu): unknown {
  const r = (v: number): number => Math.round(v * 1e6) / 1e6 + 0;
  const point = (m: { x: number; y: number; angle: number }, c: { x: number; y: number }): string => { const q = M.versMonde(m, c); return `${r(q.x)},${r(q.y)}`; };
  return {
    coins: e.maisons.flatMap((m) => (m.etages ?? []).flatMap((x) => x.coins.map((c) => `${x.n}:${point(m, c)}`))).sort(),
    liens: e.maisons.flatMap((m) => [...(m.liaisons ?? []), ...(m.lucarnes ?? [])].map((c) => point(m, c))).sort(),
    meubles: e.meubles.filter((m) => m.auNiveau).map((m) => { const q = M.poseMonde(e, m); return `${m.auNiveau}:${r(q.x)},${r(q.y)}`; }).sort(),
  };
}
function verifier(e: EtatJeu): void {
  const ids = M.tousLesIds(e);
  expect(new Set(ids).size).toBe(ids.length);
  for (const m of e.maisons) for (const x of m.etages ?? []) {
    const plan = M.planDuNiveau(m, x.n) as PlanMurs;
    // Un étage est toujours d'accord avec lui-même, comme une maison.
    expect(accorder(plan, () => { throw new Error('identifiant neuf inutile'); }).pieces).toEqual(plan.pieces);
    expect(M.tientDessus(m, x.n)).toBe(true);
  }
  for (const m of e.meubles) if (m.auNiveau) expect(M.pieceSous(M.vueDuNiveau(e, m.auNiveau), M.poseMonde(e, m))?.maison.id).toBe(m.maisonId);
}
const avecLiens = (e: EtatJeu, i = 0): EtatJeu => geler({
  ...e, compteur: e.compteur! + 2,
  maisons: e.maisons.map((m, k) => (k === i ? { ...m, liaisons: [{ id: `liaison-${e.compteur! + 1}`, forme: 'echelle' as const, x: 1, y: 1, angle: 0, de: -1, vers: 1, richesse: 2 }], lucarnes: [{ id: `lucarne-${e.compteur! + 2}`, x: 2, y: 0.5, angle: 0, modele: 1 }] } : m)),
});
/** Une maison de 8 × 6, un étage plus petit, un sous-sol, un lit en haut, un lit en bas. */
function maison(): EtatJeu {
  let e = geler(avecPieces([3, 3, 11, 9]));
  e = tracerEnHaut(e, 1, [3, 3], [8, 9]);
  e = tracerEnHaut(e, -1, [3, 3], [11, 9]);
  e = lit(e, 1, 5, 5);
  e = ok(M.poserMeuble(e, { type: 'lit_planches', point: p(9.5, 5) })).etat;
  return avecLiens(e);
}

describe('un étage se travaille comme un rez-de-chaussée', () => {
  it('on y trace des murs, on y pose un meuble, et le bas n’a pas bougé', () => {
    const avant = geler(avecPieces([3, 3, 11, 9]));
    const e = maison();
    verifier(e);
    const [m] = e.maisons;
    expect(M.niveauxDe(m!)).toEqual([-1, 0, 1]);
    expect(m!.pieces).toEqual(avant.maisons[0]!.pieces);
    expect(m!.murs).toEqual(avant.maisons[0]!.murs);
    expect(e.meubles.map(M.niveauDuMeuble)).toEqual([1, 0]);
    expect(M.pieceDuMeuble(e, e.meubles[0]!.id)!.pieceId).toBe(M.etageDe(m!, 1)!.pieces[0]!.id);
    // Une porte et un mur de plus, en haut seulement.
    const vue = M.vueDuNiveau(e, 1);
    const r = ok(M.poserMur(vue, p(6.5, 3), p(6.5, 9), { mur: 'bois' }));
    const e2 = rendre(e, 1, r.etat);
    verifier(e2);
    expect(M.etageDe(e2.maisons[0]!, 1)!.pieces).toHaveLength(2);
    expect(e2.maisons[0]!.pieces).toHaveLength(1);
    expect(enMonde(e2)).toMatchObject({ meubles: (enMonde(e) as { meubles: string[] }).meubles });
  });
  it('un étage ne dépasse pas le bas ; un sous-sol, si', () => {
    const e = geler(avecPieces([3, 3, 8, 8]));
    let vue = M.vueDuNiveau(e, 1);
    for (const [a, b] of [[p(3, 3), p(10, 3)], [p(10, 3), p(10, 8)], [p(10, 8), p(3, 8)], [p(3, 8), p(3, 3)]] as const) vue = ok(M.poserMur(vue, a, b)).etat;
    const r = M.rendreNiveau(e, 1, vue);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.raison).toBe('Un étage ne dépasse pas la maison du dessous.');
    verifier(tracerEnHaut(e, -1, [3, 3], [14, 12]));
  });
  it('ôter tous ses murs ôte l’étage', () => {
    const e = maison();
    const vue = M.vueDuNiveau({ ...e, meubles: e.meubles.filter((m) => !m.auNiveau) }, 1);
    const r = rendre({ ...e, meubles: e.meubles.filter((m) => !m.auNiveau) }, 1, { ...vue, maisons: [] });
    expect(M.niveauxDe(r.maisons[0]!)).toEqual([-1, 0]);
  });
});

describe('le bas ne voit pas ce qui est en haut', () => {
  it('un lit en haut ne gêne ni un meuble ni un mur du bas', () => {
    const e = maison();
    const id = e.maisons[0]!.id;
    expect(meublesDeMaison(e, id)).toHaveLength(2);
    expect(meublesDuBas(e, id).map((m) => m.auNiveau)).toEqual([undefined]);
    expect(ok(M.poserMeuble(e, { type: 'lit_planches', point: p(5, 5) })).etat.meubles).toHaveLength(3);
    const r = ok(M.poserMur(e, p(5, 3), p(5, 9)));
    verifier(r.etat);
    expect(enMonde(r.etat)).toEqual(enMonde(e));
    expect(M.quoiSous(e, p(5, 5), { tolerance: 0.1 }).some((c) => c.genre === 'meuble')).toBe(false);
  });
  it('sans étage, la liste des meubles et l’état sont LES MÊMES, pas des copies', () => {
    const e = ok(M.poserMeuble(avecPieces([3, 3, 11, 9]), { type: 'lit_planches', point: p(5, 5) })).etat;
    expect(M.meublesEnBas(e.meubles)).toBe(e.meubles);
    expect(M.vueDuNiveau(e, 0)).toBe(e);
  });
});

describe('l’étage suit sa maison', () => {
  it('déplacée, tournée : rien ne glisse', () => {
    const e = maison();
    const id = e.maisons[0]!.id;
    const r = ok(M.deplacerMaison(e, id, p(4, 2))).etat;
    verifier(r);
    const m = r.maisons[0]!;
    expect(m.etages!.map((x) => x.coins.length)).toEqual(e.maisons[0]!.etages!.map((x) => x.coins.length));
    const t = ok(M.tournerMaison(e, id, Math.PI / 2)).etat;
    verifier(t);
  });
  it('copiée : tout y est, avec des noms neufs', () => {
    const e = { ...maison(), terrain: { largeur: 60, hauteur: 60, graine: 1 } };
    const r = ok(M.dupliquerMaison(e, e.maisons[0]!.id)).etat;
    verifier(r);
    expect(r.maisons).toHaveLength(2);
    expect(r.maisons.map((m) => M.niveauxDe(m))).toEqual([[-1, 0, 1], [-1, 0, 1]]);
    expect(r.maisons.map((m) => [m.liaisons!.length, m.lucarnes!.length])).toEqual([[1, 1], [1, 1]]);
    expect(r.meubles.filter((m) => m.auNiveau === 1)).toHaveLength(2);
  });
  it('réunie à sa voisine, puis coupée : chaque étage reste à sa place', () => {
    let e = geler({ ...avecPieces([3, 3, 8, 8], [10, 4, 16, 9]), terrain: { largeur: 40, hauteur: 40, graine: 1 } });
    e = tracerEnHaut(e, 1, [3, 3], [7, 8]);
    e = tracerEnHaut(e, 1, [11, 4], [16, 9]);
    e = lit(lit(e, 1, 5, 5), 1, 13, 5);
    e = avecLiens(avecLiens(e, 0), 1);
    const place = enMonde(e);
    // Deux murs en biais relient les deux maisons.
    const r = ok(M.poserMur(e, p(8, 3), p(10, 4))).etat;
    const uni = ok(M.poserMur(r, p(8, 8), p(10, 9))).etat;
    expect(uni.maisons).toHaveLength(1);
    expect(M.etageDe(uni.maisons[0]!, 1)!.pieces).toHaveLength(2);
    expect(enMonde(uni)).toEqual(place);
    // On enlève ces deux murs : elles se séparent, chacune avec son étage.
    let coupe = uni;
    for (const y of [3.5, 8.5]) {
      const m = coupe.maisons[0]!;
      const coins = new Map(m.coins!.map((c) => [c.id, M.versMonde(m, c)]));
      const mur = m.murs!.find((x) => { const [a, b] = [coins.get(x.a)!, coins.get(x.b)!]; return Math.hypot((a.x + b.x) / 2 - 9, (a.y + b.y) / 2 - y) < 0.01; })!;
      coupe = ok(M.supprimerMur(coupe, m.id, mur.id)).etat;
    }
    expect(coupe.maisons.map((m) => M.niveauxDe(m))).toEqual([[0, 1], [0, 1]]);
    verifier(coupe);
    expect(enMonde(coupe)).toEqual(place);
  });
  it('on ne rouvre pas le bas sous un étage', () => {
    const e = maison();
    const m = e.maisons[0]!;
    const r = M.supprimerMur(e, m.id, m.murs![0]!.id);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.raison).toBe('Cette maison a un étage ou un sous-sol : enlève-le d’abord.');
  });
});

describe('la sauvegarde', () => {
  const relire = (e: EtatJeu): Extract<M.Lecture, { ok: true }> => { const r = M.deserialiser(M.serialiser(e)); if (!r.ok) throw new Error(r.raison); return r; };
  it('tout revient à l’identique, sans réparation', () => {
    const e = { ...maison(), meubles: maison().meubles.map((m, i): MeublePose => (i ? m : { ...m, richesse: 2, ouvert: true })) };
    const r = relire(e);
    expect(r.reparations).toEqual([]);
    expect(r.etat.maisons).toEqual(e.maisons);
    expect(r.etat.meubles).toEqual(e.meubles);
    const [un, deux] = [M.serialiser(r.etat), M.serialiser(relire(r.etat).etat)];
    expect(deux).toBe(un);
  });
  it('sans étage, pas un mot de plus dans le fichier', () => {
    const texte = M.serialiser(ok(M.poserMeuble(avecPieces([3, 3, 11, 9]), { type: 'lit_planches', point: p(5, 5) })).etat);
    for (const mot of ['etages', 'liaisons', 'lucarnes', 'auNiveau', 'richesse', 'ouvert"']) expect(texte).not.toContain(mot);
  });
  it('abîmée, elle se répare : le meuble d’un étage perdu redescend, la fenêtre d’un sous-sol s’en va', () => {
    const e = maison();
    const brut = JSON.parse(M.serialiser(e)) as { maisons: { etages: { n: number; murs: unknown[]; ouvertures: unknown[] }[]; liaisons: { de: number }[] }[] };
    brut.maisons[0]!.etages.find((x) => x.n === 1)!.murs = [];
    brut.maisons[0]!.liaisons[0]!.de = 9;
    const r = M.deserialiser(JSON.stringify(brut));
    if (!r.ok) throw new Error(r.raison);
    expect(r.reparations).toEqual(expect.arrayContaining(['Un étage abîmé a été réparé.', 'Un meuble d’un étage abîmé est redescendu.']));
    expect(r.etat.meubles).toHaveLength(2);
    expect(r.etat.meubles.every((m) => !m.auNiveau)).toBe(true);
    expect(M.niveauxDe(r.etat.maisons[0]!)).toEqual([-1, 0]);
    const sombre = JSON.parse(M.serialiser(e)) as typeof brut;
    const cave = sombre.maisons[0]!.etages.find((x) => x.n === -1)!;
    cave.ouvertures = [{ id: 'ouverture-900', type: 'fenetre', pieceId: '', murId: (cave.murs[0] as { id: string }).id, surMur: 0.5, largeur: 0.9 }];
    const s = M.deserialiser(JSON.stringify(sombre));
    if (!s.ok) throw new Error(s.raison);
    expect(M.etageDe(s.etat.maisons[0]!, -1)!.ouvertures).toEqual([]);
  });
  it('un plan personnel garde ses étages', () => {
    const e = maison();
    const r = M.enregistrerPlan([], e, e.maisons[0]!.id, 'Ma maison');
    if (!r.ok) throw new Error(r.raison);
    const lu = M.deserialiserPlans(M.serialiserPlans(r.plans));
    if (!lu.ok) throw new Error(lu.raison);
    expect(lu.valeur).toEqual(r.plans);
    const pose = ok(M.poserPlan({ ...M.etatInitial(), terrain: { largeur: 40, hauteur: 40, graine: 1 } }, lu.valeur[0]!, p(20, 20))).etat;
    verifier(pose);
    expect(M.niveauxDe(pose.maisons[0] as PlanMaison)).toEqual([-1, 0, 1]);
    expect(pose.meubles.filter((m) => m.auNiveau === 1)).toHaveLength(1);
  });
});
