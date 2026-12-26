import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { peupler as peuplerTout } from '../../src/jeu/interface/morceaux';
import { carteDe, deserialiser, poserMeuble, serialiser } from '../../src/modele';
import * as S from '../../src/simulation';
import type { Simulation } from '../../src/simulation/contrat';
import { ouvrir } from '../../src/simulation/monde';
import { rangAPorter } from '../../src/simulation/richesse';
import type { EtatRichesse } from '../../src/simulation/richesse-etat';
import { tracerPiece } from '../modele/outils';
import { brancher, depart, jours, nouvelle, ok, phrases, pret, refus } from './joueur';
import { verifierComptes } from './verifier';

beforeAll(brancher);
const sim = (e: EtatJeu, plus: Partial<Simulation>): EtatJeu => ({ ...e, simulation: { ...e.simulation!, ...plus } });
/** Le pays d'avant le chapitre 4 : ici, on allume les niveaux seuls. Tout ensemble : `tests/interface/chapitre-4-allume.test.ts`. */
const peupler = (e: EtatJeu): EtatJeu => peuplerTout(e, false);
const pays = (graine = 7): EtatJeu => ok(S.activerNiveaux(peupler(depart(graine)))).etat;
/** Le même pays, avec juste assez de pièces pour valoir tant. */
const valant = (e: EtatJeu, avoir: number): EtatJeu => sim(e, { pieces: e.simulation!.pieces + avoir - S.avoirDe(e).total });
const r = (e: EtatJeu): EtatRichesse => e.simulation!.richesse!;
const heure = (e: EtatJeu, avoir: number): EtatJeu => S.avancer(valant(e, avoir + 1), 1);
/** Passe des jours en gardant l'avoir où l'on veut : le reste du pays vit, seule la richesse nous regarde. */
function tenir(e: EtatJeu, avoir: number, n: number): EtatJeu {
  for (let i = 0; i < n * 4; i++) e = S.avancer(valant(e, avoir), 6);
  return e;
}
/** La lettre du rang suivant, déjà remise. */
const ecrit = (e: EtatJeu): EtatJeu => sim(e, { lettres: [...e.simulation!.lettres, { id: `lettre-${900 + e.simulation!.lettres.length}`, genre: 'rang', surface: 0, rang: r(e).rang + 1, recue: e.simulation!.pas }] });
const vue = (e: EtatJeu): S.VueRichesse => S.lireRichesse(e)!;

describe('l’échelle', () => {
  it('trente niveaux en six rangs, dans l’ordre', () => {
    expect(S.NIVEAUX_RICHESSE).toHaveLength(30);
    expect(S.NIVEAUX_RICHESSE.map((n) => n.nom)).toEqual(expect.arrayContaining(['Quêteux', 'Laboureur', 'Prince']));
    expect(S.RANGS.map((x) => x.nom)).toEqual(['Gens de peu', 'Paysans libres', 'Gens de métier', 'Bourgeoisie', 'Petite noblesse', 'Haute noblesse']);
    for (let i = 1; i < 30; i++) expect(S.NIVEAUX_RICHESSE[i]!.seuil).toBeGreaterThan(S.NIVEAUX_RICHESSE[i - 1]!.seuil);
  });
  it('noms et seuils sont ceux du document', () => {
    const titres = [...readFileSync(new URL('../../docs/CONCEPTION-RICHESSE.md', import.meta.url), 'utf8').matchAll(/^#### Niveau (\d+) · (.+?) · (.+?) · ([\d ]+) pièces/gmu)];
    expect(titres).toHaveLength(30);
    for (const [, n, rang, nom, seuil] of titres) {
      expect(S.NIVEAUX_RICHESSE[Number(n) - 1]).toEqual({ niveau: Number(n), nom, seuil: Number(seuil!.replace(/\D/g, '')) });
      expect(S.RANGS[S.rangDuNiveau(Number(n)) - 1]!.nom).toBe(rang);
    }
  });
  it('chaque seuil s’atteint à la pièce près', () => {
    for (const { niveau, seuil } of S.NIVEAUX_RICHESSE) {
      expect(S.niveauPour(seuil)).toBe(niveau);
      expect(S.niveauPour(seuil - 1)).toBe(Math.max(1, niveau - 1));
    }
    expect(S.niveauPour(0)).toBe(1);
  });
});

describe('monter et descendre', () => {
  it('on monte dès que le seuil est atteint, avec une annonce et une fête à donner', () => {
    const e = heure(pays(), 8300);
    expect(r(e)).toMatchObject({ niveau: 3, rang: 1, fetes: [3], annonce: { niveau: 3 } });
    expect(phrases(e).some((p) => p.startsWith('Te voilà Glaneur ! Regarde ce que tu peux avoir :'))).toBe(true);
    expect(vue(e)).toMatchObject({ niveau: 3, nom: 'Glaneur', nomRang: 'Gens de peu', feteDue: { niveau: 3, seul: true }, prochain: { niveau: 4, nom: 'Journalier', seuil: 9100 } });
    // Trois jours plus tard, on n'en parle plus.
    expect(phrases(tenir(e, 8350, 3)).some((p) => p.startsWith('Te voilà'))).toBe(false);
  });
  it('un pays neuf n’a rien à craindre : au premier niveau, on ne descend pas et l’on n’est pas grondé', () => {
    const e = tenir(pays(), 7000, 14);
    expect(r(e)).toMatchObject({ niveau: 1 });
    expect(r(e).sousDepuis).toBeUndefined();
    expect(vue(e).sousLeSeuil).toBeNull();
    expect(S.alertes(e).some((a) => a.id === 'sous_le_seuil')).toBe(false);
  });
  it('on ne perd un niveau qu’après une saison entière sous le seuil, et un seul à la fois', { timeout: 60_000 }, () => {
    const haut = heure(pays(), 9100);
    expect(r(haut).niveau).toBe(4);
    let e = tenir(haut, 7950, 2);
    expect(r(e)).toMatchObject({ niveau: 4 });
    const a = S.alertes(e).find((x) => x.id === 'sous_le_seuil')!;
    expect(a.phrase).toMatch(/^Ta fortune baisse : .+\. Il te manque 1\u202f1\d\d pièces pour rester Journalier\.$/);
    expect(a.niveau).toBe('info');
    e = tenir(e, 7950, 6);
    expect(S.alertes(e).find((x) => x.id === 'sous_le_seuil')).toMatchObject({ niveau: 'attention', phrase: expect.stringMatching(/encore \d jours, et tu ne seras plus Journalier\.$/) });
    e = tenir(e, 7950, 3.5);
    expect(r(e).niveau).toBe(4);
    e = tenir(e, 7950, 1);
    expect(r(e)).toMatchObject({ niveau: 3, rang: 1, annonce: { niveau: 3, baisse: true } });
    // Encore une saison pour le suivant.
    e = tenir(e, 7950, 11);
    expect(r(e).niveau).toBe(3);
    e = tenir(e, 7950, 2);
    expect(r(e).niveau).toBe(2);
    expect(r(tenir(e, 7950, 14)).niveau).toBe(2);
  });
  it('un seul passage au-dessus du seuil remet le compte à zéro', () => {
    let e = tenir(heure(pays(), 8300), 8000, 11);
    expect(r(e).sousDepuis).toBeDefined();
    e = heure(e, 8300);
    expect(r(e).sousDepuis).toBeUndefined();
    e = tenir(e, 8000, 11);
    expect(r(e).niveau).toBe(3);
  });
  it('remonter d’où l’on vient de descendre ne se fête pas deux fois', () => {
    let e = heure(pays(), 8300);
    e = ok(S.lancerFete(e)).etat;
    e = tenir(e, 8000, 13);
    expect(r(e).niveau).toBe(2);
    e = heure(e, 8300);
    expect(r(e).niveau).toBe(3);
    expect(r(e).fetes ?? []).toEqual([]);
  });
});

describe('les rangs', () => {
  it('se proposent, ne s’imposent pas : au bout du rang, le niveau attend la réponse', () => {
    const sans = heure(pays(), 18_000);
    expect(r(sans)).toMatchObject({ niveau: 5, rang: 1 });
    // Tant que le messager n'est pas venu, il n'y a rien à répondre.
    expect(vue(sans).rangPropose).toBeNull();
    expect(refus(S.accepterRang(sans))).toMatch(/attends son messager/);
    const e = ecrit(sans);
    expect(vue(e)).toMatchObject({ rangPropose: { rang: 2, nom: 'Paysans libres', dejaRefuse: false }, prochain: { niveau: 6, manque: 0, nouveauRang: 'Paysans libres' } });
    expect(S.alertes(e).some((a) => a.id === 'rang:2')).toBe(true);
    const oui = ok(S.accepterRang(e)).etat;
    expect(r(oui)).toMatchObject({ niveau: 7, rang: 2, annonce: { niveau: 7 } });
    expect(vue(oui).rangPropose).toBeNull();
    expect(S.lettres(oui)[0]).toMatchObject({ rang: 2, lue: true });
    expect(refus(S.accepterRang(oui))).toMatch(/ne te propose pas/);
  });
  it('refusé, le seigneur le repropose un an plus tard ; les choses, elles, continuent de s’ouvrir', { timeout: 60_000 }, () => {
    let e = ok(S.refuserRang(ecrit(heure(pays(), 18_000)))).etat;
    expect(vue(e)).toMatchObject({ niveau: 5, rang: 1, rangPropose: null, rangRefuse: { rang: 2, jours: 48 }, niveauDesChoses: 7 });
    expect(refus(S.accepterRang(e))).toMatch(/dans 48 jours/);
    const plusTard = (n: number): EtatJeu => sim(e, { pas: e.simulation!.pas + n * 1440 });
    const porte = (x: EtatJeu): number | null => rangAPorter(ouvrir(x));
    expect(porte(plusTard(47))).toBeNull();
    expect(porte(plusTard(48))).toBe(2);
    // L'ancienne lettre ne vaut plus réponse ; la nouvelle, oui, et il ne l'envoie qu'une fois.
    expect(vue(plusTard(48)).rangPropose).toBeNull();
    const relance = ecrit(plusTard(48));
    expect(porte(relance)).toBeNull();
    expect(vue(relance)).toMatchObject({ rangPropose: { rang: 2, dejaRefuse: true }, rangRefuse: null });
    expect(S.alertes(relance).some((a) => a.id === 'rang:2')).toBe(true);
    // Refusé encore : encore un an.
    e = ok(S.refuserRang(relance)).etat;
    expect(vue(e).rangRefuse).toMatchObject({ jours: 48 });
    expect(porte(plusTard(48))).toBe(2);
  });
  it('accepté après un refus, on rattrape un niveau par saison, et le rang suivant attend', { timeout: 60_000 }, () => {
    let e = ok(S.refuserRang(ecrit(heure(pays(), 50_000)))).etat;
    e = ecrit(sim(e, { pas: e.simulation!.pas + 48 * 1440 }));
    e = ok(S.accepterRang(e)).etat;
    expect(r(e)).toMatchObject({ rang: 2, niveau: 6 });
    expect(r(e).refus).toBeUndefined();
    expect(vue(e)).toMatchObject({ prochain: { niveau: 7, manque: 0, joursDeRattrapage: 12 }, niveauDesChoses: 11 });
    // Une partie relue garde son compte.
    const relu = deserialiser(serialiser(e));
    expect(relu.ok && relu.etat.simulation!.richesse).toEqual(r(e));
    e = tenir(e, 50_000, 11);
    expect(r(e).niveau).toBe(6);
    e = tenir(e, 50_000, 2);
    expect(r(e).niveau).toBe(7);
    e = tenir(e, 50_000, 12);
    expect(r(e).niveau).toBe(8);
    expect(rangAPorter(ouvrir(e))).toBeNull();
    // Rattrapé : on monte de nouveau comme tout le monde.
    e = heure(tenir(e, 24_000, 1), 38_000);
    expect(r(e).rattrape).toBeUndefined();
    expect(S.avancer(valant(e, 38_000), 1).simulation!.richesse!.niveau).toBe(10);
  });
  it('le messager porte la lettre pour de vrai, elle reste dans le courrier et dans la sauvegarde', { timeout: 120_000 }, () => {
    const pas = peupler(depart(7)).simulation!.pas;
    let e = sim(pays(), { lettres: [{ id: 'lettre-900', genre: 'bon_terrain', surface: 400, recue: pas, lue: true }], terrainOffert: 400 });
    let vu = false;
    for (let i = 0; i < 24 * 5 && !S.lettres(e).some((l) => l.rang === 2); i++) {
      e = S.avancer(valant(e, 18_000), 1);
      vu ||= e.simulation!.personnes.some((p) => p.visite);
    }
    expect(vu).toBe(true);
    const l = S.lettres(e)[0]!;
    expect(l).toMatchObject({ titre: 'Un rang pour toi : Paysans libres', rang: 2, lue: false });
    expect(l.surface).toBeUndefined();
    expect(vue(e).rangPropose).toMatchObject({ rang: 2, lettreId: l.id, texte: l.texte });
    expect(e.simulation!.terrainOffert).toBe(400);
    const relu = deserialiser(serialiser(e));
    expect(relu.ok && relu.etat.simulation!.lettres).toEqual(e.simulation!.lettres);
    // Une seule lettre, tant qu'on n'a pas répondu.
    expect(tenir(e, 18_000, 4).simulation!.lettres.filter((x) => x.genre === 'rang')).toHaveLength(1);
  });
  it('un rang ne se perd jamais, même ruiné', { timeout: 60_000 }, () => {
    let e = ok(S.accepterRang(ecrit(heure(pays(), 18_000)))).etat;
    e = tenir(e, 7500, 13);
    expect(r(e)).toMatchObject({ niveau: 6, rang: 2 });
    e = tenir(e, 7500, 13);
    expect(r(e)).toMatchObject({ niveau: 6, rang: 2 });
    expect(r(e).sousDepuis).toBeUndefined();
  });
  it('les lettres ne promettent rien qui n’existe pas', () => {
    for (const x of S.RANGS) expect(x.lettre.join(' ')).not.toMatch(/famille|loyer|imp[ôo]t|taxe|château|vassa|fortifi/i);
  });
});

describe('la fête', () => {
  it('se donne quand le joueur veut ; seul, c’est un bon repas, pris dans ses vivres', () => {
    const e = heure(pays(), 8300);
    const f = ok(S.lancerFete(e));
    expect(f.avis).toBe('Te voilà Glaneur ! Tu t’offres un bon repas.');
    expect(f.etat.simulation!.personnes[0]).toMatchObject({ besoins: { faim: 0 } });
    expect(f.etat.simulation!.personnes[0]!.moral).toBeGreaterThan(e.simulation!.personnes[0]!.moral);
    expect(r(f.etat).fetes).toBeUndefined();
    verifierComptes(f.etat, 'après la fête');
    expect(refus(S.lancerFete(f.etat))).toMatch(/pas de niveau à fêter/);
    expect(refus(S.lancerFete(sim(e, { stocks: [], personnes: e.simulation!.personnes.map((p) => ({ ...p, porte: {} })) })))).toMatch(/de quoi manger/);
  });
});

describe('trois niveaux d’avance', () => {
  it('au-delà de trois, rien ; jusqu’à trois, montré et posable ; ce qui sert à vivre, toujours', () => {
    // Fourneau de brique : niveau 13.
    expect([9, 10, 12, 13, 14].map((n) => S.visibleAuNiveau('fourneau_brique', n))).toEqual([false, true, true, true, true]);
    expect([9, 10, 12, 13, 14].map((n) => S.achetableAuNiveau('fourneau_brique', n))).toEqual([false, true, true, true, true]);
    // La même règle pour tout : murs, sols, toits, dehors, finitions, garnitures.
    for (const [id, n] of [['mur/marbre', 27], ['sol/marbre', 25], ['toit/ardoise', 19], ['dehors/fontaine', 16], ['ouverture/vitrail', 24], ['finition/serti', 25], ['garniture/bain/dore', 24], ['prestige/lustre_diamants/3', 30], ['dehors/four_fondeur', 11], ['lit_bois', 10], ['mur/pierre', 9], ['structure/maison_artisan', 12]] as const) {
      expect(S.niveauObjet(id), id).toBe(n);
      expect([S.visibleAuNiveau(id, n - 4), S.visibleAuNiveau(id, n - 3), S.achetableAuNiveau(id, n - 4), S.achetableAuNiveau(id, n - 3)], id).toEqual([false, true, false, true]);
    }
    for (const id of ['lit_planches', 'four_pain', 'mur/bois', 'mur/colombages', 'toit/tuiles', 'culture/lin', 'bete/cheval', 'puits']) expect([S.visibleAuNiveau(id, 1), S.achetableAuNiveau(id, 1)], id).toEqual([true, true]);
  });
  it('un lit en bois et un mur de pierre déjà là restent ; on n’en pose pas de nouveaux trop tôt', () => {
    const e = pays();
    expect([S.estOffert(e, 'lit_bois'), S.estOffert(e, 'mur/pierre')]).toEqual([{ visible: false, permis: false }, { visible: false, permis: false }]);
    const { depart: d } = carteDe(e)!;
    const o = { x: d.x + 24, y: d.y + 12 };
    let v = ok(tracerPiece(peupler(depart(7)), o, { x: o.x + 5, y: o.y + 4 }, { mur: 'pierre', toit: 'chaume', sol: 'bois' })).etat;
    v = pret(ok(poserMeuble(v, { type: 'lit_bois', point: { x: o.x + 1.2, y: o.y + 1.5 } })).etat);
    const lu = deserialiser(serialiser(v));
    if (!lu.ok) throw new Error(lu.raison);
    // L'ancienne partie s'ouvre avec les niveaux : au premier, la maison et son lit sont là, et servent encore.
    const x = jours(peuplerTout(lu.etat), 2);
    expect(r(x).niveau).toBeLessThan(6);
    expect(x.maisons).toEqual(v.maisons);
    expect(x.meubles).toEqual(v.meubles);
    expect(S.estFait(x, x.meubles[0]!.id)).toBe(true);
    expect([S.estOffert(x, 'lit_bois'), S.estOffert(x, 'mur/pierre')]).toEqual([{ visible: true, permis: false }, { visible: true, permis: false }]);
  });
  it('une chose inconnue de la table n’est jamais cachée', () => {
    expect([S.niveauObjet('machin'), S.visibleAuNiveau('machin', 1), S.achetableAuNiveau('constructor', 1), S.niveauObjet('constructor/name')]).toEqual([null, true, true, null]);
  });
  it('ce que l’on possède reste visible ; éteint, tout l’est', () => {
    const e = pays();
    expect(S.estOffert(e, 'trophee_chasse')).toEqual({ visible: false, permis: false });
    const range = { id: 'meuble-900', type: 'trophee_chasse', modele: 0, graine: 1, finition: 'brut' as const, qualite: 1, maisonId: '', depuis: 0 };
    expect(S.estOffert(sim(e, { ranges: [range] }), 'trophee_chasse')).toEqual({ visible: true, permis: false });
    expect(S.estOffert(e, 'mur/marbre').visible).toBe(false);
    expect(S.estOffert(heure(e, 17_800), 'trophee_chasse')).toEqual({ visible: true, permis: true });
    expect(S.estOffert(peupler(depart(7)), 'mur/marbre')).toEqual({ visible: true, permis: true });
  });
  it('la vue nomme ce que le prochain niveau ouvre, et compte seulement la suite', () => {
    const v = vue(heure(pays(), 9900));
    expect(v.prochain!.ouvre.map((o) => o.id)).toEqual(expect.arrayContaining(['meuble/coffre', 'toit/lauzes']));
    expect(v.prochain!.aDecouvrir).toBe(S.ouvertesAuNiveau(9).filter((o) => !o.conseil).length);
    expect(v.familles.map((f) => f.id)).toEqual(['maisons', 'meubles', 'terres', 'betes', 'reserves', 'pieces']);
    expect(Math.abs(v.familles.reduce((s, f) => s + f.valeur, 0) - v.avoir)).toBeLessThanOrEqual(4);
  });
});

describe('un pays déjà commencé', () => {
  const lireParties = (v: string): [string, string][] => Object.entries((JSON.parse(readFileSync(new URL(`../interface/parties-v3-${v}.json`, import.meta.url), 'utf8')) as { parties: Record<string, string> }).parties).map(([k, t]) => [`3.${v} : ${k}`, t]);
  const ATTENDUS: Record<string, number> = {
    '3.038 : debut': 1, '3.038 : campement': 1, '3.038 : hameau': 1, '3.038 : village': 1, '3.038 : caravane': 1, '3.038 : caravane, douze jours': 1,
    '3.042 : pays neuf, dix jours': 1, '3.042 : mine, demeure et cuisinier': 4, '3.042 : village, trois jours de plus': 1, '3.042 : caravane, quinze jours': 1,
  };
  it.each([...lireParties('038'), ...lireParties('042')])('%s : placé d’office, rien n’est retiré', { timeout: 60_000 }, (nom, texte) => {
    const lu = deserialiser(texte);
    if (!lu.ok) throw new Error(lu.raison);
    const avant = peupler(lu.etat.simulation?.montagne?.aRendre ? ok(S.placerJoueur(lu.etat)).etat : lu.etat);
    const e = ok(S.activerNiveaux(avant)).etat;
    expect(r(e).niveau, `${nom} : ${S.avoirDe(e).total}`).toBe(ATTENDUS[nom]);
    expect(r(e).rang).toBe(S.rangDuNiveau(r(e).niveau));
    for (const quoi of ['maisons', 'meubles', 'exterieurs', 'traces', 'carte'] as const) expect(e[quoi]).toEqual(avant[quoi]);
    const { richesse: _richesse, ...reste } = e.simulation!;
    expect(reste).toEqual(avant.simulation);
    expect(S.activerNiveaux(e)).toEqual({ ok: true, etat: e });
    // Une seule annonce, et l'état se garde tel quel.
    if (e.simulation!.pas > 0) expect(S.alertes(e).filter((a) => a.id.startsWith('niveau:'))).toHaveLength(1);
    const relu = deserialiser(serialiser(e));
    expect(relu.ok && relu.etat.simulation!.richesse).toEqual(r(e));
  });
  it('riche, il reçoit niveau et rang d’un coup, avec une seule fête', () => {
    const e = ok(S.activerNiveaux(valant(peupler(depart(7)), 210_000))).etat;
    expect(r(e)).toMatchObject({ niveau: 17, rang: 4, fetes: [17], annonce: { office: true } });
    expect(phrases(e).some((p) => p.includes('te voilà Marchand, Bourgeoisie'))).toBe(true);
    expect(vue(e).rangPropose).toBeNull();
  });
});

describe('éteint', () => {
  it('rien ne change, rien ne s’écrit', () => {
    const e = jours(nouvelle(7), 2);
    expect(e.simulation!.richesse).toBeUndefined();
    expect(serialiser(e)).not.toContain('"richesse"');
    expect(S.lireRichesse(e)).toBeNull();
    expect(S.niveauDesChoses(e)).toBeNull();
    for (const f of [S.accepterRang, S.refuserRang, S.lancerFete]) expect(refus(f(e))).toBe('On ne compte pas encore les niveaux ici.');
  });
  it('allumé, le pays vit exactement pareil, à la richesse près', () => {
    const base = peupler(depart(12));
    const [a, b] = [jours(base, 2), jours(ok(S.activerNiveaux(base)).etat, 2)];
    const { richesse, ...reste } = b.simulation!;
    expect(richesse).toBeDefined();
    expect(reste).toEqual(a.simulation);
  });
});
