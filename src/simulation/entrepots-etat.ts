import type { IdRessource } from '../donnees/ressources';
import type { Priorite } from './contrat';

/**
 * Les quantités à garder (`simulation.entrepots`). Absent : le joueur n'en a réglé aucune, et rien ne se calcule. À PART des stocks : régler ne
 * change rien à ce qui est rangé.
 */
export interface RegleEntrepot {
  /** On regarnit jusque-là. Ce n'est pas un interdit : un chantier, un atelier ou un repas y prend quand même. */
  readonly garder?: number;
  /** Au plus : on n'y range plus rien au-delà, et ce qui dépasse s'en va ailleurs. 0 : rien de cela ici. Jamais sous `garder`. */
  readonly max?: number;
  /** Pas depuis lequel la quantité manque sans que personne n'en apporte, ou depuis lequel il y en a trop sans place ailleurs (`noterManques`). Absent : tout va, ou quelqu'un s'en charge. */
  readonly depuis?: number;
}
/** Un bâtiment, retrouvé par ses pièces quand on le réunit à un autre ou qu'on le coupe ; ou un meuble seul dehors. */
export type LieuEntrepot = { readonly genre: 'maison'; readonly maisonId: string; readonly pieces: readonly string[] } | { readonly genre: 'objet'; readonly objetId: string };
export interface Entrepot {
  readonly id: string;
  readonly lieu: LieuEntrepot;
  /** Absent : normale. 3 : servi d'abord. 1 : en dernier. */
  readonly priorite?: Priorite;
  readonly regles: Readonly<Partial<Record<IdRessource, RegleEntrepot>>>;
  /** Dépôt de transit : chacun y dépose en passant, rien n'y reste, celui qui remplit les dépôts le vide vers les autres. Il n'a alors aucune quantité réglée. */
  readonly transit?: true;
}

type Brut = Readonly<Record<string, unknown>>;
const estObjet = (v: unknown): v is Brut => typeof v === 'object' && v !== null && !Array.isArray(v);
const texte = (v: unknown): v is string => typeof v === 'string' && v !== '';
const compte = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 1;
const plafond = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
export function lieuLu(v: unknown): LieuEntrepot | null {
  if (!estObjet(v)) return null;
  if (v['genre'] === 'objet' && texte(v['objetId'])) return { genre: 'objet', objetId: v['objetId'] };
  if (v['genre'] === 'maison' && texte(v['maisonId'])) return { genre: 'maison', maisonId: v['maisonId'], pieces: Array.isArray(v['pieces']) ? v['pieces'].filter(texte) : [] };
  return null;
}
/** Relit une sauvegarde. Ce qui est illisible est laissé, jamais d'erreur ; plus rien de réglé : absent. */
export function relireEntrepots(v: unknown, ressources: object): readonly Entrepot[] | undefined {
  const vus = new Set<string>();
  const l = (Array.isArray(v) ? v.filter(estObjet) : []).flatMap((b): Entrepot[] => {
    const [id, lieu] = [b['id'], lieuLu(b['lieu'])];
    if (!texte(id) || vus.has(id) || !lieu || !estObjet(b['regles'])) return [];
    const regles = Object.fromEntries(Object.entries(b['regles']).flatMap(([r, x]) => {
      if (!Object.hasOwn(ressources, r) || !estObjet(x)) return [];
      const regle: RegleEntrepot = { ...(compte(x['garder']) && { garder: Math.floor(x['garder']) }), ...(plafond(x['max']) && { max: Math.floor(x['max']) }), ...((compte(x['garder']) || plafond(x['max'])) && plafond(x['depuis']) && { depuis: x['depuis'] }) };
      return regle.garder === undefined && regle.max === undefined ? [] : [[r, regle] as const];
    })) as Entrepot['regles'];
    const transit = b['transit'] === true;
    if (!transit && !Object.keys(regles).length) return [];
    vus.add(id);
    return [{ id, lieu, ...((b['priorite'] === 1 || b['priorite'] === 3) && { priorite: b['priorite'] }), regles: transit ? {} : regles, ...(transit && { transit: true as const }) }];
  });
  return l.length ? l : undefined;
}
/** Qui ne ramasse pas de lui-même (`simulation.collecte`). */
export function relireCollecte(v: unknown): { non: readonly string[] } | undefined {
  const non = estObjet(v) && Array.isArray(v['non']) ? [...new Set(v['non'].filter(texte))] : [];
  return non.length ? { non } : undefined;
}
/** Qui fabrique de lui-même (`simulation.fabrication`). Rien de lisible : absent. Les parties d'avant nommaient ceux qui ne le faisaient pas (`sauf`) : ceux-là non plus, plus personne ne le fait sans qu'on le demande. */
export function relireFabrication(v: unknown): { joueur?: true; oui?: readonly string[] } | undefined {
  if (!estObjet(v)) return undefined;
  const oui = Array.isArray(v['oui']) ? [...new Set(v['oui'].filter(texte))] : [];
  return v['joueur'] === true || oui.length ? { ...(v['joueur'] === true && { joueur: true as const }), ...(oui.length && { oui }) } : undefined;
}
