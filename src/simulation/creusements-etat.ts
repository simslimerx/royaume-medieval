import { RESSOURCES, type IdRessource } from '../donnees/ressources';

/**
 * Les sous-sols creusés (`EtatDemeures.creusements`). Le trou appartient au TERRAIN : des cases d'un demi-mètre, dans le repère du pays, par niveau.
 * Une pièce ôtée puis retracée au même endroit ne se recreuse donc pas, et ne rend pas sa pierre deux fois ; le trou survit à une ruine. Absent :
 * rien n'est creusé, et l'on peut creuser quand même.
 */
export interface Trou {
  /** −1 ou −2. */
  readonly n: number;
  /** Ligne, première case, longueur ; dans l'ordre. */
  readonly plages: readonly (readonly [number, number, number])[];
}
/** Ce qu'un coup de pioche a sorti d'autre que de la pierre, pour le dire une journée (`trouvailles`, `sous-sols.ts`). */
export interface Trouvaille { readonly pas: number; readonly ressource: IdRessource; readonly x: number; readonly y: number }
export interface Creusements { readonly trous: readonly Trou[]; readonly trouve?: readonly Trouvaille[] }

const entier = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < 8192;
/** Relit une sauvegarde. Ce qui est illisible est laissé, jamais d'erreur. */
export function relireCreusements(v: unknown): Creusements | undefined {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return undefined;
  const { trous, trouve } = v as { trous?: unknown; trouve?: unknown };
  const dits = (Array.isArray(trouve) ? trouve : []).filter((t): t is Trouvaille => typeof t === 'object' && t !== null && [t.pas, t.x, t.y].every(Number.isFinite) && typeof t.ressource === 'string' && Object.hasOwn(RESSOURCES, t.ressource)).map(({ pas, ressource, x, y }) => ({ pas, ressource, x, y }));
  const vus = new Set<number>();
  return {
    trous: (Array.isArray(trous) ? trous : []).flatMap((t: unknown): Trou[] => {
      const { n, plages } = (typeof t === 'object' && t !== null ? t : {}) as Record<string, unknown>;
      if ((n !== -1 && n !== -2) || vus.has(n) || !Array.isArray(plages)) return [];
      vus.add(n);
      const l = plages.filter((p): p is [number, number, number] => Array.isArray(p) && p.length === 3 && p.every(entier) && p[2] > 0);
      return l.length ? [{ n, plages: l }] : [];
    }),
    ...(dits.length && { trouve: dits }),
  };
}
