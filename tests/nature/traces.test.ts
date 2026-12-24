import { describe, expect, it } from 'vitest';
import { ESPECES } from '../../src/carte/contrat';
import { type Marcheur, type Piste, type Traces, dessinerTraces, empriseTraces, milieuDuTerrain, tassement } from '../../src/rendu/nature/traces';
import { carteEssai, climatEssai } from '../terrain/cartes';

const QUI: Marcheur[] = ['personne', ...ESPECES.filter((e) => e !== 'poisson')];
const TOUT = { x0: -50, y0: -50, x1: 50, y1: 50 };
const neige = (n = 1, glace = 0) => () => ({ neige: n, glace });
const droit = (l: number) => Array.from({ length: l + 1 }, (_, x) => ({ x, y: Math.sin(x / 3) }));

/** Contexte qui note chaque forme remplie, avec sa couleur. */
function formes(t: Traces, zone = TOUT, milieu = neige()): { liste: string[]; remplissages: number; xs: number[] } {
  let [lot, forme]: [string[], string] = [[], ''];
  const res = { liste: [] as string[], remplissages: 0, xs: [] as number[] };
  const point = (x: number, y: number): void => {
    expect(Number.isFinite(x + y)).toBe(true);
    res.xs.push(x);
    forme += `${x.toFixed(5)},${y.toFixed(5)} `;
  };
  const ctx = {
    fillStyle: '',
    beginPath: () => (lot = []),
    moveTo: (x: number, y: number) => ((forme = ''), point(x, y)),
    lineTo: point,
    closePath: () => lot.push(forme),
    fill() {
      res.remplissages++;
      res.liste.push(...lot.map((f) => `${ctx.fillStyle}|${f}`));
    },
  };
  dessinerTraces(ctx as unknown as CanvasRenderingContext2D, t, zone, { milieu, echelle: 64 });
  return res;
}
const piste = (plus: Partial<Piste> = {}): Piste => ({ graine: 4, qui: 'personne', chemin: droit(20), age: 0, ...plus });

describe('traces dans la neige', () => {
  it('chaque marcheur laisse une piste, au pas et à la course', () => {
    for (const qui of QUI) for (const allure of ['marche', 'course'] as const) expect(formes({ pistes: [piste({ qui, allure })] }).liste.length, qui).toBeGreaterThan(10);
  });

  it('ne marque ni le sol nu ni une trace recouverte', () => {
    expect(formes({ pistes: [piste()], sentiers: [{ graine: 1, chemin: droit(20), passages: 1 }] }, TOUT, neige(0)).remplissages).toBe(0);
    expect(formes({ pistes: [piste({ age: 1 })], sentiers: [{ graine: 1, chemin: droit(20), passages: 1, age: 1 }] }).remplissages).toBe(0);
    expect(formes({ pistes: [piste({ chemin: [] }), piste({ chemin: [{ x: 0, y: 0 }] }), piste({ chemin: [{ x: 1, y: 1 }, { x: 1, y: 1 }] })] }).remplissages).toBe(0);
  });

  it('prolonger la piste, ou en oublier le début, ne déplace aucun pas', () => {
    const long = new Set(formes({ pistes: [piste()] }).liste);
    const court = formes({ pistes: [piste({ chemin: droit(20).slice(0, 13) })] }).liste;
    expect(court.length).toBeGreaterThan(20);
    expect(court.every((f) => long.has(f))).toBe(true);
    const l = [0, 1, 2, 3, 4].reduce((s, i) => s + Math.hypot(1, Math.sin((i + 1) / 3) - Math.sin(i / 3)), 0);
    // Le tout premier pas après la coupe peut tourner un peu : son amont a disparu.
    const coupe = formes({ pistes: [piste({ chemin: droit(20).slice(5), depart: l })] }).liste.filter((f) => +f.split('|')[1]!.split(',')[0]! > 6);
    expect(coupe.length).toBeGreaterThan(20);
    expect(coupe.every((f) => long.has(f))).toBe(true);
  });

  it('deux blocs voisins peignent les mêmes formes à leur frontière', () => {
    const t: Traces = { pistes: QUI.map((qui, i) => piste({ qui, graine: i })), sentiers: [{ graine: 2, chemin: droit(20), passages: 0.95 }] };
    const pres = (l: string[]): string[] => l.filter((f) => f.split('|')[1]!.trim().split(' ').some((q) => Math.abs(+q.split(',')[0]! - 8) < 0.1));
    const [a, b, tout] = [{ ...TOUT, x1: 8 }, { ...TOUT, x0: 8 }, TOUT].map((z) => pres(formes(t, z).liste));
    expect(tout!.length).toBeGreaterThan(5);
    expect(a).toEqual(tout);
    expect(b).toEqual(tout);
  });

  it('reste bon marché : peu de remplissages, et rien loin de la zone', () => {
    const pistes = Array.from({ length: 40 }, (_, i) => piste({ graine: i, qui: QUI[i % QUI.length]!, age: (i % 4) / 5 }));
    expect(formes({ pistes }).remplissages).toBeLessThan(20);
    expect(formes({ pistes }, { x0: 30, y0: 30, x1: 34, y1: 34 }).remplissages).toBe(0);
  });

  it('lit la neige du terrain : mince sous les sapins, rien sur l’eau libre ni sur une route', () => {
    const carte = carteEssai(48, 3, (x) => (x < 16 ? { sol: 'foret', essence: 'coniferes' } : x < 32 ? { sol: 'plaine' } : { sol: 'eau', eau: 'lac' }));
    const zone = { x0: 0, y0: 0, x1: 48, y1: 48 };
    const hiver = milieuDuTerrain(carte, climatEssai({ hiver: 1 }, 1, 1), zone, { echelle: 32, degage: (_, y) => y > 40, arbres: [{ x: 24, y: 10, rayon: 3 }] });
    expect(hiver(6, 24).neige).toBeLessThan(hiver(24, 24).neige * 0.7);
    expect(hiver(24, 10).neige).toBeLessThan(hiver(24, 24).neige * 0.7);
    expect(hiver(42, 24).glace).toBeGreaterThan(0.6);
    expect(hiver(24, 44)).toEqual({ neige: 0, glace: 0 });
    expect(milieuDuTerrain(carte, climatEssai({ hiver: 1 }, 1, 0), zone, { echelle: 32 })(42, 24)).toEqual({ neige: 0, glace: 0 });
  });

  it('tasse la neige peu à peu, et borne la zone à repeindre', () => {
    expect(tassement(0)).toBe(0);
    expect(tassement(3)).toBeLessThan(0.2);
    expect(tassement(60)).toBeGreaterThan(0.95);
    expect(empriseTraces(piste(), 19).x0).toBe(17);
  });
});
