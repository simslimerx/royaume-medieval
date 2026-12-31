import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { coutRessource } from '../../src/economie';
import { lireSimulation } from '../../src/simulation/sauvegarde';
import { tracerPiece } from '../modele/outils';
import { EMPRISE_HALTE, PLACE_CLIENT, PLACE_MARCHAND } from '../../src/rendu/chantiers';
import { HALTE } from '../../src/simulation/donnees/commerce';
import { avecAccueil as avec, brancher, jours, ok, phrases, pret, proches, refus, vivresDAvant } from './joueur';
import { verifierComptes } from './verifier';

brancher();
const relu = (e: EtatJeu) => lireSimulation(JSON.parse(JSON.stringify(e.simulation)))!;
const marchand = (e: EtatJeu) => e.simulation!.personnes.find((p) => p.etal);
/** Avance d'heure en heure jusqu'à ce que son étal soit ouvert. */
function ouvert(): EtatJeu {
  let e = jours(avec().e, 2);
  for (let h = 0; h < 40 && marchand(e)?.etal?.etape !== 'tenir'; h++) e = S.avancer(e, 1);
  expect(marchand(e)?.etal?.etape).toBe('tenir');
  return e;
}

it('la place de sa halte est celle du dessin', () => {
  expect(HALTE.emprise).toEqual(EMPRISE_HALTE);
  expect(PLACE_MARCHAND).toMatchObject(HALTE.marchand);
  expect(PLACE_CLIENT).toMatchObject(HALTE.client);
});

describe('le marchand ambulant', { timeout: 60000 }, () => {
  it('passe les jours 4 et 10 du printemps, de l’été et de l’automne, jamais l’hiver', () => {
    const vus: number[] = [];
    for (let j = 0; j < 48; j++) if (S.prochainPassage(j).dans === 0) vus.push(j);
    expect(vus).toEqual([3, 9, 15, 21, 29, 35]);
    expect(S.prochainPassage(3 + 18 / 24)).toEqual({ jour: 9, dans: 6 });
  });

  it('prévient la veille, arrive à pied, tient son étal jusqu’au soir et repart', () => {
    let e = jours(avec().e, 2);
    expect(phrases(e)).toContain('Le marchand passe demain : prépare ce que tu veux vendre.');
    expect(S.lireCommerce(e)).toMatchObject({ dans: 1, la: false, date: 'Printemps, jour 4', bourse: 120, acheter: [] });
    e = ouvert();
    expect(e.horloge.heure).toBeLessThan(13);
    expect(S.gens(e).find((g) => g.etal)).toMatchObject({ statut: 'libre', etal: 'tenir', phrase: 'Tient son étal', metier: 'Marchand' });
    expect(phrases(e)).toContain('Le marchand est là jusqu’à 17 h : va le voir pour vendre et acheter.');
    expect(relu(e)).toEqual(e.simulation);
    e = S.avancer(e, 18 - e.horloge.heure);
    expect(marchand(e)!.etal!.etape).toBe('repartir');
    e = jours(e, 1);
    expect(marchand(e)).toBeUndefined();
    expect(S.lireCommerce(e)!.dans).toBeGreaterThan(3);
  });

  it('s’installe sur une place libre ; on va jusqu’à sa toile ; bâtie, il la quitte', () => {
    let e = ouvert();
    const g = S.gens(e).find((x) => x.etal)!;
    const c = g.halte!;
    expect(Math.hypot(g.x - c.x - PLACE_MARCHAND.x, g.y - c.y - PLACE_MARCHAND.y)).toBeLessThan(0.5);
    expect(e.exterieurs.filter((o) => o.x > c.x - 2.1 && o.x < c.x + 2.7 && o.y > c.y - 2.8 && o.y < c.y + 2)).toEqual([]);
    e = S.avancer(ok(S.ordonner(e, S.ID_JOUEUR, { genre: 'prevenir', personneId: g.id })).etat, 1);
    const lui = e.simulation!.personnes[0]!;
    expect(Math.hypot(lui.x - c.x - PLACE_CLIENT.x, lui.y - c.y - PLACE_CLIENT.y)).toBeLessThan(1.3);
    expect(lui.refus).toBeUndefined();
    const encombre = pret(ok(M.poserExterieur(e, { type: 'hutte_branches', point: { x: c.x - 1, y: c.y - 1.4 } })).etat);
    expect(S.gens(S.avancer(encombre, 0.5)).find((x) => x.etal)!.halte).toBeUndefined();
  });

  it('achète aux trois quarts, vend un quart plus cher, et tout se retrouve dans les comptes', () => {
    const e = ouvert();
    const v = S.lireCommerce(e)!;
    expect(v.raison).toBeUndefined();
    const bois = v.vendre.find((x) => x.ressource === 'bois')!;
    expect(bois.prix).toBeCloseTo(coutRessource('bois') * 0.75, 6);
    const [o] = v.acheter;
    expect(o!.prix).toBeCloseTo(coutRessource(o!.ressource) * 1.25, 6);
    const { recu, paye } = S.compter({ bois: 5 }, { [o!.ressource]: 1 });
    const f = ok(S.echanger(e, { bois: 5 }, { [o!.ressource]: 1 })).etat;
    expect(S.pieces(f)).toBe(S.pieces(e) + recu - paye);
    expect(S.quantiteDe(f, 'bois')).toBeCloseTo(S.quantiteDe(e, 'bois') - 5, 6);
    expect(S.quantiteDe(f, o!.ressource)).toBeCloseTo(S.quantiteDe(e, o!.ressource) + 1, 6);
    expect(S.lireCommerce(f)).toMatchObject({ bourse: 120 + paye - recu, achetes: { bois: 5 } });
    expect(relu(f)).toEqual(f.simulation);
    verifierComptes(jours(f, 1));
  });

  it('au-delà de vingt, moitié prix, même en plusieurs fois', () => {
    expect(S.recette('bois', 30)).toBeCloseTo(S.prixAchat('bois') * 25, 6);
    expect(S.recette('bois', 10, 20)).toBeCloseTo(S.prixAchat('bois') * 5, 6);
    expect(S.compter({}, {})).toEqual({ recu: 0, paye: 0 });
  });

  it('refuse, avec sa raison, ce qui ne se peut pas ; et prévient quand la vente entame trop la nourriture', () => {
    const e = vivresDAvant(ouvert());
    expect(refus(S.echanger(jours(e, 2), { bois: 1 }, {}))).toBe('Le marchand n’est pas là.');
    expect(refus(S.echanger(e, {}, {}))).toBe('Choisis ce que tu échanges.');
    expect(refus(S.echanger(e, { bois: 999 }, {}))).toMatch(/^Tu n’as plus assez/);
    expect(refus(S.echanger({ ...e, simulation: { ...e.simulation!, pieces: 0 } }, {}, { [S.lireCommerce(e)!.acheter[0]!.ressource]: 1 }))).toMatch(/^Il te manque \d+ pièces\.$/);
    const loin = { ...e, simulation: { ...e.simulation!, personnes: e.simulation!.personnes.map((p) => (p.id === S.ID_JOUEUR ? { ...p, x: p.x + 40 } : p)) } };
    expect(S.lireCommerce(loin)!.raison).toBe('Approche-toi du marchand.');
    expect(refus(S.echanger(loin, { bois: 1 }, {}))).toBe('Approche-toi du marchand.');
    const pain = Math.floor(S.lireCommerce(e)!.vendre.find((x) => x.ressource === 'pain')!.quantite);
    expect(S.nourritureApres(e, { pain }, {})).toBeLessThan(6);
    expect(ok(S.echanger(e, { pain }, {})).avis).toMatch(/^Attention : il te reste \d+ jours? à manger\.$/);
  });
});

it('un passage sans porte, compté autrefois comme une porte de planches, ne rouvre pas de chantier', () => {
  const { e: e0, d } = avec();
  const [x, y] = [d.x + 12, d.y + 12];
  let e = ok(tracerPiece(e0, { x, y }, { x: x + 5, y: y + 4 })).etat;
  e = pret(ok(M.poserOuvertureAuPoint(e, 'porte', { x: x + 2.5, y: y + 4 }, 1, undefined, undefined, true)).etat);
  const cle = 'portes/porte/passage';
  expect(e.simulation!.batis![0]!.postes[cle]).toBe(1);
  const vieux: EtatJeu = { ...e, simulation: { ...e.simulation!, batis: e.simulation!.batis!.map((b) => ({ ...b, postes: Object.fromEntries(Object.entries(b.postes).map(([k, q]) => [k === cle ? 'portes/porte/porte_planches' : k, q])) })) } };
  const r = M.deserialiser(M.serialiser(vieux));
  if (!r.ok) throw new Error(r.raison);
  expect(S.chantiers(r.etat)).toEqual([]);
  const suite = S.avancer(r.etat, 9);
  expect(S.chantiers(suite)).toEqual([]);
  expect(suite.simulation!.batis![0]!.postes).toEqual(e.simulation!.batis![0]!.postes);
  expect(suite.simulation!.bilan.rendu).toEqual({});
});

it('une zone donnée au doigt : du centre au bord, avec ce qu’il y a à y faire', () => {
  const { e: e0 } = avec();
  const s = proches(e0, 'arbre', 1)[0]!;
  const e = ok(M.agrandirTerrain(e0, M.casesDuPinceau(e0, [{ x: M.carteDe(e0)!.depart.x + 20, y: M.carteDe(e0)!.depart.y + 20 }, s], 6))).etat;
  expect(S.zoneAuDoigt(s, { x: s.x + 12, y: s.y })).toEqual({ x: s.x, y: s.y, rayon: 12 });
  expect(S.zoneAuDoigt(s, s).rayon).toBe(5);
  expect(S.zoneAuDoigt(s, { x: s.x + 500, y: s.y }).rayon).toBe(60);
  const zone = S.zoneAuDoigt(s, s);
  expect(S.aFaireDans(e, { travaux: ['abattre'], zone })).toBeGreaterThan(0);
  expect(S.aFaireDans(e, { travaux: ['recolter'], zone })).toBe(0);
  expect(ok(S.donnerConsignes(e, S.ID_JOUEUR, [{ travaux: ['abattre'], zone }])).etat.simulation!.personnes[0]!.consignes[0]!.zone).toEqual(zone);
});
