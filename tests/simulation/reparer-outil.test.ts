import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { avecSim, engager } from '../../src/jeu/banc/ferme';
import * as S from '../../src/simulation';
import { IDS_OUTILS, type IdOutil, QUALITES } from '../../src/simulation/donnees/outils';
import type { OutilReel } from '../../src/simulation/outils-etat';
import { avec, brancher, designerProche, ok, refus } from './joueur';
import { verifierComptes } from './verifier';

/** « Réparer », demandé au personnage du joueur : quoi qu'il arrive à l'outil entre-temps, il n'en apparaît ni n'en disparaît aucun. */
brancher();
const COLIN = 'colin';
const DUREE = QUALITES.fer.duree;
const personne = (e: EtatJeu, id: string): S.Personne => e.simulation!.personnes.find((p) => p.id === id)!;
const liste = (e: EtatJeu): readonly OutilReel[] => e.simulation!.outils!.liste;
/** Tous les outils du pays, par terre, rangés ou dans des bras. */
const compter = (e: EtatJeu): number => [...e.simulation!.stocks.map((s) => s.contenu), ...e.simulation!.personnes.map((p) => p.porte)].reduce((n, c) => n + (c.outils ?? 0), 0);
/** Ce pays n'a que ces outils-là, tous par terre près du joueur, ou tous dans les bras de quelqu'un. */
function pays(l: readonly (Partial<OutilReel> & { outil: IdOutil })[], tient?: string): { e: EtatJeu; arbre: string } {
  const { e: e0, d } = avec();
  const cible = designerProche(engager(ok(S.activerOutils(e0)).etat, 'bucheron', { x: d.x + 2, y: d.y }, COLIN), 'arbre', 'abattre');
  const s = cible.e.simulation!;
  const sansOutils = (c: S.Contenu): S.Contenu => { const { outils: _, ...reste } = c; return reste; };
  const e = avecSim(cible.e, {
    stocks: [...s.stocks.map((x) => ({ ...x, contenu: sansOutils(x.contenu) })), ...(tient ? [] : [{ id: 'tas-900', genre: 'sol' as const, x: d.x + 1, y: d.y + 1, contenu: { outils: l.length } }])],
    personnes: s.personnes.map((p) => ({ ...p, porte: { ...sansOutils(p.porte), ...(p.id === tient && { outils: l.length }) } })),
    outils: { ...s.outils!, commandes: [], liste: l.map((o, i) => ({ id: `o-${i}`, qualite: 'fer' as const, usure: 0, reparations: 0, ...o })) },
  });
  // Le livre des comptes repart de ce pays-là.
  const depart: Record<string, number> = {};
  for (const c of [...e.simulation!.stocks.map((x) => x.contenu), ...e.simulation!.personnes.map((p) => p.porte)]) for (const [r, q] of Object.entries(c)) depart[r] = (depart[r] ?? 0) + q!;
  const vide = Object.fromEntries(Object.keys(s.bilan).map((k) => [k, {}])) as unknown as S.Simulation['bilan'];
  return { e: avecSim(e, { bilan: { ...s.bilan, ...vide, depart } }), arbre: cible.s.id };
}
const autres = (sauf: IdOutil): { outil: IdOutil }[] => IDS_OUTILS.filter((o) => o !== sauf).map((outil) => ({ outil }));
/** Minute par minute, jusqu'à `fin` : le registre, les tas et le livre disent toujours la même chose. */
function suivre(e: EtatJeu, fin: (e: EtatJeu) => boolean, heures = 24): EtatJeu {
  for (let i = 0; i < 60 * heures && !fin(e); i++) {
    e = S.avancer(e, 1 / 60);
    verifierComptes(e, `minute ${i}`);
    expect(compter(e), `minute ${i}`).toBeCloseTo(liste(e).length, 6);
  }
  expect(fin(e)).toBe(true);
  return e;
}
const demande = (e: EtatJeu): boolean => personne(e, S.ID_JOUEUR).ordres.some((o) => o.cle === 'n:o-0');

describe('« Réparer » : jamais d’outil créé ni perdu', () => {
  it('l’outil casse pendant qu’on le répare : l’ordre s’en va, et il n’est ni réparé ni remplacé', () => {
    const { e: e0, arbre } = pays([{ outil: 'hache', usure: DUREE - 0.3 }, ...autres('hache')]);
    let e = ok(S.reparerOutil(e0, 'o-0')).etat;
    e = suivre(e, (x) => (x.simulation!.outils!.entretien?.fait ?? 0) > 0);
    // Colin, à qui elle est, s'en sert au même moment.
    e = ok(S.donnerOutil(e, 'o-0', COLIN)).etat;
    e = ok(S.ordonner(e, COLIN, { genre: 'abattre', sauvageId: arbre })).etat;
    e = avecSim(e, { personnes: e.simulation!.personnes.map((p) => (p.id === COLIN ? { ...p, ordres: p.ordres.map((o) => ({ ...o, transmis: true })) } : p)), outils: { ...e.simulation!.outils!, liste: liste(e).map((o) => (o.id === 'o-0' ? { ...o, usure: DUREE - 1e-4 } : o)) } });
    e = suivre(e, (x) => (x.simulation!.bilan.use.outils ?? 0) > 0);
    expect(e.simulation!.bilan.use.outils).toBe(1);
    expect(liste(e).some((o) => o.outil === 'hache')).toBe(false);
    e = suivre(e, (x) => !demande(x), 6);
    expect([liste(e).length, compter(e), e.simulation!.bilan.fabrique.outils ?? 0]).toEqual([IDS_OUTILS.length - 1, IDS_OUTILS.length - 1, 0]);
  }, 60_000);

  it('l’outil unique est dans les bras d’un autre : il y reste, réparé une fois', () => {
    const { e: e0 } = pays([{ outil: 'hache', usure: DUREE * 0.85 }], COLIN);
    const e = suivre(ok(S.reparerOutil(e0, 'o-0')).etat, (x) => !demande(x));
    expect(liste(e)).toHaveLength(1);
    expect(liste(e)[0]).toMatchObject({ id: 'o-0', reparations: 1 });
    expect([compter(e), e.simulation!.bilan.use.outils ?? 0, e.simulation!.bilan.fabrique.outils ?? 0]).toEqual([1, 0, 0]);
  }, 60_000);

  it('l’outil a disparu : on le refuse ; s’il disparaît après la demande, l’ordre s’en va seul', () => {
    const { e: e0 } = pays([{ outil: 'hache', usure: DUREE * 0.85 }, ...autres('hache')]);
    const ote = (x: EtatJeu): EtatJeu => {
      const s = x.simulation!;
      const i = s.stocks.findIndex((t) => (t.contenu.outils ?? 0) >= 1);
      return avecSim(x, { outils: { ...s.outils!, liste: s.outils!.liste.filter((o) => o.id !== 'o-0') }, bilan: { ...s.bilan, use: { ...s.bilan.use, outils: 1 } }, stocks: s.stocks.map((t, k) => (k === i ? { ...t, contenu: { ...t.contenu, outils: t.contenu.outils! - 1 } } : t)) });
    };
    expect(refus(S.reparerOutil(ote(e0), 'o-0'))).toBe('Cet outil n’est plus là.');
    const e = suivre(ote(ok(S.reparerOutil(e0, 'o-0')).etat), (x) => !demande(x), 6);
    expect([liste(e).length, compter(e)]).toEqual([IDS_OUTILS.length - 1, IDS_OUTILS.length - 1]);
  }, 60_000);

  it('sans aucune matière dans le pays : réparer n’en demande pas, et n’en prend pas', () => {
    const { e: e0 } = pays([{ outil: 'hache', usure: DUREE * 0.85 }, ...autres('hache')]);
    const s = e0.simulation!;
    const nu = avecSim(e0, { stocks: s.stocks.map((x) => ({ ...x, contenu: x.contenu.outils ? { outils: x.contenu.outils } : {} })), personnes: s.personnes.map((p) => ({ ...p, porte: {} })), bilan: { ...s.bilan, depart: { outils: IDS_OUTILS.length } } });
    const e = suivre(ok(S.reparerOutil(nu, 'o-0')).etat, (x) => liste(x)[0]!.reparations > 0);
    expect(e.simulation!.bilan.utilise).toEqual({});
    expect([liste(e).length, compter(e)]).toEqual([IDS_OUTILS.length, IDS_OUTILS.length]);
  }, 60_000);

  it('demandé deux fois de suite : un seul ordre, une seule réparation', () => {
    const { e: e0 } = pays([{ outil: 'hache', usure: DUREE * 0.85 }, ...autres('hache')]);
    const deux = ok(S.reparerOutil(ok(S.reparerOutil(e0, 'o-0')).etat, 'o-0')).etat;
    expect(personne(deux, S.ID_JOUEUR).ordres.filter((o) => o.cle === 'n:o-0')).toHaveLength(1);
    expect(liste(suivre(deux, (x) => !demande(x)))[0]!.reparations).toBe(1);
  }, 60_000);

  it('une partie d’avant, où il était coupé en deux : il se recolle à l’ouverture, l’ordre reste, et il se répare entier', () => {
    const { e: e0, arbre } = pays([{ outil: 'hache', usure: DUREE * 0.85 }]);
    const s = e0.simulation!;
    const coupe = avecSim(ok(S.reparerOutil(e0, 'o-0')).etat, { stocks: s.stocks.map((x) => (x.id === 'tas-900' ? { ...x, contenu: { outils: 0.51 } } : x)), personnes: ok(S.reparerOutil(e0, 'o-0')).etat.simulation!.personnes.map((p) => (p.id === COLIN ? { ...p, porte: { ...p.porte, outils: 0.49 } } : p)) });
    const recolle = ok(S.recollerOutils(coupe)).etat;
    expect([demande(recolle), compter(recolle), recolle.simulation!.stocks.filter((x) => x.contenu.outils).map((x) => x.contenu.outils)]).toEqual([true, 1, [1]]);
    let e = suivre(recolle, (x) => !demande(x));
    expect(liste(e)).toMatchObject([{ id: 'o-0', reparations: 1 }]);
    // Puis il casse, entier, et il n'en reste rien.
    e = avecSim(e, { outils: { ...e.simulation!.outils!, liste: liste(e).map((o) => ({ ...o, reparations: 99, usure: DUREE - 1e-4 })) } });
    e = suivre(ok(S.ordonner(e, S.ID_JOUEUR, { genre: 'abattre', sauvageId: arbre })).etat, (x) => (x.simulation!.bilan.use.outils ?? 0) > 0);
    expect([liste(e).length, compter(e), e.simulation!.bilan.use.outils]).toEqual([0, 0, 1]);
  }, 60_000);
});
