import { type IdRessource, RESSOURCES } from '../donnees/ressources';
import type { Contenu, Priorite } from './contrat';

/** Ce que l'état retient des fours et des meules, et sa relecture. Le four lui-même est un objet du dehors, bâti comme les autres. */

/** `charger` : on y apporte la matière ; `cuire` : c'est au feu, rien ne se reprend plus ; `prete` : il reste à défourner. */
export type EtapeFournee = 'charger' | 'cuire' | 'prete';
export interface Fournee {
  readonly id: string;
  /** L'objet posé où elle se fait. */
  readonly objetId: string;
  /** Ce qu'on y fait : une clé de la table des fours. Une clé que ce jeu ne connaît plus est à écarter par les règles, en rendant `apporte`. */
  readonly recette: string;
  readonly etape: EtapeFournee;
  readonly priorite: Priorite;
  /** Matière et charbon déjà dedans. Compte dans le bilan jusqu'à la mise au feu. */
  readonly apporte: Contenu;
  /** Heures d'ouvrage faites. */
  readonly fait: number;
  /** Pas de l'allumage. */
  readonly allume?: number;
  /** Habileté, dans le métier, de qui l'a menée : elle décide du rendement. Absente : personne du métier. */
  readonly main?: number;
  /** Fournées encore voulues après celle-ci. */
  readonly encore?: number;
  /** Lancée d'elle-même, parce qu'il en manque à un entrepôt (`production.ts`). Absente : voulue par le joueur, ou par l'homme du métier. */
  readonly auto?: true;
  /** L'atelier s'est mis en route de lui-même, et le joueur garde de sa matière dans un entrepôt : il n'y touche pas. */
  readonly seule?: true;
}
export interface EtatFours {
  readonly fournees: readonly Fournee[];
  /** Ateliers que le joueur ne veut pas voir marcher tout seuls. Absent : aucun. */
  readonly arretes?: readonly string[];
  /** Serres que l'on cultive : bâties depuis qu'on le peut, ou déjà semées une fois. Vides, elles montrent la terre nue. Absente d'ici, une serre d'avant garde son jardin de décor. */
  readonly cultivees?: readonly string[];
  /** Pierres et minerais bruts à dégrossir à terre : combien garder de chaque pierre finie, et heures faites sur la prochaine. */
  readonly tri?: { readonly voulus: Contenu; readonly fait: number };
}

type Brut = Readonly<Record<string, unknown>>;
const estObjet = (v: unknown): v is Brut => typeof v === 'object' && v !== null && !Array.isArray(v);
const estNombre = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const positif = (v: unknown): number => (estNombre(v) ? v : 0);
const texte = (v: unknown): v is string => typeof v === 'string' && v !== '';
const contenu = (v: unknown): Contenu => (estObjet(v) ? (Object.fromEntries(Object.entries(v).filter(([r, q]) => Object.hasOwn(RESSOURCES, r) && positif(q) > 0)) as Partial<Record<IdRessource, number>>) : {});

/** Relit une sauvegarde. Ce qui est illisible est laissé, jamais d'erreur. */
export function relireFours(v: unknown): EtatFours | undefined {
  if (!estObjet(v)) return undefined;
  const vues = new Set<string>();
  const { tri, arretes, cultivees } = v;
  const semees = Array.isArray(cultivees) ? [...new Set(cultivees.filter(texte))] : [];
  const arretees = Array.isArray(arretes) ? [...new Set(arretes.filter(texte))] : [];
  return {
    fournees: (Array.isArray(v['fournees']) ? v['fournees'] : []).flatMap((b): Fournee[] => {
      if (!estObjet(b) || !texte(b['id']) || vues.has(b['id']) || !texte(b['objetId']) || !texte(b['recette'])) return [];
      vues.add(b['id']);
      const { etape, priorite } = b;
      return [{
        id: b['id'], objetId: b['objetId'], recette: b['recette'], etape: etape === 'cuire' || etape === 'prete' ? etape : 'charger', priorite: priorite === 1 || priorite === 3 ? priorite : 2, apporte: contenu(b['apporte']), fait: positif(b['fait']),
        ...(estNombre(b['allume']) && { allume: b['allume'] }), ...(estNombre(b['main']) && { main: b['main'] }), ...(positif(b['encore']) > 0 && { encore: Math.floor(positif(b['encore'])) }), ...(b['auto'] === true && { auto: true as const }), ...(b['seule'] === true && { seule: true as const }),
      }];
    }),
    ...(arretees.length && { arretes: arretees }),
    ...(semees.length && { cultivees: semees }),
    ...(estObjet(tri) && { tri: { voulus: contenu(tri['voulus']), fait: positif(tri['fait']) } }),
  };
}
