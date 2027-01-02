import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import type { EtatJeu, MeublePose } from '../../src/jeu/contrat';
import { batiTout } from '../../src/jeu/banc/ferme';
import { peupler } from '../../src/jeu/interface/morceaux';
import { brancherCarte, deserialiser, serialiser, versMonde } from '../../src/modele';
import type { EtageMaison, PlanMurs } from '../../src/modele/plan';
import { ID_JOUEUR, LANTERNES, TORCHE, aPlacer, equiperLumiere, oterLumiere, placeLumiere, prendrePosee, reglerLanterne, lireLanterne, ressortirMeuble, activerDemeures, avancer, dureeDe, lanternesEteintes, lumierePortee, porteeDeLumiere, resteDeLanterne } from '../../src/simulation';
import type { Simulation } from '../../src/simulation/contrat';
import { relireLanternes } from '../../src/simulation/lanternes-etat';
import { alertesLumiere, pleinAFaire, ouvrageDansLeNoir, pasDansLeNoir, tenirLumieres } from '../../src/simulation/lanternes';
import { peutSeServir } from '../../src/simulation/terres';
import { fermer, ouvrir, situer } from '../../src/simulation/monde';
import { auPied, miner } from './mine-outils';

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
      // Bâties : une lanterne en chantier n'éclaire pas (voir plus bas).
      simulation: { ...sim, faits: [...(sim.faits ?? []), ...meubles.map((x, i) => ({ id: `meuble-${399_000 + i}`, genre: 'meuble' as const, type: x.type ?? 'lanterne', x: m.x, y: m.y, qualite: 0.5 }))], stocks: [...sans, { id: 'stock-999999', genre: 'sol', x: m.x, y: m.y, contenu: { ...(bougies && { bougies }), ...(paille && { paille }) } }] },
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
/** Comme le joueur peut le choisir : allumée toute la nuit, que quelqu'un veille ou non. */
const touteLaNuit = (e: EtatJeu): EtatJeu => { const x = reglerLanterne(e, ID(0), 'nuit'); if (!x.ok) throw new Error(x.raison); return x.etat; };
const meuble = (e: EtatJeu, i = 0): MeublePose => e.meubles.find((m) => m.id === ID(i))!;

describe('une lanterne posée', () => {
  /** Une seule personne, là où l'on veut ; les lanternes posées au milieu de la première pièce. */
  const seul = (p: Pays, ou: { x: number; y: number }, plus: object = {}): EtatJeu => ({ ...p.e, simulation: { ...p.e.simulation!, personnes: [{ ...moi(p.e), ...ou, chemin: [], activite: { genre: 'oisif', etape: 'faire' }, ...plus } as never] } });
  const brulees = (e: EtatJeu, h: number, depart: number): number => 10 - resteDeLanterne(passer(e, h, depart), { id: ID(0), type: 'lanterne' });
  const DORT = { activite: { genre: 'dormir', etape: 'faire' } };
  it('dans une maison, toute seule : seulement quand quelqu’un est éveillé dans la pièce et qu’il y fait noir', () => {
    const p = pays([{}]);
    const loin = { x: p.maison.x + 200, y: p.maison.y + 200 };
    expect([brulees(seul(p, p.centre), 3, 21), brulees(seul(p, p.centre, DORT), 3, 21), brulees(seul(p, loin), 3, 21), brulees(seul(p, p.centre), 3, 12)].map(Math.round)).toEqual([3, 0, 0, 0]);
    // Ce que l'on voit suit ce qui brûle.
    const eteinte = (e: EtatJeu, h: number): boolean => lanternesEteintes(passer(e, 1 / 60, h)).has(ID(0));
    expect([eteinte(seul(p, p.centre), 22), eteinte(seul(p, p.centre, DORT), 22), eteinte(seul(p, loin), 22), eteinte(seul(p, loin), 12)]).toEqual([false, true, true, false]);
    // Un autre étage n'est pas la même pièce ; au sous-sol, il fait noir à midi aussi.
    expect(Math.round(brulees(seul(p, p.centre, { auNiveau: -1 }), 3, 21))).toBe(0);
    const cave = pays([{ auNiveau: -1 }]);
    expect([brulees(seul(cave, cave.centre, { auNiveau: -1 }), 3, 11), brulees(seul(cave, cave.centre), 3, 11)].map(Math.round)).toEqual([3, 0]);
  });
  it('« Toute la nuit », « Éteinte », puis de nouveau « Automatique » : elle garde ce qui lui reste, et le choix s’enregistre', () => {
    const p = pays([{}]);
    const regle = (e: EtatJeu, quand: 'auto' | 'nuit' | 'eteinte'): EtatJeu => { const r = reglerLanterne(e, ID(0), quand); if (!r.ok) throw new Error(r.raison); return r.etat; };
    const dort = seul(p, p.centre, DORT);
    expect(lireLanterne(dort, ID(0))).toEqual({ quand: 'auto', reste: 10, duree: 10 });
    expect([brulees(regle(dort, 'nuit'), 3, 21), brulees(regle(dort, 'nuit'), 3, 12), brulees(regle(seul(p, p.centre), 'eteinte'), 3, 21)].map(Math.round)).toEqual([3, 0, 0]);
    const entamee = regle(passer(seul(p, p.centre), 4, 20), 'eteinte');
    expect(lanternesEteintes(entamee).has(ID(0))).toBe(true);
    const lu = lire(serialiser(entamee));
    expect([lireLanterne(lu, ID(0))!.quand, Math.round(lireLanterne(lu, ID(0))!.reste)]).toEqual(['eteinte', 6]);
    const auto = regle(lu, 'auto');
    expect([lireLanterne(auto, ID(0))!.quand, Math.round(lireLanterne(auto, ID(0))!.reste)]).toEqual(['auto', 6]);
    // Neuve et automatique : rien à écrire.
    expect(regle(regle(dort, 'nuit'), 'auto').simulation!.demeures).not.toHaveProperty('lanternes');
    // Éteinte par choix, et vide : ce n'est pas une alerte.
    expect(alertesLumiere(ouvrir(regle(passer(regle(dort, 'nuit'), 24), 'eteinte')))).toEqual([]);
  });
  it('dans une demeure creusée sous la montagne : la même règle, pour toute la salle', () => {
    const { e: e0, case_ } = auPied();
    const creusees = [1, 2, 3, 4].flatMap((k) => [0, 1, 2].map((n) => ({ ...case_(k, n), forme: 'salle' as const, depuis: 0 })));
    const r = activerDemeures(miner(e0, { creusees }));
    if (!r.ok) throw new Error(r.raison);
    const au = (k: number, n: number): { x: number; y: number } => ({ x: case_(k, n).x + 0.5, y: case_(k, n).y + 0.5 });
    const avec = (ou: { x: number; y: number }, plus: object = {}): EtatJeu => ({
      ...r.etat, meubles: [{ id: ID(0), type: 'lanterne', modele: 0, graine: 1, maisonId: null, ...au(3, 1), angle: 0 }],
      simulation: { ...r.etat.simulation!, faits: [{ id: ID(0), genre: 'meuble', type: 'lanterne', ...au(3, 1), qualite: 0.5 }], personnes: [{ ...moi(r.etat), ...ou, chemin: [], activite: { genre: 'oisif', etape: 'faire' }, ...plus } as never] },
    });
    expect([avec(au(1, 0)), avec(au(1, 0), DORT), avec(au(-6, 0))].map((e) => Math.round(brulees(e, 3, 21)))).toEqual([3, 0, 0]);
    expect(lireLanterne(avec(au(1, 0)), ID(0))!.quand).toBe('auto');
  });
  it('dehors, elle brûle toute la nuit sans personne, et ne se règle pas', () => {
    const p = pays([{}]);
    const rue: EtatJeu = { ...seul(p, { x: 5, y: 5 }, DORT), meubles: p.e.meubles.map((m) => (m.id === ID(0) ? { ...m, maisonId: null, x: p.maison.x - 6, y: p.maison.y - 6 } : m)) };
    expect(Math.round(brulees(rue, 3, 21))).toBe(3);
    expect([lireLanterne(rue, ID(0)), reglerLanterne(rue, ID(0), 'eteinte').ok]).toEqual([null, false]);
  });
  it.each([[undefined, 1], [1, 2], [2, 4], [3, 7]] as const)('richesse %s : elle brûle %i nuit(s), puis s’éteint', (richesse, nuits) => {
    const e = touteLaNuit(pays([{ ...(richesse && { richesse }) }]).e);
    const avant = passer(e, nuits * 24 - 24 + 15);
    expect(lanternesEteintes(avant).has(ID(0))).toBe(false);
    expect(lanternesEteintes(passer(e, nuits * 24)).has(ID(0))).toBe(true);
  });
  it('vide, on y remet une bougie dès le soir, et elle repart ; une seule par nuit', () => {
    const e = touteLaNuit(pays([{}], 3).e);
    const un = passer(e, 24);
    expect([bougies(un), lanternesEteintes(un).has(ID(0))]).toEqual([3, true]);
    const deux = passer(un, 10);
    expect([bougies(deux), lanternesEteintes(deux).has(ID(0))]).toEqual([2, false]);
    expect(bougies(passer(e, 24 * 6))).toBe(0);
  });
  it('une bougie mise de côté pour un atelier ne se prend pas', () => {
    const e = touteLaNuit(pays([{}], 1).e);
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

/** Les mêmes, mais en réserve : la seule place où l'on prend une lumière. */
const enReserve = (p: Pays): Pays => {
  const l = p.e.meubles.filter((x) => x.id.startsWith('meuble-399'));
  const ids = new Set(l.map((x) => x.id));
  return { ...p, e: { ...p.e, meubles: p.e.meubles.filter((x) => !ids.has(x.id)), simulation: { ...p.e.simulation!, faits: p.e.simulation!.faits!.filter((f) => !ids.has(f.id)), ranges: l.map((x) => ({ id: x.id, type: x.type, modele: 0, graine: 1, finition: 'brut' as const, qualite: 1, maisonId: p.maison.id, depuis: 0, ...(x.richesse && { richesse: x.richesse }) })) } } };
};
/** Tout le monde en bas est à la solde du joueur, sauf lui. */
const bas = (p: Pays, combien = 1, avecMoi = true): EtatJeu => { const e = descendre(p, combien); return { ...e, simulation: { ...e.simulation!, personnes: e.simulation!.personnes.map((q, i) => ({ ...q, statut: i || !avecMoi ? 'solde' as const : 'joueur' as const })) } }; };
const oui = (r: ReturnType<typeof equiperLumiere>): EtatJeu => { if (!r.ok) throw new Error(r.raison); return r.etat; };
const remonter = (e: EtatJeu): EtatJeu => ({ ...e, simulation: { ...e.simulation!, personnes: e.simulation!.personnes.map(({ auNiveau: _n, ...q }) => q) } });

describe('la place « Lumière », et le sous-sol', () => {
  it('ses gens prennent la meilleure de la réserve et la gardent ; le joueur, lui, doit choisir', () => {
    const e = passer(bas(enReserve(pays([{}, { richesse: 2 }, { type: 'torche' }])), 5), 1 / 60);
    expect(e.simulation!.personnes.slice(0, 5).map((p) => [p.lumiere, !!p.noir])).toEqual([[undefined, true], [ID(1), false], [ID(0), false], [ID(2), false], [undefined, true]]);
    expect(lumierePortee(e, moi(e, 1))).toEqual({ sorte: 'lanterne', portee: 4.1 });
    const haut = passer(remonter(e), 1);
    expect(haut.simulation!.personnes.slice(0, 5).map((p) => [p.lumiere, !!p.noir])).toEqual([[undefined, false], [ID(1), false], [ID(0), false], [ID(2), false], [undefined, false]]);
    expect(lumierePortee(haut, moi(haut, 1))).toBeNull();
    // Remontée, elle ne s'use plus.
    expect(resteDeLanterne(haut, { id: ID(1), type: 'lanterne', richesse: 2 })).toBeCloseTo(resteDeLanterne(e, { id: ID(1), type: 'lanterne', richesse: 2 }));
  });
  it('une lanterne posée ne s’emprunte jamais : elle reste, et elle éclaire', () => {
    const e = passer(bas(pays([{}, { type: 'torche' }, { auNiveau: -1 }]), 2), 2);
    expect(e.simulation!.personnes.slice(0, 2).map((p) => [p.lumiere, !!p.noir])).toEqual([[undefined, false], [undefined, false]]);
    expect(passer(bas(pays([{}]), 2), 1).simulation!.personnes.slice(0, 2).map((p) => !!p.noir)).toEqual([true, true]);
  });
  it('équiper, changer, ôter : elle compte une fois, et ne se pose plus tant qu’on l’a', () => {
    const { e } = enReserve(pays([{}, { richesse: 3 }]));
    const avec = oui(equiperLumiere(e, ID_JOUEUR, ID(0)));
    expect(avec.simulation!.ranges).toEqual(e.simulation!.ranges);
    expect(placeLumiere(avec, ID_JOUEUR)).toMatchObject({ porte: { id: ID(0), part: 1, portee: 2.8, nuits: 1 }, offres: [{ id: ID(1), la: 1, nuits: 7 }] });
    expect(aPlacer(avec).map((r) => r.id)).toEqual([ID(1)]);
    expect(ressortirMeuble(avec, ID(0), { x: 0, y: 0 })).toMatchObject({ ok: false, raison: expect.stringMatching(/« Lumière »/) });
    const autre = avec.simulation!.personnes.find((p) => p.statut !== 'libre' && p.id !== ID_JOUEUR);
    if (autre) expect(equiperLumiere(avec, autre.id, ID(0))).toMatchObject({ ok: false, raison: 'Quelqu’un la porte déjà.' });
    const change = oui(equiperLumiere(avec, ID_JOUEUR, ID(1)));
    expect(aPlacer(change).map((r) => r.id)).toEqual([ID(0)]);
    const sans = oui(oterLumiere(change, ID_JOUEUR));
    expect(aPlacer(sans)).toHaveLength(2);
    expect(oterLumiere(sans, ID_JOUEUR).ok).toBe(false);
  });
  it('prendre une lanterne posée chez soi : un seul geste ; jamais chez une famille, ni en chantier', () => {
    // Une maison couverte : sans toit, on ne range rien.
    const d = { e: batiTout(pays([{}]).e) };
    const pris = oui(prendrePosee(d.e, ID_JOUEUR, ID(0)));
    expect([pris.meubles.some((m) => m.id === ID(0)), pris.simulation!.ranges!.map((r) => r.id), pris.simulation!.personnes.find((p) => p.id === ID_JOUEUR)!.lumiere]).toEqual([false, [ID(0)], ID(0)]);
    const famille = { ...d.e, maisons: d.e.maisons.map((m, i) => (i ? m : { ...m, proprietaire: 'famille-9' })) };
    const chantier = { ...d.e, simulation: { ...d.e.simulation!, faits: d.e.simulation!.faits!.filter((f) => f.id !== ID(0)) } };
    for (const e of [famille, chantier]) { expect(placeLumiere(e, ID_JOUEUR)!.posees).toEqual([]); expect(prendrePosee(e, ID_JOUEUR, ID(0)).ok).toBe(false); }
  });
  it('dehors, la nuit, celle que le joueur a mise s’allume ; ni le jour, ni sous un toit, ni couché', () => {
    const d = enReserve(pays([{}]));
    const loin = { x: d.maison.x + 200, y: d.maison.y + 200 };
    const dehors = (plus: object = {}): EtatJeu => ({ ...d.e, simulation: { ...d.e.simulation!, personnes: [{ ...moi(d.e), ...loin, chemin: [], activite: { genre: 'rien', etape: 'faire' }, lumiere: ID(0), ...plus } as never] } });
    const a = (e: EtatJeu, h: number): boolean => !!lumierePortee(passer(e, 1 / 60, h), moi(passer(e, 1 / 60, h)));
    expect([a(dehors(), 22), a(dehors(), 3), a(dehors(), 12)]).toEqual([true, true, false]);
    expect(a(dehors({ activite: { genre: 'dormir', etape: 'faire' } }), 22)).toBe(false);
    const couvert = { ...d.e, ...batiTout(dehors({ ...d.centre })) };
    expect(a(couvert, 22)).toBe(false);
    // Dix heures de nuit : elle est vide au matin. Sans bougie, la nuit n'est ni plus noire ni plus lente qu'aujourd'hui.
    const matin = passer(dehors(), 24);
    expect([resteDeLanterne(matin, { id: ID(0), type: 'lanterne' }), moi(matin).noir]).toEqual([0, undefined]);
    const suivante = passer(matin, 1, 22);
    expect([lumierePortee(suivante, moi(suivante)), pasDansLeNoir(moi(suivante))]).toEqual([null, 1]);
    expect(alertesLumiere(ouvrir(suivante)).map((x) => x.id)).toEqual(['lanterne_vide']);
  });
  it('sans lumière : lentement, mais jamais arrêté ; et le jeu dit quoi faire', () => {
    const e = passer(bas(pays([])), 1);
    for (const f of [pasDansLeNoir, ouvrageDansLeNoir]) { expect(f(moi(e))).toBeLessThan(1); expect(f(moi(e))).toBeGreaterThan(0); }
    expect(alertesLumiere(ouvrir(e)).map((a) => [a.id, a.cause])).toEqual([['noir', 'rien']]);
    expect(moi(passer(remonter(e), 1)).noir).toBeUndefined();
  });
  it('équipée, elle s’use en bas ; vide, ses gens en changent, le joueur garde la sienne et le sait', () => {
    const d = enReserve(pays([{}, { type: 'torche' }]));
    const e = passer(bas(d, 1, false), 9);
    expect(resteDeLanterne(e, { id: ID(0), type: 'lanterne' })).toBeCloseTo(1);
    const apres = passer(e, 2, 21);
    expect(moi(apres).lumiere).toBe(ID(1));
    expect(moi(passer(apres, dureeDe({ type: 'torche' }), 23)).noir).toBe(true);
    const lui = { ...bas(d), simulation: { ...bas(d).simulation!, personnes: bas(d).simulation!.personnes.map((p, i) => (i ? p : { ...p, lumiere: ID(0) })) } };
    const fini = passer(lui, 11);
    expect([moi(fini).lumiere, moi(fini).noir]).toEqual([ID(0), true]);
    expect(alertesLumiere(ouvrir(fini)).map((a) => a.cause)).toEqual(['vide']);
  });
  it('avec de la paille, la torche repart ; avec des bougies, la lanterne aussi', () => {
    expect(moi(passer(bas(enReserve(pays([{ type: 'torche' }], 0, 3)), 1, false), 12)).lumiere).toBe(ID(0));
    // La sienne : une de celles qu'il a sur lui, jamais de loin dans la réserve.
    const d = bas(enReserve(pays([{}], 2)), 1, false);
    const avec = (n?: number): EtatJeu => ({ ...d, simulation: { ...d.simulation!, personnes: d.simulation!.personnes.map((p, i) => (i ? p : { ...p, lumiere: ID(0), ...(n && { bougies: n }) })) } });
    const e = passer(avec(2), 12);
    expect([moi(e).lumiere, moi(e).noir, moi(e).bougies, bougies(e)]).toEqual([ID(0), undefined, 1, 2]);
    const sans = passer(avec(), 12);
    expect([moi(sans).noir, bougies(sans)]).toEqual([true, 2]);
  });
  it('qui part ou meurt la laisse en réserve, et un autre peut la prendre', () => {
    const e = passer(bas(enReserve(pays([{}])), 2, false), 1);
    expect(moi(e).lumiere).toBe(ID(0));
    const seul = passer({ ...e, simulation: { ...e.simulation!, personnes: e.simulation!.personnes.slice(1) } }, 1 / 60);
    expect([aPlacer({ ...e, simulation: { ...e.simulation!, personnes: [] } }).map((r) => r.id), moi(seul).lumiere]).toEqual([[ID(0)], ID(0)]);
  });
  it('le prêteur l’emporte : la place se vide', () => {
    const e = passer(bas(enReserve(pays([{}])), 1, false), 1);
    expect(moi(passer({ ...e, simulation: { ...e.simulation!, ranges: [] } }, 1 / 60)).lumiere).toBeUndefined();
  });
  it('une lanterne posée s’éteint faute de bougies : une alerte, et elle se tait dès qu’il y en a', () => {
    const e = passer(touteLaNuit(pays([{}]).e), 24);
    expect(alertesLumiere(ouvrir(e)).map((a) => a.id)).toEqual(['lanterne_vide']);
    const plein = { ...e, simulation: { ...e.simulation!, stocks: [...e.simulation!.stocks, { id: 'stock-999998', genre: 'sol' as const, x: 0, y: 0, contenu: { bougies: 2 } }] } };
    expect(alertesLumiere(ouvrir(plein))).toEqual([]);
  });
});

describe('ce que le vérificateur a trouvé', () => {
  const sansFait = (e: EtatJeu): EtatJeu => ({ ...e, simulation: { ...e.simulation!, faits: e.simulation!.faits!.filter((f) => f.id !== ID(0)) } });
  it('en chantier, elle ne brûle aucune bougie et n’éclaire pas', () => {
    const e = passer(sansFait(touteLaNuit(pays([{}], 5).e)), 96);
    expect([bougies(e), e.simulation!.demeures!.lanternes!.map((l) => l.reste)]).toEqual([5, [10]]);
    expect(moi(passer(descendre({ ...pays([{}]), e: sansFait(pays([{ auNiveau: -1 }]).e) }), 1)).noir).toBe(true);
  });
  it.each(['joueur', 'solde'] as const)('une bougie dans la zone personnelle du joueur : il va la prendre, lui seul (%s)', (statut) => {
    const e = descendre(enReserve(pays([{}], 3)));
    const q = { ...moi(e), statut, lumiere: ID(0), ...(statut === 'solde' && { id: 'personne-850', contrat: { debut: 0 } }) } as never;
    const tas = e.simulation!.stocks.at(-1)!;
    const terres = { ...(e.simulation!.terres ?? {}), liste: [{ id: 'zone-900', sorte: 'personnelle', nom: 'À moi', cases: [[Math.floor(tas.y), Math.floor(tas.x) - 1, Math.floor(tas.x) + 2]] }] } as never;
    const la: EtatJeu = { ...e, simulation: { ...e.simulation!, terres, personnes: [q], demeures: { ...e.simulation!.demeures!, lanternes: [{ id: ID(0), reste: 0 }] } } };
    expect(peutSeServir(ouvrir(la), q, tas, 'bougies')).toBe(statut === 'joueur');
    expect(pleinAFaire(ouvrir(la), moi(la))?.de).toBe(statut === 'joueur' ? tas.id : undefined);
    expect(placeLumiere(la, moi(la).id)!.bougies.n).toBe(statut === 'joueur' ? 3 : 0);
  });
  it('rangée en réserve, une lanterne vide reste vide', () => {
    const vide = passer(touteLaNuit(pays([{}]).e), 24);
    const rangee = { id: ID(0), type: 'lanterne', modele: 0, graine: 1, finition: 'brut', qualite: 0.5, maisonId: 'x', depuis: 0 } as never;
    const range = passer({ ...vide, meubles: vide.meubles.filter((m) => m.id !== ID(0)), simulation: { ...vide.simulation!, ranges: [rangee] } }, 24);
    expect(range.simulation!.demeures!.lanternes).toEqual([{ id: ID(0), reste: 0, quand: 'nuit' }]);
    const partie = passer({ ...range, simulation: { ...range.simulation!, ranges: [], faits: [] } }, 2);
    expect(partie.simulation!.demeures!.lanternes).toBeUndefined();
  });
  it.each([0, 1, 2, 3])('portée jusqu’au bout (richesse %i) : vide pour tout le monde, au même instant', (richesse) => {
    const e = passer(bas(enReserve(pays([{ ...(richesse && { richesse }) }])), 1, false), dureeDe({ type: 'lanterne', richesse }) + 1 / 60);
    expect([e.simulation!.demeures!.lanternes, lumierePortee(e, moi(e)), moi(e).noir]).toEqual([[{ id: ID(0), reste: 0 }], null, true]);
  });
  it('contre un mur mitoyen, c’est la lanterne de SA maison qui éclaire', () => {
    const d = pays([{ auNiveau: -1 }]);
    const e = descendre(d);
    const mienne = e.maisons[0] as PlanMurs;
    const xs = mienne.coins.map((c) => c.x);
    const voisine: PlanMurs = { ...mienne, id: 'maison-777777', ...versMonde(mienne, { x: Math.max(...xs) - Math.min(...xs), y: 0 }) };
    const ys = mienne.coins.map((c) => c.y);
    const ou = versMonde(mienne, { x: Math.max(...xs) - 0.15, y: (Math.min(...ys) + Math.max(...ys)) / 2 });
    const la: EtatJeu = { ...e, maisons: [voisine, ...e.maisons], simulation: { ...e.simulation!, personnes: [{ ...moi(e), ...ou }] } };
    expect(moi(passer(la, 1 / 60)).noir).toBeUndefined();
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
    const e = passer(bas(enReserve(pays([{}, {}])), 2, false), 3, 20);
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
