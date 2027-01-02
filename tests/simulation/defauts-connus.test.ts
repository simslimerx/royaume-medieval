import { describe, expect, it, vi } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { paysDAteliers, unAtelier } from '../../src/jeu/banc/ateliers';
import { domaine as village, familles, jusqua, quandIlsAttendent } from '../../src/jeu/banc/domaine';
import { avecSim, batiTout, donner, engager } from '../../src/jeu/banc/ferme';
import { regler } from '../../src/jeu/banc/village';
import { lireAtelier } from '../../src/jeu/interface/atelier';
import { deserialiser, poserMeuble, serialiser } from '../../src/modele';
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
  const trois = (e: EtatJeu): EtatJeu => jours(ok(S.commanderOuvrage(e, { objetId: a.id, recette: 'vetements', combien: 3 })).etat, 8);
  it('des coupons gardés au coffre, et six à terre : les trois se font, sans toucher aux dix gardés', () => {
    const pose = [-2, 2].flatMap((dx) => [-2, 0, 2].map((dy) => poserMeuble(a.e, { type: 'coffre', point: { x: a.p.x + dx, y: a.p.y + dy }, angle: 0 }))).find((r) => r.ok);
    let e = vivant(batiTout(ok(pose!).etat));
    const coffre = e.meubles.find((f) => f.type === 'coffre')!;
    e = S.avancer(e, 1 / 60);
    e = avecSim(e, { stocks: e.simulation!.stocks.map((s) => (s.id === `k:${coffre.id}` ? { ...s, contenu: { tissu: 10 } } : s)) });
    expect(S.inventaire(e).tissu).toBe(10);
    const l = S.lireEntrepots(e).find((x) => S.reglerEntrepot(e, x.cle, 'tissu', 10).ok)!;
    e = ok(S.reglerEntrepot(donner(e, 'tissu', 6, tas), l.cle, 'tissu', 10)).etat;
    const fin = trois(e);
    expect([faits(fin), vue(fin, a.id).file]).toEqual([3, []]);
    expect(S.inventaire(fin).tissu).toBeGreaterThan(9.5);
  });
  it('des coupons sur ta terre à toi, et six au commun : les trois se font, et les tiens s’usent', () => {
    const loin = { x: a.p.x - 14, y: a.p.y + 6 };
    const e0 = donner(donner(vivant(a.e), 'tissu', 10, loin), 'tissu', 6, tas);
    const e = ok(S.peindreTerre(e0, { sorte: 'personnelle', a: S.ID_JOUEUR, cases: Array.from({ length: 25 }, (_, i) => ({ x: Math.floor(loin.x) - 2 + (i % 5), y: Math.floor(loin.y) - 2 + Math.floor(i / 5) })) })).etat;
    const fin = trois(e);
    expect(faits(fin)).toBe(3);
    expect(S.inventaire(fin).tissu).toBeLessThan(9);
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

it('7. en jouant : tant qu’on porte la matière, elle nomme un potier, jamais « Toi » ; ensuite, celui qui travaille', () => {
  const a = unAtelier('four_potier');
  let e = engager(vivant(a.e), 'potier', { x: a.p.x + 2, y: a.p.y + 3 }, 'lautre');
  e = avecSim(e, { personnes: e.simulation!.personnes.map((p) => (p.id === 'lautre' ? { ...p, nom: 'Lautre', metiers: { potier: 0.3 } } : p.vocation === 'potier' ? { ...p, nom: 'Habile', metiers: { potier: 1.2 } } : p)) });
  e = ok(S.commanderOuvrage(e, { objetId: a.id, recette: 'poterie' })).etat;
  let [portent, travaillent] = [0, 0];
  for (let k = 0; k < 36 * 12; k++) {
    e = S.avancer(e, 1 / 12);
    const f = vue(e, a.id).fournee;
    if (!f) continue;
    const { dit } = lireAtelier(e, a.id)!;
    const la = e.simulation!.personnes.filter((p) => p.activite.cle === `d:four/${f.id}`);
    const main = la.filter((p) => p.activite.genre === 'travailler');
    if (main.length) { travaillent++; expect(main.some((p) => dit.startsWith(p.id === S.ID_JOUEUR ? 'Toi' : p.nom)), dit).toBe(true); }
    else { if (la.length) portent++; expect(dit).toMatch(/^(Habile|Lautre), /); }
  }
  expect([portent > 5, travaillent > 5]).toEqual([true, true]);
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
  /** Le départ est noté d'avance, avec sa raison. */
  const cause = (c: 'impots' | 'faim' | 'toit' | 'malheur' | 'dette') => (e: EtatJeu): EtatJeu => regler(e, { part: { pas: e.simulation!.pas + 1, cause: c } });
  const partir = (chasser: (e: EtatJeu) => EtatJeu, e: EtatJeu): EtatJeu => S.avancer(jusqua(chasser(avecSim(e, { pieces: 50_000 })), (x) => !familles(x).some((f) => f.terre), 24 * 60), 1);
  it.each([
    ['renvoyée', louee, (e: EtatJeu): EtatJeu => ok(S.renvoyerFamille(e, famille(e).id)).etat],
    ['loyer impossible', louee, (e: EtatJeu): EtatJeu => ok(S.changerLoyer(e, famille(e).id, S.lireFamilles(e)!.familles[0]!.bail!.max)).etat],
    ...(['impots', 'faim', 'toit', 'malheur', 'dette'] as const).flatMap((c) => [[`${c}, sur une terre louée`, louee, cause(c)], [`${c}, sur une terre vendue`, vendue, cause(c)]] as const),
  ] as const)('%s', (_nom, { e, recu }, chasser) => {
    const parti = partir(chasser, e);
    const l = S.lireFamilles(parti)!.laissees[0]!;
    let fin = ok(S.racheterMaison(parti, l.id)).etat;
    // Le prix affiché est le prix pris.
    expect(parti.simulation!.pieces - fin.simulation!.pieces).toBe(l.prix);
    for (const z of S.lesZones(fin) ?? []) { const r = S.effacerTerre(fin, z.id); if (r.ok) fin = r.etat; }
    // Ce qu'il a en main, et ce que vaut ce coin à la revente, contre ce qu'il avait avant eux.
    expect(recu + fin.simulation!.pieces - 50_000 + conseil(fin)).toBeLessThanOrEqual(nue);
  });
  it('une maison laissée avant cette règle garde le prix qu’elle affichait, même enregistrée et relue', () => {
    const parti = partir(cause('malheur'), louee.e);
    const f = parti.simulation!.familles!;
    const avant = avecSim(parti, { familles: { ...f, laissees: f.laissees!.map(({ chassee: _chassee, ...l }) => l) } });
    const [plein, demi] = [S.lireFamilles(parti)!.laissees[0]!, S.lireFamilles(avant)!.laissees[0]!];
    expect(Math.abs(plein.prix - 2 * demi.prix)).toBeLessThanOrEqual(2);
    const lu = deserialiser(serialiser(avant));
    expect(lu.ok && S.lireFamilles(lu.etat)!.laissees[0]!.prix).toBe(demi.prix);
    const lu2 = deserialiser(serialiser(parti));
    expect(lu2.ok && S.lireFamilles(lu2.etat)!.laissees[0]!.prix).toBe(plein.prix);
  });
});
