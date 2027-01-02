import { arriveeDehors, balconsDe, boutLiaison, lucarnesVues, niveauxDeLiaison, partCouverte, piecesFermees } from '../../modele/chantier-etages';
import { GRENIER, appuiDe, etageDe, niveauxDe, planDuNiveau } from '../../modele/etages-maison';
import { type Liaison, type PlanMaison, contoursExterieurs, segmentsMur } from '../../modele/plan';
import { lireCarreaux, caseDe, centreCase } from '../../modele/sols-dedans';
import { projeter } from '../../modele/geometrie';
import type { Env, ObjetScene, Vec } from '../contrat';
import { contourEncre, TRAIT, tracer } from '../encre';
import { boite, decaler, rectangle } from '../formes';
import { PALETTE } from '../palette';
import { planches } from '../textures';
import { biseau, ombreContact, ombreInterne, placer } from '../volume';
import { type FormeBalcon, dessinerBalcon, formeDuBalcon, ombreSousBalcon, ombrer } from './balcon';
import { dessinerArrivee, dessinerEchelle, dessinerEscalier } from './escaliers';
import { creerMaison } from './index';
import { dessinerLucarne } from './lucarnes';
import { creerExterieur } from '../exterieur';

/**
 * Ce qu'une maison à étages a de plus à montrer, en quatre morceaux que le moteur pose au bon moment :
 * « toit » : par-dessus le toit fermé, l'étage plus petit qui dépasse, le balcon, les lucarnes ;
 * « dessous » : à l'étage que l'on regarde, le toit de la partie plus basse et le balcon, sous son plancher ;
 * « dedans » : échelles et escaliers, et la pente du toit au grenier ;
 * « dehors » : l'escalier du dehors, et l'ombre sous le balcon, toit ouvert ou fermé.
 * Une maison sans étage ne rend jamais rien.
 */
export type MorceauEtage = 'toit' | 'dessous' | 'dedans' | 'dehors';
type Ctx = CanvasRenderingContext2D;

const nu = (p: PlanMaison): PlanMaison => ({ ...p, x: 0, y: 0, angle: 0 });
const contourDe = (p: PlanMaison): Vec[][] => contoursExterieurs(segmentsMur({ ...p, pieces: piecesFermees(p) }));
const formes = new WeakMap<PlanMaison, Map<number, FormeBalcon | null>>();
/** Le balcon d'un niveau, prêt à peindre. */
function balconDe(plan: PlanMaison, n: number): FormeBalcon | null {
  let m = formes.get(plan);
  if (!m) formes.set(plan, (m = new Map()));
  let r = m.get(n);
  if (r !== undefined) return r;
  const l = balconsDe(plan, n);
  r = null;
  if (l.length) {
    const sols = new Map([...lireCarreaux(etageDe(plan, n)!.dalles)].map(([k, sol]) => { const c = caseDe(k); const q = centreCase(c.x, c.y); return [`${q.x},${q.y}`, sol] as const; }));
    const murs = segmentsMur(planDuNiveau(plan, n)!).filter((s) => s.type === 'exterieur');
    const arrivees = (plan.liaisons ?? []).flatMap((x) => (x.dehors && x.vers === n ? [boutLiaison(x, 'tete')] : []));
    r = formeDuBalcon(l.flatMap((b) => b.cases.map((q) => ({ q, sol: sols.get(`${q.x},${q.y}`) ?? 'bois' }))), (p) => murs.some((s) => projeter(p, s.a, s.b).d < 0.35), arrivees);
  }
  m.set(n, r);
  return r;
}
/** Peint dans le repère de la maison ; `placer` tourne ensuite le tout, soleil compris. */
const objet = (couche: ObjetScene['couche'], dessiner: (c: Ctx, env: Env) => void): ObjetScene => ({ couche, dessiner });
function dansLiaison(c: Ctx, x: Liaison, f: () => void): void { c.save(); c.translate(x.x, x.y); c.rotate(x.angle); f(); c.restore(); }
/** Le soleil, dans le repère tourné d'une chose de la maison. */
const tourne = (env: Env, angle: number): Env => { const [s, k] = [Math.sin(-angle), Math.cos(-angle)]; return { ...env, ombre: { ...env.ombre, dx: env.ombre.dx * k - env.ombre.dy * s, dy: env.ombre.dx * s + env.ombre.dy * k } }; };

/** Le toit d'un niveau, sans ses murs : les objets du jeu, sans leur ombre au sol, qui tomberait de trop bas. */
const toitDe = (p: PlanMaison): ObjetScene[] => creerMaison(nu(p), { opaciteToit: 1 }).filter((o) => o.couche === 'toit').map(({ dessinerOmbre: _o, ...o }) => o);

function escaliersDehors(plan: PlanMaison): ObjetScene[] {
  return (plan.liaisons ?? []).filter((x) => x.dehors && arriveeDehors(plan, x)).map((x) => objet('exterieurBas', (c, env) => dansLiaison(c, x, () => {
    const [l, h] = x.forme === 'droit' ? [x.double ? 1.8 : 1, 2.9] : [x.double ? 3 : 2.2, x.double ? 3 : 2.2];
    ombrer(c, rectangle(0, -0.3, l, h - 0.6), 1.1, tourne(env, x.angle));
    dessinerEscalier(c, 0, 0, { forme: x.forme as 'droit', double: !!x.double, niveau: x.richesse });
  })));
}
function parDessusLeToit(plan: PlanMaison): ObjetScene[] {
  const res: ObjetScene[] = [];
  for (const n of niveauxDe(plan)) {
    if (n <= 0 || n === GRENIER) continue;
    const b = balconDe(plan, n);
    if (b) res.push(objet('toit', (c, env) => dessinerBalcon(c, env, b, 77)));
    // Banc, fleurs et linge du balcon : à plat sur le toit, ils n'ont pas d'ombre au sol.
    for (const x of etageDe(plan, n)!.dehors ?? []) res.push(...creerExterieur(x.type, x.x, x.y, x.angle, x).map(({ dessinerOmbre: _o, ...o }): ObjetScene => ({ ...o, couche: 'toit' })));
    const ici = planDuNiveau(plan, n)!;
    // Aussi grand que le dessous : son toit est au même endroit, on ne le repeint pas.
    if (partCouverte(plan, appuiDe(plan, n)) > 0.985 && !b) continue;
    const bords = contourDe(ici).map((q) => decaler(q, 0.5));
    res.push(objet('toit', (c, env) => { for (const q of bords) ombrer(c, q, 1.6, env); }), ...toitDe(ici));
  }
  lucarnesVues(plan).forEach((x, i) => res.push(objet('toit', (c, env) => { c.save(); c.translate(x.x, x.y); c.rotate(x.angle); dessinerLucarne(c, tourne(env, x.angle), plan.toit, 3 + i * 5); c.restore(); })));
  return res;
}
/** À l'étage `n` : ce qui est plus bas, et que l'on voit du dessus. */
function enContrebas(plan: PlanMaison, n: number): ObjetScene[] {
  const res: ObjetScene[] = [];
  const ici = planDuNiveau(plan, n);
  if (!ici || n <= 0) return res;
  const b = balconDe(plan, n === GRENIER ? appuiDe(plan, n) : n);
  const au = appuiDe(plan, n);
  // La partie que l'étage ne couvre pas garde son toit.
  if (partCouverteAuSol(plan, au, n) < 0.985) res.push(...toitDe(planDuNiveau(plan, au)!).map((o): ObjetScene => ({ ...o, couche: 'sol' })));
  if (b) res.push(objet('sol', (c, env) => dessinerBalcon(c, env, b, 77)));
  const bords = contourDe(ici);
  res.push(objet('sol', (c, env) => { for (const q of bords) ombrer(c, q, n === GRENIER ? 2.6 : 1.3, env); }));
  return res;
}
/** Comme `partCouverte`, pour un grenier aussi : il cache le toit qu'il a au-dessus de lui. */
function partCouverteAuSol(plan: PlanMaison, bas: number, n: number): number {
  if (n !== GRENIER) return partCouverte(plan, bas);
  const surface = (l: PlanMaison['pieces']): number => l.reduce((s, p) => s + Math.abs(p.contour.reduce((t, a, i) => { const b = p.contour[(i + 1) % p.contour.length]!; return t + (a.x * b.y - b.x * a.y) / 2; }, 0)), 0);
  return surface(planDuNiveau(plan, n)!.pieces) / Math.max(0.01, surface(planDuNiveau(plan, bas)!.pieces));
}
function aLInterieur(plan: PlanMaison, n: number): ObjetScene[] {
  const res: ObjetScene[] = [];
  const ici = planDuNiveau(plan, n);
  if (!ici) return res;
  if (n === GRENIER) for (const t of contourDe(ici)) res.push(objet('mur', (c) => {
    // La pente du toit : on ne tient debout qu'au milieu. Les chevrons portent le toit que l'on a ôté.
    c.save();
    tracer(c, decaler(t, 0.1)); c.clip();
    ombreInterne(c, t, 1.15, 0.7);
    t.forEach((a, i) => {
      const b = t[(i + 1) % t.length]!;
      const l = Math.hypot(b.x - a.x, b.y - a.y);
      const long = l >= 0.99 * Math.max(...t.map((q, k) => { const r = t[(k + 1) % t.length]!; return Math.hypot(r.x - q.x, r.y - q.y); }));
      if (l < 2.4 || (!long && t.length === 4)) return;
      const angle = Math.atan2(b.y - a.y, b.x - a.x);
      const dedans = { x: -Math.sin(angle), y: Math.cos(angle) };
      const z = boite(t);
      const s = (a.x + b.x) / 2 * dedans.x + (a.y + b.y) / 2 * dedans.y > (z.x0 + z.x1) / 2 * dedans.x + (z.y0 + z.y1) / 2 * dedans.y ? -1 : 1;
      const k = Math.floor((l - 0.8) / 1.3);
      for (let j = 0; j <= k; j++) {
        const u = (l - k * 1.3) / 2 + j * 1.3;
        const q = rectangle(a.x + Math.cos(angle) * u + dedans.x * s * 0.45, a.y + Math.sin(angle) * u + dedans.y * s * 0.45, 0.16, 0.95, angle);
        ombreContact(c, q, 0.06, 0.4);
        planches(c, q, { angle: angle + Math.PI / 2, teinte: PALETTE.bois, largeur: 0.2, longueur: 3, graine: i * 7 + j });
        biseau(c, q, 0.04, 0.8);
        contourEncre(c, q, { ep: TRAIT.fin, graine: j });
      }
    });
    c.restore();
  }));
  for (const x of plan.liaisons ?? []) {
    if (x.dehors) continue;
    const l = niveauxDeLiaison(plan, x);
    const i = l.indexOf(n);
    if (i < 0) continue;
    res.push(objet('meuble', (c) => dansLiaison(c, x, () => {
      const [dessous, dessus] = [i > 0, i < l.length - 1];
      if (x.forme === 'echelle') dessinerEchelle(c, 0, 0, { niveau: x.richesse, dessous, dessus });
      else if (dessus) dessinerEscalier(c, 0, 0, { forme: x.forme, double: !!x.double, niveau: x.richesse });
      else dessinerArrivee(c, 0, 0, { forme: x.forme, double: !!x.double, niveau: x.richesse });
    })));
  }
  return res;
}
/** Un morceau, dans le repère du monde de `plan`. Le même plan rend toujours le même dessin. */
export function creerMorceauEtage(plan: PlanMaison, morceau: MorceauEtage, n = 0): ObjetScene[] {
  const sous = (): ObjetScene[] => niveauxDe(plan).flatMap((k) => { const b = k > 0 && k !== GRENIER ? balconDe(plan, k) : null; return b ? [objet('tapis', (c) => ombreSousBalcon(c, b))] : []; });
  const l = morceau === 'toit' ? parDessusLeToit(plan) : morceau === 'dessous' ? enContrebas(plan, n) : morceau === 'dedans' ? [...(n === 0 ? sous() : []), ...aLInterieur(plan, n)] : escaliersDehors(plan);
  return l.map((o) => placer(o, plan.x, plan.y, plan.angle));
}
/** Cette maison a-t-elle quelque chose à montrer là ? Pour ne rien demander au moteur sinon. */
export const aCeMorceau = (plan: PlanMaison, morceau: MorceauEtage, n = 0): boolean =>
  morceau === 'toit' ? niveauxDe(plan).some((k) => k > 0) : morceau === 'dehors' ? !!plan.liaisons?.some((x) => x.dehors) : morceau === 'dessous' ? n > 0 && !!etageDe(plan, n) : n === GRENIER || !!plan.liaisons?.length || (n === 0 && niveauxDe(plan).some((k) => k > 0 && balconsDe(plan, k).length > 0));
/** Ce que le dessin peut prendre de place autour de la maison (m). */
export const MARGE_ETAGES = 4;
