import { describe, expect, it } from 'vitest';
import { MEUBLES } from '../../src/donnees/meubles';
import type { IdRessource } from '../../src/donnees/ressources';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { postesPres } from '../../src/simulation/cuisine';
import { BAINS, BEAUTE, BOIS_SEC, LITS, SEL, TABLE, TAPIS, VEILLEE } from '../../src/simulation/donnees/roles';
import { ESTIME_HABITS_MAX, HABITS, COIFFES, IDS_HABITS, IDS_PORTABLES, MANTEAU } from '../../src/simulation/donnees/habits';
import { abriDeLHabit, boisDesHabits, abriDehors, estimeDesHabits, santeDeLHabit } from '../../src/simulation/habits';
import { ouvrir } from '../../src/simulation/monde';
import { perteDe } from '../../src/simulation/rangement';
import { boisSec, etudeDe, estimeDesMeubles, matiereTriee, piecesALAbri, posesDe, protegeDuFroid, saisissable, saler, sommeilDuLit, tapisDe } from '../../src/simulation/roles';
import { tracerPiece } from '../modele/outils';
import { ficheDe } from '../../src/jeu/interface/fiches';
import { lignesHabit } from '../../src/jeu/interface/vivres';
import { reservePour } from '../../src/simulation/travaux';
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
    const m = { ...e, simulation: { ...e.simulation!, roles: { depuis: 3, bains: { a: { pas: 5, sain: 1.5 } }, manteaux: { a: 99 }, habits: { a: 'beaux_habits' as const }, veillee: { pas: 4, maisons: ['x'] } } } };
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
  it('aucun lit ne repose moins bien qu’avant ces règles', () => {
    expect(Math.min(...LITS.sommeil)).toBe(1);
    expect(Math.min(...LITS.reveil)).toBe(0);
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
    // Le feu de la maison suffit : pas une bûche de plus qu'avant.
    expect(apres.simulation!.bilan.brule.bois ?? 0).toBe(e.simulation!.bilan.brule.bois ?? 0);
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
  /** Relevé sur la version d'avant ces règles (73ee89d), avec le même pays : jour, quartiers qui restent. */
  const AVANT = [[10, 27.01748862006977], [16, 25.37226336307644], [40, 21.51706815867798], [48, 19.788007830684506]] as const;
  /** Un saloir de trente quartiers, jour après jour. */
  const courbe = (e: EtatJeu, jours = 48): number[] => { const l: number[] = []; for (let j = 0; j < jours; j++) { e = S.avancer(e, 24); l.push(stock(e, 'saloir').contenu.viande ?? 0); } verifierComptes(e); return l; };
  const saloir = (sel: number, o: Options = {}): EtatJeu => maison([['saloir', 6, 3]], { dans: { saloir: { viande: 30, ...(sel && { sel }) } }, vivres: { pain: 200, bois: 60 }, ...o });
  it('sans sel, le saloir garde comme il a toujours gardé, pour toujours ; dans une partie commencée comme dans une neuve', () => {
    const avant = courbe(saloir(0, { roles: false }));
    for (const [jour, q] of AVANT) expect(avant[jour - 1]).toBeCloseTo(q, 6);
    expect(courbe(saloir(0))).toEqual(avant);
    expect(courbe(saloir(0, { repit: true }))).toEqual(avant);
    expect(S.alertes(saloir(0)).filter((a) => a.id === 'sel')).toEqual([]);
  });
  it('avec du sel, moitié plus longtemps ; quand il n’y en a plus, on revient sans à-coup à la durée d’avant', () => {
    const [sans, sale, court] = [courbe(saloir(0)), courbe(saloir(10)), courbe(saloir(0.5))];
    sale.forEach((q, j) => { expect(q).toBeGreaterThan(sans[j]!); expect(court[j]!).toBeGreaterThan(sans[j]!); expect(court[j]!).toBeLessThanOrEqual(q); });
    const perte = (l: number[], j: number): number => 1 - l[j]! / l[j - 1]!;
    for (let j = 1; j < 48; j++) expect(perte(sale, j)).toBeCloseTo(perte(sans, j) / SEL.fois, 9);
    // Un demi-sac dure une semaine ici ; ensuite, la même part chaque jour que sans sel, jamais plus.
    expect(perte(court, 3)).toBeCloseTo(perte(sale, 3), 9);
    for (let j = 10; j < 48; j++) expect(perte(court, j)).toBeCloseTo(perte(sans, j), 9);
  });
  it('le saloir prend un peu de sel chaque jour, et sa fiche dit ce que le sel y change, sans alerte', () => {
    const e = saloir(1);
    const m = ouvrir(e);
    saler(m);
    expect(m.sim.stocks.find((s) => s.id === stock(e, 'saloir').id)!.contenu.sel).toBeCloseTo(1 - 30 * SEL.parJour, 6);
    expect(S.lireSel(e, id(e, 'saloir'))).toBe('Au sel, la viande se garde moitié plus longtemps.');
    const nu = saloir(0);
    expect(S.lireSel(nu, id(nu, 'saloir'))).toBe('Avec du sel, la viande se garde moitié plus longtemps.');
    expect(ficheDe(nu, { meubleId: id(nu, 'saloir') }, {})!.infos!.map((x) => x.texte)).toContain('Avec du sel, la viande se garde moitié plus longtemps.');
    const biere = maison([['tonneau', 6, 3]], { dans: { tonneau: { biere: 4 } } });
    expect(S.lireSel(biere, id(biere, 'tonneau'))).toBeNull();
  });
  it('un panier ou un buffet de décor ne détourne pas la récolte d’un rangement où elle tient mieux ; plein ou absent, il sert', () => {
    const vers = (meubles: readonly Pose[], r: IdRessource, dans: Record<string, Contenu> = {}): string | undefined => {
      const e0 = maison(meubles, { dans });
      // Sans le sac du départ, où rien ne se perd.
      const e = { ...e0, simulation: { ...e0.simulation!, stocks: e0.simulation!.stocks.filter((x) => !x.baluchon) } };
      const p = e.meubles.find((x) => x.type === meubles[0]![0])!;
      const s = reservePour(ouvrir(e), r, 2, M.poseMonde(e, p));
      return e.meubles.find((x) => x.id === s?.objetId)?.type;
    };
    expect(vers([['panier', 4, 3], ['jarre', 7, 5]], 'fruits')).toBe('jarre');
    expect(vers([['panier', 4, 3], ['jarre', 7, 5]], 'fruits', { jarre: { fruits: 500 } })).toBe('panier');
    expect(vers([['buffet', 4, 0.5], ['cellier', 6.8, 0.5]], 'fromage')).toBe('cellier');
    expect(vers([['tonneau', 4, 3], ['saloir', 7, 5]], 'viande')).toBe('tonneau');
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
  it('le foin par terre ne se perd pas plus vite qu’avant, sous la pluie non plus ; la meule le garde quatre ans', () => {
    const perd = (roles: boolean, jour: number): number[] => {
      const e = ok(S.activerMeteo(maison([], { roles, jour, dehors: [['meule_foin', 13, 4]], dans: { meule_foin: { fourrage: 20 } } }))).etat;
      const m = ouvrir(e);
      const tas = { ...stock(e, 'meule_foin'), id: 'tas', genre: 'sol', objetId: undefined } as unknown as S.Stock;
      return [perteDe(m, tas, 'fourrage'), perteDe(m, stock(e, 'meule_foin'), 'fourrage')];
    };
    for (let jour = 0; jour < 48; jour++) expect(perd(true, jour)).toEqual([1 / 50, 1 / 192]);
    expect(perd(false, 10)).toEqual([1 / 50, 1 / 192]);
  });
  it('des pierres triées, un minerai trié : l’ouvrage va plus vite à côté', () => {
    const e = maison([], { dehors: [['tas_pierres', 12, 3], ['parc_minerai', 14, 9]] });
    const pres = { x: e.exterieurs.find((x) => x.type === 'tas_pierres')!.x, y: e.exterieurs.find((x) => x.type === 'tas_pierres')!.y };
    expect([matiereTriee(ouvrir(e), 'tas_pierres', pres), matiereTriee(ouvrir(e), 'parc_minerai', pres), matiereTriee(ouvrir(e), 'tas_sable', pres)]).toEqual([0.1, 0.15, 0]);
  });
});

describe('le manteau de fourrure', () => {
  it('cousu ailleurs, puis mis : un cinquième de froid en moins dehors ; il ne se fait plus en le mettant', () => {
    const e0 = maison([], { jour: 40, vivres: { pain: 30, bois: 30, fourrures: 3, manteaux: 1 } as Contenu });
    const loin = changer(e0, { x: moi(e0).x, y: moi(e0).y + 14 });
    const place = (e: EtatJeu, p: S.Place = 'manteau'): S.VuePlace => S.lirePlaces(e, moi(e).id)!.places.find((x) => x.place === p)!;
    expect(place(e0)).toMatchObject({ nom: 'Manteau', offres: [{ objet: 'manteaux', nom: 'Un manteau de fourrure', la: 1, froid: MANTEAU.froid }] });
    const fourrures = maison([], { vivres: { fourrures: 3 } as Contenu });
    expect(place(fourrures).offres).toEqual([]);
    expect(S.mettreSurLui(fourrures, moi(fourrures).id, 'manteaux')).toMatchObject({ ok: false, raison: expect.stringMatching(/pas de manteau de fourrure en réserve/) });
    const e = ok(S.mettreSurLui(loin, moi(loin).id, 'manteaux')).etat;
    expect([e.simulation!.bilan.utilise.fourrures, e.simulation!.bilan.utilise.manteaux]).toEqual([undefined, 1]);
    const gele = (x: EtatJeu): number => moi(S.avancer(besoins(x, { froid: 0.1 }), 5 / 60)).besoins.froid - 0.1;
    expect(gele(e) / gele(loin)).toBeCloseTo(1 - MANTEAU.froid, 5);
    expect(S.mettreSurLui(e, moi(e).id, 'manteaux')).toMatchObject({ ok: false, raison: expect.stringMatching(/déjà/) });
    const sans = ok(S.enlever(e, moi(e).id, 'manteau')).etat;
    expect([place(e).porte?.objet, place(sans).porte, place(sans).offres[0]!.la, S.quantiteDe(sans, 'manteaux')]).toEqual(['manteaux', undefined, 1, 1]);
    expect(S.enlever(sans, moi(e).id, 'manteau')).toMatchObject({ ok: false, raison: 'Il n’y a rien à enlever.' });
    verifierComptes(e);
    verifierComptes(sans);
  });
  it('une ancienne partie : un manteau qui sert encore devient celui que l’on porte, un manteau usé disparaît ; une seule fois', () => {
    const e = maison([]);
    const qui = moi(e).id;
    const { pas } = e.simulation!;
    const avec = (fin: number): EtatJeu => ok(S.activerRoles({ ...e, simulation: { ...e.simulation!, roles: { depuis: 0, manteaux: { [qui]: fin, parti: fin } } } })).etat;
    const bon = avec(pas + 1440);
    expect(bon.simulation!.roles).toEqual({ depuis: 0, fourres: { [qui]: 'manteaux' }, dons: { manteaux: 1 } });
    expect(abriDehors(ouvrir(bon), qui)).toBeCloseTo(MANTEAU.froid);
    expect([bon.simulation!.bilan.depart.manteaux, bon.simulation!.bilan.utilise.manteaux]).toEqual([1, 1]);
    expect(ok(S.activerRoles(bon)).etat).toBe(bon);
    expect(avec(pas - 1).simulation!.roles).toEqual({ depuis: 0 });
    verifierComptes(ok(S.enlever(bon, qui, 'manteau')).etat);
  });
});

describe('les six places', () => {
  it('une chose par place ; tout s’additionne, se relit et s’enlève ; et ce qui est porté n’est plus à vendre', () => {
    const tout = Object.fromEntries(IDS_PORTABLES.map((o) => [o, 1])) as Contenu;
    let e = maison([['coffre', 3, 0.6]], { jour: 40, vivres: { pain: 30, bois: 30, ...tout } as Contenu });
    const qui = moi(e).id;
    const nu = S.lirePlaces(e, qui)!;
    expect(nu.places.map((p) => [p.nom, p.offres.length])).toEqual([['Tête', 6], ['Cou', 3], ['Habit', 7], ['Manteau', 1], ['Poignet', 4], ['Doigt', 4]]);
    expect([nu.froid, nu.estime]).toEqual([0, 0]);
    for (const o of ['capuchons', 'chaperons', 'beaux_habits', 'manteaux'] as const) e = ok(S.mettreSurLui(e, qui, o)).etat;
    const v = S.lirePlaces(e, qui)!;
    expect(v.places.flatMap((p) => p.porte?.objet ?? [])).toEqual(['chaperons', 'beaux_habits', 'manteaux']);
    expect(v.froid).toBeCloseTo(1 - 0.96 * 0.9 * 0.8, 9);
    expect(v.estime).toBe(HABITS.beaux_habits.estime);
    // Le capuchon remplacé est de retour ; le reste n'est dans aucune réserve : rien à vendre, à offrir, ni à donner en dot.
    expect(S.quantiteDe(e, 'capuchons')).toBe(1);
    for (const o of ['chaperons', 'beaux_habits', 'manteaux'] as const) expect(S.quantiteDe(e, o), o).toBe(0);
    const relu = M.deserialiser(M.serialiser(e));
    expect(relu.ok && relu.etat.simulation!.roles).toEqual(e.simulation!.roles);
    for (const p of ['tete', 'habit', 'manteau'] as const) e = ok(S.enlever(e, qui, p)).etat;
    expect(S.lirePlaces(e, qui)).toEqual(nu);
    expect(S.enlever(e, qui, 'cou')).toMatchObject({ ok: false });
    verifierComptes(e);
  });
  it('la coiffe et le manteau comptent dehors, pas sous un toit', () => {
    const e = maison([], { jour: 40, vivres: { pain: 30, bois: 30, capuchons: 1 } as Contenu });
    const mis = ok(S.mettreSurLui(e, moi(e).id, 'capuchons')).etat;
    expect(abriDehors(ouvrir(mis), moi(e).id)).toBeCloseTo(COIFFES.capuchons.froid, 9);
    expect(abriDeLHabit(ouvrir(mis), moi(e).id)).toBe(0);
  });
});

describe('les habits', () => {
  const vivres = { pain: 30, bois: 30, ...Object.fromEntries(IDS_HABITS.map((h) => [h, 1])) } as Contenu;
  const froid = (x: EtatJeu): number => moi(S.avancer(besoins(x, { froid: 0.1 }), 5 / 60)).besoins.froid - 0.1;
  const dehors = (e: EtatJeu): EtatJeu => changer(e, { x: moi(e).x, y: moi(e).y + 14 });
  it('ce qu’on enlève va là où il se range ; sans place, dans les bras ; et il reste entier', () => {
    const ici = { pain: 30, bois: 30, beaux_habits: 1 } as Contenu;
    const [avec, sans] = [maison([['coffre', 3, 0.6]], { vivres: ici }), maison([], { vivres: ici })];
    const ote = (e: EtatJeu): ReturnType<typeof S.enlever> => S.enlever(ok(S.mettreSurLui(e, moi(e).id, 'beaux_habits')).etat, moi(e).id, 'habit');
    const range = ok(ote(avec));
    const coffre = range.etat.simulation!.stocks.find((x) => x.objetId === id(avec, 'coffre'))!;
    expect([coffre.contenu.beaux_habits, moi(range.etat).porte]).toEqual([1, {}]);
    expect(range.avis).toBe('Tu enlèves un habit de bourgeois. C’est retourné en réserve.');
    const bras = ok(ote(sans));
    expect(moi(bras.etat).porte).toEqual({ beaux_habits: 1 });
    expect(bras.avis).toMatch(/dans tes bras/);
    for (const e of [range.etat, bras.etat]) { verifierComptes(e); expect(e.simulation!.roles!.habits).toEqual({}); }
    // Un jour plus tard, rien ne s'est perdu.
    const demain = S.avancer(bras.etat, 24);
    verifierComptes(demain);
    expect(S.quantiteDe(demain, 'beaux_habits')).toBe(1);
  });
  it('chacun arrête sa part du froid, dehors, et s’ajoute au manteau', () => {
    const nu = dehors(maison([], { jour: 40, vivres: { ...vivres, manteaux: 1 } }));
    for (const h of IDS_HABITS) expect(froid(ok(S.mettreSurLui(nu, moi(nu).id, h)).etat) / froid(nu), h).toBeCloseTo(1 - HABITS[h].froid, 5);
    const deux = ok(S.mettreSurLui(ok(S.mettreSurLui(nu, moi(nu).id, 'habits_chauds')).etat, moi(nu).id, 'manteaux')).etat;
    expect(froid(deux) / froid(nu)).toBeCloseTo((1 - HABITS.habits_chauds.froid) * (1 - MANTEAU.froid), 5);
  });
  it('en changer range celui d’avant, entier ; sans place, il reste dans les bras ; l’on ne donne pas ce que l’on n’a pas', () => {
    const e0 = maison([], { vivres });
    const id0 = moi(e0).id;
    expect(S.lireHabits(e0, id0)).toEqual({ offres: IDS_HABITS.map((habit) => ({ habit, la: 1 })) });
    const un = ok(S.mettreSurLui(e0, id0, 'vetements')).etat;
    expect(un.simulation!.bilan.utilise.vetements).toBe(1);
    const r = ok(S.mettreSurLui(un, id0, 'beaux_habits'));
    expect(r.avis).toMatch(/^Tu portes maintenant un habit de bourgeois\. Ce qu’il y avait avant est /);
    expect(S.quantiteDe(r.etat, 'vetements')).toBe(1);
    expect(S.lireHabits(r.etat, id0)).toMatchObject({ porte: 'beaux_habits', offres: IDS_HABITS.filter((h) => h !== 'beaux_habits').map((habit) => ({ habit, la: 1 })) });
    verifierComptes(r.etat);
    expect(S.mettreSurLui(r.etat, id0, 'beaux_habits')).toMatchObject({ ok: false, raison: expect.stringMatching(/déjà/) });
    expect(S.mettreSurLui(maison([]), id0, 'habits_chauds')).toMatchObject({ ok: false, raison: expect.stringMatching(/pas d’habit chaud en réserve/) });
    // Il ne s'use pas : un an plus tard, il est toujours là, et se relit.
    const plusTard = M.deserialiser(M.serialiser(S.avancer(r.etat, 48)));
    expect(plusTard.ok && plusTard.etat.simulation!.roles!.habits).toEqual({ [id0]: 'beaux_habits' });
  });
  it('le feu brûle moins de bois, à proportion de ceux qui dorment là ; le rhume attend ; l’estime a un plafond', () => {
    const e0 = maison([['lit_planches', 6, 2.5]], { jour: 40, vivres });
    const au = changer(e0, { lit: id(e0, 'lit_planches') });
    const chaud = ok(S.mettreSurLui(au, moi(au).id, 'habits_chauds')).etat;
    const chez = au.maisons[0]!.id;
    expect(boisDesHabits(ouvrir(au), chez)).toBe(0);
    expect(boisDesHabits(ouvrir(chaud), chez)).toBeCloseTo(HABITS.habits_chauds.bois, 9);
    const brule = (e: EtatJeu): number => S.avancer(e, 1).simulation!.bilan.brule.bois ?? 0;
    expect(brule(au)).toBeGreaterThan(0);
    expect(brule(chaud) / brule(au)).toBeCloseTo(1 - HABITS.habits_chauds.bois, 5);
    expect([santeDeLHabit(ouvrir(au), moi(au).id), santeDeLHabit(ouvrir(chaud), moi(au).id)]).toEqual([1, HABITS.habits_chauds.sain]);
    // Un second, sans habit, qui dort là : la moitié.
    const s = chaud.simulation!;
    const deux = { ...chaud, simulation: { ...s, personnes: [...s.personnes, { ...moi(chaud), id: 'autre', statut: 'solde' as const }] } };
    expect(boisDesHabits(ouvrir(deux), chez)).toBeCloseTo(HABITS.habits_chauds.bois / 2, 9);
    const foule = Array.from({ length: 9 }, (_, i) => ({ ...moi(chaud), id: `p${i}`, statut: 'solde' as const }));
    const beaux = { ...chaud, simulation: { ...s, personnes: foule, roles: { ...s.roles!, habits: Object.fromEntries(foule.map((p) => [p.id, 'beaux_habits' as const])) } } };
    expect(estimeDesHabits(ouvrir(beaux))).toBe(ESTIME_HABITS_MAX);
    expect(estimeDesHabits(ouvrir(chaud))).toBe(0);
  });
  it('la fiche le propose quand il y en a, et n’en dit rien sinon', () => {
    expect(S.lireHabits(maison([]), moi(maison([])).id)).toBeNull();
    const e = maison([], { vivres });
    const [l] = lignesHabit(e, moi(e).id);
    expect(l).toMatchObject({ id: 'habit:vetements', nom: 'Vêtements', bouton: 'Mettre', sorte: 'proposee', court: '1 en réserve' });
    const r = ok(l!.ordre!(e) as ReturnType<typeof S.mettreSurLui>).etat;
    expect(lignesHabit(r, moi(e).id).map((x) => [x.nom, x.sorte])).toEqual([['Vêtements', 'etat'], ...['Habit de paysan libre', 'Habit chaud', 'Habit de gens de métier', 'Habit de bourgeois', 'Habit de petite noblesse', 'Habit de haute noblesse'].map((n) => [n, 'proposee'])]);
    expect(lignesHabit(maison([]), moi(e).id)).toEqual([]);
  });
});

describe('les tapis', () => {
  const lit: Pose = ['lit_planches', 6.8, 1.6];
  const chez = (tapis: readonly Pose[], o: Options = {}): EtatJeu => { const e = maison([lit, ...tapis], { jour: 40, ...o }); return changer(e, { lit: id(e, 'lit_planches') }); };
  const sorte = (e: EtatJeu) => tapisDe(ouvrir(e), e.maisons[0]!.id);
  const [noue, grand]: Pose[] = [['tapis_noue', 4, 3.4], ['tapis_haute_laine', 4, 3.4]];
  it('le plus beau de la maison compte seul ; une carpette ne chauffe rien ; sans les rôles, rien', () => {
    expect(sorte(chez([]))).toBeUndefined();
    expect(sorte(chez([['tapis', 4, 3.4]]))).toBe(TAPIS.tapis);
    expect(sorte(chez([noue!, grand!, ['tapis', 4, 3]]))).toBe(TAPIS.tapis_haute_laine);
    const petit = chez([['tapis', 4, 3.4]]);
    expect(sorte({ ...petit, meubles: petit.meubles.map((f) => (f.type === 'tapis' ? { ...f, l: 1, h: 1 } : f)) })).toBeUndefined();
    expect(sorte(chez([noue!], { roles: false }))).toBeUndefined();
  });
  it('du plus simple au plus riche, chacun fait mieux ; sa notice dit les nombres des règles', () => {
    const l = Object.entries(TAPIS);
    for (const k of ['bois', 'froid', 'entrain'] as const) expect(l.map(([, t]) => t[k])).toEqual([...l.map(([, t]) => t[k])].sort((a, b) => a - b));
    for (const [type, t] of l) for (const x of [t.bois, t.froid, t.entrain]) expect(MEUBLES[type]!.utilite, type).toContain(`${String(Math.round(x * 1000) / 10).replace('.', ',')} %`.replace(' ', ' '));
  });
  it('le feu brûle moins de bois, et sans feu le froid mord moins', () => {
    const [nu, avecTapis] = [chez([]), chez([grand!])];
    const brule = (e: EtatJeu): number => S.avancer(e, 1).simulation!.bilan.brule.bois ?? 0;
    expect(brule(nu)).toBeGreaterThan(0);
    expect(brule(avecTapis) / brule(nu)).toBeCloseTo(1 - TAPIS.tapis_haute_laine.bois, 5);
    const eteint = (e: EtatJeu): EtatJeu => besoins({ ...e, simulation: { ...e.simulation!, stocks: e.simulation!.stocks.map((s) => ({ ...s, contenu: { pain: s.genre === 'foyer' ? 0 : 5 } })) } }, { froid: 0.1 });
    const pris = (e: EtatJeu): number => moi(S.avancer(eteint(e), 5 / 60)).besoins.froid - 0.1;
    expect(pris(nu)).toBeGreaterThan(0);
    expect(pris(avecTapis) / pris(nu)).toBeCloseTo(1 - TAPIS.tapis_haute_laine.froid, 5);
  });
  it('à la veillée, un peu d’entrain, sans que l’on parle de musique', () => {
    const soir = (t: readonly Pose[]): EtatJeu => S.avancer(changer(besoins(chez(t, { heure: 18.5 }), { faim: 0 }), { moral: 0.5 }), 1);
    const [nu, noueE] = [soir([]), soir([noue!])];
    expect(moi(noueE).moral - moi(nu).moral).toBeCloseTo(TAPIS.tapis_noue.entrain, 5);
    expect(noueE.simulation!.roles!.veillee).toBeUndefined();
  });
  it('on marche dessus, et l’on y pose une table', () => {
    const e = chez([noue!, ['table_bois', 4, 3.4]]);
    expect(e.meubles.filter((f) => f.type === 'tapis_noue' || f.type === 'table_bois')).toHaveLength(2);
    const sur = chez([noue!]);
    const g = S.allerA(changer(sur, { x: moi(sur).x, y: moi(sur).y + 1.4 }), { x: moi(sur).x, y: moi(sur).y - 0.6 });
    expect(ok(g).atteint).toBe(true);
  });
});
