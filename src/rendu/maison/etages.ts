import { arriveeDehors, estTrappe, formeLiaison, lucarnesVues, niveauxDeLiaison, partCouverte, piecesFermees } from '../../modele/chantier-etages';
import { GRENIER, appuiDe, estCommence, etageDe, niveauxFaits, planDuNiveau } from '../../modele/etages-maison';
import { type Liaison, type PlanMaison, contoursExterieurs, segmentsMur } from '../../modele/plan';
import type { Env, ObjetScene, Vec } from '../contrat';
import { contourEncre, TRAIT, tracer } from '../encre';
import { boite, decaler, rectangle } from '../formes';
import { PALETTE } from '../palette';
import { planches } from '../textures';
import { biseau, ombreContact, ombreInterne, placer } from '../volume';
import { balconDe, bordsGardes, formeDuBalcon, modeleBalustrade } from '../../modele/balustrade';
import { sansToitDeGalerie } from '../../modele/balcon-suivi';
import { caseDe, centreCase, lireCarreaux } from '../../modele/sols-dedans';
import { dessinerPoteau } from './murs';
import { dessinerSol } from './sols';
import { dessinerBalcon, ombreSousBalcon, ombrer } from './balcon';
import { dessinerArrivee, dessinerEchelle, dessinerEscalier } from './escaliers';
import { creerMaison } from './index';
import { dessinerLucarne } from './lucarnes';
import { dessinerTrappe } from './sous-sol';
import { creerExterieur } from '../exterieur';

/**
 * Ce qu'une maison à étages a de plus à montrer, en quatre morceaux que le moteur pose au bon moment :
 * « toit » : par-dessus le toit fermé, l'étage plus petit qui dépasse, le balcon, les lucarnes ;
 * « dessous » : à l'étage que l'on regarde, le toit de la partie plus basse et le balcon, sous son plancher ;
 * « dedans » : échelles et escaliers, et la pente du toit au grenier ;
 * « dehors » : l'escalier du dehors, et l'ombre sous le balcon, toit ouvert ou fermé.
 * Et deux qui ne se voient que dans Construire : « commence », un étage dont les murs ne ferment encore rien, sur le dessous en pâle ; « fleches »,
 * le sens de chaque escalier ; « poteaux », ceux d'un balcon qui attendent d'être plantés.
 * Une maison sans étage ne rend jamais rien.
 */
export type MorceauEtage = 'toit' | 'dessous' | 'dedans' | 'dehors' | 'commence' | 'fleches' | 'poteaux';
type Ctx = CanvasRenderingContext2D;

const nu = (p: PlanMaison): PlanMaison => ({ ...p, x: 0, y: 0, angle: 0 });
const contourDe = (p: PlanMaison): Vec[][] => contoursExterieurs(segmentsMur({ ...p, pieces: piecesFermees(p) }));
/** Peint dans le repère de la maison ; `placer` tourne ensuite le tout, soleil compris. */
const objet = (couche: ObjetScene['couche'], dessiner: (c: Ctx, env: Env) => void): ObjetScene => ({ couche, dessiner });
function dansLiaison(c: Ctx, x: Liaison, f: () => void): void { c.save(); c.translate(x.x, x.y); c.rotate(x.angle); f(); c.restore(); }
/** Le soleil, dans le repère tourné d'une chose de la maison. */
const tourne = (env: Env, angle: number): Env => { const [s, k] = [Math.sin(-angle), Math.cos(-angle)]; return { ...env, ombre: { ...env.ombre, dx: env.ombre.dx * k - env.ombre.dy * s, dy: env.ombre.dx * s + env.ombre.dy * k } }; };

/** Le toit d'un niveau, sans ses murs : les objets du jeu, sans leur ombre au sol, qui tomberait de trop bas. */
const toitDe = (p: PlanMaison): ObjetScene[] => creerMaison(nu(p), { opaciteToit: 1 }).filter((o) => o.couche === 'toit').map(({ dessinerOmbre: _o, ...o }) => o);

function escaliersDehors(plan: PlanMaison): ObjetScene[] {
  return (plan.liaisons ?? []).filter((x) => x.dehors && arriveeDehors(plan, x)).map((x) => objet('exterieurBas', (c, env) => dansLiaison(c, x, () => {
    if (estTrappe(x)) { const f = formeLiaison(x); return dessinerTrappe(c, f.l, f.h); }
    const [l, h] = x.forme === 'droit' ? [x.double ? 1.8 : 1, 2.9] : [x.double ? 3 : 2.2, x.double ? 3 : 2.2];
    ombrer(c, rectangle(0, -0.3, l, h - 0.6), 1.1, tourne(env, x.angle));
    dessinerEscalier(c, 0, 0, { forme: x.forme as 'droit', double: !!x.double, niveau: x.richesse });
  })));
}
function parDessusLeToit(plan: PlanMaison): ObjetScene[] {
  const res: ObjetScene[] = [];
  for (const n of niveauxFaits(plan)) {
    if (n <= 0 || n === GRENIER) continue;
    const b = balconDe(plan, n);
    if (b) res.push(objet('toit', (c, env) => dessinerBalcon(c, env, b, 77, bordsGardes(plan, n), modeleBalustrade(plan, n))));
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
  if (partCouverteAuSol(plan, au, n) < 0.985) res.push(...toitDe(sansToitDeGalerie(plan, au)).map((o): ObjetScene => ({ ...o, couche: 'sol' })));
  const etage = n === GRENIER ? appuiDe(plan, n) : n;
  if (b) res.push(objet('sol', (c, env) => dessinerBalcon(c, env, b, 77, bordsGardes(plan, etage), modeleBalustrade(plan, etage))));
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
    if (x.dehors && !(estTrappe(x) && n < 0)) continue;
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
/** Un étage que l'on commence : ce qui est dessous s'efface derrière un voile clair, et l'on voit dessus le sol et les murs déjà tracés. */
function enCommencant(plan: PlanMaison, n: number): ObjetScene[] {
  const [bas, ici] = [planDuNiveau(plan, appuiDe(plan, n))!, planDuNiveau(plan, n)!];
  const bords = contourDe(bas).map((q) => decaler(q, 0.22));
  const sols = formeDuBalcon([...lireCarreaux(ici.dalles)].map(([k, sol]) => { const c = caseDe(k); return { q: centreCase(c.x, c.y), sol }; }), () => true, []).planchers;
  const arrivees = (plan.liaisons ?? []).filter((x) => !x.dehors && niveauxDeLiaison(plan, x).includes(n));
  return [
    objet('toit', (c, env) => {
      c.save();
      c.globalAlpha *= 0.66;
      c.fillStyle = '#f3e9d3';
      c.beginPath();
      for (const q of bords) { q.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y))); c.closePath(); }
      c.fill();
      c.restore();
      c.save();
      c.beginPath();
      // Le sol s'arrête au pied des murs, comme il s'arrêtera une fois l'étage fermé.
      for (const b of contourDe(bas)) { decaler(b, -0.14).forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y))); c.closePath(); }
      c.clip();
      sols.forEach((p, i) => { dessinerSol(c, { contour: [...p.contour], sol: p.sol }, p.contour, 77 + i, env); contourEncre(c, p.contour, { ep: TRAIT.moyen, graine: 5 + i }); });
      c.restore();
    }),
    ...(ici.murs?.length ? creerMaison(nu({ ...ici, dalles: undefined }), { opaciteToit: 0 }).map((o): ObjetScene => ({ ...o, couche: 'toit' })) : []),
    ...arrivees.map((x) => objet('toit', (c) => dansLiaison(c, x, () => {
      if (x.forme === 'echelle') dessinerEchelle(c, 0, 0, { niveau: x.richesse, dessous: true, dessus: false });
      else dessinerArrivee(c, 0, 0, { forme: x.forme, double: !!x.double, niveau: x.richesse });
    }))),
  ];
}
/** Le chemin de qui monte, du pied à la tête, dans le repère de la liaison. */
function montee({ forme, double }: Liaison): Vec[] {
  const f = formeLiaison({ forme, ...(double && { double }) });
  if (forme === 'echelle') return [{ x: 0, y: 0.5 }, { x: 0, y: -0.5 }];
  if (forme === 'droit') return [{ x: 0, y: 1.1 }, { x: 0, y: -1.1 }];
  if (forme === 'rond') { const r = f.l * 0.32; return Array.from({ length: 19 }, (_, i) => { const a = Math.PI * (0.58 + (i / 18) * 1.5); return { x: Math.cos(a) * r, y: Math.sin(a) * r }; }); }
  const m = (double ? 1.8 : 1) / 2 - f.l / 2;
  return [{ x: m, y: f.h / 2 - 0.25 }, { x: m, y: m + 0.3 }, { x: m + 0.1, y: m + 0.1 }, { x: m + 0.3, y: m }, { x: f.l / 2 - 0.25, y: m }];
}
function fleche(c: Ctx, l: readonly Vec[]): void {
  const [a, b] = [l.at(-2)!, l.at(-1)!];
  const t = Math.atan2(b.y - a.y, b.x - a.x);
  const pointe = [-1, 0, 1].map((k) => (k ? { x: b.x + Math.cos(t + k * 2.45) * 0.3, y: b.y + Math.sin(t + k * 2.45) * 0.3 } : { x: b.x + Math.cos(t) * 0.1, y: b.y + Math.sin(t) * 0.1 }));
  c.save();
  c.lineJoin = c.lineCap = 'round';
  for (const [teinte, ep] of [[PALETTE.encre, 0.2], ['#ffe9a8', 0.1]] as const) {
    c.strokeStyle = teinte;
    c.lineWidth = ep;
    for (const q of [l, pointe]) { c.beginPath(); q.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y))); c.stroke(); }
  }
  c.restore();
}
const poteauxAttendus = (plan: PlanMaison): readonly Vec[] => niveauxFaits(plan).flatMap((k) => (k > 0 && k !== GRENIER && appuiDe(plan, k) === 0 ? balconDe(plan, k)?.poteaux ?? [] : []));
const avecFleche = (plan: PlanMaison, n: number): readonly Liaison[] => (plan.liaisons ?? []).filter((x) => (x.dehors ? n === 0 || n === x.vers : niveauxDeLiaison(plan, x).includes(n)));
/** Un morceau, dans le repère du monde de `plan`. Le même plan rend toujours le même dessin. */
export function creerMorceauEtage(plan: PlanMaison, morceau: MorceauEtage, n = 0): ObjetScene[] {
  const sous = (): ObjetScene[] => niveauxFaits(plan).flatMap((k) => { const b = k > 0 && k !== GRENIER ? balconDe(plan, k) : null; return b ? [objet('tapis', (c) => ombreSousBalcon(c, b))] : []; });
  const l = morceau === 'poteaux' ? [objet('mur', (c) => poteauxAttendus(plan).forEach((p, i) => dessinerPoteau(c, p, 0, 0.3, PALETTE.bois, i)))] : morceau === 'commence' ? enCommencant(plan, n) : morceau === 'fleches' ? avecFleche(plan, n).map((x) => objet('toit', (c) => dansLiaison(c, x, () => fleche(c, montee(x))))) : morceau === 'toit' ? parDessusLeToit(plan) : morceau === 'dessous' ? enContrebas(plan, n) : morceau === 'dedans' ? [...(n === 0 ? sous() : []), ...aLInterieur(plan, n)] : n < 0 ? [] : escaliersDehors(plan);
  return l.map((o) => placer(o, plan.x, plan.y, plan.angle));
}
/** Cette maison a-t-elle quelque chose à montrer là ? Pour ne rien demander au moteur sinon. */
export const aCeMorceau = (plan: PlanMaison, morceau: MorceauEtage, n = 0): boolean =>
  morceau === 'poteaux' ? poteauxAttendus(plan).length > 0 : morceau === 'commence' ? estCommence(plan, n) : morceau === 'fleches' ? avecFleche(plan, n).length > 0 : morceau === 'toit' ? niveauxFaits(plan).some((k) => k > 0) : morceau === 'dehors' ? n >= 0 && !!plan.liaisons?.some((x) => x.dehors) : morceau === 'dessous' ? n > 0 && !!etageDe(plan, n) && !estCommence(plan, n) : n === GRENIER || !!plan.liaisons?.length || (n === 0 && niveauxFaits(plan).some((k) => k > 0 && !!balconDe(plan, k)));
/** Ce que le dessin peut prendre de place autour de la maison (m). */
export const MARGE_ETAGES = 4;
