import { describe, expect, it, vi } from 'vitest';
import { TRANSFORMATIONS } from '../../src/donnees/recettes';
import type { IdRessource } from '../../src/donnees/ressources';
import type { EtatJeu } from '../../src/jeu/contrat';
import { engagerA, quiProduisent } from '../../src/jeu/banc/entrepots';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { attendues, quittees } from '../../src/simulation/commerce';
import { RECETTES_FOUR } from '../../src/simulation/donnees/fours';
import { ouvrir } from '../../src/simulation/monde';
import { brancher, ok, pret } from './joueur';
import { avecSim, donner, ferme, nourrir } from './ferme';
import { verifierComptes } from './verifier';

/** Les tapis au métier à tisser (chapitre 6). Ce qu'ils font une fois posés : `roles.test.ts`. */
brancher();
S.lecturesSeveres(true);
vi.setConfig({ testTimeout: 120_000 });
type Contenu = Partial<Record<IdRessource, number>>;
const f = ferme({ graine: 1 });
const c = { x: f.o.x + f.l + 7, y: f.o.y + 1 };
const e0 = nourrir(f, pret(ok(M.poserMeuble(ok(M.poserMeuble(f.e, { type: 'metier_tisser', point: { x: c.x + 2.5, y: c.y + 3.6 }, angle: 0 })).etat, { type: 'armoire_peaux', point: { x: c.x + 4.5, y: c.y + 0.6 }, angle: 0 })).etat));
const metier = e0.meubles.find((x) => x.type === 'metier_tisser')!.id;
const avec = (e: EtatJeu, l: Contenu): EtatJeu => (Object.entries(l) as [IdRessource, number][]).reduce((x, [r, q], i) => donner(x, r, q, { x: c.x + 7 + (i % 3), y: c.y + 3 + i }), e);
const tisse = (e: EtatJeu): number => e.simulation!.bilan.fabrique.tapis ?? 0;
function jusqua(e: EtatJeu, fin: (e: EtatJeu) => boolean, jours = 12): EtatJeu {
  for (let i = 0; i < 24 * jours; i++) { if (fin(e)) return e; e = S.avancer(e, 1); verifierComptes(e); }
  throw new Error(`jamais fini : ${JSON.stringify(S.lireFours(e)!.fours.map((x) => [x.type, x.fournee?.phrase, x.fournee?.raison]))}`);
}

describe('tisser des tapis', () => {
  it('le premier suit la recette qui fixe le prix', () => {
    const t = TRANSFORMATIONS.tapis!;
    expect([RECETTES_FOUR.tapis.materiaux, RECETTES_FOUR.tapis.ouvrage, RECETTES_FOUR.tapis.produit.quantite, RECETTES_FOUR.tapis.metiers[0]]).toEqual([t.materiaux, t.jours * 10, t.produit, t.metier]);
  });
  it.each(['tapis', 'tapis_laine'] as const)('%s : trois mètres carrés avec un tisserand, deux sans', (recette) => {
    for (const [sait, q] of [[true, 3], [false, 2]] as const) {
      const garni = avec(sait ? avecSim(e0, { personnes: e0.simulation!.personnes.map((p) => ({ ...p, metiers: { ...p.metiers, tisserand: 1 } })) }) : e0, RECETTES_FOUR[recette].materiaux);
      const e = ok(S.lancerFournee(garni, { objetId: metier, recette })).etat;
      expect(tisse(jusqua(ok(S.menerFournee(e, S.lireFours(e)!.fours[0]!.fournee!.id)).etat, (x) => tisse(x) > 0))).toBe(q);
    }
  });
  it('un tisserand tisse sa toile comme avant : jamais un tapis sans un ordre ; mais une quantité à garder le lui demande', () => {
    const riche = avec(quiProduisent(engagerA(e0, 'tisserand', { x: c.x + 2.5, y: c.y + 7 })), { laine: 13, tissu: 9, teinture: 3 });
    const libre = S.avancer(riche, 72);
    expect(tisse(libre)).toBe(0);
    expect(libre.simulation!.bilan.fabrique.tissu).toBe(4);
    const lieu = S.lireEntrepots(riche)!.find((x) => x.cle === `maison/${e0.meubles.find((m) => m.id === metier)!.maisonId}`)!;
    expect(tisse(jusqua(ok(S.reglerEntrepot(riche, lieu.cle, 'tapis', 3)).etat, (x) => tisse(x) > 0))).toBe(3);
  });
  it('le marchand en apporte jusqu’au premier que l’on tisse, et y revient si l’on perd son métier', () => {
    expect(quittees(ouvrir(e0)).has('tapis')).toBe(false);
    const fait = avecSim(e0, { bilan: { ...e0.simulation!.bilan, fabrique: { tapis: 3 } } });
    expect(quittees(ouvrir(fait)).has('tapis')).toBe(true);
    expect(quittees(ouvrir({ ...fait, meubles: fait.meubles.filter((x) => x.id !== metier) })).has('tapis')).toBe(false);
    const jours = Array.from({ length: 48 }, (_, j) => j).filter((j) => S.prochainPassage(j).dans === 0);
    const vus = (sans: ReadonlySet<IdRessource>): boolean => jours.some((j) => 'tapis' in attendues(j, 15, new Set(), sans));
    expect([vus(new Set()), vus(new Set(['tapis']))]).toEqual([true, false]);
  });
});
