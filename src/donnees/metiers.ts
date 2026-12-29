/** Métiers et salaires. Aucune logique ici. Repère : une journée de paysan vaut 10 pièces. */
export interface Metier {
  id: string;
  /** Nom français montré au joueur. */
  nom: string;
  /** Pour une femme, ou pour un homme quand `nom` est au féminin. Absent : le même mot. */
  elle?: string;
  lui?: string;
  /** En pièces par jour de travail. */
  salaire: number;
  /** Ce qu'il attend pour avoir de l'ouvrage, au milieu d'une phrase. Présent : on le montre en grisé, et personne ne se présente. */
  attend?: string;
}

const FICHES = {
  paysan: { nom: 'paysan', elle: 'paysanne', salaire: 10 },
  eleveur: { nom: 'éleveur', elle: 'éleveuse', salaire: 11 },
  pecheur: { nom: 'pêcheur', elle: 'pêcheuse', salaire: 11 },
  bucheron: { nom: 'bûcheron', elle: 'bûcheronne', salaire: 12 },
  vannier: { nom: 'vannier', elle: 'vannière', salaire: 12 },
  jardinier: { nom: 'jardinier', elle: 'jardinière', salaire: 12 },
  apiculteur: { nom: 'apiculteur', elle: 'apicultrice', salaire: 12 },
  carrier: { nom: 'carrier', salaire: 13 },
  meunier: { nom: 'meunier', elle: 'meunière', salaire: 14 },
  boulanger: { nom: 'boulanger', elle: 'boulangère', salaire: 14 },
  tanneur: { nom: 'tanneur', elle: 'tanneuse', salaire: 14 },
  cirier: { nom: 'cirier', elle: 'cirière', salaire: 14 },
  mineur: { nom: 'mineur', elle: 'mineuse', salaire: 15 },
  brasseur: { nom: 'brasseur', elle: 'brasseuse', salaire: 15 },
  vigneron: { nom: 'vigneron', elle: 'vigneronne', salaire: 16 },
  potier: { nom: 'potier', elle: 'potière', salaire: 16 },
  tisserand: { nom: 'tisserand', elle: 'tisserande', salaire: 16 },
  tailleur: { nom: 'tailleur', elle: 'tailleuse', salaire: 18 },
  menuisier: { nom: 'menuisier', elle: 'menuisière', salaire: 18 },
  charpentier: { nom: 'charpentier', elle: 'charpentière', salaire: 18 },
  macon: { nom: 'maçon', elle: 'maçonne', salaire: 18 },
  tailleur_pierre: { nom: 'tailleur de pierre', elle: 'tailleuse de pierre', salaire: 20 },
  forgeron: { nom: 'forgeron', elle: 'forgeronne', salaire: 20 },
  tapissier: { nom: 'tapissier', elle: 'tapissière', salaire: 22 },
  verrier: { nom: 'verrier', elle: 'verrière', salaire: 22 },
  fondeur: { nom: 'fondeur', elle: 'fondeuse', salaire: 24 },
  copiste: { nom: 'copiste', salaire: 25 },
  ebeniste: { nom: 'ébéniste', salaire: 26 },
  marbrier: { nom: 'marbrier', elle: 'marbrière', salaire: 26 },
  brodeur: { nom: 'brodeur', elle: 'brodeuse', salaire: 28 },
  doreur: { nom: 'doreur', elle: 'doreuse', salaire: 32 },
  orfevre: { nom: 'orfèvre', salaire: 40 },

  // Premier lot du chapitre 4 : ils aident à un ouvrage qui existe déjà. Ce que chacun change : `AIDES` (`src/simulation/donnees/metiers.ts`).
  cuisinier: { nom: 'cuisinier', elle: 'cuisinière', salaire: 14 },
  couvreur: { nom: 'couvreur', elle: 'couvreuse', salaire: 18 },
  charbonnier: { nom: 'charbonnier', elle: 'charbonnière', salaire: 12 },
  chaufournier: { nom: 'chaufournier', elle: 'chaufournière', salaire: 14 },
  tuilier: { nom: 'tuilier-briquetier', elle: 'tuilière-briquetière', salaire: 15 },
  terrassier: { nom: 'terrassier', elle: 'terrassière', salaire: 12 },
  puisatier: { nom: 'puisatier', elle: 'puisatière', salaire: 16 },
  charretier: { nom: 'charretier', elle: 'charretière', salaire: 13 },
  transporteur: { nom: 'transporteur', elle: 'transporteuse', salaire: 11 },
  marechal_ferrant: { nom: 'maréchal-ferrant', elle: 'maréchale-ferrante', salaire: 19 },
  charron: { nom: 'charron', elle: 'charronne', salaire: 18 },
  bourrelier: { nom: 'bourrelier-sellier', elle: 'bourrelière-sellière', salaire: 16 },
  tonnelier: { nom: 'tonnelier', elle: 'tonnelière', salaire: 17 },
  boucher: { nom: 'boucher', elle: 'bouchère', salaire: 14 },
  saunier: { nom: 'saunier', elle: 'saunière', salaire: 12 },
  cordier: { nom: 'cordier', elle: 'cordière', salaire: 13 },
  fileuse: { nom: 'fileuse', lui: 'fileur', salaire: 12 },
  herboriste: { nom: 'herboriste', salaire: 14 },
  soigneur: { nom: 'soigneur', elle: 'soigneuse', salaire: 20 },
  menestrel: { nom: 'ménestrel', elle: 'ménestrelle', salaire: 16 },
  intendant: { nom: 'intendant', elle: 'intendante', salaire: 24 },
  armurier: { nom: 'armurier', elle: 'armurière', salaire: 26 },

  berger: { nom: 'berger', elle: 'bergère', salaire: 11 },

  chasseur: { nom: 'chasseur', elle: 'chasseuse', salaire: 14 },

  fromager: { nom: 'fromager', elle: 'fromagère', salaire: 13 },

  // Ceux dont l'ouvrage n'existe pas encore : visibles en grisé, et personne ne se présente.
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
  veneur: { nom: 'veneur', salaire: 20, attend: 'la meute, avec le château' },
  fauconnier: { nom: 'fauconnier', salaire: 22, attend: 'le faucon, avec le château' },
  heraut: { nom: 'héraut', salaire: 18, attend: 'la noblesse' },
} satisfies Record<string, Omit<Metier, 'id'>>;

export type IdMetier = keyof typeof FICHES;

export const METIERS = Object.fromEntries(Object.entries(FICHES).map(([id, f]) => [id, { ...f, id }])) as Readonly<Record<IdMetier, Metier>>;
