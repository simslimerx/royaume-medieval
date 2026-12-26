import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { SOL_EAU, indiceSol } from '../../src/carte/lecture';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { COLLETS, PECHE } from '../../src/simulation/donnees/peche';
import { fermer, ouvrir } from '../../src/simulation/monde';
import { bergeSous, gaterLeFrais, partDuMoment, trouverBerge } from '../../src/simulation/peche';
import { chanceDuCollet, passerCollets } from '../../src/simulation/pieges';
import { animauxDuBloc } from '../../src/carte/animaux';
import { estLievre } from '../../src/rendu/nature/lievre';
import { brancher, depart, ok, phrases, refus } from './joueur';
import { verifierComptes, verifierPas } from './verifier';

brancher();
S.lecturesSeveres(true);
/** Un pays où l'on pêche, avec des fagots d'osier dans le baluchon. */
const pays = (graine: number, osier = 6): EtatJeu => {
  const e = ok(S.activerPeche(depart(graine))).etat;
  const s = e.simulation!;
  return osier ? { ...e, simulation: { ...s, bilan: { ...s.bilan, depart: { ...s.bilan.depart, osier } }, stocks: s.stocks.map((x) => (x.baluchon ? { ...x, contenu: { ...x.contenu, osier } } : x)) } } : e;
};
const relue = (e: EtatJeu): EtatJeu => ok(M.deserialiser(M.serialiser(e)) as { ok: true; etat: EtatJeu }).etat;
const herbes = (e: EtatJeu) => {
  const d = M.carteDe(e)!.depart;
  const o = { x: d.x + 20, y: d.y + 20 };
  return M.blocsVisibles(e, { x0: o.x - 60, y0: o.y - 60, x1: o.x + 60, y1: o.y + 60 }).flatMap(({ bx, by }) => M.sauvagesDuBloc(e, bx, by)).filter((s) => s.type === 'herbes_hautes' || s.type === 'fougere').sort((a, b) => Math.hypot(a.x - o.x, a.y - o.y) - Math.hypot(b.x - o.x, b.y - o.y));
};
/** Tend un collet dans les premières herbes qui en veulent. */
const poserUn = (e: EtatJeu): EtatJeu => {
  for (const s of herbes(e)) {
    const a = S.actionsSur(e, { sauvageId: s.id }).find((x) => x.id === 'collet' && x.nom === 'Poser un collet');
    if (a?.possible) return ok(S.ordonner(e, S.ID_JOUEUR, a.demande, { file: true })).etat;
  }
  throw new Error('nulle part où poser un collet');
};

describe('le réglage', { timeout: 120_000 }, () => {
  it('éteint, rien ne change et rien ne se montre', () => {
    const e = depart(2);
    const b = trouverBerge(e)!;
    expect(S.actionsSur(e, { point: b.pied }).some((a) => a.id === 'pecher' || a.id === 'collet')).toBe(false);
    expect([S.peche(e), S.collets(e), S.lignesTendues(e), S.lapinsPris(e)]).toEqual([null, [], [], {}]);
    expect(refus(S.ordonner(e, S.ID_JOUEUR, { genre: 'pecher', point: b.pied }))).toBe('On ne pêche pas encore ici.');
    expect(S.avancer(e, 30).simulation!.peche).toBeUndefined();
  });
  it('s’allume une seule fois, et se garde', () => {
    const e = pays(2);
    expect(ok(S.activerPeche(e)).etat).toBe(e);
    expect(relue(e).simulation).toEqual(e.simulation);
  });
});

describe('pêcher à la ligne', { timeout: 120_000 }, () => {
  it.each([1, 2, 3, 4, 5, 6, 7, 8])('on touche la berge ou l’eau tout près, et l’on se tient au sec (pays %i)', (g) => {
    const e = pays(g);
    const carte = M.carteDe(e)!;
    const b = trouverBerge(e)!;
    expect(indiceSol(carte, b.pied.x, b.pied.y)).not.toBe(SOL_EAU);
    for (const point of [b.pied, b.eau]) {
      expect(bergeSous(e, point)).not.toBeNull();
      expect(S.actionsSur(e, { point })[0]).toMatchObject({ id: 'pecher', nom: 'Pêcher à la ligne', possible: true });
    }
    expect(bergeSous(e, { x: carte.depart.x + 20, y: carte.depart.y + 20 })).toBeNull();
  });
  it('sans osier, il dit quoi couper ; avec, il fait sa ligne lui-même puis va pêcher', { timeout: 60_000 }, () => {
    const b = trouverBerge(pays(2))!;
    expect(S.actionsSur(pays(2, 0), { point: b.pied })[0]).toMatchObject({ possible: false, raison: expect.stringContaining('osier') });
    let e = ok(S.ordonner(pays(2), S.ID_JOUEUR, { genre: 'pecher', point: b.pied })).etat;
    let tendue = false;
    for (let i = 0; i < 60 * 9; i++) {
      const avant = e;
      e = S.avancer(e, 1 / 60);
      verifierPas(avant, e);
      const l = S.lignesTendues(e)[0];
      const p = e.simulation!.personnes[0]!;
      if (l) { tendue = true; expect(Math.hypot(p.x - b.pied.x, p.y - b.pied.y)).toBeLessThan(1.1); }
    }
    expect(tendue).toBe(true);
    expect(e.simulation!.peche!.ligne!.usure).toBeGreaterThan(1.9);
    expect(e.simulation!.bilan.utilise).toMatchObject({ bois: 1, osier: 1 });
    expect(e.simulation!.taches.some((t) => t.genre === 'pecher')).toBe(false);
    expect(e.simulation!.peche!.lancers).toBeGreaterThanOrEqual(1);
    verifierComptes(e);
    expect(relue(e).simulation).toEqual(e.simulation);
  });
  it.each([1, 2, 3])('dès le premier jour, sans aucun outil ni rien d’autre que son baluchon : il coupe l’osier, fait sa ligne et noue ses collets (pays %i)', (g) => {
    let e = pays(g, 0);
    const sans = <T extends { outils?: number }>({ outils: _outils, ...c }: T) => c;
    const s = e.simulation!;
    e = { ...e, simulation: { ...s, bilan: { ...s.bilan, depart: sans(s.bilan.depart) }, stocks: s.stocks.map((x) => ({ ...x, contenu: sans(x.contenu) })), importances: { fabriquer_outil: 0 } } };
    expect(e.simulation!.peche!.ligne).toBeUndefined();
    const ou = S.trouverOu(e, 'osier')!;
    e = ok(S.ordonner(e, S.ID_JOUEUR, S.actionsSur(e, ou.cible).find((a) => a.id === 'osier' && a.possible)!.demande)).etat;
    for (let i = 0; i < 12 && !(S.quantiteDe(e, 'osier') >= 5); i++) e = S.avancer(e, 1);
    expect(M.jourDe(e)).toBeLessThan(1);
    e = poserUn(ok(S.ordonner(e, S.ID_JOUEUR, { genre: 'pecher', point: trouverBerge(e)!.pied })).etat);
    for (let i = 0; i < 30 && !(S.peche(e)!.poses && e.simulation!.peche!.ligne); i++) e = S.avancer(e, 1);
    expect(S.peche(e)).toMatchObject({ poses: 1, prets: 1, ligne: expect.any(Number) });
    verifierComptes(e);
  });
  it('mord mieux à l’aube et au crépuscule, pas sous la glace, et jamais sans fin', () => {
    const a = (heure: number, jour = 5): EtatJeu => { const e = pays(1); return { ...e, horloge: { ...e.horloge, heure, jour } }; };
    expect(partDuMoment(ouvrir(a(6)))).toBeGreaterThan(partDuMoment(ouvrir(a(9))));
    expect(partDuMoment(ouvrir(a(20)))).toBeGreaterThan(partDuMoment(ouvrir(a(13))));
    const point = trouverBerge(a(9))!.pied;
    expect(refus(S.ordonner(a(9, 44), S.ID_JOUEUR, { genre: 'pecher', point }))).toMatch(/glace/);
    const e = a(9);
    const vide = { ...e, simulation: { ...e.simulation!, peche: { ...e.simulation!.peche!, eaux: { reste: 0, pas: e.simulation!.pas } } } };
    expect(refus(S.ordonner(vide, S.ID_JOUEUR, { genre: 'pecher', point }))).toBe('Le poisson est devenu méfiant : laisse-le tranquille 3 jours.');
  });
  it('le poisson frais se garde peu, sauf par grand froid', () => {
    const un = (jour: number): number => {
      const e = pays(1);
      const m = ouvrir({ ...e, horloge: { ...e.horloge, jour }, simulation: { ...e.simulation!, stocks: e.simulation!.stocks.map((s) => (s.baluchon ? { ...s, contenu: { ...s.contenu, poisson: 1 } } : s)) } });
      gaterLeFrais(m);
      return fermer(m).simulation!.stocks.find((s) => s.baluchon)!.contenu.poisson!;
    };
    expect(un(5)).toBeCloseTo(0.8);
    expect(un(44)).toBeCloseTo(0.95);
  });
});

describe('les collets', { timeout: 120_000 }, () => {
  it('se posent dans les herbes ou en lisière, prennent un lapin en quelques jours, et se relèvent', { timeout: 120_000 }, () => {
    let e = pays(1);
    for (let i = 0; i < 4; i++) e = poserUn(e);
    e = S.avancer(e, 20);
    expect(S.collets(e).length).toBe(4);
    expect(S.peche(e)).toMatchObject({ prets: 0, poses: 4 });
    let vu = false;
    let retendu = false;
    for (let i = 0; i < 24 * 12 && !retendu; i++) {
      e = S.avancer(e, 1);
      const c = S.collets(e).find((x) => x.prise);
      if (c && !vu) {
        vu = true;
        expect(phrases(e).some((p) => /pris dans ton collet/.test(p))).toBe(true);
        expect(S.actionsSur(e, { point: c })[0]).toMatchObject({ nom: 'Relever le collet', donne: [['viande', 0.25], ['peaux', 0.25]] });
        expect(relue(e).simulation).toEqual(e.simulation);
      }
      retendu = (e.simulation!.bilan.recolte.viande ?? 0) > 0;
    }
    expect(vu && retendu).toBe(true);
    expect(S.collets(e).length).toBe(4);
    verifierComptes(e);
  });
  it('près d’un groupe du décor, la bête est de son espèce : lapin ou lièvre', () => {
    const vues = new Set<string>();
    for (let g = 1; g <= 12 && vues.size < 2; g++) {
      const e = pays(g);
      const carte = M.carteDe(e)!;
      for (let by = 0; by < carte.cote / 32; by++) for (let bx = 0; bx < carte.cote / 32; bx++) for (const a of animauxDuBloc(carte, bx, by)) {
        const espece = estLievre(a) ? 'lievre' : 'lapin';
        if (a.espece !== 'lapin' || vues.has(espece)) continue;
        for (let jour = 1; jour < 30; jour++) {
          const m = ouvrir({ ...e, horloge: { ...e.horloge, jour, heure: COLLETS.heure }, simulation: { ...e.simulation!, pas: 3000, peche: { ...e.simulation!.peche!, gibier: { reste: 1, pas: 3000 }, collets: [{ id: 'collet-9', x: a.x, y: a.y, depuis: 0, usure: 0 }] } } });
          passerCollets(m);
          const c = m.sim.peche!.collets[0]!;
          if (!c.prise) continue;
          expect(m.sim.peche!.coins[0]!.groupe).toBe(a.id);
          expect(c.prise.espece).toBe(espece);
          vues.add(espece);
        }
      }
    }
    expect([...vues].sort()).toEqual(['lapin', 'lievre']);
  });
  it('déclenché à vide, il ne prend rien tant qu’on ne l’a pas retendu', () => {
    let e = S.avancer(poserUn(pays(1)), 10);
    const c = e.simulation!.peche!.collets[0]!;
    e = { ...e, simulation: { ...e.simulation!, peche: { ...e.simulation!.peche!, collets: [{ ...c, detendu: true }] } } };
    expect(relue(e).simulation).toEqual(e.simulation);
    expect(S.collets(e)[0]).toMatchObject({ etat: 'detendu' });
    const a = S.actionsSur(e, { point: c })[0]!;
    expect(a).toMatchObject({ nom: 'Retendre le collet', possible: true });
    e = ok(S.ordonner(e, S.ID_JOUEUR, a.demande)).etat;
    for (let i = 0; i < 12 && S.collets(e)[0]!.etat === 'detendu'; i++) e = S.avancer(e, 1);
    expect(S.collets(e)[0]).toMatchObject({ id: c.id, etat: 'tendu' });
  });
  it('ailleurs, trop près ou trop nombreux : une phrase le dit', () => {
    const e = pays(1);
    const d = M.carteDe(e)!.depart;
    const s = herbes(e).find((x) => S.actionsSur(e, { sauvageId: x.id })[0]?.id === 'collet')!;
    const f = ok(S.designer(e, { genre: 'poser_collet', point: s })).etat;
    expect(refus(S.designer(f, { genre: 'poser_collet', point: { x: s.x + 1, y: s.y } }))).toMatch(/tout près/);
    expect(refus(S.designer(e, { genre: 'poser_collet', point: { x: Number.NaN, y: d.y } }))).toMatch(/herbes hautes/);
    const pleins = { ...e, simulation: { ...e.simulation!, peche: { ...e.simulation!.peche!, collets: Array.from({ length: COLLETS.max }, (_, i) => ({ id: `collet-${i}`, x: 0, y: i * 5, depuis: 0, usure: 0 })) } } };
    expect(refus(S.designer(pleins, { genre: 'poser_collet', point: s }))).toMatch(/c’est assez/);
  });
  it('serrés les uns contre les autres, ils ne prennent plus rien', () => {
    const e = pays(1);
    const chance = (n: number): number => {
      const collets = Array.from({ length: n }, (_, i) => ({ id: `collet-${i}`, x: 100 + 4 * i, y: 100, depuis: 0, usure: 0 }));
      return chanceDuCollet(ouvrir({ ...e, simulation: { ...e.simulation!, peche: { ...e.simulation!.peche!, collets } } }), collets[0]!);
    };
    expect(chance(1)).toBeGreaterThan(chance(3));
    expect(chance(5)).toBe(0);
  });
});

describe('l’équilibre', { timeout: 120_000 }, () => {
  it('au plus un tiers de la nourriture d’une personne, quoi qu’on fasse', () => {
    const [n, j] = [15, 1];
    const poisson = PECHE.prise.reduce((s, x) => s + x, 0) / 2 * 1.5;
    const lapin = COLLETS.donne.viande! * 2.2;
    const total = (PECHE.fonds.plein + n * PECHE.fonds.parJour) * poisson + (COLLETS.fonds.plein + n * COLLETS.fonds.parJour) * lapin;
    expect(total / n).toBeLessThanOrEqual(j / 3 + 0.001);
  });
  it('pris en un grand pas ou en petits, le même résultat ; et une vraie aide en quinze jours', { timeout: 120_000 }, () => {
    const deux = (pas: number): EtatJeu => {
      let e = poserUn(poserUn(pays(2)));
      const point = trouverBerge(e)!.pied;
      for (let j = 0; j < 15; j++) {
        const r = S.ordonner(e, S.ID_JOUEUR, { genre: 'pecher', point }, { file: true });
        if (r.ok) e = r.etat;
        for (let h = 0; h < 24; h += pas) e = S.avancer(e, pas);
      }
      return e;
    };
    const [a, b] = [deux(24), deux(6)];
    expect(b.simulation).toEqual(a.simulation);
    const { poisson = 0, viande = 0 } = a.simulation!.bilan.recolte;
    const parJour = (poisson * 1.5 + viande * 2.2) / 15;
    expect(parJour).toBeGreaterThan(0.1);
    expect(parJour).toBeLessThan(0.34);
  });
});

describe('pêcher dans l’eau que l’on a creusée', { timeout: 120_000 }, () => {
  /** Au bord d'une rivière : une bande de terre qui en part, et ses cases creusées, en eau depuis `jours`. */
  const creuse = (reliee: boolean, jours: number): { e: EtatJeu; bout: { x: number; y: number } } => {
    const e0 = ok(S.activerTerrassement(pays(2))).etat;
    const carte = M.carteDe(e0)!;
    const eau = (x: number, y: number): boolean => indiceSol(carte, x, y) === SOL_EAU;
    const b = trouverBerge(e0)!;
    for (let y = Math.floor(b.pied.y) - 30; y < b.pied.y + 30; y++) for (let x = Math.floor(b.pied.x) - 30; x < b.pied.x + 30; x++) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const ligne = Array.from({ length: 16 }, (_, k) => ({ x: x + dx * k, y: y + dy * k }));
      if (!eau(x - dx, y - dy) || ligne.some((c) => eau(c.x, c.y) || indiceSol(carte, c.x, c.y) < 0)) continue;
      const fin = ligne[15]!;
      // Le bout du canal doit être loin de toute autre eau, et découvert.
      if (bergeSous(e0, { x: fin.x + 0.5, y: fin.y + 0.5 }, 6) || !M.estDecouvert(e0, fin.x, fin.y)) continue;
      const cases = reliee ? ligne : ligne.slice(10);
      const s = e0.simulation!;
      const pas = s.pas + jours * 1440;
      const e = { ...e0, simulation: { ...s, pas, terrassement: { ...s.terrassement!, canaux: cases.map((c) => ({ ...c, depuis: s.pas })) } } };
      if (bergeSous(e, { x: fin.x + 0.5, y: fin.y + 0.5 }, 2)?.creusee) return { e, bout: { x: fin.x + 0.5, y: fin.y + 0.5 } };
    }
    throw new Error('aucun endroit où creuser');
  };
  const action = (x: { e: EtatJeu; bout: { x: number; y: number } }) => S.actionsSur(x.e, { point: x.bout }).find((a) => a.id === 'pecher')!;
  it('un canal relié à la rivière a du poisson, et l’on s’y rend pour pêcher', () => {
    const x = creuse(true, 7);
    expect(bergeSous(x.e, x.bout)!.creusee!.poisson).toBe(1);
    expect(action(x).possible).toBe(true);
    let e = ok(S.ordonner(x.e, S.ID_JOUEUR, action(x).demande)).etat;
    for (let i = 0; i < 60 && !e.simulation!.peche!.lancers; i++) e = S.avancer(e, 0.5);
    expect(e.simulation!.peche!.lancers).toBeGreaterThan(0);
  });
  it('un bassin fermé n’en a pas, un canal tout neuf pas encore : la fiche le dit', () => {
    expect(action(creuse(false, 30))).toMatchObject({ possible: false, raison: 'Il n’y a pas de poisson dans ce bassin : il n’est relié à aucune rivière ni à aucun lac.' });
    expect(action(creuse(true, 0))).toMatchObject({ possible: false, raison: 'L’eau vient d’arriver ici : le poisson la suivra dans quelques jours.' });
  });
});
