import { describe, expect, it, vi } from 'vitest';
import type { IdMetier } from '../../src/donnees/metiers';
import type { IdRessource } from '../../src/donnees/ressources';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { ilAchete } from '../../src/simulation/commerce';
import { COIFFES, HABITS, HABIT_DU_CRAN, IDS_HABITS, type IdCoiffe } from '../../src/simulation/donnees/habits';
import { RECETTES_FOUR, type RecetteFour } from '../../src/simulation/donnees/fours';
import { TRANSFORMATIONS } from '../../src/donnees/recettes';
import { COFFRE, COFFRE_ATTENDU, COFFRE_METAL, COFFRE_RARE } from '../../src/simulation/donnees/commerce';
import { NIVEAUX_RICHESSE } from '../../src/simulation/donnees/richesse';
import { achetableAuNiveau, niveauObjet } from '../../src/simulation/richesse';
import { metiersUtiles } from '../../src/simulation/metiers';
import { ouvrir } from '../../src/simulation/monde';
import { engagerA } from '../../src/jeu/banc/entrepots';
import { ficheFour } from '../../src/jeu/interface/fours';
import { brancher, ok, pret, refus } from './joueur';
import { avecSim, donner, ferme, nourrir } from './ferme';
import { comparerArgent } from './comptes';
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
  // Sans les trente niveaux : tout s'y coud. Ce que chacun attend : « les niveaux », plus bas.
  const sansNiveaux = (e: EtatJeu): EtatJeu => { const { richesse: _r, ...s } = e.simulation!; return { ...e, simulation: s }; };
  return { e: sansNiveaux(monter(ok(M.poserMeuble(f.e, { type: 'table_couture', point: { x: c.x + 2.5, y: c.y + 3.4 }, angle: 0 })).etat)), sans: sansNiveaux(monter(f.e)), c };
})();
const IDS_COIFFES = Object.keys(COIFFES) as IdCoiffe[];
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
  it('le marchand les achète tous', () => {
    expect([...IDS_HABITS, 'manteaux' as const, ...IDS_COIFFES].filter((h) => !ilAchete(h))).toEqual([]);
    for (const h of IDS_HABITS) expect(S.prixAchat(h), h).toBeGreaterThan(20);
    expect(IDS_HABITS.map((h) => S.ouTrouver({ simulation: { fours: {} } }, h)).every((x) => /table de couture/.test(x!))).toBe(true);
  });
});

describe('la vente au marchand', () => {
  const tient = (e: EtatJeu) => e.simulation!.personnes.find((p) => p.etal?.etape === 'tenir');
  /** Le joueur devant son étal, au passage suivant, avec ces choses en réserve. */
  function auMarche(c: Contenu): EtatJeu {
    let e = avec(ok(S.activerVisiteurs(l.e)).etat, c);
    for (let h = 0; h < 24 * 14 && !tient(e); h++) e = S.avancer(e, 1);
    const p = tient(e)!;
    return avecSim(e, { personnes: e.simulation!.personnes.map((q) => (q.id === S.ID_JOUEUR ? { ...q, x: p.x + 1, y: p.y + 1 } : q)) });
  }
  const la = (e: EtatJeu, r: IdRessource): number => S.quantiteDe(e, r);
  const vendu = (e: EtatJeu, r: IdRessource): number => e.simulation!.bilan.vendu[r] ?? 0;
  it('au comptant quand sa bourse y suffit : gens de métier, puis petite noblesse', () => {
    const e = auMarche({ habits_metier: 1, habits_noblesse: 1 });
    for (const [h, prix] of [['habits_metier', 53], ['habits_noblesse', 114]] as const) {
      const r = ok(S.echanger(e, { [h]: 1 }, {}));
      comparerArgent(e, r.etat, h);
      expect([r.etat.simulation!.pieces - e.simulation!.pieces, r.etat.simulation!.marchandDoit, la(r.etat, h), vendu(r.etat, h)]).toEqual([prix, undefined, 0, 1]);
      // Une seule fois.
      expect(refus(S.echanger(r.etat, { [h]: 1 }, {}))).toMatch(/plus assez/);
    }
  });
  it('celui de haute noblesse en six passages, jusqu’à la dernière pièce, même la maison passée à une famille', () => {
    const e = auMarche({ habits_cour: 3, bois: 200 });
    const prix = Math.floor(S.prixAchat('habits_cour'));
    expect(prix).toBe(256);
    const r = ok(S.echanger(e, { habits_cour: 1 }, {}));
    let x = r.etat;
    comparerArgent(e, x, 'à crédit');
    verifierComptes(x);
    expect([x.simulation!.pieces - e.simulation!.pieces, x.simulation!.marchandDoit, tient(x)!.etal!.bourse, la(x, 'habits_cour'), vendu(x, 'habits_cour')]).toEqual([120, { reste: 136, part: 80 }, 0, 2, 1]);
    expect(r.avis).toBe('Il te donne 120 pièces, et te doit encore 136 pièces. Il t’en rendra 80 à chaque passage, en six passages au plus.');
    expect(S.avoirDe(x).familles.pieces).toBe(x.simulation!.pieces + 136);
    // Une dette à la fois, un habit à la fois, et rien d'autre à crédit ; refusé, rien n'est parti.
    expect(refus(S.echanger(x, { habits_cour: 1 }, {}))).toMatch(/^Il te doit encore 136 pièces/);
    const avant = JSON.stringify(e);
    expect(refus(S.echanger(e, { habits_cour: 2 }, {}))).toBe('Il n’a que 120 pièces dans sa bourse, et ne paie en plusieurs fois qu’un habit à la fois.');
    expect(refus(S.echanger(e, { bois: 200 }, {}))).toBe('Il n’a que 120 pièces dans sa bourse.');
    expect(JSON.stringify(e)).toBe(avant);
    // Avec du bois au comptant : l'habit seul attend.
    const mele = ok(S.echanger(e, { habits_cour: 1, bois: 20 }, {})).etat;
    comparerArgent(e, mele, 'habit et bois');
    expect(mele.simulation!.pieces - e.simulation!.pieces + mele.simulation!.marchandDoit!.reste).toBe(S.compter({ habits_cour: 1, bois: 20 }, {}).recu);
    // La maison change de mains entre-temps : la dette n'en dépend pas.
    const famille = { id: 'famille-900', nom: 'Noël', numero: 900, etape: 'installee', membres: [], terre: { facon: 'maison', maisonId: x.maisons[0]!.id, vendue: true } };
    expect(S.lireCommerce(avecSim(x, { familles: { familles: [famille] } as unknown as NonNullable<NonNullable<EtatJeu['simulation']>['familles']> }))!.doit).toEqual({ reste: 136, part: 80 });
    let verse = 0;
    for (let h = 0; h < 48 * 24 && x.simulation!.marchandDoit; h += 6) {
      const y = S.avancer(x, 6);
      comparerArgent(x, y, `heure ${h}`);
      verse += x.simulation!.marchandDoit!.reste - (y.simulation!.marchandDoit?.reste ?? 0);
      x = y;
    }
    expect([verse, x.simulation!.marchandDoit]).toEqual([136, undefined]);
  });
  it('un achat du même panier se déduit d’abord de ce qu’il donne', () => {
    const e = avecSim(auMarche({ habits_cour: 1 }), { pieces: 0 });
    const offre = S.lireCommerce(e)!.acheter[0]!;
    const x = ok(S.echanger(e, { habits_cour: 1 }, { [offre.ressource]: 1 })).etat;
    comparerArgent(e, x, 'vendre et acheter');
    expect(x.simulation!.pieces + x.simulation!.marchandDoit!.reste).toBe(256 - Math.ceil(offre.prix - 1e-6));
  });
});

describe('les niveaux', () => {
  const HABILLE = [...IDS_HABITS, 'manteaux', ...IDS_COIFFES] as const;
  const au = (niveau: number, e: EtatJeu = l.e): EtatJeu => { const x = ok(S.activerNiveaux(e)).etat; const y = avecSim(x, { richesse: { ...x.simulation!.richesse!, rang: Math.ceil(niveau / 5), niveau } }); return avecSim(y, { pieces: Math.max(0, y.simulation!.pieces + NIVEAUX_RICHESSE[niveau - 1]!.seuil + 1 - S.avoirDe(y).total) }); };
  const offres = (e: EtatJeu): string[] => S.lireFours(e)!.fours[0]!.offres.map((o) => o.recette);
  it('chaque habit et chaque coiffe a le sien : caché et refusé avant, proposé dès qu’il est permis', () => {
    const des = Object.fromEntries(HABILLE.map((h) => [h, niveauObjet(RECETTES_FOUR[h].ouvre!)! - 3]));
    expect(des).toEqual({ vetements: 7, habits_paysan: 7, habits_chauds: 7, habits_metier: 8, beaux_habits: 13, habits_noblesse: 18, habits_cour: 23, manteaux: 8, capuchons: 7, chapeaux: 7, chaperons: 8 });
    for (const n of [7, 8, 12, 13, 17, 18, 22, 23, 30]) {
      const e = au(n);
      expect([...offres(e)].sort(), `niveau ${n}`).toEqual(HABILLE.filter((h) => des[h]! <= n).sort());
      for (const h of HABILLE) { const r = S.lancerFournee(e, { objetId: table(e), recette: h }); if (des[h]! <= n) ok(r); else expect(refus(r)).toBe(`Cet ouvrage attend le niveau ${des[h]}.`); }
    }
  });
  it('aucun avant sa matière : l’or, puis la catégorie de gens qui le porte', () => {
    for (const h of HABILLE) for (const r of Object.keys(RECETTES_FOUR[h].materiaux)) expect(niveauObjet(`habit/${h}`)!, `${h} : ${r}`).toBeGreaterThanOrEqual(niveauObjet(`matiere/${r}`) ?? 1);
    for (const h of HABIT_DU_CRAN.slice(2)) expect(Math.ceil(niveauObjet(`habit/${h}`)! / 5), h).toBe(HABITS[h].cran);
  });
  it('ce que l’on a déjà se met toujours, et un ouvrage commencé se finit, même redescendu', () => {
    const e = au(7, avec(l.e, { ...RECETTES_FOUR.habits_cour.materiaux }));
    const moi = e.simulation!.personnes[0]!;
    const dans = avecSim(e, { personnes: e.simulation!.personnes.map((p) => (p.id === moi.id ? { ...p, porte: { habits_cour: 1 } } : p)) });
    expect(S.lirePlaces(ok(S.mettreSurLui(dans, moi.id, 'habits_cour')).etat, moi.id)!.places.find((x) => x.place === 'habit')!.porte?.objet).toBe('habits_cour');
    const lance = ok(S.lancerFournee(avec(l.e, RECETTES_FOUR.habits_metier.materiaux), { objetId: table(l.e), recette: 'habits_metier' })).etat;
    const bas = au(7, lance);
    expect(cousus(jusqua(ok(S.menerFournee(bas, S.lireFours(bas)!.fours[0]!.fournee!.id)).etat, (x) => cousus(x, 'habits_metier') > 0), 'habits_metier')).toBe(1);
  });
  it('redescendu sous le niveau de la table : la fiche s’ouvre, et le dit', () => {
    const f = ficheFour(au(2), table(l.e))!;
    expect(offres(au(2))).toEqual([]);
    expect(f.infos![0]!.texte).toBe('Rien ne s’y fait encore à ton niveau.');
    expect(f.lignes.map((x) => x.id)).toEqual(['ici']);
  });
});
