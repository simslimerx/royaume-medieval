import { beforeAll, describe, expect, it, vi } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import { domaine, familles, jusqua, quandIlsAttendent } from '../../src/jeu/banc/domaine';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import type { PlanMaison } from '../../src/modele/plan';
import * as S from '../../src/simulation';
import { boiteMaison } from '../../src/modele/etat';
import { accorderSoins, suivreSoin } from '../../src/simulation/demeures';
import type { EtatDemeures, SoinMaison } from '../../src/simulation/demeures-etat';
import { relireLanternes } from '../../src/simulation/lanternes-etat';
import { tracerPiece } from '../modele/outils';
import { avecAccueil, ok, pret } from './joueur';

/** Ce que la relecture indépendante du socle avait trouvé, côté partie : richesse d'un meuble rangé, étages d'une famille, maison qui change de numéro. */
vi.setConfig({ testTimeout: 120_000 });
beforeAll(() => { M.brancherCarte(generateur, climatPour); S.lecturesSeveres(true); });
const ouvrir = (b: unknown): EtatJeu => { const r = M.deserialiser(typeof b === 'string' ? b : JSON.stringify(b)); if (!r.ok) throw new Error(r.raison); return r.etat; };

it('un meuble superbe, rangé, enregistré puis ressorti, reste superbe', () => {
  const { e: e0, d } = avecAccueil();
  const o = { x: d.x + 24, y: d.y + 14 };
  let e = ok(tracerPiece(e0, o, { x: o.x + 4, y: o.y + 4 })).etat;
  e = ok(M.poserOuvertureAuPoint(e, 'porte', { x: o.x + 2, y: o.y + 4 }, 1)).etat;
  e = ok(M.poserMeuble(e, { type: 'paillasse', point: { x: o.x + 0.8, y: o.y + 1.2 }, richesse: 3 })).etat;
  e = ok(S.activerMobilier(pret(e))).etat;
  const id = e.meubles[0]!.id;
  const richesse = (x: EtatJeu): number | undefined => x.meubles.find((m) => m.id === id)?.richesse;
  expect(richesse(e)).toBe(3);
  e = ouvrir(M.serialiser(ok(S.rangerMeuble(e, id)).etat));
  expect(e.simulation!.ranges![0]!.richesse).toBe(3);
  e = ok(S.ressortirMeuble(e, id, { x: o.x + 1, y: o.y + 2.6 })).etat;
  expect(richesse(e)).toBe(3);
  for (let i = 0; i < 48 && e.simulation!.ranges!.length; i++) e = S.avancer(e, 1);
  expect(e.simulation!.faits!.find((f) => f.id === id)!.sorti?.richesse).toBe(3);
  const lu = ouvrir(M.serialiser(e));
  expect([richesse(lu), lu.simulation!.faits!.find((f) => f.id === id)!.sorti?.richesse]).toEqual([3, 3]);
  // Ôté du plan, il revient en réserve tel qu'il était.
  const ote = { ...lu, meubles: lu.meubles.filter((m) => m.id !== id) };
  expect(S.aPlacer(ote).find((r) => r.id === id)?.richesse).toBe(3);
});

describe('une famille dont la maison a un étage', () => {
  const installee = (): EtatJeu => {
    const a = quandIlsAttendent(domaine().e);
    const { pre } = domaine();
    return jusqua(ok(S.installerFamille(a, 'famille-1', 'loue', { x: pre.x + 3, y: pre.y + 3, l: 12, h: Math.ceil(familles(a)[0]!.surface / 12) })).etat, (x) => familles(x)[0]!.etape === 'installee');
  };
  it('entière, elle se relit ; abîmé n’importe où, l’étage part ou se répare, et rien ne plante', () => {
    const e0 = installee();
    const bas = familles(e0)[0]!.maison!;
    const { coins, murs, salles, pieces } = JSON.parse(JSON.stringify(bas).replace(/famille-1\/([a-z]+)-/g, 'famille-1/$1-9')) as Required<PlanMaison>;
    const etage = { n: 1, coins, murs, salles, pieces, ouvertures: [] };
    const hauts = { etages: [etage], liaisons: [{ id: 'famille-1/liaison-1', forme: 'droit', x: 0, y: 0, angle: 0, de: 0, vers: 1, richesse: 3 }], lucarnes: [{ id: 'famille-1/lucarne-1', x: 0, y: 0, angle: 0, modele: 0 }] };
    const avec = (h: unknown): EtatJeu => {
      const b = JSON.parse(M.serialiser(e0)) as { simulation: { familles: { familles: { maison: object }[] } } };
      b.simulation.familles.familles[0]!.maison = { ...b.simulation.familles.familles[0]!.maison, ...(h as object) };
      return ouvrir(b);
    };
    expect(familles(avec(hauts))[0]!.maison).toEqual({ ...JSON.parse(JSON.stringify(bas)) as object, ...hauts });
    const chemins = (v: unknown, ici: (string | number)[] = []): (string | number)[][] => (typeof v !== 'object' || v === null ? [ici]
      : [...(ici.length ? [ici] : []), ...Object.entries(v).filter((_, i, l) => !Array.isArray(v) || i === 0 || i === l.length - 1).flatMap(([k, x]) => chemins(x, [...ici, k]))]);
    let vus = 0;
    for (const chemin of chemins(hauts)) for (const valeur of ['rien', null, [null], -1e9]) {
      const h = JSON.parse(JSON.stringify(hauts)) as Record<string | number, unknown>;
      (chemin.slice(0, -1).reduce((x, k) => x[k] as typeof h, h))[chemin.at(-1)!] = valeur;
      const e = avec(h);
      const dit = `${chemin.join('.')} = ${JSON.stringify(valeur)}`;
      const m = familles(e)[0]!.maison!;
      expect(m.pieces.map((p) => p.id), dit).toEqual(bas.pieces.map((p) => p.id));
      expect(() => { for (const n of M.niveauxDe(m)) { boiteMaison(M.planDuNiveau(m, n)!); M.tientDessus(m, n); } M.tousLesIds(S.avecFamilles(e)); }, dit).not.toThrow();
      vus++;
    }
    expect(vus).toBeGreaterThan(50);
  });
});

describe('une maison qui change de numéro garde son âge', () => {
  const soin = (x: Partial<SoinMaison>): SoinMaison => ({ id: 'maison-1', usure: 0.6, soin: 3, ...x });
  const sim = (...soins: SoinMaison[]): { demeures: EtatDemeures } => ({ demeures: { depuis: 0, soins, ruines: [] } });
  const maison = (id: string, ...pieces: string[]): PlanMaison => ({ id, pieces: pieces.map((p) => ({ id: p })) }) as unknown as PlanMaison;
  it('rachetée à une famille', () => {
    const s = sim(soin({ id: 'famille-1/maison', dit: 2 }));
    suivreSoin(s, 'famille-1/maison', maison('maison-12', 'piece-13'));
    expect(s.demeures.soins).toEqual([{ id: 'maison-12', usure: 0.6, soin: 3, dit: 2, pieces: ['piece-13'] }]);
  });
  it('rouverte puis refermée, ou coupée : reconnue à ses pièces ; une maison neuve reste neuve', () => {
    const s = sim(soin({}));
    accorderSoins(s, [maison('maison-1', 'piece-2', 'piece-3')]);
    expect(s.demeures.soins[0]!.pieces).toEqual(['piece-2', 'piece-3']);
    accorderSoins(s, [maison('maison-1', 'piece-2'), maison('maison-11', 'piece-3'), maison('maison-20', 'piece-21')]);
    expect(s.demeures.soins.map((x) => [x.id, x.usure])).toEqual([['maison-1', 0.6], ['maison-11', 0.6]]);
    const avant = s.demeures;
    accorderSoins(s, [maison('maison-1', 'piece-2'), maison('maison-11', 'piece-3')]);
    expect(s.demeures).toBe(avant);
  });
});
it('les lanternes entamées se relisent ; n’importe quoi est laissé', () => {
  expect(relireLanternes([{ id: 'a', reste: 2 }, { id: 'a', reste: 3 }, { id: 'b', reste: -1 }, null, 'x', { id: 'c', reste: 0 }])).toEqual([{ id: 'a', reste: 2 }, { id: 'c', reste: 0 }]);
  for (const v of [undefined, null, 'rien', [], {}]) expect(relireLanternes(v)).toBeUndefined();
});
