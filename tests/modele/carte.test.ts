import { describe, expect, it, vi } from 'vitest';

// Aucune route au catalogue pour l'instant : une fiche factice suffit à la règle.
vi.mock('../../src/donnees/exterieur', async (original) => {
  const vrai = await original<typeof import('../../src/donnees/exterieur')>();
  return { ...vrai, ficheExterieur: (id: string) => (id === 'route_essai' ? { ...vrai.EXTERIEUR.haie, categorie: 'route', largeur: 2 } : vrai.ficheExterieur(id)) };
});

import { COTE_DEPART } from '../../src/carte/contrat';
import type { EtatJeu } from '../../src/jeu/contrat';
import {
  type Case, PLANS, PONT_MAX, agrandirTerrain, animauxDuBloc, annuler, avancer, blocsVisibles, boiteTerrain, brancherCarte, carteDe, casesDuPinceau, climatDe, contourNature, creerHistorique,   creerTraceObjet, deplacerExterieur, deplacerMaison, deplacerMeuble, debroussailler, deplacerSauvage, deplacerTrace, deserialiser, devisDebroussaillage, devisTerrain, enleverSauvage, enregistrerPlan, estAMoi, estBuisson, estDecouvert, etatInitial,
  jourDe, lieuxDecouverts, magasinCarte, magasinPartie, modeDe, natureSous, nouvellePartieCarte, poserExterieur, poserMeuble, poserPlan, pousser, prixCase, prixZone, refaire, reglerJour, reglerVitesse, rendreTerrain,
  sauvageDe, sauvagesDuBloc, serialiser, supportMemoire, surfaceTerrain, mettreEnMurs,
} from '../../src/modele';
import { coderMasque, contientPlage, decoderMasque, morceaux, nombreCases } from '../../src/modele/masque';
import { rayonSauvage } from '../../src/modele/monde';
import { RIVIERE, brancher, climat, generateur } from './fausse-carte';
import { avecPieces, geler, maison, monde, ok, p, refus, tracerPiece } from './outils';

brancher();
const neuve = (graine = 5): EtatJeu => geler(nouvellePartieCarte({ taille: 'petite', graine }));
const D = { x: 80, y: 80 };
/** Point relatif au coin du terrain de départ. */
const d = (x: number, y: number) => p(D.x + x, D.y + y);
const rect = (x: number, y: number, l: number, h: number): Case[] => Array.from({ length: l * h }, (_, i) => ({ x: D.x + x + (i % l), y: D.y + y + Math.floor(i / l) }));
const agrandir = (e: EtatJeu, ...r: [number, number, number, number][]): EtatJeu => r.reduce((s, q) => ok(agrandirTerrain(s, rect(...q))).etat, e);
const solEn = (e: EtatJeu, c: Case) => generateur.solEn(carteDe(e)!, c.x, c.y);
/** Un endroit du départ sans aucun sauvage à `r` mètres. */
const degage = (e: EtatJeu, r: number) => {
  const tous = blocsVisibles(e, { x0: 0, y0: 0, x1: 200, y1: 200 }).flatMap(({ bx, by }) => sauvagesDuBloc(e, bx, by));
  for (let y = r; y < 40 - r; y++) for (let x = r; x < 40 - r; x++) if (tous.every((s) => Math.max(Math.abs(s.x - D.x - x), Math.abs(s.y - D.y - y)) > r + 1)) return d(x, y);
  throw new Error('rien de dégagé');
};

describe('deux sortes de partie', () => {
  it('l’Atelier n’a ni carte, ni calendrier, ni limite de propriété', () => {
    const e = etatInitial();
    expect([modeDe(e), carteDe(e), surfaceTerrain(e), estAMoi(e, 3, 3), estDecouvert(e, 3, 3)]).toEqual(['atelier', null, 400, true, true]);
    expect(e.carte).toBeUndefined();
    refus(agrandirTerrain(e, [{ x: 1, y: 1 }]));
    refus(rendreTerrain(e, [{ x: 1, y: 1 }]));
    expect(natureSous(e, p(3, 3), { tolerance: 1 })).toEqual([]);
  });
  it('la carte commence avec 40 × 40 m, au jour 0, et ne garde que la graine', () => {
    const e = neuve();
    expect(modeDe(e)).toBe('carte');
    expect(e.terrain).toEqual({ largeur: 200, hauteur: 200, graine: 5 });
    expect(surfaceTerrain(e)).toBe(COTE_DEPART ** 2);
    expect(boiteTerrain(e)).toEqual({ x0: 80, y0: 80, x1: 120, y1: 120 });
    expect(e.carte!.sauvages).toEqual([]);
    expect(serialiser(e).length).toBeLessThan(1500);
    expect(carteDe(e)).toBe(carteDe(ok(reglerJour(e, 3)).etat));
  });
});

describe('agrandir et rendre son terrain', () => {
  it('case par case, de proche en proche', () => {
    const e = neuve();
    const r = ok(agrandirTerrain(e, [{ x: 120, y: 90 }, { x: 121, y: 90 }]));
    expect(surfaceTerrain(r.etat)).toBe(1602);
    expect(r.avis).toBeUndefined();
    expect(r.etat.carte!.possede.lignes[91]).toBe(e.carte!.possede.lignes[91]);
    expect(ok(agrandirTerrain(e, rect(3, 3, 5, 5))).etat).toBe(e);
    expect(ok(agrandirTerrain(e, [])).etat).toBe(e);
  });
  it('laisse l’eau, la montagne et ce qui ne touche pas', () => {
    const e = neuve();
    expect(refus(agrandirTerrain(e, rect(42, 5, 1, 1))).raison).toContain('proche');
    expect(refus(agrandirTerrain(e, rect(5, 60, 1, 1))).raison).toContain('proche');
    const r = ok(agrandirTerrain(e, rect(40, 5, 8, 2)));
    expect(surfaceTerrain(r.etat)).toBe(1600 + 8);
    expect(r).toMatchObject({ avis: 'On ne peut pas acheter l’eau ni la montagne.', zone: { length: 4 } });
    // Un coin ne suffit pas.
    refus(agrandirTerrain(e, [{ x: 120, y: 120 }]));
    refus(agrandirTerrain(e, [{ x: -4, y: 2 }, { x: NaN, y: 2 }].concat([{ x: 5, y: 5 }])));
  });
  it('le devis annonce les cases et le prix, sans rien changer', () => {
    const e = neuve();
    const v = devisTerrain(e, [...rect(40, 5, 8, 2), ...rect(39, 5, 1, 1)]);
    expect([v.acceptees.length, v.refusees.length]).toEqual([8, 8]);
    expect(v.prix).toBe(Math.round(v.acceptees.reduce((s, c) => s + prixCase(e, c.x, c.y), 0)));
    // L'échelle validée : un jardin de 10 × 10 m près du départ vaut quelques centaines de pièces.
    const jardin = prixZone(e, rect(5, 40, 10, 10));
    expect(Number.isInteger(jardin)).toBe(true);
    expect(jardin).toBeGreaterThan(200);
    expect(jardin).toBeLessThan(450);
    expect(prixZone(e, rect(5, 40, 1, 1))).toBeGreaterThanOrEqual(1);
    // Plaine et forêt voisines : l'écart ne se perd pas dans l'arrondi.
    const parSol = new Map(rect(0, 60, 40, 20).map((c) => [solEn(e, c), prixCase(e, c.x, c.y)]));
    expect(parSol.get('plaine')!).toBeGreaterThan(parSol.get('foret')! * 1.2);
    expect(v.prix).toBeGreaterThan(0);
    expect(prixZone(e, rect(0, 0, 5, 5))).toBe(0);
    expect(prixCase(e, D.x + RIVIERE.x, D.y)).toBe(0);
    expect(prixCase(e, D.x + 43, D.y + 20)).toBeGreaterThan(prixCase(e, D.x + 20, D.y + 100));
    expect(prixCase(etatInitial(), 1, 1)).toBe(0);
  });
  it('rendre : ni couper en deux, ni tout, ni sous quelque chose', () => {
    let e = agrandir(neuve(), [40, 5, 4, 1]);
    expect(refus(rendreTerrain(e, rect(41, 5, 1, 1))).raison).toContain('morceaux');
    expect(surfaceTerrain(ok(rendreTerrain(e, rect(42, 5, 2, 1))).etat)).toBe(1602);
    refus(rendreTerrain(e, rect(0, 0, 44, 40)));
    expect(ok(rendreTerrain(e, rect(60, 5, 2, 1))).etat).toBe(e);
    const q = degage(e, 3);
    const c = { x: Math.floor(q.x), y: Math.floor(q.y) };
    const bande = Array.from({ length: c.y - D.y + 1 }, (_, i) => ({ x: c.x, y: D.y + i }));
    for (const r of [
      tracerPiece(e, p(q.x - 2, q.y - 2), p(q.x + 2, q.y + 2)), poserExterieur(e, { type: 'buisson', point: q }), poserMeuble(e, { type: 'banc', point: q }),
      creerTraceObjet(e, { type: 'cloture_piquets', points: [p(q.x - 2, q.y + 0.5), p(q.x + 2, q.y + 0.5)] }),
    ]) expect(refus(rendreTerrain(ok(r).etat, bande)).raison).toBe('Quelque chose est posé sur cette partie du terrain.');
    e = ok(rendreTerrain(e, bande)).etat;
    expect(surfaceTerrain(e)).toBe(1604 - bande.length);
  });
  it('le pinceau donne les cases sous le doigt', () => {
    const e = neuve();
    expect(casesDuPinceau(e, [p(5.5, 5.5)], 0.5)).toEqual([{ x: 5, y: 5 }]);
    const trait = casesDuPinceau(e, [p(119.5, 90.5), p(125.5, 90.5)], 0.5);
    expect(trait.map((c) => c.x)).toEqual([119, 120, 121, 122, 123, 124, 125]);
    expect(casesDuPinceau(e, [p(0, 0)], 3).every((c) => c.x >= 0 && c.y >= 0)).toBe(true);
    expect(casesDuPinceau(e, [p(50, 50)], 2).length).toBeGreaterThan(9);
  });
  it('sur la grande carte, cent agrandissements ne recopient pas un million de cases', () => {
    let e = nouvellePartieCarte({ taille: 'grande', graine: 1 });
    let h = creerHistorique(e);
    for (let i = 0; i < 100; i++) h = pousser(h, (e = ok(agrandirTerrain(e, Array.from({ length: 12 }, (_, k) => ({ x: 480 + k, y: 520 + i })))).etat));
    expect(h.passe).toHaveLength(100);
    const uniques = new Set(h.passe.flatMap((x) => x.carte!.possede.lignes));
    expect([...uniques].reduce((s, l) => s + l.length, 0)).toBeLessThan(1000);
  });
});

describe('brouillard', () => {
  it('se dissipe à 60 m autour de chez soi, et ne revient pas', () => {
    const e = neuve();
    expect(estDecouvert(e, 100, 100)).toBe(true);
    expect(estDecouvert(e, 100, 175)).toBe(true);
    expect(estDecouvert(e, 100, 190)).toBe(false);
    expect(lieuxDecouverts(e).map((l) => l.id)).toEqual(['l:0']);
    const f = agrandir(e, [0, 40, 5, 14]);
    expect(estDecouvert(f, 82, 190)).toBe(true);
    const h = annuler(pousser(creerHistorique(e), f));
    expect(h.present.carte!.possede).toBe(e.carte!.possede);
    expect(estDecouvert(h.present, 82, 190)).toBe(true);
    expect(refaire(h).present.carte).toEqual(f.carte);
    expect(estDecouvert(ok(rendreTerrain(f, rect(0, 40, 5, 14))).etat, 82, 190)).toBe(true);
  });
});

describe('chez soi, et pas ailleurs', () => {
  it('bâtir : la pièce s’arrête à la limite, ou se refuse', () => {
    const e = neuve();
    const q = degage(e, 4);
    ok(tracerPiece(e, p(q.x - 3, q.y - 3), p(q.x + 3, q.y + 3)));
    const hors = refus(tracerPiece(e, d(10, 45), d(15, 50)));
    expect(hors.raison).toBe('La pièce sort de ton terrain.');
    expect(hors.zone).toHaveLength(4);
    // Une maison poussée vers la limite s'y arrête.
    const m = ok(tracerPiece(e, p(q.x - 2, q.y - 2), p(q.x + 2, q.y + 2))).etat;
    const r = ok(deplacerMaison(m, maison(m).id, p(0, 60)));
    expect(r.bloque).toBe(true);
    expect(Math.max(...monde(r.etat).map((v) => v.y))).toBeLessThanOrEqual(120 + 1e-6);
  });
  it('un terrain de forme libre : la pièce suit les vraies cases', () => {
    const e = agrandir(neuve(), [40, 10, 4, 6]);
    const dedans = tracerPiece(e, d(40.2, 10.5), d(43.5, 14.5));
    if (!dedans.ok) expect(dedans.raison).toContain('chapitre');
    expect(refus(tracerPiece(e, d(41, 8), d(43, 12), { angle: 0.1 })).raison).toBe('La pièce sort de ton terrain.');
  });
  it('planter, meubler, clôturer', () => {
    const e = neuve();
    for (const r of [poserExterieur(e, { type: 'chene', point: d(20, 50) }), poserExterieur(e, { type: 'petite_serre', point: d(20, 40) }), poserMeuble(e, { type: 'banc', point: d(20, 50) })]) {
      expect(refus(r).raison).toContain('sort de ton terrain');
    }
    expect(refus(creerTraceObjet(e, { type: 'haie', points: [d(20, 20), d(20, 50)] })).raison).toBe('Ce tracé sort de ton terrain.');
    const q = degage(e, 2);
    const b = ok(poserMeuble(e, { type: 'banc', point: q })).etat;
    expect(ok(deplacerMeuble(b, b.meubles[0]!.id, d(20, 60)))).toMatchObject({ bloque: true, etat: b });
    const o = ok(poserExterieur(e, { type: 'buisson', point: q })).etat;
    const pousse = ok(deplacerExterieur(o, o.exterieurs[0]!.id, p(q.x, 150)));
    expect(pousse.bloque).toBe(true);
    expect(pousse.etat.exterieurs[0]!.y).toBeLessThanOrEqual(120);
    // Une clôture le long de la limite, avec le tremblement du doigt.
    ok(creerTraceObjet(e, { type: 'cloture_piquets', points: Array.from({ length: 50 }, (_, i) => d(0.02 * (i % 3) - 0.02, 5 + i * 0.3)) }));
  });
});

describe('nature sauvage', () => {
  const e = agrandir(neuve(), [0, 40, 40, 30]);
  const chezMoi = blocsVisibles(e, { x0: 80, y0: 80, x1: 120, y1: 150 }).flatMap(({ bx, by }) => sauvagesDuBloc(e, bx, by)).filter((s) => s.x > 85 && s.x < 115 && s.y > 85 && s.y < 145);
  const un = (sorte: string, type?: string) => chezMoi.find((s) => s.sorte === sorte && (!type || s.type === type))!;
  it('gêne la construction, avec la phrase de l’étape 3', () => {
    for (const [sorte, mot] of [['arbre', 'bûcheron'], ['rocher', 'carriers']] as const) {
      const s = un(sorte);
      const r = refus(tracerPiece(e, p(s.x - 1.5, s.y - 1.5), p(s.x + 1.5, s.y + 1.5)));
      expect(r.raison).toMatch(/prochain chapitre|chevaucherait|lieu/);
      expect(refus(poserExterieur(e, { type: 'statue', point: s })).raison).toContain(mot);
      expect(refus(enleverSauvage(e, s.id)).raison).toContain(mot);
      expect(refus(deplacerSauvage(e, s.id, p(90, 90))).raison).toContain(mot);
      expect(natureSous(e, s, { tolerance: 0.5 })[0]).toEqual({ genre: 'sauvage', sauvageId: s.id });
      expect(contourNature(e, { genre: 'sauvage', sauvageId: s.id })!.points.length).toBeGreaterThan(8);
      expect(rayonSauvage(s)).toBeGreaterThan(0.2);
    }
    refus(enleverSauvage(e, 's:99:99:0'));
    refus(enleverSauvage(e, 'n’importe'));
  });
  it('un buisson gêne jusqu’à ce qu’on le débroussaille ; annulable et sauvegardé', () => {
    const b = un('buisson', 'buisson');
    const batir = (x: EtatJeu) => tracerPiece(x, p(b.x - 0.8, b.y - 1), p(b.x + 0.8, b.y + 1));
    expect(refus(poserExterieur(e, { type: 'statue', point: b })).raison).toBe('Un buisson gêne : débroussaille-le d’abord.');
    expect(refus(batir(e)).raison).toContain('gêne');
    const r = debroussailler(e, b.id);
    const f = ok(r).etat;
    expect(r).toMatchObject({ devis: { buissons: 1, materiaux: { outils: 1 }, jours: 0.05 } });
    expect(f.carte!.sauvages).toEqual([{ id: b.id }]);
    expect(natureSous(f, b, { tolerance: 0.2 })).not.toContainEqual({ genre: 'sauvage', sauvageId: b.id });
    const [bx, by] = [Math.floor(b.x / 32), Math.floor(b.y / 32)];
    expect(sauvagesDuBloc(f, bx, by).some((s) => s.id === b.id)).toBe(false);
    expect(sauvagesDuBloc(f, bx, by)).toBe(sauvagesDuBloc(f, bx, by));
    const encore = batir(f);
    if (!encore.ok) expect(encore.raison).not.toContain('Un buisson');
    ok(poserExterieur(f, { type: 'statue', point: b }));
    refus(debroussailler(f, b.id));
    const h = pousser(creerHistorique(e), f);
    expect(h.passe).toHaveLength(1);
    expect(sauvageDe(annuler(h).present, b.id)).toEqual(b);
    expect(sauvageDe(refaire(annuler(h)).present, b.id)).toBeUndefined();
    expect(deserialiser(serialiser(f))).toEqual({ ok: true, etat: f, reparations: [] });
    expect(ok(enleverSauvage(e, b.id)).etat.carte!.sauvages).toEqual([{ id: b.id }]);
    refus(deplacerSauvage(e, b.id, p(90, 90)));
  });
  it('une zone peinte : tous ses buissons, rien d’autre, et seulement chez soi', () => {
    const zone = [...rect(-10, 0, 60, 70)];
    const vises = blocsVisibles(e, { x0: 70, y0: 80, x1: 130, y1: 150 }).flatMap(({ bx, by }) => sauvagesDuBloc(e, bx, by)).filter((s) => estBuisson(s) && estAMoi(e, s.x, s.y));
    expect(vises.length).toBeGreaterThan(2);
    const r = debroussailler(e, zone);
    expect(new Set(ok(r).etat.carte!.sauvages.map((c) => c.id))).toEqual(new Set(vises.map((s) => s.id)));
    expect(devisDebroussaillage(e, zone)).toEqual({ buissons: vises.length, materiaux: { outils: 1 }, jours: expect.closeTo(vises.length * 0.05) });
    expect(refus(debroussailler(ok(r).etat, zone)).raison).toBe('Il n’y a pas de buisson à débroussailler ici.');
    expect(devisDebroussaillage(ok(r).etat, zone).buissons).toBe(0);
    refus(debroussailler(e, []));
    const ailleurs = blocsVisibles(e, { x0: 60, y0: 150, x1: 124, y1: 200 }).flatMap(({ bx, by }) => sauvagesDuBloc(e, bx, by)).find((s) => estBuisson(s) && !estAMoi(e, s.x, s.y))!;
    expect(refus(debroussailler(e, ailleurs.id)).raison).toBe('Ce buisson n’est pas sur ton terrain.');
    for (const sorte of ['arbre', 'rocher']) expect(refus(debroussailler(e, un(sorte).id)).raison).toContain('prochain chapitre');
    refus(debroussailler(etatInitial(), 's:0:0:0'));
  });
  it('une fougère ne gêne pas : elle disparaît sous la maison', () => {
    const f = un('buisson', 'fougere');
    ok(poserExterieur(e, { type: 'statue', point: f }));
    refus(debroussailler(e, f.id));
    const libre = ok(debroussailler(e, rect(0, 0, 40, 70))).etat;
    const r = tracerPiece(libre, p(f.x - 0.8, f.y - 1), p(f.x + 0.8, f.y + 1));
    if (r.ok) expect(sauvagesDuBloc(r.etat, Math.floor(f.x / 32), Math.floor(f.y / 32)).some((s) => s.id === f.id)).toBe(false);
    else expect(r.raison).toContain('prochain chapitre');
  });
  it('se recalcule toujours pareil ; ce que l’étape 3 enlèvera ou déplacera est déjà lu', () => {
    const s = un('arbre');
    const [bx, by] = [Math.floor(s.x / 32), Math.floor(s.y / 32)];
    expect(sauvagesDuBloc(e, bx, by)).toBe(sauvagesDuBloc(e, bx, by));
    const f: EtatJeu = { ...e, carte: { ...e.carte!, sauvages: [{ id: s.id }, { id: un('rocher').id, x: 3, y: 4 }] } };
    expect(sauvageDe(f, s.id)).toBeUndefined();
    expect(sauvagesDuBloc(f, bx, by).some((x) => x.id === s.id)).toBe(false);
    expect(sauvagesDuBloc(f, 0, 0).find((x) => x.id === un('rocher').id)).toMatchObject({ x: 3, y: 4 });
    expect(deserialiser(serialiser(f))).toEqual({ ok: true, etat: f, reparations: [] });
    expect(sauvagesDuBloc(e, -1, 0)).toEqual([]);
    expect(animauxDuBloc(e, 1, 1)).toHaveLength(1);
  });
  it('un lieu à découvrir se possède, mais on ne bâtit pas dessus', () => {
    expect(estAMoi(e, 100, 135)).toBe(true);
    expect(refus(tracerPiece(e, d(18, 53), d(22, 57))).raison).toBe('On ne bâtit pas sur un lieu à découvrir.');
    refus(poserExterieur(e, { type: 'buisson', point: d(20, 55) }));
    refus(creerTraceObjet(e, { type: 'haie', points: [d(10, 55), d(30, 55)] }));
    ok(creerTraceObjet(e, { type: 'route_essai', points: [d(10, 55), d(30, 55)] }));
    expect(natureSous(e, d(20, 55), { tolerance: 0.5 })[0]).toEqual({ genre: 'lieu', lieuId: 'l:0' });
    expect(contourNature(e, { genre: 'lieu', lieuId: 'l:0' })!.ferme).toBe(true);
  });
});

describe('routes et ponts', () => {
  // Une passerelle de terrain contourne la rivière ? Non : elle va de haut en bas. On possède donc la rive droite à la main.
  const base = agrandir(neuve(), [40, 0, 4, 40]);
  const rives: EtatJeu = {
    ...base,
    carte: { ...base.carte!, possede: { ...base.carte!.possede, lignes: base.carte!.possede.lignes.map((l, y) => (y >= 80 && y < 120 ? [...l, 132, 150] : l)) } },
  };
  const route = (e: EtatJeu, ...points: ReturnType<typeof p>[]) => creerTraceObjet(e, { type: 'route_essai', points });
  it('une route qui enjambe l’eau entre deux rives à soi a son pont', () => {
    const r = ok(route(rives, d(30, 20), d(60, 20))).etat;
    const { ponts } = r.traces[0]!;
    expect(ponts).toHaveLength(1);
    expect(ponts![0]!.debut).toBeGreaterThan(13);
    expect(ponts![0]!.debut).toBeLessThanOrEqual(14.4);
    expect(ponts![0]!.fin - ponts![0]!.debut).toBeGreaterThan(7);
    expect(ponts![0]!.fin - ponts![0]!.debut).toBeLessThan(8.6);
    const bouge = ok(deplacerTrace(r, r.traces[0]!.id, p(2, 0))).etat.traces[0]!;
    expect(bouge.ponts![0]!.debut).toBeCloseTo(ponts![0]!.debut - 2, 0);
    expect('ponts' in ok(route(rives, d(10, 20), d(30, 20))).etat.traces[0]!).toBe(false);
  });
  it('sinon elle se refuse : rive à autrui, eau sans arrivée, pont trop long, clôture', () => {
    const PONT = 'Un pont part d’une rive de ton terrain et arrive sur une autre.';
    expect(refus(route(base, d(30, 20), d(60, 20))).raison).toBe('La route sort de ton terrain.');
    expect(refus(route(base, d(30, 20), d(48, 20))).raison).toBe(PONT);
    expect(refus(route(rives, d(48, 20), d(60, 20))).raison).toBe(PONT);
    refus(creerTraceObjet(rives, { type: 'haie', points: [d(30, 20), d(60, 20)] }));
    // En biais, la même rivière devient trop large.
    expect(refus(route(rives, d(43, 1), d(46, 2), d(49, 39), d(54, 39))).raison).toBe(`Ce pont serait trop long : ${PONT_MAX} m au plus.`);
  });
  it('en Atelier, une route n’a ni pont ni limite', () => {
    expect(ok(route(etatInitial(), p(2, 2), p(15, 2))).etat.traces[0]).not.toHaveProperty('ponts');
  });
});

describe('calendrier', () => {
  it('les jours passent, l’horloge garde ses vitesses', () => {
    let e = neuve();
    expect(jourDe(e)).toBeCloseTo(10 / 24);
    e = avancer(e, 240);
    expect(e.horloge.jour).toBe(1);
    expect(e.horloge.heure).toBeCloseTo(10);
    e = avancer(ok(reglerVitesse(e, 3)).etat, 240);
    expect(jourDe(e)).toBeCloseTo(4 + 10 / 24);
    expect(climatDe(e).saison).toBe('printemps');
    expect(climatDe(ok(reglerJour(e, 40)).etat)).toMatchObject({ saison: 'hiver', jourDeSaison: 3, neige: 1 });
    const pause = ok(reglerVitesse(e, 0)).etat;
    expect(avancer(pause, 100)).toBe(pause);
    refus(reglerJour(e, -1));
  });
  it('mille petits pas ne perdent ni ne gagnent un jour', () => {
    let e = neuve();
    for (let i = 0; i < 1000; i++) e = avancer(e, 2.4);
    expect(jourDe(e)).toBeCloseTo(10 + 10 / 24, 6);
  });
  it('en Atelier : toujours l’été, pas de jours', () => {
    const e = avancer(etatInitial(), 1000);
    expect(e.horloge.jour).toBeUndefined();
    expect(jourDe(e)).toBe(0);
    expect(climatDe(e)).toMatchObject({ saison: 'ete', neige: 0, poids: { ete: 1 } });
    refus(reglerJour(e, 3));
  });
});

describe('un plan de l’Atelier posé sur la carte', () => {
  it('se pose chez soi avec ses meubles, se refuse ailleurs', () => {
    let atelier = avecPieces([2, 2, 7, 6]);
    atelier = ok(poserMeuble(atelier, { type: 'coffre', point: p(4, 4) })).etat;
    const plans = enregistrerPlan([], atelier, 'maison-1', 'Chez moi');
    if (!plans.ok) throw new Error(plans.raison);
    const e = neuve();
    const r = ok(poserPlan(e, plans.plans[0]!, degage(e, 4))).etat;
    expect([r.maisons.length, r.meubles.length]).toEqual([1, 1]);
    expect(refus(poserPlan(e, plans.plans[0]!, d(20, 60))).raison).toBe('La pièce sort de ton terrain.');
    for (const plan of PLANS) refus(poserPlan(e, plan, d(41, 20)));
  });
});

describe('sauvegarde', () => {
  const complete = (): EtatJeu => {
    let e = agrandir(neuve(), [40, 5, 4, 9], [0, 40, 7, 3]);
    const q = degage(e, 4);
    e = ok(tracerPiece(e, p(q.x - 2, q.y - 2), p(q.x + 2, q.y + 2))).etat;
    e = ok(creerTraceObjet(e, { type: 'route_essai', points: [d(1, 1), d(1, 30)] })).etat;
    return avancer(e, 1000);
  };
  it('aller-retour exact, et le stockage sépare l’Atelier de la carte', async () => {
    const e = complete();
    expect(deserialiser(serialiser(e))).toEqual({ ok: true, etat: e, reparations: [] });
    const s = supportMemoire();
    const [atelier, carte] = [magasinPartie({ supports: [s] }), magasinCarte({ supports: [s] })];
    await Promise.all([atelier.sauverMaintenant(etatInitial(3)), carte.sauverMaintenant(e)]);
    expect((await atelier.charger()).valeur).toEqual(etatInitial(3));
    expect((await carte.charger()).valeur).toEqual(e);
  });
  it('une partie de l’étape 1 devient une partie « Atelier »', () => {
    const v1 = { ...JSON.parse(serialiser(avecPieces([2, 2, 7, 6]))), version: 1 };
    const r = deserialiser(JSON.stringify(v1));
    expect(r).toEqual({ ok: true, etat: mettreEnMurs(avecPieces([2, 2, 7, 6])), reparations: [] });
  });
  it('répare un terrain abîmé, refuse une carte inconnue, ne lève jamais d’erreur', () => {
    const brut = () => JSON.parse(serialiser(complete()));
    const lire = (f: (b: ReturnType<typeof brut>) => void) => {
      const b = brut();
      f(b);
      return deserialiser(JSON.stringify(b));
    };
    for (const possede of [null, 'x', [], [[200]], [[1, 5, 3], [199]], [[80], [40, 80, 120], [81]]]) {
      expect(lire((b) => { b.carte.possede = possede; })).toMatchObject({ ok: true, reparations: expect.arrayContaining(['Le terrain abîmé a été réparé.']) });
    }
    // Deux morceaux, dont un dans l'eau.
    const r = lire((b) => { b.carte.possede = [[80], [40, 80, 120, 124, 160], [80]]; });
    if (!r.ok) throw new Error(r.raison);
    expect(morceaux(r.etat.carte!.possede)).toHaveLength(1);
    expect(lire((b) => { b.carte.generateur = 0; }).ok).toBe(false);
    expect(lire((b) => { b.carte.taille = 'immense'; }).ok).toBe(false);
    const vide = lire((b) => { b.carte.decouvert = 7; b.carte.sauvages = [{ id: 'x' }, null]; b.horloge.jour = -3; });
    expect(vide).toMatchObject({ ok: true, etat: { horloge: { jour: 0 }, carte: { sauvages: [] } } });
  });
  it('sans générateur branché, la lecture s’explique au lieu de lever une erreur', () => {
    const texte = serialiser(neuve());
    brancherCarte(null as never, climat);
    expect(deserialiser(texte)).toMatchObject({ ok: false, raison: expect.stringMatching(/\.$/) });
    brancherCarte(generateur, climat);
    expect(deserialiser(texte).ok).toBe(true);
  });
});

it('masques : codage et plages', () => {
  const m = neuve().carte!.possede;
  expect(coderMasque(m)).toEqual([[80], [40, 80, 120], [80]]);
  expect(decoderMasque(coderMasque(m), 200, 200)).toEqual(m);
  expect(nombreCases(m)).toBe(1600);
  expect([contientPlage(m, 90, 80, 120), contientPlage(m, 90, 80, 121), contientPlage(m, 79, 80, 81)]).toEqual([true, false, false]);
});
