import { createHash } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { enregistrerOmbre } from '../../src/jeu/moteur/enregistreur';
import { CAPACITES_MAISONS, MEUBLES, MEUBLES_MAISONS } from '../../src/donnees/meubles';
import type { ObjetScene } from '../../src/rendu/contrat';
import { envPourHeure } from '../../src/rendu/env';
import { creerMeuble } from '../../src/rendu/meubles';
import { placesJoyaux } from '../../src/rendu/meubles/coffres-pleins';
import { PLACES_LINGOTS, lingotsEnCroix } from '../../src/rendu/meubles/or-par-terre';
import { CROCHETS, type PlaceVue, type Stock, placesCaisse, placesCasier, placesCoffre, placesFromages, placesPanier, placesPendues } from '../../src/rendu/meubles/reserves-pleines';
import { PLEIN_PETIT, PLEIN_TONNEAU, dansLeTonneau } from '../../src/rendu/meubles/tonneaux';
import { poserFauxNavigateur, relever } from './faux-contexte';

/** Les réserves que l'on voit : de vide à plein, un par un, autant à l'écran que dans la réserve. */
beforeAll(() => poserFauxNavigateur((nom, valeur) => vi.stubGlobal(nom, valeur)));
afterAll(() => void vi.unstubAllGlobals());
const JOUR = envPourHeure(13, { pxParM: 100 });
const peindre = (type: string, stock: Stock | undefined, modele = 0): { gestes: string[]; points: [number, number][] } => {
  const l = creerMeuble(type, 0, 0, 0, { graine: 4, modele, ...(stock && { stock }) }).map((o: ObjetScene) => relever((c) => o.dessiner(c, JOUR)));
  return { gestes: l.flatMap((x) => x.gestes), points: l.flatMap((x) => x.points) };
};
const capacite = (type: string): number => (CAPACITES_MAISONS[type] ?? (MEUBLES[type]!.capacite as { quantite: number })).quantite;
const pendues = (sorte: 'barre' | 'couronne' | 'cordes', type: string) => (s: Stock): PlaceVue[] => placesPendues(sorte, s, MEUBLES[type]!.l, MEUBLES[type]!.h);
const tonneau = (places: number) => (s: Stock): unknown[] => { const x = dansLeTonneau(s, places); return [...x.morceaux, ...Array.from({ length: x.doses }, () => 0)]; };
/** Chaque meuble, ce que l'on y met, et ses places. */
const CAS: readonly (readonly [string, string, (s: Stock) => readonly unknown[]])[] = [
  ['casier_vin', 'vin_bouteille', placesCasier], ['barre_viande', 'viande', pendues('barre', 'barre_viande')], ['couronne_viande', 'poisson_fume', pendues('couronne', 'couronne_viande')], ['cordes_viande', 'viande', pendues('cordes', 'cordes_viande')],
  ['tonneau', 'poisson', tonneau(PLEIN_PETIT)], ['tonneau_gros', 'viande', tonneau(PLEIN_TONNEAU)], ['tonneau_gros', 'fruits', tonneau(PLEIN_TONNEAU)], ['tonneau_robinet', 'vin', tonneau(PLEIN_TONNEAU)], ['tonneau', 'biere', tonneau(PLEIN_PETIT)],
  ['caisse', 'legumes', (s) => placesCaisse(s, 0.7, 0.7)], ['caisse', 'oeufs', (s) => placesCaisse(s, 0.7, 0.7)], ['panier', 'fruits', (s) => placesPanier(s, 0.23)], ['table_fromages', 'fromage', placesFromages],
];
describe.each(CAS)('%s, avec %s', (type, r, places) => {
  const plein = capacite(type);
  it('de zéro à plein, un par un : autant à l’écran que dedans, et jamais deux fois la même image', () => {
    let avant = '';
    for (let n = 0; n <= plein; n++) {
      const stock = n ? { [r]: n } : {};
      expect(places(stock)).toHaveLength(n);
      const image = peindre(type, stock).gestes.join();
      expect(image === avant, `${n}`).toBe(false);
      avant = image;
    }
    // Jamais plus que de places ; une fraction se voit encore, comme une unité.
    expect(places({ [r]: plein + 3 })).toHaveLength(plein);
    expect(places({ [r]: 0.4 })).toHaveLength(1);
  });
  it('chaque chose a sa place, et reste sur le meuble', () => {
    const l = places({ [r]: plein }).filter((x): x is PlaceVue => typeof x === 'object');
    expect(new Set(l.map((q) => `${q.x.toFixed(4)},${q.y.toFixed(4)},${q.couche}`)).size).toBe(l.length);
    // Le casier se place dans son propre repère, un tonneau en rayons de son bord.
    const [x, y] = type === 'casier_vin' ? [1.03, 0.41] : type.startsWith('tonneau') ? [0.82, 0.82] : [MEUBLES[type]!.l / 2, MEUBLES[type]!.h / 2];
    for (const q of l) { expect(Math.abs(q.x)).toBeLessThan(x); expect(Math.abs(q.y)).toBeLessThan(y); }
  });
});
it('deux sortes mêlées se voient toutes les deux, et leur somme est la bonne', () => {
  expect(placesCasier({ vin: 5, vin_bouteille: 7 }).map((q) => q.quoi).sort()).toEqual([...Array(5).fill('vin'), ...Array(7).fill('vin_bouteille')]);
  const t = dansLeTonneau({ vin: 6, poisson: 4, sel: 2 }, PLEIN_PETIT);
  expect([t.liquide, t.doses, t.morceaux.length]).toEqual(['vin', 6, 6]);
});
it('la maie : le grain monte à chaque mesure, et deux grains se distinguent', () => {
  const vues = Array.from({ length: 81 }, (_, n) => peindre('coffre_grain', n ? { ble: n } : {}).gestes.join());
  expect(new Set(vues).size).toBe(81);
  expect(peindre('coffre_grain', { ble: 30, riz: 10 }).gestes.join()).not.toBe(peindre('coffre_grain', { ble: 40 }).gestes.join());
});
it('le coffre à vêtements : fermé, son dessin d’avant ; ouvert, une étoffe par unité', () => {
  expect(peindre('coffre', {}).gestes).toEqual(peindre('coffre', undefined).gestes);
  const vues = Array.from({ length: 25 }, (_, n) => { expect(placesCoffre(n ? { tissu: n } : {}, 0.7, 0.3)).toHaveLength(n); return peindre('coffre', { ouvert: 1, ...(n && { tissu: n }) }).gestes.join(); });
  expect(new Set(vues).size).toBe(25);
});

describe('les coffres d’argent', () => {
  const COFFRES = Object.keys(MEUBLES).filter((t) => MEUBLES[t]!.categorie === 'tresor');
  it('chacun a ses places à part, de plus en plus', () => {
    const l = COFFRES.sort((a, b) => MEUBLES[a]!.niveau - MEUBLES[b]!.niveau).map((t) => CAPACITES_MAISONS[t]!.quantite);
    expect(l).toEqual([1, 2, 3, 4, 8, 13, 16, 20, 30]);
  });
  it.each(COFFRES)('%s : fermé on ne voit rien ; ouvert, l’or monte et chaque bijou se voit', (type) => {
    const garde = (MEUBLES[type]!.capacite as { or: number }).or; const places = CAPACITES_MAISONS[type]!.quantite;
    const ouvert = (part: number, bijoux: Stock = {}): string => peindre(type, { ...bijoux, pieces: Math.round(garde * part), garde, places, ouvert: 1 }).gestes.join();
    const ferme = peindre(type, {}).gestes.join();
    const niveaux = [0, 0.02, 0.1, 0.3, 0.6, 0.97, 1].map((p) => ouvert(p));
    expect(new Set([ferme, ...niveaux]).size).toBe(niveaux.length + 1);
    // Un par un, le même or : chaque bijou de plus change l'image, et aucun ne se montre en trop.
    let avant = ouvert(0.5);
    for (let n = 1; n <= places; n++) {
      const stock = { bijoux_argent: Math.ceil(n / 2), diamant: Math.floor(n / 2) };
      const l = placesJoyaux({ ...stock, pieces: 3, garde, places, ouvert: 1 }, places, { x: 0, y: 0, l: 0.7, h: 0.3 });
      expect(l.map((q) => q.quoi).sort()).toEqual([...Array(Math.ceil(n / 2)).fill('bijoux_argent'), ...Array(Math.floor(n / 2)).fill('diamant')]);
      expect(new Set(l.map((q) => `${q.x.toFixed(3)},${q.y.toFixed(3)}`)).size).toBe(n);
      const vu = ouvert(0.5, stock); expect(vu === avant).toBe(false); avant = vu;
    }
  });
});
describe('l’or à découvert', () => {
  it('le tas grossit, et s’étale', () => {
    const large = (n: number): number => Math.max(...peindre('tas_or', { pieces: n }).points.map(([x]) => x));
    const l = [500, 5000, 30000].map(large);
    expect(l[0]!).toBeLessThan(l[1]!); expect(l[1]!).toBeLessThan(l[2]!);
    expect(l[2]!).toBeLessThan(MEUBLES['tas_or']!.l / 2 + 0.3);
    expect(peindre('tas_or', { pieces: 0 }).gestes.length).toBeLessThan(6);
  });
  it('le sac se remplit ; trente lingots se croisent sur trois couches', () => {
    expect(new Set([0, 400, 1500].map((pieces) => peindre('sac_pieces', { pieces }).gestes.join())).size).toBe(3);
    expect(PLACES_LINGOTS).toHaveLength(30);
    const n = Array.from({ length: 31 }, (_, i) => relever((c) => lingotsEnCroix(c, i)).gestes.length);
    for (let i = 1; i <= 30; i++) expect(n[i]!).toBeGreaterThan(n[i - 1]!);
  });
});
/** Relevées sur la version en ligne v6.045 (a8659871) : chaque modèle, sans part dite, vide, à moitié et plein. */
const EN_LIGNE: Readonly<Record<string, string>> = { tonneau: '91526b45165f', casier_vin: '461e2650cd1a', caisse: 'e20fae755eea', coffre_grain: '8d5a03e8fe1c', panier: '0399b8a5275c', coffre: '1694cdaf7b80', pot_cache: '318188030e17', bourse_cuir: '9755830e18a7', cassette: '9c495b03289e', coffre_serrure: '2d3157ffd521', coffre_cloute: 'c0bbaf446d9e', coffre_fort: '902a94a7764e', coffre_fort_scelle: '06153dbdf93b', armoire_forte: 'a2427749ee26', tresor_royal: '03be57e515c5' };
it.each(Object.entries(EN_LIGNE))('éteint, %s se peint exactement comme en ligne', (type, empreinte) => {
  const h = createHash('sha256');
  for (let modele = 0; modele < MEUBLES[type]!.modeles.length; modele++) for (const plein of [undefined, 0, 0.5, 1]) for (const o of creerMeuble(type, 0, 0, 0, { graine: 4, modele, ...(plein !== undefined && { plein }) })) h.update(relever((c) => o.dessiner(c, JOUR)).gestes.join());
  expect(h.digest('hex').slice(0, 12)).toBe(empreinte);
});
it('chaque chose qu’un meuble accepte a son propre dessin : jamais une barre en légume, ni un diamant en linge', () => {
  for (const [type, aussi, ouvert] of [['caisse', ['fer', 'cuivre', 'etain', 'plomb', 'bronze', 'acier'], {}], ['coffre', [], { ouvert: 1 }], ['panier', [], {}]] as const) {
    const r = [...(CAPACITES_MAISONS[type] ?? (MEUBLES[type]!.capacite as { ressources: readonly string[] })).ressources, ...aussi];
    const vues = new Map(r.map((x) => [x, peindre(type, { [x]: 3, ...ouvert }).gestes.join()]));
    expect(new Set(vues.values()).size, type).toBe(r.length);
  }
});
it('les trois modèles du tonneau ne se confondent pas', () => expect(new Set([0, 1, 2].map((m) => peindre('tonneau', { vin: 5 }, m).gestes.join())).size).toBe(3));
it('allumés, les meubles neufs se montrent garnis au catalogue', () => {
  for (const type of MEUBLES_MAISONS) { expect(peindre(type, undefined).gestes.length, type).toBeGreaterThan(peindre(type, {}).gestes.length); expect(enregistrerOmbre(creerMeuble(type, 0, 0, 0, { graine: 4 }), JOUR).maillage?.sommets.every(Number.isFinite) ?? true).toBe(true); }
  expect(CROCHETS).toBe(12);
});
