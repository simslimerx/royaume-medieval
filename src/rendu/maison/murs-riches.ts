import type { MateriauMur } from '../../donnees/materiaux';
import { hacher } from '../alea';
import type { Env, Vec } from '../contrat';
import { TRAIT, contourEncre, ligneEncre, petitsTraits, polyligneEncre, remplir } from '../encre';
import { contourDentele, ovale, rectangle, rectangleArrondi } from '../formes';
import { eclatMetal } from '../metaux';
import { PALETTE, alpha, assombrir, eclaircir, varierDe } from '../palette';
import { planches, voilePeint } from '../textures';
import { biseau, bomber, ombreContact, versLumiere } from '../volume';
import { dallePolie, dansRepere, fond, veiner } from './textures-riches';

type Ctx = CanvasRenderingContext2D;
type Texture = MateriauMur['texture'];

const MACONNES: readonly Texture[] = ['blocs', 'brique', 'taille', 'marbre'];
/** Mur bâti (pierre, brique, marbre), à l'inverse du bois, du torchis et des colombages. */
export const estMaconne = (texture: Texture | undefined): boolean => !!texture && MACONNES.includes(texture);
/** Pierre des appuis, jambages et chaînages qui vont avec ce mur. */
export const teinteTaille = (m: MateriauMur): string => m.teinteChainage ?? m.teinte;

/** Torchis nu : terre et paille, bord bosselé, et le clayonnage qui réapparaît là où l'enduit est tombé. */
function terre(ctx: Ctx, poly: readonly Vec[], l: number, e: number, m: MateriauMur, graine: number): void {
  // Pointes d'onglet rognées : le rondin d'angle les couvre.
  const bosse = contourDentele(poly.map((p) => ({ x: Math.max(-0.06, Math.min(l + 0.06, p.x)), y: p.y })), 0.05, graine, 0.17);
  remplir(ctx, bosse, m.teinte);
  voilePeint(ctx, bosse, { graine, force: 0.5, taille: 1.5, sombre: assombrir(PALETTE.terre, 0.25), clair: eclaircir(m.teinte, 0.5) });
  petitsTraits(ctx, bosse, { graine, densite: 38, longueur: 0.15, desordre: 1.3, ep: 0.018, couleur: PALETTE.paille, opacite: 0.85 });
  petitsTraits(ctx, bosse, { graine: graine + 1, densite: 22, longueur: 0.12, desordre: 1.5, ep: 0.014, couleur: PALETTE.encreDouce, opacite: 0.45 });
  biseau(ctx, bosse, e * 0.26, 0.8);
  const nb = Math.floor(l / 1.5 + hacher(graine, 1) * 0.8);
  for (let i = 0; i < nb; i++) {
    const x = ((i + 0.25 + 0.5 * hacher(i, graine, 2)) / nb) * l;
    const r = 0.17 + 0.12 * hacher(i, graine, 3);
    if (x < 0.4 || x > l - 0.4) continue;
    const trou = ovale(x, e * 0.5, r, e * 0.31, graine + i, 0.22);
    remplir(ctx, trou, assombrir(PALETTE.terre, 0.62));
    ctx.save();
    ctx.beginPath();
    trou.forEach((p) => ctx.lineTo(p.x, p.y));
    ctx.clip();
    // Baguettes qui passent devant puis derrière les pieux.
    for (const k of [-1, 0, 1]) {
      const ondule = Array.from({ length: 9 }, (_, q) => ({ x: x - r + (q * r) / 4, y: e * 0.5 + k * 0.066 + (((q + k) & 1) ? 0.018 : -0.018) }));
      polyligneEncre(ctx, ondule, { ep: 0.056, graine: graine + k });
      polyligneEncre(ctx, ondule, { ep: 0.032, graine: graine + k, couleur: PALETTE.boisClair });
    }
    ctx.restore();
    contourEncre(ctx, trou, { ep: TRAIT.fin * 0.9, graine: graine + i });
  }
  contourEncre(ctx, bosse, { ep: TRAIT.moyen * 1.1, graine });
}

/** Colombages : hourdis clair entre des poteaux ; une écharpe en biais dans chaque travée, un coup à droite, un coup à gauche. */
function colombages(ctx: Ctx, poly: readonly Vec[], l: number, e: number, m: MateriauMur, graine: number): void {
  remplir(ctx, poly, m.teinte);
  voilePeint(ctx, poly, { graine, force: 0.34 + m.usure * 0.2, taille: 1.6, sombre: PALETTE.terre });
  const piece = (q: Vec[], g: number): void => {
    remplir(ctx, q, varierDe(m.poteau.teinte, hacher(g, 1), hacher(g, 2), 0.12));
    biseau(ctx, q, 0.028, 0.8);
    contourEncre(ctx, q, { ep: TRAIT.fin, graine: g });
  };
  const n = Math.max(1, Math.round(l / m.longueur));
  const T = l / n;
  const large = Math.min(0.13, e * 0.5);
  for (let i = 0; i < n && T >= 0.4; i++) {
    const s = i & 1 ? -1 : 1;
    const x = (i + 0.5) * T;
    const d = T * 0.27;
    const k = large * 0.42;
    piece([{ x: x - s * d - k, y: 0 }, { x: x - s * d + k, y: 0 }, { x: x + s * d + k, y: e }, { x: x + s * d - k, y: e }], graine + i * 5);
  }
  for (let i = 0; i <= n; i++) piece(rectangle(i * T, e / 2, large, e), graine + i * 5 + 2);
}

/** Briques en appareil régulier, à joints clairs. */
function briques(ctx: Ctx, poly: readonly Vec[], l: number, e: number, m: MateriauMur, graine: number): void {
  const rangs = Math.max(1, Math.round(e / 0.13));
  const h = e / rangs;
  dansRepere(ctx, poly, { x: 0, y: 0 }, 0, (b, px) => {
    const L = versLumiere(ctx);
    const j = Math.max(0.018, 0.7 / px);
    fond(ctx, b, m.teinteJoint ?? PALETTE.pierreClaire);
    const n = Math.max(1, Math.round(l / m.longueur));
    const T = l / n;
    for (let r = 0; r < rangs; r++) {
      for (let i = -2; i <= n + 1; i++) {
        const x = (i + (r & 1) * 0.5) * T;
        const v = hacher(i, r, graine, 1);
        const c = varierDe(v > 0.88 ? assombrir(m.teinte, 0.28) : v < 0.1 ? eclaircir(m.teinte, 0.18) : m.teinte, v, hacher(i, r, graine, 2), 0.13);
        dallePolie(ctx, rectangle(x + T / 2, (r + 0.5) * h, T - j, h - j), c, L, px, 0.7);
      }
    }
  });
  voilePeint(ctx, poly, { graine, force: 0.2 + m.usure * 0.12, taille: 2.4 });
}

/** Grands blocs bien ajustés, avec un liseré ciselé (pierre) ou des veines (marbre). */
function appareil(ctx: Ctx, poly: readonly Vec[], l: number, e: number, m: MateriauMur, graine: number): void {
  const n = Math.max(1, Math.round(l / m.longueur));
  const T = l / n;
  dansRepere(ctx, poly, { x: 0, y: 0 }, 0, (b, px) => {
    const L = versLumiere(ctx);
    fond(ctx, b, assombrir(m.teinte, 0.62));
    const blocs: Vec[][] = [];
    // Un bloc de plus à chaque bout : l'onglet d'un angle dépasse du mur.
    for (let i = -1; i <= n; i++) {
      const q = rectangle((i + 0.5) * T, e / 2, T - 0.026, e);
      dallePolie(ctx, q, varierDe(m.teinte, hacher(i, graine, 1), hacher(i, graine, 2), 0.07), L, px);
      blocs.push(q);
      if (m.texture !== 'taille' || px < 22) continue;
      remplir(ctx, rectangle((i + 0.5) * T, e / 2, T - 0.15, e * 0.5), varierDe(eclaircir(m.teinte, 0.24), hacher(i, graine, 3), 0.5, 0.05));
      ctx.strokeStyle = alpha(assombrir(m.teinte, 0.6), 0.6);
      ctx.lineWidth = Math.max(TRAIT.detail, 0.6 / px);
      ctx.stroke();
    }
    if (m.teinteVeine) veiner(ctx, blocs, m.teinteVeine, graine, px);
  });
  voilePeint(ctx, poly, { graine, force: 0.13 + m.usure * 0.12, taille: 2.6 });
  const { filet } = m;
  if (!filet) return;
  // Filet de métal incrusté au milieu du mur.
  dansRepere(ctx, poly, { x: 0, y: 0 }, 0, (b, px) => {
    for (const [h, c, d] of [[0.062, assombrir(filet, 0.62), 0], [0.036, filet, 0], [0.014, eclaircir(filet, 0.6), -0.008]] as const) {
      const hh = Math.max(h, (h * 26) / px);
      ctx.fillStyle = c;
      ctx.fillRect(b.x0, e / 2 - hh / 2 + d, b.x1 - b.x0, hh);
    }
  });
}

/** Le même mur, ses filets et bagues d'or avivés pour la nuit, sans reflet : ils sont déjà dans la lueur des pièces. Le jour, ou sans or, rend `m` tel quel. */
export const murDeNuit = (m: MateriauMur, env: Env): MateriauMur => (m.filet && (env.nuit > 0.004 || env.metal) ? { ...m, filet: eclatMetal(m.filet, env, 0.6) } : m);

/** Corps d'un mur ajouté, dans le repère du morceau (x : 0..l, y : 0..e). Renvoie faux pour les murs d'origine. */
export function corpsRiche(ctx: Ctx, poly: readonly Vec[], l: number, e: number, m: MateriauMur, cloison: boolean, graine: number): boolean {
  const mat = cloison ? { ...m, teinte: m.teinteCloison, filet: undefined } : m;
  switch (cloison ? m.cloison : m.texture) {
    case 'terre': terre(ctx, poly, l, e, mat, graine); return true;
    case 'colombages': colombages(ctx, poly, l, e, mat, graine); return true;
    case 'brique': briques(ctx, poly, l, e, mat, graine); return true;
    case 'taille':
    case 'marbre': appareil(ctx, poly, l, e, mat, graine); return true;
    default: return false;
  }
}

/** Le torchis porte déjà son propre contour bosselé. */
export const contourPropre = (m: MateriauMur, cloison: boolean): boolean => (cloison ? m.cloison : m.texture) === 'terre';

/** Chaînage : à chaque angle, deux gros blocs clairs qui débordent du mur, un long puis un court. */
export function chainage(ctx: Ctx, m: MateriauMur, l: number, bouts: readonly [boolean, boolean], graine: number): void {
  if (!m.teinteChainage || l < 1) return;
  // Un mur court n'en garde qu'un : il faut voir le mur entre les deux angles.
  const blocs = ([[0.34, 0.1], [0.24, 0.05]] as const).slice(0, l < 2.6 ? 1 : 2);
  bouts.forEach((oui, k) => {
    if (!oui) return;
    let x = m.poteau.taille * 0.4;
    blocs.forEach(([long, saillie], i) => {
      const cx = x + long / 2;
      const q = rectangleArrondi(k ? l - cx : cx, 0, long, m.epaisseur + saillie, 0.025);
      ombreContact(ctx, q, 0.05, 0.25);
      remplir(ctx, q, varierDe(m.teinteChainage!, hacher(graine, k, i), 0.5, 0.06));
      biseau(ctx, q, 0.05, 0.9);
      contourEncre(ctx, q, { ep: TRAIT.moyen * 0.9, graine: graine + k * 3 + i });
      x += long;
    });
  });
}

/** Rondin brut, dé de pierre mouluré ou pilastre de marbre à bague dorée, vus du dessus. */
export function poteauRiche(ctx: Ctx, p: Vec, angle: number, t: number, m: MateriauMur, graine: number): void {
  const c = varierDe(m.poteau.teinte, hacher(graine, 2), hacher(graine, 3), 0.05);
  const encre = assombrir(c, 0.68);
  const rond = (r: number, irregularite = 0.015): Vec[] => ovale(0, 0, t * r, t * r, graine, irregularite, 0, 28);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(angle);
  if (m.poteau.style === 'rondin') {
    const tronc = rond(0.52, 0.09);
    ombreContact(ctx, tronc, 0.07, 0.35);
    remplir(ctx, tronc, assombrir(c, 0.3));
    biseau(ctx, tronc, t * 0.1, 0.9);
    remplir(ctx, rond(0.4, 0.07), eclaircir(c, 0.16));
    for (const r of [0.3, 0.2, 0.1]) contourEncre(ctx, rond(r, 0.08), { ep: TRAIT.detail, graine, couleur: alpha(encre, 0.75) });
    ligneEncre(ctx, { x: 0, y: 0 }, { x: t * 0.36, y: t * 0.12 }, { ep: TRAIT.detail * 1.4, graine });
    contourEncre(ctx, tronc, { ep: TRAIT.moyen * 1.1, graine });
    ctx.restore();
    return;
  }
  const socle = rectangleArrondi(0, 0, t, t, 0.02);
  ombreContact(ctx, socle, 0.07, 0.35);
  remplir(ctx, socle, c);
  if (m.teinteVeine) veiner(ctx, [rectangle(0, 0, t, t)], m.teinteVeine, graine, 60, 0.8);
  biseau(ctx, socle, t * 0.13, 1);
  if (m.poteau.style === 'pilastre') {
    // Colonne : tore, bague de métal, fût poli.
    remplir(ctx, rond(0.42), assombrir(c, 0.18));
    contourEncre(ctx, rond(0.42), { ep: TRAIT.fin * 0.8, graine, couleur: encre });
    if (m.filet) {
      remplir(ctx, rond(0.36), m.filet);
      bomber(ctx, rond(0.36), 0.6);
    }
    contourEncre(ctx, rond(0.29), { ep: TRAIT.fin * 0.8, graine: graine + 1, couleur: encre });
    remplir(ctx, rond(0.27), eclaircir(c, 0.3));
    bomber(ctx, rond(0.27), 0.45);
  } else if (m.poteau.style === 'moulure') {
    // Moulure en retrait, puis dé central en pointe de diamant.
    const creux = rectangle(0, 0, t * 0.68, t * 0.68);
    remplir(ctx, creux, assombrir(c, 0.26));
    contourEncre(ctx, creux, { ep: TRAIT.detail * 1.3, graine, couleur: encre });
    const L = versLumiere(ctx);
    const cote = t * 0.54;
    const de = rectangle(0, 0, cote, cote);
    de.forEach((a, i) => {
      const b = de[(i + 1) % 4]!;
      const f = ((b.y - a.y) * L.x - (b.x - a.x) * L.y) / cote;
      remplir(ctx, [a, b, { x: 0, y: 0 }], f > 0 ? eclaircir(c, 0.55 * f) : assombrir(c, -0.38 * f));
    });
    contourEncre(ctx, de, { ep: TRAIT.detail * 1.2, graine, couleur: encre });
    for (const q of de) ligneEncre(ctx, { x: 0, y: 0 }, q, { ep: TRAIT.detail * 0.8, graine, couleur: alpha(encre, 0.6) });
  } else {
    // Simple bloc de chaînage au dessus aplani.
    const dessus = rectangleArrondi(0, 0, t * 0.7, t * 0.7, 0.03);
    remplir(ctx, dessus, eclaircir(c, 0.25));
    contourEncre(ctx, dessus, { ep: TRAIT.detail, graine, couleur: alpha(encre, 0.55) });
  }
  contourEncre(ctx, socle, { ep: TRAIT.moyen * 1.15, graine });
  ctx.restore();
}

/** Montant de porte accordé au mur : pierre ou marbre dans les nouveaux murs bâtis, sinon bois (dessin d'origine). */
export function peindreMontant(ctx: Ctx, forme: readonly Vec[], m: MateriauMur, largeur: number, graine: number): void {
  if (estMaconne(m.texture) && m.texture !== 'blocs') remplir(ctx, forme, varierDe(eclaircir(teinteTaille(m), 0.12), hacher(graine, 8), 0.5, 0.05));
  else planches(ctx, forme, { graine, angle: Math.PI / 2, teinte: m.poteau.teinte, largeur, longueur: 4 });
}

/** Passage sans porte dans un mur bâti : un rang de claveaux le long de chaque face, et le seuil qui se voit entre les deux. */
export function arche(ctx: Ctx, m: MateriauMur, s: number, l: number, e: number, graine: number): void {
  const n = 2 * Math.round(l / 0.44) + 1;
  const h = Math.min(0.13, e * 0.3);
  const teinte = eclaircir(teinteTaille(m), 0.12);
  for (const c of [-1, 1]) {
    const y = c * (e / 2 - h / 2 + 0.015);
    ombreContact(ctx, rectangle(s, y, l, h), 0.07, 0.4);
    for (let i = 0; i < n; i++) {
      const x = s - l / 2 + ((i + 0.5) * l) / n;
      // La clé, au milieu, dépasse un peu.
      const cle = i === (n - 1) / 2;
      const q = rectangle(x, y + (cle ? c * 0.02 : 0), l / n - 0.008, h + (cle ? 0.05 : 0));
      remplir(ctx, q, varierDe(cle ? eclaircir(teinte, 0.2) : teinte, hacher(i, graine, 91), hacher(i, graine, 92), 0.09));
      biseau(ctx, q, 0.025, 0.8);
      contourEncre(ctx, q, { ep: TRAIT.fin, graine: graine + i });
    }
  }
}
