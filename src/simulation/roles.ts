import { MEUBLES } from '../donnees/meubles';
import { OUVERTURES_PAR_DEFAUT, RECETTES_OUVERTURES } from '../donnees/recettes';
import { CHEFS_D_OEUVRE, estBijou } from '../donnees/recettes';
import type { IdRessource } from '../donnees/ressources';
import type { EtatJeu, MeublePose } from '../jeu/contrat';
import { pieceSous, poseMonde, tailleMeuble } from '../modele';
import type { Vec } from '../rendu/contrat';
import type { PlanMaison } from '../modele/plan';
import { batiMaisonDe, estFait, meubleDe } from './bati';
import type { Activite, Personne, Stock } from './contrat';
import { FROIDEUR_FEU } from './donnees/besoins';
import { BAIN, BAINS, BEAUTE, BIJOUX_CHEZ_SOI, BOIS_SEC, ETUDE, LITS, LIVRES, SAISIE, type FicheTapis, SEL, TABLE, TAPIS, TAPIS_MIN, TRIES, VEILLEE, VITRES } from './donnees/roles';
import { pointDEau } from './eau';
import { maisonsPrises } from './familles-union';
import { ID_JOUEUR } from './donnees/depart';
import type { IdPorte } from './donnees/habits';
import { porterDepuisLeDebut, toutRendre } from './habits';
import { MINUTES_JOUR, type Monde, froideur, mettre, noter, quantite } from './monde';
import { logementDe } from './roche';
import { auSol } from './niveaux-grille';
import type { EtatRoles } from './roles-etat';
import { conteneursDe, prendre } from './stocks';
import { type ResultatTache, commander } from './taches';

/**
 * LE RÔLE DE CHAQUE MEUBLE. Rien ne tourne tant que `simulation.roles` est absent (`activerRoles`) : la partie est alors la même qu'avant. Un meuble n'agit
 * que bâti ; ceux d'une maison louée à une famille sont à elle. Tous les nombres : `donnees/roles.ts`.
 */

/** RÉGLAGE. L'état lui-même si c'est déjà fait. Va aux pays déjà créés : rien n'y est moins bon qu'avant. */
export const activerRoles = (etat: EtatJeu): ResultatTache =>
  etat.simulation?.roles && !etat.simulation.roles.manteaux ? { ok: true, etat } : commander(etat, (m) => {
    if (m.sim.roles) return manteauxDAvant(m);
    if (m.sim.seulement) return { raison: 'Les meubles ne servent pas encore ici.' };
    m.sim.roles = { depuis: m.sim.pas };
    return undefined;
  });
/** Avant le chapitre 6, un manteau se faisait en le mettant, pour deux ans. Ceux qui servent encore deviennent l'objet que l'on porte ; il ne s'use plus. */
function manteauxDAvant(m: Monde): undefined {
  const { manteaux, ...roles } = m.sim.roles!;
  m.sim.roles = roles;
  for (const [id, fin] of Object.entries(manteaux ?? {})) if (fin > m.sim.pas && m.sim.personnes.some((p) => p.id === id)) porterDepuisLeDebut(m, id, 'manteaux');
  return undefined;
}
type Sim = Pick<Monde, 'sim'>;
/** Ce qui s'offre à n'importe qui : une tapisserie en réserve. Elle ne part que si l'on n'a pas ce qu'ils aiment d'abord. */
export const aOffrir = (m: Sim) => (m.sim.roles ? m.sim.ranges?.find((r) => r.type === 'tapisserie') : undefined);
export const TAPISSERIE_DITE = 'une tapisserie';
const ecrire = (m: Monde, r: Partial<EtatRoles>): void => void (m.sim.roles = { ...m.sim.roles!, ...r });

// ───────────── Ce qui est posé ─────────────

interface Pose extends Vec { readonly id: string; readonly type: string; readonly niveau: number; readonly logement: string | null }
interface Siege extends Pose { readonly places: number; readonly auNiveau?: number; readonly table: string; readonly entrain: number; /** Le regard, vers la table ; et le sens du siège, pour s'y mettre à plusieurs. */ readonly angle: number; readonly long: Vec }
interface Poses {
  readonly sieges: readonly Siege[];
  /** Combien de convives tiennent à chaque table, les sièges comptés. */
  readonly tables: readonly (Pose & { readonly convives: number })[];
  readonly bains: readonly Pose[];
  /** Le meilleur bureau, et le meilleur instrument, de chaque maison. */
  readonly etude: ReadonlyMap<string, number>;
  readonly musique: ReadonlyMap<string, number>;
  /** Le plus beau tapis de chaque maison. */
  readonly tapis: ReadonlyMap<string, FicheTapis>;
  /** Pièces à l'abri. */
  readonly abri: number;
  /** Sortes de beaux meubles. */
  readonly beaux: number;
  /** Estime par jour des chefs-d'œuvre d'orfèvre exposés dans la maison. */
  readonly chefs: number;
}
/** Du milieu d'un siège au bord d'une table tournée. */
function auBord(p: Vec, t: Vec & { l: number; h: number; angle: number }): number {
  const [c, s] = [Math.cos(t.angle), Math.sin(t.angle)];
  const [dx, dy] = [p.x - t.x, p.y - t.y];
  return Math.hypot(Math.max(0, Math.abs(dx * c + dy * s) - t.l / 2), Math.max(0, Math.abs(dy * c - dx * s) - t.h / 2));
}
/** Vers le point du bord le plus proche, sinon vers le milieu. */
function versLeBord(p: Vec, t: Vec & { l: number; h: number; angle: number }): number {
  const [c, s] = [Math.cos(t.angle), Math.sin(t.angle)];
  const [dx, dy] = [p.x - t.x, p.y - t.y];
  const [u, v] = [Math.max(-t.l / 2, Math.min(t.l / 2, dx * c + dy * s)), Math.max(-t.h / 2, Math.min(t.h / 2, dy * c - dx * s))];
  const q = { x: t.x + u * c - v * s, y: t.y + u * s + v * c };
  return Math.hypot(q.x - p.x, q.y - p.y) < 0.02 ? Math.atan2(t.y - p.y, t.x - p.x) : Math.atan2(q.y - p.y, q.x - p.x);
}
let connus: { meubles: unknown; faits: unknown; maisons: unknown; creusees: unknown; prises: unknown; r: Poses } | null = null;
/** Gardé tant qu'aucun meuble n'est posé, déplacé, retiré ni fini. */
export function posesDe(etat: EtatJeu): Poses {
  const [faits, creusees, prises] = [etat.simulation?.faits, etat.simulation?.montagne?.creusees, maisonsPrises(etat)];
  if (connus && connus.meubles === etat.meubles && connus.faits === faits && connus.maisons === etat.maisons && connus.creusees === creusees && connus.prises === prises) return connus.r;
  const la = etat.meubles.flatMap((f: MeublePose) => {
    const fiche = MEUBLES[f.type];
    if (!fiche || !estFait(etat, f.id) || (f.maisonId !== null && prises.has(f.maisonId))) return [];
    const { l, h } = tailleMeuble(f);
    return [{ ...poseMonde(etat, f), id: f.id, type: f.type, maisonId: f.maisonId, niveau: fiche.niveau, logement: logementDe(etat, f), categorie: fiche.categorie, l, h, ...(f.auNiveau && { auNiveau: f.auNiveau }) }];
  });
  const de = (c: string): typeof la => la.filter((x) => x.categorie === c);
  const tables = de('table').map((t) => ({ ...t, reste: Math.max(1, Math.floor((2 * (t.l + t.h)) / TABLE.couvert)) }));
  const sieges = de('siege').flatMap((s): Siege[] => {
    const t = tables.filter((x) => x.logement === s.logement && x.auNiveau === s.auNiveau && x.reste > 0).map((x) => ({ x, d: auBord(s, x) })).filter((x) => x.d <= TABLE.siege).sort((a, b) => a.d - b.d)[0]?.x;
    if (!t) return [];
    const places = Math.min(t.reste, Math.max(1, Math.floor(Math.max(s.l, s.h) / TABLE.assise)));
    t.reste -= places;
    return [{ id: s.id, type: s.type, niveau: s.niveau, logement: s.logement, x: s.x, y: s.y, places, ...(s.auNiveau && { auNiveau: s.auNiveau }), table: t.id, entrain: TABLE.entrain + TABLE.parNiveau * (t.niveau - 1), angle: versLeBord(s, t), long: s.l >= s.h ? { x: Math.cos(s.angle), y: Math.sin(s.angle) } : { x: -Math.sin(s.angle), y: Math.cos(s.angle) } }];
  });
  const mieux = (l: typeof la, dit: (x: (typeof la)[number]) => number): Map<string, number> => {
    const r = new Map<string, number>();
    for (const x of l) if (x.logement !== null) r.set(x.logement, Math.max(r.get(x.logement) ?? 0, dit(x)));
    return r;
  };
  const tapis = new Map<string, FicheTapis>();
  for (const x of la) {
    const t = Object.hasOwn(TAPIS, x.type) ? TAPIS[x.type as keyof typeof TAPIS] : undefined;
    if (t && x.logement !== null && x.l * x.h >= TAPIS_MIN - 1e-6 && t.bois > (tapis.get(x.logement)?.bois ?? 0)) tapis.set(x.logement, t);
  }
  const r: Poses = {
    tapis,
    sieges, tables: tables.map((t) => ({ id: t.id, type: t.type, niveau: t.niveau, logement: t.logement, x: t.x, y: t.y, convives: Math.max(1, Math.floor((2 * (t.l + t.h)) / TABLE.couvert)) })),
    bains: la.filter((x) => Object.hasOwn(BAINS, x.type)),
    etude: mieux(de('bureau'), (x) => ETUDE.base + ETUDE.parNiveau * (x.niveau - 1)), musique: mieux(la.filter((x) => Object.hasOwn(VEILLEE.instruments, x.type)), (x) => VEILLEE.instruments[x.type]!),
    abri: la.reduce((n, x) => n + ((c) => (c && 'or' in c ? c.or : 0))(MEUBLES[x.type]!.capacite), 0),
    chefs: CHEFS_D_OEUVRE.reduce((n, t) => n + (la.some((x) => x.type === t && x.maisonId !== null) ? BIJOUX_CHEZ_SOI.chefs[t] : 0), 0),
    beaux: new Set(la.filter((x) => x.niveau >= BEAUTE.niveau && !Object.hasOwn(BIJOUX_CHEZ_SOI.chefs, x.type)).map((x) => x.type)).size,
  };
  connus = { meubles: etat.meubles, faits, maisons: etat.maisons, creusees, prises, r };
  return r;
}
/** Chez elle : là où est son lit ; sans lit, la maison où elle se trouve. */
function chezElle(m: Pick<Monde, 'etat'>, p: Pick<Personne, 'lit' | 'x' | 'y'>): string | null {
  const lit = meubleDe(m.etat, p.lit);
  return lit ? logementDe(m.etat, lit) : logementDe(m.etat, { maisonId: pieceSous(m.etat, p)?.maison.id ?? null, x: p.x, y: p.y });
}
/** Où est son lit. `lit` n'est pas toujours un meuble (une hutte est un objet du dehors, un lit rangé ou retiré n'est plus là) : c'est alors là où elle se tient, comme pour `chezElle`. */
function pointDuLit(m: Pick<Monde, 'etat'>, p: Pick<Personne, 'lit' | 'x' | 'y'>): Vec {
  const lit = meubleDe(m.etat, p.lit);
  return lit ? poseMonde(m.etat, lit) : p;
}

// ───────────── Dormir ─────────────

/** Ce que l'on récupère dans ce lit, par rapport à un lit de planches. */
export const sommeilDuLit = (m: Pick<Monde, 'etat' | 'sim'>, id: string): number => (m.sim.roles ? LITS.sommeil[(MEUBLES[meubleDe(m.etat, id)?.type ?? '']?.niveau ?? 2) - 1] ?? 1 : 1);
export const reveilDuLit = (m: Pick<Monde, 'etat' | 'sim'>, id: string | undefined): number => (m.sim.roles && id !== undefined ? LITS.reveil[(MEUBLES[meubleDe(m.etat, id)?.type ?? '']?.niveau ?? 1) - 1] ?? 0 : 0);

// ───────────── Le tapis ─────────────

/** Le plus beau tapis de ce logement ; undefined : aucun, ou ces règles sont éteintes. */
export const tapisDe = (m: Pick<Monde, 'etat' | 'sim'>, logement: string): FicheTapis | undefined => { if (!m.sim.roles) return undefined; const { tapis } = posesDe(m.etat); return tapis.size ? tapis.get(logement) : undefined; };

// ───────────── Manger à table ─────────────

const siegeDe = (m: Pick<Monde, 'etat'>, id: string): Siege | undefined => posesDe(m.etat).sieges.find((s) => s.id === id);
/** Un siège libre devant une table, tout près : il y porte son repas. */
function siegeLibre(m: Monde, p: Personne): Siege | null {
  if (!m.sim.roles || p.statut === 'libre' || p.etage !== undefined || p.mene) return null;
  const { sieges } = posesDe(m.etat);
  let mieux: Siege | null = null;
  let d: number = TABLE.portee;
  for (const s of sieges) {
    // On s'assied là où l'on est, pas à l'étage d'au-dessus.
    if (s.auNiveau !== p.auNiveau) continue;
    const e = Math.hypot(s.x - p.x, s.y - p.y);
    if (s.logement === null || e >= d || (m.sim.inaccessibles[`s:${s.id}`] ?? 0) > m.sim.pas) continue;
    if (m.sim.personnes.filter((q) => q.id !== p.id && q.activite.genre === 'manger' && q.activite.siege === s.id).length >= s.places) continue;
    [mieux, d] = [s, e];
  }
  return mieux;
}
/** Il vient de se servir : s'il y a une table et un siège libre à côté, il va s'y asseoir avant de manger. */
export function passerATable(m: Monde, p: Personne): Personne {
  const a = p.activite;
  if (!m.sim.roles || a.genre !== 'manger' || a.etape !== 'faire' || a.siege !== undefined) return p;
  const s = siegeLibre(m, p);
  return s ? { ...p, activite: { ...a, etape: 'aller', siege: s.id } } : p;
}
type Rejoindre = (m: Monde, p: Personne, but: Vec & { portee: number; etage?: number }) => { ou: 'la' | 'route' | 'impossible'; p: Personne };
/** Où se tenir pour s'asseoir là. */
export const abordDuSiege = (m: Pick<Monde, 'etat'>, id: string): (Vec & { portee: number; etage?: number }) | null => { const s = siegeDe(m, id); return s ? { x: s.x, y: s.y, portee: 1.1, ...auSol(s.auNiveau) } : null; };
/** Une minute de plus vers la table. Arrivé, l'entrain monte ; le siège parti ou hors d'atteinte, il mange debout. */
export function sAttabler(m: Monde, p: Personne, rejoindre: Rejoindre): Personne {
  const { siege, ...a } = p.activite;
  const s = siegeDe(m, siege!);
  const debout: Personne = { ...p, chemin: [], activite: { ...a, etape: 'faire' } };
  if (!s) return debout;
  const r = rejoindre(m, p, abordDuSiege(m, s.id)!);
  if (r.ou === 'route') return r.p;
  if (r.ou === 'la') return { ...r.p, chemin: [], moral: Math.min(1, p.moral + s.entrain), activite: { ...p.activite, etape: 'faire' } };
  m.sim.inaccessibles = { ...m.sim.inaccessibles, [`s:${s.id}`]: m.sim.pas + 300 };
  return debout;
}
/** Où elle est assise, pour le dessin : à plusieurs sur un banc, chacun sa place. Null : le siège n'est plus là. */
export function placeAssise(m: Pick<Monde, 'etat' | 'sim'>, p: Personne, id: string): (Vec & { angle: number }) | null {
  const s = siegeDe(m, id);
  if (!s) return null;
  const l = m.sim.personnes.filter((q) => q.activite.genre === 'manger' && q.activite.etape === 'faire' && q.activite.siege === id);
  const d = (Math.max(0, l.findIndex((q) => q.id === p.id)) - (l.length - 1) / 2) * TABLE.assise;
  return { x: s.x + s.long.x * d, y: s.y + s.long.y * d, angle: s.angle };
}
/** Une grande table dans cette maison : la noce y gagne. */
export const fetesATable = (m: Pick<Monde, 'etat' | 'sim'>, maisonId: string | undefined): number => (m.sim.roles && maisonId !== undefined && posesDe(m.etat).tables.some((t) => t.logement === maisonId && t.convives >= TABLE.noces) ? TABLE.fete : 0);

// ───────────── Se laver ─────────────

/** Combien de fois plus longtemps il peut geler avant de prendre un rhume. */
export const protegeDuFroid = (m: Sim, id: string): number => { const b = m.sim.roles?.bains?.[id]; return b && m.sim.pas - b.pas < BAIN.protege * MINUTES_JOUR ? b.sain : 1; };
/** Le feu de cette maison, s'il a de quoi chauffer l'eau. */
const feuDuBain = (m: Monde, logement: string | null): Stock | undefined => (logement === null ? undefined : m.sim.stocks.find((s) => s.genre === 'foyer' && conteneursDe(m.etat).get(s.id)?.maisonId === logement && quantite(s.contenu, 'bois') >= BAIN.feu));
/** Le soir, avant de se coucher : tous les six jours, un bain s'il y en a un près de son lit, et de l'eau à côté. L'hiver, seulement s'il peut le chauffer. Null : pas ce soir. */
export function allerAuBain(m: Monde, p: Personne): Activite | null {
  const r = m.sim.roles;
  if (!r || p.statut === 'libre' || p.lit === undefined || p.etage !== undefined || p.mene || m.heure < BAIN.heures[0]) return null;
  const { bains } = posesDe(m.etat);
  if (!bains.length || m.sim.pas - (r.bains?.[p.id]?.pas ?? -Infinity) < BAIN.tous * MINUTES_JOUR - 360) return null;
  const lit = meubleDe(m.etat, p.lit);
  if (!lit) return null;
  const [chez, ou] = [logementDe(m.etat, lit), poseMonde(m.etat, lit)];
  for (const b of [...bains].sort((x, y) => BAINS[y.type]!.entrain - BAINS[x.type]!.entrain || (x.id < y.id ? -1 : 1))) {
    if (b.logement !== chez || Math.hypot(b.x - ou.x, b.y - ou.y) > BAIN.portee || Math.hypot(b.x - p.x, b.y - p.y) > BAIN.portee * 2) continue;
    if ((m.sim.inaccessibles[`n:${b.id}`] ?? 0) > m.sim.pas || m.sim.personnes.some((q) => q.id !== p.id && q.activite.genre === 'se_laver' && q.activite.meubleId === b.id)) continue;
    if ((froideur(m) >= FROIDEUR_FEU && !feuDuBain(m, b.logement)) || !pointDEau(m, b, BAIN.eau)) continue;
    return { genre: 'se_laver', etape: 'aller', meubleId: b.id, lieu: { x: b.x, y: b.y, portee: Math.max(...((t) => [t.l, t.h])(tailleMeuble(meubleDe(m.etat, b.id)!))) / 2 + 0.9 } };
  }
  return null;
}
/** Il sort du bain : l'entrain, et de quoi mieux tenir au froid. */
export function sortirDuBain(m: Monde, p: Personne): Personne {
  const f = meubleDe(m.etat, p.activite.meubleId);
  const fiche = BAINS[f?.type ?? ''];
  if (!f || !fiche || !m.sim.roles) return p;
  const feu = feuDuBain(m, logementDe(m.etat, f));
  ecrire(m, { bains: { ...m.sim.roles.bains, [p.id]: { pas: m.sim.pas, sain: fiche.sain } } });
  return { ...p, moral: Math.min(1, p.moral + fiche.entrain * (feu ? 1 : 0.5)) };
}

// ───────────── Apprendre ─────────────

/** Ce que l'on apprend en plus chez soi, avec un bureau ou un pupitre. */
export const etudeDe = (m: Pick<Monde, 'etat' | 'sim'>, p: Pick<Personne, 'lit' | 'x' | 'y'>): number => { if (!m.sim.roles) return 0; const { etude } = posesDe(m.etat); return etude.size ? etude.get(chezElle(m, p) ?? '') ?? 0 : 0; };

// ───────────── L'argent et les marchandises ─────────────

/** Pièces que les cachettes et les coffres-forts gardent à l'abri. */
export const piecesALAbri = (m: Pick<Monde, 'etat' | 'sim'>): number => (m.sim.roles ? posesDe(m.etat).abri : 0);
/** Un prêteur peut-il prendre cela, là ? Ni ce qui est au coffre, ni de quoi vivre ou travailler. */
export function saisissable(m: Pick<Monde, 'etat'>, s: Stock, r: IdRessource, nourrit: boolean): boolean {
  if (nourrit || (SAISIE.jamais as readonly string[]).includes(r) || s.genre === 'foyer' || s.baluchon || s.charrette) return false;
  const type = conteneursDe(m.etat).get(s.id)?.type;
  return !(SAISIE.coffres as readonly string[]).includes(type ?? '');
}

// ───────────── La beauté ─────────────

/** Estime gagnée par jour grâce aux beaux meubles. */
export const estimeDesMeubles = (m: Pick<Monde, 'etat' | 'sim'>): number => (m.sim.roles ? Math.min(BEAUTE.max, posesDe(m.etat).beaux * BEAUTE.parSorte) : 0);
/** Combien de fois plus de visiteurs elle attire. */
export const attraitDesMeubles = (m: Pick<Monde, 'etat' | 'sim'>): number => 1 + (BEAUTE.visiteurs * estimeDesMeubles(m)) / BEAUTE.max;

// ───────────── Les vitres ─────────────

/** Ce modèle de fenêtre demande-t-il du verre ? D'après sa recette. */
export const estVitree = (style: string): boolean => (RECETTES_OUVERTURES[style]?.materiaux.verre ?? 0) > 0;
let vitrees: { maisons: unknown; batis: unknown; r: ReadonlyMap<string, number> } | null = null;
/**
 * Combien de fenêtres de cette maison ont vraiment leurs vitres : du modèle voulu, bâties, et dont le devis a pris du verre. Ne comptent pas celles qui furent bâties sans
 * matériaux, au début d'une partie (`offerts`), ni celles d'avant les modèles, sans `style` : elles restent ordinaires.
 */
function nombreVitrees(etat: EtatJeu, h: PlanMaison): number {
  const l = h.ouvertures.filter((o) => o.type === 'fenetre');
  const b = batiMaisonDe(etat, h.id);
  let n = 0;
  for (const style of new Set(l.flatMap((o) => (o.style !== undefined && estVitree(o.style) ? [o.style] : [])))) {
    const voulues = l.filter((o) => o.style === style).length;
    if (!etat.simulation?.batis) { n += voulues; continue; }
    const cle = `fenetres/fenetre/${style}`;
    const anciennes = style === OUVERTURES_PAR_DEFAUT.fenetre ? l.filter((o) => o.style === undefined).length : 0;
    n += Math.max(0, Math.min(voulues, Math.floor((b?.postes[cle] ?? 0) - (b?.offerts?.[cle] ?? 0) - anciennes + 1e-6)));
  }
  return n;
}
/** Part des fenêtres vitrées de chaque maison qui en a. Gardé tant que rien ne se bâtit. */
export function vitresDe(etat: EtatJeu): ReadonlyMap<string, number> {
  const batis = etat.simulation?.batis;
  if (vitrees && vitrees.maisons === etat.maisons && vitrees.batis === batis) return vitrees.r;
  const r = new Map(etat.maisons.flatMap((h): [string, number][] => { const n = nombreVitrees(etat, h); return n ? [[h.id, n / h.ouvertures.filter((o) => o.type === 'fenetre').length]] : []; }));
  vitrees = { maisons: etat.maisons, batis, r };
  return r;
}
/** Pour l'écran : les fenêtres de cette maison, et combien sont vitrées. Null : aucune fenêtre, ou les rôles sont éteints. */
export function lireVitres(etat: EtatJeu, maisonId: string): { fenetres: number; vitrees: number } | null {
  const h = etat.maisons.find((x) => x.id === maisonId);
  const fenetres = h?.ouvertures.filter((o) => o.type === 'fenetre').length ?? 0;
  return h && fenetres && etat.simulation?.roles ? { fenetres, vitrees: nombreVitrees(etat, h) } : null;
}
const vitree = (m: Pick<Monde, 'etat' | 'sim'>, maisonId: string | undefined): number => (m.sim.roles && maisonId !== undefined ? vitresDe(m.etat).get(maisonId) ?? 0 : 0);
/** Ce que laissent passer les murs de cette maison sans feu, et ce que rend son feu, par rapport à la même sans une vitre. */
export const froidSousVitres = (m: Pick<Monde, 'etat' | 'sim'>, maisonId: string | undefined): number => 1 - VITRES.sansFeu * vitree(m, maisonId);
export const feuSousVitres = (m: Pick<Monde, 'etat' | 'sim'>, maisonId: string | undefined): number => 1 + VITRES.feu * vitree(m, maisonId);
/** Entrain gagné à s'éveiller dans la clarté. */
export const clarteDuMatin = (m: Pick<Monde, 'etat' | 'sim'>, maisonId: string | undefined): number => VITRES.clarte * vitree(m, maisonId);
/** Estime gagnée par jour : le village voit briller les maisons toutes vitrées. */
export const estimeDesVitres = (m: Pick<Monde, 'etat' | 'sim'>): number => (m.sim.roles ? Math.min(VITRES.max, [...vitresDe(m.etat).values()].filter((x) => x >= 1).length * VITRES.parMaison) : 0);

// ───────────── Les choses de prix ─────────────

/** Ce que gardent les meubles de ses propres maisons : ni ce qui traîne, ni ce qui est dehors, ni chez une famille. */
export function rangeChezSoi(m: Pick<Monde, 'etat' | 'sim'>, r: IdRessource): number {
  let n = 0;
  for (const s of m.sim.stocks) {
    const q = s.genre === 'reserve' ? quantite(s.contenu, r) : 0;
    const maison = q > 0 ? conteneursDe(m.etat).get(s.id)?.maisonId ?? null : null;
    if (maison !== null && !maisonsPrises(m.etat).has(maison)) n += q;
  }
  return n;
}
export const livresChezSoi = (m: Pick<Monde, 'etat' | 'sim'>): number => Math.floor(rangeChezSoi(m, 'livres') + 1e-6);
/** Estime gagnée par jour grâce aux livres. */
export const estimeDesLivres = (m: Pick<Monde, 'etat' | 'sim'>): number => (m.sim.roles ? Math.min(LIVRES.max, livresChezSoi(m) * LIVRES.parLivre) : 0);
/** Estime gagnée par jour grâce aux bijoux que porte le personnage du joueur, et aux chefs-d'œuvre exposés. Un bijou au coffre, ou sur quelqu'un d'autre, ne compte pas (décision du créateur). */
export const estimeDesBijoux = (m: Pick<Monde, 'etat' | 'sim'>): number => (m.sim.roles ? Math.min(BIJOUX_CHEZ_SOI.max, posesDe(m.etat).chefs + Object.values(m.sim.roles.parures?.[ID_JOUEUR] ?? {}).reduce((n, o) => n + (estBijou(o) ? BIJOUX_CHEZ_SOI.par[o] : 0), 0)) : 0);
/** Tout ce qu'une belle maison donne d'estime par jour : ses meubles, ses livres, ses bijoux. */
export const estimeDeLaMaison = (m: Pick<Monde, 'etat' | 'sim'>): number => estimeDesMeubles(m) + estimeDesLivres(m) + estimeDesBijoux(m);

// ───────────── Le dehors ─────────────

/** Part du bois que l'on épargne à ce feu, grâce à celui d'un bûcher : il est sec. */
export function boisSec(m: Pick<Monde, 'etat' | 'sim'>, feu: Vec): number {
  if (!m.sim.roles) return 0;
  for (const k of conteneursDe(m.etat).values()) if (k.type === BOIS_SEC.type && Math.hypot(k.x - feu.x, k.y - feu.y) <= BOIS_SEC.rayon && quantite(m.sim.stocks.find((s) => s.id === k.id)?.contenu ?? {}, 'bois') >= BOIS_SEC.min) return BOIS_SEC.part;
  return 0;
}
/** Part d'ouvrage en moins près d'un tas ou d'un parc de cette sorte. */
export function matiereTriee(m: Pick<Monde, 'etat' | 'sim'>, type: keyof typeof TRIES, ou: Vec): number {
  if (!m.sim.roles) return 0;
  const { moins, rayon } = TRIES[type];
  for (const k of conteneursDe(m.etat).values()) if (k.type === type && Math.hypot(k.x - ou.x, k.y - ou.y) <= rayon) return moins;
  return 0;
}

// ───────────── Le sel ─────────────

const aSaler = (r: IdRessource): boolean => (SEL.quoi as readonly string[]).includes(r);
/** D'où viendrait le sel de cette réserve : elle-même, sinon la réserve la plus proche qui en a. */
function selPour(m: Monde, s: Stock): Stock | undefined {
  if (quantite(s.contenu, 'sel') > 0) return s;
  return m.sim.stocks.filter((x) => x.genre !== 'foyer' && quantite(x.contenu, 'sel') > 0 && Math.hypot(x.x - s.x, x.y - s.y) <= SEL.rayon).sort((a, b) => Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(b.x - s.x, b.y - s.y))[0];
}
/** Y a-t-il du sel pour ce que l'on garde là ? */
const auSel = (m: Monde, s: Stock, type: string | undefined, r: IdRessource): boolean => !!m.sim.roles && (SEL.types as readonly string[]).includes(type ?? '') && aSaler(r) && !!selPour(m, s);
/** Combien de fois plus longtemps cela se garde grâce au sel ; 1 : pas de sel, ou ce n'est pas un saloir, et rien ne change. */
export const plusAuSel = (m: Monde, s: Stock, type: string | undefined, r: IdRessource): number => (auSel(m, s, type, r) ? SEL.fois : 1);
/** Une fois par jour : le sel que prennent la viande et le poisson. */
export function saler(m: Monde): void {
  if (!m.sim.roles) return;
  for (const k of conteneursDe(m.etat).values()) {
    if (!(SEL.types as readonly string[]).includes(k.type)) continue;
    const s = m.sim.stocks.find((x) => x.id === k.id);
    let q = s ? SEL.parJour * SEL.quoi.reduce((n, r) => n + quantite(s.contenu, r), 0) : 0;
    for (let de = s && q > 1e-6 ? selPour(m, s) : undefined; de && q > 1e-6; de = selPour(m, m.sim.stocks.find((x) => x.id === k.id)!)) {
      const n = Math.min(q, quantite(de.contenu, 'sel'));
      prendre(m, de, 'sel', n);
      noter(m, 'utilise', 'sel', n);
      q -= n;
    }
  }
}

/** Pour la fiche d'un saloir ou d'un tonneau : ce que le sel y change. Un conseil, pas une alerte. Null : ni viande ni poisson ne s'y garde au sel. */
export function direSel(m: Monde, objetId: string): string | null {
  const s = m.sim.roles && m.sim.cuisine ? m.sim.stocks.find((x) => x.objetId === objetId) : undefined;
  const type = s && conteneursDe(m.etat).get(s.id)?.type;
  // Un tonneau de bière n'en dit rien.
  if (!s || !(SEL.types as readonly string[]).includes(type ?? '') || (type !== 'saloir' && !SEL.quoi.some((r) => quantite(s.contenu, r) > 0))) return null;
  return selPour(m, s) ? 'Au sel, la viande se garde moitié plus longtemps.' : 'Avec du sel, la viande se garde moitié plus longtemps.';
}

// ───────────── Une heure de plus ─────────────

/** Une fois par heure (`temps.ts`) : la veillée, en musique ou les pieds au chaud, et l'on oublie ceux qui sont partis. */
export function tenirRoles(m: Monde): void {
  const r = m.sim.roles!;
  if (Math.floor(m.heure) === VEILLEE.heure) {
    const { musique, tapis } = posesDe(m.etat);
    const maisons = new Set<string>();
    if (musique.size || tapis.size) m.sim.personnes.forEach((p, i) => {
      const chez = p.statut === 'libre' || p.lit === undefined || p.etage !== undefined ? null : chezElle(m, p);
      const air = chez === null ? 0 : musique.get(chez) ?? 0;
      const plus = air + (chez === null ? 0 : tapis.get(chez)?.entrain ?? 0);
      if (!plus) return;
      // Il faut être rentré, ou tout près.
      const lit = pointDuLit(m, p);
      if (Math.hypot(lit.x - p.x, lit.y - p.y) > 40) return;
      if (air) maisons.add(chez!);
      mettre(m.sim.personnes, i, { ...p, moral: Math.min(1, p.moral + plus) });
    });
    if (maisons.size) ecrire(m, { veillee: { pas: m.sim.pas, maisons: [...maisons] } });
  }
  const la = new Set(m.sim.personnes.map((p) => p.id));
  // Filet : qui n'est plus là, quelle qu'en soit la raison, n'emporte rien (un enfant doté a déjà pris ses affaires avec lui).
  const moi = m.sim.personnes.find((p) => p.statut === 'joueur') ?? m.sim.personnes[0];
  if (moi) for (const id of new Set([...Object.keys(r.habits ?? {}), ...Object.keys(r.fourres ?? {}), ...Object.keys(r.parures ?? {})])) if (!la.has(id)) toutRendre(m, id, moi);
  // Un habit reçu à l'entrée des règles, puis vendu ou emporté : ce que l'on aura ensuite du même est bien à soi.
  if (r.dons) {
    const ont = (x: IdRessource): number => [...m.sim.stocks.map((s) => s.contenu), ...m.sim.personnes.map((p) => p.porte)].reduce((n, c) => n + quantite(c, x), 0)
      + [r.habits, r.fourres, ...Object.values(r.parures ?? {})].reduce((n, l) => n + Object.values(l ?? {}).filter((o) => o === x).length, 0);
    const l = (Object.entries(r.dons) as [IdPorte, number][]).map(([x, n]) => [x, Math.min(n, ont(x))] as const);
    if (l.some(([x, n]) => n < r.dons![x]!)) { const { dons: _dons, ...reste } = m.sim.roles!; const encore = l.filter(([, n]) => n > 0); m.sim.roles = { ...reste, ...(encore.length && { dons: Object.fromEntries(encore) }) }; }
  }
  for (const k of ['bains', 'habits', 'fourres', 'parures'] as const) {
    const l: [string, unknown][] = Object.entries(r[k] ?? {});
    if (l.some(([id]) => !la.has(id))) ecrire(m, { [k]: Object.fromEntries(l.filter(([id]) => la.has(id))) });
  }
}
