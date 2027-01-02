import type { ObjetScene, Vec } from '../contrat';
import { placer } from '../volume';
import { BETE_ARAIRE, type OptionsAraire, creerAraire } from './araire';
import { type EspeceBete, FICHES_BETES, type OptionsBete, creerBete, dessinerBete, ombreBete } from './betes';
import { creerLonge, licolDe, positionAuPiquet } from './longe';

/**
 * L'âne, le cheval et ce qu'ils tirent. Tout regarde vers +x (angle 0), en mètres ; `placer` les met à leur place.
 *
 *   creerBete(espece, etat, options)              une bête, libre ou harnachée
 *   creerBrouette(graine, options)                la brouette et ce qu'elle porte
 *   creerCharretteAttelee(graine, options)        le chariot de la caravane, tiré ou dételé, avec son chargement
 *   creerAraire / creerAraireAuRepos / creerLabour  l'araire, son sillon, et le même avec sa bête
 *   SELLE, PLACE_MENEE, PLACE_LABOUREUR           où se met la personne, ou la bête, d'après `ATTACHES` des personnages
 *   creerLonge / creerBeteAuPiquet                la bête à l'attache, qui broute en rond
 *
 * À repeindre comme les animaux : la bête (`cleBete`), les roues, l'araire, la longe. À garder en image : le chariot (`cleCharrette`) et
 * l'araire au repos.
 */
export * from './betes';
export { EMPRISE_ATTELAGE, EMPRISE_BRANCARDS, PIVOT, PLACE_BETE, PLACE_MENEUR, type OptionsCharrette, cleCharrette, creerBrancards, creerCharretteAttelee, creerChariot, placeAttelee, dessinerRoues } from './charrette';
export { type Charge, type Emplacement, PALIERS, SORTES_MAX, VOYAGES_PLEINS, repartirCharge } from './chargement';
export { BETE_ARAIRE, EMPRISE_ARAIRE, PLACE_LABOUREUR, type OptionsAraire, VITESSE_LABOUR, creerAraire, creerAraireAuRepos } from './araire';
export { EMPRISE_BROUETTE, PLACE_POUSSEUR, type OptionsBrouette, cleBrouette, creerBrouette } from './brouette';
export { LONGE, creerLonge, dessinerCordeMenee, licolDe, positionAuPiquet } from './longe';

/** L'araire et sa bête, d'un seul tenant. */
export function creerLabour(graine: number, o: OptionsAraire & Pick<OptionsBete, 'robe'> = {}): ObjetScene[] {
  const bete = o.bete ?? 'ane';
  const chemin = o.chemin ?? (o.temps ?? 0) * 0.8;
  return [...creerAraire(graine, { ...o, bete, chemin }), ...creerBete(bete, 'araire', { temps: o.temps, graine, robe: o.robe, phase: chemin / FICHES_BETES[bete].foulee.marche }).map((q) => placer(q, BETE_ARAIRE[bete], 0))];
}

/** La bête attachée à `piquet`, à cet instant, avec sa longe. Dans le monde. */
export function creerBeteAuPiquet(espece: EspeceBete, piquet: Vec, o: Pick<OptionsBete, 'temps' | 'graine' | 'robe'> & { longueur?: number } = {}): ObjetScene[] {
  const ou = positionAuPiquet(espece, piquet, o.temps ?? 0, o.graine, o.longueur);
  const bete: ObjetScene = {
    couche: 'exterieurBas',
    dessiner: (ctx, env) => dessinerBete(ctx, env, espece, 'broute', ou.pose, o),
    dessinerOmbre: (ctx, env) => ombreBete(ctx, env, espece, 'broute', ou.pose, o),
  };
  return [...creerLonge(licolDe(espece, ou), piquet, { longueur: o.longueur, graine: o.graine }), placer(bete, ou.x, ou.y, ou.angle)];
}
