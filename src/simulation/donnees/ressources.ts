import { NOMS_LEGENDE, deMetal } from '../../donnees/legendes';
import type { IdRessource } from '../../donnees/ressources';

/** Ce que la simulation sait des ressources : nourriture, poids, façon d'en parler. Aucune logique ici. */

export interface FicheAliment {
  /** Rations par unité (une ration nourrit une personne un jour), tel quel et cuit au feu. 0 : ne se mange pas ainsi. */
  cru: number;
  cuit: number;
  /** 0..1 : ce qu'on en pense, tel quel et cuit. Règle l'entrain. */
  bon: { cru: number; cuit: number };
}
/**
 * Ce qui se mange, d'abord ce qui se garde le moins. Faute de moulin, le blé et le riz se cuisent en bouillie : cela nourrit mais lasse.
 * Les baies, les noix et les champignons n'ont pas leur ressource : baies et noix comptent comme fruits, champignons et racines comme légumes.
 */
export const NOURRITURE: Readonly<Partial<Record<IdRessource, FicheAliment>>> = {
  lait: { cru: 0.4, cuit: 0, bon: { cru: 0.6, cuit: 0 } },
  poisson: { cru: 0, cuit: 1.5, bon: { cru: 0, cuit: 0.75 } },
  viande: { cru: 0, cuit: 2.2, bon: { cru: 0, cuit: 0.85 } },
  oeufs: { cru: 0, cuit: 0.1, bon: { cru: 0, cuit: 0.75 } },
  legumes: { cru: 0.8, cuit: 1.1, bon: { cru: 0.35, cuit: 0.65 } },
  legumes_serre: { cru: 0.8, cuit: 1.1, bon: { cru: 0.45, cuit: 0.7 } },
  fruits: { cru: 0.8, cuit: 0, bon: { cru: 0.6, cuit: 0 } },
  pain: { cru: 0.5, cuit: 0, bon: { cru: 0.65, cuit: 0 } },
  fromage: { cru: 1.5, cuit: 0, bon: { cru: 0.75, cuit: 0 } },
  poisson_fume: { cru: 1.6, cuit: 0, bon: { cru: 0.65, cuit: 0 } },
  miel: { cru: 0.5, cuit: 0, bon: { cru: 0.9, cuit: 0 } },
  farine: { cru: 0, cuit: 2.4, bon: { cru: 0, cuit: 0.55 } },
  riz: { cru: 0, cuit: 1.5, bon: { cru: 0, cuit: 0.5 } },
  ble: { cru: 0, cuit: 0.5, bon: { cru: 0, cuit: 0.4 } },
};
/** Un repas mêle jusqu'à tant d'aliments. Chaque aliment différent dans les derniers mangés (`memoire`) ajoute `variete` au plaisir. */
export const REPAS_VARIE = { melange: 3, memoire: 6, variete: 0.08, plafond: 0.3 };
/** Place du sac du baluchon, en unités de nourriture et de graines : dans les parties d'avant, et (`SAC_DOUBLE`) depuis que l'on arrive avec deux fois plus de vivres ; il y reste les mêmes 13 unités de libres. */
export const SAC = 40;
export const SAC_DOUBLE = 59;

/** Charge d'une unité, à comparer à la capacité de portage. Absent : 1. */
export const POIDS: Readonly<Partial<Record<IdRessource, number>>> = {
  pierre: 1.25, gres: 1.25, calcaire: 1.25, minerai_mithril: 1.25, minerai_runite: 1.5, mithril: 0.4, runite: 1.5, plomb: 1.5, marbre: 1.5, pierre_taillee: 1.25, briques: 1.25, tuiles: 1.25, ble: 0.5, paille: 0.4, fourrage: 0.4, osier: 0.4, pain: 0.2, graines_plants: 0.2, outils: 0.5, plumes: 0.2, tissu: 0.3, clous: 0.2, bougies: 0.1, bouteilles: 0.1, vin_bouteille: 0.25, oeufs: 0.05, fil: 0.1, fourrures: 0.3, vetements: 0.5, habits_paysan: 0.5, habits_chauds: 0.5, habits_metier: 0.5, beaux_habits: 0.5, habits_noblesse: 0.5, habits_cour: 0.5, manteaux: 0.5, capuchons: 0.2, chapeaux: 0.2, chaperons: 0.2, livres: 0.3, bijoux_anneau_cuivre: 0.05, bijoux_bracelet_cuivre: 0.05, bijoux_argent: 0.05, bijoux_bracelet_argent: 0.05, bijoux_anneau_or: 0.05, bijoux_collier_argent: 0.05, bijoux: 0.05, bijoux_bracelet_or: 0.05, bijoux_diademe_lapis: 0.05, bijoux_emeraude: 0.05, bijoux_collier_lapis: 0.05, bijoux_bracelet_emeraude: 0.05, bijoux_diamant: 0.05, bijoux_couronne: 0.05, monture_cercle_argent: 0.05, monture_anneau: 0.05, monture_chaine: 0.05, monture_cercle_or: 0.05,
};

/** Ressources qui se gâtent à terre, en plus de la nourriture. */
export const FRAGILES: readonly IdRessource[] = ['paille', 'fourrage', 'graines_plants', 'farine'];

/** Le nom avec son article, au milieu d'une phrase. */
export const AVEC_ARTICLE: Readonly<Record<IdRessource, string>> = {
  mithril: `le ${NOMS_LEGENDE.mithril.toLowerCase()}`, runite: `la ${NOMS_LEGENDE.runite.toLowerCase()}`, minerai_mithril: `le minerai ${deMetal('mithril')}`, minerai_runite: `le minerai ${deMetal('runite')}`,
  bois: 'le bois', pierre: 'la pierre', argile: 'l’argile', sable: 'le sable', charbon: 'le charbon', fer: 'le fer', cuivre: 'le cuivre', argent: 'l’argent', or: 'l’or', marbre: 'le marbre',
  lapis_lazuli: 'le lapis-lazuli', emeraude: 'les émeraudes', diamant: 'les diamants', ble: 'le blé', riz: 'le riz', legumes: 'les légumes', fruits: 'les fruits', laine: 'la laine', lait: 'le lait',
  poisson: 'le poisson', peaux: 'les peaux', fourrage: 'le fourrage', graines_plants: 'les graines', paille: 'la paille', osier: 'l’osier', plomb: 'le plomb', etain: 'l’étain', ardoise: 'l’ardoise',
  teinture: 'la teinture', plumes: 'les plumes', sel: 'le sel', bois_precieux: 'le bois précieux', planches: 'les planches', briques: 'les briques', tuiles: 'les tuiles', verre: 'le verre',
  pierre_taillee: 'la pierre taillée', marbre_poli: 'le marbre poli', clous: 'les clous', chaux: 'la chaux', farine: 'la farine', pain: 'le pain', fromage: 'le fromage', biere: 'la bière', vin: 'le vin', vin_bouteille: 'le vin en bouteilles',
  bronze: 'le bronze', acier: 'l’acier', gres: 'le grès', calcaire: 'le calcaire',
  minerai_fer: 'le minerai de fer', minerai_cuivre: 'le minerai de cuivre', minerai_etain: 'le minerai d’étain', minerai_plomb: 'le minerai de plomb', minerai_argent: 'le minerai d’argent', minerai_or: 'le minerai d’or',
  lapis_brut: 'le lapis-lazuli brut', emeraude_brute: 'les émeraudes brutes', diamant_brut: 'les diamants bruts', charbon_bois: 'le charbon de bois',
  viande: 'la viande', poisson_fume: 'le poisson fumé', legumes_serre: 'les légumes de serre', miel: 'le miel', outils: 'les outils', tissu: 'le tissu', vetements: 'les vêtements', habits_paysan: 'les habits de paysan libre', habits_chauds: 'les habits chauds', habits_metier: 'les habits de gens de métier', beaux_habits: 'les habits de bourgeois', habits_noblesse: 'les habits de petite noblesse', habits_cour: 'les habits de haute noblesse', manteaux: 'les manteaux de fourrure', capuchons: 'les capuchons', chapeaux: 'les chapeaux de feutre', chaperons: 'les chaperons', cuir: 'le cuir',
  tapis: 'les tapis', meubles: 'les meubles', poterie: 'la poterie', bougies: 'les bougies', livres: 'les livres', bijoux_anneau_cuivre: 'les anneaux de cuivre', bijoux_bracelet_cuivre: 'les bracelets de cuivre', bijoux_argent: 'les anneaux d’argent', bijoux_bracelet_argent: 'les bracelets d’argent', bijoux_anneau_or: 'les anneaux d’or', bijoux_collier_argent: 'les colliers d’argent', bijoux: 'les anneaux au lapis-lazuli', bijoux_bracelet_or: 'les bracelets d’or', bijoux_emeraude: 'les colliers à l’émeraude', bijoux_collier_lapis: 'les colliers de lapis-lazuli', bijoux_bracelet_emeraude: 'les bracelets à l’émeraude', bijoux_diamant: 'les diadèmes au diamant', bijoux_diademe_lapis: 'les diadèmes au lapis-lazuli', bijoux_couronne: 'les couronnes à l’émeraude', monture_cercle_argent: 'les cercles d’argent', monture_anneau: 'les montures d’anneau', monture_chaine: 'les chaînes d’or', monture_cercle_or: 'les cercles d’or', suif: 'le suif', cire: 'la cire', oeufs: 'les œufs', bouteilles: 'les bouteilles', fil: 'le fil de laine', lin: 'le lin à filer', fourrures: 'les fourrures', raisin: 'le raisin',
};

/** Les réserves du catalogue, avec leur article. */
export const RESERVES_ARTICLE: Readonly<Record<string, string>> = {
  sacs_grain: 'des sacs de grain', jarre: 'une jarre', caisse: 'une caisse', huche_pain: 'une huche à pain', saloir: 'un saloir', ratelier_outils: 'un râtelier à outils', garde_manger: 'un garde-manger',
  casier_vin: 'un casier à vin', coffre_grain: 'une maie à grain', cellier: 'un rayonnage de cellier', armoire_etoffes: 'une armoire à étoffes', perche_peaux: 'une perche à peaux', armoire_peaux: 'une armoire à peaux', armoire_apparat: 'une armoire d’apparat', bucher: 'un bûcher', aire_depot: 'une aire de dépôt', aire_couverte: 'une aire couverte', casier_bois: 'un casier de rangement', rangee_bois: 'une rangée de casiers', casier_pierre: 'un casier de pierre', rangee_pierre: 'une rangée de casiers de pierre', casier_marbre: 'un casier de marbre', rangee_marbre: 'une rangée de casiers de marbre', depot_bois: 'un dépôt de bois massif', depot_pierre: 'un dépôt de pierre', depot_marbre: 'un dépôt de marbre', meule_foin: 'une meule de foin',
  mangeoire: 'une mangeoire', ratelier_foin: 'un râtelier à foin', tas_pierres: 'un tas de pierres', tas_sable: 'un tas de sable et d’argile', grenier_pilotis: 'un grenier sur pilotis',
  sechoir_herbes: 'un séchoir à herbes', crochets_cheminee: 'des crochets de cheminée', cave_voutee: 'une cave voûtée', fumoir: 'un fumoir',
  parc_minerai: 'un parc à minerai', appentis_charbon: 'un appentis à charbon', ratelier_barres: 'un râtelier à barres', ecrin_gemmes: 'un écrin à gemmes', bibliotheque: 'une bibliothèque',
  tonneau_gros: 'un gros tonneau', tonneau_robinet: 'un tonneau à robinet', barre_viande: 'une barre à viande', couronne_viande: 'une couronne à viande', cordes_viande: 'des cordes à viande', table_fromages: 'une table à fromages',
  malle_basse: 'une malle basse', malle_basse_bon: 'une bonne malle basse', malle_basse_beau: 'une belle malle basse', malle_basse_superbe: 'une malle basse superbe', banc_coffre: 'un banc-coffre', banc_coffre_bon: 'un bon banc-coffre', banc_coffre_beau: 'un beau banc-coffre', banc_coffre_superbe: 'un banc-coffre superbe',
  presentoir_outils: 'un comptoir à outils', presentoir_armurier: 'un armurier', presentoir_table: 'une table de présentation', presentoir_ratelier: 'un râtelier double',
  garde_feu: 'un garde-feu', chaudron_cuivre: 'un chaudron de cuivre', mortier_bronze: 'un mortier de bronze', pichets_etain: 'des pichets d’étain', vaisselier_etain: 'un vaisselier d’étain', evier_gres: 'un évier de grès',
  coffre: 'un coffre', etagere: 'une étagère', tonneau: 'un tonneau', panier: 'un panier', armoire: 'une armoire', buffet: 'un buffet', commode: 'une commode', cabinet_tiroirs: 'un cabinet à tiroirs', armoire_marquetee: 'une armoire marquetée', armoire_joyaux: 'une armoire à joyaux',
  coutellerie_acier: 'une coutellerie d’acier', miroir_argent: 'un miroir d’argent', gueridon_marbre: 'un guéridon de marbre', aiguiere_argent: 'une aiguière d’argent', nef_or: 'une nef de table en or',
};
