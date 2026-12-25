import { type IdOutil, type IdQualite, OUTILS_VRAIS, QUALITES } from './donnees/outils';

/** Ce que l'état retient des vrais outils, et sa relecture. Rien du modèle ici : `sauvegarde.ts` lit ce fichier. */

/** Un outil réel. Chacun compte pour un dans la ressource `outils` des réserves : c'est là qu'il est rangé. */
export interface OutilReel {
  readonly id: string;
  readonly outil: IdOutil;
  readonly qualite: IdQualite;
  /** Heures d'usage depuis la dernière réparation, comptées sur `QUALITES[qualite].duree`. */
  readonly usure: number;
  /** Réparations déjà reçues. */
  readonly reparations: number;
}
export interface CommandeOutil {
  readonly id: string;
  readonly outil: IdOutil;
  readonly qualite: IdQualite;
  /** Heures faites. Au-dessus de zéro, la matière est prise. */
  readonly fait: number;
}
export interface EtatOutils {
  readonly liste: readonly OutilReel[];
  /** Dans l'ordre où on les fait. */
  readonly commandes: readonly CommandeOutil[];
  /** L'outil de bois que l'on se taille faute de mieux, et les heures faites. */
  readonly facon?: { readonly outil: IdOutil; readonly fait: number };
  /** On a déjà eu un outil de métal. */
  readonly metal?: true;
  /** Le premier, et le pas de son arrivée : on l'annonce un jour. */
  readonly premier?: { readonly outil: IdOutil; readonly qualite: IdQualite; readonly pas: number };
  /** L'outil que l'on répare. */
  readonly entretien?: { readonly id: string; readonly fait: number };
}

type Brut = Readonly<Record<string, unknown>>;
const estObjet = (v: unknown): v is Brut => typeof v === 'object' && v !== null && !Array.isArray(v);
const nombre = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);
const cle = <T extends object>(t: T, v: unknown): (keyof T & string) | null => (typeof v === 'string' && Object.hasOwn(t, v) ? (v as keyof T & string) : null);

/** Relit une sauvegarde. Ce qui est illisible est laissé : `accorderOutils` recompte ensuite avec les réserves. */
export function relireOutils(v: unknown): EtatOutils | undefined {
  if (!estObjet(v)) return undefined;
  const vus = new Set<string>();
  const lire = <T>(l: unknown, f: (b: Brut, qui: { id: string; outil: IdOutil; qualite: IdQualite }) => T): T[] => (Array.isArray(l) ? l : []).flatMap((b): T[] => {
    if (!estObjet(b) || typeof b['id'] !== 'string' || !b['id'] || vus.has(b['id'])) return [];
    const [outil, qualite] = [cle(OUTILS_VRAIS, b['outil']), cle(QUALITES, b['qualite'])];
    if (!outil || !qualite) return [];
    vus.add(b['id']);
    return [f(b, { id: b['id'], outil, qualite })];
  });
  const [f, e, p] = [v['facon'], v['entretien'], v['premier']];
  const premier = estObjet(p) ? { outil: cle(OUTILS_VRAIS, p['outil']), qualite: cle(QUALITES, p['qualite']), pas: nombre(p['pas']) } : null;
  const outil = estObjet(f) ? cle(OUTILS_VRAIS, f['outil']) : null;
  return {
    liste: lire(v['liste'], (b, q) => ({ ...q, usure: nombre(b['usure']), reparations: Math.floor(nombre(b['reparations'])) })),
    commandes: lire(v['commandes'], (b, q) => ({ ...q, fait: nombre(b['fait']) })),
    ...(v['metal'] === true && { metal: true as const }), ...(premier?.outil && premier.qualite && { premier: { outil: premier.outil, qualite: premier.qualite, pas: premier.pas } }),
    ...(outil && estObjet(f) && { facon: { outil, fait: nombre(f['fait']) } }),
    ...(estObjet(e) && typeof e['id'] === 'string' && { entretien: { id: e['id'], fait: nombre(e['fait']) } }),
  };
}
