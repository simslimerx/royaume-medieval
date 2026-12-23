import { EXTERIEUR, type DefExterieur } from '../donnees/exterieur';
import { MURS, SOLS, TOITS, type MateriauMur, type MateriauSol, type MateriauToit } from '../donnees/materiaux';
import { MEUBLES, type FicheMeuble } from '../donnees/meubles';
import { NIVEAUX } from '../donnees/niveaux';

/**
 * Catalogue de tout ce qui se construit, lu dans `src/donnees/`. Aucun dessin ici.
 * Une ligne ajoutée dans un fichier de données apparaît d'elle-même.
 */
export type SourceCatalogue = 'mur' | 'sol' | 'toit' | 'meuble' | 'exterieur';

/** Place occupée, en mètres. */
export type Taille =
  | { forme: 'rectangle'; l: number; h: number }
  | { forme: 'rond'; diametre: number; /** Longueur du bras qui dépasse du pied (lampadaire). */ bras?: number }
  /** Se trace à la longueur voulue : seule la largeur est fixée. */
  | { forme: 'trace'; largeur: number }
  | { forme: 'mur'; epaisseur: number; hauteur: number };

export interface EntreeCatalogue {
  /** Unique dans tout le catalogue (deux fichiers peuvent employer le même `id`). */
  cle: string;
  /** Adresse de sa fiche dans la page : lettres, chiffres et tirets seulement. */
  ancre: string;
  id: string;
  source: SourceCatalogue;
  nom: string;
  niveau?: number;
  taille?: Taille;
  /** Nom de chaque modèle, dans l'ordre des données. Un matériau n'a qu'un modèle : lui-même. */
  modeles: string[];
  eclaireLaNuit: boolean;
}

export interface GroupeCatalogue {
  /** Absent quand la section n'est pas divisée. */
  titre?: string;
  entrees: EntreeCatalogue[];
}

export interface SectionCatalogue {
  id: string;
  titre: string;
  /** Ce que contient la section, en une phrase. */
  phrase: string;
  groupes: GroupeCatalogue[];
}

export interface Catalogue {
  sections: SectionCatalogue[];
  nbElements: number;
  nbModeles: number;
  /** Données incomplètes, à corriger dans `src/donnees/`. */
  signalements: string[];
}

export interface SourcesCatalogue {
  murs: Readonly<Record<string, MateriauMur>>;
  sols: Readonly<Record<string, MateriauSol>>;
  toits: Readonly<Record<string, MateriauToit>>;
  meubles: Readonly<Record<string, FicheMeuble>>;
  exterieur: Readonly<Record<string, DefExterieur>>;
}

const SOURCES: SourcesCatalogue = { murs: MURS, sols: SOLS, toits: TOITS, meubles: MEUBLES, exterieur: EXTERIEUR };

/** Titre des catégories de meubles, dans l'ordre d'affichage. Une catégorie nouvelle s'ajoute à la suite, et est signalée. */
const TITRES_MEUBLES: Readonly<Record<string, string>> = {
  lit: 'Lits', rangement: 'Rangements', cuisson: 'Cuisson', table: 'Tables', siege: 'Sièges',
  lumiere: 'Bougies et lanternes', bain: 'Bain', decor: 'Plantes et décor',
};

const SECTIONS_EXTERIEUR: readonly { id: string; titre: string; phrase: string; categories: readonly string[] }[] = [
  { id: 'plantes', titre: 'Arbres et plantes', phrase: 'De quoi faire un jardin vivant.', categories: ['arbre', 'vegetation', 'fleurs'] },
  { id: 'clotures', titre: 'Clôtures', phrase: 'Piquets, murets et haies, à la longueur voulue.', categories: ['cloture'] },
  { id: 'lumieres', titre: 'Lumières', phrase: 'Pour éclairer la nuit, dehors.', categories: ['lumiere'] },
];

const parNiveau = (a: EntreeCatalogue, b: EntreeCatalogue): number => (a.niveau ?? 0) - (b.niveau ?? 0);
const compter = (sections: readonly SectionCatalogue[], f: (e: EntreeCatalogue) => number): number =>
  sections.reduce((s, x) => s + x.groupes.reduce((t, g) => t + g.entrees.reduce((u, e) => u + f(e), 0), 0), 0);

export function listerCatalogue(sources: SourcesCatalogue = SOURCES): Catalogue {
  const signalements: string[] = [];

  const entree = (
    source: SourceCatalogue, id: string, nom: string | undefined, modeles: readonly (string | undefined)[],
    reste: Pick<EntreeCatalogue, 'niveau' | 'taille'> & { eclaire?: boolean },
  ): EntreeCatalogue => {
    if (!nom) signalements.push(`${source} « ${id} » : il manque son nom.`);
    if (!modeles.length) signalements.push(`${source} « ${id} » : aucun modèle.`);
    modeles.forEach((m, i) => {
      if (!m && nom) signalements.push(`${source} « ${id} » : il manque le nom du modèle ${i + 1}.`);
    });
    return {
      cle: `${source}-${id}`, ancre: `${source}-${id}`.toLowerCase().replace(/[^a-z0-9]+/g, '-'), id, source,
      nom: nom || `Sans nom (${id})`,
      niveau: reste.niveau,
      taille: reste.taille,
      modeles: modeles.map((m, i) => m || `Sans nom (${i + 1})`),
      eclaireLaNuit: !!reste.eclaire,
    };
  };

  const murs = Object.entries(sources.murs).map(([id, m]) =>
    entree('mur', id, m.nom, [m.nom], { niveau: m.niveau, taille: { forme: 'mur', epaisseur: m.epaisseur, hauteur: m.hauteur } }));
  const sols = Object.entries(sources.sols).map(([id, m]) => entree('sol', id, m.nom, [m.nom], { niveau: m.niveau }));
  const toits = Object.entries(sources.toits).map(([id, m]) => entree('toit', id, m.nom, [m.nom], { niveau: m.niveau }));

  const meubles = Object.entries(sources.meubles).map(([id, f]) => ({
    categorie: f.categorie as string,
    e: entree('meuble', id, f.nom, f.modeles, { niveau: f.niveau, taille: { forme: 'rectangle', l: f.l, h: f.h }, eclaire: f.lumiere }),
  }));
  const categories = [...new Set([...Object.keys(TITRES_MEUBLES), ...meubles.map((m) => m.categorie)])];
  const groupesMeubles = categories.flatMap((c): GroupeCatalogue[] => {
    const entrees = meubles.filter((m) => m.categorie === c).map((m) => m.e).sort(parNiveau);
    if (!entrees.length) return [];
    if (!TITRES_MEUBLES[c]) signalements.push(`Catégorie de meubles « ${c} » : il manque son titre français.`);
    return [{ titre: TITRES_MEUBLES[c] ?? c, entrees }];
  });

  const dehors = Object.entries(sources.exterieur).map(([id, f]) => {
    const taille: Taille = f.mode === 'pose' ? { forme: 'rond', diametre: f.rayon * 2, bras: f.portee } : { forme: 'trace', largeur: f.largeur };
    return { categorie: f.categorie as string, e: entree('exterieur', id, f.nom, f.modeles.map((m) => m.nom), { niveau: f.niveau, taille, eclaire: !!f.lumiere }) };
  });
  const sectionsDehors = SECTIONS_EXTERIEUR.map((s): SectionCatalogue => ({
    id: s.id, titre: s.titre, phrase: s.phrase, groupes: [{ entrees: dehors.filter((d) => s.categories.includes(d.categorie)).map((d) => d.e).sort(parNiveau) }],
  }));
  const sansSection = dehors.filter((d) => !SECTIONS_EXTERIEUR.some((s) => s.categories.includes(d.categorie)));
  if (sansSection.length) {
    for (const c of new Set(sansSection.map((d) => d.categorie))) signalements.push(`Catégorie d'extérieur « ${c} » : aucune section ne lui correspond.`);
    sectionsDehors.push({ id: 'autres', titre: 'Autres objets', phrase: 'Tout ce qui se pose dehors.', groupes: [{ entrees: sansSection.map((d) => d.e).sort(parNiveau) }] });
  }

  const sections: SectionCatalogue[] = [
    { id: 'murs', titre: 'Murs', phrase: 'Ce qui tient la maison debout.', groupes: [{ entrees: murs.sort(parNiveau) }] },
    { id: 'sols', titre: 'Sols', phrase: 'Sous les pieds, pièce par pièce.', groupes: [{ entrees: sols.sort(parNiveau) }] },
    { id: 'toits', titre: 'Toits', phrase: 'La maison vue du ciel.', groupes: [{ entrees: toits.sort(parNiveau) }] },
    { id: 'meubles', titre: 'Meubles', phrase: 'Dormir, ranger, cuisiner, s’éclairer.', groupes: groupesMeubles },
    ...sectionsDehors,
  ];
  return { ...totaux(sections), signalements };
}

const totaux = (sections: SectionCatalogue[]): Omit<Catalogue, 'signalements'> =>
  ({ sections, nbElements: compter(sections, () => 1), nbModeles: compter(sections, (e) => e.modeles.length) });

/** Le catalogue réduit à un niveau, sans groupe ni section vides. Sans `niveau` : tout. */
export function filtrerCatalogue(c: Catalogue, niveau?: number): Catalogue {
  const sections = c.sections.map((s) => ({
    ...s,
    groupes: s.groupes.map((g) => ({ ...g, entrees: g.entrees.filter((e) => niveau === undefined || e.niveau === niveau) })).filter((g) => g.entrees.length),
  }));
  return { ...totaux(sections.filter((s) => s.groupes.length)), signalements: c.signalements };
}

export function texteNiveau(niveau: number): string {
  const nom = NIVEAUX.find((n) => n.numero === niveau)?.nom;
  return nom ? `Niveau ${niveau} · ${nom}` : `Niveau ${niveau}`;
}

export const entreesDe = (section: SectionCatalogue): EntreeCatalogue[] => section.groupes.flatMap((g) => g.entrees);

const nombre = (n: number): string => n.toLocaleString('fr-FR', { maximumFractionDigits: 2 });

export function texteTaille(t: Taille): string {
  switch (t.forme) {
    case 'rectangle': return `${nombre(t.l)} × ${nombre(t.h)} m`;
    case 'rond': return t.bras ? `Pied de ${nombre(t.diametre)} m, bras de ${nombre(t.bras)} m` : `${nombre(t.diametre)} m de large`;
    case 'trace': return `${nombre(t.largeur)} m de large, longueur libre`;
    case 'mur': return `${nombre(t.epaisseur)} m d’épaisseur, ${nombre(t.hauteur)} m de haut`;
  }
}

/** Sans accents ni majuscules, pour comparer ce qui est écrit au doigt. */
const simplifier = (texte: string): string[] =>
  texte.toLowerCase().replace(/œ/g, 'oe').normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^a-z0-9]+/).filter(Boolean);
const sansPluriel = (mot: string): string => (mot.length > 3 ? mot.replace(/[sx]$/, '') : mot);

export interface Trouvaille {
  e: EntreeCatalogue;
  /** Premier modèle dont le nom correspond, quand celui de l'élément ne suffit pas. */
  modele?: number;
}

/** Les éléments dont le nom, ou celui d'un modèle, contient un début de mot pour chaque mot cherché. Recherche vide : tout. */
export function chercher(c: Catalogue, texte: string): { section: SectionCatalogue; trouvailles: Trouvaille[] }[] {
  const mots = simplifier(texte).map(sansPluriel);
  const correspond = (...noms: string[]): boolean => {
    const la = simplifier(noms.join(' '));
    return mots.every((m) => la.some((x) => x.startsWith(m)));
  };
  return c.sections.flatMap((section) => {
    const trouvailles = entreesDe(section).flatMap((e): Trouvaille[] => {
      if (correspond(e.nom)) return [{ e }];
      const modele = e.modeles.findIndex((m) => correspond(e.nom, m));
      return modele < 0 ? [] : [{ e, modele }];
    });
    return trouvailles.length ? [{ section, trouvailles }] : [];
  });
}

/** Les autres éléments du même groupe (une catégorie de meubles, sinon la section), du plus modeste au plus riche. */
export function memeFamille(c: Catalogue, e: EntreeCatalogue): EntreeCatalogue[] {
  const groupe = c.sections.flatMap((s) => s.groupes).find((g) => g.entrees.some((x) => x.cle === e.cle));
  return groupe?.entrees.filter((x) => x.cle !== e.cle) ?? [];
}

/** Ce que le niveau d'un élément débloque d'autre. */
export const memeNiveau = (c: Catalogue, e: EntreeCatalogue): EntreeCatalogue[] =>
  c.sections.flatMap(entreesDe).filter((x) => x.niveau === e.niveau && x.cle !== e.cle);

/** Allure des maisons à chaque niveau, reprise du cahier des charges (PROMPT.md, section 5). */
const ALLURES: Readonly<Record<number, string>> = {
  1: 'Une ou deux pièces, toit rapiécé.', 2: 'Une ou deux pièces, toit rapiécé.',
  3: 'Étage, cave, garde-manger, lucarnes.', 4: 'Étage, cave, garde-manger, lucarnes.',
  5: 'Ailes, salon, bureau, terrasse.', 6: 'Ailes, salon, bureau, terrasse.',
  7: 'Bibliothèque, jardin clos, galerie, balcons.', 8: 'Bibliothèque, jardin clos, galerie, balcons.',
  9: 'Cour intérieure, tour, chapelle.',
};
export const allureMaison = (niveau: number): string => ALLURES[niveau] ?? '';
