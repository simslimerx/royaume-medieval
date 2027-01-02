import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import type { EtatJeu, MeublePose } from '../../src/jeu/contrat';
import { peupler } from '../../src/jeu/interface/morceaux';
import { brancherCarte, deserialiser, serialiser, versMonde } from '../../src/modele';
import type { EtageMaison, PlanMurs } from '../../src/modele/plan';
import { LANTERNES, TORCHE, activerDemeures, avancer, dureeDe, lanternesEteintes, lumierePortee, porteeDeLumiere, resteDeLanterne } from '../../src/simulation';
import type { Simulation } from '../../src/simulation/contrat';
import { relireLanternes } from '../../src/simulation/lanternes-etat';
import { ouvrageDansLeNoir, pasDansLeNoir, tenirLumieres } from '../../src/simulation/lanternes';
import { fermer, ouvrir, situer } from '../../src/simulation/monde';

/** Les lanternes qui s'épuisent, et ce que l'on porte au sous-sol. Un sous-sol fabriqué à la main : mêmes murs que le bas. */
const textes = Object.values((JSON.parse(readFileSync(new URL('../interface/parties-v3-042.json', import.meta.url), 'utf8')) as { parties: Record<string, string> }).parties);
const lire = (t: string): EtatJeu => { const r = deserialiser(t); if (!r.ok) throw new Error(r.raison); return r.etat; };
beforeAll(() => brancherCarte(generateur, climatPour));
const nom = (v: string): string => `${v.replace(/-\d+$/, '')}-${Number(/\d+$/.exec(v)![0]) + 100_000}`;

interface Pays { e: EtatJeu; maison: PlanMurs; centre: { x: number; y: number } }
function pays(meubles: Partial<MeublePose>[], bougies = 0, paille = 0): Pays {
  const r = activerDemeures(peupler(lire(textes.find((t) => lire(t).maisons.length)!)));
  if (!r.ok) throw new Error(r.raison);
  const e = r.etat;
  const m = e.maisons[0] as PlanMurs;
  const cave: EtageMaison = {
    n: -1, coins: m.coins.map((c) => ({ ...c, id: nom(c.id) })), murs: m.murs.map((x) => ({ ...x, id: nom(x.id), a: nom(x.a), b: nom(x.b) })),
    salles: m.salles.map((s) => ({ ...s, id: nom(s.id), depart: nom(s.depart), murs: s.murs.map(nom) })), pieces: m.pieces.map((p) => ({ ...p, id: p.id.includes('~') ? p.id.replace(/^[^~]+/, nom) : nom(p.id), ...(p.salle !== undefined && { salle: nom(p.salle) }) })), ouvertures: [],
  };
  const c = m.pieces[0]!.contour;
  const centre = { x: c.reduce((s, p) => s + p.x, 0) / c.length, y: c.reduce((s, p) => s + p.y, 0) / c.length };
  const { proprietaire: _p, ...aMoi } = m;
  const sim = e.simulation!;
  const sans = sim.stocks.map((s) => { const { bougies: _b, paille: _q, ...contenu } = s.contenu; return { ...s, contenu }; });
  return {
    maison: m, centre: versMonde(m, centre),
    e: {
      ...e, compteur: 400_000, maisons: [{ ...aMoi, etages: [cave] }, ...e.maisons.slice(1)],
      meubles: [...e.meubles.filter((x) => x.type !== 'lanterne' && x.type !== 'torche'), ...meubles.map((x, i): MeublePose => ({ id: `meuble-${399_000 + i}`, type: 'lanterne', modele: 0, graine: 1, maisonId: m.id, ...centre, angle: 0, ...x }))],
      simulation: { ...sim, stocks: [...sans, { id: 'stock-999999', genre: 'sol', x: m.x, y: m.y, contenu: { ...(bougies && { bougies }), ...(paille && { paille }) } }] },
    },
  };
}
const ID = (i: number): string => `meuble-${399_000 + i}`;
const bougies = (e: EtatJeu): number => e.simulation!.stocks.reduce((s, x) => s + (x.contenu.bougies ?? 0), 0);
/** `n` heures, seulement ce que font les lumières : le reste du pays ne bouge pas. */
function passer(e: EtatJeu, n: number, depart = 12): EtatJeu {
  const m = ouvrir(e);
  m.sim.pas = Math.round(m.sim.pas / 1440) * 1440 + depart * 60;
  for (let i = 1; i <= n * 60; i++) { m.sim.pas++; situer(m, depart * 60 + i); tenirLumieres(m); }
  return fermer(m);
}
const descendre = (p: Pays, combien = 1): EtatJeu => ({ ...p.e, simulation: { ...p.e.simulation!, personnes: Array.from({ length: Math.max(combien, p.e.simulation!.personnes.length) }, (_, i) => p.e.simulation!.personnes[i] ?? { ...p.e.simulation!.personnes[0]!, id: `personne-${800 + i}` }).map((q, i) => (i < combien ? { ...q, ...p.centre, auNiveau: -1, chemin: [] } : q)) } });
const moi = (e: EtatJeu, i = 0) => e.simulation!.personnes[i]!;
const meuble = (e: EtatJeu, i = 0): MeublePose => e.meubles.find((m) => m.id === ID(i))!;

describe('une lanterne posée', () => {
  it.each([[undefined, 1], [1, 2], [2, 4], [3, 7]] as const)('richesse %s : elle brûle %i nuit(s), puis s’éteint', (richesse, nuits) => {
    const { e } = pays([{ ...(richesse && { richesse }) }]);
    const avant = passer(e, nuits * 24 - 24 + 15);
    expect(lanternesEteintes(avant).has(ID(0))).toBe(false);
    expect(lanternesEteintes(passer(e, nuits * 24)).has(ID(0))).toBe(true);
  });
  it('vide, on y remet une bougie dès le soir, et elle repart ; une seule par nuit', () => {
    const { e } = pays([{}], 3);
    const un = passer(e, 24);
    expect([bougies(un), lanternesEteintes(un).has(ID(0))]).toEqual([3, true]);
    const deux = passer(un, 10);
    expect([bougies(deux), lanternesEteintes(deux).has(ID(0))]).toEqual([2, false]);
    expect(bougies(passer(e, 24 * 6))).toBe(0);
  });
  it('une bougie mise de côté pour un atelier ne se prend pas', () => {
    const { e } = pays([{}], 1);
    const vide = passer({ ...e, simulation: { ...e.simulation!, fours: { fournees: [], file: [{ id: 'o', acquis: { bougies: 1 } }] } as never } }, 34);
    expect([bougies(vide), lanternesEteintes(vide).has(ID(0))]).toEqual([1, true]);
  });
  it('la meilleure éclaire plus loin', () => {
    const l = [undefined, 1, 2, 3].map((r) => porteeDeLumiere({ type: 'lanterne', ...(r && { richesse: r }) }));
    expect(l).toEqual(LANTERNES.map((x) => x.portee));
    expect([...l].sort((a, b) => a - b)).toEqual(l);
    expect(porteeDeLumiere({ type: 'torche' })).toBe(TORCHE.portee);
  });
  it('chez une famille, au jardin, ou une torche posée : jamais vide', () => {
    const p = pays([{}, { type: 'torche' }]);
    const e = passer({ ...p.e, maisons: p.e.maisons.map((m, i) => (i ? m : { ...m, proprietaire: 'famille-9' })) }, 72);
    expect(lanternesEteintes(e).size).toBe(0);
    expect(passer(pays([{ type: 'torche' }]).e, 72).simulation!.demeures).not.toHaveProperty('lanternes');
  });
});

describe('au sous-sol', () => {
  it('chacun prend la meilleure lanterne de la maison, puis une torche ; le dernier va dans le noir', () => {
    const e = passer(descendre(pays([{}, { richesse: 2 }, { type: 'torche' }]), 4), 1 / 60);
    const gens = e.simulation!.personnes;
    expect(gens.slice(0, 4).map((p) => [p.lumiere, !!p.noir])).toEqual([[ID(1), false], [ID(0), false], [ID(2), false], [undefined, true]]);
    expect(lumierePortee(e, gens[0]!)).toEqual({ sorte: 'lanterne', portee: 4.1 });
    expect(lanternesEteintes(e).has(ID(1))).toBe(true);
    expect(pasDansLeNoir(gens[0]!)).toBe(1);
  });
  it('sans lumière : lentement, mais jamais arrêté ; en remontant, tout redevient normal', () => {
    const e = passer(descendre(pays([])), 1);
    expect(moi(e).noir).toBe(true);
    for (const f of [pasDansLeNoir, ouvrageDansLeNoir]) { expect(f(moi(e))).toBeLessThan(1); expect(f(moi(e))).toBeGreaterThan(0); }
    const { auNiveau: _n, ...haut } = moi(e);
    const remonte = passer({ ...e, simulation: { ...e.simulation!, personnes: [haut, ...e.simulation!.personnes.slice(1)] } }, 1);
    expect([moi(remonte).noir, moi(remonte).lumiere]).toEqual([undefined, undefined]);
  });
  it('une lanterne posée dans sa pièce éclaire, tant qu’elle n’est pas vide', () => {
    const e = descendre(pays([{ auNiveau: -1 }]));
    const la = passer(e, 2);
    expect([moi(la).noir, moi(la).lumiere]).toEqual([undefined, undefined]);
    expect(moi(passer(e, 14)).noir).toBe(true);
  });
  it('portée, elle s’use ; vide et sans bougie, on la repose et l’on prend la suivante ; elle est rendue en remontant', () => {
    const e = passer(descendre(pays([{}, { type: 'torche' }])), 9);
    expect(resteDeLanterne(e, meuble(e))).toBeCloseTo(1);
    const apres = passer(e, 2, 21);
    expect(moi(apres).lumiere).toBe(ID(1));
    expect(moi(passer(apres, dureeDe({ type: 'torche' }), 23)).noir).toBe(true);
    const { auNiveau: _n, ...haut } = moi(e);
    const rendu = passer({ ...e, simulation: { ...e.simulation!, personnes: [haut, ...e.simulation!.personnes.slice(1)] } }, 1 / 60);
    expect(lanternesEteintes(rendu).size).toBe(0);
    expect(rendu.meubles).toHaveLength(e.meubles.length);
  });
  it('le porteur meurt ou part : sa lanterne revient à sa place ; celle posée au sous-sol ne s’emprunte jamais', () => {
    const e = passer(descendre(pays([{}])), 1);
    expect(lanternesEteintes(e).has(ID(0))).toBe(true);
    const seul = { ...e, simulation: { ...e.simulation!, personnes: e.simulation!.personnes.slice(1) } };
    expect(lanternesEteintes(seul).size).toBe(0);
    expect(seul.meubles.some((m) => m.id === ID(0))).toBe(true);
    const pose = passer(descendre(pays([{ auNiveau: -1, richesse: 3 }, { type: 'torche' }])), 1);
    expect(moi(pose).lumiere).toBe(ID(1));
  });
  it('avec de la paille, la torche repart ; avec des bougies, la lanterne aussi', () => {
    expect(moi(passer(descendre(pays([{ type: 'torche' }], 0, 3)), 12)).lumiere).toBe(ID(0));
    const e = passer(descendre(pays([{}], 2)), 12);
    expect([moi(e).lumiere, bougies(e)]).toEqual([ID(0), 1]);
  });
});

describe('les parties d’avant, et l’enregistrement', () => {
  it('sans le réglage, aucune lanterne ne s’use et rien de neuf ne s’écrit', { timeout: 60_000 }, () => {
    const { e } = pays([{}]);
    const { demeures: _d, ...sim } = e.simulation! as Simulation;
    const apres = avancer({ ...e, simulation: sim }, 24);
    expect(lanternesEteintes(apres).size).toBe(0);
    for (const mot of ['"lumiere":"', '"noir"', '"lanternes"']) expect(serialiser(apres)).not.toContain(mot);
  });
  it('ce qui reste et ce que l’on porte se relisent ; abîmé, il est laissé', () => {
    const e = passer(descendre(pays([{}, {}]), 2), 3, 20);
    expect(e.simulation!.demeures!.lanternes).toHaveLength(2);
    expect(lire(serialiser(e)).simulation!.demeures!.lanternes).toEqual(e.simulation!.demeures!.lanternes);
    expect(moi(lire(serialiser(e))).lumiere).toBe(moi(e).lumiere);
    const b = JSON.parse(serialiser(e)) as { simulation: { personnes: Record<string, unknown>[] } };
    b.simulation.personnes[0]!['lumiere'] = 12;
    const r = deserialiser(JSON.stringify(b));
    expect(r.ok && moi(r.etat).lumiere).toBeUndefined();
  });
  it('la liste des lanternes se relit, sans ce qui est illisible', () => {
    expect(relireLanternes([{ id: 'x', reste: 2 }, { id: 'x', reste: 3 }, { id: 4 }, 'rien', { id: 'y', reste: 'deux' }, { id: 'z', reste: -1 }])).toEqual([{ id: 'x', reste: 2 }]);
    for (const v of [undefined, null, 'rien', []]) expect(relireLanternes(v)).toBeUndefined();
  });
});
