import { afterEach, describe, expect, it } from 'vitest';
import { climatPour, generateur as vrai } from '../../src/carte';
import { type Carte, EAUX, type Generateur, SOLS, type Sauvage } from '../../src/carte/contrat';
import type { EtatJeu, TracePose } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import type { Vec } from '../../src/rendu/contrat';
import * as S from '../../src/simulation';
import { morceauDe, regionEn } from '../../src/simulation/blocs';
import { CASES_MAX, type Facons, avecPart, chercherChemin, chercherParTranches, longueurChemin, praticable } from '../../src/simulation/chemin';
import { MARCHE } from '../../src/simulation/donnees/travaux';
import { auSecSelonCarte, blocsDe, coutCase, coutEn, grilleDe, peutEtreRelie, voieLibre } from '../../src/simulation/grille';
import { coutsTerre, texteTerre } from '../../src/simulation/terre';
import { climat, generateur as faux } from '../modele/fausse-carte';
import { nouvelle, ok, pret } from './joueur';

const enVrai = (): void => M.brancherCarte(vrai, climatPour);
afterEach(enVrai);
/** Un pays de 1000 m dessiné à la main : de l'herbe, et ce que dit `sol`. */
function dessine(sol: (x: number, y: number) => 'riviere' | 'montagne' | null, rochers: readonly Vec[] = []): EtatJeu {
  const g: Generateur = {
    ...faux,
    genererCarte(graine, taille): Carte {
      const c = faux.genererCarte(graine, taille);
      for (let y = 0; y < c.cote; y++) for (let x = 0; x < c.cote; x++) {
        const s = sol(x, y);
        c.sols[y * c.cote + x] = SOLS.indexOf(s === 'riviere' ? 'eau' : (s ?? 'plaine'));
        c.eaux[y * c.cote + x] = s === 'riviere' ? EAUX.indexOf('riviere') : 0;
      }
      return { ...c, lieux: [] };
    },
    sauvagesDuBloc: (_c, bx, by) => rochers.flatMap((r, n): Sauvage[] => (r.x >> 5 === bx && r.y >> 5 === by ? [{ id: `s:${bx}:${by}:${n}`, sorte: 'rocher', type: 'rocher', modele: 0, x: r.x, y: r.y, angle: 0, echelle: 1 }] : [])),
  };
  M.brancherCarte(g, climat);
  return nouvelle(5, 'grande');
}
const LOIN: Facons = { gues: true, loin: true };
const aller = (e: EtatJeu, a: Vec, b: Vec, f: Facons = LOIN, passe: () => boolean = () => true) => chercherChemin(grilleDe(e), a, { ...b, portee: 0.75 }, passe, 0, f);
/** Le trajet arrive, et ne passe ni par un mur, ni par l'eau, ni par la montagne. */
function sain(e: EtatJeu, a: Vec, b: Vec, points: readonly Vec[] | null): Vec[] {
  expect(points).not.toBeNull();
  const g = grilleDe(e);
  expect(praticable(g, a, points!, LOIN)).toBe(true);
  expect(Math.hypot(points!.at(-1)!.x - b.x, points!.at(-1)!.y - b.y)).toBeLessThan(1);
  return points as Vec[];
}
function tirage(graine: number): () => number {
  let s = graine;
  return () => (s = (s * 48271) % 2147483647) / 2147483647;
}
function paires(e: EtatJeu, n: number, graine: number): [Vec, Vec][] {
  const g = grilleDe(e);
  const h = tirage(graine);
  const un = (): Vec => {
    for (;;) {
      const [x, y] = [Math.floor(h() * g.cote), Math.floor(h() * g.cote)];
      if (auSecSelonCarte(g, x, y) && coutCase(g, x, y)) return { x: x + 0.5, y: y + 0.5 };
    }
  };
  const k = (p: Vec): number => Math.floor(p.y) * g.cote + Math.floor(p.x);
  const r: [Vec, Vec][] = [];
  while (r.length < n) {
    const [a, b] = [un(), un()];
    if (peutEtreRelie(g, k(a), k(b), true)) r.push([a, b]);
  }
  return r;
}
const toutVu = (e: EtatJeu): EtatJeu => {
  const n = e.carte!.decouvert.largeur;
  return { ...e, carte: { ...e.carte!, decouvert: { ...e.carte!.decouvert, lignes: Array.from({ length: n }, () => [0, n]) } } };
};

describe('un seul toucher suffit', () => {
  it('le pays où il finissait dans un cul-de-sac : il traverse d’un bord à l’autre', { timeout: 60_000 }, () => {
    enVrai();
    // Avant, sur ce pays-là : quatre touchers, puis plus rien, à 305 m du but.
    let e = toutVu(ok(S.placerJoueur(M.nouvellePartieCarte({ taille: 'grande', graine: 2 }))).etat);
    const g = grilleDe(e);
    const { cote } = g;
    const lui = () => e.simulation!.personnes[0]!;
    const ici = Math.floor(lui().y) * cote + Math.floor(lui().x);
    const bord = (xs: readonly number[]): Vec => {
      const r: Vec[] = [];
      for (let y = 10; y < cote; y += 20) {
        const x = xs.find((v) => auSecSelonCarte(g, v, y) && coutCase(g, v, y) && peutEtreRelie(g, ici, y * cote + v));
        if (x !== undefined) r.push({ x: x + 0.5, y: y + 0.5 });
      }
      return r.sort((p, q) => Math.abs(p.y - cote / 2) - Math.abs(q.y - cote / 2))[0]!;
    };
    const larges = [6, 12, 20, 40, 80, 120, 160];
    const [ouest, est] = [bord(larges), bord(larges.map((v) => cote - v))];
    e = { ...e, simulation: { ...e.simulation!, personnes: [{ ...lui(), x: ouest.x, y: ouest.y, chemin: [] }] } };
    const sansAide = aller(e, ouest, est, { gues: true });
    expect(sansAide.motif).toBe('loin');
    const r = ok(S.allerA(e, est));
    expect(r.avis).toBeUndefined();
    e = r.etat;
    for (let h = 0; h < 24 * 8 && lui().activite.genre === 'se_deplacer'; h++) e = S.avancer(e, 1);
    expect(Math.hypot(lui().x - est.x, lui().y - est.y)).toBeLessThan(1.5);
  });

  it('tout endroit relié s’atteint en un trajet, et les trajets courts restent les mêmes au mètre près', { timeout: 60_000 }, () => {
    enVrai();
    for (const graine of [1, 7]) {
      const e = nouvelle(graine, 'grande');
      let memes = 0;
      for (const [a, b] of paires(e, 30, graine)) {
        const r = aller(e, a, b);
        sain(e, a, b, r.points);
        const avant = aller(e, a, b, { gues: true });
        if (!avant.points) continue;
        if (Math.hypot(a.x - b.x, a.y - b.y) <= 300) {
          expect(r).toEqual(avant);
          memes++;
        } else expect(longueurChemin(a, r.points!)).toBeLessThan(longueurChemin(a, avant.points) * 1.2);
      }
      expect(memes).toBeGreaterThan(3);
    }
  });

  it('les gens que personne n’envoie ne partent toujours pas au bout du pays', () => {
    const e = dessine((x, y) => (x === 500 && y > 20 ? 'montagne' : null));
    const [a, b] = [{ x: 480.5, y: 800.5 }, { x: 520.5, y: 800.5 }];
    const r = aller(e, a, b, { gues: true });
    expect(r).toMatchObject({ points: null, motif: 'loin' });
    expect(r.cases).toBe(CASES_MAX + 1);
    // Tout près à vol d'oiseau, mais 1 500 m à pied : envoyé, il y va.
    expect(longueurChemin(a, sain(e, a, b, aller(e, a, b).points))).toBeLessThan(1700);
  });

  it('le résultat ne dépend ni de ce qu’on a cherché avant, ni du découpage en parts', () => {
    enVrai();
    const e = nouvelle(3, 'grande');
    const [[a, b]] = paires(e, 40, 9).filter(([p, q]) => Math.hypot(p.x - q.x, p.y - q.y) > 600) as [[Vec, Vec]];
    const un = aller(e, a, b);
    const f = nouvelle(3, 'grande');
    const g = grilleDe(f);
    expect(g).not.toBe(grilleDe(e));
    let r = null;
    let parts = 0;
    for (; !r; parts++) r = avecPart('essai', [f], () => chercherParTranches(grilleDe(f), a, { ...b, portee: 0.75 }, () => true, 0, LOIN), 1500 * (parts + 1));
    expect(parts).toBeGreaterThan(1);
    expect(r).toEqual(un);
  });
});

describe('avec un cheval tout près', () => {
  it('un très long trajet se fait en selle, d’un seul toucher, et bien plus vite qu’à pied', { timeout: 120_000 }, () => {
    const e = toutVu(ok(S.activerAttelage(dessine((x) => (x >= 700 && x < 720 ? 'montagne' : null)))).etat);
    const lui = (x: EtatJeu) => x.simulation!.personnes[0]!;
    const { x, y } = lui(e);
    const but = { x: 60.5, y: 90.5 };
    const marcher = (depart: EtatJeu): { minutes: number; selle: boolean } => {
      let s = ok(S.allerA(depart, but)).etat;
      let [minutes, selle] = [0, false];
      for (; minutes < 60 * 60 && !lui(s).activite.halte; minutes++) {
        // Ni faim ni sommeil : ils l'arrêteraient en route, et ce n'est pas ce que l'on regarde ici.
        s = S.avancer({ ...s, simulation: { ...s.simulation!, personnes: [{ ...lui(s), besoins: { ...lui(s).besoins, faim: 0, sommeil: 0, froid: 0 } }] } }, 1 / 60);
        selle ||= lui(s).mene?.avec === 'selle';
      }
      expect(Math.hypot(lui(s).x - but.x, lui(s).y - but.y)).toBeLessThan(2.5);
      return { minutes, selle };
    };
    const reg = e.simulation!.attelage!;
    const cheval = { ...reg.betes[0]!, id: 'bete-900', espece: 'cheval' as const, nom: 'Bayard', x: x + 3, y, piquet: { x: x + 3, y } };
    const pied = marcher(e);
    const monte = marcher({ ...e, simulation: { ...e.simulation!, attelage: { ...reg, betes: [...reg.betes, cheval] } } });
    expect(pied.selle).toBe(false);
    expect(monte.selle).toBe(true);
    expect(monte.minutes).toBeLessThan(pied.minutes * 0.9);
  });
});

describe('la grande ligne connaît le terrain', () => {
  const riviere = (x: number, y: number): 'riviere' | null => (x >= 600 && x < 612 && y >= 0 ? 'riviere' : null);
  const [ouest, est] = [{ x: 60.5, y: 480.5 }, { x: 950.5, y: 480.5 }];

  it('passe par le seul pont, même loin de la ligne droite', () => {
    let e = dessine(riviere);
    expect(aller(e, ouest, est).motif).toBe('eau');
    e = pret({ ...e, ponts: [{ id: 'pont-1', a: { x: 597.5, y: 90.5 }, b: { x: 614.5, y: 90.5 }, largeur: 3, sol: 'terre_battue', graine: 1 }] });
    const pts = sain(e, ouest, est, aller(e, ouest, est).points);
    expect(pts.some((q) => q.x > 595 && q.x < 617 && Math.abs(q.y - 90.5) < 6)).toBe(true);
  });

  it('un rocher bouche le col le plus proche : il prend l’autre', () => {
    const cols = (x: number, y: number): 'montagne' | null => (x >= 600 && x < 640 && !(y >= 480 && y < 482) && !(y >= 800 && y < 806) ? 'montagne' : null);
    const libre = dessine(cols);
    expect(Math.max(...sain(libre, ouest, est, aller(libre, ouest, est).points).map((q) => q.y))).toBeLessThan(500);
    const e = dessine(cols, [{ x: 620.5, y: 481 }, { x: 621.5, y: 481 }]);
    expect(coutEn(grilleDe(e), { x: 620.5, y: 480.5 }) + coutEn(grilleDe(e), { x: 620.5, y: 481.5 })).toBe(0);
    expect(Math.max(...sain(e, ouest, est, aller(e, ouest, est).points).map((q) => q.y))).toBeGreaterThan(799);
  });

  it('une palissade en travers du pays : par son portail, et la raison est dite s’il est barré', () => {
    let e = dessine(() => null);
    const mur: TracePose = { id: 'trace-1', type: 'palissade', modele: 0, graine: 1, ferme: false, trace: [{ x: 700, y: 0 }, { x: 700, y: 999.9 }] };
    e = pret({ ...e, traces: [mur] });
    expect(aller(e, ouest, est).motif).not.toBe('loin');
    expect(aller(e, ouest, est).points).toBeNull();
    e = pret({ ...e, traces: [{ ...mur, portails: [{ id: 'portail-1', ou: 200, largeur: 2, modele: 0 }] }] });
    const pts = sain(e, ouest, est, aller(e, ouest, est).points);
    const i = pts.findIndex((q) => q.x > 700);
    expect(Math.abs(pts[i]!.y - 200)).toBeLessThan(3);
    expect(voieLibre(grilleDe(e), pts[i - 1]!, pts[i]!, true)).toBe(true);
    expect(aller(e, ouest, est, LOIN, () => false)).toMatchObject({ points: null, motif: 'barree' });
  });
});

describe('le pays par blocs', () => {
  /** L'ancienne façon : un numéro par case, de proche en proche. */
  function reference(c: Carte, glace: boolean): Int32Array {
    const passe = (k: number): boolean => MARCHE[SOLS[c.sols[k]!]!] > 0 || (glace && c.eaux[k] === EAUX.indexOf('riviere'));
    const r = new Int32Array(c.cote ** 2);
    let n = 0;
    for (let i = 0; i < r.length; i++) {
      if (r[i] || !passe(i)) continue;
      const pile = [i];
      r[i] = ++n;
      while (pile.length) {
        const k = pile.pop()!;
        const x = k % c.cote;
        for (const v of [x > 0 ? k - 1 : -1, x < c.cote - 1 ? k + 1 : -1, k - c.cote, k + c.cote]) if (v >= 0 && v < r.length && !r[v] && passe(v)) {
          r[v] = n;
          pile.push(v);
        }
      }
    }
    return r;
  }
  it.each([['petite', 1], ['moyenne', 2], ['moyenne', 5], ['grande', 2]] as const)('%s, graine %i : les mêmes régions qu’avant, en bien moins de place', (taille, graine) => {
    enVrai();
    const e = nouvelle(graine, taille);
    const c = M.carteDe(e)!;
    for (const glace of [false, true]) {
      const [b, r] = [blocsDe({ carte: c, glace }), reference(c, glace)];
      const [vers, retour] = [new Map<number, number>(), new Map<number, number>()];
      let faux = 0;
      for (let k = 0; k < r.length; k++) {
        const n = regionEn(b, k);
        if (!n !== !r[k] || (n > 0) !== (morceauDe(b, k % c.cote, Math.floor(k / c.cote)) >= 0)) faux++;
        if (!n) continue;
        if (!vers.has(n)) vers.set(n, r[k]!);
        if (!retour.has(r[k]!)) retour.set(r[k]!, n);
        if (vers.get(n) !== r[k] || retour.get(r[k]!) !== n) faux++;
      }
      expect(faux).toBe(0);
      if (taille === 'grande') expect([b.premier, b.debut, b.cases, b.bloc, b.x, b.y, b.cout, b.region, b.voisins, b.vers].reduce((s, t) => s + t.byteLength, 0)).toBeLessThan(r.byteLength / 6);
    }
  });

  it('au-delà de 1 024 m, la terre creusée d’un carré ne se retrouve pas dans un autre', () => {
    const cote = 2000;
    const carte: Carte = { graine: 1, taille: 'grande', cote, sols: new Uint8Array(cote * cote), eaux: new Uint8Array(cote * cote), relief: new Uint8Array(0), varietes: new Uint8Array(0), depart: { x: 0, y: 0 }, lieux: [], gisements: [] };
    const e = { simulation: { terrassement: { canaux: [], fosses: [{ x: 40 * 32 + 3, y: 5 }], remblais: [], projets: [], deblais: 0 } } } as unknown as EtatJeu;
    expect([...coutsTerre(e, carte, 40, 0)]).toHaveLength(1);
    expect([...coutsTerre(e, carte, 8, 1)]).toHaveLength(0);
    expect(texteTerre(e, carte, 8, 1)).toBe('');
  });
});
