import { describe, expect, it, vi } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import { BETE_ARAIRE, PLACE_BETE, PLACE_LABOUREUR, PLACE_MENEE, PIVOT, SELLE, SORTES_MAX, FICHES_BETES } from '../../src/rendu/attelage';
import * as S from '../../src/simulation';
import { suivreMeneur } from '../../src/simulation/attelage';
import { acheverParcelle, recolteDe } from '../../src/simulation/champs';
import { ouvrir } from '../../src/simulation/monde';
import { ACHATS, ATTELAGE, BETES, SOINS, TRAIN } from '../../src/simulation/donnees/attelage';
import { CAPACITE_PORTAGE } from '../../src/simulation/donnees/besoins';
import { chargeDe } from '../../src/simulation/stocks';
import { accueillant, avec, bonJoueur, brancher, depart, jouer, jours, nouvelle, ok, passif, phrases, pret, rect, refus } from './joueur';
import { tracerPiece } from '../modele/outils';
import { verifierComptes, verifierPas } from './verifier';

brancher();
S.lecturesSeveres(true);
vi.setConfig({ testTimeout: 300_000 });
const allume = (e: EtatJeu): EtatJeu => ok(S.activerAttelage(e)).etat;
const relue = (e: EtatJeu): EtatJeu => ok(M.deserialiser(M.serialiser(e)) as { ok: true; etat: EtatJeu }).etat;
const reg = (e: EtatJeu) => e.simulation!.attelage!;
const ane = (e: EtatJeu) => reg(e).betes[0]!;
const joueur = (e: EtatJeu) => e.simulation!.personnes[0]!;
const avecSim = (e: EtatJeu, s: Partial<S.Simulation>): EtatJeu => ({ ...e, simulation: { ...e.simulation!, ...s } });
const changer = (e: EtatJeu, o: Partial<S.Bete>, i = 0): EtatJeu => avecSim(e, { attelage: { ...reg(e), betes: reg(e).betes.map((b, k) => (k === i ? { ...b, ...o } : b)) } });
/** Des tas de bois, de pierre… loin d'une réserve posée dehors. */
const aPorter = (e0: EtatJeu, tas: Partial<Record<'bois' | 'pierre' | 'paille' | 'argile' | 'osier' | 'fourrage', number>>, dx = 34): EtatJeu => {
  const d = M.carteDe(e0)!.depart;
  let e = ok(M.poserExterieur(e0, { type: 'bucher', point: { x: d.x + 8, y: d.y + 8 } })).etat;
  e = ok(M.poserExterieur(e, { type: 'bucher', point: { x: d.x + 8, y: d.y + 4 } })).etat;
  e = ok(M.poserExterieur(e, { type: 'tas_pierres', point: { x: d.x + 8, y: d.y + 12 } })).etat;
  e = ok(M.poserExterieur(e, { type: 'tas_sable', point: { x: d.x + 8, y: d.y + 16 } })).etat;
  e = pret(e);
  const s = e.simulation!;
  const neufs = Object.entries(tas).map(([r, q], i) => ({ id: `essai-${i}`, genre: 'sol' as const, x: d.x + dx + 0.5, y: d.y + 8.5 + i * 2, contenu: { [r]: q } }));
  return avecSim(e, { stocks: [...s.stocks, ...neufs], bilan: { ...s.bilan, recolte: { ...s.bilan.recolte, ...Object.fromEntries(Object.entries(tas).map(([r, q]) => [r, (s.bilan.recolte[r as 'bois'] ?? 0) + q!])) } } });
};
/** Minute par minute, ce que l'on voit. */
const suivre = (e: EtatJeu, heures: number, voir: (e: EtatJeu, avant: EtatJeu) => boolean | void): EtatJeu => {
  for (let i = 0; i < heures * 60; i++) {
    const avant = e;
    e = S.avancer(e, 1 / 60);
    if (voir(e, avant)) break;
  }
  return e;
};

describe('le réglage', () => {
  it('éteint : rien dans l’état, rien à lire', () => {
    const e = jours(depart(1), 0.5);
    expect(e.simulation!.attelage).toBeUndefined();
    expect(S.attelage(e)).toBeNull();
    expect(S.demandesBete(e, 'x')).toEqual([]);
    expect(refus(S.fabriquerEquipement(e, 'araire'))).toMatch(/pas encore/);
    expect(refus(S.acheterCheval(e))).toMatch(/pas encore/);
  });
  it.each([1, 2, 3])('pays neuf : l’âne attend près de la caravane, qui n’est libre qu’une fois la maison montée (pays %i)', (g) => {
    const e = allume(depart(g));
    const c = S.caravane(e)!;
    const v = S.attelage(e)!;
    expect(v.betes).toHaveLength(1);
    expect(v.betes[0]).toMatchObject({ espece: 'ane', avec: 'longe', etat: 1 });
    expect(Math.hypot(v.betes[0]!.x - c.x, v.betes[0]!.y - c.y)).toBeLessThan(9);
    expect(v.charrette).toBeNull();
    expect(v.refusCharrette).toMatch(/pièces de ta maison/);
    expect(ok(S.activerAttelage(e)).etat).toBe(e);
    expect(relue(e).simulation).toEqual(e.simulation);
  });
  it('pays déjà commencé, sa maison bâtie : l’âne et la charrette sont près d’elle, dehors', () => {
    let e = nouvelle(1);
    const d = M.carteDe(e)!.depart;
    e = ok(tracerPiece(e, { x: d.x + 24, y: d.y + 10 }, { x: d.x + 28, y: d.y + 13 }, { mur: 'bois', toit: 'chaume', sol: 'terre_battue' })).etat;
    e = allume(pret(ok(M.poserOuvertureAuPoint(e, 'porte', { x: d.x + 26, y: d.y + 13 }, 1, undefined, 'porte_planches')).etat));
    const v = S.attelage(e)!;
    for (const x of [v.betes[0]!, v.charrette!]) {
      expect(Math.hypot(x.x - d.x - 26, x.y - d.y - 11.5)).toBeLessThan(12);
      expect(M.lieuSous(e, x)).toBe('dehors');
    }
    expect(v.charrette!.bete).toBeNull();
  });
  it('les mesures sont celles du dessin', () => {
    for (const b of ['ane', 'cheval'] as const) {
      expect(TRAIN.menee[b]).toBeCloseTo(-PLACE_MENEE[b].x, 5);
      expect(TRAIN.droite).toBeCloseTo(PLACE_MENEE[b].y, 5);
      expect(TRAIN.brancards[b]).toBe(PLACE_BETE[b]);
      expect(TRAIN.araire[b]).toBe(BETE_ARAIRE[b]);
      expect(TRAIN.foulee[b]).toEqual(FICHES_BETES[b].foulee);
    }
    expect(TRAIN.pivot).toBe(PIVOT.x);
    expect(TRAIN.soc).toBeCloseTo(-PLACE_LABOUREUR.x, 5);
    expect(TRAIN.flanc).toBeCloseTo(-SELLE.flanc.y, 5);
    expect(ATTELAGE.sortes.charrette).toBe(SORTES_MAX);
  });
});

describe('transporter', () => {
  /** « Charger ces tas », puis « Décharger » : tout ce que le joueur a demandé, l'un après l'autre. */
  const charroi = (e: EtatJeu): EtatJeu => {
    const la = e.simulation!.stocks.find((x) => x.id === 'essai-1') ?? e.simulation!.stocks.find((x) => x.id === 'essai-0')!;
    const e1 = ok(S.ordonner(e, S.ID_JOUEUR, { genre: 'charger', point: { x: la.x - 1, y: la.y } }, { file: false })).etat;
    return ok(S.ordonner(e1, S.ID_JOUEUR, { genre: 'decharger' }, { file: true })).etat;
  };
  it('sans ordre, la charrette ne bouge jamais, même devant de gros tas', () => {
    const e = allume(aPorter(avec(1).e, { bois: 24, pierre: 16 }));
    const la = S.attelage(e)!.charrette!;
    const fin = suivre(e, 30, (x) => void expect(joueur(x).mene?.avec ?? 'bat').toBe('bat'));
    expect(S.attelage(fin)!.charrette).toMatchObject({ x: la.x, y: la.y, bete: null });
  });
  it('sur ordre, elle charge jusqu’à quatre sortes, puis décharge chacune dans sa réserve, bien plus vite qu’à bras', () => {
    const e0 = aPorter(avec(1).e, { bois: 12, pierre: 10, argile: 8 });
    const fini = (e: EtatJeu): boolean => !e.simulation!.stocks.some((s) => s.id.startsWith('essai-') || s.charrette) && !Object.keys(joueur(e).porte).length;
    const duree = (e: EtatJeu, voir: (e: EtatJeu) => void = () => undefined): number => { let n = 0; suivre(e, 80, (x) => { n++; voir(x); return fini(x); }); return n / 60; };
    const seul = avecSim(e0, { stocks: e0.simulation!.stocks.map((s) => (s.baluchon ? { ...s, contenu: (({ bois: _b, pierre: _p, ...c }) => c)(s.contenu) } : s)) });
    const bras = duree(seul);
    let sortes = 0;
    const poses = new Set<string>();
    const phrases_ = new Set<string>();
    const charrette = duree(charroi(allume(e0)), (e) => {
      verifierComptes(e);
      const p = joueur(e);
      const v = S.attelage(e)!;
      expect(v.charrette!.charge.length).toBeLessThanOrEqual(4);
      phrases_.add(S.gens(e)[0]!.phrase);
      if (p.mene?.avec !== 'charrette') return;
      poses.add(S.gens(e)[0]!.dessin.pose!);
      sortes = Math.max(sortes, v.charrette!.charge.length);
      expect(v.charrette).toMatchObject({ bete: 'ane' });
      expect(v.betes[0]!.dessin).toBe('attele');
      if (v.charrette!.charge.length) expect(v.charrette!.charge.reduce((n, x) => n + x.quantite, 0) / v.charrette!.plein).toBeCloseTo(v.charrette!.part, 5);
    });
    expect(poses).toContain('mener_bete');
    expect(sortes).toBe(3);
    expect([...phrases_]).toEqual(expect.arrayContaining(['Va atteler la charrette', 'Charge la charrette', 'Mène la charrette', 'Décharge la charrette']));
    expect(charrette, `à bras ${bras}`).toBeLessThan(bras * 0.8);
  });
  it('« Conduire ici » la mène et l’y laisse, avec son chargement, que personne ne range sans ordre', () => {
    let e = allume(aPorter(avec(1).e, { bois: 12, pierre: 6 }));
    const d = M.carteDe(e)!.depart;
    const but = { x: d.x + 16.5, y: d.y + 30.5 };
    e = ok(S.ordonner(e, S.ID_JOUEUR, { genre: 'charger', point: { x: d.x + 33.5, y: d.y + 9.5 } }, { file: false })).etat;
    e = ok(S.ordonner(e, S.ID_JOUEUR, { genre: 'conduire', point: but }, { file: true })).etat;
    e = suivre(e, 30, (x) => !joueur(x).ordres.length && !joueur(x).mene);
    const v = S.attelage(e)!.charrette!;
    expect(v.bete).toBeNull();
    expect(Math.hypot(v.x - but.x, v.y - but.y)).toBeLessThan(7);
    expect(v.charge.map((x) => x.ressource).sort()).toEqual(['bois', 'pierre']);
    expect(relue(e).simulation).toEqual(e.simulation);
    verifierComptes(e);
    const plusTard = S.avancer(e, 30);
    expect(S.attelage(plusTard)!.charrette!.charge.map((x) => x.ressource).sort()).toEqual(['bois', 'pierre']);
    expect(S.stocks(plusTard).some((s) => s.id.startsWith('charge-'))).toBe(false);
    // « Décharger là » : tout à terre.
    const la = suivre(ok(S.ordonner(plusTard, S.ID_JOUEUR, { genre: 'decharger', point: { x: but.x + 6, y: but.y } }, { file: false })).etat, 20, (x) => !joueur(x).ordres.length);
    expect(S.attelage(la)!.charrette!.charge).toEqual([]);
    verifierComptes(la);
  });
  it('chaque refus se dit en une phrase', () => {
    const e = allume(aPorter(avec(1).e, { bois: 12 }));
    const d = M.carteDe(e)!.depart;
    expect(refus(S.ordonner(e, S.ID_JOUEUR, { genre: 'decharger' }))).toBe('La charrette est vide.');
    expect(refus(S.ordonner(e, S.ID_JOUEUR, { genre: 'charger', point: { x: d.x + 5.5, y: d.y + 35.5 } }))).toBe('Il n’y a rien à charger ici : touche un tas, ton sac ou une réserve.');
    expect(refus(S.ordonner(allume(depart(1)), S.ID_JOUEUR, { genre: 'conduire', point: { x: d.x + 5.5, y: d.y + 35.5 } }))).toMatch(/pièces de ta maison/);
    expect(refus(S.ordonner(depart(1), S.ID_JOUEUR, { genre: 'conduire', point: { x: d.x + 5.5, y: d.y + 35.5 } }))).toMatch(/ne travaille pas encore/);
  });
  it('tant que la charrette est prise par la maison, l’âne porte sur son dos : une ou deux sortes', () => {
    const e = allume(aPorter(depart(1), { bois: 20 }));
    let bate = 0;
    suivre(e, 14, (x) => {
      const p = joueur(x);
      if (p.mene) expect(p.mene.avec).toBe('bat');
      if (p.mene && Object.keys(p.porte).length) { bate++; expect(Object.keys(p.porte).length).toBeLessThanOrEqual(2); expect(S.attelage(x)!.betes[0]).toMatchObject({ dessin: 'bate' }); }
    });
    expect(bate).toBeGreaterThan(10);
  });
  it('la bête et la charrette suivent sans sauter, et la partie relue continue pareil', () => {
    let e = charroi(allume(aPorter(avec(1).e, { bois: 24, pierre: 10 })));
    let avant: S.VueAttelage | null = null;
    for (let i = 0; i < 60 * 8 * 4; i++) {
      const x = S.avancer(e, 1 / 240);
      const v = S.attelage(x)!;
      const p = joueur(x).mene;
      if (avant?.charrette?.bete && v.charrette?.bete && p) {
        expect(Math.hypot(v.charrette.x - avant.charrette.x, v.charrette.y - avant.charrette.y), `pas ${i}`).toBeLessThan(0.6);
        expect(Math.abs(v.charrette.braquage)).toBeLessThanOrEqual(TRAIN.braquage + 1e-6);
      }
      if (i % 4 === 3) verifierPas(e, x);
      [e, avant] = [x, v];
    }
    const [un, deux] = [S.avancer(e, 3), S.avancer(relue(e), 3)];
    expect(deux.simulation).toEqual(un.simulation);
    let petits = e;
    for (let i = 0; i < 12; i++) petits = S.avancer(petits, 0.25);
    expect(petits.simulation).toEqual(un.simulation);
  });
  it('« Laisse les bêtes à leur piquet » : tout se fait à bras', () => {
    const e = ok(S.reglerAttelage(allume(aPorter(avec(1).e, { bois: 24 })), false)).etat;
    suivre(e, 8, (x) => void expect(joueur(x).mene).toBeUndefined());
  });
  it('une fois la maison montée, la caravane devient sa charrette ; ce qu’elle gardait reste sous la bâche', () => {
    let e = depart(1);
    const d = M.carteDe(e)!.depart;
    e = ok(tracerPiece(e, { x: d.x + 6, y: d.y + 30 }, { x: d.x + 10, y: d.y + 33 }, { mur: 'bois', toit: 'chaume', sol: 'bois' })).etat;
    e = ok(M.poserOuvertureAuPoint(e, 'porte', { x: d.x + 8, y: d.y + 33 }, 1, undefined, 'porte_planches')).etat;
    for (let i = 0; i < 60 && S.chantierDe(e, e.maisons[0]!.id); i++) e = S.avancer(e, 6);
    expect(S.chantierDe(e, e.maisons[0]!.id)).toBeNull();
    const reserve = e.simulation!.stocks.find((s) => s.objetId === 'caravane')!;
    e = avecSim(e, { stocks: e.simulation!.stocks.map((s) => (s === reserve ? { ...s, contenu: { ...s.contenu, graines_plants: (s.contenu.graines_plants ?? 0) + 5 } } : s)), bilan: { ...e.simulation!.bilan, recolte: { ...e.simulation!.bilan.recolte, graines_plants: (e.simulation!.bilan.recolte.graines_plants ?? 0) + 5 } } });
    e = allume(aPorter(e, { bois: 40, pierre: 20 }));
    expect(S.attelage(e)!.refusCharrette).toBeUndefined();
    e = suivre(charroi(e), 40, (x) => joueur(x).mene?.avec === 'charrette');
    expect(joueur(e).mene?.avec).toBe('charrette');
    expect(e.exterieurs.some((x) => x.id === 'caravane')).toBe(false);
    expect(S.attelage(e)!.charrette).not.toBeNull();
    expect(e.simulation!.stocks.some((s) => s.id.startsWith('bache-') && s.contenu.graines_plants === 5)).toBe(true);
    verifierComptes(e);
    expect(relue(e).simulation).toEqual(e.simulation);
  });
});

describe('labourer', () => {
  it('l’araire se fait avec six bûches, sans métier ; puis le champ est prêt trois fois plus vite', () => {
    const { e: e0, d } = avec(1);
    let e = allume(aPorter(e0, { bois: 12 }, 12));
    e = ok(S.fabriquerEquipement(e, 'araire')).etat;
    expect(refus(S.fabriquerEquipement(e, 'araire'))).toMatch(/travaille déjà/);
    e = suivre(e, 40, (x) => !!reg(x).araire);
    expect(S.attelage(e)!.araire).not.toBeNull();
    expect(e.simulation!.bilan.utilise.bois).toBeGreaterThanOrEqual(6);
    verifierComptes(e);
    const champ = (x: EtatJeu): EtatJeu => { const y = ok(S.creerChamp(x, rect(d.x + 12, d.y + 22, 14, 10), 'legumes')).etat; return { ...y, horloge: { ...y.horloge, heure: 8 } }; };
    const duree = (x: EtatJeu): number => { let n = 0; suivre(x, 60, (y) => { n++; if (joueur(y).mene?.avec === 'araire' && S.gens(y)[0]!.dessin.pose === 'labourer_araire') { laboure++; expect(S.attelage(y)!.araire!.bete).toBe('ane'); } laboureA = Math.max(laboureA, y.simulation!.parcelles[0]!.araire ?? 0); return y.simulation!.parcelles[0]!.phase !== 'friche'; }); return n / 60; };
    let laboure = 0;
    let laboureA = 0;
    const attelee = duree(champ(changer(e, { faim: 0, fatigue: 0 })));
    expect(laboureA).toBeGreaterThan(0.5);
    expect(laboure).toBeGreaterThan(60);
    const seul = duree(champ(ok(S.reglerAttelage(e, false)).etat));
    expect(attelee, `seul ${seul}`).toBeLessThan(seul * 0.5);
  });
});

it('un champ ouvert à l’araire rend un dixième de plus, une fois', () => {
  const { e, d } = avec(1);
  const p = ok(S.creerChamp(e, rect(d.x + 12, d.y + 22, 8, 6), 'legumes')).etat.simulation!.parcelles[0]!;
  const donne = (x: S.Parcelle): number => recolteDe(x)[0]![1];
  expect(donne({ ...p, araire: 1 }) / donne(p)).toBeCloseTo(1.1, 6);
  expect(donne({ ...p, araire: 0.4 })).toBe(donne(p));
  const m = ouvrir(ok(S.creerChamp(e, rect(d.x + 12, d.y + 22, 8, 6), 'legumes')).etat);
  acheverParcelle(m, { ...m.sim.parcelles[0]!, araire: 1 }, 'becher');
  expect(m.sim.parcelles[0]).toMatchObject({ phase: 'bechee', araire: 1 });
  acheverParcelle(m, m.sim.parcelles[0]!, 'recolter');
  expect(m.sim.parcelles[0]!.araire).toBeUndefined();
});

describe('soigner', () => {
  /** L'hiver, dehors et sans foin. */
  const auFroid = (): EtatJeu => {
    const e = jouer(allume(nouvelle(1)), 6, passif()).etat;
    expect(ane(e)).toMatchObject({ etat: 1 });
    expect(ane(e).faim).toBeLessThan(0.3);
    return changer({ ...e, horloge: { ...e.horloge, jour: 38, heure: 5 }, simulation: { ...e.simulation!, attelage: reg(e), stocks: e.simulation!.stocks.map((x) => ({ ...x, contenu: (({ paille: _p, fourrage: _f, ...c }) => c)(x.contenu) })) } }, { faim: 0.5 });
  };
  it('l’hiver, sans foin ni abri : on prévient, puis il tombe malade jusqu’au printemps ; il ne meurt jamais', () => {
    let e = auFroid();
    let [prevenu, malade] = [-1, -1];
    for (let i = 0; i < 24 * 10 - 6; i++) {
      e = S.avancer(e, 1);
      if (prevenu < 0 && phrases(e).some((p) => /^Ton âne va tomber malade/.test(p))) prevenu = i;
      if (malade < 0 && ane(e).malade !== undefined) malade = i;
      expect(ane(e).etat).toBeGreaterThanOrEqual(SOINS.plancher);
    }
    expect(malade).toBeGreaterThan(0);
    expect(malade - prevenu, 'prévenu bien avant').toBeGreaterThan(24);
    expect(phrases(e).some((p) => /^Ton âne est malade et ne travaille plus/.test(p))).toBe(true);
    expect(S.attelage(e)!.betes[0]).toMatchObject({ dessin: 'couche', phrase: 'Est malade', refus: expect.stringMatching(/est malade/) });
    expect(relue(e).simulation).toEqual(e.simulation);
    e = jours(e, 2);
    expect(reg(e).betes).toHaveLength(1);
    expect(ane(e).malade).toBeUndefined();
    expect(ane(jours(e, 5)).etat).toBeGreaterThan(0.95);
  });
  it('malade, quelques jours à l’abri avec du foin le remettent sur pied avant le printemps', () => {
    let e = nouvelle(1);
    const d = M.carteDe(e)!.depart;
    e = ok(tracerPiece(e, { x: d.x + 24, y: d.y + 10 }, { x: d.x + 28, y: d.y + 13 }, { mur: 'bois', toit: 'chaume', sol: 'terre_battue' })).etat;
    e = allume(pret(ok(M.poserOuvertureAuPoint(e, 'porte', { x: d.x + 26, y: d.y + 13 }, 1, undefined, 'porte_planches')).etat));
    const s = e.simulation!;
    e = avecSim(e, { stocks: [...s.stocks, { id: 'sol-900', genre: 'sol', x: d.x + 31.5, y: d.y + 11.5, contenu: { fourrage: 20 } }], bilan: { ...s.bilan, recolte: { ...s.bilan.recolte, fourrage: 20 } } });
    e = changer({ ...e, horloge: { ...e.horloge, jour: 39, heure: 5 } }, { malade: 0, etat: 0.2, x: d.x + 29.8, y: d.y + 11.5, piquet: { x: d.x + 29.8, y: d.y + 11.5 }, choisi: true });
    expect(ane(jours(e, 2)).malade).toBeGreaterThan(30);
    e = jours(e, 5);
    expect(ane(e).malade).toBeUndefined();
    expect(ane(e).etat).toBeGreaterThanOrEqual(SOINS.gueri);
    verifierComptes(e);
  });
  it('près du foin et d’un mur, il passe l’hiver en forme ; son piquet y va de lui-même', () => {
    let e = nouvelle(1);
    const d = M.carteDe(e)!.depart;
    e = ok(tracerPiece(e, { x: d.x + 24, y: d.y + 10 }, { x: d.x + 28, y: d.y + 13 }, { mur: 'bois', toit: 'chaume', sol: 'terre_battue' })).etat;
    e = pret(ok(M.poserOuvertureAuPoint(e, 'porte', { x: d.x + 26, y: d.y + 13 }, 1, undefined, 'porte_planches')).etat);
    e = allume(ok(M.poserExterieur(e, { type: 'meule_foin', point: { x: d.x + 32, y: d.y + 12 } })).etat);
    e = pret(e);
    const s = e.simulation!;
    e = avecSim(e, { stocks: s.stocks.map((x) => (e.exterieurs.some((o) => o.type === 'meule_foin' && o.id === x.objetId) ? { ...x, contenu: { fourrage: 25 } } : x)), bilan: { ...s.bilan, recolte: { ...s.bilan.recolte, fourrage: 25 } } });
    e = changer({ ...e, horloge: { ...e.horloge, jour: 38, heure: 5 } }, { x: d.x + 6.5, y: d.y + 6.5, piquet: { x: d.x + 6.5, y: d.y + 6.5 } });
    e = jours(e, 9);
    expect(ane(e).etat).toBeGreaterThan(0.95);
    expect(ane(e).faim).toBeLessThan(0.6);
    expect(e.simulation!.bilan.mange.fourrage).toBeGreaterThan(4);
    expect(Math.hypot(ane(e).x - d.x - 28, ane(e).y - d.y - 12)).toBeLessThan(8);
    verifierComptes(e);
  });
  it('on bâtit là où il attend : il se range à côté, dehors', () => {
    let e = allume(nouvelle(1));
    const { x, y } = ane(e);
    e = ok(tracerPiece(e, { x: x - 2.5, y: y - 2.5 }, { x: x + 2.5, y: y + 2.5 }, { mur: 'bois', toit: 'chaume', sol: 'terre_battue' })).etat;
    e = S.avancer(pret(ok(M.poserOuvertureAuPoint(e, 'porte', { x, y: y + 2.5 }, 1, undefined, 'porte_planches')).etat), 2);
    expect(M.lieuSous(e, ane(e))).toBe('dehors');
    expect(M.lieuSous(e, S.attelage(e)!.charrette!)).toBe('dehors');
  });
  it('deux charrettes, deux meneurs : chacun la sienne, chacune son chargement', () => {
    let e = allume(aPorter(avec(1).e, { bois: 12, pierre: 8 }));
    const d = M.carteDe(e)!.depart;
    const a = reg(e);
    const p = joueur(e);
    e = avecSim(e, {
      attelage: { ...a, betes: [...a.betes, { ...ane(e), id: 'bete-901', x: d.x + 24.5, y: d.y + 24.5, piquet: { x: d.x + 24.5, y: d.y + 24.5 } }], charrettes: [...a.charrettes, { id: 'charrette-901', x: d.x + 28.5, y: d.y + 28.5, angle: 0 }] },
      personnes: [p, { ...p, id: 'aide', nom: 'Aubin', statut: 'solde' as const, x: p.x + 2, contrat: { salaire: 0, payeJusqua: 1e9, depuis: 0, abrite: 0 } }].map((q) => ({ ...q, autonome: false })),
    });
    e = ok(S.ordonner(e, S.ID_JOUEUR, { genre: 'conduire', point: { x: d.x + 12.5, y: d.y + 32.5 }, charretteId: a.charrettes[0]!.id }, { file: false })).etat;
    e = ok(S.ordonner(e, 'aide', { genre: 'charger', point: { x: d.x + 33.5, y: d.y + 9.5 }, charretteId: 'charrette-901' }, { file: false })).etat;
    let ensemble = 0;
    e = suivre(e, 20, (x) => { if (S.attelage(x)!.charrettes.filter((c) => c.bete).length === 2) ensemble++; return x.simulation!.personnes.every((q) => !q.ordres.length); });
    expect(ensemble).toBeGreaterThan(5);
    const v = S.attelage(e)!.charrettes;
    expect(v.find((c) => c.id === 'charrette-901')!.charge.length).toBe(2);
    expect(v.find((c) => c.id !== 'charrette-901')!.charge).toEqual([]);
    verifierComptes(e);
    expect(relue(e).simulation).toEqual(e.simulation);
  });
  it('« L’attacher ici » : quelqu’un l’y mène, et il y reste', () => {
    let e = allume(nouvelle(1));
    const d = M.carteDe(e)!.depart;
    const la = { x: d.x + 8.5, y: d.y + 30.5 };
    expect(S.demandesBete(e, ane(e).id).map((x) => [x.id, x.possible])).toEqual([['attacher', true], ['abri', false], ['foin', true]]);
    e = ok(S.placerPiquet(e, ane(e).id, la)).etat;
    let mene = 0;
    e = suivre(e, 12, (x) => { if (joueur(x).mene && S.gens(x)[0]!.dessin.pose === 'mener_bete') mene++; return !ane(x).demande && !ane(x).va; });
    expect(mene).toBeGreaterThan(5);
    expect(Math.hypot(ane(e).x - la.x, ane(e).y - la.y)).toBeLessThan(0.1);
    expect(joueur(e).mene).toBeUndefined();
  });
});

describe('le cheval', () => {
  /** Un pays où l'on a un cheval, à deux pas. */
  const cavalier = (g = 1): EtatJeu => {
    const e = allume(nouvelle(g));
    const p = joueur(e);
    return avecSim(e, { attelage: { ...reg(e), betes: [...reg(e).betes, { ...ane(e), id: 'bete-900', espece: 'cheval', nom: 'Bayard', x: p.x + 3, y: p.y, piquet: { x: p.x + 3, y: p.y } }] } });
  };
  it('s’achète au marchand, si l’on a de quoi le payer, le loger et le nourrir', () => {
    let e = allume(accueillant(1));
    expect(refus(S.acheterCheval(e))).toMatch(/marchand ambulant/);
    for (let i = 0; i < 24 * 20 && !S.gens(e).some((g) => g.etal === 'tenir'); i++) e = S.avancer(e, 1);
    expect(refus(S.acheterCheval(avecSim(e, { pieces: 10 })))).toMatch(/Il te manque 590 pièces/);
    e = avecSim(e, { pieces: 2000 });
    expect(refus(S.acheterCheval(e))).toMatch(/abri/);
    const d = M.carteDe(e)!.depart;
    e = ok(tracerPiece(e, { x: d.x + 24, y: d.y + 30 }, { x: d.x + 28, y: d.y + 33 }, { mur: 'bois', toit: 'chaume', sol: 'terre_battue' })).etat;
    e = pret(ok(M.poserOuvertureAuPoint(e, 'porte', { x: d.x + 26, y: d.y + 33 }, 1, undefined, 'porte_planches')).etat);
    e = avecSim(e, { stocks: e.simulation!.stocks.map((s) => ({ ...s, contenu: (({ paille: _p, fourrage: _f, ...c }) => c)(s.contenu) })) });
    expect(refus(S.acheterCheval(e))).toMatch(/de quoi nourrir toutes tes bêtes : garde au moins 17 bottes/);
    e = avecSim(e, { stocks: e.simulation!.stocks.map((s, i) => (i ? s : { ...s, contenu: { ...s.contenu, fourrage: 40 } })) });
    expect(ACHATS.prix.cheval).toBe(600);
    expect(S.attelage(e)!.cheval).toEqual({ prix: 600, possible: true });
    const a = ok(S.acheterCheval(e)).etat;
    expect(reg(a).betes.map((b) => b.espece)).toEqual(['ane', 'cheval']);
    expect(a.simulation!.pieces).toBe(1400);
    // Autant qu'on peut en loger et en nourrir : quatorze mètres de mur, quatre bêtes.
    const b = ok(S.acheterBete(ok(S.acheterBete(a, 'ane')).etat, 'cheval')).etat;
    expect(reg(b).betes.map((x) => x.espece)).toEqual(['ane', 'cheval', 'ane', 'cheval']);
    expect(new Set(reg(b).betes.map((x) => `${x.nom}`)).size).toBe(4);
    expect(refus(S.acheterBete(avecSim(b, { pieces: 9999 }), 'ane'))).toMatch(/abriter 4 bêtes, pas davantage/);
    const c = ok(S.acheterCharrette(ok(S.acheterCharrette(b)).etat)).etat;
    expect(S.attelage(c)!.charrettes).toHaveLength(3);
    expect(relue(c).simulation).toEqual(c.simulation);
  });
  it.each([1, 2, 4])('un long trajet se fait à cheval : il monte, trotte, met pied à terre, et arrive bien plus tôt (pays %i)', (g) => {
    const e0 = cavalier(g);
    const d = M.carteDe(e0)!.depart;
    // Le plus loin que l'on puisse aller à pied, dans ce qu'il connaît.
    const but = [{ x: 90, y: 0 }, { x: -80, y: 0 }, { x: 0, y: 90 }, { x: 0, y: -80 }, { x: 65, y: 65 }, { x: -60, y: 60 }].map((v) => ({ x: d.x + 20.5 + v.x, y: d.y + 20.5 + v.y })).find((p) => { if (p.x < 0 || p.y < 0) return false; const r = S.allerA(e0, p); return r.ok && r.atteint && Math.hypot(r.arrivee!.x - p.x, r.arrivee!.y - p.y) < 2; })!;
    expect(but).toBeDefined();
    const aller = (e: EtatJeu) => {
      const poses: string[] = [];
      let n = 0;
      const fin = suivre(ok(S.allerA(e, but)).etat, 20, (x, avant) => { n++; verifierPasLong(avant, x); const v = S.gens(x)[0]!; if (poses.at(-1) !== v.dessin.pose) poses.push(v.dessin.pose!); return !!joueur(x).activite.halte; });
      return { n, poses, fin };
    };
    const pied = aller(allume(nouvelle(g)));
    const monte = aller(e0);
    expect(monte.poses).toEqual(expect.arrayContaining(['monter_en_selle', 'cavalier']));
    expect(monte.poses.filter((p) => p === 'monter_en_selle')).toHaveLength(2);
    expect(monte.n).toBeLessThan(pied.n);
    expect(Math.hypot(joueur(monte.fin).x - but.x, joueur(monte.fin).y - but.y)).toBeLessThan(2.5);
    expect(joueur(monte.fin).mene).toBeUndefined();
    expect(relue(monte.fin).simulation).toEqual(monte.fin.simulation);
  });
  it('en route à cheval, la partie relue continue pareil', () => {
    const e0 = cavalier(1);
    const d = M.carteDe(e0)!.depart;
    let e = ok(S.allerA(e0, { x: d.x + 100, y: d.y + 20 })).etat;
    e = suivre(e, 5, (x) => joueur(x).mene?.avec === 'selle' && !joueur(x).mene!.geste && joueur(x).chemin.length > 0);
    expect(joueur(e).mene?.avec).toBe('selle');
    expect(S.avancer(relue(e), 4).simulation).toEqual(S.avancer(e, 4).simulation);
  });
});
const verifierPasLong = (avant: EtatJeu, e: EtatJeu): void => { const [a, b] = [joueur(avant), joueur(e)]; expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThan(2.2); };

it('la charrette ne glisse jamais de côté : l’essieu suit', () => {
  let b = { x: 0, y: 0, angle: 0 };
  let c = { x: -2.92, y: 0, angle: 0 };
  for (let i = 0; i < 400; i++) {
    const p = { x: 1.62 + Math.min(i, 100) * 0.1, y: Math.max(0, i - 100) * 0.1 };
    const s = suivreMeneur('charrette', 'ane', b, c, p, 1);
    const [dx, dy] = [s.charrette!.x - c.x, s.charrette!.y - c.y];
    expect(Math.abs(-Math.sin(c.angle) * dx + Math.cos(c.angle) * dy)).toBeLessThan(0.11);
    [b, c] = [s.bete, s.charrette!];
  }
  expect(c.angle).toBeCloseTo(Math.PI / 2, 1);
});

it('un bon joueur passe la première année avec ses bêtes, sans y perdre', () => {
  for (const g of [1, 4, 9]) {
    const a = jouer(allume(nouvelle(g)), 60, bonJoueur());
    verifierComptes(a.etat);
    expect(a.jourAbri!).toBeLessThan(30);
    // Mesuré sur vingt pays : jour 27,9 en moyenne (27,0 sans les bêtes), 36 au plus tard ; l'hiver commence au jour 38.
    expect(a.jourFoyer!).toBeLessThan(38);
    expect(a.santeMin).toBeGreaterThan(0.6);
    expect(ane(a.etat).etat).toBeGreaterThanOrEqual(SOINS.plancher);
  }
}, 600_000);
