import type { EtatJeu, ExterieurPose, MeublePose, Resultat } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import { boiteMaison, compteurDe, contoursMonde, maisonDe, oublierBattants, pieceSous, poseMonde, rattacherA } from './etat';
import { aire, boite, contient, distance, intersection, versLocal, versMonde } from './geometrie';
import { type Numeroteur, composantes } from './graphe';
import { estHalle } from './halles';
import type { Commence, EtageMaison, Lucarne, Liaison, Niveau, PlanMaison, PlanMurs } from './plan';
import { estEnMurs } from './plan';
import { daplomb, deriver } from './pont';
import { type Carreaux, MONDE, caseDe, caseEn, centreCase, cleCase, ecrireCarreaux, lieuEn, lireCarreaux, transposer } from './sols-dedans';

/**
 * Étages, grenier et sous-sols. Ils sont DANS le plan de leur maison (`PlanMaison.etages`) : ils la suivent quand elle bouge, tourne, se
 * copie ou s'annule. Le bas n'a pas changé : tout ce qui lit `pieces`, `murs` ou `ouvertures` d'une maison y lit le bas, et lui seul.
 *
 * Pour travailler sur un étage avec les outils du bas (murs, sols, portes, meubles) : `vueDuNiveau` donne un état où cet étage EST le bas,
 * on y fait le geste, et `rendreNiveau` le rend à la vraie partie.
 */
export const GRENIER = 3;
/** Du plus bas au plus haut. */
export const NIVEAUX: readonly Niveau[] = [-2, -1, 1, 2, GRENIER];
export const estNiveau = (v: unknown): v is Niveau => NIVEAUX.includes(v as Niveau);
export const NOMS_NIVEAU: Readonly<Record<number, string>> = { [-2]: 'Deuxième sous-sol', [-1]: 'Sous-sol', 0: 'Bas', 1: 'Étage', 2: 'Deuxième étage', [GRENIER]: 'Grenier' };

type Hauts = Pick<PlanMaison, 'etages' | 'liaisons' | 'lucarnes'>;
export const aDesHauts = (p: Hauts): boolean => !!(p.etages?.length || p.liaisons?.length || p.lucarnes?.length);
export const etageDe = (plan: Pick<PlanMaison, 'etages'>, n: number): EtageMaison | undefined => plan.etages?.find((e) => e.n === n);
/** Les niveaux de cette maison, le bas compris, du plus bas au plus haut. */
export const niveauxDe = (plan: Pick<PlanMaison, 'etages'>): readonly number[] => [0, ...(plan.etages ?? []).map((e) => e.n)].sort((a, b) => a - b);
/** Le niveau sur lequel repose celui-ci ; pour un sous-sol, celui qu'il porte. Il n'a pas besoin d'exister encore. */
export function appuiDe(plan: Pick<PlanMaison, 'etages'>, n: number): number {
  const l = niveauxDe(plan);
  // Un étage que l'on commence ne porte encore rien : le grenier qui est au-dessus tient toujours sur le niveau d'avant.
  return n > 0 ? Math.max(...l.filter((x) => x >= 0 && x < n && !etageDe(plan, x)?.commence)) : Math.min(...l.filter((x) => x <= 0 && x > n));
}

/** Une maison sans ses étages, ses escaliers ni ses lucarnes ; la même si elle n'en a pas. */
export function sansHauts<T extends PlanMaison>(plan: T): T {
  if (!plan.etages && !plan.liaisons && !plan.lucarnes) return plan;
  const { etages: _e, liaisons: _l, lucarnes: _u, ...bas } = plan;
  return bas as T;
}
const vides = new WeakMap<PlanMaison, Map<number, PlanMurs>>();
/** La maison vue à ce niveau : même identifiant, même place, mais les murs de l'étage. Null : elle n'a pas ce niveau. Gardé en mémoire. */
export function planDuNiveau(plan: PlanMaison, n: number): PlanMaison | null {
  if (n === 0) return sansHauts(plan);
  const e = etageDe(plan, n);
  if (!e) return null;
  let m = vides.get(plan);
  if (!m) vides.set(plan, (m = new Map()));
  let r = m.get(n);
  if (!r) {
    const { dalles: _d, souvenirs: _s, ...cadre } = sansHauts(plan);
    const { n: _n, dehors: _o, balustrade: _r, commence: _c, ...murs } = e;
    m.set(n, (r = { ...cadre, ...murs }));
  }
  return r;
}
/** Ce que l'on écrit d'un niveau : les murs d'un plan, sans ce qui appartient à toute la maison. */
export const enEtage = (n: Niveau, { coins, murs, salles, pieces, ouvertures, souvenirs, dalles }: PlanMurs): EtageMaison =>
  ({ n, coins, murs, salles, pieces, ouvertures, ...(souvenirs?.length && { souvenirs }), ...(dalles?.length && { dalles }) });
/** La maison, ce niveau remplacé ; `null` l'ôte. */
export function avecEtage<T extends PlanMaison>(plan: T, n: Niveau, e: EtageMaison | null): T {
  const etages = [...(plan.etages ?? []).filter((x) => x.n !== n), ...(e ? [e] : [])].sort((a, b) => a.n - b.n);
  const { etages: _e, ...reste } = plan;
  return { ...reste, ...(etages.length && { etages }) } as T;
}

const commences = new WeakMap<PlanMaison, Map<number, boolean>>();
/** Ce niveau n'est-il que commencé, sans une pièce fermée ? Il ne se bâtit pas, le toit du dessous reste, rien n'y compte. */
export function estCommence(plan: PlanMaison, n: number): boolean {
  const e = n ? etageDe(plan, n) : undefined;
  if (!e) return false;
  if (e.commence) return true;
  let m = commences.get(plan);
  if (!m) commences.set(plan, (m = new Map()));
  let r = m.get(n);
  if (r === undefined) {
    const p = planDuNiveau(plan, n)!;
    m.set(n, (r = !p.pieces.some((x) => !estHalle(p, x.id))));
  }
  return r;
}
/** Cet étage commencé porterait-il tout le grenier qu'il y a au-dessus ? Vrai s'il n'y en a pas. */
export function porteLeGrenier(plan: PlanMaison, n: Niveau): boolean {
  const e = etageDe(plan, n);
  if (!e || n >= GRENIER || !etageDe(plan, GRENIER)) return true;
  const { commence: _c, ...nu } = e;
  return e.pieces.length > 0 && tientDessus(avecEtage(plan, n, nu), GRENIER);
}
/** Les niveaux qui comptent : le bas, et ceux qui ne sont pas seulement commencés. */
export const niveauxFaits = (plan: PlanMaison): readonly number[] => niveauxDe(plan).filter((n) => !estCommence(plan, n));
/** Un étage commencé, le même quand il n'a encore rien. */
export const etageCommence = (n: Niveau, commence: Commence): EtageMaison => ({ n, coins: [], murs: [], salles: [], pieces: [], ouvertures: [], commence });

// ───────────────────────────── Les meubles d'un niveau ─────────────────────────────

export const niveauDuMeuble = (m: Pick<MeublePose, 'auNiveau'>): number => m.auNiveau ?? 0;
const bas = new WeakMap<readonly MeublePose[], readonly MeublePose[]>();
/** Les meubles du bas et du dehors : les seuls que le sol du pays connaisse. LA MÊME liste tant qu'aucun n'est à l'étage. */
export function meublesEnBas(meubles: readonly MeublePose[]): readonly MeublePose[] {
  let r = bas.get(meubles);
  if (!r) bas.set(meubles, (r = meubles.some(niveauDuMeuble) ? meubles.filter((m) => !niveauDuMeuble(m)) : meubles));
  return r;
}

// ───────────────────────────── Un étage comme s'il était le bas ─────────────────────────────

const RIEN: readonly never[] = [];
/** Ce qui est posé sur les balcons de ce niveau, dans le monde. */
function dehorsDe(maisons: readonly PlanMaison[], n: number): readonly ExterieurPose[] {
  const l = maisons.flatMap((m) => (etageDe(m, n)?.dehors ?? []).map((x): ExterieurPose => ({ ...x, ...versMonde(m, x), angle: x.angle + m.angle })));
  return l.length ? l : RIEN;
}
/**
 * L'état vu à un niveau : chaque maison y montre ses murs et ses meubles de ce niveau, `exterieurs` est ce qui est posé sur ses balcons, et rien
 * d'autre n'existe (ni jardin, ni clôture).
 * Les commandes du modèle y marchent telles quelles. `maisonId` : cette maison seulement. Le bas (0) est l'état lui-même, sans les meubles d'en haut.
 */
export function vueDuNiveau(etat: EtatJeu, n: number, maisonId?: string): EtatJeu {
  const meubles = meublesEnBas(etat.meubles);
  if (n === 0) return meubles === etat.meubles ? etat : { ...etat, meubles };
  const { enceintes: _e, dallages: _d, ponts: _p, ...reste } = etat;
  const ici = maisonId === undefined ? etat.maisons : etat.maisons.filter((m) => m.id === maisonId);
  const tous = ici.flatMap((m) => planDuNiveau(m, n) ?? []);
  // Un étage commencé : ses murs sont libres, comme en bas ceux qui ne ferment encore rien.
  const maisons = tous.every((m) => m.pieces.length) ? tous : tous.filter((m) => m.pieces.length);
  const libres = tous.filter((m) => !m.pieces.length && m.murs?.length);
  const la = new Set(maisons.map((m) => m.id));
  // Un balcon dont l'étage est rouvert : ses meubles y sont toujours, comme en bas ceux du dehors.
  const rouverts = new Map(tous.filter((m) => !m.pieces.length).map((m) => [m.id, m]));
  const meublesIci = etat.meubles.flatMap((m): MeublePose[] => {
    if (niveauDuMeuble(m) !== n || m.maisonId === null) return [];
    const h = rouverts.get(m.maisonId);
    return la.has(m.maisonId) ? [m] : h ? [rattacherA(m, null, { ...versMonde(h, m), angle: m.angle + h.angle })] : [];
  });
  return { ...reste, maisons, ...(libres.length && { enceintes: libres }), meubles: meublesIci, exterieurs: dehorsDe(ici, n), traces: RIEN, compteur: compteurDe(etat) };
}

/** Un plan ramené dans le repère d'un autre ; lui-même s'il y est déjà. */
export function transporter(de: PlanMurs, vers: Pick<PlanMaison, 'x' | 'y' | 'angle'>): PlanMurs {
  if (de.x === vers.x && de.y === vers.y && de.angle === vers.angle) return de;
  const f = <T extends Vec>(c: T): T => ({ ...c, ...versLocal(vers, versMonde(de, c)) });
  return { ...de, ...(de.dalles && { dalles: ecrireCarreaux(transposer(lireCarreaux(de.dalles), de, vers)) }), x: vers.x, y: vers.y, angle: vers.angle, coins: de.coins.map(f), pieces: de.pieces.map((p) => ({ ...p, contour: p.contour.map(f) })), ...(de.souvenirs && { souvenirs: de.souvenirs.map((s) => ({ ...s, contour: s.contour.map(f) })) }) };
}
/** Un seul niveau fait de plusieurs morceaux qui ne se touchent pas, dans le repère de `vers`. */
function reunir(n: Niveau, morceaux: readonly PlanMurs[], vers: Pick<PlanMaison, 'x' | 'y' | 'angle'>): EtageMaison {
  const l = morceaux.map((m) => transporter(m, vers));
  if (l.length === 1) return enEtage(n, l[0]!);
  const sols: Carreaux = new Map(l.flatMap((p) => [...lireCarreaux(p.dalles)]));
  return enEtage(n, {
    ...l[0]!, coins: l.flatMap((p) => p.coins), murs: l.flatMap((p) => p.murs), salles: l.flatMap((p) => p.salles), pieces: l.flatMap((p) => p.pieces), ouvertures: l.flatMap((p) => p.ouvertures),
    souvenirs: l.flatMap((p) => p.souvenirs ?? []), dalles: ecrireCarreaux(sols),
  });
}
export const SANS_APPUI = 'Un étage ne dépasse pas la maison du dessous.';
const DESSUS = 'L’étage du dessus ne tiendrait plus : change-le d’abord.';
const DABORD = 'Il y a encore un niveau plus loin : enlève-le d’abord.';
const DANS_LE_VIDE = 'Ce meuble serait dans le vide : pose-le sur le plancher.';
const SANS_PLANCHER = 'Cet objet serait dans le vide : pose-le sur le plancher du balcon.';

/** Jeu permis entre un mur et celui du dessous (m). */
const JEU = 0.06;
/** Tout ce contour est-il au-dessus de ceux-là ? Une cour, un creux ou un trou du dessous comptent, même loin des coins. Tous convexes. */
function couvert(haut: readonly Vec[], dessous: readonly (readonly Vec[])[]): boolean {
  const dessus = (c: Vec): boolean => dessous.some((d) => contient(d, c, JEU));
  if (!haut.every(dessus)) return false;
  const manque = Math.abs(aire(haut)) - dessous.reduce((s, d) => s + Math.abs(aire(intersection(haut, d))), 0);
  if (manque < 0.02) return true;
  if (manque > JEU * haut.reduce((s, c, i) => s + distance(c, haut[(i + 1) % haut.length]!), 0) + 0.02) return false;
  // Une lisière tout du long, ou un petit trou au milieu ? On regarde partout.
  const b = boite(haut);
  for (let y = b.y0; y <= b.y1; y += 0.2) for (let x = b.x0; x <= b.x1; x += 0.2) if (contient(haut, { x, y }) && !dessus({ x, y })) return false;
  return true;
}
/** Ce point (repère de la maison) est-il au-dessus d'une galerie à poteaux, là où ce niveau peut avoir un balcon ? */
export function surPoteaux(plan: PlanMaison, n: number, c: Vec): boolean {
  const d = n > 0 ? planDuNiveau(plan, appuiDe(plan, n)) : null;
  return !!d && d.pieces.some((p) => estHalle(d, p.id) && contient(p.contour, c, 0.05));
}
const carreauxLus = new WeakMap<NonNullable<EtageMaison['dalles']>, Carreaux>();
function carreauxDe(dalles: NonNullable<EtageMaison['dalles']>): Carreaux {
  let l = carreauxLus.get(dalles);
  if (!l) carreauxLus.set(dalles, (l = lireCarreaux(dalles)));
  return l;
}
/** Ce point (repère de la maison) est-il sur le plancher d'un balcon de ce niveau : une case peinte, hors de toute pièce, sur des poteaux ? */
export function surBalcon(plan: PlanMaison, n: number, c: Vec): boolean {
  const dalles = etageDe(plan, n)?.dalles;
  if (!dalles) return false;
  const k = caseEn(c);
  return carreauxDe(dalles).has(cleCase(k.x, k.y)) && !lieuEn(planDuNiveau(plan, n)!, c) && surPoteaux(plan, n, c);
}
/** Ce point (repère de la maison) est-il au-dessus d'une pièce fermée du niveau qui porte celui-ci ? */
export function surLeBas(plan: PlanMaison, n: number, c: Vec): boolean {
  const d = n > 0 ? planDuNiveau(plan, appuiDe(plan, n)) : null;
  return !!d && d.pieces.some((p) => !estHalle(d, p.id) && contient(p.contour, c, 0.05));
}
/** Un plancher peint ici tient : sur des poteaux, ou, tant que l'étage n'est que commencé, au-dessus de la maison, en attendant ses murs. */
export const porteUnPlancher = (plan: PlanMaison, n: number, c: Vec): boolean => surPoteaux(plan, n, c) || (estCommence(plan, n) && surLeBas(plan, n, c));
const tenus = new WeakMap<PlanMaison, Map<number, boolean>>();
/** Ce niveau tient-il sur celui du dessous ? « Même grandeur ou plus petit. » Un sous-sol, lui, peut être plus grand que la maison. Gardé en mémoire. */
export function tientDessus(plan: PlanMaison, n: number): boolean {
  const haut = planDuNiveau(plan, n);
  if (n <= 0 || !haut) return true;
  let m = tenus.get(plan);
  if (!m) tenus.set(plan, (m = new Map()));
  let r = m.get(n);
  if (r === undefined) {
    const dessous = planDuNiveau(plan, appuiDe(plan, n))!.pieces.map((p) => p.contour);
    const balcon = [...lireCarreaux(haut.dalles).keys()].map((k) => { const c = caseDe(k); return centreCase(c.x, c.y); }).filter((c) => !lieuEn(haut, c));
    r = haut.pieces.every((p) => couvert(p.contour, dessous)) && (haut.coins ?? []).every((c) => dessous.some((d) => contient(d, c, JEU))) && balcon.every((c) => porteUnPlancher(plan, n, c));
    m.set(n, r);
  }
  return r;
}
/** Un niveau qui tenait dans `avant` ne tient plus dans `apres`. Celui qui ne tenait déjà pas ne bloque rien. */
export const neTientPlus = (avant: readonly PlanMaison[], apres: PlanMaison): number | undefined =>
  apres.etages?.find((e) => !tientDessus(apres, e.n) && !avant.some((m) => etageDe(m, e.n) && !tientDessus(m, e.n)))?.n;

/** La maison du bas au-dessus ou au-dessous de laquelle est ce plan neuf ; un sous-sol peut déborder de la sienne. */
function hoteDe(etat: EtatJeu, m: PlanMurs): PlanMaison | undefined {
  const b = boiteMaison(m);
  for (const p of [{ x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 }, ...m.coins.map((c) => versMonde(m, c))]) { const s = pieceSous(etat, p); if (s) return s.maison; }
  return etat.maisons.find((h) => contoursMonde(h).some((c) => c.some((p) => contoursMonde(m).some((d) => contient(d, p)))));
}
/** L'état d'une table (portes, volets), `ids` pris dans `vue` et le reste dans `etat`. */
function reporter<T>(etat: Readonly<Record<string, T>> | undefined, vue: Readonly<Record<string, T>> | undefined, ids: ReadonlySet<string>): Readonly<Record<string, T>> | undefined {
  if (etat === vue || ![...ids].some((id) => etat?.[id] !== vue?.[id])) return etat;
  return { ...Object.fromEntries(Object.entries(etat ?? {}).filter(([id]) => !ids.has(id))), ...Object.fromEntries(Object.entries(vue ?? {}).filter(([id]) => ids.has(id))) };
}
/**
 * Rend à la partie ce qu'on a changé dans `vueDuNiveau(etat, n, maisonId)` : murs, sols, portes et leur état, habitudes, toit, meubles, et ce qui
 * est sur les balcons. Un sol peint hors des pièces (`vue.dallages`) devient le plancher d'un balcon s'il est sur des poteaux. Un plan neuf (les
 * premiers murs d'un étage) va à la maison sur laquelle il est posé. Ne lève jamais d'erreur : ce qui ne tient pas est refusé, en une phrase.
 */
export function rendreNiveau(etat: EtatJeu, n: Niveau, vue: EtatJeu, maisonId?: string, suivre?: (avant: PlanMaison, apres: PlanMaison) => PlanMaison | { raison: string; zone?: Vec[] }): Resultat {
  if (!estNiveau(n)) return { ok: false, raison: 'Ce niveau n’existe pas.' };
  const neufs = new Map<string, PlanMurs[]>();
  const hotes = new Map<string, string>();
  for (const m of [...vue.maisons, ...(vue.enceintes ?? [])]) {
    const hote = maisonDe(etat, m.id) ?? (maisonId !== undefined ? maisonDe(etat, maisonId) : estEnMurs(m) ? hoteDe(etat, m) : undefined);
    if (!hote) return { ok: false, raison: SANS_APPUI, zone: contoursMonde(m).flat() };
    if (!estEnMurs(m) || !estEnMurs(hote)) return { ok: false, raison: 'Cette maison ne peut pas avoir d’étage.' };
    if (n < 0 && m.ouvertures.some((o) => o.type === 'fenetre')) return { ok: false, raison: 'Il n’y a pas de fenêtre sous la terre.' };
    hotes.set(m.id, hote.id);
    neufs.set(hote.id, [...(neufs.get(hote.id) ?? []), m]);
  }
  const vues = new Set(maisonId !== undefined ? [maisonId] : etat.maisons.filter((m) => etageDe(m, n)).map((m) => m.id));
  // Peint hors des pièces : le plancher d'un balcon. Ce qui n'était que le sol d'une pièce ôtée s'en va avec elle.
  const peints: Carreaux = new Map((vue.dallages ?? []).flatMap((d) => [...lireCarreaux([{ sol: d.sol, x: 0, y: 0, cases: d.cases }])]));
  const maisons: PlanMaison[] = [];
  for (const m of etat.maisons) {
    const l = neufs.get(m.id);
    if (!l && !vues.has(m.id)) { maisons.push(m); continue; }
    const avant = etageDe(m, n);
    let e = l && (l.length === 1 && avant && l[0] === planDuNiveau(m, n) ? avant : reunir(n, l, m));
    if (!e?.murs.length) {
      if ((n === 1 && etageDe(m, 2)) || (n === -1 && etageDe(m, -2))) return { ok: false, raison: DABORD, zone: contoursMonde(m).flat() };
      // Un étage que l'on commence n'a pas encore de murs : il attend.
      e = avant?.commence && etageCommence(n, avant.commence);
    } else if (avant?.commence && !e.commence && (!e.pieces.length || !porteLeGrenier(avecEtage(m, n, e), n))) e = { ...e, commence: avant.commence };
    let suite = avecEtage(m, n, e ?? null);
    // On l'avait commencé, et une pièce vient de s'y fermer : le sol peint d'avance est le sien. Ce qui en dépasse s'en va, il n'y a pas de terrasse.
    const ferme = !!avant?.commence && !estCommence(suite, n);
    if (e && peints.size) {
      const sols: Carreaux = new Map([...transposer(peints, MONDE, m)].filter(([k, sol]) => { const c = caseDe(k); const q = centreCase(c.x, c.y); const dans = lieuEn(planDuNiveau(suite, n)!, q); return dans ? ferme && dans.sol !== sol : porteUnPlancher(suite, n, q); }));
      if (sols.size) suite = avecEtage(suite, n, (e = { ...e, dalles: ecrireCarreaux(new Map([...lireCarreaux(e.dalles), ...sols])) }));
    }
    // Ce qu'on règle pour toute la maison, d'où qu'on le fasse.
    const regle = l?.find((x) => x.id === m.id);
    if (regle) for (const k of ['toit', 'habitude', 'habitudeVolets'] as const) if (regle[k] !== m[k]) suite = { ...suite, [k]: regle[k] };
    // Le balcon d'un niveau plus haut suit les poteaux que l'on vient de tirer à celui-ci.
    const suivie = suivre?.(m, suite);
    if (suivie && 'raison' in suivie) return { ok: false, ...suivie };
    if (suivie) suite = suivie;
    const tombe = tientDessus(suite, n) ? neTientPlus([m], suite) : n;
    if (tombe !== undefined) return { ok: false, raison: tombe === n ? SANS_APPUI : DESSUS, zone: contoursMonde(planDuNiveau(suite, tombe)!.pieces.length ? planDuNiveau(suite, tombe)! : suite).flat() };
    maisons.push(suite);
  }
  // Un trait qui dépasse un peu, la lisière d'un balcon de travers, le sol d'une pièce qu'on vient d'ôter : ce qui n'a pas de poteaux s'en va sans
  // rien dire. Un trait tout entier dans le vide, lui, est refusé. On ne juge que ce qui vient d'être peint.
  const deja: Carreaux = new Map(etat.maisons.flatMap((h) => [...transposer(lireCarreaux(etageDe(h, n)?.dalles), h, MONDE)]));
  const neufsPeints = [...peints].flatMap(([k, sol]) => { const c = caseDe(k); return deja.get(k) === sol ? [] : [centreCase(c.x, c.y)]; });
  const tient = (p: Vec): boolean => {
    const proche = (h: PlanMaison): boolean => { const q = versLocal(h, p); return porteUnPlancher(h, n, q) || !!(planDuNiveau(h, n) && lieuEn(planDuNiveau(h, n)!, q)); };
    return maisons.some(proche) || etat.maisons.some(proche);
  };
  if (neufsPeints.length && !neufsPeints.some(tient)) return { ok: false, raison: 'Un balcon tient à la maison : commence contre un de ses murs.', zone: [neufsPeints[0]!] };
  const touchees = new Set([...vues, ...hotes.values()]);
  const balconDe = (p: Vec): PlanMaison | undefined => maisons.find((h) => touchees.has(h.id) && surBalcon(h, n, versLocal(h, p)));

  // ── Les meubles.
  const avant = new Set(vueDuNiveau(etat, n, maisonId).meubles.map((m) => m.id));
  const parId = new Map(maisons.map((m) => [m.id, m]));
  const ici: EtatJeu = { ...vue, maisons: maisons.flatMap((m) => planDuNiveau(m, n) ?? []), enceintes: [] };
  const poses: MeublePose[] = [];
  const vieux = new Map(etat.meubles.map((m) => [m.id, m]));
  for (const m of vue.meubles) {
    const pose = poseMonde(vue, m);
    const sien = m.maisonId === null ? undefined : parId.get(hotes.get(m.maisonId) ?? '');
    const sous = pieceSous(ici, pose)?.maison.id;
    const chez = sien && (sous === sien.id || surBalcon(sien, n, versLocal(sien, pose))) ? sien : sous !== undefined ? parId.get(sous) : balconDe(pose);
    if (!chez) return { ok: false, raison: DANS_LE_VIDE, zone: [{ x: pose.x, y: pose.y }] };
    const rendu = { ...(m.maisonId === chez.id ? m : rattacherA(m, chez, pose)), auNiveau: n };
    // Il n'a pas bougé : aller et venir d'un repère à l'autre ne le décale pas d'un cheveu.
    const v = vieux.get(m.id);
    poses.push(v && v.maisonId === chez.id && distance(v, rendu) < 1e-9 && Math.abs(v.angle - rendu.angle) < 1e-9 ? { ...rendu, x: v.x, y: v.y, angle: v.angle } : rendu);
  }
  const changes = new Map(poses.map((m) => [m.id, m]));
  const gardes = etat.meubles.flatMap((m) => (avant.has(m.id) ? (changes.get(m.id) ?? []) : [m]));
  const la = new Set(gardes.map((m) => m.id));

  // ── Ce qui est posé sur les balcons.
  const dehors = new Map<string, ExterieurPose[]>();
  for (const x of vue.exterieurs) {
    const h = balconDe(x);
    if (!h) return { ok: false, raison: SANS_PLANCHER, zone: [{ x: x.x, y: x.y }] };
    dehors.set(h.id, [...(dehors.get(h.id) ?? []), { ...x, ...versLocal(h, x), angle: x.angle - h.angle }]);
  }
  const finies = maisons.map((h) => {
    const e = touchees.has(h.id) ? etageDe(h, n) : undefined;
    const l = dehors.get(h.id);
    // La balustrade n'est pas dans la vue : elle reste ce qu'elle était, tant qu'il y a un plancher.
    const garde = e?.dalles ? etageDe(maisonDe(etat, h.id)!, n)?.balustrade : undefined;
    if (!e || (!e.dehors && !l && e.balustrade === garde)) return h;
    const { dehors: _o, balustrade: _r, ...nu } = e;
    return avecEtage(h, n, { ...nu, ...(l && { dehors: l }), ...(garde && { balustrade: garde }) });
  });

  const battants = new Set([vueDuNiveau(etat, n, maisonId), vue].flatMap((e) => [...e.maisons, ...(e.enceintes ?? [])]).flatMap((m) => m.ouvertures.map((o) => o.id)));
  const [portes, volets] = [reporter(etat.portes, vue.portes, battants), reporter(etat.volets, vue.volets, battants)];
  return {
    ok: true,
    etat: oublierBattants({
      ...etat, maisons: finies, meubles: [...gardes, ...poses.filter((m) => !la.has(m.id))], ...(portes && { portes }), ...(volets && { volets }),
      ...(vue.compteur !== undefined && { compteur: Math.max(vue.compteur, etat.compteur ?? 0) }),
    }),
  };
}

// ───────────────────────────── Quand la maison du bas change ─────────────────────────────

/** Les étages, escaliers et lucarnes de plusieurs maisons que l'on réunit, dans le repère de la première. */
export function fondreHauts(hote: PlanMurs, autres: readonly PlanMurs[]): Hauts {
  if (![hote, ...autres].some(aDesHauts)) return {};
  const tous = [hote, ...autres];
  const poser = (m: PlanMurs) => <T extends Vec & { angle: number }>(x: T): T => (m === hote ? x : { ...x, ...versLocal(hote, versMonde(m, x)), angle: x.angle + m.angle - hote.angle });
  const etages = NIVEAUX.flatMap((n): EtageMaison[] => {
    const l = tous.flatMap((m) => { const e = planDuNiveau(m, n) as PlanMurs | null; return e ? [e] : []; });
    const dehors = tous.flatMap((m) => (etageDe(m, n)?.dehors ?? []).map(poser(m)));
    const otes = tous.flatMap((m) => (etageDe(m, n)?.balustrade?.otes ?? []).map((o) => (m === hote ? o : versLocal(hote, versMonde(m, o)))));
    const modele = tous.map((m) => etageDe(m, n)?.balustrade?.modele).find((x) => x);
    // Un étage commencé reste commencé tant qu'aucune des maisons n'y a de pièce ; sinon, son sol peint d'avance s'en va.
    const clos = l.some((m) => m.pieces.length) && !(n < GRENIER && tous.some((m) => etageDe(m, n)?.commence && etageDe(m, GRENIER)));
    const commence = clos ? undefined : tous.map((m) => etageDe(m, n)?.commence).find((x) => x);
    const chez = tous.filter((m) => etageDe(m, n));
    const nets = clos ? l.map((m, i) => {
      if (m.pieces.length || !m.dalles) return m;
      const { dalles, ...nu } = m;
      // Son balcon, lui, a déjà ses poteaux : il reste.
      const la = ecrireCarreaux(new Map([...lireCarreaux(dalles)].filter(([k]) => { const c = caseDe(k); return surPoteaux(chez[i]!, n, centreCase(c.x, c.y)); })));
      return la.length ? { ...nu, dalles: la } : nu;
    }) : l;
    return l.length ? [{ ...reunir(n, nets, hote), ...(commence && { commence }), ...(dehors.length && { dehors }), ...((modele || otes.length) && { balustrade: { ...(modele && { modele }), ...(otes.length && { otes }) } }) }] : [];
  });
  const [liaisons, lucarnes] = [tous.flatMap((m) => (m.liaisons ?? []).map(poser(m))) as Liaison[], tous.flatMap((m) => (m.lucarnes ?? []).map(poser(m))) as Lucarne[]];
  return { ...(etages.length && { etages }), ...(liaisons.length && { liaisons }), ...(lucarnes.length && { lucarnes }) };
}
/** Des maisons que l'on vient de réunir : deux étages qui se touchent n'ont plus qu'un mur entre eux, comme en bas. */
export function hautsDaplomb<T extends PlanMaison>(plan: T, id: Numeroteur): T {
  if (!plan.etages) return plan;
  const net = { ...plan, etages: plan.etages.map((e) => (e.murs.length ? { ...e, ...enEtage(e.n, daplomb(planDuNiveau(plan, e.n) as PlanMurs, id)) } : e)) };
  return { ...net, etages: net.etages.map((e) => (e.dehors ? { ...e, dehors: e.dehors.map((x) => recaler(net, e.n, x)) } : e)) };
}
/** La maison `plan` vient d'être coupée en `parts`, dans le même repère : chacune garde ce qui est au-dessus et au-dessous d'elle. */
export function partagerHauts(plan: PlanMurs, parts: readonly PlanMurs[]): readonly PlanMurs[] {
  if (!aDesHauts(plan) || parts.length < 2) return parts;
  const chez = (p: Vec): number => Math.max(0, parts.findIndex((m) => m.pieces.some((q) => contient(q.contour, p, 0.06))));
  const milieu = (l: readonly Vec[]): Vec => ({ x: l.reduce((s, p) => s + p.x, 0) / l.length, y: l.reduce((s, p) => s + p.y, 0) / l.length });
  const etages = parts.map((): EtageMaison[] => []);
  for (const e of plan.etages ?? []) {
    const entier = planDuNiveau(plan, e.n) as PlanMurs;
    const siens = parts.map((): PlanMurs[] => []);
    const sols = parts.map((): Carreaux => new Map());
    for (const [k, sol] of lireCarreaux(e.dalles)) { const c = caseDe(k); sols[chez(centreCase(c.x, c.y))]!.set(k, sol); }
    const attente = parts.map((_, i) => (e.souvenirs ?? []).filter((s) => chez(milieu(s.contour)) === i));
    for (const c of composantes(entier)) {
      const murs = new Set(c.murs.map((m) => m.id));
      const { dalles: _d, souvenirs: _s, ...nu } = entier;
      const d = deriver(nu, c, entier.salles.filter((s) => murs.has(s.murs[0]!)));
      siens[chez(milieu(d.coins))]!.push(d);
    }
    const dehors = parts.map((_, i) => (e.dehors ?? []).filter((x) => chez(x) === i));
    const rampe = (i: number): EtageMaison['balustrade'] => { const { modele } = e.balustrade ?? {}; const otes = (e.balustrade?.otes ?? []).filter((o) => chez(o) === i); return sols[i]!.size && (modele || otes.length) ? { ...(modele && { modele }), ...(otes.length && { otes }) } : undefined; };
    const mene = (i: number): boolean => !!e.commence && (sols[i]!.size > 0 || !!plan.liaisons?.some((x) => (x.vers === e.n || x.de === e.n) && chez(x) === i));
    siens.forEach((l, i) => { if (l.length || mene(i)) etages[i]!.push({ ...(l.length ? reunir(e.n, l, plan) : etageCommence(e.n, e.commence!)), ...(e.commence && { commence: e.commence }), ...(dehors[i]!.length && { dehors: dehors[i]! }), ...(rampe(i) && { balustrade: rampe(i)! }), ...(attente[i]!.length && { souvenirs: attente[i]! }), ...(sols[i]!.size && { dalles: ecrireCarreaux(sols[i]!) }) }); });
  }
  return parts.map((m, i) => {
    const [liaisons, lucarnes] = [(plan.liaisons ?? []).filter((x) => chez(x) === i), (plan.lucarnes ?? []).filter((x) => chez(x) === i)];
    return { ...sansHauts(m), ...(etages[i]!.length && { etages: etages[i]! }), ...(liaisons.length && { liaisons }), ...(lucarnes.length && { lucarnes }) };
  });
}
/** Un point d'un balcon que l'on vient de refaire à la case : le plus proche où il y a encore du plancher, à moins d'un mètre ; lui-même s'il n'y en a pas. */
function recaler<T extends Vec>(h: PlanMaison, n: number, p: T): T {
  if (surBalcon(h, n, p) || lieuEn(planDuNiveau(h, n)!, p)) return p;
  for (const r of [0.1, 0.25, 0.5, 0.75]) for (let k = 0; k < 8; k++) { const q = { x: p.x + r * Math.cos((k * Math.PI) / 4), y: p.y + r * Math.sin((k * Math.PI) / 4) }; if (surBalcon(h, n, q)) return { ...p, ...q }; }
  return p;
}
/** Ce qui est posé là-haut tient-il encore ? Le premier meuble, ou le premier objet de balcon, qui serait dans le vide. */
export function enLAir(maisons: readonly PlanMaison[], meubles: readonly MeublePose[]): Vec | undefined {
  for (const h of maisons) {
    for (const e of h.etages ?? []) for (const x of e.dehors ?? []) if (!surBalcon(h, e.n, x)) return versMonde(h, x);
    for (const m of meubles) if (m.auNiveau && m.maisonId === h.id && !(etageDe(h, m.auNiveau) && (surBalcon(h, m.auNiveau, m) || planDuNiveau(h, m.auNiveau)!.pieces.some((p) => contient(p.contour, m, 0.01))))) return versMonde(h, m);
  }
  return undefined;
}
/** La maison d'un meuble d'en haut a changé de nom ou de repère : il reste où il était, dans celle qui a gardé son plancher. */
export function suivreEnHaut(etat: EtatJeu, m: MeublePose, maisons: readonly PlanMaison[]): MeublePose {
  const pose = poseMonde(etat, m);
  const n = niveauDuMeuble(m);
  const la = (h: PlanMaison): boolean => !!planDuNiveau(h, n) && (contoursMonde(planDuNiveau(h, n)!).some((c) => contient(c, pose)) || surBalcon(h, n, versLocal(h, pose)));
  const chez = maisons.find(la) ?? maisons.find((h) => h.id === m.maisonId) ?? maisons[0];
  const d = chez && versLocal(chez, pose);
  const cale = chez && etageDe(chez, n) && recaler(chez, n, d!);
  if (cale && cale !== d) return { ...rattacherA(m, chez, pose), x: cale.x, y: cale.y };
  if (!chez || (chez.id === m.maisonId && Math.hypot(d!.x - m.x, d!.y - m.y) < 1e-9 && Math.abs(pose.angle - chez.angle - m.angle) < 1e-9)) return m;
  return rattacherA(m, chez, pose);
}
/** Des identifiants neufs pour tout ce qui est en haut et en bas : la copie d'une maison. Rien n'y est encore bâti : ses escaliers oublient ce qu'ils étaient. */
export function copierHauts(plan: PlanMaison, neuf: (genre: string) => string): Hauts {
  if (!aDesHauts(plan)) return {};
  const etages = (plan.etages ?? []).map((e): EtageMaison => {
    const table = (l: readonly { id: string }[], genre: string): ((v: string) => string) => { const t = new Map(l.map((x) => [x.id, neuf(genre)])); return (v) => t.get(v) ?? v; };
    const [coin, mur, salle] = [table(e.coins, 'coin'), table(e.murs, 'mur'), table(e.salles, 'piece')];
    // Une pièce découpée d'une salle a son propre nom ; la première porte celui de la salle.
    const morceaux = new Map(e.pieces.flatMap((p): [string, string][] => (p.salle !== undefined && p.id.startsWith(`${p.salle}~`) ? [[p.id, salle(p.salle) + p.id.slice(p.salle.length)]] : [])));
    const morceau = table(e.pieces.filter((p) => !morceaux.has(p.id) && !e.salles.some((s) => s.id === p.id)), 'piece');
    const piece = (v: string): string => morceaux.get(v) ?? morceau(salle(v));
    return {
      ...e, coins: e.coins.map((c) => ({ ...c, id: coin(c.id) })), murs: e.murs.map((m) => ({ ...m, id: mur(m.id), a: coin(m.a), b: coin(m.b) })),
      salles: e.salles.map((s) => ({ ...s, id: salle(s.id), depart: coin(s.depart), murs: s.murs.map(mur) })), pieces: e.pieces.map((p) => ({ ...p, id: piece(p.id), ...(p.salle !== undefined && { salle: salle(p.salle) }) })),
      ouvertures: e.ouvertures.map((o) => ({ ...o, id: neuf('ouverture'), pieceId: piece(o.pieceId), ...(o.murId !== undefined && { murId: mur(o.murId) }) })), ...(e.souvenirs && { souvenirs: e.souvenirs.map((s) => ({ ...s, id: neuf('piece') })) }), ...(e.dehors && { dehors: e.dehors.map((x) => ({ ...x, id: neuf('objet') })) }),
    };
  });
  return { ...(etages.length && { etages }), ...(plan.liaisons && { liaisons: plan.liaisons.map(({ bati: _b, anciens: _a, ...x }) => ({ ...x, id: neuf('liaison') })) }), ...(plan.lucarnes && { lucarnes: plan.lucarnes.map((x) => ({ ...x, id: neuf('lucarne') })) }) };
}
