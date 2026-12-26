import { type EntreeCatalogue } from '../../catalogue/index';
import { SOLS } from '../../donnees/materiaux';
import { PLANS, type PlanTout, typeDuStyle } from '../../modele';
import { type IdCulture, cultures, culturesActives, terrassementActif } from './lectures';
import { RUBRIQUES, RUBRIQUES_JARDIN, type Rubrique, type Sorte, sortesDe, versionsDe } from './meubler/rubriques';
import type { Travail } from './outils/pinceau';
import type { Session } from './session';
import { entrees } from './tiroirs/contenus';
import { utiliteDe, utiliteDehors } from './utilite';

/** Chercher dans tout ce que propose un mode de Construire, par le nom ou par l'utilité. Sans DOM. */

export type Trouvaille =
  | { quoi: 'entree'; e: EntreeCatalogue }
  | { quoi: 'sorte'; sorte: Sorte }
  | { quoi: 'culture'; id: IdCulture }
  | { quoi: 'plan'; plan: PlanTout }
  | { quoi: 'travail'; travail: Travail };
export interface Trouvable {
  cle: string;
  nom: string;
  /** Où cela se range d'habitude, écrit en petit sur la carte. */
  rubrique: string;
  /** « À quoi ça sert ». */
  utilite: string;
  niveau: number;
  quoi: Trouvaille;
}

/** Sans accents, sans majuscules : « Épouvantail » se trouve avec « epou ». */
export const aplatir = (t: string): string => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae').replace(/[’'-]/g, ' ').replace(/\s+/g, ' ').trim();
/** Deux lettres au milieu d'un mot ne disent rien : il en faut trois. */
const AU_MILIEU = 3;
const RIEN = Infinity;
/** 0 : le nom commence ainsi ; puis un de ses mots, le milieu du nom, la rubrique, et enfin l'utilité. */
function rang(x: { nom: string; rubrique: string; utilite: string }, mot: string): number {
  const debut = (t: string): boolean => t.startsWith(mot) || t.includes(` ${mot}`);
  const long = mot.length >= AU_MILIEU;
  return x.nom.startsWith(mot) ? 0 : debut(x.nom) ? 1 : long && x.nom.includes(mot) ? 2 : debut(x.rubrique) ? 3 : debut(x.utilite) ? 4 : long && x.utilite.includes(mot) ? 5 : RIEN;
}
/** Les plus proches d'abord, puis les plus simples ; chaque mot écrit doit se retrouver. */
export function chercher(liste: readonly Trouvable[], texte: string): Trouvable[] {
  const cherche = aplatir(texte);
  if (!cherche) return [];
  const mots = cherche.split(' ');
  return liste.map((x) => {
    const plat = { nom: aplatir(x.nom), rubrique: aplatir(x.rubrique), utilite: aplatir(x.utilite) };
    const entier = rang(plat, cherche);
    // « lit bois » : le pire des mots décide, mais la phrase entière dans le nom passe devant.
    return { x, r: entier <= 2 ? entier : Math.max(...mots.map((m) => rang(plat, m))) + (mots.length > 1 ? 0.5 : 0) };
  }).filter((y) => y.r < RIEN).sort((a, b) => a.r - b.r || a.x.niveau - b.x.niveau || a.x.nom.localeCompare(b.x.nom, 'fr')).map((y) => y.x);
}

const deEntree = (e: EntreeCatalogue, rubrique: string, utilite: string): Trouvable => ({ cle: `${e.source}/${e.id}`, nom: e.nom, rubrique, utilite, niveau: e.niveau ?? 0, quoi: { quoi: 'entree', e } });
/** La sorte ouvre ses versions, comme sa carte ; une version cherchée par son nom se prend tout de suite. */
const parSortes = (rubriques: readonly Rubrique[], utilite: (id: string) => string): Trouvable[] => rubriques.flatMap((r) => sortesDe(r).flatMap((x): Trouvable[] => {
  const versions = versionsDe(x);
  return [
    ...(versions.length === 1 ? [] : [{ cle: `sorte/${x.id}`, nom: x.nom, rubrique: r.nom, utilite: versions[0] ? utilite(versions[0].id) : '', niveau: -1, quoi: { quoi: 'sorte' as const, sorte: x } }]),
    ...versions.map((e) => deEntree(e, r.nom, utilite(e.id))),
  ];
}));
const TRAVAUX: readonly [Travail, string, string][] = [
  ['agrandir', 'Agrandir', 'Acheter de la terre à côté de la tienne.'], ['rendre', 'Rendre de la terre', 'Enlever des cases de ton terrain.'], ['debroussailler', 'Défricher', 'Couper les buissons de toute une zone.'],
  ['creuser', 'Creuser', 'Faire un canal, un fossé, une douve, un étang.'], ['remblayer', 'Combler', 'Remettre de la terre dans un canal, un fossé ou au bord de l’eau.'],
  ['galerie', 'Mine', 'Creuser une galerie dans la montagne, pour le fer, le charbon et la pierre.'], ['carriere', 'Carrière', 'Tailler la montagne à ciel ouvert, pour la pierre.'], ['salle', 'Demeure', 'Creuser une maison dans la roche.'],
];
/**
 * Tout ce que ce mode propose aujourd'hui. Cela passe par les mêmes listes que les tiroirs (`entrees`, `sortesDe`, `versionsDe`) : ce qu'ils
 * cachent ne se trouve pas non plus.
 */
export function aChercher(s: Session): Trouvable[] {
  const { etat } = s.partie;
  switch (s.outil) {
    case 'meubler': return parSortes(RUBRIQUES, utiliteDe);
    case 'jardin': return [
      ...parSortes(RUBRIQUES_JARDIN, utiliteDehors),
      ...(s.vit && culturesActives(etat) ? cultures(etat).filter((c) => !c.refus).map((c): Trouvable => ({ cle: `culture/${c.id}`, nom: c.nom, rubrique: 'Champs', utilite: `Champ à semer. ${c.phrase}`, niveau: c.plusTard ? 2 : 1, quoi: { quoi: 'culture', id: c.id } })) : []),
    ];
    case 'batir': return [
      ...entrees.flatMap((e): Trouvable[] => {
        switch (e.source) {
          case 'mur': return [deEntree(e, 'Murs', 'Mur, muret ou cloison à tracer.')];
          case 'sol': return [deEntree(e, 'Sols', SOLS[e.id]?.dehors ? 'Sol, chemin, route ou cour à peindre dehors.' : 'Sol de la maison.')];
          case 'toit': return [deEntree(e, 'Toits', 'Couvre la maison.')];
          case 'ouverture': return typeDuStyle(e.id) === 'fenetre' ? [deEntree(e, 'Fenêtres', 'Fait entrer la lumière.')] : [deEntree(e, 'Portes', 'Pour entrer et sortir.')];
          default: return [];
        }
      }),
      ...[...s.partie.plans.map((p) => [p, 'Mes plans'] as const), ...PLANS.map((p) => [p, 'Plans tout faits'] as const)].map(([plan, rubrique]): Trouvable => ({ cle: `plan/${plan.id}`, nom: plan.nom, rubrique, utilite: 'Maison toute faite, à poser d’un coup.', niveau: 9, quoi: { quoi: 'plan', plan } })),
    ];
    case 'terrain': return TRAVAUX.filter(([t]) => (t === 'creuser' || t === 'remblayer' ? terrassementActif(etat) : t === 'galerie' || t === 'carriere' || t === 'salle' ? !!etat.simulation?.montagne : true))
      .map(([travail, nom, utilite], i): Trouvable => ({ cle: `travail/${travail}`, nom, rubrique: 'Terrain', utilite, niveau: i, quoi: { quoi: 'travail', travail } }));
    default: return [];
  }
}
