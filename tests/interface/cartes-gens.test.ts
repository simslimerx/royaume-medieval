import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Peintre } from '../../src/catalogue/peintre';
import { climatPour, generateur } from '../../src/carte';
import { ALIX, domaine, familles, jusqua, plait, quandIlsAttendent, unFoyer } from '../../src/jeu/banc/domaine';
import { avecSim, donner } from '../../src/jeu/banc/ferme';
import { auRang, regler, unVillage } from '../../src/jeu/banc/village';
import { sansZones } from '../../src/jeu/banc/commun';
import type { EtatJeu } from '../../src/jeu/contrat';
import { creerCarteFamille, etatMaison, loyerCourt, terreCourte } from '../../src/jeu/interface/carteFamille';
import { casesDe, creerCarteRencontre, motCourt } from '../../src/jeu/interface/carteRencontre';
import { brancherCarte } from '../../src/modele';
import * as S from '../../src/simulation';
import { AIDE } from '../../src/simulation/donnees/village';
import { COUR } from '../../src/simulation/donnees/lignee';
import { type FauxElement, faussePage } from './faux-dom';
import { telephone } from './outils';

/** Les deux petites cartes de la carte du pays, une famille et une rencontre : une seule forme (`carteGens.ts`), et un essai par cas du carnet. */
vi.setConfig({ testTimeout: 120_000 });
const peintre = { poser: () => {}, oublier: () => {} } as unknown as Peintre;
let village: EtatJeu;
let deux: EtatJeu;
let foyer: EtatJeu;
beforeAll(() => {
  for (const [k, v] of Object.entries(faussePage())) vi.stubGlobal(k, v);
  brancherCarte(generateur, climatPour);
  S.lecturesSeveres(true);
  [village, deux, foyer] = [unVillage(), unVillage(2), unFoyer()];
});
afterAll(() => void vi.unstubAllGlobals());

const dire = (e: FauxElement): string => (e.hidden ? '' : e.enfants.map((x) => (typeof x === 'string' ? x : dire(x))).join(' ')).replace(/[\s\u00a0\u202f]+/g, ' ').trim();
type Quoi = 'famille' | 'rencontre';
function ouvrir(e: EtatJeu, quoi: Quoi, id: string) {
  const { s } = telephone(e);
  s.changerOutil('agir');
  const carte = quoi === 'famille' ? creerCarteFamille(s, peintre) : creerCarteRencontre(s, peintre);
  (quoi === 'famille' ? s.familles : s.maFamille).ouvrir(id);
  let t = 0;
  const suivre = (): void => carte.suivre((t += 1000));
  suivre();
  const racine = carte.element as unknown as FauxElement;
  const cle = (c: string): FauxElement | undefined => racine.tous().find((x) => x.dataset['cle'] === c);
  return {
    s, racine, cle, suivre, carte, texte: () => dire(racine),
    voix: () => racine.getAttribute('aria-label')!.replace(/[\u00a0\u202f]/g, ' '),
    cles: () => racine.tous().filter((x) => x.balise === 'button' && !x.hidden && !!x.dataset['cle'] && !['infos', 'fermer', 'nom'].includes(x.dataset['cle']!)).map((x) => x.dataset['cle']),
    toucher(c: string, attendre = true) { const b = cle(c); if (!b || b.disabled) throw new Error(`rien à toucher : ${c}`); b.click(); if (attendre) suivre(); },
  };
}
const chezEux = (compte: Partial<S.CompteFamille> = {}, f: Partial<S.Famille> = {}): EtatJeu => regler(village, { bonheur: 80, ...compte }, f);
const premiere = (e: EtatJeu) => familles(e)[0]!;
const pas = (): number => village.simulation!.pas;
const avecVillage = (e: EtatJeu, plus: Partial<S.EtatVillage>): EtatJeu => { const f = e.simulation!.familles!; return avecSim(e, { familles: { ...f, village: { ...f.village!, ...plus } } }); };

/** Des bijoux dans une réserve à terre, près du personnage. */
const avecBijoux = (e: EtatJeu, l: Partial<Record<S.IdBijou, number>>): EtatJeu => { const p = e.simulation!.personnes[0]!; return Object.entries(l).reduce((x, [r, q], i) => donner(x, r as S.IdBijou, q!, { x: Math.round(p.x) + 2 + i, y: Math.round(p.y) + 1 }), e); };
const rangeeDe = (c: ReturnType<typeof ouvrir>): string[] => c.cles().filter((x) => x!.startsWith('bijou/')).map((x) => x!.slice(6));

describe('« Ou un bijou »', () => {
  it('famille : ceux que l’on a en réserve ; on en touche un, son effet se lit, « Offrir » le donne', () => {
    const e = avecBijoux(chezEux({ bonheur: 40 }), { bijoux_argent: 2, bijoux_diamant: 1, bijoux: 1 });
    const c = ouvrir(e, 'famille', premiere(e).id);
    expect(rangeeDe(c), 'derrière le « i » seulement').toEqual([]);
    c.toucher('infos');
    expect(rangeeDe(c)).toEqual(['bijoux_argent', 'bijoux', 'bijoux_diamant']);
    expect(c.texte()).toMatch(/Ou un bijou Anneau Anneau Diadème$/);
    c.toucher('bijou/bijoux_argent');
    expect(c.cle('bijou/bijoux_argent')!.getAttribute('aria-pressed')).toBe('true');
    expect(c.texte()).toMatch(/Offrir : un anneau d’argent\. Ou un bijou .* Leur bonheur : \+20\.$/);
    // Le toucher encore le rend : le cadeau ordinaire revient.
    c.toucher('bijou/bijoux_argent');
    expect(c.cle('bijou/bijoux_argent')!.getAttribute('aria-pressed')).toBe('false');
    expect(c.texte()).toMatch(/à leur goût\. Ou un bijou Anneau Anneau Diadème$/);
    c.toucher('bijou/bijoux_argent');
    const avant = premiere(c.s.partie.etat).compte!.bonheur;
    c.toucher('offrir');
    expect(premiere(c.s.partie.etat).compte!.bonheur - avant).toBe(20);
    expect(S.lireBijoux(c.s.partie.etat).find((b) => b.ressource === 'bijoux_argent')!.libres).toBe(1);
    // Le dernier cadeau est frais : plus de rangée.
    expect([rangeeDe(c), c.texte().includes('Ou un bijou')]).toEqual([[], false]);
  });
  it('dès cent pièces, « Oui » d’abord ; « Non » ne donne rien', () => {
    const e = avecBijoux(chezEux({ bonheur: 40 }), { bijoux_diamant: 1 });
    const c = ouvrir(e, 'famille', premiere(e).id);
    c.toucher('infos');
    c.toucher('bijou/bijoux_diamant');
    c.toucher('offrir');
    expect(c.texte()).toMatch(/Offrir un diadème au diamant \? Il vaut 670 pièces Non Oui$/);
    c.toucher('question/non');
    expect(S.lireBijoux(c.s.partie.etat)[0]!.libres).toBe(1);
    c.toucher('offrir');
    c.suivre();
    c.toucher('question/oui');
    expect(S.lireBijoux(c.s.partie.etat)).toEqual([]);
    expect(premiere(c.s.partie.etat).compte!.bonheur).toBe(80);
  });
  it('porté ou en gage, un bijou n’y est pas ; sans bijou, pas de rangée', () => {
    const e = avecBijoux(chezEux(), { bijoux_argent: 1, bijoux: 1 });
    const mis = S.mettreSurLui(e, S.ID_JOUEUR, 'bijoux');
    if (!mis.ok) throw new Error(mis.raison);
    const c = ouvrir(mis.etat, 'famille', premiere(e).id);
    c.toucher('infos');
    expect(rangeeDe(c)).toEqual(['bijoux_argent']);
    const gage = { ...S.lirePrets(e) && {}, liste: [{ id: 'pret-900', gages: [{ genre: 'bijou', id: 'bijoux_argent/1' }] }], demandes: [] };
    expect(S.lireBijoux(avecSim(e, { prets: gage as never })).filter((b) => b.libres > 0).map((b) => b.ressource)).toEqual(['bijoux']);
    const nu = ouvrir(chezEux(), 'famille', premiere(e).id);
    nu.toucher('infos');
    expect(nu.texte()).not.toContain('Ou un bijou');
  });
  it('rencontre : la case Offrir dit ce que donne le bijou marqué, et c’est ce qui arrive', () => {
    const c = ouvrir(avecBijoux(plait(foyer, 48), { bijoux_argent: 1, bijoux_diamant: 1 }), 'rencontre', ALIX);
    const barre = (): number => S.lirePromis(c.s.partie.etat, ALIX)!.barre;
    c.toucher('bijou/bijoux_argent');
    expect(c.texte()).toMatch(new RegExp(`Offrir \\+${COUR.bijoux.bijoux_argent} .*Offrir : un anneau d’argent Ou un bijou .*Vous vous plairez plus : \\+${COUR.bijoux.bijoux_argent}\\.$`));
    c.toucher('bijou/bijoux_diamant');
    c.toucher('offrir');
    expect(c.texte()).toMatch(/Offrir un diadème au diamant \? Il vaut 670 pièces Non Oui$/);
    c.toucher('question/non');
    c.toucher('bijou/bijoux_argent');
    c.toucher('offrir');
    expect(barre()).toBe(48 + COUR.bijoux.bijoux_argent);
    expect(c.texte()).not.toContain('Ou un bijou');
  });
});

describe('une famille', () => {
  it('sans demande : le bonheur, quatre cases, quatre boutons ; la phrase entière reste à la voix', () => {
    const e = chezEux();
    const c = ouvrir(e, 'famille', premiere(e).id);
    expect(c.texte()).toMatch(/^Les \S+ \S+, \d+ âmes? Contents .+ \d+ (Riche|Aisée?|Modeste|Pauvre)\S* \S+ j( \+)? Vivres \d+ m² Louée .+ Donner Suivre Toit Nommer Leur maison Sans nom$/);
    expect(c.cles()).toEqual(['donner', 'suivre', 'toit', 'nommer']);
    expect(c.texte()).not.toMatch(/Ils vivent chez eux|loyer se porte/);
    expect(c.voix()).toMatch(/Ils vivent chez eux\./);
    c.toucher('toit');
    expect(c.cle('toit')!.getAttribute('aria-label')).toBe('Fermer leur toit');
    expect(c.cle('fermer')!.getAttribute('aria-label')).toBe('Fermer');
    c.toucher('fermer');
    expect([c.s.familles.carte, c.racine.hidden]).toEqual([null, true]);
    // Le portrait ferme aussi ; le nom, non.
    c.s.familles.ouvrir(premiere(e).id);
    c.suivre();
    c.racine.tous().find((x) => x.balise === 'b')!.click();
    expect(c.s.familles.carte).not.toBeNull();
    c.racine.tous().find((x) => x.className === 'portrait-tete')!.click();
    expect(c.s.familles.carte).toBeNull();
    c.s.familles.ouvrir(premiere(e).id);
    c.suivre();
    c.toucher('suivre', false);
    expect(c.s.familles.suivi).toBe(premiere(e).membres[0]!.id);
  });
  it('ils ont faim : la demande en haut, et plus les quatre boutons ; Donner, puis Refuser', () => {
    const e = chezEux({ grenier: 0, cote: 0, faim: 2, bonheur: 20, demande: { pas: pas(), ouverte: true } });
    const c = ouvrir(e, 'famille', premiere(e).id);
    expect(c.texte()).toMatch(new RegExp(`Il leur manque ${AIDE.jours} jours de pain Tu en as pour [\\d ]+ jours Refuser Donner Malheureux .* 0 j Vivres`));
    expect(c.cles()).toEqual(['aide/non', 'aide/oui']);
    c.toucher('aide/oui');
    expect(premiere(c.s.partie.etat).compte!.faim).toBe(0);
    expect(c.cles()).toContain('donner');
    const non = ouvrir(e, 'famille', premiere(e).id);
    non.toucher('aide/non', false);
    expect(premiere(non.s.partie.etat).compte!.demande?.ouverte).toBe(false);
  });
  it('rien à leur donner : Donner est éteint, et l’on sait pourquoi', () => {
    const e = avecSim(chezEux({ demande: { pas: pas(), ouverte: true } }), { stocks: [] });
    const c = ouvrir(e, 'famille', premiere(e).id);
    expect(c.texte()).toMatch(/Tu n’as rien à leur donner/);
    expect(c.cle('aide/oui')!.disabled).toBe(true);
  });
  it('ils veulent quelqu’un, puis un prêt : même cadre, deux boutons ; sans assez de pièces, « 5 / 40 »', () => {
    const e = chezEux();
    const { id } = premiere(e);
    const alix = foyer.simulation!.personnes.find((p) => p.id === ALIX)!;
    const bras = avecVillage(avecSim(e, { personnes: [...e.simulation!.personnes, alix] }), { bras: { famille: id, personne: ALIX, prix: 50, depuis: pas(), etape: 'demande' } });
    const a = ouvrir(bras, 'famille', id);
    expect(a.texte()).toMatch(/Ils veulent Alix 4 jours Contre 50 pièces Refuser Accepter/);
    const avant = bras.simulation!.pieces;
    a.toucher('bras/oui');
    expect(a.s.partie.etat.simulation!.pieces).toBe(avant + 50);
    const pret = avecSim(avecVillage(auRang(e, 4), { emprunt: { famille: id, somme: 40, pas: pas() } }), { pieces: 200 });
    const b = ouvrir(pret, 'famille', id);
    expect(b.texte()).toMatch(/Ils veulent 40 pièces Ils n’ont presque plus rien Refuser Prêter/);
    b.toucher('emprunt/oui');
    expect(b.s.partie.etat.simulation!.pieces).toBe(160);
    expect(b.texte()).toMatch(/40 Dette/);
    expect(b.cle('emprunt/oui')).toBeUndefined();
    const court = ouvrir(avecSim(pret, { pieces: 5 }), 'famille', id);
    expect(court.texte()).toMatch(/Ils veulent 40 pièces 5 \/ 40 pièces/);
    expect(court.cle('emprunt/oui')!.disabled).toBe(true);
    court.toucher('emprunt/non', false);
    expect(court.s.partie.etat.simulation!.familles!.village!.emprunt).toBeUndefined();
  });
  it('leur toit fuit : Aider est sur la ligne du bonheur ; leur départ annoncé se lit en haut', () => {
    const e = chezEux({ toit: 40, bonheur: 12, part: { pas: pas() + 5 * 1440, cause: 'impots' } });
    const c = ouvrir(e, 'famille', premiere(e).id);
    expect(c.texte()).toMatch(/Ils partent dans 5 jours L’impôt est trop lourd Malheureux Leur toit fuit Aider/);
    expect(c.cles()).toEqual(['aider', 'donner', 'suivre', 'toit', 'nommer']);
  });
  it('ils bâtissent : l’avancement et sa jauge, trois cases, ni Donner ni Toit', () => {
    const e = jusqua(village0(), (x) => familles(x).some((f) => f.etape === 'bati' && !!f.chantier && f.chantier.fait > 20), 24 * 20);
    const c = ouvrir(e, 'famille', premiere(e).id);
    expect(c.texte()).toMatch(/ \d+ sur 10, \d+ jours? \d+ \S+ \d+ m² Louée .+ Suivre Nommer Leur maison Sans nom$/);
    expect(c.voix()).toMatch(/elle sera finie dans/);
    expect(c.cles()).toEqual(['suivre', 'nommer']);
  });
  it('ils veulent venir : Refuser demande « Oui », dans le même cadre, et un double toucher n’y répond pas', () => {
    const e = sansZones(quandIlsAttendent(domaine().e));
    const { id, nom } = premiere(e);
    const c = ouvrir(e, 'famille', id);
    expect(c.texte()).toMatch(/Ils veulent s’installer Encore 3 jours Refuser Choisir où .+ (enfants?|Sans enfant) \d+ \S+ \d+ m² Voulus \d+ Loyer\/an$/);
    c.toucher('refuser');
    expect(c.texte()).toMatch(new RegExp(`Refuser les ${nom} \\? Ils reprennent la route aussitôt Non Oui`));
    c.toucher('question/oui', false);
    expect(premiere(c.s.partie.etat).etape, 'trop tôt').toBe('attend');
    c.toucher('question/non');
    expect(c.cles()).toEqual(['refuser', 'choisir-ou']);
    c.toucher('refuser');
    c.suivre();
    c.toucher('question/oui');
    expect(familles(c.s.partie.etat).some((f) => f.id === id && f.etape === 'attend')).toBe(false);
    expect(c.racine.hidden).toBe(true);
  });
  it('quelqu’un qui travaille déjà pour toi : « Il partira de chez toi »', () => {
    const e = quandIlsAttendent(domaine().e);
    const { id } = premiere(e);
    const c = ouvrir(e, 'famille', id);
    const vraie = c.s.familles.lire.bind(c.s.familles);
    c.s.familles.lire = (x) => { const v = vraie(x); return v && { ...v, fondateur: 'Colin', phrase: 'Colin travaille pour toi depuis deux ans. Il voudrait une terre et une famille.' }; };
    c.suivre();
    expect(c.texte()).toMatch(/Sans enfant|enfant/);
    expect(c.texte()).toMatch(/Il partira de chez toi/);
  });
  it('une maison laissée : son prix, son état ; dès 100 pièces, « Oui » ; pas assez : « 90 / 140 »', () => {
    const { id } = premiere(deux);
    const e = avecSim(jusqua(regler(deux, { part: { pas: deux.simulation!.pas + 200, cause: 'malheur' } }, {}, id), (x) => !familles(x).some((f) => f.id === id), 24 * 20), { pieces: 4000 });
    const l = S.lireLaissees(e)[0]!;
    const c = ouvrir(e, 'famille', l.id);
    const prix = String(l.prix).replace(/\B(?=(\d{3})+$)/g, ' ');
    expect(c.texte()).toMatch(new RegExp(`^Maison des ${l.de} Ils sont partis La racheter \\? ${prix} pièces, encore \\d+ jours Plus tard Racheter En bon état$`));
    expect(c.cle('infos')!.hidden).toBe(true);
    c.toucher('racheter');
    expect(c.texte()).toMatch(new RegExp(`Racheter la maison des ${l.de} \\? Pour ${prix} pièces Non Oui`));
    c.suivre();
    c.toucher('question/oui', false);
    expect(c.s.partie.etat.simulation!.pieces).toBe(4000 - l.prix);
    const court = ouvrir(avecSim(e, { pieces: 90 }), 'famille', l.id);
    expect(court.texte()).toMatch(new RegExp(`La racheter \\? 90 / ${prix} pièces, encore`));
    expect(court.cle('racheter')!.disabled).toBe(true);
  });
  it('le « i » : quatre rangées, une seule ouverte ; Offrir dit ce qu’il prend, Renvoyer demande « Oui »', () => {
    const e = chezEux();
    const c = ouvrir(e, 'famille', premiere(e).id);
    c.toucher('infos');
    expect(c.texte()).toMatch(/Famille \d+ Leur bonheur 80 Leur argent \d+ Leurs goûts/);
    expect(c.cles()).toEqual(['pli/famille', 'pli/bonheur', 'pli/argent', 'pli/gouts', 'offrir', 'changer-loyer', 'renvoyer']);
    c.toucher('pli/famille');
    expect(c.texte()).toMatch(/Famille \d+ \S+, \d+ ans/);
    c.toucher('pli/bonheur');
    expect(c.texte()).toMatch(/Leur bonheur 80 .*[+−]\d+ .*Leur argent/);
    expect(c.texte()).not.toMatch(/, \d+ ans/);
    c.toucher('pli/argent');
    expect(c.texte()).toMatch(/Gagné en un an \d+ Dépensé en un an \d+ Dernier loyer .*Leur maison, niveau \d+/);
    c.toucher('pli/gouts');
    expect(c.texte()).toMatch(/Leurs goûts Caractère .+ Ils aiment L/);
    expect(c.texte()).toMatch(/Il te faut|à leur goût/);
    c.toucher('renvoyer');
    expect(c.texte()).toMatch(/Renvoyer cette famille \? Ton estime baisse de 9, et ils peuvent abîmer la maison Non Oui$/);
    expect(c.cle('question/oui')!.getAttribute('aria-label')).toMatch(/douze jours/);
    c.toucher('question/non');
    expect(premiere(c.s.partie.etat).compte!.part).toBeUndefined();
    c.toucher('renvoyer');
    c.suivre();
    c.toucher('question/oui');
    expect(premiere(c.s.partie.etat).compte!.part?.cause).toBe('renvoi');
    c.toucher('infos');
    expect(c.texte()).toMatch(/Ils partent dans 12 jours Tu les as renvoyés/);
  });
  it('le loyer, la terre et l’état d’une maison, en un mot', () => {
    expect(['Premier loyer dans 5 jours : ils sont prévenus.', 'Tu leur fais grâce en ce moment.', 'Pas de loyer : ils sont chez eux.', 'Tu ne leur prends rien.', 'Dernier loyer : 7 pains.'].map((loyerDit) => Object.values(loyerCourt({ loyer: 1200, loyerDit })).join(' ').replace(/\s/g, ' ')))
      .toEqual(['5 j 1er loyer', 'Grâce Loyer', 'Aucun Loyer', 'Aucun Loyer', '1 200 Loyer/an']);
    expect(['Terre louée, 80 m²', 'Terre achetée 120 pièces, 90 m²', 'Maison achetée 300 pièces', 'Dans une maison à toi'].map((t) => Object.values(terreCourte(t)).join(' '))).toEqual(['80 m² Louée', '90 m² À eux', 'Maison À eux', 'Maison À toi']);
    expect([1, 0.7, 0.5, 0.2].map((n) => etatMaison(n).mot)).toEqual(['En bon état', 'Elle s’abîme', 'En mauvais état', 'Presque en ruine']);
  });
});
/** Une famille qui vient de recevoir sa terre. */
function village0(): EtatJeu {
  const e = quandIlsAttendent(domaine().e);
  const { pre } = domaine();
  const { id } = premiere(e);
  for (let y = pre.y; y < pre.y + 10; y++) for (let x = pre.x; x < pre.x + 14; x++) { const p = { x, y, l: 16, h: 12 }; if (S.trierParcelle(e, id, p)?.valide) { const r = S.installerFamille(e, id, 'loue', p); if (r.ok) return r.etat; } }
  throw new Error('Pas de terre.');
}

describe('une rencontre', () => {
  const vue = (e: EtatJeu): S.VuePromis => S.lirePromis(e, ALIX)!;
  it('les deux traits et les chiffres viennent de COUR ; ce que dit une case est ce qui arrive', () => {
    const c = ouvrir(plait(foyer, 48), 'rencontre', ALIX);
    expect(c.texte()).toMatch(new RegExp(`^Alix Menuisi\\S+, \\d+ ans Vous vous entendez bien 48 Travaille chez toi Aime .+ Se promener \\+${COUR.promenade} Offrir \\+\\d+ Demander Dès ${COUR.oser} Offrir : \\d+ .+$`));
    expect(c.racine.tous().filter((x) => x.balise === 'em' && x.style['left']).map((x) => x.style['left'])).toEqual([`${COUR.oser}%`, `${COUR.sur}%`]);
    const gain = Number(casesDe(vue(c.s.partie.etat)).offrir.mot);
    const { dit } = vue(c.s.partie.etat).offrir;
    expect(c.texte().endsWith(`Offrir : ${dit}`)).toBe(true);
    c.toucher('offrir');
    expect(c.texte(), 'rien à offrir : la ligne s’en va').not.toMatch(/Offrir :/);
    expect(vue(c.s.partie.etat).barre).toBe(48 + gain);
    expect(c.texte()).toMatch(new RegExp(`Offrir Dans ${COUR.entreCadeaux} jours`));
  });
  it('un panier vaut moins qu’un cadeau à son goût ; rien à offrir se dit', () => {
    const e = plait(foyer, 48);
    const { stocks } = e.simulation!;
    const sans = (contenu: Record<string, number>): EtatJeu => avecSim(e, { ranges: [], stocks: contenu ? stocks.map((x) => ({ ...x, contenu: x.id === 'sol-900' ? contenu : {} })) : [] });
    const essayer = (x: EtatJeu): string => { const r = S.offrirA(x, ALIX); const m = casesDe(vue(x)).offrir.mot; if (r.ok) expect(vue(r.etat).barre - 48).toBe(Number(m)); return m; };
    expect(essayer(sans({ pain: 200 }))).toBe(`+${COUR.offrir}`);
    expect(ouvrir(sans({ pain: 200 }), 'rencontre', ALIX).texte()).toMatch(/Offrir : un panier de vivres$/);
    expect(essayer(sans({ teinture: 9, planches: 9, laine: 9, bougies: 9, graines_plants: 9 }))).toBe(`+${COUR.aSonGout}`);
    expect(essayer(sans({}))).toBe('Rien à offrir');
  });
  it('une case pâle se touche : la phrase entière dessous, puis plus', () => {
    const c = ouvrir(plait(foyer, 48), 'rencontre', ALIX);
    expect(c.cle('demander')!.getAttribute('aria-disabled')).toBe('true');
    c.toucher('demander');
    expect(c.texte()).toMatch(/Vous ne vous connaissez pas encore assez\.$/);
    c.toucher('demander');
    expect(c.texte()).not.toMatch(/pas encore assez/);
  });
  it('demander : la question remplace les trois cases ; Pas encore les rend, Demander le fait', () => {
    const risque = ouvrir(plait(foyer, COUR.oser), 'rencontre', ALIX);
    expect(risque.texte()).toMatch(/Demander Pas certain Offrir : .+$/);
    risque.toucher('demander');
    expect(risque.texte()).toMatch(/Demander Alix en mariage \? Un non : douze jours d’attente Pas encore Demander$/);
    const c = ouvrir(plait(foyer, COUR.sur), 'rencontre', ALIX);
    expect(c.texte()).toMatch(/Demander (Elle|Il) dira oui Offrir : .+$/);
    c.toucher('demander');
    expect(c.texte()).toMatch(/Demander Alix en mariage \? Vous vous plaisez beaucoup Pas encore Demander$/);
    expect(c.cles()).toEqual(['question/non', 'question/oui']);
    c.toucher('question/non');
    expect(c.cles()).toEqual(['promener', 'offrir', 'demander']);
    c.toucher('demander');
    c.suivre();
    c.toucher('question/oui', false);
    expect(c.s.partie.etat.simulation!.lignee!.noces?.avec).toBe(ALIX);
  });
  it('chaque raison de la simulation a son mot court, de quinze lettres au plus', () => {
    const source = readFileSync('src/simulation/lignee.ts', 'utf8');
    const corps = (debut: string): string => { const i = source.indexOf(debut); return source.slice(i, source.indexOf('\n}\n', i)); };
    const bouts = [corps('export function refusPromenade'), corps('export function refusDemande'), corps('export function cadeauPour').replace(/dit: [^}]+/g, '')].join('\n');
    const phrases = [...bouts.matchAll(/'([^'\n]+)'|`((?:[^`$]|\$\{(?:[^{}])*\})*)`/g)].map((m) => (m[1] ?? m[2]!).replace(/\$\{jours\([^}]*\}/g, '3 jours').replace(/\$\{[^}]*\}/g, 'x')).filter((x) => / /.test(x) && /\.$/.test(x));
    expect(phrases.length).toBeGreaterThanOrEqual(15);
    for (const p of phrases) expect([p, motCourt(p)], p).toEqual([p, expect.stringMatching(/^(?!Pas maintenant).{1,15}$/)]);
    expect(motCourt('Une raison neuve.')).toBe('Pas maintenant');
  });
});
