import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { IDS_LEGENDE } from '../src/donnees/legendes';
import { type IdRessource, RESSOURCES } from '../src/donnees/ressources';
import { IMAGES_PROVISOIRES, RESSOURCES_DESSINEES, dessinerRessource } from '../src/rendu/ressources';

type Matrice = [number, number, number, number, number, number];

/** Contexte factice : suit la transformation, relève où l'on peint, et refuse les nombres invalides. */
function fauxContexte(journal: Journal) {
  let m: Matrice = [1, 0, 0, 1, 0, 0];
  const pile: Matrice[] = [];
  let chemin: [number, number][] = [];
  const mult = (a: number, b: number, c: number, d: number, e: number, f: number): void => {
    const [p, q, r, s, u, v] = m;
    m = [p * a + r * b, q * a + s * b, p * c + r * d, q * c + s * d, p * e + r * f + u, q * e + s * f + v];
  };
  const noter = (x: number, y: number): void => void chemin.push([m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]);
  const peindre = (cible: Record<string, unknown>, quoi: string): void => {
    journal.gestes.push(`${quoi} ${String(cible[quoi === 'fill' ? 'fillStyle' : 'strokeStyle'])} ${chemin.map((p) => p.map((n) => n.toFixed(2)).join()).join(' ')}`);
    journal.points.push(...chemin);
  };
  const base: Record<string, unknown> = {
    canvas: { width: 96, height: 96 },
    globalAlpha: 1,
    // Le lingot prend le grain des métaux, peint au pixel.
    createPattern: () => ({ setTransform: () => undefined }),
    getImageData: (_x: number, _y: number, l: number, h: number) => ({ data: new Uint8ClampedArray(l * h * 4) }),
    getTransform: () => ({ a: m[0], b: m[1], c: m[2], d: m[3], e: m[4], f: m[5] }),
    createLinearGradient: () => ({ addColorStop: () => undefined, toString: () => 'degrade' }),
    createRadialGradient: () => ({ addColorStop: () => undefined, toString: () => 'degrade' }),
    save: () => void pile.push([...m]),
    restore: () => void (m = pile.pop() ?? m),
    translate: (x: number, y: number) => mult(1, 0, 0, 1, x, y),
    scale: (x: number, y: number) => mult(x, 0, 0, y, 0, 0),
    rotate: (a: number) => mult(Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0),
    beginPath: () => void (chemin = []),
    moveTo: noter,
    lineTo: noter,
    fill() { peindre(base, 'fill'); },
    stroke() { peindre(base, 'stroke'); },
  };
  return new Proxy(base, {
    get: (cible, cle: string) => {
      const v = cle in cible ? cible[cle] : () => undefined;
      return typeof v !== 'function' ? v : (...args: unknown[]) => {
        for (const a of args) if (typeof a === 'number' && !Number.isFinite(a)) throw new Error(`${cle} : nombre invalide`);
        return (v as (...a: unknown[]) => unknown)(...args);
      };
    },
    set: (cible, cle: string, valeur) => {
      cible[cle] = valeur;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
}

interface Journal { gestes: string[]; points: [number, number][] }
let journal: Journal;

function relever(id: IdRessource, taille: number, nuit = false): Journal & { poses: number } {
  journal = { gestes: [], points: [] };
  let poses = 0;
  const ecran = fauxContexte({ gestes: [], points: [] });
  ecran.drawImage = () => void poses++;
  dessinerRessource(ecran, id, taille, { nuit });
  return { ...journal, poses };
}

beforeAll(() => {
  vi.stubGlobal('DOMMatrix', class {});
  vi.stubGlobal('document', { createElement: () => { const ctx = fauxContexte(journal); return { getContext: () => ctx }; } });
});
afterAll(() => {
  vi.unstubAllGlobals();
});

describe('images des ressources', () => {
  // Les métaux de légende et le lingot d'or ne sont dans aucune liste, mais ont leur image.
  const ids = [...(Object.keys(RESSOURCES) as IdRessource[]), ...IDS_LEGENDE, 'lingot_or' as const];

  it('chaque ressource a une image, et aucune image n’est orpheline', () => {
    expect([...RESSOURCES_DESSINEES].sort()).toEqual([...ids].sort());
  });

  for (const id of ids) {
    it(`${RESSOURCES[id].nom} : remplit son carré, de jour comme de nuit`, () => {
      for (const taille of [32, 96]) for (const nuit of [false, true]) {
        const { gestes, points, poses } = relever(id, taille, nuit);
        expect(gestes.length).toBeGreaterThan(5);
        expect(poses).toBeGreaterThan(1);
        const [xs, ys] = [points.map((p) => p[0] / taille), points.map((p) => p[1] / taille)];
        const [l, h] = [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
        expect(Math.max(l, h)).toBeGreaterThan(0.7);
        expect(Math.min(l, h)).toBeGreaterThan(0.4);
      }
    });
  }

  it('deux ressources n’ont jamais le même dessin, et un dessin est toujours le même', () => {
    // Une image provisoire est celle d'une autre, et le dit. La liste se vide à mesure que les images se font.
    const finies = ids.filter((id) => !Object.hasOwn(IMAGES_PROVISOIRES, id));
    expect(new Set(finies.map((id) => relever(id, 32).gestes.join('\n'))).size).toBe(finies.length);
    const dessins = ids.map((id) => relever(id, 32).gestes.join('\n'));
    expect(ids.map((id) => relever(id, 32).gestes.join('\n'))).toEqual(dessins);
  });
});
