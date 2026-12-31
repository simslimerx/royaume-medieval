import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import type { IdMetier } from '../../src/donnees/metiers';
import { type IdRessource, RESSOURCES } from '../../src/donnees/ressources';
import type { EtatJeu } from '../../src/jeu/contrat';
import { ALIX, familles, maries, plait, quandIlsAttendent, unFoyer, domaine } from '../../src/jeu/banc/domaine';
import { auRang, regler, unVillage, village } from '../../src/jeu/banc/village';
import { peupler } from '../../src/jeu/interface/morceaux';
import { lignesHabit } from '../../src/jeu/interface/vivres';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { attendues } from '../../src/simulation/commerce';
import { FICHES_GIBIER } from '../../src/simulation/donnees/chasse';
import { COFFRE } from '../../src/simulation/donnees/commerce';
import { RECETTES_FOUR } from '../../src/simulation/donnees/fours';
import { FILONS_MINE } from '../../src/simulation/donnees/montagne';
import { achetableAuNiveau } from '../../src/simulation/richesse';
import { HABITS, HABIT_DU_CRAN, IDS_HABITS, type IdHabit, TENUE } from '../../src/simulation/donnees/habits';
import { ARTISANS, COURSES } from '../../src/simulation/donnees/marche';
import { ouvrir } from '../../src/simulation/monde';
import { rationsUnite } from '../../src/simulation/stocks';
import { alertesTenue, leSeigneur, refusDeTenue, regardDeFamille, seVendAToi } from '../../src/simulation/tenue';
import { avecSim, batiTout, donner } from './ferme';
import { brancher, ok, refus } from './joueur';
import { verifierComptes } from './verifier';

/** L'HABIT AU NIVEAU DES GENS : qui attend quoi, ce qu'il en coûte, qui refuse, et ce que personne ne refuse jamais. Les habits eux-mêmes : `roles.test.ts`. */
brancher();
vi.setConfig({ testTimeout: 300_000 });
const TENUE_DITE = /dans cette tenue/;
const relu = (e: EtatJeu): EtatJeu => { const r = M.deserialiser(M.serialiser(e)); if (!r.ok) throw new Error(r.raison); expect(r.reparations).toEqual([]); return r.etat; };
/** Vêt quelqu'un (null : sa tenue de tous les jours), sans rien compter. */
function vetir(e: EtatJeu, habit: IdHabit | null, id: string = S.ID_JOUEUR): EtatJeu {
  const { [id]: _avant, ...autres } = e.simulation!.roles!.habits ?? {};
  return avecSim(e, { roles: { ...e.simulation!.roles!, habits: { ...autres, ...(habit && { [id]: habit }) } } });
}
/** L'habit que réclame un refus. */
const demande = (raison: string): IdHabit => IDS_HABITS.find((h) => raison.includes(`Mets au moins ${HABITS[h].un}`))!;
const auCran = (e: EtatJeu, cran: number, id?: string): EtatJeu => vetir(e, cran ? HABIT_DU_CRAN[cran - 1]! : null, id);
/** Une seule famille, de ce métier, dans une maison de cette catégorie : on la meuble jusqu'à ce qu'elle y soit. */
function chez(metier: IdMetier, cran = 1, plus: Partial<S.CompteFamille> = {}): EtatJeu {
  let e = avecSim(regler(unVillage(1), { grenier: 6000, cote: 0, toit: 0, ...plus }, { metier, caractere: 'econome', bourse: 900 }), { pieces: 9000 });
  const f = familles(e)[0]!;
  const lit = f.meubles?.[0];
  for (let n = 1; regardDeFamille(ouvrir(e), { ...familles(e)[0]!, metier: 'paysan' }).attend < cran; n++) {
    if (n > 200) throw new Error('Cette maison ne s’enrichit pas.');
    e = regler(e, {}, { meubles: [...f.meubles!, ...Array.from({ length: n }, (_, i) => ({ ...lit!, id: `riche-${i}`, type: 'armoire' }))] });
  }
  return e;
}
const id = (e: EtatJeu): string => familles(e)[0]!.id;
const acheter = (e: EtatJeu, r: IdRessource, n = 1): ReturnType<typeof S.acheterAuVillage> => S.acheterAuVillage(e, id(e), r, n);
const paye = (e: EtatJeu, r: IdRessource, n: number): number => e.simulation!.pieces - ok(acheter(e, r, n)).etat.simulation!.pieces;
/** La même partie, d'avant la règle : ni habit, ni réglage. */
const dAvant = (e: EtatJeu): EtatJeu => avecSim(e, { roles: { depuis: e.simulation!.roles!.depuis } });

describe('entrer dans la règle', () => {
  it('un pays neuf : la tenue de tous les jours, et rien d’offert', () => {
    const e = peupler(M.nouvellePartieCarte({ taille: 'petite', graine: 5 }));
    expect(e.simulation!.roles).toEqual({ depuis: 0, tenue: { depuis: 0 } });
    expect(alertesTenue(ouvrir(e))).toEqual([]);
    expect(lignesHabit(e, S.ID_JOUEUR)).toMatchObject([{ nom: 'Tenue de tous les jours', sorte: 'etat', detail: expect.stringMatching(/^Bien reçu chez les gens de peu/) }]);
  });
  it.each([1, 2, 3, 4, 5, 6])('une ancienne partie, au rang %i : ton personnage porte l’habit de ce rang, offert une seule fois ; ton conjoint, non', (rang) => {
    const avant = dAvant(auRang(maries(unFoyer()), rang));
    const habit = HABIT_DU_CRAN[rang - 1]!;
    const e = peupler(relu(avant));
    const [s0, s] = [avant.simulation!, e.simulation!];
    expect(s.roles!.habits).toEqual({ [S.ID_JOUEUR]: habit });
    // Déclarés au départ, portés aussitôt : rien d'autre n'a bougé.
    expect(s.bilan).toEqual({ ...s0.bilan, depart: { ...s0.bilan.depart, [habit]: 1 }, utilise: { ...s0.bilan.utilise, [habit]: 1 } });
    expect([s.stocks, s.pieces, s.personnes]).toEqual([s0.stocks, s0.pieces, s0.personnes]);
    // Rouvrir ne redonne rien, même après avoir changé d'habit ou perdu le sien.
    expect(peupler(e)).toBe(e);
    const encore = peupler(relu(peupler(relu(e))));
    expect([encore.simulation!.roles, encore.simulation!.bilan]).toEqual([s.roles, s.bilan]);
    expect(peupler(relu(vetir(e, null))).simulation!.roles!.habits).toEqual({});
    // On le dit, un jour durant.
    expect(S.alertes(e).find((a) => a.id === 'tenue')!.phrase).toBe(`Les gens regardent maintenant ton habit. Le tien est offert : ${HABITS[habit].un}, à la mesure de ton rang. La page Équipement dit où l’on te reçoit bien.`);
    expect(alertesTenue(ouvrir(S.avancer(e, 25)))).toEqual([]);
  });
  it('qui porte déjà un habit garde le sien', () => {
    const e = avecSim(auRang(unFoyer(), 4), { roles: { depuis: 0, habits: { [S.ID_JOUEUR]: 'habits_chauds' as const } } });
    expect(peupler(e).simulation!.roles!.habits).toEqual({ [S.ID_JOUEUR]: 'habits_chauds' });
  });
  it('sans la règle, rien ne se juge : ni prix, ni refus, ni estime', () => {
    const [e, haillons] = [chez('potier', 4), dAvant(chez('potier', 4))];
    expect(paye(haillons, 'poterie', 20)).toBe(paye(auCran(e, 4), 'poterie', 20));
    expect(village(ok(acheter(haillons, 'poterie')).etat).estime).toBe(village(haillons).estime);
  });
});

describe('un cran, deux crans', () => {
  it('la catégorie d’une famille est celle de sa maison ; le boutiquier et le banquier ont la leur', () => {
    for (const cran of [1, 2, 3, 4]) expect(regardDeFamille(ouvrir(chez('potier', cran)), familles(chez('potier', cran))[0]!)).toMatchObject({ attend: cran, rang: cran });
    const e = chez('boutiquier', 4);
    expect(regardDeFamille(ouvrir(e), familles(e)[0]!)).toMatchObject({ attend: 3 });
    expect(regardDeFamille(ouvrir(chez('banquier')), familles(chez('banquier'))[0]!)).toMatchObject({ attend: 4, ouvert: true });
  });
  it('au niveau ou au-dessus : le prix ordinaire ; un cran trop bas : 5 % ; deux ou plus : 10 %', () => {
    const e = auRang(chez('potier', 4), 4);
    const juste = paye(auCran(e, 4), 'poterie', 100);
    expect(paye(auCran(e, 6), 'poterie', 100)).toBe(juste);
    const cher = [3, 2, 1, 0].map((c) => paye(auCran(e, c), 'poterie', 100) / juste);
    for (const [i, x] of [1.05, 1.1, 1.1, 1.1].entries()) expect(cher[i]).toBeCloseTo(x, 1);
    expect(paye(vetir(e, 'habits_chauds'), 'poterie', 100)).toBe(paye(auCran(e, 2), 'poterie', 100));
    // Le prix écrit est celui que l'on paie.
    const v = S.lireAuVillage(auCran(e, 3))!.offres.find((o) => o.ressource === 'poterie')!;
    expect(Math.round(v.prix * 100)).toBe(paye(auCran(e, 3), 'poterie', 100));
  });
  it('l’estime : un point par personne et par jour au plus, trois par saison en tout, et la page le dit', () => {
    let e = auCran(auRang(chez('potier', 4), 4), 3);
    const depart = village(e).estime;
    const achete = (): number => village((e = ok(acheter(e, 'poterie')).etat)).estime;
    expect([achete(), achete()]).toEqual([depart - 1, depart - 1]);
    const demain = (n: number): void => { e = avecSim(e, { pas: e.simulation!.pas + n * 1440 }); };
    const debut = Math.ceil(e.simulation!.pas / (12 * 1440)) * 12 * 1440;
    e = avecSim(e, { pas: debut });
    const la = village(e).estime;
    const suite: number[] = [];
    for (let j = 0; j < 6; j++) { suite.push(la - achete()); demain(1); }
    expect(suite).toEqual([1, 2, 3, 3, 3, 3]);
    expect(S.lireEstime(e)!.baisseEstime).toContainEqual({ quoi: 'Ton habit n’était pas au niveau', points: -3, jours: 4 });
    expect(relu(e).simulation!.roles).toEqual(e.simulation!.roles);
    demain(6);
    expect(S.lireEstime(e)!.baisseEstime.some((x) => /habit/.test(x.quoi))).toBe(false);
    expect(la - achete()).toBe(4);
    // Bien vêtu, rien ne se perd.
    expect(village(ok(acheter(auCran(e, 4), 'poterie')).etat).estime).toBe(village(e).estime);
  });
  it('à ton étal, elles te paient un peu moins ; elles y viennent toujours', () => {
    const vendre = (cran: number): number => {
      const e = auCran(auRang(chez('potier', 4), 4), cran);
      const etal = ok(S.reglerEtal(donner(e, 'bois', 60, { x: 60, y: 60 }), 'bois', { prix: 1, garde: 0 })).etat;
      let q = regler(etal, { envies: { bois: 60 } });
      for (let j = 0; j < 7; j++) q = S.avancer(q, 24);
      const x = village(q).etal!.bois!;
      expect(x.vendu, `cran ${cran}`).toBeGreaterThan(5);
      verifierComptes(q);
      return x.recu! / x.vendu!;
    };
    expect(vendre(1) / vendre(4)).toBeCloseTo(0.9, 1);
  });
});

describe('le refus est net', () => {
  it('d’un rang au-dessus du tien, et deux crans trop bas : à chaque fois, avec ce qu’il faut mettre', () => {
    const e = auRang(chez('potier', 4), 2, 8);
    for (const cran of [0, 1, 2]) for (let k = 0; k < 3; k++) expect(refus(acheter(auCran(e, cran), 'poterie'))).toBe(`Les ${familles(e)[0]!.nom} attendent un habit de bourgeois et ne te reçoivent pas dans cette tenue. Mets au moins un habit de gens de métier, à coudre à la table de couture.`);
    expect(refus(acheter(vetir(e, 'habits_chauds'), 'poterie'))).toMatch(TENUE_DITE);
    for (const cran of [3, 4, 6]) ok(acheter(auCran(e, cran), 'poterie'));
    // Refuser ne coûte rien : ni pièces, ni estime.
    expect(S.lireAuVillage(auCran(e, 1))!.offres.length).toBeGreaterThan(0);
  });
  it('jamais quelqu’un de ton rang ou au-dessous, même en haillons', () => {
    for (const rang of [4, 5, 6]) ok(acheter(auCran(auRang(chez('potier', 4), rang), 0), 'poterie'));
    for (const cran of [1, 2]) ok(acheter(auCran(auRang(chez('potier', cran), 1), 0), 'poterie'));
  });
  it('un meuble commandé, et le boutiquier', () => {
    const e = auRang(ok(S.activerMobilier(chez('menuisier', 4))).etat, 2, 7);
    const m = S.lireAuVillage(auCran(e, 1))!.meubles[0]!;
    expect(m.raison).toMatch(TENUE_DITE);
    expect(refus(S.commanderMeuble(auCran(e, 1), m.type))).toMatch(TENUE_DITE);
    ok(S.commanderMeuble(auCran(e, 3), m.type));
    const b = auRang(chez('boutiquier'), 2, 7);
    expect(refus(S.acheterAuVillage(auCran(b, 1), 'boutique', 'poterie', 1))).toBe('Le boutiquier attend un habit de gens de métier et ne te reçoit pas dans cette tenue. Mets au moins un habit de paysan libre, à coudre à la table de couture.');
    ok(S.acheterAuVillage(auCran(b, 2), 'boutique', 'poterie', 1));
  });
  it('jamais sans dire le remède : à tout niveau où quelqu’un refuse, l’habit demandé se coud ou l’on dit à quel niveau, et ses matières se trouvent', () => {
    const e = chez('potier', 4);
    const b = chez('boutiquier');
    const chasse = new Set(Object.values(FICHES_GIBIER).flatMap((g) => Object.keys(g.donne)));
    const refuses: number[] = [];
    for (let niveau = 1; niveau <= 30; niveau++) for (const cran of [0, 1, 2, 3, 4]) {
      const rang = Math.ceil(niveau / 5);
      const vu = (x: EtatJeu): EtatJeu => auCran(auRang(x, rang, niveau), cran);
      const raisons = [acheter(vu(e), 'poterie'), S.acheterAuVillage(vu(b), 'boutique', 'poterie', 1)].flatMap((r) => (r.ok ? [] : [r.raison]));
      const seigneur = refusDeTenue(ouvrir(vu(e)), leSeigneur(ouvrir(vu(e))));
      for (const raison of [...raisons, ...(seigneur ? [seigneur] : [])]) {
        expect(raison).toMatch(TENUE_DITE);
        refuses.push(niveau);
        const habit = demande(raison);
        if (!achetableAuNiveau(`habit/${habit}`, niveau)) { expect([niveau, habit]).toEqual([7, 'habits_metier']); continue; }
        expect(S.estOffert(vu(e), 'meuble/table_couture').permis && niveau >= TENUE.des, `niveau ${niveau}`).toBe(true);
        // Une vraie source, à ce niveau : le marchand, la chasse, un atelier que l'on peut poser, ou la mine.
        const passages = new Set(Array.from({ length: 40 }, (_, k) => Object.keys(attendues(k * 6 + 4, niveau))).flat());
        for (const r of Object.keys(RECETTES_FOUR[habit].materiaux)) {
          const source = passages.has(r) || COFFRE.some(([x]) => x === r) || chasse.has(r) || (r === 'cuir' && achetableAuNiveau('meuble/cuve_tanneur', niveau) && achetableAuNiveau('dehors/cuve_tanneur', niveau)) || (r === 'or' && FILONS_MINE.some((x) => x.ressource === 'or'));
          expect(source, `${habit} : ${r} au niveau ${niveau}`).toBe(true);
        }
      }
    }
    // Il y a bien des refus, et aucun avant le niveau 7.
    expect(refuses.length).toBeGreaterThan(20);
    expect(Math.min(...refuses)).toBe(7);
    // Avant : reçu, mais 10 % plus cher.
    const jeune = auRang(e, 2, 6);
    expect(paye(auCran(jeune, 0), 'poterie', 100) / paye(auCran(jeune, 4), 'poterie', 100)).toBeCloseTo(1.1, 1);
    expect(S.lireFamilles(auCran(jeune, 0))!.familles[0]!.phrase).toMatch(/10 % moins bons/);
  });
  it('chacun demande l’habit de son rang, même avant que l’on sache le coudre : la phrase dit à quel niveau, et ces trous sont ceux-ci', () => {
    const e = chez('potier');
    const trous: Record<number, number[]> = {};
    for (let niveau = 1; niveau <= 30; niveau++) for (const attend of [3, 4, 5, 6]) {
      const x = auCran(auRang(e, Math.ceil(niveau / 5), niveau), 0);
      const voisin = { id: 'x', nom: 'Le voisin', attend, rang: attend };
      const raison = refusDeTenue(ouvrir(x), voisin);
      expect(!!raison, `niveau ${niveau}, rang ${attend}`).toBe(niveau >= TENUE.des && Math.ceil(niveau / 5) < attend);
      if (!raison) continue;
      const habit = demande(raison);
      expect(HABITS[habit].cran).toBe(attend - 1);
      expect(raison).toContain(`Le voisin attend ${HABITS[HABIT_DU_CRAN[attend - 1]!].un} et `);
      const des = S.niveauObjet(`habit/${habit}`)! - 3;
      if (niveau < des) (trous[attend] ??= []).push(niveau);
      expect(raison.endsWith(niveau < des ? ` : tu pourras en coudre un au niveau ${des}.` : ', à coudre à la table de couture.'), raison).toBe(true);
      // Il suffit de le mettre ; en réserve, on le dit.
      expect(refusDeTenue(ouvrir(vetir(x, habit)), voisin)).toBeNull();
      expect(refusDeTenue(ouvrir(donner(x, habit, 1, { x: x.simulation!.personnes[0]!.x, y: x.simulation!.personnes[0]!.y })), voisin)).toMatch(/ : tu en as un en réserve\.$/);
    }
    // Un habit au-dessus convient aussi : le meilleur est nommé ; un cran trop bas ne compte pas.
    const jeune = auCran(auRang(e, 2, 7), 1);
    const dit = (...l: IdHabit[]): string => { const { x, y } = jeune.simulation!.personnes[0]!; return refusDeTenue(ouvrir(l.reduce((a, h) => donner(a, h, 1, { x, y }), jeune)), { id: 'x', nom: 'Le voisin', attend: 4, rang: 4 })!.split('. ')[1]!; };
    expect(dit('beaux_habits')).toBe('Mets au moins un habit de gens de métier : tu as un habit de bourgeois en réserve.');
    expect(dit('habits_metier', 'habits_cour', 'beaux_habits')).toBe('Mets au moins un habit de gens de métier : tu as un habit de haute noblesse en réserve.');
    expect(dit('habits_paysan', 'habits_chauds')).toBe('Mets au moins un habit de gens de métier : tu pourras en coudre un au niveau 8.');
    const de = (a: number, b: number): number[] => Array.from({ length: b - a + 1 }, (_, i) => a + i);
    expect(trous).toEqual({ 4: [7], 5: de(7, 12), 6: de(7, 17) });
  });
  it('ni dans une partie neuve, ni dans une ancienne, quand on ne peut pas coudre', () => {
    const dossier = (f: string): string[] => Object.values((JSON.parse(readFileSync(new URL(`../interface/${f}`, import.meta.url), 'utf8')) as { parties: Record<string, string> }).parties);
    const anciennes = ['parties-v3-042.json', 'parties-v4-043.json', 'parties-v4-049.json'].flatMap(dossier).map((t) => { const r = M.deserialiser(t); if (!r.ok) throw new Error(r.raison); return peupler(r.etat); });
    const neuves = [1, 5, 9].map((graine) => peupler(M.nouvellePartieCarte({ taille: 'petite', graine })));
    const exigeant = { id: 'x', nom: 'Le voisin', attend: 6, rang: 7 };
    let sans = 0;
    for (const e of [...anciennes, ...neuves]) {
      const m = ouvrir(vetir(e, null));
      const coud = S.estOffert(e, 'meuble/table_couture').permis && e.simulation!.richesse!.niveau >= TENUE.des;
      if (!coud) { sans++; expect(refusDeTenue(m, exigeant)).toBeNull(); }
      if (refusDeTenue(m, exigeant)) expect(coud).toBe(true);
    }
    expect(sans).toBeGreaterThan(5);
  });
  it('AUCUN achat de vivres, de bois ou d’outils n’est jamais refusé', () => {
    // Tout ce qui se mange, d'abord : la liste ne peut pas oublier un vivre ajouté plus tard.
    for (const r of Object.keys(RESSOURCES) as IdRessource[]) if (RESSOURCES[r].groupe === 'nourriture' || rationsUnite(r, true) > 0) expect(seVendAToi(r), r).toBe(true);
    for (const r of ['bois', 'planches', 'outils', 'ble', 'farine', 'legumes'] as const) expect(seVendAToi(r), r).toBe(true);
    let n = 0;
    for (const [metier, { vend }] of Object.entries(ARTISANS) as [IdMetier, { vend: readonly IdRessource[] }][]) for (const r of vend) if (seVendAToi(r)) { ok(acheter(auCran(auRang(chez(metier, 4), 2, 7), 0), r)); n++; }
    expect(n).toBeGreaterThanOrEqual(9);
    const b = auCran(auRang(chez('boutiquier'), 2, 7), 0);
    for (const r of Object.keys(COURSES) as IdRessource[]) if (seVendAToi(r)) ok(S.acheterAuVillage(b, 'boutique', r, 1));
  });
  it('ni donner, ni aider, ni offrir, ni prêter, ni rendre un prêt', () => {
    const e = donner(donner(auCran(auRang(chez('potier', 4, { toit: 20 }), 2, 7), 0), 'paille', 200, { x: 60, y: 60 }), 'bois', 200, { x: 62, y: 60 });
    ok(S.donnerVivres(e, id(e)));
    ok(S.reparerLeurToit(e, id(e)));
    const cadeau = S.offrirCadeau(e, id(e));
    if (!cadeau.ok) expect(cadeau.raison).not.toMatch(TENUE_DITE);
    const v = village(e);
    ok(S.repondreEmprunt(avecSim(e, { familles: { ...e.simulation!.familles!, village: { ...v, emprunt: { famille: id(e), somme: 40, pas: e.simulation!.pas } } } }), true));
    const pret = { id: 'pret-1', preteur: 'suzerain' as const, capital: 100, prete: 100, courus: 0, maj: e.simulation!.pas, fin: e.simulation!.pas + 48 * 1440, gages: [], delais: 0 };
    const doit = avecSim(e, { prets: { liste: [pret], demandes: [], livre: { recu: 100, rendu: 0 } } });
    ok(S.prolongerPret(doit, 'pret-1'));
    expect(ok(S.rendrePret(doit, 'pret-1', 1000)).etat.simulation!.prets!.liste).toEqual([]);
    expect(village(ok(S.donnerVivres(e, id(e))).etat).estime).toBeGreaterThanOrEqual(v.estime);
  });
});

describe('ceux qui ont leur règle à eux', () => {
  const riche = (rang: number, cran: number): EtatJeu => auCran(auRang(avecSim(domaine().e, { pieces: 9000 }), rang), cran);
  const gage = (e: EtatJeu): string[] => S.lirePrets(e)!.gages.map((g) => g.cle);
  it('le banquier reçoit tout le monde ; mal vêtu, il compte 5 ou 10 % de la somme en plus', () => {
    for (const [cran, plus] of [[0, 10], [1, 10], [2, 10], [3, 5], [4, 0], [6, 0]] as const) {
      const e = riche(3, cran);
      expect(S.lirePrets(e)!.preteurs.find((p) => p.id === 'banquier')!.raison, `cran ${cran}`).toBeUndefined();
      expect(S.devisPret(e, 'banquier', 100, gage(e))).toMatchObject({ interets: 10 + plus, total: 110 + plus });
      const r = ok(S.emprunter(e, 'banquier', 100, gage(e)));
      if (plus) expect(r.avis).toContain(`cela te coûte ${plus} pièces de plus`);
      // Par lettre : ce qui était écrit ce jour-là est ce que l'on doit, quel que soit l'habit du jour où elle revient.
      const rendu = S.avancer(relu(auCran(r.etat, 6)), 24 * 3 + 1).simulation!.prets!.liste[0]!;
      expect([rendu.prete, rendu.courus]).toEqual([100, plus]);
    }
  });
  it('le seigneur attend l’habit de ton rang : un prêt, un nouveau rang', () => {
    expect(refus(S.emprunter(riche(3, 1), 'suzerain', 100, gage(riche(3, 1))))).toBe('Le seigneur attend un habit de gens de métier et ne te reçoit pas dans cette tenue. Mets au moins un habit de paysan libre, à coudre à la table de couture.');
    expect(S.devisPret(riche(3, 2), 'suzerain', 100, gage(riche(3, 2)))).toMatchObject({ interets: 15 });
    expect(S.devisPret(riche(3, 3), 'suzerain', 100, gage(riche(3, 3)))).toMatchObject({ interets: 10 });
    const propose = (cran: number): EtatJeu => { const e = riche(4, cran); return avecSim(e, { pieces: 9e6, richesse: { ...e.simulation!.richesse!, rang: 4, niveau: 20 }, lettres: [{ id: 'lettre-1', genre: 'rang', rang: 5, surface: 0, recue: e.simulation!.pas }] }); };
    for (const cran of [0, 1, 2]) expect(refus(S.accepterRang(propose(cran)))).toBe('Le seigneur attend un habit de bourgeois et ne te reçoit pas dans cette tenue. Mets au moins un habit de gens de métier, à coudre à la table de couture.');
    for (const cran of [3, 4]) expect(ok(S.accepterRang(propose(cran))).etat.simulation!.richesse!.rang).toBe(5);
    // Le premier rang se prend dans la tenue de tous les jours.
    const premier = avecSim(propose(0), { richesse: { ...propose(0).simulation!.richesse!, rang: 1, niveau: 5 }, lettres: [{ id: 'lettre-1', genre: 'rang', rang: 2, surface: 0, recue: 1 }] });
    ok(S.accepterRang(premier));
  });
  it('le marchand ambulant ne regarde pas l’habit : mêmes prix, et il prête', () => {
    const vus = [0, 6].map((c) => JSON.stringify(S.lireCommerce(riche(4, c))));
    expect(vus[0]).toBe(vus[1]);
    expect(S.lirePrets(riche(4, 0))!.preteurs.find((p) => p.id === 'marchand')!.raison).not.toMatch(TENUE_DITE);
  });
});

describe('ton conjoint n’est pas jugé', () => {
  /** Une famille de boutiquiers demande une terre ; tu es marié. */
  const demande = (() => { let e: EtatJeu | null = null; return (): EtatJeu => {
    if (e) return e;
    const q = quandIlsAttendent(domaine().e);
    const s = q.simulation!;
    const alix = { ...s.personnes[0]!, id: ALIX, nom: 'Alix', statut: 'solde' as const, parente: { conjoint: S.ID_JOUEUR } };
    return (e = auRang(avecSim(q, { personnes: [{ ...s.personnes[0]!, parente: { conjoint: ALIX } }, ...s.personnes.slice(1), alix], familles: { ...s.familles!, familles: familles(q).map((f) => ({ ...f, metier: 'boutiquier' as const, surface: 90 })) } }), 2, 7));
  }; })();
  const installer = (e: EtatJeu): ReturnType<typeof S.installerFamille> => {
    const { pre } = domaine();
    for (let y = pre.y; y < pre.y + 12; y++) for (let x = pre.x; x < pre.x + 20; x++) { const p = { x, y, l: 10, h: 8 }; if (S.trierParcelle(e, id(e), p)?.valide) return S.installerFamille(e, id(e), 'loue', p); }
    throw new Error('Pas de place.');
  };
  it('installer une famille : seul ton habit compte, quel que soit le sien ; une famille ordinaire n’attend rien', () => {
    const e = demande();
    for (const elle of [0, 1, 3]) expect(familles(ok(installer(auCran(auCran(e, 1), elle, ALIX))).etat)[0]!.etape).toBe('repart');
    for (const elle of [0, 1, 6]) expect(familles(ok(installer(auCran(auCran(e, 2), elle, ALIX))).etat)[0]!.etape).toBe('emmenage');
    // On ne la perd jamais pour un habit.
    expect(familles(ok(installer(regler(avecSim(e, { familles: { ...e.simulation!.familles!, familles: familles(e).map((f) => ({ ...f, metier: 'paysan' as const })) } }), {}))).etat)[0]!.etape).toBe('emmenage');
  });
  it('l’annonce payée, il vient, et ton habit lui déplaît : il repart, et les 180 pièces sont rendues, une seule fois ; bien vêtu, il s’installe', { timeout: 120_000 }, () => {
    const { pre, o, vide } = domaine();
    const nu = vetir(auRang(avecSim(batiTout(ok(M.poserExterieur(domaine().e, { type: 'babillard', point: { x: o.x + 20, y: o.y + 3 } })).etat), { pieces: 1000 }), 2, 7), null);
    let e = S.avancer(nu, 0.1);
    while (familles(e).some((f) => f.etape === 'arrive' || f.etape === 'attend' || f.etape === 'repart')) e = S.avancer(e, 6);
    const { pieces } = e.simulation!;
    e = ok(S.appelerFamille(e, 'boutiquier')).etat;
    expect(pieces - e.simulation!.pieces).toBe(180);
    for (let h = 0; h < 24 * 10 && !familles(e).some((f) => f.etape === 'attend'); h += 2) e = S.avancer(e, 2);
    const lui = familles(e).find((f) => f.metier === 'boutiquier')!;
    const terre = Array.from({ length: 16 * 24 }, (_, i) => ({ x: pre.x + (i % 24), y: pre.y + Math.floor(i / 24), l: 12, h: 10 })).find((p) => S.trierParcelle(e, lui.id, p)?.valide)!;
    const facons: ((x: EtatJeu) => ReturnType<typeof S.installerFamille>)[] = [(x) => S.installerFamille(x, lui.id, 'loue', terre), (x) => S.installerFamille(x, lui.id, 'vendue', terre), (x) => S.logerFamille(x, lui.id, vide), (x) => S.logerFamille(x, lui.id, vide, true)];
    for (const faire of facons) {
      const r = ok(faire(e));
      expect(r.avis).toBe(`Les ${lui.nom} n’ont pas voulu s’installer : porte l’habit de ton rang, au moins un habit de paysan libre. Tes 180 pièces te sont rendues.`);
      expect([r.etat.simulation!.pieces, familles(r.etat).find((f) => f.id === lui.id)!.etape]).toEqual([pieces, 'repart']);
      // Une seule fois : il est sur la route, et personne ne rend plus rien ensuite.
      for (const encore of facons) refus(encore(r.etat));
      refus(S.refuserFamille(r.etat, lui.id));
      expect(S.avancer(r.etat, 24 * 2).simulation!.pieces).toBe(pieces);
      expect(relu(r.etat).simulation).toEqual(r.etat.simulation);
    }
    // Une place refusée pour une autre raison ne le fait pas partir.
    refus(S.installerFamille(e, lui.id, 'loue', { ...terre, l: 3, h: 3 }));
    // Avant qu'il se décide, il est encore temps de se changer.
    const bien = ok(facons[0]!(auCran(e, 2)));
    expect([bien.etat.simulation!.pieces, familles(bien.etat).find((f) => f.id === lui.id)!.etape]).toEqual([pieces - 180, 'emmenage']);
  });
  it('acheter : pareil', () => {
    const e = chez('potier', 4);
    const avec = avecSim(auRang(e, 2, 7), { personnes: [...e.simulation!.personnes.map((p) => (p.id === S.ID_JOUEUR ? { ...p, parente: { conjoint: ALIX } } : p)), { ...e.simulation!.personnes[0]!, id: ALIX, nom: 'Alix', statut: 'solde' as const, parente: { conjoint: S.ID_JOUEUR } }] });
    ok(acheter(auCran(auCran(avec, 3), 0, ALIX), 'poterie'));
  });
  it('la cour à l’enfant d’une famille : refusée en haillons, permise une fois vêtu', () => {
    let e = auRang(chez('potier', 4), 2, 8);
    const f = familles(e)[0]!;
    const { pas } = e.simulation!;
    const elle: S.Membre = { id: `${f.id}/9`, nom: 'Mahaut', sexe: 'femme', ne: pas - Math.round(24 * 48 * 1440), parents: [f.membres[0]!.id] };
    e = avecSim(regler(e, {}, { membres: [...f.membres, elle] }), { lignee: { enfants: [], nes: 0, livre: [], cours: { [elle.id]: { barre: 100, maj: pas } } }, familles: { ...regler(e, {}, { membres: [...f.membres, elle] }).simulation!.familles!, village: { ...village(e), estime: 90 }, prochaine: 9e8 } });
    for (const cran of [0, 2]) { expect(refus(S.sePromener(auCran(e, cran), elle.id))).toMatch(TENUE_DITE); expect(refus(S.demanderEnMariage(auCran(e, cran), elle.id))).toMatch(/^Les .* attendent un habit de bourgeois et ne te reçoivent pas dans cette tenue\. Mets au moins un habit de gens de métier, à coudre/); }
    const promener = S.sePromener(auCran(e, 3), elle.id);
    if (!promener.ok) expect(promener.raison).not.toMatch(TENUE_DITE);
    const oui = S.demanderEnMariage(auCran(e, 3), elle.id);
    if (!oui.ok) expect(oui.raison).not.toMatch(TENUE_DITE);
    // Le jour des noces, sans rejouer la cour : elle entre dans sa tenue de tous les jours, et rien n'est inscrit.
    const fiance = avecSim(auCran(e, 4), { lignee: { ...e.simulation!.lignee!, noces: { avec: elle.id, pas: pas + 60 } } });
    expect(refus(S.fixerNoces(auCran(fiance, 0), 3))).toMatch(TENUE_DITE);
    const apres = S.avancer(fiance, 3).simulation!;
    const conjoint = apres.lignee!.conjoint!;
    expect([apres.roles!.habits![conjoint], apres.bilan.depart.beaux_habits]).toEqual([undefined, undefined]);
  });
  it('qui travaille chez toi te connaît : jamais jugé', () => {
    const r = S.demanderEnMariage(auCran(plait(unFoyer(), 100), 0), ALIX);
    ok(r);
    expect(maries(unFoyer()).simulation!.roles!.habits?.[ALIX]).toBeUndefined();
  });
});

describe('ce qui se lit', () => {
  it('pour la page Équipement : les six catégories, bien reçu, plus cher ou refusé ; le personnage seul', () => {
    const mots = (e: EtatJeu): string[] => S.lirePlaces(e, S.ID_JOUEUR)!.accueil!.map((x) => x.accueil);
    const e = auRang(chez('potier'), 2, 8);
    expect(mots(auCran(e, 2))).toEqual(['bien', 'bien', 'cher', 'refus', 'refus', 'refus']);
    // Au niveau 7, l'habit de gens de métier ne se coud pas encore : on l'exige quand même (décision du créateur).
    expect(mots(auCran(auRang(e, 2, 7), 2))).toEqual(['bien', 'bien', 'cher', 'refus', 'refus', 'refus']);
    expect(mots(auCran(auRang(e, 2, 6), 2))).toEqual(['bien', 'bien', 'cher', 'cher', 'cher', 'cher']);
    expect(mots(auCran(auRang(e, 4, 16), 1))).toEqual(['bien', 'cher', 'cher', 'cher', 'refus', 'refus']);
    // À tout niveau, la page dit la même chose que le refus : qui, quoi mettre, et à quel niveau si l'on ne sait pas encore le coudre.
    for (let niveau = 1; niveau <= 30; niveau++) for (const cran of [0, 2, 3]) {
      const x = auCran(auRang(e, Math.ceil(niveau / 5), niveau), cran);
      for (const l of S.lirePlaces(x, S.ID_JOUEUR)!.accueil!) {
        const raison = refusDeTenue(ouvrir(x), { id: 'x', nom: 'Le voisin', attend: l.cran, rang: l.cran });
        expect(l.accueil === 'refus').toBe(!!raison);
        expect(l.remede).toBe(raison ? raison.slice(raison.indexOf('Mets')) : undefined);
        if (!raison) continue;
        const des = S.niveauObjet(`habit/${demande(raison)}`)! - 3;
        expect(l.remede!.endsWith(`au niveau ${des}.`), `niveau ${niveau}`).toBe(niveau < des);
      }
    }
    // Le seigneur attend l'habit de ton rang : deux crans plus bas il refuse, là où tes égaux font seulement payer plus cher.
    const chezLui = (rang: number, niveau: number, cran: number) => { const x = auCran(auRang(e, rang, niveau), cran); const w = S.lirePlaces(x, S.ID_JOUEUR)!; expect(w.seigneur!.accueil === 'refus').toBe(!!refusDeTenue(ouvrir(x), leSeigneur(ouvrir(x)))); return [w.seigneur!.cran, w.seigneur!.accueil, w.accueil![rang - 1]!.accueil, w.seigneur!.remede]; };
    expect(chezLui(3, 11, 3)).toEqual([3, 'bien', 'bien', undefined]);
    expect(chezLui(3, 11, 2)).toEqual([3, 'cher', 'cher', undefined]);
    expect(chezLui(3, 11, 1)).toEqual([3, 'refus', 'cher', 'Mets au moins un habit de paysan libre, à coudre à la table de couture.']);
    expect(chezLui(6, 26, 0)).toEqual([6, 'cher', 'cher', undefined]);
    // Il ne demande jamais un habit que l'on ne sait pas encore coudre.
    for (let niveau = 1; niveau <= 30; niveau++) expect(chezLui(Math.ceil(niveau / 5), niveau, 0)[3] ?? '').not.toMatch(/au niveau/);
    const v = S.lirePlaces(auCran(e, 4), S.ID_JOUEUR)!;
    expect([v.recu, v.accueil!.map((x) => x.nom), v.accueil!.map((x) => x.prix)]).toEqual(['Reçu partout, jusque chez les bourgeois.', S.RANGS.map((r) => r.nom), [0, 0, 0, 0, 0.05, 0.1]]);
    const elle = S.lirePlaces(maries(unFoyer()), ALIX)!;
    expect([elle.places.length, elle.recu, elle.accueil]).toEqual([6, undefined, undefined]);
    expect(S.lirePlaces(e, familles(e)[0]!.membres[0]!.id)).toBeNull();
  });
  it('sur ta fiche : où l’on te reçoit ; sur celle d’une famille : ce qu’elle attend', () => {
    const e = auRang(chez('potier', 4), 2, 7);
    const lire = (c: number): string => S.lireFamilles(auCran(e, c))!.familles[0]!.phrase;
    expect(lire(1)).toBe('Ils vivent chez eux. Ils attendent un habit de bourgeois : ils ne te reçoivent pas dans cette tenue, sauf pour des vivres, du bois ou des outils. Mets au moins un habit de gens de métier : tu pourras en coudre un au niveau 8.');
    expect(lire(3)).toBe('Ils vivent chez eux. Ils attendent un habit de bourgeois : leurs prix sont 5 % moins bons pour toi.');
    expect(lire(4)).toBe('Ils vivent chez eux. Ils attendent un habit de bourgeois : le tien convient.');
    expect(S.lireFamilles(dAvant(e))!.familles[0]!.phrase).toBe('Ils vivent chez eux.');
    const fiche = (c: number): string => lignesHabit(auCran(e, c), S.ID_JOUEUR)[0]!.detail!;
    expect(fiche(4)).toMatch(/^Reçu partout, jusque chez les bourgeois\. Le froid/);
    expect(fiche(6)).toMatch(/^Reçu partout\. Le froid/);
  });
  it('six catégories, un habit chacune, et l’habit chaud reçu comme celui d’un paysan libre', () => {
    expect(HABIT_DU_CRAN.map((h) => HABITS[h].cran)).toEqual([1, 2, 3, 4, 5, 6]);
    expect([HABITS.habits_chauds.cran, HABIT_DU_CRAN.map((h) => HABITS[h].un)]).toEqual([2, ['des vêtements', 'un habit de paysan libre', 'un habit de gens de métier', 'un habit de bourgeois', 'un habit de petite noblesse', 'un habit de haute noblesse']]);
    expect(TENUE.prix).toEqual([0, 0.05, 0.1]);
  });
});
