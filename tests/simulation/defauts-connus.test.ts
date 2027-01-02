import { describe, expect, it, vi } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { paysDAteliers, unAtelier } from '../../src/jeu/banc/ateliers';
import { domaine as village, familles, jusqua, quandIlsAttendent } from '../../src/jeu/banc/domaine';
import { domaine, engagerA, sansSouci, vider } from '../../src/jeu/banc/entrepots';
import { avecSim, donner, engager } from '../../src/jeu/banc/ferme';
import { regler } from '../../src/jeu/banc/village';
import { lireAtelier } from '../../src/jeu/interface/atelier';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { RELIRE_LA_FILE } from '../../src/simulation/fours';
import { brancher, ok } from './joueur';
import { verifierComptes } from './verifier';

/** LES PETITS DÉFAUTS CONNUS (`docs/DEFAUTS-CONNUS.md`) : chacun a son essai, pour ne pas revenir. */
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });
brancher();
const vue = (e: EtatJeu, id: string): S.VueFour => S.lireFours(e)!.fours.find((f) => f.objetId === id)!;
const vivant = (e: EtatJeu): EtatJeu => ({ ...e, horloge: { ...e.horloge, vitesse: 1 } });

describe('2. le tissu d’un ouvrage commandé ne s’use pas en l’attendant', () => {
  const a = unAtelier('table_couture', { garni: false });
  const tas = { x: a.p.x + 8, y: a.p.y + 3 };
  const jours = (e: EtatJeu, n: number): EtatJeu => { for (let j = 0; j < n; j++) e = S.avancer(e, 24); return e; };
  const faits = (e: EtatJeu): number => e.simulation!.bilan.fabrique.vetements ?? 0;
  it.each([[4, 2], [6, 3], [10, 5]])('%i coupons à terre, %i vêtements commandés : tous se font', (coupons, n) => {
    const e = ok(S.commanderOuvrage(donner(vivant(a.e), 'tissu', coupons, tas), { objetId: a.id, recette: 'vetements', combien: n })).etat;
    const fin = jours(e, 2 * n + 2);
    expect([faits(fin), S.inventaire(fin).tissu ?? 0, vue(fin, a.id).file]).toEqual([n, 0, []]);
    verifierComptes(fin);
  });
  it('ce qui est en trop s’use comme avant ; sans commande, tout s’use', () => {
    const e = avecSim(donner(vivant(a.e), 'tissu', 10, tas), { personnes: a.e.simulation!.personnes.filter((p) => p.statut === 'joueur') });
    expect(S.inventaire(jours(e, 1)).tissu).toBeCloseTo(10 * (1 - 1 / 24), 6);
    // L'habit de paysan attend sa laine : deux coupons promis, huit de trop.
    const promis = ok(S.commanderOuvrage(e, { objetId: a.id, recette: 'habits_paysan' })).etat;
    expect(S.inventaire(jours(promis, 1)).tissu).toBeCloseTo(10 - 8 / 24, 6);
  });
});

describe('6. un atelier relit sa file sans attendre l’heure', () => {
  const a = unAtelier('four_potier', { garni: false });
  const commande = ok(S.commanderOuvrage(vivant(a.e), { objetId: a.id, recette: 'poterie' })).etat;
  const livrer = (e: EtatJeu): EtatJeu => donner(donner(e, 'argile', 20, { x: a.p.x + 3, y: a.p.y + 3 }), 'charbon_bois', 20, { x: a.p.x + 3, y: a.p.y + 4 });
  it.each([0, 1, 15, 30, 59])('la matière arrive %i minutes après l’heure : il commence dans les cinq minutes', (min) => {
    let e = livrer(S.avancer(commande, 2 + min / 60));
    let k = 0;
    for (; k < 60 && !vue(e, a.id).fournee; k++) e = S.avancer(e, 1 / 60);
    expect(k).toBeLessThanOrEqual(RELIRE_LA_FILE);
  });
  it('un grand pas vaut tous ses petits', () => {
    const e = livrer(S.avancer(commande, 2 + 7 / 60));
    let pas = e;
    for (let k = 0; k < 180; k++) pas = S.avancer(pas, 1 / 60);
    expect(S.avancer(e, 3).simulation).toEqual(pas.simulation);
  });
  it('un ouvrage plus ancien attend la même matière : le partage se fait à l’heure, et il est servi d’abord', () => {
    const p = paysDAteliers({ metiers: ['tisserand'], matieres: { bois: 60 } });
    const id = p.ou['metier_tisser']!.id;
    let e = ok(S.commanderOuvrage(vivant(p.e), { objetId: id, recette: 'tapis_laine' })).etat;
    e = S.avancer(e, 24 * 4 + 5 / 60);
    e = ok(S.commanderOuvrage(e, { objetId: id, recette: 'tissu_laine' })).etat;
    e = S.avancer(donner(e, 'laine', 4, { x: p.o.x + 5, y: p.o.y + 9.6 }), 20 / 60);
    expect(vue(e, id).fournee).toBeUndefined();
  });
});

describe('7. la fenêtre de l’atelier nomme celui qui s’y est mis', () => {
  it('deux potiers : dès que l’un s’en occupe, c’est lui qu’elle nomme', () => {
    const a = unAtelier('four_potier');
    let e = engager(vivant(a.e), 'potier', { x: a.p.x + 2, y: a.p.y + 3 }, 'lautre');
    e = avecSim(e, { personnes: e.simulation!.personnes.map((p) => (p.id === 'lautre' ? { ...p, nom: 'Lautre', metiers: { potier: 0.3 } } : p.vocation === 'potier' ? { ...p, nom: 'Habile', metiers: { potier: 1.2 } } : p)) });
    expect(lireAtelier(e, a.id)!.dit).toMatch(/^Habile, /);
    e = ok(S.commanderOuvrage(e, { objetId: a.id, recette: 'poterie', pour: 'lautre' })).etat;
    expect(lireAtelier(e, a.id)!.dit).toMatch(/^Lautre, /);
    const { pour: _pour, ...f } = e.simulation!.fours!.fournees[0]!;
    const nul = avecSim(e, { fours: { ...e.simulation!.fours!, fournees: [f] } });
    expect(lireAtelier(nul, a.id)!.dit).toMatch(/^Habile, /);
    const porte = avecSim(nul, { personnes: nul.simulation!.personnes.map((p) => (p.id === 'lautre' ? { ...p, activite: { genre: 'porter', etape: 'aller', cle: `d:four/${f.id}`, vers: f.id, ressource: 'argile' } as never } : p)) });
    expect(lireAtelier(porte, a.id)!.dit).toMatch(/^Lautre, /);
  });
});

describe('12. un artisan resté dans un atelier sans issue', () => {
  it('l’atelier est dit fermé tout de suite, avec son remède', () => {
    const p = paysDAteliers({ metiers: ['tisserand'] });
    const la = p.ou['metier_tisser']!;
    const dedans = avecSim(p.e, { personnes: p.e.simulation!.personnes.map((q) => (q.vocation === 'tisserand' ? { ...q, x: la.x, y: la.y + 1.2, chemin: [] } : q)) });
    expect(vue(dedans, la.id).mal).toBeUndefined();
    const mure = { ...dedans, maisons: dedans.maisons.map((h) => (h.id === p.maison ? { ...h, ouvertures: h.ouvertures.filter((o) => o.type !== 'porte') } : h)) };
    expect(vue(mure, la.id).mal).toBe('Le métier à tisser est enfermé : perce une porte.');
  });
});

describe('13. faire partir une famille, puis racheter et revendre sa maison : pas une pièce de gagnée', () => {
  const d = village();
  const venue = quandIlsAttendent(d.e);
  const attente = avecSim(venue, { stocks: venue.simulation!.stocks.filter((s) => s.genre !== 'sol') });
  const carre = (x: number, y: number, l: number, h: number): { x: number; y: number }[] => Array.from({ length: l * h }, (_, i) => ({ x: x + (i % l), y: y + Math.floor(i / l) }));
  const pre = carre(d.pre.x, d.pre.y, 12, 10);
  const famille = (e: EtatJeu): S.Famille => familles(e)[0]!;
  const conseil = (e: EtatJeu): number => { const z = ok(S.peindreTerre(e, { sorte: 'vendre', cases: pre })).etat; return S.conseilPrix(z, 'vendre', S.lesZones(z)!.find((q) => q.sorte === 'vendre')!.masque).conseille; };
  const nue = conseil(attente);
  const installer = (sorte: 'louer' | 'vendre'): { e: EtatJeu; recu: number } => {
    const riche = avecSim(attente, { familles: { ...attente.simulation!.familles!, familles: familles(attente).map((f) => ({ ...f, bourse: 3000 })) } });
    const avant = ok(S.peindreTerre(riche, { sorte, cases: pre, ...(sorte === 'louer' && { prix: 60 }) })).etat;
    const e = jusqua(ok(S.accepterFamille(avant, famille(avant).id)).etat, (x) => !!famille(x).compte, 24 * 40);
    return { e, recu: e.simulation!.pieces - avant.simulation!.pieces };
  };
  const [louee, vendue] = [installer('louer'), installer('vendre')];
  const parImpots = (e: EtatJeu): EtatJeu => regler(e, { part: { pas: e.simulation!.pas + 1, cause: 'impots' } });
  it.each([
    ['renvoyée', louee, (e: EtatJeu): EtatJeu => ok(S.renvoyerFamille(e, famille(e).id)).etat],
    ['loyer impossible', louee, (e: EtatJeu): EtatJeu => ok(S.changerLoyer(e, famille(e).id, S.lireFamilles(e)!.familles[0]!.bail!.max)).etat],
    ['impôts, sur une terre louée', louee, parImpots],
    ['impôts, sur une terre vendue', vendue, parImpots],
  ] as const)('%s', (_nom, { e, recu }, chasser) => {
    const debut = avecSim(e, { pieces: 50_000 });
    const parti = S.avancer(jusqua(chasser(debut), (x) => !familles(x).some((f) => f.terre), 24 * 60), 1);
    const l = S.lireFamilles(parti)!.laissees[0];
    let fin = l ? ok(S.racheterMaison(parti, l.id)).etat : parti;
    for (const z of S.lesZones(fin) ?? []) { const r = S.effacerTerre(fin, z.id); if (r.ok) fin = r.etat; }
    // Ce qu'il a en main, et ce que vaut ce coin à la revente, contre ce qu'il avait avant eux.
    expect(recu + fin.simulation!.pieces - 50_000 + conseil(fin)).toBeLessThanOrEqual(nue);
  });
});

describe('15. un avis du babillard : « Ramasser » dans sa zone', () => {
  const D = domaine();
  const LUI = 'ouvrier-0';
  const p = (x: number, y: number): { x: number; y: number } => ({ x: D.o.x + x, y: D.o.y + y });
  function avecAvis(zonee: boolean): { e: EtatJeu; c: { x: number; y: number } } {
    let e = sansSouci(vider({ ...D.e, horloge: { ...D.e.horloge, jour: 60, heure: 7, vitesse: 1 } }));
    e = engagerA(donner(e, 'outils', 8, p(10, 13)), 'paysan', p(18, 16), 0);
    e = avecSim(e, { collecte: undefined, stocks: e.simulation!.stocks.map((s) => ({ ...s, contenu: Object.fromEntries(Object.entries(s.contenu).filter(([r]) => r !== 'bois')) })) });
    const o = p(18, 20);
    const la = [0, 2, 4, 6, 8].flatMap((k) => [M.poserExterieur(e, { type: 'babillard', point: { x: o.x + k, y: o.y } })]).find((r) => r.ok)!;
    e = ok(la).etat as EtatJeu;
    const b = e.exterieurs.at(-1)!;
    e = avecSim(e, { faits: [...(e.simulation!.faits ?? []), { id: b.id, genre: 'exterieur', type: b.type, x: b.x, y: b.y, qualite: 1 }] } as never);
    const arbres = M.blocsVisibles(e, { x0: b.x - 60, y0: b.y - 60, x1: b.x + 60, y1: b.y + 60 }).flatMap(({ bx, by }) => M.sauvagesDuBloc(e, bx, by)).filter((s) => s.sorte === 'arbre' && M.estDecouvert(e, s.x, s.y) && M.constructible(M.carteDe(e)!, Math.floor(s.x), Math.floor(s.y)));
    const c = arbres.sort((x, y) => Math.hypot(x.x - b.x, x.y - b.y) - Math.hypot(y.x - b.x, y.y - b.y))[3]!;
    e = avecSim(e, { avis: [{ id: 'avis-900', babillardId: b.id, etat: 'affiche', travail: { travaux: ['glaner'], ...(zonee && { zone: { x: c.x, y: c.y, rayon: 12 } }) }, permanent: true, priorite: 2, bras: 1, pris: [] }] as never });
    return { e, c };
  }
  it('quelqu’un le prend, et ramasse là, seulement là', () => {
    const { e, c } = avecAvis(true);
    const la = new Map<string, { x: number; y: number }>();
    let x = e;
    let pris = false;
    for (let i = 0; i < 48; i++) {
      x = S.avancer(x, 1 / 4);
      const q = x.simulation!.personnes.find((y) => y.id === LUI)!;
      pris ||= x.simulation!.avis![0]!.pris.includes(LUI);
      const t = x.simulation!.taches.find((y) => q.activite.cle === `t:${y.id}`);
      if (t?.genre === 'glaner') la.set(t.id, t);
    }
    expect(pris).toBe(true);
    expect(la.size).toBeGreaterThan(0);
    for (const t of la.values()) expect(Math.hypot(t.x - c.x, t.y - c.y)).toBeLessThanOrEqual(13);
    verifierComptes(x);
  });
});
