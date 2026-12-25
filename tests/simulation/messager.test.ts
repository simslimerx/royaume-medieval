import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { MESSAGER, PREMIER_BON } from '../../src/simulation/donnees/depart';
import { type Annee, brancher, depart, jours, ok, pret, suiveur } from './joueur';
import { tracerPiece } from '../modele/outils';
import { deserialiser, serialiser } from '../../src/modele';

brancher();
type Annonce = { phrase: string; x: number; y: number };
const messager = (e: EtatJeu): S.Gens | undefined => S.gens(e).find((g) => g.metier === 'Messager');
const visite = (e: EtatJeu) => e.simulation!.personnes.find((p) => p.visite)?.visite;
const relue = (e: EtatJeu): EtatJeu => ok(deserialiser(serialiser(e)) as { ok: true; etat: EtatJeu }).etat;
const vide = (): Annee => ({ etat: null as never, journal: [], santeMin: 1, alertes: new Map(), jourAbri: null, jourHutte: null, jourFoyer: null });
/** Le débutant arrivé en caravane, jusqu'à ce que le messager entre. */
function installe(graine: number): { e: EtatJeu; toit: number } {
  let e = suiveur()(depart(graine), vide());
  let toit = 0;
  for (let i = 0; i < 24 * 6 && !visite(e); i++) {
    e = S.avancer(e, 1);
    if (!toit && S.estCouverte(e, e.maisons[0]!)) toit = M.jourDe(e);
  }
  return { e, toit };
}

describe('le messager du seigneur vient quand on est installé', () => {
  it.each([1, 2, 3, 5, 8, 13, 21, 34])('le lendemain du toit : il sort de la brume, rejoint le joueur, lui remet la lettre face à face, et repart (pays %i)', { timeout: 60_000 }, (graine) => {
    const { e: e0, toit } = installe(graine);
    expect(toit).toBeGreaterThan(0);
    expect(Math.floor(M.jourDe(e0))).toBe(Math.floor(toit) + 1);
    expect(e0.horloge.heure).toBeCloseTo(PREMIER_BON.heure, 5);
    const sortie = visite(e0)!.sortie;
    const joueur = () => S.gens(e).find((g) => g.id === S.ID_JOUEUR)!;
    let e = e0;
    expect(Math.hypot(sortie.x - joueur().x, sortie.y - joueur().y)).toBeGreaterThan(15);
    expect(S.alertes(e).some((a) => a.id === 'messager')).toBe(true);
    const vues: Annonce[] = [];
    let face = 0;
    let phase = -1;
    for (let i = 0; i < 60 * 40 && visite(e); i++) {
      const avant = messager(e)!;
      const j0 = joueur();
      e = S.avancer(e, 1 / 60);
      const g = messager(e);
      if (!g) break;
      if (vues.at(-1)?.phrase !== g.phrase) vues.push({ phrase: g.phrase, x: g.x, y: g.y });
      const v = visite(e)!;
      // Rien n'est donné avant le geste.
      expect(S.lettres(e)).toHaveLength(v.etape === 'repartir' ? 1 : 0);
      expect(e.simulation!.terrainOffert).toBe(v.etape === 'repartir' ? 400 : 0);
      if (v.etape !== 'remettre') continue;
      const j = joueur();
      face++;
      expect(Math.hypot(g.x - j.x, g.y - j.y)).toBeLessThan(3);
      expect([g.dessin.pose, j.dessin.pose, g.dessin.objetPorte, j.dessin.objetPorte]).toEqual(['donner', 'recevoir', 'lettre', 'lettre']);
      expect(Math.cos(g.angle - j.angle)).toBeCloseTo(-1, 5);
      expect(g.dessin.phase).toBeGreaterThan(phase);
      expect(j.dessin.phase).toBe(g.dessin.phase);
      phase = g.dessin.phase!;
      if (face > 1) expect([g.x, g.y, j.x, j.y]).toEqual([avant.x, avant.y, j0.x, j0.y]);
    }
    expect(face).toBe(MESSAGER.remise);
    expect(vues.map((v) => v.phrase).filter((p) => p !== 'T’attend avec une lettre' && p !== 'T’apporte une lettre')).toEqual(['Te remet une lettre', 'S’en retourne']);
    expect(messager(e)).toBeUndefined();
    expect(S.lettres(e)[0]).toMatchObject({ titre: 'Bon de terrain', surface: 400, lue: false });
    // La maison de la caravane ne vaut pas une deuxième lettre.
    expect(S.lettres(jours(e, 6)).map((l) => l.titre)).not.toContain('Ta première maison');
  });

  it('s’il dort, le messager l’attend dehors jusqu’au réveil', { timeout: 60_000 }, () => {
    let { e } = installe(1);
    const nuit = 23;
    // Il arrive en pleine nuit : on l'avance jusqu'à la porte.
    const s = e.simulation!;
    const h = e.maisons[0]!;
    const c = M.contoursMonde(h).flat();
    const centre = { x: c.reduce((n, p) => n + p.x, 0) / c.length, y: c.reduce((n, p) => n + p.y, 0) / c.length };
    e = { ...e, horloge: { ...e.horloge, heure: nuit }, simulation: { ...s, personnes: s.personnes.map((p) => (p.visite ? p : { ...p, x: centre.x, y: centre.y, chemin: [], besoins: { ...p.besoins, sommeil: 0.8, faim: 0 }, activite: { genre: 'dormir' as const, etape: 'faire' as const } })) } };
    let attendu = 0;
    for (let i = 0; i < 60 * 14 && visite(e)?.etape === 'aller'; i++) {
      e = S.avancer(e, 1 / 60);
      const j = S.gens(e)[0]!;
      const g = messager(e)!;
      if (g.phrase !== 'T’attend avec une lettre') continue;
      attendu++;
      expect(M.pieceSous(e, g)).toBeNull();
      if (visite(e)!.etape === 'aller' && j.pose === 'dort') expect(Math.hypot(g.x - centre.x, g.y - centre.y)).toBeLessThan(7);
    }
    expect(attendu).toBeGreaterThan(60);
    expect(visite(e)!.etape).toBe('remettre');
    expect(e.horloge.heure).toBeGreaterThan(4);
    expect(e.horloge.heure).toBeLessThan(10);
  });

  it('sans maison couverte, il vient quand même le dixième jour', { timeout: 60_000 }, () => {
    const e = depart(4);
    expect(S.lettres(jours(e, 9))).toHaveLength(0);
    expect(visite(jours(e, 9))).toBeUndefined();
    expect(S.lettres(jours(e, 12)).map((l) => l.titre)).toEqual(['Bon de terrain']);
  });

  it('la première maison bâtie sans la caravane a sa lettre ; celle de l’installation, jamais', { timeout: 60_000 }, () => {
    const batir = (e: EtatJeu, x: number, y: number): EtatJeu => {
      const r = ok(tracerPiece(e, { x, y }, { x: x + 3, y: y + 3 }, { mur: 'pierre', toit: 'chaume', sol: 'terre_battue' })).etat;
      return pret(ok(M.poserOuvertureAuPoint(r, 'porte', { x: x + 1.5, y: y + 3 }, 1)).etat);
    };
    const e0 = depart(3);
    const d = M.carteDe(e0)!.depart;
    // `pret` donne tout fini d'un coup, comme bâti de ses mains.
    let e = jours(batir(e0, d.x + 8, d.y + 8), 5);
    expect(e.simulation!.installe).toEqual({ jour: 0, maisonId: e.maisons[0]!.id });
    expect(S.lettres(e).map((l) => l.titre)).toEqual(['Bon de terrain']);
    e = jours(batir(e, d.x + 28, d.y + 8), 3);
    expect(S.lettres(e).map((l) => l.titre)).toEqual(['Ta première maison', 'Bon de terrain']);
    expect(e.simulation!.terrainOffert).toBe(500);
    expect(relue(e).simulation!.installe).toEqual(e.simulation!.installe);
  });

  it('un pays qui a déjà sa lettre n’en reçoit pas une deuxième, et rien ne s’y note', { timeout: 60_000 }, () => {
    const e = depart(4);
    const s = e.simulation!;
    const vieux = { ...e, simulation: { ...s, lettres: [{ id: 'lettre-900', genre: 'bon_terrain' as const, surface: 400, recue: 10 }] } };
    const apres = jours(relue(vieux), 14);
    expect(S.lettres(apres)).toHaveLength(1);
    expect(apres.simulation!.installe).toBeUndefined();
  });

  it('se découpe et se relit sans rien changer, geste compris', { timeout: 60_000 }, () => {
    const { e: e0 } = installe(2);
    const suite = S.avancer(e0, 12);
    let e = e0;
    for (let i = 0; i < 12 * 60; i++) {
      e = S.avancer(e, 1 / 60);
      if (i % 90 === 0 || visite(e)?.etape === 'remettre') e = relue(e);
    }
    expect(e.simulation).toEqual(suite.simulation);
  });

  it.each([1, 3, 8])('enfermé derrière une palissade : le messager vient au plus près, attend, et remet la lettre dès qu’on ouvre (pays %i)', { timeout: 60_000 }, (graine) => {
    const { e: e0 } = installe(graine);
    const s = e0.simulation!;
    const d = M.carteDe(e0)!.depart;
    const c = { x: d.x + 14.3, y: d.y + 6.3 };
    const [x, y] = [c.x - 3, c.y - 3];
    let e: EtatJeu = { ...e0, simulation: { ...s, stocks: s.stocks.map((q, i) => (i ? q : { ...q, x: c.x + 1, y: c.y + 1 })), personnes: s.personnes.map((p) => (p.visite ? p : { ...p, x: c.x, y: c.y, chemin: [], ordres: [], activite: { genre: 'oisif' as const, etape: 'faire' as const } })) } };
    e = ok(M.creerTraceObjet(e, { type: 'palissade', points: [{ x, y }, { x: x + 6, y }, { x: x + 6, y: y + 6 }, { x, y: y + 6 }], ferme: true })).etat;
    const dedans = (p: { x: number; y: number }): boolean => p.x > x && p.x < x + 6 && p.y > y && p.y < y + 6;
    e = S.avancer(e, 9);
    expect(dedans(S.gens(e)[0]!)).toBe(true);
    const g = messager(e)!;
    expect(g.phrase).toBe('T’attend avec une lettre');
    expect(dedans(g)).toBe(false);
    expect(Math.hypot(g.x - c.x, g.y - c.y)).toBeLessThan(10);
    expect(S.lettres(e)).toHaveLength(0);
    // Il ne bouge plus, et rien ne se dépense à chercher sans fin.
    const plus = messager(S.avancer(e, 1))!;
    expect(Math.hypot(plus.x - g.x, plus.y - g.y)).toBeLessThan(0.1);
    // Resté enfermé, il laisse la lettre après trente heures et repart ; libéré, il la reçoit en main propre.
    expect(S.lettres(S.avancer(e, 24))).toHaveLength(1);
    let libre = ok(M.supprimerTrace(e, e.traces.at(-1)!.id)).etat;
    let face = false;
    for (let i = 0; i < 60 * 16 && !S.lettres(libre).length; i++) { libre = S.avancer(libre, 1 / 60); face ||= visite(libre)?.etape === 'remettre'; }
    expect(face).toBe(true);
  });
});
