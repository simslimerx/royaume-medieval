import { beforeAll, describe, expect, it } from 'vitest';
import { type Carte, climatPour, generateur as G, guesDe } from '../../src/carte';
import type { EtatJeu } from '../../src/jeu/contrat';
import { creerVillage } from '../../src/jeu/interface/essai/village';
import * as M from '../../src/modele';
import type { Vec } from '../../src/rendu/contrat';
import * as S from '../../src/simulation';
import { longueurChemin } from '../../src/simulation/chemin';
import { autourDeLaChose, batiDe, coutEn, coutSurPlace, grilleDe, gueEn, voieLibre } from '../../src/simulation/grille';
import { brancher, ok } from './joueur';

brancher();
const lui = (e: EtatJeu) => e.simulation!.personnes.find((p) => p.id === S.ID_JOUEUR)!;
const dist = (a: Vec, b: Vec): number => Math.hypot(a.x - b.x, a.y - b.y);
const aLEte = (e: EtatJeu): EtatJeu => ({ ...e, horloge: { ...e.horloge, heure: 10, jour: 30, vitesse: 1 } });
/** Le début de l'hiver, déjà blanc mais pas encore pris ; `gele` : son cœur. */
const enHiver = (e: EtatJeu, gele = false): EtatJeu => {
  for (let j = 0; j < 100; j++) {
    const f = { ...e, horloge: { ...e.horloge, heure: 10, jour: j, vitesse: 1 as const } };
    const c = M.climatDe(f);
    if (c.saison === 'hiver' && c.neige > 0.8 && (gele ? c.gel > 0.99 : c.gel < 0.9)) return f;
  }
  throw new Error('pas d’hiver');
};
const neuve = (taille: 'petite' | 'moyenne' | 'grande' = 'petite', graine = 1): EtatJeu => aLEte(ok(S.placerJoueur(M.nouvellePartieCarte({ taille, graine }))).etat);
const poser = (e: EtatJeu, p: Vec): EtatJeu => ({ ...e, simulation: { ...e.simulation!, personnes: e.simulation!.personnes.map((q) => ({ ...q, x: p.x, y: p.y, chemin: [], activite: { genre: 'oisif' as const, etape: 'faire' as const } })) } });
const charger = (e: EtatJeu): EtatJeu => ({ ...e, simulation: { ...e.simulation!, personnes: e.simulation!.personnes.map((q) => ({ ...q, porte: { pierre: 2 } })) } });
/** Tout est découvert et à soi : pour essayer loin du départ. */
const partout = (e: EtatJeu): EtatJeu => {
  const n = (c: number, l: number) => ({ y0: 0, lignes: Array.from({ length: c }, () => [0, l]) });
  const { cote } = M.carteDe(e)!;
  return { ...e, carte: { ...e.carte!, decouvert: n(Math.ceil(cote / 8), Math.ceil(cote / 8)) as never } };
};
const R = S.RAISONS_PROMENADE;
/** Touche un endroit, et attend que le chemin soit trouvé si la recherche est longue. */
function aller(e: EtatJeu, q: Vec): { etat: EtatJeu; atteint: boolean; avis?: string; arrivee: Vec } {
  const r = ok(S.allerA(e, q));
  if (!r.cherche) return { etat: r.etat, atteint: r.atteint!, arrivee: r.arrivee!, ...(r.avis && { avis: r.avis }) };
  let f = r.etat;
  for (let i = 0; i < 60 && lui(f).cherche !== undefined; i++) f = S.avancer(f, 1 / 60);
  expect(lui(f).cherche).toBeUndefined();
  const avis = S.avisJoueur(f)?.phrase;
  return { etat: f, atteint: !avis || [R.enjambe, R.glaceTot, R.glaceTard].includes(avis), arrivee: S.destination(f) ?? lui(f), ...(avis && { avis }) };
}
/** Marche jusqu'à l'arrivée, minute par minute : jamais dans l'eau hors d'un gué, jamais à travers un mur. */
function marcher(e: EtatJeu, enjambe = false, max = 3000): { e: EtatJeu; portes: Set<string>; gue: boolean; pas: number } {
  const portes = new Set<string>();
  let gue = false;
  let pas = 0;
  for (; pas < max && lui(e).chemin.length; pas++) {
    const avant = e;
    e = S.avancer(e, 1 / 60);
    const [p, q] = [lui(avant), lui(e)];
    const g = grilleDe(e);
    expect(coutSurPlace(g, q)).toBeGreaterThan(0);
    if (p.chemin.length === q.chemin.length) expect(voieLibre(g, p, q, true, enjambe)).toBe(true);
    expect(dist(p, q)).toBeLessThan(1.1);
    if (q.passage) portes.add(q.passage);
    gue ||= gueEn(g, q) !== null;
  }
  expect(pas).toBeLessThan(max);
  return { e, portes, gue, pas };
}

describe('son arrivée', () => {
  it('se tient dehors, chez lui, et rien d’autre ne commence', { timeout: 30000 }, () => {
    for (const taille of ['petite', 'moyenne', 'grande'] as const) {
      const e = neuve(taille);
      expect(e.simulation!.personnes).toHaveLength(1);
      const p = lui(e);
      expect(M.estAMoi(e, p.x, p.y)).toBe(true);
      expect(M.lieuSous(e, p)).toBe('dehors');
      const f = S.avancer(e, 24 * 5);
      expect(lui(f)).toMatchObject({ x: p.x, y: p.y, besoins: { faim: 0, sommeil: 0, froid: 0, repos: 0 }, sante: 1 });
      expect(f.simulation).toMatchObject({ chantiers: [], stocks: [], lettres: [], taches: [] });
      expect(ok(S.placerJoueur(f)).etat).toBe(f);
    }
    expect(S.placerJoueur(M.etatInitial())).toMatchObject({ ok: false });
  });
  it('bâtir reste gratuit et immédiat ; la suite reprend où il est', () => {
    let e = neuve();
    const d = M.carteDe(e)!.depart;
    for (const [dx, dy] of [[4, 4], [22, 4], [4, 22], [22, 22]]) {
      const r = M.poserPlan(e, M.PLANS[0]!, { x: d.x + dx! + 4, y: d.y + dy! + 4 });
      if (r.ok) e = r.etat;
    }
    expect(e.maisons.length).toBeGreaterThan(0);
    e = S.avancer(e, 2);
    expect(S.chantiers(e)).toEqual([]);
    expect(e.maisons.every((m) => S.estDebout(e, m))).toBe(true);
    const f = ok(S.commencer(e)).etat;
    expect(f.simulation!.seulement).toBeUndefined();
    expect(lui(f)).toMatchObject({ x: lui(e).x, y: lui(e).y });
    expect(S.chantiers(f)).toEqual([]);
    expect(S.quantiteDe(f, 'outils')).toBeGreaterThan(0);
  });
  it('la partie se relit pareille en pleine marche', () => {
    let e = neuve();
    const p = lui(e);
    e = S.avancer(S.allerA(e, { x: p.x + 9, y: p.y + 9 }).ok ? aller(e, { x: p.x + 9, y: p.y + 9 }).etat : e, 0.05);
    const r = M.deserialiser(M.serialiser(e));
    expect(r.ok && r.reparations).toEqual([]);
    expect(r.ok && r.etat.simulation).toEqual(e.simulation);
  });
});

describe('au toucher', () => {
  it('repart de là où on le voit, sans aucun saut, même si l’on touche sans arrêt', () => {
    let e = neuve();
    const o = lui(e);
    let vu = S.gens(e)[0]!;
    for (let i = 0; i < 400; i++) {
      if (i % 7 === 0) {
        e = aller(e, { x: o.x + 8 * Math.cos(i), y: o.y + 8 * Math.sin(i) }).etat;
        const g = S.gens(e)[0]!;
        expect(dist(g, vu)).toBeLessThan(1e-6);
      }
      e = S.avancerPartie(e, 1 / 60);
      const g = S.gens(e)[0]!;
      expect(dist(g, vu)).toBeLessThan(0.12);
      vu = g;
    }
  });
  it('temps arrêté : il prend l’ordre et le dit ; hors du pays : refus', () => {
    const e = { ...neuve() };
    const p = lui(e);
    const pause = { ...e, horloge: { ...e.horloge, vitesse: 0 as const } };
    const r = aller(pause, { x: p.x + 5, y: p.y });
    expect(r.avis).toBe(S.RAISONS_PROMENADE.pause);
    expect(S.avancerPartie(r.etat, 1)).toBe(r.etat);
    expect(S.allerA(e, { x: -4, y: 2 })).toMatchObject({ ok: false });
    expect(S.destination(r.etat)).not.toBeNull();
    expect(S.destination(ok(S.arreterJoueur(r.etat)).etat)).toBeNull();
  });
  it('en marchant, il lève la brume autour de lui, et avance de proche en proche', () => {
    let e = neuve('moyenne');
    const p0 = lui(e);
    const { cote } = M.carteDe(e)!;
    const loin = { x: p0.x < cote / 2 ? cote - 20 : 20, y: p0.y };
    expect(M.estDecouvert(e, loin.x, loin.y)).toBe(false);
    const avant = e.carte!.decouvert;
    let d = dist(p0, loin);
    let bonds = 0;
    for (let i = 0; i < 6; i++) {
      const r = aller(e, loin);
      if (!lui(r.etat).chemin.length) break;
      e = marcher(r.etat).e;
      if (dist(lui(e), loin) < d - 5) bonds++;
      d = Math.min(d, dist(lui(e), loin));
      const p = lui(e);
      for (const [x, y] of [[10, 0], [-10, 0], [0, 10], [0, -10]] as const) if (p.x + x > 0 && p.y + y > 0 && p.x + x < cote && p.y + y < cote) expect(M.estDecouvert(e, p.x + x, p.y + y)).toBe(true);
    }
    expect(bonds).toBeGreaterThan(1);
    expect(M.nombreCases(e.carte!.decouvert)).toBeGreaterThan(M.nombreCases(avant));
    // Annuler une construction ne ramène pas la brume, et la partie la garde.
    const h = M.annuler(M.passerLeTemps(M.pousser(M.creerHistorique(neuve('moyenne')), { ...neuve('moyenne'), maisons: [] }), e));
    expect(h.present.carte!.decouvert.lignes).toEqual(e.carte!.decouvert.lignes);
    // En terrain connu, rien ne change : même référence.
    const f = S.avancer(aller(e, { x: lui(e).x + 3, y: lui(e).y }).etat, 0.02);
    expect(f.carte!.decouvert).toBe(e.carte!.decouvert);
  });
  it('dans la brume, il va au bord de ce qu’on connaît', () => {
    const e = neuve('moyenne');
    const r = aller(e, { x: 5, y: 5 });
    expect(r).toMatchObject({ atteint: false, avis: S.RAISONS_PROMENADE.brume });
    expect(M.estDecouvert(e, r.arrivee!.x, r.arrivee!.y)).toBe(true);
  });
  it('un mur né en travers : il fait le tour ; enfermé : il s’arrête et le dit', () => {
    let e = neuve();
    const d = M.carteDe(e)!.depart;
    const p0 = lui(e);
    const r = [[14, 0], [-14, 0], [0, 14], [0, -14]].map(([x, y]) => S.allerA(e, { x: p0.x + x!, y: p0.y + y! })).find((x) => x.ok && x.atteint)!;
    e = S.avancer(ok(r).etat, 0.1);
    const p = lui(e);
    const c = (x: number, y: number): Vec => ({ x: Math.round(p.x) + x, y: Math.round(p.y) + y });
    const coins = [c(-2, -2), c(2, -2), c(2, 2), c(-2, 2)];
    let bati = 0;
    for (let i = 0; i < 4; i++) {
      const m = M.poserMur(e, coins[i]!, coins[(i + 1) % 4]!, { genre: 'muret' });
      if (m.ok) [e, bati] = [m.etat, bati + 1];
    }
    if (bati < 4) return; // un rocher gênait : l'essai du village couvre le reste
    e = S.avancer(e, 0.5);
    expect(lui(e).x).toBeGreaterThan(coins[0]!.x);
    expect(S.avisJoueur(e)?.phrase).toBe(S.RAISONS_PROMENADE.enferme);
    expect(d).toBeDefined();
  });
});

describe('gués et ponts, sur de vrais pays', { timeout: 60000 }, () => {
  const trouver = (): { e: EtatJeu; c: Carte } => {
    const e = partout(neuve('moyenne', 1));
    return { e, c: M.carteDe(e)! };
  };
  it('traverse à gué en été, lentement ; jamais en hiver ; et finit de passer si l’hiver le surprend', () => {
    const { e, c } = trouver();
    let vus = 0;
    for (const q of guesDe(c)) {
      const loin = (t: Vec, autre: Vec): Vec => ({ x: t.x + ((t.x - autre.x) / q.longueur) * 3, y: t.y + ((t.y - autre.y) / q.longueur) * 3 });
      const [a, b] = [loin(q.a, q.b), loin(q.b, q.a)];
      if (!coutEn(grilleDe(e), a) || !coutEn(grilleDe(e), b)) continue;
      const r = aller(poser(e, a), b);
      if (!r.atteint) continue;
      const m = marcher(r.etat);
      expect(dist(lui(m.e), b)).toBeLessThan(1);
      if (!m.gue) continue; // il y avait plus court par la terre
      vus++;
      const froid = aller(poser(enHiver(e), a), b);
      if (lui(froid.etat).chemin.length) expect(marcher(froid.etat).gue).toBe(false);
      if (!froid.atteint) expect([R.gue, R.loin, R.glaceTotArret]).toContain(froid.avis);
      let f = r.etat;
      while (!gueEn(grilleDe(f), lui(f))) f = S.avancer(f, 1 / 60);
      expect(S.gens(f)[0]!.dessin).toMatchObject({ pose: 'marcher_gue' });
      expect(S.gens(charger(f))[0]!.dessin).toMatchObject({ pose: 'marcher_gue', objetPorte: 'pierre' });
      f = S.avancer({ ...f, horloge: enHiver(e).horloge }, 1.5);
      expect(coutEn(grilleDe(f), lui(f))).toBeGreaterThan(0);
    }
    expect(vus).toBeGreaterThan(0);
  });
  it('au cœur de l’hiver, il traverse une rivière gelée n’importe où, lentement ; pas un lac ; et le dégel ne le noie pas', () => {
    const { e, c } = trouver();
    const [ete, blanc, gele] = [e, enHiver(e), enHiver(e, true)];
    let vus = 0;
    for (const q of guesDe(c)) {
      const u = { x: (q.b.x - q.a.x) / q.longueur, y: (q.b.y - q.a.y) / q.longueur };
      // Loin du gué, le long de la rivière.
      for (const s of [9, -9]) {
        const pt = (t: Vec, k: number): Vec => ({ x: t.x - u.y * s + u.x * k, y: t.y + u.x * s + u.y * k });
        const [a, b] = [pt(q.a, -2), pt(q.b, 2)];
        const mil = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        if (![a, b].every((p) => coutEn(grilleDe(ete), p) > 0) || M.eauEn(c, mil.x, mil.y) !== 'riviere') continue;
        const r = aller(poser(gele, a), b);
        expect(r.atteint).toBe(true);
        if (longueurChemin(a, lui(r.etat).chemin) > dist(a, b) * 1.4) continue;
        vus++;
        const m = marcher(r.etat);
        const herbe = (dist(a, b) / 30) * 60;
        expect(m.pas).toBeGreaterThan(herbe * 1.5);
        expect(coutEn(grilleDe(blanc), mil)).toBe(0);
        // Le dégel au milieu : il finit de traverser, ou regagne la rive s'il était arrêté.
        let f = r.etat;
        while (M.eauEn(c, lui(f).x, lui(f).y) !== 'riviere') f = S.avancer(f, 1 / 60);
        f = S.avancer(f, 1 / 60);
        expect(S.gens(f)[0]!.dessin.pose).toBe('marcher_glace');
        expect(S.gens(charger(f))[0]!.dessin).toMatchObject({ pose: 'marcher_glace', objetPorte: 'pierre' });
        for (const x of [f, ok(S.arreterJoueur(f)).etat]) {
          const apres = S.avancer({ ...x, horloge: blanc.horloge }, 2);
          expect(coutEn(grilleDe(apres), lui(apres))).toBeGreaterThan(0);
          expect(coutEn(grilleDe(apres), S.gens(apres)[0]!)).toBeGreaterThan(0);
        }
      }
    }
    expect(vus).toBeGreaterThan(0);
    const g = grilleDe(gele);
    for (let i = 0; i < c.sols.length; i += 37) {
      const p = { x: (i % c.cote) + 0.5, y: Math.floor(i / c.cote) + 0.5 };
      const eau = M.eauEn(c, p.x, p.y);
      if (eau === 'lac' || eau === 'ocean') expect(coutEn(g, p)).toBe(0);
    }
  });
  it('la glace qui ne porte pas se dit, une fois par trajet ; pas en été, ni quand elle porte', () => {
    const { e, c } = trouver();
    const [blanc, gele] = [enHiver(e), enHiver(e, true)];
    let degel = gele;
    while (M.climatDe(degel).gel >= 0.95) degel = { ...degel, horloge: { ...degel.horloge, jour: degel.horloge.jour! + 1 } };
    expect(M.climatDe(degel).gel).toBeGreaterThan(0);
    const dites = new Set<string>();
    for (const q of guesDe(c)) {
      const u = { x: (q.b.x - q.a.x) / q.longueur, y: (q.b.y - q.a.y) / q.longueur };
      const [a, b] = [{ x: q.a.x - u.x * 2, y: q.a.y - u.y * 2 }, { x: q.b.x + u.x * 2, y: q.b.y + u.y * 2 }];
      if (![a, b].every((p) => coutEn(grilleDe(e), p) > 0)) continue;
      for (const [f, attendu] of [[blanc, /^La glace ne porte pas encore : il (fait le tour|s’arrête au bord)\.$/], [degel, /^La glace cède : il (fait le tour|s’arrête au bord)\.$/]] as const) {
        const r = aller(poser(f, a), b);
        // Trop loin, ou un autre passage tout près : il n'y a pas de détour à expliquer.
        if (r.avis === S.RAISONS_PROMENADE.loin || (r.atteint && longueurChemin(a, lui(r.etat).chemin) < dist(a, b) * 1.2)) continue;
        expect(r.avis).toMatch(attendu);
        dites.add(r.avis!);
        // Un obstacle en route : il cherche encore, sans le redire.
        if (!r.atteint) continue;
        let x = S.avancer(r.etat, 0.05);
        x = { ...x, simulation: { ...x.simulation!, personnes: [{ ...lui(x), chemin: [] }] } };
        x = S.avancer(x, 0.3);
        expect(S.avisJoueur(x)?.phrase ?? '').not.toMatch(/glace/);
      }
      for (const f of [e, gele]) expect(aller(poser(f, a), b).avis ?? '').not.toMatch(/glace/);
    }
    expect(dites.size).toBeGreaterThanOrEqual(2);
  });
  it('un pont à côté du gué : il prend le pont', () => {
    const { e: e0, c } = trouver();
    let vus = 0;
    for (const q of guesDe(c)) {
      const u = { x: (q.b.x - q.a.x) / q.longueur, y: (q.b.y - q.a.y) / q.longueur };
      const glisse = (t: Vec, s: number, k: number): Vec => ({ x: t.x - u.y * s + u.x * k, y: t.y + u.x * s + u.y * k });
      for (const s of [14, -14]) {
        const [a, b] = [glisse(q.a, s, -2), glisse(q.b, s, 2)];
        const pont = { id: 'pont-essai', a, b, largeur: 2, sol: 'bois', graine: 1 };
        const e = { ...e0, ponts: [pont] };
        const g = grilleDe(e);
        const [x, y] = [glisse(q.a, 0, -3), glisse(q.b, 0, 3)];
        if (![a, b, x, y].every((p) => coutEn(g, p) > 0)) continue;
        const sans = aller(poser(e0, x), y);
        if (!sans.atteint || !marcher(sans.etat).gue) continue;
        const avec = aller(poser(e, x), y);
        expect(avec.atteint).toBe(true);
        expect(marcher(avec.etat).gue).toBe(false);
        vus++;
      }
    }
    expect(vus).toBeGreaterThan(0);
  });
});

describe('une longue recherche', { timeout: 60000 }, () => {
  it('se fait par morceaux, et donne la même chose d’un coup, par morceaux ou après relecture', () => {
    const e = partout(neuve('grande', 1));
    const p = lui(e);
    const r = [0, 1, 2, 3, 4, 5].map((i) => ok(S.allerA(e, { x: p.x + 230 * Math.cos(i), y: p.y + 230 * Math.sin(i) }))).find((x) => x.cherche)!;
    expect(S.gens(r.etat)[0]).toMatchObject({ phrase: 'Cherche son chemin', pose: 'debout' });
    const un = S.avancer(r.etat, 0.5);
    let deux = r.etat;
    for (let i = 0; i < 30; i++) {
      deux = S.avancer(deux, 1 / 60);
      if (i === 2) {
        const lu = M.deserialiser(M.serialiser(deux));
        if (lu.ok) deux = lu.etat;
        S.allerA(e, { x: p.x + 5, y: p.y + 5 }); // une autre recherche dérange la première
      }
    }
    expect(lui(un).cherche).toBeUndefined();
    expect(lui(deux)).toEqual(lui(un));
  });
});

describe('dans le village d’essai', () => {
  let e: EtatJeu;
  beforeAll(async () => { e = aLEte(ok(S.placerJoueur(await creerVillage(() => {}))).etat); });
  it('se tient dehors, et entre dans chacune des quinze maisons par une porte', { timeout: 60000 }, () => {
    expect(M.lieuSous(e, lui(e))).toBe('dehors');
    let entrees = 0;
    for (const h of e.maisons) {
      const r = aller(e, M.centreMaison(h));
      const m = marcher(r.etat);
      if (M.lieuSous(e, M.centreMaison(h)) !== 'dedans') continue;
      expect(r.atteint, `${h.id} ${r.avis}`).toBe(true);
      expect(m.portes.size, h.id).toBeGreaterThan(0);
      expect(S.gens(m.e)[0]).toMatchObject({ lieu: 'dedans', maisonId: h.id });
      // Et il en ressort.
      const s = aller(m.e, lui(e));
      expect(s.atteint).toBe(true);
      expect(S.gens(marcher(s.etat).e)[0]!.lieu).toBe('dehors');
      entrees++;
    }
    expect(entrees).toBeGreaterThan(10);
  });
  it('passe le pont, et va au bord de l’eau quand on touche la rivière', () => {
    const { a, b } = e.ponts![0]!;
    const autre = (t: Vec, u: Vec): Vec => ({ x: t.x + ((t.x - u.x) / dist(a, b)) * 2, y: t.y + ((t.y - u.y) / dist(a, b)) * 2 });
    const r = aller(poser(e, autre(a, b)), autre(b, a));
    expect(r.atteint).toBe(true);
    expect(marcher(r.etat).gue).toBe(false);
    const c = M.carteDe(e)!;
    const p = lui(e);
    const eaux: Vec[] = [];
    for (let y = 0; y < c.cote; y += 3) for (let x = 0; x < c.cote; x += 3) if (M.estEau(c, x, y) && M.estDecouvert(e, x, y)) eaux.push({ x: x + 0.5, y: y + 0.5 });
    for (const q of eaux.filter((_, i) => i % 40 === 0)) {
      const s = aller(e, q);
      expect(s.arrivee, JSON.stringify(q)).toBeDefined();
      expect(coutEn(grilleDe(e), s.arrivee!)).toBeGreaterThan(0);
      expect(dist(s.arrivee!, q)).toBeLessThanOrEqual(dist(p, q) + 1);
    }
  });
  it('n’importe où : il arrive ou il dit pourquoi, et jamais à travers un mur', { timeout: 120000 }, () => {
    const c = M.carteDe(e)!;
    let f = e;
    let arrives = 0;
    for (let i = 0; i < 45; i++) {
      const q = { x: (i * 61.7) % c.cote, y: (i * 37.3) % c.cote };
      const r = aller(f, q);
      if (r.atteint) arrives++;
      else expect(r.avis).toBeTruthy();
      if (r.atteint && !autourDeLaChose(grilleDe(f), q).length) expect(dist(r.arrivee!, q)).toBeLessThan(1.7);
      f = marcher(r.etat, r.avis === S.RAISONS_PROMENADE.enjambe).e;
      expect(dist(lui(f), r.arrivee!)).toBeLessThan(0.1);
    }
    expect(arrives).toBeGreaterThan(5);
  });
  it('les murs du village sont bien là', () => expect(e.maisons.some((m) => batiDe(m).murs.length > 0)).toBe(true));
});

describe('clôtures, portails, murets, halle, maison en L', () => {
  /** Un pré nu : les arbres et les rochers du départ sont enlevés. */
  const pre = (): { e: EtatJeu; p: (x: number, y: number) => Vec } => {
    const c = M.carteDe(neuve())!;
    M.brancherCarte({ ...G, sauvagesDuBloc: () => [] }, climatPour);
    const e = neuve();
    return { e, p: (x, y) => ({ x: c.depart.x + x, y: c.depart.y + y }) };
  };
  const carre = (p: (x: number, y: number) => Vec, a: number, b: number): Vec[] => [p(a, a), p(b, a), p(b, b), p(a, b), p(a, a)];
  const clore = (e: EtatJeu, type: string, pts: Vec[]): EtatJeu => ok(M.creerTraceObjet(e, { type, points: pts, ferme: true })).etat;
  beforeAll(() => () => brancher());

  it('clôture basse : par le portail s’il y en a un, sinon il l’enjambe et le dit ; haie : au plus près', () => {
    const { e, p } = pre();
    const dehors = poser(e, p(4.5, 20.5));
    const bas = clore(dehors, 'cloture_piquets', carre(p, 12, 28));
    const r = aller(bas, p(20.5, 20.5));
    expect(r).toMatchObject({ atteint: true, avis: S.RAISONS_PROMENADE.enjambe });
    expect(dist(lui(marcher(r.etat, true).e), p(20.5, 20.5))).toBeLessThan(0.1);
    const avec = ok(M.poserPortail(bas, { traceId: bas.traces[0]!.id, ou: p(20, 12) })).etat;
    const s = aller(avec, p(20.5, 20.5));
    expect(s.avis).toBeUndefined();
    expect([...marcher(s.etat).portes]).toEqual([avec.traces[0]!.portails![0]!.id]);
    const haie = aller(clore(dehors, 'haie', carre(p, 12, 28)), p(20.5, 20.5));
    expect(haie).toMatchObject({ atteint: false, avis: S.RAISONS_PROMENADE.cloture });
    expect(dist(haie.arrivee!, p(20.5, 20.5))).toBeLessThan(10);
  });
  it('enjamber se voit : d’équerre, sur un mètre et demi, au pas lent, la charge dans les bras', () => {
    const { e, p } = pre();
    const c = clore(poser(e, p(4.5, 17.2)), 'cloture_piquets', carre(p, 12, 28));
    const lourd = { ...c, simulation: { ...c.simulation!, personnes: c.simulation!.personnes.map((q) => ({ ...q, porte: { bois: 3 } })) } };
    for (const [f, chargee] of [[c, false], [lourd, true]] as const) {
      let x = aller(f, p(20.5, 22.5)).etat;
      const vus: { x: number; y: number; phase: number; angle: number; h: number; objet: unknown }[] = [];
      const poses = new Set<string>();
      for (let i = 0; i < 6000 && lui(x).chemin.length; i++) {
        x = S.avancer(x, 1 / 600);
        const d = S.gens(x)[0]!.dessin;
        poses.add(d.pose!);
        if (d.pose === 'enjamber') vus.push({ x: d.x!, y: d.y!, phase: d.phase!, angle: d.angle!, h: i / 600, objet: d.objetPorte });
      }
      expect(poses.has(chargee ? 'porter' : 'marcher')).toBe(true);
      const [a, b] = [vus[0]!, vus.at(-1)!];
      expect(dist(a, b)).toBeGreaterThan(1.3);
      expect(dist(a, b)).toBeLessThanOrEqual(1.5001);
      expect(a.phase).toBeLessThan(0.07);
      expect(b.phase).toBeGreaterThan(0.93);
      for (const [i, v] of vus.entries()) {
        if (i) expect(v.phase).toBeGreaterThan(vus[i - 1]!.phase);
        if (v.phase < 0.6) expect(Math.abs(Math.sin(v.angle) * Math.cos(v.angle))).toBeLessThan(0.02);
        expect(v.objet).toBe(chargee ? 'fagot' : undefined);
      }
      // 10 s d'écran par heure de jeu.
      const vitesse = dist(a, b) / ((b.h - a.h) * 10);
      expect(vitesse).toBeGreaterThan(0.4);
      expect(vitesse).toBeLessThan(0.75);
      expect(dist(lui(x), p(20.5, 22.5))).toBeLessThan(0.1);
    }
  });
  it('ne va pas enjamber quand un détour existe', () => {
    const { e, p } = pre();
    const f = ok(M.creerTraceObjet(poser(e, p(10.5, 20.5)), { type: 'cloture_piquets', points: [p(20, 4), p(20, 36)] })).etat;
    const r = aller(f, p(30.5, 20.5));
    expect(r.avis).toBeUndefined();
    expect(longueurChemin(p(10.5, 20.5), lui(r.etat).chemin)).toBeGreaterThan(30);
    marcher(r.etat);
  });
  it('muret et portillon, halle traversée, maison en L de salle en salle, sols bâtis préférés', () => {
    const { e, p } = pre();
    const mur = (s: EtatJeu, l: number[][], genre?: 'muret' | 'poteaux'): EtatJeu => l.reduce((x, [a, b, c, d]) => ok(M.poserMur(x, p(a!, b!), p(c!, d!), { ...(genre && { genre }) })).etat, s);
    const porte = (s: EtatJeu, q: Vec, libre = false): EtatJeu => ok(M.poserOuvertureAuPoint(s, 'porte', q, 0.6, undefined, undefined, libre)).etat;
    const boucle = (l: number[][]): number[][] => l.map((a, i) => [...a, ...l[(i + 1) % l.length]!]);
    const base = poser(e, p(3.5, 20.5));
    const enclos = mur(base, boucle([[12, 14], [24, 14], [24, 26], [12, 26]]), 'muret');
    expect(aller(enclos, p(18.5, 20.5))).toMatchObject({ atteint: false, avis: S.RAISONS_PROMENADE.murs });
    expect(marcher(aller(porte(enclos, p(12, 20)), p(18.5, 20.5)).etat).portes.size).toBe(1);
    const halle = mur(base, boucle([[12, 14], [22, 14], [22, 24], [12, 24]]), 'poteaux');
    const h = aller(halle, p(17.5, 19.5));
    expect(S.gens(marcher(h.etat).e)[0]!.lieu).toBe('halle');
    let l = mur(base, [...boucle([[10, 10], [22, 10], [22, 16], [16, 16], [16, 22], [10, 22]]), [10, 16, 16, 16]]);
    l = porte(porte(l, p(19, 16)), p(13, 16));
    const fond = aller(l, p(13.5, 20.5));
    expect(fond.atteint).toBe(true);
    expect(marcher(fond.etat).portes.size).toBe(2);
    const bande = Array.from({ length: 64 * 4 }, (_, i) => ({ x: Math.floor(p(4, 0).x * 2) + (i % 64), y: Math.floor(p(0, 24).y * 2) + Math.floor(i / 64) }));
    const chemin = ok(M.peindreSol(base, bande, 'paves')).etat;
    const v = aller(chemin, p(36.5, 20.5));
    expect(Math.max(...lui(v.etat).chemin.map((q) => q.y))).toBeGreaterThan(p(0, 23.5).y);
  });
  it('un sentier ne naît que là où il a marché : ni pour un ordre donné, ni au-delà de l’endroit où il s’arrête', () => {
    const { e, p } = pre();
    let f: EtatJeu = poser(enHiver(e), p(5.5, 20.5));
    f = { ...f, horloge: { ...f.horloge, vitesse: 0 } };
    for (let i = 0; i < 18; i++) f = aller(f, p([25.5, 5.5, 30.5][i % 3]!, [20.5, 34.5, 8.5][i % 3]!)).etat;
    expect(S.traces(f)).toEqual({ pistes: [], sentiers: [] });
    expect(f.simulation!.trajets ?? []).toEqual([]);
    // Deux fois jusqu'à mi-chemin d'un but lointain, puis il change d'avis.
    for (let k = 0; k < 2; k++) {
      f = aller(poser({ ...f, horloge: { ...f.horloge, vitesse: 1 } }, p(5.5, 20.5)), p(35.5, 20.5)).etat;
      while (lui(f).x < p(18, 0).x) f = S.avancer(f, 1 / 60);
      f = marcher(aller(f, p(18.5, 30.5)).etat).e;
    }
    const { sentiers } = S.traces(f);
    expect(sentiers.length).toBeGreaterThan(0);
    for (const s of sentiers) for (const q of s.chemin) expect(q.x).toBeLessThan(p(20, 0).x);
    const lu = M.deserialiser(M.serialiser(S.avancer(aller(f, p(5.5, 20.5)).etat, 0.1)));
    if (!lu.ok) throw new Error(lu.raison);
    expect(lu.reparations).toEqual([]);
    expect(lui(lu.etat).sillage).toBeDefined();
  });
  it('laisse des pas dans la neige, pas sous un toit, et rien en été', () => {
    const { e, p } = pre();
    const trajet = (s: EtatJeu): EtatJeu => marcher(aller(poser(s, p(5.5, 20.5)), p(25.5, 20.5)).etat).e;
    const f = trajet(enHiver(e));
    expect(S.traces(f).pistes).toHaveLength(1);
    expect(S.traces(f).pistes[0]!.chemin.length).toBeGreaterThan(2);
    expect(S.traces(trajet(e))).toEqual({ pistes: [], sentiers: [] });
    expect(S.traces(trajet(trajet(enHiver(e)))).sentiers).toHaveLength(1);

  });
});
