import { ficheExterieur } from '../donnees/exterieur';
import { MEUBLES } from '../donnees/meubles';
import { recetteExterieur, recetteMeuble } from '../economie';
import type { EtatJeu } from '../jeu/contrat';
import { estHalle } from '../modele';
import { parIdentifiant } from '../modele/index-spatial';
import { arroseDesArbres, jeunesNommes } from './arbres-eau';
import type { Chantier, GenreTravail } from './contrat';
import { NOMS_ETAPES } from './donnees/chantiers';
import { TRAVAUX } from './donnees/travaux';
import type { Monde } from './monde';
import { nomOuvrage } from './ouvrages';
import { lireSciage } from './travaux';

/** Comment se nomme le travail d'un chantier : on plante un bouleau, on creuse un puits, on bâtit une maison. Des mots seulement, aucune règle. */

export type ActionOuvrage = 'batir' | 'fabriquer' | 'tailler' | 'peindre' | 'monter' | 'amenager' | 'planter' | 'creuser' | 'poser' | 'ameliorer' | 'accueillir';
const VERBES: Readonly<Record<ActionOuvrage, readonly [ordre: string, fait: string, etape: string]>> = {
  batir: ['Bâtir', 'bâtit', NOMS_ETAPES.ouvrage], fabriquer: ['Fabriquer', 'fabrique', NOMS_ETAPES.ouvrage], tailler: ['Tailler', 'taille', 'Taille'],
  peindre: ['Peindre', 'peint', 'Peinture'], monter: ['Monter', 'monte', 'Montage'], amenager: ['Aménager', 'aménage', 'Aménagement'], planter: ['Planter', 'plante', 'Plantation'], creuser: ['Creuser', 'creuse', 'Creusement'],
  poser: ['Poser', 'pose', 'Mise en place'], ameliorer: ['Améliorer', 'améliore', 'Amélioration'], accueillir: ['Accueillir', 'accueille', 'Arrivée'],
};
type Ouvrage = Pick<Chantier, 'genre' | 'id' | 'type'>;

const liste = (ids: string): readonly string[] => ids.split(' ');
/**
 * Ce qui ne suit pas la règle du genre : un meuble se fabrique, le reste du dehors se bâtit. Un essai parcourt tous les ouvrages : un
 * nouveau venu s'y range.
 */
const PARTICULIERS: ReadonlyMap<string, ActionOuvrage> = new Map(([
  // La maçonnerie monte à sa place.
  ['batir', liste('foyer atre_pierre four_pain four_double fourneau_brique cuisiniere_pierre cheminee_tournebroche grande_cheminee cheminee_calcaire cuisine_marbre cave_voutee')],
  ['fabriquer', liste('banc_jardin abreuvoir tonneaux_caisses charrette panneau pancarte_piquet pancarte_poteaux ecriteau_suspendu ardoise_chevalet plaque_bronze banderole enseigne torche_jardin brasero lanterne_jardin lanterne_murale fanions guirlande_lanternes ruche_paille ruche_tronc epouvantail meule_affuter babillard mangeoire cuve_tanneur chevalet_sciage banc_polisseur')],
  ['tailler', liste('souche buche billot buste pierre_gravee pierre_souvenir')],
  ['peindre', liste('portrait')],
  ['monter', liste('etal meule_foin meule_charbon meule_briques')],
  ['amenager', liste('route_terre route_gravier route_pavee tas_pierres tas_sable parc_minerai aire_depot')],
  ['poser', liste('statue lampadaire rocher')],
] as const).flatMap(([action, ids]) => ids.map((id) => [id, action] as const)));

/** Ce que fait le jardinier se plante, ce que garde l'éleveur s'accueille ; le reste se lit ci-dessus. */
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
    // Les abris et les objets de la ferme ont leur recette à part.
  }
  if (metier === 'eleveur') return 'accueillir';
  if (metier === 'jardinier') return genre === 'meuble' ? 'poser' : 'planter';
  return PARTICULIERS.get(id) ?? (genre === 'meuble' ? 'fabriquer' : 'batir');
}

/** Noms féminins, par leur premier mot. Un essai vérifie que chaque chose du jeu a le sien, ici ou parmi les masculins de l'essai. */
const FEMININS: ReadonlySet<string> = new Set(('tapisserie perche aiguière aire ardoise armoire armure baignoire banderole bassine bibliothèque bordure bougie bourse bûche cage caisse carrière cassette cave chaise charrette cheminée clôture commode couronne ' +
  'coutellerie cruche cuisine cuisinière cuve enclume enseigne étagère fontaine fougère galerie grande grille guirlande haie halle harpe horloge huche hure hutte jarre lampe lanterne maie maison mangeoire meule montagne nef palissade ' +
  'paillasse pancarte peau petite pierre plante plaque ramure rangée route ruche salle souche statue table tablette torche torchère écritoire').split(' '));
const PLURIELS: ReadonlySet<string> = new Set('coquelicots crochets fanions herbes marguerites pichets poteaux roseaux roses sacs tonneaux tournesols tulipes'.split(' '));
/** Le chantier d'un sous-sol (« maison-1^-1 », `etages-maisons.ts`), et le moment où l'on creuse. */
export const estSousSol = (id: string): boolean => /\^-[12]$/.test(id);
export const estFouille = (c: Pick<Chantier, 'id' | 'etape'>): boolean => c.etape === 'fondations' && estSousSol(c.id);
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
      if (estSousSol(c.id)) return 'Sous-sol';
      return h?.pieces.length && h.pieces.every((p) => estHalle(h, p.id)) ? 'Halle' : 'Maison';
    }
    // Une amélioration porte le nom de ce que l'objet va devenir.
    case 'amelioration': return MEUBLES[c.type ?? '']?.nom ?? ficheExterieur(c.type ?? '')?.nom ?? 'Ouvrage';
    case 'meuble': return MEUBLES[parIdentifiant(etat.meubles).get(c.id)?.type ?? c.type ?? '']?.nom ?? 'Ouvrage';
    case 'exterieur': return ficheExterieur(parIdentifiant(etat.exterieurs).get(c.id)?.type ?? c.type ?? '')?.nom ?? 'Ouvrage';
    default: return c.type?.includes('/') || c.genre !== 'trace' ? nomOuvrage(c) : ficheExterieur(c.type ?? '')?.nom ?? 'Clôture';
  }
}
/** Dans une liste : « Planter : bouleau », « Creuser : puits », « Fabriquer : bougie », « Bâtir : maison ». */
export const direOuvrage = (etat: EtatJeu, c: Ouvrage): string => `${VERBES[actionDe(c)][0]} : ${petit(nomDuChantier(etat, c))}`;
/** Pour un bouton : « Planter ». */
export const verbeOuvrage = (c: Pick<Chantier, 'genre' | 'type'>): string => VERBES[actionDe(c)][0];
/** « il plante ». */
export const faitOuvrage = (c: Pick<Chantier, 'genre' | 'type'>): string => VERBES[actionDe(c)][1];
/** Le nom de l'étape, au tableau des chantiers : « Plantation », et non « Fabrication », pour un arbre. */
export const nomEtape = (c: Pick<Chantier, 'genre' | 'type' | 'etape'> & { id?: string }): string => (c.id !== undefined && estFouille({ id: c.id, etape: c.etape }) ? 'Creuser la terre' : c.etape === 'ouvrage' && (c.genre === 'exterieur' || c.genre === 'meuble' || c.genre === 'trace') ? VERBES[actionDe(c)][2] : NOMS_ETAPES[c.etape]);

/** Ce que fait quelqu'un sur ce chantier : « plante un bouleau », « porte de quoi bâtir une maison », « met en place un lit ». */
export function phraseOuvrage(etat: EtatJeu, c: Ouvrage, travail: 'batir' | 'apporter_materiaux' | 'poser'): string {
  // « Mur : bois », « Sol : gravier » : la matière est de trop dans une phrase.
  const quoi = avecUn(nomDuChantier(etat, c).split(' : ')[0]!);
  const [ordre, fait] = VERBES[travail === 'batir' && 'etape' in c && estFouille(c as Chantier) ? 'creuser' : actionDe(c)];
  return travail === 'poser' ? `met en place ${quoi}` : travail === 'batir' ? `${fait} ${quoi}` : `porte de quoi ${petit(ordre)} ${quoi}`;
}
/** Ce que l'on fait à ce travail, l'ouvrage nommé quand il y en a un. */
export function faitDuTravail(m: Pick<Monde, 'etat' | 'sim'>, t: { cle: string; genre: GenreTravail }): string {
  const planches = t.genre === 'scier' ? lireSciage(t.cle) : null;
  if (planches) return `scie des planches${planches.voulues !== null ? ` (${Math.min(planches.faites, planches.voulues)} sur ${planches.voulues})` : planches.faites ? ` (${planches.faites} faites)` : ''}`;
  if (arroseDesArbres(t.cle)) return `arrose ${jeunesNommes(m, t.cle)}`;
  const c = (t.genre === 'batir' || t.genre === 'apporter_materiaux' || t.genre === 'poser') && /^[ac]:/.test(t.cle) ? m.sim.chantiers.find((x) => x.id === t.cle.slice(2)) : undefined;
  return c ? phraseOuvrage(m.etat, c, t.genre as 'batir') : TRAVAUX[t.genre].fait;
}
