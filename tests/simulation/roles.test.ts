import { describe, expect, it } from 'vitest';
import { MEUBLES } from '../../src/donnees/meubles';
import type { IdRessource } from '../../src/donnees/ressources';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { postesPres } from '../../src/simulation/cuisine';
import { BAINS, BEAUTE, BOIS_SEC, FOIN_MOUILLE, LITS, MANTEAU, TABLE, VEILLEE } from '../../src/simulation/donnees/roles';
import { effetsDuTemps } from '../../src/simulation/meteo';
import { ouvrir } from '../../src/simulation/monde';
import { perteDe } from '../../src/simulation/rangement';
import { alerteSel, boisSec, etudeDe, estimeDesMeubles, matiereTriee, mouille, piecesALAbri, posesDe, protegeDuFroid, saisissable, saler, sansSel, sommeilDuLit } from '../../src/simulation/roles';
import { tracerPiece } from '../modele/outils';
import { avec, brancher, ok, pret } from './joueur';
import { verifierComptes } from './verifier';

/** Un rôle pour chaque meuble : la même maison, avec et sans. */
brancher();
S.lecturesSeveres(true);
type Contenu = Partial<Record<IdRessource, number>>;
type Pose = readonly [type: string, x: number, y: number, angle?: number];
interface Options { heure?: number; jour?: number; roles?: boolean; cultures?: boolean; repit?: boolean; dehors?: readonly Pose[]; dans?: Record<string, Contenu>; vivres?: Contenu }
/** Une maison de 8 m sur 6, un âtre au fond, un puits devant. Les meubles sont posés en mètres depuis le coin. */
function maison(meubles: readonly Pose[], { heure = 10, jour = 10, roles = true, cultures = true, repit = false, dehors = [], dans = {}, vivres = { pain: 30, bois: 30 } }: Options = {}): EtatJeu {
  const { e: e0, d } = avec();
  const o = { x: d.x + 16, y: d.y + 14 };
  let e = ok(tracerPiece(e0, o, { x: o.x + 8, y: o.y + 6 })).etat;
  e = ok(M.poserOuvertureAuPoint(e, 'porte', { x: o.x + 4, y: o.y + 6 }, 1, undefined, 'porte_planches')).etat;
  e = ok(M.poserMeuble(e, { type: 'atre_pierre', point: { x: o.x + 1.5, y: o.y + 0.8 }, angle: 0 })).etat;
  e = ok(M.poserExterieur(e, { type: 'puits', point: { x: o.x + 4, y: o.y + 10 } })).etat;
  for (const [type, x, y, angle = 0] of meubles) e = ok(M.poserMeuble(e, { type, point: { x: o.x + x, y: o.y + y }, angle })).etat;
  for (const [type, x, y, angle = 0] of dehors) e = ok(M.poserExterieur(e, { type, point: { x: o.x + x, y: o.y + y }, angle })).etat;
  e = pret(e);
  if (cultures) e = ok(S.activerCultures(e)).etat;
  if (roles) e = ok(S.activerRoles(e)).etat;
  const s = e.simulation!;
  const type = (id: string | undefined): string => [...e.meubles, ...e.exterieurs].find((f) => f.id === id)?.type ?? '';
  const stocks = s.stocks.map((x) => (x.genre === 'foyer' ? { ...x, contenu: { bois: 8 } } : x.baluchon ? { ...x, x: o.x + 4, y: o.y + 3.5, contenu: vivres } : { ...x, contenu: dans[type(x.objetId)] ?? {} }));
  const avance = 40 * 1440;
  // Tout ce qui est là compte comme venu avec lui.
  const tout: Contenu = {};
  for (const x of stocks) for (const [r, q] of Object.entries(x.contenu) as [IdRessource, number][]) tout[r] = (tout[r] ?? 0) + q;
  const bilan = { ...Object.fromEntries(Object.keys(s.bilan).map((k) => [k, {}])), depart: tout } as S.Simulation['bilan'];
  return { ...e, horloge: { ...e.horloge, jour, heure }, simulation: { ...s, pas: s.pas + avance, stocks, bilan, ...(s.roles && { roles: { depuis: s.pas + (repit ? avance : 0) } }), personnes: s.personnes.map((p) => ({ ...p, x: o.x + 4, y: o.y + 4, ordres: [], autonome: false })) } };
}
const moi = (e: EtatJeu) => e.simulation!.personnes[0]!;
const changer = (e: EtatJeu, o: Partial<S.Personne>): EtatJeu => ({ ...e, simulation: { ...e.simulation!, personnes: e.simulation!.personnes.map((p) => ({ ...p, ...o })) } });
const id = (e: EtatJeu, type: string): string => [...e.meubles, ...e.exterieurs].find((f) => f.type === type)!.id;
const besoins = (e: EtatJeu, b: Partial<S.Personne['besoins']>): EtatJeu => changer(e, { besoins: { ...moi(e).besoins, ...b } });
const jusqua = (e: EtatJeu, fin: (e: EtatJeu) => boolean, max = 60 * 14): EtatJeu => { for (let i = 0; i < max && !fin(e); i++) e = S.avancer(e, 1 / 60); expect(fin(e)).toBe(true); return e; };
const stock = (e: EtatJeu, type: string): S.Stock => e.simulation!.stocks.find((s) => s.objetId === id(e, type))!;

describe('l’allumage', () => {
  it('une fois ; deux fois ne change rien ; relu, il est le même', () => {
    const e = maison([]);
    expect(ok(S.activerRoles(e)).etat).toBe(e);
    const m = { ...e, simulation: { ...e.simulation!, roles: { depuis: 3, bains: { a: { pas: 5, sain: 1.5 } }, manteaux: { a: 99 }, veillee: { pas: 4, maisons: ['x'] } } } };
    const r = M.deserialiser(M.serialiser(m));
    expect(r.ok && r.etat.simulation!.roles).toEqual(m.simulation.roles);
  });
});

describe('dormir', () => {
  const lit = (type: string, o: Options = {}): EtatJeu => maison([[type, 6, 2.5]], o);
  it('du sac de paille au baldaquin, on récupère de mieux en mieux ; le lit de planches ne change pas', () => {
    const f = (type: string): number => { const e = lit(type); return sommeilDuLit(ouvrir(e), id(e, type)); };
    expect([f('paillasse'), f('lit_planches'), f('lit_bois'), f('baldaquin_dore')]).toEqual([LITS.sommeil[0], 1, LITS.sommeil[2], LITS.sommeil[8]]);
    for (const l of [LITS.sommeil, LITS.reveil]) expect([...l].sort((a, b) => a - b)).toEqual([...l]);
  });
  it('les dix premiers jours, la paillasse d’une partie commencée repose comme avant', () => {
    const e = lit('paillasse', { repit: true });
    expect(sommeilDuLit(ouvrir(e), id(e, 'paillasse'))).toBe(1);
  });
  it('au réveil, un beau lit donne un peu d’entrain', () => {
    const matin = (type: string, roles: boolean): number => {
      let e = changer(besoins(lit(type, { heure: 22, roles }), { sommeil: 0.5, faim: 0 }), { moral: 0.5 });
      e = jusqua(e, (x) => moi(x).activite.genre === 'dormir' && moi(x).activite.etape === 'faire');
      return moi(jusqua(e, (x) => moi(x).activite.genre !== 'dormir')).moral;
    };
    expect(matin('baldaquin', true) - matin('baldaquin', false)).toBeCloseTo(LITS.reveil[7], 6);
  });
});

describe('manger à table', () => {
  const salle: Pose[] = [['table_bois', 5, 3], ['chaise', 5, 3.8]];
  const repas = (meubles: readonly Pose[], roles = true): EtatJeu => {
    const e = changer(besoins(maison(meubles, { heure: 12.2, roles }), { faim: 0.5 }), { moral: 0.5 });
    return jusqua(e, (x) => moi(x).activite.genre === 'manger' && moi(x).activite.etape === 'faire' && (!roles || meubles.length < 2 || moi(x).activite.siege !== undefined));
  };
  it('une chaise contre une table : il va s’y asseoir, et y gagne de l’entrain', () => {
    const [avecTable, sans] = [repas(salle), repas([])];
    expect(moi(avecTable).activite.siege).toBe(id(avecTable, 'chaise'));
    expect(moi(avecTable).moral - moi(sans).moral).toBeCloseTo(TABLE.entrain + 2 * TABLE.parNiveau, 6);
    const g = S.gens(avecTable)[0]!;
    expect(g.phrase).toMatch(/à table/);
    expect(g.dessin.pose).toBe('manger');
    const fini = S.avancer(avecTable, 2);
    expect(moi(fini).activite.genre).not.toBe('manger');
    verifierComptes(fini);
  });
  it('une chaise seule, une table seule, ou le siège loin de la table : pas de bonus', () => {
    for (const l of [[['chaise', 5, 3.8]], [['table_bois', 5, 3]], [['table_bois', 5, 3], ['chaise', 5, 5.2]]] as Pose[][]) expect(posesDe(maison(l)).sieges).toEqual([]);
  });
  it('un banc tient plusieurs personnes, et une petite table n’en sert pas plus qu’elle ne peut', () => {
    expect(posesDe(maison([['table_bois', 5, 3], ['banc', 5, 3.75]])).sieges[0]!.places).toBe(2);
    expect(posesDe(maison([['table_banquet', 5, 3]])).tables[0]!.convives).toBeGreaterThanOrEqual(TABLE.noces);
    expect(posesDe(maison([['souche', 5, 3]])).tables[0]!.convives).toBeLessThan(TABLE.noces);
  });
});

describe('se laver', () => {
  const soir = (o: Options = {}): EtatJeu => changer(besoins(maison([['paillasse', 6, 2.5], ['baquet', 4, 1.2]], { heure: 20.5, ...o }), { sommeil: 0.4 }), { moral: 0.5, lit: undefined as never });
  const couche = (e: EtatJeu): EtatJeu => changer(e, { lit: id(e, 'paillasse') });
  it('le soir, un bain chauffé au feu de la maison ; puis il dort, et rien pendant six jours', () => {
    const e = couche(soir());
    const bain = jusqua(e, (x) => moi(x).activite.genre === 'se_laver' && moi(x).activite.etape === 'faire');
    expect(S.gens(bain)[0]!.phrase).toBe('Prend son bain');
    const apres = jusqua(bain, (x) => moi(x).activite.genre === 'dormir');
    expect(moi(apres).moral).toBeCloseTo(0.5 + BAINS.baquet!.entrain, 6);
    expect((apres.simulation!.bilan.brule.bois ?? 0) - (e.simulation!.bilan.brule.bois ?? 0)).toBeGreaterThanOrEqual(0.5);
    expect(protegeDuFroid(ouvrir(apres), moi(apres).id)).toBe(1.5);
    verifierComptes(apres);
    const demain = besoins({ ...apres, horloge: { ...apres.horloge, heure: 20.5, jour: 12 } }, { sommeil: 0.5 });
    expect(moi(jusqua(changer(demain, { activite: { genre: 'oisif', etape: 'faire' }, chemin: [] }), (x) => moi(x).activite.genre === 'dormir' || moi(x).activite.genre === 'se_laver')).activite.genre).toBe('dormir');
  });
  it('sans eau à côté, ou l’hiver sans feu : il s’en passe', () => {
    const sansEau = couche(soir());
    const seche = { ...sansEau, exterieurs: sansEau.exterieurs.filter((x) => x.type !== 'puits') };
    expect(moi(jusqua(seche, (x) => ['dormir', 'se_laver'].includes(moi(x).activite.genre))).activite.genre).toBe('dormir');
    const h = couche(soir({ jour: 42 }));
    const froide = { ...h, simulation: { ...h.simulation!, stocks: h.simulation!.stocks.map((s) => (s.genre === 'foyer' ? { ...s, contenu: {} } : s)) } };
    expect(moi(jusqua(froide, (x) => ['dormir', 'se_laver'].includes(moi(x).activite.genre))).activite.genre).toBe('dormir');
  });
});

describe('apprendre, jouer de la musique, recevoir', () => {
  it('un bureau chez soi : le métier vient plus vite', () => {
    const e = maison([['ecritoire', 5, 3]]);
    expect(etudeDe(ouvrir(e), moi(e))).toBeCloseTo(0.072, 6);
    expect(etudeDe(ouvrir(maison([])), moi(e))).toBe(0);
  });
  it('la veillée : une fois par soir, pour qui dort là', () => {
    const e0 = maison([['paillasse', 6, 2.5], ['harpe', 4, 3]], { heure: 18.5 });
    const e = changer(besoins(e0, { faim: 0 }), { lit: id(e0, 'paillasse'), moral: 0.5 });
    const apres = S.avancer(e, 1);
    expect(moi(apres).moral).toBeCloseTo(0.5 + VEILLEE.instruments.harpe!, 6);
    expect(apres.simulation!.roles!.veillee?.maisons).toHaveLength(1);
    expect(moi(S.avancer(apres, 0.4)).moral).toBeCloseTo(moi(apres).moral, 6);
  });
  it('les beaux meubles donnent de l’estime, une fois par sorte, et sans dépasser le plafond', () => {
    expect(estimeDesMeubles(ouvrir(maison([['miroir', 5, 3], ['miroir', 3, 3], ['tabouret', 6, 5]])))).toBeCloseTo(BEAUTE.parSorte, 9);
    expect(Object.values(MEUBLES).filter((f) => f.niveau >= BEAUTE.niveau).length * BEAUTE.parSorte).toBeGreaterThan(BEAUTE.max);
  });
  it('les plans de travail à côté du feu donnent des places, pas ceux de l’autre bout', () => {
    const e = maison([['table_cuisine', 3.2, 0.5], ['comptoir_cuisine', 7, 5.4, Math.PI]]);
    const feu = e.simulation!.stocks.find((s) => s.genre === 'foyer')!;
    expect(postesPres(ouvrir(e), feu)).toBe(1);
  });
});

describe('garder', () => {
  it('chaque rangement prend ce que dit sa fiche ; le panier se pose dehors', () => {
    const e = maison([['tonneau', 3, 5], ['armoire', 6, 0.5], ['panier', 12, 3]]);
    const place = (type: string, r: IdRessource): boolean => S.accepte(S.capaciteDe(type)!, r);
    expect([place('tonneau', 'biere'), place('armoire', 'fil'), place('commode', 'fourrures'), place('panier', 'legumes'), place('coffre', 'argent'), place('coffre', 'pain')]).toEqual([true, true, true, true, true, false]);
    expect(e.meubles.find((x) => x.type === 'panier')!.maisonId).toBeNull();
    const plein = maison([['panier', 12, 3]], { dans: { panier: { fruits: 4 } } });
    const m = ouvrir(plein);
    // Vingt jours dans le panier, dix par terre.
    expect(perteDe(m, stock(plein, 'panier'), 'fruits')).toBeCloseTo(1 / 20, 6);
  });
  it('le saloir prend du sel chaque jour ; sans sel, la viande y tient comme dans un bon meuble', () => {
    const e = maison([['saloir', 6, 3]], { dans: { saloir: { viande: 10, sel: 1 } } });
    const m = ouvrir(e);
    expect(perteDe(m, stock(e, 'saloir'), 'viande')).toBeCloseTo(1 / 96, 6);
    saler(m);
    expect(m.sim.stocks.find((s) => s.id === stock(e, 'saloir').id)!.contenu.sel).toBeCloseTo(0.9, 6);
    const nu = maison([['saloir', 6, 3]], { dans: { saloir: { viande: 10 } } });
    expect(sansSel(ouvrir(nu), stock(nu, 'saloir'), 'saloir', 'viande')).toBe(true);
    expect(perteDe(ouvrir(nu), stock(nu, 'saloir'), 'viande')).toBeCloseTo(1 / 14, 6);
    expect(alerteSel(ouvrir(nu))?.phrase).toMatch(/^Plus de sel au saloir/);
    const repit = maison([['saloir', 6, 3]], { repit: true, dans: { saloir: { viande: 10 } } });
    expect(perteDe(ouvrir(repit), stock(repit, 'saloir'), 'viande')).toBeCloseTo(1 / 96, 6);
    const apres = S.avancer(e, 48);
    expect(apres.simulation!.bilan.utilise.sel).toBeGreaterThan(0.15);
    verifierComptes(apres);
  });
  it('les cachettes additionnent leurs pièces, et le coffre met à l’abri d’un prêteur', () => {
    const e = maison([['pot_cache', 5, 3], ['cassette', 6, 3], ['coffre', 6, 0.5]], { dans: { coffre: { tissu: 4 } } });
    const m = ouvrir(e);
    expect(piecesALAbri(m)).toBe(550);
    expect(S.lireTresor(e)).toMatchObject({ abri: 550 });
    expect(saisissable(m, stock(e, 'coffre'), 'tissu', false)).toBe(false);
    const sac = { ...e.simulation!.stocks.find((s) => s.baluchon)!, baluchon: undefined } as unknown as S.Stock;
    expect([saisissable(m, sac, 'tissu', false), saisissable(m, sac, 'pain', true), saisissable(m, sac, 'outils', false)]).toEqual([true, false, false]);
  });
});

describe('dehors', () => {
  it('le bois du bûcher est sec : le feu voisin en brûle moins', () => {
    const brule = (bois: number, roles = true): number => S.avancer(maison([], { jour: 40, roles, dehors: [['bucher', 12, 3]], dans: { bucher: { bois } } }), 3).simulation!.bilan.brule.bois ?? 0;
    expect(brule(10) / brule(0)).toBeCloseTo(1 - BOIS_SEC.part, 5);
    expect(brule(10, false)).toBeCloseTo(brule(0), 6);
    const e = maison([], { dehors: [['bucher', 12, 3]], dans: { bucher: { bois: 5 } } });
    expect(boisSec(ouvrir(e), { x: 5000, y: 5000 })).toBe(0);
  });
  it('un jour de pluie, le foin à découvert se perd trois fois plus vite ; dans la meule, non', () => {
    const m = ouvrir(maison([]));
    expect([mouille(m, 'fourrage', true, true), mouille(m, 'fourrage', false, true), mouille(m, 'fourrage', true, false), mouille(m, 'ble', true, true)]).toEqual([FOIN_MOUILLE.fois, 1, 1, 1]);
    expect(mouille(ouvrir(maison([], { repit: true })), 'fourrage', true, true)).toBe(1);
    expect(effetsDuTemps(m).mouille).toBe(false);
  });
  it('des pierres triées, un minerai trié : l’ouvrage va plus vite à côté', () => {
    const e = maison([], { dehors: [['tas_pierres', 12, 3], ['parc_minerai', 14, 9]] });
    const pres = { x: e.exterieurs.find((x) => x.type === 'tas_pierres')!.x, y: e.exterieurs.find((x) => x.type === 'tas_pierres')!.y };
    expect([matiereTriee(ouvrir(e), 'tas_pierres', pres), matiereTriee(ouvrir(e), 'parc_minerai', pres), matiereTriee(ouvrir(e), 'tas_sable', pres)]).toEqual([0.1, 0.15, 0]);
  });
});

describe('le manteau de fourrure', () => {
  it('sur demande seulement : deux fourrures, un cinquième de froid en moins dehors', () => {
    const e0 = maison([], { jour: 40, vivres: { pain: 30, bois: 30, fourrures: 3 } as Contenu });
    const loin = changer(e0, { x: moi(e0).x, y: moi(e0).y + 14 });
    expect(S.lireManteau(e0, moi(e0).id)).toMatchObject({ faisable: true, cout: 2 });
    expect(S.lireManteau(maison([]), moi(e0).id)).toBeNull();
    const e = ok(S.donnerManteau(loin, moi(loin).id)).etat;
    expect(e.simulation!.bilan.utilise.fourrures).toBe(2);
    const gele = (x: EtatJeu): number => moi(S.avancer(besoins(x, { froid: 0.1 }), 5 / 60)).besoins.froid - 0.1;
    expect(gele(e) / gele(loin)).toBeCloseTo(1 - MANTEAU.froid, 5);
    expect(S.donnerManteau(e, moi(e).id)).toMatchObject({ ok: false, raison: expect.stringMatching(/encore bon/) });
    verifierComptes(e);
  });
});
