import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { Souffle, minutesEntre } from '../../src/jeu/interface/souffle';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { creerAlea } from '../../src/rendu/alea';
import { avec, bonJoueur, brancher, jouer, nouvelle, ok, pret } from './joueur';
import { tracerPiece } from '../modele/outils';
import { grilleDe, voieLibre } from '../../src/simulation/grille';

brancher();
const depart = (): EtatJeu => jouer(nouvelle(2), 1, bonJoueur()).etat;

describe('le temps', () => {
  it('un grand pas vaut tous ses petits', { timeout: 240_000 }, () => {
    // Avec une cabane, pour que portes, volets et feu comptent aussi.
    let { e, d } = avec(2);
    e = ok(tracerPiece(ok(M.reglerJour(e, 39)).etat, { x: d.x + 24, y: d.y + 6 }, { x: d.x + 28, y: d.y + 10 })).etat;
    e = ok(M.poserOuvertureAuPoint(e, 'porte', { x: d.x + 26, y: d.y + 10 }, 1)).etat;
    e = ok(M.poserMeuble(e, { type: 'foyer', point: { x: d.x + 27, y: d.y + 7.5 } })).etat;
    e = ok(M.poserExterieur(e, { type: 'pommier', point: { x: d.x + 10, y: d.y + 10 } })).etat;
    e = pret(e);
    e = ok(S.designer(e, { genre: 'abattre', exterieurId: e.exterieurs[0]!.id })).etat;
    // Et un chantier qui commence.
    e = ok(tracerPiece(e, { x: d.x + 6, y: d.y + 6 }, { x: d.x + 8, y: d.y + 8.5 })).etat;
    for (const x of [depart(), e]) {
      const grand = S.avancer(x, 72.25);
      const pareil = (y: EtatJeu): void => {
        expect(y.simulation).toEqual(grand.simulation);
        expect(y.carte!.sauvages).toEqual(grand.carte!.sauvages);
        expect(y.exterieurs).toEqual(grand.exterieurs);
        expect(y.portes).toEqual(grand.portes);
        expect(M.jourDe(y)).toBeCloseTo(M.jourDe(grand), 6);
      };
      for (const n of [289, 4335, 17]) {
        let petit = x;
        for (let i = 0; i < n; i++) petit = S.avancer(petit, 72.25 / n);
        pareil(petit);
      }
      const a = creerAlea(5);
      let r = x;
      for (let t = 0; t < 72.25; ) {
        const h = Math.min(72.25 - t, a.entre(0.001, 3));
        r = S.avancer(r, h);
        t += h;
      }
      pareil(r);
    }
  });

  it('rejoué, donne exactement la même chose', () => {
    expect(S.avancer(depart(), 48)).toEqual(S.avancer(depart(), 48));
  });

  it('suit la vitesse, s’arrête en pause, et ne rattrape pas un onglet endormi', () => {
    const e = depart();
    const en = (v: 0 | 1 | 2 | 3 | 5 | 10, s: number): number => (M.jourDe(S.avancerPartie(ok(M.reglerVitesse(e, v)).etat, s)) - M.jourDe(e)) * 24;
    // Une journée dure huit minutes à ×1 (décision du créateur) : une heure de jeu, vingt secondes.
    expect(en(1, 0.5)).toBeCloseTo(0.025, 6);
    expect(en(3, 0.5)).toBeCloseTo(0.075, 6);
    expect(en(5, 0.5)).toBeCloseTo(0.125, 6);
    expect(en(10, 0.5)).toBeCloseTo(0.25, 6);
    expect(en(1, 9999)).toBeCloseTo(0.05, 6);
    const pause = ok(M.reglerVitesse(e, 0)).etat;
    expect(S.avancerPartie(pause, 1)).toBe(pause);
  });

  it('à ×5, image par image, ni minute sautée, ni pas à travers un mur', { timeout: 120_000 }, () => {
    const { e: e0, d } = avec(2);
    const mur = ok(M.poserMur(e0, { x: d.x + 16, y: d.y + 12 }, { x: d.x + 16, y: d.y + 28 }, { mur: 'bois' })).etat;
    const p = mur.simulation!.personnes[0]!;
    const de: EtatJeu = { ...mur, simulation: { ...mur.simulation!, personnes: [{ ...p, x: d.x + 13.5, y: d.y + 20.5 }] } };
    const e = ok(M.reglerVitesse(ok(S.allerA(de, { x: d.x + 19.5, y: d.y + 20.5 })).etat, 5)).etat;
    // Trois cadences d'écran, dont une très lente.
    const fins = [1 / 60, 1 / 24, 0.4].map((dt) => {
      let f = e;
      let avant = S.gens(f)[0]!;
      for (let t = 0; t < 48 - 1e-9; t += dt) {
        f = S.avancerPartie(f, Math.min(dt, 48 - t));
        const g = S.gens(f)[0]!;
        if (dt < 0.1) {
          expect(Math.hypot(g.x - avant.x, g.y - avant.y)).toBeLessThan(0.5);
          expect(voieLibre(grilleDe(f), avant, g, true)).toBe(true);
        }
        avant = g;
      }
      return f;
    });
    expect(fins[0]!.horloge.heure).toBeCloseTo(e.horloge.heure + 12, 4);
    expect(fins[0]!.simulation!.pas - e.simulation!.pas).toBeGreaterThanOrEqual(719);
    // Les mêmes minutes, vécues pareil ; à une minute près, celle que l'on est en train de passer.
    for (const f of fins) expect(S.avancer(f, Math.max(1e-9, e.horloge.heure + 12.05 - f.horloge.heure)).simulation).toEqual(S.avancer(e, 12.05).simulation);
  });

  it('à ×10, trois jours donnent exactement la même partie qu’à ×1, même quand la machine ne suit pas', { timeout: 300_000 }, () => {
    const de = depart();
    const but = M.jourDe(de) + 3;
    // Image par image, avec le frein du jeu ; `ms` : ce que coûte une minute sur cette machine imaginaire.
    const jouer = (v: 1 | 10, dt: number, ms: number): { e: EtatJeu; images: number; pire: number } => {
      const souffle = new Souffle();
      let e = ok(M.reglerVitesse(de, v)).etat;
      let [images, pire] = [0, 0];
      while (M.jourDe(e) < but - 0.02) {
        const f = S.avancerPartie(e, souffle.tenir(dt, v));
        const n = minutesEntre(e.horloge, f.horloge);
        souffle.noter(n, n * ms);
        [e, images, pire] = [f, images + 1, Math.max(pire, n)];
      }
      // Jusqu'au même instant, un peu après une minute juste.
      e = S.avancer(e, (but - M.jourDe(e)) * 24 + 0.001);
      return { e: { ...e, horloge: { ...e.horloge, vitesse: 1, heure: 0 } }, images, pire };
    };
    const lent = jouer(1, 1 / 20, 1);
    const vif = jouer(10, 1 / 60, 1);
    const charge = jouer(10, 0.1, 40);
    expect(lent.e.simulation!.pas).toBeGreaterThan(de.simulation!.pas + 4300);
    expect(vif.e).toEqual(lent.e);
    expect(charge.e).toEqual(lent.e);
    expect(JSON.stringify(vif.e.simulation)).toBe(JSON.stringify(lent.e.simulation));
    // Dix fois plus vite ; et sur la machine trop lente, jamais plus de deux minutes par image, donc plus d'images.
    expect(vif.images).toBeLessThan((lent.images * 3) / 9.5);
    expect(charge.pire).toBeLessThanOrEqual(3);
    expect(charge.images).toBeGreaterThan((4320 / 3) * 1.9);
  });

  it('en Atelier, seule l’heure passe ; sans les gens, la carte vit comme avant', () => {
    const a = M.etatInitial();
    expect(S.avancerPartie(a, 0.5)).toEqual(M.avancer(a, 0.5));
    expect(S.gens(a)).toEqual([]);
    expect(S.alertes(a)).toEqual([]);
    const c = M.nouvellePartieCarte({ taille: 'petite', graine: 2 });
    expect(S.avancerPartie(c, 0.5)).toEqual(M.avancer(c, 0.5));
  });

  it('entre deux minutes, les gens glissent sans saut', () => {
    let e = depart();
    let p = S.gens(e)[0]!;
    let marche = 0;
    for (let i = 0; i < 3000; i++) {
      e = S.avancerPartie(e, 1 / 60);
      const q = S.gens(e)[0]!;
      expect(Math.hypot(q.x - p.x, q.y - p.y)).toBeLessThan(0.25);
      if (q.pose === 'marche') marche++;
      p = q;
    }
    expect(marche).toBeGreaterThan(50);
  });

  it('ce qui ne change pas garde sa référence', () => {
    const e = depart();
    const f = S.avancer(e, 1 / 60);
    expect(f.maisons).toBe(e.maisons);
    expect(f.carte).toBe(e.carte);
    // La tâche en cours avance ; les autres, non.
    const enCours = new Set(f.simulation!.personnes.map((p) => p.activite.cle));
    for (const [i, t] of e.simulation!.taches.entries()) if (!enCours.has(`t:${t.id}`)) expect(f.simulation!.taches[i]).toBe(t);
    expect(f.simulation!.chantiers).toBe(e.simulation!.chantiers);
    expect(f.simulation!.parcelles[1]).toBe(e.simulation!.parcelles[1]);
  });
});
