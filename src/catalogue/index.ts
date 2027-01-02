import { EXTERIEUR, type DefExterieur } from '../donnees/exterieur';
import { MURS, SOLS, TOITS, type MateriauMur, type MateriauSol, type MateriauToit } from '../donnees/materiaux';
import { MEUBLES, MEUBLES_MAISONS, type FicheMeuble } from '../donnees/meubles';
import { MAISONS_BRANCHEES } from '../jeu/interface/ajouts';
import { MOBILIER, type DefMobilier, ficheMobilier, texteLibreDe } from '../donnees/mobilier';
import { NIVEAUX } from '../donnees/niveaux';
import { type Modele, OUVERTURES } from '../donnees/ouvertures';

/**
 * Catalogue de tout ce qui se construit, lu dans `src/donnees/`. Aucun dessin ici.
 * Une ligne ajoutée dans un fichier de données apparaît d'elle-même.
 */
export type SourceCatalogue = 'mur' | 'sol' | 'toit' | 'ouverture' | 'meuble' | 'exterieur' | 'mobilier' | /** Rochers, lieux et animaux de la carte : voir `nature.ts`. */ 'nature' | /** Sols, eaux, forêts et montagnes : voir `terrains.ts`. */ 'terrain' | /** Muret, poteaux, passage : voir `structures.ts` ; pont et portails : voir `chemins.ts`. */ 'structure';

/** Place occupée, en mètres. */
export type Taille =
  | { forme: 'rectangle'; l: number; h: number }
  | { forme: 'rond'; diametre: number; /** Longueur du bras qui dépasse du pied (lampadaire). */ bras?: number }
  /** Se trace à la longueur voulue : seule la largeur est fixée. */
  | { forme: 'trace'; largeur: number }
  /** Percée dans un mur. */
  | { forme: 'ouverture'; largeur: number }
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
  /** Se pose le dos contre un mur. */
  contreMur: boolean;
}

export interface GroupeCatalogue {
  /** Absent quand la section n'est pas divisée. */
  titre?: string;
  entrees: EntreeCatalogue[];
  /** Montrés ici aussi, mais comptés et rangés ailleurs (une guirlande de lanternes est une lumière ET se trace). */
  rappels?: EntreeCatalogue[];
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
  ouvertures: Readonly<Record<string, Modele>>;
  meubles: Readonly<Record<string, FicheMeuble>>;
  exterieur: Readonly<Record<string, DefExterieur>>;
  mobilier: Readonly<Record<string, DefMobilier>>;
}

const SOURCES: SourcesCatalogue = { murs: MURS, sols: SOLS, toits: TOITS, ouvertures: OUVERTURES, meubles: MEUBLES, exterieur: EXTERIEUR, mobilier: MOBILIER };

/** Titre des catégories de meubles, dans l'ordre d'affichage. Une catégorie nouvelle s'ajoute à la suite, et est signalée. */
const TITRES_MEUBLES: Readonly<Record<string, string>> = {
  lit: 'Lits', rangement: 'Rangements', tresor: 'Trésor', reserve: 'Réserves', cuisson: 'Cuisson', preparation: 'Plans de travail', table: 'Tables', siege: 'Sièges', bureau: 'Bureaux',
  lumiere: 'Bougies et lanternes', bain: 'Bain', decor: 'Plantes et décor',
};

/** Un objet du dehors, d'après sa fiche. */
interface Dehors {
  categorie: string;
  trace: boolean;
  e: EntreeCatalogue;
}
const estPlante = (d: Dehors): boolean => ['arbre', 'vegetation', 'fleurs'].includes(d.categorie);

/** Chaque objet va dans le premier groupe qui l'accepte (`prend`) ; `rappelle` le montre une seconde fois. */
const SECTIONS_DEHORS: readonly { id: string; titre: string; phrase: string; groupes: { titre?: string; prend: (d: Dehors) => boolean; rappelle?: (d: Dehors) => boolean }[] }[] = [
  { id: 'plantes', titre: 'Arbres et plantes', phrase: 'De quoi faire un jardin vivant.', groupes: [
    { titre: 'Arbres', prend: (d) => !d.trace && d.categorie === 'arbre' },
    { titre: 'Végétation', prend: (d) => !d.trace && d.categorie === 'vegetation' },
    { titre: 'Fleurs', prend: (d) => !d.trace && d.categorie === 'fleurs' },
  ] },
  { id: 'mobilier', titre: 'Mobilier urbain', phrase: 'Bancs, puits, étals et statues pour faire vivre une place.', groupes: [{ prend: (d) => !d.trace && d.categorie === 'mobilier' }] },
  { id: 'clotures', titre: 'Clôtures', phrase: 'Tout ce qui se trace au doigt, à la longueur voulue.', groupes: [
    { titre: 'Barrières, murets et haies', prend: (d) => d.categorie === 'cloture' },
    { titre: 'Bordures et rangs', prend: (d) => d.trace && estPlante(d) },
    { titre: 'Fanions et guirlandes', prend: (d) => d.trace && d.categorie === 'mobilier', rappelle: (d) => d.trace && d.categorie === 'lumiere' },
  ] },
  { id: 'lumieres', titre: 'Lumières', phrase: 'Pour éclairer la nuit.', groupes: [{ titre: 'Dehors', prend: (d) => d.categorie === 'lumiere' }] },
];

const parNiveau = (a: EntreeCatalogue, b: EntreeCatalogue): number => (a.niveau ?? 0) - (b.niveau ?? 0);
const compter = (sections: readonly SectionCatalogue[], f: (e: EntreeCatalogue) => number): number =>
  sections.reduce((s, x) => s + x.groupes.reduce((t, g) => t + g.entrees.reduce((u, e) => u + f(e), 0), 0), 0);

export function listerCatalogue(sources: SourcesCatalogue = SOURCES): Catalogue {
  const signalements: string[] = [];

  const entree = (
    source: SourceCatalogue, id: string, nom: string | undefined, modeles: readonly (string | undefined)[],
    reste: Pick<EntreeCatalogue, 'niveau' | 'taille'> & { eclaire?: boolean; contreMur?: boolean },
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
      contreMur: !!reste.contreMur,
    };
  };

  const murs = Object.entries(sources.murs).map(([id, m]) =>
    entree('mur', id, m.nom, [m.nom], { niveau: m.niveau, taille: { forme: 'mur', epaisseur: m.epaisseur, hauteur: m.hauteur } }));
  const sols = Object.entries(sources.sols).map(([id, m]) => entree('sol', id, m.nom, [m.nom], { niveau: m.niveau }));
  const toits = Object.entries(sources.toits).map(([id, m]) => entree('toit', id, m.nom, [m.nom], { niveau: m.niveau }));

  const familleOuverture = (m: Modele): string => (m.type === 'fenetre' ? 'Fenêtres' : m.muret ? 'Portillons de muret' : 'Portes');
  const ouvertures = ['Portes', 'Portillons de muret', 'Fenêtres'].map((titre): GroupeCatalogue => ({
    titre,
    entrees: Object.entries(sources.ouvertures).filter(([, m]) => familleOuverture(m) === titre)
      .map(([id, m]) => entree('ouverture', id, m.nom, [m.nom], { niveau: m.niveau, taille: { forme: 'ouverture', largeur: m.largeur } })).sort(parNiveau),
  }));

  const meubles = Object.entries(sources.meubles).map(([id, f]) => ({
    categorie: f.categorie as string,
    e: entree('meuble', id, f.nom, f.modeles, { niveau: f.niveau, taille: { forme: 'rectangle', l: f.l, h: f.h }, eclaire: f.lumiere, contreMur: f.contreMur }),
  }));
  const categories = [...new Set([...Object.keys(TITRES_MEUBLES), ...meubles.map((m) => m.categorie)])];
  const groupesMeubles = categories.flatMap((c): GroupeCatalogue[] => {
    const entrees = meubles.filter((m) => m.categorie === c).map((m) => m.e).sort(parNiveau);
    if (!entrees.length) return [];
    if (!TITRES_MEUBLES[c]) signalements.push(`Catégorie de meubles « ${c} » : il manque son titre français.`);
    return [{ titre: TITRES_MEUBLES[c] ?? c, entrees }];
  });

  const lireDehors = (source: 'exterieur' | 'mobilier', fiches: Readonly<Record<string, DefExterieur | DefMobilier>>): Dehors[] =>
    Object.entries(fiches).map(([id, f]) => {
      const taille: Taille = f.mode === 'trace' ? { forme: 'trace', largeur: f.largeur }
        : 'l' in f ? { forme: 'rectangle', l: f.l, h: f.h }
        : { forme: 'rond', diametre: f.rayon * 2, bras: f.portee };
      return {
        categorie: f.categorie, trace: f.mode === 'trace',
        e: entree(source, id, f.nom, f.modeles.map((m) => m.nom), { niveau: f.niveau, taille, eclaire: !!f.lumiere, contreMur: 'contreMur' in f && f.contreMur }),
      };
    });
  // Les anciennes routes restent dans les données pour relire les vieilles parties ; on ne les pose plus : un chemin est un sol peint.
  const dehors = [...lireDehors('exterieur', sources.exterieur), ...lireDehors('mobilier', sources.mobilier)].filter((d) => d.categorie !== 'route');
  const ranges = new Set<Dehors>();
  const sectionsDehors = SECTIONS_DEHORS.map((s): SectionCatalogue => ({
    id: s.id, titre: s.titre, phrase: s.phrase,
    groupes: s.groupes.map((g) => {
      const pris = dehors.filter((d) => !ranges.has(d) && g.prend(d));
      pris.forEach((d) => ranges.add(d));
      return { titre: g.titre, entrees: pris.map((d) => d.e).sort(parNiveau), rappels: dehors.filter((d) => g.rappelle?.(d)).map((d) => d.e).sort(parNiveau) };
    }),
  }));
  const dedans = meubles.map((m) => m.e).filter((e) => e.eclaireLaNuit).sort(parNiveau);
  if (dedans.length) sectionsDehors.find((s) => s.id === 'lumieres')!.groupes.push({ titre: 'Dans la maison aussi', entrees: [], rappels: dedans });
  const sansSection = dehors.filter((d) => !ranges.has(d));
  if (sansSection.length) {
    for (const c of new Set(sansSection.map((d) => d.categorie))) signalements.push(`Catégorie d'extérieur « ${c} » : aucune section ne lui correspond.`);
    sectionsDehors.push({ id: 'autres', titre: 'Autres objets', phrase: 'Tout ce qui se pose dehors.', groupes: [{ entrees: sansSection.map((d) => d.e).sort(parNiveau) }] });
  }

  const sections: SectionCatalogue[] = [
    { id: 'murs', titre: 'Murs', phrase: 'Ce qui tient la maison debout.', groupes: [{ entrees: murs.sort(parNiveau) }] },
    { id: 'sols', titre: 'Sols', phrase: 'Dans la maison ou dehors, en chemin ou en cour.', groupes: [{ entrees: sols.sort(parNiveau) }] },
    { id: 'toits', titre: 'Toits', phrase: 'La maison vue du ciel.', groupes: [{ entrees: toits.sort(parNiveau) }] },
    { id: 'ouvertures', titre: 'Portes et fenêtres', phrase: 'De la planche brute au vitrail.', groupes: ouvertures },
    { id: 'meubles', titre: 'Meubles', phrase: 'Dormir, ranger, cuisiner, s’éclairer.', groupes: groupesMeubles },
    ...sectionsDehors,
  ];
  return { ...totaux(sections), signalements };
}

const totaux = (sections: SectionCatalogue[]): Omit<Catalogue, 'signalements'> =>
  ({ sections, nbElements: compter(sections, () => 1), nbModeles: compter(sections, (e) => e.modeles.length) });

/** Le catalogue avec une section de plus, à la fin. */
export function ajouterSection(c: Catalogue, section: SectionCatalogue): Catalogue {
  return { ...totaux([...c.sections, section]), signalements: c.signalements };
}
/** Le catalogue avec un groupe de plus dans une section qui n'en avait qu'un, nommé alors `premier`. */
export function ajouterAuGroupe(c: Catalogue, id: string, { premier, ...groupe }: GroupeCatalogue & { premier: string }): Catalogue {
  return { ...totaux(c.sections.map((s) => (s.id === id ? { ...s, groupes: [...s.groupes.map((g) => ({ ...g, titre: g.titre ?? premier })), groupe] } : s))), signalements: c.signalements };
}

/** Le texte que le joueur peut écrire sur un objet : sa longueur et un exemple. */
export const ecritureDe = (e: EntreeCatalogue): { longueurMax: number; exemple: string } | undefined => (e.source === 'mobilier' ? texteLibreDe(e.id) : undefined);

/** Le même catalogue, où les pancartes forment un groupe à part dans le mobilier urbain. Celles qui se tracent y sont rappelées. */
export function separerPancartes(c: Catalogue): Catalogue {
  const tracees = c.sections.filter((s) => s.id !== 'mobilier').flatMap(entreesDe).filter(ecritureDe);
  return {
    ...c,
    sections: c.sections.map((s) => (s.id !== 'mobilier' ? s : {
      ...s,
      groupes: [
        ...s.groupes.map((g) => ({ ...g, titre: g.titre ?? 'Places et jardins', entrees: g.entrees.filter((e) => !ecritureDe(e)) })),
        { titre: 'Pancartes', entrees: entreesDe(s).filter(ecritureDe), rappels: tracees },
      ],
    })),
  };
}

/** Regroupements propres à la page : les données n'ont pas de catégorie pour eux. */
const ANIMAUX: readonly string[] = ['chat', 'chien'];
const RUCHES: readonly string[] = ['ruche_paille', 'ruche_tronc', 'rucher_planches'];
const SERRES: readonly string[] = ['petite_serre', 'grande_serre'];
export const estAnimal = (e: EntreeCatalogue): boolean => e.source === 'meuble' && ANIMAUX.includes(e.id);
export const estRuche = (e: EntreeCatalogue): boolean => e.source === 'mobilier' && RUCHES.includes(e.id);
export const estSerre = (e: EntreeCatalogue): boolean => e.source === 'mobilier' && SERRES.includes(e.id);
/** Un objet de décor : il embellit, mais sa famille ne monte pas de niveau en niveau. */
export const estDecor = (e: EntreeCatalogue): boolean => e.source === 'meuble' && MEUBLES[e.id]?.categorie === 'decor';
const garde = (e: EntreeCatalogue): boolean => e.source === 'mobilier' && 'capacite' in (ficheMobilier(e.id) ?? {});

/** Le catalogue rangé pour être lu : pancartes, ruches et serres, réserves du dehors et animaux ont chacun leur groupe. Rien n'est perdu ni ajouté. */
export function rangerCatalogue(c: Catalogue): Catalogue {
  const extraire = (groupes: GroupeCatalogue[], depuis: string, nouveaux: readonly { titre: string; prend: (e: EntreeCatalogue) => boolean }[]): GroupeCatalogue[] =>
    groupes.flatMap((g) => (g.titre !== depuis ? [g] : [
      { ...g, entrees: g.entrees.filter((e) => !nouveaux.some((n) => n.prend(e))) },
      ...nouveaux.map((n) => ({ titre: n.titre, entrees: g.entrees.filter(n.prend) })).filter((n) => n.entrees.length),
    ]));
  const s = separerPancartes(c);
  return {
    ...s,
    sections: s.sections.map((x) => (x.id === 'mobilier' ? { ...x, phrase: 'De quoi faire vivre une place, un jardin ou une cour de ferme.', groupes: extraire(x.groupes, 'Places et jardins', [
      { titre: 'Ruches et serres', prend: (e) => estRuche(e) || estSerre(e) }, { titre: 'Réserves du dehors', prend: garde },
    ]) } : x.id === 'meubles' ? { ...x, groupes: extraire(x.groupes, TITRES_MEUBLES.decor!, [{ titre: 'Animaux de la maison', prend: estAnimal }]) } : x)),
  };
}

/** Ce que les pages publiques montrent : sans les meubles d'une mise à jour qui n'est pas encore en ligne. */
export function catalogueEnLigne(c: Catalogue, caches: ReadonlySet<string> = MAISONS_BRANCHEES ? new Set() : MEUBLES_MAISONS): Catalogue {
  const montre = (e: EntreeCatalogue): boolean => e.source !== 'meuble' || !caches.has(e.id);
  // Un groupe peut n'avoir que des rappels (« Dans la maison aussi ») : il reste.
  const sections = c.sections.map((s) => ({ ...s, groupes: s.groupes.map((g) => ({ ...g, entrees: g.entrees.filter(montre), ...(g.rappels && { rappels: g.rappels.filter(montre) }) })).filter((g, i) => g.entrees.length || g.rappels?.length || !s.groupes[i]!.entrees.length) }));
  return { ...totaux(sections), signalements: c.signalements };
}

/** Le catalogue réduit à un niveau, sans rappel, ni groupe ni section vides. Sans `niveau` : tout. */
export function filtrerCatalogue(c: Catalogue, niveau?: number): Catalogue {
  const sections = c.sections.map((s) => ({
    ...s,
    groupes: s.groupes.map((g) => ({ titre: g.titre, entrees: g.entrees.filter((e) => niveau === undefined || e.niveau === niveau) })).filter((g) => g.entrees.length),
  }));
  return { ...totaux(sections.filter((s) => s.groupes.length)), signalements: c.signalements };
}

export function texteNiveau(niveau: number): string {
  const nom = NIVEAUX.find((n) => n.numero === niveau)?.nom;
  return nom ? `Niveau ${niveau} · ${nom}` : `Niveau ${niveau}`;
}

/** Les éléments rangés dans une section : chacun n'est rangé qu'à un seul endroit. */
export const entreesDe = (section: SectionCatalogue): EntreeCatalogue[] => section.groupes.flatMap((g) => g.entrees);
/** Tout ce qu'un groupe montre, rappels compris. */
export const montrees = (g: GroupeCatalogue): EntreeCatalogue[] => [...g.entrees, ...(g.rappels ?? [])];

const nombre = (n: number): string => n.toLocaleString('fr-FR', { maximumFractionDigits: 2 });

export function texteTaille(t: Taille): string {
  switch (t.forme) {
    case 'rectangle': return `${nombre(t.l)} × ${nombre(t.h)} m`;
    case 'rond': return t.bras ? `Pied de ${nombre(t.diametre)} m, bras de ${nombre(t.bras)} m` : `${nombre(t.diametre)} m de large`;
    case 'trace': return `${nombre(t.largeur)} m de large, longueur libre`;
    case 'ouverture': return `${nombre(t.largeur)} m de large`;
    case 'mur': return `${nombre(t.epaisseur)} m d’épaisseur, ${nombre(t.hauteur)} m de haut`;
  }
}

/** Sans accents ni majuscules, pour comparer ce qui est écrit au doigt. */
const simplifier = (texte: string): string[] =>
  texte.toLowerCase().replace(/œ/g, 'oe').normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^a-z0-9]+/).filter(Boolean);
const sansPluriel = (mot: string): string => (mot.length > 3 ? mot.replace(/[sx]$/, '') : mot);

/** Vrai quand les noms donnés contiennent un début de mot pour chaque mot cherché. */
export function filtreTexte(texte: string): (...noms: string[]) => boolean {
  const mots = simplifier(texte).map(sansPluriel);
  return (...noms) => {
    const la = simplifier(noms.join(' '));
    return mots.every((m) => la.some((x) => x.startsWith(m)));
  };
}

/** Mots que l'on peut écrire pour trouver toute une famille : « lit » mène aussi à la paillasse et aux baldaquins. */
const MOTS_CLES: Readonly<Record<string, string>> = {
  lit: 'lit dormir chambre', rangement: 'rangement ranger', tresor: 'trésor coffre', reserve: 'réserve provisions ranger', cuisson: 'cuisson cuisine feu cheminée',
  preparation: 'cuisine plan de travail comptoir', table: 'table', siege: 'siège chaise fauteuil', bureau: 'bureau écrire', bain: 'bain baignoire laver', lumiere: 'lumière lampe éclairage',
  arbre: 'arbre', fleurs: 'fleur', vegetation: 'plante', cloture: 'clôture barrière', nature: 'nature sauvage', terrain: 'terrain carte paysage', structure: '', mur: 'mur', sol: 'sol plancher route chemin rue allée', toit: 'toit toiture', porte: 'porte', fenetre: 'fenêtre', decor: 'décor',
};
/** Mots propres à quelques objets, en plus de ceux de leur famille. */
const MOTS_PROPRES: Readonly<Record<string, string>> = {
  portillon_lattes: 'muret barrière jardin', portillon_barreaux: 'muret barrière jardin', grille_forgee: 'portillon muret barrière jardin',
  muret: 'mur jardin enclos clôture portillon', poteaux: 'mur halle galerie porche auvent colonne pilier', passage: 'mur arche porche ouverture porte',
  pont: 'route chemin rivière eau traverser sol', ...Object.fromEntries([...Object.keys(EXTERIEUR), ...Object.keys(MOBILIER)].map((id) => [`portail_${id}`, 'clôture barrière porte portillon'])),
  plaine: 'herbe prairie sol', coteau: 'colline pente sol', humide: 'marais roseau sol', rive: 'sable plage argile côte berge sol',
  riviere: 'eau fleuve', lac: 'eau étang', ocean: 'eau mer', feuillus: 'forêt arbre bois chêne hêtre', coniferes: 'forêt arbre bois sapin pin', bouleaux: 'forêt arbre', mixte: 'forêt arbre bois', vieille_foret: 'forêt arbre bois',
  granit: 'roche pierre', calcaire: 'roche pierre', gres_rouge: 'roche pierre',
  gravier: 'cour dehors', paves: 'pavé cour parvis dehors',
  chat: 'animal compagnon adopter', chien: 'animal compagnon adopter', cage_oiseau: 'animal', instrument: 'musique', harpe: 'musique instrument',
  garde_feu: 'foyer cheminée fer bûche', chaudron_cuivre: 'cuisine marmite foyer', mortier_bronze: 'cuisine épice herbe pilon', pichets_etain: 'boisson vin bière vaisselle', vaisselier_etain: 'vaisselle assiette étagère', evier_gres: 'eau laver pierre',
  enclume: 'forge marteau fer outil clou', tapisserie: 'décor mur laine fil cadeau offrir', metier_tapisserie: 'tapisserie atelier fil teinture', banc_polisseur: 'marbre polir dalle atelier marbrier', pupitre_copiste: 'livre écrire copier atelier parchemin', bibliotheque: 'livre étagère lire', etabli_orfevre: 'bijou anneau bracelet collier or argent pierre atelier sertir', coffret_etoiles: 'chef-d’œuvre orfèvre argent bijou', arbre_oiseaux: 'chef-d’œuvre orfèvre or oiseau', oeuf_nid: 'chef-d’œuvre orfèvre or diamant', couronne_fete: 'chef-d’œuvre orfèvre or diamant', perche_peaux: 'peau cuir fourrure chasse laine tissu étoffe', armoire_peaux: 'peau cuir fourrure chasse laine tissu étoffe', armoire_etoffes: 'peau cuir fourrure laine tissu', armoire_apparat: 'peau cuir fourrure laine tissu étoffe or', tonneau: 'bière vin poisson salé sel réserve', panier: 'récolte légume fruit réserve dehors', soufflet_forge: 'forge feu cuir outil',
  coutellerie_acier: 'cuisine couteau', miroir_argent: 'glace console', gueridon_marbre: 'petite table ronde', cheminee_calcaire: 'foyer âtre pierre chauffer', aiguiere_argent: 'bassin laver eau argenterie', nef_or: 'navire bateau orfèvrerie',
  four_verrier: 'verre vitre fenêtre bouteille flacon sable verrerie atelier', ruche_paille: 'abeille miel cire', ruche_tronc: 'abeille miel cire', rucher_planches: 'ruche abeille miel cire', petite_serre: 'légume verre', grande_serre: 'légume verre',
  cerf: 'animal', biche: 'animal', lapin: 'animal', renard: 'animal', sanglier: 'animal', oiseau: 'animal', canard: 'animal', poisson: 'animal',
  ruines: 'lieu', vieux_pont: 'lieu', cercle_pierres: 'lieu', grotte: 'lieu', cascade: 'lieu', arbre_ancien: 'lieu', source: 'lieu', tour_effondree: 'lieu', affleurement: 'rocher',
  babillard: 'panneau avis annonce travail', pierre_souvenir: 'tombe mémoire famille ancien fleurs', epouvantail: 'champ oiseau corneille blé semis', hutte_branches: 'abri cabane dormir', bucher: 'réserve bois', chevalet_sciage: 'planches scier scie bois bûche tréteau', aire_depot: 'réserve rangement entrepôt case bois pierre planche paille', depot_bois: 'réserve rangement entrepôt case hangar abri madrier', depot_pierre: 'réserve rangement entrepôt case hangar abri frais', depot_marbre: 'réserve rangement entrepôt case hangar abri frais prestige', casier_pierre: 'réserve entrepôt case stock', rangee_pierre: 'réserve entrepôt case stock', casier_marbre: 'réserve entrepôt case stock', rangee_marbre: 'réserve entrepôt case stock', casier_bois: 'réserve entrepôt case stock', rangee_bois: 'réserve entrepôt case stock', aire_couverte: 'réserve rangement entrepôt case hangar abri toit', meule_foin: 'réserve paille fourrage', poulailler: 'poule oie volaille œuf élevage enclos basse-cour', ratelier_foin: 'étable bergerie mouton chèvre cochon vache foin élevage', rouet: 'laine fil filer fileuse pelote atelier élevage', egouttoir: 'fromage lait laiterie atelier élevage', tapis_noue: 'laine chaud sol salon', tapis_haute_laine: 'laine chaud sol salon', tapis_apparat: 'laine chaud sol salon or', table_couture: 'habit vêtement couture coudre tailleur tissu laine peau atelier', moule_chandelles: 'bougie chandelle suif cire atelier élevage', cuve_tanneur: 'peau cuir tannerie tanneur atelier élevage', mangeoire: 'bête grain foin élevage enclos basse-cour', tas_pierres: 'réserve', tas_sable: 'réserve', grenier_pilotis: 'réserve grain blé',
};
function motsCles(e: EntreeCatalogue): string {
  const rayon = e.source === 'meuble' ? MEUBLES[e.id]?.categorie
    : e.source === 'ouverture' ? OUVERTURES[e.id]?.type
    : e.source === 'exterieur' ? (EXTERIEUR as Readonly<Record<string, DefExterieur>>)[e.id]?.categorie
    : e.source === 'mobilier' ? (MOBILIER as Readonly<Record<string, DefMobilier>>)[e.id]?.categorie : e.source;
  // L'ardoise est un toit et une montagne : la roche se cherche d'après la source.
  const roche = e.source === 'terrain' && e.id === 'ardoise' ? 'roche pierre' : '';
  return `${MOTS_CLES[rayon ?? ''] ?? ''} ${MOTS_PROPRES[e.id] ?? ''} ${roche}`;
}

export interface Trouvaille {
  e: EntreeCatalogue;
  /** Premier modèle dont le nom correspond, quand celui de l'élément ne suffit pas. */
  modele?: number;
}

/** Les éléments dont le nom, celui d'un modèle ou la famille contient un début de mot pour chaque mot cherché, les noms d'abord. Recherche vide : tout. */
export function chercher(c: Catalogue, texte: string): { section: SectionCatalogue; trouvailles: Trouvaille[] }[] {
  const correspond = filtreTexte(texte);
  return c.sections.flatMap((section) => {
    const parNom: Trouvaille[] = [];
    const parFamille: Trouvaille[] = [];
    for (const e of entreesDe(section)) {
      if (correspond(e.nom)) {
        parNom.push({ e });
        continue;
      }
      const modele = e.modeles.findIndex((m) => correspond(e.nom, m));
      if (modele >= 0) parNom.push({ e, modele });
      else if (correspond(e.nom, motsCles(e))) parFamille.push({ e });
    }
    const trouvailles = [...parNom, ...parFamille];
    return trouvailles.length ? [{ section, trouvailles }] : [];
  });
}

/** La famille d'un élément, lui compris : son groupe (une catégorie de meubles, sinon la section), du plus modeste au plus riche. */
export const familleDe = (c: Catalogue, e: EntreeCatalogue): EntreeCatalogue[] =>
  c.sections.flatMap((s) => s.groupes).find((g) => g.entrees.some((x) => x.cle === e.cle))?.entrees ?? [e];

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
