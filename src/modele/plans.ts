import { MURS, SOLS, TOITS } from '../donnees/materiaux';
import { MEUBLES } from '../donnees/meubles';
import { PLANS, type PlanTout } from '../donnees/plans';
import type { EtatJeu, MeublePose } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import { conclure } from './assemblage';
import { maisonDe, numeros } from './etat';
import { boite, estPoint, moins, plus, versMonde } from './geometrie';
import { cibleMaisonDe, copier } from './pieces';
import type { Ouverture, Piece, PlanMaison } from './plan';
import { verifierProjet } from './rangement';
import { fauteDeForme, ramener } from './regles';
import { erreurStyle } from './styles';
import { INTROUVABLE, POSITION_ILLISIBLE, type ResultatDetaille, echec, refuser } from './resultat';

/** Plans tout faits (`donnees/plans.ts`) et plans personnels. Un plan personnel a la même forme qu'un plan tout fait. */
export type PlanPersonnel = PlanTout;

/** Contours des pièces d'un plan posé avec son centre en `point` (monde) : pour l'aimantation et le fantôme. */
export function contoursPlan(plan: PlanTout, point: Vec, angle = 0): Vec[][] {
  const r = reperePlan(plan, point, angle);
  return plan.maison.pieces.map((p) => p.contour.map((v) => versMonde(r, v)));
}

function reperePlan(plan: PlanTout, point: Vec, angle: number): { x: number; y: number; angle: number } {
  const b = boite(plan.maison.pieces.flatMap((p) => p.contour));
  const c = versMonde({ x: 0, y: 0, angle }, { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 });
  return { ...moins(point, c), angle };
}

/** Pose un plan, son centre en `point` (ramené dans le terrain s'il dépasse), avec tous ses meubles. */
export function poserPlan(etat: EtatJeu, plan: PlanTout, point: Vec, angle = 0): ResultatDetaille {
  if (!estPoint(point) || !Number.isFinite(angle)) return echec(POSITION_ILLISIBLE);
  const place = plus(point, ramener(etat.terrain, contoursPlan(plan, point, angle).flat()));
  const n = numeros(etat);
  const source: PlanMaison = { id: '', graine: 0, ...reperePlan(plan, place, angle), ...plan.maison };
  const { maison, meubles } = copier(source, source.pieces, plan.meubles.map((m): MeublePose => ({ ...m, id: '', graine: 0, maisonId: null })), n, { x: source.x, y: source.y, angle });
  const maisons = [...etat.maisons, maison];
  const faute = verifierProjet(etat, { maisons, meubles: etat.meubles }, new Set(maison.pieces.map((p) => p.id)));
  if (faute) return refuser(faute);
  return conclure(etat, { maisons, meubles: [...etat.meubles, ...meubles], n }, new Set([maison.id]), { cible: cibleMaisonDe(maison.pieces[0]!.id) });
}

export const planToutFait = (id: string): PlanTout | undefined => PLANS.find((p) => p.id === id);

export type ResultatPlans = { ok: true; plans: readonly PlanPersonnel[]; planId: string } | { ok: false; raison: string };

/** Ajoute la maison (avec ses meubles) aux plans personnels. L'état de la partie ne change pas. */
export function enregistrerPlan(plans: readonly PlanPersonnel[], etat: EtatJeu, maisonId: string, nom: string): ResultatPlans {
  const maison = maisonDe(etat, maisonId);
  if (!maison) return { ok: false, raison: INTROUVABLE.maison };
  const propre = nom.trim().slice(0, 40);
  if (!propre) return { ok: false, raison: 'Donne un nom à ce plan.' };
  const suite = Math.max(0, ...plans.map((p) => Number(/^perso-(\d+)$/.exec(p.id)?.[1] ?? 0))) + 1;
  const meubles = etat.meubles.filter((m) => m.maisonId === maisonId);
  const niveaux = [
    TOITS[maison.toit]?.niveau, ...maison.pieces.flatMap((p) => [SOLS[p.sol]?.niveau, MURS[p.mur]?.niveau]), ...meubles.map((m) => MEUBLES[m.type]?.niveau),
  ];
  const plan: PlanPersonnel = {
    id: `perso-${suite}`,
    nom: propre,
    niveau: Math.max(1, ...niveaux.map((x) => x ?? 1)),
    maison: { pieces: maison.pieces, ouvertures: maison.ouvertures, toit: maison.toit },
    meubles: meubles.map(({ id: _id, graine: _graine, maisonId: _maison, ...m }) => m),
  };
  return { ok: true, plans: [...plans, plan], planId: plan.id };
}

export const supprimerPlan = (plans: readonly PlanPersonnel[], planId: string): readonly PlanPersonnel[] => plans.filter((p) => p.id !== planId);

const VERSION_PLANS = 1;
export const serialiserPlans = (plans: readonly PlanPersonnel[]): string => JSON.stringify({ version: VERSION_PLANS, plans });

/** Lit les plans personnels ; un plan abîmé est écarté sans perdre les autres. */
export function deserialiserPlans(texte: string): { ok: true; valeur: readonly PlanPersonnel[]; reparations?: string[] } | { ok: false; raison: string } {
  const illisible = { ok: false, raison: 'Les plans personnels sont illisibles.' } as const;
  try {
    const b = JSON.parse(texte) as { version?: unknown; plans?: unknown } | null;
    if (!b || !Array.isArray(b.plans)) return illisible;
    if (b.version !== VERSION_PLANS) return { ok: false, raison: 'Ces plans viennent d’une autre version du jeu.' };
    const vus = new Set<string>();
    const valeur = (b.plans as unknown[]).flatMap((p) => {
      const plan = lirePlan(p);
      if (!plan || vus.has(plan.id)) return [];
      vus.add(plan.id);
      return [plan];
    });
    return { ok: true, valeur, ...(valeur.length < b.plans.length && { reparations: ['Un plan abîmé a été écarté.'] }) };
  } catch {
    return illisible;
  }
}

function lirePlan(brut: unknown): PlanPersonnel | null {
  try {
    const p = brut as PlanPersonnel;
    const pieces: Piece[] = p.maison.pieces.map((q) => ({ id: String(q.id), sol: q.sol, mur: q.mur, contour: q.contour.map(({ x, y }) => ({ x, y })) }));
    const bonnes = pieces.length > 0 && new Set(pieces.map((q) => q.id)).size === pieces.length
      && pieces.every((q) => q.contour.every(estPoint) && !fauteDeForme(q.contour) && Object.hasOwn(SOLS, q.sol) && Object.hasOwn(MURS, q.mur));
    if (typeof p.id !== 'string' || typeof p.nom !== 'string' || !bonnes || !Object.hasOwn(TOITS, p.maison.toit)) return null;
    const ouvertures: Ouverture[] = p.maison.ouvertures.filter((o) =>
      (o.type === 'porte' || o.type === 'fenetre') && !!pieces.find((q) => q.id === o.pieceId)?.contour[o.cote] && o.position >= 0 && o.position <= 1 && o.largeur > 0 && o.largeur < 5)
      .map(({ style, ...o }) => (typeof style === 'string' && !erreurStyle(o.type, style) ? { ...o, style } : o));
    const meubles = p.meubles.filter((m) => Object.hasOwn(MEUBLES, m.type) && Number.isInteger(m.modele) && estPoint(m) && Number.isFinite(m.angle));
    return { id: p.id, nom: p.nom, niveau: Number.isFinite(p.niveau) ? p.niveau : 1, maison: { pieces, ouvertures, toit: p.maison.toit }, meubles };
  } catch {
    return null;
  }
}
