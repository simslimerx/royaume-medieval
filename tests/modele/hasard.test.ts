import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import { placerOuvertures } from '../../src/modele/plan';
import { type Alea, creerAlea } from '../../src/rendu/alea';
import { creerMaison } from '../../src/rendu/maison';
import { EXTERIEUR } from '../../src/donnees/exterieur';
import { MOBILIER } from '../../src/donnees/mobilier';
import { MEUBLES } from '../../src/donnees/meubles';
import { geler, p, verifierInvariants } from './outils';

type Commande = (e: EtatJeu, a: Alea) => M.ResultatDetaille | null;
const point = (a: Alea) => p(a.entre(-1, 21), a.entre(-1, 21));
const pas = (a: Alea, k = 3) => p(a.entre(-k, k), a.entre(-k, k));
const aimant = (a: Alea): M.OptionsAimant => ({ aimant: a.chance(0.7), distance: a.entre(0.1, 0.5) });
const surMaison = (f: (e: EtatJeu, a: Alea, m: EtatJeu['maisons'][number]) => M.ResultatDetaille | null): Commande => (e, a) => (e.maisons.length ? f(e, a, a.choix(e.maisons)) : null);
const surPiece = (f: (e: EtatJeu, a: Alea, m: string, q: string, n: number) => M.ResultatDetaille): Commande => surMaison((e, a, m) => {
  const q = a.choix(m.pieces);
  return f(e, a, m.id, q.id, q.contour.length);
});
const parmi = <T extends { id: string }>(l: (e: EtatJeu) => readonly T[], f: (e: EtatJeu, a: Alea, id: string) => M.ResultatDetaille): Commande => (e, a) => (l(e).length ? f(e, a, a.choix(l(e)).id) : null);
const poses = Object.entries({ ...EXTERIEUR, ...MOBILIER }).filter(([, f]) => f.mode === 'pose').map(([k]) => k);
const traces = Object.entries(EXTERIEUR).filter(([, f]) => f.mode === 'trace').map(([k]) => k);

const creer: Commande = (e, a) => {
  const d = point(a);
  const angle = M.angleDeTrace(e, d);
  const o = { ...aimant(a), angle };
  const u = M.aimanterPoint(e, d, o).point;
  return M.creerPiece(e, u, M.aimanterPoint(e, p(u.x + a.entre(-6, 6), u.y + a.entre(-6, 6)), o).point, { angle });
};
const COMMANDES: Record<string, Commande> = {
  creer, creer2: creer, creer3: creer,
  sommet: surPiece((e, a, m, q, n) => {
    const i = a.entier(0, n - 1);
    const c = M.contourCible(e, { genre: 'sommet', maisonId: m, pieceId: q, index: i })!.points[0]!;
    const d = pas(a, 2);
    return M.deplacerSommet(e, m, q, i, M.aimanterSommet(e, m, q, i, p(c.x + d.x, c.y + d.y), aimant(a)).point, { lie: a.chance(0.8), bloquer: a.chance(0.8) });
  }),
  arete: surPiece((e, a, m, q, n) => {
    const i = a.entier(0, n - 1);
    return M.deplacerArete(e, m, q, i, M.aimanterArete(e, m, q, i, a.entre(-3, 3), aimant(a)).distance, { lie: a.chance(0.8), bloquer: a.chance(0.8) });
  }),
  piece: surPiece((e, a, m, q) => M.deplacerPiece(e, m, q, M.aimanterDeplacement(e, { maisonId: m, pieceId: q }, pas(a, 5), aimant(a)).d)),
  maison: surMaison((e, a, m) => M.deplacerMaison(e, m.id, M.aimanterDeplacement(e, { maisonId: m.id }, pas(a, 6), aimant(a)).d)),
  tourner: surMaison((e, a, m) => M.tournerMaison(e, m.id, M.aimanterAngle(e, m.id, a.entre(-3, 3), { aimant: a.chance(0.5) }).delta)),
  tournerPiece: surPiece((e, a, m, q) => M.tournerPiece(e, m, q, a.entre(-1, 1))),
  couper: surPiece((e, a, m, q, n) => M.couperCoin(e, m, q, a.entier(0, n - 1), a.entre(0.1, 3))),
  detacher: surPiece((e, _a, m, q) => M.detacherPiece(e, m, q)),
  inserer: surPiece((e, a, m, q, n) => M.insererSommet(e, m, q, a.entier(0, n - 1), a.suivant())),
  oterSommet: surPiece((e, a, m, q, n) => M.supprimerSommet(e, m, q, a.entier(0, n - 1))),
  materiaux: surPiece((e, a, m, q) => M.changerPiece(e, m, q, { sol: a.choix(['bois', 'pierre', 'brique']), mur: a.choix(['bois', 'pierre']) })),
  toit: surMaison((e, a, m) => M.changerToit(e, m.id, a.choix(['chaume', 'tuiles', 'ardoise']))),
  ouvrir: surPiece((e, a, m, q, n) => M.poserOuverture(e, { type: a.choix(['porte', 'fenetre']), maisonId: m, pieceId: q, cote: a.entier(0, n - 1), ou: a.suivant() })),
  bougerOuverture: surMaison((e, a, m) => (m.ouvertures.length ? M.deplacerOuverture(e, m.id, a.choix(m.ouvertures).id, point(a)) : null)),
  largeur: surMaison((e, a, m) => (m.ouvertures.length ? M.changerOuverture(e, m.id, a.choix(m.ouvertures).id, { largeur: a.entre(0, 3) }) : null)),
  copierMaison: surMaison((e, a, m) => (e.maisons.length < 5 ? M.dupliquerMaison(e, m.id, a.chance(0.5) ? pas(a, 9) : undefined) : M.supprimerMaison(e, m.id))),
  copierPiece: surPiece((e, a, m, q) => (a.chance(0.5) ? M.dupliquerPiece(e, m, q, a.chance(0.5) ? pas(a, 6) : undefined) : M.supprimerPiece(e, m, q))),
  meuble: (e, a) => M.poserMeuble(e, { type: a.choix(Object.keys(MEUBLES)), point: point(a), angle: a.entre(-3, 3) }),
  bougerMeuble: parmi((e) => e.meubles, (e, a, id) => M.deplacerMeuble(e, id, point(a), a.chance(0.5) ? a.entre(-3, 3) : undefined)),
  tournerMeuble: parmi((e) => e.meubles, (e, a, id) => M.tournerMeuble(e, id, a.entre(-9, 9))),
  copierMeuble: parmi((e) => e.meubles, (e, a, id) => (a.chance(0.5) ? M.dupliquerMeuble(e, id) : M.supprimerMeuble(e, id))),
  objet: (e, a) => M.poserExterieur(e, { type: a.choix(poses), point: point(a) }),
  bougerObjet: parmi((e) => e.exterieurs, (e, a, id) => (a.chance(0.6) ? M.deplacerExterieur(e, id, point(a)) : M.supprimerExterieur(e, id))),
  tournerObjet: parmi((e) => e.exterieurs, (e, a, id) => (a.chance(0.7) ? M.tournerExterieur(e, id, a.entre(-3, 3)) : M.dupliquerExterieur(e, id, a.chance(0.5) ? pas(a, 6) : undefined))),
  trace: (e, a) => M.creerTraceObjet(e, { type: a.choix(traces), points: [point(a), point(a), point(a)] }),
  bougerTrace: parmi((e) => e.traces, (e, a, id) => (a.chance(0.5) ? M.deplacerTrace(e, id, pas(a, 5)) : M.supprimerTrace(e, id))),
  plan: (e, a) => (e.maisons.length < 5 ? M.poserPlan(e, a.choix(M.PLANS), point(a), a.entre(-3, 3)) : null),
};

describe('au hasard, à graine fixe', () => {
  it.each([1, 2, 3, 4, 5, 6, 33, 324, 886, 1055])('400 commandes enchaînées gardent un état sain (graine %i)', { timeout: 60000 }, (graine) => {
    const a = creerAlea(graine);
    const noms = Object.keys(COMMANDES);
    let etat = geler(M.etatInitial(graine));
    const reussies = new Map<string, number>();
    for (let i = 0; i < 400; i++) {
      const nom = a.choix(noms);
      const r = COMMANDES[nom]!(etat, a);
      if (!r) continue;
      if (!r.ok) {
        expect(r.raison).toMatch(/\.$/);
        continue;
      }
      const contexte = `${nom}, graine ${graine}, pas ${i}`;
      verifierInvariants(r.etat, contexte);
      if (r.cible) expect(M.contourCible(r.etat, r.cible), contexte).not.toBeNull();
      for (const m of r.etat.maisons) {
        if (etat.maisons.includes(m)) continue;
        expect(() => creerMaison(m, { opaciteToit: 0.5 }), contexte).not.toThrow();
        expect(placerOuvertures(m).length, contexte).toBe(m.ouvertures.length);
      }
      reussies.set(nom, (reussies.get(nom) ?? 0) + 1);
      etat = geler(r.etat);
    }
    expect(reussies.size).toBeGreaterThan(20);
    const lu = M.deserialiser(M.serialiser(etat));
    expect(lu).toMatchObject({ ok: true, reparations: [] });
    if (lu.ok) expect(lu.etat).toEqual(etat);
  });
});
