import { beforeAll, describe, expect, it } from 'vitest';
import { FOUR_LEGENDE } from '../../src/donnees/legendes';
import { METIERS, type IdMetier } from '../../src/donnees/metiers';
import { MEUBLES } from '../../src/donnees/meubles';
import * as R from '../../src/donnees/recettes';
import type { IdRessource } from '../../src/donnees/ressources';
import { coutAmelioration, coutRessource, finitionNeuve } from '../../src/economie';
import type { EtatJeu } from '../../src/jeu/contrat';
import { peupler } from '../../src/jeu/interface/morceaux';
import { origineMinerale, parRubrique } from '../../src/jeu/interface/royaume/donnees';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { attendues } from '../../src/simulation/commerce';
import type { Contenu } from '../../src/simulation/contrat';
import { EQUIPEMENTS } from '../../src/simulation/donnees/attelage';
import { ATTENDUES, COFFRE, COFFRE_ATTENDU, COFFRE_METAL, COFFRE_RARE, MARCHAND } from '../../src/simulation/donnees/commerce';
import { FICHES_GIBIER } from '../../src/simulation/donnees/chasse';
import { TOUTES_CULTURES } from '../../src/simulation/donnees/cultures';
import { PIERRES, RECETTES_FOUR } from '../../src/simulation/donnees/fours';
import { BELLE_PIERRE, FILONS_MINE } from '../../src/simulation/donnees/montagne';
import { NIVEAUX_OBJETS, type NiveauObjet } from '../../src/simulation/donnees/niveaux-objets';
import { FACONS, FACONS_AUX_BARRES } from '../../src/simulation/donnees/outils';
import { COLLETS } from '../../src/simulation/donnees/peche';
import { EQUIPEMENT_PUITS } from '../../src/simulation/donnees/soif';
import { GLANAGE } from '../../src/simulation/donnees/travaux';
import { TOITS_USES } from '../../src/simulation/donnees/usure';
import { composer } from '../../src/simulation/gens';
import { brancher, depart, ok } from './joueur';

beforeAll(brancher);
const ids = (c: object): IdRessource[] => Object.keys(c) as IdRessource[];

/** Elles se font au pays, et restent pourtant sur la charrette : tous les pays n'ont pas de calcaire (décision du créateur) ; et une partie qui attendait son verre du marchand continue de le recevoir (chapitre 6). Les tapis se tissent (chapitre 6), mais restent sur la charrette tant que l'on n'en a pas tissé un soi-même (`quittees`) : le métier à tisser vient tard. */
const DEUX_SOURCES: Readonly<Partial<Record<IdRessource, string>>> = { marbre_poli: 'polis du marbre brut sur un banc de polisseur, ou attends le marchand', verre: 'fonds du sable dans un four de verrier, ou attends le marchand', tapis: 'tisses-en sur un métier à tisser, ou attends le marchand' };
/** Ce que le jeu donne vraiment, le marchand des matières attendues mis à part. */
const SOURCES = new Set<IdRessource>([
  ...ids(GLANAGE), ...Object.values(TOUTES_CULTURES).flatMap((c) => ids(c.recolte)), ...ids(COLLETS.donne), 'poisson', 'planches', 'pierre_taillee',
  // Chapitre 5 : les fourrures ne viennent que de la chasse. Les plumes en viennent aussi, mais restent sur la charrette : chacun n'est pas forcé de chasser.
  ...Object.values(FICHES_GIBIER).flatMap((f) => ids(f.donne)).filter((r) => r !== 'plumes'),
  ...[...COFFRE, ...COFFRE_METAL, ...COFFRE_RARE].map(([r]) => r),
  // Le lin à filer : la moisson du lin, une fois un métier à tisser bâti (`aFiler`, `champs.ts`).
  'lin',
  // Chapitre 6 : les rangs de vigne (`treilles.ts`).
  'raisin',
  // Un filon de marbre, dans un massif de calcaire, sort en blocs (`gisementEn`).
  'marbre',
  ...Object.values(RECETTES_FOUR).map((r) => r.produit.ressource).filter((r) => !Object.hasOwn(DEUX_SOURCES, r)), ...ids(PIERRES), ...FILONS_MINE.map((f) => f.ressource), ...Object.values(BELLE_PIERRE.massifs),
]);

interface Pose { id: string; materiaux: Contenu; fiche?: NiveauObjet | undefined; metier?: IdMetier }
const N = NIVEAUX_OBJETS;
const table = (famille: string, l: Readonly<Record<string, R.Recette>>, fiche: (id: string) => NiveauObjet | undefined): Pose[] =>
  Object.entries(l).map(([id, r]) => ({ id: `${famille}/${id}`, materiaux: r.materiaux, fiche: fiche(id), metier: r.metier }));
/** Toutes les recettes du jeu qui se posent, se bâtissent, s'embellissent, se fabriquent ou se réparent. */
const RECETTES: Pose[] = [
  ...table('meuble', R.RECETTES_MEUBLES, (id) => N.meuble[id]),
  ...table('dehors', R.RECETTES_EXTERIEUR, (id) => N.dehors[id] ?? N.cloture[id] ?? N.nature[id]),
  ...Object.entries(R.RECETTES_MURS).flatMap(([id, r]) => table(`mur/${id}`, r as unknown as Record<string, R.Recette>, () => N.mur[id])),
  ...table('sol', R.RECETTES_SOLS, (id) => N.sol[id]), ...table('toit', R.RECETTES_TOITS, (id) => N.toit[id]), ...table('ouverture', R.RECETTES_OUVERTURES, (id) => N.ouverture[id]),
  ...table('pont', R.RECETTES_PONTS, () => undefined), ...table('portail', R.RECETTES_PORTAILS, () => undefined),
  ...table('finition', R.RECETTES_FINITIONS, (id) => N.finition[id]),
  ...Object.entries(R.RECETTES_GARNITURES).flatMap(([f, l]) => table(`garniture/${f}`, l, (id) => N.garniture[`${f}/${id}`])),
  ...Object.entries(R.RECETTES_GARNITURES_ROYALES).flatMap(([f, l]) => l.map((r, i): Pose => ({ id: `prestige/${f}/${i}`, materiaux: r.materiaux, fiche: N.prestige[`${f}/${i}`], metier: r.metier }))),
  ...Object.entries(EQUIPEMENTS).map(([id, e]): Pose => ({ id: `équipement/${id}`, materiaux: e.materiaux })), { id: 'équipement/puits', materiaux: EQUIPEMENT_PUITS.materiaux }, { id: 'grand four', materiaux: FOUR_LEGENDE.materiaux },
  // Mithril et runite restent éteints : décision du créateur.
  ...Object.entries({ ...FACONS, ...FACONS_AUX_BARRES }).filter(([id]) => id !== 'mithril' && id !== 'runite').map(([id, f]): Pose => ({ id: `outil/${id}`, materiaux: f.materiaux })),
  ...Object.entries(RECETTES_FOUR).map(([id, r]): Pose => ({ id: `fournée/${id}`, materiaux: r.materiaux })),
  ...Object.entries(TOITS_USES).map(([id, t]): Pose => ({ id: `réparer/${id}`, materiaux: { [t.ressource]: t.parMetre } })),
];
const visible = (f: NiveauObjet | undefined, niveau: number): boolean => !!f && !f.attend && (!!f.libre || f.niveau <= niveau + 3);
const apporte = (r: IdRessource, niveau: number): number => (COFFRE_ATTENDU.find(([x]) => x === r)![1].filter(([des]) => des <= niveau).at(-1)?.[1]) ?? 0;

describe('tout ce que demande le jeu entier se trouve quelque part', () => {
  it('chaque matière de chaque recette a une source ; les attendues n’en ont pas d’autre que le marchand', () => {
    expect(RECETTES.length).toBeGreaterThan(330);
    expect(RECETTES.flatMap((x) => ids(x.materiaux).filter((r) => !SOURCES.has(r) && !ATTENDUES.has(r)).map((r) => `${x.id} : ${r}`))).toEqual([]);
    // Le jour où un métier la donne, elle quitte la charrette : cet essai le rappelle.
    expect([...ATTENDUES].filter((r) => SOURCES.has(r))).toEqual([]);
    const sans = RECETTES.filter((x) => ids(x.materiaux).some((r) => ATTENDUES.has(r)));
    expect(sans.length).toBeGreaterThan(110);
    expect([...ATTENDUES].filter((r) => !sans.some((x) => x.materiaux[r]))).toEqual([]);
    // Et leurs métiers s'apprennent déjà.
    expect(sans.filter((x) => x.metier && METIERS[x.metier].attend).map((x) => x.id)).toEqual([]);
  });
  it('elle vient dès qu’un objet que l’on voit en demande, jamais avant, et il y en a assez pour lui', () => {
    for (let niveau = 1; niveau <= 30; niveau++) for (const r of ATTENDUES) {
      const besoins = RECETTES.filter((x) => visible(x.fiche, niveau) && x.materiaux[r] && !x.id.startsWith('mur/') && !x.id.startsWith('finition/')).map((x) => ({ id: x.id, q: x.materiaux[r]! * (/^(toit|sol)\//.test(x.id) ? 12 : 1) }));
      // Une finition se paie selon la taille du meuble, étapes d'avant comprises.
      for (const [f, fiche] of Object.entries(N.finition)) if (f !== 'brut' && visible(fiche, niveau)) for (const id of Object.keys(MEUBLES)) {
        if (!visible(N.meuble[id], niveau) || R.RECETTES_MEUBLES[id]!.ouvrage === undefined) continue;
        let cout: Contenu = {};
        try { cout = coutAmelioration(id, finitionNeuve(id), f as 'peint').materiaux; } catch { /* Ce meuble a déjà mieux. */ }
        if (cout[r]) besoins.push({ id: `${f} : ${id}`, q: cout[r]! });
      }
      const q = apporte(r, niveau);
      expect(q > 0, `${r} au niveau ${niveau}`).toBe(besoins.length > 0);
      expect(besoins.filter((b) => b.q > q + 1e-6).map((b) => `${niveau} ${r} ${q} : ${b.id} ${b.q}`)).toEqual([]);
    }
  });
});

describe('les productions du chapitre 6, sur un pays où manque un gisement', () => {
  // Ce que tous les pays ont : une montagne et ses étages (toute mine), de la terre humide, des champs, des bêtes, le marchand. Ce que certains n'ont pas : le calcaire, le marbre, le grès, et une rive.
  const PARTOUT = new Set<IdRessource>([
    ...ids(GLANAGE).filter((r) => r !== 'sable' && r !== 'sel'), ...Object.values(TOUTES_CULTURES).flatMap((c) => ids(c.recolte)), ...Object.values(FICHES_GIBIER).flatMap((f) => ids(f.donne)), ...FILONS_MINE.map((f) => f.ressource),
    ...[...COFFRE, ...COFFRE_METAL, ...COFFRE_RARE, ...COFFRE_ATTENDU].map(([r]) => r), 'planches', 'pierre_taillee', 'lin', 'raisin',
  ]);
  /** Se trouve-t-il sans calcaire, sans marbre, sans grès et sans rive ? */
  const partout = (r: IdRessource, vus: readonly IdRessource[] = []): boolean =>
    PARTOUT.has(r) || (!vus.includes(r) && [...Object.values(RECETTES_FOUR).filter((x) => x.produit.ressource === r).map((x) => ids(x.materiaux)), ...Object.entries(PIERRES).filter(([x]) => x === r).map(([, x]) => [x.brute])].some((l) => l.every((x) => partout(x, [...vus, r]))));
  it('bâtir : tout se trouve partout, et rien ne demande de chaux ni de calcaire', () => {
    const l = [...(['four_verrier', 'pressoir', 'petite_serre', 'grande_serre', 'rang_vigne'] as const).map((x) => [x, R.RECETTES_EXTERIEUR[x]!] as const), ...(['table_couture', 'pupitre_copiste', 'etabli_orfevre', 'metier_tisser', 'metier_tapisserie', 'bibliotheque', 'tapis_noue', 'tapis_haute_laine', 'tapis_apparat'] as const).map((x) => [x, R.RECETTES_MEUBLES[x]!] as const)];
    expect(l.flatMap(([id, r]) => ids(r.materiaux).filter((x) => !partout(x)).map((x) => `${id} : ${x}`))).toEqual([]);
    expect([partout('chaux'), partout('calcaire')]).toEqual([false, false]);
  });
  it('tout le catalogue : ce qui ne se fait pas sur un pays sans calcaire, sans grès, sans marbre ou sans rive ; rien de plus ne doit s’y ajouter', () => {
    const manque = (r: IdRessource): string[] => RECETTES.filter((x) => x.materiaux[r]).map((x) => x.id);
    const introuvables = [...new Set(RECETTES.flatMap((x) => ids(x.materiaux)))].filter((r) => !partout(r));
    // La chaux : les murs, les sols et les ponts de pierre ou de brique, les fourneaux, les rangements de pierre et de marbre. Les fours du village et du verrier s'en passent.
    expect(Object.fromEntries(introuvables.map((r) => [r, manque(r).length]))).toEqual({ chaux: 45, sable: 7, gres: 6, calcaire: 4, marbre: 1, bouteilles: 1 });
    expect(manque('chaux')).not.toEqual(expect.arrayContaining(['dehors/four_banal']));
    expect(manque('chaux')).not.toEqual(expect.arrayContaining(['dehors/four_verrier']));
  });
  it('faire : seul le sable manque, là où il n’y a pas de rive, et avec lui les bouteilles ; le marchand y vend le verre', () => {
    const NEUFS = new Set(['four_verrier', 'pressoir', 'petite_serre', 'grande_serre', 'table_couture', 'pupitre_copiste', 'etabli_orfevre', 'metier_tisser', 'metier_tapisserie']);
    const l = Object.entries(RECETTES_FOUR).filter(([, r]) => NEUFS.has(r.atelier));
    expect(l.length).toBeGreaterThan(25);
    expect(l.flatMap(([id, r]) => ids(r.materiaux).filter((x) => !partout(x)).map((x) => `${id} : ${x}`)).sort()).toEqual(['bouteilles : sable', 'verre : sable', 'vin_bouteille : bouteilles']);
    expect(PARTOUT.has('verre')).toBe(true);
  });
});

describe('le marchand les apporte de temps en temps', () => {
  let passages: number[] = [];
  beforeAll(() => { passages = Array.from({ length: 480 }, (_, j) => j).filter((j) => S.prochainPassage(j).dans === 0); });
  it('deux par passage, à tour de rôle : chacune revient avant un an', () => {
    expect(passages).toHaveLength(60);
    for (const niveau of [1, 7, 11, 16, 20, 30]) {
      const la = COFFRE_ATTENDU.filter(([r]) => apporte(r, niveau)).map(([r]) => r);
      const vus = passages.map((j) => attendues(j, niveau));
      for (const c of vus) expect(ids(c)).toHaveLength(MARCHAND.attendues);
      for (let i = 0; i + Math.ceil(la.length / 2) <= vus.length; i++) expect(new Set(vus.slice(i, i + Math.ceil(la.length / 2)).flatMap(ids)).size, `niveau ${niveau}, passage ${i}`).toBe(la.length);
      expect(Math.ceil(la.length / 2)).toBeLessThanOrEqual(6);
    }
  });
  it('ce qui manque aux chantiers passe devant, sans que l’une prive toujours les autres', () => {
    expect(ids(attendues(passages[0]!, 10, new Set(['laine', 'teinture']))).sort()).toEqual(['laine', 'teinture']);
    const trois = new Set<IdRessource>(['laine', 'verre', 'cire', 'plumes', 'suif']);
    expect(new Set(passages.slice(0, 6).flatMap((j) => ids(attendues(j, 16, trois))))).toEqual(trois);
  });
  it('deux fois leur valeur, et l’on dit vrai : « Tout montrer », le chantier', () => {
    for (const r of ATTENDUES) {
      expect(S.prixVente(r)).toBeCloseTo(coutRessource(r) * 2, 6);
      expect(S.prixVente(r)).toBeGreaterThan(S.prixAchat(r));
      expect(origineMinerale(r)).toBe('Acheté au marchand ambulant');
      expect(S.ouTrouver({ simulation: { fours: {} } }, r)).toBe(DEUX_SOURCES[r] ?? 'le marchand en apporte de temps en temps');
      expect(S.ouTrouver({ simulation: {} }, r)).toBeUndefined();
    }
    expect(S.prixVente('fer')).toBeCloseTo(coutRessource('fer') * 1.25, 6);
    const lignes = parRubrique([], true, true).flatMap((g) => g.lignes);
    expect(lignes.filter((l) => ATTENDUES.has(l.id)).map((l) => l.ou)).toEqual(Array(10).fill('Acheté au marchand ambulant'));
  });
  it('on ne boit pas le lait des peintures tant qu’il y a autre chose', () => {
    expect(composer({ lait: 4, pain: 8 }, 1, false, [])).toEqual({ pain: 2 });
    expect(composer({ lait: 4, pain: 1 }, 1, false, []).lait).toBeCloseTo(1.25, 6);
  });
  it('en vrai : une torche attend du suif, il en apporte, on l’achète, elle se finit', { timeout: 120_000 }, () => {
    let e: EtatJeu = peupler(depart(7), true);
    const p = e.simulation!.personnes[0]!;
    e = ok(M.poserMeuble(e, { type: 'torche', point: { x: p.x + 2, y: p.y + 2 }, angle: 0 })).etat;
    e = S.avancer(e, 1);
    const torche = e.meubles.at(-1)!.id;
    expect(S.manqueEnTout(e).map((l) => l.ressource)).toContain('suif');
    const etal = (): Contenu | undefined => e.simulation!.personnes.find((x) => x.etal?.etape === 'tenir')?.etal!.coffre;
    for (let h = 0; h < 24 * 5 && !etal(); h++) e = S.avancer(e, 1);
    expect(etal()!.suif).toBe(4);
    expect(ids(etal()!).filter((r) => ATTENDUES.has(r))).toHaveLength(2);
    const marchand = e.simulation!.personnes.find((x) => x.etal)!;
    e = { ...e, simulation: { ...e.simulation!, pieces: 500, stocks: e.simulation!.stocks.map((s, i) => (i ? s : { ...s, contenu: { ...s.contenu, fer: 2, bois: 10, pain: 30 } })), personnes: e.simulation!.personnes.map((x) => (x.id === S.ID_JOUEUR ? { ...x, x: marchand.x, y: marchand.y + 1.8, chemin: [] } : x)) } };
    e = ok(S.echanger(e, {}, { suif: 1 })).etat;
    expect(e.simulation!.pieces).toBe(495);
    for (let j = 0; j < 4 && !S.estFait(e, torche); j++) e = S.avancer(e, 24);
    expect(S.estFait(e, torche)).toBe(true);
  });
});
