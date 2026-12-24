import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { creerAlea } from '../../src/rendu/alea';
import { avec, bonJoueur, brancher, jouer, nouvelle, ok, pret } from './joueur';
import { tracerPiece } from '../modele/outils';

brancher();
const depart = (): EtatJeu => jouer(nouvelle(2), 1, bonJoueur()).etat;

describe('le temps', () => {
  it('un grand pas vaut tous ses petits', { timeout: 30000 }, () => {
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
    const en = (v: 0 | 1 | 2 | 3, s: number): number => (M.jourDe(S.avancerPartie(ok(M.reglerVitesse(e, v)).etat, s)) - M.jourDe(e)) * 24;
    expect(en(1, 0.5)).toBeCloseTo(0.05, 6);
    expect(en(3, 0.5)).toBeCloseTo(0.15, 6);
    expect(en(1, 9999)).toBeCloseTo(0.1, 6);
    const pause = ok(M.reglerVitesse(e, 0)).etat;
    expect(S.avancerPartie(pause, 1)).toBe(pause);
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
