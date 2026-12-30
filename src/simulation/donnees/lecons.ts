import type { IdMetier } from '../../donnees/metiers';

/** Apprendre un métier d'une leçon payante. Vaut pour tous les métiers. Aucune logique ici. */
export const LECON = {
  /** Journées de salaire du métier que demande celui qui enseigne. */
  salaires: 2,
  /** Heures côte à côte. */
  heures: 8,
  /** Il faut savoir à ce point pour enseigner : un journalier du métier le peut. */
  maitre: 1,
  /** Ce que l'on sait en sortant : deux fois plus lent qu'un homme du métier. */
  habilete: 0.5,
  /** Tant que l'on n'a pas rejoint un homme du métier (1), chaque heure de pratique apprend tant de fois plus. Ensuite, comme tout le monde, jusqu'à maître. */
  pratique: 10,
  /** Distance (m) entre le maître et l'élève. */
  portee: 4,
};
/** Ce que la leçon ouvre, au milieu d'une phrase. Un métier absent : « faire les ouvrages d'un charpentier ». */
export const OUVRE: Readonly<Partial<Record<IdMetier, string>>> = {
  forgeron: 'forger tes outils de fer, puis de bronze et d’acier quand tu auras la main',
  // Premier lot du chapitre 4.
  cuisinier: 'réussir de meilleurs plats, et en tirer plus de rations',
  couvreur: 'couvrir et réparer les toits plus vite, et les garder plus longtemps',
  charbonnier: 'tirer plus de charbon de bois de tes meules',
  chaufournier: 'tirer plus de chaux de chaque fournée',
  tuilier: 'tirer plus de briques et de tuiles de chaque fournée',
  terrassier: 'creuser et remblayer la terre plus vite',
  puisatier: 'creuser plus vite tes puits, d’eau ou de mine',
  charretier: 'charger et décharger plus vite, et en emporter davantage',
  transporteur: 'tenir tes entrepôts garnis',
  marechal_ferrant: 'ferrer ton cheval, qui ira plus vite',
  charron: 'fabriquer une charrette, et ton araire plus vite',
  bourrelier: 'coudre de plus grandes outres et de meilleurs harnais',
  tonnelier: 'faire plus vite tonneaux, baquets et seaux',
  boucher: 'tirer plus de viande de tes prises et de tes bêtes',
  berger: 'soigner et tondre moutons et chèvres deux fois plus vite',
  tanneur: 'tirer plus de cuir de ta cuve', cirier: 'tirer plus de chandelles de ton moule', apiculteur: 'tirer plus de cire et de miel de tes ruches', fromager: 'tirer plus de fromage de ton lait',
  copiste: 'écrire et relier des livres',
  orfevre: 'faire des bijoux, et dégrossir les pierres brutes',
  chasseur: 'rapporter un tiers de prises en plus',
  saunier: 'saler la viande et le poisson, qui se garderont plus longtemps',
  cordier: 'faire des collets et des lignes qui durent plus longtemps',
  fileuse: 'tirer plus de tissu de ton lin, et de fil de ta laine',
  herboriste: 'cueillir plus d’herbes, et guérir les tiens plus vite',
  soigneur: 'guérir tes malades plus vite',
  menestrel: 'donner plus d’entrain à tes fêtes',
  intendant: 'savoir d’un coup d’œil ce qui manque à ton domaine',
  armurier: 'garder plus longtemps tes outils d’acier et de bronze',
  barbier: 'guérir les petites blessures, et rendre les familles voisines plus contentes',
  boutiquier: 'adoucir les prix du village, et vendre ce que personne ne fait ici',
  banquier: 'prêter sans attendre de lettre',
};
