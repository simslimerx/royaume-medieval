import { expect, it, vi } from 'vitest';
import { JOURS_ANNEE } from '../../src/carte/contrat';
import type { IdRessource } from '../../src/donnees/ressources';
import { batirPiece } from '../../src/jeu/banc/ferme';
import { auRang } from '../../src/jeu/banc/village';
import type { EtatJeu } from '../../src/jeu/contrat';
import { lireAtelier } from '../../src/jeu/interface/atelier';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { auJour, avecSim, donner, engager, ferme, nourrir } from './ferme';
import { brancher, ok, phrases, pret } from './joueur';
import { verifierComptes } from './verifier';

/** Les ateliers du chapitre 6 passent par la même porte que les autres : enfermés, on n'y porte rien et le jeu dit pourquoi ; ouverts, tout part. */
brancher();
S.lecturesSeveres(true);
vi.setConfig({ testTimeout: 240_000 });

type P = { x: number; y: number };
const cour = (e: EtatJeu, c: P, r = 4): EtatJeu => ok(M.creerTraceObjet(e, { type: 'muret_pierre', points: ([[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]] as const).map(([x, y]) => ({ x: c.x + x * r, y: c.y + y * r })) })).etat;
const base = (): { e: EtatJeu; f: ReturnType<typeof ferme>; c: P } => {
  const f = ferme({ graine: 1 });
  return { e: auRang(nourrir(f, pret(f.e)), 5, 25), f, c: { x: f.o.x + f.l + 7, y: f.o.y + 9 } };
};
/** Joue, et rend ce qui est arrivé dans l'atelier : ce qu'il tient, et ce qu'il a déjà travaillé. */
function jouer(e: EtatJeu, jours: number, r: IdRessource): { e: EtatJeu; mis: number } {
  for (let i = 0; i < jours * 24; i++) e = S.avancer(e, 1);
  verifierComptes(e);
  return { e, mis: (e.simulation!.fours?.fournees ?? []).reduce((n, x) => n + (x.apporte[r] ?? 0), 0) + (e.simulation!.bilan.utilise[r] ?? 0) };
}
/** `second` : un autre pressoir, à portée, posé avant ou après celui-ci. */
function pressoir(ferme_: boolean, second?: 'avant' | 'apres'): { e: EtatJeu; id: string } {
  const { e: e0, f, c } = base();
  const la = { x: f.o.x + f.l + 14, y: f.o.y + 20 };
  let e = ok(M.creerTraceObjet(e0, { type: 'rang_vigne', points: [{ x: f.o.x + 1, y: f.o.y + 6 }, { x: f.o.x + 18, y: f.o.y + 6 }] })).etat;
  const autre = (x: EtatJeu): EtatJeu => ok(M.poserExterieur(x, { type: 'pressoir', point: { x: la.x, y: la.y - 12 } })).etat;
  if (second === 'avant') e = autre(e);
  e = ok(M.poserExterieur(e, { type: 'pressoir', point: la })).etat;
  const id = e.exterieurs.at(-1)!.id;
  if (second === 'apres') e = autre(e);
  if (ferme_) e = cour(e, la);
  e = pret(ok(M.poserMeuble(e, { type: 'tonneau', point: { x: f.o.x + f.l + 7.8, y: f.o.y + 4.9 }, angle: 0 })).etat);
  const taille = e.traces.filter((t) => t.type === 'rang_vigne').map((t) => ({ a: t.trace[0]!, b: t.trace[1]! }));
  e = donner(auJour(avecSim(e, { treilles: { an: 1, taille, vendange: [] } }), JOURS_ANNEE + 24), 'pain', 60, c);
  return { e: engager(e, 'vigneron', { x: c.x + 1, y: c.y }), id };
}
function verrerie(ferme_: boolean): { e: EtatJeu; id: string } {
  const { e: e0, f, c } = base();
  const la = { x: f.o.x + f.l + 14, y: f.o.y + 20 };
  let e = ok(M.poserExterieur(e0, { type: 'four_verrier', point: la })).etat;
  const id = e.exterieurs.at(-1)!.id;
  if (ferme_) e = cour(e, la);
  e = engager(donner(donner(donner(pret(e), 'sable', 60, c), 'charbon', 60, c), 'bois', 60, c), 'verrier', { x: c.x + 1, y: c.y });
  return { e: ok(S.lancerFournee(e, { objetId: id, recette: 'verre' })).etat, id };
}
function couture(ferme_: boolean): { e: EtatJeu; id: string } {
  const { e: e0, f, c } = base();
  const a = { x: f.o.x + f.l + 11, y: f.o.y + 16 };
  let e = batirPiece(e0, a, { x: a.x + 6, y: a.y + 5 });
  if (!ferme_) e = ok(M.poserOuvertureAuPoint(e, 'porte', { x: a.x + 3, y: a.y + 5 }, 1)).etat;
  e = ok(M.poserMeuble(e, { type: 'table_couture', point: { x: a.x + 2, y: a.y + 1.5 }, angle: 0 })).etat;
  const id = e.meubles.at(-1)!.id;
  e = engager(donner(donner(pret(e), 'tissu', 60, c), 'fil', 60, c), 'tailleur', { x: c.x + 1, y: c.y });
  const recette = (Object.keys(S.RECETTES_FOUR) as S.IdRecetteFour[]).find((r) => S.RECETTES_FOUR[r].atelier === 'table_couture')!;
  return { e: ok(S.lancerFournee(e, { objetId: id, recette })).etat, id };
}
it.each([
  ['le pressoir', pressoir, 'raisin', 'Le pressoir est enfermé : pose un portail dans la clôture.'],
  ['le four de verrier', verrerie, 'sable', 'Le four de verrier est enfermé : pose un portail dans la clôture.'],
  ['la table de couture', couture, 'tissu', 'La table de couture est enfermée : perce une porte.'],
] as const)('%s : enfermé, personne n’y porte rien et l’alerte le dit ; ouvert, on y porte', (_nom, faire, r, phrase) => {
  const clos = faire(true);
  const a = jouer(clos.e, 4, r);
  expect(a.mis).toBe(0);
  expect(phrases(a.e)).toContain(phrase);
  expect(lireAtelier(a.e, clos.id)).not.toBeNull();
  const libre = faire(false);
  const b = jouer(libre.e, 4, r);
  expect(b.mis).toBeGreaterThan(0);
  expect(phrases(b.e).filter((x) => /enfermé/.test(x))).toEqual([]);
});

it('deux pressoirs, dont un enfermé : la cuvée se fait dans l’autre, sans rien retenir pour le premier', () => {
  for (const premier of [true, false]) {
    const { e: e0, id: clos } = pressoir(true, premier ? 'apres' : 'avant');
    const autre = e0.exterieurs.find((x) => x.type === 'pressoir' && x.id !== clos)!.id;
    let e = e0;
    for (let i = 0; i < 6 * 24; i++) {
      e = S.avancer(e, 1);
      expect(e.simulation!.fours?.fournees.some((f) => f.objetId === clos) ?? false).toBe(false);
    }
    verifierComptes(e);
    expect((e.simulation!.fours!.fournees.find((f) => f.objetId === autre)?.apporte.raisin ?? 0) + (e.simulation!.bilan.utilise.raisin ?? 0)).toBeGreaterThan(8);
  }
});
it('le pressoir enfermé d’abord seul, puis un second à portée : le premier ne lui prend pas ses paniers', () => {
  const { e: e0, id: clos } = pressoir(true);
  let e = jouer(e0, 3, 'raisin').e;
  expect(e.simulation!.fours!.fournees.map((f) => f.objetId)).toEqual([clos]);
  const o = e.exterieurs.find((x) => x.id === clos)!;
  e = pret(ok(M.poserExterieur(e, { type: 'pressoir', point: { x: o.x, y: o.y - 12 } })).etat);
  const autre = e.exterieurs.at(-1)!.id;
  e = jouer(e, 4, 'raisin').e;
  expect(e.simulation!.fours!.fournees.find((f) => f.objetId === clos)!.apporte.raisin ?? 0).toBe(0);
  expect((e.simulation!.fours!.fournees.find((f) => f.objetId === autre)?.apporte.raisin ?? 0) + (e.simulation!.bilan.utilise.raisin ?? 0)).toBeGreaterThan(8);
});
it('le raisin attend dans un pressoir que l’on enferme ensuite : ce n’est plus une attente, l’alerte dit quoi ouvrir', () => {
  const { e: e0, id } = pressoir(false);
  let e = jouer(e0, 3, 'raisin').e;
  const f = e.simulation!.fours!.fournees.find((x) => x.objetId === id)!;
  e = avecSim(e, { fours: { ...e.simulation!.fours!, fournees: [{ ...f, etape: 'charger', apporte: { raisin: 5 }, fait: 0 }] } });
  expect(phrases(e).filter((x) => /pressoir/.test(x))).toEqual([]);
  const o = e.exterieurs.find((x) => x.id === id)!;
  e = pret(cour(e, o));
  e = avecSim(e, { personnes: e.simulation!.personnes.map((p) => (Math.hypot(p.x - o.x, p.y - o.y) < 6 ? { ...p, x: o.x - 12, y: o.y, chemin: [] } : p)) });
  // Celui qui portait du raisin en ce moment même va d'abord trouver porte close : l'alerte se dit alors, dans les deux heures.
  for (let i = 0; i < 120 && !phrases(e).some((x) => /pressoir/.test(x)); i++) e = S.avancer(e, 1 / 60);
  expect(phrases(e)).toContain('Le pressoir est enfermé : pose un portail dans la clôture.');
});
it('deux fours de verrier, dont un enfermé : le verre se fait dans l’autre', () => {
  const { e: e0, id: clos } = verrerie(true);
  // Rien de demandé : le verrier choisit lui-même.
  let e = avecSim(e0, { fours: { ...e0.simulation!.fours!, fournees: [] } });
  const o = e.exterieurs.find((x) => x.id === clos)!;
  e = pret(ok(M.poserExterieur(e, { type: 'four_verrier', point: { x: o.x - 11, y: o.y } })).etat);
  const autre = e.exterieurs.at(-1)!.id;
  for (let i = 0; i < 4 * 24; i++) {
    e = S.avancer(e, 1);
    expect(e.simulation!.fours!.fournees.some((f) => f.objetId === clos)).toBe(false);
  }
  expect((e.simulation!.fours!.fournees.find((f) => f.objetId === autre)?.apporte.sable ?? 0) + (e.simulation!.bilan.utilise.sable ?? 0)).toBeGreaterThan(0);
  verifierComptes(e);
});
it('un rang de vigne enfermé : personne n’y va, sa fiche et « Agir » disent quoi ouvrir ; le muret ôté, on y vendange', () => {
  const { e: e0 } = pressoir(false);
  const rang = e0.traces.find((t) => t.type === 'rang_vigne')!;
  const c = { x: (rang.trace[0]!.x + rang.trace[1]!.x) / 2, y: rang.trace[0]!.y };
  const clos = pret(cour(e0, c, 11));
  const dit = 'Ce rang de vigne est enfermé : pose un portail dans la clôture.';
  const dedans = (e: EtatJeu): EtatJeu => avecSim(e, { personnes: e.simulation!.personnes.map((p) => ({ ...p, x: c.x + 24, y: c.y + 14, chemin: [] })) });
  const automne = (e: EtatJeu): EtatJeu => { for (let i = 0; i < 120 && S.lireRang(e, rang.id)!.travail !== 'vendanger'; i++) e = S.avancer(e, 1); return e; };
  let e = dedans(automne(clos));
  expect(S.lireRang(e, rang.id)!.dit).toContain(dit);
  expect(S.actionsSur(e, { exterieurId: rang.id }).find((a) => a.id === 'cueillir')).toMatchObject({ possible: false, raison: dit });
  expect(S.ordonner(e, S.ID_JOUEUR, { genre: 'cueillir', exterieurId: rang.id })).toMatchObject({ ok: false, raison: dit });
  const avant = e.simulation!.bilan.recolte.raisin ?? 0;
  e = jouer(e, 2, 'raisin').e;
  expect([avant, e.simulation!.bilan.recolte.raisin ?? 0]).toEqual([0, 0]);
  const libre = dedans(automne(e0));
  expect(S.ordonner(libre, S.ID_JOUEUR, { genre: 'cueillir', exterieurId: rang.id }).ok).toBe(true);
  expect(S.lireRang(libre, rang.id)!.dit).not.toMatch(/enfermé/);
  expect(jouer(libre, 2, 'raisin').e.simulation!.bilan.recolte.raisin).toBeGreaterThan(0);
});
it('enlever un habit quand l’armoire est enfermée : il reste dans les bras, et revient dans l’armoire une fois la porte percée', () => {
  for (const ferme_ of [true, false]) {
    const { e: e0, f, c } = base();
    const a = { x: f.o.x + f.l + 11, y: f.o.y + 16 };
    let e = batirPiece(e0, a, { x: a.x + 6, y: a.y + 5 });
    if (!ferme_) e = ok(M.poserOuvertureAuPoint(e, 'porte', { x: a.x + 3, y: a.y + 5 }, 1)).etat;
    e = pret(ok(M.poserMeuble(e, { type: 'armoire', point: { x: a.x + 2, y: a.y + 1 }, angle: 0 })).etat);
    // Rien d'autre où ranger un habit que cette armoire-là.
    e = donner({ ...e, meubles: e.meubles.filter((m) => m.type === 'armoire') }, 'habits_paysan', 1, c);
    e = ok(S.mettreSurLui(e, S.ID_JOUEUR, 'habits_paysan')).etat;
    const r = ok(S.enlever(e, S.ID_JOUEUR, 'habit'));
    verifierComptes(r.etat);
    const moi = r.etat.simulation!.personnes.find((p) => p.id === S.ID_JOUEUR)!;
    expect(moi.porte.habits_paysan ?? 0).toBe(ferme_ ? 1 : 0);
    expect(r.avis).toBe(ferme_ ? 'Tu enlèves un habit de paysan libre. C’est dans tes bras : l’armoire est enfermée, perce une porte.' : 'Tu enlèves un habit de paysan libre. C’est retourné en réserve.');
  }
});
it('un fruitier enfermé : « Cueillir » est refusé d’avance, avec ce qu’il faut ouvrir', () => {
  const { e: e0, f } = base();
  const la = { x: f.o.x + f.l + 14, y: f.o.y + 20 };
  const plante = ok(M.poserExterieur(e0, { type: 'pommier', point: la })).etat;
  const id = plante.exterieurs.at(-1)!.id;
  // Un arbre dont on ne sait pas l'âge est adulte.
  const mur = (e: EtatJeu): EtatJeu => { const x = pret(e); return avecSim(x, { faits: x.simulation!.faits?.map((q) => { const { plante: _p, ...r } = q as typeof q & { plante?: number }; return r; }) } as never); };
  const mure = (e: EtatJeu): EtatJeu => { for (let i = 0; i < 100 && !S.actionsSur(e, { exterieurId: id }).some((a) => a.id === 'cueillir'); i++) e = S.avancer(e, 24); return e; };
  const cueillir = (e: EtatJeu) => S.ordonner(e, S.ID_JOUEUR, { genre: 'cueillir', exterieurId: id });
  const libre = mure(mur(plante));
  expect(S.actionsSur(libre, { exterieurId: id }).find((a) => a.id === 'cueillir')).toMatchObject({ possible: true });
  expect(cueillir(libre).ok).toBe(true);
  const clos = pret(cour(libre, la));
  const dehors = avecSim(clos, { personnes: clos.simulation!.personnes.map((p) => ({ ...p, x: la.x - 14, y: la.y, chemin: [] })) });
  expect(cueillir(dehors)).toMatchObject({ ok: false, raison: 'Cet arbre est enfermé : pose un portail dans la clôture.' });
});
