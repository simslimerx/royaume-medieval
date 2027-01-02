import { describe, expect, it } from 'vitest';
import { envDuJeu } from '../../src/jeu/moteur/heure';
import { Cadence, Jeu, UTILE, autourDesBlocs, retardSoleil, trousSous } from '../../src/jeu/moteur/blocs';
import { Chronometre, Finesse, NIVEAUX } from '../../src/jeu/moteur/diagnostic';
import type { Surface } from '../../src/jeu/moteur/gl';

describe('blocs de carte', () => {
  const jeu = new Jeu(50);
  it('recouvrent la zone demandée, sans dépasser la limite', () => {
    const zone = { x0: -3, y0: 1, x1: 14, y1: 9 };
    const cases = jeu.cases(zone, { x0: 0, y0: 0, x1: 20, y1: 20 });
    expect(jeu.cote).toBeCloseTo(UTILE / 50);
    const xs = cases.map((c) => c.i);
    expect(Math.min(...xs)).toBe(0);
    expect((Math.max(...xs) + 1) * jeu.cote).toBeGreaterThanOrEqual(14);
    expect(new Set(cases.map((c) => Jeu.cle(c.i, c.j))).size).toBe(cases.length);
  });

  it('ne salissent que ce qui est touché', () => {
    for (let i = -1; i < 3; i++) jeu.blocs.set(Jeu.cle(i, 0), { i, j: 0, s: {} as Surface, ne: 0, peint: true, sale: null, urgent: false, soleil: { dx: 0, dy: 0, force: 0 }, gain: 1, vu: 0 });
    jeu.salir({ x0: 5.5, y0: 1, x1: 6, y1: 2 }, true);
    expect(jeu.lire(0, 0)!.sale).toBeNull();
    expect(jeu.lire(1, 0)).toMatchObject({ sale: { x0: 5.5, y0: 1, x1: 6, y1: 2 }, urgent: true });
    jeu.salir({ x0: 7, y0: 0.5, x1: 7.2, y1: 1 }, false);
    expect(jeu.lire(1, 0)!.sale).toEqual({ x0: 5.5, y0: 0.5, x1: 7.2, y1: 2 });
    expect(jeu.lire(-1, 0)!.sale).toBeNull();
  });
});

describe('retard du soleil', () => {
  it('grandit avec le zoom et s’annule sans ombre', () => {
    const [a, b] = [{ dx: 0.1, dy: 0.6, force: 0.9 }, { dx: 0.12, dy: 0.6, force: 0.9 }];
    expect(retardSoleil(a, a, 100)).toBe(0);
    expect(retardSoleil(a, b, 100)).toBeGreaterThan(retardSoleil(a, b, 40));
    expect(retardSoleil({ ...a, force: 0 }, { ...b, force: 0 }, 100)).toBe(0);
  });
});

describe('réglages automatiques', () => {
  it('la cadence baisse quand l’image rame et remonte quand elle tient', () => {
    const c = new Cadence();
    for (let i = 0; i < 20; i++) c.noter(40, c.blocs);
    expect(c.blocs).toBe(1);
    for (let i = 0; i < 60; i++) c.noter(16.7, c.blocs);
    expect(c.blocs).toBeGreaterThan(10);
    const avant = c.blocs;
    for (let i = 0; i < 60; i++) c.noter(40, 0); // lent sans rien peindre : ce n'est pas la faute des blocs
    expect(c.blocs).toBeGreaterThanOrEqual(avant * 0.7);
  });

  it('la finesse descend sous une charge durable, remonte au calme, et pas à la première secousse', () => {
    const f = new Finesse();
    let t = 0;
    const passer = (ecart: number, n: number): void => {
      for (let i = 0; i < n; i++) f.noter(ecart, (t += ecart));
    };
    passer(16.7, 60);
    passer(60, 6);
    passer(16.7, 60);
    expect(f.part).toBe(1);
    // La carte graphique ne suit pas : chaque image coûte selon le nombre de pixels.
    for (let i = 0; i < 400; i++) f.noter(Math.max(16.7, 45 * f.part ** 2), (t += 45 * f.part ** 2));
    expect(f.part).toBeLessThanOrEqual(0.7);
    passer(16.7, 3000);
    expect(f.part).toBe(1);
  });

  it('un écran bridé à 30 images par seconde ne passe pas pour un appareil lent', () => {
    const chrono = new Chronometre();
    const f = new Finesse();
    const c = new Cadence();
    let t = 1000;
    for (let i = 0; i < 30; i++) chrono.debut((t += 33.3 + (i % 3) * 0.2)); // au repos : rien n'est dessiné
    expect(chrono.lire(t).cadenceEcran).toBe(30);
    for (let i = 0; i < 300; i++) {
      const e = chrono.debut((t += 33.3));
      f.noter(e, t, chrono.periode);
      c.noter(e, c.blocs, chrono.periode);
      chrono.fin(4, t);
    }
    expect(f.part).toBe(1);
    expect(c.blocs).toBeGreaterThan(20);
    expect(chrono.lire(t).manquees).toBe(0);
  });
  it('une baisse qui n’accélère rien est annulée, et on n’y revient pas de sitôt', () => {
    const f = new Finesse();
    let t = 0;
    let flou = 0;
    for (let i = 0; i < 900; i++) {
      f.noter(25, (t += 25)); // l'appareil peine ailleurs que dans l'affichage
      if (f.part < 1) flou++;
    }
    expect(f.part).toBe(1);
    expect(flou).toBeLessThan(80);
  });
  it('tient 60 images par seconde d’abord : sans marge, la finesse ne remonte presque plus', () => {
    const f = new Finesse();
    let t = 0;
    let lentes = 0;
    let n = 0;
    // Un téléphone qui tient la cadence à 85 % de finesse, pas à 100 % : 45 images par seconde.
    for (; t < 300000; n++) {
      const e = Math.max(16.7, 22.2 * f.part ** 2);
      f.noter(e, (t += e), 16.7);
      if (e > 17) lentes++;
    }
    expect(f.part).toBe(0.85);
    expect(lentes / n).toBeLessThan(0.02);
  });
  it('un à-coup isolé, même long, ne baisse pas la finesse', () => {
    const f = new Finesse();
    let t = 0;
    for (let i = 0; i < 3000; i++) f.noter(i % 40 ? 16.7 : 126, (t += 16.7), 16.7);
    expect(f.part).toBe(1);
  });
  it('la cadence de l’écran reste juste quand la page est chargée', () => {
    const chrono = new Chronometre();
    let t = 1000;
    let x = 7;
    const hasard = (): number => (x = (x * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 400; i++) {
      // Un écran à 60, une image sur deux manquée, et une horloge qui tremble.
      chrono.debut((t += 16.667 * (hasard() < 0.5 ? 1 : 1 + Math.floor(hasard() * 4)) + (hasard() - 0.5) * 2));
      if (i % 3) chrono.fin(8, t);
      if (i > 60) expect(chrono.lire(t).cadenceEcran).toBe(60);
    }
  });
  it('un portable qu’on rebranche retrouve aussitôt sa pleine finesse', () => {
    const f = new Finesse();
    let t = 0;
    for (let i = 0; i < 200; i++) f.noter(80 * f.part ** 2, (t += 80 * f.part ** 2), 33.3);
    expect(f.part).toBeLessThan(1);
    f.noter(16.7, (t += 16.7), 16.7);
    expect(f.part).toBe(1);
  });
  it('un appareil lent sur un écran à 60 est reconnu, et un écran qui accélère sous le doigt aussi', () => {
    const chrono = new Chronometre();
    const f = new Finesse();
    let t = 1000;
    const passer = (ecart: number, n: number, dessine: boolean): void => {
      for (let i = 0; i < n; i++) {
        const e = chrono.debut((t += ecart));
        if (!dessine) continue;
        f.noter(e, t, chrono.periode);
        chrono.fin(20, t);
      }
    };
    passer(16.7, 30, false);
    passer(33.4, 60, true);
    expect(chrono.lire(t)).toMatchObject({ cadenceEcran: 60 });
    expect(chrono.lire(t).manquees).toBeGreaterThan(50);
    expect(f.part).toBeLessThan(1);
    const autre = new Chronometre();
    for (let i = 0; i < 30; i++) autre.debut((t += 33.3));
    for (let i = 0; i < 40; i++) {
      autre.debut((t += 8.33));
      autre.fin(2, t);
    }
    expect(autre.lire(t).cadenceEcran).toBe(120);
  });
});

describe('ombres du soir', () => {
  it('elles s’allongent, pâlissent, et il n’y en a plus la nuit', () => {
    const long = (h: number): number => Math.hypot(envDuJeu(h).ombre.dx, envDuJeu(h).ombre.dy);
    const forces = [18.5, 19, 19.5, 20, 20.3].map((h) => envDuJeu(h).ombre.force);
    forces.slice(1).forEach((f, i) => expect(f).toBeLessThan(forces[i]!));
    expect(long(20)).toBeGreaterThan(long(18.5));
    for (const h of [20.6, 21, 23, 0, 3]) expect(envDuJeu(h).ombre.force).toBeLessThan(0.02);
    expect(envDuJeu(14)).toEqual(envDuJeu(14, {}));
    for (let h = 0; h < 24; h += 0.05) expect(Math.abs(envDuJeu(h + 0.05).ombre.force - envDuJeu(h).ombre.force)).toBeLessThan(0.08);
  });
});

describe('blocs du bord de l’écran', () => {
  const zone = { x0: 0, y0: 0, x1: 35, y1: 70 };
  it('un sol qui ne manque qu’à côté de l’écran ne retient pas le bloc à cheval sur le bord', () => {
    const bloc = { x0: 30, y0: 20, x1: 41, y1: 31 };
    expect(trousSous([{ x0: 35, y0: 0, x1: 99, y1: 64 }], bloc, zone)).toBe(false);
    expect(trousSous([{ x0: 32, y0: 0, x1: 99, y1: 64 }], bloc, zone)).toBe(true);
    expect(trousSous([{ x0: 0, y0: 0, x1: 20, y1: 70 }], bloc, zone)).toBe(false);
    expect(trousSous([], bloc, zone)).toBe(false);
  });
  it('le sol demandé en premier couvre ces blocs en entier', () => {
    expect(autourDesBlocs({ x0: 3, y0: -2, x1: 35, y1: 70 }, 11)).toEqual({ x0: 0, y0: -11, x1: 44, y1: 77 });
  });
});
