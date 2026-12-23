import { bruit1, hacher } from '../alea';
import type { Env, Vec } from '../contrat';
import { contourEncre, polyligneEncre, remplir, tracer, ajouter } from '../encre';
import { courbe, ovale, rectangle, rectangleArrondi } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir, melanger, varierDe } from '../palette';
import { biseau, bomber, ombreContact, ombreInterne, versLumiere } from '../volume';
import { type Ctx, type Plan, cylindre, etoffe, filet, latte, objetMeuble, onduler, patine, plateau, poteau, rivet } from './outils';
import { fruit } from './vaisselle';

/** Ouvrages de tonnelier : douelles serrées par des cercles de fer. Tonneaux et baquets. */

export const FER = '#5f5e68';

/** Ovale centré, en retrait de `d` mètres. Même graine = même tremblement : les couronnes restent parallèles. */
export const couronne = (rx: number, ry: number, d: number, graine: number, carrure = 2): Vec[] => carrer(ovale(0, 0, rx - d, ry - d, graine, 0.007, 0, 72), carrure);

/** Pousse un ovale vers le rectangle : `carrure` 2 = ovale, 3 = baignoire aux longs côtés presque droits. */
const pousser = (a: number, carrure: number): number => (carrure === 2 ? 1 : (Math.abs(Math.cos(a)) ** carrure + Math.abs(Math.sin(a)) ** carrure) ** (-1 / carrure));
const carrer = (poly: Vec[], carrure: number): Vec[] =>
  carrure === 2
    ? poly
    : poly.map((q, i) => {
        const k = pousser((i / poly.length) * Math.PI * 2, carrure);
        return { x: q.x * k, y: q.y * k };
      });

/** Couronne de douelles vues par le bout ou de biais. `pente` : 1 = flanc extérieur, -1 = paroi intérieure, 0 = tranche à plat. */
export function douelles(ctx: Ctx, rx: number, ry: number, d0: number, d1: number, n: number, teinte: string, graine: number, pente: number, carrure = 2): void {
  const L = versLumiere(ctx);
  const joint = (i: number): number => ((i + (hacher(graine, i % n, 61) - 0.5) * 0.3) / n) * Math.PI * 2;
  const pt = (a: number, d: number): Vec => ({ x: Math.cos(a) * (rx - d) * pousser(a, carrure), y: Math.sin(a) * (ry - d) * pousser(a, carrure) });
  remplir(ctx, couronne(rx, ry, d0, graine, carrure), assombrir(teinte, 0.55));
  for (let i = 0; i < n; i++) {
    const a0 = joint(i);
    const a1 = joint(i + 1) + (i === n - 1 ? Math.PI * 2 : 0);
    const am = (a0 + a1) / 2;
    const face = (Math.cos(am) * L.x + Math.sin(am) * L.y) * pente;
    const c = varierDe(teinte, hacher(graine, i, 62), hacher(graine, i, 63), 0.13);
    const q = [0, 1, 2, 3, 4].map((k) => a0 + ((a1 - a0) * k) / 4);
    remplir(ctx, [...q.map((a) => pt(a, d0)), ...q.reverse().map((a) => pt(a, d1))], face > 0 ? eclaircir(c, face * 0.36) : assombrir(c, -face * 0.42));
  }
  // Joints, doublés d'une arête claire.
  for (const [couleur, ep, da] of [[alpha(PALETTE.jour, 0.3), 0.009, 0.03], [alpha(PALETTE.encre, 0.85), 0.012, 0]] as const) {
    ctx.strokeStyle = couleur;
    ctx.lineWidth = ep;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const a = joint(i) + da;
      const [p, q] = [pt(a, d0), pt(a, d1)];
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(q.x, q.y);
    }
    ctx.stroke();
  }
}

/** Cercle de fer entre les retraits `d` et `d + w`, clair face à la lumière, avec sa rivure. */
export function cercle(ctx: Ctx, rx: number, ry: number, d: number, w: number, fer: string, graine: number, carrure = 2): void {
  const L = versLumiere(ctx);
  const bords = [couronne(rx, ry, d, graine, carrure), couronne(rx, ry, d + w, graine, carrure)] as const;
  ctx.beginPath();
  ajouter(ctx, bords[0]);
  ajouter(ctx, bords[1]);
  ctx.fillStyle = fer;
  ctx.fill('evenodd');
  const milieu = couronne(rx, ry, d + w * 0.42, graine, carrure);
  ctx.lineCap = 'butt';
  milieu.forEach((p, i) => {
    const q = milieu[(i + 1) % milieu.length]!;
    const a = Math.atan2(p.y / ry, p.x / rx);
    const face = Math.cos(a) * L.x + Math.sin(a) * L.y;
    filet(ctx, [p, q], alpha(face > 0 ? PALETTE.jour : PALETTE.fondOmbre, Math.abs(face) * 0.55), w * 0.5);
  });
  for (const b of bords) contourEncre(ctx, b, { ep: 0.014, graine });
  const a = 0.9 + hacher(graine, 71) * 1.2;
  for (const e of [-0.07, 0.07]) rivet(ctx, Math.cos(a + e) * (rx - d - w / 2) * pousser(a + e, carrure), Math.sin(a + e) * (ry - d - w / 2) * pousser(a + e, carrure), Math.min(0.009, w * 0.26), fer);
}

/** Eau calme : fond sombre au bord, clair au milieu, rides et éclats de ciel. */
export function eau(ctx: Ctx, x: number, y: number, rx: number, ry: number, graine: number, carrure = 2): void {
  const L = versLumiere(ctx);
  const bord = (dx: number, dy: number): Vec[] => couronne(rx, ry, 0, graine, carrure).map((q) => ({ x: q.x + dx, y: q.y + dy }));
  const forme = bord(x, y);
  const petit = Math.min(rx, ry);
  const base = varierDe('#3d93ae', hacher(graine, 81), hacher(graine, 82), 0.06);
  remplir(ctx, forme, melanger(base, PALETTE.eau, 0.45));
  ctx.save();
  tracer(ctx, forme);
  ctx.clip();
  // Taches de profondeur, plus claires loin de la paroi qui fait de l'ombre.
  for (const k of [0.86, 0.68, 0.48]) remplir(ctx, ovale(x - L.x * rx * 0.16, y - L.y * ry * 0.16, rx * k, ry * k, graine + k * 10, 0.12, 0, 40), alpha(melanger(base, '#a5e0dc', (1 - k) * 0.6), 0.5));
  // Rides : arcs ondulés, interrompus.
  for (const [couleur, decal, ep] of [[alpha(PALETTE.eau, 0.55), petit * 0.035, 0.014], [alpha('#d8f3ea', 0.75), 0, 0.012]] as const) {
    ctx.strokeStyle = couleur;
    ctx.lineWidth = ep;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let r = 0; r < 4; r++) {
      const k = 0.24 + r * 0.19;
      const morceaux = 2 + (r > 1 ? 1 : 0);
      for (let m = 0; m < morceaux; m++) {
        const a0 = (m / morceaux) * 6.283 + hacher(graine, r, m, 83) * 1.8;
        const long = (0.5 + 0.6 * hacher(graine, r, m, 84)) * (r ? 1 : 1.6);
        for (let i = 0; i <= 10; i++) {
          const a = a0 + (long * i) / 10;
          const q = k * (1 + bruit1(i * 0.6 + m * 9, graine + r) * 0.09);
          const p = [x + Math.cos(a) * rx * q + decal, y + Math.sin(a) * ry * q + decal] as const;
          if (i) ctx.lineTo(...p);
          else ctx.moveTo(...p);
        }
      }
    }
    ctx.stroke();
  }
  ombreInterne(ctx, forme, petit * 0.22, 0.45);
  // Ombre de la paroi, du côté d'où vient la lumière.
  ctx.beginPath();
  ajouter(ctx, rectangle(x, y, rx * 3, ry * 3));
  ajouter(ctx, bord(x - L.x * petit * 0.16, y - L.y * petit * 0.16));
  ctx.fillStyle = alpha(PALETTE.fondOmbre, 0.36);
  ctx.fill('evenodd');
  // Éclats : deux croissants de ciel au bord opposé.
  const al = Math.atan2(-L.y, -L.x);
  for (const [k, da, long, ep] of [[0.83, 0.1, 0.42, 0.075], [0.83, 0.72, 0.1, 0.06], [0.42, Math.PI - 0.2, 0.3, 0.05]] as const) {
    const arc = Array.from({ length: 11 }, (_, i) => {
      const a = al + da + ((i / 10) * 2 - 1) * long;
      return { x: x + Math.cos(a) * rx * k, y: y + Math.sin(a) * ry * k };
    });
    polyligneEncre(ctx, arc, { ep: petit * ep * 1.5, couleur: alpha('#f4fbea', 0.82), graine, effile: true });
  }
  ctx.restore();
  contourEncre(ctx, forme, { ep: 0.018, graine });
}

/** Paquet de mousse : bulles serrées, cernées ensemble. */
export function mousse(ctx: Ctx, x: number, y: number, r: number, graine: number, n = 9): void {
  const L = versLumiere(ctx);
  const bulles = Array.from({ length: n }, (_, i) => {
    const a = i * 2.4 + graine;
    const d = r * 0.82 * Math.sqrt(i / n);
    return { x: x + Math.cos(a) * d * 1.25, y: y + Math.sin(a) * d * 0.8, t: r * (0.46 - 0.22 * (i / n)) * (0.8 + 0.4 * hacher(graine, i, 91)) };
  });
  const disques = (e: number, couleur: string, dx = 0, dy = 0): void => {
    ctx.fillStyle = couleur;
    ctx.beginPath();
    for (const b of bulles) {
      ctx.moveTo(b.x + dx + b.t + e, b.y + dy);
      ctx.arc(b.x + dx, b.y + dy, Math.max(0.002, b.t + e), 0, 7);
    }
    ctx.fill();
  };
  disques(0.012, alpha('#1f4256', 0.8));
  disques(0, '#b9d3d2');
  disques(-0.008, '#f3efdc', L.x * 0.006, L.y * 0.006);
  ctx.strokeStyle = alpha('#5f8794', 0.6);
  ctx.lineWidth = 0.007;
  ctx.beginPath();
  for (const b of bulles) {
    ctx.moveTo(b.x + Math.cos(0.2) * b.t * 0.8, b.y + Math.sin(0.2) * b.t * 0.8);
    ctx.arc(b.x, b.y, b.t * 0.8, 0.2, 2);
  }
  ctx.stroke();
}

/** Volutes de vapeur, très légères, qui dérivent avec le temps. */
export function vapeur(ctx: Ctx, env: Env, r: number, graine: number): void {
  ctx.save();
  ctx.lineCap = ctx.lineJoin = 'round';
  for (let i = 0; i < 3; i++) {
    const x0 = (i - 1) * r * 0.55;
    const pts = courbe(
      Array.from({ length: 6 }, (_, k) => ({
        x: x0 + bruit1(k * 0.9 + env.temps * 0.35 + i * 7, graine) * r * 0.28,
        y: r * (0.42 - k * 0.2) + (i === 1 ? -r * 0.12 : 0),
      })),
      6,
    );
    for (const [ep, a] of [[0.12, 0.08], [0.07, 0.11], [0.03, 0.15]] as const) filet(ctx, pts, alpha('#f6f3e6', a), ep * r * 2.2);
  }
  ctx.restore();
}

export function tonneau(p: Plan) {
  const { l, h, modele, graine } = p;
  const bois = p.nuance(p.teinte ?? ['#a5703f', '#94613a', '#9c683a'][modele]!, 1, 0.12);
  const fer = p.nuance(FER, 2, 0.08);
  if (modele === 2) return [tonneauCouche(p, bois, fer)];

  const rx = l / 2 - 0.01;
  const ry = h / 2 - 0.01;
  const contour = couronne(rx, ry, 0, graine);
  const n = 20;
  return [
    objetMeuble(p, contour, (ctx) => {
      // Du ventre au bord : flanc bombé, cercle, tranche des douelles, puis le fond ou le contenu.
      douelles(ctx, rx, ry, 0, 0.075, n, eclaircir(bois, 0.08), graine, 1);
      cercle(ctx, rx, ry, 0.055, 0.028, fer, graine + 1);
      douelles(ctx, rx, ry, 0.083, 0.118, n, eclaircir(bois, 0.24), graine, 0.35);
      const bord = couronne(rx, ry, 0.118, graine);
      ctx.save();
      tracer(ctx, bord);
      ctx.clip();
      if (modele === 0) {
        const tour = p.tirage(3) * 0.8 - 0.4;
        plateau(ctx, 0, 0, l * 0.72, h * 0.72, 5, eclaircir(bois, 0.06), { angle: tour, graine: graine + 3, usure: p.usure });
        ombreInterne(ctx, bord, 0.055, 0.6);
        // Barre qui tient le fond, et bonde de liège cerclée.
        ctx.rotate(tour);
        const barre = rectangleArrondi(0, 0, 0.075, h * 0.6, 0.012);
        ombreContact(ctx, barre, 0.025, 0.5);
        latte(ctx, 0, 0, h * 0.6, 0.075, eclaircir(bois, 0.2), { angle: Math.PI / 2, graine: graine + 9, usure: p.usure, ep: 0.018 });
        for (const y of [-0.15, 0.15]) rivet(ctx, 0, y * h * 1.4, 0.011, fer);
        const bx = -l * 0.185;
        bonde(ctx, bx, h * 0.03, fer, graine + 4);
      } else {
        remplir(ctx, bord, assombrir(bois, 0.72));
        pommes(ctx, rx - 0.118, graine);
        ombreInterne(ctx, bord, 0.06, 0.5);
      }
      ctx.restore();
      contourEncre(ctx, bord, { ep: 0.022, graine: graine + 2 });
      patine(ctx, contour, p, 0.14);
      contourEncre(ctx, contour, { ep: 0.03, graine });
    }),
  ];
}

/** Bouchon de liège dans sa collerette. */
function bonde(ctx: Ctx, x: number, y: number, collerette: string, graine: number): void {
  for (const [r, c, ep] of [[0.048, collerette, 0.014], [0.028, '#d9ab70', 0.01]] as const) {
    const forme = ovale(x, y, r, r, graine, 0.03, 0, 24);
    ombreContact(ctx, forme, 0.014, 0.45);
    remplir(ctx, forme, c);
    bomber(ctx, forme, 0.5);
    contourEncre(ctx, forme, { ep, graine });
  }
}

/** Pommes en vrac, trois couches ; celles du dessus sont au milieu et plus claires. */
function pommes(ctx: Ctx, r: number, graine: number): void {
  const teintes = ['#c23b2c', '#cf5a30', '#b3302b', '#9aa53c', '#d08a34'];
  const t = r * 0.25;
  for (const [n, d, k] of [[11, 0.9, 1], [8, 0.62, 1.04], [4, 0.27, 1.1]] as const) {
    const depart = hacher(graine, n, 95) * 6.283;
    for (let i = 0; i < n; i++) {
      const a = depart + ((i + (hacher(graine, i, n, 96) - 0.5) * 0.3) / n) * 6.283;
      const x = Math.cos(a) * r * d;
      const y = Math.sin(a) * r * d;
      ombreContact(ctx, ovale(x, y, t, t, 1, 0), 0.02, 0.5);
      fruit(ctx, x, y, t * k, teintes[Math.floor(hacher(graine, i, n, 97) ** 1.4 * teintes.length)]!, graine + i + n * 3);
    }
  }
}

/** Tonneau couché, robinet vers la pièce (y positif), calé sur deux traverses. */
function tonneauCouche(p: Plan, bois: string, fer: string) {
  const { l, h, graine } = p;
  const L = h * 0.79;
  const cy = -h / 2 + L / 2 + 0.012;
  const ventre = l * 0.385;
  const bout = l * 0.29;
  /** Demi-largeur du flanc, `u` de -1 à 1 le long de l'axe. */
  const large = (u: number): number => bout + (ventre - bout) * (1 - u * u);
  const bande = (u0: number, u1: number, e = 0): Vec[] => {
    const cote = Array.from({ length: 13 }, (_, i) => u0 + ((u1 - u0) * i) / 12);
    return [...cote.map((u) => ({ x: -(large(u) + e), y: cy + (u * L) / 2 })).reverse(), ...cote.map((u) => ({ x: large(u) + e, y: cy + (u * L) / 2 }))];
  };
  const flanc = bande(-1, 1);
  /** Ombre d'un cylindre couché le long de y. */
  const rouler = (ctx: Ctx, poly: readonly Vec[], force: number): void => {
    ctx.save();
    ctx.rotate(Math.PI / 2);
    cylindre(ctx, poly.map((q) => ({ x: q.y, y: -q.x })), force);
    ctx.restore();
  };
  const chevalet = p.nuance('#7a4e30', 3, 0.1);
  return objetMeuble(p, flanc, (ctx) => {
    for (const s of [-1, 1]) {
      const y = cy + s * L * 0.29;
      ombreContact(ctx, rectangle(0, y, l - 0.02, 0.09), 0.05, 0.45);
      latte(ctx, 0, y, l - 0.02, 0.09, chevalet, { graine: graine + s, usure: p.usure, ep: 0.026 });
      // Cales en coin, poussées contre le flanc.
      for (const c of [-1, 1]) {
        const x = c * (l / 2 - 0.05);
        const cale = [{ x: x + c * 0.03, y: y - 0.038 }, { x: x + c * 0.03, y: y + 0.038 }, { x: x - c * 0.07, y: y + 0.03 }, { x: x - c * 0.07, y: y - 0.03 }];
        remplir(ctx, cale, eclaircir(chevalet, 0.22));
        biseau(ctx, cale, 0.014, 0.9);
        contourEncre(ctx, cale, { ep: 0.016, graine: graine + c });
      }
    }
    robinet(ctx, cy + L / 2, h / 2 - 0.006, p.nuance(PALETTE.or, 4));
    ombreContact(ctx, flanc, 0.06, 0.6);
    // Douelles : larges sur le dessus, serrées sur les côtés, comme sur un vrai rond.
    const n = 9;
    const bord = (i: number): number => Math.sin(((i / n) * 2 - 1) * (Math.PI / 2));
    const us = Array.from({ length: 13 }, (_, i) => (i / 12) * 2 - 1);
    const ligne = (v: number, dx = 0): Vec[] => us.map((u) => ({ x: large(u) * v + dx, y: cy + (u * L) / 2 }));
    for (let i = 0; i < n; i++) {
      const c = varierDe(bois, hacher(graine, i, 64), hacher(graine, i, 65), 0.15);
      remplir(ctx, [...ligne(bord(i)), ...ligne(bord(i + 1)).reverse()], c);
      for (let k = 1; k < 4; k++) {
        const v = bord(i + k / 4);
        const [a, b] = [Math.floor(hacher(graine, i, k, 66) * 5), 8 + Math.floor(hacher(graine, i, k, 67) * 5)];
        filet(ctx, ligne(v).slice(a, b), alpha(k === 2 ? eclaircir(c, 0.55) : assombrir(c, 0.6), 0.42), 0.007);
      }
    }
    for (let i = 1; i < n; i++) {
      filet(ctx, ligne(bord(i), 0.009), alpha(PALETTE.jour, 0.28), 0.008);
      filet(ctx, ligne(bord(i)), alpha(PALETTE.encre, 0.85), 0.013);
    }
    rouler(ctx, flanc, 0.85);
    for (const [u, w] of [[-0.87, 0.13], [-0.45, 0.11], [0.45, 0.11], [0.87, 0.13]] as const) {
      const fait = bande(u - w / 2, u + w / 2, 0.006);
      ombreContact(ctx, fait, 0.018, 0.45);
      remplir(ctx, fait, fer);
      rouler(ctx, fait, 1);
      contourEncre(ctx, fait, { ep: 0.017, graine: graine + u });
      rivet(ctx, large(u) * 0.3, cy + (u * L) / 2, 0.009, fer);
    }
    // Bonde sur le dessus du ventre.
    bonde(ctx, -0.012, cy, eclaircir(bois, 0.3), graine + 6);
    patine(ctx, flanc, p, 0.12);
    contourEncre(ctx, flanc, { ep: 0.036, graine });
  });
}

/** Robinet de laiton planté dans le fond, entre `y0` et `y1`, clé en travers. */
function robinet(ctx: Ctx, y0: number, y1: number, laiton: string): void {
  const L = y1 - y0;
  const corps = rectangleArrondi(0, y0 + L * 0.42, 0.048, L * 1.16, 0.016);
  const cle = rectangleArrondi(0, y0 + L * 0.52, 0.15, 0.036, 0.017);
  for (const forme of [corps, cle]) {
    ombreContact(ctx, forme, 0.025, 0.5);
    remplir(ctx, forme, laiton);
    biseau(ctx, forme, 0.014, 1);
    contourEncre(ctx, forme, { ep: 0.018, graine: 3 });
  }
  rivet(ctx, 0, y0 + L * 0.52, 0.012, laiton);
}

// ---------------------------------------------------------------- Baquets

/** Baquet centré en (0, 0), plein d'eau. Renvoie les rayons de l'eau. */
export function cuve(ctx: Ctx, p: Plan, rx: number, ry: number, bois: string, fer: string, n: number, carrure = 2): { x: number; y: number } {
  const { graine } = p;
  const dehors = couronne(rx, ry, 0, graine, carrure);
  douelles(ctx, rx, ry, 0, 0.056, n, eclaircir(bois, 0.08), graine, 1, carrure);
  cercle(ctx, rx, ry, 0.018, 0.034, fer, graine + 1, carrure);
  douelles(ctx, rx, ry, 0.052, 0.116, n, eclaircir(bois, 0.26), graine, 0.3, carrure);
  const dedans = couronne(rx, ry, 0.116, graine, carrure);
  // Paroi intérieure mouillée, sombre.
  douelles(ctx, rx, ry, 0.116, 0.15, n, assombrir(bois, 0.34), graine, -0.9, carrure);
  const d = { x: rx - 0.142, y: ry - 0.142 };
  eau(ctx, 0, 0, d.x, d.y, graine, carrure);
  contourEncre(ctx, dedans, { ep: 0.02, graine: graine + 2 });
  contourEncre(ctx, dehors, { ep: 0.03, graine });
  return d;
}

/** Douelle plus haute que les autres, percée d'un trou : la poignée du baquet. */
export function oreille(ctx: Ctx, x: number, y: number, angle: number, bois: string, graine: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const forme = rectangleArrondi(0, 0, 0.092, 0.17, 0.02);
  ombreContact(ctx, forme, 0.035, 0.5);
  latte(ctx, 0, 0, 0.17, 0.092, bois, { angle: Math.PI / 2, graine, ep: 0.024, arrondi: 0.022 });
  const trou = rectangleArrondi(0, 0, 0.03, 0.085, 0.014);
  remplir(ctx, trou, PALETTE.encre);
  filet(ctx, [{ x: 0.019, y: -0.035 }, { x: 0.019, y: 0.035 }], alpha(PALETTE.jour, 0.4), 0.007);
  ctx.restore();
}

export function savon(ctx: Ctx, x: number, y: number, angle: number, graine: number): void {
  const forme = rectangleArrondi(x, y, 0.1, 0.062, 0.022, angle);
  ombreContact(ctx, forme, 0.02, 0.5);
  remplir(ctx, forme, '#e9d8a4');
  biseau(ctx, forme, 0.016, 0.9);
  contourEncre(ctx, forme, { ep: 0.015, graine });
}

/** Brosse à récurer posée sur le dos de bois : les soies dépassent tout autour. */
function brosse(ctx: Ctx, x: number, y: number, angle: number, bois: string, graine: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const dos = ovale(0, 0, 0.108, 0.043, graine, 0.02, 0, 30);
  for (const [c, ep] of [[PALETTE.encre, 0.02], ['#e3c98c', 0.009]] as const) {
    ctx.strokeStyle = c;
    ctx.lineWidth = ep;
    ctx.beginPath();
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * 6.283;
      const k = 1.2 + 0.12 * hacher(graine, i, 98);
      ctx.moveTo(Math.cos(a) * 0.09, Math.sin(a) * 0.035);
      ctx.lineTo(Math.cos(a) * 0.105 * k, Math.sin(a) * 0.052 * k);
    }
    ctx.stroke();
  }
  remplir(ctx, dos, bois);
  filet(ctx, [{ x: -0.07, y: 0.004 }, { x: 0.07, y: -0.004 }], alpha(assombrir(bois, 0.6), 0.6), 0.008);
  bomber(ctx, dos, 0.55);
  contourEncre(ctx, dos, { ep: 0.018, graine });
  ctx.restore();
}

function seau(ctx: Ctx, x: number, y: number, r: number, bois: string, fer: string, graine: number): void {
  ctx.save();
  ctx.translate(x, y);
  const dehors = couronne(r, r, 0, graine);
  ombreContact(ctx, dehors, 0.05, 0.5);
  douelles(ctx, r, r, 0, 0.03, 11, bois, graine, 1);
  cercle(ctx, r, r, 0.006, 0.02, fer, graine);
  douelles(ctx, r, r, 0.027, 0.05, 11, eclaircir(bois, 0.25), graine, 0.3);
  eau(ctx, 0, 0, r - 0.046, r - 0.046, graine + 4);
  contourEncre(ctx, dehors, { ep: 0.026, graine });
  // Anse rabattue.
  const anse = Array.from({ length: 15 }, (_, i) => {
    const a = 0.5 + (i / 14) * Math.PI;
    return { x: Math.cos(a) * r * 0.93, y: Math.sin(a) * r * 0.93 };
  });
  const plis = anse.map((q, i) => ({ x: q.x * (1 - 0.32 * Math.sin((i / 14) * Math.PI)), y: q.y * (1 - 0.32 * Math.sin((i / 14) * Math.PI)) }));
  polyligneEncre(ctx, plis, { ep: 0.027, graine });
  polyligneEncre(ctx, plis, { ep: 0.011, graine, couleur: eclaircir(fer, 0.4), tremblement: 0 });
  for (const q of [plis[0]!, plis[14]!]) rivet(ctx, q.x, q.y, 0.012, fer);
  ctx.restore();
}

/** Drap de bain à cheval sur le bord ; `y` local va de l'eau vers le sol, le bord du baquet passe en y = 0. */
export function drapDeBain(ctx: Ctx, p: Plan, x: number, y: number, angle: number, l: number, dedans: number, dehors: number): void {
  const g = p.graine + 12;
  const toile = p.nuance('#e8dcc0', 6, 0.05);
  const bande = p.nuance(p.teinte ?? PALETTE.tissuRouge, 7, 0.1);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const forme = onduler([{ x: -l / 2 + 0.012, y: -dedans }, { x: l / 2 - 0.015, y: -dedans + 0.02 }, { x: l / 2 - 0.01, y: 0 }, { x: l / 2 + 0.022, y: dehors - 0.022 }, { x: l * 0.2, y: dehors }, { x: l * 0.02, y: dehors - 0.016 }, { x: -l * 0.22, y: dehors }, { x: -l / 2 - 0.018, y: dehors - 0.012 }, { x: -l / 2, y: 0 }], 0.014, g);
  etoffe(ctx, forme, { graine: g, teinte: toile, plis: 0.8, usure: 0.05, epaisseur: 0.025 }, () => {
    for (const [v, w] of [[dehors - 0.088, 0.045], [dehors - 0.032, 0.012], [-dedans + 0.035, 0.03]] as const) {
      ctx.fillStyle = alpha(bande, 0.9);
      ctx.fillRect(-l, v, l * 2, w);
    }
    // La toile passe sur l'arête du bois : clair dessus, sombre de part et d'autre.
    const dg = ctx.createLinearGradient(0, -dedans, 0, dehors);
    const m = dedans / (dedans + dehors);
    dg.addColorStop(0, alpha(PALETTE.fondOmbre, 0.28));
    dg.addColorStop(Math.max(0.01, m - 0.2), alpha(PALETTE.fondOmbre, 0.22));
    dg.addColorStop(m - 0.05, alpha(PALETTE.jour, 0.4));
    dg.addColorStop(m + 0.08, alpha(PALETTE.jour, 0.3));
    dg.addColorStop(Math.min(0.99, m + 0.24), alpha(PALETTE.fondOmbre, 0.26));
    dg.addColorStop(1, alpha(PALETTE.fondOmbre, 0.08));
    ctx.fillStyle = dg;
    ctx.fillRect(-l, -dedans - 0.05, l * 2, dedans + dehors + 0.1);
    // Godets : chaque pli a son creux sombre et son dos clair.
    for (const [u, y0, y1] of [[-0.3, 0.02, 1], [-0.02, 0.05, 1], [0.27, 0.01, 1], [-0.15, -0.75, -0.1], [0.14, -0.85, -0.05]] as const) {
      const [a, b] = [y0 < 0 ? y0 * dedans : y0, y1 < 0 ? y1 * dedans : y1 * dehors];
      const pli = courbe([{ x: u * l, y: a }, { x: u * l + 0.01, y: (a + b) / 2 }, { x: u * l * 1.14, y: b }], 6);
      polyligneEncre(ctx, pli.map((q) => ({ x: q.x + 0.018, y: q.y })), { ep: 0.03, couleur: alpha(PALETTE.jour, 0.35), graine: g, effile: true });
      polyligneEncre(ctx, pli, { ep: 0.026, couleur: alpha(assombrir(toile, 0.6), 0.42), graine: g, effile: true });
    }
  });
  ctx.restore();
}

export function baquet(p: Plan) {
  const { l, h, modele, graine } = p;
  const bois = p.nuance((modele !== 1 && p.teinte) || ['#a9743f', '#8f5d38', '#b1804c'][modele]!, 1, 0.11);
  const fer = p.nuance(FER, 2, 0.08);

  if (modele === 1) {
    // Baquet ovale, drap jeté sur le bord, savon qui attend de l'autre côté.
    const rx = l / 2 - 0.01;
    const ry = h * 0.385;
    const y0 = -h * 0.085;
    return [
      objetMeuble(p, couronne(rx, ry, 0, graine).map((q) => ({ x: q.x, y: q.y + y0 })), (ctx) => {
        ctx.translate(0, y0);
        const e = cuve(ctx, p, rx, ry, bois, fer, 28);
        mousse(ctx, -e.x * 0.52, e.y * 0.3, 0.085, graine, 10);
        mousse(ctx, -e.x * 0.2, e.y * 0.55, 0.045, graine + 1, 6);
        for (const s of [-1, 1]) oreille(ctx, s * (rx - 0.078), 0, 0, eclaircir(bois, 0.2), graine + s);
        patine(ctx, couronne(rx, ry, 0, graine), p, 0.12);
        drapDeBain(ctx, p, l * 0.13, ry - 0.075, -0.1 + (p.tirage(5) - 0.5) * 0.12, l * 0.34, 0.15, 0.255);
      }),
    ];
  }

  if (modele === 2) {
    // Baquet plus petit, avec de quoi se récurer : seau, brosse et savon.
    const r = Math.min(l, h) * 0.395;
    const [x0, y0] = [-l / 2 + r + 0.008, -h / 2 + r + 0.008];
    const rs = Math.min(l, h) * 0.145;
    return [
      objetMeuble(p, couronne(r, r, 0, graine).map((q) => ({ x: q.x + x0, y: q.y + y0 })), (ctx) => {
        seau(ctx, l / 2 - rs - 0.008, h / 2 - rs - 0.012, rs, p.nuance('#8a5a36', 8, 0.12), fer, graine + 6);
        brosse(ctx, -l * 0.17, h / 2 - 0.075, -0.14 + p.tirage(9) * 0.2, p.nuance('#b07a45', 10), graine);
        ctx.translate(x0, y0);
        const e = cuve(ctx, p, r, r, bois, fer, 24);
        mousse(ctx, e.x * 0.3, -e.y * 0.42, 0.06, graine, 8);
        patine(ctx, couronne(r, r, 0, graine), p, 0.12);
        const a = -2.5 + p.tirage(11) * 0.5;
        savon(ctx, Math.cos(a) * (r - 0.086), Math.sin(a) * (r - 0.086), a + Math.PI / 2, graine);
      }),
    ];
  }

  // Grand baquet rond, eau chaude et mousse.
  const rx = l / 2 - 0.01;
  const ry = h / 2 - 0.01;
  return [
    objetMeuble(p, couronne(rx, ry, 0, graine), (ctx, env) => {
      const e = cuve(ctx, p, rx, ry, bois, fer, 30);
      mousse(ctx, e.x * 0.42, -e.y * 0.44, 0.1, graine, 12);
      mousse(ctx, e.x * 0.62, -e.y * 0.02, 0.055, graine + 1, 7);
      mousse(ctx, -e.x * 0.55, e.y * 0.42, 0.05, graine + 2, 6);
      for (const s of [-1, 1]) oreille(ctx, s * (rx - 0.078), 0, 0, eclaircir(bois, 0.2), graine + s);
      patine(ctx, couronne(rx, ry, 0, graine), p, 0.12);
      vapeur(ctx, env, e.x, graine);
    }),
  ];
}
