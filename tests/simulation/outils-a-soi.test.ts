import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { avecSim, batiTout } from '../../src/jeu/banc/ferme';
import { domaine, engagerA, garnir, sansSouci, vider } from '../../src/jeu/banc/entrepots';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import type { IdOutil, IdQualite } from '../../src/simulation/donnees/outils';
import { ouvrir } from '../../src/simulation/monde';
import { accorderOutils, vendreOutils } from '../../src/simulation/outils';
import { deposer, prendre } from '../../src/simulation/stocks';
import { brancher, ok, rallier } from './joueur';
import { verifierComptes } from './verifier';

/** Chacun son outil (`outils-a-soi.ts`) : il ne le prête pas, et se taille en bois celui qui lui manque. */
brancher();
const D = domaine();
const [COLIN, AUBIN] = ['ouvrier-0', 'ouvrier-1'];
const p = (x: number, y: number): { x: number; y: number } => ({ x: D.o.x + x, y: D.o.y + y });
/** Deux ouvriers qui scient et doivent garder soixante planches : la hache sert à scier. */
function depart(outils: readonly (readonly [IdOutil, IdQualite])[], bois = 20): EtatJeu {
  let e = sansSouci(vider({ ...D.e, horloge: { ...D.e.horloge, jour: 60, heure: 7, vitesse: 1 } }));
  e = engagerA(engagerA(e, 'paysan', p(18, 16), 0), 'cuisinier', p(20, 16), 1);
  e = avecSim(e, { personnes: e.simulation!.personnes.map((q) => (q.contrat ? { ...q, contrat: { ...q.contrat, abrite: 1e9 } } : q)) });
  e = batiTout(ok(M.poserExterieur(e, { type: 'aire_couverte', point: p(24, 22) })).etat);
  const aire = e.exterieurs.at(-1)!.id;
  e = ok(S.activerOutils(e)).etat;
  e = avecSim(e, { outils: { ...e.simulation!.outils!, liste: outils.map(([outil, qualite], i) => ({ id: `essai-${i}`, outil, qualite, usure: 0, reparations: 0 })) } });
  if (bois) e = garnir(e, aire, 'bois', bois);
  e = garnir(e, D.caisse, 'outils', outils.length);
  return ok(S.reglerEntrepot(e, `objet/${aire}`, 'planches', 60)).etat;
}
const scier = (e: EtatJeu, ...ids: string[]): EtatJeu => ids.reduce((x, id) => ok(S.donnerConsignes(x, id, [{ travaux: ['scier'] }])).etat, e);
const haches = (e: EtatJeu): (string | undefined)[] => e.simulation!.outils!.liste.filter((o) => o.outil === 'hache').map((o) => o.a);
function jusqua(e: EtatJeu, heures: number, fin: (e: EtatJeu) => boolean): EtatJeu {
  for (let i = 0; i < heures * 4; i++) { if (fin(e)) return e; e = S.avancer(e, 1 / 4); verifierComptes(e); }
  throw new Error(`jamais : ${JSON.stringify(e.simulation!.personnes.map((q) => [q.nom, q.activite, q.refus]))} ${JSON.stringify(e.simulation!.outils)}`);
}

describe('chacun son outil', () => {
  it('la seule hache reste au joueur : l’ouvrier s’en taille une, puis scie avec', () => {
    let e = scier(depart([['hache', 'bois']]), COLIN);
    e = jusqua(e, 24, (x) => haches(x).includes(COLIN));
    expect(haches(e)).toEqual([undefined, COLIN]);
    expect(e.simulation!.outils!.commandes).toEqual([]);
    e = jusqua(e, 24, (x) => (x.simulation!.bilan.fabrique.planches ?? 0) > 0);
  });
  it('une hache de plus, en bois : il la prend, elle devient la sienne', () => {
    const e = jusqua(scier(depart([['hache', 'bois'], ['hache', 'bois']]), COLIN), 24, (x) => haches(x).includes(COLIN));
    expect(e.simulation!.outils!.liste).toHaveLength(2);
  });
  it('il ne prend pas le fer sans qu’on le lui permette', () => {
    const d = scier(depart([['hache', 'fer'], ['hache', 'fer']]), COLIN);
    const sans = jusqua(d, 24, (x) => haches(x).includes(COLIN));
    expect(sans.simulation!.outils!.liste.find((o) => o.a === COLIN)!.qualite).toBe('bois');
    const avec = jusqua(ok(S.reglerQualite(d, COLIN, 'fer')).etat, 24, (x) => haches(x).includes(COLIN));
    expect(avec.simulation!.outils!.liste.find((o) => o.a === COLIN)!.qualite).toBe('fer');
  });
  it('le joueur lui en donne une : c’est la sienne, quelle que soit la qualité', () => {
    const d = ok(S.donnerOutil(depart([['hache', 'acier']]), 'essai-0', COLIN)).etat;
    const e = jusqua(scier(d, COLIN), 24, (x) => (x.simulation!.bilan.fabrique.planches ?? 0) > 0);
    expect(haches(e)).toEqual([COLIN]);
    expect(haches(ok(S.donnerOutil(e, 'essai-0')).etat)).toEqual([undefined]);
  });
  it('des bûches, mais au joueur seul : il n’y touche pas et part en ramasser', () => {
    const [d0, arbre] = [depart([['pelle', 'bois']], 20), unArbre()];
    const d = ok(S.ordonner(rallier(d0, arbre), COLIN, { genre: 'abattre', sauvageId: arbre.id })).etat;
    const pris = (x: EtatJeu): number => x.simulation!.stocks.filter((s) => s.genre === 'reserve').reduce((n, s) => n + (s.contenu.bois ?? 0), 0);
    const fin = (x: EtatJeu): EtatJeu => jusqua(x, 48, (y) => haches(y).includes(COLIN));
    const commun = ok(S.activerTerres(avecSim(d, { terres: undefined } as Partial<S.Simulation>))).etat;
    expect(pris(fin(commun))).toBeLessThan(20);
    expect(pris(fin(ok(S.effacerTerre(commun, S.lesZones(commun)![0]!.id)).etat))).toBeGreaterThanOrEqual(20);
  });
  it('un outil rangé hors du commun : personne n’y touche ; dans le commun, on le prend', () => {
    const d = scier(depart([['hache', 'bois'], ['hache', 'bois']]), COLIN);
    const commun = S.avancer(ok(S.activerTerres(avecSim(d, { terres: undefined } as Partial<S.Simulation>))).etat, 1 / 30);
    expect(new Set(commun.simulation!.outils!.liste.map((o) => o.ou)).size).toBe(1);
    const c = M.poseMonde(commun, commun.meubles.find((x) => x.id === D.caisse)!);
    const prive = ok(S.peindreTerre(commun, { sorte: 'personnelle', a: S.ID_JOUEUR, cases: [-1, 0, 1].flatMap((y) => [-1, 0, 1].map((x) => ({ x: Math.floor(c.x) + x, y: Math.floor(c.y) + y }))) })).etat;
    expect(S.sesOutils(prive, COLIN)!.libres.every((o) => o.ferme && !o.prendra)).toBe(true);
    // Il s'en taille une : trois haches. Commun, il prend celle qui est là : toujours deux.
    expect(jusqua(prive, 24, (x) => haches(x).includes(COLIN)).simulation!.outils!.liste).toHaveLength(3);
    expect(jusqua(commun, 24, (x) => haches(x).includes(COLIN)).simulation!.outils!.liste).toHaveLength(2);
    const lu = M.deserialiser(M.serialiser(commun));
    expect(lu.ok && lu.etat.simulation!.outils).toEqual(commun.simulation!.outils);
  });
  it('vendu, un outil sort de là où il est rangé : les autres restent à leur place', () => {
    const e = S.avancer(ok(S.activerTerres(avecSim(depart([['hache', 'acier'], ['pelle', 'fer'], ['pelle', 'fer']]), { terres: undefined } as Partial<S.Simulation>))).etat, 1 / 30);
    const m = ouvrir(e);
    const aire = e.exterieurs.at(-1)!.id;
    const [s, t] = [m.sim.stocks.find((x) => x.objetId === D.caisse)!, m.sim.stocks.find((x) => x.objetId === aire)!];
    prendre(m, s, 'outils', 2);
    deposer(m, m.sim.stocks.find((x) => x.id === t.id)!, 'outils', 2);
    const ou = (outil: IdOutil): string => (outil === 'hache' ? s.id : t.id);
    m.sim.outils = { ...m.sim.outils!, liste: m.sim.outils!.liste.map((o) => ({ ...o, ou: ou(o.outil) })) };
    expect(vendreOutils(m, 1)).toBe(1);
    accorderOutils(m);
    expect(m.sim.outils!.liste.map((o) => [o.outil, o.ou])).toEqual([['hache', s.id], ['pelle', t.id]]);
    expect([s.id, t.id].map((id) => m.sim.stocks.find((x) => x.id === id)!.contenu.outils)).toEqual([1, 1]);
  });
  it('pas une bûche : il part en ramasser deux', () => {
    const [d0, arbre] = [depart([['pelle', 'bois']], 0), unArbre()];
    const d = ok(S.ordonner(rallier(d0, arbre), COLIN, { genre: 'abattre', sauvageId: arbre.id })).etat;
    const e = jusqua(d, 48, (x) => haches(x).includes(COLIN));
    expect(e.simulation!.outils!.liste).toHaveLength(2);
  });
  it('un seul outil à la fois, et il ne se prête pas : l’autre se taille le sien', () => {
    let e = scier(depart([['hache', 'bois']], 40), COLIN, AUBIN);
    for (let i = 0; i < 96; i++) {
      e = S.avancer(e, 1 / 4);
      for (const id of [COLIN, AUBIN]) expect(e.simulation!.outils!.commandes.filter((c) => c.pour === id).length).toBeLessThanOrEqual(1);
      const tenus = e.simulation!.personnes.filter((q) => q.statut === 'solde').flatMap((q) => S.outilTenu(e, q.id)?.id ?? []);
      expect(new Set(tenus).size).toBe(tenus.length);
    }
  });
  it('il s’en va : ses outils sont à qui en a besoin', () => {
    const e = ok(S.donnerOutil(depart([['hache', 'fer']]), 'essai-0', COLIN)).etat;
    const parti = S.avancer(avecSim(e, { personnes: e.simulation!.personnes.filter((q) => q.id !== COLIN) }), 0.1);
    expect(haches(parti)).toEqual([undefined]);
  });
  it('à qui est l’outil se garde dans la sauvegarde', () => {
    const e = ok(S.reglerQualite(ok(S.donnerOutil(depart([['hache', 'fer']]), 'essai-0', COLIN)).etat, AUBIN, 'fer')).etat;
    const lu = M.deserialiser(M.serialiser(e));
    expect(lu.ok && lu.etat.simulation!.outils).toEqual(e.simulation!.outils);
  });
});

/** L'arbre le plus proche. */
function unArbre(): { id: string; x: number; y: number } {
  const c = p(24, 22);
  const loin = (q: { x: number; y: number }): number => Math.hypot(q.x - c.x, q.y - c.y);
  return M.blocsVisibles(D.e, { x0: c.x - 45, y0: c.y - 45, x1: c.x + 45, y1: c.y + 45 }).flatMap(({ bx, by }) => M.sauvagesDuBloc(D.e, bx, by)).filter((s) => s.sorte === 'arbre' && M.constructible(M.carteDe(D.e)!, Math.floor(s.x), Math.floor(s.y))).sort((q, r) => loin(q) - loin(r))[0]!;
}

describe('« Ses outils », dans sa fiche', () => {
  it('les siens, jusqu’où il se sert, et ce qui est libre', () => {
    const e = ok(S.donnerOutil(depart([['hache', 'fer'], ['hache', 'bois'], ['hache', 'bois'], ['pelle', 'bois']]), 'essai-1', COLIN)).etat;
    const v = S.sesOutils(e, COLIN)!;
    expect([v.siens.map((o) => o.id), v.jusqua, v.libres.map((o) => o.id).sort()]).toEqual([['essai-1'], 'bois', ['essai-0', 'essai-2', 'essai-3']]);
    // Une seule pelle : elle reste au joueur.
    expect(S.sesOutils(e, AUBIN)!.libres.filter((o) => o.prendra).map((o) => o.id)).toEqual(['essai-2']);
  });
  it('en recevoir un autre de la même sorte : il rend le premier', () => {
    const e = ok(S.donnerOutil(ok(S.donnerOutil(depart([['hache', 'fer'], ['hache', 'bois']]), 'essai-1', COLIN)).etat, 'essai-0', COLIN)).etat;
    expect(haches(e)).toEqual([COLIN, undefined]);
  });
});
