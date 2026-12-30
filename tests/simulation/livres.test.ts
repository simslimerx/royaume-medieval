import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import type { IdMetier } from '../../src/donnees/metiers';
import type { IdRessource } from '../../src/donnees/ressources';
import { coutRecette, coutRessource } from '../../src/economie';
import type { EtatJeu } from '../../src/jeu/contrat';
import { unVillage } from '../../src/jeu/banc/village';
import { peupler } from '../../src/jeu/interface/morceaux';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { MARCHAND } from '../../src/simulation/donnees/commerce';
import { LIVRES_DU_RANG, NIVEAUX_RICHESSE } from '../../src/simulation/donnees/richesse';
import { LIVRES } from '../../src/simulation/donnees/roles';
import { ouvrir } from '../../src/simulation/monde';
import { metiersUtiles } from '../../src/simulation/metiers';
import { rangAPorter } from '../../src/simulation/richesse';
import { estimeDesLivres, livresChezSoi } from '../../src/simulation/roles';
import { TRANSFORMATIONS } from '../../src/donnees/recettes';
import { RECETTES_FOUR } from '../../src/simulation/donnees/fours';
import { avecSim, donner, engager, ferme, nourrir } from './ferme';
import { brancher, ok, pret, refus } from './joueur';
import { verifierComptes } from './verifier';

/** Les livres (chapitre 6) : le pupitre du copiste, la bibliothèque, l'estime et les rangs. */
brancher();
S.lecturesSeveres(true);
vi.setConfig({ testTimeout: 120_000 });
const f = ferme({ graine: 1 });
const c = { x: f.o.x + f.l + 7, y: f.o.y + 1 };
const poses = [['pupitre_copiste', 1.4, 3.2], ['bibliotheque', 4, 4]] as const;
const base = ok(S.activerRoles(ok(S.activerMobilier(nourrir(f, pret(poses.reduce((e, [type, x, y]) => ok(M.poserMeuble(e, { type, point: { x: c.x + x, y: c.y + y }, angle: 0 })).etat, f.e))))).etat)).etat;
const objet = (e: EtatJeu, type: string): string => e.meubles.find((x) => x.type === type)!.id;
const sait = (e: EtatJeu, m: IdMetier): EtatJeu => avecSim(e, { personnes: e.simulation!.personnes.map((p) => ({ ...p, metiers: { ...p.metiers, [m]: 1 } })) });
const matiere = (e: EtatJeu, peaux: number, cuir: number): EtatJeu => donner(donner(e, 'peaux', peaux, { x: c.x + 7, y: c.y + 3 }), 'cuir', cuir, { x: c.x + 8, y: c.y + 4 });
const dans = (e: EtatJeu, type: string, r: IdRessource, q: number): EtatJeu => avecSim(e, { stocks: e.simulation!.stocks.map((s) => (s.objetId === objet(e, type) ? { ...s, contenu: { ...s.contenu, [r]: q } } : s)) });
function jusqua(e: EtatJeu, fin: (e: EtatJeu) => boolean, max = 24 * 14): EtatJeu {
  for (let i = 0; i < max; i++) { if (fin(e)) return e; e = S.avancer(e, 1); verifierComptes(e); }
  throw new Error(`jamais fini : ${JSON.stringify(S.lireFours(e)!.fours.map((x) => [x.type, x.fournee?.phrase, x.fournee?.raison]))}`);
}
const faits = (e: EtatJeu): number => e.simulation!.bilan.fabrique.livres ?? 0;

describe('écrire un livre', () => {
  it('l’atelier suit la recette qui fixe le prix, à quarante heures d’ouvrage', () => {
    expect(RECETTES_FOUR.livre.materiaux).toEqual(TRANSFORMATIONS.livres.materiaux);
    expect([RECETTES_FOUR.livre.produit.quantite, RECETTES_FOUR.livre.ouvrage]).toEqual([TRANSFORMATIONS.livres.produit, TRANSFORMATIONS.livres.jours * 10]);
    expect(coutRessource('livres')).toBeCloseTo(coutRecette(TRANSFORMATIONS.livres).total, 9);
  });
  it('il faut un copiste, et la fiche le dit sans parler de four', () => {
    const e = matiere(base, 4, 4);
    expect(refus(S.lancerFournee(e, { objetId: objet(e, 'pupitre_copiste'), recette: 'livre' }))).toBe('Il faut un copiste pour cet ouvrage : pose un babillard et cloues-y un avis pour en faire venir un, ou prends une leçon.');
    expect(metiersUtiles(ouvrir(e))).toContain('copiste');
  });
  it('sur ordre : deux peaux et un cuir deviennent un livre, qui se range à la bibliothèque', () => {
    const e0 = matiere(sait(base, 'copiste'), 2, 1);
    const e = ok(S.lancerFournee(e0, { objetId: objet(e0, 'pupitre_copiste'), recette: 'livre' })).etat;
    const fini = jusqua(ok(S.menerFournee(e, S.lireFours(e)!.fours[0]!.fournee!.id)).etat, (x) => faits(x) > 0);
    expect(faits(fini)).toBe(1);
    expect([fini.simulation!.bilan.utilise.peaux, fini.simulation!.bilan.utilise.cuir]).toEqual([2, 1]);
    expect(livresChezSoi(ouvrir(jusqua(fini, (x) => livresChezSoi(ouvrir(x)) === 1)))).toBe(1);
  });
  it('un copiste à la solde écrit de lui-même, en laissant de quoi coudre une outre ; et s’arrête si on le lui dit', () => {
    const avec = engager(matiere(base, 12, 5), 'copiste', { x: c.x + 2.5, y: c.y + 7 });
    const e = jusqua(avec, (x) => faits(x) >= 2, 24 * 25);
    expect(faits(e)).toBeGreaterThanOrEqual(2);
    expect(faits(S.avancer(e, 24 * 12))).toBe(3);
    const arrete = ok(S.reglerAtelier(avec, objet(avec, 'pupitre_copiste'), false)).etat;
    expect(faits(S.avancer(arrete, 24 * 6))).toBe(0);
  });
  it('sans pupitre, rien ne change ; une partie relue garde le livre commencé', () => {
    const e0 = matiere(sait(base, 'copiste'), 2, 1);
    const e = S.avancer(ok(S.lancerFournee(e0, { objetId: objet(e0, 'pupitre_copiste'), recette: 'livre' })).etat, 3);
    const relu = M.deserialiser(M.serialiser(e));
    expect(relu.ok && relu.etat.simulation!.fours).toEqual(e.simulation!.fours);
  });
});

describe('des livres chez soi', () => {
  it('seuls ceux que garde un meuble de la maison comptent, jusqu’à un dixième de point par jour', () => {
    expect(estimeDesLivres(ouvrir(base))).toBe(0);
    expect(estimeDesLivres(ouvrir(donner(base, 'livres', 9, { x: c.x + 7, y: c.y + 3 })))).toBe(0);
    expect(estimeDesLivres(ouvrir(dans(base, 'bibliotheque', 'livres', 3)))).toBeCloseTo(3 * LIVRES.parLivre, 9);
    expect(estimeDesLivres(ouvrir(dans(base, 'bibliotheque', 'livres', 40)))).toBe(LIVRES.max);
    const { roles: _roles, ...s } = dans(base, 'bibliotheque', 'livres', 3).simulation!;
    expect(estimeDesLivres(ouvrir({ ...base, simulation: s }))).toBe(0);
  });
  it('l’estime du village monte plus vite', () => {
    const e = ok(S.activerRoles(ok(S.activerMobilier(unVillage(2))).etat)).etat;
    const maison = e.maisons.find((h) => !S.maisonsVides(e).some((x) => x.maisonId === h.id)) ?? e.maisons[0]!;
    const meuble = { id: 'essai-biblio', type: 'bibliotheque', modele: 0, graine: 1, maisonId: maison.id, x: 1, y: 1, angle: 0 } as unknown as EtatJeu['meubles'][number];
    const garni = (q: number): EtatJeu => avecSim({ ...e, meubles: [...e.meubles, meuble] }, { faits: [...(e.simulation!.faits ?? []), { id: 'essai-biblio', type: 'bibliotheque', genre: 'meuble', x: 0, y: 0, qualite: 1 }] as unknown as NonNullable<S.Simulation['faits']>, stocks: [...e.simulation!.stocks, { id: 'k:essai-biblio', genre: 'reserve', objetId: 'essai-biblio', x: 0, y: 0, contenu: q ? { livres: q } : {} }] as unknown as S.Simulation['stocks'] });
    const un = (x: EtatJeu): number => S.avancer(x, 24).simulation!.familles!.village!.estime;
    expect(un(garni(8)) - un(garni(0))).toBeCloseTo(8 * LIVRES.parLivre, 6);
  });
  it('le marchand les achète, au prix du reste', () => {
    expect(S.ilAchete('livres')).toBe(true);
    expect(S.prixAchat('livres')).toBeCloseTo(coutRessource('livres') * MARCHAND.achat, 9);
    expect(S.prixAchat('livres')).toBeLessThan(MARCHAND.bourse);
    // Les autres choses au-dessus de son niveau, toujours pas.
    expect(S.ilAchete('acier')).toBe(false);
  });
});

/** Des sauvegardes écrites par le jeu en ligne (v6.000), jouées par lui jusqu'à ces rangs. */
const { parties: enLigne } = JSON.parse(readFileSync(new URL('../interface/parties-v6-000.json', import.meta.url), 'utf8')) as { parties: Record<string, string> };
describe('les rangs qui en demandent', () => {
  const seuil = (niveau: number): number => NIVEAUX_RICHESSE[niveau - 1]!.seuil;
  const valant = (e: EtatJeu, avoir: number): EtatJeu => avecSim(e, { pieces: e.simulation!.pieces + avoir - S.avoirDe(e).total });
  const riche = (e: EtatJeu, rang = 4, connue = true): EtatJeu => { const x = ok(S.activerNiveaux(e)).etat; return S.avancer(valant(avecSim(x, { richesse: { ...x.simulation!.richesse!, rang, niveau: rang * 5, ...(connue && LIVRES_DU_RANG.rangs[rang + 1] && { savoir: { rang: rang + 1 } }) } }), seuil(rang * 5 + 1) + 5000), 1); };
  const porte = (e: EtatJeu): number | null => rangAPorter(ouvrir(e));
  const faut = LIVRES_DU_RANG.rangs[5]!;
  it('sans livres, la lettre de petite noblesse attend, on dit pourquoi, et elle vient quand même', () => {
    const e = riche(base);
    expect(porte(e)).toBeNull();
    expect(e.simulation!.richesse!.savoir).toMatchObject({ rang: 5 });
    expect(S.alertes(e).find((a) => a.id === 'rang_livres:5')!.phrase).toBe(`Le seigneur aime les maisons où l’on sait lire : range ${faut} livres chez toi (tu en as 0) et sa lettre viendra aussitôt. Sinon, dans 24 jours.`);
    expect(S.lireRichesse(e)!.prochain!.livres).toEqual({ faut, la: 0, jours: 24 });
    const plus = (n: number): EtatJeu => avecSim(e, { pas: e.simulation!.pas + n * 1440 });
    expect([porte(plus(23)), porte(plus(24))]).toEqual([null, 5]);
    const relu = M.deserialiser(M.serialiser(e));
    expect(relu.ok && relu.etat.simulation!.richesse).toEqual(e.simulation!.richesse);
  });
  it('avec assez de livres, elle part tout de suite', () => {
    expect(porte(riche(dans(base, 'bibliotheque', 'livres', faut - 1)))).toBeNull();
    const e = riche(dans(base, 'bibliotheque', 'livres', faut));
    expect(porte(e)).toBe(5);
    expect(e.simulation!.richesse!.savoir).toEqual({ rang: 5 });
    expect(S.alertes(e).some((a) => a.id.startsWith('rang_livres'))).toBe(false);
  });
  it('une ancienne partie dont la lettre était déjà due la reçoit sans attendre ; une autre apprend la règle avant', () => {
    const due = riche(base, 4, false);
    expect([porte(due), due.simulation!.richesse!.savoir]).toEqual([5, undefined]);
    expect(S.alertes(due).some((a) => a.id.startsWith('rang_livres'))).toBe(false);
    const x = ok(S.activerNiveaux(base)).etat;
    const loin = S.avancer(valant(avecSim(x, { richesse: { ...x.simulation!.richesse!, rang: 4, niveau: 18 } }), seuil(18) + 10), 1);
    expect(loin.simulation!.richesse!.savoir).toEqual({ rang: 5 });
    expect(M.deserialiser(M.serialiser(loin))).toMatchObject({ ok: true, etat: { simulation: { richesse: { savoir: { rang: 5 } } } } });
    expect(porte(S.avancer(valant(loin, seuil(21) + 5000), 2))).toBeNull();
  });
  it.each([[4, 5], [5, 6]])('une partie du jeu en ligne, au rang %i : le rang %i ne demande pas de livres, et sa lettre part sans retard', (rang, vise) => {
    const r = M.deserialiser(enLigne[`rang ${rang}`]!);
    if (!r.ok) throw new Error(r.raison);
    // Le jeu en ligne avait déjà les rôles des meubles : c'est ce qui trompait.
    expect(r.etat.simulation!.roles).toBeDefined();
    expect(r.etat.simulation!.richesse).toMatchObject({ rang });
    expect(r.etat.simulation!.richesse!.savoir).toBeUndefined();
    const e = peupler(r.etat);
    expect(e.simulation!.richesse!.savoir).toEqual({ rang: vise, dispense: true });
    const relu = M.deserialiser(M.serialiser(e));
    expect(relu.ok && relu.etat.simulation!.richesse).toEqual(e.simulation!.richesse);
    expect(relu.ok && peupler(relu.etat).simulation!.richesse).toEqual(e.simulation!.richesse);
    const riche = S.avancer(valant(S.avancer(e, 24), seuil(rang * 5 + 1) + 20_000), 1);
    expect([livresChezSoi(ouvrir(riche)), rangAPorter(ouvrir(riche))]).toEqual([0, vise]);
    expect(S.alertes(riche).some((a) => a.id.startsWith('rang_livres'))).toBe(false);
    expect(S.lireRichesse(riche)!.prochain?.livres).toBeUndefined();
    // La même, qui connaissait les livres, attend.
    expect(rangAPorter(ouvrir(avecSim(riche, { richesse: { ...riche.simulation!.richesse!, savoir: { rang: vise } } })))).toBeNull();
    if (rang === 5) return;
    // Le rang d'après en demande, comme à tous.
    const recue = avecSim(riche, { lettres: [...riche.simulation!.lettres.filter((l) => l.genre !== 'rang'), { id: 'lettre-900', genre: 'rang', surface: 0, rang: vise, recue: riche.simulation!.pas }] });
    const oui = ok(S.accepterRang(recue)).etat;
    expect(oui.simulation!.richesse).toMatchObject({ rang: 5, savoir: { rang: 6 } });
    expect(peupler(oui).simulation!.richesse!.savoir!.dispense).toBeUndefined();
  });
  it('au rang 3, ou dans une partie neuve : rien à marquer, le rang 5 demandera des livres', () => {
    const r = M.deserialiser(enLigne['rang 3']!);
    if (!r.ok) throw new Error(r.raison);
    expect(peupler(r.etat).simulation!.richesse!.savoir).toBeUndefined();
  });
  it('une lettre déjà reçue se répond, un rang déjà tenu se garde, un rang déjà refusé une fois ne demande rien', () => {
    const e = riche(base);
    // Dans l'habit de son rang : en haillons, le seigneur ne le recevrait pas (`tenue.test.ts`).
    const ecrite = avecSim(e, { roles: { ...e.simulation!.roles!, habits: { [S.ID_JOUEUR]: 'beaux_habits' } }, lettres: [...e.simulation!.lettres, { id: 'lettre-900', genre: 'rang', surface: 0, rang: 5, recue: e.simulation!.pas }] });
    expect(S.lireRichesse(ecrite)!.rangPropose).toMatchObject({ rang: 5 });
    const oui = ok(S.accepterRang(ecrite)).etat;
    expect(oui.simulation!.richesse).toMatchObject({ rang: 5, niveau: 21 });
    // Le rang d'après en demandera : la règle est connue bien avant sa lettre.
    expect(oui.simulation!.richesse!.savoir).toEqual({ rang: 6 });
    const non = ok(S.refuserRang(ecrite)).etat;
    expect(porte(avecSim(non, { pas: non.simulation!.pas + 48 * 1440 }))).toBe(5);
    // Les rangs d'avant n'en demandent pas.
    expect(porte(riche(base, 3))).toBe(4);
  });
});
