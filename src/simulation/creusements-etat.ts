/**
 * Les sous-sols creusés (`EtatDemeures.creusements`). Le trou appartient au TERRAIN : des cases d'un demi-mètre, dans le repère du pays, par niveau.
 * Une pièce ôtée puis retracée au même endroit ne se recreuse donc pas, et ne rend pas sa pierre deux fois ; le trou survit à une ruine. PRÉSENT : les
 * sous-sols sont allumés dans ce pays. Absent : rien de tout cela n'existe.
 */
export interface Trou {
  /** −1 ou −2. */
  readonly n: number;
  /** Ligne, première case, longueur ; dans l'ordre. */
  readonly plages: readonly (readonly [number, number, number])[];
}
export interface Creusements { readonly trous: readonly Trou[] }
export const SANS_TROU: Creusements = { trous: [] };

const entier = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < 8192;
/** Relit une sauvegarde. Ce qui est illisible est laissé, jamais d'erreur. */
export function relireCreusements(v: unknown): Creusements | undefined {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return undefined;
  const { trous } = v as { trous?: unknown };
  const vus = new Set<number>();
  return {
    trous: (Array.isArray(trous) ? trous : []).flatMap((t: unknown): Trou[] => {
      const { n, plages } = (typeof t === 'object' && t !== null ? t : {}) as Record<string, unknown>;
      if ((n !== -1 && n !== -2) || vus.has(n) || !Array.isArray(plages)) return [];
      vus.add(n);
      const l = plages.filter((p): p is [number, number, number] => Array.isArray(p) && p.length === 3 && p.every(entier) && p[2] > 0);
      return l.length ? [{ n, plages: l }] : [];
    }),
  };
}
