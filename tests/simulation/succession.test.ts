import { beforeAll, describe, expect, it } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import { avecSim } from '../../src/jeu/banc/ferme';
import { ALIX, donnerLAge, jusqua, maries, unFoyer, uneFamille, uneVieilleFamille } from '../../src/jeu/banc/domaine';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { avoirDe } from '../../src/simulation/avoir';
import { VILLAGE_NEUF } from '../../src/simulation/familles-etat';
import { finTiree, renommerIds } from '../../src/simulation/succession';
import { ok, refus } from './joueur';

/** Lot B5 : l'héritier, passer la main, la fin d'une vie, la pierre. */
beforeAll(() => { M.brancherCarte(generateur, climatPour); S.lecturesSeveres(true); });
const AN = 48 * 1440;
const qui = (e: EtatJeu, id: string): S.Personne | undefined => e.simulation!.personnes.find((p) => p.id === id);
const moi = (e: EtatJeu): S.Personne => qui(e, S.ID_JOUEUR)!;
const relu = (e: EtatJeu): EtatJeu => { const r = M.deserialiser(M.serialiser(e)); if (!r.ok) throw new Error(r.raison); expect(r.reparations).toEqual([]); return r.etat; };
/** Tout ce qui, dans la simulation, porte cet identifiant et parle d'une personne. */
function restes(v: unknown, id: string, ou = 'sim', l: string[] = []): string[] {
  if (v === id && !/\.(statut|donnePar)$/.test(ou)) l.push(ou);
  else if (Array.isArray(v)) v.forEach((x, i) => restes(x, id, `${ou}[${i}]`, l));
  else if (typeof v === 'object' && v !== null) for (const [k, x] of Object.entries(v)) { if (k === id) l.push(`${ou}{${k}}`); restes(x, id, `${ou}.${k}`, l); }
  return l;
}
const passee = (() => { let r: EtatJeu | null = null; return (): EtatJeu => (r ??= ok(S.passerLaMain(uneVieilleFamille())).etat); })();

describe('l’héritier', () => {
  it('l’aîné adulte est proposé d’avance ; on choisit un autre enfant, un ouvrier que l’on adopte, ou un neveu', () => {
    const e = uneVieilleFamille();
    const h = S.lireLignee(e)!.heritage;
    expect(h.choisi).toMatchObject({ nom: 'Thomas', genre: 'enfant' });
    expect(h.liste.map((x) => [x.nom, x.genre, x.dans > 0])).toEqual([['Thomas', 'enfant', false], ['Lise', 'enfant', false], ['Jean', 'enfant', true], [expect.any(String), 'enfant', true], ['Un neveu ou une nièce', 'neveu', false]]);
    expect(S.lireLignee(ok(S.choisirHeritier(e, 'enfant-2')).etat)!.heritage.choisi.nom).toBe('Lise');
    expect(refus(S.choisirHeritier(e, 'personne'))).toMatch(/ne peut pas/);
    expect(refus(S.passerLaMain(unFoyer()))).toMatch(/une famille/);
    expect(refus(S.passerLaMain(uneFamille()))).toMatch(/adulte/);
  });
});

describe('passer la main', () => {
  it('rien ne se perd : même avoir, mêmes pièces, mêmes terres, mêmes réserves, même rang ; l’estime garde les deux tiers', () => {
    const v = uneVieilleFamille();
    const avant = avecSim(v, { familles: { ...v.simulation!.familles!, village: { ...VILLAGE_NEUF, estime: 60 } } });
    const apres = ok(S.passerLaMain(avant)).etat;
    expect(avoirDe(apres)).toEqual(avoirDe(avant));
    const [a, b] = [avant.simulation!, apres.simulation!];
    expect([b.pieces, b.richesse, b.batis, b.faits, b.parcelles]).toEqual([a.pieces, a.richesse, a.batis, a.faits, a.parcelles]);
    expect([apres.maisons, apres.meubles, apres.carte]).toEqual([avant.maisons, avant.meubles, avant.carte]);
    expect(b.stocks.map((s) => s.contenu)).toEqual(a.stocks.map((s) => s.contenu));
    expect(b.familles!.village!.estime).toBeCloseTo(40);
    expect(b.personnes).toHaveLength(a.personnes.length);
  });
  it('chacun garde sa tête, son âge, son métier, son lit ; aucun identifiant ne reste au mauvais', () => {
    const [a, b] = [uneVieilleFamille(), passee()];
    const [thomas, aubin] = [qui(a, 'enfant-1')!, moi(a)];
    const l = b.simulation!.lignee!;
    const ancien = qui(b, l.generations![0]!)!;
    expect(moi(b)).toMatchObject({ nom: 'Thomas', statut: 'joueur', vocation: 'menuisier', x: thomas.x, y: thomas.y, lit: thomas.lit, metiers: thomas.metiers, vie: { ne: thomas.vie!.ne, visage: thomas.vie!.visage } });
    expect(ancien).toMatchObject({ statut: 'solde', x: aubin.x, y: aubin.y, lit: aubin.lit, metiers: aubin.metiers, vie: { ne: aubin.vie!.ne, retraite: true } });
    expect(ancien.nom).not.toBe('Toi');
    expect(restes(b.simulation, 'enfant-1')).toEqual([]);
    expect(moi(b).parente).toEqual({ parents: [ancien.id, ALIX] });
    expect(qui(b, ALIX)!.parente!.conjoint).toBe(ancien.id);
    expect(l.conjoint).toBeUndefined();
    const avant = S.gens(a).find((g) => g.id === 'enfant-1')!.personne;
    expect(S.gens(b).find((g) => g.id === S.ID_JOUEUR)!.personne).toMatchObject({ graine: avant.graine, joueur: true, sexe: avant.sexe });
    expect(S.gens(b).find((g) => g.id === ancien.id)!.personne.joueur).toBeUndefined();
    const v = S.lireLignee(b)!;
    expect(v.enfants).toEqual([]);
    expect(v.proches.map((x) => x.nom)).toEqual(expect.arrayContaining(['Alix', 'Lise', 'Jean', ancien.nom]));
    expect(relu(b).simulation!.lignee).toEqual(JSON.parse(JSON.stringify(l)));
  });
  it('on joue aussitôt : on ordonne, on dort, on fait sa cour ; et l’ancien ne fait plus que des travaux doux', () => {
    const b = passee();
    const e = ok(S.ordonner(b, S.ID_JOUEUR, { genre: 'manger' })).etat;
    let x = S.avancer(e, 1);
    for (let j = 0; j < 4; j++) { x = S.avancer(x, 12); S.lireLignee(x); S.alertes(x); S.lireChronique(x); }
    expect(x.simulation!.personnes.filter((p) => p.statut === 'joueur')).toHaveLength(1);
    expect(S.lireChronique(x)!.maison.some((l) => /Thomas prend la suite d/.test(l.texte))).toBe(true);
    expect(S.lireChronique(x)!.maison[0]!.texte).not.toMatch(/^Tu /);
    const ancien = b.simulation!.lignee!.generations![0]!;
    expect(refus(S.ordonner(b, ancien, { genre: 'abattre', sauvageId: 'x' }))).toBeTruthy();
    expect(S.lireLignee(b)!.promis.every((p) => !['Lise', 'Jean', 'Alix'].includes(p.nom))).toBe(true);
  }, 60_000);
  it('en plein ouvrage, à cheval ou les bras chargés : rien ne casse, et la bête retrouve son maître', () => {
    const e = uneVieilleFamille();
    const s = e.simulation!;
    for (const plus of [{ porte: { bois: 6 } }, { ordres: [{ id: 'ordre-1', donnePar: S.ID_JOUEUR, transmis: true, genre: 'aller' as const, lieu: { x: moi(e).x + 6, y: moi(e).y } }], activite: { genre: 'se_deplacer' as const, etape: 'aller' as const, lieu: { x: moi(e).x + 6, y: moi(e).y, portee: 1 }, ordre: 'ordre-1' } }, { activite: { genre: 'dormir' as const, etape: 'faire' as const, meubleId: moi(e).lit! } }]) {
      for (const id of [S.ID_JOUEUR, 'enfant-1']) {
        const x = avecSim(e, { personnes: s.personnes.map((p) => (p.id === id ? { ...p, ...plus } : p)) });
        const y = S.avancer(ok(S.passerLaMain(x)).etat, 30);
        expect(restes(y.simulation, 'enfant-1')).toEqual([]);
        expect(y.simulation!.personnes.map((p) => p.id).filter((p, i, l) => l.indexOf(p) !== i)).toEqual([]);
      }
    }
    const bete = s.attelage!.betes[0]!;
    const x = avecSim(e, { attelage: { ...s.attelage!, betes: s.attelage!.betes.map((b) => (b.id === bete.id ? { ...b, meneur: S.ID_JOUEUR, x: moi(e).x + 0.8, y: moi(e).y } : b)) }, personnes: s.personnes.map((p) => (p.id === S.ID_JOUEUR ? { ...p, mene: { bete: bete.id, avec: 'bat' as const } } : p)) });
    const y = ok(S.passerLaMain(x)).etat;
    expect(y.simulation!.personnes.every((p) => !p.mene)).toBe(true);
    expect(y.simulation!.attelage!.betes[0]!.meneur).toBeUndefined();
  }, 120_000);
  it('ce que l’ancien savait en maître s’apprend deux fois plus vite', () => {
    const e = uneVieilleFamille();
    const x = avecSim(e, { personnes: e.simulation!.personnes.map((p) => (p.id === S.ID_JOUEUR ? { ...p, metiers: { ...p.metiers, macon: 1.25 } } : p)) });
    expect(ok(S.passerLaMain(x)).etat.simulation!.lignee!.savoir).toContain('macon');
  });
  it('renommer : les clés, les listes, la fin d’une clé de travail ; jamais un rôle ; et rien d’autre ne change d’objet', () => {
    const noms = new Map([['joueur', 'aieul-1'], ['enfant-1', 'joueur']]);
    const intact = { a: [1, { b: 'x' }] };
    const r = renommerIds({ intact, statut: 'joueur', donnePar: 'joueur', outres: { joueur: 1, 'enfant-1': 2 }, l: ['enfant-1', 'autre'], cle: 'd:soif/plein/joueur' }, noms) as Record<string, unknown>;
    expect(r).toEqual({ intact, statut: 'joueur', donnePar: 'joueur', outres: { 'aieul-1': 1, joueur: 2 }, l: ['joueur', 'autre'], cle: 'd:soif/plein/aieul-1' });
    expect(r['intact']).toBe(intact);
  });
});

describe('la fin d’une vie', () => {
  it('entre 66 et 76 ans, annoncée un an avant, et le jour ne bouge plus', () => {
    for (let i = 0; i < 300; i++) { const a = finTiree(7, { id: `x-${i}`, vie: { ne: 0, visage: i * 37 } }) / AN; expect(a).toBeGreaterThanOrEqual(66); expect(a).toBeLessThanOrEqual(76); }
    const e = donnerLAge(uneVieilleFamille(), S.ID_JOUEUR, 79);
    const x = S.avancer(e, 24);
    const fin = moi(x).vie!.fin!;
    expect((fin - x.simulation!.pas) / 1440).toBeGreaterThan(46);
    expect(S.alertes(x).some((a) => /Tes forces baissent.*Thomas prendra ta suite/.test(a.phrase))).toBe(true);
    expect(moi(S.avancer(x, 72)).vie!.fin).toBe(fin);
  });
  it('affamé, gelé, épuisé : avant 66 ans, personne ne meurt', () => {
    let e = maries(unFoyer());
    e = avecSim(e, { stocks: [], personnes: e.simulation!.personnes.map((p) => ({ ...p, sante: 0, besoins: { faim: 1, sommeil: 1, froid: 1, repos: 1 } })) });
    const n = e.simulation!.personnes.filter((p) => p.statut !== 'libre').length;
    expect(S.avancer(e, 24 * 12).simulation!.personnes.filter((p) => p.statut !== 'libre').length).toBe(n);
  }, 60_000);
  const proche = (e: EtatJeu, id: string): EtatJeu => { const x = S.avancer(donnerLAge(e, id, 79), 24); return avecSim(x, { personnes: x.simulation!.personnes.map((p) => (p.id === id ? { ...p, vie: { ...p.vie, fin: x.simulation!.pas + 1440 } } : p)) }); };
  it('la nuit où tu t’éteins, l’aîné prend la suite le matin même ; ta page reste, et la pierre l’ouvre', () => {
    const e = proche(uneVieilleFamille(), S.ID_JOUEUR);
    const avoir = avoirDe(e).familles.maisons;
    let x = jusqua(e, (y) => !!y.simulation!.lignee!.passage, 72);
    const l = x.simulation!.lignee!;
    expect(l.passage).toMatchObject({ vers: 'Thomas', deces: true });
    expect(moi(x).nom).toBe('Thomas');
    const id = l.generations![0]!;
    expect(qui(x, id)).toBeUndefined();
    expect(restes({ ...x.simulation, lignee: undefined }, id).filter((o) => !/parents/.test(o))).toEqual([]);
    expect(S.lireAncien(x, id)).toMatchObject({ sort: 'mort', phrase: expect.stringMatching(/s’est éteint paisiblement/) });
    expect(avoirDe(x).familles.maisons).toBeGreaterThan(avoir * 0.98);
    x = ok(S.voulezPierre(x, id)).etat;
    x = ok(M.poserExterieur(x, { type: S.PIERRE, point: { x: moi(x).x + 14, y: moi(x).y + 12 } })).etat;
    const pierre = x.exterieurs.at(-1)!.id;
    expect(S.lirePierre(x, pierre)!.id).toBe(id);
    x = S.avancer(x, 2);
    expect(x.simulation!.lignee!.pierres).toEqual({ [pierre]: id });
    expect(S.lireArbre(x, 1)!.couple[0]!.id).toBe(id);
    expect(S.lireArbre(x)).toMatchObject({ rang: 2, sur: 2 });
    expect(relu(x).simulation!.lignee).toEqual(JSON.parse(JSON.stringify(x.simulation!.lignee)));
  }, 60_000);
  it('sans enfant adulte, un neveu arrive ; tes enfants trop jeunes, elle attend les dix-huit ans de l’aîné', () => {
    const seul = jusqua(proche(maries(unFoyer()), S.ID_JOUEUR), (y) => !!y.simulation!.lignee!.passage, 72);
    expect(moi(seul)).toMatchObject({ statut: 'joueur' });
    expect(S.ageAffiche(seul, S.ID_JOUEUR)).toBe(22);
    expect(() => S.avancer(seul, 48)).not.toThrow();
    const jeunes = S.avancer(donnerLAge(uneFamille(), S.ID_JOUEUR, 79), 24);
    const aine = qui(jeunes, 'enfant-1')!;
    expect(moi(jeunes).vie!.fin!).toBeGreaterThanOrEqual(aine.vie!.ne! + 18 * AN);
  }, 60_000);
  it('ton conjoint s’éteint : tu es seul de nouveau, et l’on se remarie un an plus tard', () => {
    const e = proche(uneVieilleFamille(), ALIX);
    const x = jusqua(e, (y) => !qui(y, ALIX), 72);
    expect(moi(x).parente?.conjoint).toBeUndefined();
    expect(x.simulation!.lignee).toMatchObject({ veuf: expect.any(Number) });
    expect(S.lireLignee(x)!.adieu!.nom).toBe('Alix');
    expect(S.lireLignee(x)!.promis).toEqual([]);
  }, 60_000);
});

describe('ceux qui n’héritent pas', () => {
  it('une dot : il part, les pièces aussi, et sa page reste', () => {
    const e = uneVieilleFamille();
    const x = ok(S.doter(e, 'enfant-2')).etat;
    expect(e.simulation!.pieces - x.simulation!.pieces).toBe(200);
    expect(qui(x, 'enfant-2')).toBeUndefined();
    expect(S.lireAncien(x, 'enfant-2')).toMatchObject({ sort: 'parti' });
    expect(refus(S.doter(e, 'enfant-3'))).toMatch(/dix-huit ans/);
    expect(refus(S.doter(avecSim(e, { pieces: 20 }), 'enfant-2'))).toMatch(/manque 180/);
  });
  it('une terre : il la demande comme une famille ; refusée, l’aide revient', () => {
    let e = uneVieilleFamille();
    e = avecSim(e, { richesse: { ...e.simulation!.richesse!, niveau: 8, rang: 2 }, familles: { ...e.simulation!.familles!, familles: [] } });
    const x = ok(S.donnerUneTerre(e, 'enfant-2')).etat;
    const f = x.simulation!.familles!.familles.at(-1)!;
    expect(f).toMatchObject({ fondateur: 'enfant-2', etape: 'attend', bourse: 200 });
    expect(x.simulation!.pieces).toBe(e.simulation!.pieces - 200);
    const non = ok(S.refuserFamille(x, f.id)).etat;
    expect(non.simulation!.pieces).toBe(e.simulation!.pieces);
    expect(qui(non, 'enfant-2')).toBeDefined();
  });
});
