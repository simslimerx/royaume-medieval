import { beforeAll, describe, expect, it } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import { CAPACITES_MAISONS, MEUBLES, MEUBLES_MAISONS } from '../../src/donnees/meubles';
import { IDS_BIJOUX } from '../../src/donnees/recettes';
import type { IdRessource } from '../../src/donnees/ressources';
import { allumer, tresor, troisRangees } from '../../src/jeu/banc/reserves-pleines';
import { domaine } from '../../src/jeu/banc/domaine';
import { avecSim, batiTout } from '../../src/jeu/banc/ferme';
import type { EtatJeu } from '../../src/jeu/contrat';
import { ficheDe } from '../../src/jeu/interface/fiches';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { MINUTES_JOUR, quantite } from '../../src/simulation/monde';
import { PRET } from '../../src/simulation/donnees/prets';
import { oterMeuble } from '../../src/simulation/mobilier';
import { capaciteDe, capaciteIci, placePour } from '../../src/simulation/stocks';
import { commander } from '../../src/simulation/taches';
import { auCran, lireOr, reservesVues } from '../../src/simulation/tresors';

/** L'or que l'on voit est l'or que l'on a ; les bijoux d'un coffre sont les vrais ; et rien ne se perd ni ne se double. */
beforeAll(() => M.brancherCarte(generateur, climatPour));
const ok = <T extends { ok: boolean }>(r: T): Extract<T, { ok: true }> => { if (!r.ok) throw new Error((r as unknown as { raison: string }).raison); return r as Extract<T, { ok: true }>; };
const PRECIEUX: readonly IdRessource[] = [...IDS_BIJOUX, 'diamant', 'emeraude', 'lapis_lazuli'];
/** Bijoux et pierres, où qu'ils soient : rangés, à terre, ou dans les mains de quelqu'un. */
const joyaux = (e: EtatJeu): number => [...e.simulation!.stocks.map((s) => s.contenu), ...e.simulation!.personnes.map((p) => p.porte)].reduce((n, c) => n + PRECIEUX.reduce((k, r) => k + quantite(c, r), 0), 0);
const montre = (e: EtatJeu): number => { const o = lireOr(e); return [...o.par.values()].reduce((a, b) => a + b, 0) + o.surSoi; };
const dans = (e: EtatJeu, id: string): number => PRECIEUX.reduce((n, r) => n + quantite(e.simulation!.stocks.find((s) => s.objetId === id)?.contenu ?? {}, r), 0);

describe('les pièces', () => {
  it('à la pièce près, quel que soit ce que l’on a : les coffres, puis les sacs, puis le tas, puis soi', () => {
    const { e, coffres, sacs, tas } = tresor(0);
    const garde = (id: string): number => (MEUBLES[e.meubles.find((m) => m.id === id)!.type]!.capacite as { or: number }).or;
    const abri = coffres.reduce((n, c) => n + garde(c.id), 0);
    expect(S.lireTresor(e)!.abri).toBe(abri);
    for (const pieces of [0, 1, 49, 50, 51, 499, 500, 5000, 16199, 16200, 16201, 17700, 19200, 19201, 46050, 49200, 49201, 120000]) {
      const x = avecSim(e, { pieces: pieces + 0.4 }); const { par, surSoi } = lireOr(x);
      expect(montre(x)).toBe(pieces);
      // Ce que les coffres montrent est exactement ce que le prêteur ne peut pas prendre.
      expect(coffres.reduce((n, c) => n + par.get(c.id)!, 0)).toBe(Math.min(pieces, abri));
      expect(sacs.reduce((n, c) => n + par.get(c.id)!, 0)).toBe(Math.min(3000, Math.max(0, pieces - abri)));
      expect(par.get(tas.id)).toBe(Math.min(30000, Math.max(0, pieces - abri - 3000)));
      expect(surSoi).toBe(Math.max(0, pieces - abri - 33000));
    }
  });
  it('dépenser fait baisser le tas d’abord', () => {
    const { e, coffres, tas } = tresor(25000);
    const apres = avecSim(e, { pieces: 24000 });
    expect(lireOr(e).par.get(tas.id)! - lireOr(apres).par.get(tas.id)!).toBe(1000);
    for (const c of coffres) expect(lireOr(apres).par.get(c.id)).toBe(lireOr(e).par.get(c.id));
  });
  it('les crans du dessin : jamais vide tant qu’il y en a, jamais plein tant qu’il en manque', () => {
    expect([0, 1, 20, 3999, 4000, 9000].map((n) => auCran(n, 4000, 200))).toEqual([0, 20, 20, 3980, 4000, 4000]);
    let avant = -1; for (let n = 0; n <= 1500; n++) { const c = auCran(n, 1500, 200); expect(c).toBeGreaterThanOrEqual(avant); avant = c; }
  });
});

describe('ouvrir, déplacer, ranger, vendre', () => {
  it('« Ouvrir » et « Fermer » : il reste comme on l’a laissé, et rien ne bouge, même enregistré', () => {
    const { e, coffres } = tresor(5000, false); const id = coffres[4]!.id;
    expect(S.lireCoffre(e, id)).toMatchObject({ ouvert: false, pieces: 2800, garde: 4000, prises: 8, places: 8 });
    expect(reservesVues(e).get(id)).toEqual({});
    const a = ok(S.ouvrirCoffre(e, id)).etat;
    expect([a.simulation!.pieces, joyaux(a), dans(a, id)]).toEqual([5000, joyaux(e), 8]);
    expect(reservesVues(a).get(id)).toMatchObject({ ouvert: 1, pieces: 2800, garde: 4000, bijoux_couronne: 1, diamant: 1 });
    const r = M.deserialiser(M.serialiser(a)); if (!r.ok) throw new Error(r.raison);
    expect(r.etat.meubles.find((m) => m.id === id)!.ouvert).toBe(true);
    expect([dans(r.etat, id), joyaux(r.etat), Math.round(r.etat.simulation!.pieces)]).toEqual([8, joyaux(e), 5000]);
    const f = ok(S.ouvrirCoffre(a, id, false)).etat;
    expect(f.meubles.find((m) => m.id === id)).toEqual(e.meubles.find((m) => m.id === id));
    expect(S.ouvrirCoffre(e, e.meubles.find((m) => m.type === 'table_bois')!.id).ok).toBe(false);
  });
  it('un coffre posé d’avance avec un modèle ouvert reste ouvert ; on peut le fermer', () => {
    const { e, coffres } = tresor(5000, false); const id = coffres[3]!.id;
    const avant = { ...e, meubles: e.meubles.map((m) => (m.id === id ? { ...m, modele: 2 } : m)) };
    expect(S.lireCoffre(avant, id)!.ouvert).toBe(true);
    const f = ok(S.ouvrirCoffre(avant, id, false)).etat;
    expect([S.lireCoffre(f, id)!.ouvert, f.meubles.find((m) => m.id === id)!.modele]).toEqual([false, 0]);
  });
  it('déplacé, il garde ses bijoux ; rangé ou emporté, ils se retrouvent à terre ; et les pièces restent les mêmes', () => {
    const { e, coffres } = tresor(5000); const c = coffres[4]!; const n = joyaux(e);
    const d = S.avancer(ok(M.deplacerMeuble(e, c.id, { x: c.ou.x, y: c.ou.y - 1.5 })).etat, 0.05);
    expect([dans(d, c.id), joyaux(d), montre(d)]).toEqual([8, n, 5000]);
    const v = ok(commander(e, (m) => { expect(oterMeuble(m, c.id)).toBe(true); return undefined; })).etat;
    const apres = S.avancer(v, 0.05);
    expect([apres.meubles.some((m) => m.id === c.id), joyaux(apres), montre(apres), apres.simulation!.pieces]).toEqual([false, n, 5000, 5000]);
  });
});

it('la saisie : le prêteur prend l’or à découvert, jamais ce que gardent les coffres, ni les bijoux qu’ils tiennent', () => {
  const { e: e0, coffres } = tresor(20000); const abri = S.lireTresor(e0)!.abri;
  const s = e0.simulation!; const fin = s.pas;
  const pret = { id: 'pret-1', preteur: 'marchand' as const, capital: 30000, prete: 30000, courus: 0, maj: s.pas, fin: Math.floor(fin / MINUTES_JOUR) * MINUTES_JOUR, gages: [], delais: 0 };
  let e: EtatJeu = avecSim(e0, { prets: { liste: [pret], demandes: [], livre: { recu: 30000, rendu: 0 } } as never, roles: { ...s.roles!, depuis: -1e9 } });
  const avant = coffres.map((c) => dans(e, c.id));
  for (let h = 0; h < 26 && e.simulation!.prets!.liste.length; h++) e = S.avancer(e, 1);
  expect(e.simulation!.prets!.liste).toEqual([]);
  expect(Math.abs(e.simulation!.pieces - abri)).toBeLessThan(1);
  expect(coffres.map((c) => dans(e, c.id))).toEqual(avant);
  expect(coffres.reduce((n, c) => n + lireOr(e).par.get(c.id)!, 0)).toBe(Math.floor(e.simulation!.pieces));
  expect(PRET.heure).toBeLessThan(24);
});
it('un coffre en gage part, mais ses bijoux restent : posés à terre, cette saisie n’y touche pas ; ce qui traînait déjà, si', () => {
  const { e: e0, coffres } = tresor(0); const c = coffres[4]!; const s = e0.simulation!;
  const pret = { id: 'pret-1', preteur: 'marchand' as const, capital: 200000, prete: 200000, courus: 0, maj: s.pas, fin: Math.floor(s.pas / MINUTES_JOUR) * MINUTES_JOUR, gages: [{ genre: 'meuble' as const, id: c.id }], delais: 0 };
  let e: EtatJeu = avecSim(e0, { prets: { liste: [pret], demandes: [], livre: { recu: 200000, rendu: 0 } } as never, roles: { ...s.roles!, depuis: -1e9 }, stocks: [...s.stocks, { id: 'sol-essai', genre: 'sol' as const, x: c.ou.x + 9, y: c.ou.y + 9, contenu: { diamant: 2 } }] });
  const tenus = { ...e.simulation!.stocks.find((x) => x.objetId === c.id)!.contenu }; const avant = joyaux(e);
  expect(quantite(tenus, 'diamant')).toBe(1);
  for (let h = 0; h < 26 && e.simulation!.prets!.liste.length; h++) e = S.avancer(e, 1);
  expect([e.simulation!.prets!.liste.length, e.meubles.some((m) => m.id === c.id)]).toEqual([0, false]);
  // Les deux diamants qui traînaient sont partis ; les huit joyaux du coffre, non.
  expect(joyaux(e)).toBe(avant - 2);
});

it('un bijou porté au coffre y entre vraiment, un par un, jusqu’à la dernière place', () => {
  const { e: e0, coffres } = tresor(300); const c = coffres[3]!;
  const perso = e0.simulation!.personnes[0]!;
  let e: EtatJeu = avecSim(e0, { stocks: [...e0.simulation!.stocks.map((s) => (coffres.some((x) => x.id === s.objetId) ? { ...s, contenu: s.objetId === c.id ? { diamant: 2 } : s.contenu } : s)), { id: 'sol-essai', genre: 'sol' as const, x: perso.x + 1, y: perso.y, contenu: { bijoux_anneau_or: 3 } }] });
  const n = joyaux(e); const vers = e.simulation!.stocks.find((s) => s.objetId === c.id)!;
  expect(placePour(e, vers, 'bijoux_anneau_or')).toBe(2);
  expect(placePour(e, vers, 'pain')).toBe(0);
  const fiche = ficheDe(e, { meubleId: c.id }, {})!;
  const ligne = fiche.lignes.find((l) => l.id === 'bijou/bijoux_anneau_or')!;
  expect([fiche.avance!.texte.replace(/\s/g, ' '), ligne.sorte, fiche.lignes[0]!.bouton]).toEqual(['0 pièce sur 1 500', 'proposee', 'Fermer']);
  // Le petit menu garde ce nom tel quel : ni deux points, ni article à deviner.
  expect(ligne.nom.replace(/\s/g, ' ')).toBe('Ranger 1 anneau d’or');
  // « Ce bijou » ou « cette pierre » : la phrase s'accorde, pour une couronne comme pour une émeraude.
  for (const r of PRECIEUX) {
    const autre = avecSim(e, { stocks: e.simulation!.stocks.map((s) => (s.id === 'sol-essai' ? { ...s, contenu: { [r]: 1 } } : s)) });
    const dit = ficheDe(autre, { meubleId: c.id }, {})!.lignes.find((l) => l.id === `bijou/${r}`)!.detail;
    expect(dit, r).toBe(IDS_BIJOUX.includes(r as never) ? 'Il ira chercher ce bijou, et le posera dans le coffre.' : 'Il ira chercher cette pierre, et la posera dans le coffre.');
  }
  e = (ligne.ordre!(e) as { etat: EtatJeu }).etat;
  for (let k = 0; k < 40 && dans(e, c.id) < 3; k++) { e = S.avancer(e, 0.1); expect(joyaux(e)).toBeCloseTo(n, 9); }
  expect(dans(e, c.id)).toBeGreaterThanOrEqual(3);
  e = S.avancer(e, 12);
  expect(dans(e, c.id)).toBeLessThanOrEqual(4);
  expect(joyaux(e)).toBeCloseTo(n, 9);
});

describe('les réserves', () => {
  it('autant à l’écran que dans la réserve, ressource par ressource', () => {
    const { e, rangees } = troisRangees(); const vues = reservesVues(e);
    for (const q of rangees.flat()) {
      const { ouvert: _o, ...vu } = vues.get(q.id)!;
      expect(vu, q.type).toEqual(e.simulation!.stocks.find((s) => s.objetId === q.id)!.contenu);
      expect(Object.values(vu).reduce((a, b) => a + b, 0), q.type).toBe(Object.values(q.quoi).reduce((a, b) => a + b!, 0));
      expect(Object.values(q.quoi).reduce((a, b) => a + b!, 0), q.type).toBeLessThanOrEqual(capaciteIci(e, q.type)!.quantite);
    }
    for (const q of rangees[2]!) expect(Object.values(q.quoi).reduce((a, b) => a + b!, 0), q.type).toBe(capaciteIci(e, q.type)!.quantite);
  });
  it('une ancienne partie dont le tonneau est plein de seize : rien ne bouge, deux places de plus', () => {
    const d = domaine();
    let e = batiTout(ok(M.poserMeuble(d.e, { type: 'tonneau', point: { x: d.pre.x + 4, y: d.pre.y + 4 }, angle: 0 })).etat);
    e = S.avancer(e, 0.02); const id = e.meubles.at(-1)!.id;
    e = avecSim(e, { stocks: e.simulation!.stocks.map((s) => (s.objetId === id ? { ...s, contenu: { vin: 16 } } : s)) });
    const le = (x: EtatJeu) => x.simulation!.stocks.find((s) => s.objetId === id)!;
    expect([placePour(e, le(e), 'vin'), placePour(e, le(e), 'fruits')]).toEqual([0, 0]);
    const a = allumer(e);
    expect(le(a)).toEqual(le(e));
    expect([placePour(a, le(a), 'vin'), placePour(a, le(a), 'fruits')]).toEqual([2, 2]);
    expect(S.stocks(a).find((s) => s.objetId === id)!.capacite).toBe(18);
  });
  it('allumé, la commode garde aussi les bougies ; éteint, elle les refuse comme avant', () => {
    const d = domaine();
    const e = S.avancer(batiTout(ok(M.poserMeuble(d.e, { type: 'commode', point: { x: d.pre.x + 4, y: d.pre.y + 4 }, angle: 0 })).etat), 0.02); const id = e.meubles.at(-1)!.id;
    const place = (x: EtatJeu, r: IdRessource): number => placePour(x, x.simulation!.stocks.find((s) => s.objetId === id)!, r);
    expect([place(e, 'bougies'), place(e, 'tissu')]).toEqual([0, 60]);
    const a = allumer(e);
    expect([place(a, 'bougies'), place(a, 'tissu'), place(a, 'pain')]).toEqual([60, 60, 0]);
  });
  it('éteint, rien n’existe : ni places de plus, ni coffres qui s’ouvrent, ni meubles neufs proposés', () => {
    const { e, pre } = domaine();
    expect(e.simulation!.demeures).toBeUndefined();
    expect([capaciteIci(e, 'tonneau')!.quantite, capaciteIci(e, 'caisse')!.quantite, capaciteIci(e, 'coffre_serrure')]).toEqual([16, 20, null]);
    for (const t of Object.keys(CAPACITES_MAISONS)) expect(capaciteIci(e, t)).toBe(capaciteDe(t));
    expect(reservesVues(e).size).toBe(0);
    for (const t of MEUBLES_MAISONS) expect(S.estOffert(e, `meuble/${t}`)).toEqual({ visible: false, permis: false });
    const c = batiTout(ok(M.poserMeuble(e, { type: 'coffre_serrure', point: { x: pre.x + 4, y: pre.y + 4 }, angle: 0 })).etat); const id = c.meubles.at(-1)!.id;
    expect([S.ouvrirCoffre(c, id).ok, S.lireCoffre(c, id)]).toEqual([false, null]);
    expect(S.avancer(c, 0.05).simulation!.stocks.some((s) => s.objetId === id)).toBe(false);
  });
});
