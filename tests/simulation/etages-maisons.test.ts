import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { type Logis, aNiveau, ajouter, fini, garnirChantier, logis, monter } from '../../src/jeu/banc/etages';
import * as M from '../../src/modele';
import * as C from '../../src/modele/chantier-etages';
import * as S from '../../src/simulation';
import { planDe } from '../../src/simulation/chantiers';
import { balustradeDebout, niveauPret, niveauxBatis } from '../../src/simulation/etages-maisons';
import { BALUSTRADES, RECETTES_ESCALIERS } from '../../src/simulation/donnees/etages-maisons';
import { changerBalustrade, longueurBalustrade } from '../../src/modele/balustrade';
import { ID_JOUEUR } from '../../src/simulation/donnees/depart';
import { comparer, ecarts } from './comptes';
import { brancher, ok } from './joueur';

brancher();
const maison = (L: Logis) => L.e.maisons.find((h) => h.id === L.id)!;
const somme = (l: Iterable<{ quantite: number; materiaux: Record<string, number> | object; heures: number }>): { m: Record<string, number>; h: number } => {
  const m: Record<string, number> = {};
  let h = 0;
  for (const p of l) { h += p.quantite * p.heures; for (const [r, q] of Object.entries(p.materiaux) as [string, number][]) m[r] = (m[r] ?? 0) + q * p.quantite; }
  return { m, h };
};
const poste = (h: M.PlanMaison, re: RegExp) => somme([...planDe(h).values()].filter((p) => re.test(p.cle)));
/** Le joueur y travaille jusqu'au bout. */
function batir(L: Logis, n: number, jours = 40): Logis {
  let { e } = L;
  let compte = ecarts(e);
  const fait = (): boolean => niveauPret(e, e.maisons.find((h) => h.id === L.id)!, n);
  for (let j = 0; j < jours * 4 && !fait(); j++) {
    for (const c of e.simulation!.chantiers) { const r = S.ordonner(e, ID_JOUEUR, { genre: 'chantier', chantierId: c.id }); if (r.ok) e = r.etat; }
    e = S.avancer(e, 6);
    compte = comparer(compte, e, `étage ${n}, quart de jour ${j}`);
  }
  expect(fait()).toBe(true);
  return { ...L, e };
}

describe('ce que coûte un étage', () => {
  it('10 % de plus à l’étage et au grenier, 20 % au deuxième, en matériaux et en temps, au chiffre près', () => {
    const L = ajouter(ajouter(ajouter(logis({ mur: 'pierre' }), 1), 2), M.GRENIER);
    const bas = maison(L);
    const [un, deux, grenier] = niveauxBatis(bas);
    const nu = { ...M.planDuNiveau(bas, 1)!, id: 'seul' };
    for (const [h, k] of [[un!, 1.1], [deux!, 1.2]] as const) for (const re of [/\/mur\//, /\/sol\//, /\/fenetre\//]) {
      const [a, b] = [poste(nu, re), poste(h, re)];
      for (const r of Object.keys(a.m)) expect(b.m[r]! / a.m[r]!).toBeCloseTo(k, 9);
      expect(b.h / a.h).toBeCloseTo(k, 9);
    }
    // Le toit se paie une fois, tout en haut ; le grenier n'est que son plancher, à l'abri du toit.
    expect(poste(un!, /\/toit\//).m['paille'] ?? 0).toBeLessThan(0.2);
    expect(poste(deux!, /\/toit\//).m['paille']! / poste(nu, /\/toit\//).m['paille']!).toBeCloseTo(1.2, 9);
    expect([...planDe(grenier!).keys()].every((c) => /\/(sol|liaison|cloison)\//.test(c))).toBe(true);
    expect(poste(grenier!, /\/sol\//).m['planches']! / poste(nu, /\/sol\//).m['planches']!).toBeCloseTo(1.1, 9);
  });
  it('le bas ne change pas de prix, sauf son toit, qui n’est plus à faire', () => {
    const [a, b] = [logis(), ajouter(logis(), 1)];
    for (const [cle, p] of planDe(maison(a))) if (!cle.includes('/toit/')) expect(planDe(maison(b)).get(cle)).toEqual(p);
    expect(poste(maison(b), /\/toit\//).m['paille']).toBeLessThan(0.2);
    const g = ajouter(logis(), M.GRENIER);
    expect([...planDe(maison(g)).values()]).toEqual([...planDe(maison(a)).values()]);
  });
});

describe('un étage est un vrai chantier', () => {
  it('matériaux et temps ; on habite le bas pendant les travaux ; l’ancien toit est perdu ; rien d’autre ne disparaît', { timeout: 120_000 }, () => {
    let L = garnirChantier(ajouter(logis({ mur: 'bois' }), 1));
    L = { ...L, e: S.avancer(L.e, 1) };
    expect(L.e.simulation!.chantiers.map((c) => [c.id, c.etape])).toEqual([[`${L.id}^1`, 'murs_bas']]);
    expect(S.estCouverte(L.e, maison(L))).toBe(true);
    expect(niveauPret(L.e, maison(L), 1)).toBe(false);
    L = batir(L, 1);
    expect(S.estCouverte(L.e, maison(L))).toBe(true);
    expect(L.e.simulation!.bilan.rendu['paille'] ?? 0).toBe(0);
    expect(L.e.simulation!.bilan.utilise['paille']).toBeGreaterThan(0);
  });
  it('annuler dans les six heures ne coûte rien ; plus tard, le chantier rend ce qu’on y avait apporté', () => {
    const avant = garnirChantier(logis({ mur: 'bois' }));
    const L = ajouter(avant, 1);
    let e = S.avancer(L.e, 3);
    const batis = avant.e.simulation!.batis!.find((b) => b.id === L.id)!.postes;
    expect(e.simulation!.batis!.find((b) => b.id === L.id)!.postes).toEqual(batis);
    e = { ...e, maisons: avant.e.maisons };
    let compte = ecarts(e);
    for (let i = 0; i < 12; i++) { e = S.avancer(e, 1); compte = comparer(compte, e, `heure ${i}`); }
    expect(e.simulation!.chantiers).toEqual([]);
    expect(e.simulation!.batis!.find((b) => b.id === L.id)!.postes).toEqual(batis);
  });
  it('ôté une fois bâti, il rend la moitié, et le bas a besoin d’un toit neuf', { timeout: 60_000 }, () => {
    const L = fini(ajouter(logis({ mur: 'bois' }), 1));
    let e = ok(C.retirerNiveau(L.e, L.id, 1)).etat as EtatJeu;
    let compte = ecarts(e);
    for (let i = 0; i < 10; i++) { e = S.avancer(e, 1); compte = comparer(compte, e, `heure ${i}`); }
    expect(e.simulation!.batis!.some((b) => b.id === `${L.id}^1`)).toBe(false);
    expect(e.simulation!.bilan.rendu['bois']).toBeGreaterThan(20);
    expect(e.simulation!.chantiers.map((c) => [c.id, c.etape])).toEqual([[L.id, 'charpente']]);
  });
  it('le deuxième étage attend le premier, et chaque volée se paie à son niveau', () => {
    let L = ajouter(ajouter(logis({ mur: 'pierre' }), 1), 2);
    L = monter(L, { point: { x: L.o.x + 2, y: L.o.y + 2 } });
    const [un, deux] = niveauxBatis(maison(L));
    for (const h of [un!, deux!]) expect(planDe(h).get('sols/liaison/echelle-1')?.quantite).toBe(1);
    L = { ...L, e: S.avancer(L.e, 1) };
    expect(L.e.simulation!.chantiers.map((c) => c.id)).toEqual([`${L.id}^1`]);
  });
  it('le registre et le chantier d’un étage survivent à l’enregistrement', () => {
    let L = garnirChantier(ajouter(fini(ajouter(logis({ mur: 'pierre' }), 1)), M.GRENIER));
    L = { ...L, e: S.avancer(L.e, 2) };
    const r = M.deserialiser(M.serialiser(L.e));
    if (!r.ok) throw new Error(r.raison);
    expect(r.etat.simulation!.chantiers).toEqual(L.e.simulation!.chantiers);
    expect(r.etat.simulation!.batis!.map((b) => [b.id, b.postes])).toEqual(L.e.simulation!.batis!.map((b) => [b.id, b.postes]));
    expect(niveauPret(r.etat, maison({ ...L, e: r.etat }), 1)).toBe(true);
  });
  it('un balcon paie son plancher, pas de toit', () => {
    let L = ajouter(logis({ galerie: true }), 1);
    const cases = Array.from({ length: 96 }, (_, i) => ({ x: L.o.x * 2 + (i % 16), y: (L.o.y + 6) * 2 + Math.floor(i / 16) }));
    const sans = poste(niveauxBatis(maison(L))[0]!, /\/sol\//).m['planches']!;
    L = { ...L, e: aNiveau(L.e, 1, (v) => M.peindreSol(v, cases, 'bois')) };
    expect(poste(niveauxBatis(maison(L))[0]!, /\/sol\//).m['planches']! / sans).toBeCloseTo(72 / 48, 6);
  });
});

describe('bouger une maison dont l’étage est en chantier', () => {
  /** Un étage commencé : on y a déjà travaillé trois jours. */
  const commence = (): Logis => {
    const L = garnirChantier(ajouter(logis({ mur: 'bois', l: 5, h: 4 }), 1));
    let { e } = L;
    for (let j = 0; j < 12; j++) { for (const c of e.simulation!.chantiers) { const r = S.ordonner(e, ID_JOUEUR, { genre: 'chantier', chantierId: c.id }); if (r.ok) e = r.etat; } e = S.avancer(e, 6); }
    expect(niveauPret(e, e.maisons.find((h) => h.id === L.id)!, 1)).toBe(false);
    expect(Object.values(e.simulation!.batis!.find((b) => b.id === `${L.id}^1`)?.postes ?? {}).some((q) => q > 0)).toBe(true);
    return { ...L, e };
  };
  const passer = (e: EtatJeu, ou: string): EtatJeu => { const s = S.avancer(e, 8); comparer(ecarts(e), s, ou); return s; };
  it('copiée, c’est un chantier neuf ; l’autre continue ; rien ne naît ni ne se perd', { timeout: 60_000 }, () => {
    const L = commence();
    const r = ok(M.dupliquerMaison(L.e, L.id, { x: 0, y: 9 }));
    expect(comparer(ecarts(L.e), r.etat, 'copier')).toBeDefined();
    const e = passer(r.etat, 'après la copie');
    const copie = e.maisons.find((h) => !L.e.maisons.some((x) => x.id === h.id))!;
    expect(M.niveauxDe(copie)).toEqual([0, 1]);
    expect(niveauPret(e, copie, 1)).toBe(false);
  });
  it('réunie à une voisine : l’étage suit, son chantier aussi, et les comptes restent justes', { timeout: 60_000 }, () => {
    const L = commence();
    const { o } = L;
    let e = L.e;
    for (const [a, b] of [[[5, 0], [9, 0]], [[9, 0], [9, 4]], [[9, 4], [5, 4]]] as const) e = ok(M.poserMur(e, { x: o.x + a[0], y: o.y + a[1] }, { x: o.x + b[0], y: o.y + b[1] })).etat;
    expect(e.maisons).toHaveLength(L.e.maisons.length);
    expect(maison({ ...L, e }).pieces.length).toBeGreaterThan(1);
    e = passer(e, 'réunies');
    expect(M.niveauxDe(maison({ ...L, e }))).toEqual([0, 1]);
  });
  it('démolie en plein chantier : ce qu’on y avait apporté revient', { timeout: 60_000 }, () => {
    const L = commence();
    let e = ok(M.supprimerMaison(L.e, L.id)).etat as EtatJeu;
    for (let j = 0; j < 3; j++) e = passer(e, `démolie ${j}`);
    expect(e.simulation!.chantiers.some((c) => c.id.startsWith(L.id))).toBe(false);
    expect(e.simulation!.batis!.some((b) => b.id.startsWith(`${L.id}^`))).toBe(false);
  });
});

it('pendant que l’on agrandit le bas, un étage se refuse ; les travaux finis, il se prend', () => {
  const L = logis({ mur: 'bois', l: 5, h: 4 });
  let { e } = L;
  for (const [a, b] of [[[5, 0], [8, 0]], [[8, 0], [8, 4]], [[8, 4], [5, 4]]] as const) e = ok(M.poserMur(e, { x: L.o.x + a[0], y: L.o.y + a[1] }, { x: L.o.x + b[0], y: L.o.y + b[1] })).etat;
  e = S.avancer(e, 0.2);
  expect(C.ajouterNiveau(e, L.id, 1)).toMatchObject({ ok: false, raison: C.RAISONS_ETAGE.travaux });
  expect(C.ajouterNiveau(fini({ ...L, e }).e, L.id, 1).ok).toBe(true);
});
it('une cloison de plus à un étage fini : on y vit pendant les travaux, et seul le supplément se paie', () => {
  const L = fini(monter(ajouter(logis({ mur: 'pierre' }), 1), { point: { x: logis().o.x + 1.5, y: logis().o.y + 1.5 } }));
  const mur = (v: EtatJeu) => M.poserMur(v, { x: L.o.x + 4, y: L.o.y }, { x: L.o.x + 4, y: L.o.y + 6 });
  let e = S.avancer(aNiveau(S.avancer(L.e, 0.1), 1, mur), 0.2);
  const h = maison({ ...L, e });
  expect(h.etages![0]!.pieces).toHaveLength(2);
  expect(e.simulation!.chantiers.map((c) => c.id)).toContain(`${L.id}^1`);
  expect(niveauPret(e, h, 1)).toBe(true);
  e = S.avancer(e, 2);
  expect(niveauPret(e, maison({ ...L, e }), 1)).toBe(true);
});

it('un pot de fleurs sur un balcon est un ouvrage : il se paie, se bâtit, se relit, et redevient matériaux quand on l’ôte', { timeout: 60_000 }, () => {
  let L = ajouter(logis({ mur: 'pierre', galerie: true }), 1);
  const cases = Array.from({ length: 96 }, (_, i) => ({ x: L.o.x * 2 + (i % 16), y: (L.o.y + 6) * 2 + Math.floor(i / 16) }));
  L = garnirChantier(fini(monter({ ...L, e: aNiveau(L.e, 1, (v) => M.peindreSol(v, cases, 'bois')) }, { forme: 'droit', richesse: 3, point: { x: L.o.x + 4, y: L.o.y + 10.6 } })));
  let e = aNiveau(L.e, 1, (v) => M.poserExterieur(v, { type: 'banc_jardin', modele: 0, point: { x: L.o.x + 2, y: L.o.y + 7.5 }, angle: 0 }));
  const { id } = maison({ ...L, e }).etages![0]!.dehors![0]!;
  expect(e.exterieurs.some((x) => x.id === id)).toBe(false);
  e = S.avancer(e, 0.1);
  expect(e.simulation!.chantiers.map((c) => c.id)).toContain(id);
  let compte = ecarts(e);
  for (let j = 0; j < 40 && !S.estFait(e, id); j++) { const r = S.ordonner(e, ID_JOUEUR, { genre: 'chantier', chantierId: id }); if (r.ok) e = r.etat; e = S.avancer(e, 3); compte = comparer(compte, e, `banc ${j}`); }
  expect(S.estFait(e, id)).toBe(true);
  const relu = M.deserialiser(M.serialiser(e));
  expect(relu.ok && maison({ ...L, e: relu.etat }).etages![0]!.dehors).toEqual(maison({ ...L, e }).etages![0]!.dehors);
  e = aNiveau(e, 1, (v) => M.supprimerExterieur(v, id));
  e = S.avancer(e, 8);
  expect(S.estFait(e, id)).toBe(false);
  expect(comparer(compte, e, 'banc ôté')).toBeDefined();
});

it('la balustrade choisie se paie au mètre, 10 % de plus à l’étage ; l’ancienne tient jusque-là ; l’escalier compte la même hausse', () => {
  let L = ajouter(logis({ mur: 'pierre', galerie: true }), 1);
  const cases = Array.from({ length: 96 }, (_, i) => ({ x: L.o.x * 2 + (i % 16), y: (L.o.y + 6) * 2 + Math.floor(i / 16) }));
  L = fini(monter({ ...L, e: aNiveau(L.e, 1, (v) => M.peindreSol(v, cases, 'bois')) }, { forme: 'droit', richesse: 3, point: { x: L.o.x + 2, y: L.o.y + 3 } }));
  const metres = longueurBalustrade(maison(L), 1);
  const avant = planDe(niveauxBatis(maison(L))[0]!);
  expect([...avant.keys()].some((c) => c.includes('balustrade'))).toBe(false);
  expect(avant.get('sols/liaison/droit-3')!.materiaux).toMatchObject({ planches: RECETTES_ESCALIERS[3]!.materiaux.planches! * 1.1 });
  const e = S.avancer(ok(changerBalustrade(L.e, L.id, 1, 'pierre')).etat, 0.1);
  const p = planDe(niveauxBatis(maison({ ...L, e }))[0]!).get('sols/balustrade/pierre')!;
  expect(p.quantite).toBeCloseTo(metres, 9);
  expect(p.materiaux.pierre).toBeCloseTo(BALUSTRADES.pierre.recette.materiaux.pierre! * 1.1, 9);
  expect(e.simulation!.chantiers.map((c) => c.id)).toContain(`${L.id}^1`);
  expect([balustradeDebout(e, maison({ ...L, e }), 1), niveauPret(e, maison({ ...L, e }), 1)]).toEqual(['simple', true]);
  const f = fini({ ...L, e });
  expect(balustradeDebout(f.e, maison(f), 1)).toBe('pierre');
});

it('temps arrêté, un étage fini que l’on change reste bâti : le chantier ne naît qu’à la minute suivante', () => {
  // Une partie que l'on vient de rouvrir : rien n'y dit plus quel plan était debout.
  const bati = fini(ajouter(logis({ mur: 'pierre' }), 1));
  const s = bati.e.simulation!;
  const relu = M.deserialiser(M.serialiser({ ...bati.e, simulation: { ...s, batis: s.batis!.map(({ debout: _d, ...b }) => b) } }));
  if (!relu.ok) throw new Error('illisible');
  const L = { ...bati, e: relu.etat };
  const change = aNiveau(L.e, 1, (v) => M.poserMur(v, { x: L.o.x + 4, y: L.o.y }, { x: L.o.x + 4, y: L.o.y + 6 }));
  expect(niveauPret(change, maison({ ...L, e: change }), 1)).toBe(true);
  expect(niveauPret(S.avancer(change, 0.1), maison({ ...L, e: change }), 1)).toBe(true);
  // Un étage neuf, lui, n'est pas bâti, ni avant ni après cette minute ; commencé, pas davantage.
  const neuf = ajouter(logis({ mur: 'bois', l: 5, h: 4 }), 1);
  expect(niveauPret(neuf.e, maison(neuf), 1)).toBe(false);
  let e = garnirChantier(neuf).e;
  for (let j = 0; j < 8; j++) { for (const c of e.simulation!.chantiers) { const r = S.ordonner(e, ID_JOUEUR, { genre: 'chantier', chantierId: c.id }); if (r.ok) e = r.etat; } e = S.avancer(e, 6); expect(niveauPret(e, maison({ ...neuf, e }), 1)).toBe(false); }
});

describe('un étage commencé par son escalier', () => {
  const choisir = (L: Logis, quoi: 'etage' | 'grenier'): Logis => ({ ...L, e: ok(C.choisirDessus(L.e, L.id, quoi)).etat });
  const coin = (L: Logis) => ({ x: L.o.x + 6.5, y: L.o.y + 1.5 });
  it('tant que rien n’est fermé, personne n’y travaille et rien ne se dépense ; fermé, il se bâtit, et les comptes sont justes', { timeout: 120_000 }, () => {
    const depart = garnirChantier(logis({ mur: 'bois' }));
    let L = choisir(monter(depart, { point: coin(depart) }), 'etage');
    expect(niveauxBatis(maison(L))).toEqual([]);
    const avant = ecarts(L.e);
    let { e } = L;
    for (let j = 0; j < 4; j++) e = S.avancer(e, 6);
    comparer(avant, e, 'un jour sans murs');
    expect(e.simulation!.chantiers.some((c) => c.id.startsWith(`${L.id}^`))).toBe(false);
    expect(niveauPret(e, e.maisons.find((h) => h.id === L.id)!, 1)).toBe(false);
    L = batir({ ...L, e: ok(C.commeEnBas(e, L.id, 1)).etat }, 1);
    expect([...planDe(maison(L)).keys()].some((c) => c.includes('/toit/'))).toBe(true);
    expect(M.etageDe(maison(L), 1)!.commence).toBeUndefined();
  });
  it('un grenier : son plancher et son échelle, 10 % de plus, et rien d’autre à payer', () => {
    const depart = logis({ mur: 'pierre' });
    const L = choisir(monter(depart, { point: coin(depart) }), 'grenier');
    expect(niveauxBatis(maison(L))).toEqual([]);
    const e = aNiveau(L.e, M.GRENIER, (v) => M.peindreSol(v, [{ x: (L.o.x + 1) * 2, y: (L.o.y + 1) * 2 }], 'bois'));
    const [g] = niveauxBatis(maison({ ...L, e }));
    expect([...planDe(g!).keys()].map((c) => c.split('/').slice(0, 2).join('/'))).toEqual(['sols/sol', 'sols/liaison']);
    expect([...planDe(g!).values()].find((p) => p.cle.includes('/sol/'))!.quantite).toBeCloseTo(48, 6);
  });
  it('enregistré avant d’être fermé, il se retrouve ; sans ses murs, un étage bâti redevient rien, et ses matériaux reviennent', { timeout: 60_000 }, () => {
    const depart = logis({ mur: 'pierre' });
    const L = choisir(monter(depart, { point: coin(depart) }), 'etage');
    const r = M.deserialiser(M.serialiser(L.e));
    expect(r.ok && [r.etat.maisons, r.reparations]).toEqual([L.e.maisons, []]);
    const plein = fini({ ...L, e: ok(C.commeEnBas(L.e, L.id, 1)).etat });
    const e = ok(C.retirerNiveau(plein.e, L.id, 1)).etat;
    const compte = ecarts(e);
    comparer(compte, S.avancer(e, 8), 'étage ôté');
  });
});
