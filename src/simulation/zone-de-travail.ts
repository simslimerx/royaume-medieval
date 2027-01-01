import type { EtatJeu } from '../jeu/contrat';
import { estAMoi } from '../modele';
import { estBuisson, sauvagesPres } from '../modele/monde';
import type { Vec } from '../rendu/contrat';
import { estFait } from './bati';
import type { IdMetier } from '../donnees/metiers';
import type { GenreTravail, Personne, ZoneDeTravail } from './contrat';
import { CHEVALET } from './donnees/chantiers';
import { ateliersPoses } from './fours';
import { lire } from './lecture';
import { quantite } from './monde';
import { METIER_VOULU, TRAVAUX_A_CONFIER } from './donnees/embauche';
import { tousLesTravaux } from './travaux';
import { bergeSous } from './peche';
import { bonnePlace } from './pieges';
import { arbresReplantes, estCoupe } from './replante';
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
    // Là où l'on coupera, on pourra replanter.
    if (s.sorte === 'arbre') r.add('abattre').add('glaner').add('replanter');
    else if (s.sorte === 'rocher') r.add('enlever_rocher').add('glaner');
    else if (estBuisson(s)) r.add('debroussailler');
  }
  if (m.sim.parcelles.some((p) => p.cases.some((c) => la({ x: c.x + 0.5, y: c.y + 0.5 })))) for (const g of CHAMPS) r.add(g);
  if (arbresReplantes(m, z).length) r.add('abattre').add('replanter');
  if (m.sim.marques.some((x) => estCoupe(x) && la(x))) r.add('replanter');
  if (m.sim.chantiers.some((c) => la(c))) r.add('batir').add('apporter_materiaux');
  for (const s of m.sim.stocks) if (la(s)) {
    if (s.genre === 'foyer') { r.add('garnir_feu'); if (m.sim.cuisine) r.add('cuisiner'); }
    else { r.add('ranger'); if (quantite(s.contenu, 'bois') > 0) r.add('scier'); }
  }
  if (etat.exterieurs.some((e) => e.type === CHEVALET.type && la(e) && estFait(etat, e.id))) r.add('scier');
  if (m.sim.fours) for (const e of ateliersPoses(m)) if (la(e)) r.add('ouvrager').add('fondre');
  if (m.sim.peche) {
    const pas = Math.max(1, Math.floor(z.rayon / 12));
    for (let y = Math.floor(z.y - z.rayon); y <= z.y + z.rayon; y += pas) for (let x = Math.floor(z.x - z.rayon); x <= z.x + z.rayon; x += pas) {
      const q = { x: x + 0.5, y: y + 0.5 };
      if (!la(q)) continue;
      if (!r.has('pecher') && bergeSous(etat, q)) r.add('pecher');
      if (!r.has('poser_collet') && bonnePlace(etat, q)) r.add('poser_collet');
    }
  }
  // Et tout ce qui y attend déjà : les bêtes, la mine, un fossé, une ruche.
  const confiables = new Set(TRAVAUX_A_CONFIER);
  for (const t of tousLesTravaux(m)) if (confiables.has(t.genre) && la(t)) r.add(t.genre);
  return [...r];
}
/** Ce qu'on peut confier dans ce pays-ci : ni la mine sans montagne ouverte, ni la vigne sans un rang, ni les bêtes sans enclos. */
export const saitLeMetier = (p: Pick<Personne, 'metiers'> | undefined, g: GenreTravail): boolean => !METIER_VOULU[g] || METIER_VOULU[g]!.some((x) => p?.metiers[x] !== undefined);
/** Ceux qu'il ne peut pas prendre, et le métier qu'il lui faudrait. */
export const travauxSansMetier = (etat: EtatJeu, personneId: string): readonly { travail: GenreTravail; metier: IdMetier }[] => {
  const p = etat.simulation?.personnes.find((x) => x.id === personneId);
  return travauxAConfier(etat).filter((g) => !saitLeMetier(p, g)).map((g) => ({ travail: g, metier: METIER_VOULU[g]![0]! }));
};
export function travauxAConfier(etat: EtatJeu, personneId?: string): readonly GenreTravail[] {
  const s = etat.simulation;
  const vigne = etat.traces.some((t) => t.type === 'rang_vigne');
  const sans = new Set<GenreTravail>([
    ...(s?.elevage?.enclos.length ? [] : (['soigner', 'tondre'] as const)), ...(s?.elevage ? [] : (['faucher_foin', 'botteler', 'fumer_champ'] as const)),
    ...(etat.exterieurs.some((e) => e.type === 'ruche') || (s?.elevage as { ruches?: readonly unknown[] } | undefined)?.ruches?.length ? [] : (['recolter_ruche'] as const)),
    ...(vigne ? [] : (['tailler_vigne', 'vendanger'] as const)), ...(s?.montagne ? [] : (['creuser', 'extraire', 'prospecter', 'tailler'] as const)),
    ...(s?.peche ? [] : (['pecher', 'poser_collet', 'relever_collet'] as const)),
    ...(s?.soif ? [] : (['puiser'] as const)), ...(s?.meteo ? [] : (['pailler'] as const)), ...(s?.outils ? [] : (['entretenir_outil', 'forger_outil'] as const)), ...(s?.cuisine ? [] : (['cuisiner', 'conserver', 'arroser'] as const)), ...(s?.fours ? [] : (['ouvrager', 'fondre', 'trier'] as const)),
  ]);
  // Un avis au babillard ne dit ni quel dépôt, ni où replanter : ces deux-là ne se donnent qu'à quelqu'un.
  if (!s?.entrepots || personneId === undefined) sans.add('approvisionner');
  if (!etat.carte || personneId === undefined) sans.add('replanter');
  const p = personneId === undefined ? undefined : s?.personnes.find((x) => x.id === personneId);
  return TRAVAUX_A_CONFIER.filter((g) => !sans.has(g) && (personneId === undefined || saitLeMetier(p, g)));
}
