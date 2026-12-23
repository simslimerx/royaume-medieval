import { bruit1, hacher } from '../alea';
import type { Env, ObjetScene, Vec } from '../contrat';
import { remplir } from '../encre';
import { courbe, ovale } from '../formes';
import { eclatMetal } from '../metaux';
import { PALETTE, alpha, assombrir, eclaircir, melanger } from '../palette';
import { ombreContact, ombreInterne, ombreSuspendue } from '../volume';
import { braises, flammes } from './feux';
import { allumage, candelabre as branches, coupelle, meche, porteBougie } from './luminaires';
import { matieres } from './finir';
import { dorure, etoile, gemme, metal, perles } from './ornements';
import { type Ctx, type Plan, boule, eclairage, filet, objetMeuble } from './outils';

/** Lumières des niveaux 5 à 9 : lampe à huile, candélabre, torchère, et le lustre, de bois et laiton puis d'or et de diamants. */

const tour = (n: number, i: number, r: number, d = 0): Vec => ({ x: Math.cos((i / n) * Math.PI * 2 + d) * r, y: Math.sin((i / n) * Math.PI * 2 + d) * r });
const disque = (r: number, graine = 1, n = 40): Vec[] => ovale(0, 0, r, r, graine, 0.006, 0, n);

export function lampeHuile(p: Plan) {
  const { l, h, modele, graine, finition: f } = p;
  const R = Math.min(l, h) / 2;
  const laiton = p.nuance(p.teinte ?? f.metal, 1, 0.06);
  const becs = modele ? [Math.PI / 2, Math.PI / 2 + 2.094, Math.PI / 2 - 2.094] : [0.35];
  const x0 = modele ? 0 : -R * 0.12;
  return [
    objetMeuble(
      p,
      ovale(x0, 0, R * 0.62, R * 0.62, graine, 0.01, 0, 32),
      (ctx, env) => {
        ctx.translate(x0, 0);
        const feu = allumage(env);
        // Plateau, puis becs qui s'effilent vers la mèche.
        coupelle(ctx, 0, 0, R * 0.78, assombrir(laiton, 0.1), graine);
        if (!modele) {
          const anse = ovale(-R * 0.68, -R * 0.24, R * 0.19, R * 0.15, 1, 0, 0.35, 22);
          dorure(ctx, anse, laiton, 0.017, true);
        }
        for (const a of becs) {
          const pt = (u: number, v: number): Vec => ({ x: Math.cos(a) * u * R - Math.sin(a) * v * R, y: Math.sin(a) * u * R + Math.cos(a) * v * R });
          const bec = courbe([pt(0.1, -0.42), pt(0.5, -0.24), pt(0.86, -0.13), pt(0.98, 0), pt(0.86, 0.13), pt(0.5, 0.24), pt(0.1, 0.42)], 5);
          ombreContact(ctx, bec, 0.025, 0.5);
          metal(ctx, bec, laiton, graine, { ep: 0.016 });
          const m = pt(0.84, 0);
          remplir(ctx, ovale(m.x, m.y, R * 0.085, R * 0.085, 1, 0, 0, 14), PALETTE.encre);
          meche(ctx, env, m.x, m.y, R * (0.2 + 0.06 * feu), graine + a);
        }
        const corps = disque(R * 0.5, graine);
        ombreContact(ctx, corps, 0.025, 0.5);
        metal(ctx, corps, eclaircir(laiton, 0.08), graine + 1, { ep: 0.018 });
        perles(ctx, disque(R * 0.39), R * 0.15, R * 0.035, eclaircir(laiton, 0.35));
        // Couvercle à charnière, bouton de verre rouge.
        dorure(ctx, disque(R * 0.27), eclaircir(laiton, 0.2), 0.01, true);
        boule(ctx, 0, 0, R * 0.13, '#b8433a', graine);
        if (modele) for (const a of becs) {
          const q = { x: Math.cos(a + 1.047) * R * 0.72, y: Math.sin(a + 1.047) * R * 0.72 };
          perles(ctx, [{ x: 0, y: 0 }, q], R * 0.13, R * 0.028, laiton);
          boule(ctx, q.x, q.y, R * 0.08, laiton, graine);
        }
      },
      () => [eclairage(p, x0 + (modele ? 0 : R * 0.5), modele ? 0 : R * 0.2)],
    ),
  ];
}

export function candelabre(p: Plan) {
  const { l, h, modele, graine, finition: f } = p;
  const R = Math.min(l, h) / 2 - 0.006;
  const laiton = p.nuance(p.teinte ?? eclaircir(f.metal, 0.08), 1, 0.05);
  return [
    objetMeuble(
      p,
      disque(R * 0.6, graine),
      (ctx, env) => {
        // Trépied à volutes : trois pieds de lion entre les branches.
        for (let i = 0; i < 3; i++) {
          const a = Math.PI / 2 + (i / 3) * Math.PI * 2;
          const pied = courbe([{ x: 0, y: 0 }, { x: Math.cos(a - 0.22) * R * 0.5, y: Math.sin(a - 0.22) * R * 0.5 }, { x: Math.cos(a) * R * 0.86, y: Math.sin(a) * R * 0.86 }], 6);
          dorure(ctx, pied, assombrir(laiton, 0.15), 0.03);
          boule(ctx, pied[pied.length - 1]!.x, pied[pied.length - 1]!.y, 0.034, assombrir(laiton, 0.1), graine);
        }
        const socle = disque(R * 0.62, graine);
        ombreContact(ctx, socle, 0.04, 0.5);
        metal(ctx, socle, assombrir(laiton, 0.12), graine);
        rinceauRond(ctx, R * 0.49, laiton);
        ctx.rotate((p.tirage(2) - 0.5) * 0.2);
        branches(ctx, env, 0, 0, R, modele ? 9 : 7, laiton, graine);
      },
      () => [eclairage(p, 0, 0)],
    ),
  ];
}

/** Couronne de feuilles autour d'un disque. */
function rinceauRond(ctx: Ctx, r: number, or: string): void {
  for (const [c, e] of [[alpha(PALETTE.encre, 0.8), 0.006], [eclaircir(or, 0.3), 0]] as const) {
    ctx.fillStyle = c;
    ctx.beginPath();
    for (let i = 0; i < 18; i++) {
      const q = tour(18, i, r);
      ctx.moveTo(q.x, q.y);
      ctx.ellipse(q.x, q.y, 0.026 + e, 0.011 + e, (i / 18) * 6.283 + (i & 1 ? 0.9 : 2.2), 0, 7);
    }
    ctx.fill();
  }
}

export function torchere(p: Plan) {
  const { l, h, modele, graine, finition: f } = p;
  const R = Math.min(l, h) / 2;
  const bronze = p.nuance(p.teinte ?? ['#b9823f', '#bcc0c6'][modele]!, 1, 0.05);
  const or = p.nuance(f.metal, 2, 0.05);
  return [
    objetMeuble(
      p,
      disque(R * 0.7, graine),
      (ctx, env) => {
        const feu = allumage(env);
        for (let i = 0; i < 4; i++) {
          const a = Math.PI / 4 + (i / 4) * Math.PI * 2;
          const pied = [{ x: Math.cos(a) * R * 0.5, y: Math.sin(a) * R * 0.5 }, { x: Math.cos(a) * R * 0.86, y: Math.sin(a) * R * 0.86 }];
          dorure(ctx, pied, assombrir(bronze, 0.1), 0.05);
          for (const d of [-0.16, 0.16, 0]) boule(ctx, Math.cos(a + d) * R * 0.9, Math.sin(a + d) * R * 0.9, 0.022, or, graine);
        }
        // Vasque à godrons.
        const vasque = Array.from({ length: 80 }, (_, i) => {
          const r = R * (0.74 + 0.035 * Math.abs(Math.sin((i / 80) * Math.PI * 16)));
          return { x: Math.cos((i / 80) * 6.283) * r, y: Math.sin((i / 80) * 6.283) * r };
        });
        ombreContact(ctx, vasque, 0.06, 0.55);
        metal(ctx, vasque, bronze, graine, { ep: 0.026 });
        ctx.strokeStyle = alpha(PALETTE.encre, 0.5);
        ctx.lineWidth = 0.009;
        ctx.beginPath();
        for (let i = 0; i < 16; i++) {
          const [a, b] = [tour(16, i, R * 0.58), tour(16, i, R * 0.75)];
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
        }
        ctx.stroke();
        perles(ctx, disque(R * 0.62), 0.05, 0.012, or);
        dorure(ctx, disque(R * 0.53), or, 0.018, true);
        for (let i = 0; i < 4; i++) {
          const q = tour(4, i, R * 0.71);
          etoile(ctx, q.x, q.y, 0.04, 8, 0.5, eclaircir(or, 0.2), assombrir(or, 0.4));
        }
        const creux = disque(R * 0.5, graine + 1);
        remplir(ctx, creux, '#33232a');
        ombreInterne(ctx, creux, 0.05, 0.6);
        // Bûchettes en étoile : charbon le jour, brasier la nuit.
        for (let i = 0; i < 5; i++) {
          const a = i * 1.257 + p.tirage(4);
          const bout = { x: Math.cos(a) * R * 0.4, y: Math.sin(a) * R * 0.4 };
          filet(ctx, [{ x: 0, y: 0 }, bout], PALETTE.encre, 0.062);
          filet(ctx, [{ x: 0, y: 0 }, bout], melanger('#7a5136', '#8a3a1c', feu * 0.7), 0.042);
          remplir(ctx, ovale(bout.x, bout.y, 0.022, 0.022, graine, 0.05, 0, 12), melanger('#c89a68', '#f08a3a', feu));
        }
        braises(ctx, creux, 0, 0, R * 0.4, R * 0.4, graine, 24, feu < 0.02);
        if (feu > 0.02) flammes(ctx, 0, 0, R * 0.42 * feu, R * 0.42 * feu, graine, env.temps);
        filet(ctx, creux, PALETTE.encre, 0.014, true);
      },
      () => [eclairage(p, 0, 0)],
    ),
  ];
}

/**
 * Lustre pendu au plafond : couche haute, au-dessus des meubles, ombre détachée sur le sol.
 * Le même dessin sert aux deux niveaux ; la fiche royale change la roue en couronne d'or chargée de diamants.
 */
export function lustre(p: Plan): ObjetScene[] {
  const { l, h, modele, graine, finition: f } = p;
  const serti = !!f.pierres;
  const R = Math.min(l, h) / 2 - 0.02;
  const dore = serti || modele === 1;
  const orJour = p.nuance(p.teinte ?? p.bati.metal, 1, 0.04);
  // Bois de la roue et cabochons : selon la finition offerte. La forme, elle, vient de la fiche.
  const offert = p.bati !== f;
  const jante = offert ? matieres(p).bois : p.nuance('#7d4a28', 6);
  const rayons = offert ? matieres(p).moulure : p.nuance('#8a5630', 5);
  const n = serti ? 12 : dore ? 10 : 8;
  const rc = serti ? 0.064 : 0.076;
  const rang = R - rc;
  const dedans = R * 0.48;
  const angle = (p.tirage(3) - 0.5) * 0.3;
  // Diamants, relevés de saphirs dans le second modèle.
  const [dia, second] = [f.pierres?.[2] ?? '#d3eef4', modele ? '#3f74e0' : '#e4f6f8'];
  const objet: ObjetScene = {
    couche: 'exterieurHaut',
    brille: true,
    dessiner(ctx, env) {
      const or = eclatMetal(orJour, env);
      ctx.save();
      ctx.rotate(angle);
      const anneau = (r: number, w: number, bois?: string): void => {
        const n2 = 60;
        for (const [c, ep] of [[PALETTE.encre, w + 0.024], [bois ?? or, w]] as const) filet(ctx, disque(r, graine, n2), c, ep, true);
        // Facettes d'éclat le long de l'anneau, puis deux listels.
        ctx.save();
        ctx.rotate(-angle);
        filet(ctx, disque(r - w * 0.05, graine, n2).slice(32, 52), alpha('#fff6cf', bois ? 0.3 : 0.75), w * 0.34);
        filet(ctx, disque(r + w * 0.05, graine, n2).slice(2, 20), alpha(PALETTE.fondOmbre, 0.3), w * 0.5);
        ctx.restore();
        for (const s of [-1, 1]) filet(ctx, disque(r + (s * w) / 2 - s * 0.007, graine, n2), alpha(PALETTE.encre, 0.45), 0.006, true);
      };
      // Bras rayonnants.
      const bras = serti ? 6 : dore ? 5 : 4;
      for (let i = 0; i < bras; i++) {
        const [a, b] = [tour(bras, i, R * 0.12), tour(bras, i, rang)];
        if (dore) {
          dorure(ctx, [a, b], or, 0.026);
          const m = tour(bras, i, R * 0.3);
          boule(ctx, m.x, m.y, 0.024, or, graine);
        } else {
          filet(ctx, [a, b], PALETTE.encre, 0.062);
          filet(ctx, [a, b], rayons, 0.042);
          filet(ctx, [a, b], alpha(PALETTE.jour, 0.3), 0.01);
        }
      }
      anneau(rang, dore ? 0.042 : 0.075, dore ? undefined : jante);
      if (dore) anneau(dedans, 0.034);
      else {
        for (const s of [-1, 1]) dorure(ctx, disque(rang + s * 0.03, graine, 60), or, 0.012, true);
      }
      if (serti) {
        // Crosses d'or entre les deux couronnes, deux par bras.
        for (let i = 0; i < bras; i++) for (const s of [-1, 1]) {
          const a = (i / bras) * Math.PI * 2;
          const pt = (r: number, d: number): Vec => ({ x: Math.cos(a + s * d) * r, y: Math.sin(a + s * d) * r });
          dorure(ctx, courbe([pt(dedans, 0.1), pt(rang * 0.68, 0.34), pt(rang * 0.86, 0.3), pt(rang * 0.86, 0.17), pt(rang * 0.76, 0.17)], 6), or, 0.016);
          const q = pt(rang * 0.76, 0.17);
          boule(ctx, q.x, q.y, 0.017, or, graine);
        }
        guirlandes(ctx, n, dedans, rang, dia);
      }
      // Chaînes qui montent vers le plafond.
      for (let i = 0; i < bras; i++) {
        const b = tour(bras, i + 0.5, rang * (dore ? 0.5 : 0.98));
        perles(ctx, [b, { x: b.x * 0.2, y: b.y * 0.2 }], 0.034, 0.008, assombrir(or, 0.1));
      }
      for (let i = 0; i < n; i++) {
        const q = tour(n, i + 0.5, rang);
        porteBougie(ctx, env, q.x, q.y, rc, or, graine + i);
      }
      if (dore) for (let i = 0; i < bras; i++) {
        const q = tour(bras, i + 0.5, dedans);
        porteBougie(ctx, env, q.x, q.y, rc * 0.92, or, graine + 20 + i);
      }
      // Pendeloques au bout des bras et sous l'anneau.
      if (serti) {
        for (let i = 0; i < n; i++) {
          const q = tour(n, i, rang + 0.012);
          gemme(ctx, q.x, q.y, i & 1 ? 0.028 : 0.04, i & 1 ? second : dia, or, { cotes: i & 1 ? 6 : 8 });
        }
        for (let i = 0; i < bras; i++) {
          const q = tour(bras, i, dedans);
          gemme(ctx, q.x, q.y, 0.032, i & 1 ? dia : second, or);
        }
      }
      if (offert && p.bati.pierres) for (let i = 0; i < n; i++) {
        const q = tour(n, i, rang);
        gemme(ctx, q.x, q.y, 0.03, p.bati.pierres[i % 3]!, or);
      }
      // Moyeu.
      const moyeu = disque(R * (serti ? 0.24 : 0.19), graine);
      ombreContact(ctx, moyeu, 0.06, 0.5);
      metal(ctx, moyeu, or, graine);
      if (serti) {
        etoile(ctx, 0, 0, R * 0.21, 12, 0.6, eclaircir(or, 0.2), assombrir(or, 0.3));
        gemme(ctx, 0, 0, R * 0.115, dia, eclaircir(or, 0.15), { cotes: 10 });
      } else {
        perles(ctx, disque(R * 0.145), 0.03, 0.007, eclaircir(or, 0.3));
        if (offert && p.bati.pierres) gemme(ctx, 0, 0, R * 0.08, p.bati.pierres[0], or);
        else boule(ctx, 0, 0, R * 0.075, or, graine);
      }
      if (serti) eclats(ctx, env, n, rang, dedans, graine);
      ctx.restore();
    },
    dessinerOmbre(ctx, env) {
      // Toujours les mêmes formes, quelle que soit l'heure : segments d'anneau, bras, bobèches.
      const H = 0.95;
      const segments = (r: number, w: number, k: number): void => {
        for (let i = 0; i < k; i++) ombreSuspendue(ctx, [tour(k, i, r - w), tour(k, i + 1.05, r - w), tour(k, i + 1.05, r + w), tour(k, i, r + w)], H, env);
      };
      segments(rang, 0.035, 24);
      if (dore) segments(dedans, 0.028, 16);
      const bras = serti ? 6 : dore ? 5 : 4;
      for (let i = 0; i < bras; i++) {
        const a = (i / bras) * Math.PI * 2 + angle;
        const [c, s] = [Math.cos(a), Math.sin(a)];
        ombreSuspendue(ctx, [{ x: -s * 0.02, y: c * 0.02 }, { x: c * rang - s * 0.02, y: s * rang + c * 0.02 }, { x: c * rang + s * 0.02, y: s * rang - c * 0.02 }, { x: s * 0.02, y: -c * 0.02 }], H, env);
      }
      for (let i = 0; i < n; i++) {
        const q = tour(n, i + 0.5, rang, angle);
        ombreSuspendue(ctx, ovale(q.x, q.y, rc, rc, 1, 0, 0, 14), H, env);
      }
      ombreSuspendue(ctx, disque(R * 0.22, 1, 20), H, env);
    },
    lumieres: () => [eclairage(p, 0, 0)],
  };
  return [objet];
}

/** Rangs de petits diamants tendus en festons d'une bougie à l'autre. */
function guirlandes(ctx: Ctx, n: number, r0: number, r1: number, dia: string): void {
  const grains: Vec[] = [];
  for (let i = 0; i < n; i++) {
    for (let k = 0; k <= 9; k++) {
      const u = k / 9;
      const creux = Math.sin(u * Math.PI);
      grains.push(tour(n, i + 0.5 + u, r1 - 0.075 - creux * 0.075));
    }
    for (let k = 1; k <= 4; k++) grains.push(tour(n, i, r0 + 0.045 + k * 0.032));
  }
  for (const [c, r, d] of [[PALETTE.encre, 0.0145, 0], [assombrir(dia, 0.16), 0.0105, 0], ['#ffffff', 0.0055, -0.0025]] as const) {
    ctx.fillStyle = c;
    ctx.beginPath();
    for (const q of grains) {
      // Petits losanges plutôt que des ronds : ils scintillent mieux.
      ctx.moveTo(q.x + d + r, q.y + d);
      ctx.lineTo(q.x + d, q.y + d + r);
      ctx.lineTo(q.x + d - r, q.y + d);
      ctx.lineTo(q.x + d, q.y + d - r);
      ctx.closePath();
    }
    ctx.fill();
  }
}

/** Étincelles en croix sur les pierres : quelques-unes le jour, davantage à la lueur des bougies. */
function eclats(ctx: Ctx, env: Env, n: number, r: number, r2: number, graine: number): void {
  const feu = allumage(env);
  ctx.fillStyle = alpha('#fffef4', 0.95);
  ctx.beginPath();
  for (let i = 0; i < n + 7; i++) {
    const q = i < n ? tour(n, i, r + 0.012) : i < n + 6 ? tour(6, i - n, r2) : { x: -0.02, y: -0.025 };
    const v = hacher(graine, i, 77) + 0.35 * bruit1(env.temps * 1.5 + i * 5, graine);
    if (v < 0.62 - feu * 0.35 && i < n + 6) continue;
    const t = (0.045 + 0.05 * hacher(graine, i, 78)) * (0.7 + 0.5 * feu) * (i === n + 6 ? 1.6 : 1);
    for (const s of [0, 1]) {
      const [a, b] = s ? [t * 0.1, t] : [t, t * 0.1];
      ctx.moveTo(q.x + a, q.y);
      ctx.lineTo(q.x, q.y + b);
      ctx.lineTo(q.x - a, q.y);
      ctx.lineTo(q.x, q.y - b);
      ctx.closePath();
    }
  }
  ctx.fill();
}
