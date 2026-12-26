import type { Vec } from '../rendu/contrat';
import { GENE_PANNE, PARTAGES, RANG_BANALITES, TOUR_ENTRETIEN, USURE_COMMUN, ZONE_COMMUNE } from './donnees/communs';
import { type Taux, tauxLu } from './impots';

/**
 * Les lieux communs : le joueur TRACE une zone, et le four, le moulin, le puits ou le fumoir qui s'y trouvent servent à tous. Des règles pures : rien ne les
 * appelle encore. Un objet déclaré commun un à un (`declarerCommun`, `estCommun`, `cultures.ts`) le reste : `declares` les reçoit.
 */
type Case = Vec;
export interface ZoneCommune {
  id: string;
  cases: readonly Case[];
}
/** Un meuble ou un objet du dehors, là où il est dans le monde. */
export interface Installation extends Vec {
  id: string;
  type: string;
}
/** La zone que le doigt a tracée : des cases entières, une seule fois chacune. Ou pourquoi elle ne convient pas. */
export function tracerZone(id: string, cases: readonly Vec[]): ZoneCommune | { raison: string } {
  const vues = new Map(cases.filter((c) => Number.isFinite(c.x) && Number.isFinite(c.y)).map((c) => [`${Math.floor(c.x)},${Math.floor(c.y)}`, { x: Math.floor(c.x), y: Math.floor(c.y) }]));
  if (vues.size < ZONE_COMMUNE.min) return { raison: `Trace une zone plus grande : au moins ${ZONE_COMMUNE.min} cases.` };
  if (vues.size > ZONE_COMMUNE.max) return { raison: `Cette zone est trop grande : ${ZONE_COMMUNE.max} cases au plus.` };
  return { id, cases: [...vues.values()].sort((a, b) => a.y - b.y || a.x - b.x) };
}
export const dansLaZoneCommune = (z: ZoneCommune, p: Vec): boolean => z.cases.some((c) => c.x === Math.floor(p.x) && c.y === Math.floor(p.y));
export const sePartage = (type: string): boolean => Object.hasOwn(PARTAGES, type);
/** Tout ce qui sert à tous : ce qui se partage dans une zone, et ce qui a été déclaré commun à la main, où que ce soit. */
export function lieuxCommuns<T extends Installation>(installations: readonly T[], zones: readonly ZoneCommune[], declares: readonly string[] = []): T[] {
  return installations.filter((x) => declares.includes(x.id) || (sePartage(x.type) && zones.some((z) => dansLaZoneCommune(z, x))));
}
/** Ce que paie, en %, une famille qui s'en sert : rien avant la noblesse, les banalités ensuite. */
export const prixDuCommun = (rang: number, taux: Taux): number => (rang < RANG_BANALITES ? 0 : tauxLu(taux.banalites));

/** À qui le tour de l'entretenir : les familles qui s'en servent, six jours chacune, toujours dans le même ordre. Null : personne ne s'en sert. */
export function deService(usagers: readonly string[], jour: number): string | null {
  const l = [...new Set(usagers)].sort();
  return l.length ? l[Math.floor(Math.max(0, jour) / TOUR_ENTRETIEN) % l.length]! : null;
}
/** Son état, de 1 (neuf) à 0 (en panne), après tant de jours. */
export const avancerCommun = (etat: number, entretenu: boolean, jours: number): number => Math.min(1, Math.max(0, etat + (entretenu ? jours / USURE_COMMUN.remise : -jours / USURE_COMMUN.jours)));
export const enPanne = (etat: number): boolean => etat <= 1e-9;
/** Ce que gagne encore une famille quand `pannes` des lieux dont elle se sert sont cassés, par rapport à l'ordinaire. */
export const revenuEnPanne = (pannes: number): number => 1 - Math.min(GENE_PANNE.max, Math.max(0, pannes) * GENE_PANNE.parLieu);
/** Pour l'estime (`estimeParJour`) : combien de lieux communs plaisent parce qu'ils sont gratuits, et combien sont en panne. */
export const bilanDesCommuns = (etats: readonly number[], rang: number, taux: Taux): { gratuits: number; pannes: number } => {
  const pannes = etats.filter(enPanne).length;
  return { pannes, gratuits: prixDuCommun(rang, taux) === 0 ? etats.length - pannes : 0 };
};
