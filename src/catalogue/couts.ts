import { FINITIONS, type IdFinition } from '../donnees/finitions';
import { METIERS } from '../donnees/metiers';
import { MEUBLES } from '../donnees/meubles';
import { RECETTES_GARNITURES_ROYALES, RECETTES_MURS, RECETTES_OUVERTURES, RECETTES_PONTS, RECETTE_PASSAGE, RECETTES_SOLS, RECETTES_TOITS, type Recette, type RecetteGarniture } from '../donnees/recettes';
import { MURS, SOLS } from '../donnees/materiaux';
import { type Cout, PART_MURET, PART_POTEAUX, coutAmelioration, coutGarnitureRoyale, coutMeuble, coutPont, coutRecette, finitionNeuve, nombre, pieces, recetteEtape, recetteExterieur, recetteMeuble, recetteMur, recettePortail } from '../economie';
import { cloturePortail } from './chemins';
import { MURETS, POTEAUX } from './structures';
import { type Catalogue, type EntreeCatalogue, estDecor, familleDe, texteTaille } from './index';

/** Ce que coûte chaque fiche du catalogue, d'après `src/economie`. Aucun prix ici, aucun dessin. */

/** Une recette chiffrée, telle qu'un encadré la montre. */
export interface Addition {
  /** Quand une fiche a plusieurs prix : mur extérieur, cloison… */
  titre?: string;
  /** « par mètre », « par m² » ; absent : à l'unité. */
  par?: string;
  /** Une phrase pour comprendre le prix. */
  note?: string;
  recette: Recette;
  cout: Cout;
}

/** « 1 320 pièces », « 1,5 pièce » */
export const prixEnClair = (x: number): string => {
  const n = Number(x.toFixed(x < 10 ? 1 : 0));
  return `${pieces(x)}\u00a0${n >= 2 ? 'pièces' : 'pièce'}`;
};

/** « environ 22 jours de paysan » ; au-delà de deux mois, on aide à se représenter la durée. */
export function joursDePaysan(total: number): string {
  const jours = total / METIERS.paysan.salaire;
  if (jours < 0.95) return 'moins d’un jour de paysan';
  const n = Math.round(jours);
  const longue = jours < 60 ? '' : jours < 600 ? `, soit ${nombre(jours / 30, 0)} mois` : `, soit ${nombre(jours / 365, 1)} ${jours < 730 ? 'an' : 'ans'}`;
  return `environ ${nombre(n)} ${n >= 2 ? 'jours' : 'jour'} de paysan${longue}`;
}

export const chiffrer = (recette: Recette, reste: Omit<Addition, 'recette' | 'cout'> = {}): Addition => ({ ...reste, recette, cout: coutRecette(recette) });

/** Largeur (m) à laquelle on donne le prix d'un mètre de pont. */
export const LARGEUR_PONT = 2;
const fois = (r: Recette, n: number): Recette => ({ ...r, materiaux: Object.fromEntries(Object.entries(r.materiaux).map(([id, q]) => [id, q * n])), jours: r.jours * n });
const enFraction = (part: number): string => (Math.abs(part - 1 / 3) < 1e-9 ? 'Le tiers' : part === 0.25 ? 'Le quart' : `${nombre(part * 100)} %`);

/** Muret, poteaux, passage, pont et portails : une recette par matière montrée. */
function structure(e: EntreeCatalogue): Addition[] {
  if (e.id === 'muret' || e.id === 'poteaux') {
    const genre = e.id;
    return (genre === 'muret' ? MURETS : POTEAUX).map((id) => chiffrer(recetteMur(id, genre), { titre: MURS[id]!.nom.replace(/^Murs /, genre === 'muret' ? 'Muret ' : 'Poteaux '), par: 'par mètre', note: `${enFraction(genre === 'muret' ? PART_MURET : PART_POTEAUX)} du mur plein.` }));
  }
  if (e.id === 'passage') return [chiffrer(RECETTE_PASSAGE, { note: 'Le linteau et ses montants. Le mur se compte plein, comme derrière une porte.' })];
  if (e.id === 'pont') return (['bois', 'pierre'] as const).map((s) => chiffrer(fois(RECETTES_PONTS[s], LARGEUR_PONT), { titre: `Pont de ${s}`, par: `par mètre, sur ${LARGEUR_PONT} m de large`, note: s === 'bois' ? 'Pour la terre, le gravier et les planchers. Le sol s’ajoute.' : 'Pour les pavés, les dalles et les autres sols durs. Le sol s’ajoute.' }));
  const cloture = cloturePortail(e);
  if (!cloture) throw new Error(`${e.nom} : aucune recette`);
  return e.modeles.map((titre, i) => chiffrer(recettePortail(cloture, i), { titre, ...(i === 0 && { note: 'Prix fixe, quelle que soit la largeur, poteaux compris.' }) }));
}

/** Les mêmes prix dans les autres matières, en une ligne chacun. */
export interface Tarifs {
  titre: string;
  par: string;
  lignes: { ancre: string; nom: string; prix: number }[];
}
const parPrix = (a: { prix: number }, b: { prix: number }): number => a.prix - b.prix;
export function tarifsDe(e: EntreeCatalogue): Tarifs | undefined {
  if (e.source !== 'structure') return undefined;
  const ancre = (source: string, id: string): string => `${source}-${id}`.replace(/_/g, '-');
  if (e.id === 'muret' || e.id === 'poteaux') {
    const genre = e.id;
    const montres: readonly string[] = genre === 'muret' ? MURETS : POTEAUX;
    return { titre: 'Dans les autres matières', par: 'par mètre', lignes: Object.values(MURS).filter((m) => !montres.includes(m.id)).map((m) => ({ ancre: ancre('mur', m.id), nom: m.nom, prix: coutRecette(recetteMur(m.id, genre)).total })).sort(parPrix) };
  }
  if (e.id === 'pont') return { titre: 'Avec son sol', par: `par mètre, sur ${LARGEUR_PONT} m de large`, lignes: Object.values(SOLS).map((m) => ({ ancre: ancre('sol', m.id), nom: m.nom, prix: coutPont(m.id, 1, LARGEUR_PONT).total })).sort(parPrix) };
  return undefined;
}

function calculer(e: EntreeCatalogue): Addition[] {
  const lire = <T>(recettes: Readonly<Record<string, T>>): T => {
    if (!Object.hasOwn(recettes, e.id)) throw new Error(`${e.nom} : aucune recette`);
    return recettes[e.id]!;
  };
  switch (e.source) {
    case 'mur': {
      const r = lire(RECETTES_MURS);
      return [
        chiffrer(r.exterieur, { titre: 'Mur extérieur', par: 'par mètre', note: 'Compté plein, même derrière une porte ou une fenêtre.' }),
        chiffrer(r.cloison, { titre: 'Mur entre deux pièces', par: 'par mètre', note: 'Plus mince, et payé une seule fois pour les deux pièces.' }),
      ];
    }
    case 'sol': return [chiffrer(lire(RECETTES_SOLS), { par: 'par m²', note: 'Le même prix dans la maison et dehors.' })];
    case 'toit': return [chiffrer(lire(RECETTES_TOITS), { par: 'par m²', note: 'Par m² de maison couverte, charpente comprise.' })];
    case 'ouverture': return [chiffrer(lire(RECETTES_OUVERTURES), { note: 'Prix fixe, quelle que soit la largeur.' })];
    case 'meuble': {
      const r = recetteMeuble(e.id);
      if (r.par !== 'metre_carre') return [chiffrer(r)];
      return [chiffrer(r, { par: 'par m²', note: `En ${texteTaille(e.taille!)} : ${prixEnClair(coutMeuble(e.id).total)}.` })];
    }
    // La carte ne s'achète pas à la pièce.
    case 'nature':
    case 'terrain': return [];
    case 'structure': return structure(e);
    case 'exterieur':
    case 'mobilier': {
      const r = recetteExterieur(e.id);
      return [chiffrer(r, r.par === 'metre' ? { par: 'par mètre', note: 'Le prix suit la longueur tracée.' } : {})];
    }
  }
}

const connues = new Map<string, Addition[]>();
/** Le ou les prix d'une fiche, calculés à la première demande. */
export function coutsDe(e: EntreeCatalogue): Addition[] {
  const connu = connues.get(e.cle);
  if (connu) return connu;
  const res = calculer(e);
  connues.set(e.cle, res);
  return res;
}

/** Les deux façons de s'enrichir par un meuble. */
export interface Choix {
  /** Absent : le meuble ne s'améliore pas. `visible` : son dessin montre déjà les finitions. */
  ameliorer?: { finition: IdFinition; prix: number; visible: boolean; /** Les accessoires ajoutés, au lieu d'un bâti plus riche. */ garniture?: string };
  /** Absent pour un objet de décor : le suivant de la liste est autre chose, pas le même en mieux. */
  acheter?: { e: EntreeCatalogue; prix: number };
}

/** « Linge de bain et flacons » : ce qu'une garniture de ce niveau ajoute à un meuble de pierre ou de métal. */
export const nomGarniture = (idMeuble: string, vers: IdFinition): string => (recetteEtape(idMeuble, vers) as RecetteGarniture).nom;

/** Les embellissements d'un meuble royal, un cran après l'autre ; vide s'il n'en a pas. */
export const embellissementsDe = (e: EntreeCatalogue): { cran: number; nom: string; prix: number }[] =>
  (e.source === 'meuble' && Object.hasOwn(RECETTES_GARNITURES_ROYALES, e.id) ? RECETTES_GARNITURES_ROYALES[e.id]! : [])
    .map((r, i) => ({ cran: i + 1, nom: r.nom, prix: coutGarnitureRoyale(e.id, i + 1, i).total }));

/** Amener ce meuble à la finition du niveau suivant, ou acheter le premier meuble de sa famille à ce niveau. Rien si la famille s'arrête là. */
export function ameliorerOuAcheter(c: Catalogue, e: EntreeCatalogue): Choix | undefined {
  if (e.source !== 'meuble' || e.niveau === undefined) return undefined;
  if (estDecor(e)) {
    const { finition, finitionVisible } = MEUBLES[e.id]!;
    const vers = Object.values(FINITIONS).find((f) => f.niveau === e.niveau! + 1)?.id;
    if (!finition || finitionVisible === false || !vers || recetteMeuble(e.id).ouvrage === undefined) return undefined;
    return { ameliorer: { finition: vers, prix: coutAmelioration(e.id, finitionNeuve(e.id), vers).total, visible: true } };
  }
  const suivant = familleDe(c, e).find((x) => x.niveau! > e.niveau!);
  if (!suivant) return undefined;
  const acheter = { e: suivant, prix: coutMeuble(suivant.id).total };
  const vers = Object.values(FINITIONS).find((f) => f.niveau === suivant.niveau)?.id;
  // Certains meubles n'ont rien à embellir (pot caché, sacs, jarre) : on ne propose pas de les améliorer.
  if (recetteMeuble(e.id).ouvrage === undefined || !vers || MEUBLES[e.id]?.finitionVisible === false) return { acheter };
  return { acheter, ameliorer: { finition: vers, prix: coutAmelioration(e.id, finitionNeuve(e.id), vers).total, visible: !!MEUBLES[e.id]!.finition, garniture: MEUBLES[e.id]!.amelioration === 'garniture' ? nomGarniture(e.id, vers) : undefined } };
}
