import { ficheExterieur } from '../donnees/exterieur';
import { MEUBLES } from '../donnees/meubles';
import { recetteExterieur, recetteMeuble } from '../economie';
import type { EtatJeu } from '../jeu/contrat';
import { estHalle } from '../modele';
import { parIdentifiant } from '../modele/index-spatial';
import type { Chantier, GenreTravail } from './contrat';
import { NOMS_ETAPES } from './donnees/chantiers';
import { TRAVAUX } from './donnees/travaux';
import type { Monde } from './monde';
import { nomOuvrage } from './ouvrages';

/** Comment se nomme le travail d'un chantier : on plante un bouleau, on creuse un puits, on bâtit une maison. Des mots seulement, aucune règle. */

export type ActionOuvrage = 'batir' | 'planter' | 'creuser' | 'poser' | 'ameliorer' | 'accueillir';
const VERBES: Readonly<Record<ActionOuvrage, readonly [ordre: string, fait: string, etape: string]>> = {
  batir: ['Bâtir', 'bâtit', NOMS_ETAPES.ouvrage], planter: ['Planter', 'plante', 'Plantation'], creuser: ['Creuser', 'creuse', 'Creusement'],
  poser: ['Poser', 'pose', 'Mise en place'], ameliorer: ['Améliorer', 'améliore', 'Amélioration'], accueillir: ['Accueillir', 'accueille', 'Arrivée'],
};
type Ouvrage = Pick<Chantier, 'genre' | 'id' | 'type'>;

/** Le métier de la recette suffit : ce que fait le jardinier se plante. */
export function actionDe({ genre, type = '' }: Pick<Chantier, 'genre' | 'type'>): ActionOuvrage {
  if (genre === 'roche') return 'creuser';
  if (genre === 'amelioration') return 'ameliorer';
  if (genre === 'sol') return 'poser';
  // Un tracé au mètre s'écrit « trace/haie/… ».
  const id = genre === 'trace' && type.includes('/') ? type.split('/')[1]! : type;
  if (genre === 'exterieur' && /^(puits|fosse)/.test(id)) return 'creuser';
  if (genre !== 'meuble' && genre !== 'exterieur' && genre !== 'trace') return 'batir';
  let metier: string | undefined;
  try {
    metier = (genre === 'meuble' ? recetteMeuble(id) : recetteExterieur(id)).metier;
  } catch {
    // Les abris et les objets de la ferme ont leur recette à part : tous se bâtissent.
  }
  if (metier === 'eleveur') return 'accueillir';
  if (metier === 'jardinier') return genre === 'meuble' ? 'poser' : 'planter';
  return metier === 'carrier' && genre === 'exterieur' ? 'poser' : 'batir';
}

/** Noms féminins, par leur premier mot. Un essai vérifie que chaque chose du jeu a le sien, ici ou parmi les masculins de l'essai. */
const FEMININS: ReadonlySet<string> = new Set(('aiguière ardoise armoire armure baignoire banderole bassine bordure bougie bourse bûche cage caisse carrière cassette cave chaise charrette cheminée clôture commode ' +
  'coutellerie cruche cuisine cuisinière cuve enclume enseigne étagère fontaine fougère galerie grande grille guirlande haie halle harpe horloge huche hutte jarre lampe lanterne maie maison mangeoire meule montagne nef palissade ' +
  'paillasse pancarte peau petite pierre plante plaque route ruche salle souche statue table tablette torche torchère écritoire').split(' '));
const PLURIELS: ReadonlySet<string> = new Set('coquelicots crochets fanions herbes marguerites pichets poteaux roseaux roses sacs tonneaux tournesols tulipes'.split(' '));
const petit = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1);
/** « un bouleau », « une haie », « des roses », « de la lavande ». */
export function avecUn(nom: string): string {
  const n = petit(nom);
  const tete = n.split(/[ -]/)[0]!;
  return tete === 'lavande' ? `de la ${n}` : `${PLURIELS.has(tete) ? 'des' : FEMININS.has(tete) ? 'une' : 'un'} ${n}`;
}

/** Le nom de la chose, sans article ; `Ouvrage` si elle n'est plus là. */
export function nomDuChantier(etat: EtatJeu, c: Ouvrage): string {
  switch (c.genre) {
    case 'maison': {
      const h = parIdentifiant(etat.maisons).get(c.id);
      return h?.pieces.length && h.pieces.every((p) => estHalle(h, p.id)) ? 'Halle' : 'Maison';
    }
    case 'meuble': case 'amelioration': return MEUBLES[parIdentifiant(etat.meubles).get(c.id)?.type ?? c.type ?? '']?.nom ?? 'Ouvrage';
    case 'exterieur': return ficheExterieur(parIdentifiant(etat.exterieurs).get(c.id)?.type ?? c.type ?? '')?.nom ?? 'Ouvrage';
    default: return c.type?.includes('/') || c.genre !== 'trace' ? nomOuvrage(c) : ficheExterieur(c.type ?? '')?.nom ?? 'Clôture';
  }
}
/** Dans une liste : « Planter : bouleau », « Creuser : puits », « Bâtir : maison ». */
export const direOuvrage = (etat: EtatJeu, c: Ouvrage): string => `${VERBES[actionDe(c)][0]} : ${petit(nomDuChantier(etat, c))}`;
/** Pour un bouton : « Planter ». */
export const verbeOuvrage = (c: Pick<Chantier, 'genre' | 'type'>): string => VERBES[actionDe(c)][0];
/** « il plante ». */
export const faitOuvrage = (c: Pick<Chantier, 'genre' | 'type'>): string => VERBES[actionDe(c)][1];
/** Le nom de l'étape, au tableau des chantiers : « Plantation », et non « Fabrication », pour un arbre. */
export const nomEtape = (c: Pick<Chantier, 'genre' | 'type' | 'etape'>): string => (c.etape === 'ouvrage' && (c.genre === 'exterieur' || c.genre === 'meuble' || c.genre === 'trace') ? VERBES[actionDe(c)][2] : NOMS_ETAPES[c.etape]);

/** Ce que fait quelqu'un sur ce chantier : « plante un bouleau », « porte de quoi bâtir une maison », « met en place un lit ». */
export function phraseOuvrage(etat: EtatJeu, c: Ouvrage, travail: 'batir' | 'apporter_materiaux' | 'poser'): string {
  // « Mur : bois », « Sol : gravier » : la matière est de trop dans une phrase.
  const quoi = avecUn(nomDuChantier(etat, c).split(' : ')[0]!);
  const [ordre, fait] = VERBES[actionDe(c)];
  return travail === 'poser' ? `met en place ${quoi}` : travail === 'batir' ? `${fait} ${quoi}` : `porte de quoi ${petit(ordre)} ${quoi}`;
}
/** Ce que l'on fait à ce travail, l'ouvrage nommé quand il y en a un. */
export function faitDuTravail(m: Pick<Monde, 'etat' | 'sim'>, t: { cle: string; genre: GenreTravail }): string {
  const c = (t.genre === 'batir' || t.genre === 'apporter_materiaux' || t.genre === 'poser') && /^[ac]:/.test(t.cle) ? m.sim.chantiers.find((x) => x.id === t.cle.slice(2)) : undefined;
  return c ? phraseOuvrage(m.etat, c, t.genre as 'batir') : TRAVAUX[t.genre].fait;
}
