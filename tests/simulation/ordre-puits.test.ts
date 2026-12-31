import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { blocDe } from '../../src/simulation/roche';
import { brancher, ok, proches } from './joueur';
import { type Pt, allume, auPied, galerie, joueur, mine, miner, retouche } from './mine-outils';
import { verifierComptes } from './verifier';

/** Un filon ouvert dure des semaines : il ne doit pas faire attendre ce que le joueur a demandé. */
brancher();
/** Tant de gens, tant de pioches, une galerie de six mètres avec un gros filon de fer déjà entamé. */
function pays(gens: number, pioches: number): { e: EtatJeu; case_: (k: number) => Pt } {
  const l = auPied();
  let e = ok(S.activerOutils(allume(l.e))).etat;
  const o = e.simulation!.outils!;
  const neuf = (outil: string, i: number) => ({ id: `outil-essai-${outil}-${i}`, outil, qualite: 'acier', usure: 0, reparations: 0 });
  const liste = o.liste.map((x, i) => neuf(i < pioches ? 'pioche' : (['hache', 'pelle', 'marteau', 'faux'] as const)[i % 4]!, i));
  e = retouche(e, {
    outils: { ...o, liste } as never,
    personnes: [...e.simulation!.personnes, ...Array.from({ length: gens - 1 }, (_, i) => ({ ...joueur(e), id: `ami-${i}`, nom: `ami${i}`, statut: 'solde' as const }))],
  });
  e = S.avancer(miner(e, { creusees: galerie(l, 1, 6), filons: [{ bloc: blocDe(l.case_(6)), etage: -1, ressource: 'minerai_fer', reste: 2000 }] }), 24);
  // On part avec tant de pioches ; ceux à qui il en manque une se la taillent (`outils-a-soi.ts`).
  expect(e.simulation!.outils!.liste.filter((x) => x.outil === 'pioche').length).toBeGreaterThanOrEqual(pioches);
  expect(reste(e), 'le filon est entamé').toBeLessThan(2000);
  return { e, case_: l.case_ };
}
const reste = (e: EtatJeu): number => mine(e).filons![0]!.reste;
/** Heures avant le premier coup de pioche, et jusqu'à la fin. */
function suivre(e: EtatJeu, max: number): { e: EtatJeu; debut: number; fin: number } {
  let debut = Infinity;
  for (let h = 1; h <= max; h++) {
    e = S.avancer(e, 1);
    const fini = !mine(e).projets.length;
    if (debut === Infinity && (fini || e.simulation!.chantiers.some((c) => c.genre === 'roche' && c.fait > 0))) debut = h;
    if (fini) return { e, debut, fin: h };
  }
  return { e, debut, fin: Infinity };
}

describe('un puits commandé passe avant le filon', () => {
  it.each([[1, 1], [2, 1], [7, 1], [7, 2]])('à %i avec %i pioche(s) : commencé dans la journée, fini en trois jours', (gens, pioches) => {
    const l = pays(gens, pioches);
    const r = suivre(ok(S.creuserPuits(l.e, l.case_(4), -1)).etat, 72);
    expect(r.debut).toBeLessThanOrEqual(24);
    expect(r.fin).toBeLessThanOrEqual(72);
    expect(mine(r.e).puits).toHaveLength(1);
    // Le puits fini, le filon reprend.
    const avant = reste(r.e);
    const e = S.avancer(r.e, 48);
    expect(reste(e)).toBeLessThan(avant - 5);
    verifierComptes(e);
  }, 60_000);
  it('prolonger la galerie aussi', () => {
    const l = pays(1, 1);
    const r = suivre(ok(S.creuser(l.e, 'galerie', [7, 8, 9].map((k) => l.case_(k)))).etat, 96);
    expect(r.debut).toBeLessThanOrEqual(24);
    expect(r.fin).toBeLessThanOrEqual(96);
  }, 60_000);
  it('seul, un arbre à couper n’attend pas non plus la fin du filon', () => {
    let { e } = pays(1, 1);
    const j = joueur(e);
    const loin = (a: Pt): number => Math.hypot(a.x - j.x, a.y - j.y);
    const arbre = proches(e, 'arbre', 400, 200).filter((a) => M.estAMoi(e, a.x, a.y)).sort((a, b) => loin(a) - loin(b))[0]!;
    e = ok(S.designer(e, { genre: 'abattre', sauvageId: arbre.id })).etat;
    expect(S.avancer(e, 48).simulation!.taches).toEqual([]);
  }, 60_000);
  it('mis en priorité basse, il laisse le filon devant ; « Exploiter ce filon » aussi', () => {
    const l = pays(1, 1);
    const bas = S.avancer(ok(S.creuserPuits(l.e, l.case_(4), -1, 1)).etat, 48);
    expect(reste(bas)).toBeLessThan(reste(l.e) - 5);
    expect(bas.simulation!.chantiers[0]!.fait).toBe(0);
    let e = ok(S.creuserPuits(l.e, l.case_(4), -1)).etat;
    e = ok(S.exploiterFilon(e, S.ID_JOUEUR, S.lireEtages(e)!.etages[0]!.filons[0]!.id)).etat;
    e = S.avancer(e, 48);
    expect(reste(e)).toBeLessThan(reste(l.e) - 5);
    expect(e.simulation!.chantiers[0]!.fait).toBe(0);
  }, 60_000);
});
