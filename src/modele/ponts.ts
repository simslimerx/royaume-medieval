import { ficheExterieur } from '../donnees/exterieur';
import type { EtatJeu, Pont, TracePose } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import { distance } from './geometrie';
import { carteDe, estEau, pointChezSoi } from './monde';
import type { Faute } from './resultat';

/** Tracés sur la carte : chacun reste chez soi ; seule une route passe au-dessus de l'eau, sur un pont. */

/** Longueur maximale d'un pont (m). Au-delà, il faut chercher un endroit plus étroit. */
export const PONT_MAX = 30;
/** Un tracé peut dépasser d'autant de son terrain (m) : le tremblement du doigt le long de la limite. */
export const JEU = 0.35;
const PAS = 0.25;

/**
 * LE DRAPEAU de « plus de routes, seulement des sols ». Éteint tant que le rendu et le moteur ne dessinent pas les bords, les ponts et
 * les portails. Mettre `active` à vrai ici suffit au modèle : les routes sont converties à la lecture, et on n'en trace plus de nouvelles.
 */
export const CONVERSION_ROUTES: { active: boolean } = { active: false };
export const PLUS_DE_ROUTES = 'Un chemin se peint maintenant avec l’outil Sol.';

/** Le tracé est-il une route ? Lu dans sa fiche : catégorie « route », ou `route: true`. */
export function estRoute(type: string): boolean {
  const f = ficheExterieur(type) as { mode?: string; categorie?: string; route?: boolean } | undefined;
  return f?.mode === 'trace' && (f.categorie === 'route' || f.route === true);
}

type Ligne = Pick<TracePose, 'type' | 'trace' | 'ferme'>;

/** Ponts nécessaires à un tracé, ou ce qui l'empêche. En Atelier : ni pont ni limite. */
export function examinerTrace(etat: EtatJeu, t: Ligne): { ponts: Pont[] } | Faute {
  const carte = carteDe(etat);
  if (!carte) return { ponts: [] };
  const route = estRoute(t.type);
  const pts = t.ferme && t.trace.length > 2 ? [...t.trace, t.trace[0]!] : t.trace;
  const ponts: Pont[] = [];
  let parcouru = 0;
  /** Dernier point sur la terre ferme, et le début de la traversée en cours. */
  let terre: { s: number; p: Vec } | null = null;
  let eau: Vec | null = null;
  const dehors = (p: Vec): Faute => ({ raison: route ? 'La route sort de ton terrain.' : 'Ce tracé sort de ton terrain.', zone: [p] });
  const visiter = (p: Vec, s: number): Faute | null => {
    const chezMoi = pointChezSoi(etat, p, JEU);
    if (!chezMoi) {
      const mouille = p.x >= 0 && p.y >= 0 && p.x < carte.cote && p.y < carte.cote && estEau(carte, p.x, p.y);
      if (!route || !mouille) return dehors(p);
      if (!terre) return { raison: 'Un pont part d’une rive de ton terrain et arrive sur une autre.', zone: [p] };
      eau ??= p;
      return null;
    }
    if (eau && terre) {
      if (s - terre.s > PONT_MAX) return { raison: `Ce pont serait trop long : ${PONT_MAX} m au plus.`, zone: [terre.p, p] };
      ponts.push({ debut: terre.s, fin: s });
    }
    [eau, terre] = [null, { s, p }];
    return null;
  };
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i]!;
    const q = pts[i + 1];
    const f = visiter(p, parcouru);
    if (f) return f;
    if (!q) break;
    const l = distance(p, q);
    for (let s = PAS; s < l; s += PAS) {
      const g = visiter({ x: p.x + ((q.x - p.x) * s) / l, y: p.y + ((q.y - p.y) * s) / l }, parcouru + s);
      if (g) return g;
    }
    parcouru += l;
  }
  return eau ? { raison: 'Un pont part d’une rive de ton terrain et arrive sur une autre.', zone: [eau] } : { ponts };
}

/** Le tracé avec ses ponts à jour (sans champ s'il n'en a pas) ; lui-même si rien ne change. */
export function avecPonts<T extends TracePose>(etat: EtatJeu, t: T): T {
  const r = examinerTrace(etat, t);
  const ponts = 'ponts' in r ? r.ponts : [];
  const avant = t.ponts ?? [];
  if (ponts.length === avant.length && ponts.every((p, i) => p.debut === avant[i]!.debut && p.fin === avant[i]!.fin) && (t.ponts === undefined) === !ponts.length) return t;
  const { ponts: _anciens, ...nu } = t;
  return (ponts.length ? { ...nu, ponts } : nu) as T;
}
