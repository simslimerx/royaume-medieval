import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { type P, avecSim, batiTout, donner } from '../../src/jeu/banc/ferme';
import { toutCommun } from '../../src/jeu/banc/commun';
import { domaine, engagerA, epandre, garnir, sansSouci, vider } from '../../src/jeu/banc/entrepots';
import * as M from '../../src/modele';
import type { IdRessource } from '../../src/donnees/ressources';
import * as S from '../../src/simulation';
import { brancher, ok, refus } from './joueur';
import { verifierComptes } from './verifier';

/** Étape 5 : les dépôts dans SA liste, le dépôt de transit, et replanter. */
brancher();
S.lecturesSeveres(true);
/** Le domaine, et un second grenier : le premier à droite de la halle, l'autre plus bas. */
const D = (() => {
  const d = domaine();
  const e = ok(M.poserExterieur(d.e, { type: 'grenier_pilotis', point: { x: d.o.x + 22, y: d.o.y + 26 } })).etat;
  return { ...d, e: batiTout(toutCommun(e)), second: e.exterieurs.at(-1)!.id };
})();
const SECOND = `objet/${D.second}`;
const GRENIER = `objet/${D.grenier}`;
const p = (x: number, y: number): P => ({ x: D.o.x + x, y: D.o.y + y });
const depart = (vocation: Parameters<typeof engagerA>[1] = 'transporteur'): EtatJeu => engagerA(sansSouci(vider({ ...D.e, horloge: { ...D.e.horloge, jour: 60, heure: 8, vitesse: 1 } })), vocation, p(18, 16));
const la = (e: EtatJeu, r: IdRessource, cle: string): number => { const f = S.lireEntrepot(e, cle)!; return [...f.lignes, ...f.autres].find((l) => l.ressource === r)?.quantite ?? 0; };
const depot = (e: EtatJeu, cle: string): S.Consigne => ({ travaux: ['approvisionner'], depot: S.lireDepotsAConfier(e).find((d) => d.cle === cle)!.depot });
const lui = (e: EtatJeu): S.Personne => e.simulation!.personnes.find((q) => q.id === 'ouvrier-0')!;
function jusque(e: EtatJeu, heures: number, fini: (e: EtatJeu) => boolean): EtatJeu {
  for (let k = 0; k < heures * 12 && !fini(e); k++) e = S.avancer(e, 1 / 12);
  return e;
}

describe('les dépôts dans sa liste', () => {
  /** Du blé par terre ; les deux greniers en veulent tous les deux. */
  const deux = (): EtatJeu => { let e = epandre(depart(), 'ble', 48, p(18, 20)); e = ok(S.reglerEntrepot(e, SECOND, 'ble', 20)).etat; return ok(S.reglerEntrepot(e, GRENIER, 'ble', 20)).etat; };
  it('l’ordre de SA liste dit lequel se remplit en premier', () => {
    for (const [premier, autre] of [[SECOND, GRENIER], [GRENIER, SECOND]] as const) {
      let e = deux();
      e = ok(S.donnerConsignes(e, 'ouvrier-0', [depot(e, premier), depot(e, autre)])).etat;
      e = jusque(e, 8, (x) => la(x, 'ble', premier) >= 15);
      expect(la(e, 'ble', premier)).toBeGreaterThanOrEqual(15);
      expect(la(e, 'ble', autre)).toBe(0);
      e = jusque(e, 12, (x) => la(x, 'ble', premier) >= 19 && la(x, 'ble', autre) >= 19);
      expect(la(e, 'ble', autre)).toBeGreaterThanOrEqual(19);
      verifierComptes(e);
    }
  });
  it('il ne prend dans un autre dépôt que ce qui dépasse sa quantité à garder', () => {
    let e = garnir(depart(), D.grenier, 'ble', 30);
    e = ok(S.reglerEntrepot(ok(S.reglerEntrepot(e, GRENIER, 'ble', 20)).etat, SECOND, 'ble', 20)).etat;
    e = ok(S.donnerConsignes(e, 'ouvrier-0', [depot(e, SECOND)])).etat;
    e = jusque(e, 10, () => false);
    expect(la(e, 'ble', GRENIER)).toBeCloseTo(20, 5);
    expect(la(e, 'ble', SECOND)).toBeCloseTo(10, 5);
  });
  it('un paysan à qui on l’a confié le fait aussi, et la sauvegarde garde tout', () => {
    let e = engagerA(depart(), 'paysan', p(19, 16), 1);
    e = avecSim(e, { personnes: e.simulation!.personnes.filter((q) => q.id !== 'ouvrier-0') });
    e = ok(S.reglerEntrepot(epandre(e, 'ble', 24, p(18, 20)), GRENIER, 'ble', 20)).etat;
    e = ok(S.donnerConsignes(e, 'ouvrier-1', [depot(e, GRENIER)])).etat;
    const lu = M.deserialiser(M.serialiser(e));
    expect(lu.ok && lu.etat.simulation!.personnes.find((q) => q.id === 'ouvrier-1')!.consignes).toEqual([depot(e, GRENIER)]);
    e = jusque(e, 8, (x) => la(x, 'ble', GRENIER) >= 19);
    expect(la(e, 'ble', GRENIER)).toBeGreaterThanOrEqual(19);
  });
  it('sa couleur dit ce qui manque', () => {
    let e = ok(S.reglerEntrepot(depart(), GRENIER, 'ble', 20)).etat;
    e = ok(S.donnerConsignes(e, 'ouvrier-0', [depot(e, GRENIER)])).etat;
    expect(S.sesTravaux(e, 'ouvrier-0')[0]!.phrase).toMatch(/nulle part/);
    const plein = garnir(e, D.grenier, 'ble', 20);
    expect(S.sesTravaux(plein, 'ouvrier-0')[0]).toMatchObject({ phrase: 'Tout y est' });
    expect(S.sesTravaux(ok(S.reglerEntrepot(e, GRENIER, 'ble', 0)).etat, 'ouvrier-0')[0]!.phrase).toBe('Règle d’abord ses quantités à garder');
  });
});

describe('le dépôt de transit', () => {
  const avec = (v: Parameters<typeof engagerA>[1]): EtatJeu => ok(S.reglerTransit(depart(v), GRENIER, true)).etat;
  it('oui efface ses quantités, non les laisse régler de nouveau', () => {
    let e = ok(S.reglerEntrepot(depart(), GRENIER, 'ble', 20)).etat;
    e = ok(S.reglerTransit(e, GRENIER, true)).etat;
    expect(S.lireEntrepot(e, GRENIER)).toMatchObject({ transit: {}, lignes: [] });
    expect(refus(S.reglerEntrepot(e, GRENIER, 'ble', 20))).toMatch(/transit/);
    const lu = M.deserialiser(M.serialiser(e));
    expect(lu.ok && lu.etat.simulation!.entrepots).toEqual(e.simulation!.entrepots);
    e = ok(S.reglerTransit(e, GRENIER, false)).etat;
    expect(e.simulation!.entrepots).toBeUndefined();
  });
  it('un employé y dépose en passant', () => {
    let e = ok(S.donnerConsignes(donner(avec('paysan'), 'ble', 10, p(24, 12)), 'ouvrier-0', [{ travaux: ['ranger'] }])).etat;
    e = avecSim(e, { personnes: e.simulation!.personnes.map((q) => (q.id === 'ouvrier-0' ? { ...q, autonome: false } : q)) });
    e = jusque(e, 6, (x) => la(x, 'ble', GRENIER) >= 9);
    expect(la(e, 'ble', GRENIER)).toBeGreaterThanOrEqual(9);
  });
  it('même plus loin que le vrai dépôt (décision du créateur)', () => {
    const s = D.e.exterieurs.find((x) => SECOND.endsWith(x.id)) ?? avec('paysan').exterieurs.find((x) => SECOND.endsWith(x.id))!;
    let e = ok(S.donnerConsignes(donner(avec('paysan'), 'ble', 10, { x: s.x, y: s.y + 4 }), 'ouvrier-0', [{ travaux: ['ranger'] }])).etat;
    e = avecSim(e, { personnes: e.simulation!.personnes.map((q) => (q.id === 'ouvrier-0' ? { ...q, autonome: false } : q)) });
    e = jusque(e, 8, (x) => la(x, 'ble', GRENIER) >= 9);
    expect(la(e, 'ble', GRENIER)).toBeGreaterThanOrEqual(9);
  });
  it('hors du commun : personne n’y dépose, et sa ligne dit pourquoi', () => {
    let e = garnir(avec('transporteur'), D.grenier, 'ble', 30);
    e = ok(S.effacerTerre(ok(S.activerTerres(avecSim(e, { pas: 60 }))).etat, 'terre-depart')).etat;
    e = ok(S.donnerConsignes(donner(e, 'ble', 10, p(24, 12)), 'ouvrier-0', [depot(e, GRENIER), { travaux: ['ranger'] }])).etat;
    e = jusque(e, 12, () => false);
    expect(la(e, 'ble', GRENIER)).toBe(30);
    expect(S.sesTravaux(e, 'ouvrier-0')[0]).toMatchObject({ couleur: 'rouge', phrase: expect.stringMatching(/pas dans une zone commune/) });
  });
  it('le transporteur le vide, et rien n’y revient', () => {
    let e = garnir(avec('transporteur'), D.grenier, 'ble', 30);
    e = ok(S.donnerConsignes(e, 'ouvrier-0', [depot(e, GRENIER)])).etat;
    e = jusque(e, 12, (x) => la(x, 'ble', GRENIER) < 0.5);
    expect(la(e, 'ble', GRENIER)).toBeLessThan(0.5);
    e = jusque(e, 4, () => false);
    expect(la(e, 'ble', GRENIER)).toBeLessThan(0.5);
    expect(la(e, 'ble', SECOND)).toBeCloseTo(30, 5);
    expect(lui(e).porte).toEqual({});
    verifierComptes(e);
  });
});

describe('replanter', () => {
  function foret(): { e: EtatJeu; arbres: { id: string; x: number; y: number; type: string }[] } {
    let e = engagerA(donner(sansSouci(vider({ ...D.e, horloge: { ...D.e.horloge, jour: 60, heure: 7, vitesse: 1 } })), 'outils', 8, p(10, 13)), 'bucheron', p(18, 16));
    const c = p(24, 22);
    const arbres = M.blocsVisibles(e, { x0: c.x - 60, y0: c.y - 60, x1: c.x + 60, y1: c.y + 60 }).flatMap(({ bx, by }) => M.sauvagesDuBloc(e, bx, by)).filter((s) => s.sorte === 'arbre' && M.constructible(M.carteDe(e)!, Math.floor(s.x), Math.floor(s.y))).sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y)).slice(0, 2);
    for (const a of arbres) e = toutCommun(ok(M.agrandirTerrain(e, M.casesDuPinceau(e, [p(18, 16), a], 6))).etat);
    return { e, arbres };
  }
  it('un arbre de la même sorte, près de chaque arbre coupé, et pas un de plus', () => {
    const d = foret();
    expect(d.arbres).toHaveLength(2);
    let e = d.e;
    for (const a of d.arbres) e = ok(S.designer(e, { genre: 'abattre', sauvageId: a.id })).etat;
    const avant = e.exterieurs.length;
    e = ok(S.donnerConsignes(e, 'ouvrier-0', [{ travaux: ['abattre'] }, { travaux: ['replanter'] }])).etat;
    e = jusque(e, 120, (x) => x.exterieurs.length >= avant + 2);
    e = jusque(e, 10, () => false);
    const neufs = e.exterieurs.slice(avant);
    expect(neufs).toHaveLength(2);
    for (const a of d.arbres) expect(neufs.some((n) => n.type === a.type && Math.hypot(n.x - a.x, n.y - a.y) <= 4.1)).toBe(true);
    for (const n of neufs) expect(S.lireArbrePlante(e, n.id)?.taille).toBe('Pousse');
    expect(e.simulation!.chantiers).toHaveLength(0);
    expect(S.sesTravaux(e, 'ouvrier-0')[1]!.phrase).toBe('Un arbre remis pour chaque arbre coupé');
    const lu = M.deserialiser(M.serialiser(e));
    expect(lu.ok && lu.etat.simulation!.marques).toEqual(e.simulation!.marques);
  });
  it('jamais dans une maison, ni contre son mur', () => {
    // Des souches tout autour de la halle, et une dessous.
    const murs = [p(4, 2.5), p(9, 7), p(15, 7), p(2.5, 8), p(9, 12.5)];
    let e = avecSim(sansSouci(D.e), { marques: murs.map((m, i) => ({ id: `marque-${700 + i}`, genre: 'souche' as const, ...m, rayon: 0.3, depuis: 0, arbre: 'chene' })) });
    e = ok(S.donnerConsignes(engagerA(e, 'paysan', p(18, 16)), 'ouvrier-0', [{ travaux: ['replanter'] }])).etat;
    const avant = e.exterieurs.length;
    e = jusque(e, 40, () => false);
    const neufs = e.exterieurs.slice(avant);
    expect(neufs.length).toBeGreaterThan(1);
    for (const n of neufs) expect(n.x < D.o.x + 2.1 || n.x > D.o.x + 15.9 || n.y < D.o.y + 2.1 || n.y > D.o.y + 12.9, JSON.stringify(n)).toBe(true);
  });
  it('un arbre planté, une fois grand, se coupe dans sa zone ; un arbre fruitier, jamais', () => {
    const zone = S.zonePeinte(Array.from({ length: 144 }, (_, i) => ({ x: D.o.x + 30 + (i % 12), y: D.o.y + 14 + Math.floor(i / 12) })))!;
    const planter = (type: string, plante: number): EtatJeu => {
      const e = ok(M.poserExterieur(sansSouci(vider({ ...D.e, horloge: { ...D.e.horloge, jour: 60, heure: 7, vitesse: 1 } })), { type, point: p(36, 20) })).etat;
      const a = e.exterieurs.at(-1)!;
      const f = avecSim(e, { faits: [...e.simulation!.faits!, { id: a.id, genre: 'exterieur', type: a.type, x: a.x, y: a.y, qualite: 1, plante }] });
      return ok(S.donnerConsignes(engagerA(donner(f, 'outils', 4, p(10, 13)), 'bucheron', p(28, 18)), 'ouvrier-0', [{ travaux: ['abattre'], zone }])).etat;
    };
    const debout = (e: EtatJeu): boolean => e.exterieurs.some((x) => x.type === 'chene' || x.type === 'pommier');
    const vieux = -5 * 48 * 1440;
    expect(debout(jusque(planter('chene', vieux), 40, (x) => !debout(x)))).toBe(false);
    const mien = jusque(planter('pommier', vieux), 24, () => false);
    expect(debout(mien)).toBe(true);
    expect(S.sesTravaux(mien, 'ouvrier-0')[0]).toMatchObject({ couleur: 'rouge', phrase: expect.stringMatching(/arbres fruitiers/) });
    // Ni sur la parcelle d'une famille d'avant les zones.
    const aEux = (facon: 'loue' | 'vendu'): EtatJeu => avecSim(planter('chene', vieux), { familles: { familles: [], venues: 0, laissees: [{ id: 'laissee-1', de: 'Brive', depuis: 0, maison: { ...D.e.maisons[0]!, id: 'laissee-1-maison', x: 2, y: 2 }, meubles: [], exterieurs: [], traces: [], terre: { facon, depuis: 0, parcelle: { ...p(33, 17), l: 6, h: 6 } } }] } as unknown as S.EtatFamilles });
    for (const facon of ['loue', 'vendu'] as const) expect(debout(jusque(aEux(facon), 40, () => false))).toBe(true);
    // Un buisson planté non plus (décision du créateur).
    const buisson = jusque(planter('buisson', vieux), 24, () => false);
    expect(buisson.exterieurs.some((x) => x.type === 'buisson')).toBe(true);
    const jeune = planter('chene', 59 * 1440);
    expect(S.sesTravaux(jeune, 'ouvrier-0')[0]).toMatchObject({ couleur: 'jaune', phrase: 'Les arbres plantés dans sa zone grandissent encore' });
    // Et celui qui scie ne croit plus qu'il en viendra.
    const deux = ok(S.donnerConsignes(ok(S.reglerEntrepot(engagerA(mien, 'paysan', p(28, 18), 1), `maison/${D.halle}`, 'planches', 10)).etat, 'ouvrier-1', [{ travaux: ['scier'] }])).etat;
    expect(S.sesTravaux(deux, 'ouvrier-1')[0]).toMatchObject({ couleur: 'rouge', phrase: 'Plus de bois à scier, et Colin n’a plus d’arbre à couper' });
  });
  it('sans ce travail, personne ne replante', () => {
    const d = foret();
    let e = ok(S.designer(d.e, { genre: 'abattre', sauvageId: d.arbres[0]!.id })).etat;
    const avant = e.exterieurs.length;
    e = ok(S.donnerConsignes(e, 'ouvrier-0', [{ travaux: ['abattre'] }])).etat;
    e = jusque(e, 60, () => false);
    expect(e.exterieurs).toHaveLength(avant);
  });
});
