import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import type { IdRessource } from '../../src/donnees/ressources';
import { type PaysAteliers, paysDAteliers } from '../../src/jeu/banc/ateliers';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { PIERRES, RECETTES_FOUR } from '../../src/simulation/donnees/fours';
import { placeDuClient } from '../../src/simulation/commerce';
import { laissePour, libreDe, libreLa, misDeCote, prendreLibre } from '../../src/simulation/cote';
import { IDS_PORTABLES } from '../../src/simulation/donnees/habits';
import { ANCIEN, GARDE_AU_PLUS, GARDE_EN_TOUT } from '../../src/simulation/fours';
import { type OuvrageEnFile, relireFours } from '../../src/simulation/fours-etat';
import { fermer, ouvrir } from '../../src/simulation/monde';
import { prelever, recetteTenue } from '../../src/simulation/peche';
import { batiTout, donner } from './ferme';
import { avecAccueil, jours, ok } from './joueur';
import { verifierComptes } from './verifier';

/** CE QUI EST MIS DE CÔTÉ POUR UN OUVRAGE N'EST À PERSONNE D'AUTRE (`cote.ts`) ; et un ouvrage d'atelier ne bloque jamais les suivants. */
vi.setConfig({ testTimeout: 180_000, hookTimeout: 120_000 });
beforeAll(() => M.brancherCarte(generateur, climatPour));

/**
 * CHAQUE FICHIER QUI PREND DANS UNE RÉSERVE, ET POURQUOI IL NE TOUCHE PAS À CE QUI EST MIS DE CÔTÉ. Un nouveau venu fait échouer l'essai : qu'il passe par `prendreLibre`, ou qu'on dise
 * ici pourquoi il n'y est pas tenu. Ce qui se mange, le bois, les graines et le foin ne se mettent jamais de côté (`servirLePlusAncien`, `fours.ts`).
 */
const PREND: Readonly<Record<string, string>> = {
  'cote.ts': 'la porte',
  'gens.ts': 'porte vers un chantier ou un four en demandant `laissePour` ; sinon mange, chauffe ou range',
  'attelage.ts': 'déplace d’une réserve à l’autre ; foin des bêtes', 'ramassage.ts': 'déplace d’une réserve à l’autre', 'depots.ts': 'pose à terre ce que rend un dépôt',
  'cuisine.ts': 'ce qui se mange, et le bois du feu', 'elevage.ts': 'ce que mangent les bêtes', 'rangement.ts': 'ce qui se conserve, et le bois du fumoir', 'richesse.ts': 'ce que l’on mange à la fête', 'soif.ts': 'ce que l’on boit',
  'au-commun.ts': 'ce qui se mange', 'roles.ts': 'le sel', 'montagne.ts': 'la pierre à tailler, qu’aucun atelier ne demande', 'travaux.ts': 'le bois et les outils', 'outils.ts': 'les outils cassés',
  'habits.ts': 'un habit ou un bijou fini, qu’aucun atelier ne demande', 'bijoux.ts': 'un bijou fini, qu’aucun atelier ne demande', 'vin.ts': 'ce que l’on boit, sous `libreDe` ; la fête passe par `prendreLibre`',
  'incidents-maison.ts': 'le grain que mangent les souris, jamais mis de côté', 'maisons-temps.ts': 'les vivres qui se gâtent dans une maison délabrée et vide, jamais mis de côté',
  'prets.ts': 'une saisie : elle prend tout, et ce qui n’est plus là se raye (`rayerLesDisparus`)',
};
describe('une seule porte', () => {
  const dossier = join(__dirname, '../../src/simulation');
  const lus = readdirSync(dossier, { recursive: true }).map(String).filter((f) => f.endsWith('.ts')).map((f) => [f, readFileSync(join(dossier, f), 'utf8')] as const);
  it('tous ceux qui prennent dans une réserve sont connus', () => {
    expect(lus.filter(([, t]) => /import \{[^}]*\bprendre\b[^}]*\} from '\.\/stocks'/.test(t)).map(([f]) => f).sort()).toEqual(Object.keys(PREND).sort());
  });
  it('personne n’écrit lui-même qu’un stock a baissé', () => {
    expect(lus.filter(([f, t]) => f !== 'stocks.ts' && /remplacer\(m\.sim\.stocks, \{[^}]*changer\([^)]*, -/.test(t)).map(([f]) => f)).toEqual([]);
  });
});

/**
 * CHAQUE FONCTION QUI COMPTE CE QUE L'ON A, ET POURQUOI ELLE NE DÉCIDE PAS SUR CE QUI EST MIS DE CÔTÉ. On ne commence rien avec une matière qu'on n'a pas le droit de prendre : le tisserand lançait
 * du tissu avec le fil de la tapisserie, et restait bloqué deux jours. Une nouvelle venue fait échouer l'essai : qu'elle demande `libreDe`, ou qu'on dise ici pourquoi elle n'y est pas tenue.
 */
const COMPTE: Readonly<Record<string, string>> = {
  'fours.ts horsDuCommun': 'une phrase : y en a-t-il, quelque part ; ce qui est mis de côté est retiré juste après (`laissePour`, `libreLa`)',
  'cote.ts libreDe': 'la porte', 'cote.ts laissePour': 'la porte', 'cote.ts retenuPour': 'la porte', 'stocks.ts horsDesFeux': 'le compte lui-même', 'fours.ts enReserve': 'le compte lui-même', 'soif.ts enReserve': 'le compte lui-même',
  'production.ts dispoDe': 'retire ce qui est mis de côté dans la file, et ce que chaque fournée attend',
  'production.ts calculer': 'la phrase quand il en manque ; la décision passe par `dispoDe`',
  'fours.ts allerSeuls': 'retire ce qui est mis de côté dans la file, et ce que chaque fournée attend', 'fours.ts avecAcquis': 'ce qui est à cet ouvrage-là',
  'fours.ts rayerLesDisparus': 'raye ce qui n’est plus là', 'fours.ts commanderOuvrage': 'le charbon, jamais mis de côté', 'fours.ts dabordPour': 'le charbon, jamais mis de côté',
  'fours.ts combustiblePour': 'le charbon, jamais mis de côté', 'fours.ts combustibleVu': 'le charbon, affiché', 'fours.ts alertesFours': 'le charbon, jamais mis de côté', 'outils.ts matieresDe': 'le charbon, jamais mis de côté',
  'fours.ts partDuLait': 'le lait, jamais mis de côté', 'fours.ts boisGarde': 'le bois, jamais mis de côté', 'fours.ts pierreVoulue': 'les pierres déjà taillées ; les brutes passent par `libreDe`', 'fours.ts travailTri': 'les pierres dégrossies',
  'fours.ts attentesDesFours': 'affichage', 'fours.ts phraseManque': 'la phrase, avec `laissePour`', 'fours.ts alertesDeLaFile': 'la phrase', 'fours.ts lignes': 'affichage', 'fours.ts vueFours': 'affichage',
  'familles-marche.ts lireAuVillage': 'affichage ; la vente passe par `aVendre`', 'alertes.ts feuEnCourt': 'le bois, jamais mis de côté', 'depots.ts choixDeCase': 'choix d’une case, ne prend rien', 'garde-manger.ts total': 'ce qui se mange',
  'montagne.ts tailleEnCours': 'la pierre taillée, qu’aucun atelier ne demande', 'soif.ts libre': 'la pierre et le bois du puits', 'soif.ts creuserDeSoiMeme': 'la pierre et le bois du puits',
  'travaux.ts semailles': 'les graines, jamais mises de côté', 'travaux.ts feuDAbord': 'le bois, jamais mis de côté', 'travaux.ts sciage': 'les planches, qu’aucun atelier ne demande', 'travaux.ts buchesAPrendre': 'le bois', 'travaux.ts refusDeScier': 'le bois', 'travaux.ts nombreOutils': 'les outils',
  'travaux.ts raisonBlocage': 'la phrase, avec `laissePour`', 'ses-travaux.ts faitDe': 'le bois, jamais mis de côté', 'collecte.ts manque': 'le bois, jamais mis de côté',
  'village.ts cadeauDe': '`enAvons` est `libreDe`',
  'fours.ts chaleurLibre': 'le charbon, jamais mis de côté',
  'bijoux.ts bijouxLibres': 'les bijoux finis, qu’aucun atelier ne demande', 'bijoux.ts lireBijoux': 'les bijoux finis', 'bijoux.ts prendreUnBijou': 'les bijoux finis',
  'habits.ts mettreSurLui': 'ce qui se porte, qu’aucun atelier ne demande', 'habits.ts parerDOffice': 'les bijoux finis', 'habits.ts vueHabits': 'ce qui se porte', 'tenue.ts direRemede': 'ce qui se porte', 'tenue.ts vuePlaces': 'ce qui se porte',
  'vin.ts toutLeVin': 'le compte des années',
};
it('on ne décide pas sur une matière que l’on n’a pas le droit de prendre : tous ceux qui comptent sont connus', () => {
  const dossier = join(__dirname, '../../src/simulation');
  const vus = readdirSync(dossier, { recursive: true }).map(String).filter((f) => f.endsWith('.ts')).flatMap((f) => {
    let nom = '';
    return readFileSync(join(dossier, f), 'utf8').split('\n').flatMap((l) => {
      nom = /^(?:export )?(?:function|const) (\w+)/.exec(l)?.[1] ?? nom;
      return /\b(horsDesFeux|enReserve|enTout|enAvons|combustiblePour)\(/.test(l) && !/^(import| \*|\/\*\*)/.test(l) ? [`${f} ${nom}`] : [];
    });
  });
  expect([...new Set(vus)].sort()).toEqual(Object.keys(COMPTE).sort());
  // Ce que ces raisons affirment : aucun atelier ne demande cela.
  const demandes = new Set(Object.values(RECETTES_FOUR).flatMap((r) => Object.keys(r.materiaux)));
  for (const r of ['planches', 'pierre', 'pierre_taillee', 'charbon', 'charbon_bois', 'outils', 'vin_bouteille', ...IDS_PORTABLES]) expect(demandes.has(r), r).toBe(false);
});

/** LE SECOND FILET : chaque fonction qui additionne elle-même le contenu des stocks, sans passer par les comptes ci-dessus, et pourquoi elle ne décide pas sur ce qui est mis de côté. */
const SOMME: Readonly<Record<string, string>> = {
  'stocks.ts gater': 'ce qui se gâte', 'rangement.ts partQuiSUse': 'ce qui s’use : rien ne se prend', 'stocks.ts enTout': 'le compte lui-même', 'stocks.ts horsDesFeux': 'le compte lui-même', 'montagne.ts enTout': 'la pierre taillée, qu’aucun atelier ne demande', 'familles-marche.ts enReserve': 'affichage ; la vente passe par `aVendre`',
  'commerce.ts aVendre': 'retire ce qui est mis de côté', 'production.ts dispoDe': 'le foin et le blé des bêtes',
  'chantiers.ts disponible': 'devis et phrases ; on porte à un chantier par `laissePour`', 'chantiers.ts obstacleDe': 'en a-t-on déjà vu : si une matière existe ici, pas combien', 'etages.ts apercuEffondrement': 'affichage',
  'commerce.ts nourritureApres': 'ce qui se mange', 'cuisine.ts rassembler': 'ce qui se mange', 'embauche.ts attraitDe': 'ce qui se mange', 'richesse.ts rationsEnReserve': 'ce qui se mange', 'travaux.ts rationsDesStocks': 'ce qui se mange', 'au-commun.ts mangerAuCommun': 'ce qui se mange', 'rangement.ts lotDe': 'les herbes', 'cote.ts libreLa': 'retire ce qui est mis de côté', 'rangement.ts vueConserves': 'affichage de la fenêtre du fumoir et du séchoir : ce qui se mange, les herbes, le bois, que la file ne met jamais de côté',
  'collecte.ts dejaLa': 'branches, pierres et paille encore par terre : sert à ne pas en ramasser trop, on n’y prend rien',
  'attelage.ts foinGarde': 'le foin', 'attelage.ts refusAchat': 'le foin', 'lecture.ts boisDeChauffage': 'le bois', 'outils.ts recollerOutils': 'les outils',
  'bijoux.ts enReserve': 'les bijoux finis, qu’aucun atelier ne demande', 'habits.ts enReserve': 'ce qui se porte, qu’aucun atelier ne demande', 'roles.ts tenirRoles': 'ce qui se porte', 'prets.ts toucheAuGage': 'les bijoux en gage',
  'fours.ts placeDuVin': 'la place qui reste au tonneau, pas le vin que l’on prend', 'vin.ts tenirVin': 'le vin',
};
it('personne n’additionne les stocks à la main sans être connu', () => {
  const dossier = join(__dirname, '../../src/simulation');
  const ligne = /\b(stocks|stocksAvec\([^)]*\))[^;]*\.reduce\(|\bstocks\b[^;]*=> \w+\.contenu\)/;
  const boucle = /for \(const [^\n]* of [^\n]*(\bstocks\b|stocksAvec\()|(\bstocks\b|stocksAvec\([^)]*\))[^;\n]*\.forEach\(/;
  const additionne = (corps: string): boolean => corps.split('\n').some((l) => ligne.test(l)) || (boucle.test(corps) && /[+-]= [^;\n]*(quantite\(|contenu)|= changer\(\w+, \w+, -?\w+\)/.test(corps));
  // Une suite d'appels écrite sur plusieurs lignes se lit comme une seule.
  const uneLigne = (t: string): string => t.replace(/\n\s*(?=\??\.\w)/g, '');
  const vus = readdirSync(dossier, { recursive: true }).map(String).filter((f) => f.endsWith('.ts')).flatMap((f) =>
    uneLigne(readFileSync(join(dossier, f), 'utf8')).split(/^(?=(?:export )?(?:function|const) \w+)/m).slice(1).flatMap((corps) => (additionne(corps) ? [`${f} ${/^(?:export )?(?:function|const) (\w+)/.exec(corps)![1]}`] : [])));
  // Le filet lui-même : les quatre façons d'écrire la même somme.
  for (const t of ['m.sim.stocks.reduce((n, s) => n + quantite(s.contenu, x), 0)', 'm.sim.stocks\n    .filter(ouvert)\n    .reduce((n, s) => n + quantite(s.contenu, x), 0)', 'for (const s of m.sim.stocks) n += quantite(s.contenu, x);', 'm.sim.stocks.forEach((s) => { n += quantite(s.contenu, x); })', 'm.sim.stocks\n    .forEach((s) => {\n      n += quantite(s.contenu, x);\n    })'])
    expect(additionne(uneLigne(t)), t).toBe(true);
  expect([...new Set(vus)].sort()).toEqual(Object.keys(SOMME).sort());
});

const acier = (e: EtatJeu, acquis: Partial<Record<IdRessource, number>>, objetId = 'ailleurs'): EtatJeu => {
  const file: OuvrageEnFile[] = [{ id: 'ouvrage-900', objetId, recette: 'acier', combien: 1, acquis, depuis: e.simulation!.pas }];
  return { ...e, simulation: { ...e.simulation!, fours: { fournees: [], ...e.simulation!.fours, file } } };
};
const enTout = (e: EtatJeu, r: IdRessource): number => e.simulation!.stocks.reduce((n, s) => n + (s.contenu[r] ?? 0), 0);
const raison = (r: S.ResultatTache): string => { if (r.ok) throw new Error('accepté'); return r.raison; };
const COTE = /^Le fer que tu as est mis de côté pour un ouvrage d’atelier : acier\./;

describe('huit barres, dont quatre mises de côté', () => {
  let p: PaysAteliers;
  let e: EtatJeu;
  beforeAll(() => {
    p = paysDAteliers({ metiers: ['charron', 'forgeron', 'fondeur', 'transporteur'], matieres: { fer: 4, charbon_bois: 40, planches: 60, bois: 80 } });
    e = acier(p.e, { fer: 4 }, p.ou['four_fondeur']!.id);
  });
  it('ce qui est libre se prend, et jamais davantage', () => {
    const m = ouvrir(donner(e, 'fer', 4, p.o));
    expect([misDeCote(m, 'fer'), libreDe(m, 'fer'), laissePour(m, 'fer', 'c'), laissePour(m, 'bois', 'c')]).toEqual([4, 4, 4, Infinity]);
    // Dans les seuls endroits où il a le droit : ce qui est mis de côté est retiré aussi.
    expect([libreLa(m, 'fer', () => true), libreLa(m, 'fer', () => false)]).toEqual([4, 0]);
    expect(prendreLibre(m, 'fer', 6)).toBe(4);
    expect(prendreLibre(m, 'fer', 1)).toBe(0);
    expect(recetteTenue(m, [{ fer: 1 }])).toBeUndefined();
    expect(prelever(m, { fer: 1 })).toBe(false);
    expect(enTout(fermer(m), 'fer')).toBe(4);
  });
  it('la charrette : refusée avec sa raison ; et déjà en chantier, elle attend', () => {
    expect(raison(S.fabriquerEquipement(e, 'charrette'))).toMatch(COTE);
    let x: EtatJeu = { ...e, simulation: { ...e.simulation!, attelage: { ...e.simulation!.attelage!, ouvrage: { quoi: 'charrette', fait: 53.9 } } } };
    x = S.avancer(x, 24);
    expect(enTout(x, 'fer')).toBe(4);
    expect(x.simulation!.attelage!.charrettes.length).toBe(e.simulation!.attelage!.charrettes.length);
  });
  it('un outil, un chantier, une dépense : personne n’y touche ; oublié, tout se fait', () => {
    expect(S.depenser(e, { fer: 1 }).ok).toBe(false);
    let x = ok(S.commanderOutil(e, { outil: 'hache', qualite: 'fer' })).etat;
    const dites = S.alertes(x).map((a) => a.phrase).join('\n');
    // Lui, il attend deux barres de plus : ce n'est pas un autre qui les lui prend.
    expect(dites).toMatch(/Il manque 2 barres de fer pour cette fournée/);
    x = ok(M.poserMeuble(x, { type: 'enclume', point: { x: p.o.x + 4.4, y: p.o.y + 5.4 }, angle: 0 }) as S.ResultatTache).etat;
    const y = S.avancer(x, 48);
    expect(enTout(y, 'fer')).toBe(4);
    const z = S.avancer(ok(S.oublierOuvrage(y, 'ouvrage-900')).etat, 72);
    expect(enTout(z, 'fer')).toBeLessThan(4);
    verifierComptes(z);
  });
  it('des barres saisies ou perdues ne restent pas inscrites', () => {
    const x: EtatJeu = { ...e, simulation: { ...e.simulation!, stocks: e.simulation!.stocks.map((s) => (s.contenu.fer ? { ...s, contenu: { ...s.contenu, fer: 1 } } : s)) } };
    expect(misDeCote({ sim: S.avancer(x, 1.1).simulation! as never }, 'fer')).toBe(1);
  });
});

it('au marchand : ce qui est mis de côté ne se propose pas, et ne se vend pas', () => {
  let e = jours(avecAccueil().e, 2);
  const marchand = () => e.simulation!.personnes.find((q) => q.etal);
  for (let h = 0; h < 40 && marchand()?.etal?.etape !== 'tenir'; h++) e = S.avancer(e, 1);
  const g = marchand()!;
  e = { ...e, simulation: { ...e.simulation!, personnes: e.simulation!.personnes.map((q) => (q.id === S.ID_JOUEUR ? { ...q, x: placeDuClient(g).x, y: placeDuClient(g).y } : q)) } };
  e = donner(e, 'fer', 8, { x: g.x + 3, y: g.y + 3 });
  const propose = (x: EtatJeu): number => S.lireCommerce(x)!.vendre.find((l) => l.ressource === 'fer')?.quantite ?? 0;
  expect(propose(e)).toBe(8);
  const garde = acier({ ...e, exterieurs: [...e.exterieurs, { ...e.exterieurs[0]!, id: 'ailleurs', type: 'four_fondeur', x: g.x + 30, y: g.y + 30 }] }, { fer: 6 });
  expect(propose(garde)).toBe(2);
  expect(S.lireCommerce(garde)!.gardes).toEqual(['Ces 6 barres de fer sont mises de côté pour : acier. Pour les vendre, oublie l’ouvrage.']);
  expect(S.lireCommerce(e)).not.toHaveProperty('gardes');
  expect(raison(S.echanger(garde, { fer: 3 }, {}))).toMatch(/^Ces 6 barres de fer sont mises de côté pour : acier\./);
  expect(enTout(ok(S.echanger(garde, { fer: 2 }, {})).etat, 'fer')).toBe(6);
});

describe('un ouvrage qui ne peut plus se faire laisse passer les suivants', () => {
  const four = (p: PaysAteliers): string => p.ou['four_fondeur']!.id;
  const sans = (e: EtatJeu, r: IdRessource): EtatJeu => {
    const n = enTout(e, r) + e.simulation!.personnes.reduce((k, q) => k + (q.porte[r] ?? 0), 0);
    const oter = <T extends Partial<Record<IdRessource, number>>>(c: T): T => { const { [r]: _r, ...reste } = c; return reste as T; };
    return { ...e, simulation: { ...e.simulation!, stocks: e.simulation!.stocks.map((s) => ({ ...s, contenu: oter(s.contenu) })), personnes: e.simulation!.personnes.map((q) => ({ ...q, porte: oter(q.porte) })), bilan: { ...e.simulation!.bilan, vendu: { ...e.simulation!.bilan.vendu, [r]: (e.simulation!.bilan.vendu[r] ?? 0) + n } } } };
  };
  it('bronze commencé, puis plus d’étain : les deux « Fer » passent, le bronze reprend sa place et le dit', () => {
    const p = paysDAteliers({ metiers: ['fondeur', 'transporteur'], matieres: { cuivre: 8, etain: 2, minerai_fer: 24, charbon_bois: 60 } });
    let e = ok(S.commanderOuvrage(p.e, { objetId: four(p), recette: 'bronze' })).etat;
    e = ok(S.commanderOuvrage(e, { objetId: four(p), recette: 'fer', combien: 2 })).etat;
    expect(e.simulation!.fours!.fournees[0]!.recette).toBe('bronze');
    e = S.avancer(sans(e, 'etain'), 6);
    const v = S.lireFours(e)!.fours.find((f) => f.objetId === four(p))!;
    expect(v.fournee?.recette).toBe('fer');
    expect(v.file[0]).toMatchObject({ recette: 'bronze', combien: 1, attend: 'matiere', manque: 'etain', phrase: 'Attend : étain' });
    e = S.avancer(e, 24 * 7);
    expect(e.simulation!.bilan.fabrique.fer).toBe(8);
    expect(enTout(e, 'cuivre')).toBe(8);
    verifierComptes(e);
    // L'étain revient : il se fait.
    e = S.avancer(donner(e, 'etain', 2, p.o), 24 * 4);
    expect(e.simulation!.bilan.fabrique.bronze).toBeGreaterThan(0);
    verifierComptes(e);
  });
  it('seul dans la file, il garde l’atelier et ce qu’on y a porté', () => {
    const p = paysDAteliers({ metiers: ['fondeur', 'transporteur'], matieres: { cuivre: 8, etain: 2, charbon_bois: 60 } });
    let e = ok(S.commanderOuvrage(p.e, { objetId: four(p), recette: 'bronze' })).etat;
    const { id } = e.simulation!.fours!.fournees[0]!;
    e = S.avancer(sans(e, 'etain'), 48);
    expect(e.simulation!.fours!.fournees[0]!.id).toBe(id);
  });
});

it('« Toi », quand le personnage n’agit que sur ordre : c’en est un ; et les autres ne le font pas à sa place', () => {
  const p = paysDAteliers({ metiers: ['boulanger'], matieres: { farine: 40, bois: 120, charbon_bois: 40 } });
  const objetId = p.ou['four_banal']!.id;
  let e = ok(S.reglerTravailAuto(p.e, false)).etat;
  e = ok(S.commanderOuvrage(e, { objetId, recette: 'pain', pour: S.ID_JOUEUR })).etat;
  let vu = false;
  const avant = e.simulation!.bilan.fabrique.pain ?? 0;
  for (let q = 0; q < 24 * 4 * 6 && (e.simulation!.bilan.fabrique.pain ?? 0) === avant; q++) {
    e = S.avancer(e, 1 / 6);
    vu ||= e.simulation!.personnes.find((x) => x.id === S.ID_JOUEUR)!.activite.cle?.startsWith('d:four/') === true;
  }
  expect(vu).toBe(true);
  expect(e.simulation!.bilan.fabrique.pain ?? 0).toBeGreaterThan(avant);
});

describe('le plus ancien finit par être servi', () => {
  it('la même chose commandée deux fois : ce qui est prêt sert la première commande', () => {
    const p = paysDAteliers({ metiers: ['fondeur', 'transporteur'], matieres: { fer: 2, minerai_fer: 24, charbon_bois: 90 } });
    const objetId = p.ou['four_fondeur']!.id;
    let e = ok(S.commanderOuvrage(p.e, { objetId, recette: 'acier' })).etat;
    const premier = e.simulation!.fours!.file![0]!.id;
    e = S.avancer(e, 24);
    e = ok(S.commanderAvecDabord(e, { objetId, recette: 'acier' })).etat;
    for (let h = 0; h < 24 * 12 && !e.simulation!.fours!.fournees.some((f) => f.recette === 'acier'); h++) e = S.avancer(e, 1);
    expect(e.simulation!.fours!.fournees.some((f) => f.recette === 'acier')).toBe(true);
    expect(e.simulation!.fours!.file?.some((o) => o.id === premier) ?? false).toBe(false);
  });
  it('six barres voulues, des clous qui prennent chaque barre : passé trois jours, elles se gardent pour lui, puis il se fait', () => {
    const p = paysDAteliers({ metiers: ['fondeur', 'forgeron', 'transporteur'], matieres: { fer: 2, charbon_bois: 120, bois: 80 } });
    const objetId = p.ou['four_fondeur']!.id;
    let e = ok(S.commanderOuvrage(p.e, { objetId, recette: 'acier' })).etat;
    let jour = Infinity;
    // Chaque jour deux barres arrivent, et l'on recommande des clous.
    for (let j = 0; j < 24; j++) {
      const c = S.commanderOuvrage(e, { objetId: p.ou['enclume']!.id, recette: 'clous' });
      if (c.ok) e = c.etat;
      e = S.avancer(donner(e, 'fer', 2, p.o), 24);
      if (jour === Infinity && e.simulation!.fours!.fournees.some((f) => f.recette === 'acier')) jour = j;
    }
    expect(jour).toBeLessThan(ANCIEN * 3);
    expect(e.simulation!.bilan.fabrique.acier ?? 0).toBeGreaterThan(0);
    expect(e.simulation!.bilan.fabrique.clous ?? 0).toBeGreaterThan(0);
    verifierComptes(e);
  });
  /** Le fer des réserves, et celui des bras de qui s'est arrêté en route : il n'est plus compté comme allant vers une fournée. */
  const existe = (e: EtatJeu): number => enTout(e, 'fer') + e.simulation!.personnes.reduce((n, p) => n + (e.simulation!.fours!.fournees.some((f) => f.id === p.activite.vers) ? 0 : p.porte.fer ?? 0), 0);
  /** Un acier voulu seul, une tournée de clous par jour, une barre toutes les `h` heures : au bout de combien de jours l'acier se met-il en route ? */
  const goutteAGoutte = (h: number, jours: number): { e: EtatJeu; jour: number } => {
    const p = paysDAteliers({ metiers: ['fondeur', 'forgeron', 'transporteur'], matieres: { fer: 1, charbon_bois: 200, bois: 80 } });
    let e = ok(S.commanderOuvrage(p.e, { objetId: p.ou['four_fondeur']!.id, recette: 'acier' })).etat;
    let jour = Infinity;
    for (let t = 0; t < jours * 24 && jour === Infinity; t += 4) {
      if (t % 24 === 0) { const c = S.commanderOuvrage(e, { objetId: p.ou['enclume']!.id, recette: 'clous' }); if (c.ok) e = c.etat; }
      if (t && t % h === 0) e = donner(e, 'fer', 1, p.o);
      for (let q = 0; q < 24; q++) {
        e = S.avancer(e, 1 / 6);
        // Jamais les mêmes barres promises deux fois, même pendant qu'un porteur va les chercher.
        expect(misDeCote({ sim: e.simulation! as never }, 'fer')).toBeLessThanOrEqual(existe(e));
      }
      if (e.simulation!.fours!.fournees.some((f) => f.recette === 'acier')) jour = t / 24;
    }
    return { e, jour };
  };
  it.each([20, 24, 36])('une barre toutes les %i heures, des clous chaque jour : l’acier se fait', (h) => {
    const { e, jour } = goutteAGoutte(h, 24);
    expect(jour).toBeLessThan(24);
    let fin = e;
    for (let q = 0; q < 24 * 5; q++) { fin = S.avancer(fin, 1); expect(misDeCote({ sim: fin.simulation! as never }, 'fer')).toBeLessThanOrEqual(existe(fin)); }
    expect(fin.simulation!.bilan.fabrique.acier ?? 0).toBeGreaterThan(0);
    expect(fin.simulation!.bilan.fabrique.clous ?? 0).toBeGreaterThan(0);
    verifierComptes(fin);
  });
  it('l’artisan est parti : ce qui était mis de côté se rend de soi-même', () => {
    const p = paysDAteliers({ metiers: ['transporteur'], matieres: { fer: 4, charbon_bois: 40 } });
    const e = acier(p.e, { fer: 4 }, p.ou['four_fondeur']!.id);
    expect(misDeCote({ sim: S.avancer(e, 24 * GARDE_AU_PLUS - 2).simulation! as never }, 'fer')).toBe(4);
    expect(misDeCote({ sim: S.avancer(e, 24 * GARDE_AU_PLUS + 2).simulation! as never }, 'fer')).toBe(0);
  });
});

describe('un atelier que personne ne peut rejoindre', () => {
  /** Une clôture sans portail tout autour du four. */
  const clore = (e: EtatJeu, c: { x: number; y: number }, r = 2.6): EtatJeu => batiTout(ok(M.creerTraceObjet(e, { type: 'muret_pierre', points: ([[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]] as const).map(([x, y]) => ({ x: c.x + x * r, y: c.y + y * r })) }) as S.ResultatTache).etat);
  const RAISON = /^Ton four de fondeur est enfermé : pose un portail|^Le four de fondeur est enfermé : pose un portail|four.*enfermé/;
  it('sa file ne commence rien, rend ce qui était de côté, dit pourquoi ; le passage ouvert, elle repart', () => {
    const p = paysDAteliers({ metiers: ['fondeur', 'forgeron', 'transporteur'], matieres: { fer: 4, minerai_fer: 24, charbon_bois: 90, bois: 80 } });
    const four = p.ou['four_fondeur']!;
    const avant = ok(S.commanderAvecDabord(p.e, { objetId: four.id, recette: 'acier' })).etat;
    // Commandé, rien encore d'apporté, puis enfermé : la fournée du composant n'a pas commencé.
    const file = [...avant.simulation!.fours!.file!].filter((o) => o.recette === 'acier' || !avant.simulation!.fours!.fournees.some((f) => f.commande === o.id));
    const e0: EtatJeu = { ...avant, simulation: { ...avant.simulation!, fours: { ...avant.simulation!.fours!, fournees: [], file: file.some((o) => o.recette === 'fer') ? file : [{ id: 'ouvrage-800', objetId: four.id, recette: 'fer', combien: 1, afin: file[0]!.id }, ...file] } } };
    expect(misDeCote({ sim: e0.simulation! as never }, 'fer')).toBe(4);
    const e = S.avancer(clore(e0, four), 5);
    expect(misDeCote({ sim: e.simulation! as never }, 'fer')).toBe(0);
    expect(e.simulation!.fours!.fournees.filter((f) => f.objetId === four.id)).toEqual([]);
    const v = S.lireFours(e)!.fours.find((f) => f.objetId === four.id)!;
    expect(v.mal).toMatch(RAISON);
    expect(v.file.length).toBeGreaterThan(0);
    for (const o of v.file) expect(o).toMatchObject({ attend: 'chemin', phrase: 'Attend : un chemin' });
    expect(S.alertes(e).filter((a) => a.id.startsWith('four_ferme:')).map((a) => a.phrase)).toEqual([v.mal]);
    // On n'y commande plus rien, et la raison est la même.
    expect(raison(S.commanderOuvrage(e, { objetId: four.id, recette: 'fer' }))).toBe(v.mal);
    expect(raison(S.commanderAvecDabord(e, { objetId: four.id, recette: 'acier' }))).toBe(v.mal);
    // Les clous, eux, se font avec le fer rendu.
    const clous = S.avancer(ok(S.commanderOuvrage(e, { objetId: p.ou['enclume']!.id, recette: 'clous' })).etat, 48);
    expect(clous.simulation!.bilan.fabrique.clous ?? 0).toBeGreaterThan(0);
    const ouvert = ok(M.supprimerTrace(e, e.traces.at(-1)!.id) as S.ResultatTache).etat;
    const r = S.avancer(batiTout(ouvert), 24 * 8);
    expect(r.simulation!.bilan.fabrique.fer ?? 0).toBeGreaterThan(0);
    verifierComptes(r);
  });
});

describe('ce que promet l’alerte', () => {
  const aPart = (e: EtatJeu): number => misDeCote({ sim: e.simulation! as never }, 'fer');
  /** Le plus long temps, en heures, où du fer est resté de côté sans se rendre. */
  const plusLong = (e: EtatJeu, jours: number): { e: EtatJeu; pire: number; en: number } => {
    let [pire, long, en] = [0, 0, 0];
    for (let h = 0; h < jours * 24; h++) { e = S.avancer(e, 1); long = aPart(e) > 0 ? long + 1 : 0; en += aPart(e) > 0 ? 1 : 0; pire = Math.max(pire, long); }
    return { e, pire, en };
  };
  /** Quatre barres de côté pour l'acier, deux qui manquent, et plus de quoi en faire. */
  const coince = (metiers: readonly ('fondeur' | 'forgeron' | 'transporteur')[], autres: OuvrageEnFile[] = []): { p: PaysAteliers; e: EtatJeu } => {
    const p = paysDAteliers({ metiers, matieres: { fer: 4, charbon_bois: 90, bois: 80 } });
    const objetId = p.ou['four_fondeur']!.id;
    const file: OuvrageEnFile[] = [{ id: 'ouvrage-900', objetId, recette: 'acier', combien: 1, voulu: p.e.simulation!.pas - 5 * 1440, acquis: { fer: 4 }, depuis: p.e.simulation!.pas }, ...autres];
    return { p, e: { ...p.e, simulation: { ...p.e.simulation!, fours: { fournees: [], ...p.e.simulation!.fours, file } } } };
  };
  it('rendu faute d’avancer, il n’est pas repris : trois jours en tout, et pas six', () => {
    const { p, e } = coince(['fondeur', 'transporteur']);
    const r = plusLong(e, 14);
    expect(r.pire).toBeLessThanOrEqual(GARDE_AU_PLUS * 24 + 2);
    expect(r.en).toBe(r.pire);
    // Une sauvegarde le retient.
    expect(r.e.simulation!.fours!.file![0]).toMatchObject({ manquait: { fer: 4 } });
    expect(relireFours(JSON.parse(JSON.stringify(r.e.simulation!.fours)))).toEqual(r.e.simulation!.fours);
    const vide = { ...r.e.simulation!.fours!, file: [{ ...r.e.simulation!.fours!.file![0]!, manquait: { fer: 0 } }] };
    expect(relireFours(JSON.parse(JSON.stringify(vide)))).toEqual(vide);
    // Du fer arrive, pas assez : de nouveau à lui, trois jours au plus. Puis assez : il se fait.
    const plus = plusLong(donner(r.e, 'fer', 1, p.o), 8);
    expect(plus.pire).toBeGreaterThan(0);
    expect(plus.pire).toBeLessThanOrEqual(GARDE_AU_PLUS * 24 + 2);
    const fin = S.avancer(donner(plus.e, 'fer', 1, p.o), 24 * 4);
    expect(fin.simulation!.bilan.fabrique.acier ?? 0).toBeGreaterThan(0);
    verifierComptes(fin);
  });
  it('au compte-gouttes, sans jamais en avoir assez : douze jours en tout au plus, puis tout se rend, et la commande garde son ancienneté', () => {
    const p = paysDAteliers({ metiers: ['fondeur', 'transporteur'], matieres: { fer: 1, charbon_bois: 90, bois: 80 } });
    const voulu = p.e.simulation!.pas - 5 * 1440;
    const file: OuvrageEnFile[] = [{ id: 'ouvrage-900', objetId: p.ou['four_fondeur']!.id, recette: 'acier', combien: 1, voulu }];
    let e: EtatJeu = { ...p.e, simulation: { ...p.e.simulation!, fours: { fournees: [], ...p.e.simulation!.fours, file } } };
    let [long, pire] = [0, 0];
    // Une barre tous les deux jours et demi : la sixième viendrait au treizième jour.
    for (let h = 1; h <= 24 * 14; h++) {
      e = S.avancer(h % 60 === 0 && h <= 240 ? donner(e, 'fer', 1, p.o) : e, 1);
      if (aPart(e)) expect(relireFours(JSON.parse(JSON.stringify(e.simulation!.fours)))).toEqual(e.simulation!.fours);
      long = aPart(e) > 0 ? long + 1 : 0;
      pire = Math.max(pire, long);
    }
    expect(pire).toBeGreaterThan(GARDE_AU_PLUS * 24 + 2);
    expect(pire).toBeLessThanOrEqual(GARDE_EN_TOUT * 24 + 2);
    expect(aPart(e)).toBe(0);
    expect(e.simulation!.fours!.file![0]).toMatchObject({ voulu });
    verifierComptes(e);
  });
  it('un autre ouvrage aussi ancien ne reprend pas aussitôt ce qui vient d’être rendu : les clous se font', () => {
    const { p, e } = coince(['fondeur', 'forgeron', 'transporteur']);
    const objetId = p.ou['four_fondeur']!.id;
    const deux: EtatJeu = { ...e, simulation: { ...e.simulation!, fours: { ...e.simulation!.fours!, file: [...e.simulation!.fours!.file!, { id: 'ouvrage-901', objetId, recette: 'acier', combien: 1, pour: 'personne', voulu: e.simulation!.pas - 4 * 1440 }] } } };
    expect(plusLong(deux, 5.9).pire).toBeLessThanOrEqual(GARDE_AU_PLUS * 24 + 2);
    const clous = S.avancer(ok(S.commanderOuvrage(deux, { objetId: p.ou['enclume']!.id, recette: 'clous' })).etat, 24 * (GARDE_AU_PLUS + 2));
    expect(clous.simulation!.bilan.fabrique.clous ?? 0).toBeGreaterThan(0);
    verifierComptes(clous);
  });
});

it('six fils gardés pour une tapisserie : le tisserand, sans un ordre, prend la laine et ne reste pas bloqué', () => {
  const p = paysDAteliers({ metiers: ['tisserand', 'transporteur'], matieres: { fil: 6, laine: 60, teinture: 2, bois: 60 } });
  const file: OuvrageEnFile[] = [{ id: 'ouvrage-900', objetId: p.ou['metier_tapisserie']!.id, recette: 'tapisserie', combien: 1, acquis: { fil: 6 }, depuis: p.e.simulation!.pas }];
  let e: EtatJeu = { ...p.e, simulation: { ...p.e.simulation!, fours: { fournees: [], ...p.e.simulation!.fours, file } } };
  const lancees = new Set<string>();
  for (let h = 0; h < 48; h++) { e = S.avancer(e, 1); for (const f of e.simulation!.fours!.fournees) lancees.add(f.recette); }
  expect(lancees.has('tissu_laine')).toBe(true);
  expect(lancees.has('tissu_fil')).toBe(false);
  expect(e.simulation!.bilan.fabrique.tissu ?? 0).toBeGreaterThan(0);
  expect(enTout(e, 'fil')).toBe(6);
  verifierComptes(e);
});
