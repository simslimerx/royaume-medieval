import type { EtatJeu } from '../contrat';
import { empriseLiaison } from '../../modele/chantier-etages';
import { niveauDuMeuble } from '../../modele/etages-maison';
import { poseMonde, tailleMeuble } from '../../modele/etat';
import { contient, versMonde } from '../../modele/geometrie';
import type { PlanMaison } from '../../modele/plan';
import { casesDuPlan } from '../../modele/sous-sol-terrain';
import type { Vec } from '../../rendu/contrat';
import { boite } from '../../rendu/formes';
import type { TrouVu } from '../../rendu/maison/sous-sol';
import { etapeMaison, trouDe } from '../../simulation';
import { batiMaisonDe } from '../../simulation/bati';
import { POTEAUX, heuresAuMetre } from '../../simulation/donnees/sous-sols';
import { niveauxBatis, origineDe } from '../../simulation/etages-maisons';
import { enTravaux, resteACreuser } from '../../simulation/sous-sols';
import type { DessinChantier } from './sujets';

/** Ce que l'écran montre d'un sous-sol en travaux, lu dans la partie. Rien n'est changé ici. */
export interface SousSolVu {
  /** Les seules pièces neuves : ce qui tient déjà debout se peint comme d'habitude. */
  neuf: PlanMaison;
  vu: TrouVu;
  /** Le trou est fini : où en sont les murs et le plancher. Absent : on creuse encore. */
  dessin?: DessinChantier;
  /** Change dès que le dessin change. */
  cle: string;
}
const neufs = new WeakMap<PlanMaison, { debout: unknown; r: PlanMaison }>();
function neuvesDe(v: PlanMaison, debout: PlanMaison | undefined): PlanMaison {
  const vu = neufs.get(v);
  if (vu && vu.debout === debout) return vu.r;
  const la = debout?.pieces.length ? casesDuPlan(debout) : null;
  const pieces = la ? v.pieces.filter((p) => { const l = [...casesDuPlan({ ...v, pieces: [p] })]; return l.filter((k) => la.has(k)).length < l.length / 2; }) : v.pieces;
  const r = pieces.length === v.pieces.length ? v : { ...v, pieces };
  neufs.set(v, { debout, r });
  return r;
}
/** Null : il n'est pas en travaux. */
export function sousSolVu(etat: EtatJeu, h: PlanMaison, n: number): SousSolVu | null {
  if (!enTravaux(etat, h, n)) return null;
  const v = niveauxBatis(h).find((x) => origineDe(x)!.n === n)!;
  const debout = batiMaisonDe(etat, v.id)?.debout;
  const neuf = neuvesDe(v, debout);
  const ici = new Set([...casesDuPlan(neuf)]);
  const reste = resteACreuser(etat, v);
  const local = (q: Vec): Vec => ({ x: q.x - h.x, y: q.y - h.y });
  const q = reste[0];
  const c = etat.simulation!.chantiers.find((x) => x.id === v.id);
  // Un carré tout entier dans une pièce neuve, ou à cheval sur son mur.
  const ouverts = trouDe(etat, h, n).filter((o) => neuf === v || [0, 1].some((i) => [0, 1].some((j) => ici.has(casesEn(2 * o.x + i, 2 * o.y + j)))));
  const part = q && c ? Math.min(1, c.fait / (q.cases.length * 0.25 * heuresAuMetre(n))) : 0;
  const attaque = q && part > 0 ? { ...local(q.ou), part: Math.ceil(part * 5) / 5 } : undefined;
  // Agrandir : les murs neufs se voient d'un coup, une fois finis ; une première pièce se monte sous nos yeux.
  const e = !q && neuf === v ? etapeMaison(etat, v.id) : null;
  return {
    neuf, vu: { ouverts: ouverts.map(local), ...(attaque && { attaque }) },
    ...(e && { dessin: { ...(e.dessin as unknown as DessinChantier), fondations: 1, charpente: 0, toit: 0, fenetres: 0 } as DessinChantier }),
    cle: `${neuf.pieces.map((p) => p.contour.map((a) => `${a.x},${a.y}`).join(' ')).join('/')}|${ouverts.map((o) => `${o.x},${o.y}`).join(' ')}|${attaque ? `${attaque.x},${attaque.y},${attaque.part}` : ''}`,
  };
}
const casesEn = (x: number, y: number): number => (x + 8192) * 16384 + y + 8192;

const poteaux = new WeakMap<PlanMaison, { meubles: unknown; l: readonly Vec[] }>();
/** Les poteaux que le jeu met tout seul dans les grandes pièces : ni sur un escalier, ni sur un meuble. Axes du pays, depuis l'origine de la maison. */
export function etaisDe(etat: EtatJeu, h: PlanMaison, plan: PlanMaison): readonly Vec[] {
  const vu = poteaux.get(plan);
  if (vu?.meubles === etat.meubles) return vu.l;
  const pris = (h.liaisons ?? []).map((x) => empriseLiaison(x, 0.5).map((p) => versMonde(h, p)));
  const meubles = etat.meubles.filter((m) => m.maisonId === h.id && niveauDuMeuble(m) === 0).map((m) => { const t = tailleMeuble(m); return { ...poseMonde(etat, m), r: Math.hypot(t.l, t.h) / 2 + 0.2 }; });
  const l = plan.pieces.flatMap((p): Vec[] => {
    const b = boite(p.contour);
    const [x, y] = [b.x1 - b.x0, b.y1 - b.y0];
    if (Math.min(x, y) < POTEAUX.large) return [];
    const [i, j] = [Math.ceil(x / POTEAUX.ecart) - 1, Math.ceil(y / POTEAUX.ecart) - 1];
    return Array.from({ length: i * j }, (_, k) => ({ x: b.x0 + (x * ((k % i) + 1)) / (i + 1), y: b.y0 + (y * (Math.floor(k / i) + 1)) / (j + 1) })).filter((q) => contient(p.contour, q, -0.5)).map((q) => versMonde(plan, q));
  }).filter((q) => !pris.some((z) => contient(z, q)) && !meubles.some((m) => Math.hypot(m.x - q.x, m.y - q.y) < m.r)).map((q) => ({ x: q.x - plan.x, y: q.y - plan.y }));
  poteaux.set(plan, { meubles: etat.meubles, l });
  return l;
}
