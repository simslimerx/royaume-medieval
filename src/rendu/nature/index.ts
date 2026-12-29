import type { AnimalSauvage, Climat, Lieu, Sauvage } from '../../carte/contrat';
import { LIEUX, ROCHERS, estRocherSauvage } from '../../donnees/nature';
import { graineTexte } from '../alea';
import type { ObjetScene } from '../contrat';
import { placer } from '../volume';
import { aspectAnimal } from './animaux';
import { arbreAncien } from './arbre-ancien';
import { positionAnimal } from './deplacement';
import { cascade, grotte, source } from './lieux-eau';
import { cerclePierres, ruines, tourEffondree, vieuxPont } from './lieux-pierre';
import type { DessinLieu } from './registre';
import { dessinRocher } from './rochers';

/**
 * La nature sauvage de la carte. Tout est rendu sous forme d'`ObjetScene` déjà placés dans le monde,
 * prêts pour `rendreScene` ; le climat est facultatif (absent = été) et se fixe à la création :
 * refaire l'objet quand le climat a changé.
 *
 *   creerRocherSauvage(sauvage, { climat })     rocher_sauvage (4 modèles), affleurement (3 modèles)
 *   creerLieu(lieu, { climat })                 les 8 curiosités, 2 modèles chacune
 *   positionAnimal(animal, individu, tempsS)    → { x, y, angle, pose } ; fonction pure du temps
 *   dessinerAnimal(ctx, espece, pose, env, …)   autour de (0, 0), museau vers +x ; `ombreAnimal` de même
 *   aspectAnimal(animal)                        → { longueur, hauteur, dessiner, ombre } : un lapin sur cinq est un lièvre (`estLievre`)
 *   creerAnimaux(animal, tempsS, { climat })    raccourci : tout le groupe, placé, avec ses ombres
 *   dessinerTraces(ctx, { pistes, sentiers }, zone, { milieu })   pas dans la neige, à peindre juste après le terrain ; voir traces.ts
 */

export { estRocherSauvage } from '../../donnees/nature';
export { type AspectAnimal, type OptionsAnimal, aspectAnimal, dessinerAnimal, dessinerLievre, ombreAnimal, ombreLievre } from './animaux';
export { FICHES_VIVANTES, aspectGibier, dessinerGibier } from './gibier';
export { estLievre } from './lievre';
export { POSE_REPOS, type PoseAnimal, type PositionAnimal, positionAnimal } from './deplacement';

export { type LireMilieu, type Marcheur, type Milieu, type OptionsMilieu, type OptionsTraces, type Piste, type Sentier, type Traces, creerTraces, dessinerTraces, empriseTraces, milieuDuTerrain, tassement } from './traces';

export interface OptionsNature {
  climat?: Climat;
}

const LIEU: Record<Lieu['type'], DessinLieu> = {
  ruines,
  vieux_pont: vieuxPont,
  cercle_pierres: cerclePierres,
  grotte,
  cascade,
  arbre_ancien: arbreAncien,
  source,
  tour_effondree: tourEffondree,
};

const parmi = (modele: number, nb: number): number => ((Math.floor(modele) % nb) + nb) % nb;

/** Rocher ou affleurement de la carte. Lève une erreur si le type n'est pas dans `ROCHERS` (voir `estRocherSauvage`). */
export function creerRocherSauvage(s: Pick<Sauvage, 'id' | 'type' | 'modele' | 'x' | 'y' | 'angle' | 'echelle'>, o: OptionsNature = {}): ObjetScene[] {
  if (!estRocherSauvage(s.type)) throw new Error(`Rocher sauvage inconnu : ${s.type}`);
  return dessinRocher(s.type, parmi(s.modele, ROCHERS[s.type].modeles.length), graineTexte(s.id), o.climat).map((p) => placer(p, s.x, s.y, s.angle, s.echelle));
}

/** Curiosité de la carte, mise à l'échelle de son `rayon` (de 0,7 à 1,3 fois sa taille de fiche). */
export function creerLieu(lieu: Lieu, o: OptionsNature = {}): ObjetScene[] {
  const fiche = LIEUX[lieu.type];
  const echelle = Math.max(0.7, Math.min(1.3, lieu.rayon / fiche.rayon));
  return LIEU[lieu.type]({ modele: parmi(lieu.modele, fiche.modeles.length), graine: graineTexte(lieu.id), climat: o.climat }).map((p) => placer(p, lieu.x, lieu.y, lieu.angle, echelle));
}

/** Tous les individus d'un groupe à l'instant `tempsS`. Poissons sous l'eau, oiseaux en vol par-dessus les arbres. */
export function creerAnimaux(animal: AnimalSauvage, tempsS: number, o: OptionsNature = {}): ObjetScene[] {
  const base = graineTexte(animal.id);
  const aspect = aspectAnimal(animal);
  return Array.from({ length: animal.nombre }, (_, i) => {
    const { x, y, angle, pose } = positionAnimal(animal, i, tempsS);
    const options = { graine: base + i * 7, climat: o.climat };
    const objet: ObjetScene = {
      couche: animal.espece === 'poisson' ? 'sol' : pose.altitude > 0.6 ? 'toit' : 'exterieurBas',
      dessiner: (ctx, env) => aspect.dessiner(ctx, pose, env, options),
    };
    if (animal.espece !== 'poisson') objet.dessinerOmbre = (ctx, env) => aspect.ombre(ctx, pose, env, options);
    return placer(objet, x, y, angle);
  });
}
