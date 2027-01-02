import type { EtatJeu, MeublePose, Resultat } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import { boiteMaison, contoursMonde, maisonDe, pieceSous, poseMonde, rattacherA } from './etat';
import { contient, versLocal, versMonde } from './geometrie';
import { composantes } from './graphe';
import type { EtageMaison, Lucarne, Liaison, Niveau, PlanMaison, PlanMurs } from './plan';
import { estEnMurs } from './plan';
import { deriver } from './pont';
import { type Carreaux, caseDe, centreCase, ecrireCarreaux, lireCarreaux, transposer } from './sols-dedans';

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
  return n > 0 ? Math.max(...l.filter((x) => x >= 0 && x < n)) : Math.min(...l.filter((x) => x <= 0 && x > n));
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
    const { n: _n, ...murs } = e;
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
/**
 * L'état vu à un niveau : chaque maison y montre ses murs et ses meubles de ce niveau, et rien d'autre n'existe (ni jardin, ni clôture).
 * Les commandes du modèle y marchent telles quelles. `maisonId` : cette maison seulement. Le bas (0) est l'état lui-même, sans les meubles d'en haut.
 */
export function vueDuNiveau(etat: EtatJeu, n: number, maisonId?: string): EtatJeu {
  const meubles = meublesEnBas(etat.meubles);
  if (n === 0) return meubles === etat.meubles ? etat : { ...etat, meubles };
  const { enceintes: _e, dallages: _d, ponts: _p, ...reste } = etat;
  const maisons = etat.maisons.flatMap((m) => (maisonId !== undefined && m.id !== maisonId ? [] : (planDuNiveau(m, n) ?? [])));
  const la = new Set(maisons.map((m) => m.id));
  return { ...reste, maisons, meubles: etat.meubles.filter((m) => niveauDuMeuble(m) === n && m.maisonId !== null && la.has(m.maisonId)), exterieurs: RIEN, traces: RIEN };
}

/** Un plan ramené dans le repère d'un autre ; lui-même s'il y est déjà. */
function transporter(de: PlanMurs, vers: Pick<PlanMaison, 'x' | 'y' | 'angle'>): PlanMurs {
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
/** Ce niveau tient-il sur celui du dessous ? « Même grandeur ou plus petit. » Un sous-sol, lui, peut être plus grand que la maison. */
export function tientDessus(plan: PlanMaison, n: number): boolean {
  const haut = planDuNiveau(plan, n);
  if (n <= 0 || !haut) return true;
  const dessous = planDuNiveau(plan, appuiDe(plan, n))!.pieces.map((p) => p.contour);
  return haut.pieces.every((p) => p.contour.every((c) => dessous.some((d) => contient(d, c, 0.06))));
}

/** La maison du bas au-dessus ou au-dessous de laquelle est ce plan neuf ; un sous-sol peut déborder de la sienne. */
function hoteDe(etat: EtatJeu, m: PlanMurs): PlanMaison | undefined {
  const b = boiteMaison(m);
  for (const p of [{ x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 }, ...m.coins.map((c) => versMonde(m, c))]) { const s = pieceSous(etat, p); if (s) return s.maison; }
  return etat.maisons.find((h) => contoursMonde(h).some((c) => c.some((p) => contoursMonde(m).some((d) => contient(d, p)))));
}
/**
 * Rend à la partie ce qu'on a changé dans `vueDuNiveau(etat, n, maisonId)`. Un plan neuf (les premiers murs d'un étage) va à la maison sur
 * laquelle il est posé. Ne lève jamais d'erreur : ce qui ne tient pas est refusé, en une phrase.
 */
export function rendreNiveau(etat: EtatJeu, n: Niveau, vue: EtatJeu, maisonId?: string): Resultat {
  const neufs = new Map<string, PlanMurs[]>();
  const hotes = new Map<string, string>();
  for (const m of [...vue.maisons, ...(vue.enceintes ?? [])]) {
    if (!estEnMurs(m)) return { ok: false, raison: 'Cette maison ne peut pas avoir d’étage.' };
    const hote = maisonDe(etat, m.id) ?? (maisonId !== undefined ? maisonDe(etat, maisonId) : hoteDe(etat, m));
    if (!hote) return { ok: false, raison: SANS_APPUI, zone: contoursMonde(m).flat() };
    hotes.set(m.id, hote.id);
    neufs.set(hote.id, [...(neufs.get(hote.id) ?? []), m]);
  }
  const vues = new Set(maisonId !== undefined ? [maisonId] : etat.maisons.filter((m) => etageDe(m, n)).map((m) => m.id));
  const maisons: PlanMaison[] = [];
  for (const m of etat.maisons) {
    const l = neufs.get(m.id);
    if (!l && !vues.has(m.id)) { maisons.push(m); continue; }
    const e = l && reunir(n, l, m);
    const suite = avecEtage(m, n, e?.murs.length ? e : null);
    if (!tientDessus(suite, n)) return { ok: false, raison: SANS_APPUI, zone: contoursMonde(planDuNiveau(suite, n)!).flat() };
    maisons.push(suite);
  }
  const avant = new Set(vueDuNiveau(etat, n, maisonId).meubles.map((m) => m.id));
  const parId = new Map(maisons.map((m) => [m.id, m]));
  const poses: MeublePose[] = [];
  for (const m of vue.meubles) {
    const chez = m.maisonId === null ? undefined : parId.get(hotes.get(m.maisonId) ?? '');
    if (!chez) return { ok: false, raison: 'Ce meuble serait dans le vide : pose-le sur le plancher.' };
    poses.push({ ...(m.maisonId === chez.id ? m : rattacherA(m, chez, poseMonde(vue, m))), auNiveau: n });
  }
  const changes = new Map(poses.map((m) => [m.id, m]));
  const gardes = etat.meubles.flatMap((m) => (avant.has(m.id) ? (changes.get(m.id) ?? []) : [m]));
  const la = new Set(gardes.map((m) => m.id));
  return { ok: true, etat: { ...etat, maisons, meubles: [...gardes, ...poses.filter((m) => !la.has(m.id))], ...(vue.compteur !== undefined && { compteur: vue.compteur }) } };
}

// ───────────────────────────── Quand la maison du bas change ─────────────────────────────

/** Les étages, escaliers et lucarnes de plusieurs maisons que l'on réunit, dans le repère de la première. */
export function fondreHauts(hote: PlanMurs, autres: readonly PlanMurs[]): Hauts {
  if (![hote, ...autres].some(aDesHauts)) return {};
  const tous = [hote, ...autres];
  const etages = NIVEAUX.flatMap((n): EtageMaison[] => {
    const l = tous.flatMap((m) => { const e = planDuNiveau(m, n) as PlanMurs | null; return e ? [e] : []; });
    return l.length ? [reunir(n, l, hote)] : [];
  });
  const poser = (m: PlanMurs) => <T extends Vec & { angle: number }>(x: T): T => (m === hote ? x : { ...x, ...versLocal(hote, versMonde(m, x)), angle: x.angle + m.angle - hote.angle });
  const [liaisons, lucarnes] = [tous.flatMap((m) => (m.liaisons ?? []).map(poser(m))) as Liaison[], tous.flatMap((m) => (m.lucarnes ?? []).map(poser(m))) as Lucarne[]];
  return { ...(etages.length && { etages }), ...(liaisons.length && { liaisons }), ...(lucarnes.length && { lucarnes }) };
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
    siens.forEach((l, i) => { if (l.length) etages[i]!.push({ ...reunir(e.n, l, plan), ...(attente[i]!.length && { souvenirs: attente[i]! }), ...(sols[i]!.size && { dalles: ecrireCarreaux(sols[i]!) }) }); });
  }
  return parts.map((m, i) => {
    const [liaisons, lucarnes] = [(plan.liaisons ?? []).filter((x) => chez(x) === i), (plan.lucarnes ?? []).filter((x) => chez(x) === i)];
    return { ...sansHauts(m), ...(etages[i]!.length && { etages: etages[i]! }), ...(liaisons.length && { liaisons }), ...(lucarnes.length && { lucarnes }) };
  });
}
/** La maison d'un meuble d'en haut a changé de nom ou de repère : il reste où il était, dans celle qui a gardé son plancher. */
export function suivreEnHaut(etat: EtatJeu, m: MeublePose, maisons: readonly PlanMaison[]): MeublePose {
  const pose = poseMonde(etat, m);
  const n = niveauDuMeuble(m);
  const la = (h: PlanMaison): boolean => !!planDuNiveau(h, n) && contoursMonde(planDuNiveau(h, n)!).some((c) => contient(c, pose));
  const chez = maisons.find(la) ?? maisons.find((h) => h.id === m.maisonId) ?? maisons[0];
  const d = chez && versLocal(chez, pose);
  if (!chez || (chez.id === m.maisonId && Math.hypot(d!.x - m.x, d!.y - m.y) < 1e-9 && Math.abs(pose.angle - chez.angle - m.angle) < 1e-9)) return m;
  return rattacherA(m, chez, pose);
}
/** Des identifiants neufs pour tout ce qui est en haut et en bas : la copie d'une maison. */
export function copierHauts(plan: PlanMaison, neuf: (genre: string) => string): Hauts {
  if (!aDesHauts(plan)) return {};
  const etages = (plan.etages ?? []).map((e): EtageMaison => {
    const table = (l: readonly { id: string }[], genre: string): ((v: string) => string) => { const t = new Map(l.map((x) => [x.id, neuf(genre)])); return (v) => t.get(v) ?? v; };
    const [coin, mur, salle] = [table(e.coins, 'coin'), table(e.murs, 'mur'), table(e.salles, 'piece')];
    // Une pièce découpée d'une salle a son propre nom ; la première porte celui de la salle.
    const morceau = table(e.pieces.filter((p) => !e.salles.some((s) => s.id === p.id)), 'piece');
    const piece = (v: string): string => morceau(salle(v));
    return {
      ...e, coins: e.coins.map((c) => ({ ...c, id: coin(c.id) })), murs: e.murs.map((m) => ({ ...m, id: mur(m.id), a: coin(m.a), b: coin(m.b) })),
      salles: e.salles.map((s) => ({ ...s, id: salle(s.id), depart: coin(s.depart), murs: s.murs.map(mur) })), pieces: e.pieces.map((p) => ({ ...p, id: piece(p.id), ...(p.salle !== undefined && { salle: salle(p.salle) }) })),
      ouvertures: e.ouvertures.map((o) => ({ ...o, id: neuf('ouverture'), pieceId: piece(o.pieceId), ...(o.murId !== undefined && { murId: mur(o.murId) }) })), ...(e.souvenirs && { souvenirs: e.souvenirs.map((s) => ({ ...s, id: neuf('piece') })) }),
    };
  });
  return { ...(etages.length && { etages }), ...(plan.liaisons && { liaisons: plan.liaisons.map((x) => ({ ...x, id: neuf('liaison') })) }), ...(plan.lucarnes && { lucarnes: plan.lucarnes.map((x) => ({ ...x, id: neuf('lucarne') })) }) };
}
