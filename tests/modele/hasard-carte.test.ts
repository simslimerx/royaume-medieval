import { describe, expect, it, vi } from 'vitest';

vi.mock('../../src/donnees/exterieur', async (original) => {
  const vrai = await original<typeof import('../../src/donnees/exterieur')>();
  return { ...vrai, ficheExterieur: (id: string) => (id === 'route_essai' ? { ...vrai.EXTERIEUR.haie, categorie: 'route', largeur: 2 } : vrai.ficheExterieur(id)) };
});

import type { EtatJeu } from '../../src/jeu/contrat';
import { EXTERIEUR } from '../../src/donnees/exterieur';
import { MEUBLES } from '../../src/donnees/meubles';
import { MOBILIER } from '../../src/donnees/mobilier';
import * as M from '../../src/modele';
import { distancePolygone } from '../../src/modele/geometrie';
import { contientCase, difference, morceaux, nombreCases } from '../../src/modele/masque';
import { chezSoi, gene, rayonSauvage, sauvagesPres } from '../../src/modele/monde';
import { examinerTrace } from '../../src/modele/ponts';
import { horsDeChezSoi } from '../../src/modele/regles';
import { type Alea, creerAlea } from '../../src/rendu/alea';
import { boite } from '../../src/rendu/formes';
import { brancher } from './fausse-carte';
import { geler, p, verifierInvariants } from './outils';

brancher();

/** Tout ce qui doit rester vrai d'une partie sur la carte, quoi que fasse le joueur. */
function verifierCarte(e: EtatJeu, avant: EtatJeu, contexte: string): void {
  const { possede, decouvert } = e.carte!;
  const carte = M.carteDe(e)!;
  if (possede !== avant.carte!.possede) {
    expect(morceaux(possede), `d’un seul tenant ${contexte}`).toHaveLength(1);
    for (const [y, l] of difference(possede, avant.carte!.possede)) for (let i = 0; i < l.length; i += 2) for (let x = l[i]!; x < l[i + 1]!; x++) expect(M.constructible(carte, x, y), `constructible ${contexte}`).toBe(true);
    expect(nombreCases({ ...decouvert, lignes: remplir(difference(avant.carte!.decouvert, decouvert), decouvert.hauteur) }), `brouillard ${contexte}`).toBe(0);
  }
  for (const m of e.maisons) {
    for (const c of M.contoursMonde(m)) {
      expect(chezSoi(e, c), `maison chez soi ${contexte}`).toBe(true);
      // Les cases sous la pièce, une à une : la vérification rapide dit vrai.
      const b = boite(c);
      for (let x = b.x0 + 0.05; x < b.x1; x += 0.45) for (let y = b.y0 + 0.05; y < b.y1; y += 0.45) if (distancePolygone(c, { x, y }) === 0) expect(contientCase(possede, Math.floor(x), Math.floor(y)), `case ${contexte}`).toBe(true);
      for (const s of sauvagesPres(e, b)) if (gene(s)) expect(distancePolygone(c, s), `sauvage ${s.id} ${contexte}`).toBeGreaterThanOrEqual(rayonSauvage(s) - 0.0501);
      for (const l of carte.lieux) expect(distancePolygone(c, l), `lieu ${contexte}`).toBeGreaterThanOrEqual(l.rayon - 0.0501);
    }
  }
  for (const objet of e.exterieurs) expect(horsDeChezSoi(e, { objet }), `${objet.type} chez soi ${contexte}`).toBeNull();
  for (const meuble of e.meubles) if (meuble.maisonId === null) expect(horsDeChezSoi(e, { meuble }), `${meuble.type} chez soi ${contexte}`).toBeNull();
  for (const t of e.traces) {
    const r = examinerTrace(e, t);
    expect('ponts' in r, `tracé chez soi ${contexte}`).toBe(true);
    if ('ponts' in r) expect(t.ponts ?? [], `ponts ${contexte}`).toEqual(r.ponts);
  }
}
const remplir = (d: ReadonlyMap<number, readonly number[]>, n: number): (readonly number[])[] => Array.from({ length: n }, (_, y) => d.get(y) ?? []);

type Commande = (e: EtatJeu, a: Alea) => M.ResultatDetaille | null;
const point = (e: EtatJeu, a: Alea) => {
  const b = M.boiteTerrain(e);
  return p(a.entre(b.x0 - 4, b.x1 + 4), a.entre(b.y0 - 4, b.y1 + 4));
};
const pas = (a: Alea, k: number) => p(a.entre(-k, k), a.entre(-k, k));
const parmi = <T extends { id: string }>(l: (e: EtatJeu) => readonly T[], f: (e: EtatJeu, a: Alea, x: T) => M.ResultatDetaille): Commande => (e, a) => (l(e).length ? f(e, a, a.choix(l(e))) : null);
const POSES = Object.entries({ ...EXTERIEUR, ...MOBILIER }).filter(([, f]) => f.mode === 'pose').map(([k]) => k);
const coup = (e: EtatJeu, a: Alea): M.Case[] => {
  const q = point(e, a);
  const d = pas(a, 12);
  return M.casesDuPinceau(e, [q, p(q.x + d.x, q.y + d.y)], a.entre(0.5, 3));
};
const COMMANDES: Record<string, Commande> = {
  agrandir: (e, a) => M.agrandirTerrain(e, coup(e, a)),
  agrandir2: (e, a) => M.agrandirTerrain(e, coup(e, a)),
  rendre: (e, a) => M.rendreTerrain(e, coup(e, a)),
  debroussailler: (e, a) => M.debroussailler(e, coup(e, a)),
  creer: (e, a) => { const q = point(e, a); const d = pas(a, 6); return M.creerPiece(e, q, p(q.x + d.x, q.y + d.y), { angle: a.chance(0.6) ? 0 : a.entre(-1, 1) }); },
  creer2: (e, a) => { const q = point(e, a); const d = pas(a, 6); return M.creerPiece(e, q, p(q.x + d.x, q.y + d.y)); },
  maison: parmi((e) => e.maisons, (e, a, m) => M.deplacerMaison(e, m.id, pas(a, 15))),
  tourner: parmi((e) => e.maisons, (e, a, m) => M.tournerMaison(e, m.id, a.entre(-2, 2))),
  arete: parmi((e) => e.maisons, (e, a, m) => { const q = a.choix(m.pieces); return M.deplacerArete(e, m.id, q.id, a.entier(0, q.contour.length - 1), a.entre(-3, 6)); }),
  piece: parmi((e) => e.maisons, (e, a, m) => M.deplacerPiece(e, m.id, a.choix(m.pieces).id, pas(a, 9))),
  copier: parmi((e) => e.maisons, (e, a, m) => (e.maisons.length < 6 && a.chance(0.6) ? M.dupliquerMaison(e, m.id) : M.supprimerMaison(e, m.id))),
  plan: (e, a) => M.poserPlan(e, a.choix(M.PLANS), point(e, a), a.entre(-3, 3)),
  meuble: (e, a) => M.poserMeuble(e, { type: a.choix(Object.keys(MEUBLES)), point: point(e, a), angle: a.entre(-3, 3) }),
  bougerMeuble: parmi((e) => e.meubles, (e, a, m) => M.deplacerMeuble(e, m.id, point(e, a))),
  objet: (e, a) => M.poserExterieur(e, { type: a.choix(POSES), point: point(e, a), angle: a.entre(-3, 3) }),
  bougerObjet: parmi((e) => e.exterieurs, (e, a, x) => (a.chance(0.5) ? M.deplacerExterieur(e, x.id, point(e, a)) : M.tournerExterieur(e, x.id, a.entre(-3, 3)))),
  copierObjet: parmi((e) => e.exterieurs, (e, _a, x) => M.dupliquerExterieur(e, x.id)),
  route: (e, a) => M.creerTraceObjet(e, { type: a.chance(0.7) ? 'route_essai' : 'haie', points: [point(e, a), point(e, a)] }),
  bougerRoute: parmi((e) => e.traces, (e, a, t) => (a.chance(0.6) ? M.deplacerTrace(e, t.id, pas(a, 8)) : M.supprimerTrace(e, t.id))),
};

describe('sur la carte, au hasard, à graine fixe', () => {
  it.each([1, 2, 3, 4, 5, 6])('300 commandes gardent une partie saine, annulable et relue à l’identique (graine %i)', { timeout: 60000 }, (graine) => {
    const a = creerAlea(graine);
    let h = M.creerHistorique(geler(M.nouvellePartieCarte({ taille: 'petite', graine })), 400);
    const etats: EtatJeu[] = [h.present];
    const reussies = new Set<string>();
    for (let i = 0; i < 300; i++) {
      const nom = a.choix(Object.keys(COMMANDES));
      const avant = h.present;
      const r = COMMANDES[nom]!(avant, a);
      if (!r) continue;
      if (!r.ok) {
        expect(r.raison).toMatch(/\.$/);
        continue;
      }
      const contexte = `${nom}, graine ${graine}, pas ${i}`;
      verifierInvariants(r.etat, contexte);
      verifierCarte(r.etat, avant, contexte);
      if (r.etat !== avant) reussies.add(nom);
      h = M.pousser(h, geler(M.avancer(r.etat, 3)));
      if (h.passe.length === etats.length) etats.push(h.present);
    }
    expect(reussies.size).toBeGreaterThan(10);
    expect(M.deserialiser(M.serialiser(h.present))).toEqual({ ok: true, etat: h.present, reparations: [] });
    // Annuler tout, puis tout refaire : chaque état revient exactement, à l'heure et au brouillard près.
    const fond = ({ maisons, meubles, exterieurs, traces, carte }: EtatJeu) => [maisons, meubles, exterieurs, traces, carte!.possede, carte!.sauvages];
    for (let i = etats.length - 2; i >= 0; i--) {
      h = M.annuler(h);
      fond(h.present).forEach((v, k) => expect(v).toBe(fond(etats[i]!)[k]));
    }
    for (let i = 1; i < etats.length; i++) {
      h = M.refaire(h);
      fond(h.present).forEach((v, k) => expect(v).toBe(fond(etats[i]!)[k]));
    }
  });
});
