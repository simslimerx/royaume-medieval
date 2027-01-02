import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { avecSim, donner } from '../../src/jeu/banc/ferme';
import { domaine, engagerA, epandre, sansSouci, vider } from '../../src/jeu/banc/entrepots';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { brancher, ok, proches, rallier } from './joueur';

/** Transformer une ressource : seulement qui l'a dans sa liste, ou qui produit tout seul (décision du créateur, 31 décembre). */
brancher();
const D = domaine();
const HALLE = `maison/${D.halle}`;
const [COLIN, AUBIN] = ['ouvrier-0', 'ouvrier-1'];
const p = (x: number, y: number): { x: number; y: number } => ({ x: D.o.x + x, y: D.o.y + y });
/** Deux ouvriers, du bois, et douze planches à garder. */
function depart(): EtatJeu {
  let e = sansSouci(vider({ ...D.e, horloge: { ...D.e.horloge, jour: 60, heure: 7, vitesse: 1 } }));
  e = donner(e, 'outils', 8, p(10, 13));
  e = engagerA(engagerA(e, 'paysan', p(16, 13), 0), 'cuisinier', p(17, 13), 1);
  e = avecSim(e, { personnes: e.simulation!.personnes.map((q) => (q.contrat ? { ...q, contrat: { ...q.contrat, abrite: 1e9 } } : q)) });
  return ok(S.reglerEntrepot(epandre(e, 'bois', 40, p(16, 14), 24), HALLE, 'planches', 12)).etat;
}
const planches = (e: EtatJeu): number => e.simulation!.bilan.fabrique.planches ?? 0;
const ligne = (e: EtatJeu): S.LigneEntrepot => S.lireEntrepot(e, HALLE)!.lignes.find((l) => l.ressource === 'planches')!;
const confier = (e: EtatJeu, id: string, travaux: readonly S.GenreTravail[]): EtatJeu => ok(S.donnerConsignes(e, id, [{ travaux }])).etat;
/** Avance, et dit qui a scié. */
function scieurs(e: EtatJeu, heures: number): { e: EtatJeu; qui: ReadonlySet<string> } {
  const qui = new Set<string>();
  for (let i = 0; i < heures * 4; i++) { e = S.avancer(e, 1 / 4); for (const q of e.simulation!.personnes) if (q.activite.cle?.[0] === 'q') qui.add(q.id); }
  return { e, qui };
}

describe('sans liste, personne ne transforme', () => {
  it('le bois reste du bois, et le jeu dit quoi faire', () => {
    const e = depart();
    expect(ligne(e).phrase).toBe('Colin saurait faire les planches : ajoute « Scier des planches » à ses travaux, dans Gens.');
    const r = scieurs(e, 30);
    expect([planches(r.e), r.qui.size]).toEqual([0, 0]);
  });
  it('« Scier des planches » dans sa liste : lui, et lui seul', () => {
    const r = scieurs(confier(depart(), AUBIN, ['scier']), 48);
    expect(planches(r.e)).toBeGreaterThanOrEqual(12);
    expect([...r.qui]).toEqual([AUBIN]);
  });
  it('même s’il ne prend rien de lui-même', () => {
    const r = scieurs(ok(S.reglerAutonomie(confier(depart(), COLIN, ['scier']), COLIN, false)).etat, 48);
    expect(planches(r.e)).toBeGreaterThanOrEqual(12);
  });
  it('« Produire tout seul » : il scie sans qu’on le lui confie', () => {
    const r = scieurs(ok(S.reglerFabrication(depart(), COLIN, true)).etat, 48);
    expect(planches(r.e)).toBeGreaterThanOrEqual(12);
    expect([...r.qui]).toEqual([COLIN]);
  });
  it('une partie d’avant se rouvre : plus personne ne fabrique sans qu’on le demande', () => {
    const e = depart();
    const brut = JSON.parse(M.serialiser(e)) as { simulation?: Record<string, unknown> } & Record<string, unknown>;
    const avec = JSON.stringify(brut).replace('"entrepots":', `"fabrication":{"joueur":true,"sauf":["${AUBIN}"]},"entrepots":`);
    const lu = M.deserialiser(avec);
    expect(lu.ok && lu.etat.simulation!.fabrication).toEqual({ joueur: true });
  });
});

describe('une seule bûche par terre, et un autre la porte déjà', () => {
  it('sa ligne ne dit pas « Attend son tour » : elle dit qui s’en occupe, ou ce qui manque vraiment', () => {
    let e = sansSouci(vider({ ...D.e, horloge: { ...D.e.horloge, jour: 60, heure: 7, vitesse: 1 } }));
    e = epandre(engagerA(engagerA(e, 'paysan', p(16, 13), 0), 'cuisinier', p(17, 13), 1), 'bois', 1, p(16, 14));
    const tas = e.simulation!.stocks.find((s) => s.genre === 'sol' && (s.contenu.bois ?? 0) > 0)!;
    const a = (x: EtatJeu, id: string, q: Partial<S.Personne>): EtatJeu => avecSim(x, { personnes: x.simulation!.personnes.map((y) => (y.id === id ? { ...y, ...q } : y)) });
    const dit = (x: EtatJeu): [string, string] => { const [l] = S.sesTravaux(x, COLIN); return [l!.couleur, l!.phrase]; };
    const range = a(e, COLIN, { consignes: [{ travaux: ['ranger'] }] });
    const portee = (x: EtatJeu): EtatJeu => a(x, AUBIN, { activite: { genre: 'porter', etape: 'aller', cle: `g:${tas.id}`, depuis: 0 } as never });
    expect(dit(range)[0]).toBe('bleu');
    const nom = e.simulation!.personnes.find((q) => q.id === AUBIN)!.nom;
    expect(dit(portee(range))).toEqual(['gris', `${nom} s’en occupe`]);
    const coupe = a(e, COLIN, { consignes: [{ travaux: ['abattre', 'ranger'], zone: { x: p(16, 14).x, y: p(16, 14).y, rayon: 6 } }] });
    expect(dit(portee(coupe))[0]).not.toBe('bleu');
  });
});

describe('les planches d’un chantier', () => {
  const chantier = (): EtatJeu => {
    const e = depart();
    return ok(S.reglerEntrepot(ok(M.poserExterieur(e, { type: 'aire_couverte', point: p(24, 22) })).etat, HALLE, 'planches', 0)).etat;
  };
  it('un employé sans liste ne les scie pas ; celui qui en est chargé, oui', () => {
    expect(scieurs(chantier(), 30).qui.size).toBe(0);
    const r = scieurs(confier(chantier(), COLIN, ['scier']), 30);
    expect([...r.qui]).toEqual([COLIN]);
  });
});

describe('dix bûches restent, et chaque travail dit où il en est', () => {
  const bois = (e: EtatJeu): number => e.simulation!.stocks.reduce((n, s) => n + (s.contenu.bois ?? 0), 0) + e.simulation!.personnes.reduce((n, q) => n + (q.porte.bois ?? 0), 0);
  const avec = (n: number, garder = 60): EtatJeu => {
    let e = sansSouci(vider({ ...D.e, horloge: { ...D.e.horloge, jour: 60, heure: 7, vitesse: 1 } }));
    e = engagerA(engagerA(donner(e, 'outils', 8, p(10, 13)), 'paysan', p(16, 13), 0), 'cuisinier', p(17, 13), 1);
    e = avecSim(e, { personnes: e.simulation!.personnes.map((q) => (q.contrat ? { ...q, contrat: { ...q.contrat, abrite: 1e9 } } : q)) });
    if (n) e = epandre(e, 'bois', n, p(16, 14), 24);
    return garder ? ok(S.reglerEntrepot(e, HALLE, 'planches', garder)).etat : e;
  };
  it('le scieur s’arrête quand il n’en reste que dix', () => {
    const r = scieurs(confier(avec(20), AUBIN, ['scier']), 60);
    expect(planches(r.e)).toBeGreaterThan(0);
    expect(bois(r.e)).toBeGreaterThanOrEqual(10);
    expect(bois(r.e)).toBeLessThan(12);
  });
  it('plus de bois et personne pour en couper : rouge, et une alerte ; quelqu’un en coupe : jaune, sans alerte', () => {
    const e = confier(avec(0), AUBIN, ['scier']);
    expect(S.sesTravaux(e, AUBIN)).toEqual([{ couleur: 'rouge', phrase: 'Plus de bois à scier, et personne n’en coupe' }]);
    expect(S.alertes(e).find((a) => a.id === `liste:${AUBIN}`)?.phrase).toBe('Aubin attend. Plus de bois à scier, et personne n’en coupe.');
    expect(S.sesTravaux(ok(S.donnerConsignes(e, COLIN, [{ travaux: ['abattre'], zone: { ...p(24, 22), rayon: 5 } }])).etat, AUBIN)).toEqual([{ couleur: 'rouge', phrase: 'Plus de bois à scier, et Colin n’a plus d’arbre à couper' }]);
    const f = ok(S.donnerConsignes(rallier(e, proches(e, 'arbre', 1)[0]!), COLIN, [{ travaux: ['abattre'], zone: { ...p(24, 22), rayon: 120 } }])).etat;
    expect(S.sesTravaux(f, AUBIN)).toEqual([{ couleur: 'jaune', phrase: 'Attend du bois : Colin en coupe' }]);
    expect(S.alertes(f).some((a) => a.id === `liste:${AUBIN}`)).toBe(false);
  });
  it('en train de scier : vert ; assez de planches, assez de bois : gris', () => {
    let e = S.avancer(confier(avec(40), AUBIN, ['scier']), 1);
    expect(S.sesTravaux(e, AUBIN)).toEqual([{ couleur: 'bleu', phrase: 'Se taille d’abord une hache' }]);
    for (let i = 0; i < 24 && e.simulation!.personnes.find((q) => q.id === AUBIN)!.activite.cle !== 'q:2'; i++) e = S.avancer(e, 1 / 2);
    expect(S.sesTravaux(e, AUBIN)).toEqual([{ couleur: 'vert', phrase: 'Scie des planches' }]);
    const f = ok(S.donnerConsignes(avec(40, 0), COLIN, [{ travaux: ['scier'] }, { travaux: ['abattre'], zone: { ...p(24, 22), rayon: 60 } }])).etat;
    expect(S.sesTravaux(f, COLIN)).toEqual([{ couleur: 'gris', phrase: 'Il y a assez de planches' }, { couleur: 'gris', phrase: 'Il y a assez de bois' }]);
  });
  it('assez de bois : le bûcheron ne coupe plus un arbre', () => {
    let e = ok(S.donnerConsignes(avec(40, 0), COLIN, [{ travaux: ['abattre'], zone: { ...p(24, 22), rayon: 60 } }])).etat;
    e = S.avancer(e, 24);
    expect(e.simulation!.taches.filter((t) => t.genre === 'abattre')).toHaveLength(0);
  });
});

it('des planches à garder et rien de confié : le jeu le dit à l’ouverture, jusqu’au premier travail donné', () => {
  const e = depart();
  expect(S.direLesListes(e)).toMatch(/Donne une liste à chaque employé/);
  expect(S.alertes(e).filter((a) => a.id === 'listes')).toHaveLength(1);
  expect(S.direLesListes(confier(e, COLIN, ['scier']))).toBeNull();
  expect(S.direLesListes(ok(S.reglerFabrication(e, COLIN, true)).etat)).toBeNull();
  expect(S.direLesListes(ok(S.reglerEntrepot(e, HALLE, 'planches', 0)).etat)).toBeNull();
});
describe('collecter tout seul', () => {
  const ramassent = (e: EtatJeu): EtatJeu => avecSim(e, { collecte: undefined });
  const sansBois = (): EtatJeu => { const e = ramassent(depart()); return avecSim(e, { stocks: e.simulation!.stocks.map((s) => { const { bois: _b, ...c } = s.contenu; return { ...s, contenu: c }; }) }); };
  const glane = (e: EtatJeu, heures: number): ReadonlySet<string> => {
    const qui = new Set<string>();
    for (let i = 0; i < heures * 4; i++) { e = S.avancer(e, 1 / 4); for (const q of e.simulation!.personnes) { const t = e.simulation!.taches.find((x) => q.activite.cle === `t:${x.id}`); if (t) { expect(t.genre).toBe('glaner'); qui.add(q.id); } } }
    return qui;
  };
  it('avant l’hiver, ils ramassent aussi de quoi nourrir ses bêtes', () => {
    const e0 = ramassent(depart());
    const nu = avecSim(e0, { stocks: e0.simulation!.stocks.map((s) => { const { paille: _p, fourrage: _f, ...c } = s.contenu; return { ...s, contenu: c }; }) });
    expect(nu.simulation!.attelage!.betes.length).toBeGreaterThan(0);
    const a = (jour: number): EtatJeu => ({ ...nu, horloge: { ...nu.horloge, jour: 48 + jour } });
    const paille = (e: EtatJeu): boolean => { for (let i = 0; i < 24; i++) { e = S.avancer(e, 1 / 2); if (e.simulation!.taches.some((t) => t.genre === 'glaner' && t.pour && t.produit.paille)) return true; } return false; };
    expect([paille(a(14)), paille(a(31))]).toEqual([false, true]);
  });
  it('un endroit où l’on ne peut pas aller : il ramasse ailleurs, et le joueur n’en entend pas parler', () => {
    let e = sansBois();
    for (let i = 0; i < 12 && !e.simulation!.taches.some((t) => t.genre === 'glaner' && t.pour); i++) e = S.avancer(e, 1 / 2);
    const t = e.simulation!.taches.find((x) => x.genre === 'glaner' && x.pour)!;
    e = avecSim(e, { inaccessibles: { ...e.simulation!.inaccessibles, [`t:${t.id}`]: e.simulation!.pas + 6000 }, motifs: { ...e.simulation!.motifs, [`t:${t.id}`]: 'place' }, personnes: e.simulation!.personnes.map((q) => (q.id === t.pour ? { ...q, activite: { genre: 'oisif', etape: 'faire' }, chemin: [] } : q)) } as Partial<NonNullable<EtatJeu['simulation']>>);
    let autre = false;
    for (let i = 0; i < 16; i++) {
      e = S.avancer(e, 1 / 2);
      autre ||= e.simulation!.taches.some((x) => x.genre === 'glaner' && x.pour === t.pour && x.id !== t.id);
      expect(S.alertes(e).filter((x) => x.id === `travail:t:${t.id}`)).toEqual([]);
    }
    expect(autre).toBe(true);
  });
  it('moins de dix bûches : ils vont chercher des branches, sans rien couper', () => {
    expect(glane(sansBois(), 12).size).toBeGreaterThan(0);
  });
  it('décoché, il n’y va plus ; dix bûches là, personne n’y va', () => {
    const e = ok(S.reglerCollecte(ok(S.reglerCollecte(sansBois(), COLIN, false)).etat, AUBIN, false)).etat;
    expect(glane(e, 12).size).toBe(0);
    const lu = M.deserialiser(M.serialiser(e));
    expect(lu.ok && lu.etat.simulation!.collecte).toEqual({ non: [COLIN, AUBIN] });
    expect(glane(ramassent(depart()), 12).size).toBe(0);
  });
});
it('tout ce qu’on propose de confier existe vraiment dans ce pays', () => {
  const e = depart();
  const la = S.travauxAConfier(e);
  expect(la).toEqual(expect.arrayContaining(['abattre', 'scier', 'cuisiner', 'creuser_terre', 'reparer']));
  expect(la.includes('tailler_vigne')).toBe(e.traces.some((t) => t.type === 'rang_vigne'));
  const colin = S.travauxAConfier(e, COLIN);
  expect(colin).not.toContain('chasser');
  expect(S.travauxSansMetier(e, COLIN)).toEqual(expect.arrayContaining([{ travail: 'chasser', metier: 'chasseur' }, { travail: 'poser_collet', metier: 'chasseur' }]));
  // Pêcher est à tout le monde, dans une zone peinte.
  expect(colin).toContain('pecher');
  expect(S.sesTravaux(confier(e, COLIN, ['pecher']), COLIN)[0]).toMatchObject({ couleur: 'rouge', phrase: 'Peins-lui où pêcher, au bord de l’eau' });
  const chasseur = avecSim(e, { personnes: e.simulation!.personnes.map((q) => (q.id === COLIN ? { ...q, metiers: { ...q.metiers, chasseur: 1 } } : q)) });
  expect(S.travauxAConfier(chasseur, COLIN)).toEqual(expect.arrayContaining(['chasser', 'poser_collet']));
  expect(S.sesTravaux(confier(e, COLIN, ['chasser']), COLIN)[0]).toMatchObject({ couleur: 'rouge', phrase: 'Il faut être chasseur' });
  for (const b of S.BOUQUETS) for (const t of b.travaux) expect(S.TRAVAUX_A_CONFIER, b.id).toContain(t);
});
