import { creerAlea, hacher } from '../alea';
import type { Env, ObjetScene, Vec } from '../contrat';
import { contourEncre, remplir } from '../encre';
import { creerFeuillage, ombreFeuillage, peindreFeuillage, varierTeintes } from '../exterieur/feuillage';
import { type EspeceFleur, peindreFleur } from '../exterieur/fleurs';
import { rosette, semer } from '../exterieur/vegetation';
import { ovale, rectangle } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir, varierDe } from '../palette';
import { bomber, ombreContact, ombreInterne, ombreSuspendue, ombreVolume, versLumiere } from '../volume';
import { type Ctx, type Plan, ferrure, filet, latte, objetMeuble, patine } from './outils';

/** Plantes en pot : le feuillage est celui du jardin, en petit. */

/** Pot rond vu du dessus : lèvre épaisse, terre au fond. */
function potRond(ctx: Ctx, r: number, terre: string, graine: number, lisere?: string): void {
  const forme = ovale(0, 0, r, r, graine, 0.012, 0, 48);
  remplir(ctx, forme, terre);
  bomber(ctx, forme, 0.45);
  if (lisere) filet(ctx, ovale(0, 0, r * 0.83, r * 0.83, graine, 0.012, 0, 48), lisere, 0.013, true);
  contourEncre(ctx, forme, { ep: 0.026, graine });
  const creux = ovale(0, 0, r * 0.68, r * 0.68, graine + 1, 0.02, 0, 40);
  remplir(ctx, creux, '#4a3226');
  ombreInterne(ctx, creux, r * 0.3, 0.6);
  contourEncre(ctx, creux, { ep: 0.018, graine: graine + 1 });
}

/** Ombre au sol : le pot jusqu'au bord, le feuillage au-dessus. */
function ombrePlante(p: Plan, pot: readonly Vec[], feuilles: readonly Vec[]) {
  return (ctx: Ctx, env: Env): void => {
    ombreVolume(ctx, pot, p.fiche.hauteur * 0.4, env);
    for (const k of [0.4, 0.55, 0.7]) ombreSuspendue(ctx, feuilles, p.fiche.hauteur * k, env);
  };
}

interface Fronde {
  a: number;
  l: number;
  courbure: number;
  teinte: string;
  graine: number;
}

/** Fronde de fougère : une nervure courbe, des folioles serrées qui rapetissent vers la pointe. */
function peindreFronde(ctx: Ctx, f: Fronde): void {
  const L = versLumiere(ctx);
  const n = 10;
  const axe = (t: number): Vec & { a: number } => {
    const a = f.a + f.courbure * t;
    // Intégrale approchée de l'arc : suffisante pour une si petite courbure.
    const m = f.a + f.courbure * t * 0.5;
    return { x: Math.cos(m) * f.l * t, y: Math.sin(m) * f.l * t, a };
  };
  const folioles = Array.from({ length: n * 2 }, (_, i) => {
    const s = i % 2 ? 1 : -1;
    const t = 0.14 + (Math.floor(i / 2) / n) * 0.8;
    const q = axe(t);
    const long = f.l * 0.25 * Math.sin(Math.PI * (0.2 + 0.72 * t)) * (0.88 + 0.24 * hacher(f.graine, i));
    const a = q.a + s * (1.12 - 0.35 * t);
    return { x: q.x, y: q.y, a, long, s };
  });
  const feuille = (o: (typeof folioles)[number]): void => {
    const c = Math.cos(o.a);
    const s = Math.sin(o.a);
    const w = f.l * 0.034;
    const pt = (u: number, v: number): [number, number] => [o.x + c * u * o.long - s * v * w, o.y + s * u * o.long + c * v * w];
    ctx.moveTo(o.x, o.y);
    ctx.quadraticCurveTo(...pt(0.45, 1.5), ...pt(1, 0));
    ctx.quadraticCurveTo(...pt(0.45, -1.5), o.x, o.y);
  };
  const pointe = [0.8, 0.9, 1].map(axe);
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.beginPath();
  folioles.forEach(feuille);
  ctx.strokeStyle = assombrir(f.teinte, 0.76);
  ctx.lineWidth = 0.011;
  ctx.stroke();
  filet(ctx, pointe, assombrir(f.teinte, 0.76), 0.022);
  for (const s of [-1, 1]) {
    const a = f.a + (s * Math.PI) / 2;
    const face = Math.cos(a) * L.x + Math.sin(a) * L.y;
    ctx.beginPath();
    for (const o of folioles) if (o.s === s) feuille(o);
    ctx.fillStyle = face > 0 ? eclaircir(f.teinte, 0.08 + face * 0.26) : assombrir(f.teinte, -face * 0.26);
    ctx.fill();
  }
  filet(ctx, pointe, eclaircir(f.teinte, 0.1), 0.01);
  filet(ctx, Array.from({ length: 8 }, (_, i) => axe(i / 8)), eclaircir(f.teinte, 0.5), 0.009);
}

function fougere(p: Plan): ObjetScene {
  const { graine } = p;
  const R = Math.min(p.l, p.h) / 2;
  const terre = p.nuance(p.teinte ?? '#bf6a43', 1, 0.1);
  const vert = p.nuance('#4f9438', 2, 0.1);
  const pot = ovale(0, 0, R * 0.8, R * 0.8, graine, 0.012, 0, 48);
  const etages = [
    { n: 8, l: 1, c: assombrir(vert, 0.24) },
    { n: 6, l: 0.7, c: vert },
    { n: 5, l: 0.42, c: eclaircir(vert, 0.2) },
  ];
  const frondes = etages.map(({ n, l, c }, e) =>
    Array.from({ length: n }, (_, i): Fronde => {
      const t = (k: number): number => hacher(graine, i, e, k);
      return {
        a: graine + e * 0.35 + ((i + (t(1) - 0.5) * 0.3) / n) * 6.283,
        l: R * l * (0.9 + 0.14 * t(2)),
        courbure: (t(3) < 0.5 ? -1 : 1) * (0.25 + 0.5 * t(4)),
        teinte: varierDe(c, t(5), t(6), 0.12),
        graine: graine + i + e * 20,
      };
    }),
  );
  // Silhouette dentelée du feuillage, pour l'ombre.
  const silhouette = frondes[0]!.flatMap((f) => [-0.2, 0.06, 0.2].map((d, i) => ({ x: Math.cos(f.a + f.courbure * 0.5 + d) * f.l * (i === 1 ? 0.98 : 0.6), y: Math.sin(f.a + f.courbure * 0.5 + d) * f.l * (i === 1 ? 0.98 : 0.6) })));
  return {
    ...objetMeuble(p, pot, (ctx) => {
      potRond(ctx, R * 0.8, terre, graine);
      patine(ctx, pot, p, 0.15);
      frondes.forEach((etage, e) => {
        ombreContact(ctx, ovale(0, 0, R * (0.36 - e * 0.09), R * (0.36 - e * 0.09), graine), 0.05, 0.4);
        for (const f of etage) peindreFronde(ctx, f);
      });
      // Crosses encore enroulées au cœur.
      for (let i = 0; i < 3; i++) {
        const a = graine + i * 2.1;
        const q = { x: Math.cos(a) * R * 0.09, y: Math.sin(a) * R * 0.09 };
        ctx.beginPath();
        ctx.arc(q.x, q.y, R * 0.055, 0, 7);
        ctx.fillStyle = eclaircir(vert, 0.45);
        ctx.fill();
        ctx.strokeStyle = assombrir(vert, 0.72);
        ctx.lineWidth = 0.009;
        ctx.stroke();
      }
    }),
    dessinerOmbre: ombrePlante(p, pot, silhouette),
  };
}

function arbusteTaille(p: Plan): ObjetScene {
  const { graine } = p;
  const c = Math.min(p.l, p.h) * 0.88;
  const e = 0.06;
  const bac = rectangle(0, 0, c, c);
  const bois = p.nuance(p.teinte ?? '#a06c3e', 1, 0.12);
  const r = c * 0.42;
  const boule = creerFeuillage([{ x: 0, y: 0, r: r * 0.98, h: 0 }], graine, { dent: 0.036, festons: 12 });
  const teintes = varierTeintes({ creux: '#17402a', base: '#3f7f2e', clair: '#a2cb4c' }, graine);
  return {
    ...objetMeuble(p, bac, (ctx, env) => {
      remplir(ctx, bac, '#4a3226');
      ombreInterne(ctx, rectangle(0, 0, c - 2 * e, c - 2 * e), 0.06, 0.6);
      for (const s of [-1, 1]) {
        latte(ctx, 0, s * (c / 2 - e / 2), c, e, eclaircir(bois, 0.08), { graine: graine + s, usure: p.usure, ep: 0.02 });
        latte(ctx, s * (c / 2 - e / 2), 0, c - 2 * e, e, bois, { angle: Math.PI / 2, graine: graine + 4 + s, usure: p.usure, ep: 0.02 });
      }
      const fer = p.nuance('#5f5e68', 3, 0.08);
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          const q = [sx * (c / 2 - 0.031), sy * (c / 2 - 0.031)] as const;
          ferrure(ctx, ...q, 0.066, 0.066, { couleur: fer, rivets: 1, graine });
        }
      }
      patine(ctx, bac, p, 0.12);
      contourEncre(ctx, bac, { ep: 0.032, graine });
      ombreContact(ctx, ovale(0, 0, r * 0.9, r * 0.9, graine), 0.05, 0.5);
      peindreFeuillage(ctx, env, boule, teintes, { ep: 0.026 });
    }),
    dessinerOmbre(ctx, env) {
      ombreVolume(ctx, bac, p.fiche.hauteur * 0.35, env);
      ombreFeuillage(ctx, boule, p.fiche.hauteur * 0.35, p.fiche.hauteur * 0.75, env);
    },
  };
}

const BOUQUETS: readonly { espece: EspeceFleur; couleurs: readonly string[]; pot: string; lisere: string }[] = [
  { espece: 'rose', couleurs: ['#d8485a', '#e2607c'], pot: '#4d7f92', lisere: '#e9ddb8' },
  { espece: 'souci', couleurs: ['#f0b32e', '#ec8f2e'], pot: '#5a7f5a', lisere: '#e9ddb8' },
  { espece: 'marguerite', couleurs: ['#f7f0df', '#f4dbe6'], pot: '#a8503a', lisere: '#e2b03c' },
];

/** Les fleurs du jardin ont des traits d'encre faits pour de grands massifs : en pot, on les dessine réduites, traits compris. */
const REDUIT = 1.8;
function enPetit(ctx: Ctx, x: number, y: number, dessiner: () => void): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1 / REDUIT, 1 / REDUIT);
  dessiner();
  ctx.restore();
}

function planteFleurie(p: Plan): ObjetScene {
  const { graine } = p;
  const R = Math.min(p.l, p.h) / 2;
  const alea = creerAlea(graine + 17);
  const b = BOUQUETS[Math.floor(p.tirage(3) * BOUQUETS.length)]!;
  const pot = ovale(0, 0, R * 0.76, R * 0.76, graine, 0.012, 0, 48);
  const faience = p.nuance(p.teinte ?? b.pot, 1, 0.09);
  const vert = p.nuance('#417f35', 2, 0.1);
  const dans = (k: number) => (): Vec => {
    const a = alea.entre(0, 6.283);
    const d = Math.sqrt(alea.suivant()) * R * k;
    return { x: Math.cos(a) * d, y: Math.sin(a) * d };
  };
  const feuilles = Array.from({ length: 8 }, (_, i) => {
    const a = graine + (i / 7) * 6.283;
    const d = i === 7 ? 0 : R * 0.36 * alea.entre(0.85, 1.12);
    return { x: Math.cos(a) * d, y: Math.sin(a) * d, r: R * alea.entre(0.36, 0.5), g: alea.entre(1, 999), c: varierDe(vert, alea.suivant(), alea.suivant(), 0.14) };
  });
  const fleurs = semer(alea, 7, R * 0.42, dans(0.6)).map((q) => ({ ...q, r: R * alea.entre(0.23, 0.29), g: alea.entre(1, 999), c: varierDe(alea.choix(b.couleurs), alea.suivant(), alea.suivant(), 0.07) }));
  const silhouette = Array.from({ length: 40 }, (_, i) => {
    const a = (i / 40) * 6.283;
    const d = R * (i % 2 ? 0.88 : 0.8);
    return { x: Math.cos(a) * d, y: Math.sin(a) * d };
  });
  return {
    ...objetMeuble(p, pot, (ctx) => {
      potRond(ctx, R * 0.76, faience, graine, alpha(b.lisere, 0.9));
      patine(ctx, pot, p, 0.12);
      ombreContact(ctx, ovale(0, 0, R * 0.5, R * 0.5, graine), 0.06, 0.45);
      for (const f of feuilles) enPetit(ctx, f.x, f.y, () => rosette(ctx, 0, 0, f.r * REDUIT, f.c, f.g));
      for (const f of fleurs) {
        ombreContact(ctx, ovale(f.x + 0.006, f.y + 0.008, f.r * 0.85, f.r * 0.85, 1, 0), 0.018, 0.4, assombrir(PALETTE.feuillageFonce, 0.5));
        enPetit(ctx, f.x, f.y, () => peindreFleur(ctx, b.espece, 0, 0, f.r * REDUIT, f.c, f.g));
      }
    }),
    dessinerOmbre: ombrePlante(p, pot, silhouette),
  };
}

export const plantePot = (p: Plan): ObjetScene[] => [[fougere, arbusteTaille, planteFleurie][p.modele]!(p)];
