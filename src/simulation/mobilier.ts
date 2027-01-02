import { FINITIONS, type IdFinition } from '../donnees/finitions';
import { MEUBLES } from '../donnees/meubles';
import { coutAmelioration, coutMeuble, devisMaison, finitionNeuve } from '../economie';
import type { EtatJeu, MeublePose } from '../jeu/contrat';
import { type PlanMaison, estHalle, poseMonde, poserMeuble, tailleMeuble } from '../modele';
import { aire } from '../modele/geometrie';
import { hacher } from '../rendu/alea';
import type { Vec } from '../rendu/contrat';
import { maisonDebout } from './agrandir';
import { dejaEnDette, dette, direCredit, echanger, enPieces } from './commerce';
import { estCouverte, faitDe, sortiDe } from './bati';
import { finitionDe, nouveauChantier } from './chantiers';
import type { Contenu, Etal, Fait, MeubleEtal, MeubleRange, Personne } from './contrat';
import { MARCHAND, MOBILIER, SE_VENDENT } from './donnees/commerce';
import { RANGEMENTS_MINERAUX } from './donnees/fours';
import { ID_JOUEUR } from './donnees/depart';
import { maisonsPrises, meubleDeFamille } from './familles-union';
import { type Monde, nouvelId, publier, remplacer, retirer, vue, ajouterA } from './monde';
import { lire } from './lecture';
import { devantLEtal } from './ordres';
import { detteTotale } from './prets-etat';
import { estOffert } from './richesse';
import { minerauxRanges } from './stocks';
import { type ResultatTache, commander } from './taches';

/**
 * Les meubles que l'on range, que l'on vend et que l'on achète. Rangé, un meuble quitte le plan (il ne compte donc plus pour le confort, ni
 * comme lit, ni comme réserve) et attend sous le toit d'une maison. Rien ne tourne tant que `simulation.ranges` est absent.
 */

const PAS_ACTIF = 'On ne range pas encore les meubles.';
const DEHORS = 'Il faut une maison couverte pour ranger un meuble.';
type Decrit = Pick<MeubleRange, 'type' | 'finition' | 'qualite' | 'l' | 'h'>;

export const encombrement = (m: Pick<MeublePose, 'type' | 'l' | 'h'>): number => {
  const t = tailleMeuble(m as MeublePose);
  return Math.max(MOBILIER.encombrement, t.l * t.h);
};
/** Mètres carrés que garde le toit d'une maison. */
const grenierDe = (h: PlanMaison): number => MOBILIER.grenier * h.pieces.reduce((s, p) => s + (estHalle(h, p.id) ? 0 : Math.abs(aire(p.contour))), 0);
const prisDans = (ranges: readonly MeubleRange[], id: string): number => ranges.reduce((s, r) => s + (r.maisonId === id ? encombrement(r) : 0), 0);
/** La maison couverte la plus proche où il tient encore ; une phrase sinon. */
function maisonPour(m: Monde, x: Pick<MeublePose, 'type' | 'l' | 'h'>, p: Vec): PlanMaison | string {
  // Jamais chez une famille que l'on loge : il serait sous son toit, pas sous le tien.
  const prises = maisonsPrises(m.etat);
  const couvertes = m.etat.maisons.filter((h) => estCouverte(m.etat, h) && !prises.has(h.id));
  if (!couvertes.length) return DEHORS;
  const libres = couvertes.filter((h) => prisDans(m.sim.ranges!, h.id) + encombrement(x) <= grenierDe(maisonDebout(m.etat, h)) + 1e-6);
  return libres.sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0] ?? 'Il n’y a plus de place sous ton toit : ressors ou vends un meuble.';
}
/** Reste-t-il de la place sous ce toit pour un meuble de cette sorte ? Une partie qui ne range pas encore les meubles commence avec un grenier vide. */
export function placeSousCeToit(m: Monde, maisonId: string | null | undefined, type: string): boolean {
  const h = m.etat.maisons.find((x) => x.id === maisonId);
  return !!h && estCouverte(m.etat, h) && prisDans(m.sim.ranges ?? [], h.id) + encombrement({ type }) <= grenierDe(maisonDebout(m.etat, h)) + 1e-6;
}
/** Où mettre un meuble livré : la maison couverte la plus proche du joueur, s'il y tient. */
export function maisonPourRanger(m: Monde, x: Pick<MeublePose, 'type'>): PlanMaison | null {
  const h = m.sim.ranges ? maisonPour(m, x, m.sim.personnes.find((p) => p.id === ID_JOUEUR) ?? { x: 0, y: 0 }) : null;
  return h && typeof h !== 'string' ? h : null;
}
/** Pourquoi un meuble livré ne tiendrait sous aucun de tes toits ; null : il y tient. `file` : tout ce qui arrivera, lui compris, dans l'ordre des livraisons. */
export function refusDeLivrer(m: Monde, x: Pick<MeublePose, 'type'>, file: readonly Pick<MeublePose, 'type'>[] = [x]): string | null {
  const ici = m.sim.personnes.find((p) => p.id === ID_JOUEUR) ?? { x: 0, y: 0 };
  const h = maisonPour(m, x, ici);
  if (typeof h === 'string') return h;
  const ranges = [...(m.sim.ranges ?? [])];
  const plusTard = { ...m, sim: { ...m.sim, ranges } } as Monde;
  for (const [i, a] of file.entries()) {
    const la = maisonPour(plusTard, a, ici);
    if (typeof la === 'string') return 'La place qui reste sous ton toit est promise à tes autres commandes.';
    ranges.push({ id: `attendu-${i}`, type: a.type, modele: 0, graine: 0, finition: finitionNeuve(a.type), qualite: 1, maisonId: la.id, depuis: m.sim.pas });
  }
  return null;
}
/** Ce que vaut un meuble neuf, avec sa finition : matériaux et travail. */
export function valeur({ type, finition, l, h }: Pick<Decrit, 'type' | 'finition' | 'l' | 'h'>): number {
  try {
    const base = coutMeuble(type, l !== undefined && h !== undefined ? { l, h } : {}).total;
    const neuve = finitionNeuve(type);
    return base + (finition !== neuve && FINITIONS[finition].niveau > FINITIONS[neuve].niveau ? coutAmelioration(type, neuve, finition).total : 0);
  } catch {
    return 0;
  }
}
/** Ce que le marchand en donne, en pièces entières. */
export const prixOccasion = (x: Decrit & { offert?: true }): number => (x.offert ? 0 : Math.floor(valeur(x) * MOBILIER.occasion * (0.5 + 0.5 * x.qualite) + 1e-6));

/**
 * RÉGLAGE. À partir de là, on range, vend et achète des meubles. L'état lui-même si c'est déjà fait. À appeler une fois, après `commencer`.
 */
export const activerMobilier = (etat: EtatJeu): ResultatTache =>
  etat.simulation?.ranges ? { ok: true, etat } : commander(etat, (m) => {
    if (m.sim.seulement) return { raison: PAS_ACTIF };
    m.sim.ranges = [];
    return undefined;
  });

/** Ce qu'il faut savoir d'un meuble fini pour le ranger ou le vendre ; une phrase sinon. */
function decrire(m: Monde, id: string, faire: string): { pose: MeublePose; range: MeubleRange } | string {
  const pose = m.etat.meubles.find((x) => x.id === id);
  if (!pose) return 'Ce meuble n’existe plus.';
  const f = faitDe(m.etat, id);
  if (!f) return m.sim.ranges?.some((r) => r.id === id) ? 'Ce meuble n’est pas encore à sa place.' : 'Ce meuble n’est pas encore fait.';
  if (MOBILIER.fixes.includes(MEUBLES[pose.type]!.categorie)) return `Un feu est bâti sur place : il ne se ${faire} pas.`;
  if (meubleDeFamille(m.etat, pose)) return 'Ce meuble est chez une famille : il ne t’appartient plus d’en disposer.';
  if (MOBILIER.vivants.includes(pose.type)) return 'C’est un ami, pas un meuble.';
  if (m.sim.chantiers.some((c) => c.id === id)) return 'On travaille sur ce meuble : attends qu’il soit fini.';
  const { x, y, angle } = poseMonde(m.etat, pose);
  return {
    pose, range: {
      id, type: pose.type, modele: pose.modele, graine: pose.graine, ...(pose.teinte !== undefined && { teinte: pose.teinte }), ...(pose.l !== undefined && { l: pose.l }), ...(pose.h !== undefined && { h: pose.h }),
      finition: finitionDe(m.etat, pose), qualite: f.qualite, ...(pose.richesse !== undefined && { richesse: pose.richesse }), ...(f.offert && { offert: true as const }), maisonId: '', depuis: m.sim.pas, avant: { x, y, angle },
    },
  };
}
/** Il quitte le plan et le registre de ce qui est posé. */
function oterDuPlan(m: Monde, id: string): void {
  m.etat = { ...m.etat, meubles: m.etat.meubles.filter((x) => x.id !== id) };
  m.sim.faits = m.sim.faits!.filter((f) => f.id !== id);
  publier(m);
}
/** Un prêteur l'emporte, posé ou rangé. Faux : il n'est plus là. */
export function oterMeuble(m: Monde, id: string): boolean {
  const [pose, range] = [m.etat.meubles.some((x) => x.id === id), m.sim.ranges?.some((x) => x.id === id)];
  if (range) m.sim.ranges = m.sim.ranges!.filter((x) => x.id !== id);
  if (pose) oterDuPlan(m, id);
  return pose || !!range;
}
/** Mis en garantie d'un prêt : il ne se vend pas. */
export const enGage = (m: Pick<Monde, 'sim'>, id: string): boolean => !!m.sim.prets && [...m.sim.prets.liste, ...m.sim.prets.demandes].some((p) => p.gages.some((g) => g.genre === 'meuble' && g.id === id));
const contenuDe = (m: Monde, id: string): boolean => m.sim.stocks.some((s) => s.objetId === id && Object.keys(s.contenu).length > 0);
const VIDE = 'Ce qu’il contenait est posé à terre.';

/** Met un meuble sous un toit. */
export const rangerMeuble = (etat: EtatJeu, meubleId: string): ResultatTache =>
  commander(etat, (m) => {
    if (!m.sim.ranges) return { raison: PAS_ACTIF };
    const d = decrire(m, meubleId, 'range');
    if (typeof d === 'string') return { raison: d };
    const h = maisonPour(m, d.pose, d.range.avant!);
    if (typeof h === 'string') return { raison: h };
    const plein = contenuDe(m, meubleId);
    m.sim.ranges = [...m.sim.ranges, { ...d.range, maisonId: h.id }];
    oterDuPlan(m, meubleId);
    return plein ? { avis: VIDE } : undefined;
  });
/** Ressort un meuble rangé et le pose là : quelqu'un ira le chercher et l'y portera. Mêmes règles de place que `poserMeuble`. */
export function ressortirMeuble(etat: EtatJeu, id: string, point: Vec, angle = 0): ReturnType<typeof poserMeuble> {
  if (etat.meubles.some((x) => x.id === id)) return { ok: false, raison: etat.simulation?.ranges?.some((x) => x.id === id) ? 'On le porte déjà à sa place.' : 'Il est déjà à sa place.' };
  const r = aPlacer(etat).find((x) => x.id === id);
  if (!r) return { ok: false, raison: etat.simulation?.personnes.some((p) => p.lumiere === id) ? 'Quelqu’un s’éclaire avec : ôte-la d’abord de sa place « Lumière ».' : 'Ce meuble n’est plus là.' };
  const { type, graine, modele, teinte, l, h, richesse } = r;
  const p = poserMeuble(etat, { type, point, angle, graine, modele, range: true, ...(teinte !== undefined && { teinte }), ...(l !== undefined && { l }), ...(h !== undefined && { h }), ...(richesse !== undefined && { richesse }) });
  if (!p.ok) return p;
  return { ...p, etat: { ...p.etat, meubles: p.etat.meubles.map((x, i, t) => (i === t.length - 1 ? { ...x, id } : x)) }, cible: { genre: 'meuble', meubleId: id } };
}
/** Le meuble que décrit ce registre, de retour en réserve. */
const revenir = (f: Fait, maisonId: string, depuis: number): MeubleRange => ({ id: f.id, type: f.type, ...f.sorti!, finition: f.finition ?? finitionNeuve(f.type), qualite: f.qualite, ...(f.offert && { offert: true as const }), maisonId, depuis, avant: { x: f.x, y: f.y, angle: 0 }, revenu: true });
/** Ce que l'on peut placer maintenant : ni celui que l'on porte déjà à sa place, ni celui qui y est, ni la lumière que quelqu'un a sur lui ; mais aussi celui que l'on vient d'enlever ou d'annuler, temps arrêté, et que personne n'a encore rentré. */
export function aPlacer(etat: EtatJeu): readonly MeubleRange[] {
  const ranges = etat.simulation?.ranges;
  if (!ranges) return [];
  const partis = (etat.simulation!.faits ?? []).filter((f) => f.sorti);
  if (!ranges.length && !partis.length) return [];
  const poses = new Set([...etat.meubles.map((x) => x.id), ...etat.simulation!.personnes.flatMap((p) => p.lumiere ?? [])]);
  return [...ranges, ...partis.map((f) => revenir(f, '', etat.simulation!.pas))].filter((r) => !poses.has(r.id));
}
/**
 * Un meuble sorti de la réserve n'est plus sur le plan : enlevé, ou « Annuler ». Il est déjà fait, on ne le démolit pas : il retourne sous le toit le plus proche, même si la place y manque un peu.
 * Faux : aucun toit pour l'instant ; on le garde au registre, et l'on réessaie plus tard. Rien ne se perd.
 */
export function remettreEnReserve(m: Monde, f: Fait): boolean {
  if (!f.sorti || !m.sim.ranges) return false;
  const { sorti } = f;
  const libre = maisonPour(m, { type: f.type, ...sorti }, f);
  const h = typeof libre !== 'string' ? libre : m.etat.maisons.filter((x) => estCouverte(m.etat, x)).sort((a, b) => Math.hypot(a.x - f.x, a.y - f.y) - Math.hypot(b.x - f.x, b.y - f.y))[0];
  if (!h) return false;
  m.sim.ranges = [...m.sim.ranges, revenir(f, h.id, m.sim.pas)];
  return true;
}
/** Le registre d'un meuble qui revient à sa place : il garde sa finition et le soin qu'on y a mis. */
export const faitDuRange = (r: MeubleRange, f: Fait): Fait => ({ ...f, qualite: r.qualite, ...(r.finition !== finitionNeuve(r.type) && { finition: r.finition }), ...(r.offert && { offert: true as const }), ...(r.revenu && { sorti: sortiDe(r) }) });

/** Un meuble rangé que le plan montre de nouveau : ressorti, ou « annuler ». À appeler avant d'ouvrir les chantiers des meubles. */
export function accorderRanges(m: Monde): void {
  if (!m.sim.ranges?.length) return;
  for (const r of m.sim.ranges) {
    const pose = m.etat.meubles.find((x) => x.id === r.id);
    const c = m.sim.chantiers.find((x) => x.id === r.id);
    if (!pose) {
      if (c) retirer(m.sim.chantiers, r.id);
      continue;
    }
    if (c) continue;
    const p = poseMonde(m.etat, pose);
    // Temps arrêté, on a rangé puis annulé : il n'a jamais bougé.
    if (r.depuis === m.sim.pas && r.avant && Math.hypot(p.x - r.avant.x, p.y - r.avant.y) < 1e-6) {
      const mesure = r.type === 'tapis' ? encombrement(pose) : 1;
      m.sim.faits = [...m.sim.faits!, faitDuRange(r, { id: r.id, genre: 'meuble', type: r.type, x: p.x, y: p.y, ...(mesure !== 1 && { mesure }), qualite: r.qualite })];
      m.sim.ranges = m.sim.ranges!.filter((x) => x !== r);
      publier(m);
      continue;
    }
    const h = m.etat.maisons.find((x) => x.id === r.maisonId);
    const ou = h?.pieces.length ? poseDansMaison(h) : p;
    ajouterA(m.sim.chantiers, { ...nouveauChantier(r.id, 'meuble', 'pose', ou), type: r.type });
  }
}
/** Où l'on prend un meuble rangé : au milieu de sa première pièce. */
function poseDansMaison(h: PlanMaison): Vec {
  const c = h.pieces[0]!.contour;
  const [x, y] = [c.reduce((s, p) => s + p.x, 0) / c.length, c.reduce((s, p) => s + p.y, 0) / c.length];
  const [k, s] = [Math.cos(h.angle), Math.sin(h.angle)];
  return { x: h.x + x * k - y * s, y: h.y + x * s + y * k };
}

// ───────────── Le marchand ─────────────

/** Ce que vaut le domaine : l'argent, les meubles et les maisons couvertes. */
export function richesseDe(etat: EtatJeu): number {
  const sim = etat.simulation;
  if (!sim) return 0;
  const meubles = etat.meubles.reduce((s, m) => s + (faitDe(etat, m.id) ? valeur({ type: m.type, finition: finitionDe(etat, m), ...(m.l !== undefined && { l: m.l }), ...(m.h !== undefined && { h: m.h }) }) : 0), 0);
  return sim.pieces - (sim.prets ? detteTotale(sim) : 0) + meubles + (sim.ranges ?? []).reduce((s, r) => s + valeur(r), 0) + etat.maisons.reduce((s, h) => s + (estCouverte(etat, h) ? devisMaison(maisonDebout(etat, h)).total : 0), 0);
}
export const niveauDuMarchand = (richesse: number): number => 2 + MOBILIER.richesse.filter((s) => richesse >= s).length;
/** Les meubles de ce passage : toujours les mêmes pour le même jour, le même pays et la même richesse. */
export function meublesDuMarchand(m: Monde): MeubleEtal[] {
  const graine = m.etat.carte!.graine;
  const jour = Math.floor(m.jour);
  const niveau = niveauDuMarchand(richesseDe(m.etat));
  const ranges = minerauxRanges(m.etat);
  // Avec les trente niveaux : rien au-delà de trois niveaux d'avance, comme dans les tiroirs.
  const etat = vue(m);
  const voulus = MOBILIER.saisons[m.climat.saison];
  return Object.values(MEUBLES)
    .filter((f) => f.niveau <= niveau && f.niveau >= niveau - 1 && !MOBILIER.fixes.includes(f.categorie) && !MOBILIER.vivants.includes(f.id) && f.id !== 'tapis' && !MOBILIER.ailleurs.includes(f.id) && (ranges || !Object.hasOwn(RANGEMENTS_MINERAUX, f.id)) && valeur({ type: f.id, finition: finitionNeuve(f.id) }) > 0 && estOffert(etat, `meuble/${f.id}`).permis)
    .map((f, i) => ({ f, rang: hacher(graine, jour, i, 43) - (voulus.includes(f.categorie) ? MOBILIER.faveur : 0) }))
    .sort((a, b) => a.rang - b.rang || (a.f.id < b.f.id ? -1 : 1)).slice(0, MOBILIER.nombre)
    .map(({ f }, i): MeubleEtal => {
      const finition: IdFinition = finitionNeuve(f.id);
      return { id: nouvelId(m, 'occasion'), type: f.id, modele: Math.floor(hacher(graine, jour, i, 44) * f.modeles.length), graine: Math.floor(hacher(graine, jour, i, 45) * 1e6), finition, qualite: 1, prix: Math.ceil(valeur({ type: f.id, finition }) * MOBILIER.neuf - 1e-6) };
    });
}
/** Le marchand, s'il tient son étal et que le joueur est assez près pour lui parler. */
function aLetal(m: Monde): { p: Personne; e: Etal } | string {
  const p = m.sim.personnes.find((x) => x.etal);
  if (p?.etal?.etape !== 'tenir') return 'Le marchand n’est pas là.';
  return devantLEtal(m, p) ? { p, e: p.etal } : 'Approche-toi du marchand.';
}
/** Vend un meuble, posé ou rangé. Il l'emporte aussitôt, et le remet en vente jusqu'au soir. */
export const vendreMeuble = (etat: EtatJeu, id: string): ResultatTache =>
  commander(etat, (m) => {
    const a = aLetal(m);
    if (typeof a === 'string') return { raison: a };
    if (enGage(m, id)) return { raison: 'Ce meuble est en garantie d’un prêt : rends d’abord ce que tu dois.' };
    const pose = m.etat.meubles.some((x) => x.id === id);
    const d = pose ? decrire(m, id, 'vend') : null;
    if (typeof d === 'string') return { raison: d };
    const r = d ? d.range : m.sim.ranges?.find((x) => x.id === id);
    if (!r) return { raison: 'Ce meuble n’est plus là.' };
    const prix = prixOccasion(r);
    if (prix < 1) return { raison: r.offert ? 'Ce meuble ne t’a rien coûté : il n’en donne rien.' : 'Il n’en donne rien.' };
    // Trop cher pour sa bourse : ce qui se vend sur la page Commerce se paie en plusieurs fois, s'il ne doit rien déjà.
    const comptant = Math.min(prix, Math.floor(a.e.bourse));
    if (comptant < prix && !SE_VENDENT.includes(r.type)) return { raison: `Il n’a que ${comptant} pièces dans sa bourse.` };
    if (comptant < prix && m.sim.marchandDoit) return { raison: dejaEnDette(m.sim.marchandDoit.reste) };
    const plein = pose && contenuDe(m, id);
    if (pose) oterDuPlan(m, id);
    else m.sim.ranges = m.sim.ranges!.filter((x) => x !== r);
    m.sim.pieces += comptant;
    if (comptant < prix) m.sim.marchandDoit = dette(prix - comptant);
    const { maisonId: _maisonId, depuis: _depuis, avant: _avant, offert: _offert, revenu: _revenu, ...objet } = r;
    remplacer(m.sim.personnes, { ...a.p, etal: { ...a.e, bourse: a.e.bourse - comptant, meubles: [...(a.e.meubles ?? []), { ...objet, id: nouvelId(m, 'occasion'), prix: Math.ceil(prix * MARCHAND.vente) }] } });
    const credit = comptant < prix ? direCredit(comptant, prix - comptant) : '';
    return plein || credit ? { avis: [credit, plein ? VIDE : ''].filter(Boolean).join(' ') } : undefined;
  });
export interface MeubleAVendre {
  id: string;
  /** De quoi le dessiner. */
  type: string;
  modele: number;
  finition: IdFinition;
  nom: string;
  /** En réserve sous un toit ; sinon, il est posé. */
  range: boolean;
  /** Ce qu'il en donne en tout. */
  prix: number;
  /** Trop cher pour sa bourse, et payé en plusieurs fois : ce qu'il donne aujourd'hui, et ce qu'il devra. */
  credit?: { comptant: number; reste: number };
  /** Pourquoi il ne peut pas le prendre maintenant. */
  raison?: string;
}
/** Ce que l'on peut lui vendre de sa maison (`SE_VENDENT`), fini, vide et sans gage, du plus cher au moins cher. `bourse` : ce qu'il a sur lui. */
export function meublesAVendre(m: Monde, bourse: number): MeubleAVendre[] {
  const vu = (r: MeubleRange, range: boolean): MeubleAVendre[] => {
    const prix = prixOccasion(r);
    if (!SE_VENDENT.includes(r.type) || prix < 1 || enGage(m, r.id) || contenuDe(m, r.id)) return [];
    const comptant = Math.min(prix, Math.floor(bourse));
    const raison = comptant < prix && m.sim.marchandDoit ? `Le marchand te doit encore ${enPieces(m.sim.marchandDoit.reste)}` : undefined;
    return [{ id: r.id, type: r.type, modele: r.modele, finition: r.finition, nom: MEUBLES[r.type]!.nom, range, prix, ...(comptant < prix && !raison && { credit: { comptant, reste: prix - comptant } }), ...(raison && { raison }) }];
  };
  const poses = m.etat.meubles.flatMap((x) => { const d = SE_VENDENT.includes(x.type) ? decrire(m, x.id, 'vend') : ''; return typeof d === 'string' ? [] : vu(d.range, false); });
  const la = new Set(m.etat.meubles.map((x) => x.id));
  return [...poses, ...(m.sim.ranges ?? []).filter((r) => !la.has(r.id)).flatMap((r) => vu(r, true))].sort((a, b) => b.prix - a.prix || (a.id < b.id ? -1 : 1));
}
const UN_SEUL_CREDIT = 'Il ne paie en plusieurs fois qu’une chose à la fois : retire de ton panier l’une des plus chères, il la prendra quand il ne te devra plus rien.';
/**
 * Conclut en bloc un panier où il y a aussi des meubles : tout se fait, ou rien. Les ressources d'abord, puis les meubles du moins cher au plus cher : le dernier prend ce qui
 * reste de sa bourse, et il doit le reste. Si l'on achète avec l'argent des meubles, eux d'abord.
 */
export function conclureMarche(etat: EtatJeu, vendre: Contenu, acheter: Contenu, meubles: readonly string[]): ResultatTache {
  type Geste = (e: EtatJeu) => ResultatTache;
  const m = lire(etat);
  const prix = new Map((m ? meublesAVendre(m, 0) : []).map((x) => [x.id, x.prix]));
  const ventes = [...new Set(meubles)].sort((a, b) => (prix.get(a) ?? 0) - (prix.get(b) ?? 0)).map((id): Geste => (e) => vendreMeuble(e, id));
  const panier: Geste[] = Object.keys(vendre).length || Object.keys(acheter).length || !meubles.length ? [(e) => echanger(e, vendre, acheter)] : [];
  const suivre = (gestes: readonly Geste[]): ResultatTache => {
    const avis: string[] = [];
    let e = etat;
    for (const geste of gestes) {
      const r = geste(e);
      // Il ne devait rien avant ce panier : c'est ce panier qui en demande trop.
      if (!r.ok) return !etat.simulation?.marchandDoit && e.simulation?.marchandDoit ? { ok: false, raison: UN_SEUL_CREDIT } : r;
      e = r.etat;
      if (r.avis) avis.push(r.avis);
    }
    return { ok: true, etat: e, ...(avis.length && { avis: avis.join(' ') }) };
  };
  const r = suivre([...panier, ...ventes]);
  const autre = !r.ok && panier.length && ventes.length ? suivre([...ventes, ...panier]) : r;
  return autre.ok ? autre : r;
}
/** Achète un meuble au marchand : il va sous ton toit, d'où tu le ressortiras. */
export const acheterMeuble = (etat: EtatJeu, id: string): ResultatTache =>
  commander(etat, (m) => {
    if (!m.sim.ranges) return { raison: PAS_ACTIF };
    const a = aLetal(m);
    if (typeof a === 'string') return { raison: a };
    const x = MOBILIER.etal ? a.e.meubles?.find((y) => y.id === id) : undefined;
    if (!x) return { raison: 'Il ne l’a plus.' };
    if (m.sim.pieces < x.prix) return { raison: `Il te manque ${Math.ceil(x.prix - m.sim.pieces)} pièces.` };
    const h = maisonPour(m, x, a.p);
    if (typeof h === 'string') return { raison: h };
    const { prix, ...objet } = x;
    m.sim.pieces -= prix;
    m.sim.ranges = [...m.sim.ranges, { ...objet, maisonId: h.id, depuis: m.sim.pas }];
    remplacer(m.sim.personnes, { ...a.p, etal: { ...a.e, bourse: a.e.bourse + prix, meubles: a.e.meubles!.filter((y) => y !== x) } });
    return undefined;
  });

// ───────────── L'écran ─────────────

export interface MeubleEnReserve extends MeubleRange {
  /** Son nom au catalogue. */
  nom: string;
  /** Mètres carrés qu'il prend. */
  place: number;
  /** Ce qu'en donnerait le marchand ; 0 : rien. */
  prix: number;
  /** On est en train de le porter à sa place. */
  sorti: boolean;
}
/** Les meubles rangés, et la place sous chaque toit ; null tant que le réglage est absent. */
export function reserveDeMeubles(etat: EtatJeu): { meubles: MeubleEnReserve[]; place: number; pris: number; maisons: { id: string; place: number; pris: number }[] } | null {
  const ranges = etat.simulation?.ranges;
  if (!ranges) return null;
  const maisons = etat.maisons.filter((h) => estCouverte(etat, h)).map((h) => ({ id: h.id, place: grenierDe(maisonDebout(etat, h)), pris: prisDans(ranges, h.id) }));
  return {
    meubles: ranges.map((r) => ({ ...r, nom: MEUBLES[r.type]?.nom ?? 'Meuble', place: encombrement(r), prix: prixOccasion(r), sorti: etat.meubles.some((x) => x.id === r.id) })),
    place: maisons.reduce((s, h) => s + h.place, 0), pris: ranges.reduce((s, r) => s + encombrement(r), 0), maisons,
  };
}
/** Peut-on ranger ce meuble maintenant ? La phrase à montrer sinon. */
export function peutRanger(etat: EtatJeu, meubleId: string): { possible: boolean; raison?: string } {
  const r = rangerMeuble(etat, meubleId);
  return r.ok ? { possible: true } : { possible: false, raison: r.raison };
}
/** Le bouton « Ranger » d'un meuble posé (mise à jour des maisons) ; null : pas de bouton. Un feu est bâti sur place, un chat n'est pas un meuble, et ce qui n'est pas fini ou pas à soi reste où il est. `plein` : ce qu'il contient sera posé à terre. */
export function lireRanger(etat: EtatJeu, meubleId: string): { possible: boolean; raison?: string; plein: boolean } | null {
  const m = etat.meubles.find((x) => x.id === meubleId);
  if (!m || !etat.simulation?.demeures || !etat.simulation.ranges || MOBILIER.fixes.includes(MEUBLES[m.type]?.categorie ?? '') || MOBILIER.vivants.includes(m.type) || meubleDeFamille(etat, m) || !faitDe(etat, meubleId)) return null;
  return { ...peutRanger(etat, meubleId), plein: etat.simulation.stocks.some((s) => s.objetId === meubleId && Object.keys(s.contenu).length > 0) };
}
/** Prix d'occasion d'un meuble posé et fini ; null s'il ne se vend pas. */
export function prixDuMeuble(etat: EtatJeu, meubleId: string): number | null {
  const m = etat.meubles.find((x) => x.id === meubleId);
  const f = m && etat.simulation?.ranges ? faitDe(etat, meubleId) : undefined;
  if (!m || !f || MOBILIER.fixes.includes(MEUBLES[m.type]!.categorie) || MOBILIER.vivants.includes(m.type)) return null;
  return prixOccasion({ type: m.type, finition: finitionDe(etat, m), qualite: f.qualite, ...(m.l !== undefined && { l: m.l }), ...(m.h !== undefined && { h: m.h }), ...(f.offert && { offert: true as const }) }) || null;
}
