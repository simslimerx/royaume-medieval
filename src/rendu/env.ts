import type { Climat } from '../carte/contrat';
import type { Env, Saison } from './contrat';
import { melanger } from './palette';

const adoucir = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export const LEVER = 6;
export const COUCHER = 20;
const NUIT = '#6672b4';

/** Couleurs d'ambiance au fil de la journée (la première et la dernière sont identiques). */
const AMBIANCES: readonly (readonly [number, string])[] = [
  [0, NUIT],
  [4.8, NUIT],
  [5.8, '#8d89b8'],
  [6.8, '#f3b790'],
  [8, '#ffe6c2'],
  [10, '#ffffff'],
  [15.5, '#ffffff'],
  [17.5, '#ffe9c4'],
  [19, '#f9b581'],
  [20, '#b97e90'],
  [21, '#7e7cb2'],
  [22, NUIT],
  [24, NUIT],
];

export interface OptionsEnv {
  saison?: Saison;
  /** Absent = plein été sans neige. */
  climat?: Climat;
  pxParM?: number;
  temps?: number;
}

/**
 * Environnement à une heure donnée (ramenée dans 0..24).
 * Les ombres partent vers la gauche le matin, vers le bas à midi, vers la droite le soir :
 * toujours un peu vers le bas de l'écran, pour rester d'accord avec la lumière peinte en haut à gauche.
 */
export function envPourHeure(heure: number, options: OptionsEnv = {}): Env {
  const h = ((heure % 24) + 24) % 24;
  const nuit = 1 - adoucir(5, 7.2, h) * (1 - adoucir(18.8, 21.5, h));

  const t = Math.max(0, Math.min(1, (h - LEVER) / (COUCHER - LEVER)));
  const longueur = 0.55 + 1.25 * Math.pow(1 - Math.sin(Math.PI * t), 1.2);
  const vx = -Math.cos(Math.PI * t);
  const vy = 0.68;
  const n = Math.hypot(vx, vy);
  // La lune éclaire faiblement depuis le haut à gauche.
  const jour = 1 - nuit;
  const dx = (vx / n) * longueur * jour + 0.32 * nuit;
  const dy = (vy / n) * longueur * jour + 0.5 * nuit;
  // Ombre presque nulle quand soleil et lune se relaient, puis douce sous la lune.
  const force = 0.92 * adoucir(0.15, 1, jour) + 0.4 * adoucir(0.4, 1, nuit);

  let ambiance = NUIT;
  for (let i = 1; i < AMBIANCES.length; i++) {
    const [h0, c0] = AMBIANCES[i - 1]!;
    const [h1, c1] = AMBIANCES[i]!;
    if (h <= h1) {
      ambiance = melanger(c0, c1, (h - h0) / (h1 - h0));
      break;
    }
  }
  return {
    heure: h,
    nuit,
    ombre: { dx, dy, force },
    ambiance,
    saison: options.saison ?? options.climat?.saison ?? 'ete',
    ...(options.climat ? { climat: options.climat } : {}),
    pxParM: options.pxParM ?? 40,
    temps: options.temps ?? 0,
  };
}
