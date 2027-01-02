import { describe, expect, it, vi } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import * as outils from '../modele/outils';
import { brancher, jours, ok, pret, refus } from './joueur';
import { type Ferme, alerte, auJour, avecSim, donner, enclos, engager, el, ferme, nourrir, regler, remplir, sansFourrage, troupe, vue } from './ferme';
import { recolteDe } from '../../src/simulation/champs';
import { verifierComptes } from './verifier';

brancher();
S.lecturesSeveres(true);
vi.setConfig({ testTimeout: 600_000 });
describe('l’étable', () => {
  it('une pièce couverte avec un râtelier, qui touche l’enclos : le jeu compte ses places', () => {
    const { e } = ferme();
    expect(vue(e).etable.surface).toBe(28);
    expect(vue(e).etable.maisons).toEqual([e.maisons[0]!.id]);
  });
});

/** Deux vaches, six moutons, un éleveur ; on arrive au milieu de l'automne. `foin` : bottes à la meule. Jamais un ordre. */
function hiver(foin: number): { f: Ferme; e: EtatJeu; pire: number; malades: number; tetes: number } {
  const f = ferme();
  let e = nourrir(f, engager(regler(f.e, { troupes: [troupe('vache', 2), troupe('mouton', 6, { mue: 1 })], pature: 60 }), 'eleveur', { x: f.milieu.x, y: f.milieu.y + 3 }));
  e = foin ? remplir(e, 'meule_foin', 'fourrage', foin) : sansFourrage(e);
  e = auJour(e, 30);
  let [pire, malades, tetes] = [1, 0, 99];
  while (e.horloge.jour! < 47) {
    e = S.avancer(e, 6);
    for (const t of vue(e).troupes) { pire = Math.min(pire, t.forme); if (t.malade !== undefined) malades++; }
    tetes = Math.min(tetes, vue(e).tetes);
  }
  return { f, e, pire, malades, tetes };
}
const ordres = (e: EtatJeu): number => e.simulation!.personnes.reduce((n, p) => n + p.ordres.length, 0);

describe('deux vaches et six moutons, un hiver', () => {
  it('avec du foin : en pleine forme, l’éleveur s’en occupe seul, et des petits naissent au printemps', () => {
    const h = hiver(80);
    console.info('hiver avec foin', { pire: h.pire, malades: h.malades, foin: h.e.simulation!.bilan.mange.fourrage, soigne: vue(h.e).soigne });
    expect(h.tetes).toBe(8);
    expect(h.malades).toBe(0);
    expect(h.pire).toBeGreaterThan(0.95);
    expect(vue(h.e).soigne!).toBeLessThan(26);
    const e = jours(h.e, 6);
    expect(ordres(e)).toBe(0);
    console.info(vue(e).troupes.map((t) => t.dit));
    expect(vue(e).troupes.map((t) => t.petits)).toEqual([1, 3]);
    verifierComptes(e);
  });
  it('sans foin : malades mais vivantes, guéries en quatre jours dès qu’il y en a, et rien d’autre à faire', () => {
    const h = hiver(0);
    expect(h.tetes).toBe(8);
    expect(vue(h.e).troupes.map((t) => t.malade !== undefined)).toEqual([true, true]);
    expect(vue(h.e).troupes.every((t) => t.parJour === undefined)).toBe(true);
    expect(alerte(h.e, 'betes_malades')!.phrase).toMatch(/malades et ne donnent plus rien : mets du foin.*Quatre jours de soins/);
    let e = donner(h.e, 'fourrage', 60, { x: h.f.o.x + h.f.l + 2, y: h.f.o.y + 12 });
    let n = 0;
    while (vue(e).troupes.some((t) => t.malade !== undefined) && n < 24 * 12) { e = S.avancer(e, 1); n++; }
    console.info('hiver sans foin', { pire: h.pire, guerison: n / 24 });
    expect(n / 24).toBeGreaterThan(3.5);
    expect(n / 24).toBeLessThan(5);
    expect(vue(e).tetes).toBe(8);
    expect(ordres(e)).toBe(0);
    verifierComptes(e);
  });
});

const seul = (f: Ferme, troupes: S.Troupe[], o: Partial<S.Enclos> = {}): EtatJeu => nourrir(f, engager(regler(f.e, { troupes, ...o }), 'eleveur', { x: f.milieu.x, y: f.milieu.y + 3 }));
const recolte = (e: EtatJeu, r: 'laine' | 'lait' | 'viande' | 'peaux' | 'suif' | 'legumes'): number => e.simulation!.bilan.recolte[r] ?? 0;
/** Avance d'heure en heure jusqu'à ce que ce soit vrai. */
function jusqua(e: EtatJeu, vrai: (e: EtatJeu) => boolean, heures: number): EtatJeu {
  for (let h = 0; h < heures && !vrai(e); h++) e = S.avancer(e, 1);
  expect(vrai(e)).toBe(true);
  return e;
}

describe('ce qu’ils donnent, l’éleveur seul', () => {
  it('la tonte : deux toisons par mouton, une fois l’an, à la fin du printemps ; puis la laine repousse', () => {
    const f = ferme();
    let e = auJour(seul(f, [troupe('mouton', 6)]), 5);
    expect(vue(e).tonte).toBeUndefined();
    e = auJour(e, 8);
    expect(vue(e).tonte).toMatchObject({ nombre: 6, laine: 12 });
    e = jusqua(e, (x) => enclos(x).troupes[0]!.mue === 1, 40);
    expect(recolte(e, 'laine')).toBeCloseTo(12, 6);
    expect(vue(e).troupes[0]!.laine).toBe('tondue');
    e = jours(e, 20);
    expect(recolte(e, 'laine')).toBeCloseTo(12, 6);
    verifierComptes(e);
  });
  it('interrompue, la tonte garde ce qui est fait, et ne le compte pas deux fois', () => {
    const f = ferme();
    let e = auJour(regler(f.e, { troupes: [troupe('mouton', 6)], tousLesJours: true }), 8);
    e = jusqua(e, (x) => (enclos(x).tonte ?? 0) > 0.6, 30);
    expect(recolte(e, 'laine') % 2).toBe(0);
    e = ok(M.deserialiser(M.serialiser(e)) as { ok: true; etat: EtatJeu }).etat;
    e = jusqua(e, (x) => enclos(x).troupes[0]!.mue === 1, 60);
    expect(recolte(e, 'laine')).toBeCloseTo(12, 6);
  });
  it('la traite : un seau par vache et par jour, trois dixièmes par chèvre ; jamais plus de trois jours en attente', () => {
    const f = ferme({ l: 22, h: 22 });
    let e = auJour(seul(f, [troupe('vache', 2), troupe('chevre', 4)]), 12);
    e = jours(e, 10);
    expect(recolte(e, 'lait')).toBeGreaterThan(10 * 3.2 * 0.85);
    expect(recolte(e, 'lait')).toBeLessThan(10 * 3.2 * 1.05);
    let sans = regler(f.e, { troupes: [troupe('vache', 2), troupe('chevre', 4)] });
    sans = jours(auJour(sans, 12), 8);
    expect(enclos(sans).attente.lait).toBeCloseTo(3 * 3.2, 5);
    expect(alerte(sans, 'lait')!.phrase).toMatch(/9 seaux de lait à traire/);
    verifierComptes(e);
  });
  it('la boucherie : on le demande, il s’en charge ; la viande, la peau et le suif, un tiers de viande de plus avec un boucher', () => {
    const f = ferme();
    const e0 = auJour(seul(f, [troupe('cochon', 3)]), 14, 8);
    const id = enclos(e0).id;
    let e = ok(S.menerBoucher(e0, id, 'cochon')).etat;
    expect(vue(e).boucherie).toMatchObject({ nombre: 1 });
    expect(ok(S.menerBoucher(e, id, 'cochon', -1)).etat.simulation!.elevage).toEqual(e0.simulation!.elevage);
    e = jusqua(e, (x) => vue(x).tetes === 2, 40);
    expect([recolte(e, 'viande'), recolte(e, 'peaux'), recolte(e, 'suif')]).toEqual([4, 1, 2]);
    expect(alerte(e, 'betes_marmite')!.phrase).toMatch(/Un cochon est chez le boucher/);
    verifierComptes(e);
    let b = ok(S.menerBoucher(engager(e0, 'boucher', { x: f.milieu.x + 2, y: f.milieu.y }), id, 'cochon')).etat;
    b = jusqua(b, (x) => vue(x).tetes === 2, 40);
    expect(recolte(b, 'viande')).toBeCloseTo(4 * (4 / 3), 5);
    verifierComptes(b);
    expect(refus(S.menerBoucher(regler(e0, { troupes: [troupe('cochon', 0, { petits: [{ nombre: 2, depuis: 0 }] })] }), id, 'cochon'))).toMatch(/trop jeunes/);
  });
  it('le fumier : un tas grandit, « Fumer ce champ », et la récolte suivante donne 15 % de plus, une fois', () => {
    const f = ferme();
    let e = auJour(seul(f, [troupe('vache', 3)], { fumier: 0 }), 12);
    e = ok(S.creerChamp(e, Array.from({ length: 40 }, (_, i) => ({ x: f.o.x + (i % 8), y: f.o.y + f.h + 5 + Math.floor(i / 8) })), 'legumes')).etat;
    const champ = (x: EtatJeu) => x.simulation!.parcelles.at(-1)!;
    const r = ok(S.fumerChamp(e, champ(e).id, true));
    expect(r.avis).toMatch(/2 charges de fumier.*il y en a 0/);
    e = jours(r.etat, 1);
    expect(enclos(e).fumier).toBeCloseTo(0.9, 1);
    e = jusqua(e, (x) => !!champ(x).fume, 24 * 5);
    expect(enclos(e).fumier!).toBeLessThan(2);
    const { fume: _fume, ...sans } = champ(e);
    expect(recolteDe(champ(e))[0]![1] / recolteDe(sans)[0]![1]).toBeCloseTo(1.15, 6);
    expect(champ(e).fumer).toBe(true);
    const relu = ok(M.deserialiser(M.serialiser(e)) as { ok: true; etat: EtatJeu }).etat;
    expect(champ(relu)).toEqual(champ(e));
    expect(refus(S.fumerChamp(f.e, 'rien', true))).toMatch(/plus là/);
  });
});

describe('le nombre voulu', () => {
  const trop = (surplus: S.Surplus, jour: number): { f: Ferme; e: EtatJeu } => { const f = ferme(); return { f, e: auJour(remplir(seul(f, [troupe('mouton', 8, { mue: 1 })], { gardes: { mouton: 6 }, surplus }), 'meule_foin', 'fourrage', 38), jour) }; };
  it('« cuisine » : une bête par jour chez le boucher, jamais sous le nombre voulu', () => {
    let { e } = trop('cuisine', 14);
    e = jours(e, 6);
    expect(vue(e).tetes).toBe(6);
    expect(recolte(e, 'viande')).toBe(4);
  });
  it('« vendues » : au marchand quand il passe ; aux premiers froids, le reste chez le boucher', () => {
    let { e } = trop('eleveur', 36);
    e = jours(e, 6);
    expect(vue(e).tetes).toBe(6);
    expect(recolte(e, 'viande')).toBe(4);
    let v = trop('eleveur', 14).e;
    const avant = v.simulation!.pieces;
    v = jusqua(v, (x) => vue(x).tetes === 6, 24 * 12);
    expect(v.simulation!.pieces - avant).toBe(40);
    expect(alerte(v, 'betes_vente')!.phrase).toBe('2 moutons en trop ont été vendus au marchand.');
  });
  it('« aucune naissance » : rien ne part, rien ne naît', () => {
    let { e } = trop('naissances', 0);
    e = jours(regler(e, { gardes: { mouton: 8 } }), 12);
    expect(vue(e)).toMatchObject({ tetes: 8 });
    expect(recolte(e, 'viande')).toBe(0);
  });
});

describe('l’étable et l’enclos', () => {
  it('trop petite : le jeu dit combien il manque, et celles qui restent dehors ont froid', () => {
    const f = ferme({ etable: 5 });
    const e = auJour(regler(f.e, { troupes: [troupe('vache', 2), troupe('mouton', 10)] }), 30);
    expect(vue(e)).toMatchObject({ betail: 12, betailDehors: 1, dehors: 0 });
    expect(alerte(e, 'betes_etable')!.phrase).toMatch(/1 bête n’a pas de place à l’étable : il faut 3 m² de plus/);
    const sans = auJour(regler(ferme({ etable: 0 }).e, { troupes: [troupe('mouton', 3)] }), 30);
    expect(alerte(sans, 'betes_etable')!.phrase).toMatch(/3 bêtes n’ont pas de place.*râtelier à foin dans une pièce couverte/);
  });
  it('sans étable, l’hiver les affaiblit même avec du foin, sans jamais les tuer ; et rien ne naît', () => {
    const f = ferme({ etable: 0 });
    let e = auJour(remplir(regler(f.e, { troupes: [troupe('mouton', 4, { mue: 1 })] }), 'meule_foin', 'fourrage', 38), 36);
    e = jours(e, 12);
    expect(vue(e).troupes[0]!.forme).toBeLessThan(0.85);
    expect(vue(e).tetes).toBe(4);
    e = jours(e, 11);
    expect(vue(e).troupes[0]!.petits).toBe(0);
  });
  it('bâtie au milieu de l’enclos, elle ne fait pas perdre l’enclos : son repère passe dehors', () => {
    const f = ferme({ etable: 0 });
    let e = regler(f.e, { troupes: [troupe('mouton', 4)] });
    const c = { x: f.milieu.x - 3, y: f.milieu.y - 2 };
    const { tracerPiece } = outils;
    e = ok(tracerPiece(e, c, { x: c.x + 6, y: c.y + 4 })).etat;
    e = ok(M.poserOuvertureAuPoint(e, 'porte', { x: c.x + 3, y: c.y + 4 }, 1)).etat;
    e = ok(M.poserMeuble(e, { type: 'ratelier_foin', point: { x: c.x + 3, y: c.y + 0.5 }, angle: 0 })).etat;
    e = S.avancer(pret(e), 2);
    expect(vue(e)).toMatchObject({ ferme: true, tetes: 4, betailDehors: 0 });
    expect(vue(e).surface).toBeGreaterThan(300);
    expect(vue(e).etable.surface).toBe(24);
  });
  it('la tempête ouvre la clôture en plein hiver : aucune bête perdue, et elles mangent toujours à la meule', () => {
    const f = ferme();
    let e = auJour(remplir(regler(f.e, { troupes: [troupe('vache', 1), troupe('mouton', 3, { mue: 1 })], pature: 0 }), 'meule_foin', 'fourrage', 38), 38);
    const y = f.o.y + f.h;
    e = avecSim(e, { usure: { ...e.simulation!.usure!, degats: [{ id: 'degat-9', genre: 'cloture', type: 'cloture_piquets', a: { x: f.o.x + 3, y }, b: { x: f.o.x + 6, y }, depuis: 0 }] } });
    e = S.avancer(e, 24 * 6);
    expect(vue(e)).toMatchObject({ ferme: false, tetes: 4, betailDehors: 0 });
    expect(vue(e).troupes.every((t) => t.forme === 1 && t.ventre > 0.9)).toBe(true);
    expect(alerte(e, 'enclos_ouvert')!.phrase).toMatch(/restent près de leur abri/);
  });
  it('le râtelier se garnit quand la meule est loin', () => {
    const f = ferme({ meule: false });
    let e = auJour(sansFourrage(seul(f, [troupe('vache', 2)], { pature: 0 })), 38);
    e = donner(e, 'fourrage', 60, { x: f.milieu.x, y: f.o.y + f.h + 16 });
    e = jours(e, 5);
    expect(vue(e).troupes[0]!.forme).toBe(1);
    expect(vue(e).troupes[0]!.ventre).toBeGreaterThan(0.6);
    verifierComptes(e);
  });
});

describe('les métiers', () => {
  it('le berger soigne et tond moutons et chèvres deux fois plus vite que l’éleveur ; pas les vaches', () => {
    // Heures d'ouvrage faites pendant la même première demi-heure, tous deux frais et dispos.
    const allure = (metier: 'eleveur' | 'berger', espece: S.EspeceElevage, quoi: 'soin' | 'tonte'): number => {
      const f = ferme({ l: 24, h: 24, etable: 9 });
      let e = auJour(nourrir(f, engager(regler(f.e, { troupes: [troupe(espece, espece === 'vache' ? 4 : 12, { ...(quoi === 'soin' && { mue: 1 }) })], ...(quoi === 'tonte' && { soigne: 9 * 1440 + 360 }) }), metier, { x: f.milieu.x, y: f.milieu.y })), 9, 6);
      const fait = (x: EtatJeu): number => (quoi === 'soin' ? enclos(x).fait : enclos(x).tonte) ?? 0;
      for (let k = 0; k < 600 && !fait(e); k++) e = S.avancer(e, 1 / 60);
      const avant = fait(e);
      return fait(S.avancer(e, 0.5)) - avant;
    };
    const t = { tonte: [allure('eleveur', 'mouton', 'tonte'), allure('berger', 'mouton', 'tonte')], soin: [allure('eleveur', 'chevre', 'soin'), allure('berger', 'chevre', 'soin')], vaches: [allure('eleveur', 'vache', 'soin'), allure('berger', 'vache', 'soin')] };
    console.info('ouvrage en une demi-heure (éleveur, berger)', t);
    for (const [a, b] of [t.soin, t.tonte]) { expect(b! / a!).toBeGreaterThan(1.9); expect(b! / a!).toBeLessThan(2.1); }
    expect(t.vaches[1]! / t.vaches[0]!).toBeLessThan(1);
  });
  it('un journalier berger se présente pour un grand troupeau, pas pour trois moutons', () => {
    const f = ferme();
    const utile = (n: number): boolean => S.lireMetiers(regler(f.e, { troupes: [troupe('mouton', n)] }))!.metiers.find((x) => x.id === 'berger')!.utile;
    expect([utile(3), utile(8)]).toEqual([false, true]);
  });
});

describe('le marchand et la sauvegarde', () => {
  function auMarche(e: EtatJeu, pieces: number): EtatJeu {
    e = jusqua(e, (x) => x.simulation!.personnes.some((p) => p.etal?.etape === 'tenir'), 24 * 14);
    const v = e.simulation!.personnes.find((p) => p.etal)!;
    return avecSim(e, { pieces, personnes: e.simulation!.personnes.map((p) => (p.id === S.ID_JOUEUR ? { ...p, x: v.x + 1.2, y: v.y + 1.2, chemin: [] } : p)) });
  }
  it('vaches, moutons, chèvres, cochons et porcelets, livrés dans l’enclos ; la vache se revend moitié prix', () => {
    const f = ferme();
    let e = auMarche(f.e, 600);
    const id = enclos(e).id;
    e = ok(S.acheterVolaille(e, 'vache', 1)).etat;
    e = ok(S.acheterVolaille(e, 'mouton', 4)).etat;
    e = ok(S.acheterVolaille(e, 'cochon', 2, id, true)).etat;
    expect(e.simulation!.pieces).toBe(600 - 240 - 160 - 30);
    expect(vue(e).troupes.map((t) => t.dit)).toEqual(['1 vache', '4 moutons', '2 porcelets']);
    expect(refus(S.acheterVolaille(e, 'mouton', 3))).toMatch(/plus que 2/);
    expect(refus(S.acheterVolaille(e, 'chevre', 1, id, true))).toMatch(/pas de petits/);
    e = ok(S.vendreVolaille(e, id, 'vache')).etat;
    expect(e.simulation!.pieces).toBe(170 + 120);
    expect(ok(S.acheterVolaille(auMarche(ferme({ etable: 0 }).e, 300), 'mouton')).avis).toMatch(/Pas encore d’étable/);
  });
  it('tout se relit, et une valeur abîmée ne gêne rien', () => {
    const f = ferme();
    const e = regler(f.e, { troupes: [troupe('mouton', 5, { males: 2, mue: 1, tondu: 9000 }), troupe('vache', 2, { malade: 3 })], surplus: 'cuisine', gardes: { mouton: 4 }, depart: { jour: 3, quoi: 'marmite', betes: { mouton: 1 } }, tonte: 0.5, abattre: { mouton: 2 }, decoupe: 0.4, fumier: 7.5 });
    const relue = ok(M.deserialiser(M.serialiser(e)) as { ok: true; etat: EtatJeu }).etat;
    expect(el(relue)).toEqual(el(e));
    const b = JSON.parse(M.serialiser(e)) as { version: number; simulation: { elevage: { enclos: Record<string, unknown>[] } } };
    Object.assign(b.simulation.elevage.enclos[0]!, { surplus: 'dragon', abattre: { dragon: 2, mouton: -1 }, fumier: 'x', tonte: -3 });
    const r = enclos(ok(M.deserialiser(JSON.stringify(b)) as { ok: true; etat: EtatJeu }).etat);
    expect([r.surplus, r.abattre, r.fumier, r.tonte]).toEqual(['eleveur', undefined, undefined, undefined]);
  });
  it('dix petits pas ou un grand : le même troupeau ; et la lecture gardée est celle d’une copie jamais vue', () => {
    const f = ferme();
    const e = auJour(remplir(seul(f, [troupe('vache', 2), troupe('mouton', 6)]), 'meule_foin', 'fourrage', 30), 8);
    let petits = e;
    for (let i = 0; i < 60; i++) petits = S.avancer(petits, 0.5);
    const grand = S.avancer(e, 30);
    expect(el(petits)).toEqual(el(grand));
    for (const x of [e, grand, regler(grand, { surplus: 'cuisine', gardes: { mouton: 3 }, depart: { jour: 9, quoi: 'marmite', betes: { mouton: 1 } } })]) expect(S.lireElevage(x)).toEqual(S.lireElevage(ok(M.deserialiser(M.serialiser(x)) as { ok: true; etat: EtatJeu }).etat));
  });
});
