import type { Carte } from '../../src/carte/contrat';
import type { ObjetScene, Vec } from '../../src/rendu/contrat';
import { creerFeuDeCamp, creerHutte, creerStere } from '../../src/rendu/chantiers';
import { envPourHeure } from '../../src/rendu/env';
import { creerExterieur } from '../../src/rendu/exterieur';
import { courbe } from '../../src/rendu/formes';
import { creerAnimaux } from '../../src/rendu/nature';
import { type Marcheur, type Traces, dessinerTraces, milieuDuTerrain } from '../../src/rendu/nature/traces';
import { creerPersonnage } from '../../src/rendu/personnages';
import { rendreScene } from '../../src/rendu/pipeline';
import { dessinerTerrain } from '../../src/rendu/terrain';
import { placer } from '../../src/rendu/volume';
import { carteEssai, climatEssai } from '../terrain/cartes';

/** Planches de contrôle des traces, regardées à l'œil (scripts/apercu-traces.mjs). Terrain et traces peints par blocs de 256 px, comme le moteur. */

const HIVER = climatEssai({ hiver: 1 }, 1, 1);
const PLAINE = carteEssai(64, 7, () => ({ sol: 'plaine' }));
/** Clairière bordée de sapins, avec un étang gelé. */
const PAYS = carteEssai(64, 9, (x, y) => (Math.hypot((x - 40) / 6.5, (y - 23) / 4.5) < 1 ? { sol: 'eau', eau: 'lac' } : y < 9 + Math.sin(x / 4) * 1.5 ? { sol: 'foret', essence: 'coniferes' } : { sol: 'plaine' }));

interface Scene { carte: Carte; x: number; y: number; l: number; h: number; e: number; traces: Traces; objets?: ObjetScene[]; textes?: [string, number, number][]; heure?: number; neige?: number; arbres?: { x: number; y: number; rayon: number }[] }

const v = (...c: number[]): Vec[] => courbe(Array.from({ length: c.length / 2 }, (_, i) => ({ x: c[i * 2]!, y: c[i * 2 + 1]! })), 10);
const ligne = (y: number, x0: number, x1: number, a = 0.15): Vec[] => Array.from({ length: 30 }, (_, i) => ({ x: x0 + ((x1 - x0) * i) / 29, y: y + Math.sin(i / 4) * a }));

const QUI: readonly [string, Marcheur, 'marche' | 'course', number?][] = [
  ['Personne, marche', 'personne', 'marche'], ['Personne, course', 'personne', 'course'], ['Enfant', 'personne', 'marche', 0.7], ['Cerf', 'cerf', 'marche'], ['Cerf, au galop', 'cerf', 'course'], ['Biche', 'biche', 'marche'],
  ['Sanglier', 'sanglier', 'marche'], ['Renard', 'renard', 'marche'], ['Lapin', 'lapin', 'marche'], ['Oiseau', 'oiseau', 'marche'], ['Canard', 'canard', 'marche'],
];

const SCENES: Record<string, () => Scene> = {
  // Chaque piste en gros plan : fraîche à gauche, puis de plus en plus vieille.
  especes: () => ({
    carte: PLAINE, x: 10, y: 10, l: 14, h: 9.2, e: 128,
    traces: { pistes: QUI.map(([, qui, allure, taille], i) => ({ graine: 3 + i, qui, allure, taille, chemin: ligne(10.75 + i * 0.8, 9, 25, 0.05), age: Array.from({ length: 30 }, (_, k) => Math.max(0, (k - 9) / 19)) })) },
    textes: QUI.map(([t], i) => [t, 10.1, 10.42 + i * 0.8]),
  }),
  scene: () => clairiere(45),
  loin: () => clairiere(22),
  nuit: () => ({ ...clairiere(45), heure: 23 }),
  redoux: () => ({ ...clairiere(45), neige: 0.5 }),
  sentier: () => ({ ...clairiere(128), x: 17.5, y: 15.5, l: 13, h: 7.5 }),
  etang: () => ({ ...clairiere(128), x: 32, y: 17, l: 11, h: 7.5 }),
};

function clairiere(e: number): Scene {
  const chemin = v(19.6, 17.4, 21, 18.4, 23, 18.6, 25, 19.6, 27, 19.7, 28.4, 20.4);
  const arbres: [string, number, number, number][] = [['sapin', 12, 11, 0], ['sapin', 17, 9.6, 1], ['sapin', 22, 10.4, 0], ['chene', 31.5, 11.6, 1], ['sapin', 38, 10, 1], ['sapin', 43, 11.6, 0], ['hetre', 11.6, 25.6, 0], ['buisson', 25.4, 26.6, 1], ['chene', 33.4, 29.4, 0]];
  const en = (o: ObjetScene[], x: number, y: number, a = 0): ObjetScene[] => o.map((q) => placer(q, x, y, a));
  return {
    carte: PAYS, x: 9.5, y: 8, l: 37, h: 23, e,
    arbres: arbres.filter(([t]) => t !== 'buisson').map(([, x, y]) => ({ x, y, rayon: 2.6 })),
    traces: {
      sentiers: [{ graine: 4, chemin, passages: 0.95 }, { graine: 5, chemin: v(19, 18.6, 18.4, 20.5, 16, 22, 14.6, 24), passages: 0.42 }],
      pistes: [
        { graine: 1, qui: 'personne', chemin: v(23, 18.8, 23.6, 21, 26, 23.4, 30, 24.6, 34, 23.2, 38, 22.4, 43, 23.6, 47, 22), age: 0.05 },
        { graine: 2, qui: 'personne', allure: 'course', chemin: v(9, 20.4, 13, 19.6, 17.6, 18.8), age: 0.1 },
        { graine: 3, qui: 'personne', taille: 0.7, chemin: v(18.8, 19, 20.4, 21.6, 22.6, 22.4, 22.2, 24.6, 19.6, 25, 19.2, 22.6, 20, 20), age: 0.2 },
        { graine: 9, qui: 'personne', chemin: v(9, 28.5, 16, 27.4, 24, 28.8, 30, 27, 47, 28), age: 0.72 },
        { graine: 11, qui: 'cerf', chemin: v(26.6, 8, 27.4, 12, 29, 15, 33.6, 16.4, 39, 16.6, 47, 15), age: 0.1 },
        { graine: 12, qui: 'biche', chemin: v(27.8, 8, 28.6, 12, 30.4, 14.2, 34, 15.6, 40, 15.8, 47, 14.2), age: 0.1 },
        { graine: 13, qui: 'sanglier', chemin: v(9, 14.4, 13, 13.6, 17, 14.6, 21, 13.4, 25, 14.6, 26, 11, 25, 8), age: 0.3 },
        { graine: 14, qui: 'renard', chemin: v(47, 26, 41, 29, 36, 26.6, 30, 29, 27, 31), age: 0.05 },
        { graine: 15, qui: 'lapin', chemin: v(25.6, 27, 23.6, 26, 21, 27.6, 17.6, 26, 15, 29, 12, 31), age: 0.05 },
        { graine: 16, qui: 'oiseau', chemin: v(29, 21.6, 29.8, 22.2, 30.6, 21.8, 31, 22.6, 30.2, 23), age: 0 },
        { graine: 17, qui: 'canard', chemin: v(37, 25, 36, 24, 36.6, 22, 38.6, 21), age: 0 },
      ],
    },
    objets: [
      ...arbres.flatMap(([t, x, y, modele], i) => creerExterieur(t, x, y, i, { graine: 30 + i * 3, modele })),
      ...en(creerHutte(4), 19, 15.6, 0.05), ...en(creerStere(1, 5), 29.8, 20.7, 0.1), ...en(creerFeuDeCamp(3, { etat: 'braises' }), 16.4, 17),
      ...en([creerPersonnage({ graine: 3, role: 'bucheron' }, { pose: 'marcher', phase: 0.2 })], 25.6, 19.6, 0.2),
      ...creerAnimaux({ id: 'a:1', espece: 'renard', x: 28, y: 30, domaine: 0.4, nombre: 1 }, 5),
    ],
  };
}

const canevas = (l: number, h: number): CanvasRenderingContext2D => {
  const c = document.createElement('canvas');
  [c.width, c.height] = [l, h];
  return c.getContext('2d', { willReadFrequently: true })!;
};

/** Peint le sol et les traces par blocs. Rend le temps des traces seules, en ms, et le nombre de blocs. */
function fond(s: Scene, bloc: number, seulement = false): { image: CanvasRenderingContext2D; ms: number; blocs: number } {
  const climat = s.neige === undefined ? HIVER : { ...HIVER, neige: s.neige, gel: s.neige };
  const [L, H] = [Math.round(s.l * s.e), Math.round(s.h * s.e)];
  const image = canevas(L, H);
  let [ms, blocs] = [0, 0];
  for (let y = 0; y < H; y += bloc) {
    for (let x = 0; x < L; x += bloc) {
      const b = canevas(bloc, bloc);
      const m = bloc / s.e;
      const [wx, wy] = [s.x + x / s.e, s.y + y / s.e];
      const zone = { x0: wx, y0: wy, x1: wx + m, y1: wy + m };
      b.scale(s.e, s.e);
      if (!seulement) dessinerTerrain(b, s.carte, wx, wy, m, m, { echelle: s.e, climat });
      b.translate(-wx, -wy);
      const t = performance.now();
      dessinerTraces(b, s.traces, zone, { echelle: s.e, milieu: milieuDuTerrain(s.carte, climat, zone, { echelle: s.e, arbres: s.arbres }) });
      ms += performance.now() - t;
      blocs++;
      image.drawImage(b.canvas, x, y);
    }
  }
  return { image, ms, blocs };
}

export const NOMS = Object.keys(SCENES);

export function peindre(nom: string): { url: string; note: string } {
  const s = SCENES[nom]!();
  const { image, ms, blocs } = fond(s, 256);
  const climat = s.neige === undefined ? HIVER : { ...HIVER, neige: s.neige, gel: s.neige };
  const ctx = canevas(image.canvas.width, image.canvas.height);
  const sol: ObjetScene = { couche: 'sol', dessiner: (c) => c.drawImage(image.canvas, s.x, s.y, s.l, s.h) };
  rendreScene(ctx, [sol, ...(s.objets ?? [])], envPourHeure(s.heure ?? 14, { pxParM: s.e, climat, temps: 1.3 }), { cx: s.x + s.l / 2, cy: s.y + s.h / 2, echelle: s.e, px: 0, py: 0, largeur: ctx.canvas.width, hauteur: ctx.canvas.height });
  ctx.fillStyle = '#3a2a2a';
  ctx.font = '600 17px Palatino, Georgia, serif';
  for (const [t, x, y] of s.textes ?? []) ctx.fillText(t, (x - s.x) * s.e, (y - s.y) * s.e);
  // Couture : les traces seules, par blocs puis d'un seul tenant, comparées point par point.
  const lire = (b: number): Uint8ClampedArray => { const i = fond(s, b, true).image; return i.getImageData(0, 0, i.canvas.width, i.canvas.height).data; };
  const [a, b] = [lire(256), lire(Math.max(ctx.canvas.width, ctx.canvas.height))];
  let ecart = 0;
  let nb = 0;
  let joints = 0;
  for (let i = 3; i < a.length; i += 4) {
    const d = Math.abs(a[i]! - b[i]!);
    ecart = Math.max(ecart, d);
    if (d <= 8) continue;
    nb++;
    const [x, y] = [((i - 3) / 4) % ctx.canvas.width, Math.floor((i - 3) / 4 / ctx.canvas.width)];
    if ([x, y].some((k) => k > 2 && (k % 256 < 2 || k % 256 > 253))) joints++;
  }
  return { url: ctx.canvas.toDataURL('image/png'), note: `${(ms / blocs).toFixed(2)} ms par bloc (${blocs}), couture : écart d'opacité max ${ecart}/255, ${nb} points au-delà de 8, dont ${joints} près d'un joint` };
}
