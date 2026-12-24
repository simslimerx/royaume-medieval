import { creerAlea, hacher } from '../alea';
import type { ObjetScene, Vec } from '../contrat';
import { contourEncre, remplir, tracer } from '../encre';
import { creerExterieur } from '../exterieur';
import { CADUC, CADUC_DORE, type Cycle, type Feuillage, PERSISTANT, type TeintesFeuillage, creerFeuillage, ombreFeuillage, peindreFeuillage, varierTeintes } from '../exterieur/feuillage';
import { type Lame, axeCourbe, contourLame, lame, peindreLame, teintesDuMoment } from '../exterieur/pinceaux';
import { ovale, rectangle } from '../formes';
import { filet, rondin } from '../meubles/outils';
import { mousser, touffes } from '../nature/outils';
import { PALETTE, alpha, assombrir, eclaircir, melanger, varierDe } from '../palette';
import { ombreContact, ombreVolume, versLumiere } from '../volume';
import { CORDE, type Ctx, bille, borner, copeaux, objet, part, perche, tranche, v } from './outils';

/**
 * L'arbre qu'on abat, du premier coup de hache à la vieille souche. L'arbre couché part de sa souche (0, 0) et tombe
 * vers +x : le jeu le tourne du côté où il est tombé.
 */

interface Essence {
  /** Longueur de l'arbre couché, début de la couronne et rayon de celle-ci (m). */
  long: number;
  couronne: number;
  rayon: number;
  /** Rayon du tronc au pied. */
  tronc: number;
  teintes: TeintesFeuillage;
  cycle: Cycle;
  ecorce: string;
  coeur: string;
  port: 'rond' | 'cone' | 'plateaux';
}
/** Mêmes teintes que l'arbre debout (`src/rendu/exterieur/arbres*.ts`, `pin.ts`). */
const ESSENCES: Readonly<Record<string, Essence>> = {
  chene: { long: 6.4, couronne: 2.3, rayon: 1.85, tronc: 0.34, teintes: { creux: '#0f3a33', base: '#2c7a3a', clair: '#8fc24a' }, cycle: CADUC, ecorce: '#7a5538', coeur: '#dcb37a', port: 'rond' },
  hetre: { long: 6.6, couronne: 2.4, rayon: 1.8, tronc: 0.32, teintes: { creux: '#2d6636', base: '#6fae45', clair: '#cfe67c' }, cycle: CADUC, ecorce: '#8d8376', coeur: '#e6bf90', port: 'rond' },
  bouleau: { long: 6, couronne: 2, rayon: 1.35, tronc: 0.2, teintes: { creux: '#3d6b2f', base: '#86b63c', clair: '#dcea84' }, cycle: CADUC_DORE, ecorce: '#d3cabb', coeur: '#ecd3a4', port: 'rond' },
  sapin: { long: 7, couronne: 0.9, rayon: 1.35, tronc: 0.24, teintes: { creux: '#0a2b2c', base: '#1d5c42', clair: '#5f9f5c' }, cycle: PERSISTANT, ecorce: '#6e4c3a', coeur: '#e8c48a', port: 'cone' },
  pin: { long: 7, couronne: 3.6, rayon: 1.5, tronc: 0.26, teintes: { creux: '#173a34', base: '#3f7350', clair: '#9dbd76' }, cycle: PERSISTANT, ecorce: '#a8633c', coeur: '#ecc083', port: 'plateaux' },
};
/** Arbres sans fiche (fruitiers, saule) : ils tombent comme un petit chêne. */
export const essenceDe = (type: string): Essence => (Object.hasOwn(ESSENCES, type) ? ESSENCES[type]! : ESSENCES.chene!);
export const ESSENCES_ABATTUES = Object.keys(ESSENCES);

/** Pied évasé : des empattements ronds, qui s'enfoncent dans l'herbe. */
function piedDeTronc(r: number, graine: number): Vec[] {
  const nb = 5 + Math.floor(hacher(graine, 61) * 2);
  return Array.from({ length: 60 }, (_, i) => {
    const a = (i / 60) * 6.283;
    const u = Math.cos(a * nb + graine);
    const racine = 0.55 + 0.75 * hacher(graine, Math.round(((a * nb + graine) / 6.283)) % nb, 62);
    const d = r * (0.94 + 0.05 * Math.sin(a * 3 + graine) + 0.3 * racine * Math.max(0, u) ** 1.3);
    return { x: Math.cos(a) * d, y: Math.sin(a) * d };
  });
}

export interface OptionsArbre {
  graine: number;
  modele?: number;
  echelle?: number;
}

/** Arbre debout que l'on entame : le même que sur la carte, sa couronne éclaircie pour voir travailler. `k` 0..1. */
export function creerArbreEntame(type: string, k: number, o: OptionsArbre): ObjetScene[] {
  const debout = creerExterieur(type, 0, 0, 0, { graine: o.graine, modele: o.modele ?? 0 });
  return [
    ...debout.map((q): ObjetScene => (q.couche === 'exterieurHaut' ? (Object.create(q, { opacite: { value: 1 - 0.62 * Math.min(1, k * 4) } }) as ObjetScene) : q)),
    ...creerEntaille(type, k, o.graine),
  ];
}

/** L'entaille seule, sur un tronc vu de dessus : un coin de bois clair qui s'ouvre vers +x, et les copeaux. */
export function creerEntaille(type: string, k: number, graine: number): ObjetScene[] {
  const e = essenceDe(type);
  const r = e.tronc * 1.12;
  const pied = piedDeTronc(r, graine);
  return [objet('exterieurBas', (ctx) => {
    copeaux(ctx, r * 1.7, 0.05, 0.75, Math.round(12 + 52 * k), graine, e.coeur);
    ombreContact(ctx, pied, 0.22, 0.5);
    remplir(ctx, pied, e.ecorce);
    contourEncre(ctx, pied, { ep: 0.04, graine });
    tranche(ctx, 0, 0, r * 0.78, e.ecorce, assombrir(e.ecorce, 0.12), graine);
    const d = r * (0.95 - 1.25 * k);
    const w = r * (0.35 + 0.45 * k);
    const coin = v([r * 1.02, -w], [r * 1.14, 0], [r * 1.02, w], [d, w * 0.2], [d - 0.01, -w * 0.18]);
    remplir(ctx, coin, eclaircir(e.coeur, 0.15));
    remplir(ctx, v([r * 1.02, w], [d, w * 0.2], [d, 0], [r * 1.1, 0.02]), assombrir(e.coeur, 0.22));
    for (let i = 0; i < 4; i++) filet(ctx, v([d + 0.02, (i - 1.5) * w * 0.1], [r, (i - 1.5) * w * 0.5]), alpha(assombrir(e.coeur, 0.5), 0.6), 0.011);
    contourEncre(ctx, coin, { ep: 0.024, graine });
  }, { emprise: 1.7, graine })];
}

/** Tronc effilé couché de x0 à x1, cerné, avec le trait de l'essence. */
function fut(ctx: Ctx, e: Essence, x0: number, x1: number, w0: number, w1: number, graine: number): void {
  const n = 12;
  const w = (t: number): number => (w0 + (w1 - w0) * t) / 2 * (1 + 0.05 * Math.sin(t * 17 + graine));
  const en = (t: number, s: number): Vec => ({ x: x0 + (x1 - x0) * t, y: s * w(t) + Math.sin(t * 3 + graine) * 0.05 });
  const f = [...Array.from({ length: n + 1 }, (_, i) => en(i / n, -1)), ...Array.from({ length: n + 1 }, (_, i) => en(1 - i / n, 1))];
  ombreContact(ctx, f, 0.16, 0.45);
  contourEncre(ctx, f, { ep: 0.07, graine });
  remplir(ctx, f, e.ecorce);
  ctx.save();
  tracer(ctx, f);
  ctx.clip();
  const L = versLumiere(ctx);
  const s = L.y < 0 ? -1 : 1;
  for (const [k, c, a, q] of [[0.62, PALETTE.fondOmbre, 0.42, 0.62], [0.3, PALETTE.fondOmbre, 0.16, 0.8], [-0.42, PALETTE.jour, 0.3, 0.34]] as const) {
    filet(ctx, Array.from({ length: n + 1 }, (_, i) => en(i / n, k * -s)), alpha(c, a), w0 * q * 0.5);
  }
  ctx.beginPath();
  const claire = e.ecorce === '#d3cabb';
  for (let i = 0; i < (x1 - x0) * 26; i++) {
    const t = hacher(graine, i, 1);
    const p = en(t, (hacher(graine, i, 2) - 0.5) * 1.8);
    const l = 0.05 + 0.12 * hacher(graine, i, 3);
    // Le bouleau porte des lenticelles en travers ; les autres, des crevasses en long.
    ctx.moveTo(p.x, p.y);
    if (claire) ctx.lineTo(p.x + 0.01, p.y + l * 0.55);
    else ctx.quadraticCurveTo(p.x + l / 2, p.y + (hacher(i, 4) - 0.5) * 0.03, p.x + l, p.y);
  }
  ctx.strokeStyle = alpha(assombrir(e.ecorce, 0.72), claire ? 0.75 : 0.55);
  ctx.lineWidth = claire ? 0.022 : 0.014;
  ctx.stroke();
  ctx.restore();
  // Coupe fraîche, au pied.
  const bout = ovale(x0, en(0, 0).y, w0 * 0.17, w0 * 0.47, graine, 0.04, 0, 16);
  remplir(ctx, bout, e.coeur);
  filet(ctx, ovale(x0, en(0, 0).y, w0 * 0.09, w0 * 0.25, graine, 0.05, 0, 12), alpha(assombrir(e.coeur, 0.5), 0.8), 0.012, true);
  contourEncre(ctx, bout, { ep: 0.028, graine });
}

/** Demi-largeur du fût à l'abscisse x. */
const grosseur = (e: Essence, x: number): number => e.tronc * 2 * (1 - 0.72 * (x / e.long));

/**
 * Arbre à terre. `ebranche` 0..1 : houppier retiré à mesure ; `debite` 0..1 : fût scié en billes, de la pointe au pied.
 * La souche se pose à part (`creerSouche`), au même point.
 */
export function creerArbreCouche(type: string, o: OptionsArbre & { ebranche?: number; debite?: number }): ObjetScene[] {
  const e = essenceDe(type);
  const { graine } = o;
  const [nu, scie] = [borner(o.ebranche ?? 0), borner(o.debite ?? 0)];
  const alea = creerAlea(graine + 0.7);
  const depart = e.tronc + 0.25;
  const teintes = varierTeintes(e.teintes, graine, 0.07);
  // ── Houppier ──
  const C = { x: (e.couronne + e.long) / 2 + 0.35, y: 0 };
  const long = (e.long - e.couronne) / 2;
  let f: Feuillage | null = null;
  const rameaux: { l: Lame; rang: number }[] = [];
  const membres: Vec[][] = [];
  if (e.port !== 'cone') {
    const plan = e.port === 'rond'
      ? [[-0.62, -0.52, 0.66], [-0.55, 0.56, 0.62], [0.02, -0.5, 0.78], [0.05, 0.5, 0.76], [0.55, 0.02, 0.8], [-0.2, 0, 0.7], [0.85, -0.42, 0.5], [0.88, 0.4, 0.46]]
      : [[-0.8, -0.62, 0.42], [-0.35, 0.62, 0.46], [0.1, -0.55, 0.5], [0.42, 0.42, 0.48], [0.8, -0.1, 0.5]];
    const garde = Math.ceil(plan.length * (1 - nu));
    const domes = plan.slice(0, garde).map(([x, y, r], i) => ({ x: x! * long + alea.entre(-0.1, 0.1), y: y! * e.rayon * 0.72, r: r! * e.rayon * 0.72, h: i * 0.06 }));
    plan.forEach(([x, y]) => {
      const p = { x: C.x + x! * long, y: y! * e.rayon * 0.72 };
      const a = { x: Math.max(e.couronne * 0.8, p.x - 0.9), y: 0 };
      membres.push([a, { x: (a.x + p.x) / 2 + 0.1, y: p.y * 0.35 }, p]);
    });
    if (domes.length) {
      f = creerFeuillage(domes, graine, { dent: e.rayon * 0.075, cycle: e.cycle });
      // Le cœur sombre commun masquerait le fût : chaque masse garde le sien.
      if (f.fond.length > domes.length) f.fond.pop();
      f.ecorce = e.ecorce;
    }
  } else {
    const n = 26;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const x = e.couronne + (e.long - e.couronne) * t;
      for (const s of [-1, 1]) {
        const l = e.rayon * (1 - t * 0.86) * alea.entre(0.82, 1.12);
        rameaux.push({ rang: 1 - t, l: lame(axeCourbe(x, s * grosseur(e, x) * 0.2, s * (1.15 - 0.45 * t) + alea.entre(-0.12, 0.12), l, -s * 0.35, 6), l * 0.36, (u) => 1 - 0.72 * u, 6) });
      }
    }
  }
  // ── Billes ──
  const nb = Math.round((e.long * 0.72 - depart) / 1.05);
  const utile = e.long * 0.72;
  const sciees = Math.round(scie * nb);
  const l1 = (utile - depart) / nb;
  const reste = nb - sciees;
  const pieds = [rectangle((depart + utile) / 2, 0, utile - depart, e.tronc * 1.6)];
  const corps = objet('exterieurBas', (ctx, env) => {
    if (nu < 1) for (const m of membres) perche(ctx, m, e.tronc * 0.42, e.ecorce);
    if (reste > 0) fut(ctx, e, depart, sciees ? depart + reste * l1 : nu >= 1 ? utile : e.long, e.tronc * 2, grosseur(e, sciees ? depart + reste * l1 : nu >= 1 ? utile : e.long), graine);
    for (let i = reste; i < nb; i++) {
      const x = depart + (i + 0.5) * l1;
      bille(ctx, x + (i - reste) * 0.09, (hacher(graine, i, 5) - 0.5) * 0.22, l1 * 0.94, grosseur(e, x) * 0.98, e.ecorce, e.coeur, graine + i, (hacher(graine, i, 6) - 0.5) * 0.24);
    }
    if (sciees) copeaux(ctx, depart + reste * l1 + 0.1, 0, 0.5, 30, graine + 3, e.coeur);
    // Moignons des branches coupées, en clair.
    if (nu > 0) for (let i = 0; i < 9; i++) {
      const x = e.couronne * 0.8 + (utile - e.couronne * 0.8) * ((i + 0.4) / 9);
      if (x > depart + reste * l1 || hacher(graine, i, 8) > nu * 1.6) continue;
      const y = (i % 2 ? 1 : -1) * grosseur(e, x) * 0.4;
      tranche(ctx, x, y, e.tronc * (0.2 + 0.12 * hacher(graine, i, 9)), e.ecorce, e.coeur, graine + i);
    }
    if (rameaux.length && nu < 1) {
      const L = versLumiere(ctx);
      const t = teintesDuMoment(teintes, env, graine, PERSISTANT);
      const encre = assombrir(t.creux, 0.55);
      for (const { l } of [...rameaux].reverse().filter((q) => q.rang > nu)) {
        filet(ctx, contourLame(l), encre, 0.05, true);
        const k = Math.sin(l.angle) * L.y + Math.cos(l.angle) * L.x;
        peindreLame(ctx, l, melanger(t.base, t.clair, 0.3 + 0.45 * k + 0.3 * hacher(graine, l.angle, 15)), melanger(t.creux, t.base, 0.5 + 0.2 * k), encre, 0, L);
      }
    }
  }, { emprise: { x0: -1, y0: -e.rayon * 1.6, x1: e.long + 1.6, y1: e.rayon * 1.6 }, graine, ombre(ctx, env) {
    for (const p of pieds) ombreVolume(ctx, p, e.tronc * 1.5, env);
    if (rameaux.length && nu < 1) for (const { l, rang } of rameaux) if (rang > nu) ombreVolume(ctx, contourLame(l), 0.45, env);
  } });
  const res: ObjetScene[] = [corps];
  if (f) {
    const feuillage = f;
    const dans = (ctx: Ctx, g: () => void): void => {
      ctx.save();
      ctx.translate(C.x, C.y);
      g();
      ctx.restore();
    };
    res.push({
      couche: 'exterieurBas',
      dessiner: (ctx, env) => dans(ctx, () => peindreFeuillage(ctx, env, feuillage, teintes, { ep: 0.045 })),
      dessinerOmbre: (ctx, env) => dans(ctx, () => ombreFeuillage(ctx, feuillage, 0, e.rayon * 0.9, env)),
    });
  }
  return res;
}

/** Souche. `age` 0 = coupée du jour, 1 = grise, fendue, moussue, avec ses rejets. */
export function creerSouche(type: string, age: number, graine: number): ObjetScene[] {
  const e = essenceDe(type);
  const a = borner(age);
  const r = e.tronc * 1.1;
  const pied = piedDeTronc(r * 1.05, graine);
  const gris = '#8f867a';
  return [objet('exterieurBas', (ctx, env) => {
    if (a < 0.7) copeaux(ctx, 0.15, 0.1, r * 3, Math.round(46 * (1 - a / 0.7)), graine, melanger(e.coeur, gris, a));
    ombreContact(ctx, pied, 0.14, 0.4);
    remplir(ctx, pied, melanger(e.ecorce, gris, a * 0.45));
    for (let i = 0; i < 12; i++) {
      const t = (i / 12) * 6.283 + graine;
      filet(ctx, v([Math.cos(t) * r * 0.75, Math.sin(t) * r * 0.75], [Math.cos(t + 0.08) * r * 1.05, Math.sin(t + 0.08) * r * 1.05]), alpha(PALETTE.encre, 0.5), 0.016);
    }
    contourEncre(ctx, pied, { ep: 0.045, graine });
    tranche(ctx, 0, 0, r * 0.8, melanger(e.ecorce, gris, a * 0.5), melanger(e.coeur, gris, a * 0.8), graine, a);
    if (a < 0.4) {
      // Charnière : l'arbre a arraché quelques échardes en tombant.
      for (let i = 0; i < 5; i++) filet(ctx, v([r * 0.1 + i * 0.012, -r * 0.4 + i * r * 0.2], [r * 0.2 + i * 0.02, -r * 0.42 + i * r * 0.21]), eclaircir(e.coeur, 0.4), 0.03);
    }
    if (a > 0.25) {
      const k = part(0.25, 1, a);
      mousser(ctx, Array.from({ length: 9 }, (_, i) => ({ x: Math.cos(i * 0.5 + graine) * r * 0.95, y: Math.sin(i * 0.5 + graine) * r * 0.95, r: 0.13 * k * (0.5 + hacher(graine, i)) })), graine, env.climat);
      for (let i = 0; i < 6 * k; i++) {
        // Petits champignons en étagère.
        const t = graine + 3 + i * 0.35;
        const p = ovale(Math.cos(t) * r * 1.08, Math.sin(t) * r * 1.08, 0.055, 0.04, i, 0.05, t + 1.57, 10);
        remplir(ctx, p, i % 2 ? '#d8a868' : '#e7cfa0');
        contourEncre(ctx, p, { ep: 0.016, graine: i });
      }
    }
    if (a > 0.6) touffes(ctx, v([r * 0.9, r * 0.6], [-r * 0.8, r * 0.7], [r * 0.3, -r * 1.05]), 0.2 * part(0.6, 1, a) + 0.05, graine, env.climat, '#6fa03c');
  }, { emprise: Math.max(1.1, r * 3.3), graine, ombre: (ctx, env) => ombreVolume(ctx, pied, 0.35, env) })];
}

/** Un fagot lié de deux cordes, centré sur (0, 0) et couché selon x. `k` : son numéro dans le tas. */
export function fagot(ctx: Ctx, graine: number, k = 0, ecorce: string = PALETTE.bois): void {
  ombreContact(ctx, rectangle(0, 0, 1, 0.3), 0.08, 0.45);
  for (let i = 0; i < 9; i++) {
    const w = (i - 4) * 0.036;
    const l = 0.5 + 0.1 * hacher(graine, k, i);
    const c = varierDe(ecorce, hacher(graine, k, i, 1), hacher(graine, k, i, 2), 0.24);
    perche(ctx, v([-l, w * 1.5 + (hacher(i, k, 3) - 0.5) * 0.03], [0, w], [l, w * 1.6 + (hacher(i, k, 4) - 0.5) * 0.05]), 0.036, c);
    if (i % 3 === 0) perche(ctx, v([l * 0.6, w * 1.3], [l * 0.95, w * 1.6 + (i > 4 ? 0.12 : -0.12)]), 0.02, c);
  }
  for (const u of [-0.2, 0.2]) {
    filet(ctx, v([u, -0.17], [u + 0.015, 0], [u, 0.17]), PALETTE.encre, 0.05);
    filet(ctx, v([u, -0.17], [u + 0.015, 0], [u, 0.17]), CORDE, 0.028);
  }
}

/** Fagots liés, couchés côte à côte (1 à 5). */
export function creerFagots(nb: number, graine: number, ecorce: string = PALETTE.bois): ObjetScene[] {
  const poses = [[0, 0], [0.04, 0.36], [-0.05, -0.36], [0.02, 0.17], [-0.02, -0.18]] as const;
  const n = Math.max(1, Math.min(5, Math.round(nb)));
  return [objet('exterieurBas', (ctx) => poses.slice(0, n).forEach(([x, y], k) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((hacher(graine, k) - 0.5) * 0.14);
    fagot(ctx, graine, k, ecorce);
    ctx.restore();
  }), { emprise: 0.95, graine, ombre: (ctx, env) => ombreVolume(ctx, rectangle(0, 0, 1, 0.25 + 0.14 * n), 0.28, env) })];
}

/** Branchages laissés par l'ébranchage. `plein` 0..1. */
export function creerBranchages(type: string, plein: number, graine: number): ObjetScene[] {
  const e = essenceDe(type);
  const n = Math.round(16 * borner(plein));
  if (!n) return [];
  const teintes = varierTeintes(e.teintes, graine, 0.08);
  const branches = Array.from({ length: n }, (_, i) => {
    const a = hacher(graine, i, 1) * 6.283;
    const l = 0.75 + 0.6 * hacher(graine, i, 2);
    const axe = axeCourbe((hacher(graine, i, 3) - 0.5) * 1.1 - Math.cos(a) * l * 0.5, (hacher(graine, i, 4) - 0.5) * 0.8 - Math.sin(a) * l * 0.5, a, l, hacher(graine, i, 5) - 0.5, 6);
    return { axe, feuilles: axe.slice(2).flatMap((p, k) => [-1, 1].map((s) => lame(axeCourbe(p.x, p.y, a + s * 0.8, 0.2 + 0.1 * hacher(i, k, s), s * 0.3, 4), 0.13))) };
  });
  return [objet('exterieurBas', (ctx, env) => {
    const L = versLumiere(ctx);
    const t = teintesDuMoment(teintes, env, graine, e.cycle);
    const nus = (env.climat?.poids.hiver ?? 0) > 0.5 && e.cycle !== PERSISTANT;
    for (const [i, b] of branches.entries()) {
      perche(ctx, b.axe, 0.045, e.ecorce);
      if (!nus) for (const q of b.feuilles) peindreLame(ctx, q, melanger(t.base, t.clair, 0.2 + 0.4 * hacher(i, q.angle)), melanger(t.creux, t.base, 0.6), assombrir(t.creux, 0.5), 0.014, L);
    }
  }, { emprise: 1.6, graine, neige: { force: 0.8 }, ombre: (ctx, env) => ombreVolume(ctx, ovale(0, 0, 0.8, 0.6, graine, 0.1), 0.35, env) })];
}

/** Bûches fendues rangées en stère, sous deux piquets. */
export function creerStere(plein: number, graine: number, type = 'chene'): ObjetScene[] {
  const e = essenceDe(type);
  const cols = Math.max(1, Math.round(11 * borner(plein)));
  const l = cols * 0.165;
  return [objet('exterieurBas', (ctx) => {
    for (const y of [-0.34, 0.34]) perche(ctx, v([-0.95, y], [0.95, y]), 0.07, assombrir(e.ecorce, 0.2));
    for (let i = 0; i < cols; i++) {
      const x = -0.86 + i * 0.165;
      const c = varierDe(hacher(graine, i) < 0.5 ? e.ecorce : melanger(e.coeur, e.ecorce, 0.2), hacher(graine, i, 1), hacher(graine, i, 2), 0.16);
      ombreContact(ctx, rectangle(x, 0, 0.15, 0.95), 0.03, 0.35);
      rondin(ctx, x, (hacher(graine, i, 3) - 0.5) * 0.06, 0.95, 0.155, c, { angle: Math.PI / 2 + (hacher(graine, i, 4) - 0.5) * 0.05, graine: graine + i });
    }
    for (const x of [-1, 0.96]) perche(ctx, v([x, -0.36], [x + 0.01, -0.33]), 0.08, e.ecorce);
  }, { emprise: 1.3, graine, ombre: (ctx, env) => ombreVolume(ctx, rectangle(-0.94 + l / 2, 0, l, 0.9), 0.85, env) })];
}
