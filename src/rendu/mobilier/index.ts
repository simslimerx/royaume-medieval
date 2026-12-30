import { MOBILIER, ficheMobilier, texteLibreDe } from '../../donnees/mobilier';
import { hacher } from '../alea';
import type { ObjetScene, Vec } from '../contrat';
import { boite } from '../formes';
import { type EtatFeu, huitieme } from '../meubles/outils';
import { varierDe } from '../palette';
import { creerEtabli } from '../chantiers/materiaux';
import { creerMeuleAffuter } from '../outils';
import { placer } from '../volume';
import { abreuvoir, fontaine, puits } from './eau';
import { mobilierSousLaNeige, traceSousLaNeige } from './hiver';
import { brasero, lanterneJardin, lanterneMurale, torcheJardin } from './lumieres';
import { charrette, etal, tonneauxCaisses } from './marche';
import { kiosque, statue } from './monuments';
import { ardoiseChevalet, banderole, ecriteauSuspendu, pancartePiquet, pancartePoteaux, pierreGravee, plaqueBronze } from './pancartes';
import { depot } from './depots';
import { bucher, grenierPilotis, meuleFoin, tasPierres, tasSable } from './reserves';
import { ruchePaille, rucheTronc, rucherPlanches } from './ruches';
import { grandeSerre, petiteSerre } from './serres';
import { appentisCharbon, parcMinerai } from './rangements-minerais';
import type { DessinPose, DessinTrace } from './registre';
import type { FeuilletAffiche } from '../chantiers/babillard';
import { babillard, hutteBranches } from './abris';
import { epouvantail } from './epouvantail';
import { pierreSouvenir } from './souvenir';
import { fumoir } from './fumoir';
import { bancJardin } from './bancs';
import { mangeoire, poulailler } from './basse-cour';
import { cuveTanneur } from './tannerie';
import { bancPolisseur } from './polisseur';
import { type EtatAtelier, basFourneau, fourFondeur, meuleBriques, meuleCharbon, puitsFortune } from './ateliers';
import { fourVerrier } from './verrerie';
import { fourBanal, fourPotier, moulinEau, moulinVent, pressoir } from './village';
import { enseigne, horlogePublique, panneau } from './signes';
import { clotureTressee, fanions, grilleFer, guirlandeLanternes, palissade } from './traces';

/** Où se trouve le texte d'une banderole dans le monde, pour l'étiquette du moteur. */
export { ancreTexteTrace } from './pancartes';
export { ETATS_ATELIERS, type EtatAtelier, TAILLES_ATELIERS, type TypeAtelier } from './ateliers';

type Ids<M extends string> = { [K in keyof typeof MOBILIER]: (typeof MOBILIER)[K]['mode'] extends M ? K : never }[keyof typeof MOBILIER];

/** Une entrée par objet du catalogue : TypeScript signale celle qui manquerait. */
const POSES: Record<Ids<'pose'>, DessinPose> = {
  banc_jardin: bancJardin,
  puits,
  abreuvoir,
  tonneaux_caisses: tonneauxCaisses,
  charrette,
  etal,
  panneau,
  enseigne,
  fontaine,
  statue,
  kiosque,
  horloge_publique: horlogePublique,
  pancarte_piquet: pancartePiquet,
  pancarte_poteaux: pancartePoteaux,
  ecriteau_suspendu: ecriteauSuspendu,
  ardoise_chevalet: ardoiseChevalet,
  pierre_gravee: pierreGravee,
  plaque_bronze: plaqueBronze,
  ruche_paille: ruchePaille,
  ruche_tronc: rucheTronc,
  rucher_planches: rucherPlanches,
  petite_serre: petiteSerre,
  grande_serre: grandeSerre,
  babillard,
  epouvantail,
  pierre_souvenir: pierreSouvenir,
  meule_affuter: ({ graine, modele }) => creerMeuleAffuter({ graine, modele, neige: false }),
  fumoir,
  hutte_branches: hutteBranches,
  bucher,
  meule_foin: meuleFoin,
  poulailler,
  chevalet_sciage: ({ graine, modele }) => creerEtabli(graine, modele === 0),
  cuve_tanneur: cuveTanneur,
  four_banal: fourBanal,
  four_potier: fourPotier,
  four_verrier: fourVerrier,
  pressoir,
  banc_polisseur: bancPolisseur,
  moulin_eau: moulinEau,
  moulin_vent: moulinVent,
  mangeoire,
  aire_depot: (d) => depot('aire_depot')(d),
  aire_couverte: (d) => depot('aire_couverte')(d),
  depot_bois: (d) => depot('depot_bois')(d),
  depot_pierre: (d) => depot('depot_pierre')(d),
  depot_marbre: (d) => depot('depot_marbre')(d),
  tas_pierres: tasPierres,
  tas_sable: tasSable,
  grenier_pilotis: grenierPilotis,
  meule_charbon: meuleCharbon,
  meule_briques: meuleBriques,
  bas_fourneau: basFourneau,
  four_fondeur: fourFondeur,
  puits_fortune: puitsFortune,
  parc_minerai: parcMinerai,
  appentis_charbon: appentisCharbon,
  torche_jardin: torcheJardin,
  brasero,
  lanterne_jardin: lanterneJardin,
  lanterne_murale: lanterneMurale,
};

const TRACES: Record<Ids<'trace'>, DessinTrace> = {
  fanions,
  banderole,
  guirlande_lanternes: guirlandeLanternes,
  palissade,
  cloture_tressee: clotureTressee,
  grille_fer: grilleFer,
};

/** Modèle demandé, ou tiré de la graine s'il n'est pas précisé. */
const choisirModele = (demande: number | undefined, graine: number, nb: number): number =>
  demande === undefined ? Math.floor(hacher(graine, 91) * nb) : ((Math.floor(demande) % nb) + nb) % nb;

/**
 * Objet posé ; (x, y) = centre au sol, ou point de fixation sur le mur (`contreMur`).
 * Le dos de l'objet est son bord y négatif. Sans graine, elle vient de la position.
 * `plein` : part remplie d'une réserve du dehors, de 0 (vide) à 1, dessinée par huitièmes ; absent = pleine. Sans effet ailleurs.
 * `feu` : brasero qui ne brûle pas, `garni` de bûches ou `vide` (cendres froides), sans lumière ; absent = comme avant. Sans effet ailleurs.
 * `fume` : fumoir en service, avec ses braises et sa fumée ; absent = foyer froid. Sans effet ailleurs.
 * `atelier`, `avance`, `contenu` : meules, fours et puits de fortune ; états dans `ETATS_ATELIERS`. Sans effet ailleurs.
 * `stock` : parc à minerai et appentis à charbon, quantité de chaque sorte ; sinon `plein`. Poulailler : `{ ouvert: 1, oeufs: 5 }`, le toit ôté et ce qui attend dans les nids. `atelier: 'chantier'` et `avance` y servent aussi.
 * `feuilles` : babillard, ses avis cloués (`feuilles(etat, id)` de la simulation) ou leur nombre ; absent = aucun. `teinte` y est la couleur de sa zone.
 * `decroche` : objet mural qui a perdu son mur (enseigne, lanterne murale), posé à plat par terre et éteint ; sans effet ailleurs.
 * `texte` : ce que le joueur a écrit, pour les objets dont la fiche porte `texteLibre` ; ignoré ailleurs.
 */
export function creerMobilier(
  type: string,
  x: number,
  y: number,
  angle: number,
  options: { graine?: number; modele?: number; echelle?: number; teinte?: string; texte?: string; decroche?: boolean; plein?: number; feu?: EtatFeu; fume?: boolean; atelier?: EtatAtelier; avance?: number; contenu?: string; stock?: Readonly<Record<string, number>>; feuilles?: number | readonly FeuilletAffiche[] } = {},
): ObjetScene[] {
  const fiche = ficheMobilier(type);
  if (!fiche || fiche.mode !== 'pose') throw new Error(`Mobilier à poser inconnu : ${type}`);
  const graine = options.graine ?? Math.floor(hacher(x, y, 17) * 100000);
  const modele = choisirModele(options.modele, graine, fiche.modeles.length);
  const tirage = (k: number): number => hacher(graine, k, 613);
  const surface = texteLibreDe(type, modele);
  const objets = POSES[type as Ids<'pose'>]({
    fiche,
    graine,
    modele,
    teinte: options.teinte,
    decroche: options.decroche,
    feu: options.feu,
    fume: options.fume,
    atelier: options.atelier,
    // Par huitièmes, comme les réserves : on ne repeint pas à chaque geste.
    ...(options.avance === undefined ? {} : { avance: huitieme(options.avance) }),
    contenu: options.contenu,
    stock: options.stock,
    feuilles: options.feuilles,
    ...(options.plein === undefined ? {} : { plein: huitieme(options.plein) }),
    surface,
    texte: options.texte,
    usure: 0.15 + 0.7 * tirage(0),
    tirage,
    nuance: (couleur, k, force = 0.1) => varierDe(couleur, tirage(k + 100), tirage(k + 200), force),
  });
  return mobilierSousLaNeige(type, objets, fiche, modele, graine, surface, options.texte).map((o) => placer(o, x, y, angle, options.echelle ?? 1));
}

/** Objet tracé le long d'une ligne (m). Un tracé trop court pour exister ne renvoie rien. */
export function creerTraceMobilier(type: string, trace: Vec[], options: { graine?: number; modele?: number; ferme?: boolean; texte?: string } = {}): ObjetScene[] {
  const fiche = ficheMobilier(type);
  if (!fiche || fiche.mode !== 'trace') throw new Error(`Mobilier à tracer inconnu : ${type}`);
  const propre = trace.filter((p, i) => i === 0 || Math.hypot(p.x - trace[i - 1]!.x, p.y - trace[i - 1]!.y) > 0.01);
  const debut = propre[0];
  const fin = propre[propre.length - 1];
  const ferme = !!options.ferme && propre.length > 2;
  if (ferme && Math.hypot(debut!.x - fin!.x, debut!.y - fin!.y) < 0.01) propre.pop();
  if (!debut || propre.length < 2) return [];
  const graine = options.graine ?? Math.floor(hacher(debut.x, debut.y, 17) * 100000);
  const modele = choisirModele(options.modele, graine, fiche.modeles.length);
  return traceSousLaNeige(type, TRACES[type as Ids<'trace'>]({ fiche, trace: propre, graine, modele, ferme, surface: texteLibreDe(type, modele), texte: options.texte }), boite(propre), fiche.largeur);
}
