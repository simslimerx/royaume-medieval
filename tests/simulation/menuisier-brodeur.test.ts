import { describe, expect, it, vi } from 'vitest';
import { paysDAteliers } from '../../src/jeu/banc/ateliers';
import { avecSim } from '../../src/jeu/banc/ferme';
import { familles } from '../../src/jeu/banc/domaine';
import { auDebutDe, regler, unVillage } from '../../src/jeu/banc/village';
import type { EtatJeu } from '../../src/jeu/contrat';
import { allumer } from '../../src/jeu/interface/morceaux';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { METIERS_FAMILLES } from '../../src/simulation/donnees/familles';
import { metiersUtiles } from '../../src/simulation/metiers';
import { ouvrir } from '../../src/simulation/monde';
import { brancher, ok } from './joueur';

/** LE MENUISIER ET LE BRODEUR : ils viennent d'eux-mêmes ; un meuble se commande au village. Écrits avant le code : chacun échoue sur la version en ligne du 1er janvier. */
brancher();
vi.setConfig({ testTimeout: 300_000 });
/** Le pays tel que le jeu l'ouvre, par le même chemin que l'interface. */
const ouvert = (): EtatJeu => avecSim(allumer(regler(auDebutDe(unVillage(6), 'ordinaire'), { grenier: 900 })), { pieces: 5000 });
/** Un chantier ouvert de ce meuble, que personne ne sait faire. */
const enChantier = (type: string): EtatJeu => {
  const e = allumer(paysDAteliers().e);
  const h = e.maisons.at(-1)!;
  for (let y = -8; y < 8; y += 0.5) for (let x = -8; x < 8; x += 0.5) {
    const r = M.poserMeuble(e, { type, point: { x: h.x + x, y: h.y + y }, angle: 0 });
    if (r.ok) return S.avancer({ ...r.etat, horloge: { ...r.etat.horloge, vitesse: 1 } }, 0.1);
  }
  throw new Error(`Pas de place pour ${type}`);
};

describe('comme journaliers', () => {
  for (const [metier, type] of [['menuisier', 'table_ronde'], ['brodeur', 'fauteuil_brode']] as const) it(`un ${metier} se présente quand un ouvrage l’attend (${type})`, () => {
    const e = enChantier(type);
    expect(S.chantiers(e).find((c) => c.type === type)?.raison, 'le jeu le réclame').toMatch(new RegExp(metier));
    expect(metiersUtiles(ouvrir(e))).toContain(metier);
  });
});
describe('comme familles', () => {
  for (const metier of ['menuisier', 'brodeur'] as const) it(`une famille de ${metier} peut venir, et s’appeler par une annonce`, () => {
    expect(METIERS_FAMILLES.find((x) => x.metier === metier)?.poids ?? 0).toBeGreaterThan(0);
  });
});
describe('commander un meuble au village, dans un pays ouvert par le jeu', () => {
  const pour = (e: EtatJeu, type: string): S.OffreMeuble => S.lireAuVillage(e)!.meubles.find((x) => x.type === type)!;
  const livre = (e: EtatJeu): boolean => e.simulation!.ranges!.some((r) => r.type === 'table_bois');
  it('le prix affiché est le prix pris, et le meuble arrive une seule fois, dans les jours dits', () => {
    const e = ouvert();
    const o = pour(e, 'table_bois');
    let q = ok(S.commanderMeuble(e, 'table_bois')).etat;
    expect(e.simulation!.pieces - q.simulation!.pieces).toBe(o.prix);
    let j = 0;
    for (; j < 40 && !livre(q); j++) q = S.avancer(q, 24);
    expect(Math.abs(j - o.jours)).toBeLessThanOrEqual(1);
    q = S.avancer(q, 48);
    expect(q.simulation!.ranges!.filter((r) => r.type === 'table_bois').length).toBe(1);
    expect(S.lireAuVillage(q)!.commandes).toEqual([]);
  });
  it('chaque refus dit sa vraie raison, et ne prend rien', () => {
    const e = ouvert();
    const dit = (x: EtatJeu): string => { const r = S.commanderMeuble(x, 'table_bois'); expect(pour(x, 'table_bois').raison).toBe(r.ok ? undefined : r.raison); return r.ok ? '' : r.raison; };
    expect(dit(avecSim(e, { pieces: 1 }))).toMatch(/^Il te manque \d+ pièces\.$/);
    const h = e.maisons.find((x) => !familles(e).some((f) => f.terre?.maisonId === x.id))!;
    const plein = Array.from({ length: 400 }, (_, i): S.MeubleRange => ({ id: `plein-${i}`, type: 'coffre', modele: 0, graine: 1, finition: 'brut', qualite: 1, maisonId: h.id, depuis: 0 }));
    expect(dit(avecSim(e, { ranges: e.maisons.flatMap((m) => plein.map((r) => ({ ...r, id: `${r.id}-${m.id}`, maisonId: m.id }))) }))).toMatch(/plus de place sous ton toit/);
    expect(dit(regler(e, { grenier: 0, cote: 0 }))).toMatch(/trop gros ouvrage/);
  });
  it('la dernière famille s’en va : ce qui est payé est livré quand même', () => {
    let q = ok(S.commanderMeuble(ouvert(), 'table_bois')).etat;
    q = avecSim(q, { familles: { ...q.simulation!.familles!, prochaine: Number.MAX_SAFE_INTEGER, familles: [] } });
    for (let j = 0; j < 3; j++) q = S.avancer(q, 24);
    expect(livre(q)).toBe(true);
  });
});
it('copier une maison ne recommence pas une tapisserie', () => {
  const p = paysDAteliers();
  const base = allumer(p.e);
  const h = base.maisons.find((x) => x.id === p.maison)!;
  let e = avecSim(base, { ranges: [{ id: 't', type: 'tapisserie', modele: 0, graine: 4, finition: 'sculpte', qualite: 1, maisonId: h.id, depuis: 0 }] });
  for (let y = -8; y < 8 && !e.meubles.some((m) => m.id === 't'); y += 0.5) for (let x = -8; x < 8; x += 0.5) {
    const r = S.ressortirMeuble(e, 't', { x: h.x + x, y: h.y + y });
    if (r.ok && r.etat.meubles.find((m) => m.id === 't')!.maisonId === h.id) { e = r.etat; break; }
  }
  expect(e.meubles.some((m) => m.id === 't')).toBe(true);
  for (let r = 15; r < 60; r += 5) for (let a = 0; a < 6.28; a += 0.4) {
    const c = M.dupliquerMaison(e, h.id, { x: r * Math.cos(a), y: r * Math.sin(a) });
    if (c.ok) return expect(c.etat.meubles.filter((m) => m.type === 'tapisserie').length).toBe(1);
  }
  throw new Error('Nulle part où copier.');
});
