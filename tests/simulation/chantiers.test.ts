import { describe, expect, it } from 'vitest';

import type { IdRessource } from '../../src/donnees/ressources';
import type { EtatJeu } from '../../src/jeu/contrat';
import { coutMeuble, devisMaison } from '../../src/economie';
import * as M from '../../src/modele';
import { RYTHME_MAISON } from '../../src/simulation/donnees/chantiers';
import * as S from '../../src/simulation';
import type { Chantier } from '../../src/simulation/contrat';
import { planDe } from '../../src/simulation/chantiers';
import { etapeEnCours, etapesChantier, partPortes } from '../../src/rendu/chantiers';
import { composer } from '../../src/simulation/gens';
import { avec, brancher, jours, ok, phrases, pret, rect, refus } from './joueur';
import { verifierComptes } from './verifier';
import { tirerCote, tracerPiece } from '../modele/outils';

brancher();
/** Donne des matériaux au joueur, en le notant. */
const riche = (e: EtatJeu, c: Record<string, number>): EtatJeu => {
  const s = e.simulation!;
  const somme = (a: object, b: object): Record<string, number> => Object.entries(b).reduce((r, [k, q]) => ({ ...r, [k]: (r[k] ?? 0) + q }), { ...a } as Record<string, number>);
  return { ...e, simulation: { ...s, stocks: [{ ...s.stocks[0]!, contenu: somme(s.stocks[0]!.contenu, c) }, ...s.stocks.slice(1)], bilan: { ...s.bilan, depart: somme(s.bilan.depart, c) } } };
};
const cabane = (e: EtatJeu, d: { x: number; y: number }): EtatJeu => {
  const r = ok(tracerPiece(e, { x: d.x + 24, y: d.y + 14 }, { x: d.x + 26, y: d.y + 16.5 })).etat;
  return ok(M.poserOuvertureAuPoint(r, 'porte', { x: d.x + 25.4, y: d.y + 16.5 }, 1)).etat;
};
const jusqua = (e: EtatJeu, fini: (e: EtatJeu) => boolean, max = 40): EtatJeu => {
  for (let i = 0; i < max * 8 && !fini(e); i++) e = S.avancer(e, 3);
  return e;
};

describe('bâtir une maison', () => {
  it('le plan par étapes demande exactement le devis', () => {
    const { e, d } = avec();
    const h = cabane(e, d).maisons[0]!;
    const devis = devisMaison(h);
    const total: Record<string, number> = {};
    let heures = 0;
    for (const p of planDe(h).values()) {
      heures += p.heures * p.quantite;
      for (const [r, q] of Object.entries(p.materiaux)) total[r] = (total[r] ?? 0) + q! * p.quantite;
    }
    // Les prix comptent les jours d'un artisan payé ; ici, une maison se monte plus vite.
    expect(heures / 8).toBeCloseTo(devis.jours * RYTHME_MAISON, 6);
    for (const [r, q] of Object.entries(devis.materiaux)) expect(total[r], r).toBeCloseTo(q!, 6);
  });

  it('monte étape par étape ; elle n’arrête et n’abrite qu’une fois debout puis couverte', () => {
    const { e: e0, d } = avec();
    let e = riche(cabane(e0, d), { bois: 30, paille: 10 });
    const h = e.maisons[0]!;
    expect(S.chantierDe(e, h.id)).toMatchObject({ etape: 'piquets', avancement: 0 });
    const vues: string[] = [];
    let avant = 0;
    for (let i = 0; i < 24 * 25 && S.chantierDe(e, h.id); i++) {
      const c = S.chantierDe(e, h.id)!;
      expect(c.avancement).toBeGreaterThanOrEqual(avant - 1e-9);
      avant = c.avancement;
      if (vues[vues.length - 1] !== c.etape) vues.push(c.etape);
      expect(S.estDebout(e, h)).toBe(['charpente', 'toit_bas', 'toit', 'portes', 'fenetres', 'sols'].includes(c.etape));
      expect(S.estCouverte(e, h)).toBe(['portes', 'fenetres', 'sols'].includes(c.etape));
      expect(c.etapes).toHaveLength(10);
      const v = S.etapeMaison(e, h.id)!;
      expect(v).toMatchObject({ etape: c.etape, nom: c.nom, finie: false });
      expect(c.etapes[v.numero - 1]!.etape).toBe(c.etape);
      expect(v.fraction).toBeCloseTo(c.fraction, 6);
      expect(v.avancement).toBeCloseTo(c.avancement, 6);
      // Le dessin montre la même étape.
      expect(etapeEnCours(v.dessin, partPortes(h)).numero).toBe(v.numero);
      e = S.avancer(e, 1);
    }
    expect(vues).toEqual(['piquets', 'fondations', 'murs_bas', 'murs', 'charpente', 'toit_bas', 'toit', 'portes', 'sols']);
    expect(S.etapeMaison(e, h.id)).toMatchObject({ numero: 10, finie: true, avancement: 1 });
    expect(S.etapeMaison(e, 'maison-99')).toBeNull();
    expect(S.chantierDe(e, h.id)).toBeNull();
    const devis = devisMaison(h).materiaux;
    expect(e.simulation!.bilan.utilise.paille).toBeCloseTo(devis.paille!, 5);
    expect(e.simulation!.bilan.utilise.bois).toBeCloseTo(devis.bois!, 5);
    verifierComptes(e);
  });

  it('a les dix étapes du dessin : mêmes noms, même ordre, mêmes parts', () => {
    const dessin = etapesChantier();
    expect(S.ETAPES_CHANTIER.map((e) => [e.nom, e.phase])).toEqual(dessin.map((e) => [e.nom, e.etape]));
    for (const [i, e] of S.ETAPES_CHANTIER.entries()) if (e.part !== undefined) expect(e.part, e.nom).toBeCloseTo(dessin[i]!.a - dessin[i]!.de, 9);
  });

  it('portes et fenêtres sont deux travaux', () => {
    const { e: e0, d } = avec();
    const e = ok(M.poserOuvertureAuPoint(cabane(e0, d), 'fenetre', { x: d.x + 25, y: d.y + 14 }, 1)).etat;
    const postes = [...planDe(e.maisons[0]!).values()];
    expect(postes.filter((p) => p.etape === 'portes')).toHaveLength(1);
    expect(postes.filter((p) => p.etape === 'fenetres')).toHaveLength(1);
  });

  it('une partie du temps des six étapes garde ce qu’elle a bâti', () => {
    const { e: e0, d } = avec();
    const e = pret(cabane(e0, d));
    const s = e.simulation!;
    const vieux = s.batis!.map((b) => ({ ...b, postes: Object.fromEntries(Object.entries(b.postes).filter(([k]) => !/^(piquets|murs_bas|toit_bas)\//.test(k)).map(([k, q]) => [k.replace(/^(portes|fenetres)\//, 'ouvertures/'), q])) }));
    const r = M.deserialiser(M.serialiser({ ...e, simulation: { ...s, batis: vieux } }));
    if (!r.ok) throw new Error(r.raison);
    expect(r.etat.simulation!.batis).toEqual(s.batis);
    expect(S.chantiers(S.avancer(r.etat, 1))).toEqual([]);
  });

  it('attend ce qui manque, et le dit', () => {
    const { e: e0, d } = avec();
    const e = jours(cabane(ok(S.depenser(e0, { pierre: 15 })).etat, d), 1);
    expect(S.chantiers(e)[0]!.fraction).toBe(0);
    expect(phrases(e).some((p) => /^Il manque \d+ blocs? de pierre pour ce chantier : casse un rocher ou ramasse des pierres\.$/.test(p))).toBe(true);
  });

  it('démolir rend la moitié des matériaux ; essayer puis annuler, temps arrêté, ne coûte rien', () => {
    const { e: e0, d } = avec();
    const e = pret(cabane(e0, d));
    const h = e.maisons[0]!;
    const devis = devisMaison(h).materiaux;
    const demolie = S.avancer(ok(M.supprimerMaison(e, h.id)).etat, 7);
    expect(S.quantiteDe(demolie, 'paille') - S.quantiteDe(e, 'paille')).toBeCloseTo(devis.paille! / 2, 5);
    expect(S.quantiteDe(demolie, 'pierre') - S.quantiteDe(e, 'pierre')).toBeCloseTo(devis.pierre! / 2, 5);
    verifierComptes(demolie);
    let hist = M.creerHistorique(e);
    hist = M.pousser(hist, ok(M.supprimerMaison(e, h.id)).etat);
    // Une commande entre-temps ne décide rien non plus.
    hist = M.pousser(hist, ok(S.reglerImportance(hist.present, 'abattre', 1)).etat);
    const remise = S.avancer(M.annuler(hist).present, 0.1);
    expect(S.chantiers(remise)).toEqual([]);
    expect(remise.simulation!.bilan.rendu).toEqual({});
  });

  it('agrandie, elle garde ce qui est bâti et ne demande que le reste ; on continue d’y habiter', () => {
    const { e: e0, d } = avec();
    const e = pret(cabane(e0, d));
    const h = e.maisons[0]!;
    const grande = ok(tirerCote(e, h.id, h.pieces[0]!.id, 1, 1)).etat;
    const plus = S.avancer(grande, 0.1);
    const c = S.chantierDe(plus, h.id)!;
    expect(c.avancement).toBeGreaterThan(0.5);
    expect(S.estCouverte(plus, plus.maisons[0]!)).toBe(true);
    expect(plus.simulation!.bilan.rendu).toEqual({});
  });

  it('un chantier abandonné rend ce qui n’est pas employé', () => {
    const { e: e0, d } = avec();
    let e = jours(cabane(e0, d), 2);
    expect(S.chantiers(e)).toHaveLength(1);
    e = S.avancer(ok(M.supprimerMaison(e, e.maisons[0]!.id)).etat, 0.1);
    expect(S.chantiers(e)).toEqual([]);
    verifierComptes(e);
  });

  /** Ce que les gens peuvent prendre : par terre, rangé, dans les bras. */
  const enVue = (e: EtatJeu, r: IdRessource): number => [...e.simulation!.stocks.map((s) => s.contenu), ...e.simulation!.personnes.map((p) => p.porte)].reduce((n, c) => n + (c[r] ?? 0), 0);
  const brut = (e: EtatJeu, id: string): Chantier | undefined => e.simulation!.chantiers.find((c) => c.id === id);
  /** Un bûcher, jusqu'à ce que ce soit vrai de son chantier. */
  function bucher(vrai: (c: Chantier) => boolean): { e: EtatJeu; id: string } {
    const { e: e0, d } = avec();
    let e = ok(M.poserExterieur(riche(e0, { bois: 20, paille: 10 }), { type: 'bucher', point: { x: d.x + 28, y: d.y + 20 } })).etat;
    const { id } = e.exterieurs.at(-1)!;
    for (let i = 0; i < 60 * 48 && !(brut(e, id) && vrai(brut(e, id)!)); i++) e = S.avancer(e, 1 / 60);
    expect(vrai(brut(e, id)!)).toBe(true);
    return { e, id };
  }
  it('abandonné, ce qu’on y avait apporté retombe aussitôt à terre, en entier, sur place', () => {
    const { e, id } = bucher((c) => (c.apporte.bois ?? 0) > 0 && c.fait === 0);
    const c = brut(e, id)!;
    const apres = S.avancer(ok(M.supprimerExterieur(e, id)).etat, 1 / 60);
    expect(enVue(apres, 'bois')).toBeCloseTo(enVue(e, 'bois') + c.apporte.bois!, 6);
    expect(apres.simulation!.stocks.some((s) => s.genre === 'sol' && Math.hypot(s.x - c.x, s.y - c.y) < 2 && (s.contenu.bois ?? 0) > 0)).toBe(true);
    verifierComptes(apres);
  });
  it('abandonné en plein ouvrage : tout retombe quand même, seul le travail est perdu', () => {
    const { e, id } = bucher((c) => c.fait > 0);
    const c = brut(e, id)!;
    let apres = S.avancer(ok(M.supprimerExterieur(e, id)).etat, 1 / 60);
    expect(enVue(apres, 'bois')).toBeCloseTo(enVue(e, 'bois') + c.apporte.bois!, 6);
    apres = S.avancer(ok(S.reglerImportance(apres, 'ranger', 0)).etat, 7);
    expect(brut(apres, id)).toBeUndefined();
    expect(apres.simulation!.bilan.utilise).toEqual(e.simulation!.bilan.utilise);
    verifierComptes(apres);
  });
  it('une maison abandonnée en chemin : l’étape en cours rend tout, les étapes finies la moitié, comme en démolissant', () => {
    const { e: e0, d } = avec();
    let e = cabane(riche(e0, { bois: 60, paille: 60, pierre: 30 }), d);
    const { id } = e.maisons[0]!;
    const c = (): Chantier => brut(e, id)!;
    for (let i = 0; i < 24 * 300 && !(brut(e, id)?.etape === 'murs_bas' && c().fait > 0); i++) e = S.avancer(e, 1 / 12);
    expect(c()).toMatchObject({ etape: 'murs_bas' });
    const fini = e.simulation!.bilan.utilise;
    expect(fini.pierre).toBeGreaterThan(0);
    const aTerre = S.avancer(ok(M.supprimerMaison(e, id)).etat, 1 / 60);
    for (const [r, q] of Object.entries(c().apporte) as [IdRessource, number][]) expect(enVue(aTerre, r), r).toBeCloseTo(enVue(e, r) + q, 6);
    expect(aTerre.simulation!.bilan.rendu).toEqual({});
    const x = S.avancer(aTerre, 7);
    for (const [r, q] of Object.entries(fini) as [IdRessource, number][]) expect(x.simulation!.bilan.rendu[r], r).toBeCloseTo(q / 2, 6);
    expect(x.simulation!.bilan.utilise).toEqual(fini);
    verifierComptes(x);
  });
  it('« Annuler » un abandon rend le chantier et son avance, sans doubler les bûches ; il s’achève au même prix', () => {
    const { e, id } = bucher((c) => c.fait > 0);
    const { fait } = brut(e, id)!;
    let h = M.pousser(M.creerHistorique(e), ok(M.supprimerExterieur(e, id)).etat);
    h = M.annuler(M.passerLeTemps(h, S.avancer(h.present, 3)));
    let x = S.avancer(h.present, 1 / 60);
    expect(brut(x, id)!.absent).toBeUndefined();
    expect(brut(x, id)!.fait).toBeGreaterThanOrEqual(fait - 1e-9);
    verifierComptes(x);
    x = jusqua(x, (y) => S.estFait(y, id));
    expect(x.simulation!.bilan.utilise.bois).toBeCloseTo(S.chantierDe(e, id)!.materiaux.find((l) => l.ressource === 'bois')!.voulu, 6);
    verifierComptes(x);
  });
  it('un chantier déjà abandonné dans une ancienne sauvegarde rend tout ce qu’il gardait', () => {
    const { e, id } = bucher((c) => (c.apporte.bois ?? 0) > 0 && c.fait === 0);
    const vieux = ok(M.supprimerExterieur(e, id)).etat;
    const s = vieux.simulation!;
    const x = S.avancer({ ...vieux, simulation: { ...s, chantiers: s.chantiers.map((c) => ({ ...c, absent: s.pas })) } }, 7.5);
    expect(brut(x, id)).toBeUndefined();
    expect(x.simulation!.bilan.utilise).toEqual(e.simulation!.bilan.utilise);
    verifierComptes(x);
  });

  it('une partie d’avant les chantiers garde tout ce qui est posé', () => {
    const { e: e0, d } = avec();
    const e = cabane(e0, d);
    const { faits: _f, batis: _b, ...vieille } = e.simulation!;
    const suite = S.avancer({ ...e, simulation: vieille }, 1);
    expect(S.chantiers(suite)).toEqual([]);
    expect(S.estCouverte(suite, suite.maisons[0]!)).toBe(true);
  });

  it('en Atelier, tout existe aussitôt et rien ne se paie', () => {
    const a = ok(tracerPiece(M.etatInitial(), { x: 5, y: 5 }, { x: 9, y: 9 })).etat;
    expect(S.estCouverte(a, a.maisons[0]!)).toBe(true);
    expect(S.chantiers(a)).toEqual([]);
  });
});

describe('meubles et objets', () => {
  it('une paillasse se fabrique à l’atelier, puis se porte et se pose', () => {
    const { e: e0, d } = avec();
    let e = pret(cabane(e0, d));
    e = ok(M.poserMeuble(e, { type: 'paillasse', point: { x: d.x + 24.65, y: d.y + 15.15 } })).etat;
    const id = e.meubles[0]!.id;
    const etapes = new Set<string>();
    e = jusqua(e, (x) => (S.chantierDe(x, id) && etapes.add(S.chantierDe(x, id)!.etape), S.estFait(x, id)));
    expect(S.estFait(e, id)).toBe(true);
    expect([...etapes][0]).toBe('ouvrage');
    expect(e.simulation!.bilan.utilise).toMatchObject(coutMeuble('paillasse').materiaux);
    expect(S.faitDe(e, id)!.qualite).toBeGreaterThan(0.5);
    verifierComptes(e);
    // Enlevée, elle rend la moitié.
    const sans = S.avancer(ok(M.supprimerMeuble(e, id)).etat, 7);
    expect(sans.simulation!.bilan.rendu.paille).toBeCloseTo(6, 6);
    verifierComptes(sans);
  });

  it('seul, un paysan ne fait que des ouvrages simples', () => {
    const { e: e0, d } = avec();
    const materiaux = { planches: 99, clous: 99, tissu: 99, laine: 99, teinture: 99 };
    const e = jours(ok(M.poserMeuble(riche(e0, materiaux), { type: 'lit_bois', point: { x: d.x + 10, y: d.y + 10 } })).etat, 1);
    expect(S.chantiers(e)[0]!.raison).toBe('Il faut un menuisier pour cet ouvrage : seul, choisis plutôt « Paillasse ».');
    expect(S.chantiers(e)[0]!.materiaux.every((x) => x.apporte === 0)).toBe(true);
  });

  it('une réserve commandée ne garde rien avant d’être bâtie', () => {
    const { e: e0, d } = avec();
    let e = ok(M.poserExterieur(e0, { type: 'bucher', point: { x: d.x + 28, y: d.y + 20 } })).etat;
    const id = e.exterieurs[0]!.id;
    expect(S.stockDeLObjet(e, id)).toBeNull();
    e = jusqua(e, (x) => S.estFait(x, id));
    expect(S.stockDeLObjet(e, id)).not.toBeNull();
    verifierComptes(e);
  });

  it('améliorer suit les règles des finitions', () => {
    const { e: e0, d } = avec();
    let e = pret(ok(M.poserMeuble(e0, { type: 'coffre', point: { x: d.x + 20, y: d.y + 15 } })).etat);
    const id = e.meubles[0]!.id;
    refus(S.ameliorer(e, id, 'brut'));
    refus(S.ameliorer(e, 'meuble-99', 'huile'));
    e = ok(S.ameliorer(e, id, 'huile')).etat;
    refus(S.ameliorer(e, id, 'huile'));
    e = jusqua(e, (x) => S.chantiers(x).length === 0);
    expect(S.finitionDe(e, e.meubles[0]!)).toBe('huile');
    expect(e.simulation!.bilan.utilise.graines_plants).toBe(1);
    verifierComptes(e);
  });

  it('la hutte de branches se fait en un jour ou deux ; on y dort, un seul à la fois', () => {
    const { e: e0, d } = avec();
    let e = ok(M.poserExterieur(e0, { type: 'hutte_branches', point: { x: d.x + 16, y: d.y + 20 } })).etat;
    const id = e.exterieurs[0]!.id;
    e = jours(e, 2);
    expect(S.estFait(e, id)).toBe(true);
    let nuit = 0;
    for (let i = 0; i < 24; i++) if (S.gens((e = S.avancer(e, 1)))[0]!.meubleId === id) nuit++;
    expect(nuit).toBeGreaterThan(5);
  });
});

describe('manger et cuisiner', () => {
  it('sans feu, ni blé ni viande ; un repas mêle ce qu’il y a, d’abord ce qu’on n’a pas mangé', () => {
    expect(composer({ ble: 5, viande: 2 }, 1, false, [])).toEqual({});
    expect(composer({ ble: 5 }, 1, true, [])).toEqual({ ble: 2 });
    expect(Object.keys(composer({ pain: 9, fruits: 9, legumes: 9, fromage: 9 }, 1, false, ['pain', 'legumes', 'fruits']))).toContain('fromage');
    expect(composer({ pain: 0.5, legumes: 9 }, 1.2, false, [])).toMatchObject({ pain: 0.5 });
  });

  it('avec un feu, il cuit son repas et garde l’entrain ; sans varier, il se lasse', () => {
    const { e: e0, d } = avec();
    const garder = { bois: 40, legumes: 40, ble: 30, viande: 10 };
    const seul = (stock: Record<string, number>, feu: boolean): EtatJeu => {
      const s = e0.simulation!;
      let e: EtatJeu = { ...e0, simulation: { ...s, stocks: [{ ...s.stocks[0]!, contenu: stock }], bilan: { ...s.bilan, depart: stock } } };
      if (feu) e = pret(ok(M.poserMeuble(e, { type: 'foyer', point: { x: d.x + 22, y: d.y + 18 } })).etat);
      return jours(e, 8);
    };
    const bien = seul(garder, true);
    const mal = seul({ legumes: 40 }, false);
    expect(bien.simulation!.bilan.brule.bois).toBeGreaterThan(1);
    expect(bien.simulation!.bilan.mange.viande).toBeGreaterThan(0);
    expect(bien.simulation!.personnes[0]!.moral).toBeGreaterThan(mal.simulation!.personnes[0]!.moral + 0.15);
    expect(mal.simulation!.bilan.brule).toEqual({});
    verifierComptes(bien);
    const ble = seul({ ble: 40 }, false);
    expect(ble.simulation!.bilan.mange).toEqual({});
    expect(phrases(ble).some((x) => /pose un foyer/.test(x))).toBe(true);
  });

  it('le sac du baluchon garde les vivres au sec', () => {
    const { e } = avec();
    const repos = ok(S.reglerAutonomie(e, S.ID_JOUEUR, false)).etat;
    const apres = jours(repos, 5);
    expect(apres.simulation!.bilan.perdu).toEqual({});
    expect(S.stocks(apres).find((s) => s.baluchon)!.capacite).toBeGreaterThan(20);
  });
});

describe('le messager et le terrain', () => {
  it('entre dans le pays, remet sa lettre et repart ; le bon paie le terrain, puis les pièces', () => {
    let { e, d } = avec();
    const vus = new Set<string>();
    for (let i = 0; i < 24 * 4; i++) {
      e = S.avancer(e, 1);
      for (const g of S.gens(e)) if (g.statut === 'libre') vus.add(g.phrase);
      refusSiMessager(e);
    }
    expect([...vus]).toEqual(expect.arrayContaining(['T’apporte une lettre', 'S’en retourne']));
    expect(e.simulation!.personnes).toHaveLength(1);
    const [l] = S.lettres(e);
    expect(l).toMatchObject({ titre: 'Bon de terrain', lue: false, surface: 400 });
    expect(l!.texte.join(' ')).toContain('400 mètres carrés');
    expect(phrases(e)).toContain('Une lettre t’attend : lis-la.');
    // Un pays d'avant la caravane : le messager est entré le matin du jour 2 (jour 1 en comptant de zéro). La date reste la même ensuite, à toute heure.
    expect(l!.jour).toBe(1);
    for (const h of [0.5, 7, 13, 23]) expect(S.lettres(S.avancer(e, h))[0]!.jour).toBe(1);
    e = S.lireLettre(e, l!.id);
    expect(S.lettres(e)[0]!.lue).toBe(true);

    const bande = rect(d.x - 5, d.y, 5, 40).filter((c) => M.constructible(M.carteDe(e)!, c.x, c.y));
    const devis = S.devisAchat(e, bande);
    expect(devis.pieces).toBe(0);
    const r = ok(S.acheterTerrain(e, bande)).etat;
    expect(M.surfaceTerrain(r) - M.surfaceTerrain(e)).toBe(devis.offerts);
    expect(r.simulation!.terrainOffert).toBe(400 - devis.offerts);
    expect(S.pieces(r)).toBe(S.pieces(e));
    // Sans bon, il faut des pièces.
    const nu = { ...e, simulation: { ...e.simulation!, terrainOffert: 0 } };
    expect(refus(S.acheterTerrain(nu, bande))).toMatch(/^Il te manque \d+ pièces/);
    const peu = ok(S.acheterTerrain(nu, bande.slice(0, 5))).etat;
    expect(S.pieces(peu)).toBeLessThan(S.pieces(nu));
    expect(S.pieces(peu)).toBeGreaterThanOrEqual(0);
  });
});
/** Le messager ne se commande pas et ne compte pas parmi les bouches à nourrir. */
function refusSiMessager(e: EtatJeu): void {
  const g = S.gens(e).find((x) => x.statut === 'libre');
  if (g) refus(S.ordonner(e, g.id, { genre: 'manger' }));
}
