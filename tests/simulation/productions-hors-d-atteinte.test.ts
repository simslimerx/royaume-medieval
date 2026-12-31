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
function pressoir(ferme_: boolean): { e: EtatJeu; id: string } {
  const { e: e0, f, c } = base();
  const la = { x: f.o.x + f.l + 14, y: f.o.y + 20 };
  let e = ok(M.creerTraceObjet(e0, { type: 'rang_vigne', points: [{ x: f.o.x + 1, y: f.o.y + 6 }, { x: f.o.x + 18, y: f.o.y + 6 }] })).etat;
  e = ok(M.poserExterieur(e, { type: 'pressoir', point: la })).etat;
  const id = e.exterieurs.at(-1)!.id;
  if (ferme_) e = cour(e, la);
  e = pret(ok(M.poserMeuble(e, { type: 'tonneau', point: { x: f.o.x + f.l + 7.8, y: f.o.y + 4.9 }, angle: 0 })).etat);
  const taille = e.traces.filter((t) => t.type === 'rang_vigne').map((t) => ({ a: t.trace[0]!, b: t.trace[1]! }));
  e = donner(auJour(avecSim(e, { treilles: { an: 1, taille, vendange: [] } }), JOURS_ANNEE + 23), 'pain', 60, c);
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
