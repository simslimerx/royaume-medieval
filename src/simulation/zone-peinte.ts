import type { Vec } from '../rendu/contrat';
import type { ZoneDeTravail } from './contrat';
import { ZONE_PEINTE } from './donnees/embauche';

/** LA ZONE PEINTE d'un travail (décision du créateur : la zone d'abord, la tâche ensuite). Une zone est à un employé, pour une seule tâche. */

export interface CasePeinte { x: number; y: number }
/** Les cases touchées par le doigt, en une zone ; null : rien de peint, ou trop. */
export function zonePeinte(cases: readonly CasePeinte[]): ZoneDeTravail | null {
  const par = new Map<number, Set<number>>();
  for (const { x, y } of cases) {
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0) return null;
    let l = par.get(y);
    if (!l) par.set(y, (l = new Set()));
    l.add(x);
  }
  const lignes = [...par].sort(([a], [b]) => a - b).map(([y, l]) => {
    const r = [y];
    for (const x of [...l].sort((a, b) => a - b)) if (r.length > 1 && r[r.length - 1] === x) r[r.length - 1] = x + 1; else r.push(x, x + 1);
    return r;
  });
  return entourer(lignes);
}
/** Le rond qui contient ces rangées. */
function entourer(lignes: readonly (readonly number[])[], max = ZONE_PEINTE.max): ZoneDeTravail | null {
  const n = lignes.reduce((s, l) => s + nombreDeLaRangee(l), 0);
  if (!n || n > max) return null;
  const [y0, y1] = [lignes[0]![0]!, lignes.at(-1)![0]! + 1];
  const [x0, x1] = [Math.min(...lignes.map((l) => l[1]!)), Math.max(...lignes.map((l) => l.at(-1)!))];
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, rayon: Math.hypot(x1 - x0, y1 - y0) / 2, cases: lignes };
}
const nombreDeLaRangee = (l: readonly number[]): number => { let n = 0; for (let i = 1; i < l.length; i += 2) n += l[i + 1]! - l[i]!; return n; };
export const nombreDeCases = (z: ZoneDeTravail): number => (z.cases ?? []).reduce((s, l) => s + nombreDeLaRangee(l), 0);
/** Toutes ses cases, pour la repeindre ou la dessiner. */
export const casesPeintes = (z: ZoneDeTravail): CasePeinte[] => (z.cases ?? []).flatMap((l) => { const r: CasePeinte[] = []; for (let i = 1; i < l.length; i += 2) for (let x = l[i]!; x < l[i + 1]!; x++) r.push({ x, y: l[0]! }); return r; });
export function dansLaZone(z: ZoneDeTravail, p: Vec): boolean {
  if (Math.hypot(p.x - z.x, p.y - z.y) > z.rayon + 1e-9) return false;
  if (!z.cases) return true;
  const [x, y] = [Math.floor(p.x), Math.floor(p.y)];
  const l = z.cases.find((q) => q[0] === y);
  if (l) for (let i = 1; i < l.length; i += 2) if (x >= l[i]! && x < l[i + 1]!) return true;
  return false;
}
/** Relit une sauvegarde ; rien de lisible : pas de cases, et la zone est son rond. */
export function relireCases(v: unknown, max?: number): ZoneDeTravail | null {
  if (!Array.isArray(v) || !v.length) return null;
  let avant = -1;
  for (const l of v as unknown[]) {
    if (!Array.isArray(l) || l.length < 3 || l.length % 2 !== 1 || !l.every((n) => Number.isInteger(n) && n >= 0) || l[0] <= avant) return null;
    for (let i = 2; i < l.length; i++) if (l[i] <= (i === 2 ? l[1] : l[i - 1])) return null;
    avant = l[0] as number;
  }
  return entourer(v as number[][], max);
}
