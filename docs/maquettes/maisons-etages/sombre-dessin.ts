import { env, mursSousSol } from './etages-dessin';
import type { Vec } from './rendu/contrat';
import { alpha } from './rendu/palette';
import { creerPersonnage } from './rendu/personnages';

/** MAQUETTE SEULEMENT. Le noir du sous-sol : on n'y voit que ce qu'éclaire la lumière que l'on porte, et les lanternes posées si on les allume. */
type Ctx = CanvasRenderingContext2D;
export type Source = 'rien' | 'torche' | 'lanterne';
/** Les lanternes, de la plus simple à la plus belle : jusqu'où elles éclairent, en mètres, et combien de nuits elles brûlent. */
export const LANTERNES = [{ nom: 'Simple', portee: 2.8, nuits: 1 }, { nom: 'Bonne', portee: 3.4, nuits: 2 }, { nom: 'Belle', portee: 4.1, nuits: 4 }, { nom: 'Superbe', portee: 5, nuits: 7 }] as const;
export const porteeDe = (source: Source, qualite: number): number => (source === 'rien' ? 0.9 : source === 'torche' ? 2.4 : LANTERNES[qualite]!.portee);
const POSEES: readonly Vec[] = [{ x: 2.4, y: 2.3 }, { x: 7.4, y: 2.6 }, { x: 2.4, y: 6.4 }, { x: 6.5, y: 6.9 }, { x: 6.5, y: 11.6 }];
/** Sa tournée : de l'échelle à la grande salle, puis à côté, puis au fond, et retour. */
const TOURNEE: readonly Vec[] = [{ x: 2.9, y: 2.9 }, { x: 4.75, y: 2.6 }, { x: 5.9, y: 3.15 }, { x: 7.5, y: 3.6 }, { x: 7.75, y: 4.9 }, { x: 7.4, y: 7.6 }];

function marcheur(temps: number): Vec & { angle: number } {
  const pas = TOURNEE.slice(1).map((b, i) => Math.hypot(b.x - TOURNEE[i]!.x, b.y - TOURNEE[i]!.y));
  const long = pas.reduce((a, b) => a + b, 0);
  const u = (temps / (long / 1.1)) % 2;
  let d = (u < 1 ? u : 2 - u) * long;
  let i = 0; while (i < pas.length - 1 && d > pas[i]!) d -= pas[i++]!;
  const [a, b] = [TOURNEE[i]!, TOURNEE[i + 1]!]; const k = Math.min(1, d / pas[i]!);
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, angle: Math.atan2(b.y - a.y, b.x - a.x) + (u < 1 ? 0 : Math.PI) };
}

interface Feu extends Vec { r: number; clair: number; /** 1 : flamme nue ; 0,35 : derrière une vitre ; 0 : pas de feu. */ vif: number; graine: number }
/** Des vagues qui ne se répètent pas à l'œil : entre -1 et 1. */
const vague = (t: number, g: number): number => (Math.sin(t * 5.3 + g) + Math.sin(t * 8.9 + g * 2.3) * 0.7 + Math.sin(t * 14.7 + g * 4.1) * 0.4) / 2.1;
const eclat = (f: Feu, t: number): number => 1 - f.vif * 0.1 + f.vif * 0.1 * vague(t, f.graine);
/** La lumière d'un feu : un grand rond qui respire, et huit langues au bord, chacune à son rythme. */
function langues(f: Feu, t: number): (Vec & { r: number; clair: number })[] {
  const R = f.r * (1 + 0.06 * f.vif * vague(t, f.graine));
  const coeur = { x: f.x + 0.07 * f.vif * vague(t * 0.8, f.graine + 9), y: f.y + 0.07 * f.vif * vague(t * 0.8, f.graine + 5), r: R, clair: f.clair };
  if (!f.vif) return [coeur];
  return [coeur, ...Array.from({ length: 8 }, (_, i) => { const a = i * 0.785 + 0.18 * vague(t * 0.5, i * 3 + f.graine); const d = R * (0.5 + 0.13 * f.vif * vague(t * 0.9, i * 1.9 + f.graine)); return { x: f.x + Math.cos(a) * d, y: f.y + Math.sin(a) * d, r: R * 0.52, clair: f.clair * 0.5 }; })];
}

/** Ce qu'un feu peut éclairer : des rayons tout autour, arrêtés par le premier mur, sauf par une porte ouverte. Le mur touché est éclairé, pas ce qu'il cache. */
export function eclaire(f: Vec, portee: number, { murs, portes }: { murs: readonly (readonly [Vec, Vec])[]; portes: readonly Vec[] } = mursSousSol, epais = 0.17): Path2D {
  const pres = murs.filter(([a, b]) => Math.min(a.x, b.x) < f.x + portee && Math.max(a.x, b.x) > f.x - portee && Math.min(a.y, b.y) < f.y + portee && Math.max(a.y, b.y) > f.y - portee);
  const p = new Path2D();
  for (let i = 0; i < 360; i++) {
    const [dx, dy] = [Math.cos(i * Math.PI / 180), Math.sin(i * Math.PI / 180)];
    let loin = portee;
    for (const [a, b] of pres) {
      const [ex, ey] = [b.x - a.x, b.y - a.y];
      const det = dx * ey - dy * ex; if (Math.abs(det) < 1e-6) continue;
      const t = ((a.x - f.x) * ey - (a.y - f.y) * ex) / det; const s = ((a.x - f.x) * dy - (a.y - f.y) * dx) / det;
      if (t < 0 || t >= loin || s < 0 || s > 1) continue;
      const [x, y] = [f.x + dx * t, f.y + dy * t];
      if (!portes.some((q) => Math.hypot(q.x - x, q.y - y) < 0.45)) loin = t + epais;
    }
    p.lineTo(f.x + dx * loin, f.y + dy * loin);
  }
  p.closePath(); return p;
}

let nuit: HTMLCanvasElement | null = null;
/** `c` est en mètres, dans le repère de la maison . */
export function assombrirSousSol(c: Ctx, o: Vec, source: Source, qualite: number, allumees: boolean, foyer: boolean, temps: number): void {
  const p = marcheur(temps);
  c.save(); c.translate(o.x, o.y);
  creerPersonnage({ graine: 23, role: 'paysan' }, { x: p.x, y: p.y, angle: p.angle, pose: 'marcher', phase: (temps / 1.2) % 1, ...(source !== 'rien' && { objetPorte: source }) }, 'meuble').dessiner(c, env);
  const feux: Feu[] = [{ x: p.x, y: p.y, r: porteeDe(source, qualite), clair: source === 'rien' ? 0.45 : 1, vif: source === 'torche' ? 1 : source === 'lanterne' ? 0.35 : 0, graine: 0 }, ...(allumees ? POSEES.map((q, i) => ({ ...q, r: 2.3, clair: 0.9, vif: 0.35, graine: i * 2.7 + 1 })) : []), ...(foyer ? [{ x: 2.1, y: 7.05, r: 4.2, clair: 1, vif: 1, graine: 6 }] : [])];
  const vus = new Map(feux.map((f) => [f, eclaire(f, f.r * 1.35)]));
  nuit ??= document.createElement('canvas'); nuit.width = c.canvas.width; nuit.height = c.canvas.height;
  const k = nuit.getContext('2d')!; k.fillStyle = '#07040bf2'; k.fillRect(0, 0, nuit.width, nuit.height); k.setTransform(c.getTransform());
  k.globalCompositeOperation = 'destination-out';
  for (const f of feux) { k.save(); k.clip(vus.get(f)!); for (const q of langues(f, temps)) { const g = k.createRadialGradient(q.x, q.y, 0, q.x, q.y, q.r); g.addColorStop(0, alpha('#000000', q.clair)); g.addColorStop(0.55, alpha('#000000', q.clair * 0.8)); g.addColorStop(1, alpha('#000000', 0)); k.fillStyle = g; k.fillRect(q.x - q.r, q.y - q.r, q.r * 2, q.r * 2); } k.restore(); }
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(nuit, 0, 0); c.restore();
  // La couleur du feu : jaune au cœur, orange au bord, et qui danse avec lui.
  for (const f of feux) {
    if (!f.vif) continue;
    const e = eclat(f, temps);
    c.save(); c.clip(vus.get(f)!);
    for (const [mode, force] of [['soft-light', 0.7], ['multiply', 0.42], ['screen', 0.06]] as const) {
      c.globalCompositeOperation = mode;
      for (const q of langues(f, temps).slice(0, mode === 'screen' ? 9 : 1)) {
        const R = q.r * (mode === 'multiply' ? 1.3 : 1);
        const a = force * e * (mode === 'screen' && q.r < f.r * 0.8 ? 0.45 : 1);
        const g = c.createRadialGradient(q.x, q.y, 0, q.x, q.y, R);
        g.addColorStop(0, alpha('#ffd68a', a * (mode === 'multiply' ? 0.7 : 1))); g.addColorStop(0.5, alpha('#ff9a3c', a * 0.85)); g.addColorStop(0.8, alpha('#e8601c', a * 0.6)); g.addColorStop(1, alpha('#c8400f', 0));
        c.fillStyle = g; c.fillRect(q.x - R, q.y - R, R * 2, R * 2);
      }
    }
    c.restore();
  }
  c.restore();
}

/** La grande salle, la nuit : chaque feu n'éclaire que ce qu'il voit ; les murs, le paravent et le corps du poêle arrêtent sa lumière. `halos` : ce qu'on devine dans le noir. */
export function nuitSalle(c: Ctx, points: readonly Vec[], ecran: readonly (readonly [Vec, Vec])[], temps: number, { r = 4.6, vif = 0.35, clair = 1, halos = [] as readonly (Vec & { r: number; clair: number })[], cache = null as readonly Vec[] | null } = {}): void {
  const coins: readonly Vec[] = [{ x: 0.08, y: 0.18 }, { x: 5.4, y: 0.18 }, { x: 5.4, y: 4.4 }, { x: 0.08, y: 4.4 }];
  const murs = [...ecran, ...coins.map((p, i) => [p, coins[(i + 1) % 4]!] as const)];
  const feux = points.map((p, i): Feu & { vu: Path2D } => ({ ...p, r, clair, vif, graine: 2 + i * 1.7, vu: eclaire(p, 6, { murs, portes: [] }, 0.05) }));
  nuit ??= document.createElement('canvas'); nuit.width = c.canvas.width; nuit.height = c.canvas.height;
  const k = nuit.getContext('2d')!; k.fillStyle = '#0a0714e0'; k.fillRect(0, 0, nuit.width, nuit.height); k.setTransform(c.getTransform()); k.globalCompositeOperation = 'destination-out';
  const percer = (q: Vec & { r: number; clair: number }): void => { const g = k.createRadialGradient(q.x, q.y, 0, q.x, q.y, q.r); g.addColorStop(0, alpha('#000000', q.clair)); g.addColorStop(0.6, alpha('#000000', q.clair * 0.8)); g.addColorStop(1, alpha('#000000', 0)); k.fillStyle = g; k.fillRect(q.x - q.r, q.y - q.r, q.r * 2, q.r * 2); };
  // Le dessus d'un poêle ne reçoit pas la lumière de son propre feu.
  const hors = (d: Ctx): void => { if (!cache) return; const p = new Path2D(); p.rect(-50, -50, 100, 100); cache.forEach((q, i) => (i ? p.lineTo(q.x, q.y) : p.moveTo(q.x, q.y))); p.closePath(); d.clip(p, 'evenodd'); };
  for (const q of halos) percer(q);
  for (const f of feux) { k.save(); hors(k); k.clip(f.vu); for (const q of langues(f, temps)) percer(q); k.restore(); }
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(nuit, 0, 0); c.restore();
  for (const f of feux) { c.save(); hors(c); c.clip(f.vu); const e = eclat(f, temps); for (const [mode, force] of [['soft-light', 0.7], ['multiply', 0.35]] as const) { c.globalCompositeOperation = mode; const g = c.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r); g.addColorStop(0, alpha('#ffe0a0', force * e * clair)); g.addColorStop(0.5, alpha('#ffa548', force * e * 0.8 * clair)); g.addColorStop(1, alpha('#d0601c', 0)); c.fillStyle = g; c.fillRect(f.x - f.r, f.y - f.r, 2 * f.r, 2 * f.r); } c.restore(); }
}
/** Le poêle la nuit : le feu est dedans, et sa lumière ne sort que par les quatre ouvertures. `x`, `y`, `k` : sa place et son échelle. */
export function nuitPoele(c: Ctx, x: number, y: number, k: number, temps: number): void {
  const de = (u: number, w: number): Vec => ({ x: x + u * k, y: y + (w - 0.06) * k }); const [L, H, o] = [0.6, 0.54, 0.23];
  const corps = [...[-1, 1].flatMap((s) => [-1, 1].flatMap((t) => [[de(t * o, s * H), de(t * L, s * H)], [de(s * L, t * o), de(s * L, t * H)]] as [Vec, Vec][]))];
  // Trois points par ouverture : l'ombre des coins s'adoucit au lieu de se couper net.
  const points = [-0.16, 0, 0.16].flatMap((u) => [de(u, H - 0.07), de(L - 0.07, u), de(u, 0.07 - H), de(0.07 - L, u)]);
  nuitSalle(c, points, corps, temps, { r: 3 * Math.min(1, k * 0.9), vif: 1, clair: 0.5, halos: [{ ...de(0, 0), r: 2.1 * k, clair: 0.42 }], cache: [de(-L, -H), de(L, -H), de(L, H), de(-L, H)] });
}
