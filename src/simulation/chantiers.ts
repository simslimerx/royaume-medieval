import { brancherAcheve } from './etages-acheve';
import { RANG, arracherLesRangs, cepsEnTrop, plantation, planterLeRang, rangsTousFaits, recenserLesRangs, reprendreDesRangs } from './treilles';
import { PASSAGE, finitionNeuve, quantiteEnClair, coutAmelioration, coutExterieur, coutMeuble, devisMaison, recettePoste, recetteExterieur, recetteMeuble } from '../economie';
import { ficheExterieur } from '../donnees/exterieur';
import { FINITIONS, type IdFinition } from '../donnees/finitions';
import { MURS, SOLS, TOITS } from '../donnees/materiaux';
import { METIERS, type IdMetier } from '../donnees/metiers';
import { MEUBLES } from '../donnees/meubles';
import { OUVERTURES } from '../donnees/ouvertures';
import { TAUX_DEMOLITION } from '../donnees/recettes';
import type { IdRessource } from '../donnees/ressources';
import type { EtatJeu, ExterieurPose, MeublePose, TracePose } from '../jeu/contrat';
import { type PlanMaison, contoursMonde, pieceSous, poseMonde, tailleMeuble } from '../modele';
import { instantDe } from '../modele/croissance';
import { estHalle } from '../modele/halles';
import { placerOuvertures, segmentsMur } from '../modele/plan';
import { centreDeGravite, versMonde } from '../modele/geometrie';
import { rayonGenant, segmentsTrace } from '../modele/regles';
import type { Vec } from '../rendu/contrat';
import { deboutEnsemble, etatDebout, maisonDebout } from './agrandir';
import { enPlace, trousEnPlace, estRefermee, piecesOtees, restesAPart, sallesEnPlace, sansSalles } from './pieces-otees';
import { accorderSoins } from './demeures';
import { batiMaisonDe, estCouverte, estFait, faitDe, sortiDe } from './bati';
import type { BatiMaison, Chantier, Contenu, EtapeMaison, Fait, IdEtape, Personne, Pieces } from './contrat';
import { MAITRE } from './donnees/legendes';
import { ABRIS, ANCIENS_PRIX, BOIS_CHARPENTE, CHEVILLES, DELAI_DEMOLITION, ETAPES_CHANTIER, HEURES_POSE, IMMEDIATS, MAISON_CARAVANE, OU_TROUVER, PART_CHARPENTE, PART_FONDATIONS, MODELES_SIMPLES, NOMS_SIMPLES, type PhaseMaison, PREMIERE_MAISON, SCIAGE, RECETTES_OBJETS, RYTHME_MAISON, SANS_METIER, HEURES_BATIES_PAR_JOUR } from './donnees/chantiers';
import { AVEC_ARTICLE } from './donnees/ressources';
import { HEURES_JOURNEE } from './donnees/travaux';
import { type Grille, caseLibre, coutCase, coutEn, enclosDe, grilleDe, pointCase } from './grille';
import { MINUTES_JOUR, type Monde, RIEN, cachetDe, changer, entrees, memoire, memoireDe, noter, publier, quantite, remplacer, retirer, ajouterA, version } from './monde';
import { PHRASES_MOTIF, arrive } from './chemin';
import { ouTrouver } from './fours';
import { pasIci } from './pays';
import { prixLecon } from './lecons';
import { enSaisonDeRamasser, estGlanable, trouverOu } from './lieux';
import { poserASol } from './stocks';
import { ailleurs, surUnMeubleOuUnMur } from './tas';
import { clePortail, clesPont, ouvrageDe } from './troncons';
import { accorderCaravane, couvert, litDeCaravane, monter, pieceDe, prendrait, reprendreLit, reste as resteDeCaravane } from './caravane';
import { LIT_CARAVANE, MONTAGE } from './donnees/caravane';
import { accorderRanges, faitDuRange, remettreEnReserve } from './mobilier';
import { avecNiveaux, estToitPerdu, exterieursPartout, hausseDe, hausseDuNom, lireNom, niveauDuNom, niveauPret, origineDe, peutCommencer, postesHauts, quantiteReelle, recetteHaute, solsDesBalcons } from './etages-maisons';
import { auSol } from './niveaux-grille';
import { CLE_CREUSER, accorderFouilles, creuserDAvance, enFouille, piocher, posteAuSousSol, posteCreuser, remonterLesTas } from './sous-sols';
import { besoinAuMetre, estAuMetre, inscrireTraces, ouvrerAuMetre, placeAuMetre, totalAuMetre } from './ouvrages';

/**
 * Les chantiers. Le joueur trace, pose et retouche librement dans l'état du jeu ; quand le temps passe, on compare ce qu'il veut (son plan)
 * et ce qui est bâti. Ce qui manque devient un chantier, ce qui est en trop est démoli et rend la moitié de ses matériaux.
 * Tant que le temps est arrêté, rien n'est décidé : essayer et annuler ne coûte rien.
 */

const MINI = 1e-6;

// ───────────── Le plan d'une maison, en postes par étape ─────────────

interface Poste {
  cle: string;
  etape: IdEtape;
  quantite: number;
  /** Pour une unité. */
  materiaux: Contenu;
  heures: number;
  metier: IdMetier;
  niveau: number;
}
const fois = (c: Contenu, k: number): Contenu => Object.fromEntries(entrees(c).map(([r, q]) => [r, q * k]));
const garder = (c: Contenu, f: (r: IdRessource) => boolean): Contenu => Object.fromEntries(entrees(c).filter(([r]) => f(r)));
const niveauDe = (poste: string, materiau: string): number =>
  ((poste === 'mur' || poste === 'cloison' ? MURS : poste === 'sol' ? SOLS : poste === 'toit' ? TOITS : OUVERTURES) as Readonly<Record<string, { niveau: number }>>)[materiau]?.niveau ?? 1;

/** Sans clous, un ouvrage simple se cheville. */
const cheviller = (c: Contenu, niveau: number): Contenu => {
  const clous = quantite(c, 'clous');
  return clous && niveau <= SANS_METIER.niveau ? { ...garder(c, (r) => r !== 'clous'), bois: quantite(c, 'bois') + clous * CHEVILLES } : c;
};
/** La recette d'un poste, chevillée si elle est simple. Une porte cloutée garde ses clous. */
const recetteDe = (poste: GenrePoste, materiau: string): ReturnType<typeof recettePoste> => {
  const r = recettePoste(poste, materiau);
  return poste === 'porte' || poste === 'fenetre' || !quantite(r.materiaux, 'clous') ? r : { ...r, materiaux: cheviller(r.materiaux, niveauDe(poste, materiau)) };
};
export type GenrePoste = 'mur' | 'cloison' | 'sol' | 'toit' | 'porte' | 'fenetre';
/** Partage la recette d'un poste du devis entre les dix étapes du chantier. */
const repartir = (poste: GenrePoste, materiau: string, r: Contenu, enHaut = false): { etape: IdEtape; materiaux: Contenu; part: number }[] =>
  // Un mur d'étage est porté par celui du dessous : ni piquets, ni fondations.
  (enHaut && poste === 'mur' ? [{ phase: 'murs' as const, materiaux: r, part: 1 }] : parPhase(poste, materiau, r)).flatMap(({ phase, materiaux, part }): { etape: IdEtape; materiaux: Contenu; part: number }[] => {
    if (phase === 'ouvertures') return [{ etape: poste === 'porte' ? 'portes' : 'fenetres', materiaux, part }];
    return ETAPES_CHANTIER.filter((e) => e.phase === phase).map((e) => ({ etape: e.id, part: part * e.part!, materiaux: phase !== 'fondations' ? fois(materiaux, e.part!) : e.id === 'piquets' ? {} : materiaux }));
  });
/** Le même partage, entre les six grandes phases. */
function parPhase(poste: GenrePoste, materiau: string, r: Contenu): { phase: PhaseMaison; materiaux: Contenu; part: number }[] {
  const deux = (a: PhaseMaison, b: PhaseMaison, part: number, premier: (x: IdRessource) => boolean, melange: boolean): { phase: PhaseMaison; materiaux: Contenu; part: number }[] => {
    const mixte = melange && entrees(r).some(([x]) => premier(x)) && entrees(r).some(([x]) => !premier(x));
    return [
      { phase: a, materiaux: mixte ? garder(r, premier) : fois(r, part), part },
      { phase: b, materiaux: mixte ? garder(r, (x) => !premier(x)) : fois(r, 1 - part), part: 1 - part },
    ];
  };
  switch (poste) {
    // Un mur de bois repose sur sa pierre ; un mur de pierre a une part de lui-même en terre.
    case 'mur': return deux('fondations', 'murs', PART_FONDATIONS, (x) => x === 'pierre', materiau !== 'pierre');
    case 'cloison': return [{ phase: 'murs', materiaux: r, part: 1 }];
    case 'toit': return deux('charpente', 'toit', PART_CHARPENTE, (x) => BOIS_CHARPENTE.includes(x), true);
    case 'sol': return [{ phase: 'sols', materiaux: r, part: 1 }];
    default: return [{ phase: 'ouvertures', materiaux: r, part: 1 }];
  }
}
const plans = new WeakMap<PlanMaison, Map<string, Poste>>();
/** Tout ce qu'il faut pour bâtir une maison, étape par étape. */
export function planDe(maison: PlanMaison): ReadonlyMap<string, Poste> {
  let p = plans.get(maison);
  if (p) return p;
  p = new Map();
  // À l'étage, tout coûte un peu plus, en matériaux comme en temps (`etages-maisons.ts`).
  const k = hausseDe(maison);
  const balcons = solsDesBalcons(maison);
  for (const d of [...devisMaison(maison).postes, ...[...balcons].map(([materiau, quantite]) => ({ poste: 'sol' as const, materiau, quantite }))]) {
    const voulue = quantiteReelle(maison, d.poste, d.quantite);
    if (!(voulue > MINI)) continue;
    const r = recetteDe(d.poste, d.materiau);
    for (const { etape, materiaux, part } of repartir(d.poste, d.materiau, r.materiaux, !!origineDe(maison))) {
      const cle = `${etape}/${d.poste}/${d.materiau}`;
      const quantite = voulue + (balcons.size ? (p.get(cle)?.quantite ?? 0) : 0);
      p.set(cle, { cle, etape, quantite, materiaux: k === 1 ? materiaux : fois(materiaux, k), heures: r.jours * HEURES_JOURNEE * RYTHME_MAISON * part * k, metier: r.metier, niveau: niveauDe(d.poste, d.materiau) });
    }
  }
  const trou = posteCreuser(maison);
  if (trou) p.set(trou.cle, { ...trou, etape: 'fondations', materiaux: {}, metier: 'paysan', niveau: 1 });
  for (const { cle, quantite, recette, niveau } of postesHauts(maison)) p.set(cle, { cle, etape: cle.slice(0, cle.indexOf('/')) as IdEtape, quantite, materiaux: fois(recette.materiaux, k), heures: recette.jours * HEURES_JOURNEE * RYTHME_MAISON * k, metier: recette.metier, niveau });
  plans.set(maison, p);
  return p;
}
/** Ce qui manque encore à une étape (toutes, si `etape` est absente). */
const manques = (maison: PlanMaison, bati: BatiMaison | undefined, etape?: IdEtape): { p: Poste; q: number }[] =>
  [...planDe(maison).values()].flatMap((p) => {
    const q = p.quantite - (bati?.postes[p.cle] ?? 0);
    return q > 0.01 && (!etape || p.etape === etape) ? [{ p, q }] : [];
  });

brancherAcheve((h, postes) => [...planDe(h).values()].every((p) => p.quantite - (postes[p.cle] ?? 0) <= 0.01));

// ───────────── Ce que demande l'étape en cours ─────────────

export interface Besoin {
  heures: number;
  materiaux: Contenu;
  metier: IdMetier;
  /** Niveau de richesse de l'ouvrage : sans le métier, on s'arrête aux plus simples. */
  niveau: number;
  /** Ouvrage au mètre : heures que permet ce qui est sur place (les morceaux entiers), et ce qu'il faut apporter pour la suite proche. */
  possibles?: number;
  tranche?: Contenu;
}
/** Les mêmes, avec la part `c` que la caravane apporte toute faite. */
const avecPieces = (etat: EtatJeu, id: string, liste: readonly { p: Poste; q: number }[]): { p: Poste; q: number; c: number }[] => liste.map(({ p, q }) => ({ p, q, c: couvert(etat, id, p.cle, q) }));
const heuresPour = (p: Poste, q: number, c: number): number => p.heures * (q - c + c * MONTAGE);
const additionner = (liste: readonly { p: Poste; q: number; c?: number }[]): Besoin => {
  let materiaux: Contenu = {};
  let heures = 0;
  let mieux = -1;
  let metier: IdMetier = 'paysan';
  let niveau = 1;
  for (const { p, q, c = 0 } of liste) {
    const h = heuresPour(p, q, c);
    if (q - c > MINI) {
      for (const [r, n] of entrees(p.materiaux)) materiaux = changer(materiaux, r, n * (q - c));
      niveau = Math.max(niveau, p.niveau);
    }
    heures += h;
    if (h > mieux) [mieux, metier] = [h, p.metier];
  }
  return { heures, materiaux, metier, niveau };
};

type Objet = { genre: 'meuble'; o: MeublePose } | { genre: 'exterieur'; o: ExterieurPose } | { genre: 'trace'; o: TracePose };
const mesureDe = (x: Objet): number => {
  if (x.genre === 'trace') return segmentsTrace(x.o).reduce((s, [a, b]) => s + Math.hypot(a.x - b.x, a.y - b.y), 0);
  if (x.genre !== 'meuble' || x.o.type !== 'tapis') return 1;
  const t = tailleMeuble(x.o);
  return t.l * t.h;
};
/** Recette d'un objet entier, ou null s'il n'en a pas : il existe alors aussitôt posé. */
function besoinObjet(genre: Fait['genre'], type: string, mesure: number): Besoin | null {
  if (IMMEDIATS.has(genre) && type !== RANG) return null;
  try {
    if (genre === 'meuble') {
      const r = recetteMeuble(type);
      const c = r.par === 'metre_carre' ? coutMeuble(type, { l: mesure, h: 1 }) : coutMeuble(type);
      return { heures: c.jours * HEURES_JOURNEE, materiaux: cheviller(c.materiaux, MEUBLES[type]!.niveau), metier: r.metier, niveau: MEUBLES[type]!.niveau };
    }
    const r = recetteExterieur(type);
    const c = coutExterieur(type, mesure);
    const niveau = ficheExterieur(type)?.niveau ?? 1;
    return { heures: c.jours * HEURES_JOURNEE, materiaux: cheviller(c.materiaux, niveau), metier: r.metier, niveau };
  } catch {
    const r = Object.hasOwn(ABRIS, type) ? ABRIS[type]!.recette : Object.hasOwn(RECETTES_OBJETS, type) ? RECETTES_OBJETS[type]! : null;
    return r && { heures: r.jours * HEURES_JOURNEE, materiaux: r.materiaux, metier: r.metier, niveau: 1 };
  }
}
/** Au prix où il fut posé : l'ancien, quand rien ne dit le contraire (`ANCIENS_PRIX`). */
const auTarif = (b: Besoin | null, type: string, tarif: 2 | undefined): Besoin | null => (b && !tarif && Object.hasOwn(ANCIENS_PRIX, type) ? { ...b, materiaux: ANCIENS_PRIX[type]! } : b);
const tarifNeuf = (type: string): { tarif?: 2 } => (Object.hasOwn(ANCIENS_PRIX, type) ? { tarif: 2 } : {});
/** Le tarif de ce qui est bâti là. */
export const tarifDe = (etat: EtatJeu, id: string): 2 | undefined => faitDe(etat, id)?.tarif;
/** Les index par identifiant, gardés tant que la liste ne change pas. */
const index = new WeakMap<readonly { id: string }[], Map<string, unknown>>();
function trouver<T extends { id: string }>(liste: readonly T[], id: string): T | undefined {
  let r = index.get(liste);
  if (!r) index.set(liste, (r = new Map(liste.map((x) => [x.id, x]))));
  return r.get(id) as T | undefined;
}
function objetDe(etat: EtatJeu, c: Pick<Chantier, 'id' | 'genre'>): Objet | null {
  const de = <G extends Fait['genre']>(genre: G, o: unknown): Objet | null => (o ? ({ genre, o } as Objet) : null);
  // Une amélioration : d'une finition, celle d'un meuble ; d'un palier, dehors aussi.
  return c.genre === 'exterieur' || (c.genre === 'amelioration' && !trouver(etat.meubles, c.id)) ? de('exterieur', trouver(exterieursPartout(etat), c.id)) : c.genre === 'trace' ? de('trace', trouver(etat.traces, c.id)) : de('meuble', trouver(etat.meubles, c.id));
}
/** Passer d'un palier au suivant : tout l'ouvrage du nouveau, moins la moitié de ce dont l'ancien est fait, que l'on reprend. */
export function besoinPalier(genre: Fait['genre'], de: string, vers: string, tarif?: 2): Besoin | null {
  const [avant, apres] = [auTarif(besoinObjet(genre, de, 1), de, tarif), besoinObjet(genre, vers, 1)];
  return apres && { ...apres, materiaux: Object.fromEntries(entrees(apres.materiaux).map(([r, q]) => [r, Math.max(0, Math.ceil(q - quantite(avant?.materiaux ?? {}, r) * TAUX_DEMOLITION))] as const).filter(([, q]) => q > 0)) };
}
/** Une maison, ou l'un de ses niveaux. */
const maisonDe = (etat: EtatJeu, id: string): PlanMaison | undefined => trouver(avecNiveaux(etat.maisons), id);

/** Se bâtit-il morceau par morceau ? */
export const auMetre = (etat: EtatJeu, c: Chantier): boolean => c.genre === 'roche' || (!!etat.simulation?.ouvrages && estAuMetre(c));
/** Ce que demande l'étape en cours d'un chantier ; null si la chose n'existe plus. */
export const besoinDe = (etat: EtatJeu, c: Chantier): Besoin | null => besoins(c, bati(etat), () => calculerBesoin(etat, c));
const besoins = memoireDe<Chantier, Besoin | null>();
/**
 * Tout ce que le modèle et le registre disent du bâti : ce dont dépend ce qui reste à faire à un chantier. Champ par champ, et jamais
 * `simulation` elle-même : celle d'un plan de travail (`vue`, `monde.ts`) garde sa référence quand ses morceaux changent.
 */
const bati = ({ maisons, enceintes, meubles, exterieurs, traces, dallages, ponts, simulation: s }: EtatJeu): readonly unknown[] =>
  [maisons, enceintes, meubles, exterieurs, traces, dallages, ponts, s?.batis, s?.faits, s?.caravane, s?.ouvrages, s?.montagne, s?.legendes, s?.ranges, s?.fours, s?.demeures?.creusements];
function calculerBesoin(etat: EtatJeu, c: Chantier): Besoin | null {
  if (c.genre === 'maison') {
    const h = maisonDe(etat, c.id);
    return h ? additionner(avecPieces(etat, h.id, manques(h, batiMaisonDe(etat, c.id), c.etape))) : null;
  }
  if (auMetre(etat, c)) return besoinAuMetre(etat, c);
  const x = objetDe(etat, c);
  if (!x) return null;
  if (c.etape === 'pose') return { heures: HEURES_POSE, materiaux: {}, metier: 'paysan', niveau: 1 };
  // Un rang de vigne se plante par tranches (`treilles.ts`).
  if (c.genre !== 'amelioration') return auTarif(besoinObjet(x.genre, x.o.type, x.genre === 'trace' && c.mesure !== undefined ? c.mesure : mesureDe(x)), x.o.type, c.tarif);
  if (!c.vers) return besoinPalier(x.genre, x.o.type, c.type!, tarifDe(etat, c.id));
  const k = coutAmelioration(x.o.type, finitionDe(etat, x.o as MeublePose), c.vers!);
  return { heures: k.jours * HEURES_JOURNEE, materiaux: k.materiaux, metier: 'menuisier', niveau: FINITIONS[c.vers!].niveau };
}
/** La phase de l'étape en cours a-t-elle déjà commencé (fondations après les piquets, murs après leur première moitié) ? */
export function phaseEntamee(c: Chantier): boolean {
  const i = ETAPES_CHANTIER.findIndex((e) => e.id === c.etape);
  return i > 0 && ETAPES_CHANTIER[i - 1]!.phase === ETAPES_CHANTIER[i]!.phase;
}
/** Ce qu'il faut porter : pour l'étape en cours, et d'avance pour le reste de la même phase (les deux moitiés d'un mur en un voyage). */
export const materiauxAttendus = (etat: EtatJeu, c: Chantier): Contenu => attendus(c, bati(etat), () => calculerAttendus(etat, c));
const attendus = memoireDe<Chantier, Contenu>();
function calculerAttendus(etat: EtatJeu, c: Chantier): Contenu {
  const h = c.genre === 'maison' ? maisonDe(etat, c.id) : undefined;
  if (!h) return ((b) => b?.tranche ?? b?.materiaux ?? {})(besoinDe(etat, c));
  const i = ETAPES_CHANTIER.findIndex((e) => e.id === c.etape);
  const suite = new Set<IdEtape>(ETAPES_CHANTIER.filter((e, k) => k >= i && e.phase === ETAPES_CHANTIER[i]?.phase).map((e) => e.id));
  return additionner(avecPieces(etat, h.id, manques(h, batiMaisonDe(etat, c.id)).filter(({ p }) => suite.has(p.etape)))).materiaux;
}
export const finitionDe = (etat: EtatJeu, m: Pick<MeublePose, 'id' | 'type'>): IdFinition => faitDe(etat, m.id)?.finition ?? finitionNeuve(m.type);

/** Part des matériaux de l'étape qui est déjà sur place, 0..1. */
export const partApportee = (c: Chantier, b: Besoin): number => Math.min(1, ...entrees(b.materiaux).map(([r, q]) => (q > MINI ? quantite(c.apporte, r) / q : 1)));
/** Heures d'ouvrage possibles avec ce qui est sur place. */
export const heuresPossibles = (c: Chantier, b: Besoin): number => Math.max(0, (b.possibles ?? partApportee(c, b) * b.heures) - c.fait);

/** Peut-elle faire cet ouvrage ? Avec le métier, toujours ; sans lui, seulement les plus simples. */
export const saitFaire = (p: Personne, b: Pick<Besoin, 'metier' | 'niveau'>): boolean => (b.niveau >= MAITRE.niveau ? (p.metiers[b.metier] ?? 0) >= MAITRE.habilete : p.metiers[b.metier] !== undefined || b.niveau <= SANS_METIER.niveau);
export const nomMetier = (id: IdMetier, niveau = 0): string => `${niveau >= MAITRE.niveau ? 'maître ' : ''}${METIERS[id].nom}`;

// ───────────── Où l'on travaille ─────────────

/** Se fait sur place : on ne porte pas un foyer. */
const SUR_PLACE: ReadonlySet<string> = new Set(['cuisson']);
const portable = (type: string): boolean => !SUR_PLACE.has(MEUBLES[type]!.categorie);

/** Tour de la maison, un pas en dehors des murs : deux places devant chaque mur, dans l'ordre où l'on bâtit. */
export function tourDe(etat: EtatJeu, maison: PlanMaison): readonly Vec[] {
  const g = grilleDe(etat);
  let par = tours.get(g);
  if (!par) tours.set(g, (par = new WeakMap()));
  let r = par.get(maison);
  if (!r) par.set(maison, (r = faireLeTour(g, maison)));
  return r;
}
/** Il ne dépend que de la grille et du plan : gardé avec eux. */
const tours = new WeakMap<Grille, WeakMap<PlanMaison, readonly Vec[]>>();
function faireLeTour(g: Grille, maison: PlanMaison): Vec[] {
  const pts = contoursMonde(maison).flatMap((c) => {
    const o = centreDeGravite([c]);
    return c.flatMap((a, i) => {
      const b = c[(i + 1) % c.length]!;
      return [0.25, 0.75].map((t) => {
        const p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
        const n = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        // Vers l'extérieur, perpendiculairement au mur.
        let [nx, ny] = [(b.y - a.y) / n, -(b.x - a.x) / n];
        if (nx * (p.x - o.x) + ny * (p.y - o.y) < 0) [nx, ny] = [-nx, -ny];
        return { x: p.x + nx * 0.9, y: p.y + ny * 0.9 };
      });
    });
  });
  return pts.filter((p) => coutEn(g, p) > 0 && !contoursMonde(maison).some((c) => estDedans(c, p)));
}
function autour(etat: EtatJeu, maison: PlanMaison, part: number): Vec {
  // Un étage se bâtit du sol, depuis l'échafaudage.
  const dehors = tourDe(etat, origineDe(maison)?.bas ?? maison);
  const p = dehors[Math.min(dehors.length - 1, Math.floor(part * dehors.length))];
  return p ? { x: p.x, y: p.y } : centreDeGravite(contoursMonde(maison));
}
const estDedans = (c: readonly Vec[], p: Vec): boolean => {
  let s = 0;
  return c.every((a, i) => {
    const b = c[(i + 1) % c.length]!;
    const k = (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
    if (Math.abs(k) < 1e-9) return true;
    if (!s) s = Math.sign(k);
    return Math.sign(k) === s;
  });
};
const ouvertes = new WeakMap<PlanMaison, ReadonlySet<string>>();
/** Les salles où l'on entre du dehors, de porte en porte. Une pièce sans porte se finit du dehors : personne n'y entrerait, et ses travaux ne finiraient jamais. */
function sallesOuvertes(h: PlanMaison): ReadonlySet<string> {
  let r = ouvertes.get(h) as Set<string> | undefined;
  if (r) return r;
  r = new Set(h.pieces.flatMap((p) => (estHalle(h, p.id) ? [p.salle ?? p.id] : [])));
  const portes = placerOuvertures(h).filter((o) => o.ouverture.type === 'porte').map(({ segment: s }) => [s.piece, s.type === 'cloison' ? s.autre : undefined] as const);
  const passages = [...portes, ...segmentsMur(h).filter((s) => s.type === 'cloison' && s.genre === 'poteaux').map((s) => [s.piece, s.autre] as const)];
  for (let n = -1; n !== r.size;) {
    n = r.size;
    for (const [a, b] of passages) if (b === undefined || r.has(a) || r.has(b)) for (const s of [a, b]) if (s) r.add(s);
  }
  ouvertes.set(h, r);
  return r;
}
/** Où se tenir pour l'étape en cours, et à quelle distance. */
export function posteDeTravail(etat: EtatJeu, c: Chantier, b: Besoin): { x: number; y: number; portee: number; etage?: number } {
  if (auMetre(etat, c)) return placeAuMetre(etat, c);
  const part = b.heures > 0 ? Math.min(0.999, c.fait / b.heures) : 0;
  if (c.genre === 'maison') {
    const h = maisonDe(etat, c.id)!;
    const dessous = (origineDe(h)?.n ?? 0) < 0 && posteAuSousSol(etat, c, h, part);
    if (dessous) return dessous;
    const i = Math.floor(part * h.pieces.length);
    if (c.etape === 'sols' && !origineDe(h) && sallesOuvertes(h).has(h.pieces[i]!.salle ?? h.pieces[i]!.id)) return { ...centreDeGravite([contoursMonde(h)[i]!]), portee: 1.2 };
    return { ...autour(etat, h, part), portee: 1.3 };
  }
  const x = objetDe(etat, c)!;
  if (c.etape === 'pose' || (c.genre === 'amelioration' && x.genre === 'meuble') || (x.genre === 'meuble' && !portable(x.o.type))) {
    const p = poseMonde(etat, x.o as MeublePose);
    const t = tailleMeuble(x.o as MeublePose);
    return { x: p.x, y: p.y, portee: Math.hypot(t.l, t.h) / 2 + 1, ...auSol((x.o as MeublePose).auNiveau) };
  }
  if (x.genre === 'exterieur') return { x: x.o.x, y: x.o.y, portee: rayonGenant(x.o) + 1.1 };
  if (x.genre === 'trace' && x.o.type !== RANG && !x.o.ponts?.length) {
    const p = x.o.trace[Math.floor(part * x.o.trace.length)]!;
    if (coutEn(grilleDe(etat), p) > 0) return { x: p.x, y: p.y, portee: 2 };
  }
  return { x: c.x, y: c.y, portee: 1.5 };
}

/** Une poche fermée de si peu de cases, à côté d'un ouvrage, n'est pas un accès. */
const POCHE = 12;
const abords = new WeakMap<Grille, Map<string, string | null>>();
/** Un objet ou un meuble que personne ne peut approcher, trop serré contre ses voisins : ce qu'il faut dire, et comment en sortir ; null : on y tient. */
export const sansAbord = (etat: EtatJeu, c: Chantier): string | null => serres(c, [grilleDe(etat).numero, ...bati(etat)], () => chercherAbord(etat, c));
const serres = memoireDe<Chantier, string | null>();
function chercherAbord(etat: EtatJeu, c: Chantier): string | null {
  if (c.genre !== 'exterieur' && c.genre !== 'meuble') return null;
  const x = objetDe(etat, c);
  const b = x && besoinDe(etat, c);
  if (!b) return null;
  const { x: px, y: py, portee, etage } = posteDeTravail(etat, c, b);
  // En haut, tant que l'étage n'est pas bâti, c'est lui que l'on attend (`attenteDePose`).
  if (etage !== undefined && x.genre === 'meuble' && attendSonNiveau(etat, x.o)) return null;
  const g = grilleDe(etat, undefined, etage);
  let connus = abords.get(g);
  if (!connus) abords.set(g, (connus = new Map()));
  const cle = `${c.id}/${px},${py},${portee}`;
  let r = connus.get(cle);
  if (r !== undefined) return r;
  const la: number[] = [];
  for (let v = Math.floor(py - portee); v <= py + portee; v++) for (let u = Math.floor(px - portee); u <= px + portee; u++) if (coutCase(g, u, v) && arrive(g, pointCase(g, u, v), { x: px, y: py, portee })) la.push(v * g.cote + u);
  const libre = la.some((k) => { const clos = enclosDe(g, k); return !clos || clos.size > POCHE; });
  const nom = (c.genre === 'exterieur' ? ficheExterieur(c.type ?? '')?.nom : MEUBLES[c.type ?? '']?.nom) ?? 'cet ouvrage';
  r = libre ? null : `${nom} : il n’y a pas la place de se tenir à côté pour le bâtir. Dégage un côté, ou déplace-le.`;
  connus.set(cle, r);
  return r;
}

// ───────────── Accorder le voulu et le fait ─────────────

/** Rend une part des matériaux à terre. */
export function rendre(m: Monde, materiaux: Contenu, part: number, x: number, y: number): void {
  for (const [r, q] of entrees(materiaux)) {
    noter(m, 'rendu', r, q * part);
    poserASol(m, r, q * part, x, y);
  }
}
/** Un arbre ou des fleurs arrachés ne rendent rien. */
const faitDArbre = (f: Fait): boolean => f.genre === 'exterieur' && ficheExterieur(f.type)?.categorie === 'arbre';
const estArbre = (x: Objet): boolean => x.genre === 'exterieur' && ficheExterieur(x.o.type)?.categorie === 'arbre';
const VEGETAL: ReadonlySet<string> = new Set(['arbre', 'vegetation', 'fleurs']);

/** Arrête un chantier : ce qu'on y avait apporté revient entier, l'étape n'étant pas finie ; seul le travail est perdu. */
export function abandonner(m: Monde, c: Chantier): void {
  retirer(m.sim.chantiers, c.id);
  for (const [r, q] of entrees(c.apporte)) poserASol(m, r, q, c.x, c.y);
  // Un meuble fait mais pas encore posé avait employé toute sa recette.
  if (c.etape === 'pose' && c.type && !reprendreLit(m, c.id)) rendre(m, besoinObjet('meuble', c.type, c.mesure ?? 1)?.materiaux ?? {}, TAUX_DEMOLITION, c.x, c.y);
}

let reglee: { etat: Pick<EtatJeu, 'maisons' | 'meubles' | 'exterieurs' | 'traces'>; faits: unknown; batis: unknown; ouverts: string; ceps: unknown } | null = null;
const ouvertsVus = memoire<string>();
const ouverts = (m: Monde): string => ouvertsVus([m.sim.chantiers, version(m.sim.chantiers)], () => m.sim.chantiers.map((c) => c.id).join());

const memes = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((x, i) => x === b[i]);
export const nouveauChantier = (id: string, genre: Chantier['genre'], etape: IdEtape, p: Vec): Chantier => ({ id, genre, etape, fait: 0, apporte: {}, priorite: 2, total: 0, x: p.x, y: p.y, soin: 0, heures: 0 });

function toutesLesChoses(etat: EtatJeu): Objet[] {
  return [
    ...etat.meubles.map((o): Objet => ({ genre: 'meuble', o })),
    ...exterieursPartout(etat).map((o): Objet => ({ genre: 'exterieur', o })),
    // Au mètre, les tracés ont leur propre registre (`ouvrages.ts`).
    ...(etat.simulation?.ouvrages ? [] : etat.traces.map((o): Objet => ({ genre: 'trace', o }))),
  ];
}
const placeDe = (etat: EtatJeu, x: Objet): Vec => {
  if (x.genre === 'trace') return x.o.trace[0]!;
  const p = x.genre === 'meuble' ? poseMonde(etat, x.o) : x.o;
  return { x: p.x, y: p.y };
};
const enregistrer = (etat: EtatJeu, x: Objet, qualite: number): Fait => {
  const mesure = mesureDe(x);
  return { id: x.o.id, genre: x.genre, type: x.o.type, ...placeDe(etat, x), ...(mesure !== 1 && { mesure }), qualite };
};
const batiEntier = (h: PlanMaison, offert: boolean): BatiMaison => {
  const postes = Object.fromEntries([...planDe(h).values()].map((p) => [p.cle, p.quantite]));
  return { id: h.id, pieces: h.pieces.map((p) => p.id), ...centreDeGravite(contoursMonde(h)), reperes: reperesDe(h), debout: h, postes, ...(offert && { offerts: postes }) };
};

/** Tout ce qui est posé existe : au début d'une partie, et pour une partie d'avant les chantiers. `offert` : ce fut gratuit, et ne rendra donc rien. */
export function toutEstFait(m: Monde, offert = false): void {
  m.sim.faits = toutesLesChoses(m.etat).map((x) => ({ ...enregistrer(m.etat, x, 1), ...(offert && { offert: true as const }) }));
  creuserDAvance(m, m.etat.maisons);
  m.sim.batis = avecNiveaux(m.etat.maisons).map((h) => batiEntier(h, offert));
  for (const c of [...m.sim.chantiers]) abandonner(m, c);
  rangsTousFaits(m);
  publier(m);
}
/** Une maison déjà debout devient au joueur, avec ses meubles, son jardin et sa clôture : tout y est fait, et tout y vaut son prix. À appeler une fois l'état complété. */
export function inscrireBati(m: Monde, l: { maison: PlanMaison; meubles: EtatJeu['meubles']; exterieurs: EtatJeu['exterieurs']; traces: EtatJeu['traces'] }): void {
  creuserDAvance(m, [l.maison]);
  if (m.sim.batis) m.sim.batis = [...m.sim.batis, ...avecNiveaux([l.maison]).map((h) => batiEntier(h, false))];
  if (m.sim.faits) m.sim.faits = [...m.sim.faits, ...toutesLesChoses({ ...m.etat, meubles: l.meubles, exterieurs: l.exterieurs, traces: l.traces }).map((x) => enregistrer(m.etat, x, 1))];
  inscrireTraces(m, l.traces);
  reprendreDesRangs(m, l.traces);
  publier(m);
}
/** Une pancarte donnée à une ancienne partie est déjà là, et ne rend rien si on l'enlève. */
export function inscrireOffert(m: Monde, e: EtatJeu['exterieurs'][number]): void {
  if (m.sim.faits) m.sim.faits = [...m.sim.faits, { id: e.id, genre: 'exterieur', type: e.type, x: e.x, y: e.y, qualite: 1, offert: true }];
  publier(m);
}
/** Le délai pour changer d'avis est-il passé ? Regardé à l'heure juste seulement : le découpage du temps n'y change rien. */
export const tropTard = (m: Monde, depuis: number): boolean => m.sim.pas % 60 === 0 && m.sim.pas - depuis >= DELAI_DEMOLITION * 60;
/** Quelque chose attend-il d'être démoli ? À revoir toutes les heures (`temps.ts`). */
export const enSuspens = (m: Monde): boolean => batisEnTrop([m.sim.batis, m.sim.faits], () => !!m.sim.batis?.some((b) => b.enTrop !== undefined) || !!m.sim.faits?.some((f) => f.enTrop !== undefined && !faitDArbre(f))) || m.sim.chantiers.some((c) => c.absent !== undefined) || cepsEnTrop(m);
const batisEnTrop = memoire<boolean>();

/**
 * Compare le plan du joueur et ce qui est bâti. `demolir` : seulement quand le temps passe. Sinon, les nouveaux chantiers s'ouvrent,
 * mais rien n'est démoli : le joueur peut encore annuler.
 */
export function accorderChantiers(m: Monde, demolir = true): void {
  if (!m.sim.faits || !m.sim.batis) toutEstFait(m);
  const { maisons, meubles, exterieurs, traces } = m.etat;
  const r = reglee;
  if (r && r.etat.maisons === maisons && r.etat.meubles === meubles && r.etat.exterieurs === exterieurs && r.etat.traces === traces && r.faits === m.sim.faits && r.batis === m.sim.batis && r.ouverts === ouverts(m) && r.ceps === m.sim.treilles?.ceps && !enSuspens(m)) return;
  // Pour lire ou commander : la dernière fois, avec exactement les mêmes choses, il n'y avait rien à changer.
  const { origine, sim } = m;
  const recues = [maisons, meubles, exterieurs, traces, m.etat.dallages, m.etat.ponts, sim.faits, sim.batis, origine.chantiers, sim.caravane, sim.enleves, sim.ouvrages, sim.montagne, m.etat.enceintes, sim.treilles?.ceps, demolir ? null : grilleDe(m.etat).numero];
  // Ce qui est rangé dépend aussi de l'heure : on refait.
  const intactes = version(sim.chantiers) === 0 && !sim.ranges?.length;
  if (!demolir && intactes && regleesSansRien?.every((x, i) => x === recues[i])) return;
  const avant = demolir ? 0 : cachetDe(m);
  convertirPassages(m);
  if (demolir) remonterLesTas(m);
  accorderFouilles(m, (h) => ({ id: h.id, pieces: h.pieces.map((p) => p.id), ...centreDeGravite(contoursMonde(h)), reperes: reperesDe(h), postes: {} }));
  if (m.etat.simulation!.batis !== m.sim.batis) publier(m);
  if (demolir) accorderMaisons(m);
  accorderSoins(m.sim, m.etat.maisons);
  accorderCaravane(m);
  for (const h of avecNiveaux(maisons)) {
    if (!peutCommencer(m.etat, h, (x) => !manques(x, batiMaisonDe(m.etat, x.id)).length)) continue;
    if (m.sim.chantiers.some((c) => c.id === h.id) || !manques(h, batiMaisonDe(m.etat, h.id)).length) continue;
    ajouterA(m.sim.chantiers, { ...nouveauChantier(h.id, 'maison', 'piquets', autour(m.etat, h, 0)), ...(estCouverte(m.etat, h) && { transforme: true as const }) });
  }
  accorderObjets(m, demolir);
  if (m.etat.simulation!.faits !== m.sim.faits || m.etat.simulation!.batis !== m.sim.batis) publier(m);
  // Une étape sans plus rien à faire passe à la suivante.
  for (const c of [...m.sim.chantiers]) if (c.genre === 'maison' && maisonDe(m.etat, c.id)) situerEtape(m, c);
  if (demolir) reglee = { etat: { maisons, meubles, exterieurs, traces }, faits: m.sim.faits, batis: m.sim.batis, ouverts: ouverts(m), ceps: m.sim.treilles?.ceps };
  else if (intactes && cachetDe(m) === avant) regleesSansRien = recues;
}
let regleesSansRien: readonly unknown[] | null = null;

/** « murs/mur » : un mur de pierre remplace un mur de bois. */
const groupe = (cle: string): string => cle.slice(0, cle.lastIndexOf('/'));
export interface Lot {
  b: BatiMaison | null;
  h: PlanMaison | undefined;
  pieces: ReadonlySet<string>;
  postes: Record<string, number>;
  offerts: Record<string, number>;
}
export const ajouter = (t: Record<string, number>, cle: string, q: number): void => {
  t[cle] = (t[cle] ?? 0) + q;
  if (t[cle]! <= MINI) delete t[cle];
};
/** Ôte d'un lot, en commençant par ce qui a été payé ; rend cette part-là. */
export function oter(l: Lot, cle: string, q: number): number {
  const offert = Math.min(q, Math.max(0, q - ((l.postes[cle] ?? 0) - (l.offerts[cle] ?? 0))));
  ajouter(l.postes, cle, -q);
  if (offert > 0) ajouter(l.offerts, cle, -offert);
  return q - offert;
}
/** Où sont les coins de ses murs, dans le monde. */
export const reperesDe = (h: PlanMaison): Readonly<Record<string, Vec>> => Object.fromEntries((h.coins ?? []).map((c) => [c.id, versMonde(h, c)]));
/** La maison entière a-t-elle bougé ? Tirer un mur n'en déplace que des coins. Des piquets, eux, se replantent sans rien perdre. */
const aBouge = (h: PlanMaison, b: BatiMaison): boolean => {
  if (!b.reperes || Object.keys(b.postes).every((k) => k.startsWith('piquets/'))) return false;
  const la = reperesDe(h);
  const communs = Object.entries(b.reperes).filter(([id]) => la[id]);
  return communs.length > 2 && communs.every(([id, p]) => Math.hypot(la[id]!.x - p.x, la[id]!.y - p.y) > 0.05);
};
/** Peut-on déplacer ou tourner cette maison ? Une maison bâtie ne se déplace plus (décision du créateur) : on la démolit et on la rebâtit. */
export function peutDeplacerMaison(etat: EtatJeu, id: string): Faisable {
  const sim = etat.simulation;
  const b = sim && !sim.seulement ? batiMaisonDe(etat, id) : undefined;
  return b && !Object.keys(b.postes).every((k) => k.startsWith('piquets/')) ? { possible: false, raison: 'Une maison bâtie ne se déplace plus : démolis-la, puis rebâtis-la ailleurs.' } : { possible: true };
}
const pareils = (x: Readonly<Record<string, number>>, y: Readonly<Record<string, number>> = {}): boolean => Object.keys(x).length === Object.keys(y).length && Object.entries(x).every(([k, q]) => y[k] === q);

const PORTE = 'portes/porte/';
/**
 * Un passage sans porte n'a pas toujours eu sa propre recette : il comptait comme une porte de planches. Le linteau et ses montants sont
 * les mêmes : une porte de trop fait un passage déjà bâti, dans une partie d'alors comme quand on ôte le battant.
 */
function convertirPassages(m: Monde): void {
  const passage = `${PORTE}${PASSAGE}`;
  let change = false;
  const batis = m.sim.batis!.map((b) => {
    const h = maisonDe(m.etat, b.id);
    const plan = h && planDe(h);
    let manque = (plan?.get(passage)?.quantite ?? 0) - (b.postes[passage] ?? 0);
    if (!plan || !(manque > 0.01)) return b;
    const l: Lot = { b, h, pieces: new Set(), postes: { ...b.postes }, offerts: { ...b.offerts } };
    for (const cle of Object.keys(b.postes)) {
      if (!cle.startsWith(PORTE) || cle === passage) continue;
      const n = Math.min(manque, b.postes[cle]! - (plan.get(cle)?.quantite ?? 0));
      if (n <= MINI) continue;
      const paye = oter(l, cle, n);
      ajouter(l.postes, passage, n);
      if (n - paye > MINI) ajouter(l.offerts, passage, n - paye);
      manque -= n;
    }
    if (pareils(l.postes, b.postes)) return b;
    change = true;
    const { offerts: _offerts, ...reste } = b;
    return { ...reste, postes: l.postes, ...(Object.keys(l.offerts).length && { offerts: l.offerts }) };
  });
  if (change) {
    m.sim.batis = batis;
    publier(m);
  }
}
/** Passe d'un lot à l'autre, l'offert restant offert. */
function passer(de: Lot, vers: Lot, cle: string, q: number): void {
  if (q <= MINI) return;
  const paye = oter(de, cle, q);
  ajouter(vers.postes, cle, q);
  if (q - paye > MINI) ajouter(vers.offerts, cle, q - paye);
}
/**
 * Une pièce ôtée quitte le compte de sa maison avec ce qui en était bâti, et attend six heures sous son nom. Remise exactement à sa place d'ici là, elle le
 * retrouve ; retracée ailleurs, elle n'en profite pas : l'ancienne se démolit et la neuve se bâtit.
 */
function mettreDeCote(m: Monde, lots: Lot[], siens: readonly Lot[]): void {
  const dehors = [...avecNiveaux(m.etat.maisons), ...(m.etat.enceintes ?? [])];
  for (const l of [...lots]) {
    if (l.b!.ote) continue;
    const b = l.b!;
    // Agrandie d'une pièce plus grande qu'elle, une maison prend le nom de la neuve : ses pièces disent où elle est.
    const h = l.h ?? siens.find((x) => x.h!.pieces.some((p) => l.pieces.has(p.id)))?.h;
    if (!h) continue;
    // Rien n'est parti tant que ses pièces et ses coins sont là : le cas de presque toujours.
    const la = new Set([...h.pieces, ...(h.coins ?? [])].map((x) => x.id));
    if ([...b.pieces, ...Object.keys(b.reperes ?? {})].every((id) => la.has(id))) continue;
    const otees = piecesOtees(h, b, new Set(dehors.flatMap((x) => (x.id === h.id ? [] : x.pieces.map((p) => p.id)))));
    if (!otees.length) continue;
    let { debout } = b;
    for (const o of otees) {
      const cote: Lot = { b: { id: `${b.id}~${o.ids[0]!}~${m.sim.pas}`, pieces: o.ids, x: b.x, y: b.y, reperes: o.reperes, ote: o.place, ...(o.avant && { debout: o.avant }), postes: {}, enTrop: m.sim.pas }, h: undefined, pieces: new Set(), postes: {}, offerts: {} };
      const [avant, apres] = [o.avant && planDe(o.avant), o.apres && planDe(o.apres)];
      // Ce que veut la maison sans ses pièces neuves : le reste seul peut partir. Un mur qui attend son remplaçant tient toujours.
      const veut = planDe(sansSalles(h, o.neuves));
      const attendus = new Map<string, number>();
      for (const p of veut.values()) attendus.set(groupe(p.cle), (attendus.get(groupe(p.cle)) ?? 0) + Math.max(0, p.quantite - (l.postes[p.cle] ?? 0)));
      for (const [cle, q] of Object.entries(l.postes)) {
        const trop = Math.max(0, q - (veut.get(cle)?.quantite ?? 0));
        const tient = Math.min(trop, attendus.get(groupe(cle)) ?? 0);
        attendus.set(groupe(cle), (attendus.get(groupe(cle)) ?? 0) - tient);
        const sien = avant?.has(cle) ? Math.max(0, avant.get(cle)!.quantite - (apres?.get(cle)?.quantite ?? 0)) : Infinity;
        passer(l, cote, cle, Math.min(trop - tient, sien));
      }
      if (o.apres) debout = o.apres.pieces.length ? o.apres : undefined;
      if (Object.keys(cote.postes).length) lots.push(cote);
    }
    const { debout: _debout, ...reste } = b;
    l.b = { ...reste, ...(debout && { debout }) };
  }
  // Une maison entière ôtée, ou rouverte et qui dort, attend pareil, si aucune de ses pièces n'est ailleurs.
  const partout = new Set([...avecNiveaux(m.etat.maisons).map((h) => h.id), ...dehors.flatMap((h) => h.pieces.map((p) => p.id))]);
  const cotes = lots.filter((x) => x.b!.ote || (!x.h && x.b!.debout && !x.b!.de && ![x.b!.id, ...x.b!.pieces].some((id) => partout.has(id))));
  for (const cote of cotes) {
    const { b } = cote;
    const l = siens.find((x) => estRefermee(x.h!, b!));
    if (l) {
      for (const [cle, q] of Object.entries(cote.postes)) passer(cote, l, cle, q);
      if (b!.debout && l.b?.debout) l.b = { ...l.b, debout: b!.debout };
    } else if (b!.debout) remettre(m, cote, b!.debout, siens);
  }
  // Le mur entre deux pièces ôtées est à l'une et à l'autre : celle qui revient seule le reprend, si sa maison n'a rien de neuf qui en profiterait.
  for (const l of cotes.length ? siens : []) {
    const murs = [...planDe(l.h!).values()].filter((p) => /^(mur|cloison)\//.test(ouvrage(p.cle)) && p.quantite - (l.postes[p.cle] ?? 0) > 0.01);
    if (!murs.length) continue;
    const la = new Set(cotes.flatMap(({ b }) => (b!.debout ? [...sallesEnPlace(l.h!, b!.debout, new Set())] : [])));
    if (!l.h!.pieces.every((p) => la.has(p.salle ?? p.id))) continue;
    for (const p of murs) for (const c of cotes) passer(c, l, p.cle, Math.min(c.postes[p.cle] ?? 0, p.quantite - (l.postes[p.cle] ?? 0)));
  }
  // Une autre pièce est encore en travaux ? Celles qui sont revenues se rouvrent quand même tout de suite.
  for (const l of cotes.length ? siens : []) {
    const debout = l.b?.debout;
    if (!debout?.salles) continue;
    const la = new Set([...debout.salles.map((x) => x.id), ...cotes.flatMap((c) => (c.b!.debout ? [...sallesEnPlace(l.h!, c.b!.debout, new Set())] : []))]);
    const tenue = sansSalles(l.h!, new Set(l.h!.salles!.filter((x) => !la.has(x.id)).map((x) => x.id)));
    if (tenue.pieces.length > debout.pieces.length && [...planDe(tenue).values()].every((p) => p.quantite - (l.postes[p.cle] ?? 0) <= 0.01)) l.b = { ...l.b!, debout: tenue };
  }
}
/** « murs/mur/bois » → « mur/bois » : ce qu'est l'ouvrage, à toutes ses étapes. */
const ouvrage = (cle: string): string => cle.slice(cle.indexOf('/') + 1);
/**
 * Tout ce qui est revenu exactement à sa place reprend sa part de ce qu'on avait mis de côté. `d` : la maison d'alors. Ce qui en est debout ailleurs que
 * dans ce lot, c'est elle moins le lot, moins les murs restés à part, moins ce que le joueur a changé depuis dans les pièces qu'il n'a pas ôtées.
 */
function remettre(m: Monde, cote: Lot, d: PlanMaison, siens: readonly Lot[]): void {
  const restees = sansSalles(d, new Set(cote.b!.pieces));
  const gardees = new Set((restees.salles ?? []).map((s) => s.id));
  const vus = siens.map((l) => ({ l, h: sansSalles(l.h!, new Set((l.h!.salles ?? []).map((s) => s.id).filter((id) => !sallesEnPlace(l.h!, d, gardees).has(id)))) }));
  const la = vus.map(({ l, h }) => ({ ...enPlace(h, [d]), ...trousEnPlace(l.h!, [d]) }));
  if (!vus.some(({ h }, i) => h.pieces.some((p) => !gardees.has(p.salle ?? p.id)) || Object.keys(la[i]!).some((k) => /^(porte|fenetre)\//.test(k)))) return;
  const encore = { ...enPlace(restees, vus.map(({ h }) => h), true), ...trousEnPlace(restees, siens.map((l) => l.h!)) };
  const aPart = restesAPart(d, m.sim.ouvrages?.bouts ?? []);
  const [plan, reste] = [planDe(d), planDe(restees)];
  for (const [cle, q] of Object.entries(cote.postes)) {
    const o = ouvrage(cle);
    const change = Math.max(0, (reste.get(cle)?.quantite ?? 0) - (encore[o] ?? 0));
    let du = Math.min(q, q + change + (aPart[o] ?? 0) - (plan.get(cle)?.quantite ?? 0) + la.reduce((n, x) => n + (x[o] ?? 0), 0));
    vus.forEach(({ l }, i) => {
      const n = Math.min(du, la[i]![o] ?? 0, (planDe(l.h!).get(cle)?.quantite ?? 0) - (l.postes[cle] ?? 0));
      if (n <= MINI) return;
      passer(cote, l, cle, n);
      du -= n;
    });
    // Une cloison devenue un moment mur libre est revenue avec un mur : la cloison mise de côté, qui ne sert plus, rend ce mur.
    if (!cle.startsWith('murs/cloison/') || du <= MINI) continue;
    const mur = cle.replace('/cloison/', '/mur/');
    vus.forEach(({ l }, i) => {
      const n = Math.min(du, la[i]![ouvrage(mur)] ?? 0, (planDe(l.h!).get(mur)?.quantite ?? 0) - (l.postes[mur] ?? 0) - (cote.postes[mur] ?? 0));
      if (n <= MINI) return;
      const paye = oter(cote, cle, n);
      oter(cote, cle.replace('murs/', 'murs_bas/'), n);
      for (const e of ['piquets', 'fondations', 'murs_bas', 'murs']) {
        const k = `${e}/${ouvrage(mur)}`;
        ajouter(l.postes, k, n);
        if (n - paye > MINI) ajouter(l.offerts, k, n - paye);
      }
      du -= n;
    });
  }
}
function accorderMaisons(m: Monde): void {
  const { enceintes = [] } = m.etat;
  const maisons = avecNiveaux(m.etat.maisons);
  const avant = m.sim.batis!;
  // Un mur ôté l'a rouverte : elle dort telle quelle, et reprendra quand on la refermera.
  const ouvertes = new Set(enceintes.map((h) => h.id));
  // Celle qu'on a déplacée quand même : l'ancienne attend sa démolition sous un autre nom ; remise à sa place à temps, elle se retrouve.
  const plans = new Map(avant.map((b) => [b, b.ote ? undefined : ((h) => (h && !aBouge(h, b) ? h : undefined))(maisonDe(m.etat, b.de ?? b.id))]));
  const prises = new Set<PlanMaison>();
  for (const [b, h] of [...plans].sort(([a], [c]) => Number(!!c.de) - Number(!!a.de))) if (h) prises.has(h) ? plans.set(b, undefined) : prises.add(h);
  const lots = avant.map((b): Lot => ({ b, h: plans.get(b), pieces: new Set(b.pieces), postes: { ...b.postes }, offerts: { ...b.offerts } }));
  const siens = maisons.map((h): Lot => lots.find((l) => l.h === h) ?? { b: null, h, pieces: new Set(), postes: {}, offerts: {} });
  const surplus = (l: Lot, cle: string): number => (l.h || !ouvertes.has(l.b!.id) ? (l.postes[cle] ?? 0) - ((l.h && planDe(l.h).get(cle)?.quantite) ?? 0) : 0);
  // Chaque niveau pour soi : un étage ôté est juste au-dessus du bas, il ne lui rend pas ses murs ni son toit.
  const niveaux = new Set(maisons === m.etat.maisons && !avant.some((b) => lireNom(b.id)) ? [0] : lots.map((l) => niveauDuNom(l.b!.id)).concat(siens.map((l) => origineDe(l.h!)?.n ?? 0)));
  if (niveaux.size < 2) mettreDeCote(m, lots, siens);
  else for (const n of niveaux) {
    const groupe_ = lots.filter((l) => niveauDuNom(l.b!.id) === n);
    const deja = groupe_.length;
    mettreDeCote(m, groupe_, siens.filter((l) => (origineDe(l.h!)?.n ?? 0) === n));
    lots.push(...groupe_.slice(deja));
  }
  // Maisons réunies ou coupées : les murs des pièces qui ont changé de maison y sont déjà bâtis.
  for (const l of siens) {
    for (const autre of lots) {
      if (autre === l || autre.b!.ote || (autre.b!.de ?? autre.b!.id) === l.h!.id || !l.h!.pieces.some((p) => autre.pieces.has(p.id))) continue;
      for (const p of planDe(l.h!).values()) {
        const pris = Math.min(surplus(autre, p.cle), p.quantite - (l.postes[p.cle] ?? 0));
        if (pris <= MINI) continue;
        const paye = oter(autre, p.cle, pris);
        ajouter(l.postes, p.cle, pris);
        if (pris - paye > MINI) ajouter(l.offerts, p.cle, pris - paye);
      }
    }
  }
  const demolir = (l: Lot, cle: string, q: number): void => {
    const paye = oter(l, cle, q);
    if (paye > 0.01 && !estToitPerdu(l.h, cle)) rendre(m, fois(materiauxDe(cle, l.b!.id), paye), TAUX_DEMOLITION, l.b!.x, l.b!.y);
  };
  const apres: BatiMaison[] = [];
  const garder = (l: Lot, lieu: Vec, pieces: readonly string[], enTrop?: number): void => {
    const reperes = l.h ? reperesDe(l.h) : l.b?.reperes;
    const id = l.h?.id ?? (maisonDe(m.etat, l.b!.id) ? `${l.b!.id}~${m.sim.pas}` : l.b!.id);
    const de = l.h ? undefined : (l.b!.de ?? (id === l.b!.id ? undefined : l.b!.id));
    if (!Object.keys(l.postes).length) return;
    const { b } = l;
    // Achevée, elle tient debout telle qu'on la voulait ; en travaux, telle qu'elle était, avec celles qu'on y réunit.
    const debout = !l.h ? b?.debout : [...planDe(l.h).values()].every((p) => p.quantite - (l.postes[p.cle] ?? 0) <= 0.01) ? l.h
      : deboutEnsemble([b?.debout, ...lots.filter((x) => x !== l && !x.h && !x.b!.ote && x.b!.debout && l.h!.pieces.some((p) => x.pieces.has(p.id))).map((x) => x.b!.debout)]);
    const meme = b && b.id === id && b.x === lieu.x && b.y === lieu.y && b.enTrop === enTrop && memes(b.pieces, pieces) && pareils(l.postes, b.postes) && pareils(l.offerts, b.offerts) && b.debout === debout && JSON.stringify(b.reperes) === JSON.stringify(reperes);
    apres.push(meme ? b : { id, ...(de !== undefined && { de }), ...(b?.ote && { ote: b.ote }), pieces, x: lieu.x, y: lieu.y, ...(reperes && { reperes }), ...(debout && { debout }), postes: l.postes, ...(Object.keys(l.offerts).length && { offerts: l.offerts }), ...(enTrop !== undefined && { enTrop }) });
  };
  for (const l of siens) {
    const plan = planDe(l.h!);
    const manque = (g: string): Poste[] => [...plan.values()].filter((p) => groupe(p.cle) === g && p.quantite - (l.postes[p.cle] ?? 0) > 0.01);
    let enTrop: number | undefined;
    for (const cle of Object.keys(l.postes)) {
      // Un autre sol dans une maison finie : gratuit, comme les sols du dehors, tant qu'ils ne sont pas un travail. Un escalier, une balustrade, eux, se paient.
      if (cle.startsWith('sols/') && !recetteHaute(cle) && !m.sim.ouvrages) {
        for (const p of surplus(l, cle) > 0.01 ? manque(groupe(cle)) : []) {
          const n = Math.min(surplus(l, cle), p.quantite - (l.postes[p.cle] ?? 0));
          if (n <= MINI) continue;
          oter(l, cle, n);
          ajouter(l.postes, p.cle, n);
          ajouter(l.offerts, p.cle, n);
        }
      }
      const q = surplus(l, cle);
      if (q <= 0.01) continue;
      const depuis = l.b?.enTrop ?? m.sim.pas;
      // L'ancien mur tient tant que le nouveau n'est pas monté.
      if (manque(groupe(cle)).length || !tropTard(m, depuis)) enTrop = depuis;
      else demolir(l, cle, q);
    }
    garder(l, centreDeGravite(contoursMonde(l.h!)), l.h!.pieces.map((p) => p.id), enTrop);
  }
  // Les maisons disparues : quelques heures pour changer d'avis, puis on démolit.
  for (const l of lots) {
    if (l.h) continue;
    const b = l.b!;
    if (ouvertes.has(b.id)) {
      garder(l, b, b.pieces, b.enTrop);
      continue;
    }
    const depuis = b.enTrop ?? m.sim.pas;
    if (tropTard(m, depuis)) for (const [cle, q] of Object.entries(l.postes)) demolir(l, cle, q);
    garder(l, b, b.pieces, depuis);
  }
  if (apres.length !== avant.length || apres.some((b, i) => b !== avant[i])) {
    m.sim.batis = apres;
    publier(m);
  }
  for (const c of [...m.sim.chantiers]) if (c.genre === 'maison') suspendre(m, c, !!maisonDe(m.etat, c.id) || ouvertes.has(c.id));
}
/**
 * Un chantier dont le plan a disparu : ce qu'on y avait apporté retombe aussitôt en tas, où chacun peut le prendre. L'avance attend quelques heures avant d'être
 * perdue : « Annuler » rend le chantier, et ce qui est retombé est à y rapporter, jamais compté deux fois.
 */
export function suspendre(m: Monde, c: Chantier, la: boolean): void {
  if (la) {
    if (c.absent === undefined) return;
    const { absent: _absent, ...reste } = c;
    remplacer(m.sim.chantiers, reste);
  } else if (c.absent === undefined) {
    remplacer(m.sim.chantiers, { ...c, apporte: {}, absent: m.sim.pas });
    for (const [r, q] of entrees(c.apporte)) poserASol(m, r, q, c.x, c.y);
  } else if (tropTard(m, c.absent)) abandonner(m, c);
}
/** Matériaux d'une unité d'un poste, retrouvés par sa clé. */
function materiauxDe(cle: string, id: string): Contenu {
  const k = hausseDuNom(id);
  const haut = recetteHaute(cle);
  if (cle === CLE_CREUSER) return {};
  if (haut) return fois(haut.materiaux, k);
  const [etape, poste, materiau] = cle.split('/') as [IdEtape, GenrePoste, string];
  try {
    const r = repartir(poste, materiau, recetteDe(poste, materiau).materiaux, niveauDuNom(id) !== 0).find((x) => x.etape === etape)?.materiaux ?? {};
    return k === 1 ? r : fois(r, k);
  } catch {
    return {}; // un matériau que le jeu ne connaît plus
  }
}

/** Place le chantier d'une maison à sa première étape inachevée ; sans plus rien à faire, le ferme. */
function situerEtape(m: Monde, c: Chantier): void {
  const h = maisonDe(m.etat, c.id)!;
  const bati = batiMaisonDe(m.etat, c.id);
  const etape = ETAPES_CHANTIER.find((e) => manques(h, bati, e.id).length)?.id;
  if (!etape) {
    retirer(m.sim.chantiers, c.id);
    for (const [r, q] of entrees(c.apporte)) poserASol(m, r, q, c.x, c.y);
    return;
  }
  const p = autour(m.etat, h, 0);
  if (etape !== c.etape || p.x !== c.x || p.y !== c.y) remplacer(m.sim.chantiers, { ...c, etape, fait: etape === c.etape ? c.fait : 0, ...p });
}

/** Un meuble sorti de la réserve y retournera tel qu'il est maintenant : sa couleur, sa taille, son dessin d'aujourd'hui, et non ceux du jour où il en est sorti. */
function tenirSorti(x: Objet, f: Fait): Fait {
  if (!f.sorti || x.genre !== 'meuble') return f;
  const sorti = sortiDe(x.o);
  return (Object.keys({ ...sorti, ...f.sorti }) as (keyof typeof sorti)[]).every((k) => sorti[k] === f.sorti![k]) ? f : { ...f, sorti };
}
function accorderObjets(m: Monde, demolir: boolean): void {
  accorderRanges(m);
  if (!m.sim.ouvrages) {
    recenserLesRangs(m);
    if (demolir) arracherLesRangs(m);
  }
  const { etat } = m;
  const faits: Fait[] = [];
  let change = false;
  const vus = new Set<string>();
  const enleves = new Set(m.sim.enleves);
  for (const x of toutesLesChoses(etat)) {
    const { id, type } = x.o;
    vus.add(id);
    const f = faitDe(etat, id);
    if (x.genre === 'trace' && type === RANG) {
      // Ce qui en est planté se lit dans la terre, pas ici : un vieux rang que l'on allonge a un chantier, lui aussi.
      const p = plantation(m, x.o);
      const c = m.sim.chantiers.find((k) => k.id === id);
      if (f) faits.push(f);
      else if (!p) { faits.push(enregistrer(etat, x, 1)); change = true; }
      if (p && !c) ajouterA(m.sim.chantiers, { ...nouveauChantier(id, 'trace', 'ouvrage', caseLibre(grilleDe(etat), p.ou, 4) ?? p.ou), type, mesure: p.mesure });
      else if (p && c!.mesure !== p.mesure) remplacer(m.sim.chantiers, { ...c!, mesure: p.mesure });
      else if (!p && c) abandonner(m, c);
      continue;
    }
    if (f) {
      const p = placeDe(etat, x);
      if (p.x !== f.x || p.y !== f.y || f.enTrop !== undefined) {
        change = true;
        const { enTrop: _enTrop, ...garde } = f;
        faits.push(tenirSorti(x, { ...garde, ...p }));
      } else {
        const g = tenirSorti(x, f);
        if (g !== f) change = true;
        faits.push(g);
      }
      continue;
    }
    const c = m.sim.chantiers.find((k) => k.id === id);
    // Commencé pour de bon ou pas encore touché ? Un lit revenu dans la caravane entre-temps vaut mieux qu'un lit à fabriquer.
    if (c?.etape === 'ouvrage' && type === LIT_CARAVANE && !c.fait && !entrees(c.apporte).length) {
      const monte = litDeCaravane(m, id);
      if (monte) {
        remplacer(m.sim.chantiers, { ...nouveauChantier(id, 'meuble', 'pose', monte), type, priorite: c.priorite });
        continue;
      }
    }
    if (c) {
      if (c.etape !== 'pose' && (x.genre === 'exterieur' || (x.genre === 'meuble' && !portable(type)))) {
        const p = placeDe(etat, x);
        if (p.x !== c.x || p.y !== c.y) remplacer(m.sim.chantiers, { ...c, ...p });
      }
      continue;
    }
    // Le lit de la caravane est déjà monté : on n'a qu'à le porter à sa place.
    const monte = x.genre === 'meuble' && type === LIT_CARAVANE ? litDeCaravane(m, id) : null;
    if (monte) {
      ajouterA(m.sim.chantiers, { ...nouveauChantier(id, 'meuble', 'pose', monte), type });
      continue;
    }
    if (!besoinObjet(x.genre, type, mesureDe(x))) {
      faits.push(enregistrer(etat, x, 1));
      change = true;
      continue;
    }
    ajouterA(m.sim.chantiers, { ...nouveauChantier(id, x.genre, 'ouvrage', atelier(m, x)), type, ...tarifNeuf(type), ...(mesureDe(x) !== 1 && { mesure: mesureDe(x) }) });
  }
  for (const f of m.sim.faits!) {
    if (vus.has(f.id)) continue;
    if (f.sorti) {
      if (remettreEnReserve(m, f)) change = true;
      else faits.push(f);
      continue;
    }
    if (!demolir) {
      faits.push(f);
      continue;
    }
    // Arraché à la main, un arbre ne rend rien, et l'on se souvient de lui : « Annuler » rend le même, avec son âge, et non une pousse. Jusqu'à la prochaine ouverture (`oublierLesDisparus`).
    if (faitDArbre(f) && !enleves.has(f.id)) {
      faits.push(f.enTrop === undefined ? { ...f, enTrop: m.sim.pas } : f);
      change ||= f.enTrop === undefined;
      continue;
    }
    const vegetal = f.type === RANG || f.genre === 'exterieur' && VEGETAL.has(ficheExterieur(f.type)?.categorie ?? '');
    const b = !vegetal && !enleves.has(f.id) && auTarif(besoinObjet(f.genre, f.type, f.mesure ?? 1), f.type, f.tarif);
    if (b && !(f.enTrop !== undefined && tropTard(m, f.enTrop))) {
      faits.push(f.enTrop === undefined ? { ...f, enTrop: m.sim.pas } : f);
      change ||= f.enTrop === undefined;
      continue;
    }
    change = true;
    if (b && !f.offert) rendre(m, b.materiaux, TAUX_DEMOLITION, f.x, f.y);
  }
  if (demolir) for (const c of [...m.sim.chantiers]) if (c.genre !== 'maison' && !auMetre(etat, c)) suspendre(m, c, vus.has(c.id));
  if (change) m.sim.faits = faits;
}
/** Où fabriquer un meuble que l'on portera : près du bois, sinon là où il ira. */
function atelier(m: Monde, x: Objet): Vec {
  const p = placeDe(m.etat, x);
  if (x.genre !== 'meuble' || !portable(x.o.type)) return p;
  let mieux: Vec | null = null;
  let d = Infinity;
  for (const s of m.sim.stocks) {
    if (s.genre === 'foyer' || (!s.baluchon && !quantite(s.contenu, 'bois'))) continue;
    const e = Math.hypot(s.x - p.x, s.y - p.y);
    if (e < d) [mieux, d] = [s, e];
  }
  const la = mieux && caseLibre(grilleDe(m.etat), { x: mieux.x + 1.5, y: mieux.y + 1 });
  // Ni sur un lit, ni contre un mur : le meuble y attendra d'être porté.
  return la ? (surUnMeubleOuUnMur(m.etat, grilleDe(m.etat), la) ? (ailleurs(m, la) ?? la) : la) : p;
}

// ───────────── L'ouvrage avance ─────────────

/** Heures d'ouvrage sur un chantier. Rend vrai quand on ne peut plus continuer : étape finie, ou plus de matériaux sur place. */
export function ouvrerChantier(m: Monde, id: string, heures: number, habilete: number): boolean {
  const c = m.sim.chantiers.find((x) => x.id === id);
  const b = c && besoinDe(m.etat, c);
  if (!c || !b) return true;
  if (auMetre(m.etat, c)) return ouvrerAuMetre(m, id, heures, habilete);
  const v = c.genre === 'maison' ? maisonDe(m.etat, c.id) : undefined;
  if (v && enFouille(c, v)) {
    // La terre s'ouvre carré par carré : ce qui est fait l'est pour de bon, et `fait` n'est que la part du carré entamé.
    const reste = Math.min(b.heures, c.fait + heures);
    const fait_ = piocher(m, v, reste, (r, q, p, etage) => poserASol(m, r, q, p.x, p.y, etage));
    remplacer(m.sim.chantiers, { ...c, fait: fait_, total: b.heures, soin: c.soin + heures * habilete, heures: c.heures + heures });
    accorderFouilles(m, () => batiMaisonDe(m.etat, c.id) ?? { id: v.id, pieces: v.pieces.map((p) => p.id), ...centreDeGravite(contoursMonde(v)), reperes: reperesDe(v), postes: {} });
    publier(m);
    const suite = m.sim.chantiers.find((x) => x.id === id)!;
    if (reste < b.heures - RIEN) return false;
    remplacer(m.sim.chantiers, { ...suite, fait: 0 });
    situerEtape(m, { ...suite, fait: 0 });
    return true;
  }
  const fait = Math.min(b.heures, c.fait + Math.min(heures, heuresPossibles(c, b)));
  const suivant: Chantier = { ...c, fait, total: b.heures, soin: c.soin + (fait - c.fait) * habilete, heures: c.heures + fait - c.fait };
  remplacer(m.sim.chantiers, suivant);
  if (fait < b.heures - RIEN) return heuresPossibles(suivant, b) <= RIEN;
  acheverEtape(m, suivant, b);
  return true;
}
function acheverEtape(m: Monde, c: Chantier, b: Besoin): void {
  let { apporte } = c;
  for (const [r, q] of entrees(b.materiaux)) {
    const pris = Math.min(q, quantite(apporte, r));
    noter(m, 'utilise', r, pris);
    apporte = changer(apporte, r, -pris);
  }
  if (c.genre === 'maison') {
    const h = maisonDe(m.etat, c.id)!;
    const bati = batiMaisonDe(m.etat, c.id) ?? { id: h.id, pieces: h.pieces.map((p) => p.id), ...centreDeGravite(contoursMonde(h)), reperes: reperesDe(h), postes: {} };
    const postes: Record<string, number> = { ...bati.postes };
    const offerts: Record<string, number> = { ...bati.offerts };
    const pieces: [string, number][] = [];
    for (const { p, c: n } of avecPieces(m.etat, h.id, manques(h, bati, c.etape))) {
      postes[p.cle] = p.quantite;
      if (n <= MINI) continue;
      // Démonté, cela rendra la pièce, et non des bûches.
      ajouter(offerts, p.cle, n);
      pieces.push([p.cle, n]);
    }
    m.sim.batis = [...m.sim.batis!.filter((x) => x.id !== h.id), { ...bati, postes, ...(Object.keys(offerts).length && { offerts }) }];
    publier(m);
    monter(m, h.id, pieces);
    const suivant = { ...c, apporte, fait: 0 };
    remplacer(m.sim.chantiers, suivant);
    return situerEtape(m, suivant);
  }
  for (const [r, q] of entrees(apporte)) poserASol(m, r, q, c.x, c.y);
  const x = objetDe(m.etat, c)!;
  const qualite = Math.max(0.1, Math.min(1, c.heures > 0 ? c.soin / c.heures : 1));
  if (c.type === RANG && x.genre === 'trace') {
    planterLeRang(m, x.o, c.mesure ?? 0);
    if (!m.sim.faits!.some((f) => f.id === c.id)) m.sim.faits = [...m.sim.faits!, enregistrer(m.etat, x, qualite)];
  } else if (c.genre === 'amelioration' && !c.vers) {
    // Le même objet, au palier suivant : son contenu et le choix de ses cases ne bougent pas.
    const type = c.type!;
    const changer_ = <T extends { id: string; type: string }>(l: readonly T[]): T[] => l.map((o) => (o.id === c.id ? { ...o, type } : o));
    m.etat = x.genre === 'meuble' ? { ...m.etat, meubles: changer_(m.etat.meubles) } : { ...m.etat, exterieurs: changer_(m.etat.exterieurs) };
    m.sim.faits = m.sim.faits!.map((f) => {
      if (f.id !== c.id) return f;
      // Sa finition d'avant ne reste que si elle est plus belle que celle du nouveau palier.
      const { finition, ...reste } = f;
      const garde = finition && MEUBLES[type] && FINITIONS[finition].niveau <= FINITIONS[finitionNeuve(type)].niveau ? undefined : finition;
      return { ...reste, type, qualite, ...(garde && { finition: garde }) };
    });
  } else if (c.genre === 'amelioration') {
    m.sim.faits = m.sim.faits!.map((f) => (f.id === c.id ? { ...f, finition: c.vers! } : f));
  } else if (c.etape === 'ouvrage' && x.genre === 'meuble' && portable(x.o.type)) {
    return remplacer(m.sim.chantiers, { ...c, etape: 'pose', fait: 0, apporte: {} });
  } else {
    const range = m.sim.ranges?.find((r) => r.id === c.id);
    // Un arbre mis en terre aujourd'hui : il part de la pousse (`src/modele/croissance.ts`).
    const f: Fait = { ...enregistrer(m.etat, x, qualite), ...(c.tarif && { tarif: c.tarif }), ...(estArbre(x) && { plante: instantDe(m.etat) }) };
    m.sim.faits = [...m.sim.faits!, range ? { ...faitDuRange(range, f), sorti: sortiDe(range) } : m.sim.caravane?.lits.includes(c.id) ? { ...f, qualite: 1, offert: true as const } : f];
    if (range) m.sim.ranges = m.sim.ranges!.filter((r) => r !== range);
  }
  retirer(m.sim.chantiers, c.id);
  publier(m);
}

const attendSonNiveau = (etat: EtatJeu, o: MeublePose): boolean => { const h = o.auNiveau && o.maisonId !== null ? maisonDe(etat, o.maisonId) : undefined; return !!h && !niveauPret(etat, h, o.auNiveau!); };
/** Pourquoi un meuble ne peut pas encore être mis en place. */
export function attenteDePose(etat: EtatJeu, c: Chantier): string | null {
  const x = c.genre === 'meuble' ? objetDe(etat, c) : null;
  if (x?.genre !== 'meuble' || x.o.maisonId === null || (c.etape !== 'pose' && portable(x.o.type))) return null;
  const h = maisonDe(etat, x.o.maisonId);
  if (h && !estCouverte(etat, h)) return 'Ce meuble attend que la maison ait un toit.';
  if (attendSonNiveau(etat, x.o)) return 'Ce meuble attend que l’étage soit bâti.';
  if (x.o.auNiveau) return null;
  return h && maisonDebout(etat, h) !== h && !pieceSous(etatDebout(etat), poseMonde(etat, x.o)) ? 'Ce meuble attend que la rallonge soit finie.' : null;
}

// ───────────── Est-ce à ma portée ? ─────────────

/** Un modèle du catalogue : poste de maison, meuble ou objet du dehors. */
export type Ouvrage = { genre: GenrePoste | 'meuble' | 'exterieur'; type: string };
/** `muret`, `poteaux` : le matériau de mur ; `trace` : l'objet tracé ; `portail` : la clôture qui le porte ; `chemin`, `pont` : le sol. */
export interface OuvrageAuMetre {
  genre: 'mur_libre' | 'muret' | 'poteaux' | 'trace' | 'portail' | 'chemin' | 'pont';
  type: string;
  /** Portail : son dessin. */
  modele?: number;
  /** Pont. */
  largeur?: number;
}
export interface Faisable {
  /** Quelqu'un d'ici sait le faire, et tout ce qu'il demande se trouve ou est déjà là. */
  possible: boolean;
  /** Une phrase si non. */
  raison?: string;
  /** Le modèle du même genre que l'on peut vraiment obtenir, à proposer d'un bouton. */
  alternative?: { genre: Ouvrage['genre']; type: string; nom: string };
  /** Il attend tout fait dans la caravane : pièces, mètres ou mètres carrés qui restent. À montrer avec `note`, sans prix. */
  caravane?: number;
  note?: string;
}
/** Ce qui vient d'un travail toujours offert : abattre, casser, cultiver. */
const TROUVES_AILLEURS: ReadonlySet<IdRessource> = new Set(['bois', 'pierre', 'ble', 'legumes', 'graines_plants', 'paille']);
/** Rien aujourd'hui, mais cela reviendra avec la belle saison. */
const horsSaison = (etat: EtatJeu, r: IdRessource): boolean => estGlanable(r) && !enSaisonDeRamasser(etat, r);
const AU_METRE: ReadonlySet<string> = new Set(['mur_libre', 'muret', 'poteaux', 'trace', 'portail', 'chemin', 'pont']);
const estOuvrageAuMetre = (o: Ouvrage | OuvrageAuMetre): o is OuvrageAuMetre => AU_METRE.has(o.genre);
const clesDe = ({ genre, type, modele = 0, largeur = 1 }: OuvrageAuMetre): string[] => {
  switch (genre) {
    case 'mur_libre': return [`mur/plein/${type}`];
    case 'muret': case 'poteaux': return [`mur/${genre}/${type}`];
    case 'trace': return [`trace/${type}`];
    case 'chemin': return [`sol/${type}`];
    case 'portail': return [clePortail(type, modele)];
    case 'pont': return clesPont(type, largeur);
  }
};
/** Un mètre, un mètre carré ou une pièce de cet ouvrage. */
function unAuMetre(o: OuvrageAuMetre): Besoin | null {
  const l = clesDe(o).flatMap((cle) => ouvrageDe(cle) ?? []);
  if (!l.length) return null;
  let materiaux: Contenu = {};
  for (const x of l) for (const [r, q] of entrees(x.materiaux)) materiaux = changer(materiaux, r, q);
  return { heures: l.reduce((s, x) => s + x.heures, 0), materiaux, metier: l[0]!.metier, niveau: Math.max(...l.map((x) => x.niveau)) };
}
/** Un mètre de cet ouvrage ; null : il est gratuit. Un rang de vigne se paie toujours (`IMMEDIATS`). */
const besoinAuMetreDe = (etat: EtatJeu, o: OuvrageAuMetre): Besoin | null => (etat.simulation?.ouvrages ? unAuMetre(o) : o.genre === 'trace' && o.type === RANG && etat.simulation && !etat.simulation.seulement ? besoinObjet('trace', o.type, 1) : null);
/** Le devis de ce qu'on est en train de tracer. `quantite` : mètres (mur, clôture, pont), mètres carrés (chemin) ou pièces (portail). Tout est à zéro tant que ces ouvrages sont gratuits. */
export function devisAuMetre(etat: EtatJeu, o: OuvrageAuMetre, quantite: number): DevisChantier {
  const b = besoinAuMetreDe(etat, o);
  if (!b) return { materiaux: [], heures: 0, jours: 0 };
  return devisDe(etat, fois(b.materiaux, quantite), b.heures * quantite);
}
export const devisDe = (etat: EtatJeu, voulu: Contenu, heures: number): DevisChantier => ({ materiaux: enLignes(voulu, voulu, disponible(etat)), heures, jours: heures / SANS_METIER.habilete / HEURES_BATIES_PAR_JOUR });
const besoinOuvrage = (etat: EtatJeu, o: Ouvrage | OuvrageAuMetre): Besoin | null => {
  if (estOuvrageAuMetre(o)) return besoinAuMetreDe(etat, o);
  if (o.genre === 'meuble' || o.genre === 'exterieur') return besoinObjet(o.genre, o.type, 1);
  const r = recetteDe(o.genre, o.type);
  return { heures: r.jours * HEURES_JOURNEE * RYTHME_MAISON, materiaux: r.materiaux, metier: r.metier, niveau: niveauDe(o.genre, o.type) };
};
/** Comment avoir un métier qui manque, quand il n'y a pas d'ouvrage plus simple. Sans les vrais outils, personne ne donne encore de leçon. */
export const avoirLeMetier = (etat: EtatJeu, metier: IdMetier): string => `engage-en un${etat.simulation?.outils ? `, ou prends sa leçon (${prixLecon(metier)} pièces)` : ''}`;
/** Pourquoi personne ici ne peut faire cet ouvrage : pas le métier, ou une matière que rien ne donne. */
export function obstacleDe(etat: EtatJeu, b: Pick<Besoin, 'materiaux' | 'metier' | 'niveau'>): { metier: IdMetier } | { ressource: IdRessource } | null {
  const sim = etat.simulation!;
  if (!sim.personnes.some((p) => p.statut !== 'libre' && saitFaire(p, b))) return { metier: b.metier };
  const la = [...sim.stocks.map((s) => s.contenu), ...sim.personnes.map((p) => p.porte)];
  const manque = entrees(b.materiaux).find(([r, q]) => q > MINI && !(TROUVES_AILLEURS.has(r) || r === 'planches' || trouverOu(etat, r) !== null || horsSaison(etat, r)) && !la.some((c) => quantite(c, r) > RIEN));
  return manque ? { ressource: manque[0] } : null;
}
/** Le modèle le plus simple du même genre que l'on sait faire ici : « des murs de bois », « Paillasse ». */
function simple(etat: EtatJeu, o: Ouvrage | OuvrageAuMetre): NonNullable<Faisable['alternative']> | null {
  if (estOuvrageAuMetre(o) || o.genre === 'exterieur') return null;
  const va = (type: string): boolean => type !== o.type && !obstacleDe(etat, besoinOuvrage(etat, { genre: o.genre, type })!);
  if (o.genre !== 'meuble') return va(MODELES_SIMPLES[o.genre]) ? { genre: o.genre, type: MODELES_SIMPLES[o.genre], nom: NOMS_SIMPLES[o.genre] } : null;
  const { categorie } = MEUBLES[o.type] ?? {};
  if (!categorie || SANS_EQUIVALENT.has(categorie)) return null;
  const l = Object.values(MEUBLES).filter((x) => x.categorie === categorie && besoinObjet('meuble', x.id, 1) && va(x.id)).sort((a, b) => a.niveau - b.niveau);
  return l[0] ? { genre: 'meuble', type: l[0].id, nom: `« ${l[0].nom} »` } : null;
}
/** Un miroir ne remplace pas une horloge. */
const SANS_EQUIVALENT: ReadonlySet<string> = new Set(['decor', 'tresor']);
/** Combien de ce modèle attend dans la caravane, tout fait : pièces, mètres ou mètres carrés. */
export function dansLaCaravane(etat: EtatJeu, o: Ouvrage | OuvrageAuMetre): number {
  const c = etat.simulation?.caravane;
  if (!c || etat.simulation!.seulement || estOuvrageAuMetre(o) || o.genre === 'exterieur') return 0;
  const la = resteDeCaravane(c);
  if (o.genre === 'meuble') return o.type === LIT_CARAVANE ? la.lit : 0;
  const s = pieceDe(`x/${o.genre}/${o.type}`);
  return s ? la[s] : 0;
}
const EN_CARAVANE = 'Dans ta caravane, déjà fait.';
/** À demander avant de poser, pour conseiller un modèle : rien n'est interdit, le chantier attendrait seulement. Toujours possible tant que bâtir est gratuit. */
export function faisable(etat: EtatJeu, o: Ouvrage | OuvrageAuMetre): Faisable {
  const { simulation: sim } = etat;
  if (!sim || sim.seulement) return { possible: true };
  const la = dansLaCaravane(etat, o);
  if (la >= 0.5) return { possible: true, caravane: la, note: EN_CARAVANE };
  const b = besoinOuvrage(etat, o);
  const x = b && obstacleDe(etat, b);
  if (!x) return { possible: true };
  const autre = simple(etat, o);
  const plutot = autre && `choisis plutôt ${autre.nom}`;
  const ou = 'ressource' in x ? ouTrouver(etat, x.ressource) : undefined;
  const raison = 'metier' in x ? `Il faut un ${nomMetier(x.metier)} pour cet ouvrage : ${plutot ? `seul, ${plutot}` : avoirLeMetier(etat, x.metier)}.`
    : pasIci(etat, x.ressource) ? `Il manque ${AVEC_ARTICLE[x.ressource]} : ${pasIci(etat, x.ressource)}${plutot ? `, ${plutot}` : ''}.` : estGlanable(x.ressource) ? `Tu n’as pas encore découvert où trouver ${AVEC_ARTICLE[x.ressource]} : ${OU_TROUVER[x.ressource]}.` : ou ? `Il manque ${AVEC_ARTICLE[x.ressource]} : ${ou}${plutot ? `, ou ${plutot}` : ''}.` : `Il manque ${AVEC_ARTICLE[x.ressource]}, et personne ne sait encore en faire ici${plutot ? ` : ${plutot}` : ''}.`;
  return { possible: false, raison, ...(autre && { alternative: autre }) };
}
/** Planches que l'on tire de deux bûches, ici et maintenant. */
export const planchesParSciage = (sim: Pick<NonNullable<EtatJeu['simulation']>, 'personnes'>): number => (sim.personnes.some((p) => p.statut !== 'libre' && p.metiers.menuisier !== undefined) ? SCIAGE.planches : SCIAGE.sansMetier);
/** Deux bûches au chevalet : ce qu'on en tire ici, et le temps qu'il y faut. */
export const tarifSciage = (etat: EtatJeu): { bois: number; planches: number; heures: number } => ({ bois: SCIAGE.bois, planches: planchesParSciage(etat.simulation!), heures: SCIAGE.heures });
const sciagePour = (etat: EtatJeu, planches: number): { planches: number; bois: number; jours: number } | null => {
  const n = planches - quantite(disponible(etat), 'planches');
  if (n <= MINI) return null;
  const fois_ = Math.ceil(n / planchesParSciage(etat.simulation!) - MINI);
  return { planches: n, bois: fois_ * SCIAGE.bois, jours: (fois_ * SCIAGE.heures) / SANS_METIER.habilete / HEURES_BATIES_PAR_JOUR };
};
export interface DevisOuvrage extends DevisChantier {
  /** Sur la quantité demandée, ce que la caravane donne : rien à payer, rien à fabriquer. */
  caravane: number;
  /** « Dans ta caravane, déjà fait. », si tout en vient. */
  note?: string;
  /** Planches qu'il devra scier, bûches qu'il y faut, jours qu'il y passera. */
  sciage?: { planches: number; bois: number; jours: number };
}
/** Le devis d'un modèle seul : une porte, un volet, un lit, un mètre de mur, un mètre carré de sol ou de toit. */
export function devisOuvrage(etat: EtatJeu, o: Ouvrage, quantite_ = 1): DevisOuvrage {
  const caravane = Math.min(quantite_, dansLaCaravane(etat, o));
  const b = !etat.simulation || etat.simulation.seulement ? null : besoinOuvrage(etat, o);
  const reste = quantite_ - caravane;
  const materiaux = b && reste > MINI ? fois(b.materiaux, reste) : {};
  const sciage = quantite(materiaux, 'planches') ? sciagePour(etat, quantite(materiaux, 'planches')) : null;
  return { ...devisDe(etat, materiaux, !b ? 0 : o.genre === 'meuble' && caravane ? HEURES_POSE : b.heures * (reste + caravane * MONTAGE)), caravane, ...(caravane > 0 && reste <= MINI && { note: EN_CARAVANE }), ...(sciage && { sciage }) };
}
/** Pour une maison : les postes qui restent à payer, ceux de la caravane déduits. */
export function postesManquants(etat: EtatJeu, h: PlanMaison): { poste: GenrePoste; type: string; q: number }[] {
  const pris = new Map(Object.entries(prendrait(etat, h)) as [string, number][]);
  const montes = etat.simulation?.caravane?.maisons.find((x) => x.id === h.id)?.montes ?? {};
  const vus = new Map<string, { poste: GenrePoste; type: string; q: number }>();
  for (const { p, q } of manques(h, batiMaisonDe(etat, h.id))) {
    const [, poste, type] = p.cle.split('/') as [string, GenrePoste, string];
    const s = pieceDe(p.cle);
    const paye = q - (s ? Math.min(q, Math.max(0, (pris.get(s) ?? 0) - (montes[p.cle] ?? 0))) : 0);
    const cle = `${poste}/${type}`;
    if (paye > 0.01) vus.set(cle, { poste, type, q: Math.max(paye, vus.get(cle)?.q ?? 0) });
  }
  return [...vus.values()];
}
export function devisDePoste(etat: EtatJeu, poste: GenrePoste, type: string, q: number): { materiaux: Contenu; sciage: ReturnType<typeof sciagePour> } {
  const materiaux = fois(recetteDe(poste, type).materiaux, q);
  const n = quantite(materiaux, 'planches');
  return { materiaux, sciage: n ? sciagePour(etat, n) : null };
}

export interface MaisonConseillee {
  /** Mètres, au milieu des murs. */
  l: number;
  h: number;
  mur: string;
  toit: string;
  sol: string;
  porte: string;
  fenetre: string;
  /** Combien de fenêtres. */
  fenetres: number;
  /** Types de meubles à y poser ensuite, dans l'ordre. */
  meubles: readonly string[];
  materiaux: LigneDevis[];
  /** Jours d'ouvrage pour une personne seule. */
  jours: number;
  /** À montrer tel quel. */
  phrase: string;
}
/** La première maison à proposer à un débutant : celle que porte la caravane tant qu'elle est entière, sinon une plus petite. */
export function maisonConseillee(etat: EtatJeu): MaisonConseillee {
  const c = etat.simulation?.caravane;
  const la = c && resteDeCaravane(c);
  const m = la && la.mur >= 2 * (MAISON_CARAVANE.l + MAISON_CARAVANE.h) && la.toit >= MAISON_CARAVANE.l * MAISON_CARAVANE.h ? MAISON_CARAVANE : PREMIERE_MAISON;
  const { l, h, mur, toit, sol, porte, fenetre, fenetres } = m;
  const postes: [GenrePoste, string, number][] = [['mur', mur, 2 * (l + h)], ['toit', toit, l * h], ['sol', sol, l * h], ['porte', porte, 1], ['fenetre', fenetre, fenetres]];
  let voulu: Contenu = {};
  let heures = 0;
  for (const [genre, type, q] of postes) {
    const s = pieceDe(`x/${genre}/${type}`);
    const pris = s && la ? Math.min(q, la[s]) : 0;
    const r = recetteDe(genre, type);
    for (const [x, n] of entrees(r.materiaux)) if (q - pris > MINI) voulu = changer(voulu, x, n * (q - pris));
    heures += r.jours * HEURES_JOURNEE * RYTHME_MAISON * (q - pris + pris * MONTAGE);
  }
  const jours = heures / SANS_METIER.habilete / HEURES_BATIES_PAR_JOUR;
  return { ...m, materiaux: enLignes(voulu, voulu, disponible(etat)), jours, phrase: m === MAISON_CARAVANE ? `Ta caravane porte une maison en pièces : ${l} mètres sur ${h}, une porte, deux fenêtres et un lit déjà monté. ${Math.ceil(jours)} jours pour la monter, où tu veux.` : `Pour commencer, une petite maison de ${l} mètres sur ${h}, en bois et en paille, avec une porte : ${Math.ceil(jours)} jours d’ouvrage. Tu l’agrandiras plus tard.` };
}

export interface DevisTrace extends DevisChantier {
  /** Pris dans la caravane, sans rien coûter. Vide : rien. */
  caravane: Partial<Omit<Pieces, 'lit'>>;
  /** « Pris dans la caravane : 14 m de mur, 12 m² de toit… En plus : 8 bûches. » */
  phrase: string;
}
/** Le devis d'une maison qu'on trace : ce que donne la caravane, et ce qu'il faut en plus. `materiaux` ne compte que le plus. */
export function devisTrace(etat: EtatJeu, plan: PlanMaison): DevisTrace {
  const pris = etat.simulation && !etat.simulation.seulement ? prendrait(etat, plan) : {};
  const siens = etat.simulation?.caravane?.maisons.find((x) => x.id === plan.id)?.montes ?? {};
  const liste = manques(plan, batiMaisonDe(etat, plan.id)).map(({ p, q }) => { const s = pieceDe(p.cle); return { p, q, c: s ? Math.min(q, Math.max(0, (pris[s] ?? 0) - (siens[p.cle] ?? 0))) : 0 }; });
  const { materiaux, heures } = additionner(liste);
  const lignes = enLignes(materiaux, materiaux, disponible(etat));
  const n = (x: number): string => (Math.round(x * 10) / 10).toLocaleString('fr-FR');
  const dits = [pris.mur && `${n(pris.mur)} m de mur`, pris.plancher && `${n(pris.plancher)} m² de plancher`, pris.toit && `${n(pris.toit)} m² de toit`, pris.porte && 'la porte', pris.fenetre && (pris.fenetre > 1 ? `${pris.fenetre} fenêtres` : 'une fenêtre')].filter((x): x is string => !!x);
  const plus = lignes.filter((x) => x.voulu > 0.01).map((x) => quantiteEnClair(x.ressource, Math.ceil(x.voulu - 1e-6)));
  return { materiaux: lignes, heures, jours: heures / SANS_METIER.habilete / HEURES_BATIES_PAR_JOUR, caravane: pris, phrase: [dits.length ? `Pris dans la caravane : ${dits.join(', ')}.` : '', plus.length ? `${dits.length ? 'En plus' : 'Il faut'} : ${plus.join(', ')}.` : ''].filter(Boolean).join(' ') };
}

// ───────────── Ce qui reste à apporter ─────────────

export interface LigneDevis {
  ressource: IdRessource;
  /** Pour tout l'ouvrage, déjà bâti compris. */
  voulu: number;
  /** Encore à porter au chantier : ni bâti, ni sur place. */
  reste: number;
  /** Ce qu'on en a, hors des feux. */
  enReserve: number;
  /** Ce qu'il faut encore trouver. */
  manque: number;
}
export interface DevisChantier {
  materiaux: LigneDevis[];
  /** Heures d'ouvrage qui restent, et jours qu'il y faudrait à une personne sans métier, marche et repas compris. */
  heures: number;
  jours: number;
}
/** Ce que l'on a et qui peut servir : réserves, tas, et ce que les gens portent. Pas le bois posé près des feux. */
export function disponible(etat: EtatJeu): Contenu {
  const sim = etat.simulation;
  if (!sim) return {};
  const range = enReserveGarde([sim.stocks, version(sim.stocks)], () => cumuler({}, sim.stocks.filter((s) => s.genre !== 'foyer').map((s) => s.contenu)));
  return disponibleGarde([range, portesDe(sim.personnes)], () => cumuler(range, sim.personnes.map((p) => p.porte)));
}
let portes: readonly Contenu[] = [];
/** Ce que chacun a dans les bras. La même liste tant que personne n'a rien pris ni posé : à chaque minute, tout le monde change, mais pas cela. */
function portesDe(personnes: readonly Pick<Personne, 'porte'>[]): readonly Contenu[] {
  if (portes.length !== personnes.length || personnes.some((p, i) => p.porte !== portes[i])) portes = personnes.map((p) => p.porte);
  return portes;
}
const enReserveGarde = memoire<Contenu>();
const disponibleGarde = memoire<Contenu>();
/** Ajoute ces contenus au premier, qui reste intact : le même compte que `changer` l'un après l'autre, sans une copie à chaque fois. */
function cumuler(debut: Contenu, contenus: readonly Contenu[]): Contenu {
  const c: { -readonly [K in keyof Contenu]: Contenu[K] } = { ...debut };
  for (const x of contenus) for (const cle in x) {
    const r = cle as IdRessource;
    const q = x[r]!;
    const reste = quantite(c, r) + q;
    if (reste < -1e-6) throw new Error(`Quantité négative de ${r}`);
    if (reste > RIEN) c[r] = reste;
    else delete c[r];
  }
  return c;
}
/** Tout ce que demande encore un chantier, étapes à venir comprises. `jusqua` : pour une maison, s'arrêter après cette étape. */
const resteDuChantier = (etat: EtatJeu, c: Chantier, jusqua?: IdEtape): { reste: Contenu; voulu: Contenu; heures: number } => restes(c, [jusqua, ...bati(etat)], () => calculerReste(etat, c, jusqua));
/** Tout ce qu'il faut encore y apporter, jusqu'au bout, ce qui est livré déduit. */
export const resteAApporter = (etat: EtatJeu, c: Chantier): Contenu => resteDuChantier(etat, c).reste;
const restes = memoireDe<Chantier, { reste: Contenu; voulu: Contenu; heures: number }>();
function calculerReste(etat: EtatJeu, c: Chantier, jusqua?: IdEtape): { reste: Contenu; voulu: Contenu; heures: number } {
  const h = c.genre === 'maison' ? maisonDe(etat, c.id) : undefined;
  let voulu: Contenu;
  let faire: Contenu;
  let heures: number;
  if (h) {
    const fin = jusqua ? ETAPES_CHANTIER.findIndex((e) => e.id === jusqua) : Infinity;
    const suite = avecPieces(etat, h.id, manques(h, batiMaisonDe(etat, c.id))).filter(({ p }) => ETAPES_CHANTIER.findIndex((e) => e.id === p.etape) <= fin);
    ({ materiaux: faire, heures } = additionner(suite));
    const siens = etat.simulation?.caravane?.maisons.find((x) => x.id === h.id)?.pris;
    voulu = additionner([...planDe(h).values()].map((p) => ({ p, q: p.quantite, c: Math.min(p.quantite, ((s) => (s && siens?.[s]) || 0)(pieceDe(p.cle))) }))).materiaux;
  } else {
    const b = besoinDe(etat, c);
    faire = b?.materiaux ?? {};
    voulu = auMetre(etat, c) ? totalAuMetre(etat, c).materiaux : faire;
    heures = b?.heures ?? 0;
  }
  const reste = Object.fromEntries(entrees(faire).map(([r, q]) => [r, Math.max(0, q - quantite(c.apporte, r))]));
  return { reste, voulu, heures: Math.max(0, heures - c.fait) };
}
const enLignes = (voulu: Contenu, reste: Contenu, la: Contenu): LigneDevis[] =>
  entrees(voulu).map(([ressource, q]) => {
    const a = quantite(reste, ressource);
    const enReserve = quantite(la, ressource);
    return { ressource, voulu: q, reste: a, enReserve, manque: Math.max(0, a - enReserve) };
  });
/** Le devis d'un chantier en cours, ce qui est livré et bâti déduit ; null si rien n'est en chantier. */
export function devisChantier(etat: EtatJeu, id: string): DevisChantier | null {
  const c = etat.simulation?.chantiers.find((x) => x.id === id);
  if (!c) return null;
  const { reste, voulu, heures } = resteDuChantier(etat, c);
  return { materiaux: enLignes(voulu, reste, disponible(etat)), heures, jours: heures / SANS_METIER.habilete / HEURES_BATIES_PAR_JOUR };
}
/** Tout ce qu'il manque pour finir TOUS les chantiers, le plus gros d'abord. Une bûche n'y est promise qu'une fois. */
export function manqueEnTout(etat: EtatJeu): LigneDevis[] {
  let reste: Contenu = {};
  for (const c of etat.simulation?.chantiers ?? []) for (const [r, q] of entrees(resteDuChantier(etat, c).reste)) if (q > MINI) reste = changer(reste, r, q);
  // Les planches se scient : ce sont des bûches qu'il faut trouver.
  const sciage = etat.simulation && quantite(reste, 'planches') ? sciagePour(etat, quantite(reste, 'planches')) : null;
  if (sciage) reste = changer(reste, 'bois', sciage.bois);
  return enLignes(reste, reste, disponible(etat)).sort((a, b) => b.manque - a.manque);
}
/** Ce qui manque pour aller jusqu'à une étape (le toit, avant l'hiver), en clair : « 30 bûches et 22 bottes de paille ». Vide : tout est là. */
/** Chaque heure : ce chantier a-t-il avancé ? */
export function noterAvancees(m: Monde): void {
  const avant = m.sim.avancees ?? {};
  const l = m.sim.chantiers.map((c) => {
    const ou = `${c.etape} ${c.fait.toFixed(2)} ${entrees(c.apporte).reduce((n, [, q]) => n + q, 0).toFixed(1)}`;
    const vu = avant[c.id];
    return [c.id, vu?.ou === ou ? vu : { ou, pas: m.sim.pas }] as const;
  });
  if (l.length !== Object.keys(avant).length || l.some(([id, x]) => avant[id] !== x)) m.sim.avancees = Object.fromEntries(l);
}
/** Ces chantiers n'avancent plus depuis un jour entier alors qu'on a de quoi, et que quelqu'un ne fait rien ou n'y arrive pas. */
export function chantiersArretes(m: Monde, raison: (cle: string) => string | null): { id: string; x: number; y: number; phrase: string }[] {
  return m.sim.chantiers.flatMap((c) => {
    const vu = m.sim.avancees?.[c.id];
    if (!vu || m.sim.pas - vu.pas < MINUTES_JOUR || c.priorite < 2 || manquePour(m.etat, c, c.etape).length) return [];
    const motif = [`a:${c.id}`, `c:${c.id}`].map((k) => ((m.sim.inaccessibles[k] ?? 0) > m.sim.pas ? PHRASES_MOTIF[m.sim.motifs?.[k] ?? 'murs'] : null)).find((x) => x);
    const libre = m.sim.personnes.some((p) => p.statut !== 'libre' && (p.activite.genre === 'oisif' || p.activite.genre === 'vaquer'));
    if (!motif && (!libre || raison(`a:${c.id}`) || raison(`c:${c.id}`))) return [];
    return [{ id: c.id, x: c.x, y: c.y, phrase: `Ce chantier n’avance plus depuis un jour, et tu as pourtant de quoi. ${motif ?? 'Mets-le en priorité pour qu’on s’y remette.'}` }];
  });
}
export function manquePour(etat: EtatJeu, c: Chantier, jusqua?: IdEtape): { ressource: IdRessource; manque: number; /** Tout ce qu'il faut encore y apporter, ce manque compris. */ faut: number }[] {
  const la = disponible(etat);
  return entrees(resteDuChantier(etat, c, jusqua).reste).flatMap(([ressource, q]) => {
    const manque = Math.ceil(q - quantite(la, ressource) - 1e-6);
    return manque > 0 ? [{ ressource, manque, faut: Math.max(manque, Math.ceil(q - 1e-6)) }] : [];
  }).sort((a, b) => b.manque - a.manque);
}

/** Un meuble peut-il recevoir cette finition ? Une phrase si non. */
export function fauteAmelioration(etat: EtatJeu, meuble: MeublePose | undefined, vers: IdFinition): string | null {
  if (!meuble) return 'Ce meuble n’existe plus.';
  if (!estFait(etat, meuble.id)) return 'Ce meuble n’est pas encore fait.';
  if (MEUBLES[meuble.type]!.finitionVisible === false || recetteMeuble(meuble.type).ouvrage === undefined) return 'Ce meuble ne s’améliore pas.';
  try {
    coutAmelioration(meuble.type, finitionDe(etat, meuble), vers);
    return null;
  } catch {
    return 'Ce meuble a déjà cette finition, ou mieux.';
  }
}
/** Heures en tout et faites, étape par étape : pour montrer l'avancement. */
export const resteDe = (etat: EtatJeu, c: Chantier): { etape: IdEtape; total: number; fait: number }[] => {
  const b = besoinDe(etat, c);
  if (!b) return [];
  if (auMetre(etat, c)) return ((total) => [{ etape: c.etape, total, fait: Math.max(0, Math.min(total, total - b.heures + c.fait)) }])(totalAuMetre(etat, c).heures);
  if (c.genre !== 'maison') return [{ etape: c.etape, total: b.heures, fait: c.fait }];
  return heuresMaison(etat, maisonDe(etat, c.id)!, c);
};
/** Heures d'une étape que `h` demande en plus de ce qu'il y a, poste par poste. */
export const heuresEnPlus = (h: PlanMaison, etape: EtapeMaison, la: (cle: string) => number): number =>
  [...planDe(h).values()].reduce((s, p) => s + (p.etape === etape ? p.heures * Math.max(0, p.quantite - la(p.cle)) : 0), 0);
/** Les dix étapes d'une maison, toujours toutes : sans fenêtre, celle des fenêtres demande zéro heure. `c` : son chantier. */
export function heuresMaison(etat: EtatJeu, h: PlanMaison, c: Chantier): { etape: EtapeMaison; total: number; fait: number }[] {
  const bati = batiMaisonDe(etat, h.id);
  return ETAPES_CHANTIER.map(({ id: etape }) => {
    const postes = [...planDe(h).values()].filter((p) => p.etape === etape);
    // Ce qui est monté compte au temps du montage, ce qui est bâti au temps du chantier.
    const montes = etat.simulation?.caravane?.maisons.find((x) => x.id === h.id)?.montes ?? {};
    const deja = postes.reduce((s, p) => { const q = Math.min(p.quantite, bati?.postes[p.cle] ?? 0); return s + heuresPour(p, q, Math.min(q, montes[p.cle] ?? 0)); }, 0);
    const total = deja + additionner(avecPieces(etat, h.id, manques(h, bati, etape))).heures;
    const fait = deja + (etape === c.etape ? c.fait : 0);
    return { etape, total, fait: Math.min(total, fait) };
  });
}
