import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { coutMeuble } from '../../src/economie';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import type { MeubleEtal } from '../../src/simulation';
import { MARCHAND, MOBILIER } from '../../src/simulation/donnees/commerce';
import { avecSim } from './ferme';
import { avecAccueil as avec, brancher, ok, pret, refus } from './joueur';
import { comparerArgent } from './comptes';
import { verifierComptes } from './verifier';
import { tracerPiece } from '../modele/outils';

brancher();
type Pt = { x: number; y: number };
/** Une maison finie de 4 m sur 4, meublée, et les réglages voulus. */
const chezMoi = (types: readonly string[] = ['paillasse', 'panier'], actif = true): { e: EtatJeu; o: Pt; ids: string[] } => {
  const { e: e0, d } = avec();
  const o = { x: d.x + 24, y: d.y + 14 };
  let e = ok(tracerPiece(e0, o, { x: o.x + 4, y: o.y + 4 })).etat;
  e = ok(M.poserOuvertureAuPoint(e, 'porte', { x: o.x + 2, y: o.y + 4 }, 1)).etat;
  types.forEach((type, i) => { e = ok(M.poserMeuble(e, { type, point: { x: o.x + 0.8 + (i % 3) * 1.2, y: o.y + 1.2 + Math.floor(i / 3) * 1.6 } })).etat; });
  e = pret(e);
  if (actif) e = ok(S.activerMobilier(e)).etat;
  return { e, o, ids: e.meubles.map((m) => m.id) };
};
const bourse = (e: EtatJeu, pieces: number): EtatJeu => ({ ...e, simulation: { ...e.simulation!, pieces } });
/** Avance jusqu'à ce que le marchand tienne son étal, et amène le joueur devant lui. */
const auMarche = (e: EtatJeu): EtatJeu => {
  const la = (x: EtatJeu) => x.simulation!.personnes.find((p) => p.etal?.etape === 'tenir');
  for (let i = 0; i < 24 * 12 && !la(e); i++) e = S.avancer(e, 1);
  const p = la(e)!;
  return { ...e, simulation: { ...e.simulation!, personnes: e.simulation!.personnes.map((q) => (q.id === S.ID_JOUEUR ? { ...q, x: p.x, y: p.y + 1.8, chemin: [], activite: { genre: 'oisif', etape: 'faire' } } : q)) } };
};
const relue = (e: EtatJeu): EtatJeu => ok(M.deserialiser(M.serialiser(e)) as { ok: true; etat: EtatJeu }).etat;

describe('ranger et ressortir', () => {
  it('sans le réglage, rien de tout cela n’existe', () => {
    const { e, ids } = chezMoi(undefined, false);
    refus(S.rangerMeuble(e, ids[0]!));
    expect(S.reserveDeMeubles(e)).toBeNull();
    expect(S.prixDuMeuble(e, ids[0]!)).toBeNull();
    expect(S.lireCommerce(e)!.meubles).toBeUndefined();
  });
  it('rangé, un lit ne compte plus ; ressorti, on le porte à sa place et il garde sa finition', () => {
    const { e: e0, o, ids } = chezMoi(['paillasse', 'panier', 'paillasse']);
    let e: EtatJeu = { ...e0, simulation: { ...e0.simulation!, faits: e0.simulation!.faits!.map((f) => (f.id === ids[0] ? { ...f, qualite: 0.8, finition: 'huile' as const } : f)) } };
    expect(S.couchages(e)).toBe(2);
    expect(S.peutRanger(e, ids[0]!)).toEqual({ possible: true });
    e = ok(S.rangerMeuble(e, ids[0]!)).etat;
    expect(e.meubles.map((m) => m.id)).toEqual(ids.slice(1));
    expect(S.couchages(e)).toBe(1);
    const r = S.reserveDeMeubles(e)!;
    expect(r.meubles).toHaveLength(1);
    expect(r.place).toBeCloseTo(16 * MOBILIER.grenier, 5);
    expect(r.pris).toBeGreaterThan(1);
    e = S.avancer(e, 24);
    expect(e.simulation!.bilan.rendu).toEqual({});
    expect(relue(e).simulation).toEqual(e.simulation);
    e = ok(S.ressortirMeuble(e, ids[0]!, { x: o.x + 1, y: o.y + 2.6 })).etat;
    expect(e.meubles.at(-1)!.id).toBe(ids[0]);
    e = S.avancer(e, 0.05);
    expect(S.chantierDe(e, ids[0]!)).toMatchObject({ etape: 'pose', materiaux: [] });
    expect(S.reserveDeMeubles(e)!.meubles[0]!.sorti).toBe(true);
    for (let i = 0; i < 24 && !S.estFait(e, ids[0]!); i++) e = S.avancer(e, 1);
    expect(S.faitDe(e, ids[0]!)).toMatchObject({ qualite: 0.8, finition: 'huile' });
    expect(S.reserveDeMeubles(e)!.meubles).toEqual([]);
    expect(S.couchages(e)).toBe(2);
    verifierComptes(e);
  });
  it('ranger puis annuler temps arrêté ne coûte ni temps ni travail', () => {
    const { e, ids } = chezMoi();
    const r = ok(S.rangerMeuble(e, ids[0]!)).etat;
    const f = S.avancer({ ...r, meubles: e.meubles }, 0.02);
    expect(f.simulation!.chantiers).toEqual([]);
    expect(f.simulation!.ranges).toEqual([]);
    expect(S.estFait(f, ids[0]!)).toBe(true);
  });
  it('ressortir puis annuler : il reste rangé', () => {
    const { e, o, ids } = chezMoi();
    const r = S.avancer(ok(S.rangerMeuble(e, ids[0]!)).etat, 1);
    const s = S.avancer(ok(S.ressortirMeuble(r, ids[0]!, { x: o.x + 1, y: o.y + 2.6 })).etat, 0.02);
    const f = S.avancer({ ...s, meubles: r.meubles }, 24);
    expect(f.simulation!.chantiers).toEqual([]);
    expect(f.simulation!.ranges).toHaveLength(1);
    expect(f.simulation!.bilan.rendu).toEqual({});
  });
  it('refuse un feu, un chat, un meuble pas fini, et quand il n’y a plus de place ou pas de toit', () => {
    const { e, ids } = chezMoi(['foyer', 'chat', 'paillasse', 'paillasse', 'paillasse', 'paillasse']);
    expect(refus(S.rangerMeuble(e, ids[0]!))).toMatch(/bâti sur place/);
    refus(S.rangerMeuble(e, ids[1]!));
    let f = e;
    const raisons: string[] = [];
    for (const id of ids.slice(2)) { const r = S.rangerMeuble(f, id); if (r.ok) f = r.etat; else raisons.push(refus(r)); }
    expect(raisons.length).toBeGreaterThan(0);
    expect(raisons[0]).toMatch(/plus de place/);
    const { d } = avec();
    const nu = ok(S.activerMobilier(avec().e)).etat;
    const dehors = ok(M.poserMeuble(nu, { type: 'souche', point: { x: d.x + 20, y: d.y + 20 } })).etat;
    expect(refus(S.rangerMeuble(dehors, dehors.meubles[0]!.id))).toMatch(/pas encore fait/);
    expect(refus(S.rangerMeuble(pret(dehors), dehors.meubles[0]!.id))).toMatch(/maison couverte/);
  });
});

it('le marchand n’apporte ni ne vend aucun meuble tant qu’aucun écran ne les montre', () => {
  const e = auMarche(bourse(chezMoi().e, 300));
  expect(S.lireCommerce(e)!.meubles).toBeUndefined();
  const p = e.simulation!.personnes.find((q) => q.etal)!;
  expect(p.etal!.meubles).toBeUndefined();
  // Même s'il en restait à son étal, dans une partie d'avant.
  const x: MeubleEtal = { id: 'reste', type: 'coffre', modele: 0, graine: 1, finition: 'brut', qualite: 1, prix: 10 };
  const reste = avecSim(e, { personnes: e.simulation!.personnes.map((q) => (q === p ? { ...q, etal: { ...q.etal!, meubles: [x] } } : q)) });
  expect(refus(S.acheterMeuble(reste, 'reste'))).toMatch(/ne l’a plus/);
});
describe('acheter et vendre', () => {
  // Les règles restent écrites et vérifiées, pour le jour où il en vendra.
  beforeAll(() => { (MOBILIER as { etal: boolean }).etal = true; });
  afterAll(() => { (MOBILIER as { etal: boolean }).etal = false; });
  it('le marchand apporte trois meubles de son niveau, toujours les mêmes ; on en achète un, on le pose', () => {
    let e = auMarche(bourse(chezMoi().e, 300));
    const v = S.lireCommerce(e)!;
    expect(v.meubles).toHaveLength(MOBILIER.nombre);
    const n = S.niveauDuMarchand(S.richesseDe(e));
    for (const x of v.meubles!) expect(x.prix).toBeGreaterThanOrEqual(coutMeuble(x.type).total);
    expect(n).toBeGreaterThanOrEqual(2);
    expect(relue(e).simulation).toEqual(e.simulation);
    const x = [...v.meubles!].sort((a: MeubleEtal, b: MeubleEtal) => a.prix - b.prix)[0]!;
    refus(S.acheterMeuble(bourse(e, x.prix - 1), x.id));
    const avant = e.simulation!.pieces;
    e = ok(S.acheterMeuble(e, x.id)).etat;
    expect(e.simulation!.pieces).toBeCloseTo(avant - x.prix, 6);
    expect(S.lireCommerce(e)!.meubles).toHaveLength(MOBILIER.nombre - 1);
    expect(S.reserveDeMeubles(e)!.meubles.map((m) => m.id)).toEqual([x.id]);
    refus(S.acheterMeuble(e, x.id));
    verifierComptes(e);
  });
  it('vend un meuble posé ou rangé, dans la limite de sa bourse ; revendre ne rapporte jamais plus que fabriquer', () => {
    const { e: e0, ids } = chezMoi(['coffre', 'panier']);
    let e = auMarche(e0);
    const prix = S.prixDuMeuble(e, ids[0]!)!;
    expect(prix).toBeGreaterThan(0);
    expect(prix).toBeLessThan(coutMeuble('coffre').total);
    const avant = e.simulation!.pieces;
    e = ok(S.vendreMeuble(e, ids[0]!)).etat;
    expect(e.simulation!.pieces - avant).toBe(prix);
    expect(e.meubles.map((m) => m.id)).toEqual([ids[1]]);
    const reprise = S.lireCommerce(e)!.meubles!.at(-1)!;
    expect(reprise.prix).toBeGreaterThan(prix);
    e = ok(S.rangerMeuble(e, ids[1]!)).etat;
    const vendu = ok(S.vendreMeuble(e, ids[1]!)).etat;
    expect(vendu.simulation!.ranges).toEqual([]);
    // « Annuler » une vente ne rend pas le meuble : il serait à refaire.
    const annule = S.avancer({ ...vendu, meubles: e0.meubles }, 0.05);
    expect(S.chantierDe(annule, ids[0]!)).toMatchObject({ etape: 'ouvrage' });
    verifierComptes(vendu);
  });
  it('rien à en tirer s’il a été posé gratuitement ; rien à faire quand il n’est pas là', () => {
    const { e: e0, ids } = chezMoi(['coffre']);
    expect(refus(S.vendreMeuble(e0, ids[0]!))).toMatch(/pas là/);
    const e = auMarche(e0);
    const offert = { ...e, simulation: { ...e.simulation!, faits: e.simulation!.faits!.map((f) => ({ ...f, offert: true as const })) } };
    expect(refus(S.vendreMeuble(offert, ids[0]!))).toMatch(/rien coûté/);
  });
  it('un chef-d’œuvre plus cher que sa bourse se paie en plusieurs fois, jusqu’au bout, sans une pièce de trop', { timeout: 120_000 }, () => {
    const { e: e0, ids } = chezMoi(['arbre_oiseaux', 'coffret_etoiles', 'paillasse']);
    const devant = auMarche(e0);
    const prix = S.prixDuMeuble(devant, ids[0]!)!;
    expect(prix).toBeGreaterThan(MARCHAND.bourse);
    const r = ok(S.vendreMeuble(devant, ids[0]!));
    let e = r.etat;
    comparerArgent(devant, e, 'vendre à crédit');
    const reste = prix - MARCHAND.bourse;
    const part = Math.max(80, Math.ceil(reste / 6));
    expect([e.simulation!.pieces - devant.simulation!.pieces, e.simulation!.marchandDoit]).toEqual([MARCHAND.bourse, { reste, part }]);
    expect(r.avis).toBe(`Il te donne 120 pièces, et te doit encore ${reste} pièces. Il t’en rendra ${part} à chaque passage, en six passages au plus.`);
    // Une seule dette à la fois ; et ce qu'il doit compte dans l'avoir, sous sa ligne.
    expect(refus(S.vendreMeuble(e, ids[1]!))).toBe(`Il te doit encore ${reste} pièces : il ne prendra rien d’aussi cher avant de te les avoir rendues.`);
    expect(S.avoirDe(e).familles.pieces).toBe(e.simulation!.pieces + reste);
    expect(S.lireCommerce(e)!.doit).toEqual({ reste, part });
    // Il part, revient : la dette reste, baisse d'un versement à chaque passage, et finit.
    let [verses, passages, jours] = [0, 0, 0];
    const dites: string[] = [];
    while (e.simulation!.marchandDoit && jours < 48 * 4) {
      const avant = e;
      e = S.avancer(e, 6);
      comparerArgent(avant, e, `jour ${jours}`);
      const n = (avant.simulation!.marchandDoit?.reste ?? 0) - (e.simulation!.marchandDoit?.reste ?? 0);
      if (n) {
        passages++; verses += n;
        expect(n).toBe(Math.min(part, avant.simulation!.marchandDoit!.reste));
        // Sa bourse du jour est entière.
        expect(e.simulation!.personnes.find((p) => p.etal)!.etal!.bourse).toBe(MARCHAND.bourse);
        dites.push(S.alertes(e).find((a) => a.id === 'marchand')!.phrase);
        expect(relue(e).simulation).toEqual(e.simulation);
      }
      jours += 0.25;
    }
    expect(verses).toBe(reste);
    expect(passages).toBe(Math.ceil(reste / part));
    // Au bout d'un an, tout est payé.
    expect(jours).toBeLessThanOrEqual(48);
    expect(dites[0]).toMatch(/^Le marchand est là jusqu’à \d+ h : il t’a rendu \d+ pièces, et t’en doit encore \d+\.$/);
    expect(dites.at(-1)).toMatch(/ : il ne te doit plus rien\.$/);
    expect('marchandDoit' in e.simulation!).toBe(false);
    // Quitte, il en prend un autre.
    expect(ok(S.vendreMeuble(auMarche(e), ids[1]!)).etat.simulation!.marchandDoit!.reste).toBeGreaterThan(0);
  });
  it('la page Commerce propose les chefs-d’œuvre et le décor, jamais ce qui sert ; un panier se conclut en entier, ou pas du tout', () => {
    // Sans le réglage des meubles rangés, comme dans la plupart des parties.
    const { e: e0, ids } = chezMoi(['arbre_oiseaux', 'tapis', 'paillasse', 'coffre', 'pupitre_copiste', 'coffret_etoiles'], false);
    expect(S.lireCommerce(e0)!.aVendre).toEqual([]);
    const e = auMarche(e0);
    const v = S.lireCommerce(e)!.aVendre;
    expect(v.map((x) => x.nom)).toEqual(['Arbre aux oiseaux', 'Coffret aux étoiles', 'Tapis']);
    const [arbre, coffret, tapis] = v as [S.MeubleAVendre, S.MeubleAVendre, S.MeubleAVendre];
    expect(arbre.credit).toEqual({ comptant: MARCHAND.bourse, reste: arbre.prix - MARCHAND.bourse });
    expect([tapis.credit, tapis.raison]).toEqual([undefined, undefined]);
    // Le tapis d'abord, au comptant ; l'arbre prend ce qui reste de la bourse.
    const x = ok(S.conclureMarche(e, {}, {}, [arbre.id, tapis.id])).etat;
    comparerArgent(e, x, 'un panier de meubles');
    expect(x.simulation!.pieces - e.simulation!.pieces).toBe(MARCHAND.bourse);
    expect(x.simulation!.marchandDoit!.reste).toBe(arbre.prix + tapis.prix - MARCHAND.bourse);
    expect(x.meubles.map((m) => m.id)).toEqual(ids.filter((id) => id !== arbre.id && id !== tapis.id));
    expect(S.lireCommerce(x)!.aVendre).toEqual([expect.objectContaining({ id: coffret.id, raison: `Le marchand te doit encore ${arbre.prix + tapis.prix - MARCHAND.bourse} pièces` })]);
    expect(relue(x).simulation).toEqual(x.simulation);
    verifierComptes(x);
    // Deux chefs-d'œuvre d'un coup : une seule dette à la fois, et rien n'est parti.
    const avant = JSON.stringify(e);
    expect(refus(S.conclureMarche(e, {}, {}, [arbre.id, tapis.id, coffret.id]))).toMatch(/^Il ne paie en plusieurs fois qu’une chose à la fois/);
    expect(refus(S.conclureMarche(e, { bois: 100_000 }, {}, [tapis.id]))).toMatch(/bois/);
    expect(JSON.stringify(e)).toBe(avant);
  });
  it('un décor trop cher se paie aussi en six passages ; et l’argent d’un meuble peut payer un achat du même panier', () => {
    const { e: e0 } = chezMoi(['horloge', 'tapis'], false);
    const e = bourse(auMarche(e0), 0);
    const [horloge] = S.lireCommerce(e)!.aVendre as [S.MeubleAVendre];
    expect(horloge).toMatchObject({ nom: 'Horloge astronomique', credit: { comptant: MARCHAND.bourse, reste: horloge.prix - MARCHAND.bourse } });
    const x = ok(S.conclureMarche(e, {}, {}, [horloge.id])).etat;
    comparerArgent(e, x, 'une horloge à crédit');
    expect(x.simulation!.marchandDoit!.reste).toBe(horloge.prix - MARCHAND.bourse);
    // Sans une pièce : l'horloge paie ce que l'on achète, dans le même échange.
    const offre = S.lireCommerce(e)!.acheter[0]!;
    refus(S.conclureMarche(e, {}, { [offre.ressource]: 1 }, []));
    const y = ok(S.conclureMarche(e, {}, { [offre.ressource]: 1 }, [horloge.id])).etat;
    comparerArgent(e, y, 'vendre et acheter');
    expect(y.simulation!.pieces).toBeGreaterThan(0);
  });
  it('ce qui est dans une maison louée ou vendue à une famille ne se vend plus, ne se range plus', () => {
    const { e: e0, ids } = chezMoi(['horloge', 'tapis']);
    const e = auMarche(e0);
    expect(S.lireCommerce(e)!.aVendre.map((x) => x.nom)).toEqual(['Horloge astronomique', 'Tapis']);
    const maisonId = e.meubles.find((m) => m.id === ids[0])!.maisonId!;
    for (const facon of ['maison', 'vendue'] as const) {
      const famille = { id: 'famille-900', nom: 'Noël', numero: 900, etape: 'installee', membres: [], terre: { facon, maisonId } };
      const x = avecSim(e, { familles: { ...e.simulation!.familles, familles: [famille] } as unknown as NonNullable<NonNullable<EtatJeu['simulation']>['familles']> });
      expect(S.lireCommerce(x)!.aVendre, facon).toEqual([]);
      for (const f of [S.vendreMeuble, S.rangerMeuble]) expect(refus(f(x, ids[0]!))).toMatch(/chez une famille/);
      expect(refus(S.conclureMarche(x, {}, {}, [ids[0]!]))).toMatch(/chez une famille/);
    }
    // Vendue, avec ses meubles : la règle elle-même refuse d'en sortir un, ou de l'enlever ; dedans, il se déplace.
    const avec = (terre: object, laissee = false): EtatJeu => {
      const f = { id: 'famille-900', nom: 'Noël', numero: 900, etape: 'installee', membres: [], terre: { facon: 'maison', maisonId, ...terre } };
      return avecSim(e, { familles: { ...e.simulation!.familles, familles: laissee ? [] : [f], ...(laissee && { laissees: [f] }) } as unknown as NonNullable<NonNullable<EtatJeu['simulation']>['familles']> });
    };
    const dehors = { x: e.maisons[0]!.x + 9, y: e.maisons[0]!.y + 9 };
    const ou = (r: ReturnType<typeof M.deplacerMeuble>): string | null => { if (!r.ok) throw new Error(r.raison); return r.etat.meubles.find((m) => m.id === ids[0])!.maisonId; };
    for (const v of [avec({ vendue: true }), avec({ vendue: true }, true)]) {
      const r = M.deplacerMeuble(v, ids[0]!, dehors);
      expect(ou(r)).toBe(maisonId);
      expect(r.ok && r.etat).toBe(v);
      expect(M.supprimerMeuble(v, ids[0]!)).toMatchObject({ ok: false, raison: expect.stringContaining('vendue, avec ses meubles') });
    }
    expect(ou(M.deplacerMeuble(e, ids[0]!, dehors))).toBeNull();
    expect(ou(M.deplacerMeuble(avec({}), ids[0]!, dehors))).toBeNull();
  });
  it('un meuble ordinaire ne se vend pas à crédit', () => {
    const { e, ids } = chezMoi(['paillasse']);
    const la = auMarche(e);
    const pauvre = { ...la, simulation: { ...la.simulation!, personnes: la.simulation!.personnes.map((p) => (p.etal ? { ...p, etal: { ...p.etal, bourse: 0 } } : p)) } };
    expect(refus(S.vendreMeuble(pauvre, ids[0]!))).toBe('Il n’a que 0 pièces dans sa bourse.');
  });
  it('un domaine plus riche attire de plus beaux meubles', () => {
    const niveaux = [0, 400, 3000, 200_000].map(S.niveauDuMarchand);
    expect(niveaux).toEqual([2, 3, 5, 9]);
  });
});
