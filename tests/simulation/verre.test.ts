import { describe, expect, it, vi } from 'vitest';
import type { IdMetier } from '../../src/donnees/metiers';
import { RECETTES_EXTERIEUR, RECETTES_OUVERTURES, TRANSFORMATIONS } from '../../src/donnees/recettes';
import type { IdRessource } from '../../src/donnees/ressources';
import { domaine, engagerA, epandre, quiProduisent, sansSouci, vider } from '../../src/jeu/banc/entrepots';
import { type P, avecSim, batiTout, donner } from '../../src/jeu/banc/ferme';
import { coutRessource } from '../../src/economie';
import type { EtatJeu } from '../../src/jeu/contrat';
import { ficheDe } from '../../src/jeu/interface/fiches';
import { type ChoseVue, assezPour, lireAtelier } from '../../src/jeu/interface/atelier';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { RECETTES_FOUR, type RecetteFour } from '../../src/simulation/donnees/fours';
import { VITRES } from '../../src/simulation/donnees/roles';
import { estimeParJour } from '../../src/simulation/estime';
import { ouvrir } from '../../src/simulation/monde';
import { clarteDuMatin, estVitree, estimeDesVitres, vitresDe } from '../../src/simulation/roles';
import { tracerPiece } from '../modele/outils';
import { avec, brancher, ok, pret, refus } from './joueur';
import { comparer, ecarts } from './comptes';
import { verifierComptes } from './verifier';

/** Le verre (chapitre 6) : le four de verrier, avec et sans son métier ; et ce que changent les vitres d'une maison. */
brancher();
S.lecturesSeveres(true);
vi.setConfig({ testTimeout: 120_000 });
type Contenu = Partial<Record<IdRessource, number>>;
const D = domaine();
const p = (x: number, y: number): P => ({ x: D.o.x + x, y: D.o.y + y });
function lieu(gens: readonly IdMetier[], terre: Contenu, plus: readonly string[] = []): EtatJeu {
  let e = sansSouci(vider({ ...D.e, horloge: { ...D.e.horloge, jour: 60, heure: 7, vitesse: 1 } }));
  ['four_verrier', ...plus].forEach((type, i) => { e = ok(M.poserExterieur(e, { type, point: p(30 + i * 8, 20) })).etat; });
  e = donner(batiTout(e), 'outils', 6, p(10, 13));
  gens.forEach((v, i) => { e = engagerA(e, v, p(16 + i, 13), i); });
  e = avecSim(e, { personnes: e.simulation!.personnes.map((q) => (q.contrat ? { ...q, contrat: { ...q.contrat, abrite: 1e9 } } : q)) });
  (Object.entries(terre) as [IdRessource, number][]).forEach(([r, q], i) => { e = epandre(e, r, q, p(17, 15 + i * 3), 24); });
  return e;
}
const four = (e: EtatJeu): S.VueFour => S.lireFours(e)!.fours.find((f) => f.type === 'four_verrier')!;
const chose = (e: EtatJeu, id: string, recette: string): ChoseVue => lireAtelier(e, id)!.sections.flatMap((s) => s.choses).find((c) => c.recette === recette)!;
const fait = (e: EtatJeu, r: IdRessource): number => e.simulation!.bilan.fabrique[r] ?? 0;
function jusqua(e: EtatJeu, fin: (e: EtatJeu) => boolean, jours = 8): EtatJeu {
  for (let i = 0; i < jours * 24; i++) { if (fin(e)) return e; e = S.avancer(e, 1); verifierComptes(e); }
  throw new Error(`jamais fini : ${JSON.stringify(four(e).fournee)}`);
}
const jours = (e: EtatJeu, n: number): EtatJeu => { for (let i = 0; i < n * 4; i++) { e = S.avancer(e, 6); verifierComptes(e); } return e; };

describe('le four de verrier', () => {
  it('les quantités sont celles des recettes qui fixent les prix, un charbon de la mine comptant pour deux', () => {
    for (const id of ['verre', 'bouteilles'] as const) {
      const r: RecetteFour = RECETTES_FOUR[id];
      const prix = TRANSFORMATIONS[id];
      const k = r.produit.quantite / prix.produit;
      expect([r.materiaux.sable, r.chaleur, r.ouvrage + r.visites * r.visite + r.sortir], id).toEqual([prix.materiaux.sable! * k, prix.materiaux.charbon! * k * 2, prix.jours * k * 10]);
    }
  });
  it.each([['verre', 'verre', 6, 4], ['bouteilles', 'bouteilles', 16, 12]] as const)('« %s » : tout avec un verrier, un quart de casse sans lui', (recette, produit, avecLui, sansLui) => {
    for (const [gens, attendu] of [[['verrier'], avecLui], [['paysan'], sansLui]] as const) {
      const { sable } = RECETTES_FOUR[recette].materiaux;
      let e = lieu(gens, { sable, charbon: RECETTES_FOUR[recette].chaleur / 2 });
      e = ok(S.lancerFournee(e, { objetId: four(e).objetId, recette })).etat;
      e = jusqua(e, (x) => !four(x).fournee);
      expect([fait(e, produit), e.simulation!.bilan.utilise.sable, e.simulation!.bilan.brule.charbon]).toEqual([attendu, sable, RECETTES_FOUR[recette].chaleur / 2]);
    }
  });
  it('un verrier s’y met sans un ordre, s’il a le sable ET le charbon ; il ne prend pas celui que tu gardes', () => {
    const matiere = { sable: 9, charbon: 6 };
    expect(fait(jusqua(quiProduisent(lieu(['verrier'], matiere)), (x) => fait(x, 'verre') > 0), 'verre')).toBe(6);
    // Pas assez de charbon : rien ne commence, et rien ne reste bloqué à demi chargé.
    const court = jours(quiProduisent(lieu(['verrier'], { sable: 9, charbon: 5 })), 2);
    expect([four(court).fournee, S.quantiteDe(court, 'sable')]).toEqual([undefined, 9]);
    const e = quiProduisent(lieu(['verrier'], matiere, ['aire_depot']));
    const garde = jours(ok(S.reglerEntrepot(e, `objet/${e.exterieurs.at(-1)!.id}`, 'charbon', 6)).etat, 2);
    expect([four(garde).fournee, S.quantiteDe(garde, 'charbon')]).toEqual([undefined, 6]);
  });
  it('« garder 16 bouteilles ici » : il les souffle pour cela', () => {
    const e = quiProduisent(lieu(['verrier', 'transporteur'], { sable: 6, charbon: 4 }, ['aire_depot']));
    const fini = jusqua(ok(S.reglerEntrepot(e, `objet/${e.exterieurs.at(-1)!.id}`, 'bouteilles', 16)).etat, (x) => fait(x, 'bouteilles') > 0);
    expect(fait(fini, 'bouteilles')).toBe(16);
  });
  it.each([['four_verrier', { pierre: 10, briques: 20, chaux: 4, fer: 1 }], ['four_banal', { pierre: 18, briques: 14, chaux: 4 }]] as [string, Contenu][])('%s : il se bâtit sans chaux, au même prix ; celui d’avant, commencé ou bâti, garde sa recette : rien n’est redemandé ni perdu', (type, avant) => {
    const neuve = RECETTES_EXTERIEUR[type]!.materiaux;
    const prix = (c: Contenu): number => (Object.entries(c) as [IdRessource, number][]).reduce((n, [r, q]) => n + q * coutRessource(r), 0);
    expect([neuve.chaux, prix(neuve)]).toEqual([undefined, prix(avant)]);
    for (const [ancien, voulu] of [['neuf', neuve], ['en chantier', avant], ['bâti', avant]] as const) {
      let e = lieu(['macon', 'charpentier'], { pierre: 30, briques: 40, chaux: 6, fer: 3 });
      e = S.avancer(ok(M.poserExterieur(e, { type, point: p(30, 30) })).etat, 1);
      const { id } = e.exterieurs.at(-1)!;
      // Une partie d'essai de l'ancienne recette ne dit pas à quel tarif il est posé.
      if (ancien === 'en chantier') e = avecSim(e, { chantiers: e.simulation!.chantiers.map(({ tarif: _t, ...c }) => c) });
      const avantBatir = e.simulation!.bilan.utilise;
      for (let h = 0; h < 24 * 14 && !S.estFait(e, id); h += 6) {
        e = S.avancer(e, 6);
        verifierComptes(e);
        const r = M.deserialiser(M.serialiser(e));
        if (!r.ok) throw new Error(r.raison);
        e = r.etat;
      }
      expect(S.estFait(e, id)).toBe(true);
      for (const r of ['pierre', 'briques', 'chaux', 'fer'] as const) if (ancien !== 'bâti') expect((e.simulation!.bilan.utilise[r] ?? 0) - (avantBatir[r] ?? 0), `${ancien} ${r}`).toBeCloseTo(voulu[r] ?? 0, 4);
      if (ancien === 'bâti') e = avecSim(e, { faits: e.simulation!.faits!.map(({ tarif: _t, ...f }) => f) });
      // Démoli : la moitié de ce qui fut payé, et de rien d'autre.
      const rendu = e.simulation!.bilan.rendu;
      e = jours(ok(M.supprimerExterieur(e, id)).etat, 2);
      for (const r of ['pierre', 'briques', 'chaux'] as const) expect((e.simulation!.bilan.rendu[r] ?? 0) - (rendu[r] ?? 0), `${ancien} ${r}`).toBeCloseTo((voulu[r] ?? 0) / 2, 4);
    }
  });
  it('à quatre mètres d’un toit ; renoncer rend tout ; la fiche se lit', () => {
    const f = avec();
    const o = { x: f.d.x + 16, y: f.d.y + 14 };
    let e = ok(tracerPiece(f.e, o, { x: o.x + 4, y: o.y + 4 })).etat;
    e = pret(ok(M.poserExterieur(e, { type: 'four_verrier', point: { x: o.x + 8.5, y: o.y + 2 } })).etat);
    e = ok(S.activerFours(e)).etat;
    expect(refus(S.lancerFournee(e, { objetId: e.exterieurs.at(-1)!.id, recette: 'verre' }))).toMatch(/trop près d’un toit/);
    let g = lieu(['paysan'], { sable: 9, charbon: 6 });
    expect(lireAtelier(g, four(g).objetId)).toMatchObject({ sans: { titre: 'Un verrier ferait mieux', sous: '6 plaques de verre au lieu de 4, et plus vite' }, sections: [{ titre: 'À souffler', choses: [{ nom: 'Verre à vitres' }, { nom: 'Bouteilles et flacons' }] }] });
    g = ok(S.lancerFournee(g, { objetId: four(g).objetId, recette: 'verre' })).etat;
    g = jusqua(g, (x) => (x.simulation!.fours!.fournees[0]!.apporte.sable ?? 0) > 0);
    g = ok(S.annulerFournee(g, four(g).fournee!.id)).etat;
    verifierComptes(g);
    expect(S.quantiteDe(g, 'sable')).toBeCloseTo(9, 6);
  });
});

describe('sans charbon', () => {
  it('on le lit avant de lancer, puis une alerte dit combien il en faut et d’où il vient', () => {
    const e = lieu(['verrier'], { sable: 9 });
    const verre = chose(e, four(e).objetId, 'verre');
    expect(verre.matieres).toMatchObject([{ ressource: 'sable', faut: 9, a: 9 }, { ressource: 'charbon_bois', faut: 12, a: 0 }]);
    expect(assezPour(verre, 1)).toBe(false);
    let g = ok(S.lancerFournee(e, { objetId: four(e).objetId, recette: 'verre' })).etat;
    const phrase = 'Plus de charbon pour ton four de verrier : il faut encore 12 paniers de charbon de bois, ou 6 paniers de charbon de la mine. Une meule à charbon en fait avec du bois.';
    g = jusqua(g, (x) => four(x).fournee?.raison === phrase, 2);
    expect(S.alertes(g).map((a) => a.phrase).join(' ')).toContain('Plus de charbon pour ton four de verrier');
  });
  it('une serre sans charbon se cultive quand même, sans feu', () => {
    let e = lieu(['jardinier'], { graines_plants: 4 }, ['petite_serre']);
    const f = S.lireFours(e)!.fours.find((x) => x.type === 'petite_serre')!;
    expect(['serre_legumes_feu', 'serre_legumes'].map((x) => assezPour(chose(e, f.objetId, x), 1))).toEqual([false, true]);
    expect(chose(e, f.objetId, 'serre_legumes').sort).toMatchObject({ ressource: 'legumes_serre', quantite: 8 });
    e = ok(S.lancerFournee(e, { objetId: f.objetId, recette: 'serre_legumes' })).etat;
    jusqua(e, (x) => S.lireFours(x)!.fours.find((y) => y.objetId === f.objetId)!.etat === 'cuire', 2);
  });
});

describe('les vitres', () => {
  /** Une chambre et ses deux fenêtres ; pas de feu, sauf demande. */
  function maison(styles: readonly string[], { feu = false, roles = true } = {}): EtatJeu {
    const { e: e0, d } = avec();
    const o = { x: d.x + 16, y: d.y + 14 };
    let e = ok(tracerPiece(e0, o, { x: o.x + 6, y: o.y + 5 })).etat;
    e = ok(M.poserOuvertureAuPoint(e, 'porte', { x: o.x + 3, y: o.y + 5 }, 1, undefined, 'porte_planches')).etat;
    styles.forEach((s, i) => { e = ok(M.poserOuvertureAuPoint(e, 'fenetre', { x: o.x + 1.5 + i * 3, y: o.y }, 1, undefined, s)).etat; });
    if (feu) e = ok(M.poserMeuble(e, { type: 'foyer', point: { x: o.x + 1, y: o.y + 2.5 }, angle: 0 })).etat;
    e = pret(e);
    if (roles) e = ok(S.activerRoles(e)).etat;
    const s = e.simulation!;
    return { ...e, horloge: { ...e.horloge, jour: 43, heure: 10 }, simulation: { ...s, pas: s.pas + 43 * 1440, stocks: s.stocks.map((x) => ({ ...x, contenu: x.genre === 'foyer' ? { bois: 8 } : { pain: 20 } })), personnes: s.personnes.map((q) => ({ ...q, x: o.x + 4, y: o.y + 3, ordres: [], autonome: false, besoins: { ...q.besoins, froid: 0.3 } })) } };
  }
  const froid = (e: EtatJeu): number => S.avancer(e, 1).simulation!.personnes[0]!.besoins.froid - 0.3;
  const part = (e: EtatJeu): number | undefined => vitresDe(e).get(e.maisons[0]!.id);
  it('a du verre toute fenêtre dont la recette en demande, et nulle autre', () => {
    expect(Object.keys(RECETTES_OUVERTURES).filter(estVitree)).toEqual(['fenetre_croisillons', 'fenetre_losanges', 'fenetre_saillie', 'vitrail']);
    expect(Object.keys(RECETTES_OUVERTURES).filter((x) => !estVitree(x)).filter((x) => /volet|toile/.test(x))).toEqual(['volet_bois', 'toile_ciree']);
    expect([part(maison([])), part(maison(['volet_bois', 'toile_ciree'])), part(maison(['fenetre_croisillons', 'toile_ciree'])), part(maison(['fenetre_croisillons', 'vitrail']))]).toEqual([undefined, undefined, 0.5, 1]);
  });
  it('une fenêtre donnée au début d’une partie, ou d’avant les modèles, reste ordinaire : son devis n’a pris aucun verre', () => {
    const e = maison(['fenetre_croisillons', 'fenetre_croisillons']);
    const id = e.maisons[0]!.id;
    const batis = e.simulation!.batis!;
    const donnees = avecSim(e, { batis: batis.map((b) => ({ ...b, offerts: b.postes })) });
    expect([part(e), part(donnees)]).toEqual([1, undefined]);
    expect(froid(donnees)).toBeCloseTo(froid(maison([])), 9);
    expect([S.lireVitres(e, id), S.lireVitres(donnees, id)]).toEqual([{ fenetres: 2, vitrees: 2 }, { fenetres: 2, vitrees: 0 }]);
    const fiche = (x: EtatJeu): string => ficheDe(x, { maisonId: id })!.infos!.map((i) => i.texte).join(' ');
    expect(fiche(e)).toBe('Toutes les fenêtres sont vitrées : moins de froid, un meilleur réveil, un peu d’estime.');
    expect(fiche(donnees)).toBe('Aucune fenêtre vitrée. Le verre garde la chaleur.');
    const volet = maison(['volet_bois']);
    expect(ficheDe(volet, { battantId: volet.maisons[0]!.ouvertures.find((o) => o.type === 'fenetre')!.id })!.infos![0]!.texte).toMatch(/^Sans vitre\. Pour la vitrer/);
    expect(fiche(maison(['fenetre_croisillons', 'toile_ciree']))).toBe('1 fenêtre vitrée sur 2 : un peu moins de froid.');
    // Une donnée, une payée : une sur deux.
    expect(part(avecSim(e, { batis: batis.map((b) => ({ ...b, offerts: { 'fenetres/fenetre/fenetre_croisillons': 1 } })) }))).toBe(0.5);
    // Sans modèle : la fenêtre d'origine, même quand une autre, à croisillons, est vraiment vitrée.
    const sans = (n: number): EtatJeu => ({ ...e, maisons: e.maisons.map((h) => ({ ...h, ouvertures: h.ouvertures.map((o) => { if (o.type !== 'fenetre' || n-- <= 0) return o; const { style: _s, ...q } = o; return q; }) })) });
    expect([part(sans(2)), part(sans(1))]).toEqual([undefined, 0.5]);
  });
  it('vitrer une fenêtre à volet, de bout en bout : le chantier prend le verre, l’effet ne vient qu’une fois posée, et tout est compté', () => {
    let e = maison(['volet_bois']);
    const h = e.maisons[0]!;
    const o = h.ouvertures.find((x) => x.type === 'fenetre')!;
    const moi = e.simulation!.personnes[0]!;
    e = sansSouci({ ...e, horloge: { ...e.horloge, jour: 60, heure: 7 } });
    e = avecSim(e, { personnes: [{ ...e.simulation!.personnes[0]!, metiers: { menuisier: 1 }, autonome: true }] });
    e = donner(donner(donner(e, 'planches', 6, { x: moi.x + 1, y: moi.y }), 'verre', 2, { x: moi.x, y: moi.y + 1 }), 'outils', 2, { x: moi.x + 1, y: moi.y + 1 });
    e = ok(M.changerStyleOuverture(e, { genre: 'ouverture', maisonId: h.id, ouvertureId: o.id }, 'fenetre_croisillons')).etat;
    const depart = ecarts(e);
    e = S.avancer(e, 1 / 60);
    comparer(depart, e, 'choisie');
    expect(part(e), 'choisie, pas encore bâtie').toBeUndefined();
    const avant = e.simulation!.bilan.utilise.verre ?? 0;
    for (let i = 0; i < 24 * 6 && part(e) === undefined; i++) { expect(e.simulation!.bilan.utilise.verre ?? 0).toBe(avant); e = S.avancer(e, 1); comparer(depart, e, `heure ${i}`); }
    expect(part(e)).toBe(1);
    expect((e.simulation!.bilan.utilise.verre ?? 0) - avant).toBe(RECETTES_OUVERTURES.fenetre_croisillons!.materiaux.verre);
    const relu = M.deserialiser(M.serialiser(e));
    expect(relu.ok && part(relu.etat)).toBe(1);
    e = S.avancer(e, 48);
    comparer(depart, e, 'plus tard');
    expect(part(e)).toBe(1);
  });
  it('sans feu, le froid entre un quart moins vite ; avec un feu, on se réchauffe un dixième plus vite ; la toile cirée ne change rien', () => {
    const [nue, toile, moitie, vitres] = [[], ['toile_ciree', 'toile_ciree'], ['fenetre_croisillons', 'toile_ciree'], ['fenetre_croisillons', 'fenetre_croisillons']].map((s) => froid(maison(s))) as [number, number, number, number];
    expect(nue).toBeGreaterThan(0);
    expect(toile).toBeCloseTo(nue, 9);
    expect(moitie / nue).toBeCloseTo(1 - VITRES.sansFeu / 2, 3);
    expect(vitres / nue).toBeCloseTo(1 - VITRES.sansFeu, 3);
    const minute = (e: EtatJeu): number => S.avancer(e, 1 / 60).simulation!.personnes[0]!.besoins.froid - 0.3;
    expect(minute(maison(['fenetre_croisillons'], { feu: true })) / minute(maison(['toile_ciree'], { feu: true }))).toBeCloseTo(1 + VITRES.feu, 6);
  });
  it('la clarté du matin et l’estime : pour une maison toute vitrée, jamais plus que le plafond ; rien sans les rôles', () => {
    const e = maison(['fenetre_croisillons', 'vitrail']);
    const m = ouvrir(e);
    expect(clarteDuMatin(m, e.maisons[0]!.id)).toBe(VITRES.clarte);
    expect(estimeDesVitres(m)).toBe(VITRES.parMaison);
    expect(estimeDesVitres(ouvrir(maison(['fenetre_croisillons', 'toile_ciree'])))).toBe(0);
    const dix = { ...m, etat: { ...m.etat, maisons: Array.from({ length: 10 }, (_, i) => ({ ...e.maisons[0]!, id: `m${i}` })), simulation: { ...m.etat.simulation!, batis: undefined } } } as unknown as typeof m;
    expect(estimeDesVitres(dix)).toBe(VITRES.max);
    expect(estimeParJour({ poids: 25, vitres: VITRES.max })).toBeCloseTo(VITRES.max, 9);
    const sans = maison(['fenetre_croisillons', 'vitrail'], { roles: false });
    expect([clarteDuMatin(ouvrir(sans), sans.maisons[0]!.id), estimeDesVitres(ouvrir(sans))]).toEqual([0, 0]);
    expect(froid(sans)).toBeCloseTo(froid(maison([], { roles: false })), 9);
  });
});
