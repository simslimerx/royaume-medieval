import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import { D_ATELIER } from '../../src/donnees/meubles';
import { RECETTES_MEUBLES } from '../../src/donnees/recettes';
import { type PaysAteliers, paysDAteliers } from '../../src/jeu/banc/ateliers';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import { brancherCarte } from '../../src/modele';
import * as S from '../../src/simulation';
import { IDS_RECETTES_FOUR, RECETTES_FOUR, meubleDAtelier } from '../../src/simulation/donnees/fours';
import { donner } from './ferme';
import { ok, refus } from './joueur';
import { verifierComptes } from './verifier';

/**
 * Un chef-d'œuvre se fait à son atelier, attend en réserve, puis se place. Réglages d'une vraie partie (`peupler`).
 * Les chefs-d'œuvre et l'établi d'orfèvre ne sont pas encore dans cette base : un lit de planches, « fait » au métier à tisser par un menuisier, prend leur place.
 */
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });
const LIT = 'lit_planches';
let p: PaysAteliers;
let plein: EtatJeu;
beforeAll(() => {
  brancherCarte(generateur, climatPour);
  (RECETTES_FOUR as unknown as Record<string, unknown>)['chef'] = meubleDAtelier('metier_tisser', LIT, 'Lit de planches');
  (IDS_RECETTES_FOUR as unknown as string[]).push('chef');
  p = paysDAteliers({ metiers: ['menuisier'] });
  plein = ['clous', 'tissu', 'paille'].reduce((e, r) => donner(e, r as 'clous', 20, p.o), ok(S.activerMobilier(p.e)).etat);
});
afterAll(() => { delete (RECETTES_FOUR as unknown as Record<string, unknown>)['chef']; (IDS_RECETTES_FOUR as unknown as string[]).pop(); });
const id = (): string => p.ou['metier_tisser']!.id;
const vue = (e: EtatJeu): S.VueFour => S.lireFours(e)!.fours.find((f) => f.objetId === id())!;
const commande = (e: EtatJeu): EtatJeu => ok(S.commanderOuvrage(ok(S.reglerAtelier(e, id(), false)).etat, { objetId: id(), recette: 'chef' })).etat;
const lits = (e: EtatJeu): { id: string; maisonId: string }[] => (e.simulation!.ranges ?? []).filter((x) => x.type === LIT);
const total = (e: EtatJeu, r: 'planches' | 'clous'): number => e.simulation!.stocks.reduce((n, x) => n + (x.contenu[r] ?? 0), 0) + e.simulation!.personnes.reduce((n, x) => n + (x.porte[r] ?? 0), 0);
const jours = (e: EtatJeu, n: number, fini: (e: EtatJeu) => boolean = () => false): EtatJeu => { for (let h = 0; h < 24 * n && !fini(e); h++) e = S.avancer(e, 1); return e; };
/** Le grenier de cette maison, rempli de meubles rangés. */
const comble = (e: EtatJeu): EtatJeu => ({ ...e, simulation: { ...e.simulation!, ranges: Array.from({ length: 400 }, (_, i) => ({ id: `plein-${i}`, type: LIT, modele: 0, graine: i, finition: 'brut' as const, qualite: 1, maisonId: p.maison, depuis: 0 })) } });

describe('un chef-d’œuvre à son atelier', () => {
  it('coûte les mêmes matières et les mêmes jours que sur place, et demande son artisan', () => {
    const r = RECETTES_MEUBLES[LIT]!;
    expect(meubleDAtelier('metier_tisser', LIT, 'x')).toMatchObject({ materiaux: r.materiaux, ouvrage: r.jours * 10, metiers: [r.metier], metierObligatoire: true, meuble: LIT });
  });
  it('fait, il attend sous ce toit ; puis il se place, une seule fois', () => {
    let e = jours(commande(plein), 12, (x) => lits(x).length > 0);
    expect(lits(e)).toMatchObject([{ maisonId: p.maison }]);
    verifierComptes(e);
    const [lit] = lits(e);
    const avant = e.meubles.length;
    const pose = S.ressortirMeuble(e, lit!.id, { x: p.o.x + 4, y: p.o.y + 5 });
    e = ok(pose as M.ResultatDetaille).etat;
    expect(e.meubles).toHaveLength(avant + 1);
    expect(e.meubles.find((m) => m.id === lit!.id)).toMatchObject({ type: LIT });
    e = jours(e, 2);
    expect(lits(e)).toHaveLength(0);
    expect(e.meubles.filter((m) => m.id === lit!.id)).toHaveLength(1);
  });
  it('sans place sous ce toit, il attend sans prendre une planche ; la place revenue, il se fait', () => {
    let e = commande(comble(plein));
    expect(vue(e)).toMatchObject({ etat: 'vide', file: [{ recette: 'chef', attend: 'place', phrase: 'Attend : de la place sous ce toit' }] });
    const [a, b] = [total(e, 'planches'), total(e, 'clous')];
    e = jours(e, 1);
    expect([total(e, 'planches'), total(e, 'clous')]).toEqual([a, b]);
    e = jours({ ...e, simulation: { ...e.simulation!, ranges: [] } }, 1);
    expect(vue(e).fournee?.recette).toBe('chef');
  });
  it('une partie qui ne range pas encore les meubles : il se fait et se range, comme la tapisserie aujourd’hui', () => {
    const { ranges: _r, ...simulation } = plein.simulation!;
    const e = jours(commande({ ...plein, simulation }), 12, (x) => lits(x).length > 0);
    expect(lits(e)).toHaveLength(1);
    verifierComptes(e);
  });
  it('sans son artisan, il attend ; y renoncer rend tout', () => {
    const seul = ['clous', 'tissu', 'paille'].reduce((e, r) => donner(e, r as 'clous', 20, p.o), ok(S.activerMobilier(paysDAteliers().e)).etat);
    expect(vue(commande(seul)).file[0]!.attend).toBe('metier');
    let e = commande(plein);
    const a = total(e, 'planches');
    e = jours(e, 2, (x) => Object.keys(x.simulation!.fours!.fournees[0]?.apporte ?? {}).length > 0);
    e = ok(S.annulerFournee(e, vue(e).fournee!.id)).etat;
    verifierComptes(e);
    e = jours(e, 1);
    expect(total(e, 'planches')).toBe(a);
    expect(lits(e)).toHaveLength(0);
  });
  it('déjà en chantier à sa place dans une ancienne partie, il s’y finit', () => {
    // Sans le lit offert de la caravane, qui se pose tout fait.
    const { caravane: _c, ...simulation } = plein.simulation!;
    let e = ok(M.poserMeuble({ ...plein, simulation }, { type: LIT, point: { x: p.o.x + 4, y: p.o.y + 5 }, angle: 0 }) as M.ResultatDetaille).etat;
    const n = e.meubles.at(-1)!.id;
    e = S.avancer(e, 1);
    const chantier = (x: EtatJeu): boolean => x.simulation!.chantiers.some((c) => c.id === n);
    expect(chantier(e)).toBe(true);
    const relu = M.deserialiser(M.serialiser(e));
    if (!relu.ok) throw new Error(relu.raison);
    e = jours(relu.etat, 14, (x) => !chantier(x));
    expect(chantier(e)).toBe(false);
    expect(e.meubles.some((m) => m.id === n)).toBe(true);
    expect(lits(e)).toHaveLength(0);
  });
  it('la règle le refuse sur place : ni posé neuf, ni copié ; une fois fait, il se place', () => {
    const dehors = { type: LIT, point: { x: p.o.x + 4, y: p.o.y + 5 }, angle: 0 };
    const avant = ok(M.poserMeuble(plein, dehors) as M.ResultatDetaille).etat;
    const n = avant.meubles.at(-1)!.id;
    (D_ATELIER as Set<string>).add(LIT);
    try {
      expect(refus(M.poserMeuble(plein, dehors) as M.ResultatDetaille)).toMatch(/Cela se fait à un atelier/);
      expect(refus(M.dupliquerMeuble(avant, n) as M.ResultatDetaille)).toMatch(/Cela se fait à un atelier/);
      // Celui qui est déjà là se déplace encore.
      expect(M.deplacerMeuble(avant, n, { x: p.o.x + 4.5, y: p.o.y + 5 }).ok).toBe(true);
      const e = jours(commande(plein), 12, (x) => lits(x).length > 0);
      expect(S.ressortirMeuble(e, lits(e)[0]!.id, dehors.point).ok).toBe(true);
      // Sans règles, dans l'Atelier libre, tout se pose.
      const { simulation: _s, ...libre } = plein;
      expect(M.poserMeuble(libre, dehors).ok).toBe(true);
    } finally { (D_ATELIER as Set<string>).delete(LIT); }
  });
});
