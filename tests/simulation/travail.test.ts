import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { MEUBLES } from '../../src/donnees/meubles';
import { MOBILIER } from '../../src/donnees/mobilier';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { RESERVES_ARTICLE } from '../../src/simulation/donnees/ressources';
import { geler, tracerPiece } from '../modele/outils';
import { avec, brancher, designerProche, jours, ok, phrases, pret, proches, rallier, rect, refus } from './joueur';
import { verifierComptes } from './verifier';

brancher();

describe('commencer', () => {
  it('le joueur est seul, avec son baluchon ; une seconde fois ne change rien', () => {
    const { e } = avec();
    expect(e.simulation!.personnes.map((p) => [p.id, p.statut])).toEqual([[S.ID_JOUEUR, 'joueur']]);
    expect(S.joursDeNourriture(e)).toBeGreaterThanOrEqual(10);
    expect(S.quantiteDe(e, 'outils')).toBeGreaterThan(0);
    expect(S.pieces(e)).toBeGreaterThan(0);
    expect(ok(S.commencer(e)).etat).toBe(e);
    expect(S.commencer(M.etatInitial()).ok).toBe(false);
  });
});

describe('le feu', () => {
  it('en hiver, on ne gèle pas à côté d’un tas de bois, même occupé ailleurs', () => {
    let { e, d } = avec();
    e = ok(tracerPiece(e, { x: d.x + 22, y: d.y + 12 }, { x: d.x + 26, y: d.y + 16 })).etat;
    e = ok(M.poserOuvertureAuPoint(e, 'porte', { x: d.x + 24, y: d.y + 16 }, 1)).etat;
    e = ok(M.poserMeuble(e, { type: 'foyer', point: { x: d.x + 24, y: d.y + 12.7 } })).etat;
    e = pret(e);
    e = { ...e, horloge: { ...e.horloge, jour: 42, heure: 8 } };
    e = ok(S.designer(e, { genre: 'glaner', ressource: 'bois', point: proches(e, 'arbre', 1)[0]!, quantite: 50 }, 3)).etat;
    let pire = 0;
    for (let i = 0; i < 24 * 4; i++) {
      e = S.avancer(e, 1);
      pire = Math.max(pire, e.simulation!.personnes[0]!.besoins.froid);
    }
    expect(pire).toBeLessThan(1);
    expect(e.simulation!.bilan.brule.bois).toBeGreaterThan(0);
    verifierComptes(e);
  });
});

describe('abattre, enlever, déplacer', () => {
  it('un arbre abattu disparaît, laisse sa souche et son bois ; sans bûcher, le jeu dit quoi faire', () => {
    const { e: e0, s } = designerProche(avec().e, 'arbre', 'abattre');
    let e = jours(e0, 2);
    expect(M.sauvageDe(e, s.id)).toBeUndefined();
    expect(S.marquesAuSol(e).map((x) => x.genre)).toContain('souche');
    expect(S.quantiteDe(e, 'bois')).toBeGreaterThan(40);
    expect(phrases(e)).toContain('Pas de réserve pour le bois : pose un bûcher.');
    const { x, y } = M.carteDe(e)!.depart;
    e = pret(ok(M.poserExterieur(e, { type: 'bucher', point: { x: x + 25, y: y + 8 } })).etat);
    const id = e.exterieurs[0]!.id;
    e = jours(e, 3);
    // Quarante bûches y tiennent ; le reste attend dehors, et on le dit.
    expect(S.stockDeLObjet(e, id)!.contenu.bois).toBeCloseTo(40, 5);
    expect(phrases(e)).toContain('Plus de place pour le bois : pose encore un bûcher.');
    // Le bûcher enlevé, son contenu reste là, avec la moitié de ses propres dix bûches.
    const avant = S.quantiteDe(e, 'bois');
    e = S.avancer(ok(M.supprimerExterieur(e, id)).etat, 7);
    expect(S.quantiteDe(e, 'bois')).toBeCloseTo(avant + 5, 6);
    verifierComptes(e);
    // Elle grise, mais reste là jusqu'à ce qu'on l'arrache.
    let f = jours(e, 30);
    expect(S.marquesAuSol(f)).toMatchObject([{ genre: 'souche', reste: 0 }]);
    f = ok(S.ordonner(f, S.ID_JOUEUR, { genre: 'arracher_souche', marqueId: S.marquesAuSol(f)[0]!.id })).etat;
    f = jours(f, 2);
    expect(S.marquesAuSol(f).some((x) => x.genre === 'souche')).toBe(false);
    verifierComptes(f);
  });

  it('un arbre planté s’abat aussi, et « annuler » ne le ramène pas ; ni l’arbre sauvage', () => {
    const { e, d } = avec();
    let h = M.creerHistorique(e);
    h = M.pousser(h, ok(M.poserExterieur(e, { type: 'chene', point: { x: d.x + 24, y: d.y + 15 } })).etat);
    h = M.pousser(h, pret(ok(M.poserExterieur(h.present, { type: 'buisson', point: { x: d.x + 6, y: d.y + 5 } })).etat));
    const chene = h.present.exterieurs[0]!.id;
    const sauvage = designerProche(ok(S.designer(h.present, { genre: 'abattre', exterieurId: chene })).etat, 'arbre', 'abattre');
    h = M.pousser(h, sauvage.e);
    const pas = h.passe.length;
    h = M.passerLeTemps(h, jours(h.present, 5));
    expect(h.passe).toHaveLength(pas);
    const bois = S.quantiteDe(h.present, 'bois');
    expect(bois).toBeGreaterThan(48);
    while (M.peutAnnuler(h)) {
      h = M.annuler(h);
      expect(h.present.exterieurs.some((x) => x.id === chene)).toBe(false);
      expect(M.sauvageDe(h.present, sauvage.s.id)).toBeUndefined();
      expect(S.quantiteDe(h.present, 'bois')).toBe(bois);
    }
    h = M.refaire(M.refaire(h));
    expect(h.present.exterieurs.map((x) => x.type)).toEqual(['buisson']);
    verifierComptes(h.present);
  });

  it('un arbre planté donne des branches comme un arbre sauvage : il s’épuise, puis se regarnit', () => {
    const { e: e0, d } = avec();
    let e = pret(ok(M.poserExterieur(e0, { type: 'bouleau', point: { x: d.x + 24, y: d.y + 15 } })).etat);
    const arbre = e.exterieurs[0]!;
    const menu = (x: EtatJeu) => S.actionsSur(x, { exterieurId: arbre.id });
    const sauvage = S.actionsSur(e, { sauvageId: proches(e, 'arbre', 1)[0]!.id });
    expect(menu(e).map((x) => x.nom)).toEqual(['Couper', 'Ramasser des branches']);
    expect(sauvage.map((x) => x.nom)).toEqual(['Couper', 'Ramasser des branches']);
    const branches = menu(e)[1]!;
    expect(branches).toMatchObject({ possible: true, donne: sauvage[1]!.donne, heures: sauvage[1]!.heures });
    expect(S.aRamasserAuPied(e, S.commeSauvage(e, arbre)!)).toMatchObject({ ressource: 'bois', part: 1 });
    e = ok(S.ordonner(e, S.ID_JOUEUR, branches.demande)).etat;
    expect(menu(e)[1]!.tacheId).toBeDefined();
    // Redemandé, c'est le même travail.
    expect(ok(S.ordonner(e, S.ID_JOUEUR, branches.demande)).etat.simulation!.taches).toHaveLength(1);
    for (let i = 0; i < 48 && e.simulation!.taches.length; i++) e = S.avancer(e, 1);
    expect(e.simulation!.ramasses).toMatchObject([{ ressource: 'bois', exterieurId: arbre.id, pris: 4 }]);
    expect(menu(e)[1]).toMatchObject({ possible: false, revient: expect.any(Number) });
    expect(S.aRamasserAuPied(e, S.commeSauvage(e, arbre)!)!.part).toBe(0);
    const relu = M.deserialiser(M.serialiser(e));
    expect(relu.ok && relu.etat.simulation!.ramasses).toEqual(e.simulation!.ramasses);
    e = jours(e, 5);
    expect(menu(e)[1]!.possible).toBe(true);
    verifierComptes(e);
  });
  it('pas de branches d’un arbre en chantier, ni d’un fruitier trop jeune ; un rocher posé donne ses pierres', () => {
    const { e: e0, d } = avec();
    const plante = ok(M.poserExterieur(e0, { type: 'sapin', point: { x: d.x + 24, y: d.y + 15 } })).etat;
    expect(S.actionsSur(S.avancer(plante, 0.1), { exterieurId: plante.exterieurs[0]!.id }).map((x) => x.id)).not.toContain('ramasser');
    let e = pret(ok(M.poserExterieur(e0, { type: 'pommier', point: { x: d.x + 24, y: d.y + 15 } })).etat);
    e = pret(ok(M.poserExterieur(e, { type: 'rocher', point: { x: d.x + 30, y: d.y + 15 } })).etat);
    const [pommier, rocher] = e.exterieurs.map((x) => x.id);
    e = S.avancer(e, 1);
    expect(S.actionsSur(e, { exterieurId: pommier! }).map((x) => x.id)).toEqual(['couper']);
    expect(S.actionsSur(e, { exterieurId: rocher! }).map((x) => x.nom)).toEqual(['Ramasser des pierres']);
    const vieux = { ...e, simulation: { ...e.simulation!, pas: e.simulation!.pas + 49 * 1440 } };
    expect(S.actionsSur(vieux, { exterieurId: pommier! }).map((x) => x.id)).toContain('ramasser');
  });

  it('un buisson planté donne ses baies un an après, comme un buisson sauvage ; d’ici là, le menu dit dans combien de jours', () => {
    const { e: e0, d } = avec();
    const plante = ok(M.poserExterieur(e0, { type: 'buisson', point: { x: d.x + 24, y: d.y + 15 } })).etat;
    const { id } = plante.exterieurs[0]!;
    const menu = (x: EtatJeu) => S.actionsSur(x, { exterieurId: id });
    // Encore à planter : rien.
    expect(menu(plante)).toEqual([]);
    const e = S.avancer(pret(plante), 1);
    expect(menu(e)).toMatchObject([{ id: 'ramasser', nom: 'Ramasser des baies', possible: false, revient: 48, raison: 'Ce buisson est encore jeune : ses premières baies viendront dans 48 jours.' }]);
    expect(S.commeSauvage(e, e.exterieurs[0]!)).toBeNull();
    expect(refus(S.ordonner(e, S.ID_JOUEUR, menu(e)[0]!.demande))).toMatch(/rien à ramasser|On ne trouve pas/);
    const vieillir = (x: EtatJeu, n: number): EtatJeu => ({ ...x, horloge: { ...x.horloge, jour: 60 }, simulation: { ...x.simulation!, pas: x.simulation!.pas + n * 1440 } });
    expect(menu(vieillir(e, 47))[0]).toMatchObject({ possible: false, revient: 1, raison: expect.stringMatching(/dans 1 jour\.$/) });
    // Un an : les mêmes baies, le même temps, au même menu qu'un sauvage (l'été).
    const vieux = vieillir(e, 48);
    const sauvage = S.actionsSur(vieux, { sauvageId: proches(vieux, 'buisson', 1)[0]!.id })[0]!;
    expect(menu(vieux)).toMatchObject([{ nom: 'Ramasser des baies', possible: true, donne: sauvage.donne, heures: sauvage.heures }]);
    expect(S.aRamasserAuPied(vieux, S.commeSauvage(vieux, vieux.exterieurs[0]!)!)).toMatchObject({ ressource: 'fruits', part: 1 });
    const relu = M.deserialiser(M.serialiser(vieux));
    expect(relu.ok && relu.etat.simulation!.fruitiers).toEqual(vieux.simulation!.fruitiers);
    // Le sauvage n'a pas changé, et le buisson arraché s'oublie.
    expect(S.avancer(ok(M.supprimerExterieur(vieux, id)).etat, 12).simulation!.fruitiers).toEqual([]);
  });

  it('un rocher donne de la pierre, ou change de place', () => {
    const r = designerProche(avec().e, 'rocher', 'enlever_rocher');
    const casse = jours(r.e, 12);
    expect(M.sauvageDe(casse, r.s.id)).toBeUndefined();
    expect(S.quantiteDe(casse, 'pierre')).toBeGreaterThan(0);
    const { x, y } = M.carteDe(r.e)!.depart;
    const vers = { x: x + 30.5, y: y + 30.5 };
    const bouge = jours(ok(S.designer(r.e, { genre: 'deplacer_rocher', sauvageId: r.s.id, vers })).etat, 14);
    expect(bouge.simulation!.taches).toEqual([]);
    expect(M.sauvageDe(bouge, r.s.id)).toMatchObject(vers);
    expect(bouge.simulation!.bilan.recolte.pierre).toBeUndefined();
    refus(S.designer(r.e, { genre: 'deplacer_rocher', sauvageId: r.s.id, vers: { x: x - 90, y } }));
  });

  it('refuse ce qui n’est pas chez soi, et ce qui n’existe plus', () => {
    const { e } = avec();
    expect(refus(S.designer(e, { genre: 'abattre', sauvageId: proches(e, 'arbre', 60).find((s) => !M.estAMoi(e, s.x, s.y))!.id }))).toMatch(/pas sur ton terrain/);
    refus(S.designer(e, { genre: 'abattre', sauvageId: 's:0:0:999' }));
    refus(S.annulerTache(e, 'tache-99'));
    refus(S.designerZone(e, 'abattre', rect(0, 0, 3, 3)));
    refus(S.creerChamp(e, rect(0, 0, 5, 5), 'ble'));
    expect(refus(S.depenser(e, { bois: 1000 }))).toBe('Il manque le bois : 43 sur 1000.');
    expect(S.designer(M.etatInitial(), { genre: 'abattre', sauvageId: 's:0:0:0' }).ok).toBe(false);
  });

  it('une zone peinte désigne tous ses arbres ; les priorités et les arrêts comptent', () => {
    let { e } = avec();
    const arbres = proches(e, 'arbre', 3);
    for (const s of arbres) e = rallier(e, s);
    const r = ok(S.designerZone(e, 'abattre', arbres.map((s) => ({ x: Math.floor(s.x), y: Math.floor(s.y) }))));
    expect(r.nombre).toBe(3);
    const loin = r.etat.simulation!.taches[2]!;
    e = ok(S.prioriser(r.etat, loin.id, 3)).etat;
    expect(S.avancer(e, 0.5).simulation!.personnes[0]!.activite.cle).toBe(`t:${loin.id}`);
    const arret = jours(ok(S.reglerImportance(e, 'abattre', 0)).etat, 2);
    expect(arret.simulation!.taches).toHaveLength(3);
    expect(S.tachesMarquees(arret)[0]!.raison).toMatch(/arrêté/);
  });

  it('sans outil ni bois, l’arbre attend et la raison est dite ; avec deux bûches, on taille un outil', () => {
    const { e, s, tacheId } = designerProche(avec().e, 'arbre', 'abattre');
    const nu = jours(ok(S.depenser(e, { outils: 3, bois: 43 })).etat, 1);
    expect(nu.simulation!.taches.map((t) => t.id)).toEqual([tacheId]);
    expect(phrases(nu).some((x) => /^Il faut un outil/.test(x))).toBe(true);
    const bois = jours(ok(S.depenser(e, { outils: 3 })).etat, 3);
    expect(M.sauvageDe(bois, s.id)).toBeUndefined();
    expect(bois.simulation!.outillage.fortune).toBe(1);
    expect(bois.simulation!.bilan.fabrique.outils).toBe(1);
    verifierComptes(bois);
  });

  it('un outil s’use puis casse', () => {
    const { e } = designerProche(avec().e, 'arbre', 'abattre');
    const use = { ...e, simulation: { ...e.simulation!, outillage: { ...e.simulation!.outillage, usureFer: 199.5 } } };
    const apres = jours(use, 1);
    expect(S.quantiteDe(apres, 'outils')).toBe(2);
    expect(apres.simulation!.bilan.use.outils).toBe(1);
    verifierComptes(apres);
  });
});

describe('cultiver', () => {
  it('des graines au panier de légumes, tout seul une fois le champ tracé', () => {
    let { e, d } = avec();
    e = ok(S.designer(e, { genre: 'glaner', ressource: 'graines_plants', point: { x: d.x + 20, y: d.y + 25 }, quantite: 3 })).etat;
    e = ok(S.creerChamp(e, rect(d.x + 12, d.y + 24, 6, 6), 'legumes')).etat;
    const phases = new Set<string>();
    for (let j = 0; j < 16; j++) {
      e = jours(e, 1);
      phases.add(S.champs(e)[0]!.phase);
      verifierComptes(e);
    }
    expect([...phases]).toContain('pousse');
    expect(e.simulation!.bilan.recolte.legumes).toBeGreaterThan(9);
  });

  it('en automne, il est trop tard : blé et légumes attendent le printemps, et les graines sont gardées', () => {
    let { e, d } = avec();
    e = ok(M.reglerJour(e, 28)).etat;
    e = ok(S.designer(e, { genre: 'glaner', ressource: 'graines_plants', point: { x: d.x + 20, y: d.y + 25 }, quantite: 4 })).etat;
    e = ok(S.creerChamp(e, rect(d.x + 12, d.y + 24, 5, 5), 'ble')).etat;
    e = ok(S.creerChamp(e, rect(d.x + 24, d.y + 24, 5, 5), 'legumes')).etat;
    e = jours(e, 14);
    expect(S.champs(e).map((c) => c.phase)).toEqual(['friche', 'friche']);
    expect(e.simulation!.bilan.utilise.graines_plants).toBeUndefined();
    // Trois jours avant la belle saison, on prépare la terre ; puis on sème.
    e = jours(e, 12);
    expect(S.champs(e).map((c) => c.phase)).toContain('pousse');
    refus(S.changerCulture(e, S.champs(e).find((c) => c.phase === 'pousse')!.id, S.champs(e).find((c) => c.phase === 'pousse')!.culture === 'ble' ? 'legumes' : 'ble'));
  });

  it('un potager posé se cultive ; enlevé, il s’en va', () => {
    let { e, d } = avec();
    e = S.avancer(pret(ok(M.poserExterieur(e, { type: 'potager', point: { x: d.x + 15, y: d.y + 15 } })).etat), 1);
    const [c] = S.champs(e);
    expect(c!.exterieurId).toBe(e.exterieurs[0]!.id);
    refus(S.supprimerChamp(e, c!.id));
    e = S.avancer(ok(M.supprimerExterieur(e, c!.exterieurId!)).etat, 1);
    expect(S.champs(e)).toEqual([]);
    verifierComptes(e);
  });

  it('un pommier donne ses fruits en automne, une fois installé depuis un an', () => {
    let { e, d } = avec();
    e = S.avancer(pret(ok(M.poserExterieur(e, { type: 'pommier', point: { x: d.x + 15, y: d.y + 15 } })).etat), 1);
    expect(jours(ok(M.reglerJour(e, 28)).etat, 2).simulation!.bilan.recolte.fruits).toBeUndefined();
    const vieux = { ...e, simulation: { ...e.simulation!, pas: 60 * 1440 } };
    expect(jours(ok(M.reglerJour(vieux, 76)).etat, 6).simulation!.bilan.recolte.fruits).toBe(3);
  });

  it('une maison bâtie sur un champ en prend la place', () => {
    let { e, d } = avec();
    e = ok(S.creerChamp(e, rect(d.x + 10, d.y + 10, 8, 8), 'ble')).etat;
    e = S.avancer(ok(tracerPiece(e, { x: d.x + 10, y: d.y + 10 }, { x: d.x + 14, y: d.y + 14 })).etat, 0.1);
    // Tant que les murs ne sont pas levés, on le cultive encore.
    expect(S.champs(e)[0]!.cases).toHaveLength(64);
    expect(S.champs(S.avancer(pret(e), 0.1))[0]!.cases).toHaveLength(48);
  });
});

describe('vivre', { timeout: 60000 }, () => {
  const cabane = (e: EtatJeu, d: { x: number; y: number }): EtatJeu => {
    e = ok(tracerPiece(e, { x: d.x + 24, y: d.y + 6 }, { x: d.x + 28, y: d.y + 10 })).etat;
    e = ok(M.poserOuvertureAuPoint(e, 'porte', { x: d.x + 26, y: d.y + 10 }, 1)).etat;
    e = ok(M.poserMeuble(e, { type: 'paillasse', point: { x: d.x + 25, y: d.y + 7.5 } })).etat;
    return pret(ok(M.poserMeuble(e, { type: 'foyer', point: { x: d.x + 27, y: d.y + 7.5 } })).etat);
  };
  it('dort dans son lit, garnit le feu en hiver, ouvre la porte et la referme', () => {
    let { e, d } = avec();
    e = cabane(ok(M.reglerJour(e, 40)).etat, d);
    const porte = e.maisons[0]!.ouvertures[0]!.id;
    let [lit, ouverte, oubliee] = [0, 0, 0];
    for (let i = 0; i < 60 * 24 * 4; i++) {
      e = S.avancer(e, 1 / 60);
      const p = e.simulation!.personnes[0]!;
      if (e.portes?.[porte]?.ouverte) ouverte++;
      if (e.portes?.[porte]?.ouverte && p.passage !== porte) oubliee++;
      const [g] = S.gens(e);
      if (g!.pose === 'dort' && g!.meubleId === e.meubles[0]!.id) lit++;
    }
    expect(lit).toBeGreaterThan(60 * 20);
    expect(ouverte).toBeGreaterThan(4);
    expect(ouverte).toBeLessThan(400);
    expect(oubliee).toBe(0);
    expect(e.simulation!.bilan.brule.bois).toBeGreaterThan(1);
    expect(e.simulation!.personnes[0]!.sante).toBeGreaterThan(0.7);
    expect(e.simulation!.personnes[0]!.besoins.froid).toBeLessThan(0.8);
    verifierComptes(e);
  });
  it('sans feu, une porte restée ouverte refroidit la nuit', () => {
    const { e, d } = avec();
    const nuit = (ouverte: boolean): number => {
      const base = cabane(ok(M.reglerJour(e, 42)).etat, d);
      const id = base.maisons[0]!.ouvertures[0]!.id;
      let x = S.avancer(ok(S.depenser(base, { bois: 43 })).etat, 14);
      const dort = x.simulation!.personnes[0]!;
      expect(M.pieceSous(x, dort)).not.toBeNull();
      x = { ...x, simulation: { ...x.simulation!, personnes: [{ ...dort, besoins: { ...dort.besoins, froid: 0.1 } }] } };
      if (ouverte) x = ok(M.ouvrirBattant(ok(M.debarrerPorte(x, id)).etat, id)).etat;
      return S.avancer(x, 3).simulation!.personnes[0]!.besoins.froid;
    };
    expect(nuit(true)).toBeGreaterThan(nuit(false));
  });
  it('les volets touchés à la main reprennent leur habitude au matin', () => {
    const f = { ...avec().e, volets: { 'ouverture-1': 'ouvert' as const } };
    expect(S.avancer(f, 5).volets).toBeDefined();
    expect(S.avancer(f, 24).volets).toBeUndefined();
  });
  it('enfermé sans porte : on le dit, et une porte le délivre', () => {
    let { e } = avec();
    const p = e.simulation!.personnes[0]!;
    e = pret(ok(tracerPiece(e, { x: p.x - 2.2, y: p.y - 2.2 }, { x: p.x + 2.2, y: p.y + 2.2 })).etat);
    e = S.avancer(designerProche(e, 'arbre', 'abattre').e, 3);
    expect(phrases(e).some((x) => /^Tu es enfermé/.test(x))).toBe(true);
    const h = e.maisons[0]!;
    e = ok(M.poserOuverture(e, { type: 'porte', maisonId: h.id, pieceId: h.pieces[0]!.id, cote: 0, ou: 0.5 })).etat;
    e = S.avancer(e, 3);
    expect(M.pieceSous(e, e.simulation!.personnes[0]!)).toBeNull();
  });
  it('un objet posé sur quelqu’un le pousse à côté', () => {
    let { e } = avec();
    const p = e.simulation!.personnes[0]!;
    e = S.avancer(pret(ok(M.poserExterieur(e, { type: 'grenier_pilotis', point: { x: p.x, y: p.y } })).etat), 0.1);
    const q = e.simulation!.personnes[0]!;
    expect(Math.hypot(q.x - p.x, q.y - p.y)).toBeGreaterThan(0.5);
  });
});

describe('les données', () => {
  it('chaque réserve du catalogue a son nom dans les phrases', () => {
    const reserves = [...Object.keys(MEUBLES).filter((id) => MEUBLES[id]!.categorie !== 'cuisson'), ...Object.keys(MOBILIER)].filter((id) => S.capaciteDe(id));
    expect(Object.keys(RESERVES_ARTICLE).sort()).toEqual(reserves.sort());
  });
  it('l’état reçu n’est jamais modifié', () => {
    const { e } = designerProche(avec().e, 'arbre', 'abattre');
    geler(e.simulation);
    geler(e.exterieurs);
    geler(e.carte!.sauvages);
    expect(() => jours(e, 3)).not.toThrow();
  });
});
