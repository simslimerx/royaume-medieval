import { ficheExterieur } from '../donnees/exterieur';
import { MURS, SOLS, TOITS } from '../donnees/materiaux';
import type { CibleMur, EtatJeu, MeublePose } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import { LARGEURS, MARGE_ANGLE, placeLibre } from './places';
import { batiDe, boiteMaison, contoursMonde, numeros, oublierBattants, pieceSous, poseMonde, rattacherA, tailleMeuble } from './etat';
import { type PieceSansEntree, sansEntree } from './entrees';
import { suivreSols } from './dallage';
import { estFaute, suivreBalcons } from './balcon-suivi';
import { decouper } from './faces';
import { ecrireCarreaux, lireCarreaux, partager, transposer } from './sols-dedans';
import { aire, boite, contient, distance, estPoint, fois, intersection, largeurMin, milieu, moins, penetration, plus, projeter, rectangle, scalaire, segmentDans, versLocal, versMonde } from './geometrie';
import { type Graphe, type Numeroteur, composantes, deduireSalles, normaliserMurs, panDe } from './graphe';
import { batisAutour, boitePoint, elargir, meublesDehorsAutour, meublesDuBas, objetsAutour, tracesAutour } from './index-spatial';
import { aDesHauts, copierHauts, enLAir, fondreHauts, hautsDaplomb, neTientPlus, partagerHauts, planDuNiveau, suivreEnHaut } from './etages-maison';
import { LIEU_PROTEGE, PHRASES_SAUVAGES, chezSoi, maisonsPres } from './monde';
import { direPassages, passagesDuMuret } from './portails-chemin';
import { hallesDe } from './halles';
import { type Trait, contoursFermes, croise, estAjoure, mursMonde, seCoupent, seTouchent } from './murs-monde';
import { MEUBLE_COINCE, chercherPlace } from './place-meuble';
import { type Coin, type GenreMur, type Mur, type Ouverture, type PlanMaison, type PlanMurs, SANS_SOL, type Salle, type SalleOuverte, TOLERANCE, estEnMurs, placerOuvertures } from './plan';
import { deriver, versMurs } from './pont';
import { contourSalle } from './segments-graphe';
import { PROPRIETAIRE_JOUEUR, proprietaireDe } from './portes';
import {
  ANGLE_MIN, ARETE_MIN, JEU_OBJET, LARGEUR_MIN, RAISONS, SURFACE_MIN, calerDansPiece, dansTerrain, empriseObjet, estGrand, estMural, fauteNature, mord, murChezSoi, noyau, rayonPied, segmentsTrace,
  touchePied, traverse,
} from './regles';
import { direDecroches, enAttente, suivreMurs } from './raccrocher';
import { estPortillon, porteOrdinaire } from './styles';
import { type Faute, INTROUVABLE, POSITION_ILLISIBLE, type ResultatDetaille, echec, refuser } from './resultat';

/**
 * Bâtir mur par mur : poser, couper et supprimer des murs. Tout part du graphe (`graphe.ts`) ; les salles, les pièces, le toit et
 * le rangement des meubles en découlent. Une enceinte (`etat.enceintes`) devient une maison dès qu'une forme se ferme.
 */

export interface OptionsMur {
  /** Matériau du mur (id de `donnees/materiaux.ts`). */
  mur?: string;
  /** Absent : mur plein. Un muret ne ferme jamais de pièce. */
  genre?: GenreMur;
  /** Toit et sol que recevra la forme si elle se ferme. Une maison qu'on agrandit garde son toit. */
  toit?: string;
  sol?: string;
}
type Reussite = Extract<ResultatDetaille, { ok: true }>;
export type ResultatMur =
  | (Reussite & {
    /** Maison ou enceinte modifiée ; absent si elle n'a plus aucun mur. */
    maisonId?: string;
    /** Le mur posé, d'un angle à l'autre. */
    mur?: CibleMur;
    /** Coin où finit le mur posé : le prochain part de là. */
    arrivee?: { coinId: string; point: Vec };
    /** Pièces qui viennent de se fermer. */
    fermees?: string[];
    /** Pièces neuves, ou qui ont perdu leur porte, où l'on ne peut plus entrer : à l'interface de proposer la porte. */
    sansEntree?: PieceSansEntree[];
  })
  | Extract<ResultatDetaille, { ok: false }>;

export const RAISONS_MUR = {
  court: 'Ce mur est trop court.',
  serre: 'Ces deux murs sont trop serrés.',
  coin: 'Ce mur passe trop près d’un coin.',
  deja: 'Il y a déjà un mur ici.',
  petite: 'Cette pièce serait trop petite.',
  isole: 'Pars d’un mur de la pièce.',
  terrain: 'Ce mur sort du terrain.',
  chezSoi: 'Ce mur sort de ton terrain.',
  autrui: 'Cette maison n’est pas à toi.',
  introuvable: 'Ce mur n’existe plus.',
  ouverture: 'Une porte ou une fenêtre se trouve à cet endroit.',
  ancienne: 'Cette vieille maison ne peut pas être changée mur par mur.',
  traverse: 'Ce coin passerait de l’autre côté d’un mur.',
  relie: 'Sans ce mur, une pièce resterait toute seule au milieu d’une autre.',
  depasse: 'Ce mur passerait de l’autre côté d’un autre.',
  etage: 'Cette maison a un étage ou un sous-sol : enlève-le d’abord.',
  enLAir: 'Ce qui est posé à l’étage serait dans le vide : pousse-le d’abord.',
  dessus: 'L’étage du dessus ne tiendrait plus : change-le d’abord.',
} as const;
const ROUVERTE = 'Cette maison n’est plus fermée.';
const PIECE_ROUVERTE = 'Une pièce n’est plus fermée.';
const EN_PARTIES = 'Les murs sont maintenant en plusieurs parties séparées.';

// ───────────────────────────── Limites ─────────────────────────────

/** Ce qui empêche un mur de passer là. `ajoure` : des poteaux, où une clôture passe. */
function fauteTrajet(etat: EtatJeu, a: Vec, b: Vec, ajoure = false): Faute | null {
  if (!dansTerrain(etat.terrain, a) || !dansTerrain(etat.terrain, b)) return { raison: RAISONS_MUR.terrain, zone: [a, b] };
  if (!murChezSoi(etat, a, b)) return { raison: RAISONS_MUR.chezSoi, zone: [a, b] };
  const zone = boite([a, b]);
  for (const e of objetsAutour(etat, zone)) {
    if (estMural(e.type)) continue;
    const emprise = empriseObjet(e);
    if (projeter(e, a, b).d < rayonPied(e) - TOLERANCE || (emprise && segmentDans(emprise, a, b, JEU_OBJET))) return { raison: RAISONS.arbre, zone: emprise ?? [{ x: e.x, y: e.y }] };
  }
  for (const t of ajoure ? [] : tracesAutour(etat, zone)) {
    // Une clôture peut s'arrêter contre le mur, ou dépasser d'un rien : pas le traverser.
    const s = segmentsTrace(t).find(([c, d]) => croise(a, b, c, d) && Math.min(projeter(c, a, b).d, projeter(d, a, b).d) > JEU_OBJET);
    if (s) return { raison: RAISONS.trace, zone: s };
  }
  const m = milieu(a, b);
  return fauteNature(etat, rectangle(m.x, m.y, distance(a, b), 0.3, Math.atan2(b.y - a.y, b.x - a.x)));
}

/** Longueur de chaque mur. */
function longueurs(g: Pick<Graphe, 'coins' | 'murs'>): Map<string, number> {
  const coins = new Map(g.coins.map((c) => [c.id, c]));
  return new Map(g.murs.map((m) => [m.id, distance(coins.get(m.a)!, coins.get(m.b)!)]));
}

/** Coins trop serrés ou murs trop courts, le long du mur qu'on vient de poser (repère de la maison). */
function fauteDessin(g: Graphe, avant: Graphe, a: Vec, b: Vec): Faute | null {
  const coins = new Map(g.coins.map((c) => [c.id, c]));
  const dessus = (c: Vec): boolean => projeter(c, a, b).d <= TOLERANCE;
  const connus = longueurs(avant);
  for (const c of g.coins) {
    if (!dessus(c)) continue;
    const murs = g.murs.filter((m) => m.a === c.id || m.b === c.id).map((m) => {
      const autre = coins.get(m.a === c.id ? m.b : m.a)!;
      const v = moins(autre, c);
      return { m, v, l: Math.hypot(v.x, v.y), autre, neuf: dessus(autre) };
    });
    for (const x of murs) {
      if (x.l < ARETE_MIN - 1e-6 && x.l < (connus.get(x.m.id) ?? Infinity) - 1e-6) return { raison: RAISONS_MUR.coin, zone: [c, x.autre] };
      if (!x.neuf) continue;
      for (const y of murs) if (!y.neuf && scalaire(x.v, y.v) / (x.l * y.l) > Math.cos(ANGLE_MIN) + 1e-6) return { raison: RAISONS_MUR.serre, zone: [c] };
    }
  }
  return null;
}

/** Ce qu'une forme fermée contient : de quoi en faire une cour (`avis`), ou l'interdire (`faute`). Sous une `halle`, objets et tracés restent. */
function contenu(etat: EtatJeu, morceaux: readonly Vec[][], siens: ReadonlySet<string>, halle: boolean): { avis: string; zone?: Vec[] } | { faute: Faute } | null {
  const cour = (quoi: string, zone?: Vec[] | null): { avis: string; zone?: Vec[] } => ({ avis: `${quoi} au milieu : c’est une cour, sans toit.`, ...(zone && { zone }) });
  const zone = boite(morceaux.flat());
  let faute: Faute | null = null;
  for (const c of morceaux) {
    if (!chezSoi(etat, c)) return { faute: { raison: RAISONS.chezSoi, zone: [...c] } };
    for (const e of objetsAutour(etat, zone)) {
      const emprise = empriseObjet(e);
      if (estMural(e.type) || (!touchePied(c, e) && !(emprise && mord(c, emprise)))) continue;
      if (ficheExterieur(e.type)?.categorie === 'arbre') return cour('Un arbre pousse', emprise ?? [{ x: e.x, y: e.y }]);
      if (halle) continue;
      if (estGrand(e)) return cour('Un grand objet se trouve', emprise);
      // Un petit objet se déplace : on le dit, plutôt que de priver la pièce de toit.
      faute ??= { raison: RAISONS.arbre, zone: emprise ?? [{ x: e.x, y: e.y }] };
    }
    for (const t of halle ? [] : tracesAutour(etat, zone)) {
      const s = traverse(c, t);
      if (s) faute ??= { raison: RAISONS.trace, zone: s };
    }
    const nature = fauteNature(etat, c);
    if (nature?.raison === PHRASES_SAUVAGES.arbre) return cour('Un arbre pousse');
    if (nature?.raison === PHRASES_SAUVAGES.rocher) return cour('Un rocher se trouve');
    if (nature?.raison === LIEU_PROTEGE) return cour('Un lieu à découvrir se trouve');
    if (nature) faute ??= nature;
    for (const m of batisAutour(etat, zone)) if (!siens.has(m.id) && mursMonde(m).some(([p]) => contient(c, p, -0.01))) return cour(m.pieces.length ? 'Une maison se trouve' : 'Un autre enclos se trouve');
  }
  return faute && { faute };
}

/** L'emprise d'un objet du dehors où ces pièces entrent plus que le jeu permis, alors qu'`avant` ne le faisait pas ; null sinon. */
function objetMordu(etat: EtatJeu, formes: readonly Vec[][], avant: readonly Vec[][]): Vec[] | null {
  for (const c of formes) for (const e of objetsAutour(etat, boite(c))) {
    const emprise = estMural(e.type) ? null : empriseObjet(e);
    if (emprise && mord(c, emprise) && !avant.some((v) => mord(v, emprise))) return emprise;
  }
  return null;
}

// ───────────────────────────── Le cœur ─────────────────────────────

/** Plusieurs maisons ou enceintes ramenées dans le repère de la première. */
export function fondre(groupe: readonly PlanMurs[]): PlanMurs {
  const [hote, ...autres] = groupe as [PlanMurs, ...PlanMurs[]];
  if (!autres.length) return hote;
  const vers = (m: PlanMurs) => <T extends Vec>(c: T): T => ({ ...c, ...versLocal(hote, versMonde(m, c)) });
  const tous = [hote, ...autres.map((m): PlanMurs => ({ ...m, coins: m.coins.map(vers(m)), souvenirs: m.souvenirs?.map((s) => ({ ...s, contour: s.contour.map(vers(m)) })) }))];
  const souvenirs = tous.flatMap((m) => m.souvenirs ?? []);
  const carreaux = lireCarreaux(hote.dalles);
  for (const m of autres) if (m.dalles) for (const [k, sol] of transposer(lireCarreaux(m.dalles), m, hote)) if (!carreaux.has(k)) carreaux.set(k, sol);
  return {
    ...hote, ...fondreHauts(hote, autres), coins: tous.flatMap((m) => m.coins), murs: tous.flatMap((m) => m.murs), salles: tous.flatMap((m) => m.salles), ouvertures: tous.flatMap((m) => m.ouvertures), souvenirs, ...(carreaux.size && { dalles: ecrireCarreaux(carreaux) }),
  };
}

/** Écarte les ouvertures des murs qui ont changé de longueur ; rend à part celles qui n'ont plus de place. */
function caserOuvertures(net: Graphe, avant: Graphe): { ouvertures: Ouverture[]; retirees: Ouverture[]; portillons: number } {
  /** Pas de fenêtre dans un muret, pas de portillon ailleurs, rien entre des poteaux. */
  const basses = new Set(net.murs.filter((m) => m.genre === 'muret').map((m) => m.id));
  const ajours = new Set(net.murs.filter((m) => m.genre === 'poteaux').map((m) => m.id));
  let portillons = 0;
  const g: Graphe = {
    ...net,
    ouvertures: net.ouvertures.map((o) => {
      if (!estPortillon(o.style) || basses.has(o.murId!) || ajours.has(o.murId!)) return o;
      portillons++;
      return { ...o, style: porteOrdinaire(o.style!) };
    }),
  };
  const [ici, la] = [longueurs(g), longueurs(avant)];
  // Un mur se revoit s'il a changé de longueur, ou si une seule de ses ouvertures n'est plus au même endroit.
  const connues = new Map(avant.ouvertures.map((o) => [o.id, o]));
  const remues = new Set(g.ouvertures.filter((o) => {
    const v = connues.get(o.id);
    return v?.murId !== o.murId || Math.abs((v?.surMur ?? 0.5) - (o.surMur ?? 0.5)) > 1e-9 || Math.abs(ici.get(o.murId!)! - (la.get(o.murId!) ?? -1)) > 1e-9;
  }).map((o) => o.murId!));
  const occupes = new Map<string, [number, number][]>();
  const retirees: Ouverture[] = [];
  const places = new Map<Ouverture, Ouverture>();
  for (const o of [...g.ouvertures].sort((x, y) => (x.surMur ?? 0.5) - (y.surMur ?? 0.5))) {
    const l = ici.get(o.murId!)!;
    const prises = occupes.get(o.murId!) ?? [];
    const s = (o.surMur ?? 0.5) * l;
    if (ajours.has(o.murId!) || (o.type === 'fenetre' && basses.has(o.murId!))) {
      retirees.push(o);
      continue;
    }
    if (!remues.has(o.murId!)) {
      places.set(o, o);
      continue;
    }
    const libre = l < 2 * MARGE_ANGLE ? null : placeLibre(l, prises, s, o.largeur, Math.min(o.largeur, LARGEURS[o.type].min));
    if (!libre) {
      retirees.push(o);
      continue;
    }
    occupes.set(o.murId!, [...prises, [libre.s, libre.largeur]]);
    places.set(o, Math.abs(libre.s - s) < 1e-9 && Math.abs(libre.largeur - o.largeur) < 1e-9 ? o : { ...o, surMur: libre.s / l, largeur: libre.largeur });
  }
  return { ouvertures: g.ouvertures.flatMap((o) => places.get(o) ?? []), retirees, portillons };
}

/** Écarte des murs neufs ou déplacés les meubles qu'ils traverseraient, et ramène dans leur pièce ceux qu'un mur a dépassés. */
function rangerMeubles(etat: EtatJeu, candidats: readonly MeublePose[], neufs: readonly Trait[], anciens: (m: MeublePose) => readonly Trait[], murs: readonly Trait[], chezEux: (m: MeublePose) => Vec[][] | null): { poses: Map<string, Vec>; faute: Faute | null } {
  const poses = new Map<string, Vec>();
  for (const m of candidats) {
    const pose = poseMonde(etat, m);
    const { l, h } = tailleMeuble(m);
    const emprise = noyau(pose, pose.angle, l, h);
    const piece = chezEux(m);
    const dedans = (c: Vec): boolean => !!piece?.some((k) => contient(k, c));
    if (!neufs.some(([a, b]) => segmentDans(emprise, a, b)) && (!piece || dedans(pose))) continue;
    const permis = (c: Vec, ici: Vec[]): boolean => {
      if (piece) return dedans(c);
      if (murs.some(([p, q]) => croise(pose, c, p, q)) || !ici.every((p) => dansTerrain(etat.terrain, p))) return false;
      return !!pieceSous(etat, c) || (chezSoi(etat, ici) && !fauteNature(etat, ici));
    };
    // Un meuble d'intérieur reste dans sa pièce, même si le mur l'a dépassé ; les autres vont au plus près.
    const essais = [chercherPlace(pose, pose.angle, l, h, murs, permis), ...(piece ?? []).map((k) => calerDansPiece(k, pose, pose.angle, l, h))]
      .filter((c): c is Vec => c !== null && !murs.some(([p, q]) => segmentDans(noyau(c, pose.angle, l, h), p, q)));
    // Déjà en travers d'un mur avant ce geste : il n'y est pour rien.
    if (!essais.length && anciens(m).some(([a, b]) => segmentDans(emprise, a, b, 1e-3))) continue;
    if (!essais.length) return { poses, faute: { raison: MEUBLE_COINCE, zone: rectangle(pose.x, pose.y, l, h, pose.angle) } };
    poses.set(m.id, essais.reduce((x, y) => (distance(y, pose) < distance(x, pose) - 1e-9 ? y : x)));
  }
  return { poses, faute: null };
}

export interface Chantier {
  etat: EtatJeu;
  n: ReturnType<typeof numeros>;
  /** Maisons et enceintes concernées, telles qu'elles sont dans l'état. La première donne son identité. */
  anciens: readonly PlanMaison[];
  /** Les mêmes, faites de murs, réunies dans un seul repère. */
  avant: PlanMurs;
  /** Ce qu'on veut : `avant`, avec d'autres coins, murs ou ouvertures. */
  voulu: PlanMurs;
  /** Le mur qu'on pose, dans le monde. */
  trait?: Trait;
  /** Murs neufs ou déplacés, dans le monde : leurs angles sont vérifiés. */
  neufs?: readonly Trait[];
  /** Murs qui étaient déjà là, s'il ne s'agit pas de ceux d'`anciens`. */
  deja?: readonly Trait[];
  /** On tire un coin ou un mur : les pièces gardent leurs meubles, et ne s'agrandissent pas par-dessus un arbre. */
  tire?: boolean;
  /** Une forme peut se fermer sans qu'on trace : vérifier sa taille aussi. */
  ferme?: boolean;
  sol?: string;
}

export const numeroteur = (n: ReturnType<typeof numeros>): Numeroteur => (genre) => n.id(genre === 'salle' ? 'piece' : genre);
const commun = (p: readonly Vec[][], q: readonly Vec[][]): number => p.reduce((s, a) => s + q.reduce((t, b) => t + Math.abs(aire(intersection(a, b))), 0), 0);
const surface = (p: readonly Vec[][]): number => p.reduce((s, c) => s + Math.abs(aire(c)), 0);
/** Surface (m²) sous laquelle une forme fermée n'est qu'un reste de murs. */
const ECLAT = 0.5;
const PIECES_REUNIES = 'Les deux maisons n’en font plus qu’une, sous le même toit.';

const pareil = (a: unknown, b: unknown): boolean => a === b || JSON.stringify(a) === JSON.stringify(b);
function garderListes(m: PlanMurs, avant: PlanMaison | undefined): PlanMurs {
  if (!avant || !estEnMurs(avant) || avant.murs.length !== m.murs.length || !pareil(avant.coins, m.coins) || !pareil(avant.murs, m.murs) || !pareil(avant.salles, m.salles)) return m;
  const { coins, murs, salles } = avant;
  return { ...m, coins, murs, salles, ...(pareil(avant.pieces, m.pieces) && { pieces: avant.pieces }), ...(pareil(avant.ouvertures, m.ouvertures) && { ouvertures: avant.ouvertures }) };
}

/** Termine un changement de murs : salles, cours, souvenirs, meubles, identités. */
export function conclure({ etat, n, anciens, avant, voulu, trait, neufs = trait ? [trait] : [], tire = false, ferme = false, sol, deja = anciens.flatMap(mursMonde) }: Chantier): ResultatMur {
  const id = numeroteur(n);
  const net = normaliserMurs(voulu, id);
  const { ouvertures, retirees, portillons } = caserOuvertures(net, avant);
  const g: Graphe = { ...net, ouvertures };
  if (trait) {
    const long = (x: Graphe): number => [...longueurs(x).values()].reduce((t, l) => t + l, 0);
    if (long(g) - long(avant) < TOLERANCE) return echec(RAISONS_MUR.deja, [...trait]);
  }
  for (const [a, b] of trait || tire ? neufs : []) {
    const faute = fauteDessin(g, avant, versLocal(voulu, a), versLocal(voulu, b));
    if (faute) return refuser({ ...faute, zone: faute.zone?.map((p) => versMonde(voulu, p)) });
  }

  // ── Salles et cours.
  const siens = new Set(anciens.map((m) => m.id));
  const formeDe = (x: Pick<PlanMurs, 'coins' | 'murs'>, s: Salle): Vec[][] => decouper(contourSalle(x, s));
  const couvertes = avant.salles.filter((s) => !s.cour).map((s) => ({ s, forme: formeDe(avant, s) }));
  const avis: (string | undefined)[] = [];
  const souvenirsAvant = avant.souvenirs ?? [];
  const salles: Salle[] = [];
  const formes = new Map<string, Vec[][]>();
  const deduites = deduireSalles(g, avant, id, sol, souvenirsAvant);
  const [halles, hallesAvant] = [hallesDe({ murs: g.murs, salles: deduites }), hallesDe(avant)];
  const closesAvant = couvertes.filter((x) => !hallesAvant.has(x.s.id));
  for (const s of deduites) {
    const forme = formeDe(g, s);
    formes.set(s.id, forme);
    const total = surface(forme);
    const halle = halles.has(s.id);
    // Un morceau de ce qui était déjà couvert n'a rien de neuf à contenir ; sous une halle qu'on ferme, si.
    const neuve = total - commun(forme, (halle ? couvertes : closesAvant).flatMap((x) => x.forme)) > (tire ? 1e-3 : 0.05);
    const refermee = !halle && hallesAvant.has(s.id);
    const changee = !avant.salles.some((x) => x.id === s.id && Math.abs(surface(formeDe(avant, x)) - total) < 1e-3);
    if ((trait || tire || ferme) && changee && (total < SURFACE_MIN - 1e-6 || Math.max(...forme.map(largeurMin)) < LARGEUR_MIN - 1e-6)) return echec(RAISONS_MUR.petite, contourSalle(g, s).map((p) => versMonde(voulu, p)));
    // Un éclat resté entre deux murs presque confondus n'est pas une pièce.
    if (!s.cour && changee && total < ECLAT) {
      salles.push({ ...s, cour: true });
      continue;
    }
    const dedans = s.cour || !neuve ? null : contenu(etat, forme.map((c) => c.map((p) => versMonde(voulu, p))), siens, halle);
    if (dedans && 'faute' in dedans) return refuser(dedans.faute);
    if (dedans && (tire || refermee)) return refuser({ raison: RAISONS.arbre, zone: dedans.zone ?? forme.flat().map((p) => versMonde(voulu, p)) });
    // La soudure de deux murs a pu décaler un coin de quelques centimètres, sur un objet que la pièce frôlait.
    const mordu = s.cour || halle || neuve ? null : objetMordu(etat, forme.map((c) => c.map((p) => versMonde(voulu, p))), closesAvant.flatMap((x) => x.forme).map((c) => c.map((p) => versMonde(avant, p))));
    if (mordu) return refuser({ raison: RAISONS.arbre, zone: mordu });
    if (dedans) avis.push(dedans.avis);
    salles.push(dedans ? { ...s, cour: true } : s);
  }
  const aerees = salles.filter((s) => !s.cour && closesAvant.some((x) => x.s.id === s.id) && hallesDe({ murs: g.murs, salles }).has(s.id)).length;
  const fermees = salles.filter((s) => !s.cour && !couvertes.some((x) => x.s.id === s.id) && surface(formes.get(s.id)!) - commun(formes.get(s.id)!, couvertes.flatMap((x) => x.forme)) > 0.05).map((s) => s.id);

  // ── Ce qui n'est plus fermé attend, avec son sol.
  const toutes = salles.flatMap((s) => formes.get(s.id)!);
  const ouverte = (sid: string, forme: Vec[][]): boolean => !salles.some((s) => s.id === sid) && commun(forme, toutes) < surface(forme) / 2;
  const rouvertes = couvertes.filter((x) => ouverte(x.s.id, x.forme)).map(({ s }): SalleOuverte => ({ id: s.id, sol: s.sol, contour: contourSalle(avant, s).map(({ x, y }) => ({ x, y })) }));
  const souvenirs = [...souvenirsAvant.filter((s) => ouverte(s.id, decouper(s.contour))), ...rouvertes];

  // ── Une maison ou une enceinte par groupe de murs reliés.
  const groupes = composantes(g).map((c) => {
    const murs = new Set(c.murs.map((m) => m.id));
    const siennes = salles.filter((s) => murs.has(s.murs[0]!));
    return { c, siennes, couvert: siennes.filter((s) => !s.cour).reduce((t, s) => t + surface(formes.get(s.id)!), 0) };
  }).sort((x, y) => y.couvert - x.couvert);
  const attentes = groupes.map((): SalleOuverte[] => []);
  for (const s of souvenirs) {
    const bords = groupes.map(({ c }) => c.coins.filter((p) => s.contour.some((q, i) => projeter(p, q, s.contour[(i + 1) % s.contour.length]!).d <= TOLERANCE)).length);
    const max = Math.max(0, ...bords);
    if (max) attentes[bords.indexOf(max)]!.push(s);
  }
  const { souvenirs: _souvenirs, ...tronc } = voulu;
  const derives = partagerHauts(voulu, groupes.map(({ c, siennes }, i): PlanMurs => {
    const mid = i ? n.id('maison') : voulu.id;
    return deriver({ ...tronc, id: mid, graine: i ? n.graine(mid) : voulu.graine, ...(attentes[i]!.length && { souvenirs: attentes[i] }) }, c, siennes);
  }));

  // Le sol peint suit le lieu où il se trouve : sa pièce, ou le dehors s'il n'est plus dans aucune.
  const { maisons: partages, reste: dessusDehors } = voulu.dalles ? partager(derives, lireCarreaux(voulu.dalles)) : { maisons: derives, reste: new Map<number, string>() };
  // Une maison seulement déplacée garde ses listes : ce qui s'en souvient n'est pas à refaire.
  const nouveaux = partages.map((m) => garderListes(anciens.length > 1 ? hautsDaplomb(m, id) : m, anciens.find((x) => x.id === m.id)));

  // Une pièce au milieu d'une autre, qui ne tenait que par ce mur : elle ferait une maison dans la maison.
  for (const [i, m] of nouveaux.entries()) for (const x of nouveaux.slice(i + 1)) {
    const [c] = contoursMonde(x).filter((v) => contoursMonde(m).some((w) => penetration(v, w).profondeur > TOLERANCE));
    if (c) return echec(RAISONS_MUR.relie, [...c]);
  }

  // Tout mur qui n'était pas exactement là : la soudure a pu en décaler un de quelques centimètres, contre un arbre par exemple.
  const sur = (p: Vec, [a, b]: Trait): boolean => projeter(p, a, b).d <= 1e-6;
  for (const t of nouveaux.flatMap(mursMonde)) {
    if (deja.some((v) => (estAjoure(t) || !estAjoure(v)) && sur(t[0], v) && sur(t[1], v))) continue;
    const faute = fauteTrajet(etat, ...t, estAjoure(t));
    if (faute) return refuser(faute);
    // Un enclos ne finit pas au milieu de la pièce d'une autre maison.
    const chez = maisonsPres(etat.maisons, boite(t), 0).find((m) => !siens.has(m.id) && contoursMonde(m).some((c) => t.some((p) => contient(c, p, -TOLERANCE))));
    if (chez) return refuser({ raison: RAISONS.maison, zone: [...t] });
  }

  // ── L'état, et les meubles.
  // Les balcons suivent leurs poteaux, avant de dire si l'étage tient encore.
  const suivis: PlanMurs[] = [];
  for (const m of nouveaux) {
    const s = suivreBalcons(etat, anciens.find((x) => x.id === m.id), m);
    if (estFaute(s)) return refuser(s);
    suivis.push(s);
  }
  const [closes, libres] = [suivis.filter((m) => m.pieces.length), nouveaux.filter((m) => !m.pieces.length)];
  // Sans pièce en bas, plus rien ne tient l'étage ni ne mène au sous-sol.
  if (libres.some(aDesHauts)) return echec(RAISONS_MUR.etage);
  for (const m of closes) {
    const tombe = neTientPlus(anciens, m);
    if (tombe !== undefined) return echec(RAISONS_MUR.dessus, contoursMonde(planDuNiveau(m, tombe)!).flat());
  }
  const remplacer = (liste: readonly PlanMaison[], neufs: readonly PlanMaison[]): PlanMaison[] => {
    const restants = [...neufs];
    const res = liste.flatMap((m) => {
      if (!siens.has(m.id)) return [m];
      const k = restants.findIndex((x) => x.id === m.id);
      return k < 0 ? [] : restants.splice(k, 1);
    });
    return [...res, ...restants];
  };
  const maisons = closes.length || anciens.some((m) => etat.maisons.includes(m)) ? remplacer(etat.maisons, closes) : etat.maisons;
  const enceintes = libres.length || anciens.some((m) => etat.enceintes?.includes(m)) ? remplacer(etat.enceintes ?? [], libres) : (etat.enceintes ?? []);
  const { enceintes: _enceintes, ...reste } = etat;
  const suivant: EtatJeu = { ...reste, maisons, ...(enceintes.length && { enceintes }), compteur: n.compteur };

  const zone = boite([...anciens, ...nouveaux].flatMap((m) => { const b = boiteMaison(m); return [{ x: b.x0, y: b.y0 }, { x: b.x1, y: b.y1 }]; }));
  const candidats = new Set([...anciens.flatMap((m) => meublesDuBas(etat, m.id)), ...meublesDehorsAutour(etat, elargir(zone, 1)).filter((m) => m.maisonId === null)]);
  const murs = batisAutour(suivant, zone, 3).flatMap(mursMonde);
  const chezEux = (m: MeublePose): Vec[][] | null => {
    if (!tire || m.maisonId === null) return null;
    const p = versLocal(avant, poseMonde(etat, m));
    const s = couvertes.find((x) => x.forme.some((c) => contient(c, p, 1e-6)));
    const forme = s && salles.some((x) => x.id === s.s.id && !x.cour) ? formes.get(s.s.id)! : null;
    return forme && forme.map((c) => c.map((v) => versMonde(voulu, v)));
  };
  // Les murs où il pouvait déjà être en travers : ceux de sa maison, ou ceux d'à côté pour un meuble du jardin. Pas ceux de la maison qu'on vient toucher.
  const siensAvant = (m: MeublePose): readonly Trait[] => { const x = anciens.find((y) => y.id === m.maisonId); return x ? mursMonde(x) : deja; };
  const { poses, faute } = rangerMeubles(etat, [...candidats], nouveaux.flatMap(mursMonde), siensAvant, murs, chezEux);
  if (faute) return refuser(faute);
  let entres = 0;
  const meubles = etat.meubles.map((m) => {
    if (m.auNiveau) return siens.has(m.maisonId ?? '') ? suivreEnHaut(etat, m, nouveaux) : m;
    if (!candidats.has(m)) return m;
    const pose = { ...poseMonde(etat, m), ...poses.get(m.id) };
    const lieu = maisonsPres(maisons, boitePoint(pose), 1).find((x) => contoursMonde(x).some((c) => contient(c, pose))) ?? null;
    if ((lieu?.id ?? null) === m.maisonId && (lieu ? distance(versLocal(lieu, pose), m) < 1e-9 && Math.abs(pose.angle - lieu.angle - m.angle) < 1e-9 : !poses.has(m.id))) return m;
    // Un meuble resté dans une pièce rouverte n'est pas du jardin : il retrouve sa pièce.
    if (lieu && m.maisonId === null && !enAttente(anciens, poseMonde(etat, m))) entres++;
    return rattacherA(m, lieu, pose);
  });

  const vide = suivis.some(aDesHauts) && !enLAir(anciens, etat.meubles) ? enLAir(closes, meubles) : undefined;
  if (vide) return echec(RAISONS_MUR.enLAir, [vide]);

  // Trophées et torches : ils suivent un mur qu'on tire ; sinon, sans mur, ils restent là, décrochés.
  const accroches = tire ? suivreMurs(etat, { ...suivant, meubles }, nouveaux, zone) : { ...suivant, meubles };

  // Était dans une pièce, ouverte ou non, et n'y est plus.
  const sortis = accroches.meubles.filter((m, i) => {
    const v = etat.meubles[i]!;
    return candidats.has(v) && m.maisonId === null && (v.maisonId !== null || enAttente(anciens, v)) && !enAttente(nouveaux, m);
  }).length;

  // ── Du plus au moins important : le joueur ne lira que la première phrase.
  const dire = (nb: number, un: string, plusieurs: string): string | undefined => (nb ? (nb === 1 ? un : `${nb} ${plusieurs}`) : undefined);
  const nom = retirees[0]?.type === 'fenetre' ? 'Une fenêtre' : 'Une porte';
  const etaientMaisons = anciens.filter((m) => m.pieces.length).length;
  const phrases = [
    rouvertes.length ? (closes.length ? PIECE_ROUVERTE : ROUVERTE) : undefined,
    dire(retirees.length, `${nom} n’avait plus de place, elle est retirée.`, 'portes et fenêtres n’avaient plus de place, elles sont retirées.'),
    dire(portillons, 'Un portillon est devenu une porte.', 'portillons sont devenus des portes.'),
    ...avis,
    dire(aerees, 'Cette pièce est maintenant ouverte sur le dehors.', 'pièces sont maintenant ouvertes sur le dehors.'),
    etaientMaisons > 1 && closes.length < etaientMaisons ? PIECES_REUNIES : undefined,
    nouveaux.length > 1 ? EN_PARTIES : undefined,
    dire(poses.size, 'Un meuble gênait le mur, il est rangé juste à côté.', 'meubles gênaient le mur, ils sont rangés juste à côté.'),
    dire(sortis, 'Un meuble est maintenant dehors, à côté de la maison.', 'meubles sont maintenant dehors, à côté de la maison.'),
    direDecroches(etat, accroches),
    dire(entres, 'Un meuble du jardin est maintenant dans la maison.', 'meubles du jardin sont maintenant dans la maison.'),
  ].filter((x): x is string => !!x);
  const [premiere, ...autres] = [...new Set(phrases)];
  const parti = new Set(g.ouvertures.map((o) => o.id));
  const perdues = avant.ouvertures.filter((o) => !parti.has(o.id)).map((o) => o.id);
  const sansSol = new Set([...avant.salles, ...souvenirsAvant].filter((s) => s.sol === SANS_SOL && !('cour' in s)).map((s) => s.id));
  const fin = suivreSols(oublierBattants({ ...accroches, meubles: accroches.meubles.some((m, i) => m !== etat.meubles[i]) ? accroches.meubles : etat.meubles }), voulu, dessusDehors, nouveaux, sansSol);

  let pose: Pick<Exclude<ResultatMur, { ok: false }>, 'maisonId' | 'mur' | 'arrivee'> = nouveaux[0] ? { maisonId: nouveaux[0].id } : {};
  if (trait) {
    const bout = versLocal(voulu, trait[1]);
    const { m, c: coin } = nouveaux.flatMap((x) => x.coins.map((c) => ({ m: x, c }))).reduce((x, y) => (distance(y.c, bout) < distance(x.c, bout) ? y : x));
    const depart = versLocal(voulu, trait[0]);
    const coins = new Map(m.coins.map((c) => [c.id, c]));
    const dernier = m.murs.find((x) => (x.a === coin.id || x.b === coin.id) && [x.a, x.b].every((c) => projeter(coins.get(c)!, depart, bout).d <= TOLERANCE));
    pose = { maisonId: m.id, arrivee: { coinId: coin.id, point: versMonde(m, coin) }, ...(dernier && { mur: { genre: 'pan', maisonId: m.id, murId: panDe(m, dernier.id)[0]! } }) };
  }
  const maisonId = pose.maisonId;
  // Une pièce qui n'avait déjà pas de porte avant ce geste ne se signale pas à chaque fois.
  const dejaSans = new Set(sansEntree(avant).map((x) => x.pieceId));
  const closesSans = closes.flatMap(sansEntree).filter((x) => !dejaSans.has(x.pieceId));
  return {
    ok: true, etat: fin, ...pose,
    ...(maisonId && closes.some((m) => m.id === maisonId) && { cible: { genre: 'maison', maisonId } as const }),
    ...(fermees.length && { fermees }), ...(closesSans.length && { sansEntree: closesSans }),
    ...(premiere && { avis: premiere }), ...(autres.length && { autresAvis: autres }),
    ...(perdues.length && { ouverturesRetirees: perdues }),
  };
}

// ───────────────────────────── Commandes ─────────────────────────────

/** Cherche une maison ou une enceinte à soi, et la rend faite de murs. */
export function prendre(etat: EtatJeu, n: ReturnType<typeof numeros>, ancien: PlanMaison): PlanMurs | { ok: false; raison: string } {
  if (proprietaireDe(ancien) !== PROPRIETAIRE_JOUEUR) return echec(RAISONS_MUR.autrui);
  return versMurs(ancien, numeroteur(n)) ?? echec(RAISONS_MUR.ancienne);
}
export const refusee = (x: PlanMurs | { ok: false; raison: string }): x is { ok: false; raison: string } => 'ok' in x;

/**
 * Pose un mur droit entre deux points du monde. À moins de 5 cm d'un coin ou d'un mur, il s'y raccroche ; ceux qu'il touche ou traverse
 * sont coupés. Il réunit ce qu'il relie, ferme les pièces qu'il achève et coupe celles qu'il traverse.
 */
export function poserMur(etat: EtatJeu, depuis: Vec, vers: Vec, options: OptionsMur = {}): ResultatMur {
  if (!estPoint(depuis) || !estPoint(vers)) return echec(POSITION_ILLISIBLE);
  const { mur = 'bois', toit = 'chaume', sol = 'terre_battue', genre } = options;
  if (!Object.hasOwn(MURS, mur)) return echec('Ce mur n’existe pas.');
  if (!Object.hasOwn(TOITS, toit)) return echec('Ce toit n’existe pas.');
  if (!Object.hasOwn(SOLS, sol)) return echec('Ce sol n’existe pas.');
  const trait = [{ x: depuis.x, y: depuis.y }, { x: vers.x, y: vers.y }] as const;
  if (distance(...trait) < ARETE_MIN - 1e-6) return echec(RAISONS_MUR.court, [...trait]);
  const faute = fauteTrajet(etat, ...trait, genre === 'poteaux');
  if (faute) return refuser(faute);

  const anciens = batisAutour(etat, boite(trait), 1).filter((m) => mursMonde(m).some(([a, b]) => seTouchent(...trait, a, b)));
  const m = milieu(...trait);
  if (!anciens.length && [m, ...trait].some((p) => pieceSous(etat, p))) return echec(RAISONS_MUR.isole, [...trait]);
  // La plus grande maison donne son nom, son toit et ses habitudes.
  const taille = new Map(anciens.map((x) => [x, surface(contoursMonde(x))]));
  anciens.sort((x, y) => taille.get(y)! - taille.get(x)!);
  const n = numeros(etat);
  const groupe: PlanMurs[] = [];
  for (const x of anciens) {
    const p = prendre(etat, n, x);
    if (refusee(p)) return p;
    groupe.push(p);
  }
  if (!groupe.length) {
    const mid = n.id('maison');
    groupe.push({ id: mid, ...trait[0], angle: 0, toit, graine: n.graine(mid), pieces: [], ouvertures: [], coins: [], murs: [], salles: [] });
  }
  const avant = fondre(groupe);
  const [a, b] = trait.map((p): Coin => ({ id: n.id('coin'), ...versLocal(avant, p) })) as [Coin, Coin];
  const neuf: Mur = { id: n.id('mur'), a: a.id, b: b.id, materiau: mur, ...(genre && { genre }) };
  const r = conclure({ etat, n, anciens, avant, voulu: { ...avant, coins: [...avant.coins, a, b], murs: [...avant.murs, neuf] }, trait, sol });
  return genre === 'muret' ? laisserPasser(r, trait) : r;
}
/** Un muret ne barre pas un chemin peint : il y laisse un passage. */
export function laisserPasser(r: ResultatMur, trait: Trait): ResultatMur {
  if (!r.ok) return r;
  const { etat, passages } = passagesDuMuret(r.etat, [trait[0], trait[1]]);
  if (!passages) return r;
  const dit = direPassages(passages)!;
  return { ...r, etat, ...(r.avis ? { autresAvis: [...(r.autresAvis ?? []), dit] } : { avis: dit }) };
}

/** Ferme la chaîne : le dernier mur, du coin où l'on est au tout premier. */
export const fermerMurs = (etat: EtatJeu, dernier: Vec, premier: Vec, options: OptionsMur = {}): ResultatMur => poserMur(etat, dernier, premier, options);

export function trouverBati(etat: EtatJeu, maisonId: string): { ancien: PlanMaison; n: ReturnType<typeof numeros>; avant: PlanMurs } | { ok: false; raison: string } {
  const ancien = batiDe(etat, maisonId);
  if (!ancien) return echec(INTROUVABLE.maison);
  const n = numeros(etat);
  const avant = prendre(etat, n, ancien);
  return refusee(avant) ? avant : { ancien, n, avant };
}

/** Supprime un mur, d'un angle à l'autre, avec ses portes et ses fenêtres. Une pièce qui s'ouvre perd son toit et attend ; deux pièces séparées par lui se réunissent. */
export function supprimerMur(etat: EtatJeu, maisonId: string, murId: string): ResultatMur {
  const t = trouverBati(etat, maisonId);
  if ('ok' in t) return t;
  const pan = new Set(panDe(t.avant, murId));
  if (!pan.size) return echec(RAISONS_MUR.introuvable);
  const { avant } = t;
  const voulu = { ...avant, murs: avant.murs.filter((m) => !pan.has(m.id)), ouvertures: avant.ouvertures.filter((o) => !pan.has(o.murId ?? '')) };
  return conclure({ etat, n: t.n, anciens: [t.ancien], avant, voulu });
}

/**
 * Ajoute un coin sur un mur, pour pouvoir le plier ensuite. `position` : un point du monde, là où l'on a touché (sur tout le mur, d'un angle
 * à l'autre), ou 0..1 de son coin `a` à son coin `b`. Contre un angle, le coin va juste à côté. Sur une porte ou une fenêtre aussi, si c'est un point ;
 * sinon c'est refusé.
 */
export function couperMur(etat: EtatJeu, maisonId: string, murId: string, position: number | Vec = 0.5): ResultatMur {
  const t = trouverBati(etat, maisonId);
  if ('ok' in t) return t;
  const { avant, n } = t;
  if (!avant.murs.some((m) => m.id === murId)) return echec(RAISONS_MUR.introuvable);
  if (typeof position === 'number' ? !Number.isFinite(position) : !estPoint(position)) return echec(POSITION_ILLISIBLE);
  const boutsDe = (id: string): [Coin, Coin] => { const m = avant.murs.find((x) => x.id === id)!; return [m.a, m.b].map((c) => avant.coins.find((x) => x.id === c)!) as [Coin, Coin]; };
  const vise = typeof position === 'number' ? null : versLocal(avant, position);
  const ici = vise ? panDe(avant, murId).reduce((x, y) => (projeter(vise, ...boutsDe(y)).d < projeter(vise, ...boutsDe(x)).d - 1e-9 ? y : x), murId) : murId;
  const [a, b] = boutsDe(ici);
  const l = distance(a, b);
  if (l < 2 * ARETE_MIN) return echec(RAISONS_MUR.court, [versMonde(avant, a), versMonde(avant, b)]);
  const voulu = (vise ? projeter(vise, a, b).t : (position as number)) * l;
  const prises = placerOuvertures(avant).filter((o) => o.ouverture.murId === ici).map((o) => { const s = distance(o.centre, a); return [s - o.largeur / 2 - MARGE_ANGLE - 1e-6, s + o.largeur / 2 + MARGE_ANGLE + 1e-6] as const; });
  const libre = (s: number): boolean => s >= ARETE_MIN - 1e-9 && s <= l - ARETE_MIN + 1e-9 && !prises.some(([x, y]) => s > x && s < y);
  const net = Math.max(ARETE_MIN, Math.min(l - ARETE_MIN, voulu));
  const s = [net, ...(vise ? prises.flat() : [])].filter(libre).sort((x, y) => Math.abs(x - voulu) - Math.abs(y - voulu))[0];
  if (s === undefined) return echec(RAISONS_MUR.ouverture, [versMonde(avant, plus(a, fois(moins(b, a), net / l)))]);
  const point = plus(a, fois(moins(b, a), s / l));
  const coin: Coin = { id: n.id('coin'), ...point, voulu: true };
  const r = conclure({ etat, n, anciens: [t.ancien], avant, voulu: { ...avant, coins: [...avant.coins, coin] } });
  return r.ok ? { ...r, arrivee: { coinId: coin.id, point: versMonde(avant, point) } } : r;
}

/** Ce mur existe-t-il encore ? De quoi garder ou lâcher une sélection. */
export function murExiste(etat: EtatJeu, cible: CibleMur): boolean {
  const m = batiDe(etat, cible.maisonId);
  return !!m && estEnMurs(m) && (cible.genre === 'coin' ? m.coins.some((c) => c.id === cible.coinId) : m.murs.some((x) => x.id === cible.murId));
}

// ───────────────────────────── Copies ─────────────────────────────

/** Copie d'une maison faite de murs, meubles compris, avec des identifiants neufs. `meubles` : dans le repère de la maison. */
export function copierMurs(source: PlanMurs, meubles: readonly MeublePose[], n: ReturnType<typeof numeros>, repere: { x: number; y: number; angle: number }): { maison: PlanMurs; meubles: MeublePose[] } {
  const id = n.id('maison');
  const table = (liste: readonly { id: string }[], genre: string): ((v: string) => string) => {
    const t = new Map(liste.map((x) => [x.id, n.id(genre)]));
    return (v) => t.get(v) ?? v;
  };
  const [coin, mur, salle] = [table(source.coins, 'coin'), table(source.murs, 'mur'), table(source.salles, 'piece')];
  const { proprietaire: _proprietaire, souvenirs, ...reste } = source;
  const attente = (souvenirs ?? []).map((x) => ({ ...x, id: n.id('piece') }));
  const maison = deriver({ ...reste, ...copierHauts(source, (genre) => n.id(genre)), id, ...repere, graine: n.graine(id), ...(attente.length && { souvenirs: attente }) }, {
    coins: source.coins.map((c) => ({ ...c, id: coin(c.id) })),
    murs: source.murs.map((m) => ({ ...m, id: mur(m.id), a: coin(m.a), b: coin(m.b) })),
    ouvertures: source.ouvertures.map((o) => ({ ...o, id: n.id('ouverture'), pieceId: salle(o.pieceId), murId: mur(o.murId!) })),
  }, source.salles.map((s) => ({ ...s, id: salle(s.id), depart: coin(s.depart), murs: s.murs.map(mur) })));
  return { maison, meubles: meubles.map((m) => { const mid = n.id('meuble'); return { ...m, id: mid, graine: n.graine(mid), maisonId: id }; }) };
}

/** Ce qui empêche une maison faite de murs d'être là où elle est. Elle peut toucher une voisine mur contre mur : elles se réunissent alors. */
export function fauteBati(etat: EtatJeu, m: PlanMurs): Faute | null {
  const murs = mursMonde(m);
  for (const t of murs) {
    const f = fauteTrajet(etat, ...t, estAjoure(t));
    // Ici, c'est toute la maison qu'on bouge ou qu'on pose.
    if (f) return f.raison === RAISONS_MUR.terrain ? { ...f, raison: RAISONS.terrain } : f.raison === RAISONS_MUR.chezSoi ? { ...f, raison: RAISONS.chezSoi } : f;
  }
  const formes = contoursMonde(m);
  for (const x of batisAutour(etat, boiteMaison(m), 1)) {
    if (x.id === m.id) continue;
    const s = mursMonde(x).find(([a, b]) => murs.some(([c, d]) => seCoupent(a, b, c, d)));
    if (s) return { raison: RAISONS.maison, zone: [...s] };
    for (const c of contoursMonde(x)) {
      const k = formes.find((d) => penetration(c, d).profondeur > TOLERANCE);
      if (k) return { raison: RAISONS.maison, zone: intersection(c, k) };
      if (murs.some(([p]) => contient(c, p, -TOLERANCE))) return { raison: RAISONS.maison, zone: [...c] };
    }
    if (proprietaireDe(x) !== proprietaireDe(m) && mursMonde(x).some(([a, b]) => murs.some(([c, d]) => seTouchent(a, b, c, d)))) return { raison: RAISONS_MUR.autrui, zone: contoursMonde(x).flat() };
  }
  if (!formes.length) return null;
  const voisins = new Set([m.id, ...batisAutour(etat, boiteMaison(m), 1).filter((x) => mursMonde(x).some(([a, b]) => murs.some(([c, d]) => seTouchent(a, b, c, d)))).map((x) => x.id)]);
  const fermees = contoursFermes(m);
  const dedans = contenu(etat, fermees, voisins, false) ?? contenu(etat, formes.filter((c) => !fermees.includes(c)), voisins, true);
  return dedans && ('faute' in dedans ? dedans.faute : { raison: RAISONS.arbre, zone: dedans.zone ?? formes.flat() });
}
