import type { Priorite } from './contrat';

/** Ce que l'état retient de la terre creusée et remblayée, et sa relecture. Rien du modèle ici : `sauvegarde.ts` lit ce fichier. */

export type GenreTerre = 'creuser' | 'remblayer';
/** Une case d'un mètre : son coin haut-gauche, en mètres entiers du monde. */
export interface CaseTerre {
  readonly x: number;
  readonly y: number;
}
/** Une case faite. `depuis` : le pas où elle a été creusée ou comblée ; pour un canal, celui où l'eau est venue. */
export interface CaseCanal extends CaseTerre {
  readonly depuis: number;
}
export interface ProjetTerre {
  readonly id: string;
  readonly genre: GenreTerre;
  /** Ce qu'il reste à faire, dans l'ordre. La première est la case attaquée. */
  readonly cases: readonly CaseTerre[];
  /** Cases en tout, celles déjà faites comprises. */
  readonly total: number;
  /** Heures déjà faites sur la case attaquée. */
  readonly fait: number;
  readonly priorite: Priorite;
}
export interface Terrassement {
  /** Creusées et en eau ; creusées et sèches ; eau de la carte comblée. Une case n'est jamais dans deux listes. */
  readonly canaux: readonly CaseCanal[];
  readonly fosses: readonly CaseCanal[];
  readonly remblais: readonly CaseCanal[];
  readonly projets: readonly ProjetTerre[];
  /** Terre sortie, pas encore réemployée : une case creusée en donne une, une case comblée en prend une. */
  readonly deblais: number;
  /** Des cases qu'il a fallu laisser en route, et pourquoi. */
  readonly laisse?: { readonly pas: number; readonly raison: string; readonly x: number; readonly y: number };
}
export const TERRE_VIERGE: Terrassement = { canaux: [], fosses: [], remblais: [], projets: [], deblais: 0 };

type Brut = Record<string, unknown>;
const estObjet = (v: unknown): v is Brut => typeof v === 'object' && v !== null && !Array.isArray(v);
const entier = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0 && (v as number) < 1e5;
const positif = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);
/** Relit une sauvegarde. Ce qui est illisible est laissé. */
export function relireTerrassement(v: Brut): Terrassement {
  const cases = (l: unknown, vues: Set<string>): (CaseTerre & { brut: Brut })[] => (Array.isArray(l) ? l : []).flatMap((c) => {
    if (!estObjet(c) || !entier(c['x']) || !entier(c['y'])) return [];
    const cle = `${c['x']},${c['y']}`;
    if (vues.has(cle)) return [];
    vues.add(cle);
    return [{ x: c['x'], y: c['y'], brut: c }];
  });
  const datee = (c: CaseTerre & { brut: Brut }): CaseCanal => ({ x: c.x, y: c.y, depuis: positif(c.brut['depuis']) });
  const nue = ({ x, y }: CaseTerre): CaseTerre => ({ x, y });
  const faites = new Set<string>();
  const [prevues, ids] = [new Set<string>(), new Set<string>()];
  const { laisse } = v;
  return {
    canaux: cases(v['canaux'], faites).map(datee),
    fosses: cases(v['fosses'], faites).map(datee),
    remblais: cases(v['remblais'], faites).map(datee),
    projets: (Array.isArray(v['projets']) ? v['projets'] : []).flatMap((p): ProjetTerre[] => {
      if (!estObjet(p) || typeof p['id'] !== 'string' || !p['id'] || ids.has(p['id']) || (p['genre'] !== 'creuser' && p['genre'] !== 'remblayer')) return [];
      const l = cases(p['cases'], prevues).map(nue);
      if (!l.length) return [];
      ids.add(p['id']);
      return [{ id: p['id'], genre: p['genre'], cases: l, total: Math.max(l.length, positif(p['total'])), fait: positif(p['fait']), priorite: p['priorite'] === 1 || p['priorite'] === 3 ? p['priorite'] : 2 }];
    }),
    deblais: positif(v['deblais']),
    ...(estObjet(laisse) && typeof laisse['raison'] === 'string' && entier(laisse['x']) && entier(laisse['y']) && { laisse: { pas: positif(laisse['pas']), raison: laisse['raison'], x: laisse['x'], y: laisse['y'] } }),
  };
}
