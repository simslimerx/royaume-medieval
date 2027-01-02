import type { Boite } from '../../rendu/formes';
import { COTE_DALLE, type Dallage } from '../contrat';

/**
 * Sols peints dehors, rangés en îlots : toutes les cases qui se touchent, quel que soit leur sol. Le dessin d'un îlot ne
 * dépend que de lui (ses bordures se partagent la longueur de son contour), et il est ancré sur le monde : deux tuiles
 * voisines qui le peignent chacune de leur côté se raccordent exactement.
 */

/** Débord du dessin autour des cases (m) : bordure, terre nue et brins d'herbe. */
const DEBORD = 0.75;

export interface Ilot {
  /** Résume tout ce qu'il contient : deux îlots de même clé se dessinent pareil. */
  cle: string;
  boite: Boite;
  /** Prêt pour `creerDallages`. */
  dallages: Pick<Dallage, 'sol' | 'graine' | 'cases'>[];
}

/** Suite de cases d'une ligne : ligne, début, fin (exclue), rang du sol. */
interface Plage {
  y: number;
  a: number;
  b: number;
  sol: number;
}
interface IlotLocal extends Ilot {
  plages: readonly Plage[];
}

/** Empreinte courte d'un texte (deux fois 32 bits). */
function empreinte(texte: string): string {
  let [h, k] = [0x811c9dc5, 0x9e3779b9];
  for (let i = 0; i < texte.length; i++) {
    const c = texte.charCodeAt(i);
    h = Math.imul(h ^ c, 0x01000193);
    k = Math.imul(k ^ c, 0x85ebca6b) ^ (k >>> 13);
  }
  return (h >>> 0).toString(36) + (k >>> 0).toString(36);
}

const connus = new WeakMap<readonly Dallage[], readonly IlotLocal[]>();

export function ilotsDe(dallages: readonly Dallage[]): readonly IlotLocal[] {
  let res = connus.get(dallages);
  if (!res) connus.set(dallages, (res = separer(dallages)));
  return res;
}

function separer(dallages: readonly Dallage[]): IlotLocal[] {
  const lignes = new Map<number, Plage[]>();
  dallages.forEach((d, sol) => d.cases.lignes.forEach((l, y) => {
    for (let i = 0; i < l.length; i += 2) {
      const p = { y, a: l[i]!, b: l[i + 1]!, sol };
      const q = lignes.get(y);
      if (q) q.push(p);
      else lignes.set(y, [p]);
    }
  }));
  const plages = [...lignes.keys()].sort((a, b) => a - b).flatMap((y) => lignes.get(y)!.sort((a, b) => a.a - b.a));
  const rang = new Map(plages.map((p, i) => [p, i]));
  const chef = plages.map((_, i) => i);
  const tete = (i: number): number => {
    while (chef[i] !== i) i = chef[i] = chef[chef[i]!]!;
    return i;
  };
  for (const [y, l] of lignes) {
    // Même ligne, puis ligne suivante : se toucher par un coin compte aussi.
    for (const autre of [l, lignes.get(y + 1) ?? []]) {
      let k = 0;
      for (const p of l) {
        while (k < autre.length && autre[k]!.b < p.a) k++;
        for (let n = k; n < autre.length && autre[n]!.a <= p.b; n++) if (autre[n] !== p) chef[tete(rang.get(autre[n]!)!)] = tete(rang.get(p)!);
      }
    }
  }
  const groupes = new Map<number, Plage[]>();
  plages.forEach((p, i) => {
    const t = tete(i);
    const g = groupes.get(t);
    if (g) g.push(p);
    else groupes.set(t, [p]);
  });
  return [...groupes.values()].map((g) => {
    const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    for (const p of g) [b.x0, b.y0, b.x1, b.y1] = [Math.min(b.x0, p.a), Math.min(b.y0, p.y), Math.max(b.x1, p.b), Math.max(b.y1, p.y + 1)];
    const sols = [...new Set(g.map((p) => p.sol))].sort((x, y) => x - y);
    return {
      cle: empreinte(sols.map((s) => `${dallages[s]!.sol}#${dallages[s]!.graine}=${g.filter((p) => p.sol === s).map((p) => `${p.y}:${p.a}-${p.b}`).join()}`).join(';')),
      boite: { x0: b.x0 * COTE_DALLE - DEBORD, y0: b.y0 * COTE_DALLE - DEBORD, x1: b.x1 * COTE_DALLE + DEBORD, y1: b.y1 * COTE_DALLE + DEBORD },
      dallages: sols.map((s) => {
        const { sol, graine, cases } = dallages[s]!;
        const siennes: number[][] = Array.from({ length: b.y1 + 1 }, () => []);
        for (const p of g) if (p.sol === s) siennes[p.y]!.push(p.a, p.b);
        return { sol, graine, cases: { largeur: cases.largeur, hauteur: cases.hauteur, lignes: siennes } };
      }),
      plages: g,
    };
  });
}

/** Îlots dont le dessin touche une place du monde. */
export function ilotsSous(dallages: readonly Dallage[], r: Boite): Ilot[] {
  const z = { x0: (r.x0 - DEBORD) / COTE_DALLE, y0: (r.y0 - DEBORD) / COTE_DALLE, x1: (r.x1 + DEBORD) / COTE_DALLE, y1: (r.y1 + DEBORD) / COTE_DALLE };
  return ilotsDe(dallages).filter((i) => i.boite.x0 < r.x1 && i.boite.x1 > r.x0 && i.boite.y0 < r.y1 && i.boite.y1 > r.y0 && i.plages.some((p) => p.y < z.y1 && p.y + 1 > z.y0 && p.a < z.x1 && p.b > z.x0));
}
/** Résumé d'une liste d'îlots ; vide s'il n'y en a pas. */
export const cleIlots = (l: readonly Ilot[]): string => (l.length ? `|D${l.map((i) => i.cle).join('+')}` : '');
/** Seulement ce que l'atelier doit savoir. */
export const pourAtelier = (l: readonly Ilot[]): Ilot[] => l.map(({ cle, boite, dallages }) => ({ cle, boite, dallages }));

/** Un sol peint vu de loin, en rectangles (m) : les lignes pareilles qui se suivent n'en font qu'un. */
export interface Aplat {
  sol: string;
  r: Boite;
}
const aplats = new WeakMap<readonly Dallage[], readonly Aplat[]>();
export function aplatsDe(dallages: readonly Dallage[]): readonly Aplat[] {
  let res = aplats.get(dallages);
  if (!res) {
    aplats.set(dallages, (res = dallages.flatMap(({ sol, cases }) => {
      const faits: Aplat[] = [];
      let ouverts = new Map<string, Aplat>();
      cases.lignes.forEach((l, y) => {
        const suite = new Map<string, Aplat>();
        for (let i = 0; i < l.length; i += 2) {
          const cle = `${l[i]}-${l[i + 1]}`;
          const q = ouverts.get(cle) ?? { sol, r: { x0: l[i]! * COTE_DALLE, y0: y * COTE_DALLE, x1: l[i + 1]! * COTE_DALLE, y1: 0 } };
          if (!ouverts.has(cle)) faits.push(q);
          q.r.y1 = (y + 1) * COTE_DALLE;
          suite.set(cle, q);
        }
        ouverts = suite;
      });
      return faits;
    })));
  }
  return res;
}
