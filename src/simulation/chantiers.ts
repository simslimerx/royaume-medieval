import { finitionNeuve, coutAmelioration, coutExterieur, coutMeuble, devisMaison, recettePoste, recetteExterieur, recetteMeuble } from '../economie';
import { ficheExterieur } from '../donnees/exterieur';
import { FINITIONS, type IdFinition } from '../donnees/finitions';
import { MURS, SOLS, TOITS } from '../donnees/materiaux';
import { METIERS, type IdMetier } from '../donnees/metiers';
import { MEUBLES } from '../donnees/meubles';
import { OUVERTURES } from '../donnees/ouvertures';
import { TAUX_DEMOLITION } from '../donnees/recettes';
import type { IdRessource } from '../donnees/ressources';
import type { EtatJeu, ExterieurPose, MeublePose, TracePose } from '../jeu/contrat';
import { type PlanMaison, contoursMonde, poseMonde, tailleMeuble } from '../modele';
import { centreDeGravite } from '../modele/geometrie';
import { rayonGenant, segmentsTrace } from '../modele/regles';
import type { Vec } from '../rendu/contrat';
import { batiMaisonDe, estCouverte, estFait, faitDe } from './bati';
import type { BatiMaison, Chantier, Contenu, EtapeMaison, Fait, IdEtape, Personne } from './contrat';
import { ABRIS, BOIS_CHARPENTE, ETAPES_CHANTIER, HEURES_POSE, PART_CHARPENTE, PART_FONDATIONS, type PhaseMaison, SANS_METIER } from './donnees/chantiers';
import { HEURES_JOURNEE } from './donnees/travaux';
import { caseLibre, coutEn, grilleDe } from './grille';
import { type Monde, RIEN, changer, entrees, noter, publier, quantite, remplacer, retirer } from './monde';
import { poserASol } from './stocks';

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

type GenrePoste = 'mur' | 'cloison' | 'sol' | 'toit' | 'porte' | 'fenetre';
/** Partage la recette d'un poste du devis entre les dix étapes du chantier. */
const repartir = (poste: GenrePoste, materiau: string, r: Contenu): { etape: IdEtape; materiaux: Contenu; part: number }[] =>
  parPhase(poste, materiau, r).flatMap(({ phase, materiaux, part }): { etape: IdEtape; materiaux: Contenu; part: number }[] => {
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
  for (const d of devisMaison(maison).postes) {
    if (!(d.quantite > MINI)) continue;
    const r = recettePoste(d.poste, d.materiau);
    for (const { etape, materiaux, part } of repartir(d.poste, d.materiau, r.materiaux)) {
      const cle = `${etape}/${d.poste}/${d.materiau}`;
      p.set(cle, { cle, etape, quantite: d.quantite, materiaux, heures: r.jours * HEURES_JOURNEE * part, metier: r.metier, niveau: niveauDe(d.poste, d.materiau) });
    }
  }
  plans.set(maison, p);
  return p;
}
/** Ce qui manque encore à une étape (toutes, si `etape` est absente). */
const manques = (maison: PlanMaison, bati: BatiMaison | undefined, etape?: IdEtape): { p: Poste; q: number }[] =>
  [...planDe(maison).values()].flatMap((p) => {
    const q = p.quantite - (bati?.postes[p.cle] ?? 0);
    return q > 0.01 && (!etape || p.etape === etape) ? [{ p, q }] : [];
  });

// ───────────── Ce que demande l'étape en cours ─────────────

export interface Besoin {
  heures: number;
  materiaux: Contenu;
  metier: IdMetier;
  /** Niveau de richesse de l'ouvrage : sans le métier, on s'arrête aux plus simples. */
  niveau: number;
}
const additionner = (liste: readonly { p: Poste; q: number }[]): Besoin => {
  let materiaux: Contenu = {};
  let heures = 0;
  let mieux = -1;
  let metier: IdMetier = 'paysan';
  let niveau = 1;
  for (const { p, q } of liste) {
    for (const [r, n] of entrees(p.materiaux)) materiaux = changer(materiaux, r, n * q);
    heures += p.heures * q;
    niveau = Math.max(niveau, p.niveau);
    if (p.heures * q > mieux) [mieux, metier] = [p.heures * q, p.metier];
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
  try {
    if (genre === 'meuble') {
      const r = recetteMeuble(type);
      const c = r.par === 'metre_carre' ? coutMeuble(type, { l: mesure, h: 1 }) : coutMeuble(type);
      return { heures: c.jours * HEURES_JOURNEE, materiaux: c.materiaux, metier: r.metier, niveau: MEUBLES[type]!.niveau };
    }
    const r = recetteExterieur(type);
    const c = coutExterieur(type, mesure);
    return { heures: c.jours * HEURES_JOURNEE, materiaux: c.materiaux, metier: r.metier, niveau: ficheExterieur(type)?.niveau ?? 1 };
  } catch {
    const r = Object.hasOwn(ABRIS, type) ? ABRIS[type]!.recette : null;
    return r && { heures: r.jours * HEURES_JOURNEE, materiaux: r.materiaux, metier: r.metier, niveau: 1 };
  }
}
/** Les index par identifiant, gardés tant que la liste ne change pas. */
const index = new WeakMap<readonly { id: string }[], Map<string, unknown>>();
function trouver<T extends { id: string }>(liste: readonly T[], id: string): T | undefined {
  let r = index.get(liste);
  if (!r) index.set(liste, (r = new Map(liste.map((x) => [x.id, x]))));
  return r.get(id) as T | undefined;
}
function objetDe(etat: EtatJeu, c: Pick<Chantier, 'id' | 'genre'>): Objet | null {
  const de = <G extends Fait['genre']>(genre: G, o: unknown): Objet | null => (o ? ({ genre, o } as Objet) : null);
  return c.genre === 'exterieur' ? de('exterieur', trouver(etat.exterieurs, c.id)) : c.genre === 'trace' ? de('trace', trouver(etat.traces, c.id)) : de('meuble', trouver(etat.meubles, c.id));
}
const maisonDe = (etat: EtatJeu, id: string): PlanMaison | undefined => trouver(etat.maisons, id);

/** Ce que demande l'étape en cours d'un chantier ; null si la chose n'existe plus. */
export function besoinDe(etat: EtatJeu, c: Chantier): Besoin | null {
  if (c.genre === 'maison') {
    const h = maisonDe(etat, c.id);
    return h ? additionner(manques(h, batiMaisonDe(etat, c.id), c.etape)) : null;
  }
  const x = objetDe(etat, c);
  if (!x) return null;
  if (c.etape === 'pose') return { heures: HEURES_POSE, materiaux: {}, metier: 'paysan', niveau: 1 };
  if (c.genre !== 'amelioration') return besoinObjet(x.genre, x.o.type, mesureDe(x));
  const k = coutAmelioration(x.o.type, finitionDe(etat, x.o as MeublePose), c.vers!);
  return { heures: k.jours * HEURES_JOURNEE, materiaux: k.materiaux, metier: 'menuisier', niveau: FINITIONS[c.vers!].niveau };
}
/** La phase de l'étape en cours a-t-elle déjà commencé (fondations après les piquets, murs après leur première moitié) ? */
export function phaseEntamee(c: Chantier): boolean {
  const i = ETAPES_CHANTIER.findIndex((e) => e.id === c.etape);
  return i > 0 && ETAPES_CHANTIER[i - 1]!.phase === ETAPES_CHANTIER[i]!.phase;
}
/** Ce qu'il faut porter : pour l'étape en cours, et d'avance pour le reste de la même phase (les deux moitiés d'un mur en un voyage). */
export function materiauxAttendus(etat: EtatJeu, c: Chantier): Contenu {
  const h = c.genre === 'maison' ? maisonDe(etat, c.id) : undefined;
  if (!h) return besoinDe(etat, c)?.materiaux ?? {};
  const i = ETAPES_CHANTIER.findIndex((e) => e.id === c.etape);
  const suite = new Set<IdEtape>(ETAPES_CHANTIER.filter((e, k) => k >= i && e.phase === ETAPES_CHANTIER[i]?.phase).map((e) => e.id));
  return additionner(manques(h, batiMaisonDe(etat, c.id)).filter(({ p }) => suite.has(p.etape))).materiaux;
}
export const finitionDe = (etat: EtatJeu, m: Pick<MeublePose, 'id' | 'type'>): IdFinition => faitDe(etat, m.id)?.finition ?? finitionNeuve(m.type);

/** Part des matériaux de l'étape qui est déjà sur place, 0..1. */
export const partApportee = (c: Chantier, b: Besoin): number => Math.min(1, ...entrees(b.materiaux).map(([r, q]) => (q > MINI ? quantite(c.apporte, r) / q : 1)));
/** Heures d'ouvrage possibles avec ce qui est sur place. */
export const heuresPossibles = (c: Chantier, b: Besoin): number => Math.max(0, partApportee(c, b) * b.heures - c.fait);

/** Peut-elle faire cet ouvrage ? Avec le métier, toujours ; sans lui, seulement les plus simples. */
export const saitFaire = (p: Personne, b: Pick<Besoin, 'metier' | 'niveau'>): boolean => p.metiers[b.metier] !== undefined || b.niveau <= SANS_METIER.niveau;
export const nomMetier = (id: IdMetier): string => METIERS[id].nom;

// ───────────── Où l'on travaille ─────────────

/** Se fait sur place : on ne porte pas un foyer. */
const SUR_PLACE: ReadonlySet<string> = new Set(['cuisson']);
const portable = (type: string): boolean => !SUR_PLACE.has(MEUBLES[type]!.categorie);

/** Tour de la maison, un pas en dehors des murs. */
function autour(etat: EtatJeu, maison: PlanMaison, part: number): Vec {
  const g = grilleDe(etat);
  const centre = centreDeGravite(contoursMonde(maison));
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
  const dehors = pts.filter((p) => coutEn(g, p) > 0 && !contoursMonde(maison).some((c) => estDedans(c, p)));
  const p = dehors[Math.min(dehors.length - 1, Math.floor(part * dehors.length))];
  return p ? { x: p.x, y: p.y } : centre;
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
/** Où se tenir pour l'étape en cours, et à quelle distance. */
export function posteDeTravail(etat: EtatJeu, c: Chantier, b: Besoin): { x: number; y: number; portee: number } {
  const part = b.heures > 0 ? Math.min(0.999, c.fait / b.heures) : 0;
  if (c.genre === 'maison') {
    const h = maisonDe(etat, c.id)!;
    if (c.etape === 'sols') return { ...centreDeGravite([contoursMonde(h)[Math.floor(part * h.pieces.length)]!]), portee: 1.2 };
    return { ...autour(etat, h, part), portee: 1.3 };
  }
  const x = objetDe(etat, c)!;
  if (c.etape === 'pose' || c.genre === 'amelioration' || (x.genre === 'meuble' && !portable(x.o.type))) {
    const p = poseMonde(etat, x.o as MeublePose);
    const t = tailleMeuble(x.o as MeublePose);
    return { x: p.x, y: p.y, portee: Math.hypot(t.l, t.h) / 2 + 1 };
  }
  if (x.genre === 'exterieur') return { x: x.o.x, y: x.o.y, portee: rayonGenant(x.o) + 1.1 };
  if (x.genre === 'trace' && !x.o.ponts?.length) {
    const p = x.o.trace[Math.floor(part * x.o.trace.length)]!;
    if (coutEn(grilleDe(etat), p) > 0) return { x: p.x, y: p.y, portee: 2 };
  }
  return { x: c.x, y: c.y, portee: 1.5 };
}

// ───────────── Accorder le voulu et le fait ─────────────

/** Rend une part des matériaux à terre. */
function rendre(m: Monde, materiaux: Contenu, part: number, x: number, y: number): void {
  for (const [r, q] of entrees(materiaux)) {
    noter(m, 'rendu', r, q * part);
    poserASol(m, r, q * part, x, y);
  }
}
/** Un arbre ou des fleurs arrachés ne rendent rien. */
const VEGETAL: ReadonlySet<string> = new Set(['arbre', 'vegetation', 'fleurs']);

/** Arrête un chantier : ce qui n'est pas employé revient entier, ce qui l'est rend la moitié. */
function abandonner(m: Monde, c: Chantier): void {
  retirer(m.sim.chantiers, c.id);
  const part = c.total > 0 ? Math.min(1, c.fait / c.total) : 0;
  for (const [r, q] of entrees(c.apporte)) {
    const perdu = q * part * (1 - TAUX_DEMOLITION);
    noter(m, 'utilise', r, perdu);
    poserASol(m, r, q - perdu, c.x, c.y);
  }
  // Un meuble fait mais pas encore posé avait employé toute sa recette.
  if (c.etape === 'pose' && c.type) rendre(m, besoinObjet('meuble', c.type, c.mesure ?? 1)?.materiaux ?? {}, TAUX_DEMOLITION, c.x, c.y);
}

let reglee: { etat: Pick<EtatJeu, 'maisons' | 'meubles' | 'exterieurs' | 'traces'>; faits: unknown; batis: unknown } | null = null;

const memes = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((x, i) => x === b[i]);
export const nouveauChantier = (id: string, genre: Chantier['genre'], etape: IdEtape, p: Vec): Chantier => ({ id, genre, etape, fait: 0, apporte: {}, priorite: 2, total: 0, x: p.x, y: p.y, soin: 0, heures: 0 });

function toutesLesChoses(etat: EtatJeu): Objet[] {
  return [
    ...etat.meubles.map((o): Objet => ({ genre: 'meuble', o })),
    ...etat.exterieurs.map((o): Objet => ({ genre: 'exterieur', o })),
    ...etat.traces.map((o): Objet => ({ genre: 'trace', o })),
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
const batiEntier = (h: PlanMaison): BatiMaison => ({ id: h.id, pieces: h.pieces.map((p) => p.id), ...centreDeGravite(contoursMonde(h)), postes: Object.fromEntries([...planDe(h).values()].map((p) => [p.cle, p.quantite])) });

/** Tout ce qui est posé existe : au début d'une partie, et pour une partie d'avant les chantiers. */
export function toutEstFait(m: Monde): void {
  m.sim.faits = toutesLesChoses(m.etat).map((x) => enregistrer(m.etat, x, 1));
  m.sim.batis = m.etat.maisons.map(batiEntier);
  for (const c of [...m.sim.chantiers]) abandonner(m, c);
  publier(m);
}

/**
 * Compare le plan du joueur et ce qui est bâti. `demolir` : seulement quand le temps passe. Sinon, les nouveaux chantiers s'ouvrent,
 * mais rien n'est démoli : le joueur peut encore annuler.
 */
export function accorderChantiers(m: Monde, demolir = true): void {
  if (!m.sim.faits || !m.sim.batis) toutEstFait(m);
  const { maisons, meubles, exterieurs, traces } = m.etat;
  const r = reglee;
  if (r && r.etat.maisons === maisons && r.etat.meubles === meubles && r.etat.exterieurs === exterieurs && r.etat.traces === traces && r.faits === m.sim.faits && r.batis === m.sim.batis) return;
  if (demolir) accorderMaisons(m);
  for (const h of maisons) {
    if (m.sim.chantiers.some((c) => c.id === h.id) || !manques(h, batiMaisonDe(m.etat, h.id)).length) continue;
    m.sim.chantiers.push(nouveauChantier(h.id, 'maison', 'piquets', autour(m.etat, h, 0)));
  }
  accorderObjets(m, demolir);
  if (m.etat.simulation!.faits !== m.sim.faits || m.etat.simulation!.batis !== m.sim.batis) publier(m);
  // Une étape sans plus rien à faire passe à la suivante.
  for (const c of [...m.sim.chantiers]) if (c.genre === 'maison' && maisonDe(m.etat, c.id)) situerEtape(m, c);
  if (demolir) reglee = { etat: { maisons, meubles, exterieurs, traces }, faits: m.sim.faits, batis: m.sim.batis };
}

function accorderMaisons(m: Monde): void {
  const { maisons } = m.etat;
  const avant = m.sim.batis!;
  const surplus = avant.map((b) => {
    const h = maisonDe(m.etat, b.id);
    const plan = h && planDe(h);
    const reste: Record<string, number> = {};
    for (const [cle, q] of Object.entries(b.postes)) {
      const trop = q - (plan?.get(cle)?.quantite ?? 0);
      if (trop > 0.01) reste[cle] = trop;
    }
    return { b, reste, pieces: new Set(b.pieces) };
  });
  const apres: BatiMaison[] = [];
  for (const h of maisons) {
    const b = avant.find((x) => x.id === h.id);
    const postes: Record<string, number> = { ...b?.postes };
    for (const [cle, q] of Object.entries(surplus.find((s) => s.b === b)?.reste ?? {})) {
      postes[cle] = postes[cle]! - q;
      if (postes[cle]! <= MINI) delete postes[cle];
    }
    const pieces = h.pieces.map((p) => p.id);
    // Maisons réunies ou coupées : les murs des pièces qui ont changé de maison y sont déjà bâtis.
    for (const s of surplus) {
      if (s.b === b || !pieces.some((p) => s.pieces.has(p))) continue;
      for (const p of planDe(h).values()) {
        const pris = Math.min(s.reste[p.cle] ?? 0, p.quantite - (postes[p.cle] ?? 0));
        if (pris <= MINI) continue;
        postes[p.cle] = (postes[p.cle] ?? 0) + pris;
        s.reste[p.cle] = s.reste[p.cle]! - pris;
      }
    }
    if (!Object.keys(postes).length) continue;
    const c = centreDeGravite(contoursMonde(h));
    const meme = b && b.x === c.x && b.y === c.y && memes(b.pieces, pieces) && Object.keys(postes).length === Object.keys(b.postes).length && Object.entries(postes).every(([k, q]) => b.postes[k] === q);
    apres.push(meme ? b : { id: h.id, pieces, ...c, postes });
  }
  // Ce qui reste en trop est démoli.
  for (const { b, reste } of surplus) for (const [cle, q] of Object.entries(reste)) if (q > 0.01) rendre(m, fois(materiauxDe(cle), q), TAUX_DEMOLITION, b.x, b.y);
  if (apres.length !== avant.length || apres.some((b, i) => b !== avant[i])) {
    m.sim.batis = apres;
    publier(m);
  }
  for (const c of [...m.sim.chantiers]) if (c.genre === 'maison' && !maisonDe(m.etat, c.id)) abandonner(m, c);
}
/** Matériaux d'une unité d'un poste, retrouvés par sa clé. */
function materiauxDe(cle: string): Contenu {
  const [etape, poste, materiau] = cle.split('/') as [IdEtape, GenrePoste, string];
  try {
    return repartir(poste, materiau, recettePoste(poste, materiau).materiaux).find((x) => x.etape === etape)?.materiaux ?? {};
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

function accorderObjets(m: Monde, demolir: boolean): void {
  const { etat } = m;
  const faits: Fait[] = [];
  let change = false;
  const vus = new Set<string>();
  const enleves = new Set(m.sim.enleves);
  for (const x of toutesLesChoses(etat)) {
    const { id, type } = x.o;
    vus.add(id);
    const f = faitDe(etat, id);
    if (f) {
      const p = placeDe(etat, x);
      if (p.x !== f.x || p.y !== f.y) change = true;
      faits.push(p.x === f.x && p.y === f.y ? f : { ...f, ...p });
      continue;
    }
    const c = m.sim.chantiers.find((k) => k.id === id);
    if (c) {
      if (c.etape !== 'pose' && (x.genre === 'exterieur' || (x.genre === 'meuble' && !portable(type)))) {
        const p = placeDe(etat, x);
        if (p.x !== c.x || p.y !== c.y) remplacer(m.sim.chantiers, { ...c, ...p });
      }
      continue;
    }
    if (!besoinObjet(x.genre, type, mesureDe(x))) {
      faits.push(enregistrer(etat, x, 1));
      change = true;
      continue;
    }
    m.sim.chantiers.push({ ...nouveauChantier(id, x.genre, 'ouvrage', atelier(m, x)), type, ...(mesureDe(x) !== 1 && { mesure: mesureDe(x) }) });
  }
  for (const f of m.sim.faits!) {
    if (vus.has(f.id)) continue;
    if (!demolir) {
      faits.push(f);
      continue;
    }
    change = true;
    const vegetal = f.genre === 'exterieur' && VEGETAL.has(ficheExterieur(f.type)?.categorie ?? '');
    const b = !vegetal && !enleves.has(f.id) && besoinObjet(f.genre, f.type, f.mesure ?? 1);
    if (b) rendre(m, b.materiaux, TAUX_DEMOLITION, f.x, f.y);
  }
  if (demolir) for (const c of [...m.sim.chantiers]) if (c.genre !== 'maison' && !vus.has(c.id)) abandonner(m, c);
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
  return (mieux && caseLibre(grilleDe(m.etat), { x: mieux.x + 1.5, y: mieux.y + 1 })) ?? p;
}

// ───────────── L'ouvrage avance ─────────────

/** Heures d'ouvrage sur un chantier. Rend vrai quand on ne peut plus continuer : étape finie, ou plus de matériaux sur place. */
export function ouvrerChantier(m: Monde, id: string, heures: number, habilete: number): boolean {
  const c = m.sim.chantiers.find((x) => x.id === id);
  const b = c && besoinDe(m.etat, c);
  if (!c || !b) return true;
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
    const bati = batiMaisonDe(m.etat, c.id) ?? { id: h.id, pieces: h.pieces.map((p) => p.id), ...centreDeGravite(contoursMonde(h)), postes: {} };
    const postes: Record<string, number> = { ...bati.postes };
    for (const { p } of manques(h, bati, c.etape)) postes[p.cle] = p.quantite;
    m.sim.batis = [...m.sim.batis!.filter((x) => x.id !== h.id), { ...bati, postes }];
    publier(m);
    const suivant = { ...c, apporte, fait: 0 };
    remplacer(m.sim.chantiers, suivant);
    return situerEtape(m, suivant);
  }
  for (const [r, q] of entrees(apporte)) poserASol(m, r, q, c.x, c.y);
  const x = objetDe(m.etat, c)!;
  const qualite = Math.max(0.1, Math.min(1, c.heures > 0 ? c.soin / c.heures : 1));
  if (c.genre === 'amelioration') {
    m.sim.faits = m.sim.faits!.map((f) => (f.id === c.id ? { ...f, finition: c.vers! } : f));
  } else if (c.etape === 'ouvrage' && x.genre === 'meuble' && portable(x.o.type)) {
    return remplacer(m.sim.chantiers, { ...c, etape: 'pose', fait: 0, apporte: {} });
  } else m.sim.faits = [...m.sim.faits!, enregistrer(m.etat, x, qualite)];
  retirer(m.sim.chantiers, c.id);
  publier(m);
}

/** Pourquoi un meuble ne peut pas encore être mis en place. */
export function attenteDePose(etat: EtatJeu, c: Chantier): string | null {
  const x = c.genre === 'meuble' ? objetDe(etat, c) : null;
  if (x?.genre !== 'meuble' || x.o.maisonId === null || (c.etape !== 'pose' && portable(x.o.type))) return null;
  const h = maisonDe(etat, x.o.maisonId);
  return h && !estCouverte(etat, h) ? 'Ce meuble attend que la maison ait un toit.' : null;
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
  if (c.genre !== 'maison') return [{ etape: c.etape, total: b.heures, fait: c.fait }];
  return heuresMaison(etat, maisonDe(etat, c.id)!, c);
};
/** Les dix étapes d'une maison, toujours toutes : sans fenêtre, celle des fenêtres demande zéro heure. `c` : son chantier. */
export function heuresMaison(etat: EtatJeu, h: PlanMaison, c: Chantier): { etape: EtapeMaison; total: number; fait: number }[] {
  const bati = batiMaisonDe(etat, h.id);
  return ETAPES_CHANTIER.map(({ id: etape }) => {
    const postes = [...planDe(h).values()].filter((p) => p.etape === etape);
    const total = postes.reduce((s, p) => s + p.quantite * p.heures, 0);
    const fait = postes.reduce((s, p) => s + Math.min(p.quantite, bati?.postes[p.cle] ?? 0) * p.heures, 0) + (etape === c.etape ? c.fait : 0);
    return { etape, total, fait: Math.min(total, fait) };
  });
}
