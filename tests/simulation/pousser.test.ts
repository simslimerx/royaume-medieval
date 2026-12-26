import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import { EXTERIEUR } from '../../src/donnees/exterieur';
import { MEUBLES } from '../../src/donnees/meubles';
import { MOBILIER } from '../../src/donnees/mobilier';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import { creerAlea } from '../../src/rendu/alea';
import type { Vec } from '../../src/rendu/contrat';
import * as S from '../../src/simulation';
import { EPAULES, coince, coutEn, ecartAuMur, grilleDe } from '../../src/simulation/grille';
import { brancher, ok } from './joueur';

/** Quoi qu'on bâtisse sur lui, il n'est jamais dans un mur ni dans une chose, et il peut repartir. */

const nu = (): void => M.brancherCarte({ ...generateur, sauvagesDuBloc: (c, x, y) => generateur.sauvagesDuBloc(c, x, y).filter((s) => s.x < c.depart.x - 3 || s.x > c.depart.x + 43 || s.y < c.depart.y - 3 || s.y > c.depart.y + 43) }, climatPour);
beforeAll(nu);
afterAll(brancher);
const lui = (e: EtatJeu) => e.simulation!.personnes[0]!;
const dist = (a: Vec, b: Vec): number => Math.hypot(a.x - b.x, a.y - b.y);
const poser = (e: EtatJeu, p: Vec): EtatJeu => ({ ...e, simulation: { ...e.simulation!, personnes: [{ ...lui(e), x: p.x, y: p.y, chemin: [], activite: { genre: 'oisif', etape: 'faire' } }] } });
function neuve(graine = 77): { e: EtatJeu; p: (x: number, y: number) => Vec } {
  const e = ok(S.placerJoueur(M.nouvellePartieCarte({ taille: 'petite', graine }))).etat;
  const { depart } = M.carteDe(e)!;
  return { e: { ...e, horloge: { ...e.horloge, jour: 14, heure: 10, vitesse: 1 } }, p: (x, y) => ({ x: depart.x + x, y: depart.y + y }) };
}
/** Le contrôle, à part du jeu pour les murs : la distance de quelqu'un à chaque trait plein du monde. */
function sain(e: EtatJeu, contexte = ''): void {
  const g = grilleDe(e);
  const q = lui(e);
  expect(ecartAuMur(g, q), `écart au mur ${contexte}`).toBeGreaterThanOrEqual(EPAULES);
  expect(coince(g, q), `dans une chose ${contexte}`).toBe(false);
  expect(coutEn(g, q), `sur la terre ferme ${contexte}`).toBeGreaterThan(0);
}
const minute = (e: EtatJeu): EtatJeu => S.avancer(e, 1 / 60);
function aller(e: EtatJeu, q: Vec): { e: EtatJeu; avis?: string; atteint?: boolean; arrivee: Vec } {
  const r = ok(S.allerA(e, q));
  let f = r.etat;
  for (let i = 0; i < 3000 && (lui(f).chemin.length || lui(f).cherche !== undefined); i++) f = minute(f);
  const avis = r.avis ?? S.avisJoueur(f)?.phrase;
  return { e: f, arrivee: lui(f), ...(avis && { avis }), ...(r.atteint !== undefined && { atteint: r.atteint }) };
}
const mur = (e: EtatJeu, a: Vec, b: Vec, genre?: 'muret'): EtatJeu => ok(M.poserMur(e, a, b, { ...(genre && { genre }) })).etat;
const boucle = (e: EtatJeu, c: Vec[], genre?: 'muret'): EtatJeu => c.reduce((s, a, i) => mur(s, a, c[(i + 1) % c.length]!, genre), e);

describe('un trait bâti pile sur lui', () => {
  it.each([0, 0.005, -0.005, 0.05, -0.05, 0.15, -0.15])('mur nord d’une maison, à %f m de lui : il en sort et peut repartir', (d) => {
    const { e: e0, p } = neuve();
    const e1 = poser(e0, p(20.5, 20.5));
    const y = 20.5 + d;
    let e = boucle(e1, [p(17.5, y), p(23.5, y), p(23.5, y + 5), p(17.5, y + 5)]);
    // Temps arrêté, on le voit déjà poussé ; et l'état suivant dit la même chose.
    const vu = S.gens(e)[0]!;
    e = minute(e);
    sain(e);
    expect(dist(vu, lui(e))).toBeLessThan(1e-9);
    expect(dist(lui(e), p(20.5, 20.5))).toBeLessThan(0.8);
    const r = aller(e, p(20.5, 14.5));
    expect(r.atteint, r.avis).toBe(true);
    expect(dist(r.arrivee, p(20.5, 14.5))).toBeLessThan(0.1);
  });
  it.each(['haie', 'cloture_piquets', 'palissade', 'muret_pierre'])('%s : il va des deux côtés de ce qui n’est qu’une ligne', (type) => {
    const { e: e0, p } = neuve();
    const e = minute(ok(M.creerTraceObjet(poser(e0, p(20.5, 20.5)), { type, points: [p(16.5, 20.5), p(24.5, 20.5)] })).etat);
    sain(e);
    for (const y of [15.5, 25.5]) expect(aller(e, p(20.5, y))).toMatchObject({ atteint: true });
  });
  it('mur libre, muret, coin de maison, porte ; et la maison qu’on déplace, tourne ou copie sur lui', () => {
    const { e: e0, p } = neuve();
    const e1 = poser(e0, p(20.5, 20.5));
    const maison = boucle(e1, [p(4, 4), p(10, 4), p(10, 9), p(4, 9)]);
    const h = maison.maisons[0]!;
    const c = M.centreMaison(h);
    const cas: [string, EtatJeu][] = [
      ['mur libre', mur(e1, p(18, 20.5), p(23, 20.5))],
      ['muret', mur(e1, p(18, 20.5), p(23, 20.5), 'muret')],
      ['coin', boucle(e1, [p(20.5, 20.5), p(26.5, 20.5), p(26.5, 26.5), p(20.5, 26.5)])],
      ['porte', ok(M.poserOuvertureAuPoint(boucle(e1, [p(17.5, 20.5), p(23.5, 20.5), p(23.5, 26), p(17.5, 26)]), 'porte', p(20.5, 20.5), 0.6)).etat],
      ['déplacée', ok(M.deplacerMaison(maison, h.id, { x: h.x + p(20.5, 0).x - c.x, y: h.y + p(0, 23).y - c.y })).etat],
      ['copiée', (() => { const r = M.dupliquerMaison(maison, h.id, { x: p(20.5, 0).x - c.x, y: p(0, 23).y - c.y }); return ok(r).etat; })()],
    ];
    for (const [nom, e] of cas) {
      const f = minute(e);
      sain(f, nom);
      expect(aller(f, p(20.5, 14.5)).atteint, nom).toBe(true);
    }
  });
  it('une partie enregistrée alors qu’il était dans le mur se répare à l’ouverture', () => {
    const { e: e0, p } = neuve();
    const e = mur(poser(e0, p(20.5, 20.5)), p(18, 20.5), p(23, 20.5));
    const lu = M.deserialiser(M.serialiser(e));
    if (!lu.ok) throw new Error(lu.raison);
    expect(ecartAuMur(grilleDe(lu.etat), lui(lu.etat))).toBeLessThan(0.01);
    const r = ok(S.placerJoueur(lu.etat)).etat;
    sain(r);
    expect(ok(S.placerJoueur(r)).etat).toBe(r);
  });
});

describe('enfermé pour de bon', () => {
  it('l’avis dit quoi faire, et il bouge à l’intérieur ; une porte le libère', () => {
    const { e: e0, p } = neuve();
    let e = minute(boucle(poser(e0, p(20.5, 20.5)), [p(16, 16), p(26, 16), p(26, 26), p(16, 26)]));
    const r = aller(e, p(5.5, 20.5));
    expect(r).toMatchObject({ atteint: false, avis: 'Il est enfermé : ouvre-lui un passage, une porte ou un portail dans ce qui l’entoure.' });
    expect(r.arrivee.x).toBeLessThan(p(18.5, 0).x);
    sain(r.e);
    expect(aller(e, p(24.5, 24.5))).toMatchObject({ atteint: true });
    e = ok(M.poserOuvertureAuPoint(r.e, 'porte', p(16, 21), 0.6)).etat;
    expect(aller(e, p(5.5, 20.5))).toMatchObject({ atteint: true });
  });
  it('un mur à l’écart ne le fait pas passer de l’autre côté', () => {
    const { e: e0, p } = neuve();
    let e = boucle(poser(e0, p(20.5, 20.5)), [p(19, 19), p(22, 19), p(22, 22), p(19, 22)]);
    e = minute(ok(M.poserMeuble(e, { type: 'coffre', point: p(20.5, 20.5) })).etat);
    sain(e);
    expect(M.lieuSous(e, lui(e))).toBe('dedans');
  });
});

describe('une chose posée ou plantée sur lui', () => {
  it('arbre, puits, grande serre, meuble : il est à côté, tout de suite', () => {
    const { e: e0, p } = neuve();
    const e = poser(e0, p(20.5, 20.5));
    for (const type of ['chene', 'pommier', 'puits', 'fontaine', 'grande_serre', 'kiosque', 'lampadaire', 'hutte_branches']) {
      const f = ok(M.poserExterieur(e, { type, point: p(20.5, 20.5) })).etat;
      sain(minute(f), type);
      sain(ok(S.allerA(f, p(20.5, 14.5))).etat, `${type}, au premier ordre`);
    }
    for (const type of ['table_bois', 'coffre', 'foyer']) sain(minute(ok(M.poserMeuble(boucle(e, [p(17, 17), p(24, 17), p(24, 24), p(17, 24)]), { type, point: p(20.5, 20.5) })).etat), type);
  });
  it('un pont retiré sous lui : il est sur la rive', () => {
    const { e } = neuve();
    const c = M.carteDe(e)!;
    let vus = 0;
    for (let y = 10; y < c.cote - 10 && vus < 3; y += 3) {
      for (let x = 10; x < c.cote - 20; x++) {
        const l = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((k) => M.eauEn(c, x + k + 0.5, y + 0.5));
        const fin = l.indexOf('aucune', 1);
        if (l[0] !== 'aucune' || l[1] !== 'riviere' || fin < 4 || !coutEn(grilleDe(e), { x: x + 0.5, y: y + 0.5 }) || !coutEn(grilleDe(e), { x: x + fin + 0.5, y: y + 0.5 })) continue;
        const pont = { id: 'pont-1', a: { x: x + 0.5, y: y + 0.5 }, b: { x: x + fin + 0.5, y: y + 0.5 }, largeur: 2, sol: 'bois', graine: 1 };
        const dessus = minute(poser({ ...e, ponts: [pont] }, { x: x + fin / 2 + 0.5, y: y + 0.5 }));
        expect(coutEn(grilleDe(dessus), lui(dessus))).toBeGreaterThan(0);
        const { ponts: _ponts, ...sans } = dessus;
        const f = minute(sans);
        if (coutEn(grilleDe(sans), lui(dessus)) > 0) continue; // un vieux pont, ou un gué
        sain(f, `${x},${y}`);
        vus++;
        break;
      }
    }
    expect(vus).toBeGreaterThan(0);
  });
  it('au plus près, dans un couloir étroit fermé par deux lits : il ne finit pas collé au mur', () => {
    const { e: e0, p } = neuve();
    let e = mur(mur(poser(e0, p(15.92312, 9.42503)), p(15.5, 7), p(15.5, 13)), p(16.12855, 6.36485), p(16.12855, 12.36485));
    e = ok(M.poserMeuble(e, { type: 'baldaquin_dore', point: p(17.5938, 10), angle: 1.06877 })).etat;
    e = ok(M.poserMeuble(e, { type: 'paillasse', point: p(17.04366, 9.45252), angle: 1.61032 })).etat;
    sain(e, 'avant');
    const r = aller(e, p(13.38665, 3.65454));
    expect(r.atteint).toBe(false);
    sain(r.e);
    // Rien ne le déplace d'un coup la minute d'après.
    expect(dist(lui(minute(r.e)), r.arrivee)).toBeLessThan(1e-9);
  });
  it('entre un babillard et un bac à fleurs : il ne finit pas dans le bac', () => {
    const { e: e0, p } = neuve();
    let e = ok(M.poserExterieur(poser(e0, p(17.57955, 26.88728)), { type: 'babillard', point: p(19.31413, 24.30852), angle: 1.4787 })).etat;
    e = ok(M.poserExterieur(e, { type: 'bac_fleurs', point: p(18.5, 24.5), angle: 5.22504 })).etat;
    const r = aller(e, p(18.27496, 23.75664));
    sain(r.e);
    expect(dist(r.arrivee, p(18.27496, 23.75664))).toBeLessThan(2);
    expect(dist(lui(minute(r.e)), r.arrivee)).toBeLessThan(1e-9);
  });
  it('bâtir n’importe quoi sur lui, au hasard, sur la grille ou non', { timeout: 120000 }, () => {
    let faits = 0;
    for (const graine of [1, 2, 3, 4]) {
      const { e: e0, p } = neuve(77);
      const alea = creerAlea(graine);
      const h = (a: number, b: number): number => a + (b - a) * alea.suivant();
      let e = poser(e0, p(20.5, 20.5));
      const objets = [...Object.keys(EXTERIEUR), ...Object.keys(MOBILIER)];
      for (let i = 0; i < 260; i++) {
        const l = lui(e);
        const pile = alea.suivant() < 0.6;
        const ici = pile ? { x: Math.round(l.x * 2) / 2, y: Math.round(l.y * 2) / 2 } : { x: l.x + h(-0.6, 0.6), y: l.y + h(-0.6, 0.6) };
        const [dx, dy] = alea.suivant() < 0.5 ? [Math.round(h(1, 4)), 0] : [0, Math.round(h(1, 4))];
        const [a, b] = [{ x: ici.x - dx, y: ici.y - dy }, { x: ici.x + dx, y: ici.y + dy }];
        const maison = e.maisons[Math.floor(h(0, e.maisons.length))];
        const quoi = Math.floor(h(0, 9));
        let r: { ok: boolean; etat?: EtatJeu };
        if (quoi === 0) r = M.poserMur(e, a, b);
        else if (quoi === 1) r = M.poserMur(e, a, b, { genre: alea.suivant() < 0.5 ? 'muret' : 'poteaux' });
        else if (quoi === 2) r = M.creerTraceObjet(e, { type: ['haie', 'cloture_piquets', 'palissade', 'grille_fer'][Math.floor(h(0, 4))]!, points: [a, b] });
        else if (quoi === 3) r = M.poserExterieur(e, { type: objets[Math.floor(h(0, objets.length))]!, point: ici, angle: h(0, 6) });
        else if (quoi === 4) r = M.poserMeuble(e, { type: Object.keys(MEUBLES)[Math.floor(h(0, Object.keys(MEUBLES).length))]!, point: ici, angle: h(0, 6) });
        else if (quoi === 5 && maison) r = M.deplacerMaison(e, maison.id, { x: maison.x + ici.x - M.centreMaison(maison).x + h(-3, 3), y: maison.y + ici.y - M.centreMaison(maison).y + h(-3, 3) });
        else if (quoi === 6 && maison) r = M.supprimerMaison(e, maison.id);
        else if (quoi === 7) r = M.poserPlan(e, M.PLANS[Math.floor(h(0, 3))]!, { x: ici.x + Math.round(h(-3, 3)), y: ici.y + Math.round(h(-3, 3)) });
        else r = S.allerA(e, { x: l.x + h(-6, 6), y: l.y + h(-6, 6) });
        if (!r.ok) continue;
        faits++;
        e = r.etat!;
        const contexte = `graine ${graine}, tour ${i}, sorte ${quoi}`;
        // En marche, il va où il peut ; à l'arrêt, il n'est dans rien.
        e = minute(e);
        for (let k = 0; k < 400 && (lui(e).chemin.length || lui(e).cherche !== undefined); k++) e = minute(e);
        sain(e, contexte);
        // Il peut toujours faire un pas, ou il est à l'étroit dans ce qu'on vient de fermer.
        if (i % 60 === 59) e = { ...e, maisons: [], exterieurs: [], traces: [], meubles: [], enceintes: [] };
      }
    }
    expect(faits).toBeGreaterThan(300);
  });
});

describe('aller à une chose', () => {
  it('puits, banc, fontaine : du côté d’où il vient', () => {
    const { e: e0, p } = neuve();
    for (const type of ['puits', 'banc_jardin', 'fontaine', 'tonneaux_caisses', 'charrette']) {
      const e = ok(M.poserExterieur(e0, { type, point: p(20.5, 20.5) })).etat;
      for (const [x, y] of [[-8, 0], [8, 0], [0, 8], [0, -8]] as const) {
        const r = ok(S.allerA(poser(e, p(20.5 + x, 20.5 + y)), p(20.5, 20.5)));
        expect(r.avis, type).toBeUndefined();
        const [ax, ay] = [r.arrivee!.x - p(20.5, 0).x, r.arrivee!.y - p(0, 20.5).y];
        expect((ax * x + ay * y) / 8, `${type} depuis ${x},${y}`).toBeGreaterThan(0.25);
        expect(Math.abs((ax * y - ay * x) / 8), `${type} depuis ${x},${y}`).toBeLessThan(1.3);
      }
    }
  });
  it('tous les objets et tous les meubles se touchent sans avis', { timeout: 60000 }, () => {
    const { e: e0, p } = neuve();
    const e1 = poser(e0, p(8.5, 20.5));
    let vus = 0;
    for (const type of [...Object.keys(EXTERIEUR), ...Object.keys(MOBILIER)]) {
      const r = M.poserExterieur(e1, { type, point: p(20.5, 20.5) });
      if (!r.ok) continue;
      const a = ok(S.allerA(r.etat, p(20.5, 20.5)));
      expect([a.avis, a.atteint], type).toEqual([undefined, true]);
      vus++;
    }
    const salle = ok(M.poserOuvertureAuPoint(boucle(e1, [p(14, 14), p(27, 14), p(27, 27), p(14, 27)]), 'porte', p(14, 20), 0.6)).etat;
    for (const type of Object.keys(MEUBLES)) {
      const r = M.poserMeuble(salle, { type, point: p(20.5, 20.5) });
      if (!r.ok) continue;
      const q = M.poseMonde(r.etat, r.etat.meubles[0]!);
      const a = ok(S.allerA(r.etat, q));
      expect([a.avis, a.atteint], type).toEqual([undefined, true]);
      vus++;
    }
    expect(vus).toBeGreaterThan(100);
  });
});
