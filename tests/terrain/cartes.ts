import { type Carte, type Climat, EAUX, ESSENCES, type Essence, ROCHES, type Roche, SAISONS, SOLS, type Saison, type Sol } from '../../src/carte/contrat';
import { bruitDoux } from '../../src/rendu/terrain/bruit';

/** Petites cartes d'essai, sans le générateur : une formule donne le sol de chaque case. */

export interface CaseEssai {
  sol: Sol;
  eau?: 'riviere' | 'lac' | 'ocean';
  essence?: Essence;
  roche?: Roche;
  relief?: number;
}

export function carteEssai(cote: number, graine: number, en: (x: number, y: number) => CaseEssai): Carte {
  const n = cote * cote;
  const carte: Carte = { graine, taille: 'petite', cote, sols: new Uint8Array(n), eaux: new Uint8Array(n), relief: new Uint8Array(n), varietes: new Uint8Array(n), depart: { x: 0, y: 0 }, lieux: [], gisements: [] };
  for (let y = 0; y < cote; y++) {
    for (let x = 0; x < cote; x++) {
      const c = en(x + 0.5, y + 0.5);
      const i = y * cote + x;
      carte.sols[i] = SOLS.indexOf(c.sol);
      carte.eaux[i] = c.sol === 'eau' ? EAUX.indexOf(c.eau ?? 'riviere') : 0;
      carte.varietes[i] = c.sol === 'foret' ? ESSENCES.indexOf(c.essence ?? 'feuillus') : c.sol === 'montagne' ? ROCHES.indexOf(c.roche ?? 'granit') : 0;
      carte.relief[i] = Math.round(c.relief ?? 40);
    }
  }
  return carte;
}

export function climatEssai(poids: Partial<Record<Saison, number>>, neige = 0, gel = 0): Climat {
  const p = Object.fromEntries(SAISONS.map((s) => [s, poids[s] ?? 0])) as Record<Saison, number>;
  return { saison: SAISONS.reduce((a, b) => (p[b] > p[a] ? b : a)), jourDeSaison: 1, annee: 1, poids: p, neige, gel };
}

const onde = (x: number, y: number, k: number, l: number): number => bruitDoux(x / l, y / l, k) * 2 - 1;

/** Paysage complet de `cote` mètres : massif, forêts, coteaux, lac, rivière, marais et océan. */
export function paysage(cote = 200, graine = 5): Carte {
  const k = cote / 200;
  return carteEssai(cote, graine, (X, Y) => {
    const x = X / k + onde(X, Y, 1, 22) * 7 + onde(X, Y, 2, 9) * 2.5;
    const y = Y / k + onde(X, Y, 3, 22) * 7 + onde(X, Y, 4, 9) * 2.5;
    const cime = 1 - Math.hypot((x - 45) / 48, (y - 38) / 36);
    const relief = 40 + Math.max(0, cime + 0.35) * 130 + onde(X, Y, 5, 30) * 12;
    const mer = x + y * 0.35 - 218;
    if (mer > 0) return { sol: 'eau', eau: 'ocean', relief: 0 };
    const lac = Math.hypot((x - 118) / 22, (y - 128) / 15);
    if (lac < 1) return { sol: 'eau', eau: 'lac', relief: 30 };
    const riv = Math.abs(x - (92 + 30 * Math.sin(y / 34) + (y - 60) * 0.25));
    if (riv < 3.4 && y < 122 && y > 18) return { sol: 'eau', eau: 'riviere', relief: 30 };
    const riv2 = Math.abs(y - (128 + 14 * Math.sin(x / 26)));
    if (riv2 < 3.8 && x > 120) return { sol: 'eau', eau: 'riviere', relief: 20 };
    if (mer > -7 || lac < 1.13) return { sol: 'rive', relief: 24 };
    if (cime > 0) return { sol: 'montagne', roche: ROCHES[Math.floor((x - 5) / 24) & 3], relief };
    if (cime > -0.28) return { sol: 'coteau', relief };
    if (riv < 5 && onde(X, Y, 6, 12) > -0.1) return { sol: 'rive', relief: 30 };
    if (Math.hypot(x - 150, y - 165) < 20) return { sol: 'humide', relief: 24 };
    if (onde(X, Y, 7, 42) + (y - 100) / 300 > 0.12) return { sol: 'foret', essence: ESSENCES[Math.floor((x + y * 0.4) / 42) % 5], relief };
    return { sol: 'plaine', relief };
  });
}
