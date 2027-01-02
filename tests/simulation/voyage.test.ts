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
import { ouvrir } from '../../src/simulation/monde';
import { rationsDe } from '../../src/simulation/stocks';
import { travailDe } from '../../src/simulation/travaux';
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

describe('avant une longue route, il prend des vivres', () => {
  const but = (): Vec => loin(sac, 450);
  /** Près du sac, sans rien sur lui. */
  const chezLui = (metres = 20, vivres?: Contenu): EtatJeu => {
    const e = midi(besoins(surLaRoute(metres), { faim: 0.05 }));
    return vivres ? { ...e, simulation: { ...e.simulation!, stocks: e.simulation!.stocks.map((s) => (s.id === (base.simulation!.stocks.find((x) => x.baluchon)!).id ? { ...s, contenu: vivres } : s)) } } : e;
  };
  const rations = (c: Contenu): number => rationsDe(c, false);
  it('il passe à la réserve, le dit, emporte de quoi faire la route et part', () => {
    const r = ok(S.allerA(chezLui(), but()));
    expect(r).toMatchObject({ avis: 'Il prend des vivres pour la route, puis part.', atteint: true });
    expect(S.voyageDuJoueur(r.etat)).toMatchObject({ ...but(), arret: 'il prend des vivres pour la route, puis part' });
    expect(S.voyageDuJoueur(r.etat)).not.toHaveProperty('rentre');
    const part = jusqua(r.etat, genre('se_deplacer'), 2);
    expect(ecart(lui(part), sac)).toBeLessThan(3);
    // L'aller, un jour sur place et le retour.
    expect(rations(lui(part).porte)).toBeCloseTo((2 * 450) / 280 + 1, 0);
    expect(lui(part).activite.lieu).toMatchObject(but());
    expect(lui(part)).not.toHaveProperty('voyage');
  });
  it('il laisse leur part aux autres', () => {
    const avec2 = avecAubin(chezLui(20, { pain: 4 }));
    const part = jusqua(envoyer(avec2, but()), genre('se_deplacer'), 2);
    expect(rations(lui(part).porte)).toBeCloseTo(1, 1);
    expect(part.simulation!.stocks.find((s) => s.baluchon)!.contenu.pain).toBeCloseTo(2, 1);
  });
  it('rien à prendre, réserve trop loin, trajet court ou déjà pourvu : il part aussitôt', () => {
    for (const [e, la] of [[chezLui(20, { bois: 5 }), but()], [chezLui(100), but()], [chezLui(), loin(sac, 200)], [changer(chezLui(), { porte: { pain: 10 } }), but()]] as const) expect(lui(envoyer(e, la)).activite.genre).toBe('se_deplacer');
    // Au dixième du trajet, le détour vaut encore la peine.
    const coin = { x: sac.x < 500 ? 980.5 : 20.5, y: sac.y < 500 ? 980.5 : 20.5 };
    const e = changer(chezLui(), { x: sac.x, y: sac.y + (sac.y < 500 ? -62 : 62) });
    expect(ecart(lui(e), coin)).toBeGreaterThan(630);
    expect(lui(envoyer(e, coin)).activite.genre).toBe('manger');
  });
  it('fermée en allant aux vivres puis rouverte, la partie continue pareil ; arrêté là, il n’y va plus', () => {
    const e = S.avancer(envoyer(chezLui(50), but()), 0.05);
    expect(lui(e).voyage).toMatchObject({ vivres: true });
    const r = relue(e);
    expect(r.simulation).toEqual(e.simulation);
    expect(lui(S.avancer(r, 3))).toEqual(lui(S.avancer(e, 3)));
    const a = ok(S.arreterJoueur(e)).etat;
    expect(S.voyageDuJoueur(a)).toBeNull();
    expect(lui(a)).toMatchObject({ activite: { genre: 'oisif' }, porte: {} });
  });
  it('arrivé loin de tout, il garde ses vivres, en mange, et les range en rentrant', { timeout: 60_000 }, () => {
    let e = changer(chezLui(200), { ...loin(sac, 400), porte: { pain: 8 }, vivres: true });
    e = jusqua(envoyer(e, but()), (x) => !!lui(x).activite.halte, 12);
    e = S.avancer(e, 3);
    expect(rations(lui(e).porte)).toBeGreaterThan(2.5);
    expect(e.simulation!.stocks.filter((s) => s.genre === 'sol' && s.contenu.pain && ecart(s, lui(e)) < 100)).toEqual([]);
    e = jusqua(besoins(e, { faim: 0.5 }), genre('manger'), 1);
    expect(lui(e).activite.de).toBeUndefined();
    const chez = changer(e, { ...loin(sac, 10), activite: { genre: 'oisif', etape: 'faire' }, chemin: [] });
    const range = S.avancer(chez, 2);
    expect(lui(range).porte).toEqual({});
    expect(lui(range)).not.toHaveProperty('vivres');
  });
  it('un ordre lointain suit la même règle, une seule fois, pour ses gens aussi', () => {
    let e = ok(S.ordonner(avecAubin(chezLui()), 'aubin', { genre: 'aller', vers: but() })).etat;
    e = S.avancer(e, 1 / 30);
    expect(lui(e, 'aubin').activite).toMatchObject({ genre: 'manger', de: base.simulation!.stocks.find((s) => s.baluchon)!.id });
    e = jusqua(e, genre('se_deplacer', 'aubin'), 2);
    expect(rations(lui(e, 'aubin').porte)).toBeGreaterThan(1);
    expect(relue(e).simulation).toEqual(e.simulation);
    for (let i = 0; i < 30; i++) { e = S.avancer(e, 1 / 60); expect(lui(e, 'aubin').activite.genre).toBe('se_deplacer'); }
  });
});

describe('le cheval attend son cavalier', () => {
  const but = (): Vec => loin(sac, 450);
  const bete = (e: EtatJeu) => e.simulation!.attelage!.betes.find((b) => b.espece === 'cheval')!;
  /** En selle, en pleine route, avec un cheval dont le piquet est chez lui ; Aubin reste au camp. */
  const enSelle = (metres = 60, porte: Contenu = { pain: 8 }): EtatJeu => {
    let e = ok(S.activerAttelage(avecAubin(base))).etat;
    const ici = loin(sac, metres);
    const a = e.simulation!.attelage!;
    const cheval = { ...a.betes[0]!, id: 'bete-900', espece: 'cheval' as const, nom: 'Bayard', x: ici.x + 2, y: ici.y, piquet: loin(sac, 5) };
    e = changer({ ...e, simulation: { ...e.simulation!, attelage: { ...a, betes: [...a.betes, cheval] } } }, { ...ici, porte });
    e = changer(e, loin(sac, 5), 'aubin');
    e = jusqua(envoyer(midi(besoins(e, { faim: 0.05 })), but()), (x) => lui(x).mene?.avec === 'selle' && !lui(x).mene!.geste, 8);
    return S.avancer(e, 0.2);
  };
  it('la nuit, il reste à côté, broute, se repose, et ils repartent ensemble', { timeout: 60_000 }, () => {
    let e = jusqua(besoins(enSelle(), { sommeil: 0.98 }), (x) => genre('dormir')(x) && !lui(x).mene, 2);
    const la = { x: bete(e).x, y: bete(e).y };
    expect(ecart(la, lui(e))).toBeLessThan(3);
    expect(lui(e).cheval).toBe('bete-900');
    expect(S.attelage(e)!.betes.find((b) => b.id === 'bete-900')!.phrase).toMatch(/ton personnage$/);
    expect(relue(e).simulation).toEqual(e.simulation);
    const avant = bete(e);
    for (let h = 0; h < 40 && genre('dormir')(e); h++) {
      e = S.avancer(e, 0.5);
      if (genre('dormir')(e)) expect(bete(e)).toMatchObject(la);
      expect(lui(e, 'aubin').mene).toBeUndefined();
    }
    expect(bete(e).fatigue).toBeLessThanOrEqual(avant.fatigue);
    expect(bete(e).faim).toBeLessThanOrEqual(avant.faim);
    e = jusqua(e, (x) => lui(x).mene?.avec === 'selle' && lui(x).chemin.length > 0 && !lui(x).mene!.geste, 1);
    expect(lui(e).activite.lieu).toMatchObject(but());
    e = jusqua(e, (x) => lui(x).cheval === undefined, 3);
    expect(lui(e).mene?.avec).toBe('selle');
  });
  it('pour un repas aussi, et même si un lit ou l’eau l’a mené un peu plus loin', () => {
    let e = jusqua(besoins(enSelle(), { faim: 0.5 }), (x) => genre('manger')(x) && !lui(x).mene, 2);
    expect(lui(e).cheval).toBe('bete-900');
    e = changer(e, { x: lui(e).x, y: lui(e).y + 45 });
    e = jusqua(e, (x) => lui(x).mene?.avec === 'selle', 4);
    expect(lui(e).mene!.bete).toBe('bete-900');
  });
  it('« Arrêter le voyage » : il redevient un cheval comme les autres', () => {
    const e = jusqua(besoins(enSelle(), { sommeil: 0.98 }), (x) => genre('dormir')(x) && !lui(x).mene, 2);
    const libre = S.avancer(ok(S.arreterJoueur(e)).etat, 1 / 30);
    expect(lui(libre)).not.toHaveProperty('cheval');
    expect(genre('dormir')(libre)).toBe(true);
    // Le soir, on le ramène à son piquet, comme avant.
    const soir = { ...libre, horloge: { ...libre.horloge, heure: 19 } };
    expect(travailDe(ouvrir(soir), 'z:bete-900')).not.toBeNull();
    expect(travailDe(ouvrir({ ...e, horloge: { ...e.horloge, heure: 19 } }), 'z:bete-900')).toBeNull();
  });
  it('parti de chez lui, il prend ses vivres puis retrouve son cheval, même à cinquante mètres', () => {
    let e = enSelle(50);
    e = ok(S.arreterJoueur(e)).etat;
    e = jusqua(e, (x) => !lui(x).mene, 1);
    const pres = changer(e, { porte: {}, x: bete(e).x + 2, y: bete(e).y, activite: { genre: 'oisif', etape: 'faire' }, chemin: [] });
    expect(ecart(bete(pres), sac)).toBeGreaterThan(15);
    const parti = envoyer(pres, but());
    expect(lui(parti)).toMatchObject({ cheval: 'bete-900', activite: { genre: 'manger' } });
    e = jusqua(parti, (x) => lui(x).mene?.avec === 'selle', 8);
    expect(rationsDe(lui(e).porte, false)).toBeGreaterThan(1);
  });
  it('épuisé, il le laisse et finit à pied', () => {
    let e = jusqua(besoins(enSelle(), { faim: 0.5 }), (x) => genre('manger')(x) && !lui(x).mene, 2);
    e = { ...e, simulation: { ...e.simulation!, attelage: { ...e.simulation!.attelage!, betes: e.simulation!.attelage!.betes.map((b) => (b.id === 'bete-900' ? { ...b, faim: 1, etat: 0.2 } : b)) } } };
    e = jusqua(e, (x) => genre('se_deplacer')(x) && lui(x).chemin.length > 0, 2);
    e = S.avancer(e, 1 / 30);
    expect(lui(e)).not.toHaveProperty('mene');
    expect(lui(e)).not.toHaveProperty('cheval');
  });
});
