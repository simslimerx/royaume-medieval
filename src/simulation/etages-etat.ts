import { type IdRessource, RESSOURCES } from '../donnees/ressources';

/**
 * Ce que l'état retient des étages sous la montagne (dans `Simulation.montagne`, sur les cases, les gens et les tas), et sa relecture.
 * Partout, un étage absent veut dire : comme avant, à la surface ou au premier étage (−1) si la case y est creusée.
 */
export const ETAGE_FOND = -5;

/** Un puits et son échelle : du plancher de `de` à l'étage d'en dessous. */
export interface PuitsMine {
  readonly x: number;
  readonly y: number;
  readonly de: number;
}
/** Un filon ouvert par une galerie, et ce qu'il en reste. Vide, il disparaît du mur. */
export interface FilonOuvert {
  /** Le bloc de roche, « colonne,rangée ». */
  readonly bloc: string;
  readonly etage: number;
  readonly ressource: IdRessource;
  readonly reste: number;
}
/** Une entrée tombée : le milieu de son seuil, vers où elle s'ouvrait, sa largeur en cases, et le jour (avec fraction). */
export interface EntreeTombee {
  readonly x: number;
  readonly y: number;
  readonly angle: number;
  readonly largeur: number;
  readonly jour: number;
}
export interface EtatEtages {
  /** Présents : les étages sont allumés. */
  readonly puits?: readonly PuitsMine[];
  readonly filons?: readonly FilonOuvert[];
  /** Combien de fois chaque bloc s'est effondré, par « étage/colonne,rangée » : il se tire au sort de nouveau. Absent : jamais. */
  readonly tirages?: Readonly<Record<string, number>>;
  /** Gisements de la carte (leur rang) que le joueur connaissait déjà à l'allumage : ceux-là seuls restent au premier étage. */
  readonly gardes?: readonly number[];
  /** Change à chaque effondrement : le nombre de cases creusées ne suffit pas à reconnaître un plan. */
  readonly revision?: number;
  /** L'entrée que l'on fait effondrer : sa case, et heures faites. */
  readonly effondrement?: { readonly x: number; readonly y: number; readonly fait: number };
  /** Entrées tombées depuis peu, à dessiner. Absent : aucune. */
  readonly eboulis?: readonly EntreeTombee[];
}
/** À l'échelle : l'étage où il va, et heures qui restent. */
export interface AEchelle {
  readonly vers: number;
  readonly reste: number;
}

type Brut = Readonly<Record<string, unknown>>;
const estObjet = (v: unknown): v is Brut => typeof v === 'object' && v !== null && !Array.isArray(v);
const estEntier = (v: unknown): v is number => Number.isSafeInteger(v);
const estNombre = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const estCase = (b: Brut): b is Brut & { x: number; y: number } => estEntier(b['x']) && estEntier(b['y']);
const liste = (v: unknown): Brut[] => (Array.isArray(v) ? v.filter(estObjet) : []);
const estBloc = (v: unknown): v is string => typeof v === 'string' && /^\d+,\d+$/.test(v);

/** L'étage d'une case, d'un projet ou d'un tas : −2 à −5. Tout le reste est « comme avant », et rien ne s'écrit. `tas` : au sous-sol d'une maison aussi (`solDuNiveau`, 8 et 9). */
export const etageLu = (v: unknown, tas = false): { etage?: number } => (estEntier(v) && ((v <= -2 && v >= ETAGE_FOND) || (tas && (v === 8 || v === 9))) ? { etage: v } : {});
/** Celui de quelqu'un : −1 aussi, et l'échelle où il est. */
export function etageDePersonne(b: Brut): { etage?: number; echelle?: AEchelle } {
  const { etage, echelle } = b;
  return {
    ...(estEntier(etage) && etage <= -1 && etage >= ETAGE_FOND && { etage }),
    ...(estObjet(echelle) && estEntier(echelle['vers']) && echelle['vers'] <= 0 && echelle['vers'] >= ETAGE_FOND && estNombre(echelle['reste']) && { echelle: { vers: echelle['vers'], reste: echelle['reste'] } }),
  };
}
/** Les champs des étages dans `montagne`. Aucun : aucune clé. */
export function relireEtages(o: Brut): EtatEtages {
  const { tirages, gardes, revision, effondrement } = o;
  const eboulis = liste(o['eboulis']).flatMap((b): EntreeTombee[] => {
    const { x, y, angle, largeur, jour } = b;
    return estNombre(x) && estNombre(y) && typeof angle === 'number' && Number.isFinite(angle) && estNombre(jour) ? [{ x, y, angle, largeur: estEntier(largeur) && largeur >= 1 && largeur <= 9 ? largeur : 1, jour }] : [];
  });
  const [puits, filons] = [new Set<string>(), new Set<string>()];
  const neuf = (vus: Set<string>, cle: string): boolean => !vus.has(cle) && !!vus.add(cle);
  return {
    ...(Array.isArray(o['puits']) && { puits: liste(o['puits']).flatMap((b): PuitsMine[] => (estCase(b) && estEntier(b['de']) && b['de'] <= -1 && b['de'] > ETAGE_FOND && neuf(puits, `${b.x},${b.y},${b['de']}`) ? [{ x: b.x, y: b.y, de: b['de'] }] : [])) }),
    ...(Array.isArray(o['filons']) && { filons: liste(o['filons']).flatMap((b): FilonOuvert[] => {
      const { bloc, etage, ressource, reste } = b;
      if (!estBloc(bloc) || !estEntier(etage) || etage > -1 || etage < ETAGE_FOND || typeof ressource !== 'string' || !Object.hasOwn(RESSOURCES, ressource) || !estNombre(reste) || !neuf(filons, `${etage}/${bloc}`)) return [];
      return [{ bloc, etage, ressource: ressource as IdRessource, reste }];
    }) }),
    ...(estObjet(tirages) && { tirages: Object.fromEntries(Object.entries(tirages).filter((x): x is [string, number] => /^-[1-5]\/\d+,\d+$/.test(x[0]) && estEntier(x[1]) && x[1] > 0)) }),
    ...(Array.isArray(gardes) && { gardes: [...new Set(gardes.filter((n): n is number => estEntier(n) && n >= 0))] }),
    ...(estEntier(revision) && revision > 0 && { revision }),
    ...(estObjet(effondrement) && estCase(effondrement) && { effondrement: { x: effondrement.x, y: effondrement.y, fait: estNombre(effondrement['fait']) ? effondrement['fait'] : 0 } }),
    ...(eboulis.length > 0 && { eboulis }),
  };
}
