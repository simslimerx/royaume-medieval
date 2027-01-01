import { describe, expect, it } from 'vitest';
import type { IdRessource } from '../../src/donnees/ressources';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { trouverHalte } from '../../src/simulation/commerce';
import { boire, essayerRecette } from '../../src/simulation/cuisine';
import { effetIci } from '../../src/simulation/effets';
import { fermer, ouvrir } from '../../src/simulation/monde';
import { reserveConseillee } from '../../src/simulation/stocks';
import { tracerPiece } from '../modele/outils';
import { avec, brancher, ok, pret, rect } from './joueur';

/** Les avantages des douze meubles, un par un : la même maison, avec et sans. */
brancher();
S.lecturesSeveres(true);
const VIVRES: Partial<Record<IdRessource, number>> = { bois: 30, legumes: 40, viande: 10, pain: 20 };
interface Options { feu?: string; cultures?: boolean; jour?: number; heure?: number; dans?: Partial<Record<string, Partial<Record<IdRessource, number>>>>; ailleurs?: boolean }
/** Une maison de 8 m sur 6, son feu contre le mur du fond, les meubles autour, le joueur au milieu. */
function maison(meubles: readonly string[], { feu = 'atre_pierre', cultures = false, jour = 40, heure = 10, dans = {}, ailleurs = false }: Options = {}): EtatJeu {
  const { e: e0, d } = avec();
  let e = ok(tracerPiece(e0, { x: d.x + 16, y: d.y + 14 }, { x: d.x + 24, y: d.y + 20 })).etat;
  e = ok(M.poserOuvertureAuPoint(e, 'porte', { x: d.x + 20, y: d.y + 20 }, 1, undefined, 'porte_planches')).etat;
  e = ok(M.poserMeuble(e, { type: feu, point: { x: d.x + 18, y: d.y + 15 }, angle: 0 })).etat;
  for (const [i, type] of meubles.entries()) {
    const places = ailleurs ? [{ x: 23.2, y: 19 }] : [{ x: 19.7, y: 14.9 }, { x: 20.9, y: 14.9 }, { x: 16.8, y: 16.6 }, { x: 18.5, y: 16.8 }, { x: 19.6, y: 16.2 }, { x: 22, y: 15 }];
    const r = places.map((p) => M.poserMeuble(e, { type, point: { x: d.x + p.x, y: d.y + p.y }, angle: 0 })).find((x) => x.ok);
    if (!r?.ok) throw new Error(`${type} ne se pose pas (${i})`);
    e = r.etat;
  }
  e = pret(e);
  if (cultures) e = ok(S.activerCultures(e)).etat;
  const s = e.simulation!;
  const type = (id: string | undefined): string => e.meubles.find((f) => f.id === id)?.type ?? '';
  const stocks = s.stocks.map((x) => (x.genre === 'foyer' ? { ...x, contenu: { bois: 8 } } : x.baluchon ? { ...x, x: d.x + 20, y: d.y + 18, contenu: VIVRES } : { ...x, contenu: dans[type(x.objetId)] ?? {} }));
  const legumes = 40;
  return { ...e, horloge: { ...e.horloge, jour, heure }, simulation: { ...s, stocks, personnes: s.personnes.map((p) => ({ ...p, x: d.x + 20, y: d.y + 17, ordres: [], autonome: false })), ...(s.cuisine && { cuisine: { ...s.cuisine, vu: { ble: 0, legumes }, garde: { herbes: 10 } } }) } };
}
const moi = (e: EtatJeu) => e.simulation!.personnes[0]!;
const changer = (e: EtatJeu, o: (p: S.Personne) => S.Personne): EtatJeu => ({ ...e, simulation: { ...e.simulation!, personnes: e.simulation!.personnes.map(o) } });
const besoins = (e: EtatJeu, b: Partial<S.Personne['besoins']>): EtatJeu => changer(e, (p) => ({ ...p, besoins: { ...p.besoins, ...b } }));
const maisonId = (e: EtatJeu): string => e.maisons[0]!.id;

describe('au feu et dans la maison', () => {
  it('garde-feu : quinze pour cent de bois en moins, dans la même maison seulement', () => {
    const brule = (e: EtatJeu): number => S.avancer(e, 3).simulation!.bilan.brule.bois ?? 0;
    const sans = brule(maison([]));
    expect(sans).toBeGreaterThan(0.2);
    expect(brule(maison(['garde_feu'])) / sans).toBeCloseTo(0.85, 5);
    expect(brule(maison(['garde_feu'], { ailleurs: true }))).toBeCloseTo(sans, 6);
    const e = maison(['garde_feu']);
    const f = e.meubles.find((x) => x.type === 'garde_feu')!;
    expect(effetIci(e, 'epargne_bois', M.poseMonde(e, f), 'une-autre')).toBe(0);
  });
  it('deux garde-feu pareils ne comptent qu’une fois', () => {
    const e = maison(['garde_feu', 'garde_feu']);
    expect(effetIci(e, 'epargne_bois', M.poseMonde(e, e.meubles[1]!), maisonId(e))).toBe(0.15);
  });
  it('cheminée de calcaire : un quart de chaleur en plus', () => {
    const rechauffe = (feu: string): number => { const e = besoins(maison([], { feu, jour: 42 }), { froid: 0.7 }); return 0.7 - moi(S.avancer(e, 0.5)).besoins.froid; };
    expect(rechauffe('cheminee_calcaire') / rechauffe('atre_pierre')).toBeCloseTo(1.25, 2);
  });
  it('miroir d’argent : trois points d’entrain au réveil', () => {
    const matin = (l: string[]): number => {
      let e = maison(l, { jour: 20, heure: 5 });
      e = changer(e, (p) => ({ ...p, moral: 0.5, besoins: { faim: 0, sommeil: 0.1, froid: 0, repos: 0 }, activite: { genre: 'dormir', etape: 'faire', vers: maisonId(e) } }));
      e = S.avancer(e, 2.5);
      expect(moi(e).activite.genre).not.toBe('dormir');
      return moi(e).moral;
    };
    expect(matin(['miroir_argent']) - matin([])).toBeCloseTo(0.03, 5);
  });
  it('aiguière d’argent : on guérit un dixième plus vite', () => {
    const guerit = (l: string[]): number => { const e = changer(maison(l, { jour: 20 }), (p) => ({ ...p, sante: 0.5 })); return moi(S.avancer(e, 1)).sante - 0.5; };
    expect(guerit(['aiguiere_argent']) / guerit([])).toBeCloseTo(1.1, 3);
  });
});

describe('à table', () => {
  /** L'entrain juste après un repas pris près du sac, au milieu de la pièce. */
  const repas = (l: string[], dans: Options['dans'] = {}): { moral: number; e: EtatJeu } => {
    let e = changer(besoins(maison(l, { jour: 20, heure: 12, dans }), { faim: 0.35 }), (p) => ({ ...p, moral: 0.3 }));
    for (let i = 0; i < 180 && !(moi(e).activite.genre === 'manger' && moi(e).activite.etape === 'faire'); i++) e = S.avancer(e, 1 / 60);
    expect(moi(e).activite.genre).toBe('manger');
    return { moral: moi(e).moral, e };
  };
  it('pichets d’étain : un verre, et deux points d’entrain ; vides, rien', () => {
    const sans = repas([]).moral;
    const plein = repas(['pichets_etain'], { pichets_etain: { biere: 2 } });
    expect(plein.moral - sans).toBeCloseTo(0.02, 5);
    expect(plein.e.simulation!.bilan.mange.biere).toBeCloseTo(0.05, 6);
    expect(repas(['pichets_etain']).moral).toBeCloseTo(sans, 6);
  });
  it('les pichets du joueur : ses gens n’y boivent pas ; en commun, chacun son verre', () => {
    const e = ok(S.activerTerres(maison(['pichets_etain'], { dans: { pichets_etain: { biere: 2 } } }))).etat;
    const c = M.poseMonde(e, e.meubles.find((f) => f.type === 'pichets_etain')!);
    const cases = [-1, 0, 1].flatMap((y) => [-1, 0, 1].map((x) => ({ x: Math.floor(c.x) + x, y: Math.floor(c.y) + y })));
    const verre = (x: EtatJeu, qui: Partial<S.Personne>): number => { const m = ouvrir(x); return boire(m, { ...moi(x), ...qui }); };
    const ouvrier: Partial<S.Personne> = { id: 'ouvrier-0', statut: 'solde', contrat: {} as never };
    const prive = ok(S.peindreTerre(e, { sorte: 'personnelle', a: S.ID_JOUEUR, cases })).etat;
    expect([verre(e, ouvrier) > 0, verre(prive, ouvrier), verre(prive, {}) > 0]).toEqual([true, 0, true]);
  });
  it('vaisselier d’étain : le repas a meilleur goût', () => {
    const sans = repas([]).moral;
    const avecLui = repas(['vaisselier_etain']).moral;
    expect(avecLui).toBeGreaterThan(sans + 0.001);
    expect(avecLui).toBeLessThan(sans + 0.01);
  });
});

describe('à la cuisine (activerCultures)', () => {
  const plat = (l: string[], id: S.IdRecette = 'soupe') => {
    const e = maison(l, { cultures: true, jour: 20 });
    const m = ouvrir(e);
    if (id === 'ragout') m.sim.cuisine = { ...m.sim.cuisine!, cuisiniers: { [moi(e).id]: 1 } };
    const r = essayerRecette(m, m.sim.personnes[0]!, id, 4);
    if ('raison' in r) throw new Error(r.raison);
    return r;
  };
  const total = (r: ReturnType<typeof plat>, i: string): number => r.prises.find((x) => x.ingredient === i)?.quantite ?? 0;
  it('chaudron de cuivre : un dixième de rations en plus des mêmes légumes', () => {
    expect(plat([]).prises[0]!.quantite / plat(['chaudron_cuivre']).prises[0]!.quantite).toBeCloseTo(1.1, 6);
  });
  it('mortier de bronze : moitié moins d’herbes, et autant du reste', () => {
    const [sans, avecLui] = [plat([], 'ragout'), plat(['mortier_bronze'], 'ragout')];
    expect(total(avecLui, 'herbes') / total(sans, 'herbes')).toBeCloseTo(0.5, 6);
    expect(total(avecLui, 'viande')).toBeCloseTo(total(sans, 'viande'), 6);
  });
  it('évier et coutellerie : un quart de temps gagné à eux deux', () => {
    const sans = plat([]).heures;
    expect(plat(['evier_gres']).heures / sans).toBeCloseTo(0.9, 6);
    expect(plat(['coutellerie_acier']).heures / sans).toBeCloseTo(0.85, 6);
    expect(plat(['evier_gres', 'coutellerie_acier']).heures / sans).toBeCloseTo(0.75, 6);
  });
  it('nef de table et cheminée sculptée : du prestige', () => {
    expect(S.cuisineDuJour(maison([], { cultures: true }))!.prestige).toBe(0);
    expect(S.cuisineDuJour(maison(['nef_or'], { cultures: true }))!.prestige).toBeCloseTo(0.1, 6);
    expect(S.cuisineDuJour(maison(['nef_or'], { cultures: true, feu: 'cheminee_calcaire' }))!.prestige).toBeCloseTo(0.13, 6);
  });
});

it('le conseil de rangement : ce qui est fait pour garder, jamais un ornement', () => {
  expect(reserveConseillee('vetements')).toBe('une perche à peaux');
  expect(reserveConseillee('poterie')).toBe('une caisse');
  expect(reserveConseillee('sel')).toBe('un saloir');
  expect(reserveConseillee('teinture')).toBe('une perche à peaux');
  expect(reserveConseillee('bijoux')).toBe('un coffre');
  // Rien n'est fait pour elles : une case, où l'on met ce que l'on veut.
  expect(reserveConseillee('tuiles')).toBe('une aire de dépôt');
});

describe('la halte du marchand dans un pays dense', () => {
  /** Des champs partout à moins de `rayon` m du joueur, sauf un trou de `trou` cases à cet endroit. */
  const dense = (rayon: number, trou?: { x: number; y: number; l: number; h: number }) => {
    const { e, d } = avec();
    const m = ouvrir(e);
    const o = { x: d.x + 20.5, y: d.y + 20.5 };
    const cases = rect(Math.floor(o.x) - rayon, Math.floor(o.y) - rayon, 2 * rayon, 2 * rayon).filter((c) => !trou || c.x < o.x + trou.x || c.x >= o.x + trou.x + trou.l || c.y < o.y + trou.y || c.y >= o.y + trou.y + trou.h);
    m.sim.parcelles = [{ id: 'p', culture: 'ble', priorite: 2, cases } as unknown as S.Parcelle];
    return { m, o, e };
  };
  it('à vingt mètres s’il le faut, puis la toile seule', () => {
    const loin = dense(17);
    const r = trouverHalte(loin.m, loin.o)!;
    expect(r.reduite).toBeUndefined();
    expect(Math.hypot(r.halte.x - loin.o.x, r.halte.y - loin.o.y)).toBeGreaterThan(14);
    let toile: ReturnType<typeof trouverHalte> = null;
    for (const [x, y] of [[4, 4], [-8, 4], [4, -8], [-8, -8], [8, 0]]) toile ??= ((q) => trouverHalte(q.m, q.o))(dense(40, { x: x!, y: y!, l: 4, h: 4 }));
    expect(toile).toMatchObject({ reduite: true });
    const rien = dense(40);
    expect(trouverHalte(rien.m, rien.o)).toBeNull();
    expect(fermer(ouvrir(rien.e))).toBe(rien.e);
  });
});
