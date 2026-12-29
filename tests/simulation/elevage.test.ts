import { describe, expect, it, vi } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { peupler } from '../../src/jeu/interface/morceaux';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { attendues, quittees } from '../../src/simulation/commerce';
import { ELEVAGE, ESPECES, NAISSANCES, PRE, RENARD } from '../../src/simulation/donnees/elevage';
import { nouvellePersonne } from '../../src/simulation/gens';
import { fermer, ouvrir } from '../../src/simulation/monde';
import { brancher, jours, ok, pret, rect, refus } from './joueur';
import { verifierComptes } from './verifier';

brancher();
S.lecturesSeveres(true);
vi.setConfig({ testTimeout: 300_000 });
type P = { x: number; y: number };
const relue = (e: EtatJeu): EtatJeu => ok(M.deserialiser(M.serialiser(e)) as { ok: true; etat: EtatJeu }).etat;
const avecSim = (e: EtatJeu, s: Partial<S.Simulation>): EtatJeu => ({ ...e, simulation: { ...e.simulation!, ...s } });
const el = (e: EtatJeu) => e.simulation!.elevage!;
const enclos = (e: EtatJeu, i = 0) => el(e).enclos[i]!;
const regler = (e: EtatJeu, o: Partial<S.Enclos>, i = 0): EtatJeu => avecSim(e, { elevage: { ...el(e), enclos: el(e).enclos.map((x, k) => (k === i ? { ...x, ...o } : x)) } });
const vue = (e: EtatJeu, i = 0) => S.lireElevage(e)!.enclos[i]!;
const auJour = (e: EtatJeu, jour: number, heure = 7): EtatJeu => ({ ...avecSim(e, { pas: jour * 1440 + heure * 60 }), horloge: { ...e.horloge, jour, heure } });
const alerte = (e: EtatJeu, id: string) => S.alertes(e).find((a) => a.id.startsWith(`${id}:`));
/** Du grain et du foin posés tout près, inscrits dans les comptes. */
const donner = (e: EtatJeu, r: 'ble' | 'fourrage' | 'paille' | 'planches', q: number, p: P): EtatJeu => {
  const s = e.simulation!;
  return avecSim(e, { stocks: [...s.stocks, { id: `essai-${r}-${s.stocks.length}`, genre: 'sol', x: p.x, y: p.y, contenu: { [r]: q } }], bilan: { ...s.bilan, recolte: { ...s.bilan.recolte, [r]: (s.bilan.recolte[r] ?? 0) + q } } });
};
/** Un rectangle clos de `l` sur `h` m, son portail au milieu du bas. */
function cloturer(e: EtatJeu, o: P, l: number, h: number, portail = true): EtatJeu {
  const r = ok(M.creerTraceObjet(e, { type: 'cloture_piquets', points: [o, { x: o.x + l, y: o.y }, { x: o.x + l, y: o.y + h }, { x: o.x, y: o.y + h }, o] }));
  if (!portail) return r.etat;
  return ok(M.poserPortail(r.etat, { traceId: r.etat.traces.at(-1)!.id, ou: { x: o.x + l / 2, y: o.y + h } })).etat;
}
let base: { e: EtatJeu; o: P } | null = null;
/** Un pays où tout tourne, un enclos de 10 m sur 8 déjà bâti, et un poulailler si on le veut. */
function ferme(poulailler = true, l = 10, h = 8): { e: EtatJeu; o: P; milieu: P } {
  if (!base) {
    const e = peupler(M.nouvellePartieCarte({ taille: 'petite', graine: 1 }));
    const d = M.carteDe(e)!.depart;
    base = { e, o: { x: Math.floor(d.x) + 8, y: Math.floor(d.y) + 6 } };
  }
  const { o } = base;
  let e = cloturer(base.e, o, l, h);
  if (poulailler) e = ok(M.poserExterieur(e, { type: 'poulailler', point: { x: o.x + 3, y: o.y + 2 }, angle: 0 })).etat;
  e = pret(e);
  const milieu = { x: o.x + l / 2, y: o.y + h / 2 };
  return { e: ok(S.creerEnclos(e, milieu)).etat, o, milieu };
}
const troupe = (espece: S.EspeceElevage, adultes: number, o: Partial<S.Troupe> = {}): S.Troupe => ({ espece, adultes, faim: 0, etat: 1, ...o });

describe('le réglage et l’enclos', () => {
  it('éteint : rien à lire, et chaque commande le dit', () => {
    const e = peupler(M.nouvellePartieCarte({ taille: 'petite', graine: 1 }), false);
    expect(e.simulation!.elevage).toBeUndefined();
    expect([S.lireElevage(e), S.candidatEnclos(e, { x: 5, y: 5 }), S.enclosA(e, { x: 5, y: 5 })]).toEqual([null, null, null]);
    expect(refus(S.creerEnclos(e, { x: 5, y: 5 }))).toMatch(/pas encore/);
    expect(refus(S.creerPre(e, rect(5, 5, 4, 4)))).toMatch(/pas encore/);
    expect(refus(S.acheterVolaille(e, 'poule'))).toMatch(/pas encore/);
  });
  it('une clôture fermée avec un portail, et le jeu dit ce qui y tient', () => {
    const { e, milieu } = ferme();
    expect(vue(e)).toMatchObject({ ferme: true, tetes: 0, lits: 8, surplus: 'eleveur', tousLesJours: false });
    expect(Math.abs(vue(e).surface - 80)).toBeLessThan(6);
    expect(vue(e).places.poule).toBe(Math.floor(vue(e).surface / 4));
    expect(S.direContenance(30)).toBe('7 poules, ou 6 oies');
    expect(S.direContenance(100)).toBe('25 poules, ou 5 moutons, ou 1 vache');
    expect(S.enclosA(e, milieu)).toBe(enclos(e).id);
    expect(S.enclosA(e, { x: milieu.x + 30, y: milieu.y })).toBeNull();
    // Déjà un enclos : on ne le propose plus.
    expect(S.candidatEnclos(e, milieu)).toBeNull();
    expect(ok(S.retirerEnclos(e, enclos(e).id)).etat.simulation!.elevage!.enclos).toEqual([]);
  });
  it('en pleine herbe : rien ; sans portail, trop petit ou pas à toi : la raison', () => {
    const e0 = peupler(M.nouvellePartieCarte({ taille: 'petite', graine: 1 }));
    const d = M.carteDe(e0)!.depart;
    const o = { x: Math.floor(d.x) + 8, y: Math.floor(d.y) + 6 };
    expect(S.candidatEnclos(e0, o)).toBeNull();
    expect(refus(S.creerEnclos(e0, o))).toMatch(/se referme/);
    const sans = pret(cloturer(e0, o, 8, 8, false));
    expect(S.candidatEnclos(sans, { x: o.x + 4, y: o.y + 4 })).toMatchObject({ possible: false, raison: expect.stringMatching(/portail/) as string });
    const petit = pret(cloturer(e0, o, 2, 2, false));
    expect(S.candidatEnclos(petit, { x: o.x + 1, y: o.y + 1 })!.raison).toMatch(/trop petit/);
    // Clôtures au mètre : tant qu'elle n'est pas bâtie, elle ne ferme rien.
    expect(S.candidatEnclos(S.avancer(cloturer(ok(S.activerOuvrages(e0)).etat, o, 8, 8), 0.05), { x: o.x + 4, y: o.y + 4 })).toBeNull();
  });
  it('la clôture démolie : aucune bête perdue, une alerte, et tout revient quand on la referme', () => {
    const { e: e0, milieu } = ferme();
    let e = regler(e0, { troupes: [troupe('poule', 4)] });
    e = donner(e, 'ble', 6, milieu);
    // La tempête en a couché deux mètres.
    const { x, y } = e.traces.at(-1)!.trace[0]!;
    const ouverte = avecSim(e, { usure: { ...e.simulation!.usure!, degats: [{ id: 'degat-9', genre: 'cloture', type: 'cloture_piquets', a: { x: x + 3, y }, b: { x: x + 5, y }, depuis: 0 }] } });
    expect(vue(ouverte)).toMatchObject({ ferme: false, tetes: 4, dehors: 0, lits: 8 });
    expect(alerte(ouverte, 'enclos_ouvert')!.phrase).toMatch(/ouverte.*[Rr]épare/);
    let o = ouverte;
    for (let h = 0; h < 20; h++) o = S.avancer(o, 1);
    expect(vue(o).tetes).toBe(4);
    expect(alerte(e, 'enclos_ouvert')).toBeUndefined();
  });
});

describe('les poules', () => {
  /** Une année de soins faits chaque jour, sans attendre personne : on ramasse, et l'on compte. */
  function annee(troupes: S.Troupe[], o: Partial<S.Enclos> = {}, grain = 30): { oeufs: number; plumes: number; e: EtatJeu; mange: number } {
    const { e: e0, milieu } = ferme(true, 10, 10);
    let e = regler(e0, { troupes, surplus: 'naissances', gardes: Object.fromEntries(troupes.map((t) => [t.espece, t.adultes])), ...o });
    if (grain) e = donner(e, 'ble', grain, milieu);
    let [oeufs, plumes] = [0, 0];
    for (let j = 0; j < 48; j++) {
      e = S.avancer(e, 24);
      oeufs += enclos(e).attente.oeufs ?? 0;
      plumes += enclos(e).attente.plumes ?? 0;
      e = regler(e, { attente: {}, soigne: e.simulation!.pas });
    }
    return { oeufs, plumes, e, mange: e.simulation!.bilan.mange.ble ?? 0 };
  }
  it('environ 22 œufs par an chacune, pour une gerbe et demie de grain', () => {
    const { oeufs, e } = annee([troupe('poule', 8)]);
    expect(oeufs / 8).toBeGreaterThan(20);
    expect(oeufs / 8).toBeLessThan(23);
    expect(vue(e)).toMatchObject({ tetes: 8, dehors: 0 });
    expect(vue(e).troupes[0]!.forme).toBeGreaterThan(0.95);
    verifierComptes(e);
  });
  it('quatre oies donnent quatre sacs de plumes l’été, et six œufs chacune au printemps', () => {
    const { oeufs, plumes } = annee([troupe('oie', 4)]);
    expect(plumes).toBeCloseTo(4, 5);
    expect(oeufs / 4).toBeGreaterThan(5);
    expect(oeufs / 4).toBeLessThan(7);
  });
  it('sans grain elles picorent et donnent la moitié ; l’hiver, elles tombent malades, sans jamais mourir, et guérissent en quatre jours', () => {
    const { e: e0, milieu } = ferme();
    let e = regler(e0, { troupes: [troupe('poule', 4)] });
    e = S.avancer(e, 72);
    expect(vue(e).troupes[0]).toMatchObject({ phrase: expect.stringMatching(/picorent/) as string });
    expect(vue(e).troupes[0]!.forme).toBe(1);
    // Au cœur de l'hiver, plus rien.
    e = regler(auJour(e, 39), { pature: 0, troupes: [troupe('poule', 4)] });
    const faim = S.avancer(e, 40);
    expect(alerte(faim, 'betes_faim')!.phrase).toMatch(/ont faim.*grain/);
    let malade = e;
    for (let j = 0; j < 8 && vue(malade).troupes[0]!.malade === undefined; j++) malade = S.avancer(malade, 24);
    expect(vue(malade)).toMatchObject({ tetes: 4 });
    expect(vue(malade).troupes[0]!.malade).toBeDefined();
    expect(vue(malade).troupes[0]!.parJour).toBeUndefined();
    expect(alerte(malade, 'betes_malades')!.phrase).toMatch(/malades.*Quatre jours/);
    let soignee = donner(malade, 'ble', 4, milieu);
    soignee = S.avancer(soignee, 24 * 4 + 12);
    expect(vue(soignee).troupes[0]!.malade).toBeUndefined();
    expect(vue(soignee).tetes).toBe(4);
  });
  it('au printemps, un poussin pour deux : une annonce, puis des poules douze jours après', () => {
    const { e: e0, milieu } = ferme();
    let e = donner(regler(e0, { troupes: [troupe('poule', 4)] }), 'ble', 10, milieu);
    for (let h = 0; h < 24 * NAISSANCES.jours[0] && !enclos(e).troupes[0]!.petits; h++) e = S.avancer(e, 1);
    expect(vue(e).troupes[0]).toMatchObject({ adultes: 4, petits: 2, dit: '4 poules et 2 poussins' });
    expect(alerte(e, 'betes_naissance')!.phrase).toBe('Deux poussins sont nés.');
    e = jours(e, 13);
    expect(vue(e).troupes[0]).toMatchObject({ adultes: 6, petits: 0 });
    // Une seule fois par an.
    expect(enclos(e).troupes[0]!.nees).toBe(1);
  });
  it('ni place, ni toit, ni abondance : pas de naissance ; « En garder 4 » les arrête', () => {
    const { e: e0, milieu } = ferme();
    const naitre = (o: Partial<S.Enclos>, toit = true): number => { const f = toit ? { e: e0 } : ferme(false); let e = donner(regler(f.e, o), 'ble', 10, milieu); e = S.avancer(e, 24 * 6); return vue(e).troupes[0]!.petits; };
    expect(naitre({ troupes: [troupe('poule', 8)] })).toBe(0);
    expect(naitre({ troupes: [troupe('poule', 4)] }, false)).toBe(0);
    expect(naitre({ troupes: [troupe('poule', 4)], gardes: { poule: 4 }, surplus: 'naissances' })).toBe(0);
    expect(naitre({ troupes: [troupe('poule', 4)], gardes: { poule: 5 }, surplus: 'naissances' })).toBe(1);
    expect(naitre({ troupes: [troupe('poule', 1)] })).toBe(0);
  });
});

describe('le renard', () => {
  /** Les saisons d'une année où il vient, dans ce pays. */
  const saisons = [0, 12, 26, 38];
  function anneeDuRenard(prep: (e: EtatJeu) => EtatJeu, poulailler: boolean): { prises: number; annonces: number; sansAnnonce: number; e: EtatJeu } {
    const { e: e0, milieu } = ferme(poulailler);
    let e = prep(donner(regler(e0, { troupes: [troupe('poule', 8)], surplus: 'naissances', gardes: { poule: 1 } }), 'ble', 30, milieu));
    let [prises, annonces, sansAnnonce, vuesDepuis] = [0, 0, 0, -99];
    for (let h = 0; h < 48 * 24; h++) {
      const avant = vue(e).tetes;
      const a = alerte(e, 'renard');
      if (a) { if (h - vuesDepuis > 24 * 5) { annonces++; vuesDepuis = h; } expect(a.phrase).toMatch(/poulailler/); }
      e = S.avancer(e, 1);
      if (vue(e).tetes < avant) { prises++; if (h - vuesDepuis < 24) sansAnnonce++; expect(alerte(e, 'betes_renard')!.phrase).toMatch(/Le renard a pris une poule/); }
    }
    return { prises, annonces, sansAnnonce, e };
  }
  it('dehors et sans chien : une au plus par saison, et ses traces l’annoncent plus d’un jour avant', () => {
    const r = anneeDuRenard((e) => e, false);
    expect(r.prises).toBeGreaterThan(0);
    expect(r.prises).toBeLessThanOrEqual(saisons.length);
    expect(r.annonces).toBe(r.prises);
    expect(r.sansAnnonce).toBe(0);
  });
  it('dans un poulailler, ou avec un chien : jamais', () => {
    expect(anneeDuRenard((e) => e, true)).toMatchObject({ prises: 0, annonces: 0 });
    const chien = (e: EtatJeu): EtatJeu => pret(ok(M.poserMeuble(e, { type: 'chien', point: { x: enclos(e).x + 6, y: enclos(e).y + 7 } })).etat);
    expect(anneeDuRenard(chien, false)).toMatchObject({ prises: 0, annonces: 0 });
    expect(RENARD.traces).toBeGreaterThanOrEqual(2);
  });
});

describe('s’en occuper', () => {
  it('le personnage du joueur n’y va que sur ordre, ou chaque jour si on le lui dit', () => {
    const { e: e0, milieu } = ferme();
    let e = donner(regler(e0, { troupes: [troupe('poule', 8)], attente: { oeufs: 5.4 } }), 'ble', 10, milieu);
    expect(vue(e).aRamasser).toEqual([{ ressource: 'oeufs', quantite: 5 }]);
    const seul = S.avancer(auJour(e, 1, 6), 12);
    expect(enclos(seul).soigne).toBeUndefined();
    const cle = vue(auJour(e, 1, 8)).cle!;
    let ordre = ok(S.ordonner(auJour(e, 1, 8), S.ID_JOUEUR, { genre: 'reprendre', cle })).etat;
    for (let i = 0; i < 40 && enclos(ordre).soigne === undefined; i++) ordre = S.avancer(ordre, 0.25);
    expect(enclos(ordre).soigne).toBeDefined();
    expect(ordre.simulation!.bilan.recolte.oeufs).toBeGreaterThanOrEqual(5);
    expect(enclos(ordre).attente.oeufs ?? 0).toBeLessThan(1);
    verifierComptes(ordre);
    e = ok(S.reglerEnclos(auJour(e, 1, 6), enclos(e).id, { tousLesJours: true })).etat;
    e = S.avancer(e, 12);
    expect(enclos(e).soigne).toBeDefined();
  });
  it('un éleveur à sa solde fait tout, et l’on n’a pas un ordre à donner', () => {
    const { e: e0, o, milieu } = ferme();
    // Le tas de grain, il le range à la réserve ; la mangeoire, il la tient garnie.
    let e = pret(ok(M.poserExterieur(e0, { type: 'mangeoire', point: { x: o.x + 7, y: o.y + 2 }, angle: 0 })).etat);
    e = donner(regler(e, { troupes: [troupe('poule', 8)] }), 'ble', 20, milieu);
    const p = { ...nouvellePersonne({ id: 'ouvrier-1', nom: 'Aubin', statut: 'solde', vocation: 'eleveur', metiers: { eleveur: 1 }, x: milieu.x, y: milieu.y + 9 }), contrat: { salaire: 0, payeJusqua: 0, depuis: 0, abrite: 0 } };
    e = avecSim(e, { personnes: [...e.simulation!.personnes, p] });
    let jamais = 0;
    for (let j = 0; j < 6; j++) { e = S.avancer(e, 24); if ((vue(e).soigne ?? 99) > 26) jamais++; }
    expect(jamais).toBe(0);
    expect(e.simulation!.bilan.recolte.oeufs).toBeGreaterThan(15);
    verifierComptes(e);
  });
  it('la mangeoire se remplit de loin, et les bêtes s’y servent d’abord', () => {
    const { e: e0, o, milieu } = ferme();
    let e = ok(M.poserExterieur(e0, { type: 'mangeoire', point: { x: o.x + 7, y: o.y + 2 }, angle: 0 })).etat;
    e = pret(e);
    e = donner(regler(e, { troupes: [troupe('poule', 8)], tousLesJours: true }), 'ble', 10, { x: milieu.x, y: milieu.y + 26 });
    const auge = (x: EtatJeu) => x.simulation!.stocks.find((q) => q.objetId === vue(x).mangeoires[0])!;
    expect(vue(e).mangeoires).toHaveLength(1);
    for (let h = 0; h < 30 && !(auge(e).contenu.ble! > 1); h++) e = S.avancer(e, 1);
    expect(auge(e).contenu.ble).toBeGreaterThan(1);
    verifierComptes(e);
  });
  it('trop de bêtes : celui qui s’en occupe les vend au marchand, le reste part aux premiers froids ; jamais une question', () => {
    const { e: e0, milieu } = ferme();
    let e = donner(regler(auJour(e0, 37, 22), { troupes: [troupe('poule', 8)], gardes: { poule: 5 }, soigne: 37 * 1440 + 1200, depart: { jour: 38, quoi: 'marmite', betes: { poule: 3 } } }), 'ble', 20, milieu);
    expect(vue(e).enTrop).toBe(3);
    e = regler(e, { soigne: e.simulation!.pas });
    e = S.avancer(e, 24);
    expect(vue(e).tetes).toBe(5);
    expect(alerte(e, 'betes_marmite')!.phrase).toMatch(/3 poules en trop/);
    expect(e.simulation!.bilan.recolte.viande).toBeCloseTo(0.75, 6);
    verifierComptes(e);
  });
});

describe('le pré à foin', () => {
  it('deux coupes par an, deux jours au soleil, 0,2 botte par mètre carré', () => {
    const { e: avecMeteo, o } = ferme(false);
    // Sans la météo : la pluie, qui retarde une coupe ou mouille le foin, a ses propres essais (`meteo.test.ts`, `meteo-annees.test.ts`).
    const { meteo: _meteo, ...sim } = avecMeteo.simulation!;
    const e0: EtatJeu = { ...avecMeteo, simulation: sim };
    let e = ok(S.creerPre(e0, rect(o.x, o.y + 12, 10, 8))).etat;
    expect(refus(S.creerPre(e, rect(o.x, o.y + 12, 10, 8)))).toMatch(/déjà un pré/);
    let seche = 0;
    for (let h = 0; h < 48 * 24; h++) { e = S.avancer(e, 1); if (el(e).pres[0]!.phase === 'seche') seche++; }
    expect(el(e).pres[0]!.coupes).toEqual({ annee: 1, nombre: 2 });
    expect(seche).toBeGreaterThan(90);
    expect(e.simulation!.bilan.recolte.fourrage).toBeCloseTo(2 * 80 * PRE.botte * el(e).pres[0]!.sol, 5);
    verifierComptes(e);
  });
  it('une maison ou un champ posé dessus prend sa place, et l’on ne perd pas le foin déjà coupé', () => {
    const { e: e0, o } = ferme(false);
    let e = ok(S.creerPre(e0, rect(o.x, o.y + 12, 6, 6))).etat;
    e = ok(S.creerChamp(e, rect(o.x, o.y + 12, 6, 2), 'legumes')).etat;
    e = S.avancer(e, 2);
    expect(el(e).pres[0]!.cases).toHaveLength(24);
    const coupe = avecSim(e, { elevage: { ...el(e), pres: [{ ...el(e).pres[0]!, phase: 'seche' }] } });
    expect(refus(S.supprimerPre(coupe, el(e).pres[0]!.id))).toMatch(/rentre-le/);
    expect(el(ok(S.supprimerPre(e, el(e).pres[0]!.id)).etat).pres).toEqual([]);
  });
});

describe('le marchand', () => {
  /** Avance jusqu'à ce qu'il tienne son étal, le joueur devant lui. */
  function auMarche(e: EtatJeu, pieces = 200): EtatJeu {
    for (let h = 0; h < 24 * 14; h++) {
      const v = e.simulation!.personnes.find((p) => p.etal?.etape === 'tenir');
      if (v) return avecSim(e, { pieces, personnes: e.simulation!.personnes.map((p) => (p.id === S.ID_JOUEUR ? { ...p, x: v.x + 1.2, y: v.y + 1.2, chemin: [] } : p)) });
      e = S.avancer(e, 1);
    }
    throw new Error('Le marchand n’est pas venu.');
  }
  it('vend poules et oies, livrées dans l’enclos ; refuse avec la vraie raison', () => {
    const { e: e0 } = ferme();
    expect(S.lireElevage(e0)!.offres.slice(0, 2).map((o) => [o.espece, o.prix, o.possible])).toEqual([['poule', 12, false], ['oie', 25, false]]);
    let e = auMarche(e0, 60);
    e = ok(S.acheterVolaille(e, 'poule', 4)).etat;
    expect([e.simulation!.pieces, vue(e).tetes]).toEqual([12, 4]);
    expect(refus(S.acheterVolaille(e, 'oie'))).toMatch(/Il te manque 13 pièces/);
    expect(refus(S.acheterVolaille(avecSim(e, { pieces: 900 }), 'poule', 5))).toMatch(/plus que 4/);
    e = ok(S.vendreVolaille(e, enclos(e).id, 'poule')).etat;
    expect([e.simulation!.pieces, vue(e).tetes]).toEqual([18, 3]);
    const sans = auMarche(peupler(M.nouvellePartieCarte({ taille: 'petite', graine: 1 })));
    expect(refus(S.acheterVolaille(sans, 'poule'))).toMatch(/d’abord un enclos/);
    expect(ok(S.acheterVolaille(auMarche(ferme(false).e), 'poule')).avis).toMatch(/dehors.*poulailler/);
  });
  it('les plumes quittent son étal dans ce pays-ci, après la première récolte ; ailleurs, elles restent', () => {
    const { e } = ferme();
    const m = ouvrir(e);
    expect([...quittees(m)]).toEqual([]);
    const apres = ouvrir(avecSim(e, { bilan: { ...e.simulation!.bilan, recolte: { ...e.simulation!.bilan.recolte, plumes: 2 } } }));
    // Il faut aussi avoir encore les oies qui les donnent.
    expect([...quittees(apres)]).toEqual([]);
    expect([...quittees(ouvrir(regler(fermer(apres), { troupes: [troupe('oie', 9)] })))]).toEqual([]);
    expect([...quittees(ouvrir(regler(fermer(apres), { troupes: [troupe('oie', 32)] })))]).toEqual(['plumes']);
    const passages = Array.from({ length: 480 }, (_, j) => j).filter((j) => S.prochainPassage(j).dans === 0);
    const vus = (sans: ReadonlySet<'plumes'>): Set<string> => new Set(passages.flatMap((j) => Object.keys(attendues(j, 20, new Set(['plumes']), sans))));
    expect(vus(new Set()).has('plumes')).toBe(true);
    expect(vus(new Set(['plumes'])).has('plumes')).toBe(false);
  });
});

describe('la sauvegarde', () => {
  it('tout se relit ; ce que les autres lots écriront un jour est gardé tel quel', () => {
    const { e: e0, o } = ferme();
    let e = regler(e0, { nom: 'La cour', troupes: [troupe('poule', 5, { petits: [{ nombre: 2, depuis: 3 }], malade: 4, nees: 1 }), troupe('oie', 2, { mue: 1 })], gardes: { poule: 6 }, depart: { jour: 4, quoi: 'vente', betes: { poule: 1 } }, attente: { oeufs: 2.5 }, soigne: 60, tousLesJours: true, renard: 2, nouvelle: { quoi: 'naissance', espece: 'poule', nombre: 2, pas: 3 } });
    e = ok(S.creerPre(e, rect(o.x, o.y + 12, 6, 6))).etat;
    expect(el(relue(e))).toEqual(el(e));
    const b = JSON.parse(M.serialiser(e)) as { simulation: Record<string, unknown> & { personnes: Record<string, unknown>[] } };
    Object.assign(b.simulation, { familles: { liste: [1] }, lignee: { nom: 'x' }, chasse: { a: 1 }, meteo: { depuis: 2 } });
    b.simulation.personnes[0]!['vie'] = { age: 20 };
    const r = JSON.parse(M.serialiser(ok(M.deserialiser(JSON.stringify(b)) as { ok: true; etat: EtatJeu }).etat)) as typeof b;
    expect([r.simulation['familles'], r.simulation['lignee'], r.simulation['chasse'], r.simulation['meteo'], r.simulation.personnes[0]!['vie']]).toEqual([{ liste: [1] }, { nom: 'x' }, { a: 1 }, { depuis: 2 }, { age: 20 }]);
  });
  it('abîmée, elle ne plante pas et ne garde que ce qui tient debout', () => {
    const { e } = ferme();
    const b = JSON.parse(M.serialiser(e)) as { simulation: { elevage: unknown } };
    b.simulation.elevage = { enclos: [{ id: 'a', x: 1, y: 2, troupes: [{ espece: 'dragon', adultes: 3 }, { espece: 'poule', adultes: -2 }, { espece: 'oie', adultes: 2.7, etat: 9 }], attente: { oeufs: -3 } }, { id: 'a', x: 1, y: 1 }, 7], pres: [{ id: 'p' }, null] };
    const l = el(ok(M.deserialiser(JSON.stringify(b)) as { ok: true; etat: EtatJeu }).etat);
    expect(l).toEqual({ enclos: [{ id: 'a', x: 1, y: 2, surface: 0, pature: 0, troupes: [{ espece: 'oie', adultes: 2, faim: 0, etat: 1 }], surplus: 'eleveur', attente: {} }], pres: [] });
  });
});

describe('la table des bêtes', () => {
  it('six sortes, toutes allumées : deux au poulailler, quatre à l’étable', () => {
    expect(ESPECES).toHaveLength(6);
    expect(S.VOLAILLES).toEqual(['poule', 'oie']);
    expect(S.BETAIL).toEqual(['mouton', 'chevre', 'cochon', 'vache']);
    expect(ESPECES.every((x) => ELEVAGE[x].allumee)).toBe(true);
    const { e } = ferme();
    // Les six, et le porcelet.
    expect(S.lireElevage(e)!.offres).toHaveLength(7);
    expect(refus(S.acheterVolaille(e, 'vache'))).toMatch(/Plus de place : il faut 100 m²/);
  });
  it('dix petits pas ou un grand : la même basse-cour', () => {
    const { e: e0, milieu } = ferme();
    const e = donner(regler(e0, { troupes: [troupe('poule', 5), troupe('oie', 2)], tousLesJours: true }), 'ble', 10, milieu);
    let petits = e;
    for (let i = 0; i < 60; i++) petits = S.avancer(petits, 0.5);
    expect(el(petits)).toEqual(el(S.avancer(e, 30)));
  });
});

describe('ce que l’on retient', () => {
  it('la lecture gardée est celle d’une copie que le jeu n’a jamais vue, après chaque geste', () => {
    let { e, milieu } = ferme();
    const pareil = (x: EtatJeu): void => expect(S.lireElevage(x)).toEqual(S.lireElevage(relue(x)));
    pareil(e);
    e = regler(e, { troupes: [troupe('poule', 6), troupe('oie', 2)] });
    pareil(e);
    e = ok(S.reglerEnclos(e, enclos(e).id, { tousLesJours: true })).etat;
    pareil(e);
    for (let k = 0; k < 6; k++) { e = S.avancer(e, 5); pareil(e); }
    // Une clôture de plus, qui coupe l'enclos en deux.
    e = ok(M.creerTraceObjet(e, { type: 'cloture_piquets', points: [{ x: milieu.x, y: milieu.y - 4 }, { x: milieu.x, y: milieu.y + 4 }] })).etat;
    pareil(e);
    const u = ok(M.supprimerExterieur(e, e.exterieurs.at(-1)!.id)).etat;
    pareil(u);
  });
});
