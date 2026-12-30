import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Peintre } from '../../src/catalogue/peintre';
import { climatPour, generateur } from '../../src/carte';
import type { Gibier } from '../../src/carte/gibier';
import { annoblir, avecChasse, equiper, paysDeChasse, type PaysDeChasse } from '../../src/jeu/banc/chasse';
import { domaine, quandIlsAttendent } from '../../src/jeu/banc/domaine';
import { avecSim, batirPiece, batiTout } from '../../src/jeu/banc/ferme';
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
function ouvrir(depart: EtatJeu, ecran: EcranRoyaume) {
  const o = { etat: depart };
  const menes: [Destination, string | undefined][] = [];
  const chasses: string[] = [];
  const page = creerPageRoyaume(peintre, { niveaux: true, metiers: true, ferme: () => {}, montrer: () => {}, lire: () => {}, mener: (ou, dit) => void menes.push([ou, dit]), chasser: (id) => void chasses.push(id), agir: (c: Commande) => { const r = c(o.etat); if (r.ok) o.etat = r.etat; return r; } });
  page.ouvrir(o.etat, ecran);
  const racine = page.element as unknown as FauxElement;
  const contenu = (): FauxElement => racine.tous().find((e) => e.className === 'contenu')!;
  const cle = (c: string): FauxElement | undefined => contenu().tous().find((e) => e.dataset['cle'] === c);
  return { menes, chasses, racine, contenu, cle, etat: () => o.etat,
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
      return p.racine.tous().filter((x) => x.getAttribute('role') === 'menuitem').at(-1)!.getAttribute('aria-label');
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
    const toits = (etat: number): EtatJeu => avecSim(e!, { usure: { ...e!.simulation!.usure!, toits: [...village.simulation!.usure!.toits, { id, pieces: [], type: 'chaume', trous: 0, etat }] } });
    const p = ouvrir(toits(0.1), 'Logements');
    expect(p.lignes(TITRE).some((l) => /Halle/.test(l[0]!))).toBe(false);
    p.toucher('rangee/a-faire');
    const ligne = p.contenu().tous().filter((x) => x.className.startsWith('ligne-r')).map(lire).find((l) => l[1] === 'Halle 4');
    expect([ligne![0], ligne!.at(-1)]).toEqual(['Toit troué', '[Réparer]']);
    const bon = ouvrir(toits(0.6), 'Logements');
    bon.toucher('rangee/a-faire');
    expect(bon.contenu().textContent).not.toMatch(/Halle/);
  });
  it('une section par zone ; un numéro pour deux pareils ; en panne d’abord ; hors zone en dernier', () => {
    const la = (id: string) => village.exterieurs.find((x) => x.id === id)!;
    const autour = (n: number, l: readonly string[]) => { const q = l.map(la); const x = Math.floor(Math.min(...q.map((r) => r.x))) - 1; const y = Math.floor(Math.min(...q.map((r) => r.y))) - 1; return { id: `zone-${n}`, x, y, l: Math.ceil(Math.max(...q.map((r) => r.x))) + 1 - x, h: Math.ceil(Math.max(...q.map((r) => r.y))) + 1 - y }; };
    const [, puits, fortune, four] = ids as [string, string, string, string];
    const p = ouvrir(zones(village, [autour(1, [puits, fortune]), autour(2, [four])], { [four]: 0, [fortune]: 0, [puits]: 0.4 }), 'Logements');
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
    expect(p.cle('zone/oui/zone-1')).toBeUndefined();
    p.toucher('zone/zone-1');
    expect(p.contenu().textContent).toContain('Retirer la zone ?');
    p.toucher('zone/oui/zone-1');
    expect(p.titres()).toEqual([TITRE, 'Zone commune']);
    const declare = avecSim(village, { cuisine: { ...village.simulation!.cuisine!, communs: [four] } });
    expect(ouvrir(declare, 'Logements').titres()).toEqual([TITRE, 'Hors zone']);
  });
  it('zone vide, puis aucune zone', () => {
    const vide = ouvrir(zones(village, [{ id: 'zone-1', x: 5, y: 5, l: 4, h: 6 }]), 'Logements');
    expect(vide.lignes('Zone commune').map((l) => l[0])).toEqual(['Rien encore', 'Le terrain']);
    const p = ouvrir(village, 'Logements');
    expect(p.lignes('Lieux communs')).toEqual([['Aucun pour le moment', 'Un puits ou un four pour toutes les familles', '[Tracer]']]);
    p.toucher('tracer-commun');
    expect(p.menes).toEqual([['commun', undefined]]);
  });
});
