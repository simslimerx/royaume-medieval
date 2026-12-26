import { hacher } from '../alea';
import type { Couche, Env, ObjetScene, Vec } from '../contrat';
import { TRAIT, contourEncre, ovaleEncre, polygoneEncre, polyligneEncre, remplir, tracer } from '../encre';
import { etatCourant, verdure } from '../exterieur/saisons';
import { boite, courbe, ovale, polygoneRegulier } from '../formes';
import { creerMeuble } from '../meubles';
import { flammes } from '../meubles/feux';
import { allumage } from '../meubles/luminaires';
import { type Ctx, bords, brins, filet, moellon } from '../meubles/outils';
import { FER, cercle, couronne, douelles, eau } from '../meubles/tonnellerie';
import { PALETTE, alpha, assombrir, eclaircir, melanger, varierDe } from '../palette';
import { biseau, bomber, ombreContact, ombreInterne, ombreVolume, versLumiere } from '../volume';

/** Briques partagées par le mobilier d'extérieur. Les pièces de bois, de pierre et de fer viennent de `meubles/outils`. */

export type { Ctx };

/** Objet complet : ombre de contact autour des formes posées au sol, dessin, ombre portée. */
export function objet(couche: Couche, pieds: readonly (readonly Vec[])[], dessiner: (ctx: Ctx, env: Env) => void, ombre: (ctx: Ctx, env: Env) => void): ObjetScene {
  return {
    couche,
    dessiner(ctx, env) {
      for (const p of pieds) ombreContact(ctx, p, 0.16, 0.42);
      dessiner(ctx, env);
    },
    dessinerOmbre: ombre,
  };
}

/** Exécute un dessin dans un repère déplacé. */
export function dans(ctx: Ctx, x: number, y: number, angle: number, f: () => void, echelle = 1): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  if (echelle !== 1) ctx.scale(echelle, echelle);
  f();
  ctx.restore();
}

/** Dessine un meuble du catalogue comme accessoire (un tonneau sur une charrette), sans son ombre portée. */
export function accessoire(ctx: Ctx, env: Env, type: string, x: number, y: number, angle: number, echelle: number, graine: number, modele: number): void {
  dans(ctx, x, y, angle, () => creerMeuble(type, 0, 0, 0, { graine, modele }).forEach((o) => o.dessiner(ctx, env)), echelle);
}

/** Ombre d'un volume suspendu entre deux hauteurs. */
export function ombreEntre(ctx: Ctx, poly: readonly Vec[], bas: number, haut: number, env: Env): void {
  const { dx, dy } = env.ombre;
  ombreVolume(ctx, poly.map((p) => ({ x: p.x + dx * bas, y: p.y + dy * bas })), haut - bas, env);
}

/** Touffes d'herbe au pied d'une forme, par paquets. `part` 0..1 : longueur du contour garnie. */
export function herbes(ctx: Ctx, forme: readonly Vec[], graine: number, part = 0.4, longueur = 0.085): void {
  const t = etatCourant(); // enfouies à moitié sous la neige
  const points = bords(forme, 0.045).filter((_, i) => hacher(Math.floor(i / 5), graine, 71) < part * 0.8 && hacher(i, graine, 72) < 0.7);
  brins(ctx, points, verdure(melanger(PALETTE.herbe, PALETTE.herbeClaire, 0.35), t), graine, t ? longueur * (1 - 0.5 * t.neige) : longueur);
}

/**
 * Glace sur une eau déjà peinte : elle prend par les bords, gagne le milieu, puis se fend. Suit le gel du moment ;
 * sans gel, ne fait rien.
 */
export function glace(ctx: Ctx, forme: readonly Vec[], graine: number): void {
  const gel = etatCourant()?.gel ?? 0;
  if (gel <= 0.004) return;
  const b = boite(forme);
  const [cx, cy, rx, ry] = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.x1 - b.x0) / 2, (b.y1 - b.y0) / 2];
  const r = Math.min(rx, ry);
  const L = versLumiere(ctx);
  ctx.save();
  tracer(ctx, forme);
  ctx.clip();
  // Bords pris les premiers : des couronnes de plus en plus larges.
  ctx.lineJoin = 'round';
  for (const [k, a] of [[1, 0.5], [0.62, 0.5], [0.3, 0.55]] as const) {
    ctx.strokeStyle = alpha('#d3e5ef', a * Math.min(1, gel * 2.5));
    ctx.lineWidth = r * 2 * Math.min(1, gel * 1.15) * k;
    tracer(ctx, forme);
    ctx.stroke();
  }
  ctx.fillStyle = alpha('#c4dbe9', 0.55 * gel * gel);
  ctx.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
  // Reflets longs et fêlures.
  const fort = Math.max(0, gel * 1.6 - 0.6);
  for (let i = 0; i < 4; i++) {
    const [x, y] = [cx + (hacher(graine, i, 841) - 0.5) * rx * 1.5, cy + (hacher(graine, i, 842) - 0.5) * ry * 1.5];
    const l = r * (0.25 + 0.3 * hacher(graine, i, 843));
    filet(ctx, [{ x: x - L.y * l, y: y + L.x * l }, { x: x + L.y * l, y: y - L.x * l }], alpha('#fbfeff', 0.6 * fort), r * 0.05);
  }
  for (let i = 0; i < 5; i++) {
    let a = (i / 5) * 6.283 + hacher(graine, 844) * 6;
    const p = { x: cx + (hacher(graine, 845) - 0.5) * rx * 0.5, y: cy + (hacher(graine, 846) - 0.5) * ry * 0.5 };
    const fente: Vec[] = [{ ...p }];
    for (let k = 0; k < 5; k++) {
      a += (hacher(graine, i, k, 847) - 0.5) * 1.1;
      p.x += Math.cos(a) * rx * 0.24;
      p.y += Math.sin(a) * ry * 0.24;
      fente.push({ ...p });
    }
    filet(ctx, fente, alpha('#6f9ab5', 0.6 * fort), 0.011);
    filet(ctx, fente.map((q) => ({ x: q.x - L.x * 0.01, y: q.y - L.y * 0.01 })), alpha('#ffffff', 0.7 * fort), 0.009);
  }
  ctx.restore();
}

/** Pièce arrondie : remplissage, volume, contour. */
export function bosse(ctx: Ctx, forme: readonly Vec[], teinte: string, graine: number, o: { volume?: number; ep?: number; ombre?: number } = {}): void {
  ombreContact(ctx, forme, o.ombre ?? 0.045, 0.5);
  remplir(ctx, forme, teinte);
  bomber(ctx, forme, o.volume ?? 0.55);
  contourEncre(ctx, forme, { ep: o.ep ?? 0.024, graine });
}

/** Pièce à arêtes : remplissage, biseau, contour. */
export function bloc(ctx: Ctx, forme: readonly Vec[], teinte: string, graine: number, o: { biseau?: number; ep?: number; ombre?: number } = {}): void {
  ombreContact(ctx, forme, o.ombre ?? 0.045, 0.5);
  remplir(ctx, forme, teinte);
  biseau(ctx, forme, o.biseau ?? 0.035, 0.95);
  contourEncre(ctx, forme, { ep: o.ep ?? 0.024, graine });
}

/** Membre d'une statue : boudin encré, lissé, bouts ronds. */
export function membre(ctx: Ctx, pts: readonly Vec[], ep: number, teinte: string): void {
  const p = courbe(pts, 6);
  filet(ctx, p, PALETTE.encre, ep + 0.044);
  filet(ctx, p, teinte, ep);
  filet(ctx, p.map((q) => ({ x: q.x - ep * 0.14, y: q.y - ep * 0.18 })), alpha(PALETTE.jour, 0.4), ep * 0.28);
}

// ---------------------------------------------------------------- Pierre

/** Teinte d'une pierre parmi ses voisines : quelques-unes moussues. */
const pierreDe = (teinte: string, graine: number, i: number): string => (hacher(graine, i, 31) < 0.13 ? melanger(teinte, PALETTE.mousse, 0.28) : teinte);

/** Couronne de pierres taillées en coin, entre les rayons `r0` (dedans) et `r1` (dehors). */
export function anneauPierres(ctx: Ctx, r0: number, r1: number, n: number, teinte: string, graine: number, o: { jeu?: number; ep?: number; saillie?: number } = {}): void {
  const jeu = o.jeu ?? 0.012;
  ctx.beginPath();
  ctx.arc(0, 0, r1 - 0.01, 0, 7);
  ctx.arc(0, 0, r0, 7, 0, true);
  ctx.fillStyle = assombrir(PALETTE.joint, 0.55);
  ctx.fill('evenodd');
  const coupe = (i: number): number => ((i + (hacher(graine, i % n, 32) - 0.5) * 0.34) / n) * Math.PI * 2;
  for (let i = 0; i < n; i++) {
    const a0 = coupe(i);
    const a1 = coupe(i + 1);
    const dehors = r1 + (hacher(graine, i, 33) - 0.5) * (o.saillie ?? 0.035);
    const dedans = r0 + (hacher(graine, i, 34) - 0.5) * 0.014;
    const arc = (r: number, k: number): Vec => {
      const a = a0 + jeu / r + ((a1 - a0 - (2 * jeu) / r) * k) / 5;
      const coin = k === 0 || k === 5 ? 0.012 : 0;
      const d = r === dehors ? r - coin : r + coin;
      return { x: Math.cos(a) * d, y: Math.sin(a) * d };
    };
    const ks = [0, 1, 2, 3, 4, 5];
    moellon(ctx, [...ks.map((k) => arc(dehors, k)), ...ks.reverse().map((k) => arc(dedans, k))], pierreDe(teinte, graine, i), graine * 3 + i, { ep: o.ep ?? 0.026 });
  }
}

/** Bordure de dalles entre deux polygones semblables, `n` pierres par côté. */
export function cadrePierres(ctx: Ctx, dehors: readonly Vec[], dedans: readonly Vec[], n: number, teinte: string, graine: number, ep = 0.026): void {
  const m = dehors.length;
  const entre = (a: Vec, b: Vec, t: number): Vec => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  for (let c = 0; c < m; c++) {
    const d = (c + 1) % m;
    const coupe = (i: number): number => (i === 0 || i === n ? i / n : (i + (hacher(graine, c, i, 35) - 0.5) * 0.3) / n);
    for (let i = 0; i < n; i++) {
      const [t0, t1] = [coupe(i) + 0.008, coupe(i + 1) - 0.008];
      const forme = [entre(dehors[c]!, dehors[d]!, t0), entre(dehors[c]!, dehors[d]!, t1), entre(dedans[c]!, dedans[d]!, t1), entre(dedans[c]!, dedans[d]!, t0)];
      moellon(ctx, forme, pierreDe(teinte, graine, c * n + i), graine * 5 + c * n + i, { ep });
    }
  }
}

// ---------------------------------------------------------------- Récipients et fer

/** Petit seau de douelles plein d'eau, anse couchée. */
export function seau(ctx: Ctx, x: number, y: number, r: number, bois: string, graine: number): void {
  dans(ctx, x, y, hacher(graine, 41) * 6.28, () => {
    const contour = couronne(r, r, 0, graine);
    ombreContact(ctx, contour, 0.05, 0.55);
    douelles(ctx, r, r, 0, r * 0.3, 11, eclaircir(bois, 0.12), graine, 0.8);
    cercle(ctx, r, r, r * 0.08, r * 0.14, FER, graine);
    eau(ctx, 0, 0, r * 0.7, r * 0.7, graine);
    glace(ctx, ovale(0, 0, r * 0.7, r * 0.7, 1, 0), graine);
    contourEncre(ctx, contour, { ep: 0.024, graine });
    const anse = Array.from({ length: 11 }, (_, i) => ({ x: Math.cos((i / 10) * Math.PI) * r * 0.92, y: Math.sin((i / 10) * Math.PI) * r * 0.55 }));
    polyligneEncre(ctx, anse, { ep: 0.032, graine });
    polyligneEncre(ctx, anse, { ep: 0.013, graine, couleur: eclaircir(PALETTE.fer, 0.45), tremblement: 0 });
  });
}

/** Tige de fer ou poutre ronde : un trait d'encre, puis la matière, puis un filet de lumière. */
export function tige(ctx: Ctx, pts: readonly Vec[], ep: number, couleur: string, graine: number): void {
  const L = versLumiere(ctx);
  polyligneEncre(ctx, pts, { ep: ep + TRAIT.moyen * 1.2, graine });
  polyligneEncre(ctx, pts, { ep, graine, couleur, tremblement: 0 });
  polyligneEncre(ctx, pts.map((p) => ({ x: p.x + L.x * ep * 0.22, y: p.y + L.y * ep * 0.22 })), { ep: ep * 0.26, graine, couleur: eclaircir(couleur, 0.45), tremblement: 0 });
}

/** Volute le long de y positif : la tige s'éloigne du mur puis s'enroule du côté `cote`. */
export function volute(y0: number, l: number, cote: number): Vec[] {
  return Array.from({ length: 17 }, (_, i) => {
    const t = i / 16;
    const a = Math.PI * (1 - t * 1.75);
    const r = l * 0.5 * (1 - t * 0.55);
    return { x: cote * Math.sin(a) * r * 0.85, y: y0 + l * 0.5 + Math.cos(a) * r };
  });
}

const VERRE = '#a9c3bd';

/** Lanterne vue du dessus, sœur de celle des lampadaires : verre à reflets le jour, vitres dorées la nuit. */
export function lanterne(ctx: Ctx, env: Env, x: number, y: number, r: number, cotes: number, angle: number, metal: string, graine: number, chapeauPart = 0.5): void {
  const L = versLumiere(ctx);
  const feu = allumage(env);
  const dehors = polygoneRegulier(x, y, r, cotes, angle);
  const chapeau = polygoneRegulier(x, y, r * chapeauPart, cotes, angle);
  ombreContact(ctx, dehors, r * 0.35, 0.35 * (1 - feu));
  for (let i = 0; i < cotes; i++) {
    const j = (i + 1) % cotes;
    const m = angle + ((i + 0.5) / cotes) * 6.283;
    const face = Math.cos(m) * L.x + Math.sin(m) * L.y;
    const jour = face > 0 ? eclaircir(VERRE, face * 0.55) : assombrir(VERRE, -face * 0.4);
    const [a, b, c, d] = [dehors[i]!, dehors[j]!, chapeau[j]!, chapeau[i]!];
    remplir(ctx, [a, b, c, d], melanger(jour, face > 0.3 ? '#fff3c9' : PALETTE.vitreEclairee, feu));
    const p = (u: number, v: number): Vec => ({ x: (a.x + (b.x - a.x) * u) * (1 - v) + (d.x + (c.x - d.x) * u) * v, y: (a.y + (b.y - a.y) * u) * (1 - v) + (d.y + (c.y - d.y) * u) * v });
    remplir(ctx, [p(0.28, 0.15), p(0.42, 0.15), p(0.56, 0.85), p(0.42, 0.85)], alpha('#fffdf0', 0.55 * (1 - feu * 0.6)));
  }
  dehors.forEach((p, i) => polyligneEncre(ctx, [p, chapeau[i]!], { ep: r * 0.16, graine: graine + i, couleur: assombrir(metal, 0.35) }));
  contourEncre(ctx, dehors, { ep: TRAIT.moyen * 0.9, graine });
  polygoneEncre(ctx, chapeau, metal, { ep: TRAIT.fin * 1.3, graine: graine + 1 });
  biseau(ctx, chapeau, r * 0.14, 1);
  ovaleEncre(ctx, x, y, r * 0.17, r * 0.17, eclaircir(metal, 0.35), { ep: TRAIT.fin, graine: graine + 2 });
}

/** Feu qui s'allume avec la nuit ; rien le jour. */
export function feu(ctx: Ctx, env: Env, x: number, y: number, r: number, graine: number): void {
  const force = allumage(env);
  if (force < 0.02) return;
  dans(ctx, x, y, 0, () => {
    ctx.globalAlpha *= force;
    flammes(ctx, 0, 0, 0.24, 0.24, graine, env.temps);
  }, r / 0.24);
}

// ---------------------------------------------------------------- Marchandises

/** Corde : deux tons et torsades. */
export function corde(ctx: Ctx, pts: readonly Vec[], ep = 0.03, couleur = '#c9a468'): void {
  filet(ctx, pts, PALETTE.encre, ep + 0.018);
  filet(ctx, pts, couleur, ep);
  ctx.save();
  ctx.setLineDash([ep * 0.7, ep * 0.9]);
  filet(ctx, pts, alpha(assombrir(couleur, 0.55), 0.8), ep * 0.55);
  ctx.restore();
}

/** Sac de grosse toile, col noué ; `ouvert` montre le contenu, bord roulé. */
export function sac(ctx: Ctx, x: number, y: number, r: number, angle: number, graine: number, ouvert?: string): void {
  const toile = varierDe('#c9ab78', hacher(graine, 51), hacher(graine, 52), 0.12);
  dans(ctx, x, y, angle, () => {
    const corps = ovale(0, 0, r, r * 0.88, graine, 0.08);
    bosse(ctx, corps, toile, graine, { volume: 0.6, ep: 0.028, ombre: 0.06 });
    ctx.save();
    tracer(ctx, corps);
    ctx.clip();
    ctx.strokeStyle = alpha(assombrir(toile, 0.5), 0.3);
    ctx.lineWidth = 0.007;
    ctx.beginPath();
    for (let i = -8; i <= 8; i++) {
      ctx.moveTo(i * 0.04, -r);
      ctx.lineTo(i * 0.04, r);
      ctx.moveTo(-r, i * 0.04);
      ctx.lineTo(r, i * 0.04);
    }
    ctx.stroke();
    ctx.restore();
    if (ouvert) {
      const rouleau = ovale(0, 0, r * 0.76, r * 0.66, graine + 1, 0.05);
      bosse(ctx, rouleau, eclaircir(toile, 0.22), graine + 1, { ombre: 0.02, ep: 0.018 });
      const dedans = ovale(0, 0, r * 0.55, r * 0.47, graine + 2, 0.05);
      remplir(ctx, dedans, ouvert);
      ctx.fillStyle = alpha(eclaircir(ouvert, 0.5), 0.9);
      ctx.beginPath();
      for (let i = 0; i < 26; i++) {
        const a = hacher(graine, i, 53) * 6.283;
        const d = Math.sqrt(hacher(graine, i, 54)) * r * 0.42;
        ctx.moveTo(Math.cos(a) * d + 0.012, Math.sin(a) * d);
        ctx.ellipse(Math.cos(a) * d, Math.sin(a) * d, 0.012, 0.008, a * 3, 0, 7);
      }
      ctx.fill();
      ombreInterne(ctx, dedans, r * 0.2, 0.5);
      contourEncre(ctx, dedans, { ep: 0.015, graine });
      return;
    }
    // Plis qui convergent vers le nœud, puis la collerette de toile.
    const c = { x: r * 0.18, y: -r * 0.1 };
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * 6.283 + hacher(graine, i, 55) * 0.4;
      filet(ctx, [{ x: c.x + Math.cos(a) * r * 0.28, y: c.y + Math.sin(a) * r * 0.28 }, { x: c.x + Math.cos(a) * r * 0.62, y: c.y + Math.sin(a) * r * 0.56 }], alpha(assombrir(toile, 0.6), 0.6), 0.012);
    }
    const col = Array.from({ length: 16 }, (_, i) => {
      const a = (i / 16) * 6.283;
      const d = r * (i % 2 ? 0.34 : 0.25);
      return { x: c.x + Math.cos(a) * d, y: c.y + Math.sin(a) * d };
    });
    bosse(ctx, col, eclaircir(toile, 0.28), graine + 3, { ombre: 0.03, ep: 0.017, volume: 0.4 });
    corde(ctx, [...ovale(c.x, c.y, r * 0.15, r * 0.15, graine, 0.03, 0, 14), { x: c.x + r * 0.15, y: c.y }, { x: c.x + r * 0.5, y: c.y + r * 0.22 }], 0.018, '#a4683c');
  });
}
