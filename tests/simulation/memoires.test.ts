import { describe, expect, it } from 'vitest';
import { JOURS_ANNEE } from '../../src/carte/contrat';
import type { EtatJeu } from '../../src/jeu/contrat';
import { lireFile } from '../../src/jeu/interface/file';
import { peupler } from '../../src/jeu/interface/morceaux';
import { lireRoyaume } from '../../src/jeu/interface/royaume/donnees';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import type { Personne } from '../../src/simulation/contrat';
import { auJour, donner, engager, ferme, regler, troupe } from './ferme';
import { domaine, engagerA, epandre, vider } from '../../src/jeu/banc/entrepots';
import { nouvellePersonne } from '../../src/simulation/gens';
import { ajouterA, cachetDe, memoire, mettre, ouvrir, raccourcir, remplacer, retirer, version } from '../../src/simulation/monde';
import { stockDe } from '../../src/simulation/stocks';
import { foyersUtiles, tousLesTravaux } from '../../src/simulation/travaux';
import { tracerPiece } from '../modele/outils';
import { brancher, ok, pret } from './joueur';

/**
 * Le jeu garde en mémoire ce qu'il a déjà calculé (`memoire`, `parEtat`, `version`). Rien ne doit s'en voir : à chaque instant, un état tout neuf,
 * dont aucune référence n'est connue, doit se lire et vivre exactement comme celui dont on se souvient.
 */
brancher();
S.lecturesSeveres(true);

const LECTURES: Record<string, (e: EtatJeu) => unknown> = {
  entrepots: S.lireEntrepots, lieux: (e) => S.lireEntrepots(e).map((l) => S.lireEntrepot(e, l.cle)), promis: (e) => e.simulation!.stocks.map((s) => S.promisA(e, s.id)), alertes: S.alertes, taches: S.tachesMarquees, chantiers: S.chantiers, champs: S.champs, gens: S.gens, stocks: S.stocks, feux: S.feux, inventaire: S.inventaire, manque: S.manqueEnTout, vivres: S.vivres,
  cultures: S.cultures, recettes: S.recettes, cuisine: S.cuisineDuJour, reserves: S.reserves, perd: S.seGate, outils: S.outils, aReparer: S.aReparer, richesse: S.lireRichesse, elevage: S.lireElevage, fours: S.lireFours, soif: S.lireSoif, file: lireFile, royaume: lireRoyaume,
};
/** Lit tout deux fois : avec ce que le jeu a retenu, et sur une copie qu'il n'a jamais vue ; puis fait vivre l'un et l'autre un moment. */
function verifier(e: EtatJeu, quand: string, minutes = 6): void {
  const neuf = structuredClone(e);
  for (const [nom, lire] of Object.entries(LECTURES)) expect(lire(e), `${nom}, ${quand}`).toEqual(lire(neuf));
  expect(S.avancer(e, minutes / 60), `la suite, ${quand}`).toEqual(S.avancer(neuf, minutes / 60));
}
const changer = (e: EtatJeu, o: Partial<NonNullable<EtatJeu['simulation']>>): EtatJeu => ({ ...e, simulation: { ...e.simulation!, ...o } });
const bois = (e: EtatJeu, meubleId: string, q: number): EtatJeu => changer(e, { stocks: e.simulation!.stocks.map((s) => (s.objetId === meubleId ? { ...s, contenu: q ? { bois: q } : {} } : s)) });
const heure = (e: EtatJeu, h: number, jour = JOURS_ANNEE - 3): EtatJeu => ({ ...e, horloge: { ...e.horloge, heure: h, jour } });

/** Une maison meublée, un champ, un puits, un bûcher, et cinq personnes. Tout est bâti, sauf ce que l'essai pose ensuite. */
function hameau(): { e: EtatJeu; maison: string; o: { x: number; y: number } } {
  let e = M.nouvellePartieCarte({ taille: 'petite', graine: 1 });
  const d = M.carteDe(e)!.depart;
  const o = { x: d.x + 24, y: d.y + 10 };
  e = ok(tracerPiece(e, o, { x: o.x + 7, y: o.y + 5 }, { mur: 'bois', toit: 'chaume', sol: 'bois' })).etat;
  const maison = e.maisons[0]!.id;
  e = ok(M.poserOuvertureAuPoint(e, 'porte', { x: o.x + 3.5, y: o.y + 5 }, 1, undefined, 'porte_planches')).etat;
  for (const [type, x, y] of [['foyer', 6.2, 0.8], ['lit_bois', 0.9, 1.3], ['paillasse', 2.6, 1.3], ['caisse', 6.2, 4.2]] as const) e = ok(M.poserMeuble(e, { type, point: { x: o.x + x, y: o.y + y } })).etat;
  for (const [type, x, y] of [['puits', 3, 11], ['bucher', 12, 3]] as const) e = ok(M.poserExterieur(e, { type, point: { x: o.x + x, y: o.y + y } })).etat;
  e = pret(peupler(heure(e, 8, 0)));
  const gens: Personne[] = (['paysan', 'bucheron', 'charpentier', 'cuisinier'] as const).map((v, i) => ({
    ...nouvellePersonne({ id: `ouvrier-${i}`, nom: ['Aubin', 'Colas', 'Perrin', 'Josse'][i]!, statut: 'solde', vocation: v, metiers: { paysan: 1, [v]: 1 }, x: o.x + 2 + i, y: o.y + 8 }), contrat: { salaire: 0, payeJusqua: 0, depuis: 0, abrite: 0 },
  }));
  const stocks = e.simulation!.stocks.map((s) => (s.baluchon ? { ...s, contenu: { ...s.contenu, bois: 40, pierre: 30, planches: 20, farine: 40, legumes: 40, paille: 20, argile: 10, outils: 6 } } : s));
  e = changer(e, { personnes: [...e.simulation!.personnes, ...gens], stocks });
  e = ok(S.creerChamp(e, Array.from({ length: 30 }, (_, i) => ({ x: Math.floor(d.x) + 3 + (i % 6), y: Math.floor(d.y) + 28 + Math.floor(i / 6) })), 'legumes')).etat;
  return { e, maison, o };
}

describe('les listes du plan de travail', () => {
  it('chaque changement compte un cran, et rien d’autre', () => {
    const l = [{ id: 'a' }, { id: 'b' }];
    expect(version(l)).toBe(0);
    mettre(l, 0, l[0]!);
    remplacer(l, { id: 'absent' });
    retirer(l, 'absent');
    raccourcir(l, 5);
    expect(version(l)).toBe(0);
    mettre(l, 0, { id: 'a' });
    remplacer(l, { id: 'b' });
    ajouterA(l, { id: 'c' });
    expect([version(l), l.length]).toEqual([3, 3]);
    retirer(l, 'a');
    raccourcir(l, 1);
    expect([version(l), l.map((x) => x.id)]).toEqual([5, ['b']]);
    expect(version([...l])).toBe(0);
  });
  it('on retrouve quelqu’un même quand la liste a bougé', () => {
    const { e } = hameau();
    const m = ouvrir(e);
    const [a, b] = [m.sim.stocks[0]!, m.sim.stocks.at(-1)!];
    expect(stockDe(m, b.id)).toBe(b);
    retirer(m.sim.stocks, a.id);
    expect(stockDe(m, a.id)).toBeUndefined();
    expect(stockDe(m, b.id)).toBe(b);
    const neuf = { ...b, contenu: { bois: 3 } };
    remplacer(m.sim.stocks, neuf);
    expect(stockDe(m, b.id)).toBe(neuf);
    expect(stockDe(m, undefined)).toBeUndefined();
  });
  it('un calcul gardé se refait dès que ce qu’il a lu change', () => {
    const garder = memoire<number>();
    const l = [{ id: 'a' }];
    let fois = 0;
    const lire = (): number => garder([l, version(l)], () => (fois++, l.length));
    expect([lire(), lire(), fois]).toEqual([1, 1, 1]);
    ajouterA(l, { id: 'b' });
    expect([lire(), lire(), fois]).toEqual([2, 2, 2]);
  });
  it('le cachet du monde change au moindre changement', () => {
    const m = ouvrir(hameau().e);
    let avant = cachetDe(m);
    expect(cachetDe(m)).toBe(avant);
    const bouge = (quoi: () => void): void => {
      quoi();
      expect(cachetDe(m)).not.toBe(avant);
      expect(cachetDe(m)).toBe((avant = cachetDe(m)));
    };
    bouge(() => mettre(m.sim.personnes, 1, { ...m.sim.personnes[1]!, moral: 0.5 }));
    bouge(() => retirer(m.sim.stocks, m.sim.stocks[0]!.id));
    bouge(() => { m.sim.pas++; });
    bouge(() => { m.sim.inaccessibles = { ...m.sim.inaccessibles, x: 3 }; });
    bouge(() => { m.etat = { ...m.etat }; });
    bouge(() => { delete m.sim.grace; m.sim.tasDegage = { pas: 0, x: 0, y: 0 }; });
  });
});

describe('ce qui change se voit tout de suite', () => {
  it('un meuble posé, puis retiré : la cruche se compte et se remplit, puis s’oublie', () => {
    const { e, o } = hameau();
    const n = S.lireSoif(e)!.reserves.length;
    const pose = pret(ok(M.poserMeuble(e, { type: 'cruche_bols', point: { x: o.x + 4.4, y: o.y + 0.7 } })).etat);
    const id = pose.meubles.at(-1)!.id;
    expect(S.lireSoif(pose)!.reserves).toHaveLength(n + 1);
    expect(tousLesTravaux(ouvrir(pose)).map((t) => t.cle)).toContain(`d:soif/cruche/${id}`);
    verifier(pose, 'cruche posée');
    const sans = ok(M.supprimerMeuble(pose, id)).etat;
    expect(S.lireSoif(sans)!.reserves).toHaveLength(n);
    expect(tousLesTravaux(ouvrir(sans)).map((t) => t.cle)).not.toContain(`d:soif/cruche/${id}`);
    verifier(sans, 'cruche retirée');
  });
  it('une cruche vidée est à remplir, une cruche pleine ne l’est plus', () => {
    const { e, o } = hameau();
    const pose = pret(ok(M.poserMeuble(e, { type: 'cruche_bols', point: { x: o.x + 4.4, y: o.y + 0.7 } })).etat);
    const id = pose.meubles.at(-1)!.id;
    const eau = (n: number): EtatJeu => changer(pose, { soif: { ...pose.simulation!.soif!, cruches: { ...pose.simulation!.soif!.cruches, [id]: n } } });
    const aRemplir = (x: EtatJeu): boolean => tousLesTravaux(ouvrir(x)).some((t) => t.cle === `d:soif/cruche/${id}`);
    const plein = S.lireSoif(pose)!.reserves.find((c) => c.id === id)!.plein;
    expect([aRemplir(eau(0)), aRemplir(eau(plein)), aRemplir(eau(0))]).toEqual([true, false, true]);
    expect([0, 2].map((n) => S.lireSoif(eau(n))!.reserves.find((c) => c.id === id)!.gorgees)).toEqual([0, 2]);
    for (const n of [0, plein, 1]) verifier(eau(n), `${n} gorgées`);
  });
  it('un feu garni, puis éteint : l’écran le dit, et l’on y porte du bois', () => {
    const { e, o } = hameau();
    const id = e.meubles.find((f) => f.type === 'foyer')!.id;
    // En plein hiver, quelqu'un est dedans.
    const hiver = heure(changer(e, { personnes: e.simulation!.personnes.map((p, i) => (i ? p : { ...p, x: o.x + 4, y: o.y + 2.5, chemin: [] })) }), 12);
    const feu = (x: EtatJeu): string => S.feux(x).find((f) => f.objetId === id)!.etat;
    const garnir = (x: EtatJeu): boolean => tousLesTravaux(ouvrir(x)).some((t) => t.cle === `b:k:${id}`);
    expect([feu(bois(hiver, id, 12)), feu(bois(hiver, id, 0)), feu(bois(hiver, id, 12))]).toEqual(['allume', 'vide', 'allume']);
    expect([garnir(bois(hiver, id, 20)), garnir(bois(hiver, id, 0)), garnir(bois(hiver, id, 20))]).toEqual([false, true, false]);
    for (const q of [12, 0, 1]) verifier(bois(hiver, id, q), `${q} bûches au feu`);
  });
  it('un second feu, un lit, un départ : les feux que l’on entretient suivent', () => {
    const { e, o } = hameau();
    const utiles = (x: EtatJeu): (string | undefined)[] => foyersUtiles(ouvrir(x)).map((s) => s.objetId);
    const un = utiles(e);
    const deux = pret(ok(M.poserMeuble(e, { type: 'foyer', point: { x: o.x + 12, y: o.y + 9 } })).etat);
    const dehors = deux.meubles.at(-1)!.id;
    expect(utiles(deux)).toEqual(un);
    const ote = ok(M.supprimerMeuble(deux, un[0]!)).etat;
    expect(utiles(pret(ote))).toEqual([dehors]);
    expect(utiles(e)).toEqual(un);
    const lit = e.meubles.find((f) => f.type === 'lit_bois')!.id;
    const couche = changer(deux, { personnes: deux.simulation!.personnes.map((p, i) => (i === 1 ? { ...p, lit } : p)) });
    for (const [x, quand] of [[deux, 'deux feux'], [ote, 'feu ôté'], [couche, 'un lit pris'], [changer(couche, { personnes: couche.simulation!.personnes.slice(0, 1) }), 'tous partis']] as const) verifier(x, quand);
  });
  it('un chantier fini : la réserve reçoit, le meuble sert', { timeout: 240_000 }, () => {
    const { e: e0, o } = hameau();
    let e = ok(M.poserExterieur(e0, { type: 'grenier_pilotis', point: { x: o.x + 14, y: o.y + 9 } })).etat;
    const id = e.exterieurs.at(-1)!.id;
    e = ok(S.prioriser(S.avancer(e, 1 / 60), id, 3)).etat;
    e = changer(e, { stocks: e.simulation!.stocks.map((s) => (s.baluchon ? { ...s, contenu: { ...s.contenu, bois: 200, planches: 200, paille: 200, pierre: 200, clous: 20 } } : s)) });
    expect(S.stockDeLObjet(e, id)).toBeNull();
    expect(S.chantierDe(e, id)).not.toBeNull();
    let i = 0;
    for (; i < 24 * 12 && !S.estFait(e, id); i++) e = S.avancer(e, 1);
    expect(S.estFait(e, id)).toBe(true);
    expect(S.chantierDe(e, id)).toBeNull();
    expect(S.stockDeLObjet(e, id)).not.toBeNull();
    verifier(e, 'grenier fini');
    const ote = ok(M.supprimerExterieur(e, id)).etat;
    expect(S.avancer(ote, 1 / 60).simulation!.stocks.some((s) => s.objetId === id && s.genre !== 'sol')).toBe(false);
    verifier(ote, 'grenier ôté');
  });
  it('l’étable : un râtelier posé puis ôté, une clôture couchée, un troupeau qui change', () => {
    const f = ferme();
    let e = auJour(regler(engager(f.e, 'eleveur', f.milieu), { troupes: [troupe('vache', 2), troupe('mouton', 6)], attente: { lait: 2 } }), 9, 8);
    verifier(e, 'le troupeau est là', 90);
    const id = e.meubles.find((x) => x.type === 'ratelier_foin')!.id;
    const sans = { ...e, meubles: e.meubles.filter((x) => x.id !== id) };
    expect(S.lireElevage(sans)!.enclos[0]!.etable.surface).toBe(0);
    verifier(sans, 'sans râtelier');
    expect(S.lireElevage(e)!.enclos[0]!.etable.surface).toBe(28);
    const y = f.o.y + f.h;
    const ouverte = changer(e, { usure: { ...e.simulation!.usure!, degats: [{ id: 'degat-9', genre: 'cloture', type: 'cloture_piquets', a: { x: f.o.x + 3, y }, b: { x: f.o.x + 6, y }, depuis: 0 }] } });
    verifier(ouverte, 'clôture ouverte', 90);
    for (let k = 0; k < 5; k++) { e = S.avancer(e, 3); verifier(e, `après ${3 * k + 3} heures`); }
    verifier(ok(S.menerBoucher(e, e.simulation!.elevage!.enclos[0]!.id, 'mouton')).etat, 'un mouton chez le boucher', 90);
  });
  it('des entrepôts réglés, des transporteurs en route, un tas promis, une quantité que l’on change', { timeout: 240_000 }, () => {
    const d = domaine();
    const ici = (x: number, y: number) => ({ x: d.o.x + x, y: d.o.y + y });
    const halle = `maison/${d.halle}`;
    let e = epandre(engagerA(engagerA(engagerA(vider({ ...d.e, horloge: { ...d.e.horloge, heure: 7 } }), 'transporteur', ici(18, 16)), 'transporteur', ici(20, 16), 1), 'paysan', ici(19, 18), 2), 'bois', 60, ici(24, 20));
    for (const [r, q, x, y] of [['fruits', 6, 28, 18], ['legumes', 9, 30, 26], ['ble', 20, 34, 24], ['pain', 60, 18, 14]] as const) e = donner(e, r, q, ici(x, y));
    e = ok(S.reglerEntrepot(ok(S.reglerEntrepot(e, halle, 'bois', 40)).etat, `objet/${d.grenier}`, 'ble', 15)).etat;
    verifier(e, 'réglé');
    const plus = ok(S.limiterEntrepot(ok(S.prioriteEntrepot(ok(S.reglerEntrepot(e, halle, 'planches', 20)).etat, halle, 3)).etat, halle, 'bois', 45)).etat;
    verifier(plus, 'une quantité de plus');
    expect(S.lireEntrepot(plus, halle)!.lignes).toHaveLength(2);
    expect(S.lireEntrepot(e, halle)!.lignes).toHaveLength(1);
    verifier(ok(M.poserExterieur(e, { type: 'bucher', point: ici(32, 14) })).etat, 'un bûcher en chantier : son bois est promis', 30);
    for (let k = 0; k < 24; k++) { e = S.avancer(e, 1.1); verifier(e, `après ${k + 1} tours`, 3); }
    verifier(ok(S.limiterEntrepot(e, halle, 'bois', 8)).etat, 'un trop-plein à porter ailleurs', 40);
    verifier(ok(S.reglerEntrepot(e, halle, 'bois', 0)).etat, 'plus réglé');
    verifier(ok(M.supprimerExterieur(e, d.buchers[0]!)).etat, 'un bûcher de moins', 30);
  });
  it('en pause, relire un même état rend la même réponse ; un état changé, une neuve', () => {
    const { e } = hameau();
    expect(S.gens(e)).toBe(S.gens(e));
    expect(S.alertes(e)).toBe(S.alertes(e));
    expect(S.gens({ ...e })).not.toBe(S.gens(e));
  });
});

it('dix jours de hameau : à toute heure, ce que le jeu a retenu ne change rien', { timeout: 600_000 }, () => {
  let { e } = hameau();
  const { o } = hameau();
  for (let k = 0; k < 10 * 24; k += 7) {
    verifier(e, `heure ${k}`, 3);
    // Des gestes en route : poser, ôter, peindre un chemin sur le champ.
    if (k === 28) e = ok(M.poserMeuble(e, { type: 'cruche_bols', point: { x: o.x + 4.4, y: o.y + 0.7 } })).etat;
    if (k === 70) e = ok(M.supprimerMeuble(e, e.meubles.find((f) => f.type === 'paillasse')!.id)).etat;
    if (k === 105) { const c = e.simulation!.parcelles[0]!.cases[8]!; const r = M.peindreSol(e, [0, 1, 2, 3].map((i) => ({ x: 2 * c.x + (i % 2), y: 2 * c.y + (i >> 1) })), 'gravier'); if (r.ok) e = r.etat; }
    for (let i = 0; i < 7 * 6; i++) e = S.avancer(e, 1 / 6);
  }
});
