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
  /** Le joueur a dit qui la fera : l'identifiant de cette personne. Absente, ou partie : quelqu'un du métier, comme toujours. */
  readonly pour?: string;
  /** Un tour d'un ouvrage de la file, dont il reste d'autres tours : son identifiant. Y renoncer oublie aussi ceux-là. */
  readonly commande?: string;
  /** Le composant d'un autre ouvrage de la file, qui attend ce qui en sortira : l'identifiant de cet autre. */
  readonly afin?: string;
  /** Mis de côté pour elle : ce que son composant a donné. Personne d'autre n'y prend tant qu'elle n'est pas pleine. */
  readonly acquis?: Contenu;
  /** Pas où l'on a mis cela de côté pour la dernière fois : au-delà de `GARDE_AU_PLUS`, on le rend à tous. */
  readonly depuis?: number;
  /** Pièces sorties de la bourse pour elle (`RecetteFour.pieces`), gardées jusqu'à ce que le lingot soit cuit. Absent : aucune. */
  readonly pieces?: number;
}
/** Un ouvrage commandé, qui attend son tour. Rien n'y est encore apporté : l'oublier ne rend rien, et il ne retient aucune matière. */
export interface OuvrageEnFile {
  readonly id: string;
  readonly objetId: string;
  readonly recette: string;
  /** Combien de tours encore. */
  readonly combien: number;
  readonly pour?: string;
  /** Un composant : l'ouvrage qui l'attend. Celui-ci ne commence qu'après, et ce qui en sort est mis de côté pour lui. */
  readonly afin?: string;
  /** Mis de côté pour lui : ce qu'on avait déjà de cette matière, puis ce que son composant a donné. */
  readonly acquis?: Contenu;
  /** Pas où l'on a mis cela de côté pour la dernière fois. */
  readonly depuis?: number;
  /** Pas de la commande : passé `ANCIEN` jours, c'est au plus ancien d'être servi. */
  readonly voulu?: number;
  /** Mis de côté parce qu'il attend depuis trop longtemps, et non parce qu'on lui prépare un composant. */
  readonly ancien?: true;
  /** Pas où l'on a commencé à lui mettre de côté parce qu'il attendait : `GARDE_EN_TOUT` jours au plus. Reste une fois tout rendu : les autres passent alors avant lui. */
  readonly tenu?: number;
  /** On lui avait mis de côté, il n'avançait pas, on a tout rendu : le peu qu'il y avait alors, et depuis, de chaque matière qui lui manque. On ne lui remet de côté que lorsqu'il en arrive. */
  readonly manquait?: Contenu;
  /** Pièces déjà sorties de la bourse, pour tous les tours qui restent. L'oublier les rend. */
  readonly pieces?: number;
}
export interface EtatFours {
  readonly fournees: readonly Fournee[];
  /** Ateliers que le joueur ne veut pas voir marcher tout seuls. Absent : aucun. */
  readonly arretes?: readonly string[];
  /** Ce qui attend, atelier par atelier, dans l'ordre. Absente : rien. À part des fournées : chaque atelier n'en a jamais qu'une. */
  readonly file?: readonly OuvrageEnFile[];
  /** Pas où chaque matière a été rendue faute d'avancer : pendant `ANCIEN` jours, on ne la remet de côté pour personne sans que le joueur le demande. */
  readonly rendus?: Contenu;
  /** Pierres et minerais bruts à dégrossir à terre : combien garder de chaque pierre finie, et heures faites sur la prochaine. */
  readonly tri?: { readonly voulus: Contenu; readonly fait: number };
}

type Brut = Readonly<Record<string, unknown>>;
const estObjet = (v: unknown): v is Brut => typeof v === 'object' && v !== null && !Array.isArray(v);
const estNombre = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const positif = (v: unknown): number => (estNombre(v) ? v : 0);
const texte = (v: unknown): v is string => typeof v === 'string' && v !== '';
const contenu = (v: unknown): Contenu => (estObjet(v) ? (Object.fromEntries(Object.entries(v).filter(([r, q]) => Object.hasOwn(RESSOURCES, r) && positif(q) > 0)) as Partial<Record<IdRessource, number>>) : {});
/** Les mêmes, zéros compris : « il n'y en avait plus du tout ». */
const quantites = (v: Brut): Contenu => Object.fromEntries(Object.entries(v).filter(([r, q]) => Object.hasOwn(RESSOURCES, r) && estNombre(q))) as Partial<Record<IdRessource, number>>;

/** Relit une sauvegarde. Ce qui est illisible est laissé, jamais d'erreur. */
export function relireFours(v: unknown): EtatFours | undefined {
  if (!estObjet(v)) return undefined;
  const vues = new Set<string>();
  const { tri, arretes } = v;
  const file = (Array.isArray(v['file']) ? v['file'] : []).flatMap((b): OuvrageEnFile[] => {
    if (!estObjet(b) || !texte(b['id']) || vues.has(b['id']) || !texte(b['objetId']) || !texte(b['recette']) || positif(b['combien']) < 1) return [];
    vues.add(b['id']);
    return [{ id: b['id'], objetId: b['objetId'], recette: b['recette'], combien: Math.floor(positif(b['combien'])), ...(texte(b['pour']) && { pour: b['pour'] }), ...(texte(b['afin']) && { afin: b['afin'] }), ...(estNombre(b['voulu']) && { voulu: b['voulu'] }), ...(estNombre(b['tenu']) && { tenu: b['tenu'] }), ...((c) => Object.keys(c).length > 0 && { acquis: c, ...(estNombre(b['depuis']) && { depuis: b['depuis'] }), ...(b['ancien'] === true && { ancien: true as const }) })(contenu(b['acquis'])), ...(estObjet(b['manquait']) && { manquait: quantites(b['manquait']) }), ...(positif(b['pieces']) > 0 && { pieces: positif(b['pieces']) }) }];
  });
  const arretees = Array.isArray(arretes) ? [...new Set(arretes.filter(texte))] : [];
  return {
    fournees: (Array.isArray(v['fournees']) ? v['fournees'] : []).flatMap((b): Fournee[] => {
      if (!estObjet(b) || !texte(b['id']) || vues.has(b['id']) || !texte(b['objetId']) || !texte(b['recette'])) return [];
      vues.add(b['id']);
      const { etape, priorite } = b;
      return [{
        id: b['id'], objetId: b['objetId'], recette: b['recette'], etape: etape === 'cuire' || etape === 'prete' ? etape : 'charger', priorite: priorite === 1 || priorite === 3 ? priorite : 2, apporte: contenu(b['apporte']), fait: positif(b['fait']),
        ...(estNombre(b['allume']) && { allume: b['allume'] }), ...(estNombre(b['main']) && { main: b['main'] }), ...(positif(b['encore']) > 0 && { encore: Math.floor(positif(b['encore'])) }), ...(b['auto'] === true && { auto: true as const }), ...(b['seule'] === true && { seule: true as const }), ...(texte(b['pour']) && { pour: b['pour'] }), ...(texte(b['commande']) && { commande: b['commande'] }), ...((c) => Object.keys(c).length > 0 && { acquis: c, ...(estNombre(b['depuis']) && { depuis: b['depuis'] }) })(contenu(b['acquis'])), ...(texte(b['afin']) && { afin: b['afin'] }), ...(positif(b['pieces']) > 0 && { pieces: positif(b['pieces']) }),
      }];
    }),
    ...(arretees.length && { arretes: arretees }), ...(file.length && { file }),
    ...((c) => Object.keys(c).length > 0 && { rendus: c })(contenu(v['rendus'])),
    ...(estObjet(tri) && { tri: { voulus: contenu(tri['voulus']), fait: positif(tri['fait']) } }),
  };
}
