import { describe, expect, it } from 'vitest';
import { IDS_BIJOUX } from '../../src/donnees/recettes';
import { estBijou } from '../../src/donnees/recettes';
import type { IdRessource } from '../../src/donnees/ressources';
import { RESSOURCES_DE_CASE } from '../../src/donnees/cases';
import type { EtatJeu } from '../../src/jeu/contrat';
import { equiper, legroupe, paysDeChasse, poserLeJoueur } from '../../src/jeu/banc/chasse';
import { domaine, engagerA, quiProduisent, epandre, garnir, sansSouci, vider } from '../../src/jeu/banc/entrepots';
import { type P, auJour, avecSim, batiTout, donner } from '../../src/jeu/banc/ferme';
import { unVillage } from '../../src/jeu/banc/village';
import * as M from '../../src/modele';
import { type Alea, creerAlea } from '../../src/rendu/alea';
import * as S from '../../src/simulation';
import { IDS_HABITS, IDS_PORTABLES } from '../../src/simulation/donnees/habits';
import { FICHES_GIBIER } from '../../src/simulation/donnees/chasse';
import { IDS_OUTILS, QUALITES } from '../../src/simulation/donnees/outils';
import { fermer, ouvrir } from '../../src/simulation/monde';
import { CARAVANE } from '../../src/simulation/donnees/caravane';
import { poserASol } from '../../src/simulation/stocks';
import { tirerCote, tracerPiece } from '../modele/outils';
import { comparer, ecarts, tenter } from './comptes';
import { brancher, ok } from './joueur';
import { mine, miner, profonde } from './mine-outils';

/**
 * ESSAI PERMANENT (décision du créateur) : dans des parties au hasard, à graine fixe, le compte de CHAQUE ressource du monde est chaque jour celui de la veille,
 * à ce que les règles produisent, consomment, vendent, achètent ou laissent s'abîmer près. Un nouveau morceau du jeu qui porte, range ou transforme quelque
 * chose a sa place dans un de ces scénarios. Les troupeaux sont dans `conservation-troupeaux.test.ts`, l'argent et les greniers des familles dans
 * `conservation-familles.test.ts` : chaque fichier a sa machine, l'attente est plus courte. GitHub laisse trente secondes à chaque essai : ajouter une graine plutôt que des jours.
 */
brancher();
/** Quatre gestes du joueur par jour, et les comptes chaque soir. */
function jouer(e: EtatJeu, a: Alea, nom: string, graine: number, jours: number, geste: (e: EtatJeu, a: Alea, jour: number) => EtatJeu): EtatJeu {
  let compte = ecarts(e);
  for (let jour = 1; jour <= jours; jour++) {
    for (let k = 0; k < 4; k++) e = S.avancer(geste(e, a, jour), a.entre(2, 9));
    compte = comparer(compte, e, `${nom}, graine ${graine}, jour ${jour}`);
  }
  return e;
}
const bilan = (e: EtatJeu, quoi: 'recolte' | 'fabrique' | 'utilise' | 'mange' | 'rendu', r: IdRessource): number => e.simulation!.bilan[quoi][r] ?? 0;

const D = domaine();
const HALLE = `maison/${D.halle}`;
const p = (x: number, y: number): P => ({ x: D.o.x + x, y: D.o.y + y });
const rect = (x: number, y: number, l: number, h: number): P[] => Array.from({ length: l * h }, (_, i) => p(x + (i % l), y + Math.floor(i / l)));
/** Le domaine vidé, un jour au hasard, avec ces gens logés pour de bon. */
const base = (jour: number): EtatJeu => sansSouci(vider(auJour(D.e, jour, 7)));
const loger = (e: EtatJeu): EtatJeu => avecSim(e, { personnes: e.simulation!.personnes.map((q) => (q.contrat ? { ...q, contrat: { ...q.contrat, abrite: 1e9 } } : q)) });
/** Un joueur qui change d'avis : porter ceci, scier, tout oublier. */
function ordre(e: EtatJeu, a: Alea): EtatJeu {
  const qui = a.choix(e.simulation!.personnes.filter((q) => q.statut === 'joueur' || q.statut === 'solde')).id;
  const tas = e.simulation!.stocks.filter((s) => s.genre !== 'foyer' && Object.keys(s.contenu).length);
  const quoi = a.entier(0, 5);
  if (quoi === 0) return tenter(e, S.annulerOrdres(e, qui));
  if (quoi <= 2 && tas.length) { const s = a.choix(tas); return tenter(e, S.ordonner(e, qui, { genre: 'porter', ressource: a.choix(Object.keys(s.contenu)) as IdRessource, de: s.id }, { file: a.chance(0.5) })); }
  return tenter(e, S.ordonner(e, qui, { genre: 'scier', quantite: a.choix([3, 6, 12]) }, { file: a.chance(0.5) }));
}
/** Il se charge de quelque chose, et on l'envoie scier avant qu'il l'ait rangé : c'est ainsi que le chevalet effaçait des charges. */
function changerDAvis(e: EtatJeu, a: Alea): EtatJeu {
  const qui = a.choix(e.simulation!.personnes.filter((q) => q.statut === 'joueur' || q.statut === 'solde')).id;
  const tas = e.simulation!.stocks.filter((s) => s.genre !== 'foyer' && Object.keys(s.contenu).some((r) => r !== 'bois'));
  if (!tas.length) return e;
  const s = a.choix(tas);
  e = tenter(e, S.ordonner(e, qui, { genre: 'porter', ressource: a.choix(Object.keys(s.contenu).filter((r) => r !== 'bois')) as IdRessource, de: s.id }, { file: false }));
  const charge = (): boolean => Object.keys(e.simulation!.personnes.find((q) => q.id === qui)?.porte ?? {}).some((r) => r !== 'bois');
  for (let i = 0; i < 40 && !charge(); i++) e = S.avancer(e, 1 / 30);
  return tenter(e, S.ordonner(e, qui, { genre: 'scier', quantite: 3 }, { file: false }));
}

describe('rien ne se crée ni ne disparaît, jour après jour', () => {
  const VRAC: readonly IdRessource[] = ['pain', 'planches', 'ble', 'laine', 'paille', 'pierre', 'legumes', 'farine'];
  it.each([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])('chevalets, entrepôts, aire à cases, ateliers : tout se range et se fabrique seul (graine %i)', (graine) => {
    const a = creerAlea(graine);
    let e = base(a.entier(20, 200));
    for (let i = 0, n = a.entier(1, 2); i < n; i++) e = ok(M.poserExterieur(e, { type: 'chevalet_sciage', point: p(22 + i * 8, 20 + a.entier(0, 3)), angle: 0 })).etat;
    e = ok(M.poserExterieur(e, { type: 'aire_depot', point: p(36, 12) })).etat;
    const aire = e.exterieurs.at(-1)!.id;
    e = ok(M.poserExterieur(e, { type: 'four_banal', point: p(44, 22) })).etat;
    for (const [i, type] of (['meule_bras', 'huche_pain'] as const).entries()) e = ok(M.poserMeuble(e, { type, point: p(5.2 + i * 1.95, 7.7), angle: 0 })).etat;
    e = donner(batiTout(e), 'outils', 6, p(10, 13));
    // Une caravane où il reste la place d'un outil et demi : c'est là que l'on en coupait un.
    const chariot = e.simulation!.caravane?.objetId;
    if (chariot && a.chance(0.5)) e = garnir(e, chariot, 'pain', CARAVANE.capacite - 1.5);
    (['menuisier', 'transporteur', 'boulanger', 'meunier'] as const).slice(0, a.entier(1, 4)).forEach((v, i) => { e = engagerA(e, v, p(16 + i, 13), i); });
    e = epandre(loger(e), 'bois', a.entier(30, 70), p(16 + a.entier(0, 6), 16), 24);
    for (const r of VRAC) if (a.chance(0.7)) e = epandre(e, r, a.entier(3, 25), p(14 + a.entier(0, 14), 15 + a.entier(0, 8)), 24);
    for (const [r, max] of [['planches', 30], ['bois', 20], ['pain', 20], ['farine', 6], ['paille', 15]] as const) if (r === 'planches' || a.chance(0.5)) e = tenter(e, S.reglerEntrepot(e, HALLE, r, a.entier(4, max)));
    e = jouer(e, a, 'entrepôts', graine, 14, (x, h) => (h.chance(0.25) ? tenter(x, S.reglerCase(x, aire, h.entier(0, 9), h.chance(0.3) ? null : h.choix(RESSOURCES_DE_CASE))) : h.chance(0.4) ? changerDAvis(x, h) : ordre(x, h)));
    expect(bilan(e, 'fabrique', 'planches')).toBeGreaterThan(0);
  });

  it.each([1, 2, 3, 4])('champs coupés et réunis, maison bâtie puis agrandie, chantier annulé (graine %i)', (graine) => {
    const a = creerAlea(100 + graine);
    let e = donner(base(a.entier(1, 5)), 'outils', 6, p(30, 40));
    (['paysan', 'charpentier', 'transporteur'] as const).forEach((v, i) => { e = engagerA(e, v, p(16 + i, 13), i); });
    e = loger(e);
    for (const [i, [r, q]] of ([['bois', 200], ['planches', 60], ['pierre', 60], ['paille', 120], ['graines_plants', 60]] as const).entries()) e = epandre(e, r, q, p(40, 2 + i * 3), 40);
    e = ok(S.creerChamp(e, [...rect(18, 24, 6, 5), ...rect(26, 24, 6, 5)], a.choix(['pois', 'ble', 'legumes'] as const))).etat;
    // Là où il y a la place de l'agrandir de deux mètres de chaque côté.
    const place = [18, 22, 26, 30, 34, 38].flatMap((x) => [32, 14, 36].map((y) => p(x, y))).find((o) => tracerPiece(e, { x: o.x - 2, y: o.y - 2 }, { x: o.x + 6, y: o.y + 6 }).ok)!;
    e = ok(tracerPiece(e, place, { x: place.x + 4, y: place.y + 4 })).etat;
    const maison = e.maisons.at(-1)!.id;
    let agrandie = false;
    const sol = (cases: P[]): P[] => cases.flatMap((c) => [0, 1, 2, 3].map((i) => ({ x: 2 * c.x + (i % 2), y: 2 * c.y + (i >> 1) })));
    e = jouer(e, a, 'champs et maison', graine, 16, (x, h, jour) => {
      const champs = x.simulation!.parcelles;
      const debout = !x.simulation!.chantiers.some((c) => c.id === maison);
      if (!agrandie && (debout || jour > 9)) { const h0 = x.maisons.find((m) => m.id === maison)!; const r = tirerCote(x, maison, h0.pieces[0]!.id, h.entier(0, 3), 2); agrandie = r.ok; return tenter(x, r); }
      switch (h.entier(0, 6)) {
        case 0: return tenter(x, S.creerChamp(x, rect(24, 24, 2, 5), champs[0]?.culture ?? 'pois'));
        case 1: return tenter(x, M.peindreSol(x, sol(rect(h.entier(19, 29), 24, 1, 5)), 'gravier'));
        case 2: return tenter(x, M.gommerSol(x, sol(rect(18, 24, 14, 5))));
        case 3: return champs.length > 1 && h.chance(0.3) ? tenter(x, S.supprimerChamp(x, h.choix(champs).id)) : x;
        case 4: { const r = M.poserExterieur(x, { type: h.choix(['bucher', 'hutte_branches', 'chevalet_sciage']), point: p(h.entier(34, 48), h.entier(26, 38)) }); return tenter(x, r); }
        case 5: { const neufs = x.exterieurs.filter((o) => x.simulation!.chantiers.some((c) => c.id === o.id)); return neufs.length ? tenter(x, M.supprimerExterieur(x, h.choix(neufs).id)) : x; }
        default: return ordre(x, h);
      }
    });
    expect(agrandie).toBe(true);
    expect(bilan(e, 'utilise', 'graines_plants')).toBeGreaterThan(0);
  });

  /**
   * « Abandonner », puis parfois « Annuler ». Les autres essais ne voyaient rien : un chantier sans plan garde ses matériaux six heures, et `ecarts` les comptait là,
   * où personne ne peut les prendre. `comparer` refuse maintenant qu'un chantier abandonné cache quoi que ce soit.
   */
  it.each([1, 2, 3, 4])('des chantiers abandonnés, puis parfois repris par « Annuler » (graine %i)', (graine) => {
    const a = creerAlea(700 + graine);
    let e = donner(base(a.entier(20, 200)), 'outils', 6, p(30, 36));
    (['charpentier', 'menuisier', 'paysan'] as const).forEach((v, i) => { e = engagerA(e, v, p(16 + i, 13), i); });
    for (const [i, [r, q]] of ([['bois', 150], ['planches', 60], ['pierre', 60], ['paille', 80]] as const).entries()) e = epandre(loger(e), r, q, p(30, 14 + i * 3), 24);
    let h = M.creerHistorique(e);
    let [abandons, reprises] = [0, 0];
    e = jouer(e, a, 'abandons', graine, 10, (x, d) => {
      h = M.passerLeTemps(h, x);
      const enCours = x.simulation!.chantiers.filter((c) => c.absent === undefined && Object.keys(c.apporte).length);
      const c = enCours.length && d.chance(0.7) ? d.choix(enCours) : null;
      const r = c ? (c.genre === 'maison' ? M.supprimerMaison(x, c.id) : c.genre === 'meuble' ? M.supprimerMeuble(x, c.id) : M.supprimerExterieur(x, c.id))
        : d.chance(0.3) ? tracerPiece(x, p(20, 30), p(24, 34))
          : d.chance(0.3) ? M.poserMeuble(x, { type: 'paillasse', point: p(d.entier(18, 28), 22) })
            : M.poserExterieur(x, { type: d.choix(['bucher', 'hutte_branches', 'chevalet_sciage']), point: p(d.entier(34, 48), d.entier(26, 38)) });
      if (!r.ok) return x;
      h = M.pousser(h, r.etat);
      if (!c) return h.present;
      abandons++;
      // Il change d'avis tout de suite, dans les six heures, ou trop tard.
      const apres = S.avancer(h.present, d.choix([0, 1 / 60, 2, 5, 8]));
      comparer(ecarts(x), apres, `abandon de ${c.id}, graine ${graine}`);
      h = M.passerLeTemps(h, apres);
      if (d.chance(0.5)) { h = M.annuler(h); reprises++; }
      return h.present;
    });
    expect(Math.min(abandons, reprises)).toBeGreaterThan(0);
  });

  it.each([1, 2])('la moisson, sur des champs mûrs de plusieurs semences (graine %i)', (graine) => {
    const a = creerAlea(200 + graine);
    let e = donner(base(16), 'outils', 6, p(30, 36));
    (['paysan', 'transporteur'] as const).forEach((v, i) => { e = engagerA(e, v, p(16 + i, 13), i); });
    for (const [i, c] of (['ble', 'legumes', 'pois'] as const).entries()) e = ok(S.creerChamp(loger(e), rect(18 + i * 9, 24, 7, 6), c)).etat;
    e = avecSim(e, { parcelles: e.simulation!.parcelles.map((x) => ({ ...x, phase: 'mure' as const, croissance: 1, soin: 1 })) });
    e = jouer(e, a, 'moisson', graine, 10, ordre);
    expect(bilan(e, 'recolte', 'ble') + bilan(e, 'recolte', 'legumes')).toBeGreaterThan(0);
  });

  it.each([1, 2, 3, 4])('le vin : la vendange, le pressoir, le tonneau, la table et la fête (graine %i)', (graine) => {
    const a = creerAlea(800 + graine);
    // Aux premiers jours de l'automne, la vigne mûre ; du raisin et un vieux fond de vin sont déjà là, tombés des bras.
    let e = donner(base(48 + 25), 'outils', 6, p(30, 36));
    e = ok(M.poserExterieur(e, { type: 'pressoir', point: p(40, 14) })).etat;
    const pressoir = e.exterieurs.at(-1)!.id;
    e = ok(M.poserMeuble(e, { type: 'tonneau', point: p(5.2, 7.7), angle: 0 })).etat;
    const tonneau = e.meubles.at(-1)!.id;
    e = ok(M.creerTraceObjet(e, { type: 'rang_vigne', points: [p(20, 24), p(36, 24)] })).etat;
    e = batiTout(e);
    (graine % 2 ? (['vigneron', 'transporteur'] as const) : (['paysan', 'transporteur'] as const)).forEach((v, i) => { e = engagerA(e, v, p(16 + i, 13), i); });
    e = loger(e);
    e = epandre(epandre(e, 'raisin', 20, p(36, 18), 8), 'pain', 40, p(16, 16), 24);
    e = garnir(e, tonneau, 'vin', 2);
    e = avecSim(e, { vin: { depuis: 0, millesimes: [{ an: 0, quantite: 2, age: 3 }], verres: {} } });
    let fetes = 0;
    e = jouer(e, a, 'vin', graine, 14, (x, h) => {
      const enCours = x.simulation!.fours?.fournees[0];
      switch (h.entier(0, 6)) {
        case 0: case 1: return enCours ? x : tenter(x, S.lancerFournee(x, { objetId: pressoir, recette: 'vin' }));
        case 2: return enCours && h.chance(0.3) ? tenter(x, S.annulerFournee(x, enCours.id)) : x;
        case 3: { const r = S.lancerFete(avecSim(x, { richesse: { ...x.simulation!.richesse!, fetes: [x.simulation!.richesse!.niveau] } }), h.chance(0.7) ? 'ordinaire' : 'aucun'); if (r.ok) fetes++; return tenter(x, r); }
        case 4: {
          const la = x.traces.find((t) => t.type === 'rang_vigne');
          // Effacé, retracé au même endroit ou allongé, entre deux coups de serpette.
          if (!la || h.chance(0.25)) { const y = la ? ok(M.supprimerTrace(x, la.id)).etat : x; return h.chance(0.7) ? tenter(y, M.creerTraceObjet(y, { type: 'rang_vigne', points: [p(20, 24), p(h.entier(30, 40), 24)] })) : y; }
          return tenter(x, S.ordonner(x, S.ID_JOUEUR, { genre: 'cueillir', exterieurId: la.id }, { file: h.chance(0.5) }));
        }
        default: return ordre(x, h);
      }
    });
    expect(bilan(e, 'recolte', 'raisin')).toBeGreaterThan(20);
    // Vingt déjà là, et jamais plus qu'une vendange des seize mètres : ce que l'on replante attend un an.
    expect(bilan(e, 'recolte', 'raisin')).toBeLessThanOrEqual(20 + 16 * 1.2 + 1e-6);
    expect(bilan(e, 'utilise', 'raisin')).toBeGreaterThan(0);
    expect(bilan(e, 'fabrique', 'vin')).toBeGreaterThan(0);
    expect(bilan(e, 'mange', 'vin')).toBeGreaterThan(0);
    expect(fetes).toBeGreaterThan(0);
    // Les millésimes disent exactement ce qu'il y a dans les réserves et dans les bras.
    e = S.avancer(e, 1);
    const la = S.lireVin(e)!;
    expect(la.millesimes.reduce((n, x) => n + x.quantite, 0)).toBeCloseTo(la.quantite, 5);
  });

  it.each([1, 2])('la chasse, à plusieurs (graine %i)', (graine) => {
    const a = creerAlea(300 + graine);
    let { e } = paysDeChasse({ gens: 2 });
    e = equiper(e, 'arc_long', 'arc', 'pointes', 'filet', 'epieu', 'fronde');
    e = jouer(e, a, 'chasse', graine, 8, (x, h) => {
      const gibier = h.choix(['lapin', 'lievre', 'perdrix', 'chevreuil', 'biche'] as const);
      const g = legroupe(x, gibier);
      return g ? tenter(x, S.ordonner(poserLeJoueur(x, g), S.ID_JOUEUR, { genre: 'chasser', groupe: g.id, moyen: h.choix(Object.keys(FICHES_GIBIER[gibier].moyens)) as S.Moyen, gens: h.entier(1, 3) })) : x;
    });
    expect(bilan(e, 'recolte', 'viande')).toBeGreaterThan(0);
  });

  it.each([1, 2, 3, 4])('la mine creusée, puis effondrée sur ses tas, puis rouverte (graine %i)', (graine) => {
    const a = creerAlea(400 + graine);
    const l = profonde(-2);
    const m = ouvrir(miner(l.e, { filons: mine(l.e).filons!.map((f) => ({ ...f, reste: 0 })) }));
    // Au fond, puis au seuil : ce qui sort rejoint ce qui y était déjà.
    for (const [k, etage] of [[a.entier(7, 8), -2], [a.entier(4, 5), undefined], [1, undefined]] as const) for (const r of ['minerai_fer', 'charbon', 'pierre'] as const) if (etage || r !== 'pierre') {
      const c = l.case_(k);
      const q = a.entier(1, 6);
      m.sim.bilan = { ...m.sim.bilan, recolte: { ...m.sim.bilan.recolte, [r]: (m.sim.bilan.recolte[r] ?? 0) + q } };
      poserASol(m, r, q, c.x + 0.5, c.y + 0.5, etage);
    }
    let e = ok(S.reglerImportance(fermer(m), 'ranger', 0)).etat;
    let [demandee, tombee] = [false, false];
    e = jouer(e, a, 'mine', graine, 7, (x, _h, jour) => {
      if (!demandee) { demandee = true; return ok(S.faireEffondrer(x, l.case_(1))).etat; }
      if (!tombee && !mine(x).effondrement) { tombee = true; return tenter(x, S.creuser(ok(S.reglerImportance(x, 'ranger', 2)).etat, 'galerie', [1, 2, 3].map((k) => l.case_(k)))); }
      return jour > 3 ? ordre(x, a) : x;
    });
    expect(tombee).toBe(true);
    expect(bilan(e, 'rendu', 'bois')).toBeGreaterThan(0);
  });

  it.each([1, 2, 3, 4])('de vrais outils : bâtir, retourner la terre, réparer, tailler, casser (graine %i)', (graine) => {
    const a = creerAlea(600 + graine);
    let e = ok(S.activerOutils(donner(base(a.entier(20, 200)), 'outils', 6, p(30, 36)))).etat;
    // Le registre du domaine vidé est vide : un outil de chaque sorte, et un de plus.
    e = avecSim(e, { outils: { ...e.simulation!.outils!, liste: [...IDS_OUTILS, a.choix(IDS_OUTILS)].map((outil, i) => ({ id: `essai-${i}`, outil, qualite: a.choix(['bois', 'fer'] as const), usure: 0, reparations: 0 })) } });
    (['charpentier', 'forgeron', 'paysan'] as const).slice(0, a.entier(1, 3)).forEach((v, i) => { e = engagerA(e, v, p(16 + i, 13), i); });
    e = epandre(epandre(loger(e), 'bois', 80, p(20, 16), 24), 'graines_plants', 40, p(24, 16), 24);
    let reparations = 0;
    e = jouer(e, a, 'vrais outils', graine, 10, (x, h) => {
      const o = x.simulation!.outils!;
      const poses = [...x.simulation!.stocks.map((s) => s.contenu), ...x.simulation!.personnes.map((q) => q.porte)].reduce((n, c) => n + (c.outils ?? 0), 0);
      if (Math.abs(poses - o.liste.length) > 1e-6) throw new Error(`graine ${graine} : ${o.liste.length} outils au registre, ${poses} dans le pays`);
      // Presque usés : on les répare, ou ils cassent en plein ouvrage, parfois pendant qu'on les répare.
      if (h.chance(0.5)) x = avecSim(x, { outils: { ...o, liste: o.liste.map((y) => (h.chance(0.5) ? { ...y, reparations: h.chance(0.3) ? 99 : 0, usure: QUALITES[y.qualite].duree * (h.chance(0.5) ? 0.999 : 0.85) } : y)) } });
      // De quoi les user : de la terre à retourner, de petits chantiers.
      const ou = p(h.entier(18, 46), h.entier(20, 36));
      x = tenter(x, h.chance(0.5) ? S.creerChamp(x, rect(ou.x - D.o.x, ou.y - D.o.y, 4, 3), 'pois') : M.poserExterieur(x, { type: h.choix(['bucher', 'hutte_branches', 'chevalet_sciage']), point: ou }));
      if (h.chance(0.6) && o.liste.length) { const r = S.reparerOutil(x, h.choix(o.liste).id); if (r.ok) reparations++; return tenter(x, r); }
      return h.chance(0.4) ? tenter(x, S.taillerOutilDeBois(x, h.choix(IDS_OUTILS))) : ordre(x, h);
    });
    expect(reparations).toBeGreaterThan(0);
    expect(e.simulation!.bilan.use.outils ?? 0).toBeGreaterThan(0);
  });

  it.each([1, 2, 3])('la couture : on coud, on met, on échange, on enlève, et tout se range (graine %i)', (graine) => {
    const a = creerAlea(700 + graine);
    let e = base(a.entier(20, 200));
    e = batiTout(ok(M.poserMeuble(e, { type: 'table_couture', point: p(5.6, 7.6), angle: 0 })).etat);
    e = quiProduisent(loger(engagerA(engagerA(e, 'tailleur', p(8, 13), 0), 'transporteur', p(11, 13), 1)));
    // Sans les trente niveaux : tout s'y coud, jusqu'à l'habit de haute noblesse.
    { const { richesse: _r, ...s } = e.simulation!; e = { ...e, simulation: s }; }
    for (const [i, [r, q]] of ([['tissu', 60], ['peaux', 12], ['laine', 24], ['teinture', 24], ['cuir', 6], ['fourrures', 12], ['or', 3], ['bijoux', 2], ['bijoux_couronne', 1], ['bijoux_emeraude', 2], ['bijoux_bracelet_or', 1]] as const).entries()) e = epandre(e, r, q, p(18, 14 + i * 3));
    let [donnes, otes] = [0, 0];
    e = jouer(e, a, 'couture', graine, 14, (x, h) => {
      const qui = h.choix(x.simulation!.personnes.filter((q) => q.statut !== 'libre')).id;
      if (h.chance(0.3)) { const r = S.enlever(x, qui, h.choix(Object.keys(S.PLACES) as S.Place[])); if (r.ok) otes++; return tenter(x, r); }
      if (h.chance(0.55)) { const r = S.mettreSurLui(x, qui, h.choix(IDS_PORTABLES)); if (r.ok) donnes++; return tenter(x, r); }
      return h.chance(0.7) ? tenter(x, S.lancerFournee(x, { objetId: x.meubles.at(-1)!.id, recette: h.choix(IDS_PORTABLES.filter((o) => !estBijou(o))) })) : ordre(x, h);
    });
    expect(donnes).toBeGreaterThan(1);
    expect(otes).toBeGreaterThan(0);
    expect(IDS_HABITS.reduce((n, r) => n + bilan(e, 'fabrique', r), 0)).toBeGreaterThan(2);
  });

  it.each([1, 2])('les tapis : tissés, rangés, posés, enlevés avant la fin (graine %i)', (graine) => {
    const a = creerAlea(800 + graine);
    let e = batiTout(ok(M.poserMeuble(base(a.entier(20, 200)), { type: 'metier_tisser', point: p(5.8, 7.6), angle: 0 })).etat);
    const metier = e.meubles.at(-1)!.id;
    // Poser un tapis demande un outil, comme tout meuble.
    e = ok(S.activerOutils(donner(e, 'outils', 4, p(30, 36)))).etat;
    e = avecSim(e, { outils: { ...e.simulation!.outils!, liste: (['hache', 'marteau', 'hache', 'marteau'] as const).map((outil, i) => ({ id: `essai-${i}`, outil, qualite: 'fer' as const, usure: 0, reparations: 0 })) } });
    e = loger(engagerA(engagerA(e, 'tisserand', p(8, 13), 0), 'tisserand', p(11, 13), 1));
    for (const [i, [r, q]] of ([['tissu', 24], ['laine', 60], ['teinture', 24], ['tapis', 6]] as const).entries()) e = epandre(e, r, q, p(18, 14 + i * 3));
    e = jouer(e, a, 'tapis', graine, 10, (x, h) => {
      if (h.chance(0.5)) return tenter(x, S.lancerFournee(x, { objetId: metier, recette: h.choix(['tapis', 'tapis_laine'] as const) }));
      const poses = x.meubles.filter((q) => q.type.startsWith('tapis'));
      if (poses.length > 2) return h.chance(0.3) ? tenter(x, M.supprimerMeuble(x, h.choix(poses).id)) : ordre(x, h);
      return h.chance(0.6) ? tenter(x, M.poserMeuble(x, { type: h.choix(['tapis_noue', 'tapis']), point: p(h.entier(8, 12), h.entier(6, 9)), angle: 0 })) : ordre(x, h);
    });
    expect(bilan(e, 'fabrique', 'tapis')).toBeGreaterThan(2);
    expect(bilan(e, 'utilise', 'tapis')).toBeGreaterThan(0);
  });

  it.each([1, 2, 3])('les livres : peaux et cuir au pupitre, un livre fini, commencé ou abandonné (graine %i)', (graine) => {
    const a = creerAlea(800 + graine);
    let e = donner(base(a.entier(20, 180)), 'outils', 6, p(10, 13));
    for (const [i, type] of (['pupitre_copiste', 'bibliotheque'] as const).entries()) e = ok(M.poserMeuble(e, { type, point: p(5.2 + i * 1.95, 7.7), angle: 0 })).etat;
    e = batiTout(e);
    const pupitre = e.meubles.find((x) => x.type === 'pupitre_copiste')!.id;
    (['copiste', 'transporteur'] as const).forEach((v, i) => { e = engagerA(e, v, p(16 + i, 13), i); });
    e = epandre(epandre(loger(e), 'peaux', a.entier(10, 20), p(14, 15), 5), 'cuir', a.entier(6, 10), p(18, 15), 3);
    e = jouer(e, a, 'livres', graine, 14, (x, h) => {
      const f = S.lireFours(x)!.fours.find((y) => y.objetId === pupitre)?.fournee;
      // Il y renonce de temps en temps, ou en demande deux à la suite.
      if (f?.annulable && f.avancement < 0.2 && h.chance(0.1)) return tenter(x, S.annulerFournee(x, f.id));
      return h.chance(0.3) ? tenter(x, S.lancerFournee(x, { objetId: pupitre, recette: 'livre', encore: 1 })) : ordre(x, h);
    });
    expect(bilan(e, 'fabrique', 'livres')).toBeGreaterThan(0);
  });

  it.each([1, 2, 3])('les bijoux : métal et pierres à l’établi, de l’anneau de cuivre au diadème (graine %i)', (graine) => {
    const a = creerAlea(900 + graine);
    let e = donner(base(a.entier(20, 180)), 'outils', 6, p(10, 13));
    for (const [i, type] of (['etabli_orfevre', 'coffre', 'foyer'] as const).entries()) e = ok(M.poserMeuble(e, { type, point: p(5.2 + i * 1.95, 7.7), angle: 0 })).etat;
    e = batiTout(e);
    const etabli = e.meubles.find((x) => x.type === 'etabli_orfevre')!.id;
    (['orfevre', 'transporteur'] as const).forEach((v, i) => { e = engagerA(e, v, p(16 + i, 13), i); });
    e = loger(e);
    for (const [i, r] of (['cuivre', 'argent', 'or', 'lapis_lazuli', 'emeraude', 'diamant'] as const).entries()) e = epandre(e, r, a.entier(4, 8), p(13 + i * 2, 15), 2);
    e = jouer(e, a, 'bijoux', graine, 14, (x, h) => {
      const f = S.lireFours(x)!.fours.find((y) => y.objetId === etabli)?.fournee;
      if (f?.annulable && f.avancement < 0.2 && h.chance(0.1)) return tenter(x, S.annulerFournee(x, f.id));
      return h.chance(0.35) ? tenter(x, S.lancerFournee(x, { objetId: etabli, recette: h.choix(['bijou_anneau_cuivre', 'bijou_bracelet_cuivre', 'anneau_argent', 'bijou_collier_argent', 'bijou_lapis', 'bijou_bracelet_or', 'bijou_emeraude', 'bijou_diamant'] as const), encore: 1 })) : ordre(x, h);
    });
    expect(IDS_BIJOUX.reduce((n, r) => n + bilan(e, 'fabrique', r), 0)).toBeGreaterThan(0);
  });

  it.each([1, 2])('un village autour : on y achète, on y vend, on y travaille (graine %i)', (graine) => {
    const a = creerAlea(500 + graine);
    let e = avecSim(donner(unVillage(3), 'bois', 40, p(30, 30)), { pieces: 400 });
    e = jouer(e, a, 'village', graine, 8, (x, h) => {
      const f = h.choix(x.simulation!.familles!.familles.filter((q) => q.compte));
      return h.chance(0.4) ? tenter(x, S.acheterAuVillage(x, f.id, h.choix(['ble', 'legumes', 'pain'] as const), h.entier(1, 5))) : ordre(x, h);
    });
    expect(Object.values(e.simulation!.bilan.achete).reduce((n, q) => n + q!, 0)).toBeGreaterThan(0);
  });
});
