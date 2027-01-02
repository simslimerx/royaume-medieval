import { METAUX, PIERRES } from '../../donnees/finitions';
import { hacher } from '../alea';
import type { Env, Vec } from '../contrat';
import { contourEncre, remplir, tracer } from '../encre';
import { contourDentele, ovale, rectangle, rectangleArrondi } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir } from '../palette';
import { biseau, bomber, ombreContact, ombreInterne, versLumiere } from '../volume';
import { boiseries, borderFini, metalBati, metalDe } from './finir';
import { couronneSurCoussin, plateauDe } from './objets';
import { baguette, dorure, etoile, frange, galonner, gemme, lys, marbre, metal, perles, rinceau, velours } from './ornements';
import { type Ctx, type Plan, boule, cylindre, etoffe, ferrure, filet, latte, leLong, objetMeuble, onduler, patine, plateau, rivet } from './outils';
import { bourse, piece, pieces } from './papeterie';
import { coupe } from './vaisselle';

/** Trésor : où la famille garde son or, du pot caché sous une pierre au trésor royal. On doit toujours voir, ou deviner, les pièces. */

/** Monceau de pièces dans une forme : couches serrées, dorées, en quelques remplissages seulement. */
export function monceau(ctx: Ctx, forme: readonly Vec[], graine: number, or: string, r = 0.024): void {
  remplir(ctx, forme, assombrir(or, 0.5));
  const xs = forme.map((q) => q.x);
  const ys = forme.map((q) => q.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const pas = r * 1.35;
  const lots: Vec[][] = [[], [], []];
  for (let j = 0; y0 + j * pas <= y1 + pas; j++) for (let i = 0; x0 + i * pas <= x1 + pas; i++) {
    const h = hacher(graine, i, j);
    lots[Math.floor(h * 3)]!.push({ x: x0 + (i + (j & 1) * 0.5) * pas + (hacher(graine, i, j, 1) - 0.5) * r * 0.9, y: y0 + j * pas + (hacher(graine, i, j, 2) - 0.5) * r * 0.9 });
  }
  const L = versLumiere(ctx);
  ctx.save();
  tracer(ctx, forme);
  ctx.clip();
  // Trois couches superposées, de la plus sombre à la plus claire.
  lots.forEach((lot, k) => {
    const teinte = [assombrir(or, 0.18), or, eclaircir(or, 0.22)][k]!;
    for (const [c, e, d] of [[PALETTE.encre, 0.0055, 0], [teinte, 0, 0], [assombrir(teinte, 0.28), -r * 0.42, 0], [eclaircir(teinte, 0.12), -r * 0.52, 0.05]] as const) {
      ctx.fillStyle = c;
      ctx.beginPath();
      for (const q of lot) {
        const [x, y] = [q.x + L.x * r * d, q.y + L.y * r * d];
        ctx.moveTo(x + r + e, y);
        ctx.arc(x, y, r + e, 0, 7);
      }
      ctx.fill();
    }
  });
  // Quelques éclats francs.
  ctx.fillStyle = '#fff8dc';
  ctx.beginPath();
  for (const q of lots[2]!) if (hacher(q.x, q.y, graine) < 0.45) {
    ctx.moveTo(q.x + L.x * r * 0.5 + 0.004, q.y + L.y * r * 0.5);
    ctx.arc(q.x + L.x * r * 0.5, q.y + L.y * r * 0.5, 0.004, 0, 7);
  }
  ctx.fill();
  ctx.restore();
}

/** Cadenas à anse, posé contre le bord avant. */
function cadenas(ctx: Ctx, x: number, y: number, t: number, teinte: string, graine: number): void {
  const anse = Array.from({ length: 9 }, (_, i) => ({ x: x + Math.cos(Math.PI + (i / 8) * Math.PI) * t * 0.36, y: y - t * 0.18 + Math.sin(Math.PI + (i / 8) * Math.PI) * t * 0.5 }));
  filet(ctx, anse, PALETTE.encre, t * 0.32);
  filet(ctx, anse, eclaircir(teinte, 0.25), t * 0.16);
  const corps = rectangleArrondi(x, y + t * 0.16, t * 1.05, t * 0.86, t * 0.18);
  ombreContact(ctx, corps, 0.025, 0.55);
  metal(ctx, corps, teinte, graine, { ep: 0.018 });
  ctx.fillStyle = PALETTE.encre;
  ctx.beginPath();
  ctx.arc(x, y + t * 0.08, t * 0.13, 0, 7);
  ctx.rect(x - t * 0.055, y + t * 0.08, t * 0.11, t * 0.3);
  ctx.fill();
}

/** Clé de fer ou de laiton. */
function cle(ctx: Ctx, x: number, y: number, l: number, angle: number, teinte: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  dorure(ctx, [{ x: -l * 0.2, y: 0 }, { x: l * 0.5, y: 0 }], teinte, 0.018);
  dorure(ctx, ovale(-l * 0.36, 0, l * 0.16, l * 0.16, 1, 0, 0, 18), teinte, 0.016, true);
  for (const u of [0.32, 0.46]) dorure(ctx, [{ x: l * u, y: 0 }, { x: l * u, y: l * 0.17 }], teinte, 0.016);
  ctx.restore();
}

/** Lingots empilés en croix. */
function lingots(ctx: Ctx, x: number, y: number, l: number, or: string, graine: number): void {
  for (let k = 0; k < 2; k++) for (let i = 0; i < 3; i++) {
    const [u, v, a] = k ? [(i - 1) * l * 0.32, 0, Math.PI / 2] : [0, (i - 1) * l * 0.32, 0];
    const barre = rectangleArrondi(x + u, y + v, l, l * 0.27, 0.01, a);
    ombreContact(ctx, barre, 0.02, 0.5);
    metal(ctx, barre, or, graine + i + k, { ep: 0.015, relief: 0.02 });
  }
}

type Etat = 'ferme' | 'entrouvert' | 'ouvert';

interface Corps {
  x?: number;
  y: number;
  l: number;
  h: number;
  etat: Etat;
  /** Coffre de bois bardé, ou de plaques de fer. */
  fer: boolean;
  bandes: number;
  serrures: number;
  clous?: boolean;
}

/** Coffre vu du dessus : couvercle bombé fermé, glissé en arrière, ou rabattu derrière la caisse pleine de pièces. */
export function coffre(ctx: Ctx, p: Plan, c: Corps, bois: string, moulure: string, ferrures: string, or: string): void {
  const { graine } = p;
  const x = c.x ?? 0;
  const { y, l, h } = c;
  const L = l - 0.07;
  const tole = p.nuance('#666a76', 21, 0.05);
  const couvercle = (cy: number, ch: number, renverse: boolean): void => {
    const forme = rectangleArrondi(x, cy, L, ch, c.fer ? 0.02 : 0.035);
    ombreContact(ctx, forme, 0.05, 0.6);
    if (c.fer) metal(ctx, forme, renverse ? assombrir(tole, 0.3) : tole, graine + 2, { ep: 0.03 });
    else {
      ctx.save();
      tracer(ctx, forme);
      ctx.clip();
      plateau(ctx, x, cy, L, ch, renverse ? 2 : 4, renverse ? assombrir(bois, 0.35) : bois, { graine: graine + 1, usure: p.bati.id === 'brut' ? 0.8 : 0.1 });
      if (p.bati.peinture && !renverse) remplir(ctx, forme, alpha(bois, 0.6));
      ctx.restore();
      if (!renverse) cylindre(ctx, forme, 0.62);
    }
    if (!renverse && !c.fer && (p.bati.ornement > 0 || p.bati.peinture)) borderFini(ctx, p, rectangle(x, cy, L - 0.012, ch - 0.012), 0.05, ferrures);
    // Bandes de métal, d'avant en arrière.
    for (let i = 0; i < c.bandes; i++) {
      const u = c.bandes === 1 ? 0 : (i / (c.bandes - 1) - 0.5) * (L - 0.13);
      ferrure(ctx, x + u, cy, ch, c.fer ? 0.075 : 0.06, { angle: Math.PI / 2, couleur: ferrures, graine: graine + i, rivets: renverse ? 2 : c.fer || c.clous ? 5 : 3 });
    }
    if (c.fer) leLong(rectangle(x, cy, L - 0.05, ch - 0.05), 0.085, (u, v) => rivet(ctx, u, v, 0.0105, eclaircir(tole, 0.2)));
    else if (c.clous) for (let i = 0; i < c.bandes - 1; i++) {
      const u = ((i + 0.5) / (c.bandes - 1) - 0.5) * (L - 0.13);
      for (const [a, b] of [[0, -0.28], [0, 0.28], [-0.05, 0], [0.05, 0]] as const) rivet(ctx, x + u + a, cy + b * ch, 0.013, ferrures);
    }
    contourEncre(ctx, forme, { ep: 0.032, graine });
  };
  // Poignées des petits côtés.
  for (const s of [-1, 1]) dorure(ctx, [{ x: x + s * (L / 2 - 0.01), y: y - 0.07 }, { x: x + s * (l / 2 - 0.012), y: y - 0.055 }, { x: x + s * (l / 2 - 0.012), y: y + 0.055 }, { x: x + s * (L / 2 - 0.01), y: y + 0.07 }], ferrures, 0.02);
  const avant = y + h / 2;
  if (c.etat === 'ferme') couvercle(y - 0.012, h - 0.05, false);
  else {
    // Caisse : bords épais, intérieur sombre, or au ras.
    const [cy, ch] = c.etat === 'ouvert' ? [y + h * 0.155, h * 0.66] : [y - 0.012, h - 0.05];
    const caisse = rectangleArrondi(x, cy, L, ch, 0.018);
    ombreContact(ctx, caisse, 0.05, 0.6);
    if (c.fer) metal(ctx, caisse, tole, graine, { ep: 0.03 });
    else {
      remplir(ctx, caisse, assombrir(bois, 0.4));
      for (const s of [-1, 1]) latte(ctx, x, cy + s * (ch / 2 - 0.024), L, 0.048, moulure, { graine: graine + s, usure: 0.1, ep: 0.018 });
      for (const s of [-1, 1]) latte(ctx, x + s * (L / 2 - 0.024), cy, ch, 0.048, moulure, { angle: Math.PI / 2, graine: graine + 3 + s, usure: 0.1, ep: 0.018 });
    }
    const dedans = rectangle(x, cy, L - 0.1, ch - 0.1);
    remplir(ctx, dedans, '#241a1c');
    const tas = onduler(rectangleArrondi(x, cy + 0.005, L - 0.11, ch - 0.11, 0.06), 0.012, graine);
    monceau(ctx, tas, graine, or);
    ombreInterne(ctx, dedans, 0.06, 0.5);
    contourEncre(ctx, dedans, { ep: 0.02, graine });
    contourEncre(ctx, caisse, { ep: 0.032, graine });
    if (c.etat === 'ouvert') couvercle(y - h * 0.335, h * 0.33, true);
    else couvercle(y - h * 0.2, h * 0.62, false);
  }
  // Moraillons et serrures sur le bord avant.
  for (let i = 0; i < c.serrures; i++) {
    const u = c.serrures === 1 ? 0 : (i / (c.serrures - 1) - 0.5) * (L - 0.36);
    if (c.etat === 'ferme') {
      ferrure(ctx, x + u, avant - 0.07, 0.11, 0.055, { angle: Math.PI / 2, couleur: ferrures, graine: graine + i });
      cadenas(ctx, x + u, avant - 0.05, c.serrures === 1 ? 0.1 : 0.082, i % 2 ? METAUX.fer : ferrures, graine + i);
    } else {
      const plaque = rectangleArrondi(x + u, avant - 0.026, 0.075, 0.046, 0.01);
      metal(ctx, plaque, ferrures, graine + i, { ep: 0.015 });
      remplir(ctx, ovale(x + u, avant - 0.026, 0.009, 0.012, 1, 0, 0, 10), PALETTE.encre);
    }
  }
}

export function potCache(p: Plan) {
  const { l, h, modele, graine } = p;
  const R = Math.min(l, h) / 2;
  const contour = ovale(0, 0, R * 0.96, R * 0.96, graine, 0.05, 0, 34);
  return [
    objetMeuble({ ...p, fiche: { ...p.fiche, hauteur: 0.05 } }, contour, (ctx, env) => {
      const or = metalDe({ ...p, finition: { ...p.finition, metal: METAUX.or, niveau: 5 } }, env, 3);
      // Trou creusé dans le sol, terre rejetée autour.
      const terre = contourDentele(contour, 0.01, graine, 0.04);
      remplir(ctx, terre, '#7d5a3a');
      bomber(ctx, terre, 0.25);
      contourEncre(ctx, terre, { ep: 0.018, graine, couleur: '#4a3222' });
      const [x, y] = [-R * 0.14, R * 0.12];
      const trou = ovale(x, y, R * 0.72, R * 0.7, graine + 1, 0.04, 0, 30);
      remplir(ctx, trou, '#2c1d18');
      const pot = ovale(x, y, R * 0.58, R * 0.58, graine, 0.015, 0, 34);
      remplir(ctx, pot, p.nuance('#bd6a42', 1, 0.09));
      bomber(ctx, pot, 0.5);
      contourEncre(ctx, pot, { ep: 0.02, graine });
      const col = ovale(x, y, R * 0.42, R * 0.42, graine, 0.015, 0, 30);
      monceau(ctx, col, graine, or, 0.02);
      ombreInterne(ctx, col, 0.035, 0.55);
      contourEncre(ctx, col, { ep: 0.018, graine });
      if (modele === 0) {
        // Pierre plate poussée de côté.
        const pierre = ovale(R * 0.36, -R * 0.38, R * 0.58, R * 0.46, graine + 3, 0.09, -0.5, 18);
        ombreContact(ctx, pierre, 0.04, 0.6);
        remplir(ctx, pierre, p.nuance('#a39a8c', 2, 0.08));
        biseau(ctx, pierre, 0.022, 1);
        filet(ctx, [{ x: R * 0.1, y: -R * 0.42 }, { x: R * 0.4, y: -R * 0.3 }, { x: R * 0.62, y: -R * 0.44 }], alpha(PALETTE.encre, 0.5), 0.009);
        contourEncre(ctx, pierre, { ep: 0.022, graine });
      } else {
        // Lame de plancher soulevée, de travers.
        latte(ctx, R * 0.34, -R * 0.42, R * 1.35, R * 0.42, p.nuance('#b98a4c', 2, 0.1), { angle: -0.42, graine, usure: 0.9, ep: 0.022 });
        for (const s of [-1, 1]) rivet(ctx, R * 0.34 + s * Math.cos(0.42) * R * 0.52, -R * 0.42 - s * Math.sin(0.42) * R * 0.52, 0.007, PALETTE.fer);
      }
      piece(ctx, R * 0.62, R * 0.56, 0.021, or, graine);
      piece(ctx, R * 0.4, R * 0.74, 0.02, or, graine + 1);
    }),
  ];
}

export function bourseCuir(p: Plan) {
  const { l, h, modele, graine } = p;
  const { bois, moulure } = boiseries(p, [1, 2], [0.09, 0.07]);
  const contour = rectangleArrondi(0, 0, l, h, 0.04);
  return [
    objetMeuble(p, contour, (ctx, env) => {
      const fer = metalBati(p, env, 2);
      const or = METAUX.or;
      const s = modele ? -1 : 1;
      // Coffret de bois, ouvert ou fermé.
      const [x, y, L, H] = [-s * l * 0.2, 0.01, l * 0.56, h * 0.8];
      const boite = rectangleArrondi(x, y, L, H, 0.012);
      ombreContact(ctx, boite, 0.05, 0.55);
      if (modele) {
        plateau(ctx, x, y, L, H, 2, bois, { graine, usure: 0.4 });
        if (p.bati.ornement > 0) borderFini(ctx, p, rectangle(x, y, L - 0.01, H - 0.01), 0.035, fer);
        cylindre(ctx, boite, 0.4);
        for (const u of [-0.3, 0.3]) ferrure(ctx, x + u * L, y, H, 0.026, { angle: Math.PI / 2, couleur: fer, graine, rivets: 3 });
        rivet(ctx, x, y + H / 2 - 0.018, 0.016, fer);
      } else {
        remplir(ctx, boite, moulure);
        biseau(ctx, boite, 0.014, 1);
        const dedans = rectangle(x, y + H * 0.1, L - 0.045, H * 0.8 - 0.045);
        monceau(ctx, onduler(dedans, 0.004, graine), graine, or, 0.02);
        ombreInterne(ctx, dedans, 0.035, 0.55);
        contourEncre(ctx, dedans, { ep: 0.016, graine });
        latte(ctx, x, y - H * 0.4, L, H * 0.22, bois, { graine, usure: 0.4, ep: 0.018 });
        if (p.bati.ornement > 0) borderFini(ctx, p, rectangle(x, y - H * 0.4, L - 0.008, H * 0.22 - 0.008), 0.02, fer);
      }
      contourEncre(ctx, boite, { ep: 0.024, graine });
      bourse(ctx, s * l * 0.27, h * 0.1, h * 0.3, s * 0.2, p.nuance('#8b5a35', 4, 0.1), graine);
      if (modele) bourse(ctx, -l * 0.02, h * 0.3, h * 0.17, -0.5, p.nuance('#7a3f34', 5, 0.1), graine + 2);
      pieces(ctx, s * l * 0.13, h * 0.36, 0.055, 0.022, 5, graine);
    }),
  ];
}

export function coffreDeBois(p: Plan) {
  const { l, h, modele, fiche } = p;
  const { bois, moulure } = boiseries(p, [1, 2], [0.09, 0.07]);
  const cassette = fiche.id === 'cassette';
  const cloute = fiche.id === 'coffre_cloute';
  const etat: Etat = cassette ? (modele ? 'ouvert' : 'ferme') : (['ferme', 'entrouvert', 'ouvert'] as const)[modele]!;
  const contour = rectangleArrondi(0, 0, l - 0.05, h - 0.02, 0.03);
  return [
    objetMeuble(p, contour, (ctx, env) => {
      coffre(ctx, p, { y: 0, l, h: h - 0.02, etat, fer: false, bandes: cassette ? 2 : cloute ? 4 : 3, serrures: cloute ? 2 : 1, clous: cloute }, bois, moulure, metalBati(p, env, 3), METAUX.or);
      patine(ctx, contour, p, 0.06);
    }),
  ];
}

export function coffreFort(p: Plan) {
  const { l, h, modele, graine, fiche } = p;
  const scelle = fiche.id === 'coffre_fort_scelle';
  const contour = rectangleArrondi(0, 0, l - 0.05, h - 0.03, 0.02);
  const laiton = METAUX.laiton;
  return [
    objetMeuble(p, contour, (ctx) => {
      const or = METAUX.or;
      if (scelle) {
        // Dalle et anneaux scellés aux quatre coins.
        const dalle = rectangleArrondi(0, 0, l, h, 0.03);
        remplir(ctx, dalle, '#8f877c');
        biseau(ctx, dalle, 0.025, 1);
        contourEncre(ctx, dalle, { ep: 0.028, graine });
      }
      const [L, H] = scelle ? [l - 0.13, h - 0.13] : [l, h - 0.02];
      const etat: Etat = scelle ? (modele ? 'ouvert' : 'ferme') : (['ferme', 'entrouvert', 'ouvert'] as const)[modele]!;
      coffre(ctx, p, { y: 0, l: L, h: H, etat, fer: true, bandes: 4, serrures: 3 }, '', '', scelle ? laiton : '#8a8e9a', or);
      if (etat === 'ouvert') {
        if (scelle) for (const s of [-1, 1]) lingots(ctx, s * L * 0.25, H * 0.15, 0.16, or, graine + s);
        else for (const s of [-1, 1]) bourse(ctx, s * L * 0.27, H * 0.17, 0.09, s * 0.3, p.nuance('#8b5a35', 30 + s, 0.1), graine + s);
      }
      if (etat === 'ferme' && !scelle) cle(ctx, L * 0.14, -H * 0.12, 0.2, 0.5, laiton);
      if (scelle) {
        for (const sx of [-1, 1]) for (const sy of [-1, 1]) dorure(ctx, ovale(sx * (l / 2 - 0.045), sy * (h / 2 - 0.045), 0.027, 0.027, 1, 0, 0, 18), '#8a8e9a', 0.015, true);
        if (etat === 'ferme') {
          // Chaînes croisées, cadenas au milieu.
          for (const s of [-1, 1]) {
            const [a, b] = [{ x: -l / 2 + 0.06, y: -s * (h / 2 - 0.06) }, { x: l / 2 - 0.06, y: s * (h / 2 - 0.06) }];
            filet(ctx, [{ x: a.x, y: a.y + 0.02 }, { x: b.x, y: b.y + 0.02 }], alpha(PALETTE.fondOmbre, 0.4), 0.05);
            const n = 22;
            for (let i = 0; i < n; i++) {
              const u = (i + 0.5) / n;
              const maillon = ovale(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u, 0.03, i % 2 ? 0.009 : 0.017, 1, 0, Math.atan2(b.y - a.y, b.x - a.x), 14);
              dorure(ctx, maillon, '#a3a7b2', 0.01, true);
            }
          }
          cadenas(ctx, 0, 0, 0.14, laiton, graine);
        }
      }
      patine(ctx, contour, p, 0.05);
    }),
  ];
}

export function armoireForte(p: Plan) {
  const { l, h, modele, graine } = p;
  const avant = 0.2;
  const [y0, bas] = [-h / 2, h / 2 - avant];
  const corps = rectangleArrondi(0, (y0 + bas) / 2, l, bas - y0, 0.02);
  const tole = p.nuance('#5c606d', 1, 0.05);
  return [
    objetMeuble(p, corps, (ctx, env) => {
      const or = metalDe(p, env, 3);
      if (modele) {
        // Vantaux ouverts : sacs d'or et piles derrière.
        const vide = rectangle(0, bas + 0.05, l - 0.3, 0.2);
        ombreContact(ctx, vide, 0.05, 0.6);
        remplir(ctx, vide, '#2a2026');
        monceau(ctx, onduler(rectangle(0, bas + 0.05, l - 0.34, 0.17), 0.008, graine), graine, or);
        for (const u of [-0.32, -0.1, 0.13, 0.34]) bourse(ctx, u * (l - 0.3), bas + 0.03, 0.08, Math.PI + (hacher(graine, u) - 0.5) * 0.5, p.nuance(u > 0 ? '#8b5a35' : '#7a3f34', 40 + u * 10, 0.1), graine + u * 10);
        for (const s of [-1, 1]) {
          const porte = rectangle(s * (l / 2 - 0.09), bas + 0.075, 0.24, 0.065, s * -1.05);
          ombreContact(ctx, porte, 0.05, 0.55);
          metal(ctx, porte, tole, graine + s, { ep: 0.024 });
          rivet(ctx, s * (l / 2 - 0.06), bas + 0.13, 0.013, or);
        }
      } else {
        for (const s of [-1, 1]) {
          const vantail = rectangle((s * (l - 0.08)) / 4, bas + 0.03, (l - 0.1) / 2, 0.11);
          ombreContact(ctx, vantail, 0.04, 0.55);
          metal(ctx, vantail, eclaircir(tole, 0.06), graine + s, { ep: 0.024 });
          for (const u of [-0.3, 0, 0.3]) rivet(ctx, s * (l - 0.08) * (0.25 + u * 0.4), bas + 0.055, 0.011, or);
        }
        for (const s of [-1, 1]) dorure(ctx, ovale(s * 0.075, bas + 0.1, 0.032, 0.032, 1, 0, 0, 20), or, 0.016, true);
        cadenas(ctx, 0, bas + 0.1, 0.105, or, graine);
      }
      ombreContact(ctx, corps, 0.05, 0.6);
      metal(ctx, corps, tole, graine, { ep: 0.034, relief: 0.03 });
      leLong(rectangle(0, (y0 + bas) / 2, l - 0.05, bas - y0 - 0.05), 0.095, (x, y) => rivet(ctx, x, y, 0.011, or));
      // Ouvrage de fer doré : deux panneaux à rinceaux autour d'un lys.
      for (const s of [-1, 1]) {
        const cx = (s * (l - 0.12)) / 4;
        const cy = (y0 + bas) / 2;
        const cadre = rectangleArrondi(cx, cy, (l - 0.12) / 2 - 0.05, bas - y0 - 0.15, 0.02);
        remplir(ctx, cadre, assombrir(tole, 0.3));
        ombreInterne(ctx, cadre, 0.03, 0.5);
        dorure(ctx, cadre, or, 0.018, true);
        for (const t of [-1, 1]) rinceau(ctx, cx + t * 0.08, cy, cx + t * 0.25, cy, 0.075, 3, or);
        lys(ctx, cx, cy, 0.085, or);
      }
      patine(ctx, corps, p, 0.04);
      contourEncre(ctx, corps, { ep: 0.036, graine });
    }),
  ];
}

export function tresorRoyal(p: Plan) {
  const { l, h, modele, graine } = p;
  const { bois, moulure } = boiseries(p, [1, 2], [0.07, 0.06]);
  const teinte = p.nuance(p.teinte ?? ['#7c1c3f', '#1f3f9e', '#0f6f52'][modele]!, 4, 0.05);
  const contour = rectangle(0, 0, l - 0.08, h - 0.02);
  return [
    objetMeuble({ ...p, fiche: { ...p.fiche, hauteur: 0.35 } }, contour, (ctx, env) => {
      const or = metalDe(p, env, 3);
      const dore = metalBati(p, env, 3);
      const pierres = p.finition.pierres ?? [PIERRES.emeraude, PIERRES.lapis, PIERRES.diamant];
      const s = modele === 1 ? -1 : 1;
      for (const t of [-1, 1]) frange(ctx, { x: t * (l / 2 - 0.045), y: -h / 2 + 0.02 }, { x: t * (l / 2 - 0.045), y: h / 2 - 0.02 }, 0.035, or, t);
      velours(ctx, contour, teinte, graine);
      galonner(ctx, 0, 0, l - 0.12, h - 0.06, 0.075, assombrir(teinte, 0.35), or);
      contourEncre(ctx, contour, { ep: 0.026, graine });
      // L'or déborde du coffre et coule jusque sur le tapis.
      const coulee = onduler(ovale(s * 0.05, h * 0.2, l * 0.36, h * 0.235, graine, 0.12, 0, 48), 0.025, graine, 0.06);
      ombreContact(ctx, coulee, 0.06, 0.6);
      monceau(ctx, coulee, graine + 5, or, 0.026);
      contourEncre(ctx, coulee, { ep: 0.02, graine });
      coffre(ctx, p, { x: s * -0.08, y: -h * 0.17, l: l * 0.6, h: h * 0.56, etat: 'ouvert', fer: false, bandes: 4, serrures: 3, clous: true }, bois, moulure, dore, or);
      const cx = s * -0.08;
      perles(ctx, ovale(cx - 0.25, -h * 0.06, 0.12, 0.055, 1, 0, 0, 30), 0.03, 0.014, '#f6eddc');
      gemme(ctx, cx + 0.04, -h * 0.1, 0.04, pierres[1], dore);
      gemme(ctx, cx + 0.3, -h * 0.05, 0.034, pierres[0], dore);
      coupe(ctx, cx + 0.18, -h * 0.03, 0.06, or, graine);
      couronneSurCoussin(ctx, s * l * 0.36, -h * 0.2, 0.34, ['#27549a', '#7c1c3f', '#7c1c3f'][modele]!, or, pierres, graine);
      plateauDe(ctx, -s * l * 0.385, h * 0.02, 0.13, 0.2, or, graine, () => {
        for (let i = 0; i < 6; i++) gemme(ctx, -s * l * 0.385 + (i % 2 ? 0.045 : -0.045), h * 0.02 + (Math.floor(i / 2) - 1) * 0.105, 0.032, [...pierres, PIERRES.rubis][(i + modele) % 4]!, or);
      });
      for (const [i, [u, v]] of ([[-0.2, 0.24], [0.12, 0.3], [0.3, 0.19], [-0.05, 0.16]] as const).entries()) {
        if (i % 2) coupe(ctx, s * u * l, v * h, 0.062, or, graine + i);
        else gemme(ctx, s * u * l, v * h, 0.045, [pierres[2], PIERRES.rubis][i / 2]!, dore);
      }
      lingots(ctx, s * l * 0.375, h * 0.3, 0.19, or, graine);
      pieces(ctx, -s * l * 0.36, h * 0.36, 0.1, 0.05, 9, graine);
    }),
  ];
}
