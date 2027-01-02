import { FINITIONS, type IdFinition } from '../../donnees/finitions';
import { type FicheMeuble, type IdMeuble, MEUBLES } from '../../donnees/meubles';
import { hacher } from '../alea';
import { estUneLanterne } from '../../donnees/richesses-meubles';
import type { ObjetScene } from '../contrat';
import { varierDe } from '../palette';
import { placer } from '../volume';
import { armoire } from './armoires';
import { bancCoussins, buche, tabouret } from './assises';
import { baignoireBois, bassine, seau } from './bains';
import { bureauSimple, comptoir, ecritoire, tablette } from './bureaux';
import { baignoireMetal, bassin, cuveDrap } from './bains-nobles';
import { bureauRiche } from './bureaux-nobles';
import { armoireForte, bourseCuir, coffreDeBois, coffreFort, potCache, tresorRoyal } from './coffres';
import { caveVoutee, crochetsCheminee, sechoirHerbes } from './conserves';
import { cheminee, fourneau } from './cuissons-nobles';
import { cuveBiere, metierTisser, meuleBras } from './pain-toile';
import { egouttoir, mouleChandelles, rouet } from './laine-lait';
import { bibliotheque, pupitreCopiste } from './livres';
import { arbreOiseaux, coffretEtoiles, couronneFete, etabliOrfevre, oeufNid } from './orfevrerie';
import { ratelierFoin } from './etable';
import { atrePierre, foyer } from './feux';
import { enclume, souffletForge } from './forge';
import { casiers } from '../mobilier/depots';
import { ecrinGemmes, ratelierBarres } from './rangements-metaux';
import { fourDouble, fourPain } from './fours';
import { garnir } from './garnitures';
import { litBois, paillasse } from './lits';
import { berceau, grandePaillasse } from './ma-famille';
import { litPlanches, litSculpte } from './lits-ouvrages';
import { litACiel } from './lits-nobles';
import { candelabre, lampeHuile, lustre, torchere } from './luminaires-nobles';
import { bougie, chandelier, lanterne, torche } from './luminaires';
import { type EtatFeu, type Dessinateur, type Plan, huitieme } from './outils';
import { aiguiereArgent, chaudronCuivre, chemineeCalcaire, coutellerieAcier, evierGres, gardeFeu, gueridonMarbre, miroirArgent, mortierBronze, nefOr, pichetsEtain, vaisselier } from './metaux';
import { plantePot } from './plantes';
import { chat, chien } from './animaux';
import { armure, balaiSeau, buste, cageOiseau, crucheBols, harpe, horloge, boisDeCerf, hureDeSanglier, instrument, metierTapisserie, miroir, peauBete, peauLoup, peauOurs, portrait, tapisserie, tropheeChasse, vaseFleurs } from './decor';
import { billot, planDeTravail } from './plans-de-travail';
import { armoireEtoffes, caisse, casierVin, cellier, coffreGrain, gardeManger, huchePain, jarre, ratelierOutils, sacsGrain, saloir } from './reserves';
import { coffre, etagere } from './rangements';
import { meubleBas, meubleHaut } from './rangements-nobles';
import { banc, chaise } from './sieges';
import { souche, tableBois } from './tables';
import { chaiseHautDossier, siegeRembourre, trone } from './sieges-nobles';
import { tableBanquet, tableRiche, tableRonde } from './tables-nobles';
import { tableCiree, treteaux } from './tables-ouvrages';
import { tableCouture } from './couture';
import { tapis, tapisApparat, tapisHauteLaine, tapisNoue } from './tapis';
import { armoireApparat, armoirePeaux, perchePeaux } from './peaux';
import { baquet, tonneau } from './tonnellerie';
import { panier } from './vannerie';
import { coffrePlein } from './coffres-pleins';
import { sacPieces, tasOr } from './or-par-terre';
import { barreViande, caissePleine, casierPlein, coffreOuvert, cordesViande, couronneViande, maiePleine, panierPlein, tableFromages } from './reserves-pleines';
import { bancCoffre, litsSuperposes, malleBasse, panierDuChat, poulie } from './meubles-riches';
import { paravent } from './paravent';
import { poele } from './poele';
import { presentoirArmurier, presentoirOutils, presentoirRatelier, presentoirTable } from './presentoirs';
import { grosTonneau, petitTonneau, tonneauRobinet } from './tonneaux';

/** Registre : une fonction de dessin par fiche du catalogue (TypeScript signale les oublis). */
const DESSINS: Record<IdMeuble, Dessinateur> = {
  paillasse,
  grande_paillasse: grandePaillasse,
  berceau,
  lit_bois: litBois,
  coffre,
  etagere,
  foyer,
  atre_pierre: atrePierre,
  souche,
  table_bois: tableBois,
  chaise,
  bougie,
  lanterne,
  tapis,
  tapis_noue: tapisNoue,
  tapis_haute_laine: tapisHauteLaine,
  tapis_apparat: tapisApparat,
  tonneau,
  banc,
  baquet,
  plante_pot: plantePot,
  lit_planches: litPlanches,
  lit_sculpte: litSculpte,
  panier,
  armoire,
  four_pain: fourPain,
  four_double: fourDouble,
  treteaux,
  table_ciree: tableCiree,
  buche,
  tabouret,
  banc_coussins: bancCoussins,
  tablette,
  ecritoire,
  bureau_simple: bureauSimple,
  comptoir,
  seau,
  bassine,
  baignoire_bois: baignoireBois,
  torche,
  chandelier,
  // Niveaux 5 à 9 : une fiche = une forme de base, enrichie par la finition de la fiche.
  lit_colonnes: litACiel,
  lit_rideaux: litACiel,
  lit_courtines: litACiel,
  baldaquin: litACiel,
  baldaquin_dore: litACiel,
  buffet: meubleBas,
  commode: meubleBas,
  cabinet_tiroirs: meubleHaut,
  armoire_marquetee: meubleHaut,
  armoire_joyaux: meubleHaut,
  fourneau_brique: fourneau,
  cuisiniere_pierre: fourneau,
  cheminee_tournebroche: cheminee,
  grande_cheminee: cheminee,
  cuisine_marbre: fourneau,
  table_ronde: tableRonde,
  table_sculptee: tableRiche,
  table_marquetee: tableRiche,
  table_marbre: tableRiche,
  table_banquet: tableBanquet,
  chaise_haut_dossier: chaiseHautDossier,
  fauteuil: siegeRembourre,
  canape: siegeRembourre,
  fauteuil_brode: siegeRembourre,
  trone,
  bureau_casiers: bureauRiche,
  secretaire: bureauRiche,
  table_ecriture: bureauRiche,
  bureau_marbre: bureauRiche,
  cabinet_royal: bureauRiche,
  cuve_drap: cuveDrap,
  baignoire_cuivre: baignoireMetal,
  baignoire_etain: baignoireMetal,
  bain_pierre: bassin,
  bassin_marbre: bassin,
  lampe_huile: lampeHuile,
  candelabre,
  torchere,
  lustre,
  lustre_diamants: lustre,
  // Trésor et réserves.
  pot_cache: potCache,
  bourse_cuir: bourseCuir,
  cassette: coffreDeBois,
  coffre_serrure: coffreDeBois,
  coffre_cloute: coffreDeBois,
  coffre_fort: coffreFort,
  coffre_fort_scelle: coffreFort,
  armoire_forte: armoireForte,
  tresor_royal: tresorRoyal,
  sacs_grain: sacsGrain,
  jarre,
  caisse,
  huche_pain: huchePain,
  saloir,
  ratelier_outils: ratelierOutils,
  garde_manger: gardeManger,
  casier_vin: casierVin,
  coffre_grain: coffreGrain,
  cellier,
  armoire_etoffes: armoireEtoffes,
  perche_peaux: perchePeaux,
  armoire_peaux: armoirePeaux,
  armoire_apparat: armoireApparat,
  sechoir_herbes: sechoirHerbes,
  crochets_cheminee: crochetsCheminee,
  cave_voutee: caveVoutee,
  // Plans de travail.
  billot,
  table_cuisine: planDeTravail,
  etabli_cuisine: planDeTravail,
  comptoir_cuisine: planDeTravail,
  plan_carrele: planDeTravail,
  pierre_eau: planDeTravail,
  comptoir_patissier: planDeTravail,
  comptoir_marbre: planDeTravail,
  office_royal: planDeTravail,
  // Décor.
  balai_seau: balaiSeau,
  cruche_bols: crucheBols,
  chat,
  chien,
  peau_bete: peauBete,
  vase_fleurs: vaseFleurs,
  trophee_chasse: tropheeChasse,
  bois_cerf: boisDeCerf,
  hure_sanglier: hureDeSanglier,
  peau_loup: peauLoup,
  peau_ours: peauOurs,
  cage_oiseau: cageOiseau,
  instrument,
  miroir,
  metier_tapisserie: metierTapisserie,
  horloge,
  portrait,
  tapisserie,
  armure,
  buste,
  harpe,
  // Métaux et belles pierres.
  garde_feu: gardeFeu,
  chaudron_cuivre: chaudronCuivre,
  mortier_bronze: mortierBronze,
  pichets_etain: pichetsEtain,
  vaisselier_etain: vaisselier,
  evier_gres: evierGres,
  coutellerie_acier: coutellerieAcier,
  miroir_argent: miroirArgent,
  gueridon_marbre: gueridonMarbre,
  cheminee_calcaire: chemineeCalcaire,
  aiguiere_argent: aiguiereArgent,
  nef_or: nefOr,
  enclume,
  soufflet_forge: souffletForge,
  casier_bois: (p) => casiers('bois')(p),
  rangee_bois: (p) => casiers('bois')(p),
  casier_pierre: (p) => casiers('pierre')(p),
  rangee_pierre: (p) => casiers('pierre')(p),
  casier_marbre: (p) => casiers('marbre')(p),
  rangee_marbre: (p) => casiers('marbre')(p),
  ratelier_barres: ratelierBarres,
  ratelier_foin: ratelierFoin,
  rouet,
  egouttoir,
  moule_chandelles: mouleChandelles,
  meule_bras: meuleBras,
  cuve_biere: cuveBiere,
  metier_tisser: metierTisser,
  table_couture: tableCouture,
  ecrin_gemmes: ecrinGemmes,
  pupitre_copiste: pupitreCopiste,
  bibliotheque,
  etabli_orfevre: etabliOrfevre,
  coffret_etoiles: coffretEtoiles,
  arbre_oiseaux: arbreOiseaux,
  oeuf_nid: oeufNid,
  couronne_fete: couronneFete,
  // La mise à jour des maisons.
  tonneau_gros: grosTonneau,
  tonneau_robinet: tonneauRobinet,
  barre_viande: barreViande,
  couronne_viande: couronneViande,
  cordes_viande: cordesViande,
  table_fromages: tableFromages,
  tas_or: tasOr,
  sac_pieces: sacPieces,
  lits_superposes: litsSuperposes, lits_superposes_bon: litsSuperposes, lits_superposes_beau: litsSuperposes, lits_superposes_superbe: litsSuperposes,
  malle_basse: malleBasse, malle_basse_bon: malleBasse, malle_basse_beau: malleBasse, malle_basse_superbe: malleBasse,
  banc_coffre: bancCoffre, banc_coffre_bon: bancCoffre, banc_coffre_beau: bancCoffre, banc_coffre_superbe: bancCoffre,
  poele: poele, poele_bon: poele, poele_beau: poele, poele_superbe: poele,
  paravent: paravent, paravent_bon: paravent, paravent_beau: paravent, paravent_superbe: paravent,
  panier_chat: panierDuChat, panier_chat_bon: panierDuChat, panier_chat_beau: panierDuChat, panier_chat_superbe: panierDuChat,
  poulie: poulie, poulie_bon: poulie, poulie_beau: poulie, poulie_superbe: poulie,
  lanterne_bon: lanterne, lanterne_beau: lanterne, lanterne_superbe: lanterne,
  presentoir_outils: presentoirOutils, presentoir_armurier: presentoirArmurier, presentoir_table: presentoirTable, presentoir_ratelier: presentoirRatelier,
};
/** Ceux du jeu qui montrent leur contenu à l'unité près, dès qu'on le leur dit (`stock`) : seulement quand les maisons sont allumées (`reservesVues`, `simulation/tresors.ts`). Sinon, leur dessin d'avant. */
const PLEINS: Partial<Record<IdMeuble, Dessinateur>> = {
  tonneau: petitTonneau, casier_vin: casierPlein, caisse: caissePleine, coffre_grain: maiePleine, panier: panierPlein, coffre: (p) => (p.stock!['ouvert'] ? coffreOuvert(p) : DESSINS.coffre(p)),
  pot_cache: coffrePlein, bourse_cuir: coffrePlein, cassette: coffrePlein, coffre_serrure: coffrePlein, coffre_cloute: coffrePlein, coffre_fort: coffrePlein, coffre_fort_scelle: coffrePlein, armoire_forte: coffrePlein, tresor_royal: coffrePlein,
};

export interface OptionsMeuble {
  graine?: number;
  /** 0, 1 ou 2 : modèle visuel (même taille, même prix). Hors limites : on reboucle. */
  modele?: number;
  /** Taille libre, pour les tapis seulement. */
  l?: number;
  h?: number;
  /** Couleur principale : couverture, tapis, nappe, ou bois quand il n'y a pas de tissu. */
  teinte?: string;
  /** Objet mural qui a perdu son mur (trophée, torche sur support) : posé à plat par terre, éteint. Sans effet sur les autres meubles. */
  decroche?: boolean;
  /**
   * Meubles de cuisson seulement : le feu ne brûle pas, ni de jour ni de nuit, et n'éclaire pas. `garni` : bûches prêtes ;
   * `vide` : cendres froides. Absent : il brûle, sauf si `env.eteint`.
   */
  feu?: EtatFeu | /** Une lanterne, une torche que quelqu'un tient : sa place reste, éteinte. */ 'tenu';
  /** Rouet, égouttoir, moule à chandelles : `etape` (0 à 3) et `part` (0 à 1). Râtelier à barres et écrin : quantité de chaque sorte. Absent : `plein` les remplit toutes également. */
  stock?: Readonly<Record<string, number>>;
  /** Rangement à cases que l'on améliore : le palier qui monte, et où il en est, 0..1. */
  travaux?: { readonly vers: string; readonly avance: number };
  /** Réserves (catégorie `reserve`, râtelier, écrin) seulement : part remplie, de 0 (vide) à 1, dessinée par huitièmes. Absent = plein, comme avant. */
  plein?: number;
  /**
   * Finition offerte à ce meuble ; par défaut celle de sa fiche. Elle embellit le bâti, ou, sur les meubles de pierre et de
   * métal (`amelioration: 'garniture'`), ajoute des accessoires si elle est plus riche que celle de la fiche.
   * Sans effet sur les dessins des niveaux 1 à 4.
   */
  finition?: IdFinition;
  /** Garniture imposée, de 0 à 4, pour les fiches `amelioration: 'garniture'` ; à défaut, déduite de la finition offerte. */
  garniture?: number;
}

function preparer(fiche: FicheMeuble, o: OptionsMeuble): Plan {
  const graine = o.graine ?? 1;
  const n = fiche.modeles.length;
  const libre = fiche.id === 'tapis';
  const tirage = (k: number): number => hacher(graine, k, 771);
  const origine = FINITIONS[fiche.finition ?? 'brut'];
  const offerte = FINITIONS[o.finition ?? fiche.finition ?? 'brut'];
  const garnie = fiche.amelioration === 'garniture';
  return {
    fiche,
    l: (libre && o.l) || fiche.l,
    h: (libre && o.h) || fiche.h,
    graine,
    modele: (((Math.trunc(o.modele ?? 0) || 0) % n) + n) % n,
    teinte: o.teinte,
    decroche: o.decroche,
    feu: fiche.categorie === 'cuisson' && o.feu !== 'tenu' ? o.feu : undefined,
    ...((fiche.categorie === 'reserve' || fiche.id === 'ratelier_barres' || fiche.id === 'ratelier_foin' || fiche.id === 'ecrin_gemmes') && o.plein !== undefined && { plein: huitieme(o.plein) }),
    ...(o.stock && { stock: o.stock }),
    ...(o.travaux && { travaux: o.travaux }),
    finition: origine,
    bati: garnie || fiche.finitionVisible === false || !o.finition ? origine : offerte,
    // Sculpté, marqueté, doré, serti : crans 1 à 4.
    garniture: garnie ? Math.max(0, Math.min(4, Math.round(o.garniture ?? (offerte.niveau > origine.niveau ? offerte.niveau - 5 : 0)))) : 0,
    usure: 0.15 + 0.7 * tirage(0),
    tirage,
    nuance: (couleur, k, force = 0.1) => varierDe(couleur, tirage(k + 100), tirage(k + 200), force),
  };
}

/**
 * Dessine un meuble du catalogue, déjà placé. Origine au centre, `angle` en radians.
 * Le dos (tête de lit, dossier, fond d'âtre ou d'étagère) est le bord y négatif.
 */
export function creerMeuble(type: string, x: number, y: number, angle: number, options: OptionsMeuble = {}): ObjetScene[] {
  const fiche = MEUBLES[type];
  if (!fiche) throw new Error(`Meuble inconnu : ${type}`);
  const p = preparer(fiche, options);
  const objets = garnir(((p.stock && PLEINS[type as IdMeuble]) || DESSINS[type as IdMeuble])(p), p);
  if (p.feu) for (const o of objets) delete o.lumieres;
  // Une lanterne vide, ou une lumière que quelqu'un tient : ni flamme, ni lumière. Torches et bougies, elles, ne sont jamais vides.
  if (fiche.categorie === 'lumiere' && (options.feu === 'tenu' || (estUneLanterne(type) && options.feu))) return objets.map((o) => placer({ ...o, lumieres: undefined, dessiner: (ctx, env) => o.dessiner(ctx, { ...env, eteint: true }) }, x, y, angle));
  return objets.map((o) => placer(o, x, y, angle));
}
