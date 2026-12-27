import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { climatPour, generateur as vrai } from '../../src/carte';
import { type Generateur, SOLS, type Sauvage } from '../../src/carte/contrat';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import { masqueRectangle } from '../../src/modele/masque';
import type { Vec } from '../../src/rendu/contrat';
import * as S from '../../src/simulation';
import type { Contenu, Personne } from '../../src/simulation/contrat';
import { nouvellePersonne } from '../../src/simulation/gens';
import { climat, generateur as faux } from '../modele/fausse-carte';
import { nouvelle, ok, pret, rallier } from './joueur';

/** Une longue route : la destination touchée survit à la faim, à la soif et au sommeil. Un grand pré de 1000 m, tout découvert. */
const J = S.ID_JOUEUR;
const lui = (e: EtatJeu, id = J): Personne => e.simulation!.personnes.find((p) => p.id === id)!;
const ecart = (a: Vec, b: Vec): number => Math.hypot(a.x - b.x, a.y - b.y);
const changer = (e: EtatJeu, plus: Partial<Personne>, id = J): EtatJeu => ({ ...e, simulation: { ...e.simulation!, personnes: e.simulation!.personnes.map((p) => (p.id === id ? { ...p, ...plus } : p)) } });
const besoins = (e: EtatJeu, plus: Partial<Personne['besoins']>, id = J): EtatJeu => changer(e, { besoins: { ...lui(e, id).besoins, ...plus } }, id);
const relue = (e: EtatJeu): EtatJeu => ok(M.deserialiser(M.serialiser(e)) as { ok: true; etat: EtatJeu }).etat;
const jusqua = (e: EtatJeu, vrai: (e: EtatJeu) => boolean, heures = 24): EtatJeu => {
  for (let i = 0; i < heures * 60; i++) { if (vrai(e)) return e; e = S.avancer(e, 1 / 60); }
  throw new Error(`trop long : ${JSON.stringify(lui(e).activite)}`);
};
const genre = (g: string, id = J) => (e: EtatJeu): boolean => lui(e, id).activite.genre === g;

let base: EtatJeu;
/** Son sac de vivres. */
let sac: Vec;
/** Un rocher, au bout du pré. */
let rocher: Vec;
beforeAll(() => {
  rocher = loin(faux.genererCarte(5, 'grande').depart, 450);
  const g: Generateur = {
    ...faux,
    genererCarte(graine, taille) {
      const c = faux.genererCarte(graine, taille);
      c.sols.fill(SOLS.indexOf('plaine'));
      c.eaux.fill(0);
      return { ...c, lieux: [] };
    },
    sauvagesDuBloc: (_c, bx, by) => (rocher.x >> 5 === bx && rocher.y >> 5 === by ? [{ id: `s:${bx}:${by}:0`, sorte: 'rocher', type: 'rocher', modele: 0, x: rocher.x, y: rocher.y, angle: 0, echelle: 1 } satisfies Sauvage] : []),
  };
  M.brancherCarte(g, climat);
  const e = nouvelle(5, 'grande');
  const n = e.carte!.decouvert.largeur;
  base = { ...e, carte: { ...e.carte!, decouvert: masqueRectangle(n, n, 0, 0, n, n) } };
  sac = base.simulation!.stocks.find((s) => s.baluchon)!;
});
afterAll(() => M.brancherCarte(vrai, climatPour));
/** `metres` vers l'intérieur du pays, depuis `de`. */
const loin = (de: Vec, metres: number): Vec => ({ x: Math.floor(de.x) + 0.5 + (de.x < 500 ? metres : -metres), y: Math.floor(de.y) + 0.5 });
const envoyer = (e: EtatJeu, but: Vec): EtatJeu => ok(S.allerA(e, but)).etat;
/** Déjà à `metres` du sac, sur la route. */
const surLaRoute = (metres: number, porte: Contenu = {}): EtatJeu => changer(base, { ...loin(sac, metres), porte });
const midi = (e: EtatJeu): EtatJeu => ({ ...e, horloge: { ...e.horloge, heure: 10 } });

describe('le voyage reprend de lui-même', () => {
  it('d’un seul toucher, 450 m malgré la faim et le sommeil', { timeout: 120_000 }, () => {
    const but = loin(lui(base), 450);
    let e = envoyer(changer(base, { porte: { pain: 6 } }), but);
    const vus = new Set<string>();
    e = jusqua(e, (x) => { vus.add(lui(x).activite.genre); return !!lui(x).activite.halte; }, 72);
    expect(ecart(lui(e), but)).toBeLessThan(1);
    expect([...vus]).toEqual(expect.arrayContaining(['dormir', 'manger']));
    expect(lui(e)).not.toHaveProperty('voyage');
    expect(S.voyageDuJoueur(e)).toBeNull();
  });
  it('loin de chez lui, il dort sur place, le dit, et repart de là', () => {
    const but = loin(sac, 450);
    const parti = envoyer(besoins(surLaRoute(200), { sommeil: 0.98 }), but);
    const dort = jusqua(parti, genre('dormir'), 1);
    expect(lui(dort).activite).toEqual({ genre: 'dormir', etape: 'faire' });
    expect(lui(dort).voyage).toMatchObject(but);
    expect(S.voyageDuJoueur(dort)).toMatchObject({ ...but, arret: 'il dort, puis repart' });
    expect(S.avisJoueur(dort)?.phrase).toBe('En route : il dort, puis repart.');
    const ici = lui(dort);
    const repart = jusqua(dort, genre('se_deplacer'), 30);
    expect(ecart(lui(repart), ici)).toBeLessThan(1);
    expect(lui(repart).activite.lieu).toMatchObject(but);
    expect(S.avisJoueur(repart)).toBeNull();
  });
  it('il mange ce qu’il porte, sans quitter sa route', () => {
    const but = loin(sac, 450);
    const parti = envoyer(midi(besoins(surLaRoute(200, { pain: 4 }), { faim: 0.5 })), but);
    const mange = jusqua(parti, (e) => lui(e).activite.genre === 'manger' && lui(e).activite.etape === 'faire', 0.2);
    expect(ecart(lui(mange), lui(parti))).toBeLessThan(3);
    expect(lui(mange).porte.pain).toBeLessThan(4);
    expect(S.avisJoueur(mange)).toBeNull();
    expect(lui(jusqua(mange, genre('se_deplacer'), 1)).activite.lieu).toMatchObject(but);
  });
  it('sans vivres et plus près du sac que du but, il rentre manger, emporte de quoi finir, et repart', { timeout: 60_000 }, () => {
    const but = loin(sac, 450);
    const parti = envoyer(midi(besoins(surLaRoute(100), { faim: 0.65 })), but);
    const rentre = jusqua(parti, genre('manger'), 0.2);
    expect(S.voyageDuJoueur(rentre)).toMatchObject({ rentre: true });
    expect(S.avisJoueur(rentre)?.phrase).toMatch(/n’a plus rien à manger sur lui et rentre prendre des vivres, puis repart\.$/);
    const repart = jusqua(rentre, genre('se_deplacer'), 12);
    expect(ecart(lui(repart), sac)).toBeLessThan(5);
    expect(lui(repart).besoins.faim).toBeLessThan(0.4);
    expect(Object.keys(lui(repart).porte).length).toBeGreaterThan(0);
    expect(lui(repart).activite.lieu).toMatchObject(but);
  });
  it('sans vivres mais plus près du but, il continue', () => {
    const but = loin(sac, 450);
    let e = envoyer(midi(besoins(surLaRoute(300), { faim: 0.65 })), but);
    for (let i = 0; i < 90; i++) { e = S.avancer(e, 1 / 60); expect(lui(e).activite.genre).toBe('se_deplacer'); }
    // Affamé et sans rien, la nuit reste une nuit : la faim ne le réveille pas à chaque minute.
    e = jusqua(besoins(e, { faim: 1, sommeil: 0.98 }), genre('dormir'), 1);
    for (let i = 0; i < 120; i++) { e = S.avancer(e, 1 / 60); expect(lui(e).activite.genre).toBe('dormir'); }
  });
  it('il boit à son outre et repart', () => {
    let e = ok(S.activerSoif(base)).etat;
    e = { ...e, simulation: { ...e.simulation!, soif: { ...e.simulation!.soif!, outres: { [J]: 2 } } } };
    e = envoyer(midi(besoins(changer(e, loin(sac, 200)), { soif: 0.65 })), loin(sac, 450));
    e = jusqua(e, genre('boire'), 0.5);
    e = jusqua(e, genre('se_deplacer'), 1);
    expect(lui(e).besoins.soif).toBeLessThan(0.1);
    expect(e.simulation!.soif!.outres[J]).toBe(1);
  });
  it('une hutte tout près : il y dort, puis repart', { timeout: 60_000 }, () => {
    const p = loin(sac, 200);
    const but = loin(sac, 450);
    const avec = pret(ok(M.poserExterieur(rallier(base, p), { type: 'hutte_branches', point: p })).etat);
    const hutte = avec.exterieurs.at(-1)!;
    const e = jusqua(envoyer(besoins(changer(avec, { x: p.x, y: p.y + 20 }), { sommeil: 0.98 }), but), (x) => lui(x).activite.genre === 'dormir' && lui(x).activite.etape === 'faire', 3);
    expect(lui(e).activite.meubleId).toBe(hutte.id);
    expect(lui(jusqua(e, genre('se_deplacer'), 30)).activite.lieu).toMatchObject(but);
  });
});

describe('le voyage s’oublie', () => {
  const but = (): Vec => loin(sac, 450);
  const endormi = (): EtatJeu => jusqua(envoyer(besoins(surLaRoute(200), { sommeil: 0.98 }), but()), genre('dormir'), 1);
  it('s’il touche ailleurs, c’est là qu’il va', () => {
    const autre = loin(sac, 230);
    const e = envoyer(endormi(), autre);
    expect(lui(e)).not.toHaveProperty('voyage');
    expect(S.voyageDuJoueur(e)).toMatchObject(autre);
  });
  it('si le joueur l’arrête, qu’il dorme ou qu’il marche', () => {
    const e = ok(S.arreterJoueur(endormi())).etat;
    expect(S.voyageDuJoueur(e)).toBeNull();
    // Il finit sa nuit.
    expect(lui(e).activite.genre).toBe('dormir');
    expect(S.voyageDuJoueur(ok(S.arreterJoueur(envoyer(base, but()))).etat)).toBeNull();
    expect(S.voyageDuJoueur(ok(S.annulerOrdres(endormi(), J)).etat)).toBeNull();
  });
  it('au moindre autre ordre, même en marchant ; un ordre refusé ne change rien', () => {
    const marche = envoyer(besoins(surLaRoute(200), { faim: 0.3 }), but());
    for (const e of [endormi(), marche]) {
      const r = ok(S.ordonner(e, J, { genre: 'manger' })).etat;
      expect(S.voyageDuJoueur(r)).toBeNull();
      expect(lui(r).ordres).toHaveLength(1);
    }
    expect(S.ordonner(endormi(), J, { genre: 'tache', tacheId: 'rien' }).ok).toBe(false);
    // Un ordre donné à un autre ne le concerne pas.
    const deux = avecAubin(endormi());
    expect(S.voyageDuJoueur(ok(S.ordonner(deux, 'aubin', { genre: 'manger' })).etat)).not.toBeNull();
  });
  it('un travail désigné ou un réglage ne l’arrêtent pas', () => {
    expect(S.voyageDuJoueur(ok(S.reglerAutonomie(endormi(), J, false)).etat)).not.toBeNull();
  });
});

const avecAubin = (e: EtatJeu): EtatJeu => {
  const q = nouvellePersonne({ id: 'aubin', nom: 'Aubin', statut: 'solde', vocation: 'bucheron', metiers: { bucheron: 1 }, x: lui(e).x + 2, y: lui(e).y });
  return { ...e, simulation: { ...e.simulation!, personnes: [...e.simulation!.personnes, q] } };
};

describe('ordres lointains et sauvegarde', () => {
  it('un ordre direct vers un endroit lointain suit la même règle, pour ses gens aussi', () => {
    const vers = loin(sac, 450);
    let e = avecAubin(surLaRoute(200));
    e = ok(S.ordonner(besoins(e, { sommeil: 0.98 }, 'aubin'), 'aubin', { genre: 'aller', vers })).etat;
    e = jusqua(e, genre('dormir', 'aubin'), 1);
    expect(lui(e, 'aubin').activite).toEqual({ genre: 'dormir', etape: 'faire' });
    const ici = lui(e, 'aubin');
    e = jusqua(e, genre('se_deplacer', 'aubin'), 30);
    expect(ecart(lui(e, 'aubin'), ici)).toBeLessThan(1);
    expect(lui(e, 'aubin').activite.lieu).toMatchObject(vers);
  });
  it('un travail demandé au loin : il dort en chemin, puis le fait', { timeout: 60_000 }, () => {
    const e0 = rallier(changer(base, { porte: { pain: 6 } }), rocher);
    const sauvageId = `s:${rocher.x >> 5}:${rocher.y >> 5}:0`;
    let e = ok(S.ordonner(e0, J, { genre: 'enlever_rocher', sauvageId })).etat;
    let loinDeTout = false;
    e = jusqua(e, (x) => { const p = lui(x); loinDeTout ||= p.activite.genre === 'dormir' && p.activite.etape === 'faire' && ecart(p, sac) > 100 && ecart(p, rocher) > 60; return p.activite.genre === 'travailler' && p.activite.etape === 'faire'; }, 72);
    expect(loinDeTout).toBe(true);
    expect(ecart(lui(e), rocher)).toBeLessThan(4);
  });
  it('fermée en pleine nuit puis rouverte, la partie continue pareil', () => {
    const e = jusqua(envoyer(besoins(surLaRoute(200), { sommeil: 0.98 }), loin(sac, 450)), genre('dormir'), 1);
    const r = relue(e);
    expect(r.simulation).toEqual(e.simulation);
    expect(lui(S.avancer(r, 14)).x).toBeCloseTo(lui(S.avancer(e, 14)).x, 6);
    expect(S.voyageDuJoueur(S.avancer(r, 14))).not.toBeNull();
  });
  it('une destination illisible est laissée de côté, et sans voyage rien ne s’écrit', () => {
    expect(M.serialiser(S.avancer(base, 30))).not.toContain('voyage"');
    const r = relue(changer(base, { voyage: { x: 'ici', y: 3 } as unknown as NonNullable<Personne['voyage']> }));
    expect(lui(r)).not.toHaveProperty('voyage');
    expect(r.simulation).toEqual(base.simulation);
  });
});
