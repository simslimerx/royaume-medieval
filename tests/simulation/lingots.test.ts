import { beforeAll, describe, expect, it } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import { METIERS } from '../../src/donnees/metiers';
import { type IdRessource, PIECES_DU_LINGOT, RESSOURCES } from '../../src/donnees/ressources';
import { coutRessource } from '../../src/economie';
import { avecSim, donner } from '../../src/jeu/banc/ferme';
import { devantLeMarchand, paysDuLingot } from '../../src/jeu/banc/lingots';
import type { EtatJeu } from '../../src/jeu/contrat';
import { direCommande, lireAtelier } from '../../src/jeu/interface/atelier';
import { detailDe } from '../../src/jeu/interface/royaume/avoir';
import { parRubrique } from '../../src/jeu/interface/royaume/donnees';
import { ressourcesADonner } from '../../src/jeu/interface/tiroirs/triche';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { avoirDe, detaillerAvoir } from '../../src/simulation/avoir';
import { RECETTES_FOUR } from '../../src/simulation/donnees/fours';
import { HEURES_JOURNEE } from '../../src/simulation/donnees/travaux';
import { piecesAuFour } from '../../src/simulation/lingots';
import { quantite } from '../../src/simulation/monde';
import { lireSimulation } from '../../src/simulation/sauvegarde';

/** Le lingot d'or : mille pièces entrent, mille pièces sortent ; rien ne se perd sans le dire, et rien ne se crée. */
beforeAll(() => M.brancherCarte(generateur, climatPour));
const ok = <T extends { ok: boolean }>(r: T): Extract<T, { ok: true }> => { if (!r.ok) throw new Error((r as unknown as { raison: string }).raison); return r as Extract<T, { ok: true }>; };
const sim = (e: EtatJeu) => e.simulation!;
const fours = (e: EtatJeu) => sim(e).fours!;
/** Partout : rangé, à terre, dans les bras, dans le four. */
const en = (e: EtatJeu, r: IdRessource): number => [...sim(e).stocks.map((s) => s.contenu), ...sim(e).personnes.map((p) => p.porte), ...fours(e).fournees.map((f) => f.apporte)].reduce((n, c) => n + quantite(c, r), 0);
/** Ce que le joueur a d'argent, en pièces, au four et en lingots ; les salaires payés à part. */
const argent = (e: EtatJeu): number => sim(e).pieces + piecesAuFour(sim(e)) + en(e, 'lingot_or') * PIECES_DU_LINGOT;
const commander = (e: EtatJeu, id: string, recette = 'lingot_pieces', combien = 1) => S.commanderOuvrage(e, { objetId: id, recette, combien });
/** Sans salaire : seul l'or compte. */
const sansSolde = (e: EtatJeu): EtatJeu => avecSim(e, { personnes: sim(e).personnes.map((p) => (p.contrat ? { ...p, contrat: { ...p.contrat, salaire: 0 } } : p)) });
const jusqua = (e0: EtatJeu, fini: (e: EtatJeu) => boolean, heures = 120): EtatJeu => { let e = e0; for (let h = 0; h < heures && !fini(e); h++) e = S.avancer(e, 1); expect(fini(e)).toBe(true); return e; };
const etape = (e: EtatJeu): string | undefined => fours(e).fournees[0]?.etape;

describe('fondre', { timeout: 60000 }, () => {
  it('mille pièces et deux paniers de charbon font un lingot, au compte exact, à chaque heure', () => {
    const p = paysDuLingot();
    let e = sansSolde(p.e);
    const [bourse, charbon] = [sim(e).pieces, en(e, 'charbon_bois')];
    e = ok(commander(e, p.id)).etat;
    // Le prix dit est le prix pris, tout de suite.
    expect(sim(e).pieces).toBe(bourse - 1000);
    expect(piecesAuFour(sim(e))).toBe(1000);
    for (let h = 0; h < 60; h++) { expect(argent(e)).toBeCloseTo(bourse, 6); e = S.avancer(e, 1); }
    expect(en(e, 'lingot_or')).toBe(1);
    expect(sim(e).pieces).toBeCloseTo(bourse - 1000, 6);
    expect(en(e, 'charbon_bois')).toBeCloseTo(charbon - 2, 6);
    expect(sim(e).bilan.fabrique.lingot_or).toBe(1);
    expect(fours(e).fournees).toEqual([]);
    // Ramassé, il est à sa place : sur la pile ou dans le coffre.
    e = jusqua(e, (x) => sim(x).stocks.some((s) => (s.objetId === p.pile.id || s.objetId === p.coffre.id) && quantite(s.contenu, 'lingot_or') === 1), 48);
  });
  it('huit pépites et deux paniers de charbon en font un aussi, sans toucher à la bourse', () => {
    const p = paysDuLingot();
    let e = sansSolde(p.e);
    const bourse = sim(e).pieces;
    e = ok(commander(e, p.id, 'lingot_pepites')).etat;
    e = jusqua(e, (x) => en(x, 'lingot_or') === 1);
    expect([en(e, 'or'), en(e, 'charbon_bois'), sim(e).pieces]).toEqual([0, 4, bourse]);
  });
  it('les durées décidées : une heure et demie d’ouvrage, douze heures au feu, un fondeur obligatoire', () => {
    for (const r of [RECETTES_FOUR.lingot_pieces, RECETTES_FOUR.lingot_pepites]) expect(r).toMatchObject({ ouvrage: 1.5, cuisson: 12, chaleur: 2, metiers: ['fondeur'], metierObligatoire: true, surOrdre: true, produit: { ressource: 'lingot_or', quantite: 1 } });
    const p = paysDuLingot({ fondeur: false });
    const e = ok(commander(p.e, p.id)).etat;
    expect(S.lireFours(e)!.fours.find((f) => f.objetId === p.id)!.file[0]).toMatchObject({ attend: 'metier', pieces: 1000 });
    expect(en(S.avancer(e, 48), 'lingot_or')).toBe(0);
  });
  it('sans assez de pièces, on le dit et rien ne part', () => {
    const p = paysDuLingot({ pieces: 1999 });
    const r = commander(p.e, p.id, 'lingot_pieces', 2);
    expect(r).toEqual({ ok: false, raison: 'Il te manque 1 pièce.' });
    expect(ok(commander(p.e, p.id)).etat.simulation!.pieces).toBe(999);
  });
  it('plusieurs à la suite se paient d’avance, et chacun emporte ses mille pièces', () => {
    const p = paysDuLingot({ pieces: 3000, charbon: 8 });
    let e = ok(commander(sansSolde(p.e), p.id, 'lingot_pieces', 2)).etat;
    e = ok(commander(e, p.id)).etat;
    expect(sim(e).pieces).toBe(0);
    expect([fours(e).fournees[0]!.pieces, fours(e).file!.reduce((n, o) => n + (o.pieces ?? 0), 0)]).toEqual([1000, 2000]);
    for (let h = 0; h < 150; h++) { expect(argent(e)).toBeCloseTo(3000, 6); e = S.avancer(e, 1); }
    expect(en(e, 'lingot_or')).toBe(3);
  });
  it('personne ne fond la bourse du joueur sans son ordre', () => {
    const p = paysDuLingot({ pieces: 9000, pepites: 40, charbon: 20 });
    const e = S.avancer(sansSolde(p.e), 72);
    expect([sim(e).pieces, en(e, 'or'), en(e, 'lingot_or')]).toEqual([9000, 40, 0]);
  });
});

describe('y renoncer', { timeout: 60000 }, () => {
  it('avant le feu, tout revient : les pièces de tous les tours, et le charbon', () => {
    const p = paysDuLingot();
    let e = ok(commander(sansSolde(p.e), p.id, 'lingot_pieces', 3)).etat;
    e = jusqua(e, (x) => fours(x).fournees.some((f) => quantite(f.apporte, 'charbon_bois') > 0), 24);
    e = ok(S.annulerFournee(e, fours(e).fournees[0]!.id)).etat;
    expect([sim(e).pieces, piecesAuFour(sim(e)), en(e, 'charbon_bois')]).toEqual([3200, 0, 6]);
    expect(fours(e).file ?? []).toEqual([]);
  });
  it('« Oublier » une ligne, et « La dernière », rendent ce qui n’est pas commencé', () => {
    const p = paysDuLingot();
    let e = ok(commander(sansSolde(p.e), p.id, 'lingot_pieces', 2)).etat;
    e = ok(S.finirAvecCelleCi(e, fours(e).fournees[0]!.id)).etat;
    expect([sim(e).pieces, piecesAuFour(sim(e))]).toEqual([2200, 1000]);
    const q = paysDuLingot({ fondeur: false });
    let f = ok(commander(q.e, q.id, 'lingot_pieces', 2)).etat;
    expect(sim(f).pieces).toBe(1200);
    f = ok(S.oublierOuvrage(f, fours(f).file![0]!.id)).etat;
    expect([sim(f).pieces, fours(f).file]).toEqual([3200, undefined]);
  });
  it('le four enlevé, même pendant la cuisson : l’or revient', () => {
    for (const recette of ['lingot_pieces', 'lingot_pepites']) {
      const p = paysDuLingot();
      let e = ok(commander(sansSolde(p.e), p.id, recette)).etat;
      e = jusqua(e, (x) => etape(x) === 'cuire');
      // Démoli pour de bon : plus d'objet, et plus rien à défaire.
      e = avecSim({ ...e, exterieurs: e.exterieurs.filter((x) => x.id !== p.id) }, { faits: sim(e).faits!.filter((x) => x.id !== p.id) });
      e = S.avancer(e, 2);
      expect(fours(e).fournees).toEqual([]);
      expect([sim(e).pieces, en(e, 'or'), en(e, 'lingot_or')]).toEqual([3200, 8, 0]);
      // Le bilan des pépites retombe juste.
      expect((sim(e).bilan.utilise.or ?? 0) - (sim(e).bilan.fabrique.or ?? 0)).toBe(0);
    }
  });
  it('un autre ouvrage prend sa place : ses pièces l’attendent dans la file', () => {
    const p = paysDuLingot({ charbon: 0 });
    let e = ok(commander(sansSolde(p.e), p.id, 'lingot_pieces', 2)).etat;
    e = donner(e, 'minerai_fer', 12, { x: p.four.x - 3, y: p.four.y });
    e = ok(commander(e, p.id, 'fer')).etat;
    for (let h = 0; h < 30; h++) { expect(sim(e).pieces + piecesAuFour(sim(e))).toBeCloseTo(3200, 6); e = S.avancer(e, 1); }
  });
});

describe('le revendre', { timeout: 120000 }, () => {
  it('mille pièces chacun, hors de sa bourse, quelle que soit la réputation', () => {
    const faveur = { achat: 0.9, vente: 1.1 };
    for (const n of [1, 2, 25]) for (const f of [undefined, faveur]) {
      expect(S.compter({ lingot_or: n }, {}, {}, f).recu).toBe(1000 * n);
      expect(S.peutPayer(120, { lingot_or: n }, {}, f)).toBe(120 + 1000 * n);
    }
    // Le reste du panier se paie comme avant.
    expect(S.compter({ lingot_or: 1, fer: 2 }, {}, {}, faveur).recu).toBe(1000 + S.compter({ fer: 2 }, {}, {}, faveur).recu);
  });
  it('fondre puis revendre rend les mille pièces, pas une de plus', () => {
    const p = paysDuLingot({ pieces: 2000, rangements: false });
    let e = ok(commander(sansSolde(p.e), p.id, 'lingot_pieces', 2)).etat;
    e = jusqua(e, (x) => en(x, 'lingot_or') === 2, 90);
    expect(sim(e).pieces).toBe(0);
    e = devantLeMarchand(e);
    const v = S.lireCommerce(e)!;
    expect(v.vendre.find((x) => x.ressource === 'lingot_or')).toMatchObject({ prix: 1000, quantite: 2, auPlus: 1, regle: 'Il en prend un à chaque passage' });
    // Un seul à chaque passage : décision du créateur.
    expect(S.echanger(e, { lingot_or: 2 }, {})).toEqual({ ok: false, raison: 'Il en prend un à chaque passage.' });
    const avant = sim(e).pieces;
    const jour = sim(e).pas;
    e = ok(S.echanger(e, { lingot_or: 1 }, {})).etat;
    expect([sim(e).pieces - avant, en(e, 'lingot_or'), S.lireCommerce(e)!.bourse]).toEqual([1000, 1, v.bourse]);
    // Enregistrée puis rouverte pendant qu'il est là : il n'en reprend pas un autre pour autant.
    const r = M.deserialiser(M.serialiser(e));
    if (!r.ok) throw new Error(r.raison);
    for (const x of [e, r.etat]) {
      expect(S.echanger(x, { lingot_or: 1 }, {})).toEqual({ ok: false, raison: 'Il en prend un à chaque passage.' });
      expect(S.lireCommerce(x)!.vendre.find((y) => y.ressource === 'lingot_or')).toMatchObject({ quantite: 1, auPlus: 0 });
    }
    // Le second, à la visite suivante.
    e = jusqua(r.etat, (x) => !sim(x).personnes.some((q) => q.etal), 48);
    const reste = sim(e).pieces;
    e = devantLeMarchand(e);
    expect(sim(e).pas).toBeGreaterThan(jour + 1440);
    e = ok(S.echanger(e, { lingot_or: 1 }, {})).etat;
    expect([sim(e).pieces - reste, en(e, 'lingot_or'), sim(e).bilan.vendu?.lingot_or]).toEqual([1000, 0, 2]);
  });
  it('ce n’est pas une machine à argent : les pépites, le charbon et l’ouvrage valent au moins autant', () => {
    const r = RECETTES_FOUR.lingot_pepites;
    const travail = ((r.ouvrage + r.visites * r.visite + r.sortir) * METIERS.fondeur.salaire) / HEURES_JOURNEE;
    expect(8 * coutRessource('or') + 2 * coutRessource('charbon_bois') + travail).toBeGreaterThanOrEqual(PIECES_DU_LINGOT * 0.97);
    expect(8 * coutRessource('or')).toBeLessThan(PIECES_DU_LINGOT);
    // Et les pépites ne s'achètent nulle part moins cher qu'elles ne rapportent : le marchand n'en vend pas.
    expect(S.prixVente('or') * 8).toBeGreaterThan(PIECES_DU_LINGOT);
  });
});

describe('l’avoir', { timeout: 60000 }, () => {
  it('ne bouge pas quand on fond ses pièces, de la commande au lingot rangé ; au charbon près', () => {
    const p = paysDuLingot();
    const or = (e: EtatJeu): number => { const a = detaillerAvoir(e)!; return a.pieces.bourse + (a.pieces.four ?? 0) + a.reserves.metaux; };
    let e = sansSolde(p.e);
    const depart = or(e);
    e = ok(commander(e, p.id)).etat;
    expect(avoirDe(e).total).toBeCloseTo(avoirDe(p.e).total, 6);
    for (let h = 0; h < 40; h++) { e = S.avancer(e, 1); expect(or(e)).toBeCloseTo(depart, 6); }
    expect(en(e, 'lingot_or')).toBe(1);
    // Les pépites au feu comptent aussi.
    let f = ok(commander(sansSolde(p.e), p.id, 'lingot_pepites')).etat;
    f = jusqua(f, (x) => etape(x) === 'cuire');
    expect(or(f)).toBeCloseTo(depart, 6);
  });
  it('le détail dit où sont les pièces, et ses parts font le total', () => {
    const p = paysDuLingot();
    const e = ok(commander(p.e, p.id)).etat;
    const d = detailDe(e, 'pieces');
    expect(d.lignes.map((l) => l.titre)).toEqual(['Ta bourse', 'À fondre en lingots']);
    expect(d.lignes.reduce((n, l) => n + l.valeur, 0)).toBe(Math.round(avoirDe(e).familles.pieces));
  });
});

describe('le prêteur', () => {
  it('ne se laisse pas cacher la bourse dans une file de lingots', () => {
    const p = paysDuLingot({ fondeur: false, pieces: 5000 });
    const s = sim(p.e);
    let e = avecSim(p.e, { prets: { liste: [{ id: 'pret-1', preteur: 'banquier', prete: 2000, capital: 2000, courus: 0, maj: s.pas, fin: s.pas + 60, delais: 0, gages: [] }], demandes: [], livre: { emprunte: 2000, rendu: 0, recu: 0 } } as unknown as NonNullable<S.Simulation['prets']> });
    e = ok(commander(e, p.id, 'lingot_pieces', 4)).etat;
    expect(sim(e).pieces).toBe(1000);
    for (let h = 0; h < 48 && sim(e).prets?.liste.length; h++) e = S.avancer(e, 1);
    expect(sim(e).prets!.liste).toEqual([]);
    expect(sim(e).prets!.dit!.quoi).toMatch(/sont parties de ta bourse\. Tu les avais promises à des lingots/);
    expect(piecesAuFour(sim(e))).toBe(0);
    expect(sim(e).pieces).toBeGreaterThan(5000 - 2000 - 20);
  });
});

describe('ce que l’on voit', () => {
  it('les deux recettes sous « Lingots d’or », et ce que l’on retrouvera', () => {
    const p = paysDuLingot();
    const v = lireAtelier(p.e, p.id)!;
    const [a, b] = v.sections.find((s) => s.titre === 'Lingots d’or')!.choses;
    expect(a).toMatchObject({ nom: 'Lingot de pièces', pieces: 1000, rend: 1000, matieres: [{ ressource: 'pieces', faut: 1000, a: 3200 }, { ressource: 'charbon_bois', faut: 2 }] });
    expect(a!.dit).toBe('Un lingot ne paie rien tant qu’il n’est pas vendu. Le marchand t’en rend 1\u202f000 pièces, et en prend un à chaque passage.'.replace('\u202f', a!.dit!.match(/1(.)000/)![1]!));
    expect(b).toMatchObject({ nom: 'Lingot de pépites', rend: 1000, matieres: [{ ressource: 'or', faut: 8, a: 8 }, { ressource: 'charbon_bois', faut: 2 }] });
    expect(b!.pieces).toBeUndefined();
    const r = ok(commander(p.e, p.id)).etat;
    expect(direCommande(v, lireAtelier(r, p.id)!, a!, 1)).toMatch(/s’y met\./);
    expect(lireAtelier(r, p.id)!.ouvrage).toMatchObject({ nom: 'Lingot de pièces', pieces: 1000, annulable: true });
    expect(lireAtelier(paysDuLingot({ pieces: 400 }).e, p.id)!.sections.find((s) => s.titre === 'Lingots d’or')!.choses[0]!.empeche).toBe('Il te manque 600 pièces');
  });
  it('dans Réserves quand on en a ; dans la triche quand les maisons sont allumées', () => {
    expect(parRubrique([{ id: 'lingot_or', nom: 'Lingots d’or', quantite: 2 }], false).flatMap((g) => g.lignes.map((l) => l.id))).toEqual(['lingot_or']);
    const ids = (maisons: boolean): unknown[] => ressourcesADonner('lingot', false, maisons).flatMap((f) => f.choix);
    expect([ids(false), ids(true)]).toEqual([[], ['lingot_or']]);
  });
});

describe('éteint, et les anciennes parties', () => {
  it('maisons éteintes : ni recette, ni ressource, ni commande', () => {
    const p = paysDuLingot({ rangements: false });
    const { demeures: _d, ...nue } = sim(p.e);
    const e = { ...p.e, simulation: nue } as EtatJeu;
    expect(Object.keys(RESSOURCES)).not.toContain('lingot_or');
    expect(S.lireFours(e)!.fours.find((f) => f.objetId === p.id)!.offres.some((o) => o.recette.startsWith('lingot'))).toBe(false);
    for (const r of ['lingot_pieces', 'lingot_pepites']) {
      expect(commander(e, p.id, r).ok).toBe(false);
      expect(S.lancerFournee(e, { objetId: p.id, recette: r }).ok).toBe(false);
    }
    expect(S.lireCommerce(e)?.vendre.some((x) => x.ressource === 'lingot_or') ?? false).toBe(false);
  });
  it('enregistrée au milieu de la fonte, la partie se rouvre avec toutes ses pièces', () => {
    const p = paysDuLingot();
    const e = S.avancer(ok(commander(sansSolde(p.e), p.id, 'lingot_pieces', 3)).etat, 6);
    expect(lireSimulation(JSON.parse(JSON.stringify(sim(e))))!.fours).toEqual(fours(e));
    // Abîmée : des pièces illisibles ne donnent ni argent, ni lingot.
    const brut = JSON.parse(JSON.stringify(sim(e)));
    for (const x of [...brut.fours.fournees, ...brut.fours.file]) x.pieces = 'beaucoup';
    const f = avecSim(e, { fours: lireSimulation(brut)!.fours! });
    expect(piecesAuFour(sim(f))).toBe(0);
    if (etape(f) === 'charger') expect(en(S.avancer(f, 72), 'lingot_or')).toBe(0);
  });
});
