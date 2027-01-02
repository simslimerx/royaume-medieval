import type { EtatJeu } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import { arriveeDehors } from './chantier-etages';
import { poseMonde } from './etat';
import { GRENIER, appuiDe, avecEtage, estCommence, etageDe, niveauDuMeuble, planDuNiveau, surBalcon, surPoteaux } from './etages-maison';
import { boite, contient, versLocal, versMonde } from './geometrie';
import { hallesDe } from './halles';
import { type PlanMaison, type PlanMurs, estEnMurs } from './plan';
import { type Faute } from './resultat';
import { type Carreaux, caseDe, caseEn, centreCase, cleCase, ecrireCarreaux, lieuEn, lireCarreaux } from './sols-dedans';

/**
 * Le balcon suit ses poteaux. On tire une rangée de poteaux : le plancher d'au-dessus s'agrandit ou se raccourcit avec elle, et sa balustrade avec lui.
 * Ce qui est posé sur le bout que l'on ôterait arrête le geste : rien ne tombe.
 */
export const BALCON_OCCUPE = 'Il y a quelque chose sur ce bout de balcon : ôte-le d’abord.';

/** Les cases d'un lieu (ses morceaux, repère de la maison) qui ne sont pas dans une pièce de l'étage. */
export function casesDans(formes: readonly (readonly Vec[])[], haut: PlanMaison): number[] {
  const res = new Set<number>();
  for (const f of formes) {
    const b = boite(f);
    const [p, q] = [caseEn({ x: b.x0, y: b.y0 }), caseEn({ x: b.x1, y: b.y1 })];
    for (let y = p.y; y <= q.y; y++) for (let x = p.x; x <= q.x; x++) { const c = centreCase(x, y); if (contient(f, c, 0.02) && !lieuEn(haut, c)) res.add(cleCase(x, y)); }
  }
  return [...res];
}
/** Les galeries à poteaux d'un plan, morceaux réunis. */
function galeries(p: PlanMaison): Map<string, Vec[][]> {
  const res = new Map<string, Vec[][]>();
  if (!estEnMurs(p)) return res;
  const halles = hallesDe(p as PlanMurs);
  for (const q of p.pieces) { const s = q.salle ?? q.id; if (halles.has(s)) res.set(s, [...(res.get(s) ?? []), q.contour]); }
  return res;
}
/** La maison, une fois que ses balcons ont suivi les poteaux du dessous ; ou ce qui l'empêche. La même si rien n'a bougé. */
export function suivreBalcons<T extends PlanMaison>(etat: EtatJeu, avant: PlanMaison | undefined, apres: T): T | Faute {
  let m = apres;
  if (!avant?.etages || !apres.etages || avant.x !== apres.x || avant.y !== apres.y || avant.angle !== apres.angle) return apres;
  for (const e of apres.etages) {
    const vieux = etageDe(avant, e.n);
    if (e.n <= 0 || e.n === GRENIER || !e.dalles || !vieux?.dalles || estCommence(apres, e.n)) continue;
    const [d0, d1] = [planDuNiveau(avant, appuiDe(avant, e.n))!, planDuNiveau(apres, appuiDe(apres, e.n))!];
    if (d0.pieces === d1.pieces) continue;
    const haut = planDuNiveau(apres, e.n)!;
    const la = lireCarreaux(e.dalles);
    const neuves = galeries(d1);
    // Une galerie que l'on ôte tout entière ne tient plus rien : c'est à `neTientPlus` de le refuser.
    const gardees = [...galeries(d0)].filter(([id]) => neuves.has(id)).flatMap(([, f]) => f);
    const suite: Carreaux = new Map([...la].filter(([k]) => { const c = caseDe(k); const q = centreCase(c.x, c.y); return !!lieuEn(haut, q) || surPoteaux(apres, e.n, q) || !gardees.some((f) => contient(f, q, 0.05)); }));
    for (const [id, formes] of galeries(d0)) {
      const siennes = casesDans(formes, haut);
      const pleines = siennes.filter((k) => la.has(k));
      // Un plancher qui couvrait toute la galerie la couvre encore ; un bout de balcon reste un bout.
      if (!pleines.length || pleines.length < siennes.length * 0.85 || !neuves.has(id)) continue;
      const nombre = new Map<string, number>();
      for (const k of pleines) nombre.set(la.get(k)!, (nombre.get(la.get(k)!) ?? 0) + 1);
      const sol = [...nombre].sort((a, b) => b[1] - a[1])[0]![0];
      for (const k of casesDans(neuves.get(id)!, haut)) if (!suite.has(k)) suite.set(k, sol);
    }
    if (suite.size === la.size && [...suite.keys()].every((k) => la.has(k))) continue;
    const { dalles: _d, ...nu } = e;
    const dalles = ecrireCarreaux(suite);
    m = avecEtage(m, e.n, { ...nu, ...(dalles.length && { dalles }) });
    const tombes = [
      ...(e.dehors ?? []).filter((x) => surBalcon(avant, e.n, x) && !surBalcon(m, e.n, x)).map((x) => versMonde(m, x)),
      ...etat.meubles.filter((x) => niveauDuMeuble(x) === e.n && x.maisonId === avant.id).map((x) => poseMonde(etat, x)).filter((p) => surBalcon(avant, e.n, versLocal(avant, p)) && !surBalcon(m, e.n, versLocal(m, p))),
      ...(m.liaisons ?? []).filter((x) => x.dehors && x.vers === e.n && arriveeDehors(avant, x) && !arriveeDehors(m, x)).map((x) => versMonde(m, x)),
    ];
    if (tombes.length) return { raison: BALCON_OCCUPE, zone: tombes.map(({ x, y }) => ({ x, y })) };
  }
  return m;
}
export const estFaute = (x: PlanMaison | Faute): x is Faute => 'raison' in x;

const decouvertes = new WeakMap<PlanMaison, Map<number, PlanMaison>>();
/** Ce niveau, pour le seul dessin : une galerie que couvre le plancher d'un balcon n'a pas de toit à elle, rien n'en dépasse. Le même plan s'il n'y en a pas. */
export function sansToitDeGalerie(plan: PlanMaison, n: number): PlanMaison {
  const ici = planDuNiveau(plan, n)!;
  const haut = plan.etages?.find((e) => e.n > n && e.n !== GRENIER && !estCommence(plan, e.n));
  if (n < 0 || !haut?.dalles || !estEnMurs(ici)) return ici;
  let m = decouvertes.get(plan);
  if (!m) decouvertes.set(plan, (m = new Map()));
  let r = m.get(n);
  if (!r) {
    const la = lireCarreaux(haut.dalles);
    const p = planDuNiveau(plan, haut.n)!;
    const couvertes = new Set([...galeries(ici)].filter(([, f]) => { const c = casesDans(f, p); return c.length > 0 && c.filter((k) => la.has(k)).length >= c.length * 0.95; }).map(([id]) => id));
    m.set(n, (r = couvertes.size ? { ...ici, salles: ici.salles.map((s) => (couvertes.has(s.id) ? { ...s, cour: true as const } : s)), pieces: ici.pieces.filter((q) => !couvertes.has(q.salle ?? q.id)) } : ici));
  }
  return r;
}
