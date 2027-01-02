import { COTE_DALLE, type Dallage, type EtatJeu, type MeublePose } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import { contoursMonde, maisonDe, numeros, pieceSous, poseMonde, rattacherA, remplacerMaison, tailleMeuble } from './etat';
import { aire, contient, distance, intersection, projeter, rectangle, versLocal, versMonde } from './geometrie';
import { GRENIER, NOMS_NIVEAU, appuiDe, avecEtage, copierHauts, enEtage, estCommence, etageCommence, etageDe, niveauDuMeuble, niveauxDe, neTientPlus, niveauxFaits, planDuNiveau, porteUnPlancher, rendreNiveau, sousTerre, tientDessus, vueDuNiveau } from './etages-maison';
import { estHalle, hallesDe } from './halles';
import { ajouterPlages, masqueVide, plagesDe } from './masque';
import { type EtageMaison, type Liaison, type Lucarne, type Niveau, type PlanMaison, type PlanMurs, type Salle, estEnMurs, placerOuvertures, segmentsMur } from './plan';
import { couvre } from './galeries';
import { type Numeroteur, deduireSalles, normaliserMurs } from './graphe';
import { decouper } from './faces';
import { daplomb, deriver } from './pont';
import { contourSalle } from './segments-graphe';
import { type ResultatDetaille, INTROUVABLE, echec } from './resultat';
import { MONDE, caseDe, centreCase, ecrireCarreaux, lireCarreaux, lieuEn, transposer } from './sols-dedans';

/**
 * Bâtir en hauteur : ajouter ou ôter un niveau, poser échelles, escaliers et lucarnes, faire d'une galerie à poteaux un balcon. Seulement ce
 * que le joueur VEUT ; les matériaux et le temps sont à la simulation (`simulation/etages-maisons.ts`). Le modèle de l'étage : `etages-maison.ts`.
 */

// ───────────── Ce que porte une maison ─────────────

/** Combien d'étages portent ces murs, grenier non compris. Ce qui n'est pas de la maçonnerie n'en porte qu'un. */
const PORTENT_DEUX: ReadonlySet<string> = new Set(['pierre', 'brique', 'pierre_taille', 'marbre']);
export const etagesPortes = (materiau: string): 1 | 2 => (PORTENT_DEUX.has(materiau) ? 2 : 1);
export const RAISONS_ETAGE = {
  murs: 'Cette maison ne peut pas avoir d’étage.',
  deja: 'Cette maison a déjà ce niveau.',
  dabord: 'Il faut d’abord un étage.',
  leger: 'Le torchis et le bois ne portent qu’un étage : il faut des murs de pierre.',
  halle: 'Il faut une pièce fermée dessous : des poteaux ne portent qu’un balcon.',
  dessus: 'Ôte d’abord ce qui est au-dessus.',
  meubles: 'Vide d’abord ce niveau : il y reste des meubles.',
  seul: 'Touche une pièce de la maison : c’est de là que l’on monte.',
  haut: 'Au-dessus du grenier, il n’y a que le toit.',
  ferme: 'Ferme d’abord les murs de ce niveau.',
  deux: 'Une maison porte deux étages au plus, et un grenier.',
  dessous: 'Ferme d’abord les murs de l’étage.',
  plusHaut: 'Le grenier est plus haut : pose l’escalier à l’étage.',
  terrasse: 'Le grenier a un balcon que cet étage ne porterait pas : ôte-le d’abord.',
  arrivee: 'L’escalier arrive ici : trace d’abord la pièce où il mène.',
  place: 'Il n’y a pas la place ici.',
  superpose: 'Deux escaliers ne se posent pas l’un au-dessus de l’autre.',
  mur: 'Un mur passe ici, en haut ou en bas.',
  meuble: 'Un meuble prend cette place, en haut ou en bas.',
  sortie: 'L’escalier du dehors arrive à un balcon ou à une porte de l’étage.',
  lucarne: 'Une lucarne se pose sur le toit d’une maison à étage ou à grenier.',
  lucarnes: 'Il y a déjà une lucarne ici.',
  poteaux: 'Un balcon tient à la maison : commence contre un de ses murs.',
  travaux: 'On agrandit déjà cette maison : attends la fin de ses travaux.',
  dabordSous: 'Il faut d’abord un sous-sol.',
  deuxSous: 'Une maison a deux sous-sols au plus.',
  enBas: 'On creuse depuis le bas de la maison : touche 0 d’abord.',
  sousTerre: 'Tu es sous la terre : pose-le depuis le bas de la maison.',
  trappe: 'Une trappe se pose dehors, au-dessus d’une pièce du sous-sol.',
} as const;

/** Les pièces fermées d'un niveau : sous une halle, on est dehors. */
export const piecesFermees = (p: PlanMaison): PlanMaison['pieces'] => p.pieces.filter((x) => !estHalle(p, x.id));
/** Le plus haut niveau où l'on monte ; 0 : que le bas. Un étage seulement commencé ne compte pas. */
export const sommetDe = (plan: PlanMaison): number => Math.max(...niveauxFaits(plan));
/** Le premier niveau au-dessus (ou au-dessous, pour `sens` −1) ; rien : on est au bout. */
export const voisin = (plan: Pick<PlanMaison, 'etages'>, n: number, sens: 1 | -1 = 1): number | undefined => { const l = niveauxDe(plan); return l[l.indexOf(n) + sens]; };
/** Le même plan sans ses galeries à poteaux, ni ses portes et fenêtres du dehors. */
export function moule(plan: PlanMurs, fenetres: boolean): PlanMurs | null {
  const halles = hallesDe(plan);
  const pleines = plan.salles.filter((s) => !s.cour && !halles.has(s.id));
  if (!pleines.length) return null;
  const tenus = new Set(pleines.flatMap((s) => s.murs));
  // Une cour que ces pièces entourent reste une cour, en haut comme en bas.
  const salles = [...pleines, ...plan.salles.filter((s) => s.cour && s.murs.every((m) => tenus.has(m)))];
  const murs = plan.murs.filter((m) => tenus.has(m.id) && m.genre !== 'muret');
  const bouts = new Set(murs.flatMap((m) => [m.a, m.b]));
  const cloisons = new Set(segmentsMur(plan).flatMap((s) => (s.type === 'cloison' && s.murId && s.autre !== undefined && !estHalle(plan, s.autre) && !estHalle(plan, s.piece) ? [s.murId] : [])));
  const ouvertures = plan.ouvertures.filter((o) => tenus.has(o.murId!) && (cloisons.has(o.murId!) ? o.type === 'porte' : fenetres && o.type === 'fenetre'));
  const { dalles: _d, souvenirs: _s, etages: _e, liaisons: _l, lucarnes: _u, ...nu } = plan;
  return deriver(nu, { coins: plan.coins.filter((c) => bouts.has(c.id)), murs, ouvertures }, salles);
}

const numeroteur = (ids: ReturnType<typeof numeros>): Numeroteur => (genre) => ids.id(genre === 'salle' ? 'piece' : genre);
/** Pourquoi cette maison ne peut pas recevoir ce niveau ; null : elle le peut. */
export function fauteNiveau(plan: PlanMaison, n: number): string | null {
  if (!estEnMurs(plan) || !plan.pieces.length) return RAISONS_ETAGE.murs;
  if (!piecesFermees(plan).length) return RAISONS_ETAGE.halle;
  if (etageDe(plan, n)) return RAISONS_ETAGE.deja;
  if (n < 0) return n === -2 && !etageDe(plan, -1) ? RAISONS_ETAGE.dabordSous : null;
  if (n !== 2) return null;
  if (!etageDe(plan, 1)) return RAISONS_ETAGE.dabord;
  const portent = new Set(segmentsMur(plan).filter((s) => s.type === 'exterieur' && s.genre !== 'poteaux' && !estHalle(plan, s.piece)).map((s) => s.mur));
  return [...portent].some((m) => etagesPortes(m) < 2) ? RAISONS_ETAGE.leger : null;
}
/** Le prochain étage que le joueur ajouterait ; 2 quand il y en a déjà un. */
export const prochainEtage = (plan: Pick<PlanMaison, 'etages'>): 1 | 2 => (etageDe(plan, 1) ? 2 : 1);

/** Une maison debout dont on change le bas : ce qui tient encore est son ancien plan, et l'étage ne s'y verrait pas. Une maison neuve, elle, se bâtit étage après étage. */
const enAgrandissement = (etat: EtatJeu, id: string): boolean => !!etat.simulation?.chantiers?.some((c) => c.id === id) && !!etat.simulation.batis?.find((b) => b.id === id)?.debout;
/**
 * Ajoute un étage ou un grenier, aussi grand que ce qui est dessous, avec les mêmes pièces : le joueur ôte ou tire ensuite les murs qu'il veut. Un
 * étage garde les murs et les fenêtres du bas ; un grenier est tout en planches, sous le toit.
 */
export function ajouterNiveau(etat: EtatJeu, maisonId: string, n: Niveau): ResultatDetaille {
  const m = maisonDe(etat, maisonId);
  if (!m) return echec(INTROUVABLE.maison);
  const faute = fauteNiveau(m, n) ?? (enAgrandissement(etat, maisonId) ? RAISONS_ETAGE.travaux : null);
  const copie = faute ? null : moule(planDuNiveau(m, appuiDe(m, n)) as PlanMurs, n > 0 && n !== GRENIER);
  if (!copie) return echec(faute ?? RAISONS_ETAGE.halle, contoursMonde(m).flat());
  const ids = numeros(etat);
  // Le mur que des poteaux coupaient en bas redevient d'un seul trait.
  const dessous = daplomb(copie, numeroteur(ids));
  const bois = n === GRENIER;
  const neuf: EtageMaison = { ...enEtage(n, { ...dessous, murs: bois ? dessous.murs.map((x) => ({ ...x, materiau: 'bois' })) : dessous.murs, salles: dessous.salles.map((s) => ({ ...s, sol: 'bois' })) }), pieces: dessous.pieces.map((p) => ({ ...p, sol: 'bois', ...(bois && { mur: 'bois' }) })) };
  const e = copierHauts({ ...m, etages: [neuf], liaisons: [], lucarnes: [] }, (g) => ids.id(g)).etages![0]!;
  const suite = accorderLiaisons(avecEtage(m, n, e));
  const tombe = neTientPlus([m], suite);
  if (tombe !== undefined) return echec(RAISONS_ETAGE.terrasse, contoursMonde(planDuNiveau(suite, tombe)!).flat());
  return { ok: true, etat: { ...etat, maisons: remplacerMaison(etat, suite), compteur: ids.compteur }, cible: { genre: 'maison', maisonId } };
}
/** Tout l'espace sous le toit, d'un seul tenant. Ses bords sont ceux du toit : le joueur n'a pas de murs à tracer. */
function grenierNu(dessous: PlanMurs, sol: string, id: (genre: string) => string): EtageMaison {
  const cote = new Map<string, number>();
  for (const s of dessous.salles) if (!s.cour) for (const m of new Set(s.murs)) cote.set(m, (cote.get(m) ?? 0) + 1);
  const bords = dessous.murs.filter((m) => cote.get(m.id) === 1);
  const noms = new Map([...new Set(bords.flatMap((m) => [m.a, m.b]))].map((c) => [c, id('coin')]));
  const murs = bords.map((m) => ({ id: id('mur'), a: noms.get(m.a)!, b: noms.get(m.b)!, materiau: 'bois' }));
  const num = (genre: 'coin' | 'mur' | 'salle'): string => id(genre === 'salle' ? 'piece' : genre);
  // Là où finissait une cloison, le bord redevient d'un seul trait.
  const g = normaliserMurs({ coins: dessous.coins.flatMap((c) => (noms.has(c.id) ? [{ ...c, id: noms.get(c.id)! }] : [])), murs, ouvertures: [] }, num);
  // Une cour entourée de pièces reste une cour : rien n'est au-dessus d'elle.
  const creuse = (s: Salle): boolean => { const q = contourSalle(g, s).map(({ x, y }) => ({ x, y })); return !dessous.pieces.some((p) => decouper(q).some((c) => Math.abs(aire(intersection(c, p.contour))) > 0.1)); };
  const salles = deduireSalles(g, null, num, sol).map((s) => (creuse(s) ? { ...s, cour: true as const } : s));
  const { dalles: _d, souvenirs: _s, ...nu } = dessous;
  return enEtage(GRENIER, deriver(nu, g, salles));
}
export type Destination = 'etage' | 'grenier' | 'soussol';
/** « Il mène où ? » : pourquoi un escalier parti du niveau `n` ne peut pas mener là ; null : il le peut, que ce niveau existe déjà ou soit à bâtir. */
export function destinations(plan: PlanMaison, n: number): Readonly<Record<Destination, string | null>> {
  const faute = n === GRENIER ? RAISONS_ETAGE.haut : estCommence(plan, n) ? RAISONS_ETAGE.ferme : null;
  if (faute) return { etage: faute, grenier: faute, soussol: n > 0 ? RAISONS_ETAGE.enBas : faute };
  const s = n === 0 ? -1 : n === -1 ? -2 : null;
  const soussol = s === null ? (n > 0 ? RAISONS_ETAGE.enBas : RAISONS_ETAGE.deuxSous) : etageDe(plan, s) ? null : fauteNiveau(plan, s);
  if (n < 0) return { etage: RAISONS_ETAGE.sousTerre, grenier: RAISONS_ETAGE.sousTerre, soussol };
  const k = n === 0 ? 1 : n === 1 ? 2 : null;
  // Un étage commencé sous le grenier ne l'en sépare pas encore.
  const v = niveauxFaits(plan).find((x) => x > n);
  return {
    etage: k === null ? RAISONS_ETAGE.deux : etageDe(plan, k) ? null : fauteNiveau(plan, k),
    grenier: v === GRENIER ? null : v !== undefined ? RAISONS_ETAGE.plusHaut : voisin(plan, n) !== undefined ? RAISONS_ETAGE.dessous : fauteNiveau(plan, GRENIER),
    soussol,
  };
}
const nombre = (etat: EtatJeu, m: PlanMaison, compteur: number): ResultatDetaille => ({ ok: true, etat: { ...etat, maisons: remplacerMaison(etat, m), compteur }, cible: { genre: 'maison', maisonId: m.id } });
/** La maison avec son grenier : le plancher `sol` d'un bord du toit à l'autre. */
export function avecGrenier(m: PlanMaison, sol: string, ids: ReturnType<typeof numeros>): PlanMaison {
  const dessous = moule(planDuNiveau(m, appuiDe(m, GRENIER)) as PlanMurs, false);
  return dessous ? avecEtage(m, GRENIER, grenierNu(dessous, sol, (g) => ids.id(g))) : m;
}
/** « Comme en bas » : les murs, les fenêtres et les pièces du dessous, d'un coup, sur un étage commencé. Le sol déjà peint reste. */
export function commeEnBas(etat: EtatJeu, maisonId: string, n: Niveau): ResultatDetaille {
  const m = maisonDe(etat, maisonId);
  const e = m && etageDe(m, n);
  if (!m || !e?.commence) return echec(INTROUVABLE.maison);
  const r = ajouterNiveau({ ...etat, maisons: remplacerMaison(etat, avecEtage(sansVide(m, 'liaisons', []), n, null)) }, maisonId, n);
  if (!r.ok) return r;
  const neuf = maisonDe(r.etat, maisonId)!;
  const suite = avecEtage({ ...neuf, ...(m.liaisons && { liaisons: m.liaisons }) }, n, { ...etageDe(neuf, n)!, ...(e.dalles && { dalles: e.dalles }) });
  const la = planDuNiveau(suite, n)!;
  const dalles = ecrireCarreaux(new Map([...lireCarreaux(e.dalles)].filter(([k, sol]) => { const c = caseDe(k); const l = lieuEn(la, centreCase(c.x, c.y)); return !!l && l.sol !== sol; })));
  const { dalles: _d, ...nu } = etageDe(suite, n)!;
  return { ...r, etat: { ...r.etat, maisons: remplacerMaison(r.etat, accorderLiaisons(avecEtage(suite, n, { ...nu, ...(dalles.length && { dalles }) }))) } };
}
/** Ôte un niveau vide, et les escaliers qui n'y mènent plus. */
export function retirerNiveau(etat: EtatJeu, maisonId: string, n: Niveau): ResultatDetaille {
  const m = maisonDe(etat, maisonId);
  if (!m || !etageDe(m, n)) return echec(INTROUVABLE.maison);
  if (etat.meubles.some((x) => x.maisonId === maisonId && niveauDuMeuble(x) === n)) return echec(RAISONS_ETAGE.meubles);
  const au = voisin(m, n, n > 0 ? 1 : -1);
  const suite = avecEtage(m, n, null);
  // Sous un grenier, on ôte l'étage si le grenier tient encore sur ce qui reste.
  if (au !== undefined && (au !== GRENIER || !tientDessus(suite, au))) return echec(RAISONS_ETAGE.dessus);
  return { ok: true, etat: { ...etat, maisons: remplacerMaison(etat, accorderLiaisons(suite)) }, cible: { genre: 'maison', maisonId } };
}

// ───────────── Échelles et escaliers ─────────────

/** Richesses permises. */
export const RICHESSES_LIAISON = { echelle: [1, 4], escalier: [3, 9], double: 5 } as const;
const PAS = 0.35;
/** Place au sol, dans le repère de la liaison, et où l'on met le pied en bas et en haut. */
export function formeLiaison({ forme, double }: Pick<Liaison, 'forme' | 'double'>): { l: number; h: number; pied: Vec; tete: Vec } {
  const w = double ? 1.8 : 1;
  if (forme === 'echelle') return { l: 0.98, h: 1.5, pied: { x: 0, y: 0.75 + PAS }, tete: { x: 0, y: 0.75 + PAS } };
  if (forme === 'droit') return { l: w, h: 2.9, pied: { x: 0, y: 1.45 + PAS }, tete: { x: 0, y: -1.45 - PAS } };
  if (forme === 'rond') { const r = double ? 1.65 : 1.15; return { l: 2 * r, h: 2 * r, pied: { x: -0.35, y: r + PAS }, tete: { x: r + PAS, y: r * 0.5 } }; }
  const f = w + 1.2;
  return { l: f, h: f, pied: { x: (w - f) / 2, y: f / 2 + PAS }, tete: { x: f / 2 + PAS, y: (w - f) / 2 } };
}
/** L'emprise au sol, dans le repère de la maison. */
export const empriseLiaison = (x: Pick<Liaison, 'forme' | 'double' | 'x' | 'y' | 'angle'>, marge = 0): Vec[] => { const f = formeLiaison(x); return rectangle(x.x, x.y, f.l + 2 * marge, f.h + 2 * marge, x.angle); };
/** Un de ses bouts, dans le repère de la maison. */
export const boutLiaison = (x: Pick<Liaison, 'forme' | 'double' | 'x' | 'y' | 'angle'>, bout: 'pied' | 'tete'): Vec => versMonde(x, formeLiaison(x)[bout]);
const AU_SOL = 0.06;
/** Cette place est-elle tout entière sur le plancher de ce niveau, sans mur au travers ? */
function surLePlancher(p: PlanMaison, zone: readonly Vec[]): boolean {
  const formes = piecesFermees(p).map((x) => x.contour);
  const milieux = zone.map((a, i) => { const b = zone[(i + 1) % zone.length]!; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; });
  if (![...zone, ...milieux].every((q) => formes.some((f) => contient(f, q, AU_SOL)))) return false;
  return !traverse(p, zone);
}
/** Un mur passe-t-il au travers de cette place ? `zone` : convexe. Le mur est coupé par chacun de ses côtés ; s'il en reste un bout, il la traverse. */
function traverse(p: PlanMaison, zone: readonly Vec[]): boolean {
  const c = { x: zone.reduce((s, q) => s + q.x, 0) / zone.length, y: zone.reduce((s, q) => s + q.y, 0) / zone.length };
  return segmentsMur(p).some((s) => {
    if (s.genre === 'poteaux') return false;
    let [t0, t1] = [0, 1];
    for (const [i, a] of zone.entries()) {
      const b = zone[(i + 1) % zone.length]!;
      const l = distance(a, b);
      const sens = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) < 0 ? -1 : 1;
      const dedans = (q: Vec): number => (sens * ((b.x - a.x) * (q.y - a.y) - (b.y - a.y) * (q.x - a.x))) / l - AU_SOL;
      const [u, v] = [dedans(s.a), dedans(s.b)];
      if (u <= 0 && v <= 0) return false;
      if (u < 0) t0 = Math.max(t0, u / (u - v));
      else if (v < 0) t1 = Math.min(t1, u / (u - v));
    }
    return t1 - t0 > 1e-6;
  });
}
/** Les niveaux qu'une échelle relie vraiment : tous ceux où elle trouve un plancher, d'une traite. Un escalier : ses deux bouts. */
export function niveauxDeLiaison(plan: PlanMaison, x: Liaison): readonly number[] {
  // Un étage que l'on commence n'arrête que l'escalier qui y mène : celui du grenier, au-dessus, y va encore tout droit.
  const commence = estCommence(plan, x.vers);
  const l = niveauxDe(plan).filter((n) => n === x.vers || n === x.de || (!estCommence(plan, n) && !(commence && n > x.vers)));
  if (x.forme !== 'echelle' || x.dehors) return l.includes(x.de) && l.includes(x.vers) && x.de !== x.vers ? [x.de, x.vers] : [];
  const zone = empriseLiaison(x);
  // Un étage commencé n'a pas encore de pièces : l'échelle y arrive là où il y en a dessous.
  const tient = (n: number): boolean => (estCommence(plan, n) ? tient(appuiDe(plan, n)) : surLePlancher(planDuNiveau(plan, n)!, zone));
  const ici = l.find((n) => n >= x.de && n <= x.vers && tient(n));
  if (ici === undefined) return [];
  let [a, b] = [l.indexOf(ici), l.indexOf(ici)];
  while (a > 0 && tient(l[a - 1]!)) a--;
  while (b < l.length - 1 && tient(l[b + 1]!)) b++;
  return b > a ? l.slice(a, b + 1) : [];
}
/** Un étage glissé sous le niveau où il menait : l'escalier déjà bâti arrive à la même hauteur, et reste compté là où on l'a payé. */
function payeLa(plan: PlanMaison, x: Liaison): Liaison {
  // Un grenier seulement commencé ne bâtit rien : compté là, l'escalier ne se ferait jamais.
  if (x.bati === undefined || (x.bati !== x.vers && etageDe(plan, x.bati) && !estCommence(plan, x.bati))) return x;
  const { bati: _b, ...nu } = x;
  return nu;
}
/** Après un niveau ajouté ou ôté : les échelles s'allongent ou se raccourcissent, ce qui ne mène plus nulle part s'en va. */
export function accorderLiaisons<T extends PlanMaison>(plan: T): T {
  const avant = plan.liaisons ?? [];
  // Commencé, et toujours vide : sans escalier qui y mène, il n'en reste rien.
  const perdu = plan.etages?.find((e) => estCommence(plan, e.n) && !e.murs.length && !e.dalles?.length && !avant.some((x) => x.de === e.n || x.vers === e.n));
  if (perdu) return accorderLiaisons(avecEtage(plan, perdu.n, null));
  const liaisons = avant.flatMap((x): Liaison[] => {
    // Un escalier monte d'un seul cran : si un niveau vient s'intercaler, ou s'en va, il mène au suivant.
    const monte = x.forme === 'echelle' && !x.dehors ? undefined : niveauxDe(plan).find((n) => n > x.de && (n === x.vers || !estCommence(plan, n)));
    const y = monte === undefined || monte === x.vers ? payeLa(plan, x) : payeLa(plan, { ...x, vers: monte, ...(monte < x.vers && !estCommence(plan, x.vers) && { bati: x.bati ?? x.vers }) });
    const l = niveauxDeLiaison(plan, y);
    if (!l.length) return [];
    const [de, vers] = [l[0]!, l.at(-1)!];
    return [de === y.de && vers === y.vers ? y : { ...y, de, vers }];
  });
  const lucarnes = sommetDe(plan) > 0 ? plan.lucarnes : undefined;
  if (lucarnes === plan.lucarnes && liaisons.length === avant.length && liaisons.every((x, i) => x === avant[i])) return plan;
  const { liaisons: _l, lucarnes: _u, ...reste } = plan;
  return { ...reste, ...(liaisons.length && { liaisons }), ...(lucarnes && { lucarnes }) } as T;
}

const separees = (a: readonly Vec[], b: readonly Vec[]): boolean => Math.abs(aire(intersection(a, b))) < 0.02;
/** La trappe du dehors, qui descend tout droit dans un sous-sol. */
export const estTrappe = (x: { dehors?: true; de?: number }): boolean => !!x.dehors && (x.de ?? 0) < 0;
/** Ce qui occupe le plancher d'un niveau, dans le repère de la maison : ses meubles, sauf un tapis. */
const meublesDe = (etat: EtatJeu, plan: PlanMaison, n: number): MeublePose[] => etat.meubles.filter((m) => m.maisonId === plan.id && niveauDuMeuble(m) === n && m.type !== 'tapis');
const empriseDuMeuble = (m: MeublePose): Vec[] => { const t = tailleMeuble(m); return rectangle(m.x, m.y, t.l - 0.06, t.h - 0.06, m.angle); };

/** Où arrive un escalier du dehors : sur le balcon, ou devant une porte de l'étage ; une trappe, juste à côté d'elle ; null : nulle part. Dans le repère de la maison. */
export function arriveeDehors(plan: PlanMaison, x: Pick<Liaison, 'forme' | 'double' | 'x' | 'y' | 'angle' | 'vers'> & { de?: number }): Vec | null {
  const haut = planDuNiveau(plan, x.vers);
  const tete = boutLiaison(x, 'tete');
  if (estTrappe(x)) return tete;
  if (!haut) return null;
  if (balconsDe(plan, x.vers).some((b) => b.cases.some((c) => distance(c, tete) < 0.75))) return tete;
  for (const o of placerOuvertures(haut)) {
    const s = o.segment;
    if (o.ouverture.type !== 'porte' || s.type !== 'exterieur' || distance(o.centre, tete) > 1.1) continue;
    return { x: o.centre.x - s.normale.x * 0.6, y: o.centre.y - s.normale.y * 0.6 };
  }
  return null;
}
export type PoseLiaison = Pick<Liaison, 'forme' | 'richesse' | 'double'> & { point: Vec; angle?: number; mene?: Destination };
/** Pourquoi cette liaison ne tient pas là ; null : elle y tient. `sauf` : celle que l'on remplace ou que l'on déplace. */
export function fauteLiaison(etat: EtatJeu, plan: PlanMaison, x: Liaison, sauf?: string): string | null {
  const zone = empriseLiaison(x);
  const autres = (plan.liaisons ?? []).filter((y) => y.id !== sauf);
  // L'un au-dessus de l'autre, c'est au même endroit : à n'importe quel niveau.
  if (autres.some((y) => !separees(zone, empriseLiaison(y)))) return RAISONS_ETAGE.superpose;
  if (x.dehors) {
    if (!arriveeDehors(plan, x)) return RAISONS_ETAGE.sortie;
    if (plan.pieces.some((p) => !estHalle(plan, p.id) && !separees(zone, p.contour))) return RAISONS_ETAGE.mur;
    if (!estTrappe(x)) return null;
    const sous = planDuNiveau(plan, x.de);
    if (!sous || !surLePlancher(sous, zone) || !piecesFermees(sous).some((q) => contient(q.contour, boutLiaison(x, 'pied'), 0))) return RAISONS_ETAGE.trappe;
    return meublesDe(etat, plan, x.de).some((m) => !separees(zone, empriseDuMeuble(m))) ? RAISONS_ETAGE.meuble : null;
  }
  const l = niveauxDeLiaison(plan, x);
  if (l.length < 2) return RAISONS_ETAGE.place;
  for (const n of l) {
    const p = planDuNiveau(plan, n)!;
    if (estCommence(plan, n)) { if (traverse(p, zone)) return RAISONS_ETAGE.mur; continue; }
    if (!surLePlancher(p, zone)) return RAISONS_ETAGE.mur;
    if (meublesDe(etat, plan, n).some((m) => !separees(zone, empriseDuMeuble(m)))) return RAISONS_ETAGE.meuble;
    // On doit pouvoir y mettre le pied.
    const bout = boutLiaison(x, n === l[0] ? 'pied' : 'tete');
    if (!piecesFermees(p).some((q) => contient(q.contour, bout, 0)) || segmentsMur(p).some((s) => s.genre !== 'poteaux' && projeter(bout, s.a, s.b).d < 0.2)) return RAISONS_ETAGE.mur;
  }
  return null;
}
/**
 * Pose une échelle ou un escalier au niveau `n` que l'on regarde ; il monte, ou descend vers un sous-sol. `mene` : où le joueur veut qu'il mène ;
 * absent, à l'étage, ou au grenier si l'étage ne se peut pas. Un niveau qui n'existe pas encore est commencé, vide.
 */
export function poserLiaison(etat: EtatJeu, n: number, q: PoseLiaison): ResultatDetaille {
  const pres = pieceSous(etat, q.point);
  const dedans = pres && !estHalle(pres.maison, pres.piece.id) ? pres.maison : null;
  const trappe = !dedans && q.mene === 'soussol';
  let plan = dedans ?? (trappe ? maisonDessus(etat, q.point) : maisonAupres(etat, q.point));
  if (!plan) return echec(trappe ? RAISONS_ETAGE.trappe : RAISONS_ETAGE.seul);
  const ids = numeros(etat);
  const [min, max] = q.forme === 'echelle' ? RICHESSES_LIAISON.echelle : RICHESSES_LIAISON.escalier;
  const richesse = Math.max(min, Math.min(max, Math.round(q.richesse)));
  const double = q.forme !== 'echelle' && !!q.double && richesse >= RICHESSES_LIAISON.double;
  let de: number = dedans && etageDe(plan, n) ? n : trappe ? -1 : 0;
  let vers: number | undefined = dedans ? undefined : trappe ? 0 : niveauxFaits(plan).find((x) => x > 0);
  if (dedans) {
    const d = destinations(plan, de);
    const ou = q.mene ?? (d.etage && !d.grenier ? 'grenier' : 'etage');
    const faute = d[ou];
    if (faute) return echec(faute, contoursMonde(plan).flat());
    const neuf = (ou === 'grenier' ? GRENIER : ou === 'soussol' ? de - 1 : de === 0 ? 1 : 2) as Niveau;
    [de, vers] = neuf < de ? [neuf, de] : [de, neuf];
    if (!etageDe(plan, neuf)) {
      if (enAgrandissement(etat, plan.id)) return echec(RAISONS_ETAGE.travaux, contoursMonde(plan).flat());
      plan = avecEtage(plan, neuf, etageCommence(neuf, ou));
    }
  }
  if (vers === undefined || (q.forme === 'echelle' && !dedans && !trappe)) return echec(RAISONS_ETAGE.place);
  const local = versLocal(plan, q.point);
  const angle = q.angle !== undefined ? q.angle - plan.angle : 0;
  const base = { id: ids.id('liaison'), forme: q.forme, richesse, de, vers, ...(double && { double: true as const }), ...(!dedans && { dehors: true as const }) };
  // Sous le doigt d'abord, puis un peu à côté, puis tourné : on prend la première place qui convient.
  let faute: string | null = null;
  const [mx, my] = [Math.round(local.x * 4) / 4, Math.round(local.y * 4) / 4];
  const angles = q.angle !== undefined ? [angle] : dedans ? [0, 1, 2, 3].map((k) => (k * Math.PI) / 2) : [0, 1, 2, 3].map((k) => (k * Math.PI) / 2);
  const essais = [0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 2.5].flatMap((r) => (r ? [[r, 0], [-r, 0], [0, r], [0, -r], [r, r], [-r, r], [r, -r], [-r, -r]] : [[0, 0]]) as [number, number][]);
  for (const [dx, dy] of essais) for (const a of angles) {
    const x: Liaison = { ...base, x: mx + dx, y: my + dy, angle: a };
    const f = fauteLiaison(etat, plan, x);
    if (f) { faute ??= f; continue; }
    const suite = accorderLiaisons({ ...plan, liaisons: [...(plan.liaisons ?? []), x] });
    return nombre(etat, suite, ids.compteur);
  }
  return echec(faute ?? RAISONS_ETAGE.place);
}
/** La maison à étages la plus proche, quand on touche juste à côté d'elle. */
function maisonAupres(etat: EtatJeu, p: Vec, loin = 4): PlanMaison | null {
  let mieux: PlanMaison | null = null;
  let d = loin;
  for (const m of etat.maisons) if (sommetDe(m) > 0) for (const c of contoursMonde(m)) c.forEach((a, i) => { const e = projeter(p, a, c[(i + 1) % c.length]!).d; if (e < d) [mieux, d] = [m, e]; });
  return mieux;
}
/** La maison dont une pièce du sous-sol passe sous ce point. */
function maisonDessus(etat: EtatJeu, p: Vec): PlanMaison | null {
  return etat.maisons.find((m) => { const s = estCommence(m, -1) ? null : planDuNiveau(m, -1); return !!s && piecesFermees(s).some((q) => contient(q.contour, versLocal(m, p))); }) ?? null;
}
/** L'échelle ou l'escalier sous ce point, au niveau regardé. */
export function liaisonSous(etat: EtatJeu, p: Vec, n: number, marge = 0.1): { maison: PlanMaison; liaison: Liaison } | null {
  for (const maison of etat.maisons) for (const liaison of maison.liaisons ?? []) {
    if ((liaison.dehors ? [liaison.de, liaison.vers] : niveauxDeLiaison(maison, liaison)).includes(n) && contient(empriseLiaison(liaison, marge), versLocal(maison, p))) return { maison, liaison };
  }
  return null;
}
const changerPlan = (etat: EtatJeu, maisonId: string, f: (m: PlanMaison) => PlanMaison): ResultatDetaille => {
  const m = maisonDe(etat, maisonId);
  return m ? { ok: true, etat: { ...etat, maisons: remplacerMaison(etat, accorderLiaisons(f(m))) } } : echec(INTROUVABLE.maison);
};
const sansVide = (m: PlanMaison, cle: 'liaisons' | 'lucarnes', l: readonly (Liaison | Lucarne)[]): PlanMaison => { const { [cle]: _v, ...reste } = m; return (l.length ? { ...reste, [cle]: l } : reste) as PlanMaison; };
export const retirerLiaison = (etat: EtatJeu, maisonId: string, id: string): ResultatDetaille => changerPlan(etat, maisonId, (m) => sansVide(m, 'liaisons', (m.liaisons ?? []).filter((x) => x.id !== id)));
/** La même liaison, d'une autre richesse : elle se souvient des anciennes, par où l'on passe jusqu'à ce qu'elle soit bâtie. */
function avecRichesse({ anciens, ...x }: Liaison, richesse: number): Liaison {
  const avant = [...new Set([...(anciens ?? []), x.richesse])].filter((r) => r !== richesse);
  return { ...x, richesse, ...(avant.length && { anciens: avant }) };
}
/** Un escalier plus riche, sur place, comme on améliore un meuble. */
export function enrichirLiaison(etat: EtatJeu, maisonId: string, id: string, richesse: number): ResultatDetaille {
  const x = maisonDe(etat, maisonId)?.liaisons?.find((y) => y.id === id);
  if (!x) return echec(INTROUVABLE.maison);
  const [min, max] = x.forme === 'echelle' ? RICHESSES_LIAISON.echelle : RICHESSES_LIAISON.escalier;
  if (richesse < Math.max(min, x.double ? RICHESSES_LIAISON.double : 0) || richesse > max) return echec('Cette richesse n’existe pas.');
  return changerPlan(etat, maisonId, (m) => ({ ...m, liaisons: m.liaisons!.map((y) => (y.id === id ? avecRichesse(y, richesse) : y)) }));
}

// ───────────── Lucarnes ─────────────

/** Le plus haut étage d'abord : c'est son toit que l'on voit. Sous un grenier, le toit est celui de l'étage qui le porte. */
export const niveauDuToit = (plan: PlanMaison): number => niveauxFaits(plan).filter((n) => n !== GRENIER).at(-1)!;
export const ECART_LUCARNES = 1.5;
/** À mi-pente, devant le mur extérieur le plus proche, tournée vers le dehors. */
function calerLucarne(plan: PlanMaison, p: Vec): Pick<Lucarne, 'x' | 'y' | 'angle'> | null {
  const toit = planDuNiveau(plan, niveauDuToit(plan))!;
  if (!piecesFermees(toit).some((q) => contient(q.contour, p, 0.5))) return null;
  let mieux: Pick<Lucarne, 'x' | 'y' | 'angle'> | null = null;
  let d = Infinity;
  for (const s of segmentsMur(toit)) {
    const l = distance(s.a, s.b);
    if (s.type !== 'exterieur' || s.genre || l < 2) continue;
    const q = projeter(p, s.a, s.b);
    if (q.d >= d) continue;
    const t = Math.max(0.9 / l, Math.min(1 - 0.9 / l, q.t));
    [mieux, d] = [{ x: s.a.x + (s.b.x - s.a.x) * t - s.normale.x * 0.95, y: s.a.y + (s.b.y - s.a.y) * t - s.normale.y * 0.95, angle: Math.atan2(s.normale.y, s.normale.x) - Math.PI / 2 }, q.d];
  }
  return mieux;
}
export function poserLucarne(etat: EtatJeu, point: Vec, modele = 0): ResultatDetaille {
  const m = pieceSous(etat, point)?.maison ?? maisonAupres(etat, point, 0.6);
  if (!m || sommetDe(m) <= 0) return echec(RAISONS_ETAGE.lucarne, m ? contoursMonde(m).flat() : undefined);
  const la = calerLucarne(m, versLocal(m, point));
  if (!la) return echec(RAISONS_ETAGE.lucarne);
  if ((m.lucarnes ?? []).some((x) => distance(x, la) < ECART_LUCARNES)) return echec(RAISONS_ETAGE.lucarnes);
  const ids = numeros(etat);
  const x: Lucarne = { id: ids.id('lucarne'), ...la, modele };
  return { ok: true, etat: { ...etat, maisons: remplacerMaison(etat, { ...m, lucarnes: [...(m.lucarnes ?? []), x] }), compteur: ids.compteur }, cible: { genre: 'maison', maisonId: m.id } };
}
export function lucarneSous(etat: EtatJeu, p: Vec): { maison: PlanMaison; lucarne: Lucarne } | null {
  for (const maison of etat.maisons) for (const lucarne of maison.lucarnes ?? []) if (distance(versLocal(maison, p), lucarne) < 0.8) return { maison, lucarne };
  return null;
}
export const retirerLucarne = (etat: EtatJeu, maisonId: string, id: string): ResultatDetaille => changerPlan(etat, maisonId, (m) => sansVide(m, 'lucarnes', (m.lucarnes ?? []).filter((x) => x.id !== id)));
const parDefaut = new WeakMap<PlanMaison, readonly Lucarne[]>();
/** Celles du joueur ; à défaut, le jeu en met : une ou deux par long côté, pour reconnaître une maison à étage. Aucune sur une maison sans étage ni grenier. */
export function lucarnesVues(plan: PlanMaison): readonly Lucarne[] {
  if (sommetDe(plan) <= 0) return [];
  if (plan.lucarnes?.length) return plan.lucarnes;
  let r = parDefaut.get(plan);
  if (r) return r;
  const murs = segmentsMur(planDuNiveau(plan, niveauDuToit(plan))!).filter((s) => s.type === 'exterieur' && !s.genre).map((s) => ({ s, l: distance(s.a, s.b) })).filter((x) => x.l >= 2.2).sort((a, b) => b.l - a.l || b.s.a.y - a.s.a.y || a.s.a.x - b.s.a.x);
  const res: Lucarne[] = [];
  for (const { s, l } of murs.slice(0, 2)) for (const t of l >= 4.6 ? [0.3, 0.7] : [0.5]) {
    const la = calerLucarne(plan, { x: s.a.x + (s.b.x - s.a.x) * t, y: s.a.y + (s.b.y - s.a.y) * t });
    if (la && res.length < 3 && res.every((x) => distance(x, la) >= ECART_LUCARNES)) res.push({ id: `defaut-${res.length}`, ...la, modele: 0 });
  }
  parDefaut.set(plan, (r = res));
  return r;
}

// ───────────── Le balcon ─────────────

/** Un plancher à l'air libre, porté par les poteaux du dessous. `cases` : le milieu de chacune, dans le repère de la maison. */
export interface Balcon { readonly n: number; readonly pieces: readonly PlanMaison['pieces'][number][]; readonly cases: readonly Vec[]; readonly sols: ReadonlyMap<string, number>; /** En m² : toute la galerie, biais compris, quand le plancher la couvre ; sinon ses cases. */ readonly surface: number }
const balcons = new WeakMap<PlanMaison, Map<number, readonly Balcon[]>>();
/** Ce qui est peint à ce niveau au-dessus des poteaux du bas, hors de toute pièce. */
export function balconsDe(plan: PlanMaison, n = 1): readonly Balcon[] {
  let m = balcons.get(plan);
  if (!m) balcons.set(plan, (m = new Map()));
  let r = m.get(n);
  if (r) return r;
  const e = etageDe(plan, n);
  r = [];
  if (e?.dalles && n > 0) {
    const [haut, dessous] = [planDuNiveau(plan, n)!, planDuNiveau(plan, appuiDe(plan, n))!];
    const halles = new Map<string, PlanMaison['pieces'][number][]>();
    for (const p of dessous.pieces) if (estHalle(dessous, p.id)) halles.set(p.salle ?? p.id, [...(halles.get(p.salle ?? p.id) ?? []), p]);
    const peints = lireCarreaux(e.dalles);
    const cases = [...peints].flatMap(([k, sol]) => { const c = caseDe(k); const q = centreCase(c.x, c.y); return lieuEn(haut, q) ? [] : [{ q, sol }]; });
    r = [...halles.values()].flatMap((pieces): Balcon[] => {
      const la = cases.filter(({ q }) => pieces.some((p) => contient(p.contour, q, 0.05)));
      const sols = new Map<string, number>();
      for (const { sol } of la) sols.set(sol, (sols.get(sol) ?? 0) + 0.25);
      if (!la.length) return [];
      const entiere = pieces.reduce((s, p) => s + Math.abs(aire(p.contour)), 0);
      return [{ n, pieces, cases: la.map((x) => x.q), sols, surface: couvre(pieces.map((p) => p.contour), haut, peints) ? entiere : Math.min(entiere, la.length * 0.25) }];
    });
  }
  m.set(n, r);
  return r;
}
/** Les pièces du dessous que ce niveau couvre, en part de leur surface de toit : 1, le toit du dessous a tout à fait disparu. */
export function partCouverte(plan: PlanMaison, n: number): number {
  const ici = planDuNiveau(plan, n);
  const au = niveauxFaits(plan).find((x) => x > n && x !== GRENIER);
  if (!ici || n < 0 || au === undefined) return 0;
  const haut = piecesFermees(planDuNiveau(plan, au)!).map((p) => p.contour);
  const total = ici.pieces.reduce((s, p) => s + Math.abs(aire(p.contour)), 0);
  const pris = ici.pieces.reduce((s, p) => s + haut.reduce((t, h) => t + Math.abs(aire(intersection(p.contour, h))), 0), 0) + balconsDe(plan, au).reduce((s, b) => s + b.surface, 0);
  return total > 0 ? Math.min(1, pris / total) : 0;
}

// ───────────── Construire à un niveau, avec les outils du bas ─────────────

/** Des cases de la grille du monde, comme un sol peint dehors. */
export function enDallages({ terrain }: EtatJeu, cases: ReadonlyMap<number, string>): Dallage[] {
  const [l, h] = [Math.floor(terrain.largeur / COTE_DALLE), Math.floor(terrain.hauteur / COTE_DALLE)];
  return [...new Set(cases.values())].sort().map((sol, i): Dallage => ({ id: `balcon-${i}`, sol, graine: 77, cases: ajouterPlages(masqueVide(l, h), plagesDe([...cases].flatMap(([k, x]) => (x === sol ? [caseDe(k)] : [])), l, h)) }));
}
const vues = new WeakMap<object, { meubles: unknown; par: Map<number, EtatJeu> }>();
/**
 * La partie vue à un niveau, pour les outils de Construire : le plancher d'un balcon y est un sol du dehors, et ce qu'on y a posé, un meuble du
 * dehors. À rendre par `rendreOutils`. La même tant que maisons et meubles n'ont pas changé, sauf l'heure et la vie du pays, toujours d'à présent.
 */
export function vueOutils(etat: EtatJeu, n: number): EtatJeu {
  if (n === 0) return vueDuNiveau(etat, 0);
  let m = vues.get(etat.maisons);
  if (!m || m.meubles !== etat.meubles) vues.set(etat.maisons, (m = { meubles: etat.meubles, par: new Map() }));
  let r = m.par.get(n);
  if (!r) {
    const vue = vueDuNiveau(etat, n);
    const dehors = new Map<number, string>();
    const maisons = vue.maisons.map((h) => {
      if (!h.dalles) return h;
      const [dans, hors] = [new Map<number, string>(), new Map<number, string>()];
      for (const [k, sol] of lireCarreaux(h.dalles)) { const c = caseDe(k); (lieuEn(h, centreCase(c.x, c.y)) ? dans : hors).set(k, sol); }
      if (!hors.size) return h;
      for (const [k, sol] of transposer(hors, h, MONDE)) dehors.set(k, sol);
      const { dalles: _d, ...nu } = h;
      return { ...nu, ...(dans.size && { dalles: ecrireCarreaux(dans) }) };
    });
    // Le sol d'un étage commencé attend ses murs, dehors.
    for (const h of etat.maisons) if (estCommence(h, n)) { const p = planDuNiveau(h, n)!; for (const [k, sol] of transposer(new Map([...lireCarreaux(etageDe(h, n)!.dalles)].filter(([k]) => { const c = caseDe(k); return !lieuEn(p, centreCase(c.x, c.y)); })), h, MONDE)) dehors.set(k, sol); }
    const enceintes = vue.enceintes?.map((h) => { const { dalles: _d, ...nu } = h; return nu; });
    const meubles = vue.meubles.map((x) => { const p = poseMonde(vue, x); return pieceSous({ ...vue, maisons }, p) ? x : rattacherA(x, null, p); });
    m.par.set(n, (r = { ...vue, maisons, meubles, ...(enceintes && { enceintes }), ...(dehors.size && { dallages: enDallages(etat, dehors) }) } as EtatJeu));
  }
  const { maisons, meubles, dallages, enceintes } = r;
  const { enceintes: _e, dallages: _d, ponts: _p, ...reste } = etat;
  return { ...reste, ...(n < 0 && sousTerre(etat)), maisons, meubles, exterieurs: r.exterieurs, traces: r.traces, ...(enceintes && { enceintes }), ...(dallages && { dallages }) };
}
/** Là où un sol peint à ce niveau tiendra : au-dessus des poteaux d'une maison qui a ce niveau, ou de ses pièces si l'étage n'est que commencé. Le reste d'un trait s'en va sans rien dire. */
export const peutPorterUnSol = (etat: EtatJeu, n: number, p: Vec): boolean => etat.maisons.some((h) => etageDe(h, n) && porteUnPlancher(h, n, versLocal(h, p)));
/** Tout le dessus de la galerie que l'on touche, à ce niveau : les cases d'un balcon entier. Vide : il n'y a pas de poteaux dessous. */
export function casesDuBalcon(etat: EtatJeu, n: number, p: Vec): { x: number; y: number }[] {
  const h = n > 0 ? maisonDuBalcon(etat, n, p) : undefined;
  if (!h) return [];
  const [d, ici] = [planDuNiveau(h, appuiDe(h, n))!, planDuNiveau(h, n)!];
  const la = d.pieces.find((q) => estHalle(d, q.id) && contient(q.contour, versLocal(h, p), 0.05))!;
  const coins = la.contour.map((q) => versMonde(h, q));
  const [x0, x1] = [Math.min(...coins.map((q) => q.x)), Math.max(...coins.map((q) => q.x))];
  const [y0, y1] = [Math.min(...coins.map((q) => q.y)), Math.max(...coins.map((q) => q.y))];
  const res: { x: number; y: number }[] = [];
  for (let y = Math.floor(y0 / COTE_DALLE); y < y1 / COTE_DALLE; y++) for (let x = Math.floor(x0 / COTE_DALLE); x < x1 / COTE_DALLE; x++) {
    const q = versLocal(h, centreCase(x, y));
    if (contient(la.contour, q, 0) && !lieuEn(ici, q)) res.push({ x, y });
  }
  return res;
}
/** Le balcon ou la pièce d'une maison, à cet endroit du monde et à ce niveau. */
const maisonDuBalcon = (etat: EtatJeu, n: number, p: Vec): PlanMaison | undefined =>
  etat.maisons.find((h) => { const d = etageDe(h, n) && planDuNiveau(h, appuiDe(h, n)); return !!d && d.pieces.some((q) => estHalle(d, q.id) && contient(q.contour, versLocal(h, p), 0.05)); });
/** Cet escalier trouve-t-il sa place à ce niveau ? Un étage commencé l'attend toujours. */
export const arrive = (m: PlanMaison, x: Liaison, n: number): boolean => estCommence(m, n) || surLePlancher(planDuNiveau(m, n)!, empriseLiaison(x));
/** « Étage », « Grenier » : comment le dire au joueur. */
export const nomDuNiveau = (n: number): string => NOMS_NIVEAU[n] ?? '';
