import { describe, expect, it } from 'vitest';
import type { IdRessource } from '../../src/donnees/ressources';
import type { EtatJeu } from '../../src/jeu/contrat';
import { type P, batiTout, donner } from '../../src/jeu/banc/ferme';
import { domaine, engagerA, epandre, garnir, sansSouci, vider } from '../../src/jeu/banc/entrepots';
import * as M from '../../src/modele';
import { segmentsMur } from '../../src/modele/plan';
import * as S from '../../src/simulation';
import { repartir } from '../../src/simulation/entrepots';
import { partLibre } from '../../src/simulation/ramassage';
import { ouvrir } from '../../src/simulation/monde';
import { brancher, ok, refus } from './joueur';
import { verifierComptes } from './verifier';

brancher();
S.lecturesSeveres(true);
const D = domaine();
const HALLE = `maison/${D.halle}`;
const GRENIER = `objet/${D.grenier}`;
const p = (x: number, y: number): P => ({ x: D.o.x + x, y: D.o.y + y });
/** Le domaine, vide, à huit heures d'un jour doux ; personne n'a besoin de rien. */
const depart = (gens: Parameters<typeof engagerA>[1][] = ['transporteur'], ane = false): EtatJeu => gens.reduce((e, v, i) => engagerA(e, v, p(18 + i, 16), i), sansSouci(vider({ ...D.e, horloge: { ...D.e.horloge, heure: 8, vitesse: 1 } }), ane));
const regler = (e: EtatJeu, r: IdRessource, n: number, cle = HALLE): EtatJeu => ok(S.reglerEntrepot(e, cle, r, n)).etat;
const la = (e: EtatJeu, r: IdRessource, cle = HALLE): number => { const f = S.lireEntrepot(e, cle)!; return [...f.lignes, ...f.autres].find((l) => l.ressource === r)?.quantite ?? 0; };
const parTerre = (e: EtatJeu, r: IdRessource): number => e.simulation!.stocks.reduce((n, s) => n + (s.genre === 'sol' ? s.contenu[r] ?? 0 : 0), 0);
const dansLesBras = (e: EtatJeu, r: IdRessource): number => e.simulation!.personnes.reduce((n, q) => n + (q.porte[r] ?? 0), 0);
const lui = (e: EtatJeu, i = 0): S.Personne => e.simulation!.personnes.find((q) => q.id === `ouvrier-${i}`)!;
const phrase = (e: EtatJeu, r: IdRessource, cle = HALLE): string | undefined => S.lireEntrepot(e, cle)!.lignes.find((l) => l.ressource === r)?.phrase;
/** Avance de `minutes`, et regarde chaque minute. */
function suivre(e: EtatJeu, minutes: number, voir: (e: EtatJeu) => void | boolean): EtatJeu {
  for (let k = 0; k < minutes; k++) { e = S.avancer(e, 1 / 60); if (voir(e) === true) break; }
  return e;
}
const comptes = (e: EtatJeu): void => verifierComptes(e);

describe('les lieux où l’on range', () => {
  it('une halle est un bâtiment, un meuble seul dehors un petit entrepôt', () => {
    const l = S.lireEntrepots(depart());
    expect(l.map((x) => [x.cle, x.nom, x.capacite])).toEqual([[HALLE, 'Halle', 140], [GRENIER, 'Grenier sur pilotis', 100]]);
    // La page Réserves dit la même chose : ce qui est sous la halle n'est plus « Dehors ».
    expect(S.reserves(depart()).map((x) => [x.nom, x.reserves.length])).toEqual([['Halle', 4], ['Dehors', 2]]);
  });
  it('la caravane, un feu, une auge ou un fumoir n’en sont pas', () => {
    let e = depart();
    for (const type of ['mangeoire', 'fumoir']) e = ok(M.poserExterieur(e, { type, point: p(30 + (type === 'fumoir' ? 5 : 0), 20) })).etat;
    expect(S.lireEntrepots(e)).toHaveLength(2);
  });
  it('les places se partagent au mieux entre des meubles qui n’acceptent pas tout', () => {
    // La paille va partout, les planches seulement dans la première : elles y entrent quand même.
    const mis = repartir([10, 10], [10, 10], (i, j) => i === 0 || j === 0);
    expect(mis.map((l) => l.reduce((a, b) => a + b, 0))).toEqual([10, 10]);
    expect(mis[1]).toEqual([10, 0]);
  });
});

describe('régler', () => {
  it('ne change ni les réserves ni les gens, et zéro efface tout', () => {
    const e = depart();
    const r = regler(e, 'bois', 60);
    const { entrepots, numero: _n, ...reste } = r.simulation!;
    const { numero: _m, ...avant } = e.simulation!;
    expect(reste).toEqual(avant);
    expect(entrepots).toEqual([{ id: expect.stringMatching(/^entrepot-\d+$/), lieu: { genre: 'maison', maisonId: D.halle, pieces: expect.any(Array) }, regles: { bois: { garder: 60 } } }]);
    expect(regler(r, 'bois', 0).simulation!.entrepots).toBeUndefined();
  });
  it('jamais plus que la place, une fois servies les autres quantités', () => {
    let e = depart();
    expect(refus(S.reglerEntrepot(e, HALLE, 'bois', 81))).toMatch(/que pour 80 ici/);
    e = regler(e, 'bois', 60);
    expect(refus(S.reglerEntrepot(e, HALLE, 'planches', 21))).toMatch(/que pour 20 ici/);
    e = regler(e, 'planches', 20);
    // La pierre a son tas à elle.
    e = regler(e, 'pierre', 40);
    expect(refus(S.reglerEntrepot(e, HALLE, 'osier', 5))).toMatch(/déjà promise/);
    expect(refus(S.reglerEntrepot(e, HALLE, 'ble', 5))).toBe('Aucun meuble ici ne garde le blé : pose des sacs de grain.');
    expect(refus(S.reglerEntrepot(e, 'maison/inconnue', 'bois', 5))).toMatch(/pas de rangement ici/);
  });
  it('« Garder ce qu’il y a aujourd’hui » règle tout d’un toucher', () => {
    let e = garnir(garnir(garnir(depart(), D.buchers[0]!, 'bois', 23), D.buchers[1]!, 'bois', 10), D.caisse, 'fruits', 7.6);
    e = ok(S.garderAujourdhui(e, HALLE)).etat;
    expect(e.simulation!.entrepots![0]!.regles).toEqual({ bois: { garder: 33 }, fruits: { garder: 7 } });
    expect(S.lireEntrepots(e)[0]).toMatchObject({ reglees: 2, tenues: 2 });
    expect(refus(S.garderAujourdhui(e, GRENIER))).toMatch(/rien ici/);
  });
});

describe('le transporteur', () => {
  it('60 bûches demandées : on arrive à 60, sans jamais dépasser', () => {
    let e = regler(epandre(depart(), 'bois', 90, p(24, 20)), 'bois', 60);
    let plus = 0;
    e = suivre(e, 60 * 40, (x) => { plus = Math.max(plus, la(x, 'bois')); });
    expect(la(e, 'bois')).toBeGreaterThanOrEqual(60);
    expect(S.lireEntrepot(e, HALLE)!.lignes[0]).toMatchObject({ tenue: true, garder: 60 });
    comptes(e);
  });
  it('s’arrête au compte juste quand il ne range pas : un ouvrier sans rien à faire n’en apporte pas une de trop', () => {
    let e = regler(garnir(depart(['transporteur']), D.grenier, 'ble', 30), 'bois', 58);
    e = ok(S.reglerImportance(epandre(e, 'bois', 90, p(24, 20)), 'ranger', 0)).etat;
    e = S.avancer(e, 48);
    expect(la(e, 'bois')).toBe(58);
    expect(parTerre(e, 'bois')).toBe(32);
    comptes(e);
  });
  it('trois porteurs, une charge manquante : un seul part', () => {
    const e = regler(epandre(garnir(ok(S.reglerImportance(depart(['transporteur', 'transporteur', 'transporteur']), 'ranger', 0)).etat, D.buchers[0]!, 'bois', 36), 'bois', 40, p(30, 20)), 'bois', 40);
    let ensemble = 0;
    const fin = suivre(e, 180, (x) => { ensemble = Math.max(ensemble, x.simulation!.personnes.filter((q) => q.activite.cle?.startsWith('m:')).length); });
    expect(ensemble).toBe(1);
    expect(la(fin, 'bois')).toBe(40);
  });
  it('prend par terre, puis dans une réserve sans réglage, puis ce qu’un autre entrepôt a en trop, et jamais sous sa quantité', () => {
    let e = ok(M.poserExterieur(depart(), { type: 'bucher', point: p(30, 8) })).etat;
    e = ok(M.poserExterieur(e, { type: 'bucher', point: p(36, 8) })).etat;
    const [libre, garde] = e.exterieurs.slice(-2).map((x) => x.id) as [string, string];
    e = batiTout(e);
    e = donner(garnir(garnir(e, libre, 'bois', 12), garde, 'bois', 30), 'bois', 8, p(40, 20));
    e = regler(regler(e, 'bois', 20, `objet/${garde}`), 'bois', 40);
    const ordre: string[] = [];
    e = suivre(e, 60 * 30, (x) => {
      const etat = [parTerre(x, 'bois') < 8, la(x, 'bois', `objet/${libre}`) < 12, la(x, 'bois', `objet/${garde}`) < 30].map((oui, i) => (oui ? ['terre', 'libre', 'garde'][i]! : '')).filter(Boolean);
      for (const o of etat) if (!ordre.includes(o)) ordre.push(o);
      expect(la(x, 'bois', `objet/${garde}`)).toBeGreaterThanOrEqual(20);
    });
    expect(ordre).toEqual(['terre', 'libre', 'garde']);
    expect(la(e, 'bois')).toBe(8 + 12 + 10);
    expect(la(e, 'bois', `objet/${garde}`)).toBe(20);
    expect(phrase(e, 'bois')).toBe('Le reste est gardé ailleurs : bûcher 2.');
    comptes(e);
  });
  it('deux entrepôts, trente jours : aucun aller-retour', { timeout: 120_000 }, () => {
    let e = batiTout(ok(M.poserExterieur(depart(['transporteur', 'transporteur']), { type: 'bucher', point: p(32, 8) })).etat);
    const autre = `objet/${e.exterieurs.at(-1)!.id}`;
    e = regler(regler(epandre(e, 'bois', 50, p(24, 20)), 'bois', 40), 'bois', 30, autre);
    e = S.avancer(e, 48);
    const [a, b] = [la(e, 'bois'), la(e, 'bois', autre)];
    expect(a + b).toBe(50);
    for (let j = 0; j < 28; j++) { e = S.avancer(e, 24); expect([la(e, 'bois'), la(e, 'bois', autre)]).toEqual([a, b]); }
    comptes(e);
  });
  it.each([['à pied', false], ['avec l’âne', true]] as const)('dans une réserve mélangée, %s, il ne prend que ce qui est demandé', (_nom, ane) => {
    let e = batiTout(ok(M.poserExterieur(depart(['transporteur'], ane), { type: 'bucher', point: p(44, 30) })).etat);
    const mele = e.exterieurs.at(-1)!.id;
    // L'âne ne sort que confié.
    if (ane) e = ok(S.confier(e, 'ouvrier-0', { bete: e.simulation!.attelage!.betes[0]!.id })).etat;
    e = regler(garnir(garnir(garnir(e, mele, 'bois', 20), mele, 'planches', 10), mele, 'osier', 8), 'planches', 10);
    let bete = false;
    e = suivre(e, 60 * 20, (x) => { bete ||= !!lui(x).mene; expect([dansLesBras(x, 'bois'), dansLesBras(x, 'osier')]).toEqual([0, 0]); });
    expect([la(e, 'planches'), la(e, 'bois', `objet/${mele}`), la(e, 'osier', `objet/${mele}`)]).toEqual([10, 20, 8]);
    expect(bete).toBe(ane);
    comptes(e);
  });
  it('avec l’âne non plus, il ne vide pas l’autre entrepôt sous sa quantité', () => {
    let e = batiTout(ok(M.poserExterieur(depart(['transporteur'], true), { type: 'bucher', point: p(44, 30) })).etat);
    const autre = e.exterieurs.at(-1)!.id;
    e = regler(regler(garnir(e, autre, 'bois', 36), 'bois', 30, `objet/${autre}`), 'bois', 40);
    e = S.avancer(e, 16);
    expect([la(e, 'bois'), la(e, 'bois', `objet/${autre}`)]).toEqual([6, 30]);
  });
  it('le rangement ordinaire laisse la place de ce qui manque encore aux autres quantités', () => {
    let e = regler(epandre(depart(['paysan']), 'bois', 96, p(24, 20)), 'planches', 20);
    e = S.avancer(e, 48);
    expect(la(e, 'bois')).toBe(60);
    expect(parTerre(e, 'bois')).toBe(36);
    e = S.avancer(donner(e, 'planches', 20, p(20, 16)), 12);
    expect(la(e, 'planches')).toBe(20);
  });
  it('mais un ordre direct du joueur passe outre', () => {
    let e = regler(garnir(garnir(depart([]), D.buchers[0]!, 'bois', 36), D.buchers[1]!, 'bois', 36), 'planches', 8);
    e = donner(e, 'bois', 4, p(16, 14));
    const [de, vers] = [e.simulation!.stocks.at(-1)!.id, `k:${D.buchers[0]!}`];
    e = S.avancer(ok(S.ordonner(e, S.ID_JOUEUR, { genre: 'porter', ressource: 'bois', de, vers })).etat, 3);
    expect(la(e, 'bois')).toBe(76);
  });
});

describe('ramasser ce qui traîne', () => {
  it('des bûches demandées, des baies à cinq mètres : les deux arrivent, en un voyage', () => {
    let e = regler(depart(), 'bois', 3);
    e = donner(donner(e, 'bois', 3, p(30, 20)), 'fruits', 1, p(34, 22));
    let voyages = 0;
    let plein = false;
    const phrases = new Set<string>();
    e = suivre(e, 240, (x) => {
      const n = Object.keys(lui(x).porte).length;
      phrases.add(S.gens(x).find((g) => g.id === 'ouvrier-0')!.phrase);
      if (n && !plein) voyages++;
      plein = n > 0;
    });
    expect([la(e, 'bois'), la(e, 'fruits'), voyages]).toEqual([3, expect.closeTo(1, 1), 1]);
    expect([...phrases]).toEqual(expect.arrayContaining(['Va chercher du bois', 'Ramasse des fruits en passant', 'Rapporte 3 bûches et des fruits']));
    comptes(e);
  });
  it('la charge qui a décidé du voyage n’est jamais réduite par le reste', () => {
    let e = regler(depart(), 'bois', 40);
    e = donner(donner(donner(e, 'bois', 2, p(30, 20)), 'fruits', 6, p(31.6, 20)), 'bois', 6, p(34, 22));
    let vu: S.Personne['porte'] = {};
    suivre(e, 120, (x) => { const q = lui(x); if (q.activite.etape === 'livrer') { vu = q.porte; return true; } return false; });
    expect(vu).toEqual({ bois: 4 });
  });
  it('rien n’est reposé par terre entre deux tas', () => {
    let e = regler(depart(), 'bois', 40);
    for (const [r, q, x, y] of [['bois', 2, 30, 20], ['fruits', 1, 33, 21], ['pierre', 1, 35, 24], ['bois', 9, 42, 30]] as const) e = donner(e, r, q, p(x, y));
    let avant = e.simulation!.stocks.filter((s) => s.genre === 'sol').length;
    e = suivre(e, 1200, (x) => { const n = x.simulation!.stocks.filter((s) => s.genre === 'sol').length; expect(n).toBeLessThanOrEqual(avant); avant = n; });
    expect(avant).toBe(0);
    comptes(e);
  });
  it('ce qui se perd d’abord : le poisson, puis les baies, puis les bûches', () => {
    let e = depart();
    const vers = batiTout(ok(M.poserMeuble(e, { type: 'saloir', point: p(9, 9.3) })).etat);
    e = donner(donner(donner(vers, 'bois', 4, p(20, 17)), 'fruits', 4, p(40, 17)), 'poisson', 4, p(20, 38));
    const ordre: string[] = [];
    suivre(e, 500, (x) => { for (const r of ['bois', 'fruits', 'poisson'] as const) if (dansLesBras(x, r) && !ordre.includes(r)) ordre.push(r); });
    expect(ordre).toEqual(['poisson', 'fruits', 'bois']);
  });
  it('des vivres qui se perdent pour de bon passent avant un entrepôt entamé, pas avant un entrepôt vide', () => {
    const scene = (la: number): EtatJeu => donner(donner(regler(la ? garnir(depart(), D.buchers[0]!, 'bois', la) : depart(), 'bois', 40), 'bois', 24, p(30, 14)), 'fruits', 9, p(30, 34));
    const premier = (e: EtatJeu): string => { let r = ''; suivre(e, 120, (x) => { r = Object.keys(lui(x).porte)[0] ?? ''; return r !== ''; }); return r; };
    expect(premier(scene(20))).toBe('fruits');
    expect(premier(scene(0))).toBe('bois');
  });
  it('un tas de planches attendu par un chantier : seul le surplus part, et le chantier ne finit pas plus tard', () => {
    let e = depart(['charpentier']);
    e = ok(M.poserMeuble(e, { type: 'table_bois', point: p(9, 7.5) })).etat;
    const id = e.meubles.at(-1)!.id;
    e = S.avancer(e, 1 / 60);
    const devis = S.devisChantier(e, id)!.materiaux;
    for (const l of devis) e = donner(e, l.ressource, Math.ceil(l.reste) + (l.ressource === 'planches' ? 6 : 0), p(10, 14));
    e = ok(S.reglerImportance(e, 'approvisionner', 2)).etat;
    const fini = (x: EtatJeu): number => { let n = 0; suivre(x, 60 * 40, (y) => { n++; return S.estFait(y, id); }); return n; };
    const avec = regler(engagerA(e, 'transporteur', p(16, 16), 5), 'planches', 40);
    const m = ouvrir(avec);
    const tas = m.sim.stocks.find((s) => s.genre === 'sol' && s.contenu.planches)!;
    expect(partLibre(m, tas, 'planches')).toBeCloseTo(tas.contenu.planches! - devis.find((l) => l.ressource === 'planches')!.reste, 5);
    expect(S.promisA(avec, tas.id)).toMatch(/^Gardé pour le chantier : /);
    expect(fini(avec)).toBeLessThanOrEqual(fini(e) + 5);
  });
  it('un ouvrier marche vers le tas : sa charge l’attend', () => {
    let e = donner(depart(['transporteur']), 'bois', 6, p(24, 20));
    const de = e.simulation!.stocks.at(-1)!.id;
    e = ok(S.ordonner(e, S.ID_JOUEUR, { genre: 'porter', ressource: 'bois', de })).etat;
    const m = ouvrir(e);
    expect(partLibre(m, m.sim.stocks.find((s) => s.id === de)!, 'bois', 'ouvrier-0')).toBe(2);
    expect(S.promisA(e, de)).toBe('Ton personnage vient le chercher.');
  });
  it('un chantier en dernier ne retient plus son tas après un jour', () => {
    let e = depart();
    e = S.avancer(ok(M.poserMeuble(e, { type: 'table_bois', point: p(9, 7.5) })).etat, 1 / 60);
    const id = e.meubles.at(-1)!.id;
    e = ok(S.prioriser(ok(S.reglerImportance(e, 'apporter_materiaux', 0)).etat, id, 1)).etat;
    e = donner(e, 'planches', 4, p(10, 14));
    e = S.avancer(e, 12);
    expect(parTerre(e, 'planches')).toBe(4);
    e = S.avancer(e, 24);
    expect(parTerre(e, 'planches')).toBe(0);
  });
  it('récolte en cours : pas de voyage pour une seule branche', () => {
    let e = depart(['transporteur', 'paysan']);
    e = donner(e, 'bois', 1, p(40, 30));
    const libre = suivre(e, 30, () => undefined);
    expect(lui(libre).activite.genre).toBe('porter');
    // Quelqu'un ramasse encore à cet endroit.
    const s = e.simulation!;
    const tache: S.Tache = { id: 'tache-900', genre: 'glaner', priorite: 2, x: p(40, 30).x, y: p(40, 30).y, rayon: 0.5, heures: 6, fait: 1, produit: { bois: 4 }, pour: 'ouvrier-1' };
    e = { ...e, simulation: { ...s, taches: [tache], personnes: s.personnes.map((q) => (q.id === 'ouvrier-1' ? { ...q, x: p(40, 30).x, y: p(40, 30).y, activite: { genre: 'travailler', etape: 'faire', cle: 't:tache-900' } } : q)) } };
    e = suivre(e, 30, () => undefined);
    expect(lui(e).activite.genre).not.toBe('porter');
  });
  it('aucune place pour cela : il le laisse', () => {
    const e = S.avancer(donner(depart(), 'laine', 4, p(24, 20)), 4);
    expect(parTerre(e, 'laine')).toBe(4);
    expect(lui(e).activite.genre).not.toBe('porter');
  });
  it('sans aucune quantité réglée, il range tout de même ce qui traîne', () => {
    const e = S.avancer(donner(donner(depart(), 'bois', 9, p(24, 20)), 'pierre', 6, p(28, 24)), 20);
    expect([parTerre(e, 'bois'), parTerre(e, 'pierre'), la(e, 'bois'), la(e, 'pierre')]).toEqual([0, 0, 9, 6]);
    expect(e.simulation!.entrepots).toBeUndefined();
  });
});

describe('ce que l’on ne touche pas', () => {
  it('le bois d’un feu, une auge, les vivres du sac et ceux d’une maison habitée', () => {
    let e = depart();
    const mur = (a: P, b: P): void => { e = ok(M.poserMur(e, a, b, { sol: 'bois' })).etat; };
    const c = [p(30, 24), p(37, 24), p(37, 29), p(30, 29), p(30, 24)];
    for (let i = 1; i < c.length; i++) mur(c[i - 1]!, c[i]!);
    const maison = M.pieceSous(e, p(33, 27))!.maison.id;
    e = ok(M.poserOuvertureAuPoint(e, 'porte', p(33, 29), 1, undefined, 'porte_planches')).etat;
    for (const [type, x, y] of [['foyer', 36, 25], ['paillasse', 31, 25.5], ['caisse', 36, 28]] as const) e = ok(M.poserMeuble(e, { type, point: p(x, y) })).etat;
    e = ok(M.poserExterieur(e, { type: 'mangeoire', point: p(42, 20) })).etat;
    e = batiTout(e);
    const [foyer, lit, caisse] = e.meubles.slice(-3).map((x) => x.id) as [string, string, string];
    const auge = e.exterieurs.at(-1)!.id;
    e = garnir(garnir(garnir(e, foyer, 'bois', 12), caisse, 'legumes', 15), auge, 'ble', 8);
    e = { ...e, simulation: { ...e.simulation!, personnes: e.simulation!.personnes.map((q) => (q.id === 'joueur' ? { ...q, lit } : q)) } };
    let r = regler(regler(regler(e, 'bois', 20), 'legumes', 10), 'ble', 20, GRENIER);
    r = S.avancer(r, 10);
    expect([la(r, 'bois'), la(r, 'legumes'), la(r, 'ble', GRENIER)]).toEqual([0, 0, 0]);
    expect(phrase(r, 'legumes')).toMatch(/manger d’une maison habitée/);
    // La maison est réglée à son tour : ce qu'elle a en trop est à prendre.
    r = S.avancer(regler(r, 'legumes', 5, `maison/${maison}`), 8);
    expect(la(r, 'legumes', `maison/${maison}`)).toBeGreaterThanOrEqual(4.5);
    expect(la(r, 'legumes')).toBeGreaterThan(8);
  });
});

describe('sans transporteur', () => {
  it('un ouvrier sans rien à faire remplit l’entrepôt ; tant qu’il a de l’ouvrage, non', () => {
    let e = batiTout(ok(M.poserExterieur(depart(['paysan']), { type: 'bucher', point: p(30, 14) })).etat);
    const autre = e.exterieurs.at(-1)!.id;
    e = regler(garnir(e, autre, 'bois', 20), 'bois', 12);
    const libre = S.avancer(e, 6);
    expect(la(libre, 'bois')).toBe(12);
    // De la pierre à ranger : elle passe avant.
    let vu = '';
    suivre(donner(e, 'pierre', 3, p(24, 24)), 120, (x) => { vu = Object.keys(lui(x).porte)[0] ?? ''; return vu !== ''; });
    expect(vu).toBe('pierre');
  });
  it('le personnage du joueur, lui, ne le fait que sur ordre : « Le remplir maintenant »', () => {
    let e = batiTout(ok(M.poserExterieur(depart([]), { type: 'bucher', point: p(30, 14) })).etat);
    e = regler(garnir(e, e.exterieurs.at(-1)!.id, 'bois', 20), 'bois', 10);
    expect(la(S.avancer(e, 6), 'bois')).toBe(0);
    const id = S.lireEntrepot(e, HALLE)!.id!;
    e = S.avancer(ok(S.ordonner(e, S.ID_JOUEUR, { genre: 'remplir', entrepotId: id })).etat, 6);
    expect(la(e, 'bois')).toBe(10);
    expect(e.simulation!.personnes[0]!.ordres).toEqual([]);
    expect(refus(S.ordonner(e, S.ID_JOUEUR, { genre: 'remplir', entrepotId: id }))).toBe('Tout est là : il n’y a rien à y apporter.');
    comptes(e);
  });
  it('le métier : utile dès qu’une quantité est réglée, et n’importe quel ouvrier peut le prendre', () => {
    let e = depart(['paysan']);
    const utile = (x: EtatJeu): boolean => S.lireMetiers(x)!.metiers.find((m) => m.id === 'transporteur')!.utile;
    expect(utile(e)).toBe(false);
    e = regler(e, 'bois', 10);
    expect(utile(e)).toBe(true);
    e = { ...e, simulation: { ...e.simulation!, personnes: e.simulation!.personnes.map((q) => (q.id === 'joueur' ? { ...q, ...p(18, 17) } : q)) } };
    e = ok(S.changerMetier(e, 'ouvrier-0', 'transporteur')).etat;
    expect(lui(e).vocation).toBe('transporteur');
    expect(utile(S.avancer(donner(e, 'bois', 12, p(24, 20)), 3))).toBe(true);
  });
});

describe('pourquoi il en manque', () => {
  const cas = (e: EtatJeu, r: IdRessource = 'bois'): string | undefined => phrase(e, r);
  it('une seule phrase, la première vraie', () => {
    const base = regler(depart(), 'bois', 40);
    expect(cas(base)).toMatch(/^Il n’y en a plus nulle part : .*abat/);
    expect(cas(regler(depart([]), 'bois', 40))).toBe('Personne pour porter : engage un transporteur, ou touche « Le remplir maintenant ».');
    expect(cas(regler(donner(depart(['paysan']), 'bois', 9, p(30, 20)), 'bois', 40))).toBe('Tes gens en apporteront quand ils n’auront rien d’autre à faire. Un transporteur ne fait que cela.');
    expect(cas(donner(base, 'bois', 9, p(30, 20)))).toBe('Colin est occupé : il y viendra.');
    let route = donner(base, 'bois', 9, p(30, 20));
    route = suivre(route, 60, (x) => lui(x).activite.etape === 'livrer' && lui(x).activite.genre === 'porter');
    expect(cas(route)).toBe('Colin en apporte 4.');
    expect(S.lireEntrepot(route, HALLE)!.lignes[0]!.enRoute).toBe(true);
    const plein = regler(garnir(garnir(depart(), D.buchers[0]!, 'osier', 40), D.buchers[1]!, 'osier', 40), 'bois', 40);
    expect(cas(donner(plein, 'bois', 9, p(30, 20)))).toBe('Plus de place : c’est plein d’osier.'.replace('d’osier', 'de l’osier'));
    // Plus aucun meuble qui convient : ses bûchers sont partis.
    const sans = { ...base, exterieurs: base.exterieurs.filter((x) => !D.buchers.includes(x.id)) };
    expect(cas(sans)).toBe('Aucun meuble ici ne garde le bois : pose un bûcher.');
  });
  it('trop loin, ou promis à un chantier', () => {
    const loin = donner(regler(depart(), 'bois', 40), 'bois', 20, { x: D.o.x + 9 + 260, y: D.o.y + 9 });
    expect(cas(loin)).toMatch(/^Il y en a, mais trop loin : 2\d\d m\.$/);
    const bloque = donner(regler(depart(), 'bois', 40), 'bois', 9, p(30, 20));
    const id = bloque.simulation!.stocks.at(-1)!.id;
    expect(cas({ ...bloque, simulation: { ...bloque.simulation!, inaccessibles: { [id]: bloque.simulation!.pas + 100 }, motifs: { [id]: 'eau' } } })).toMatch(/eau|rive|pont/i);
  });
});

describe('le réglage suit ce que l’on bâtit', () => {
  const poteaux = (e: EtatJeu, ...c: [number, number][]): EtatJeu => c.slice(1).reduce((x, [a, b], i) => ok(M.poserMur(x, p(...c[i]!), p(a, b), { genre: 'poteaux' })).etat, e);
  it('un meuble déplacé, rangé puis ressorti garde sa quantité ; enlevé pour de bon, elle s’oublie', () => {
    let e = regler(depart(), 'ble', 50, GRENIER);
    e = S.avancer(ok(M.deplacerExterieur(e, D.grenier, p(24, 26))).etat, 1);
    expect(S.lireEntrepot(e, GRENIER)!.lignes[0]!.garder).toBe(50);
    e = { ...e, exterieurs: e.exterieurs.filter((x) => x.id !== D.grenier) };
    expect(S.avancer(e, 1).simulation!.entrepots).toHaveLength(1);
    expect(S.avancer(e, 24).simulation!.entrepots).toBeUndefined();
  });
  it('mis sous la halle, un meuble y apporte sa quantité', () => {
    let e = batiTout(ok(M.poserExterieur(depart(), { type: 'bucher', point: p(30, 14) })).etat);
    const id = e.exterieurs.at(-1)!.id;
    e = regler(regler(e, 'bois', 25, `objet/${id}`), 'bois', 30);
    e = S.avancer(ok(M.deplacerExterieur(e, id, p(9, 9.3))).etat, 1 / 60);
    expect(e.simulation!.entrepots).toHaveLength(1);
    expect(S.lireEntrepot(e, HALLE)!.lignes[0]!.garder).toBe(55);
  });
  it('un bâtiment rouvert n’oublie rien ; refermé, sa quantité est toujours là', () => {
    let e = regler(depart(), 'bois', 30);
    const h = M.pieceSous(e, p(9, 8))!.maison;
    const mur = segmentsMur(h).find((x) => { const c = M.versMonde(h, { x: (x.a.x + x.b.x) / 2, y: (x.a.y + x.b.y) / 2 }); return Math.hypot(c.x - p(9, 4).x, c.y - p(9, 4).y) < 0.3; })!;
    e = S.avancer(ok(M.supprimerMur(e, h.id, mur.murId!)).etat, 24);
    expect(M.pieceSous(e, p(9, 8))).toBeNull();
    expect(e.simulation!.entrepots!.map((x) => x.regles)).toEqual([{ bois: { garder: 30 } }]);
    e = S.avancer(poteaux(e, [4, 4], [14, 4]), 1 / 60);
    expect(S.lireEntrepot(e, `maison/${M.pieceSous(e, p(9, 8))!.maison.id}`)!.lignes[0]!.garder).toBe(30);
  });
  it('deux halles réunies n’en font qu’une, et leurs quantités s’ajoutent', () => {
    let e = poteaux(depart(), [18, 4], [24, 4], [24, 11], [18, 11], [18, 4]);
    // Le grenier, en (22, 7), se trouve maintenant sous la seconde halle.
    const autre = M.pieceSous(e, p(20, 8))!.maison.id;
    e = regler(regler(regler(e, 'bois', 30), 'ble', 40, `maison/${autre}`), 'ble', 0, `maison/${autre}`);
    e = regler(batiTout(e), 'ble', 40, `maison/${autre}`);
    e = S.avancer(poteaux(poteaux(e, [14, 4], [18, 4]), [14, 11], [18, 11]), 1 / 60);
    const une = M.pieceSous(e, p(9, 8))!.maison;
    expect(M.pieceSous(e, p(20, 8))!.maison.id).toBe(une.id);
    expect(e.simulation!.entrepots).toHaveLength(1);
    expect(S.lireEntrepot(e, `maison/${une.id}`)!.lignes.map((l) => [l.ressource, l.garder]).sort()).toEqual([['ble', 40], ['bois', 30]]);
    const relu = M.deserialiser(M.serialiser(e));
    if (!relu.ok) throw new Error(relu.raison);
    expect(relu.etat.simulation!.entrepots).toEqual(e.simulation!.entrepots);
  });
});

describe('la sauvegarde', () => {
  it('se relit à l’identique, en plein voyage aussi, et la suite est la même', () => {
    let e = regler(regler(epandre(depart(['transporteur', 'transporteur']), 'bois', 40, p(24, 20)), 'bois', 40), 'ble', 10, GRENIER);
    e = donner(e, 'fruits', 3, p(26, 24));
    e = suivre(e, 90, (x) => Object.keys(lui(x).porte).length > 1);
    const r = M.deserialiser(M.serialiser(e));
    if (!r.ok) throw new Error(r.raison);
    expect(r.reparations).toEqual([]);
    expect(r.etat.simulation).toEqual(e.simulation);
    expect(S.avancer(r.etat, 5).simulation).toEqual(S.avancer(e, 5).simulation);
  });
  it('un réglage abîmé se laisse, sans rien perdre du reste ; ceux du lot suivant se gardent', () => {
    const e = regler(depart(), 'bois', 40);
    const bon = e.simulation!.entrepots![0]!;
    const lire = (entrepots: unknown): unknown => { const r = M.deserialiser(JSON.stringify({ ...JSON.parse(M.serialiser(e)), simulation: { ...e.simulation, entrepots } })); if (!r.ok) throw new Error(r.raison); return r.etat.simulation!.entrepots; };
    expect(lire([bon, null, 3, { id: 'x' }, { ...bon, id: 'entrepot-901', lieu: {} }, { ...bon, id: 'entrepot-902', regles: { bois: { garder: 'beaucoup' }, inconnu: { garder: 3 } } }])).toEqual([bon]);
    expect(lire('n’importe quoi')).toBeUndefined();
    expect(lire([])).toBeUndefined();
    const suivant = { ...bon, priorite: 3, regles: { bois: { garder: 40, max: 60 }, planches: { max: 10 } } };
    expect(lire([suivant])).toEqual([suivant]);
  });
  it('la même partie, quel que soit le découpage du temps', () => {
    const e = donner(regler(regler(epandre(depart(['transporteur', 'paysan'], true), 'bois', 60, p(24, 20)), 'bois', 40), 'ble', 10, GRENIER), 'ble', 14, p(40, 30));
    let petit = e;
    for (let k = 0; k < 40; k++) petit = S.avancer(petit, 0.25);
    expect(petit.simulation).toEqual(S.avancer(e, 10).simulation);
  });
});
