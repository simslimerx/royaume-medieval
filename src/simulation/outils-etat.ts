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
  /** À qui il est (`outils-a-soi.ts`) : il ne le prête pas. Absent : à qui en a besoin. */
  readonly a?: string;
  /** La réserve où il est rangé ; absent : on ne le sait pas encore, ou quelqu'un le porte. Suivi de minute en minute (`situerLesOutils`), dans un pays qui a des zones. */
  readonly ou?: string;
}
export interface CommandeOutil {
  readonly id: string;
  readonly outil: IdOutil;
  readonly qualite: IdQualite;
  /** Heures faites. Au-dessus de zéro, la matière est prise. */
  readonly fait: number;
  /** Il se le taille pour lui-même, en bois, parce que le sien lui manque. Absent : une commande du joueur. */
  readonly pour?: string;
}
export interface EtatOutils {
  /** La meilleure qualité que chacun prend de lui-même dans ce qui n'est à personne, par identifiant. Absent : le bois. */
  readonly permis?: Readonly<Record<string, IdQualite>>;
  readonly liste: readonly OutilReel[];
  /** Dans l'ordre où on les fait. */
  readonly commandes: readonly CommandeOutil[];
  /** Le dernier cassé en plein travail, tant qu'il n'est pas remplacé. */
  readonly casse?: { readonly outil: IdOutil; readonly qualite: IdQualite; readonly pas: number } | undefined;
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
  const [e, brise, p] = [v['entretien'], v['casse'], v['premier']];
  const date = (x: unknown) => {
    const [outil, qualite] = estObjet(x) ? [cle(OUTILS_VRAIS, x['outil']), cle(QUALITES, x['qualite'])] : [null, null];
    return estObjet(x) && outil && qualite ? { outil, qualite, pas: nombre(x['pas']) } : null;
  };
  const [premier, casse] = [date(p), date(brise)];
  const permis = Object.fromEntries(Object.entries(estObjet(v['permis']) ? v['permis'] : {}).flatMap(([id, q]) => { const x = cle(QUALITES, q); return id && x ? [[id, x] as const] : []; }));
  return {
    liste: lire(v['liste'], (b, q) => ({ ...q, usure: nombre(b['usure']), reparations: Math.floor(nombre(b['reparations'])), ...(typeof b['a'] === 'string' && b['a'] && { a: b['a'] }), ...(typeof b['ou'] === 'string' && b['ou'] && { ou: b['ou'] }) })),
    commandes: lire(v['commandes'], (b, q) => ({ ...q, fait: nombre(b['fait']), ...(typeof b['pour'] === 'string' && b['pour'] && { pour: b['pour'] }) })),
    ...(Object.keys(permis).length && { permis }),
    ...(v['metal'] === true && { metal: true as const }), ...(premier && { premier }), ...(casse && { casse }),
    ...(estObjet(e) && typeof e['id'] === 'string' && { entretien: { id: e['id'], fait: nombre(e['fait']) } }),
  };
}
