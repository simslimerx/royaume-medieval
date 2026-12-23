/** Métiers et salaires. Aucune logique ici. Repère : une journée de paysan vaut 10 pièces. */
export interface Metier {
  id: string;
  /** Nom français montré au joueur. */
  nom: string;
  /** En pièces par jour de travail. */
  salaire: number;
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
} satisfies Record<string, Omit<Metier, 'id'>>;

export type IdMetier = keyof typeof FICHES;

export const METIERS = Object.fromEntries(Object.entries(FICHES).map(([id, f]) => [id, { ...f, id }])) as Readonly<Record<IdMetier, Metier>>;
