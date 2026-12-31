import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Peintre } from '../../src/catalogue/peintre';
import { climatPour, generateur } from '../../src/carte';
import type { Gibier } from '../../src/carte/gibier';
import { annoblir, avecChasse, equiper, paysDeChasse, type PaysDeChasse } from '../../src/jeu/banc/chasse';
import { domaine, quandIlsAttendent } from '../../src/jeu/banc/domaine';
import { auJour, autreEnclos, avecSim, batirPiece, batiTout, donner, ferme, regler, sansFourrage, troupe } from '../../src/jeu/banc/ferme';
import type { EtatJeu } from '../../src/jeu/contrat';
import { raccourcir, saisonDeChasse } from '../../src/jeu/interface/royaume/chasse';
import type { Commande, Destination } from '../../src/jeu/interface/royaume/outils';
import { creerPageRoyaume } from '../../src/jeu/interface/royaume/page';
import type { EcranRoyaume } from '../../src/jeu/interface/royaume/rubriques';
import { creerPlis, creerStandard, direQuantite } from '../../src/jeu/interface/royaume/standard';
import { MEUBLES } from '../../src/donnees/meubles';
import { brancherCarte, poserExterieur, poserMur } from '../../src/modele';
import * as S from '../../src/simulation';
import { type FauxElement, faussePage } from './faux-dom';

/** Les pages de Royaume au standard : « Chasse » et « Maisons ». */
const peintre = { poser: () => {}, oublier: () => {} } as unknown as Peintre;
function ouvrir(depart: EtatJeu, ecran: EcranRoyaume, enMain = false) {
  const o = { etat: depart };
  const menes: [Destination, string | undefined][] = [];
  const chasses: string[] = [];
  const poses: string[] = [];
  const page = creerPageRoyaume(peintre, { niveaux: true, metiers: true, ferme: () => {}, montrer: () => {}, lire: () => {}, mener: (ou, dit) => void menes.push([ou, dit]), ...(enMain && { poser: (type: string) => void poses.push(type) }), chasser: (id) => void chasses.push(id), agir: (c: Commande) => { const r = c(o.etat); if (r.ok) o.etat = r.etat; return r; } });
  page.ouvrir(o.etat, ecran);
  const racine = page.element as unknown as FauxElement;
  const contenu = (): FauxElement => racine.tous().find((e) => e.className === 'contenu')!;
  const cle = (c: string): FauxElement | undefined => contenu().tous().find((e) => e.dataset['cle'] === c);
  return { menes, chasses, poses, racine, contenu, cle, etat: () => o.etat,
    toucher(c: string) { const b = cle(c); if (!b) throw new Error(`rien à toucher : ${c}`); b.click(); page.suivre(o.etat, Infinity); },
    titres: () => contenu().tous().filter((e) => e.balise === 'h2').map((e) => e.textContent),
    /** Les lignes d'une section : titre, puis ce qui se lit dessous. */
    lignes: (titre: string): string[][] => (contenu().tous().find((e) => e.balise === 'section' && e.tous().some((x) => x.balise === 'h2' && x.textContent === titre))?.tous() ?? []).filter((e) => e.className.startsWith('ligne-r')).map(lire) };
}
/** Sans ce qui n'est que pour la voix. */
const vu = (e: FauxElement): string => (e.className === 'voix-r' ? '' : e.enfants.map((x) => (typeof x === 'string' ? x : vu(x))).join(''));
const lire = (l: FauxElement): string[] => [...l.tous().filter((e) => e.balise === 'b' || ['doux', 'manque-r'].includes(e.className)).map(vu), ...l.tous().filter((e) => e.balise === 'button').map((e) => `[${e.textContent}]`)].map((t) => t.replace(/[\u00a0\u202f]/g, ' '));

let pays: PaysDeChasse;
beforeAll(() => {
  for (const [k, v] of Object.entries(faussePage())) vi.stubGlobal(k, v);
  brancherCarte(generateur, climatPour);
  pays = paysDeChasse({ jour: 20, heure: 10 });
}, 120_000);
afterAll(() => void vi.unstubAllGlobals());

describe('ce qui est ouvert', () => {
  it('une rangée se replie ; dans un groupe, une seule chose à la fois ; tout se referme en changeant de page', () => {
    const p = creerPlis();
    expect([p.ouvert('a'), p.ouvert('b', true)]).toEqual([false, true]);
    p.basculer('a');
    p.basculer('b', true);
    expect([p.ouvert('a'), p.ouvert('b', true)]).toEqual([true, false]);
    p.choisir('g', 'x');
    p.choisir('g', 'y');
    expect(p.choisi('g')).toBe('y');
    p.choisir('g', 'y');
    expect(p.choisi('g')).toBeNull();
    p.refermer();
    expect(p.ouvert('b', true)).toBe(true);
  });
});

it('ce qui manque : « 9 / 21 » et sa barre rouge, partout pareil', () => {
  const std = creerStandard({ peindre: () => {}, voir: () => () => {} });
  const cases = (l: { a: number; faut?: number }[]): [string, string, boolean][] => (std.cases('g', l.map((quantite, i) => ({ cle: `c${i}`, dit: '', quantite }))) as unknown as FauxElement).enfants.map((x) => { const e = x as FauxElement; return [e.textContent.replace(/[\u00a0\u202f]/g, ' '), e.className, !!e.querySelector('jauge-r') || e.tous().some((y) => y.className === 'jauge-r mal')]; });
  expect(cases([{ a: 9, faut: 21 }, { a: 200, faut: 540 }, { a: 41, faut: 1200 }, { a: 9400, faut: 12_600 }, { a: 21, faut: 21 }, { a: 5 }])).toEqual([
    ['9 / 21', 'case-std manque-std', true], ['200 / 540', 'case-std manque-std', true], ['41 / 1 200', 'case-std manque-std serre-std', true], ['9 400 / 12 k', 'case-std manque-std serre-std', true], ['21', 'case-std', false], ['5', 'case-std', false],
  ]);
  expect(direQuantite('Planches', { a: 9, faut: 21 })).toBe('Planches : 9 sur 21, il en manque 12');
  expect((std.manque({ a: 9, faut: 21 }, 'Pour tes chantiers') as unknown as FauxElement).textContent).toBe('Il en manque 12Pour tes chantiers, il en faut 21');
  expect(std.manque({ a: 21, faut: 21 }, 'Pour tes chantiers')).toBeNull();
});

describe('la page Chasse', () => {
  const betes = (p: ReturnType<typeof ouvrir>): string[][] => p.contenu().tous().filter((e) => e.className.includes('bete-std')).map((e) => e.tous().filter((x) => ['b', 'em'].includes(x.balise)).map((x) => x.textContent));
  it('sept armes, toujours ; en toucher une ouvre sa ligne, une seule à la fois', () => {
    const p = ouvrir(annoblir(equiper(pays.e, 'fronde', 'arc'), 3, 11), 'Chasse');
    const armes = p.contenu().tous().filter((e) => e.dataset['cle']?.startsWith('arme/'));
    expect(armes.map((e) => [e.textContent, e.className.includes('pale-r')])).toEqual([['Fronde', false], ['Filet', true], ['Arc', false], ['Pointes', true], ['Arc long', true], ['Épieu', true], ['Cor', true]]);
    const detail = (): string[][] => p.contenu().tous().filter((e) => e.className.includes('detail-std')).flatMap((e) => e.tous().filter((x) => x.className.startsWith('ligne-r')).map(lire));
    expect(detail()).toEqual([]);
    p.toucher('arme/fronde');
    expect(detail()).toEqual([['Fronde', 'Prêt']]);
    p.toucher('arme/pointes');
    expect(detail()).toEqual([['Pointes de fer', 'Il faut un forgeron', '[Faire]']]);
    // Trop tôt pour son niveau : on dit quand, sans le proposer.
    p.toucher('arme/cor');
    expect(detail()).toEqual([['Cor de chasse', 'Dès le niveau 12']]);
    p.toucher('arme/epieu');
    expect(detail()).toEqual([['Épieu ferré', 'Il faut un forgeron', '[Faire]'], ['Épieu d’acier', 'Dès le niveau 14 : pour le loup et l’ours']]);
    p.toucher('arme/epieu');
    expect(detail()).toEqual([]);
  });
  it('ce que l’on peut chasser d’abord, du plus proche au plus loin ; le gros gibier à part jusqu’au titre', () => {
    const e = annoblir(equiper(pays.e, 'fronde', 'filet', 'arc'), 3, 11);
    const p = ouvrir(e, 'Chasse');
    const l = betes(p);
    expect(l).toHaveLength(8);
    const metres = l.map(([, x]) => /^à (\d+) m$/.exec(x!)?.[1]);
    const pres = metres.filter((x) => x !== undefined).map(Number);
    expect(pres.length).toBeGreaterThan(1);
    expect(pres).toEqual([...pres].sort((a, b) => a - b));
    expect(metres.slice(0, pres.length)).not.toContain(undefined);
    expect(l.slice(-2).map(([, x]) => x).sort()).toEqual(['il faut : affût', 'il faut : pointes de fer']);
    expect(p.contenu().textContent).toContain('dès Écuyer, niveau 21');
    p.toucher('rangee/gros-gibier');
    expect(betes(p)).toHaveLength(13);
    const noble = ouvrir(annoblir(e), 'Chasse');
    expect(betes(noble)).toHaveLength(13);
    expect(noble.cle('rangee/gros-gibier')).toBeUndefined();
  });
  it('toucher une bête en vue mène à elle ; sinon, la case dit pourquoi', () => {
    const p = ouvrir(annoblir(pays.e, 1, 2), 'Chasse');
    const v = S.lireChasse(p.etat())!.gibiers.filter((g) => !g.titre);
    const g = v.find((x) => x.proche)!;
    expect(p.cle(`gibier/${g.gibier}`)!.getAttribute('aria-label')).toMatch(/Il te faut : .*Voir sur la carte$/);
    p.toucher(`gibier/${g.gibier}`);
    expect(p.chasses).toEqual([g.proche!.id]);
    const dit = (q: typeof p): string => q.racine.tous().find((x) => x.className.startsWith('reponse-r'))!.textContent;
    const seul = avecSim(p.etat(), { personnes: p.etat().simulation!.personnes.map((x) => ({ ...x, x: 1, y: 1 })) });
    const loin = ouvrir(seul, 'Chasse');
    const absents = S.lireChasse(seul)!.gibiers.filter((x) => !x.titre && !x.proche);
    expect(absents.length).toBeGreaterThan(0);
    loin.toucher(`gibier/${absents[0]!.gibier}`);
    expect(dit(loin)).toMatch(/^Aucune? .+ en vue pour le moment\.$/);
    expect(loin.chasses).toEqual([]);
    // Trop chassés : « rare », et dans combien de jours il en reviendra.
    const rares = ouvrir(avecChasse(equiper(pays.e, 'filet'), { fonds: { eaux: { reste: 0, pas: pays.e.simulation!.pas } } }), 'Chasse');
    expect(betes(rares).find(([x]) => x === 'Canards')![1]).toMatch(/^rare, \d+ jours?$/);
    rares.toucher('gibier/canard');
    expect(dit(rares)).toMatch(/^Les canards sont rares : il en reviendra dans \d+ jours?\.$/);
  });
  it('la prochaine saison, et la raison en court', () => {
    const quand = (g: Gibier, s: 'printemps' | 'ete' | 'automne' | 'hiver'): string => saisonDeChasse(g, s);
    expect([quand('lapin', 'printemps'), quand('sanglier', 'printemps'), quand('sanglier', 'ete'), quand('cerf', 'hiver')]).toEqual(['dès l’été', 'dès l’automne', 'dès l’automne', 'dès l’été']);
    expect(raccourcir('Pour faire un arc, il manque deux bûches.')).toEqual({ court: 'Il manque deux bûches', entier: 'Pour faire un arc, il manque deux bûches.' });
    expect(raccourcir('Il faut un forgeron pour faire un épieu : engage-en un, ou paie-lui une leçon.')).toMatchObject({ court: 'Il faut un forgeron' });
  });
  it('les blessés en haut, et ce qui aide toujours ouvert, avec l’affût', () => {
    const e = avecChasse(annoblir(pays.e, 3, 11), { affuts: [{ id: 'affut-1', x: pays.logis.x + 9, y: pays.logis.y, depuis: 19 * 1440 }], blesses: [{ id: S.ID_JOUEUR, soins: 0, par: 'sanglier', pas: 20 * 1440 }] });
    const p = ouvrir(e, 'Chasse');
    expect(p.titres()).toEqual(['Blessés', 'Gibier', 'Ce qui aide']);
    expect(p.lignes('Ce qui aide').map((l) => [l[0], l.at(-1)])).toEqual([['Un chien de chasse', 'Pose d’abord un chien chez toi'], ['Un affût', '[Voir]'], ['Collets', 'Aucun. En Agir, tiens le doigt sur l’herbe']]);
  });
});

describe('la page Maisons', () => {
  let village: EtatJeu;
  let ids: string[];
  const TITRE = 'Maisons : 3 lits pour 5';
  const usure = (e: EtatJeu, etats: readonly number[]): EtatJeu => avecSim(e, { usure: { ...e.simulation!.usure!, toits: e.maisons.map((h, i) => ({ id: h.id, pieces: [], type: 'chaume', trous: 0, etat: etats[i]! })) } });
  const zones = (e: EtatJeu, l: readonly { id: string; x: number; y: number; l: number; h: number }[], communs: Record<string, number> = {}): EtatJeu => avecSim(e, { familles: { ...e.simulation!.familles!, village: { ...e.simulation!.familles!.village!, zones: l, communs } } });
  beforeAll(() => {
    let e = annoblir(paysDeChasse({ jour: 30, heure: 10, gens: 4 }).e, 2, 8);
    const { x: X, y: Y } = pays.logis;
    const chercher = (faire: (x: number, y: number) => EtatJeu | null): void => {
      for (let y = Y - 35; y < Y + 50; y += 3) for (let x = X - 35; x < X + 50; x += 3) { try { const r = faire(x, y); if (r) { e = r; return; } } catch { /* Pas ici. */ } }
      throw new Error('pas de place');
    };
    for (let i = 0; i < 2; i++) chercher((x, y) => { const r = batirPiece(e, { x, y }, { x: x + 4, y: y + 4 }); return r.maisons.length > e.maisons.length ? r : null; });
    ids = ['hutte_branches', 'puits', 'puits_fortune', 'four_banal'].map((type) => { chercher((x, y) => { const r = poserExterieur(e, { type, point: { x, y }, angle: 0 }); return r.ok ? r.etat : null; }); return e.exterieurs.at(-1)!.id; });
    village = usure(batiTout(e), [0.84, 0.18, 0.97]);
  }, 120_000);

  it('chaque logement a son seul bouton utile, et ce qui est à régler vient d’abord', () => {
    const p = ouvrir(village, 'Logements');
    expect(p.lignes(TITRE).map((l) => [l[0], l[1], l.at(-1)])).toEqual([['Maison 2', 'Aucun lit, toit troué', '[Réparer]'], ['Maison 3', 'Aucun lit', '[Meubler]'], ['Maison 1', '2 lits', '[Voir]'], ['Hutte de branches', '1 place, on y dort mal', '[Voir]']]);
    p.toucher(`meubler/${village.maisons[2]!.id}`);
    expect(p.menes).toEqual([['dormir', 'Les lits sont dans Dormir.']]);
  });
  it('« À faire » est fermée en arrivant, dit son nombre, et ses boutons agissent', () => {
    const p = ouvrir(village, 'Logements');
    expect(p.cle('rangee/a-faire')!.textContent).toBe('À faire2');
    expect(p.cle('a-faire/lits')).toBeUndefined();
    p.toucher('rangee/a-faire');
    expect(p.contenu().textContent).toMatch(/2 habitants sans lit.*Place libre dans Maison 2.*Toit troué/);
    // De la paille pour le toit, puis on le demande : il n'est plus à faire.
    const riche = ouvrir(avecSim(village, { stocks: [...village.simulation!.stocks, { id: 'paille-essai', genre: 'sol', x: pays.logis.x, y: pays.logis.y, contenu: { paille: 80 } }] }), 'Logements');
    riche.toucher('rangee/a-faire');
    riche.toucher(`a-faire/toit/${village.maisons[1]!.id}`);
    expect(riche.etat().simulation!.taches.some((t) => t.genre === 'reparer')).toBe(true);
    expect(riche.cle('rangee/a-faire')!.textContent).toBe('À faire1');
    expect(riche.lignes(TITRE).find((l) => l[0] === 'Maison 2')![1]).toBe('Aucun lit, toit : réparation demandée');
  });
  it('le point rouge de la bulle : le même compte que « À faire », vu d’une autre page', () => {
    const point = (e: EtatJeu): string | null => {
      const p = ouvrir(e, 'Commerce');
      p.racine.tous().find((x) => x.className === 'bi' && x.textContent === 'Domaine')!.click();
      return p.racine.tous().filter((x) => x.getAttribute('role') === 'menuitem').at(-2)!.getAttribute('aria-label');
    };
    expect(point(village)).toBe('Maisons. 2 choses à faire');
    // Assez de lits, mais un toit troué : le point reste.
    expect(point(avecSim(village, { personnes: village.simulation!.personnes.slice(0, 2) }))).toBe('Maisons. 1 chose à faire');
  });
  it('rien pour réparer : le bouton est gris, et l’on dit ce qui manque', () => {
    const p = ouvrir(avecSim(village, { stocks: village.simulation!.stocks.map((s) => ({ ...s, contenu: {} })) }), 'Logements');
    expect(p.cle(`maison/toit/${village.maisons[1]!.id}`)!.disabled).toBe(true);
    expect(p.lignes(TITRE)[0]!.some((x) => /^Il manque /.test(x))).toBe(true);
  });
  it('la maison où vit une famille : ses lits ne comptent plus, et l’on dit qui y vit', () => {
    const { e: seul, vide } = domaine();
    const attendent = quandIlsAttendent(seul);
    const r = S.logerFamille(attendent, 'famille-1', vide);
    if (!r.ok) throw new Error(r.raison);
    const lits = (e: EtatJeu): number => Number(/Maisons : (\d+) lit/.exec(ouvrir(e, 'Logements').titres()[0]!)![1]);
    expect(lits(r.etat)).toBe(lits(attendent) - 2);
    const p = ouvrir(r.etat, 'Logements');
    const { nom } = r.etat.simulation!.familles!.familles[0]!;
    expect(p.lignes(p.titres()[0]!).filter((l) => l[1]!.startsWith(`Les ${nom} y vivent`))).toHaveLength(1);
  }, 120_000);
  it('un couple qui partage un grand lit est logé', () => {
    const grand = Object.entries(MEUBLES).find(([, f]) => f.categorie === 'lit' && f.l >= 1.4)![0];
    const sans = { ...village, meubles: village.meubles.map((x) => (MEUBLES[x.type]?.categorie === 'lit' ? { ...x, type: grand } : x)) };
    const deux = avecSim(sans, { lignee: { conjoint: 'ouvrier-1', enfants: [] } as never });
    expect(ouvrir(sans, 'Logements').titres()[0]).toBe('Maisons : 3 lits pour 5');
    expect(ouvrir(deux, 'Logements').titres()[0]).toBe('Maisons : 3 lits pour 4');
    const p = ouvrir(deux, 'Logements');
    p.toucher('rangee/a-faire');
    expect(p.contenu().textContent).toContain('1 habitant sans lit');
  });
  // Seule halle du pays : « Halle », comme dans Réserves. Elle se lisait « Halle 4 » ici, comptée avec les maisons.
  it('le toit d’une halle : une ligne dans « À faire » quand il presse, et rien d’autre', () => {
    const { x: X, y: Y } = pays.logis;
    let e: EtatJeu | null = null;
    for (let y = Y - 35; !e && y < Y + 50; y += 3) for (let x = X - 35; !e && x < X + 50; x += 3) {
      const coins = [[0, 0], [5, 0], [5, 5], [0, 5], [0, 0]].map(([a, b]) => ({ x: x + a!, y: y + b! }));
      let essai: EtatJeu | null = village;
      for (let i = 1; essai && i < coins.length; i++) { const r = poserMur(essai, coins[i - 1]!, coins[i]!, { genre: 'poteaux' }); essai = r.ok ? r.etat : null; }
      if (essai?.maisons.length === village.maisons.length + 1) e = batiTout(essai);
    }
    const id = e!.maisons.at(-1)!.id;
    // Seule au pays, elle ne fait pas une maison : la page le dit, au lieu de dire qu'il n'y a rien.
    const seule: EtatJeu = { ...e!, maisons: [e!.maisons.at(-1)!], meubles: [] };
    const nue: EtatJeu = { ...seule, maisons: [] };
    const dit = (x: EtatJeu): string => ouvrir({ ...x, exterieurs: x.exterieurs.filter((m) => !/hutte/.test(m.type)) }, 'Logements').contenu().textContent.replace(/\u00a0/g, ' ');
    expect(dit(seule)).toContain('Une halle n’est pas une maison : elle n’a pas de porte, et l’on y dort comme dehors.');
    expect(dit(nue)).toContain('Aucune maison pour le moment. On dort dehors.');
    const toits = (etat: number): EtatJeu => avecSim(e!, { usure: { ...e!.simulation!.usure!, toits: [...village.simulation!.usure!.toits, { id, pieces: [], type: 'chaume', trous: 0, etat }] } });
    const p = ouvrir(toits(0.1), 'Logements');
    expect(p.lignes(TITRE).some((l) => /Halle/.test(l[0]!))).toBe(false);
    p.toucher('rangee/a-faire');
    const ligne = p.contenu().tous().filter((x) => x.className.startsWith('ligne-r')).map(lire).find((l) => l[1] === 'Halle');
    expect([ligne![0], ligne!.at(-1)]).toEqual(['Toit troué', '[Réparer]']);
    const bon = ouvrir(toits(0.6), 'Logements');
    bon.toucher('rangee/a-faire');
    expect(bon.contenu().textContent).not.toMatch(/Halle/);
  });
  /** Une partie d'avant les zones peintes : la zone commune y est un rectangle. */
  const sansTerres = (e: EtatJeu): EtatJeu => { const { terres: _t, ...simulation } = e.simulation!; return { ...e, simulation }; };
  it('zones peintes : tout ce qui est en commun dans une seule section, et un bouton pour peindre', () => {
    const p = ouvrir(village, 'Logements');
    expect(p.titres()).toEqual([TITRE, 'Zone commune']);
    const rien = ouvrir((S.effacerTerre(village, village.simulation!.terres!.liste.find((t) => t.sorte === 'commune')!.id) as { etat: EtatJeu }).etat, 'Logements');
    expect(rien.lignes('Lieux communs')[0]!.at(-1)).toBe('[Peindre]');
    rien.toucher('tracer-commun');
    expect(rien.menes).toEqual([['commun', undefined]]);
  });
  it('une section par zone ; un numéro pour deux pareils ; en panne d’abord ; hors zone en dernier', () => {
    const la = (id: string) => village.exterieurs.find((x) => x.id === id)!;
    const autour = (n: number, l: readonly string[]) => { const q = l.map(la); const x = Math.floor(Math.min(...q.map((r) => r.x))) - 1; const y = Math.floor(Math.min(...q.map((r) => r.y))) - 1; return { id: `zone-${n}`, x, y, l: Math.ceil(Math.max(...q.map((r) => r.x))) + 1 - x, h: Math.ceil(Math.max(...q.map((r) => r.y))) + 1 - y }; };
    const [, puits, fortune, four] = ids as [string, string, string, string];
    const p = ouvrir(zones(sansTerres(village), [autour(1, [puits, fortune]), autour(2, [four])], { [four]: 0, [fortune]: 0, [puits]: 0.4 }), 'Logements');
    expect(p.titres()).toEqual([TITRE, 'Zone commune 1', 'Zone commune 2']);
    const z1 = p.lignes('Zone commune 1');
    expect(z1.map((l) => l[0]).slice(0, 2).sort()).toEqual(['Puits 1', 'Puits 2']);
    expect(z1[0]!.slice(1)).toEqual(['En panne', '[Réparer]']);
    // Sous la moitié, on peut déjà le remettre en état : en clair, et il n'est pas « À faire ».
    expect(z1[1]!.slice(1)).toEqual(['Aucune famille assez près', '[Réparer]', '[Voir]']);
    expect(p.cle(`zone/commun/${puits}`)!.className).toContain('clair');
    expect(z1.at(-1)!.slice(-2)).toEqual(['[Retirer]', '[Voir]']);
    expect(p.lignes('Zone commune 2')[0]).toEqual(['Le four', 'En panne', '[Réparer]']);
    p.toucher(`zone/commun/${four}`);
    expect(p.lignes('Zone commune 2')[0]).toEqual(['Le four', 'Aucune famille assez près', '[Voir]']);
    // « Retirer » demande d'abord ; le toucher encore referme.
    p.toucher('zone/zone-1');
    p.toucher('zone/zone-1');
    expect(p.cle('oui/zone/zone-1')).toBeUndefined();
    p.toucher('zone/zone-1');
    expect(p.contenu().textContent).toContain('Retirer la zone ?');
    p.toucher('oui/zone/zone-1');
    expect(p.titres()).toEqual([TITRE, 'Zone commune 2']);
    const declare = avecSim(sansTerres(village), { cuisine: { ...village.simulation!.cuisine!, communs: [four] } });
    expect(ouvrir(declare, 'Logements').titres()).toEqual([TITRE, 'Hors zone']);
  });
  it('zone vide, puis aucune zone', () => {
    const vide = ouvrir(zones(sansTerres(village), [{ id: 'zone-1', x: 5, y: 5, l: 4, h: 6 }]), 'Logements');
    expect(vide.lignes('Zone commune').map((l) => l[0])).toEqual(['Rien encore', 'Le terrain']);
    const p = ouvrir(sansTerres(village), 'Logements');
    expect(p.lignes('Lieux communs')).toEqual([['Aucun pour le moment', 'Un puits ou un four pour toutes les familles', '[Tracer]']]);
    p.toucher('tracer-commun');
    expect(p.menes).toEqual([['commun', undefined]]);
  });
});

describe('la page Équipement, tant qu’il n’y a ni habit ni bijou', () => {
  const HEURES = (q: S.IdQualite): number => S.QUALITES_OUTILS[q].duree;
  const outil = (o: S.IdOutil, qualite: S.IdQualite, reste: number, reparations = 0) => ({ id: `essai-${o}-${qualite}-${reste}-${reparations}`, outil: o, qualite, usure: HEURES(qualite) * (1 - reste), reparations });
  const avec = (...liste: ReturnType<typeof outil>[]): EtatJeu => {
    // Le registre suit les réserves : autant d'outils rangés que dans la liste.
    const { stocks, outils: registre } = pays.e.simulation!;
    const range = stocks.find((x) => x.contenu.outils)!;
    return avecSim(pays.e, { outils: { ...registre!, liste, commandes: [] }, stocks: stocks.map((x) => ({ ...x, contenu: { ...x.contenu, outils: x === range ? liste.length : 0 } })) });
  };
  const cases = (p: ReturnType<typeof ouvrir>): string[][] => p.contenu().tous().filter((x) => x.className.includes('outil-std')).map((x) => x.tous().filter((y) => ['b', 'em'].includes(y.balise)).map((y) => y.textContent));
  const urgent = (p: ReturnType<typeof ouvrir>): string[][] => { if (p.cle('rangee/a-faire')?.getAttribute('aria-expanded') !== 'true') p.toucher('rangee/a-faire'); return p.contenu().tous().find((x) => x.className === 'dedans-std')!.tous().filter((x) => x.className.startsWith('ligne-r')).map(lire); };
  const [hache, pelle, pioche] = [outil('hache', 'fer', 0.8), outil('pelle', 'bois', 0.6), outil('pioche', 'fer', 0.9)];

  it('ce qui va casser et ce qui manque d’abord, les autres en cases que l’on ne touche pas ; les collets n’y sont plus', () => {
    const p = ouvrir(avec(hache, pelle, pioche, outil('marteau', 'bois', 0.1)), 'Équipement');
    expect(p.cle('rangee/a-faire')!.textContent).toBe('À faire2');
    expect(p.titres()).toEqual(['En bon état', 'Pêche']);
    expect(cases(p)).toEqual([['Hache', 'fer'], ['Pelle', 'bois'], ['Pioche', 'fer']]);
    expect(p.contenu().tous().filter((x) => x.className.includes('outil-std')).every((x) => x.balise !== 'button')).toBe(true);
    expect(urgent(p).map((l) => [l[0], l[1], l.at(-1)])).toEqual([['Marteau de bois', 'Presque fini', '[Réparer]'], ['Faux', 'Il en manque : deux bûches et trois heures', '[Tailler]']]);
    expect(p.lignes('Pêche').map((l) => l[0])).toEqual(['Ligne à pêche']);
    expect(p.contenu().textContent).not.toContain('Collets');
  });
  it('« Réparer » : le personnage y va avant le reste, et le bouton le dit ; puis l’outil est réparé', () => {
    const marteau = outil('marteau', 'bois', 0.1);
    const p = ouvrir(avec(hache, pelle, pioche, outil('faux', 'bois', 1), marteau), 'Équipement');
    urgent(p);
    p.toucher('reparer/marteau/bois');
    expect(p.etat().simulation!.personnes[0]!.ordres[0]).toMatchObject({ cle: `n:${marteau.id}`, presse: true });
    expect(p.cle('reparer/marteau/bois')).toMatchObject({ textContent: 'Il le répare', disabled: true });
    let e = p.etat();
    for (let i = 0; i < 48 && e.simulation!.outils!.liste.find((x) => x.id === marteau.id)!.reparations === 0; i++) e = S.avancer(e, 30);
    expect(e.simulation!.outils!.liste.find((x) => x.id === marteau.id)).toMatchObject({ reparations: 1 });
    expect(e.simulation!.personnes[0]!.ordres.some((x) => x.cle === `n:${marteau.id}`)).toBe(false);
  });
  it('ce que « Réparer » refuse, et pourquoi', () => {
    const e = avec(hache, outil('pelle', 'bois', 0.1, 2));
    const raison = (id: string): string => { const r = S.reparerOutil(e, id); return r.ok ? '' : r.raison; };
    expect([raison('rien'), raison(hache.id), raison(e.simulation!.outils!.liste[1]!.id)]).toEqual(['Cet outil n’est plus là.', 'Cet outil n’a pas besoin d’être réparé.', 'Cet outil ne se répare plus : il en faut un autre.']);
  });
  it('ne se répare plus : on en taille un autre ; sans bois, le bouton est gris et dit ce qui manque', () => {
    const p = ouvrir(avec(hache, outil('pelle', 'bois', 0.1, 2), pioche, outil('marteau', 'bois', 1), outil('faux', 'bois', 1)), 'Équipement');
    expect(urgent(p)[0]!.filter((x) => !x.startsWith('Il manque'))).toEqual(['Pelle de bois', 'Ne se répare plus', '[Tailler]']);
    const nu = ouvrir(avecSim(p.etat(), { stocks: p.etat().simulation!.stocks.map((s) => ({ ...s, contenu: { outils: s.contenu.outils ?? 0 } })) }), 'Équipement');
    expect(urgent(nu)[0]!.some((x) => /^Il manque deux bûches$|^Il manque 2 bûches$/.test(x))).toBe(true);
    expect(nu.cle('outil/pelle/bois')!.disabled).toBe(true);
  });
  it('plusieurs pareils : la case montre le meilleur, « À faire » n’en fait qu’une ligne', () => {
    const p = ouvrir(avec(hache, outil('hache', 'acier', 0.7), outil('hache', 'fer', 0.1), outil('hache', 'fer', 0.05), pelle, pioche, outil('marteau', 'bois', 1), outil('faux', 'bois', 1)), 'Équipement');
    expect(cases(p).slice(0, 2)).toEqual([['Hache', 'acier, 4 en tout'], ['Marteau', 'bois']]);
    expect(urgent(p)).toEqual([['2 haches de fer', 'Presque finies', '[Réparer]']]);
    p.toucher('reparer/hache/fer');
    expect(p.etat().simulation!.personnes[0]!.ordres[0]!.cle).toMatch(/^n:essai-hache-fer-0\.05/);
    // L'autre peut encore se demander.
    expect(p.cle('reparer/hache/fer')!.textContent).toBe('Réparer');
  });
  it('du fer qui ne se répare plus : « Commander » s’il y a un forgeron, sinon « Tailler » ; une commande pas commencée s’arrête', () => {
    const e = avec(hache, pelle, outil('pioche', 'fer', 0.1, 9), outil('faux', 'bois', 0.1, 9), outil('marteau', 'bois', 1));
    const boutons = (p: ReturnType<typeof ouvrir>): (string | undefined)[][] => urgent(p).map((l) => [l[0], l.at(-1)]);
    expect(boutons(ouvrir(e, 'Équipement')).sort()).toEqual([['Faux de bois', '[Tailler]'], ['Pioche de fer', '[Tailler]']]);
    const [toi] = e.simulation!.personnes;
    const p = ouvrir(avecSim(e, { personnes: [toi!, { ...toi!, id: 'forgeron', nom: 'Colas', statut: 'solde', ordres: [], consignes: [], metiers: { forgeron: 1 } }] }), 'Équipement');
    expect(boutons(p).sort()).toEqual([['Faux de bois', '[Tailler]'], ['Pioche de fer', '[Commander]']]);
    p.toucher('commander/pioche/fer');
    const [c] = p.etat().simulation!.outils!.commandes;
    expect(c).toMatchObject({ outil: 'pioche', qualite: 'fer', fait: 0 });
    expect(p.cle('commander/pioche/fer')).toMatchObject({ textContent: 'Commandé', disabled: true });
    p.toucher(`arreter/${c!.id}`);
    expect(p.etat().simulation!.outils!.commandes).toEqual([]);
    expect(p.cle('commander/pioche/fer')!.textContent).toBe('Commander');
    // L'ouvrage commencé se finit : plus de bouton.
    const entamee = ouvrir(avecSim(p.etat(), { outils: { ...p.etat().simulation!.outils!, commandes: [{ ...c!, fait: 2 }] } }), 'Équipement');
    expect(entamee.cle(`arreter/${c!.id}`)).toBeUndefined();
  });
  it('tout va bien ; et la commande du forgeron garde sa ligne', () => {
    const e = avec(hache, pelle, pioche, outil('marteau', 'bois', 1), outil('faux', 'bois', 1));
    const p = ouvrir(avecSim(e, { outils: { ...e.simulation!.outils!, commandes: [{ id: 'commande-1', outil: 'pelle', qualite: 'fer', fait: 2 }] } }), 'Équipement');
    expect(p.cle('rangee/a-faire')).toBeUndefined();
    expect(p.titres()).toEqual(['Tous en bon état', 'Pêche']);
    expect(p.contenu().tous().filter((x) => x.className === 'cadre-r suite-r').map((x) => x.tous().filter((y) => y.balise === 'b').map((y) => y.textContent))).toEqual([['Pelle de fer']]);
  });
});

describe('la page Bêtes', () => {
  let base: EtatJeu;
  let o: { x: number; y: number };
  const mettre = (...troupes: (readonly S.Troupe[])[]): EtatJeu => troupes.reduce((e, t, i) => regler(e, { troupes: t }, i), base);
  const urgent = (p: ReturnType<typeof ouvrir>): string[][] => { p.toucher('rangee/a-faire'); return p.contenu().tous().find((x) => x.className === 'dedans-std')!.tous().filter((x) => x.className.startsWith('ligne-r')).map(lire); };
  /** Un jour au milieu de cette saison, la première année. */
  const jourDe = (saison: string): number => { const l = Array.from({ length: 80 }, (_, j) => j).filter((j) => climatPour(j).saison === saison); return l[5]!; };
  const menee = (e: EtatJeu, b: Partial<S.Bete>): EtatJeu => avecSim(e, { attelage: { ...e.simulation!.attelage!, betes: e.simulation!.attelage!.betes.map((x) => ({ ...x, ...b })) } });
  beforeAll(() => {
    const f = ferme({ etable: 0 });
    o = f.o;
    base = autreEnclos(autreEnclos(f.e, { x: o.x - 24, y: o.y }, 14, 14), { x: o.x - 24, y: o.y + 18 }, 8, 8);
    const r = S.activerAttelage(base);
    if (r.ok) base = r.etat;
  }, 120_000);

  it('« À faire » : malades et affamées, avec leur lieu ; puis chaque enclos à part, jamais additionné', () => {
    const p = ouvrir(menee(mettre([troupe('vache', 2, { malade: 0, etat: 0.25 }), troupe('mouton', 5), troupe('cochon', 2, { faim: 0.75 })], [troupe('mouton', 3)], [troupe('poule', 8), troupe('oie', 2)]), { faim: 0.7, nom: 'Basile' }), 'Bêtes');
    expect(p.cle('rangee/a-faire')!.textContent).toBe('À faire3');
    expect(p.titres()).toEqual(['Enclos 1 : 9 bêtes', 'Enclos des moutons 2 : 3 bêtes', 'Enclos 3 : 10 bêtes', 'Au piquet']);
    expect(urgent(p).map((l) => l.slice(0, 2))).toEqual([['2 vaches malades', 'Enclos 1'], ['2 cochons ont faim', 'Enclos 1'], ['Basile a faim', 'Au piquet']]);
    expect(p.lignes('Enclos 1 : 9 bêtes').filter((l) => l[0] !== 'Foin pour l’hiver').map((l) => [l[0], l[1], l.at(-1)])).toEqual([['9 bêtes auront froid l’hiver', 'Bâtis-leur une étable', '[Bâtir]'], ['2 vaches', 'Malades', '[Soigner]'], ['5 moutons', 'En forme', '[Voir]'], ['2 cochons', 'Ont faim', '[Voir]']]);
    expect(p.lignes('Enclos 3 : 10 bêtes')[0]).toEqual(['10 volailles dorment dehors', 'Il faut un poulailler', '[Bâtir]']);
    // Le foin qui manque, dès l'été et jusqu'à la fin de l'hiver : ce que l'on a, sur ce qu'il faut.
    const enSaison = (jour: number): ReturnType<typeof ouvrir> => ouvrir(auJour(p.etat(), jour, 10), 'Bêtes');
    const foinDit = (j: number): boolean => enSaison(j).lignes('Enclos 1 : 9 bêtes').some((l) => l[0] === 'Foin pour l’hiver');
    expect((['printemps', 'ete', 'automne', 'hiver'] as const).map((x) => foinDit(jourDe(x)))).toEqual([false, true, true, true]);
    const ete = enSaison(jourDe('ete'));
    const foin = S.lireElevage(ete.etat())!.enclos[0]!.hiver.find((x) => x.ressource === 'fourrage')!;
    expect(ete.lignes('Enclos 1 : 9 bêtes').find((l) => l[0] === 'Foin pour l’hiver')!.join(' ')).toContain(`${Math.floor(foin.la)} / ${Math.ceil(foin.voulu)}`);
    for (const [cle, ou] of [['etable', 'batir'], ['poulailler', 'champs']] as const) { p.toucher(`batir/${cle}/${S.lireElevage(p.etat())!.enclos[cle === 'etable' ? 0 : 2]!.id}`); expect(p.menes.at(-1)![0]).toBe(ou); }
  });
  it('« Soigner » donne l’ordre de s’en occuper, et le bouton le dit', () => {
    const p = ouvrir(mettre([troupe('vache', 1, { malade: 0, etat: 0.25 })]), 'Bêtes');
    const { id, cle } = S.lireElevage(p.etat())!.enclos[0]!;
    expect(p.lignes('Enclos des vaches 1 : 1 bête')[0]).toEqual(['1 bête aura froid l’hiver', 'Bâtis-lui une étable', '[Bâtir]']);
    p.toucher(`bete/${id}/vache/malade`);
    expect(p.etat().simulation!.personnes[0]!.ordres.some((x) => x.cle === cle)).toBe(true);
    expect(p.cle(`bete/${id}/vache/malade`)).toMatchObject({ textContent: 'Il y va', disabled: true });
  });
  it('« Nourrir » : la mangeoire si on peut la garnir ; sinon il est gris et dit quoi faire', () => {
    const faim = mettre([], [], [troupe('poule', 4, { faim: 0.9 })]);
    const [, , cour] = S.lireElevage(faim)!.enclos;
    const cle = `a-faire/${cour!.id}/poule/faim`;
    const p = ouvrir(faim, 'Bêtes');
    expect(urgent(p)[0]!.slice(0, 3)).toEqual(['4 poules ont faim', 'Enclos des poules 3', 'Mets du grain contre l’enclos']);
    expect(p.cle(cle)!.disabled).toBe(true);
    const pose = poserExterieur(faim, { type: 'mangeoire', point: { x: o.x - 20, y: o.y + 22 }, angle: 0 });
    if (!pose.ok) throw new Error(pose.raison);
    const garnie = donner(batiTout(pose.etat), 'ble', 40, { x: o.x + 4, y: o.y - 6 });
    const q = ouvrir(garnie, 'Bêtes');
    urgent(q);
    expect(q.cle(cle)!.disabled).toBe(false);
    q.toucher(cle);
    expect(q.etat().simulation!.personnes[0]!.ordres.some((x) => x.cle?.startsWith('d:elevage/mangeoire/'))).toBe(true);
    expect(q.cle(cle)!.textContent).toBe('Il y va');
  });
  it('sans mangeoire, « Poser » en met une en main ; posée, il ne le propose plus', () => {
    const faim = mettre([], [], [troupe('poule', 4, { faim: 0.9 })]);
    const cle = `a-faire/${S.lireElevage(faim)!.enclos[2]!.id}/poule/faim`;
    const p = ouvrir(faim, 'Bêtes', true);
    expect(urgent(p)[0]).toEqual(['4 poules ont faim', 'Enclos des poules 3', 'Il faut une mangeoire', '[Poser]']);
    p.toucher(cle);
    expect(p.poses).toEqual(['mangeoire']);
    const pose = poserExterieur(faim, { type: 'mangeoire', point: { x: o.x - 20, y: o.y + 22 }, angle: 0 });
    if (!pose.ok) throw new Error(pose.raison);
    const q = ouvrir(pose.etat, 'Bêtes', true);
    expect(urgent(q)[0]).toEqual(['4 poules ont faim', 'Enclos des poules 3', 'La mangeoire se bâtit', '[Nourrir]']);
    expect(q.cle(cle)!.disabled).toBe(true);
    const finie = ouvrir(batiTout(pose.etat), 'Bêtes', true);
    expect(urgent(finie)[0]!.slice(2)).toEqual(['Il faut du grain', '[Nourrir]']);
  });
  it('malades en hiver sans étable : on le dit aux deux endroits ; pas en été, ni pour des volailles', () => {
    const e = mettre([troupe('vache', 2, { malade: 0, etat: 0.25 })], [troupe('mouton', 1, { malade: 0, etat: 0.25 })], [troupe('poule', 3, { malade: 0, etat: 0.25 })]);
    const p = ouvrir(auJour(e, jourDe('hiver'), 10), 'Bêtes');
    expect(p.lignes('Enclos des vaches 1 : 2 bêtes').find((l) => l[0] === '2 vaches')).toContain('Il leur faut aussi une étable');
    expect(p.lignes('Enclos des moutons 2 : 1 bête').find((l) => l[0] === '1 mouton')).toContain('Il lui faut aussi une étable');
    expect(urgent(p).map((l) => l.join(' ').includes('faut aussi une étable'))).toEqual([true, true, false]);
    expect(ouvrir(auJour(e, jourDe('ete'), 10), 'Bêtes').contenu().textContent).not.toContain('aussi une étable');
  });
  it('« 3 moutons partent demain » : « Garder » les garde, eux et eux seuls', () => {
    const e = auJour(base, 12, 10);
    const jour = 13;
    const p = ouvrir(regler(regler(e, { troupes: [troupe('mouton', 7), troupe('vache', 2)], gardes: { mouton: 4 }, depart: { jour, quoi: 'vente', betes: { mouton: 3 } } }, 0), { troupes: [troupe('mouton', 5)], gardes: { mouton: 4 }, depart: { jour, quoi: 'marmite', betes: { mouton: 1 } } }, 1), 'Bêtes');
    const { id } = S.lireElevage(p.etat())!.enclos[0]!;
    expect(p.lignes('Enclos 1 : 9 bêtes')[0]).toEqual(['3 moutons partent demain', expect.stringMatching(/^Avec le marchand, pour \d+ pièces$/), '[Garder]']);
    expect(p.lignes('Enclos des moutons 2 : 5 bêtes')[0]!.slice(0, 2)).toEqual(['1 mouton part demain', 'Chez le boucher']);
    p.toucher(`garder/${id}`);
    const [un, deux] = p.etat().simulation!.elevage!.enclos;
    expect([un!.depart, un!.gardes!.mouton, deux!.depart?.betes]).toEqual([undefined, 7, { mouton: 1 }]);
    expect(p.lignes('Enclos 1 : 9 bêtes').some((l) => /demain/.test(l[0]!))).toBe(false);
  });
  it('l’âne qui a faim : on le mène au foin ; sans foin, on le dit', () => {
    const e = menee(sansFourrage(base), { faim: 0.8, nom: 'Basile' });
    const cle = `a-faire/${e.simulation!.attelage!.betes[0]!.id}/faim`;
    const vide = ouvrir(e, 'Bêtes');
    expect(urgent(vide)[0]).toEqual(['Basile a faim', 'Au piquet', 'Tu n’as ni fourrage ni paille', '[Nourrir]']);
    const p = ouvrir(donner(e, 'fourrage', 20, { x: o.x + 4, y: o.y - 6 }), 'Bêtes');
    urgent(p);
    p.toucher(cle);
    expect(p.etat().simulation!.attelage!.betes[0]!.demande).toBe(true);
    expect(p.cle(cle)!.textContent).toBe('Il y va');
  });
  it('œufs et laine sous « En forme », petits compris, clôture ouverte, enclos vide, pré à foin', () => {
    const e = regler(mettre([troupe('mouton', 3, { petits: [{ depuis: base.simulation!.pas, nombre: 2 }] })], [], [troupe('poule', 1)]), { attente: { oeufs: 5 } }, 2);
    const p = ouvrir(e, 'Bêtes');
    expect(p.lignes('Enclos des poules 3 : 1 bête').filter((l) => !/hiver/.test(l[0]!)).map((l) => l.slice(0, 2))).toEqual([['1 volaille dort dehors', 'Il faut un poulailler'], ['1 poule', 'En forme, 5 œufs à ramasser']]);
    expect(p.lignes('Enclos des moutons 1 : 5 bêtes').at(-1)![0]).toBe('3 moutons et 2 agneaux');
    expect(p.lignes('Enclos 2')[0]![0]).toBe('Vide');
    const ouverte = ouvrir({ ...e, traces: e.traces.slice(1) }, 'Bêtes');
    expect(ouverte.contenu().textContent).toContain('Clôture ouverte');
  });
  it('rien : la phrase d’avant', () => {
    const p = ouvrir(avecSim(pays.e, { attelage: undefined, elevage: undefined } as unknown as Partial<S.Simulation>), 'Bêtes');
    expect(p.contenu().textContent).toContain('Ni bête ni charrette pour le moment.');
  });
});
