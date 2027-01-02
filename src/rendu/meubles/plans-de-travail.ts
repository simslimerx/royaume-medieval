import { PIERRES } from '../../donnees/finitions';
import { hacher } from '../alea';

import { contourEncre, remplir, tracer } from '../encre';
import { ovale, rectangle, rectangleArrondi } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir } from '../palette';
import { blocsPierre, carreaux } from '../textures';
import { biseau, bomber, ombreContact, ombreInterne } from '../volume';
import { tranche } from './assises';
import { casserole, volaille } from './cuissons-nobles';
import { boiseries, decorTraverse, metalBati, metalDe } from './finir';
import { rouleau } from './fours';
import { flacon, plateauDe, porcelaine, provision } from './objets';
import { dorure, gemme, marbre, metal } from './ornements';
import { type Ctx, type Plan, boule, etoffe, filet, fleuron, latte, leLong, lustre, objetMeuble, onduler, patine, plateau, rivet } from './outils';
import { boisseau, fromage, poisson } from './reserves';
import { pieceMontee } from './tables-nobles';
import { eau } from './tonnellerie';
import { carotte, chou, navet } from './vannerie';
import { bouteille, coupe, couteau, cuillere, ecuelle, fruit, miche, pain, panier, pichet, pot, tasDeFruits } from './vaisselle';

/**
 * Plans de travail (niveaux 1 à 9), dos au mur. Du niveau 2 au niveau 9, une seule forme : un rectangle plein, sans rien qui
 * dépasse sur les côtés, pour que plusieurs meubles posés bord à bord, ou à angle droit, forment une cuisine d'un seul tenant.
 * Le bâti (dosseret, chant de devant, tiroirs) suit la finition ; le dessus et ce qu'il porte sont ceux de la fiche.
 */

const ARGENT = '#ccd1d6';
const CUIVRE = '#dd8347';
const DOS = 0.075;
const CHANT = 0.07;

// ---------------------------------------------------------------- Ce qu'on pose dessus

/** Récipient rond : bord, creux, contenu. */
function bol(ctx: Ctx, x: number, y: number, r: number, teinte: string, dedans: string, graine: number): void {
  const bord = ovale(x, y, r, r, graine, 0.015, 0, 30);
  ombreContact(ctx, bord, 0.035, 0.5);
  remplir(ctx, bord, teinte);
  bomber(ctx, bord, 0.45);
  contourEncre(ctx, bord, { ep: 0.02, graine });
  const creux = ovale(x, y, r * 0.78, r * 0.78, graine, 0.015, 0, 26);
  remplir(ctx, creux, dedans);
  ombreInterne(ctx, creux, r * 0.3, 0.45);
  filet(ctx, creux, PALETTE.encre, 0.012, true);
}

/** Planche à découper à poignée, et de quoi l'occuper. */
function decoupe(ctx: Ctx, x: number, y: number, l: number, h: number, graine: number, genre: 'oignon' | 'carotte' | 'herbes', angle = 0): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const poignee = rectangleArrondi(l / 2 + 0.035, 0, 0.1, 0.07, 0.03);
  ombreContact(ctx, poignee, 0.03, 0.45);
  remplir(ctx, poignee, '#d8a865');
  contourEncre(ctx, poignee, { ep: 0.018, graine });
  latte(ctx, 0, 0, l, h, '#dcae6c', { graine, usure: 0.3, ep: 0.022, arrondi: 0.03 });
  for (let i = 0; i < 6; i++) filet(ctx, [{ x: (hacher(graine, i) - 0.5) * l * 0.7, y: (hacher(graine, i, 1) - 0.6) * h * 0.6 }, { x: (hacher(graine, i) - 0.4) * l * 0.7, y: (hacher(graine, i, 1) - 0.4) * h * 0.6 }], alpha(PALETTE.encreDouce, 0.4), 0.006);
  if (genre === 'carotte') {
    carotte(ctx, -l * 0.12, -h * 0.17, l * 0.62, 0.1, graine);
    for (let i = 0; i < 6; i++) {
      const [u, v] = [-l * 0.3 + i * l * 0.085, h * 0.2 + (i % 2) * 0.018];
      remplir(ctx, ovale(u, v, 0.02, 0.02, graine + i, 0.05, 0, 12), '#ef8a35');
      filet(ctx, ovale(u, v, 0.02, 0.02, graine + i, 0.05, 0, 12), PALETTE.encre, 0.01, true);
    }
  } else if (genre === 'oignon') {
    oignon(ctx, -l * 0.24, -h * 0.12, 0.05, graine);
    for (const [u, v] of [[-0.05, 0.16], [-0.26, 0.2]] as const) {
      const demi = ovale(u * l, v * h, 0.042, 0.04, graine, 0.04, 0, 18);
      remplir(ctx, demi, '#f6eedd');
      for (const k of [0.68, 0.38]) filet(ctx, ovale(u * l, v * h, 0.042 * k, 0.04 * k, graine, 0.04, 0, 14), '#b98a9a', 0.007, true);
      filet(ctx, demi, PALETTE.encre, 0.012, true);
    }
  } else for (let i = 0; i < 9; i++) fleuron(ctx, (hacher(graine, i, 4) - 0.65) * l * 0.55, (hacher(graine, i, 5) - 0.5) * h * 0.55, 0.026, 5, i % 2 ? '#5f8f3c' : '#7fae4a', '#4c7a30', i);
  couteau(ctx, l * 0.27, h * 0.02, Math.min(0.24, h * 1.1), -1.75);
  ctx.restore();
}

function oignon(ctx: Ctx, x: number, y: number, r: number, graine: number): void {
  boule(ctx, x, y, r, graine % 2 ? '#c9843f' : '#a24a63', graine);
  for (let i = 0; i < 5; i++) filet(ctx, [{ x, y }, { x: x + Math.cos(i * 1.257) * r * 0.75, y: y + Math.sin(i * 1.257) * r * 0.75 }], alpha('#5a2a2a', 0.5), 0.007);
}

/** Torchon à rayures, jeté sur le chant de devant. */
function torchon(ctx: Ctx, x: number, y: number, l: number, h: number, teinte: string, graine: number): void {
  const forme = onduler(rectangle(x, y, l, h), 0.006, graine);
  etoffe(ctx, forme, { graine, teinte: '#efe5cc', plis: 0.6, usure: 0.1, epaisseur: 0.02, ep: 0.02 }, () => {
    for (const v of [-0.34, -0.24, 0.24, 0.34]) filet(ctx, [{ x: x - l, y: y + v * h }, { x: x + l, y: y + v * h }], teinte, 0.013);
  });
}

/** Marmite de fer à deux anses. */
function marmite(ctx: Ctx, x: number, y: number, r: number, fer: string, plat: string | undefined, graine: number): void {
  for (const s of [-1, 1]) dorure(ctx, [{ x: x + s * r * 0.9, y: y - 0.03 }, { x: x + s * (r + 0.022), y }, { x: x + s * r * 0.9, y: y + 0.03 }], fer, 0.016);
  const bord = ovale(x, y, r, r, graine, 0.01, 0, 32);
  ombreContact(ctx, bord, 0.04, 0.55);
  metal(ctx, bord, fer, graine, { ep: 0.022 });
  if (plat) {
    const creux = ovale(x, y, r * 0.78, r * 0.78, graine, 0.01, 0, 28);
    remplir(ctx, creux, plat);
    ombreInterne(ctx, creux, r * 0.3, 0.55);
    filet(ctx, creux, PALETTE.encre, 0.012, true);
  } else {
    filet(ctx, ovale(x, y, r * 0.8, r * 0.8, graine, 0.01, 0, 28), alpha(PALETTE.encre, 0.7), 0.01, true);
    boule(ctx, x, y, r * 0.19, eclaircir(fer, 0.2), graine);
  }
}

function mortier(ctx: Ctx, x: number, y: number, r: number, pierre: string, epice: string, graine: number): void {
  bol(ctx, x, y, r, pierre, epice, graine);
  const pilon = [{ x: x - r * 0.15, y: y + r * 0.15 }, { x: x + r * 1.05, y: y - r * 0.95 }];
  filet(ctx, pilon, PALETTE.encre, 0.046);
  filet(ctx, pilon, eclaircir(pierre, 0.25), 0.028);
  boule(ctx, x - r * 0.15, y + r * 0.15, 0.028, eclaircir(pierre, 0.15), graine);
}

/** Tarte ou tourte : croûte pincée, croisillons, garniture. */
function tarte(ctx: Ctx, x: number, y: number, r: number, garniture: string, graine: number): void {
  const n = 34;
  const croute = Array.from({ length: n }, (_, i) => ({ x: x + Math.cos((i / n) * 6.283) * r * (i & 1 ? 1 : 0.94), y: y + Math.sin((i / n) * 6.283) * r * (i & 1 ? 1 : 0.94) }));
  ombreContact(ctx, croute, 0.035, 0.5);
  remplir(ctx, croute, '#d9994b');
  bomber(ctx, croute, 0.35);
  contourEncre(ctx, croute, { ep: 0.02, graine });
  const creux = ovale(x, y, r * 0.78, r * 0.78, graine, 0.01, 0, 28);
  remplir(ctx, creux, garniture);
  ctx.save();
  tracer(ctx, creux);
  ctx.clip();
  for (let k = -2; k <= 2; k++) for (const a of [0.6, 0.6 + Math.PI / 2]) {
    const [c, s, d] = [Math.cos(a), Math.sin(a), k * r * 0.36];
    const bande = [{ x: x - s * d - c * r, y: y + c * d - s * r }, { x: x - s * d + c * r, y: y + c * d + s * r }];
    filet(ctx, bande, PALETTE.encre, r * 0.15);
    filet(ctx, bande, '#efc077', r * 0.1);
  }
  ctx.restore();
  filet(ctx, creux, PALETTE.encre, 0.012, true);
}

/** Moule de cuivre cannelé. */
function moule(ctx: Ctx, x: number, y: number, r: number, cuivre: string, graine: number): void {
  const forme = Array.from({ length: 40 }, (_, i) => ({ x: x + Math.cos((i / 40) * 6.283) * r * (0.93 + 0.07 * Math.cos((i / 40) * 6.283 * 10)), y: y + Math.sin((i / 40) * 6.283) * r * (0.93 + 0.07 * Math.cos((i / 40) * 6.283 * 10)) }));
  ombreContact(ctx, forme, 0.03, 0.5);
  metal(ctx, forme, cuivre, graine, { ep: 0.018 });
  for (let i = 0; i < 10; i++) filet(ctx, [{ x: x + Math.cos(i * 0.628) * r * 0.4, y: y + Math.sin(i * 0.628) * r * 0.4 }, { x: x + Math.cos(i * 0.628) * r * 0.86, y: y + Math.sin(i * 0.628) * r * 0.86 }], alpha(assombrir(cuivre, 0.6), 0.75), 0.008);
  boule(ctx, x, y, r * 0.3, assombrir(cuivre, 0.12), graine);
}

/** Pâte étalée dans la farine, et son rouleau. */
function pate(ctx: Ctx, x: number, y: number, rx: number, ry: number, graine: number): void {
  remplir(ctx, ovale(x, y, rx * 1.3, ry * 1.32, graine, 0.16, 0, 30), alpha('#fffaf0', 0.75));
  const forme = ovale(x, y, rx, ry, graine + 1, 0.06, 0, 30);
  ombreContact(ctx, forme, 0.02, 0.45);
  remplir(ctx, forme, '#f1dda9');
  bomber(ctx, forme, 0.35);
  contourEncre(ctx, forme, { ep: 0.018, graine });
}

/** Cloche d'argent vue du dessus : dôme poli, godrons, bouton. */
function cloche(ctx: Ctx, x: number, y: number, r: number, argent: string, or: string, graine: number, pierre?: string): void {
  metal(ctx, ovale(x, y, r, r, graine, 0.005, 0, 40), or, graine, { ep: 0.022, relief: 0.012 });
  const dome = ovale(x, y, r * 0.84, r * 0.84, graine, 0.005, 0, 40);
  ombreContact(ctx, dome, 0.035, 0.55);
  metal(ctx, dome, argent, graine + 1, { ep: 0.016, relief: 0.03 });
  bomber(ctx, dome, 0.25);
  for (let i = 0; i < 14; i++) filet(ctx, [{ x: x + Math.cos(i * 0.4488) * r * 0.55, y: y + Math.sin(i * 0.4488) * r * 0.55 }, { x: x + Math.cos(i * 0.4488) * r * 0.78, y: y + Math.sin(i * 0.4488) * r * 0.78 }], alpha(assombrir(argent, 0.6), 0.6), 0.008);
  filet(ctx, ovale(x, y, r * 0.52, r * 0.52, graine, 0.005, 0, 30), or, 0.014, true);
  if (pierre) gemme(ctx, x, y, r * 0.2, pierre, or);
  else boule(ctx, x, y, r * 0.18, or, graine);
}

/** Faisan : plumage roux, longue queue barrée. Tête vers x négatif. */
function faisan(ctx: Ctx, x: number, y: number, t: number, angle: number, graine: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  for (const a of [-0.16, 0, 0.16]) {
    const plume = [{ x: t * 0.1, y: a * t * 0.2 }, { x: t * 0.55, y: a * t * 0.75 - t * 0.02 }, { x: t * 0.78, y: a * t }, { x: t * 0.55, y: a * t * 0.75 + t * 0.045 }];
    remplir(ctx, plume, '#b9854a');
    filet(ctx, plume, PALETTE.encre, 0.012, true);
    for (const u of [0.32, 0.45, 0.58]) filet(ctx, [{ x: u * t, y: a * u * t * 1.3 - 0.013 }, { x: u * t, y: a * u * t * 1.3 + 0.015 }], '#4a2c1e', 0.012);
  }
  const corps = ovale(-t * 0.06, 0, t * 0.28, t * 0.17, graine, 0.03, 0, 28);
  ombreContact(ctx, corps, 0.03, 0.5);
  remplir(ctx, corps, '#a94f28');
  bomber(ctx, corps, 0.6);
  for (let i = 0; i < 12; i++) filet(ctx, [{ x: -t * 0.2 + (i % 4) * t * 0.1, y: (Math.floor(i / 4) - 1) * t * 0.09 - 0.008 }, { x: -t * 0.17 + (i % 4) * t * 0.1, y: (Math.floor(i / 4) - 1) * t * 0.09 }, { x: -t * 0.2 + (i % 4) * t * 0.1, y: (Math.floor(i / 4) - 1) * t * 0.09 + 0.008 }], '#f0c26a', 0.008);
  contourEncre(ctx, corps, { ep: 0.02, graine });
  const cou = ovale(-t * 0.36, 0, t * 0.11, t * 0.075, graine, 0.03, 0, 20);
  remplir(ctx, cou, '#1f7a5c');
  bomber(ctx, cou, 0.5);
  filet(ctx, cou, PALETTE.encre, 0.014, true);
  filet(ctx, [{ x: -t * 0.32, y: -t * 0.055 }, { x: -t * 0.3, y: 0 }, { x: -t * 0.32, y: t * 0.055 }], '#f6efe0', 0.014);
  const bec = [{ x: -t * 0.45, y: -t * 0.03 }, { x: -t * 0.54, y: 0 }, { x: -t * 0.45, y: t * 0.03 }];
  remplir(ctx, bec, '#e2b04a');
  filet(ctx, bec, PALETTE.encre, 0.01, true);
  boule(ctx, -t * 0.39, -t * 0.045, t * 0.026, '#c22f2a', graine);
  ctx.restore();
}

/** Pyramide de fruits sur un pied : trois étages qui montent vers l'œil. */
function pyramide(ctx: Ctx, x: number, y: number, r: number, plat: string, graine: number): void {
  metal(ctx, ovale(x, y, r, r, graine, 0.008, 0, 34), plat, graine, { ep: 0.022, relief: 0.014 });
  const teintes = ['#c23b2c', '#e2a22f', '#7f9c3a', '#7b3b68', '#d9702c'];
  for (const [n, d, k] of [[9, 0.6, 0], [5, 0.32, 9], [1, 0, 14]] as const) for (let i = 0; i < n; i++) fruit(ctx, x + Math.cos((i / n) * 6.283 + k) * r * d, y + Math.sin((i / n) * 6.283 + k) * r * d, r * 0.225, teintes[(i + k + graine) % 5]!, graine + i + k);
}

/** Moulin de bois tourné pour les épices, ou salière : petit rond à couvercle. */
function epices(ctx: Ctx, x: number, y: number, r: number, terre: string, graine: number, sens = 0): void {
  const poudres = ['#c4551f', '#e0ac2f', '#6b3b22', '#7f8f3a', '#9c2f28', '#efe6d0'];
  for (let i = 0; i < 3; i++) {
    const [u, v] = sens ? [0, i * r * 2.15] : [i * r * 2.15, 0];
    bol(ctx, x + u, y + v, r, terre, poudres[(i * 2 + graine) % 6]!, graine + i);
  }
}

// ---------------------------------------------------------------- Le meuble

interface Dessus {
  bois: string;
  moulure: string;
  /** Ferrures de la finition offerte. */
  fer: string;
  /** Métal des objets, propre à la fiche. */
  or: string;
  /** Limites de la surface libre, en y. */
  y0: number;
  y1: number;
  /** 1, ou -1 pour les modèles en miroir. */
  s: number;
}

type Etal = (ctx: Ctx, p: Plan, d: Dessus) => void;

const planches = (n: number, usure: number): Etal => (ctx, p, d) => plateau(ctx, 0, (d.y0 + d.y1) / 2, p.l, d.y1 - d.y0, n, eclaircir(d.bois, 0.08), { graine: p.graine, usure });

/** Dalle de pierre ou de marbre, joints verticaux compris ; pleine largeur. */
function dalle(ctx: Ctx, p: Plan, d: Dessus, teinte: string, veine: string): void {
  marbre(ctx, rectangle(0, (d.y0 + d.y1) / 2, p.l, d.y1 - d.y0), teinte, veine, p.graine, { n: Math.round(p.l * 4), ep: 0.022, reflet: 0.3 });
}

const SURFACES: Record<string, Etal> = {
  table_cuisine: planches(4, 0.9),
  etabli_cuisine: planches(4, 0.5),
  comptoir_cuisine: planches(3, 0.15),
  plan_carrele(ctx, p, d) {
    const zone = rectangle(0, (d.y0 + d.y1) / 2, p.l, d.y1 - d.y0);
    ctx.save();
    tracer(ctx, zone);
    ctx.clip();
    // Le premier carreau part du bord gauche, le dernier finit au bord droit : deux meubles voisins se suivent sans carreau coupé.
    const T = p.l / 10;
    ctx.translate(-p.l / 2, d.y1);
    carreaux(ctx, rectangle(p.l / 2, -0.4, p.l + 0.02, 0.8), { graine: p.graine, taille: T, teinte: p.nuance('#c8693f', 30, 0.05), teinte2: p.modele ? '#dfc08a' : p.nuance('#b85733', 31, 0.05), usure: 0.15 });
    ctx.restore();
    ombreInterne(ctx, zone, 0.05, 0.25);
    contourEncre(ctx, zone, { ep: 0.022, graine: p.graine });
  },
  pierre_eau(ctx, p, d) {
    const zone = rectangle(0, (d.y0 + d.y1) / 2, p.l, d.y1 - d.y0);
    blocsPierre(ctx, zone, { graine: p.graine, teinte: p.nuance(p.modele ? '#aeb0ae' : '#c9b996', 30, 0.05), usure: 0.15 });
    biseau(ctx, zone, 0.025, 0.8);
    contourEncre(ctx, zone, { ep: 0.024, graine: p.graine });
  },
  comptoir_patissier(ctx, p, d) {
    planches(3, 0.1)(ctx, p, d);
    const [cy, H] = [(d.y0 + d.y1) / 2, d.y1 - d.y0];
    const froide = rectangleArrondi(d.s * p.l * 0.09, cy, p.l * 0.48, H - 0.05, 0.02);
    ombreContact(ctx, froide, 0.025, 0.4);
    marbre(ctx, froide, '#e9edf0', '#8fa0ad', p.graine, { n: 7, ep: 0.024 });
  },
  comptoir_marbre: (ctx, p, d) => dalle(ctx, p, d, ['#ece7dd', '#7fa392', '#c99a92'][p.modele]!, ['#8d8794', '#e4f0e2', '#f6e6dc'][p.modele]!),
  office_royal(ctx, p, d) {
    dalle(ctx, p, d, ['#f1ece2', '#24304f'][p.modele]!, ['#a59a8c', '#d9b45a'][p.modele]!);
    const zone = rectangle(0, (d.y0 + d.y1) / 2, p.l - 0.1, d.y1 - d.y0 - 0.075);
    dorure(ctx, zone, d.or, 0.02, true);
  },
};

const GARNIS: Record<string, readonly Etal[]> = {
  table_cuisine: [
    (ctx, p, d) => {
      const g = p.graine;
      decoupe(ctx, -0.12, 0.05, 0.36, 0.25, g, 'carotte', -0.05);
      chou(ctx, 0.27, -0.1, 0.09, g);
      navet(ctx, 0.23, 0.09, 0.055, g);
      navet(ctx, 0.34, 0.06, 0.05, g + 1);
      pot(ctx, -0.46, -0.11, 0.09, p.nuance('#b5683f', 7), g);
      oignon(ctx, -0.45, 0.1, 0.048, g + 1);
      torchon(ctx, 0.47, 0.17, 0.15, 0.23, '#b8433a', g);
    },
    (ctx, p, d) => {
      const g = p.graine;
      miche(ctx, -0.4, -0.05, 0.115, g);
      decoupe(ctx, 0.1, 0.05, 0.34, 0.25, g, 'oignon', 0.06);
      ecuelle(ctx, -0.2, -0.13, 0.075, PALETTE.boisClair, '#d8c07a', g);
      pichet(ctx, 0.45, -0.1, 0.085, p.nuance('#a5673f', 7), g);
      oignon(ctx, 0.42, 0.09, 0.048, g);
      torchon(ctx, -0.42, 0.18, 0.15, 0.22, '#3f6a92', g);
    },
  ],
  etabli_cuisine: [
    (ctx, p, d) => {
      const g = p.graine;
      etagereHaute(ctx, p, d, [
        (x, y) => marmite(ctx, x, y, 0.085, '#565a66', undefined, g),
        (x, y) => pot(ctx, x, y, 0.08, '#b5683f', g),
        (x, y) => provision(ctx, x, y, 0.19, 'herbes', g),
        (x, y) => marmite(ctx, x, y, 0.075, '#565a66', '#b9803a', g + 1),
        (x, y) => pot(ctx, x, y, 0.08, '#d2b98c', g + 1, '#c98f3a'),
      ]);
      pain(ctx, d.s * -0.5, 0.1, 0.27, 0.3, g);
      miche(ctx, d.s * -0.27, 0.12, 0.085, g + 1);
      decoupe(ctx, d.s * 0.12, 0.11, 0.33, 0.21, g, 'herbes');
      bol(ctx, d.s * 0.52, 0.1, 0.09, '#a9794c', '#f3ead2', g);
    },
    (ctx, p, d) => {
      const g = p.graine;
      etagereHaute(ctx, p, d, [
        (x, y) => provision(ctx, x, y, 0.19, 'herbes', g),
        (x, y) => marmite(ctx, x, y, 0.09, '#565a66', '#7f8f3a', g),
        (x, y) => provision(ctx, x, y, 0.2, 'ail', g),
        (x, y) => pot(ctx, x, y, 0.082, '#5f7f86', g),
        (x, y) => provision(ctx, x, y, 0.18, 'herbes', g + 2),
      ]);
      decoupe(ctx, d.s * -0.42, 0.11, 0.33, 0.21, g, 'carotte');
      fromage(ctx, d.s * 0.05, 0.11, 0.095, '#e6bf5a', g, true);
      for (const [u, v] of [[0.32, 0.07], [0.42, 0.13], [0.3, 0.17]] as const) oignon(ctx, d.s * u, v, 0.045, g + Math.round(u * 100));
      pichet(ctx, d.s * 0.58, 0.09, 0.075, '#a5673f', g);
    },
  ],
  comptoir_cuisine: [
    (ctx, p, d) => {
      const g = p.graine;
      volaille(ctx, 0.05, 0.0, 0.16, 0.2, g);
      for (const [i, x] of [-0.68, -0.5, -0.32].entries()) pot(ctx, x, -0.12, [0.085, 0.078, 0.07][i]!, ['#b5683f', '#d2b98c', '#5f7f86'][i]!, g + i, i === 1 ? '#c98f3a' : undefined);
      decoupe(ctx, 0.48, -0.02, 0.36, 0.25, g, 'carotte');
      for (const u of [-0.6, -0.46]) oignon(ctx, u, 0.06, 0.045, g + Math.round(u * 50));
    },
    (ctx, p, d) => {
      const g = p.graine;
      decoupe(ctx, -0.5, -0.02, 0.36, 0.25, g, 'herbes');
      for (const [i, y] of [-0.1, 0.03].entries()) poisson(ctx, 0.0, y, 0.3, 0.08 - i * 0.2, i ? '#c98a78' : '#8fa3ad', g + i);
      for (const [i, x] of [0.34, 0.52, 0.69].entries()) pot(ctx, x, -0.11, [0.07, 0.085, 0.075][i]!, ['#8c4a36', '#b5683f', '#d2b98c'][i]!, g + i, i === 0 ? '#7f8f3a' : undefined);
      chou(ctx, 0.45, 0.055, 0.075, g);
    },
  ],
  plan_carrele: [
    (ctx, p, d) => {
      const g = p.graine;
      [0.1, 0.085, 0.07].forEach((r, i) => casserole(ctx, -0.62 + i * 0.24, -0.1 - i * 0.012, r, CUIVRE, 1.45, ['#b9803a', '#7a2f24', '#7f9c3a'][i]!, g + i));
      mortier(ctx, 0.2, -0.08, 0.09, '#a8a49c', '#c4551f', g);
      epices(ctx, 0.44, -0.16, 0.062, '#d2b98c', g);
      decoupe(ctx, 0.42, 0.08, 0.34, 0.2, g, 'herbes');
      provision(ctx, 0.02, 0.13, 0.2, 'ail', g);
    },
    (ctx, p, d) => {
      const g = p.graine;
      epices(ctx, -0.7, -0.16, 0.062, '#5f7f86', g);
      epices(ctx, -0.7, -0.02, 0.062, '#5f7f86', g + 1);
      mortier(ctx, -0.21, -0.05, 0.1, '#c9b48c', '#e0ac2f', g);
      decoupe(ctx, 0.12, 0.05, 0.32, 0.24, g, 'carotte');
      casserole(ctx, 0.47, -0.1, 0.1, CUIVRE, 1.5, '#7a2f24', g);
      moule(ctx, 0.68, -0.12, 0.085, CUIVRE, g);
      tasDeFruits(ctx, 0.66, 0.1, 0.095, ['#c23b2c', '#d9a531', '#c8542f'], g);
    },
  ],
  pierre_eau: [evier, evier],
  comptoir_patissier: [
    (ctx, p, d) => {
      const g = p.graine;
      const x = d.s * p.l * 0.09;
      pate(ctx, x + 0.02, -0.045, 0.2, 0.1, g);
      rouleau(ctx, x, 0.12, 0.42, 0.12, '#b8804a', g);
      boisseau(ctx, d.s * -0.42, -0.13, 0.1, '#b98a5a', '#f6f0e2', g);
      tarte(ctx, d.s * -0.77, -0.06, 0.14, p.modele === 2 ? '#e0a53a' : '#a32f3a', g);
      tarte(ctx, d.s * -0.52, 0.12, 0.105, '#e0a53a', g + 1);
      moule(ctx, d.s * 0.78, -0.13, 0.1, CUIVRE, g);
      moule(ctx, d.s * 0.86, 0.08, 0.075, CUIVRE, g + 1);
      bol(ctx, d.s * 0.7, 0.1, 0.07, '#e9e2d2', '#f0c14c', g);
      for (const [u, v] of [[-0.23, 0.13], [-0.27, -0.02]] as const) boule(ctx, x + d.s * u * 1.4, v, 0.03, '#f3e6d0', g);
    },
    (ctx, p, d) => {
      const g = p.graine;
      const x = d.s * p.l * 0.09;
      // Petits choux et brioches alignés sur la dalle.
      for (let i = 0; i < 10; i++) {
        const [u, v] = [x + ((i % 5) - 2) * 0.115 - 0.12, -0.14 + Math.floor(i / 5) * 0.12];
        boule(ctx, u, v, 0.047, i % 2 ? '#e0a052' : '#c98a45', g + i);
        boule(ctx, u, v, 0.019, i % 2 ? '#c22f3a' : '#fbf2dd', g + i);
      }
      pate(ctx, x + 0.33, -0.05, 0.085, 0.1, g);
      rouleau(ctx, x - 0.05, 0.14, 0.42, 0.11, '#b8804a', g);
      tarte(ctx, d.s * -0.76, -0.05, 0.145, '#6d2f5a', g);
      bol(ctx, d.s * -0.5, 0.11, 0.09, '#e9e2d2', '#5a2f22', g);
      boisseau(ctx, d.s * -0.49, -0.13, 0.095, '#b98a5a', '#f6f0e2', g);
      moule(ctx, d.s * 0.76, -0.11, 0.105, CUIVRE, g);
      tarte(ctx, d.s * 0.82, 0.12, 0.09, '#e0a53a', g + 2);
    },
  ],
  comptoir_marbre: [gibier, gibier, gibier],
  office_royal: [
    (ctx, p, d) => festin(ctx, p, d),
    (ctx, p, d) => festin(ctx, p, d),
  ],
};

/** Étagère fixée au mur, vue du dessus : une planche étroite sur des équerres, chargée. */
function etagereHaute(ctx: Ctx, p: Plan, d: Dessus, objets: readonly ((x: number, y: number) => void)[]): void {
  const y = -p.h / 2 + 0.115;
  const planche = rectangle(0, y, p.l - 0.08, 0.19);
  ombreContact(ctx, planche, 0.09, 0.6);
  latte(ctx, 0, y, p.l - 0.08, 0.19, d.moulure, { graine: p.graine + 8, usure: 0.3, ep: 0.024 });
  objets.forEach((f, i) => f(((i + 0.5) / objets.length - 0.5) * (p.l - 0.16), y));
}

/** Pierre à eau : cuve creusée, seau et cruche, égouttoir de bois, légumes lavés. */
function evier(ctx: Ctx, p: Plan, d: Dessus): void {
  const { l, graine: g, modele } = p;
  const s = d.s;
  const cy = (d.y0 + d.y1) / 2;
  const pierre = modele ? '#8f9290' : '#a89a7a';
  const [x, L, H] = [s * -l * 0.17, 0.62, 0.4];
  const cuve = rectangleArrondi(x, cy, L, H, 0.07);
  remplir(ctx, cuve, eclaircir(pierre, 0.25));
  contourEncre(ctx, cuve, { ep: 0.024, graine: g });
  const creux = rectangleArrondi(x, cy, L - 0.09, H - 0.09, 0.05);
  remplir(ctx, creux, pierre);
  ctx.save();
  tracer(ctx, creux);
  ctx.clip();
  eau(ctx, x, cy, L / 2 - 0.03, H / 2 - 0.03, g, 4);
  // Légumes qui trempent.
  for (const [i, [u, v, a]] of ([[-0.14, 0.06, 0.4], [-0.02, 0.09, -0.3]] as const).entries()) carotte(ctx, x + u, cy + v, 0.2, a, g + i);
  chou(ctx, x + s * 0.15, cy + 0.03, 0.075, g);
  ombreInterne(ctx, creux, 0.09, 0.6);
  ctx.restore();
  contourEncre(ctx, creux, { ep: 0.022, graine: g });
  // Bec de bronze au mur, filet d'eau.
  const bec = [{ x, y: d.y0 + 0.01 }, { x, y: d.y0 + 0.13 }];
  filet(ctx, [{ x, y: d.y0 + 0.13 }, { x, y: d.y0 + 0.2 }], '#dff6f4', 0.02);
  dorure(ctx, bec, d.or, 0.034);
  boule(ctx, x, d.y0 + 0.03, 0.036, d.or, g);
  // Seau cerclé et cruche.
  const sx = s * (-l / 2 + 0.15);
  const seau = ovale(sx, cy - 0.08, 0.115, 0.115, g, 0.01, 0, 32);
  ombreContact(ctx, seau, 0.04, 0.5);
  remplir(ctx, seau, '#a5713f');
  contourEncre(ctx, seau, { ep: 0.022, graine: g });
  filet(ctx, ovale(sx, cy - 0.08, 0.104, 0.104, g, 0.01, 0, 30), '#8a8e9a', 0.013, true);
  ctx.save();
  tracer(ctx, ovale(sx, cy - 0.08, 0.088, 0.088, g, 0.01, 0, 30));
  ctx.clip();
  eau(ctx, sx, cy - 0.08, 0.09, 0.09, g + 1);
  ctx.restore();
  filet(ctx, ovale(sx, cy - 0.08, 0.088, 0.088, g, 0.01, 0, 30), PALETTE.encre, 0.014, true);
  pichet(ctx, sx + s * 0.02, cy + 0.14, 0.068, p.nuance('#a5673f', 8), g);
  // Égouttoir : lattes et assiettes sur la tranche.
  const ex = s * l * 0.17;
  latte(ctx, ex, cy, 0.4, H, '#c99a5c', { graine: g, usure: 0.2, ep: 0.022 });
  for (let i = 0; i < 6; i++) {
    const u = ex + (i - 2.5) * 0.06;
    const assiette = rectangleArrondi(u, cy - 0.04, 0.032, 0.25 - (i % 2) * 0.03, 0.015);
    ombreContact(ctx, assiette, 0.02, 0.5);
    remplir(ctx, assiette, i % 3 === modele ? '#d98f5e' : '#eee6d4');
    contourEncre(ctx, assiette, { ep: 0.012, graine: g + i });
  }
  for (const v of [-0.17, 0.13]) latte(ctx, ex, cy + v, 0.38, 0.03, '#a8794a', { graine: g + 3, usure: 0.1, ep: 0.014 });
  // Panier de légumes lavés, torchon au bord.
  const px = s * (l / 2 - 0.19);
  if (modele) {
    pyramide(ctx, px, cy - 0.06, 0.14, CUIVRE, g);
    for (const u of [-0.09, 0.03]) navet(ctx, px + u, cy + 0.16, 0.05, g);
  } else {
    panier(ctx, px, cy - 0.06, 0.16, 0.13, '#c79a55', g, () => {
      chou(ctx, px - 0.05, cy - 0.08, 0.07, g);
      carotte(ctx, px + 0.05, cy - 0.03, 0.17, 0.5, g);
      navet(ctx, px + 0.055, cy - 0.12, 0.042, g);
    });
    provision(ctx, px, cy + 0.16, 0.18, 'ail', g);
  }
}

/** Comptoir de marbre : argenterie, gibier, fruits en pyramide. */
function gibier(ctx: Ctx, p: Plan, d: Dessus): void {
  const { graine: g, modele } = p;
  const s = d.s;
  const [a, or] = [ARGENT, d.or];
  plateauDe(ctx, s * -0.08, 0.0, 0.33, 0.19, a, g, () => {
    if (modele === 1) {
      volaille(ctx, s * -0.08, 0, 0.17, 0.3, g);
      for (const u of [-0.24, 0.17]) fruit(ctx, s * -0.08 + u, 0.05, 0.04, '#d9702c', g);
    } else {
      faisan(ctx, s * -0.12, modele ? 0 : -0.055, 0.4, modele ? 0.1 : 0.05, g);
      if (!modele) faisan(ctx, s * -0.08, 0.075, 0.38, -0.08, g + 1);
    }
  });
  pyramide(ctx, s * 0.5, -0.05, 0.17, or, g);
  // Argenterie : aiguière, coupes, couverts en ordre.
  porcelaine(ctx, s * -0.92, -0.13, 0.095, '#f4f0e6', ['#2c5aa8', '#7c1c3f', '#2f7a5a'][modele]!, g, or);
  for (const [i, u] of [-0.72, -0.56].entries()) coupe(ctx, s * u, -0.15, 0.062, a, g + i);
  for (let i = 0; i < 4; i++) cuillere(ctx, s * -0.99 + i * 0.062 * s, 0.09, 0.17, Math.PI / 2, i % 2 ? or : a);
  decoupe(ctx, s * -0.62, 0.075, 0.2, 0.16, g, 'herbes', s < 0 ? Math.PI : 0);
  cloche(ctx, s * 0.87, -0.08, 0.145, a, or, g);
  for (const [i, u] of [0.7, 0.8, 0.9].entries()) bol(ctx, s * u, 0.14, 0.043, a, ['#c4551f', '#e0ac2f', '#efe6d0'][i]!, g + i);
  if (modele) for (const u of [0.26, 0.33]) bouteille(ctx, s * u, 0.16, 0.036, '#6d2434', g);
}

/** Office royal : pièce montée, plats sous cloche d'argent, flacons de cristal. */
function festin(ctx: Ctx, p: Plan, d: Dessus): void {
  const { graine: g, modele } = p;
  const s = d.s;
  const or = d.or;
  ctx.save();
  ctx.translate(s * 0.02, -0.015);
  ctx.scale(0.88, 0.88);
  pieceMontee(ctx, or, g);
  ctx.restore();
  cloche(ctx, s * -0.62, -0.03, 0.17, ARGENT, or, g, PIERRES.emeraude);
  cloche(ctx, s * 0.62, -0.03, 0.17, ARGENT, or, g + 1, PIERRES.rubis);
  plateauDe(ctx, s * 1.05, -0.085, 0.15, 0.105, or, g, () => {
    for (const [i, c] of ['#7f5fc0', '#c25a86', '#3f9f8a', '#e0ac2f'].entries()) flacon(ctx, s * 1.05 + (i - 1.5) * 0.064, -0.085 + (i % 2 ? 0.028 : -0.028), 0.032, c, eclaircir(or, 0.2), g + i);
  });
  pyramide(ctx, s * -1.03, -0.055, 0.14, or, g);
  for (const [i, u] of [-0.36, -0.29].entries()) coupe(ctx, s * u, i ? 0.03 : 0.14, 0.05, or, g + i);
  for (let i = 0; i < 5; i++) boule(ctx, s * (0.86 + i * 0.075), 0.12, 0.034, ['#efc3cf', '#cfe3b8', '#f3dfa0', '#d8c6ea', '#efc3cf'][i]!, g + i);
  for (let i = 0; i < 4; i++) cuillere(ctx, s * (-0.86 - i * 0.085), 0.145, 0.11, Math.PI / 2, or);
  if (modele) for (const u of [0.33, 0.41]) bouteille(ctx, s * u, 0.145, 0.036, '#6d2434', g);
  else tarte(ctx, s * 0.37, 0.135, 0.062, '#a32f3a', g);
}

/** Rangée de tiroirs sous le bord : façades à boutons, l'un entrouvert sur les couverts. */
function tiroirs(ctx: Ctx, p: Plan, d: Dessus, y: number, H: number): void {
  const { l, graine, modele } = p;
  const n = 4;
  const w = l / n;
  latte(ctx, 0, y, l, H, assombrir(d.moulure, 0.25), { graine, usure: 0.1, ep: 0.022, arrondi: 0 });
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * w;
    const ouvert = i === (modele ? 2 : 1);
    const face = rectangleArrondi(x, ouvert ? y + H / 2 - 0.022 : y, w - 0.04, ouvert ? 0.036 : H - 0.035, 0.01);
    if (ouvert) {
      const caisse = rectangle(x, y - 0.012, w - 0.05, H - 0.03);
      remplir(ctx, caisse, '#3a2620');
      for (let k = 0; k < 4; k++) {
        const [u, v] = [x - w * 0.02 + (k % 2 ? 0.09 : -0.09), y - 0.035 + Math.floor(k / 2) * 0.045];
        if (k % 3) couteau(ctx, u, v, 0.15, k === 1 ? 0 : Math.PI);
        else cuillere(ctx, u, v, 0.14, k ? 0 : Math.PI, '#c6cacd');
      }
      ombreInterne(ctx, caisse, 0.03, 0.5);
      filet(ctx, caisse, PALETTE.encre, 0.014, true);
    }
    remplir(ctx, face, eclaircir(d.bois, ouvert ? 0.2 : 0.05));
    biseau(ctx, face, 0.012, 1);
    contourEncre(ctx, face, { ep: 0.016, graine: graine + i });
    if (!ouvert) {
      if (p.bati.ornement > 0) decorTraverse(ctx, p, x, y, w - 0.09, H * 0.5, d.fer);
      boule(ctx, x, y, 0.017, d.fer, graine);
    }
  }
}

/** Du niveau 2 au niveau 9 : dosseret, dessus, chant de devant, et ce que le meuble porte. */
export function planDeTravail(p: Plan) {
  const { l, h, modele, graine, fiche } = p;
  const { bois, moulure } = boiseries(p, [1, 2], [0.06, 0.05]);
  const contour = rectangle(0, 0, l, h);
  const aTiroirs = fiche.id === 'comptoir_cuisine';
  const usure = p.bati.id === 'brut' ? 0.8 : 0.15;
  const chant = aTiroirs ? 0.135 : CHANT;
  return [
    objetMeuble(p, contour, (ctx, env) => {
      const fer = metalBati(p, env, 3);
      const d: Dessus = { bois, moulure, fer, or: metalDe(p, env, 4), y0: -h / 2 + DOS, y1: h / 2 - chant, s: modele === 1 ? -1 : 1 };
      SURFACES[fiche.id]!(ctx, p, d);
      // Dosseret contre le mur et chant de devant, d'un bord à l'autre.
      latte(ctx, 0, -h / 2 + DOS / 2, l, DOS, moulure, { graine: graine + 1, usure, ep: 0.022, arrondi: 0 });
      decorTraverse(ctx, p, 0, -h / 2 + DOS / 2, l - 0.04, DOS * 0.85, fer);
      if (aTiroirs) tiroirs(ctx, p, d, h / 2 - chant / 2, chant);
      else {
        latte(ctx, 0, h / 2 - chant / 2, l, chant, moulure, { graine: graine + 2, usure, ep: 0.022, arrondi: 0 });
        decorTraverse(ctx, p, 0, h / 2 - chant / 2, l - 0.04, chant * 0.85, fer);
      }
      if (fiche.id === 'table_cuisine') for (const s of [-1, 1]) for (const v of [-0.13, 0, 0.13]) rivet(ctx, s * (l / 2 - 0.045), v, 0.009, PALETTE.fer);
      patine(ctx, contour, p, 0.05);
      lustre(ctx, contour, p.finition.lustre * 0.5);
      contourEncre(ctx, contour, { ep: 0.034, graine });
      GARNIS[fiche.id]![modele]!(ctx, p, d);
    }),
  ];
}

/** Billot : tronçon scié cerclé de fer, ou bloc carré de bois debout. */
export function billot(p: Plan) {
  const { l, h, modele, graine } = p;
  const coeur = p.nuance('#d6ab6c', 1, 0.08);
  const ecorce = p.nuance('#6e4c33', 2, 0.1);
  const R = l / 2 - 0.01;
  const contour = modele ? rectangle(0, 0, l, h) : ovale(0, 0, R, R, graine, 0.02, 0, 56);
  return [
    objetMeuble(p, contour, (ctx) => {
      if (modele) {
        // Neuf blocs de bois debout, serrés dans un cadre.
        remplir(ctx, contour, ecorce);
        const pas = (l - 0.09) / 3;
        for (let i = 0; i < 9; i++) {
          const [x, y] = [((i % 3) - 1) * pas, (Math.floor(i / 3) - 1) * pas];
          const bloc = rectangle(x, y, pas, pas);
          tranche(ctx, bloc, x + (hacher(graine, i) - 0.5) * 0.1, y + (hacher(graine, i, 1) - 0.5) * 0.1, pas * 0.75, pas * 0.75, p.nuance('#d2a566', 10 + i, 0.1), graine + i);
          filet(ctx, bloc, alpha(PALETTE.encre, 0.8), 0.012, true);
        }
        for (const s of [-1, 1]) latte(ctx, 0, s * (h / 2 - 0.0225), l, 0.045, ecorce, { graine: graine + s, usure: 0.6, ep: 0.02, arrondi: 0 });
        for (const s of [-1, 1]) latte(ctx, s * (l / 2 - 0.0225), 0, h - 0.09, 0.045, ecorce, { angle: Math.PI / 2, graine: graine + 3 + s, usure: 0.6, ep: 0.02, arrondi: 0 });
      } else {
        remplir(ctx, contour, ecorce);
        bomber(ctx, contour, 0.4);
        ctx.strokeStyle = alpha(assombrir(ecorce, 0.7), 0.85);
        ctx.lineWidth = 0.013;
        ctx.beginPath();
        leLong(contour, 0.045, (x, y) => {
          ctx.moveTo(x, y);
          ctx.lineTo(x * 0.9, y * 0.9);
        });
        ctx.stroke();
        const face = ovale(0, 0, R * 0.88, R * 0.88, graine + 1, 0.02, 0, 48);
        tranche(ctx, face, 0, 0, R * 0.88, R * 0.88, coeur, graine);
        contourEncre(ctx, face, { ep: 0.02, graine });
      }
      contourEncre(ctx, contour, { ep: 0.034, graine });
      // Entailles de la lame.
      for (let i = 0; i < 7; i++) {
        const [x, y] = [(hacher(graine, i, 3) - 0.5) * 0.26, (hacher(graine, i, 4) - 0.5) * 0.26];
        filet(ctx, [{ x, y }, { x: x + 0.06, y: y + 0.035 * (i % 2 ? 1 : -1) }], alpha(PALETTE.encre, 0.55), 0.008);
      }
      const s = modele ? -1 : 1;
      bol(ctx, s * 0.12, -0.11, 0.085, '#a9794c', modele ? '#8aa04a' : '#d8c07a', graine);
      oignon(ctx, s * -0.14, -0.1, 0.055, graine);
      oignon(ctx, s * -0.06, -0.17, 0.045, graine + 1);
      if (modele) carotte(ctx, 0.11, 0.05, 0.22, 0.9, graine);
      else for (const [u, v] of [[0.13, 0.09], [0.17, 0.04]] as const) navet(ctx, u, v, 0.043, graine);
      // Couteau planté : la lame de biais, son entaille et son ombre.
      const [x, y] = [s * -0.05, 0.11];
      filet(ctx, [{ x: x - 0.03, y: y + 0.03 }, { x: x + 0.15, y: y + 0.075 }], alpha(PALETTE.fondOmbre, 0.45), 0.04);
      couteau(ctx, x, y, 0.27, 2.75);
    }),
  ];
}
