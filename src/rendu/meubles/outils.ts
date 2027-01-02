import type { Finition } from '../../donnees/finitions';
import type { FicheMeuble } from '../../donnees/meubles';
import { bruit1, hacher } from '../alea';
import type { Env, Lumiere, ObjetScene, Vec } from '../contrat';
import { TRAIT, contourEncre, echelleCtx, remplir, tracer } from '../encre';
import { boite, ovale, rectangle, rectangleArrondi } from '../formes';
import { lumiereFlamme } from '../lumieres';
import { PALETTE, alpha, assombrir, eclaircir, varierDe } from '../palette';
import { tissu, voilePeint } from '../textures';
import { biseau, bomber, ombreContact, ombreVolume, versLumiere } from '../volume';

/** Briques partagées par tous les meubles : planche, rondin, étoffe, coussin, pierre, fer. */

export type Ctx = CanvasRenderingContext2D;

/** Feu au repos : « garni » de bûches neuves, ou « vide », cendres froides seules. */
export type EtatFeu = 'garni' | 'vide';

/** Ce que reçoit chaque fonction de dessin : la fiche du catalogue, plus les choix de cet exemplaire. */
export interface Plan {
  fiche: FicheMeuble;
  l: number;
  h: number;
  graine: number;
  modele: number;
  teinte?: string;
  /** Objet mural sans mur : couché par terre, éteint. Lu par le trophée et la torche sur support. */
  decroche?: boolean;
  /** Feu de chauffage ou de cuisine qui ne brûle pas : bûches prêtes, ou cendres froides seules. Absent = comme avant. */
  feu?: EtatFeu;
  /** Réserves : part remplie, déjà ramenée au huitième. Absente = le dessin d'origine, plein. */
  plein?: number;
  /** Quantité de chaque sorte, pour les rangements à casiers. */
  stock?: Readonly<Record<string, number>>;
  /** Rangement à cases que l'on améliore : le palier qui monte, et où il en est, 0..1. */
  travaux?: { readonly vers: string; readonly avance: number };
  /**
   * Finition d'origine, celle de la fiche : elle fait partie du meuble. Formes, tissus, motifs, pierre et objets posés s'y
   * réfèrent, et ne changent donc jamais.
   */
  finition: Finition;
  /** Finition offerte à cet exemplaire (à défaut, celle d'origine) : seulement le bois, le métal et les ornements du bâti. */
  bati: Finition;
  /** 0 : aucune ; 1 à 4 : accessoires ajoutés à un meuble de pierre ou de métal (voir `garnitures.ts`). */
  garniture: number;
  /** Usure propre à cet exemplaire, 0..1. */
  usure: number;
  /** Tirage 0..1 stable, un `k` par usage. */
  tirage(k: number): number;
  /** Teinte légèrement propre à cet exemplaire. */
  nuance(couleur: string, k: number, force?: number): string;
}

/** Ce que voient les fonctions de literie et de contenu : le meuble, sans la finition offerte. Le compilateur y veille. */
export type PlanFiche = Omit<Plan, 'bati' | 'garniture'>;

/** Part remplie au huitième près : vide seulement si rien ne reste, pleine seulement si rien ne manque. */
export const huitieme = (part: number): number => (part > 0 ? (part >= 1 ? 1 : Math.max(1, Math.min(7, Math.round(part * 8))) / 8) : 0);
/** Combien des `n` pièces d'une réserve se voient encore : toujours une au moins tant qu'elle n'est pas vide. */
export const combien = (p: Plan, n: number): number => (p.plein === undefined ? n : Math.ceil(p.plein * n - 1e-6));

export type Dessinateur = (p: Plan) => ObjetScene[];

/** Dans une pièce, une ombre à la vraie hauteur couvrirait tout le sol : on la plafonne, comme pour les murs. */
const OMBRE_MAX = 0.6;

/** Meuble en un seul objet : ombre de contact, dessin, ombre portée. */
export function objetMeuble(p: Plan, forme: readonly Vec[], dessiner: (ctx: Ctx, env: Env) => void, lumieres?: () => Lumiere[]): ObjetScene {
  const objet: ObjetScene = {
    couche: 'meuble',
    dessiner(ctx, env) {
      ombreContact(ctx, forme, 0.1, 0.42);
      dessiner(ctx, env);
    },
    dessinerOmbre: (ctx, env) => ombreVolume(ctx, forme, Math.min(OMBRE_MAX, p.fiche.hauteur * 0.75), env),
  };
  if (lumieres) objet.lumieres = lumieres;
  return objet;
}

/** Lumière du meuble, avec la puissance écrite dans sa fiche. `part` : modèle un peu plus faible. */
export function eclairage(p: Plan, x: number, y: number, part = 1): Lumiere {
  const e = p.fiche.eclairage;
  if (!e) throw new Error(`Éclairage absent de la fiche : ${p.fiche.id}`);
  return lumiereFlamme(x, y, e.rayon * part, e.intensite * part);
}

/** Bord souple : longues ondulations, sans dents (étoffe, toile, tapis). */
export function onduler(poly: readonly Vec[], amplitude: number, graine: number, pas = 0.07): Vec[] {
  const res: Vec[] = [];
  let s = 0;
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length]!;
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    if (l < 1e-6) return;
    const n = Math.max(1, Math.round(l / pas));
    for (let k = 0; k < n; k++, s += l / n) {
      const e = bruit1(s * 5.2, graine) * amplitude;
      res.push({ x: a.x + ((b.x - a.x) * k) / n - ((b.y - a.y) / l) * e, y: a.y + ((b.y - a.y) * k) / n + ((b.x - a.x) / l) * e });
    }
  });
  return res;
}

/** Parcourt un contour fermé à pas régulier. */
export function leLong(poly: readonly Vec[], pas: number, f: (x: number, y: number, angle: number, i: number) => void): void {
  let total = 0;
  const cotes = poly.map((a, i) => {
    const b = poly[(i + 1) % poly.length]!;
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    total += l;
    return { a, b, l };
  });
  const n = Math.max(1, Math.round(total / pas));
  let c = 0;
  let avant = 0;
  for (let i = 0; i < n; i++) {
    const s = (i / n) * total;
    while (c < cotes.length - 1 && s > avant + cotes[c]!.l) avant += cotes[c++]!.l;
    const { a, b, l } = cotes[c]!;
    const t = l > 0 ? (s - avant) / l : 0;
    f(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, Math.atan2(b.y - a.y, b.x - a.x), i);
  }
}

/** Trait simple, pour les détails trop petits pour un ruban d'encre. */
export function filet(ctx: Ctx, points: readonly Vec[], couleur: string, ep: number = TRAIT.detail, ferme = false): void {
  tracer(ctx, points, ferme);
  ctx.strokeStyle = couleur;
  ctx.lineWidth = Math.max(ep, 0.6 / echelleCtx(ctx));
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.stroke();
}

/** Points de couture. */
export function couture(ctx: Ctx, points: readonly Vec[], couleur: string, ferme = false, pas = 0.035): void {
  ctx.save();
  ctx.setLineDash([pas, pas * 0.8]);
  filet(ctx, points, couleur, TRAIT.detail, ferme);
  ctx.restore();
}

export interface OptionsBois {
  angle?: number;
  graine?: number;
  ep?: number;
  arrondi?: number;
  relief?: number;
  /** 0..1 : fentes et nœuds. */
  usure?: number;
}

/** Une seule planche, centrée, longue de `L` et large de `W` : fil du bois, nœud, bouts sombres, arêtes. */
export function latte(ctx: Ctx, x: number, y: number, L: number, W: number, teinte: string, o: OptionsBois = {}): void {
  const g = o.graine ?? 1;
  const px = echelleCtx(ctx);
  const forme = rectangleArrondi(0, 0, L, W, o.arrondi ?? Math.min(0.02, W * 0.25));
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(o.angle ?? 0);
  remplir(ctx, forme, teinte);
  ctx.save();
  tracer(ctx, forme);
  ctx.clip();
  if (px > 22) {
    const noeud = hacher(g, 1) < 0.25 + (o.usure ?? 0.4) * 0.4 && W > 0.09;
    const nx = (hacher(g, 2) - 0.5) * L * 0.7;
    const ny = (hacher(g, 3) - 0.5) * W * 0.35;
    for (const [couleur, a, n, k0] of [[assombrir(teinte, 0.6), 0.5, Math.max(2, Math.round(W / 0.032)), 10], [eclaircir(teinte, 0.6), 0.4, Math.max(1, Math.round(W / 0.06)), 40]] as const) {
      ctx.strokeStyle = alpha(couleur, a);
      ctx.lineWidth = Math.max(0.007, 0.5 / px);
      ctx.beginPath();
      for (let k = 0; k < n; k++) {
        const v = ((k + 0.5 + (hacher(g, k, k0) - 0.5) * 0.7) / n - 0.5) * W * 0.92;
        const deb = -L / 2 + L * 0.4 * hacher(g, k, k0 + 1);
        const fin = L / 2 - L * 0.4 * hacher(g, k, k0 + 2);
        for (let i = 0; i <= 10; i++) {
          const u = deb + ((fin - deb) * i) / 10;
          // Le fil contourne le nœud.
          const ecart = noeud ? Math.exp(-(((u - nx) / 0.09) ** 2)) * 0.022 * Math.sign(v - ny || 1) : 0;
          const w = v + bruit1(u * 3 + k * 9, g) * W * 0.07 + ecart;
          if (i) ctx.lineTo(u, w);
          else ctx.moveTo(u, w);
        }
      }
      ctx.stroke();
    }
    if (noeud) {
      ctx.fillStyle = alpha(PALETTE.encre, 0.55);
      ctx.beginPath();
      ctx.ellipse(nx, ny, 0.02, 0.012, 0, 0, 7);
      ctx.fill();
      ctx.strokeStyle = alpha(PALETTE.encre, 0.35);
      ctx.beginPath();
      ctx.ellipse(nx, ny, 0.036, 0.021, 0, 0, 7);
      ctx.stroke();
    }
    if (hacher(g, 5) < (o.usure ?? 0.4)) {
      const s = hacher(g, 6) < 0.5 ? -1 : 1;
      const v = (hacher(g, 7) - 0.5) * W * 0.5;
      filet(ctx, [{ x: (s * L) / 2, y: v }, { x: s * (L / 2 - 0.06), y: v + 0.008 }, { x: s * (L / 2 - 0.12 - 0.08 * hacher(g, 8)), y: v }], alpha(PALETTE.encre, 0.65));
    }
  }
  ctx.fillStyle = alpha(PALETTE.fondOmbre, 0.16);
  ctx.fillRect(-L / 2, -W / 2, 0.035, W);
  ctx.fillRect(L / 2 - 0.035, -W / 2, 0.035, W);
  ctx.restore();
  biseau(ctx, forme, Math.min(0.028, W * 0.2), o.relief ?? 0.8);
  contourEncre(ctx, forme, { ep: o.ep ?? TRAIT.fin, graine: g });
  ctx.restore();
}

/** Plateau de `n` planches couchées selon x, toutes un peu différentes. */
export function plateau(ctx: Ctx, x: number, y: number, L: number, H: number, n: number, teinte: string, o: OptionsBois = {}): void {
  const g = o.graine ?? 1;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(o.angle ?? 0);
  const parts = Array.from({ length: n }, (_, i) => 1 + (hacher(g, i, 91) - 0.5) * 0.35);
  const somme = parts.reduce((a, b) => a + b);
  let v = -H / 2;
  parts.forEach((q, i) => {
    const w = (q / somme) * H;
    const c = varierDe(teinte, hacher(g, i, 92), hacher(g, i, 93), 0.13);
    latte(ctx, 0, v + w / 2, L, w, c, { ...o, angle: 0, graine: g * 7 + i, ep: o.ep ?? 0.016, arrondi: 0.01, relief: 0.55 });
    v += w;
  });
  ctx.restore();
}

/** Ombre en travers d'un cylindre couché selon l'axe x local (rondin, couvercle bombé). */
export function cylindre(ctx: Ctx, poly: readonly Vec[], force = 0.6): void {
  const L = versLumiere(ctx);
  const b = boite(poly);
  const s = L.y < 0 ? 1 : -1;
  const m = (b.y0 + b.y1) / 2;
  const r = (b.y1 - b.y0) / 2;
  const g = ctx.createLinearGradient(0, m - r * s, 0, m + r * s);
  g.addColorStop(0, alpha(PALETTE.fondOmbre, force * 0.35));
  g.addColorStop(0.16, alpha(PALETTE.jour, 0));
  g.addColorStop(0.32, alpha(PALETTE.jour, force * 0.6));
  g.addColorStop(0.5, alpha(PALETTE.jour, 0));
  g.addColorStop(0.62, alpha(PALETTE.fondOmbre, force * 0.18));
  g.addColorStop(1, alpha(PALETTE.fondOmbre, force));
  remplir(ctx, poly, g);
}

/** Rondin couché : écorce, volume rond, tranches claires aux deux bouts. */
export function rondin(ctx: Ctx, x: number, y: number, L: number, W: number, teinte: string, o: { angle?: number; graine?: number; brule?: boolean } = {}): void {
  const g = o.graine ?? 1;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(o.angle ?? 0);
  const forme = onduler(rectangleArrondi(0, 0, L, W, W * 0.3), W * 0.05, g, 0.08);
  remplir(ctx, forme, teinte);
  ctx.save();
  tracer(ctx, forme);
  ctx.clip();
  ctx.strokeStyle = alpha(assombrir(teinte, 0.7), 0.6);
  ctx.lineWidth = Math.max(0.009, 0.5 / echelleCtx(ctx));
  ctx.beginPath();
  const n = Math.round(L * 26);
  for (let i = 0; i < n; i++) {
    const u = (hacher(g, i, 1) - 0.5) * L;
    const v = (hacher(g, i, 2) - 0.5) * W * 0.8;
    const t = 0.03 + 0.07 * hacher(g, i, 3);
    ctx.moveTo(u, v);
    ctx.quadraticCurveTo(u + t / 2, v + (hacher(g, i, 4) - 0.5) * 0.02, u + t, v);
  }
  ctx.stroke();
  for (const s of [-1, 1]) {
    ctx.fillStyle = o.brule ? assombrir(teinte, 0.75) : eclaircir(teinte, 0.45);
    ctx.fillRect(s < 0 ? -L / 2 - 0.02 : L / 2 - 0.022, -W, 0.042, W * 2);
    filet(ctx, [{ x: s * (L / 2 - 0.024), y: -W / 2 }, { x: s * (L / 2 - 0.018), y: W / 2 }], alpha(PALETTE.encre, 0.6));
  }
  ctx.restore();
  cylindre(ctx, forme, 0.6);
  contourEncre(ctx, forme, { ep: 0.024, graine: g });
  ctx.restore();
}

export type OptionsEtoffe = NonNullable<Parameters<typeof tissu>[2]> & { ep?: number; epaisseur?: number };

/** Étoffe posée sur un meuble : petite ombre dessous, plis, bord épais, contour. */
export function etoffe(ctx: Ctx, forme: readonly Vec[], o: OptionsEtoffe, decor?: () => void): void {
  ombreContact(ctx, forme, 0.05, 0.5);
  tissu(ctx, forme, o);
  if (decor) {
    ctx.save();
    tracer(ctx, forme);
    ctx.clip();
    decor();
    ctx.restore();
  }
  biseau(ctx, forme, o.epaisseur ?? 0.045, 0.75);
  contourEncre(ctx, forme, { ep: o.ep ?? 0.024, graine: o.graine });
}

/** Forme d'oreiller : coins qui pointent, côtés un peu rentrés. */
export function formeCoussin(x: number, y: number, l: number, h: number, graine: number, angle = 0): Vec[] {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const pts: Vec[] = [];
  const n = 40;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const co = Math.cos(a);
    const si = Math.sin(a);
    const e = 0.3;
    const u = Math.sign(co) * Math.abs(co) ** e;
    const v = Math.sign(si) * Math.abs(si) ** e;
    const k = 0.93 + 0.07 * Math.abs(u * v) + bruit1(i * 0.6, graine) * 0.012;
    const px = (u * l * k) / 2;
    const py = (v * h * k) / 2;
    pts.push({ x: x + px * c - py * s, y: y + px * s + py * c });
  }
  return pts;
}

/** Oreiller ou coussin gonflé. `boutons` : piqûre centrale. */
export function coussin(ctx: Ctx, x: number, y: number, l: number, h: number, teinte: string, graine: number, o: { angle?: number; motif?: 'uni' | 'rayures' | 'carreaux'; teinte2?: string; bouton?: boolean } = {}): void {
  const angle = o.angle ?? 0;
  const forme = formeCoussin(x, y, l, h, graine, angle);
  ombreContact(ctx, forme, 0.05, 0.55);
  tissu(ctx, forme, { graine, teinte, plis: 0, motif: o.motif, teinte2: o.teinte2, pas: 0.045, angle, usure: 0.1 });
  bomber(ctx, forme, 0.42);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  // Plis qui partent des coins.
  const encre = alpha(assombrir(teinte, 0.6), 0.6);
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      const t = 0.55 + 0.25 * hacher(graine, sx, sy);
      filet(ctx, [{ x: sx * l * 0.43, y: sy * h * 0.4 }, { x: sx * l * 0.36 * t + sx * 0.02, y: sy * h * 0.27 }], encre);
      filet(ctx, [{ x: sx * l * 0.4, y: sy * h * 0.43 }, { x: sx * l * 0.27, y: sy * h * 0.33 * t }], encre);
    }
  }
  if (o.bouton) {
    ctx.fillStyle = assombrir(teinte, 0.45);
    ctx.beginPath();
    ctx.arc(0, 0, 0.014, 0, 7);
    ctx.fill();
  }
  ctx.restore();
  contourEncre(ctx, forme, { ep: 0.022, graine });
}

/** Pierre taillée ou galet : volume, éclats, contour. */
export function moellon(ctx: Ctx, forme: readonly Vec[], teinte: string, graine: number, o: { rond?: boolean; ep?: number; suie?: number } = {}): void {
  const c = varierDe(teinte, hacher(graine, 1), hacher(graine, 2), 0.14);
  remplir(ctx, forme, c);
  if (o.rond) bomber(ctx, forme, 0.6);
  else biseau(ctx, forme, 0.035, 0.95);
  const b = boite(forme);
  ctx.save();
  tracer(ctx, forme);
  ctx.clip();
  for (const [couleur, a, k] of [[PALETTE.encreDouce, 0.35, 3], [PALETTE.jour, 0.5, 4]] as const) {
    ctx.fillStyle = alpha(couleur, a);
    ctx.beginPath();
    for (let i = 0; i < 9; i++) {
      const x = b.x0 + hacher(graine, i, k) * (b.x1 - b.x0);
      const y = b.y0 + hacher(graine, i, k, 1) * (b.y1 - b.y0);
      const r = 0.004 + 0.007 * hacher(graine, i, k, 2);
      ctx.moveTo(x + r, y);
      ctx.arc(x, y, r, 0, 7);
    }
    ctx.fill();
  }
  if (o.suie) {
    ctx.fillStyle = alpha(PALETTE.fondOmbre, o.suie);
    ctx.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
  }
  ctx.restore();
  contourEncre(ctx, forme, { ep: o.ep ?? 0.024, graine });
}

/** Clou ou rivet, avec son point de lumière. */
export function rivet(ctx: Ctx, x: number, y: number, r = 0.014, couleur: string = PALETTE.fer): void {
  const L = versLumiere(ctx);
  ctx.fillStyle = PALETTE.encre;
  ctx.beginPath();
  ctx.arc(x, y, r * 1.45, 0, 7);
  ctx.fill();
  ctx.fillStyle = eclaircir(couleur, 0.25);
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 7);
  ctx.fill();
  ctx.fillStyle = alpha(PALETTE.jour, 0.75);
  ctx.beginPath();
  ctx.arc(x + L.x * r * 0.4, y + L.y * r * 0.4, r * 0.4, 0, 7);
  ctx.fill();
}

/** Bande de métal couchée selon x, rivetée. */
export function ferrure(ctx: Ctx, x: number, y: number, L: number, W: number, o: { angle?: number; couleur?: string; graine?: number; rivets?: number } = {}): void {
  const couleur = o.couleur ?? PALETTE.fer;
  const forme = rectangleArrondi(0, 0, L, W, 0.012);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(o.angle ?? 0);
  ombreContact(ctx, forme, 0.025, 0.4);
  remplir(ctx, forme, couleur);
  biseau(ctx, forme, 0.018, 1);
  contourEncre(ctx, forme, { ep: 0.018, graine: o.graine });
  const n = o.rivets ?? 0;
  for (let i = 0; i < n; i++) rivet(ctx, ((i + 0.5) / n - 0.5) * L, 0, Math.min(0.013, W * 0.2), couleur);
  ctx.restore();
}

/** Tête de poteau vue du dessus. */
export function poteau(ctx: Ctx, x: number, y: number, t: number, teinte: string, graine: number, rond = false): void {
  const forme = rond ? ovale(x, y, t / 2, t / 2, graine, 0.02) : rectangle(x, y, t, t);
  ombreContact(ctx, forme, 0.03, 0.4);
  remplir(ctx, forme, teinte);
  if (rond) bomber(ctx, forme, 0.65);
  else biseau(ctx, forme, t * 0.2, 0.9);
  contourEncre(ctx, forme, { ep: 0.022, graine });
  const cerne = rond ? ovale(x, y, t * 0.2, t * 0.2, graine, 0.05) : rectangle(x, y, t * 0.42, t * 0.42);
  filet(ctx, cerne, alpha(PALETTE.encre, 0.45), TRAIT.detail, true);
}

/** Brins de paille qui dépassent d'un contour. */
export function brins(ctx: Ctx, points: readonly { x: number; y: number; a: number }[], teinte: string, graine: number, longueur = 0.12): void {
  const px = echelleCtx(ctx);
  for (const [ep, passe] of [[0.026, 0], [0.012, 1]] as const) {
    ctx.lineWidth = Math.max(ep, (passe ? 0.6 : 1.4) / px);
    ctx.lineCap = 'round';
    for (let lot = 0; lot < 3; lot++) {
      ctx.strokeStyle = passe ? [teinte, eclaircir(teinte, 0.4), assombrir(teinte, 0.12)][lot]! : assombrir(teinte, 0.72);
      ctx.beginPath();
      points.forEach((p, i) => {
        if (i % 3 !== lot) return;
        const a = p.a + (hacher(graine, i, 1) - 0.5) * 1.6;
        const t = longueur * (0.5 + hacher(graine, i, 2));
        const d = longueur * 0.3;
        ctx.moveTo(p.x - Math.cos(a) * d, p.y - Math.sin(a) * d);
        ctx.quadraticCurveTo(p.x + Math.cos(a + 0.3) * t * 0.5, p.y + Math.sin(a + 0.3) * t * 0.5, p.x + Math.cos(a) * t, p.y + Math.sin(a) * t);
      });
      ctx.stroke();
    }
  }
}

/** Points d'un contour avec la direction vers l'extérieur, pour `brins`. */
export function bords(poly: readonly Vec[], pas: number): { x: number; y: number; a: number }[] {
  const res: { x: number; y: number; a: number }[] = [];
  leLong(poly, pas, (x, y, a) => res.push({ x, y, a: a - Math.PI / 2 }));
  return res;
}

/** Patine finale : relie toutes les pièces d'un meuble par la même peinture. */
export function patine(ctx: Ctx, forme: readonly Vec[], p: Plan, force = 0.2): void {
  voilePeint(ctx, forme, { graine: p.graine, force: force + p.usure * 0.1, taille: 1.7 });
}

/** Rectangle aux grands coins vraiment ronds (celui du kit n'a que quatre facettes par coin). */
export function rectangleRond(l: number, h: number, r: number): Vec[] {
  const rr = Math.min(r, l / 2, h / 2);
  return ([[1, -1], [1, 1], [-1, 1], [-1, -1]] as const).flatMap(([sx, sy], q) =>
    Array.from({ length: 15 }, (_, k) => {
      const a = (q - 1 + k / 14) * (Math.PI / 2);
      return { x: sx * (l / 2 - rr) + Math.cos(a) * rr, y: sy * (h / 2 - rr) + Math.sin(a) * rr };
    }),
  );
}

/** Bois ciré : larges reflets en biais, comme une fenêtre qui s'y mire, et arête brillante. */
export function lustre(ctx: Ctx, forme: readonly Vec[], graine: number, force = 0.3): void {
  const L = versLumiere(ctx);
  const b = boite(forme);
  const [cx, cy] = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];
  const d = Math.hypot(b.x1 - b.x0, b.y1 - b.y0);
  ctx.save();
  tracer(ctx, forme);
  ctx.clip();
  // Repère local : x en travers du reflet, y le long.
  ctx.translate(cx, cy);
  ctx.rotate(Math.atan2(L.y, L.x));
  for (const [u, w, a] of [[0.17, 0.13, 1], [0.06, 0.035, 0.8], [-0.2, 0.08, 0.6]] as const) {
    const x = (u + (hacher(graine, u * 100, 77) - 0.5) * 0.08) * d;
    for (const k of [1, 0.7, 0.4]) {
      ctx.fillStyle = alpha(PALETTE.jour, (force * a) / 3);
      ctx.fillRect(x - (w * d * k) / 2, -d, w * d * k, d * 2);
    }
  }
  ctx.restore();
}

/** Veines pâles de la pierre polie. */
export function veines(ctx: Ctx, forme: readonly Vec[], teinte: string, graine: number, n = 6): void {
  const b = boite(forme);
  ctx.save();
  tracer(ctx, forme);
  ctx.clip();
  for (let i = 0; i < n; i++) {
    const [u, v] = [b.x0 + (hacher(graine, i, 31) * 1.1 - 0.1) * (b.x1 - b.x0), b.y0 + (hacher(graine, i, 32) * 1.1 - 0.15) * (b.y1 - b.y0)];
    const d = hacher(graine, i, 33) * 0.05;
    filet(ctx, [{ x: u, y: v }, { x: u + 0.09, y: v + 0.05 }, { x: u + 0.15, y: v + 0.035 + d }, { x: u + 0.26, y: v + 0.11 + d }], alpha(i % 2 ? assombrir(teinte, 0.35) : PALETTE.jour, i % 2 ? 0.35 : 0.7), 0.01);
  }
  ctx.restore();
}

/** Petite fleur à pétales, brodée, peinte ou incrustée. */
export function fleuron(ctx: Ctx, x: number, y: number, r: number, n: number, petale: string, coeur: string, tour = 0): void {
  ctx.fillStyle = petale;
  ctx.beginPath();
  for (let k = 0; k < n; k++) {
    const a = tour + (k / n) * Math.PI * 2;
    ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    ctx.ellipse(x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6, r * 0.42, r * 0.22, a, 0, 7);
  }
  ctx.fill();
  ctx.fillStyle = coeur;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.24, 0, 7);
  ctx.fill();
}

/** Boule ou bouton de laiton. */
export function boule(ctx: Ctx, x: number, y: number, r: number, metal: string, graine: number): void {
  const forme = ovale(x, y, r, r, graine, 0.01, 0, 20);
  ombreContact(ctx, forme, r * 0.5, 0.5);
  remplir(ctx, forme, metal);
  bomber(ctx, forme, 0.85);
  contourEncre(ctx, forme, { ep: Math.min(0.018, r * 0.45), graine });
}
