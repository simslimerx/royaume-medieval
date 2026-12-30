import { describe, expect, it, vi } from 'vitest';
import type { IdMetier } from '../../src/donnees/metiers';
import type { IdRessource } from '../../src/donnees/ressources';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { ilAchete } from '../../src/simulation/commerce';
import { IDS_HABITS } from '../../src/simulation/donnees/habits';
import { RECETTES_FOUR, type RecetteFour } from '../../src/simulation/donnees/fours';
import { TRANSFORMATIONS } from '../../src/donnees/recettes';
import { COFFRE, COFFRE_ATTENDU, COFFRE_METAL, COFFRE_RARE } from '../../src/simulation/donnees/commerce';
import { achetableAuNiveau } from '../../src/simulation/richesse';
import { metiersUtiles } from '../../src/simulation/metiers';
import { ouvrir } from '../../src/simulation/monde';
import { engagerA } from '../../src/jeu/banc/entrepots';
import { ficheFour } from '../../src/jeu/interface/fours';
import { brancher, ok, pret } from './joueur';
import { avecSim, donner, ferme, nourrir } from './ferme';
import { verifierComptes } from './verifier';

/** La table de couture (chapitre 6) : ce qu'on y coud, qui, et quand. Ce que font les habits une fois portés : `roles.test.ts`. */
brancher();
S.lecturesSeveres(true);
vi.setConfig({ testTimeout: 120_000 });
type Contenu = Partial<Record<IdRessource, number>>;
const l = ((): { e: EtatJeu; c: { x: number; y: number }; sans: EtatJeu } => {
  const f = ferme({ graine: 1 });
  const c = { x: f.o.x + f.l + 7, y: f.o.y + 1 };
  const monter = (e: EtatJeu): EtatJeu => ok(S.activerRoles(ok(S.activerMetiers(nourrir(f, pret(e)))).etat)).etat;
  return { e: monter(ok(M.poserMeuble(f.e, { type: 'table_couture', point: { x: c.x + 2.5, y: c.y + 3.4 }, angle: 0 })).etat), sans: monter(f.e), c };
})();
const table = (e: EtatJeu): string => e.meubles.find((x) => x.type === 'table_couture')!.id;
const metier = (e: EtatJeu, m: IdMetier): EtatJeu => avecSim(e, { personnes: e.simulation!.personnes.map((p) => ({ ...p, metiers: { ...p.metiers, [m]: 1 } })) });
const avec = (e: EtatJeu, c: Contenu): EtatJeu => (Object.entries(c) as [IdRessource, number][]).reduce((x, [r, q], i) => donner(x, r, q, { x: l.c.x + 7 + (i % 3), y: l.c.y + 3 + i }), e);
function jusqua(e: EtatJeu, fin: (e: EtatJeu) => boolean, jours = 10): EtatJeu {
  for (let i = 0; i < 24 * jours; i++) { if (fin(e)) return e; e = S.avancer(e, 1); verifierComptes(e); }
  throw new Error(`jamais fini : ${JSON.stringify(S.lireFours(e)!.fours.map((x) => [x.type, x.fournee?.phrase, x.fournee?.raison]))}`);
}
const cousus = (e: EtatJeu, h: IdRessource): number => e.simulation!.bilan.fabrique[h] ?? 0;

describe('la table de couture', () => {
  it('suit les recettes qui fixent les prix, au coupon et à l’heure près', () => {
    for (const h of IDS_HABITS) {
      const r: RecetteFour = RECETTES_FOUR[h];
      const t = TRANSFORMATIONS[h]!;
      expect([r.materiaux, r.ouvrage, r.produit.quantite, r.metiers[0]], h).toEqual([t.materiaux, t.jours * 10, t.produit, t.metier]);
    }
  });
  it.each(IDS_HABITS)('%s : sur un ordre, un habit entier, tailleur ou non', (h) => {
    for (const sait of [true, false]) {
      const e0 = avec(sait ? metier(l.e, 'tailleur') : l.e, RECETTES_FOUR[h].materiaux);
      const e = ok(S.lancerFournee(e0, { objetId: table(e0), recette: h })).etat;
      const fini = jusqua(ok(S.menerFournee(e, S.lireFours(e)!.fours[0]!.fournee!.id)).etat, (x) => cousus(x, h) > 0);
      expect(cousus(fini, h)).toBe(1);
      expect(S.quantiteDe(fini, h)).toBe(1);
      for (const [r, q] of Object.entries(RECETTES_FOUR[h].materiaux)) expect(fini.simulation!.bilan.utilise[r as IdRessource]).toBe(q);
    }
  });
  it('sans tailleur, sa fiche conseille un avis au babillard ; plus rien quand l’avis est là, ou le tailleur', () => {
    const dit = (e: EtatJeu): string => ficheFour(e, table(e))!.infos!.map((x) => x.texte).join(' ');
    expect(dit(l.e)).toContain('Pose un babillard et cloues-y un avis pour faire venir un tailleur.');
    const pose = pret(ok(M.poserExterieur(l.e, { type: 'babillard', point: { x: l.c.x + 2.5, y: l.c.y + 7.5 } })).etat);
    expect(dit(pose)).toContain('Cloue un avis au babillard pour faire venir un tailleur.');
    const babillardId = pose.exterieurs.at(-1)!.id;
    const avis = [{ id: 'avis-900', babillardId, etat: 'affiche', travail: ['ranger'], permanent: true, priorite: 2, bras: 1, pris: [] }] as unknown as NonNullable<NonNullable<EtatJeu['simulation']>['avis']>;
    expect(dit(avecSim(pose, { avis }))).not.toMatch(/faire venir/);
    expect(dit(engagerA(pose, 'tailleur', { x: l.c.x + 2.5, y: l.c.y + 7 }))).not.toMatch(/faire venir/);
  });
  it('sans un ordre, un tailleur à la solde coud des vêtements, laisse huit coupons, et ne touche ni aux peaux ni à la teinture', () => {
    const matieres = { tissu: 11, laine: 30, peaux: 12, teinture: 10 };
    const e = jusqua(avec(engagerA(l.e, 'tailleur', { x: l.c.x + 2.5, y: l.c.y + 7 }), matieres), (x) => cousus(x, 'vetements') > 0);
    const apres = S.avancer(e, 48);
    expect([cousus(apres, 'vetements'), cousus(apres, 'habits_chauds'), cousus(apres, 'beaux_habits')]).toEqual([1, 0, 0]);
    // Par terre, le tissu s'abîme un peu : on compte ce qui est entré dans l'ouvrage.
    const { utilise } = apres.simulation!.bilan;
    expect([utilise.tissu, utilise.peaux, utilise.teinture]).toEqual([2, undefined, undefined]);
    // Personne à la solde : rien ne commence.
    expect(S.lireFours(S.avancer(avec(l.e, matieres), 48))!.fours[0]!.fournee).toBeUndefined();
  });
  it('rien ne se coud avant le niveau 7, manteau compris ; le marchand n’en vend pas', () => {
    expect([6, 7].map((n) => achetableAuNiveau('meuble/table_couture', n))).toEqual([false, true]);
    expect(RECETTES_FOUR.manteaux.materiaux).toEqual({ fourrures: 2 });
    for (const l of [COFFRE, COFFRE_METAL, COFFRE_RARE, COFFRE_ATTENDU]) expect(l.some(([r]) => r === 'manteaux' || r === 'fourrures')).toBe(false);
  });
  it('le tailleur ne se présente que là où il y a une table', () => {
    expect(metiersUtiles(ouvrir(l.e))).toContain('tailleur');
    expect(metiersUtiles(ouvrir(l.sans))).not.toContain('tailleur');
  });
  it('le marchand achète ceux qu’il a de quoi payer : pas l’habit de métier, ni ceux des nobles', () => {
    expect(IDS_HABITS.filter((h) => ilAchete(h))).toEqual(['vetements', 'habits_paysan', 'habits_chauds', 'beaux_habits']);
    for (const h of IDS_HABITS) expect(S.prixAchat(h), h).toBeGreaterThan(20);
    expect(IDS_HABITS.map((h) => S.ouTrouver({ simulation: { fours: {} } }, h)).every((x) => /table de couture/.test(x!))).toBe(true);
  });
});
