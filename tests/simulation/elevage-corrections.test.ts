import { describe, expect, it, vi } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { brancher, ok, pret, refus } from './joueur';
import { type Ferme, type P, alerte, auJour, avecSim, donner, enclos, engager, ferme, nourrir, regler, remplir, sansFourrage, troupe, vue } from './ferme';
import { verifierComptes } from './verifier';

/** Défauts trouvés par la vérification du premier lot de l'élevage, revus avec les troupeaux. */
brancher();
S.lecturesSeveres(true);
vi.setConfig({ testTimeout: 300_000 });
/** La tempête a couché trois mètres de la clôture du bas. */
const ouvrirCloture = (f: Ferme, e: EtatJeu): EtatJeu => avecSim(e, { usure: { ...e.simulation!.usure!, degats: [{ id: 'degat-9', genre: 'cloture', type: 'cloture_piquets', a: { x: f.o.x + 2, y: f.o.y + f.h }, b: { x: f.o.x + 5, y: f.o.y + f.h }, depuis: 0 }] } });
const contenu = (e: EtatJeu, objetId: string, r: 'ble' | 'fourrage' | 'paille'): number => e.simulation!.stocks.find((s) => s.objetId === objetId)?.contenu[r] ?? 0;
const avecMangeoire = (f: Ferme, p: P): { e: EtatJeu; id: string } => { const e = pret(ok(M.poserExterieur(f.e, { type: 'mangeoire', point: p, angle: 0 })).etat); return { e, id: e.exterieurs.at(-1)!.id }; };
const sansPortail = (e: EtatJeu): EtatJeu => ({ ...e, traces: e.traces.map(({ portails: _p, ...t }) => t) });
const traceAutour = (e: EtatJeu, o: P, l: number, h: number, ferme = true): EtatJeu => {
  const cases: M.Case[] = [];
  for (let y = o.y - 2; y <= o.y + h + 2; y++) for (let x = o.x - 2; x <= o.x + l + 2; x++) if (!M.estAMoi(e, x, y)) cases.push({ x, y });
  if (cases.length) e = ok(M.agrandirTerrain(e, cases)).etat;
  const points = [{ x: o.x + l / 2, y: o.y }, { x: o.x + l, y: o.y }, { x: o.x + l, y: o.y + h }, { x: o.x, y: o.y + h }, o, { x: o.x + l / 2 - (ferme ? 0 : 3), y: o.y }];
  return pret(ok(M.creerTraceObjet(e, { type: 'cloture_piquets', points })).etat);
};

describe('la clôture ouverte par la tempête', () => {
  it('la mangeoire, à 7 m du milieu, se remplit toujours : sur ordre, puis d’elle-même', () => {
    const f = ferme({ l: 16, h: 9, etable: 0, meule: false });
    const m = avecMangeoire(f, { x: f.milieu.x + 7, y: f.milieu.y });
    let e = donner(regler(m.e, { troupes: [troupe('poule', 20)] }), 'ble', 20, { x: f.milieu.x, y: f.o.y + f.h + 20 });
    e = ouvrirCloture(f, auJour(e, 2, 8));
    expect(vue(e)).toMatchObject({ ferme: false, mangeoires: [m.id] });
    ok(S.ordonner(e, S.ID_JOUEUR, { genre: 'reprendre', cle: `d:elevage/mangeoire/${m.id}` }));
    // « Chaque jour » : sans un ordre.
    e = ok(S.reglerEnclos(e, enclos(e).id, { tousLesJours: true })).etat;
    for (let h = 0; h < 30 && contenu(e, m.id, 'ble') < 1; h++) e = S.avancer(e, 1);
    expect(contenu(e, m.id, 'ble')).toBeGreaterThanOrEqual(1);
    const mange = e.simulation!.bilan.mange.ble ?? 0;
    e = S.avancer(e, 24);
    expect(e.simulation!.bilan.mange.ble! - mange).toBeGreaterThan(0.4);
    expect(alerte(e, 'enclos_ouvert')!.phrase).toMatch(/peut toujours les nourrir/);
    verifierComptes(e);
  });
  it('les poules mangent toujours au tas de grain qui les servait', () => {
    const f = ferme({ l: 40, h: 20, etable: 0, meule: false });
    const e = ouvrirCloture(f, donner(regler(auJour(f.e, 38), { troupes: [troupe('poule', 10)], pature: 0 }), 'ble', 10, { x: f.o.x + f.l + 3, y: f.milieu.y }));
    const apres = S.avancer(e, 48);
    expect(apres.simulation!.bilan.mange.ble).toBeGreaterThan(0.5);
    expect(vue(apres).troupes[0]!.ventre).toBeGreaterThan(0.9);
  });
  it('le râtelier de l’étable, loin du milieu, se garnit aussi', () => {
    const f = ferme({ l: 24, h: 24, meule: false });
    let e = auJour(sansFourrage(nourrir(f, engager(regler(f.e, { troupes: [troupe('vache', 1)], pature: 0 }), 'eleveur', { x: f.milieu.x, y: f.milieu.y + 3 }))), 38);
    e = ouvrirCloture(f, donner(e, 'fourrage', 30, { x: f.milieu.x, y: f.o.y + f.h + 32 }));
    const id = e.meubles.find((x) => x.type === 'ratelier_foin')!.id;
    expect(vue(e)).toMatchObject({ ferme: false, mangeoires: [id] });
    let plein = 0;
    for (let h = 0; h < 48; h++) { e = S.avancer(e, 1); plein = Math.max(plein, contenu(e, id, 'fourrage')); }
    expect(plein).toBeGreaterThan(1);
    verifierComptes(e);
  });
});

describe('le portail retiré', () => {
  it('une alerte le dit, et plus aucune ne demande d’aller ramasser ; avec un portail, elle s’en va', () => {
    const f = ferme({ etable: 0 });
    const e = regler(f.e, { troupes: [troupe('poule', 4)], attente: { oeufs: 7 } });
    expect(alerte(e, 'enclos_sans_portail')).toBeUndefined();
    expect(alerte(e, 'oeufs')).toBeDefined();
    const sans = sansPortail(e);
    expect(vue(sans)).toMatchObject({ ferme: true, acces: false });
    expect(alerte(sans, 'enclos_sans_portail')).toMatchObject({ niveau: 'attention', phrase: expect.stringMatching(/entrer.*portail/) as string });
    expect(alerte(sans, 'oeufs')).toBeUndefined();
    // La clôture ouverte, on passe par là.
    expect(alerte(ouvrirCloture(f, sans), 'enclos_sans_portail')).toBeUndefined();
  });
  it('une étable dont la seule porte donne dans l’enclos n’y fait entrer personne ; avec une seconde porte, si', () => {
    const f = ferme();
    const e = sansPortail(regler(f.e, { troupes: [troupe('vache', 1)] }));
    expect(alerte(e, 'enclos_sans_portail')).toBeDefined();
    const deux = pret(ok(M.poserOuvertureAuPoint(e, 'porte', { x: f.o.x + 5.5, y: f.o.y - 5 }, 1)).etat);
    expect(alerte(deux, 'enclos_sans_portail')).toBeUndefined();
  });
});

describe('la bonne cause', () => {
  it('malades de faim, à l’abri : du grain, pas un poulailler ; et l’on ne dit plus rien de tel une fois nourries', () => {
    const f = ferme({ etable: 0, meule: false });
    const p = pret(ok(M.poserExterieur(f.e, { type: 'poulailler', point: { x: f.o.x + 4, y: f.o.y + 3 }, angle: 0 })).etat);
    const dire = (o: Partial<S.Troupe>, jour = 14): string => alerte(regler(auJour(p, jour), { troupes: [troupe('poule', 4, { malade: 2, etat: 0.25, ...o })] }), 'betes_malades')!.phrase;
    expect(dire({ faim: 1 })).toMatch(/mets du grain/);
    expect(dire({ faim: 0.4 })).toMatch(/mets du grain/);
    expect(dire({ faim: 0.4 })).not.toMatch(/poulailler/);
    expect(dire({ faim: 0 })).toMatch(/elles se remettent/);
    const dehors = regler(auJour(f.e, 42), { troupes: [troupe('poule', 4, { malade: 2, etat: 0.25 })] });
    expect(alerte(dehors, 'betes_malades')!.phrase).toMatch(/faut un poulailler/);
  });
  it('une vache affaiblie : une phrase au singulier, et la cause', () => {
    const f = ferme();
    const e = regler(f.e, { troupes: [troupe('vache', 1, { etat: 0.5, faim: 0.4 })] });
    expect(alerte(e, 'betes_faibles')!.phrase).toBe('Ta vache est affaiblie et donne moins : l’herbe ne lui suffit pas, mets du foin à moins de 12 m de l’enclos.');
  });
});

describe('la paille et la mangeoire', () => {
  const ranger = (troupes: S.Troupe[]): { e: EtatJeu; id: string } => {
    const f = ferme({ l: 10, h: 8, etable: 0, meule: false });
    const m = avecMangeoire(f, { x: f.milieu.x + 2, y: f.milieu.y });
    let e = sansFourrage(nourrir(f, engager(regler(m.e, { troupes }), 'eleveur', f.milieu)));
    e = donner(donner(e, 'paille', 14, { x: f.milieu.x, y: f.o.y + f.h + 3 }), 'ble', 14, { x: f.milieu.x + 2, y: f.o.y + f.h + 12 });
    return { e: S.avancer(auJour(e, 2), 72), id: m.id };
  };
  it('des poules n’en mangent pas : on ne l’y range pas, et le grain a toute la place', () => {
    const { e, id } = ranger([troupe('poule', 6)]);
    expect(contenu(e, id, 'paille')).toBe(0);
    expect(contenu(e, id, 'ble')).toBeGreaterThanOrEqual(1);
    verifierComptes(e);
  });
  it('déjà pleine de paille quand les poules arrivent : on la vide en les soignant, rien ne se perd', () => {
    const f = ferme({ l: 10, h: 8, etable: 0, meule: false });
    const m = avecMangeoire(f, { x: f.milieu.x + 2, y: f.milieu.y });
    let e = regler(auJour(nourrir(f, remplir(sansFourrage(m.e), 'mangeoire', 'paille', 12)), 2, 6), { troupes: [troupe('poule', 6)], tousLesJours: true });
    e = S.avancer(donner(e, 'ble', 14, { x: f.milieu.x, y: f.o.y + f.h + 20 }), 36);
    expect(contenu(e, m.id, 'paille')).toBe(0);
    expect(contenu(e, m.id, 'ble')).toBeGreaterThan(1);
    verifierComptes(e);
  });
});

describe('pourquoi ce n’est pas un enclos', () => {
  const nu = ferme({ l: 12, h: 12, etable: 0, meule: false });
  const libre = { ...nu.e, traces: [], simulation: { ...nu.e.simulation!, elevage: { enclos: [], pres: [] } } } as EtatJeu;
  it('plus de 2 500 m² : la phrase dit la limite et la taille', () => {
    const e = traceAutour(libre, nu.o, 52, 52);
    const c = S.candidatEnclos(e, { x: nu.o.x + 20, y: nu.o.y + 30 })!;
    expect(c.possible).toBe(false);
    expect(c.raison).toMatch(/2\s500 m² au plus.*2\s6\d\d.*coupe-le/);
  });
  it('un passage reste : la phrase le dit ; en pleine herbe, toujours rien', () => {
    const e = traceAutour(libre, nu.o, 16, 14, false);
    const p = { x: nu.o.x + 8, y: nu.o.y + 8 };
    expect(S.candidatEnclos(e, p)).toMatchObject({ possible: false, raison: expect.stringMatching(/ne se referme pas/) as string });
    expect(refus(S.creerEnclos(e, p))).toMatch(/ne se referme pas/);
    expect(S.candidatEnclos(e, { x: nu.o.x + 10, y: nu.o.y + 30 })).toBeNull();
    expect(S.candidatEnclos(libre, p)).toBeNull();
  });
  it('un enclos à nous, ouvert, loin du milieu : on dit de le réparer, et l’on y mène', () => {
    const f = ferme({ l: 24, h: 24, etable: 0, meule: false });
    const e = ouvrirCloture(f, f.e);
    expect(S.candidatEnclos(e, { x: f.milieu.x + 8, y: f.milieu.y })).toMatchObject({ possible: false, enclosId: enclos(e).id, raison: expect.stringMatching(/ouverte : répare-la/) as string });
  });
});
