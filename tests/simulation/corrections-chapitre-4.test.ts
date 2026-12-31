import { beforeAll, describe, expect, it } from 'vitest';
import { FOUR_LEGENDE } from '../../src/donnees/legendes';
import { RECETTES_EXTERIEUR, RECETTES_MEUBLES } from '../../src/donnees/recettes';
import type { IdRessource } from '../../src/donnees/ressources';
import type { EtatJeu } from '../../src/jeu/contrat';
import { peupler as peuplerTout } from '../../src/jeu/interface/morceaux';
import { origineMinerale } from '../../src/jeu/interface/royaume/donnees';
import * as S from '../../src/simulation';
import { marchandises } from '../../src/simulation/commerce';
import type { Contenu, Simulation } from '../../src/simulation/contrat';
import { EQUIPEMENTS } from '../../src/simulation/donnees/attelage';
import { COFFRE, COFFRE_METAL, COFFRE_RARE, MARCHAND, PRODUITES_ICI } from '../../src/simulation/donnees/commerce';
import { RUCHES } from '../../src/simulation/donnees/elevage';
import { TOUTES_CULTURES } from '../../src/simulation/donnees/cultures';
import { ATELIERS, PIERRES, RECETTES_FOUR } from '../../src/simulation/donnees/fours';
import { BELLE_PIERRE, FILONS_MINE } from '../../src/simulation/donnees/montagne';
import { FACONS, FACONS_AUX_BARRES } from '../../src/simulation/donnees/outils';
import { COLLETS } from '../../src/simulation/donnees/peche';
import { EQUIPEMENT_PUITS, OUTRE } from '../../src/simulation/donnees/soif';
import { GLANAGE } from '../../src/simulation/donnees/travaux';
import { ouvrir } from '../../src/simulation/monde';
import { FICHES_GIBIER } from '../../src/simulation/donnees/chasse';
import { seGate } from '../../src/simulation/rangement';
import { niveauObjet, visibleAuNiveau } from '../../src/simulation/richesse';
import { relireRichesse } from '../../src/simulation/richesse-etat';
import { brancher, depart, jours, ok, phrases } from './joueur';

beforeAll(brancher);
const ids = (c: object): IdRessource[] => Object.keys(c) as IdRessource[];

describe('tout ce que demande le chapitre 4 se trouve quelque part', () => {
  /** Une vraie source en jeu. Un atelier du catalogue que l'on ne peut pas bâtir (tannerie, ébénisterie) n'en est pas une. */
  const sources = new Set<IdRessource>([
    ...ids(GLANAGE), ...Object.values(TOUTES_CULTURES).flatMap((c) => ids(c.recolte)), ...ids(COLLETS.donne), 'planches', 'pierre_taillee',
    ...[...COFFRE, ...COFFRE_METAL, ...COFFRE_RARE].map(([r]) => r),
    // Les bêtes et les ruches (chapitre 5), pour les ateliers qui s'en servent.
    ...ids(PRODUITES_ICI), ...Object.values(RUCHES).flatMap((x) => ids(x.main)),
    // Le lin à filer : la moisson du lin, une fois un métier à tisser bâti.
    'lin',
    // Chapitre 6 : les rangs de vigne (`treilles.ts`).
    'raisin',
    // Le chapitre 5 : la teinture du marchand, et les filons de marbre d'un massif de calcaire, qui sortent en blocs (`gisementEn`).
    'teinture', 'marbre',
    // La chasse : les fourrures n'ont pas d'autre source.
    ...Object.values(FICHES_GIBIER).flatMap((g) => ids(g.donne)),
    ...Object.values(RECETTES_FOUR).map((r) => r.produit.ressource), ...ids(PIERRES), ...FILONS_MINE.map((f) => f.ressource), ...Object.values(BELLE_PIERRE.massifs),
  ]);
  const recettes: [string, Contenu][] = [
    ...Object.keys(ATELIERS).concat('parc_minerai', 'appentis_charbon', 'puits_fortune', 'puits', 'tas_pierres', 'meule_affuter').flatMap((id): [string, Contenu][] => (RECETTES_EXTERIEUR[id] ? [[id, RECETTES_EXTERIEUR[id]!.materiaux]] : [])),
    ...['ratelier_barres', 'ecrin_gemmes', 'cruche_bols', 'tonneau', 'caisse'].map((id): [string, Contenu] => [id, RECETTES_MEUBLES[id]!.materiaux]),
    ...Object.entries(EQUIPEMENTS).map(([id, e]): [string, Contenu] => [id, e.materiaux]), ['équipement du puits', EQUIPEMENT_PUITS.materiaux],
    ...(['bois', 'fer', 'bronze', 'acier'] as const).map((id): [string, Contenu] => [`outil de ${id}`, FACONS[id].materiaux]), ...Object.entries(FACONS_AUX_BARRES).map(([id, f]): [string, Contenu] => [`outil de ${id} en barres`, f.materiaux]),
    ...Object.entries(RECETTES_FOUR).map(([id, r]): [string, Contenu] => [`fournée ${id}`, r.materiaux]), ...Object.values(PIERRES).map((p): [string, Contenu] => [p.brute, { [p.brute]: p.nombre }]), ['grand four', FOUR_LEGENDE.materiaux],
  ];
  it('fours, rangements, puits, équipements, outils et fournées', () => {
    expect(recettes.length).toBeGreaterThan(35);
    for (const id of ['four_fondeur', 'ecrin_gemmes', 'puits', 'puits_fortune']) expect(recettes.map(([x]) => x)).toContain(id);
    expect(recettes.flatMap(([id, c]) => ids(c).filter((r) => !sources.has(r)).map((r) => `${id} : ${r}`))).toEqual([]);
    expect(OUTRE.recettes.some((c) => ids(c).every((r) => sources.has(r)))).toBe(true);
  });
  it('bois précieux, cuir et chaux : une fois par saison chacun, sans rien ôter aux autres marchandises', () => {
    const passages = Array.from({ length: 480 }, (_, j) => j).filter((j) => S.prochainPassage(j).dans === 0);
    expect(passages).toHaveLength(60);
    const premiers = new Set<number>();
    for (const graine of [1, 7, 42, 138]) for (let i = 0; i < passages.length; i += 2) {
      const deux = [passages[i]!, passages[i + 1]!].map((j) => marchandises(graine, j, false, true));
      for (const [r, q] of COFFRE_RARE) expect(deux.map((c) => c[r] ?? 0).sort((x, y) => x - y), `${graine}/${passages[i]}/${r}`).toEqual([0, q]);
      expect(deux.map((c) => Object.keys(c).length).sort((x, y) => x - y)).toEqual([MARCHAND.sortes + 1, MARCHAND.sortes + 2]);
      premiers.add(deux[0]!['bois_precieux'] ? 0 : 1);
    }
    expect(premiers.size).toBe(2);
    // Fours éteints : comme avant.
    expect(Object.keys(marchandises(1, passages[0]!, false))).toHaveLength(MARCHAND.sortes);
    expect(S.prixVente('bois_precieux')).toBeCloseTo(37.5, 6);
    expect([origineMinerale('bois_precieux'), origineMinerale('cuir')]).toEqual(['Acheté au marchand ambulant', 'Cuve de tanneur, ou acheté au marchand ambulant']);
  });
  it('un débutant ne se voit pas proposer le bois précieux ; qui voit l’écrin, si', { timeout: 120_000 }, () => {
    const pays = peuplerTout(depart(7), true);
    const apporte = (niveau: number): Set<string> => {
      const rang = Math.ceil(niveau / 5);
      const vus = new Set<string>();
      let e: EtatJeu = { ...pays, simulation: { ...pays.simulation!, richesse: { ...pays.simulation!.richesse!, niveau, rang } } };
      for (let j = 0; j < 11; j++) {
        e = jours(e, 1);
        // Le niveau que l'on essaie, quoi que vaille ce pays.
        e = { ...e, simulation: { ...e.simulation!, richesse: { ...e.simulation!.richesse!, niveau, rang } } };
        for (const p of e.simulation!.personnes) for (const r of Object.keys(p.etal?.coffre ?? {})) vus.add(r);
        for (let h = 0; h < 24 && !e.simulation!.personnes.some((p) => p.etal) && [2, 8].includes(j); h++) {
          e = S.avancer(e, 1);
          for (const p of e.simulation!.personnes) for (const r of Object.keys(p.etal?.coffre ?? {})) vus.add(r);
        }
      }
      return vus;
    };
    expect(visibleAuNiveau('ecrin_gemmes', 17)).toBe(false);
    expect(visibleAuNiveau('ecrin_gemmes', 18)).toBe(true);
    expect(niveauObjet('matiere/bois_precieux')! - 3).toBeLessThanOrEqual(18);
    // La chaux : dès que l'on peut poser un four de verrier, le niveau 6, et pas avant ; un four en demande quatre sacs.
    expect([apporte(5).has('chaux'), apporte(6).has('chaux')]).toEqual([false, true]);
    expect(COFFRE_RARE.find(([r]) => r === 'chaux')![1]).toBeGreaterThanOrEqual(RECETTES_EXTERIEUR['four_verrier']!.materiaux.chaux!);
    const [bas, haut] = [apporte(3), apporte(18)];
    expect(bas).toContain('cuir');
    expect(bas).not.toContain('bois_precieux');
    expect(haut).toContain('bois_precieux');
  });
});

describe('fortune en baisse : la vraie cause, la plus grosse', () => {
  const sim = (e: EtatJeu, plus: Partial<Simulation>): EtatJeu => ({ ...e, simulation: { ...e.simulation!, ...plus } });
  const cause = (e: EtatJeu): string => S.lireRichesse(e)!.sousLeSeuil!.cause;
  /** Un pays riche, au niveau que vaut son avoir, qui a tenu une heure. */
  const riche = (() => {
    let vu: EtatJeu | null = null;
    return (): EtatJeu => (vu ??= (() => {
      const e = peuplerTout(depart(7), true);
      const s = e.simulation!;
      const plein = sim(e, { pieces: 9000, stocks: s.stocks.map((x, i) => (i ? x : { ...x, contenu: { ...x.contenu, legumes: 60, viande: 20, fer: 300 } })) });
      return S.avancer(ok(S.activerNiveaux(sim(plein, { richesse: undefined }))).etat, 1);
    })());
  })();
  it('les pièces parties : ce sont les pièces, même si des réserves se gâtent', () => {
    const e = riche();
    expect(e.simulation!.richesse!.repere!.pieces).toBeGreaterThan(8000);
    const f = S.avancer(sim(e, { pieces: 500 }), 1);
    // Avant, cela suffisait pour accuser les réserves.
    expect(f.simulation!.cuisine && seGate(ouvrir(f)).length).toBeGreaterThan(0);
    expect(cause(f)).toBe('tes pièces sont parties. Vends ta récolte au marchand pour en regagner');
    const dit = phrases(f).find((p) => p.startsWith('Ta fortune baisse'))!;
    expect(dit).toMatch(/^Ta fortune baisse : tes pièces sont parties\. Vends .+\. Il te manque .+ pièces pour rester .+\.$/);
    expect(dit.split(' : ')).toHaveLength(2);
  });
  it('les réserves parties : ce sont les réserves', () => {
    const e = riche();
    const f = S.avancer(sim(e, { stocks: e.simulation!.stocks.map((x) => ({ ...x, contenu: { ...x.contenu, fer: 0 } })) }), 1);
    expect(cause(f)).toMatch(/^tes réserves baissent/);
  });
  it('un pays d’avant, sans repère, n’accuse pas les réserves au hasard ; le repère se relit', () => {
    const e = riche();
    const { repere, ...sans } = e.simulation!.richesse!;
    expect(relireRichesse(JSON.parse(JSON.stringify(e.simulation!.richesse)))).toEqual(e.simulation!.richesse);
    expect(relireRichesse({ ...sans, repere: { niveau: 3, pieces: 'x' } })!.repere).toBeUndefined();
    expect(repere!.niveau).toBe(e.simulation!.richesse!.niveau);
    expect(cause(S.avancer(sim(e, { pieces: 500, richesse: sans }), 1))).not.toMatch(/réserves/);
  });
});

