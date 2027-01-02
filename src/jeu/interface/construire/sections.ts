import type { EntreeCatalogue } from '../../../catalogue/index';
import type { EtatJeu } from '../../contrat';
import { culturesActives, recolteActive, terrassementActif } from '../lectures';
import { sortesOffertes, versionsOffertes } from '../meubler/donnees';
import { type IdRubrique, PORTILLON, RUBRIQUES, RUBRIQUES_BATIR, RUBRIQUES_JARDIN, type Rubrique, type Sorte, type SourceBatir, sortesDe } from '../meubler/rubriques';
import type { Main, NomOutil } from '../outils/types';
import type { Travail } from '../outils/pinceau';
import { type QuoiHaut, caseDuHaut, casesHautes } from './hauts';

/** Le tiroir de Construire : dix-sept sections, et dans chacune une case par sorte de chose. Sans DOM. */

export type IdSection = 'recents' | 'maison' | 'zones' | 'terrain' | Extract<IdRubrique, 'dormir' | 'manger' | 'ranger' | 'cuisiner' | 'etablis' | 'betes' | 'decorer' | 'ateliers' | 'champs' | 'arbres' | 'vegetation' | 'clotures' | 'village'>;

/** Ce qu'ouvre une case. */
export type Quoi =
  /** Un meuble ou un objet du dehors ; un tracé (clôture, haie) se prend pareil. */
  | { genre: 'sorte'; sorte: Sorte }
  /** Une matière ou un modèle de la maison. */
  | { genre: SourceBatir; sorte: Sorte }
  | { genre: 'maison' }
  | { genre: 'champ' }
  | { genre: 'mon-terrain' }
  | { genre: 'commun' }
  | { genre: 'perso' }
  /** Une zone à louer ou à vendre : une famille la prendra. */
  | { genre: 'a-prendre'; zone: 'louer' | 'vendre' }
  | { genre: 'pont' }
  /** Bâtir en hauteur (`hauts.ts`). */
  | { genre: 'haut'; quoi: QuoiHaut }
  | { genre: 'travail'; travail: Travail };
export interface Case {
  /** Stable : c'est elle que retient « Récents ». */
  id: string;
  nom: string;
  section: IdSection;
  quoi: Quoi;
}
export interface Section {
  id: IdSection;
  nom: string;
  cases: readonly Case[];
}

const NOMS: readonly (readonly [IdSection, string])[] = [
  ['recents', 'Récents'], ['maison', 'Maison'], ['zones', 'Zones'], ['dormir', 'Dormir'], ['manger', 'Manger'], ['ranger', 'Ranger'], ['cuisiner', 'Cuisiner'], ['decorer', 'Décorer'],
  // Dedans puis dehors, côte à côte : où l'on transforme.
  ['etablis', 'Établis'], ['ateliers', 'Ateliers'], ['champs', 'Champs'], ['betes', 'Animaux'], ['arbres', 'Arbres'], ['vegetation', 'Fleurs'], ['clotures', 'Clôtures'], ['village', 'Village'], ['terrain', 'Terrain'],
];
export const SECTIONS: readonly IdSection[] = NOMS.map(([id]) => id);
export const nomSection = (id: IdSection): string => NOMS.find(([x]) => x === id)![1];
/** L'outil du jeu derrière chaque section : le temps s'arrête dans « Maison », et les toits s'ouvrent pour la maison et les meubles. */
const DEDANS: ReadonlySet<IdSection> = new Set(['dormir', 'manger', 'ranger', 'cuisiner', 'etablis', 'decorer']);
export const outilDe = (id: IdSection): Extract<NomOutil, 'batir' | 'meubler' | 'jardin'> => (id === 'maison' ? 'batir' : DEDANS.has(id) ? 'meubler' : 'jardin');

const deBatir = (id: string, nom: string, batir: SourceBatir, sortes: readonly Sorte[]): Sorte => ({ id: `k-${id}`, nom, batir, types: sortes.flatMap((s) => s.types) });
const toutes = (r: Rubrique): readonly Sorte[] => sortesDe(r);
const sansPortillon = (l: readonly Sorte[]): Sorte[] => l.filter((s) => s.id !== PORTILLON);
/** Mur, Sol, Toit, Porte, Fenêtre, Portillon : tous les modèles dans une seule case. */
export const MATIERES: Readonly<Record<'mur' | 'sol' | 'toit' | 'porte' | 'fenetre' | 'portillon', Sorte>> = {
  mur: deBatir('mur', 'Mur', 'mur', toutes(RUBRIQUES_BATIR.murs)), sol: deBatir('sol', 'Sol', 'sol', toutes(RUBRIQUES_BATIR.sols)), toit: deBatir('toit', 'Toit', 'toit', toutes(RUBRIQUES_BATIR.toits)),
  porte: deBatir('porte', 'Porte', 'ouverture', sansPortillon(toutes(RUBRIQUES_BATIR.portes))), fenetre: deBatir('fenetre', 'Fenêtre', 'ouverture', toutes(RUBRIQUES_BATIR.fenetres)),
  portillon: deBatir('portillon', 'Portillon', 'ouverture', toutes(RUBRIQUES_BATIR.portes).filter((s) => s.id === PORTILLON)),
};
const matiere = (id: keyof typeof MATIERES): Case => { const s = MATIERES[id]; return { id: s.id, nom: s.nom, section: 'maison', quoi: { genre: s.batir!, sorte: s } }; };
const travail = (t: Travail, nom: string): Case => ({ id: `t-${t}`, nom, section: 'terrain', quoi: { genre: 'travail', travail: t } });

export const CHAMP: Case = { id: 'champ', nom: 'Champ', section: 'champs', quoi: { genre: 'champ' } };
export const MAISON: Case = { id: 'maison', nom: 'Maison', section: 'maison', quoi: { genre: 'maison' } };
export const MON_TERRAIN: Case = { id: 'mon-terrain', nom: 'Mon terrain', section: 'zones', quoi: { genre: 'mon-terrain' } };
export const COMMUN: Case = { id: 'commun', nom: 'Zone commune', section: 'zones', quoi: { genre: 'commun' } };
export const PERSO: Case = { id: 'perso', nom: 'Zone personnelle', section: 'zones', quoi: { genre: 'perso' } };
export const LOUER: Case = { id: 'louer', nom: 'Zone à louer', section: 'zones', quoi: { genre: 'a-prendre', zone: 'louer' } };
export const VENDRE: Case = { id: 'vendre', nom: 'Zone à vendre', section: 'zones', quoi: { genre: 'a-prendre', zone: 'vendre' } };
export const PONT: Case = { id: 'pont', nom: 'Pont', section: 'terrain', quoi: { genre: 'pont' } };
export const deSorte = (section: IdSection, s: Sorte): Case => ({ id: s.id, nom: s.nom, section, quoi: { genre: 'sorte', sorte: s } });

const vit = (etat: EtatJeu): boolean => !!etat.simulation && !etat.simulation.seulement;
/** Des objets du dehors rangés là où on les cherche : la hutte avec la maison, les dépôts et les réserves à la suite des meubles, la basse-cour devant l'étable. L'outil suit l'objet que l'on prend, pas la section. */
const dehorsDans = (etat: EtatJeu, section: IdSection, ...ids: string[]): Case[] => sortesOffertes(etat, RUBRIQUES_JARDIN.find((r) => r.id === 'abris')!).filter((s) => ids.includes(s.id)).sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)).map((s) => deSorte(section, s));
function casesDe(etat: EtatJeu, id: IdSection): Case[] {
  if (id === 'recents') return [];
  if (id === 'maison') return [MAISON, ...dehorsDans(etat, 'maison', 'd-hutte_branches'), ...(['mur', 'sol', 'toit', 'porte', 'fenetre', 'portillon'] as const).map(matiere).filter((c) => 'sorte' in c.quoi && versionsOffertes(etat, c.quoi.sorte).length > 0), ...casesHautes(etat)];
  if (id === 'zones') return etat.carte ? [MON_TERRAIN, ...(etat.simulation?.familles || etat.simulation?.terres ? [COMMUN] : []), ...(etat.simulation?.terres ? [PERSO, ...(etat.simulation.familles ? [LOUER, VENDRE] : [])] : [])] : [];
  if (id === 'terrain') return !etat.carte ? [] : [
    travail('debroussailler', 'Défricher'), ...(terrassementActif(etat) ? [travail('creuser', 'Creuser'), travail('remblayer', 'Combler')] : []), PONT,
    ...(etat.simulation?.montagne ? [travail('galerie', 'Mine'), travail('carriere', 'Carrière'), travail('salle', 'Demeure creusée')] : []),
  ];
  const r = [...RUBRIQUES, ...RUBRIQUES_JARDIN].find((x) => x.id === id)!;
  const l = sortesOffertes(etat, r).map((s) => deSorte(id, s));
  if (id === 'ranger') l.push(...dehorsDans(etat, 'ranger', 'd-depots', 'd-reserves'));
  if (id === 'betes') l.unshift(...dehorsDans(etat, 'betes', 'd-basse-cour', 'd-abreuvoir', 'd-ruche'));
  return id === 'champs' && etat.carte && (recolteActive(etat) || culturesActives(etat)) && vit(etat) ? [CHAMP, ...l] : l;
}
/** Toutes les sections de cette partie ; « Récents » reçoit ses cases à part. Une section vide ne se montre pas. */
export function sectionsDe(etat: EtatJeu, recents: readonly string[] = []): Section[] {
  const l = NOMS.map(([id, nom]): Section => ({ id, nom, cases: casesDe(etat, id) }));
  const partout = l.flatMap((s) => s.cases);
  l[0] = { ...l[0]!, cases: recents.flatMap((id) => partout.find((c) => c.id === id) ?? []) };
  return l.filter((s) => s.id === 'recents' || s.cases.length > 0);
}
export const caseDe = (etat: EtatJeu, id: string): Case | undefined => sectionsDe(etat).flatMap((s) => s.cases).find((c) => c.id === id);
/** La case où est rangée cette fiche, pour « Récents » et pour ouvrir une liste au bon endroit. */
export function caseDuModele(etat: EtatJeu, e: Pick<EntreeCatalogue, 'source' | 'id'>): Case | undefined {
  const dehors = e.source === 'exterieur' || e.source === 'mobilier';
  return sectionsDe(etat).flatMap((s) => s.cases).find((c) => 'sorte' in c.quoi && c.quoi.sorte.types.includes(e.id) && (e.source === 'meuble' ? !c.quoi.sorte.dehors && !c.quoi.sorte.batir : dehors ? !!c.quoi.sorte.dehors : c.quoi.sorte.batir === e.source));
}

/** La case d'où vient ce que l'on a en main. */
export function caseDeMain(etat: EtatJeu, m: Main, mur: string, sol: string): Case | null {
  switch (m.genre) {
    case 'meuble': return caseDuModele(etat, { source: 'meuble', id: m.type }) ?? null;
    case 'exterieur': case 'trace': return caseDuModele(etat, { source: 'exterieur', id: m.type }) ?? null;
    case 'mur': return caseDuModele(etat, { source: 'mur', id: mur }) ?? matiere('mur');
    case 'sol': return caseDuModele(etat, { source: 'sol', id: sol }) ?? matiere('sol');
    case 'materiau': return matiere(m.source);
    case 'ouverture': return matiere(m.style && MATIERES.portillon.types.includes(m.style) ? 'portillon' : m.type);
    case 'copie': return null;
    case 'plan': return MAISON;
    case 'pont': return PONT;
    case 'haut': return caseDuHaut(m);
  }
}
export const caseDuTravail = (t: Travail): Case => (t === 'agrandir' || t === 'rendre' ? MON_TERRAIN : t === 'champ' || t === 'pre' ? CHAMP : travail(t, t));

// ───────────── Les huit dernières choses bâties ─────────────

export const RECENTS_MAX = 8;
/** La plus récente d'abord, une seule fois chacune. */
export const ajouterRecent = (l: readonly string[], id: string): string[] => [id, ...l.filter((x) => x !== id)].slice(0, RECENTS_MAX);
