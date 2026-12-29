import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { envDuJeu } from '../../src/jeu/moteur/heure';
import { Allegement, Ciel, PLAFOND, assombrir, voileDe } from '../../src/jeu/moteur/ciel';
import { cielDu } from '../../src/simulation/meteo-ciel';
import type { Temps } from '../../src/simulation';
import * as S from '../../src/simulation';
import { brancher, depart, ok } from '../simulation/joueur';

brancher();
const pays = ok(S.activerMeteo(depart(6))).etat;
const sous = (jour: number, heure: number): EtatJeu => ({ ...pays, horloge: { ...pays.horloge, jour, heure }, simulation: { ...pays.simulation!, pas: 200 * 1440 } });
const jourDe = (t: Temps): number => Array.from({ length: 480 }, (_, j) => j + 48).find((j) => cielDu(6, j).temps === t)!;
const ciel = (t: Temps, effets?: 'completes' | 'legeres' | 'coupees', duree = 4000): Ciel => {
  const o = new Ciel();
  const j = jourDe(t);
  for (let ms = 1; ms < duree; ms += 50) o.suivre(sous(j, (cielDu(6, j).debut + cielDu(6, j).fin) / 2), ms, 0, effets);
  return o;
};

describe('ce qui tombe du ciel', () => {
  it('beau ou nuageux : rien à recomposer, l’écran se repose', () => {
    for (const t of ['beau', 'nuage'] as const) expect(ciel(t).bouge).toBe(false);
    expect(ciel('nuage').voile.sombre).toBeGreaterThan(0);
  });
  it('jamais plus que le plafond, même sur un grand écran ; un tiers en « légères » ; rien en « coupées », mais le ciel reste gris', () => {
    const o = ciel('orage');
    expect(o.combien(3840, 2160, 1)).toBe(PLAFOND.gouttes);
    expect(ciel('neige').combien(3840, 2160, 1)).toBeLessThanOrEqual(PLAFOND.flocons);
    const [plein, leger] = [o.combien(780, 1688, 2), ciel('orage', 'legeres').combien(780, 1688, 2)];
    expect(plein).toBeGreaterThan(300);
    expect(leger / plein).toBeCloseTo(1 / 3, 1);
    const rien = ciel('orage', 'coupees');
    expect([rien.bouge, rien.combien(780, 1688, 2), rien.voile.sombre > 0.5]).toEqual([false, 0, true]);
    // Une pluie fine en demande moins qu'une averse.
    expect(ciel('pluie').combien(780, 1688, 2)).toBeLessThan(plein);
  });
  it('au repos : vingt images par seconde au plus', () => {
    for (const t of ['pluie', 'orage', 'neige', 'brume', 'vent'] as const) expect(1000 / ciel(t).pas).toBeLessThanOrEqual(21);
  });
  it('un temps s’en va avant que l’autre ne vienne, sans claquer', () => {
    const o = ciel('orage');
    const j = jourDe('beau');
    const forces: number[] = [];
    for (let ms = 4000; ms < 8000; ms += 50) { o.suivre(sous(j, 12), ms, 0); forces.push(o.force); }
    expect(Math.max(...forces.slice(1).map((f, i) => Math.abs(f - forces[i]!)))).toBeLessThan(0.05);
    expect([o.temps, o.force, o.bouge]).toEqual(['beau', 0, false]);
  });
  it('les ombres ne changent que par trois crans : chacun repeint des blocs', () => {
    expect(new Set(Array.from({ length: 101 }, (_, i) => voileDe('orage', i / 100).ombre)).size).toBe(4);
    const midi = envDuJeu(12);
    expect(assombrir(midi, voileDe('orage', 1)).ombre.force).toBeLessThan(midi.ombre.force / 4);
  });
});

describe('quand l’appareil peine', () => {
  const passer = (a: Allegement, t0: number, secondes: number, ecart: number): number => { let t = t0; for (const fin = t0 + secondes * 1000; t < fin; t += ecart) a.noter(ecart, 1000 / 60, t); return t; };
  it('à soixante images, tout reste ; un peu lent, on allège ; très lent, on coupe ; un à-coup ne compte pas', () => {
    const a = new Allegement();
    let t = passer(a, 0, 10, 16.7);
    a.noter(400, 1000 / 60, (t += 400));
    t = passer(a, t, 5, 16.7);
    expect(a.part).toBe(1);
    t = passer(a, t, 5, 27);
    expect(a.part).toBeLessThan(1);
    passer(a, t, 8, 45);
    expect(a.part).toBe(0);
  });
  it('il se remet, puis attend de plus en plus longtemps avant de réessayer', () => {
    const a = new Allegement();
    let t = passer(a, 0, 8, 45);
    expect(a.part).toBe(0);
    t = passer(a, t, 22, 16.7);
    expect(a.part).toBeGreaterThan(0);
    t = passer(a, t, 5, 45);
    expect(a.part).toBe(0);
    t = passer(a, t, 40, 16.7);
    expect(a.part).toBe(0);
  });
  it('un écran bridé à trente images n’est pas un appareil lent', () => {
    const a = new Allegement();
    for (let t = 0; t < 20_000; t += 33.3) a.noter(33.3, 33.3, t);
    expect(a.part).toBe(1);
  });
});
