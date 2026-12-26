/** Métiers et salaires. Aucune logique ici. Repère : une journée de paysan vaut 10 pièces. */
export interface Metier {
  id: string;
  /** Nom français montré au joueur. */
  nom: string;
  /** En pièces par jour de travail. */
  salaire: number;
  /** Ce qu'il attend pour avoir de l'ouvrage, au milieu d'une phrase. Présent : on le montre en grisé, et personne ne se présente. */
  attend?: string;
}

const FICHES = {
  paysan: { nom: 'paysan', salaire: 10 },
  eleveur: { nom: 'éleveur', salaire: 11 },
  pecheur: { nom: 'pêcheur', salaire: 11 },
  bucheron: { nom: 'bûcheron', salaire: 12 },
  vannier: { nom: 'vannier', salaire: 12 },
  jardinier: { nom: 'jardinier', salaire: 12 },
  apiculteur: { nom: 'apiculteur', salaire: 12 },
  carrier: { nom: 'carrier', salaire: 13 },
  meunier: { nom: 'meunier', salaire: 14 },
  boulanger: { nom: 'boulanger', salaire: 14 },
  tanneur: { nom: 'tanneur', salaire: 14 },
  cirier: { nom: 'cirier', salaire: 14 },
  mineur: { nom: 'mineur', salaire: 15 },
  brasseur: { nom: 'brasseur', salaire: 15 },
  vigneron: { nom: 'vigneron', salaire: 16 },
  potier: { nom: 'potier', salaire: 16 },
  tisserand: { nom: 'tisserand', salaire: 16 },
  tailleur: { nom: 'tailleur', salaire: 18 },
  menuisier: { nom: 'menuisier', salaire: 18 },
  charpentier: { nom: 'charpentier', salaire: 18 },
  macon: { nom: 'maçon', salaire: 18 },
  tailleur_pierre: { nom: 'tailleur de pierre', salaire: 20 },
  forgeron: { nom: 'forgeron', salaire: 20 },
  tapissier: { nom: 'tapissier', salaire: 22 },
  verrier: { nom: 'verrier', salaire: 22 },
  fondeur: { nom: 'fondeur', salaire: 24 },
  copiste: { nom: 'copiste', salaire: 25 },
  ebeniste: { nom: 'ébéniste', salaire: 26 },
  marbrier: { nom: 'marbrier', salaire: 26 },
  brodeur: { nom: 'brodeur', salaire: 28 },
  doreur: { nom: 'doreur', salaire: 32 },
  orfevre: { nom: 'orfèvre', salaire: 40 },

  // Premier lot du chapitre 4 : ils aident à un ouvrage qui existe déjà. Ce que chacun change : `AIDES` (`src/simulation/donnees/metiers.ts`).
  cuisinier: { nom: 'cuisinier', salaire: 14 },
  couvreur: { nom: 'couvreur', salaire: 18 },
  charbonnier: { nom: 'charbonnier', salaire: 12 },
  chaufournier: { nom: 'chaufournier', salaire: 14 },
  tuilier: { nom: 'tuilier-briquetier', salaire: 15 },
  terrassier: { nom: 'terrassier', salaire: 12 },
  puisatier: { nom: 'puisatier', salaire: 16 },
  charretier: { nom: 'charretier', salaire: 13 },
  marechal_ferrant: { nom: 'maréchal-ferrant', salaire: 19 },
  charron: { nom: 'charron', salaire: 18 },
  bourrelier: { nom: 'bourrelier-sellier', salaire: 16 },
  tonnelier: { nom: 'tonnelier', salaire: 17 },
  boucher: { nom: 'boucher', salaire: 14 },
  saunier: { nom: 'saunier', salaire: 12 },
  cordier: { nom: 'cordier', salaire: 13 },
  fileuse: { nom: 'fileuse', salaire: 12 },
  herboriste: { nom: 'herboriste', salaire: 14 },
  soigneur: { nom: 'soigneur', salaire: 20 },
  menestrel: { nom: 'ménestrel', salaire: 16 },
  intendant: { nom: 'intendant', salaire: 24 },
  armurier: { nom: 'armurier', salaire: 26 },

  // Ceux dont l'ouvrage n'existe pas encore : visibles en grisé, et personne ne se présente.
  berger: { nom: 'berger', salaire: 11, attend: 'l’élevage' },
  fromager: { nom: 'fromager', salaire: 13, attend: 'l’élevage' },
  cordonnier: { nom: 'cordonnier', salaire: 16, attend: 'les habits qui s’usent' },
  barbier: { nom: 'barbier', salaire: 15, attend: 'les familles' },
  sage_femme: { nom: 'sage-femme', salaire: 16, attend: 'les naissances' },
  maitre_ecole: { nom: 'maître d’école', salaire: 20, attend: 'les enfants' },
  cure: { nom: 'curé', salaire: 18, attend: 'l’église' },
  aubergiste: { nom: 'aubergiste', salaire: 18, attend: 'les visiteurs et l’auberge' },
  boutiquier: { nom: 'boutiquier', salaire: 18, attend: 'les familles et le marché' },
  colporteur: { nom: 'colporteur', salaire: 13, attend: 'les autres villages' },
  banquier: { nom: 'banquier', salaire: 30, attend: 'les prêts' },
  garde: { nom: 'garde', salaire: 16, attend: 'les vols, puis la noblesse' },
  prevot: { nom: 'prévôt', salaire: 28, attend: 'la justice' },
  chasseur: { nom: 'chasseur', salaire: 14, attend: 'la chasse' },
  veneur: { nom: 'veneur', salaire: 20, attend: 'la chasse et la noblesse' },
  fauconnier: { nom: 'fauconnier', salaire: 22, attend: 'la chasse et la noblesse' },
  heraut: { nom: 'héraut', salaire: 18, attend: 'la noblesse' },
} satisfies Record<string, Omit<Metier, 'id'>>;

export type IdMetier = keyof typeof FICHES;

export const METIERS = Object.fromEntries(Object.entries(FICHES).map(([id, f]) => [id, { ...f, id }])) as Readonly<Record<IdMetier, Metier>>;
