import { expect, it, vi } from 'vitest';
import type { IdRessource } from '../../src/donnees/ressources';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { BARRES, RANGEMENTS_MINERAUX } from '../../src/simulation/donnees/fours';
import { pointDEau } from '../../src/simulation/eau';
import { ouvrir } from '../../src/simulation/monde';
import { meublesDuMarchand } from '../../src/simulation/mobilier';
import { minerauxRanges, phraseSansPlace, placePour } from '../../src/simulation/stocks';
import { blocDe } from '../../src/simulation/roche';
import { avec, brancher, jours, ok, phrases } from './joueur';
import { chacunASaPlace, joueur, jusqua, miner, profonde, retouche } from './mine-outils';
import { verifierComptes } from './verifier';

brancher();
S.lecturesSeveres(true);
vi.setConfig({ testTimeout: 90_000 });

type Contenu = Partial<Record<IdRessource, number>>;
type P = { x: number; y: number };
const DEDANS = ['ratelier_barres', 'ecrin_gemmes', 'caisse'];
/** Un objet déjà bâti, dehors ou posé à l'air libre. */
const poser = (e: EtatJeu, type: string, p: P): EtatJeu => {
  const o = { id: `r-${type}`, type, x: p.x, y: p.y, angle: 0, modele: 0, graine: 1 };
  const meuble = DEDANS.includes(type);
  const x = meuble ? { ...e, meubles: [...e.meubles, { ...o, maisonId: null } as never] } : { ...e, exterieurs: [...e.exterieurs, o as never] };
  return retouche(x, { faits: [...x.simulation!.faits!, { id: o.id, genre: meuble ? 'meuble' : 'exterieur', type, x: p.x, y: p.y, qualite: 1 }] });
};
const donner = (e: EtatJeu, c: Contenu, p: P, etage?: number): EtatJeu => {
  const s = e.simulation!;
  const recolte: Contenu = { ...s.bilan.recolte };
  for (const [r, q] of Object.entries(c) as [IdRessource, number][]) recolte[r] = (recolte[r] ?? 0) + q;
  return retouche(e, { stocks: [...s.stocks, { id: `don-${s.stocks.length}`, genre: 'sol', ...p, contenu: c, ...(etage && { etage }) }], bilan: { ...s.bilan, recolte } });
};
const fours = (e: EtatJeu): EtatJeu => ok(S.activerFours(e)).etat;
const dans = (e: EtatJeu, type: string): Contenu => e.simulation!.stocks.find((s) => s.objetId === `r-${type}`)?.contenu ?? {};
const place = (e: EtatJeu, type: string, r: IdRessource): number => { const x = S.avancer(e, 0.02); return placePour(x, x.simulation!.stocks.find((s) => s.objetId === `r-${type}`)!, r); };

it.each([
  ['parc_minerai', 300, ['minerai_fer', 'minerai_cuivre', 'minerai_etain', 'minerai_plomb', 'minerai_argent', 'minerai_or', 'lapis_brut', 'emeraude_brute', 'diamant_brut', 'charbon'], ['charbon_bois', 'fer', 'diamant', 'pierre', 'bois']],
  ['appentis_charbon', 120, ['charbon', 'charbon_bois'], ['bois', 'minerai_fer', 'fer']],
  ['ratelier_barres', 60, [...BARRES], ['or', 'argent', 'minerai_fer', 'outils']],
  ['ecrin_gemmes', 40, ['lapis_brut', 'emeraude_brute', 'diamant_brut', 'lapis_lazuli', 'emeraude', 'diamant', 'or', 'argent'], ['fer', 'minerai_or', 'bijoux']],
] as const)('%s garde ce qu’il doit, et rien d’autre', (type, combien, oui, non) => {
  const { e, d } = avec(1);
  const x = fours(poser(e, type, { x: d.x + 14, y: d.y + 14 }));
  for (const r of oui) expect(place(x, type, r), r).toBe(combien);
  for (const r of non) expect(place(x, type, r), r).toBe(0);
});

it('la caisse ne prend les barres que fours allumés ; éteints, ni conseil ni étal ne parlent des nouveaux rangements', () => {
  const { e, d } = avec(1);
  const c = poser(e, 'caisse', { x: d.x + 14, y: d.y + 14 });
  for (const r of BARRES) expect([place(c, 'caisse', r), place(fours(c), 'caisse', r)], r).toEqual([0, 20]);
  expect(place(c, 'caisse', 'charbon')).toBe(20);
  const dire = (x: EtatJeu, r: IdRessource): string => phraseSansPlace(x, x.simulation!.stocks, r);
  expect([minerauxRanges(e), minerauxRanges(fours(e))]).toEqual([false, true]);
  expect(dire(e, 'fer')).toBe('Pas de réserve pour le fer : pose une aire de dépôt.');
  expect(dire(e, 'charbon')).toBe('Pas de réserve pour le charbon : pose une caisse.');
  expect((['minerai_fer', 'charbon', 'fer', 'diamant'] as const).map((r) => dire(fours(e), r).split(' : ')[1])).toEqual(['pose un parc à minerai.', 'pose un appentis à charbon.', 'pose un râtelier à barres.', 'pose un écrin à gemmes.']);
  for (let j = 0; j < 40; j++) for (const x of meublesDuMarchand(ouvrir(ok(M.reglerJour(e, j)).etat))) expect(Object.keys(RANGEMENTS_MINERAUX)).not.toContain(x.type);
  const avant = donner(c, { fer: 5 }, { x: d.x + 17, y: d.y + 14 });
  expect(dans(jours(avant, 1), 'caisse').fer).toBeUndefined();
});

it.each([['le personnage, de lui-même', false], ['un employé, seul', true]])('%s : chaque chose va à sa place, même si un tas de pierres est plus près', (_nom, employe) => {
  const { e: e0, d } = avec(1);
  const o = { x: d.x + 12, y: d.y + 12 };
  let e = fours(ok(S.activerCultures(e0)).etat);
  e = poser(poser(poser(poser(poser(e, 'tas_pierres', { x: o.x + 3, y: o.y + 3 }), 'parc_minerai', { x: o.x + 14, y: o.y }), 'appentis_charbon', { x: o.x + 14, y: o.y + 8 }), 'ratelier_barres', { x: o.x + 5, y: o.y + 9 }), 'ecrin_gemmes', { x: o.x + 8, y: o.y + 9 });
  e = donner(e, { minerai_fer: 60, minerai_or: 8, charbon_bois: 8, charbon: 6, fer: 6, bronze: 3, diamant: 2 }, { x: o.x, y: o.y });
  if (employe) e = retouche(e, { personnes: [{ ...joueur(e), autonome: false }, { ...joueur(e), id: 'aubin', nom: 'Aubin', statut: 'solde' }] });
  e = jours(e, 4);
  expect(dans(e, 'parc_minerai')).toEqual({ minerai_fer: 60, minerai_or: 8 });
  expect(dans(e, 'appentis_charbon')).toEqual({ charbon_bois: 8, charbon: 6 });
  expect(dans(e, 'ratelier_barres')).toEqual({ fer: 6, bronze: 3 });
  expect(dans(e, 'ecrin_gemmes')).toEqual({ diamant: 2 });
  verifierComptes(e);
});

it('un parc enlevé rend tout à terre', () => {
  const { e: e0, d } = avec(1);
  const p = { x: d.x + 14, y: d.y + 14 };
  let e = jours(donner(poser(fours(e0), 'parc_minerai', p), { minerai_fer: 50 }, { x: p.x + 5, y: p.y }), 3);
  expect(dans(e, 'parc_minerai').minerai_fer).toBe(50);
  e = S.avancer({ ...e, exterieurs: e.exterieurs.filter((x) => x.id !== 'r-parc_minerai') }, 10);
  expect(S.quantiteDe(e, 'minerai_fer')).toBe(50);
  verifierComptes(e);
});

it('seul, il frappe le filon à −2, remonte cent morceaux au parc, et le four s’y sert', () => {
  const l = profonde(-2);
  const dehors = (k: number, n: number): P => { const a = { x: l.case_(1).x - l.pied.x, y: l.case_(1).y - l.pied.y }; return { x: l.pied.x + 0.5 - a.x * k + a.y * n, y: l.pied.y + 0.5 - a.y * k + a.x * n }; };
  let e = poser(poser(fours(l.e), 'parc_minerai', dehors(5, 5)), 'bas_fourneau', dehors(5, -4));
  e = miner(e, { filons: [{ bloc: blocDe(l.case_(7)), etage: -2, ressource: 'minerai_fer', reste: 100 }] });
  e = donner(e, { charbon_bois: 3 }, dehors(4, -6));
  e = jusqua(e, (x) => { chacunASaPlace(x); return (dans(x, 'parc_minerai').minerai_fer ?? 0) === 100; }, 40, 2);
  expect(e.simulation!.stocks.every((s) => s.etage === undefined)).toBe(true);
  verifierComptes(e);
  e = jusqua(ok(S.lancerFournee(e, { objetId: 'r-bas_fourneau', recette: 'bas_fer' })).etat, (x) => (x.simulation!.bilan.fabrique.fer ?? 0) === 3, 6);
  expect(dans(e, 'parc_minerai').minerai_fer).toBe(88);
  verifierComptes(e);
});

it('le puits de fortune donne de l’eau', () => {
  const { e, d } = avec(1);
  const p = { x: d.x + 14, y: d.y + 14 };
  const x = poser(e, 'puits_fortune', p);
  expect(pointDEau(ouvrir(x), p)).toMatchObject({ ...p, genre: 'puits' });
  expect(phrases(x)).toBeDefined();
});
