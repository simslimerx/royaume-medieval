import { describe, expect, it, vi } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { type Domaine, domaine } from '../../src/jeu/banc/domaine';
import { auJour, avecSim, donner, engager } from '../../src/jeu/banc/ferme';
import * as M from '../../src/modele';
import { creerAlea } from '../../src/rendu/alea';
import * as S from '../../src/simulation';
import { A_BOUT } from '../../src/simulation/donnees/besoins';
import { gesteAuHasard } from './au-hasard';
import { comparer, ecarts } from './comptes';
import { brancher, nouvelle, ok } from './joueur';

/**
 * Décision du créateur : « un manque ralentit, il ne tue jamais ». La santé ne descend jamais sous un plancher ; là, on est à bout et l'on garde le lit. Seul, on se traîne au plus près
 * pour manger, boire et se chauffer, puis on se recouche : on s'en sort, lentement.
 */
brancher();
vi.setConfig({ testTimeout: 120_000 });
const D = domaine({ graine: 3, taille: 'grande' });
const MOI = S.ID_JOUEUR;
const qui = (e: EtatJeu, id = MOI): S.Personne => e.simulation!.personnes.find((p) => p.id === id)!;
/** L'hiver, seul, à bout de tout, le feu vide. `vivres`, `bois` : ce qui traîne à douze mètres de son lit. */
function perdu(d: Domaine, { vivres = 60, bois = 60, soif = true } = {}): EtatJeu {
  let e = auJour(d.e, 40, 9);
  if (vivres) e = donner(e, 'pain', vivres, { x: d.o.x + 13, y: d.o.y + 10 });
  if (bois) e = donner(e, 'bois', bois, { x: d.o.x + 12, y: d.o.y + 12 });
  if (soif) e = ok(S.activerSoif(e)).etat;
  const s = e.simulation!;
  return avecSim(e, {
    visiteurs: undefined as never, ...(s.soif && { soif: { ...s.soif, repit: undefined as never } }), stocks: s.stocks.map((x) => (x.genre === 'foyer' ? { ...x, contenu: {} } : x)),
    personnes: s.personnes.map((p) => ({ ...p, sante: 0.06, besoins: { faim: 1, froid: 1, sommeil: 0.6, repos: 0.5, ...(soif && { soif: 1 }) } })),
  });
}
const heures = (e: EtatJeu, n: number, voir: (e: EtatJeu, h: number) => void = () => {}): EtatJeu => { for (let h = 1; h <= n; h++) { e = S.avancer(e, 1); voir(e, h); } return e; };

describe('à bout de forces', () => {
  it('seul, avec de quoi vivre à portée : il garde le lit, se traîne au nécessaire, et se relève', () => {
    const depart = perdu(D);
    const compte = ecarts(depart);
    let [alite, releve] = [0, 0];
    const travaux = new Set<string>();
    const e = heures(depart, 24 * 12, (x, h) => {
      const p = qui(x);
      expect(p.sante).toBeGreaterThanOrEqual(A_BOUT.plancher);
      if (p.alite !== undefined) {
        alite ||= h;
        if (p.activite.genre === 'travailler') travaux.add(p.activite.cle ?? '');
        expect(S.alertes(x).find((a) => a.id === `sante:${MOI}`)).toMatchObject({ niveau: 'grave', ou: { x: p.x, y: p.y } });
      } else if (alite) releve ||= h;
    });
    expect(alite).toBeGreaterThan(0);
    // Un jour ou deux au lit, pas davantage.
    expect(releve - alite).toBeGreaterThan(12);
    expect(releve - alite).toBeLessThan(60);
    expect([...travaux]).toEqual([]);
    expect(qui(e).sante).toBeGreaterThan(0.9);
    comparer(compte, e, 'à bout');
  });
  it('l’alerte le dit, et la fiche aussi', () => {
    let e = perdu(D);
    for (let h = 0; h < 24 && qui(e).alite === undefined; h++) e = S.avancer(e, 1);
    expect(S.alertes(e).find((a) => a.id === `sante:${MOI}`)!.phrase).toMatch(/^Tu es à bout : tu gardes le lit\./);
  });
  it('au lit, un ordre attend ; relevé, il le fait', () => {
    let e = perdu(D);
    for (let h = 0; h < 24 && qui(e).alite === undefined; h++) e = S.avancer(e, 1);
    const but = { x: D.o.x + 26, y: D.o.y + 22 };
    e = ok(S.ordonner(e, MOI, { genre: 'aller', vers: but })).etat;
    let arrive = false;
    heures(e, 24 * 6, (x) => {
      const p = qui(x);
      if (p.alite !== undefined) { expect(p.activite.genre).not.toBe('se_deplacer'); expect(p.ordres).toHaveLength(1); } else arrive ||= !p.ordres.length && !p.refus;
    });
    expect(arrive).toBe(true);
  });
  it('sauvé et relu au lit : la même suite', () => {
    let e = perdu(D);
    for (let h = 0; h < 24 && qui(e).alite === undefined; h++) e = S.avancer(e, 1);
    const relue = ok(M.deserialiser(M.serialiser(e)) as { ok: true; etat: EtatJeu }).etat;
    expect(qui(relue).alite).toBe(qui(e).alite);
    expect(qui(S.avancer(relue, 6))).toEqual(qui(S.avancer(e, 6)));
  });
  it('un ouvrier à bout ne s’en va pas de son lit', () => {
    const e0 = perdu(D, { vivres: 0, bois: 0 });
    const e = engager(e0, 'paysan', { x: D.o.x + 9, y: D.o.y + 9 }, 'ouvrier-0');
    let x = avecSim(e, { personnes: e.simulation!.personnes.map((p) => (p.id === 'ouvrier-0' ? { ...p, sante: 0.05, alite: e.simulation!.pas, besoins: { faim: 1, froid: 1, sommeil: 0.5, repos: 0.5, soif: 1 } } : p)) });
    x = heures(x, 24 * 6);
    expect(qui(x, 'ouvrier-0')?.venue?.etape).not.toBe('repartir');
  });
});

it('seul et sans rien en réserve, l’été : il va cueillir lui-même au plus près, et se relève', () => {
  const e0 = auJour(D.e, 16, 9);
  const s = e0.simulation!;
  let e = avecSim(e0, { visiteurs: undefined as never, stocks: s.stocks.map((x) => ({ ...x, contenu: {} })), personnes: s.personnes.map((p) => ({ ...p, autonome: false, sante: 0.05, alite: s.pas, besoins: { faim: 1, froid: 0, sommeil: 0.3, repos: 0.3 } })) });
  let compte = ecarts(e);
  let [mange, releve] = [0, 0];
  for (let h = 1; h <= 24 * 12 && !releve; h++) {
    e = S.avancer(e, 1);
    compte = comparer(compte, e, `heure ${h}`);
    if (!mange && qui(e).besoins.faim < 0.9) mange = h;
    if (qui(e).alite === undefined) releve = h;
  }
  expect(mange).toBeGreaterThan(0);
  expect(mange).toBeLessThan(30);
  expect(releve).toBeLessThan(96);
  expect(releve).toBeGreaterThan(0);
});

it('deux personnes à bout et sans réserve : chacune ramasse de son côté, sans se prendre la place', () => {
  const e0 = engager(auJour(D.e, 16, 9), 'paysan', { x: D.o.x + 10, y: D.o.y + 9 }, 'ouvrier-0');
  const s = e0.simulation!;
  let e = avecSim(e0, { visiteurs: undefined as never, stocks: s.stocks.map((x) => ({ ...x, contenu: {} })), personnes: s.personnes.map((p) => ({ ...p, autonome: false, sante: 0.05, alite: s.pas, besoins: { faim: 1, froid: 0, sommeil: 0.3, repos: 0.3 } })) });
  let changements = 0;
  let avant: Record<string, string | undefined> = {};
  const ontMange = new Set<string>();
  for (let m = 0; m < 5 * 1440; m++) {
    e = S.avancer(e, 1 / 60);
    // Une tâche qui passe de l'un à l'autre avant d'être finie : l'autre se recouchait, à jeun.
    const pour = Object.fromEntries(e.simulation!.taches.filter((t) => t.genre === 'glaner').map((t) => [t.id, t.pour]));
    for (const [id, q] of Object.entries(pour)) if (avant[id] !== undefined && avant[id] !== q) changements++;
    avant = pour;
    for (const p of e.simulation!.personnes) if (p.statut !== 'libre' && p.besoins.faim < 0.9) ontMange.add(p.id);
  }
  expect(changements).toBe(0);
  expect([...ontMange].sort()).toEqual([MOI, 'ouvrier-0']);
});

describe('avec quelqu’un pour l’aider', () => {
  /** Le joueur est à bout, au lit ; un ouvrier bien portant est au village. */
  const veille = (aide: Partial<S.Personne> = {}): EtatJeu => {
    const e0 = engager(perdu(D), 'paysan', { x: D.o.x + 10, y: D.o.y + 9 }, 'ouvrier-0');
    const lit = e0.meubles.find((m) => m.maisonId === D.maison && /paillasse|lit/.test(m.type))!;
    const { x, y } = M.poseMonde(e0, lit);
    return avecSim(e0, {
      personnes: e0.simulation!.personnes.map((p) => (p.id === MOI ? { ...p, x, y, chemin: [], sante: 0.05, alite: e0.simulation!.pas, activite: { genre: 'dormir' as const, etape: 'faire' as const, meubleId: lit.id }, besoins: { faim: 1, froid: 1, sommeil: 0.5, repos: 0.5, soif: 1 } }
        : { ...p, sante: 1, besoins: { faim: 0, froid: 0, sommeil: 0, repos: 0, soif: 0 }, ...aide })),
    });
  };
  it('il reste couché : on lui porte à boire, à manger, on garnit son feu, et il se relève', () => {
    const depart = veille();
    const compte = ecarts(depart);
    const faits = new Set<string>();
    let [leve, releve, h] = [0, 0, 0];
    let e = depart;
    for (let m = 0; m < 72 * 60 && !releve; m++) {
      e = S.avancer(e, 1 / 60);
      const [p, q] = [qui(e), qui(e, 'ouvrier-0')];
      if (q.activite.genre === 'veiller') faits.add(q.activite.soin!);
      if (q.activite.cle?.startsWith('b:')) faits.add('feu');
      if (p.alite === undefined) releve = m / 60; else if (p.activite.genre !== 'dormir') leve++;
      if (m % 60 === 0) { h++; comparer(compte, e, `heure ${h}`); }
    }
    expect([...faits].sort()).toEqual(['boire', 'feu', 'manger']);
    expect(leve).toBe(0);
    expect(releve).toBeGreaterThan(12);
    expect(releve).toBeLessThan(36);
  });
  it('cela passe avant ses ordres ; puis il les reprend', () => {
    let e = veille();
    const but = { x: D.o.x + 26, y: D.o.y + 22 };
    e = ok(S.ordonner(e, 'ouvrier-0', { genre: 'aller', vers: but })).etat;
    let premier = '';
    for (let m = 0; m < 20 && !premier; m++) { e = S.avancer(e, 1 / 60); premier = qui(e, 'ouvrier-0').activite.genre === 'oisif' ? '' : qui(e, 'ouvrier-0').activite.genre; }
    expect(premier).toBe('veiller');
    e = heures(e, 10);
    expect(qui(e, 'ouvrier-0').ordres).toHaveLength(0);
    expect(qui(e).besoins.faim).toBeLessThan(0.6);
  });
  it('tous les deux à bout : chacun se débrouille, et tous se relèvent', () => {
    const e = veille();
    const deux = avecSim(e, { personnes: e.simulation!.personnes.map((p) => ({ ...p, sante: 0.05, alite: e.simulation!.pas, besoins: { faim: 1, froid: 1, sommeil: 0.5, repos: 0.5, soif: 1 } })) });
    const fin = heures(deux, 24 * 5, (x) => { if (x.simulation!.personnes.every((p) => p.alite !== undefined)) for (const p of x.simulation!.personnes) expect(p.activite.genre).not.toBe('veiller'); });
    for (const p of fin.simulation!.personnes) expect(p.alite).toBeUndefined();
  });
  it('l’aide est au bout du pays : il n’attend pas, il se traîne', () => {
    const e = veille({ x: D.o.x + 220, y: D.o.y + 20, autonome: false });
    let leve = false;
    heures(e, 4, (x) => { leve ||= qui(x).activite.genre !== 'dormir'; });
    expect(leve).toBe(true);
  });
  it('sauvé et relu pendant qu’on lui porte son repas : la même suite', () => {
    let e = veille();
    for (let m = 0; m < 600 && !(qui(e, 'ouvrier-0').activite.genre === 'veiller' && qui(e, 'ouvrier-0').activite.etape === 'livrer' && qui(e, 'ouvrier-0').activite.soin === 'manger'); m++) e = S.avancer(e, 1 / 60);
    expect(qui(e, 'ouvrier-0').activite.genre).toBe('veiller');
    const relue = ok(M.deserialiser(M.serialiser(e)) as { ok: true; etat: EtatJeu }).etat;
    expect(S.avancer(relue, 3).simulation!.personnes).toEqual(S.avancer(e, 3).simulation!.personnes);
  });
});

describe('des pays laissés sans rien, tout un hiver', () => {
  it.each([[1, 0, 0], [2, 0, 60], [3, 60, 0], [4, 0, 0]] as const)('pays %i, %i vivres, %i bûches : jamais sous le plancher, et l’on vit encore au printemps', (graine, vivres, bois) => {
    const e = heures(perdu(domaine({ graine: graine + 2, taille: 'grande' }), { vivres, bois }), 24 * 20, (x) => { for (const p of x.simulation!.personnes) expect(p.sante).toBeGreaterThanOrEqual(A_BOUT.plancher); });
    expect(qui(e)).toBeDefined();
  });
  it.each([8, 11, 13])('pays neuf %i, au hasard, sans que personne s’occupe de rien', (graine) => {
    const a = creerAlea(7000 + graine);
    let e = ok(S.activerSoif(nouvelle(graine))).etat;
    const { depart } = M.carteDe(e)!;
    let pire = 1;
    for (let h = 0; h < 48 * 24; h++) {
      if (a.chance(0.12)) e = gesteAuHasard(e, a, { x: depart.x - 20, y: depart.y - 20 });
      e = S.avancer(e, 1);
      for (const p of e.simulation!.personnes) if (p.statut !== 'libre') pire = Math.min(pire, p.sante);
    }
    expect(pire).toBeGreaterThanOrEqual(A_BOUT.plancher);
    // Ils sont bien allés jusque-là : l'essai prouve quelque chose.
    expect(pire).toBeLessThan(0.1);
  });
});
