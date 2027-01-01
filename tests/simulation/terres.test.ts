import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { avecSim, batiTout, donner } from '../../src/jeu/banc/ferme';
import { domaine, engagerA, epandre, sansSouci, vider } from '../../src/jeu/banc/entrepots';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { RECETTES_FOUR } from '../../src/simulation/donnees/fours';
import { brancher, ok, refus } from './joueur';
import { verifierComptes } from './verifier';

/** À qui sont les choses, dans un vrai pays (`terres.ts`). */
brancher();
const D = domaine();
const HALLE = `maison/${D.halle}`;
const [COLIN, AUBIN] = ['ouvrier-0', 'ouvrier-1'];
const p = (x: number, y: number): { x: number; y: number } => ({ x: D.o.x + x, y: D.o.y + y });
const carre = (x: number, y: number, l: number, h: number): S.CasePeinte[] => Array.from({ length: l * h }, (_, i) => ({ x: Math.floor(D.o.x) + x + (i % l), y: Math.floor(D.o.y) + y + Math.floor(i / l) }));
/** Le domaine, avant qu'on ne lui dise à qui sont les choses. */
const NU = ((): EtatJeu => { const { terres: _t, ...sim } = D.e.simulation!; return { ...D.e, simulation: sim }; })();
function depart(): EtatJeu {
  let e = sansSouci(vider({ ...NU, horloge: { ...NU.horloge, jour: 60, heure: 7, vitesse: 1 } }));
  e = engagerA(engagerA(donner(e, 'outils', 8, p(10, 13)), 'paysan', p(16, 13), 0), 'cuisinier', p(17, 13), 1);
  return avecSim(e, { personnes: e.simulation!.personnes.map((q) => (q.contrat ? { ...q, contrat: { ...q.contrat, abrite: 1e9 } } : q)) });
}
/** Une ancienne partie : du temps y est déjà passé. */
const ouvrir = (e: EtatJeu): EtatJeu => ok(S.activerTerres(avecSim(e, { pas: Math.max(1, e.simulation!.pas) }))).etat;
const zones = (e: EtatJeu): readonly S.Zone[] => S.lesZones(e)!;
const cases = (z: S.Zone): number => z.masque.lignes.reduce((n, l) => { for (let i = 0; i < l.length; i += 2) n += l[i + 1]! - l[i]!; return n; }, 0);
const confier = (e: EtatJeu, id: string, travaux: readonly S.GenreTravail[]): EtatJeu => ok(S.donnerConsignes(e, id, [{ travaux }])).etat;

describe('à l’ouverture', () => {
  it('une ancienne partie : tout le terrain est commun, sa maison comprise, et rien ne change', () => {
    const e = ouvrir(depart());
    expect(zones(e).map((z) => z.sorte)).toEqual(['commune']);
    const f = S.avancer(e, 3);
    expect(zones(f)).toHaveLength(1);
    expect(ok(S.activerTerres(e)).etat).toBe(e);
  });
  it('se garde dans la sauvegarde ; illisible, on recommence', () => {
    const e = ok(S.peindreTerre(ouvrir(depart()), { sorte: 'personnelle', a: COLIN, cases: carre(20, 20, 4, 3) })).etat;
    const lu = M.deserialiser(M.serialiser(e));
    expect(lu.ok && lu.etat.simulation!.terres).toEqual(e.simulation!.terres);
  });
  it('un pays neuf : la première maison bâtie sort du commun et devient à lui', () => {
    const e = ouvrir(depart());
    const neuf = avecSim(e, { terres: { liste: e.simulation!.terres!.liste } });
    const f = S.avancer(neuf, 2);
    expect(zones(f).map((z) => [z.sorte, z.a]).sort()).toEqual([['commune', undefined], ['personnelle', S.ID_JOUEUR]]);
    // Une seule fois.
    expect(zones(S.avancer(f, 3))).toHaveLength(2);
  });
});

describe('qui se sert où', () => {
  /** Des bûches rangées dans la halle ; la halle n'est plus qu'au joueur. */
  const prive = (): EtatJeu => {
    let e = ok(S.reglerEntrepot(epandre(depart(), 'bois', 40, p(16, 14), 24), HALLE, 'bois', 40)).etat;
    for (let i = 0; i < 72 && e.simulation!.stocks.some((s) => s.genre === 'sol' && (s.contenu.bois ?? 0) > 0); i++) e = S.avancer(e, 1);
    e = ok(S.reglerEntrepot(ok(S.reglerEntrepot(e, HALLE, 'bois', 0)).etat, HALLE, 'planches', 8)).etat;
    return ouvrir(e);
  };
  const scie = (e: EtatJeu, heures: number): number => { for (let i = 0; i < heures; i++) e = S.avancer(e, 1); verifierComptes(e); return e.simulation!.bilan.fabrique.planches ?? 0; };
  it('commun : il se sert ; à lui seul : l’employé n’y touche pas', () => {
    const e = confier(prive(), AUBIN, ['scier']);
    const id = zones(e)[0]!.id;
    expect(e.simulation!.stocks.filter((s) => s.genre === 'reserve').reduce((n, s) => n + (s.contenu.bois ?? 0), 0)).toBeGreaterThan(20);
    expect(scie(e, 30)).toBeGreaterThan(0);
    expect(scie(ok(S.effacerTerre(e, id)).etat, 30)).toBe(0);
  });
});

/** Ce que l'on prend autour de son ouvrage : commun, il s'en sert ; au joueur seul, ou à un autre employé, il n'y touche pas. */
describe('ce que l’ouvrage prend autour', () => {
  const poser = (e: EtatJeu, type: string, x: number, y: number): EtatJeu => batiTout(ok(M.poserExterieur(e, { type, point: p(x, y) })).etat);
  const la = (e: EtatJeu, r: 'poisson' | 'legumes' | 'farine' | 'viande' | 'bois'): number => e.simulation!.stocks.reduce((n, s) => n + (s.genre === 'foyer' ? 0 : s.contenu[r] ?? 0), 0);
  const passer = (e: EtatJeu, h: number): EtatJeu => { for (let i = 0; i < h; i++) e = S.avancer(e, 1); verifierComptes(e); return e; };
  /** Le commun se réduit à ces cases ; le reste n'est plus qu'au joueur. */
  const reduire = (e: EtatJeu, x: number, y: number): EtatJeu => ok(S.peindreTerre(e, { id: zones(e)[0]!.id, sorte: 'commune', cases: carre(x - 2, y - 2, 4, 4) })).etat;
  const aColin = (e: EtatJeu, x: number, y: number): EtatJeu => ok(S.peindreTerre(e, { sorte: 'personnelle', a: COLIN, cases: carre(x - 2, y - 2, 4, 4) })).etat;

  it('au fumoir, le poisson', () => {
    const e = confier(ouvrir(donner(donner(poser(depart(), 'fumoir', 26, 20), 'poisson', 12, p(32, 20)), 'bois', 6, p(26, 24))), AUBIN, ['conserver']);
    const fume = (x: EtatJeu): number => x.simulation!.bilan.fabrique.poisson_fume ?? 0;
    expect(fume(passer(e, 24))).toBeGreaterThan(0);
    expect(fume(passer(reduire(e, 26, 20), 24))).toBe(0);
    // Plus de réserve commune où Colin pourrait porter le sien.
    expect(fume(passer(aColin(reduire(e, 26, 20), 32, 20), 24))).toBe(0);
    expect(fume(passer(confier(aColin(e, 32, 20), COLIN, ['conserver']), 24))).toBeGreaterThan(0);
  }, 60_000);
  it('au feu, les vivres', () => {
    const e = confier(ouvrir(donner(donner(batiTout(ok(M.poserMeuble(depart(), { type: 'foyer', point: p(9, 8) })).etat), 'legumes', 40, p(16, 8)), 'bois', 12, p(9, 13))), AUBIN, ['cuisiner']);
    const cuit = (x: EtatJeu): number => x.simulation!.bilan.mange?.legumes ?? 0;
    expect(cuit(passer(e, 24))).toBeGreaterThan(0);
    const sans = passer(reduire(e, 9, 8), 24);
    expect(cuit(sans)).toBe(0);
    expect(S.sesTravaux(sans, AUBIN)[0]).toMatchObject({ couleur: 'rouge', phrase: expect.stringMatching(/pas dans une zone commune/) });
    expect(cuit(passer(aColin(reduire(e, 9, 8), 16, 8), 24))).toBe(0);
  }, 60_000);
  it('à l’atelier : ce qu’il faut est au joueur seul, et il n’y va pas ; le jeu le dit, puis se tait quand on partage', () => {
    const r = RECETTES_FOUR.fer;
    let e = poser(ok(S.activerFours(depart())).etat, r.atelier, 30, 30);
    const objetId = e.exterieurs.at(-1)!.id;
    for (const [x, q] of Object.entries({ ...r.materiaux, charbon_bois: r.chaleur + 2 })) e = donner(e, x as never, q as number, p(36, 26));
    e = ouvrir(avecSim(e, { personnes: e.simulation!.personnes.map((q) => ({ ...q, ...(q.id === S.ID_JOUEUR ? { autonome: false } : { metiers: { ...q.metiers, [r.metiers[0]!]: 1 } }) })) }));
    e = ok(S.lancerFournee(e, { objetId, recette: 'fer', encore: 0 })).etat;
    const dit = (x: EtatJeu): string => S.lireFours(x)!.fours.flatMap((q) => [q.fournee?.raison ?? '']).join('');
    const alerte = (x: EtatJeu): boolean => S.alertes(x).some((q) => q.id.startsWith('four_prive'));
    const prive = reduire(e, 30, 30);
    expect(dit(prive)).toMatch(/pas le droit de prendre .*hors de la zone commune/);
    expect(alerte(prive)).toBe(true);
    expect([dit(e), alerte(e)]).toEqual(['', false]);
    // Tout est commun, et personne n'agit de lui-même, ou il n'a aucun employé : ce n'est pas une affaire de zone.
    const oisifs = (x: EtatJeu): EtatJeu => avecSim(x, { personnes: x.simulation!.personnes.map((q) => ({ ...q, autonome: false })) });
    const seul = (x: EtatJeu): EtatJeu => avecSim(x, { personnes: x.simulation!.personnes.filter((q) => q.id === S.ID_JOUEUR) });
    expect([dit(oisifs(e)), alerte(oisifs(e)), alerte(seul(prive)), alerte(oisifs(prive))]).toEqual(['', false, false, true]);
    // Le joueur s'en charge de lui-même : rien à dire.
    expect(alerte(avecSim(prive, { personnes: prive.simulation!.personnes.map((q) => ({ ...q, autonome: true })) }))).toBe(false);
  });
});

describe('peindre', () => {
  const e = ouvrir(depart());
  it('une zone personnelle sort du commun, se repeint, et s’en va avec la personne', () => {
    const n = cases(zones(e)[0]!);
    const f = ok(S.peindreTerre(e, { sorte: 'personnelle', a: COLIN, cases: carre(20, 20, 5, 4) })).etat;
    expect(zones(f).map((z) => [z.sorte, z.a, cases(z)])).toEqual([['commune', undefined, n - 20], ['personnelle', COLIN, 20]]);
    const id = zones(f)[1]!.id;
    const g = ok(S.peindreTerre(f, { id, sorte: 'personnelle', cases: carre(20, 20, 2, 2) })).etat;
    expect(zones(g).find((z) => z.id === id)).toMatchObject({ a: COLIN });
    expect(cases(zones(g).find((z) => z.id === id)!)).toBe(4);
    const parti = S.avancer(avecSim(f, { personnes: f.simulation!.personnes.filter((q) => q.id !== COLIN) }), 1.1);
    expect(zones(parti).map((z) => z.sorte)).toEqual(['commune']);
  });
  it('pas chez les autres, pas sans case, pas à un inconnu', () => {
    expect(refus(S.peindreTerre(e, { sorte: 'commune', cases: [{ x: 0, y: 0 }] }))).toMatch(/pas à toi/);
    expect(refus(S.peindreTerre(e, { sorte: 'commune', cases: [] }))).toMatch(/au moins une case/);
    expect(refus(S.peindreTerre(e, { sorte: 'personnelle', a: 'personne', cases: carre(20, 20, 2, 2) }))).toMatch(/ne travaille pas/);
    expect(ok(S.peindreTerre(e, { sorte: 'louer', prix: 12.4, cases: carre(20, 20, 8, 8) })).etat.simulation!.terres!.liste.at(-1)).toMatchObject({ sorte: 'louer', prix: 12 });
  });
});

/** Garde-fou du cahier : un besoin manquant ralentit, il ne tue jamais. Soixante jours, des vivres en réserve, et des zones bien ou mal peintes. */
describe('personne ne dépérit en soixante jours', () => {
  const garni = (): EtatJeu => {
    const e = vider({ ...NU, horloge: { ...NU.horloge, jour: 60, heure: 7, vitesse: 1 } });
    // De vrais besoins ; seul le départ faute de lit est écarté : l'essai porte sur la faim.
    let f = engagerA(engagerA(donner(e, 'outils', 8, p(10, 13)), 'paysan', p(16, 13), 0), 'cuisinier', p(17, 13), 1);
    f = avecSim(f, { personnes: f.simulation!.personnes.map((q) => (q.contrat ? { ...q, contrat: { ...q.contrat, abrite: 1e9 } } : q)) });
    return ouvrir(donner(donner(f, 'poisson_fume', 900, p(10, 13)), 'bois', 400, p(10, 13)));
  };
  it.each([
    ['tout est commun', (e: EtatJeu) => e],
    ['rien n’est commun', (e: EtatJeu) => ok(S.effacerTerre(e, zones(e)[0]!.id)).etat],
    ['le commun est peint à côté des vivres', (e: EtatJeu) => ok(S.peindreTerre(e, { id: zones(e)[0]!.id, sorte: 'commune', cases: carre(24, 24, 3, 3) })).etat],
  ] as const)('%s', (_nom, peindre) => {
    let e = peindre(garni());
    const eux = e.simulation!.personnes.map((q) => q.id);
    let pire = 0;
    const plaintes = new Set<string>();
    for (let j = 0; j < 60; j++) {
      e = S.avancer(e, 24);
      pire = Math.max(pire, ...e.simulation!.personnes.map((q) => q.besoins.faim));
      for (const q of e.simulation!.personnes) if (q.contrat?.plainte) { plaintes.add(q.contrat.plainte.raison); }
      // Il n'y a pas de lit ici : on ne s'en va pas pour cela, l'essai porte sur la faim.
      e = avecSim(e, { personnes: e.simulation!.personnes.map((q) => { if (!q.contrat) return q; const { plainte: _p, ...contrat } = q.contrat; return { ...q, contrat: { ...contrat, abrite: 1e9 } }; }) });
    }
    expect(e.simulation!.personnes.map((q) => q.id).filter((id) => eux.includes(id)).sort()).toEqual([...eux].sort());
    expect(pire).toBeLessThan(1);
    expect(plaintes.has('faim')).toBe(false);
  }, 120_000);
});
