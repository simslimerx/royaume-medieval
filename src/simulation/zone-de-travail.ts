import type { EtatJeu } from '../jeu/contrat';
import { estAMoi } from '../modele';
import { estBuisson, sauvagesPres } from '../modele/monde';
import type { Vec } from '../rendu/contrat';
import { estFait } from './bati';
import type { GenreTravail, ZoneDeTravail } from './contrat';
import { CHEVALET } from './donnees/chantiers';
import { ateliersPoses } from './fours';
import { lire } from './lecture';
import { quantite } from './monde';
import { TRAVAUX_A_CONFIER } from './donnees/embauche';
import { tousLesTravaux } from './travaux';
import { dansLaZone } from './zone-peinte';

const CHAMPS: readonly GenreTravail[] = ['becher', 'semer', 'apporter_graines', 'desherber', 'recolter'];
/** Ce qui peut se faire à cet endroit : seules ces tâches se proposent, une fois la zone peinte. */
export function travauxIci(etat: EtatJeu, z: ZoneDeTravail): GenreTravail[] {
  const m = lire(etat);
  if (!m) return [];
  const la = (p: Vec): boolean => dansLaZone(z, p);
  const r = new Set<GenreTravail>();
  for (const s of sauvagesPres(etat, { x0: z.x - z.rayon, y0: z.y - z.rayon, x1: z.x + z.rayon, y1: z.y + z.rayon }, 0)) {
    if (!la(s) || !estAMoi(etat, s.x, s.y)) continue;
    if (s.sorte === 'arbre') r.add('abattre').add('glaner');
    else if (s.sorte === 'rocher') r.add('enlever_rocher').add('glaner');
    else if (estBuisson(s)) r.add('debroussailler');
  }
  if (m.sim.parcelles.some((p) => p.cases.some((c) => la({ x: c.x + 0.5, y: c.y + 0.5 })))) for (const g of CHAMPS) r.add(g);
  if (m.sim.chantiers.some((c) => la(c))) r.add('batir').add('apporter_materiaux');
  for (const s of m.sim.stocks) if (la(s)) {
    if (s.genre === 'foyer') { r.add('garnir_feu'); if (m.sim.cuisine) r.add('cuisiner'); }
    else { r.add('ranger'); if (quantite(s.contenu, 'bois') > 0) r.add('scier'); }
  }
  if (etat.exterieurs.some((e) => e.type === CHEVALET.type && la(e) && estFait(etat, e.id))) r.add('scier');
  if (m.sim.fours) for (const e of ateliersPoses(m)) if (la(e)) r.add('ouvrager').add('fondre');
  // Et tout ce qui y attend déjà : les bêtes, la mine, un fossé, une ruche.
  const confiables = new Set(TRAVAUX_A_CONFIER);
  for (const t of tousLesTravaux(m)) if (confiables.has(t.genre) && la(t)) r.add(t.genre);
  return [...r];
}
/** Ce qu'on peut confier dans ce pays-ci : ni la mine sans montagne ouverte, ni la vigne sans un rang, ni les bêtes sans enclos. */
export function travauxAConfier(etat: EtatJeu): readonly GenreTravail[] {
  const s = etat.simulation;
  const vigne = etat.traces.some((t) => t.type === 'rang_vigne');
  const sans = new Set<GenreTravail>([
    ...(s?.elevage?.enclos.length ? [] : (['soigner', 'tondre'] as const)), ...(s?.elevage ? [] : (['faucher_foin', 'botteler', 'fumer_champ'] as const)),
    ...(etat.exterieurs.some((e) => e.type === 'ruche') || (s?.elevage as { ruches?: readonly unknown[] } | undefined)?.ruches?.length ? [] : (['recolter_ruche'] as const)),
    ...(vigne ? [] : (['tailler_vigne', 'vendanger'] as const)), ...(s?.montagne ? [] : (['creuser', 'extraire', 'prospecter', 'tailler'] as const)),
    ...(s?.soif ? [] : (['puiser'] as const)), ...(s?.meteo ? [] : (['pailler'] as const)), ...(s?.outils ? [] : (['entretenir_outil', 'forger_outil'] as const)), ...(s?.cuisine ? [] : (['cuisiner', 'conserver', 'arroser'] as const)), ...(s?.fours ? [] : (['ouvrager', 'fondre', 'trier'] as const)),
  ]);
  return TRAVAUX_A_CONFIER.filter((g) => !sans.has(g));
}
