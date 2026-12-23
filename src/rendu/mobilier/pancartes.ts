import { ficheMobilier } from '../../donnees/mobilier';
import { creerAlea, hacher } from '../alea';
import type { Env, ObjetScene, Vec } from '../contrat';
import { contourEncre, petitsTraits, remplir, tracer } from '../encre';
import { type Repere, repartir, troncons } from '../exterieur/parcours';
import { courbe, ovale, rectangle, rectangleArrondi } from '../formes';
import { filet, latte, moellon, onduler, plateau, poteau, rivet, rondin } from '../meubles/outils';
import { PALETTE, alpha, assombrir, eclaircir, melanger, varierDe } from '../palette';
import { bardeaux, tissu, voilePeint } from '../textures';
import { biseau, bomber, eclairerPan, ombreContact, ombreInterne, ombreSuspendue, ombreVolume } from '../volume';
import { ecrire } from './ecriture';
import { type Ctx, bloc, bosse, cadrePierres, corde, dans, herbes, objet, ombreEntre, tige } from './outils';
import type { DemandePose, DessinPose, DessinTrace } from './registre';

/**
 * Pancartes où le joueur écrit. Leur face est couchée vers lui, comme celle des enseignes, le haut vers
 * y négatif. L'emplacement du texte vient de la fiche (`texteLibre`), le dessin de la surface s'y accorde.
 */

/** Léger travers propre à chaque exemplaire, autour du centre de la surface. */
const travers = (d: DemandePose, force: number): number => (d.tirage(40) - 0.5) * 2 * force;

/** Mousse ou lichen semés vers un point. */
function lichen(ctx: Ctx, forme: readonly Vec[], x: number, y: number, r: number, graine: number, n: number, teinte: string = PALETTE.mousse): void {
  ctx.save();
  tracer(ctx, forme);
  ctx.clip();
  ctx.fillStyle = alpha(teinte, 0.62);
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const a = hacher(graine, i, 61) * 6.283;
    const q = hacher(graine, i, 62) ** 0.8 * r;
    const t = 0.007 + 0.014 * hacher(graine, i, 63);
    ctx.moveTo(x + Math.cos(a) * q + t, y + Math.sin(a) * q * 0.7);
    ctx.arc(x + Math.cos(a) * q, y + Math.sin(a) * q * 0.7, t, 0, 7);
  }
  ctx.fill();
  ctx.restore();
}

/** Veines du bois le long de x. */
function veines(ctx: Ctx, forme: readonly Vec[], l: number, y: number, h: number, teinte: string, graine: number): void {
  ctx.save();
  tracer(ctx, forme);
  ctx.clip();
  const n = Math.round(h / 0.035);
  for (let i = 0; i < n; i++) {
    const v = y + ((i + 0.5 + (hacher(graine, i, 1) - 0.5) * 0.6) / n - 0.5) * h;
    const x0 = (hacher(graine, i, 2) - 0.55) * l * 0.8;
    const x1 = x0 + l * (0.25 + 0.4 * hacher(graine, i, 3));
    filet(ctx, [{ x: x0, y: v }, { x: (x0 + x1) / 2, y: v + (hacher(graine, i, 4) - 0.5) * 0.02 }, { x: x1, y: v }], alpha(i % 3 ? assombrir(teinte, 0.55) : eclaircir(teinte, 0.6), 0.4), 0.008);
  }
  ctx.restore();
}

const cailloux = (ctx: Ctx, x: number, y: number, r: number, graine: number): void => {
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * 6.283 + hacher(graine, i, 81);
    moellon(ctx, ovale(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.75, 0.05, 0.038, graine + i, 0.12, a + 1.57, 10), PALETTE.pierre, graine + i, { rond: true, ep: 0.018 });
  }
};

// ---------------------------------------------------------------- Sur piquet

export const pancartePiquet: DessinPose = (d) => {
  const { fiche, graine, modele, usure } = d;
  const H = fiche.hauteur;
  const bois = d.nuance(d.teinte ?? ['#bd8a53', '#c4935a', '#d0a46a'][modele]!, 1, 0.13);
  const gris = melanger(bois, PALETTE.pierreGrise, usure * 0.3);
  const a = travers(d, 0.07);
  const penche = (d.tirage(41) - 0.5) * 0.5;
  const cy = 0.03;
  const brut: Vec[] =
    modele === 0
      ? [{ x: -0.44, y: -0.14 }, { x: 0.41, y: -0.155 }, { x: 0.45, y: -0.05 }, { x: 0.42, y: 0.03 }, { x: 0.455, y: 0.19 }, { x: -0.42, y: 0.2 }, { x: -0.455, y: 0.1 }, { x: -0.43, y: 0.0 }]
      : modele === 1
        ? [{ x: -0.45, y: -0.145 }, { x: 0.3, y: -0.145 }, { x: 0.48, y: cy }, { x: 0.3, y: 0.205 }, { x: -0.45, y: 0.205 }, { x: -0.38, y: cy }]
        : ovale(0, cy, 0.46, 0.2, graine, 0.045, 0, 34).map((p) => ({ x: Math.sign(p.x) * Math.min(Math.abs(p.x) * 1.12, 0.46), y: p.y }));
  const forme = onduler(brut, 0.006, graine, 0.08);
  const pied = { x: Math.sin(penche) * 0.12, y: 0.3 };
  return [
    objet('exterieurBas', [ovale(pied.x, pied.y, 0.08, 0.05)], (ctx) => {
      herbes(ctx, ovale(pied.x, pied.y, 0.1, 0.05), graine, 0.9);
      cailloux(ctx, pied.x, pied.y - 0.02, 0.075, graine);
      // Piquet : il dépasse au-dessus et au-dessous de la planche.
      const tete = { x: -Math.sin(penche) * 0.12, y: -0.26 };
      const angle = Math.atan2(pied.y - tete.y, pied.x - tete.x);
      rondin(ctx, (tete.x + pied.x) / 2, (tete.y + pied.y) / 2 - 0.015, 0.56, 0.1, d.nuance('#80573a', 2, 0.14), { angle, graine });
    }, (ctx, env) => {
      ombreVolume(ctx, ovale(0, 0.05, 0.04, 0.04), H, env);
      ombreEntre(ctx, rectangle(0, 0.05, 0.88, 0.04), H * 0.55, H * 0.95, env);
    }),
    objet('exterieurHaut', [], (ctx, env) => {
      ctx.rotate(a);
      ombreContact(ctx, forme, 0.06, 0.55);
      if (modele === 2) {
        // Dosse : bourrelet d'écorce autour du bois mis à nu.
        const ecorce = d.nuance('#6a472e', 3, 0.12);
        remplir(ctx, forme, ecorce);
        biseau(ctx, forme, 0.03, 0.9);
        petitsTraits(ctx, forme, { graine, densite: 200, longueur: 0.04, desordre: 1.5, couleur: assombrir(ecorce, 0.6), opacite: 0.7 });
        const nu = forme.map((p, i) => ({ x: p.x * 0.9, y: cy + (p.y - cy) * (0.8 + 0.05 * hacher(graine, i, 5)) }));
        remplir(ctx, nu, gris);
        veines(ctx, nu, 0.8, cy, 0.3, gris, graine);
        voilePeint(ctx, nu, { graine, force: 0.25, taille: 1 });
        filet(ctx, nu, alpha(PALETTE.encre, 0.7), 0.014, true);
      } else {
        remplir(ctx, forme, gris);
        veines(ctx, forme, 0.9, cy, 0.34, gris, graine);
        voilePeint(ctx, forme, { graine, force: 0.25 + usure * 0.2, taille: 1 });
        biseau(ctx, forme, 0.024, 1);
        // Fente au bout de la planche.
        const s = d.tirage(5) < 0.5 || modele === 1 ? -1 : 1;
        filet(ctx, [{ x: s * 0.42, y: 0.12 }, { x: s * 0.36, y: 0.112 }, { x: s * (0.3 - usure * 0.1), y: 0.12 }], alpha(PALETTE.encre, 0.75), 0.013);
      }
      if (d.tirage(6) < 0.5) lichen(ctx, forme, (d.tirage(7) < 0.5 ? -1 : 1) * 0.38, 0.17, 0.14, graine, 26);
      ecrire(ctx, env, d.surface, d.texte, graine);
      const clou = eclaircir(PALETTE.fer, d.tirage(8) * 0.3);
      for (const y of [-0.115, 0.17]) rivet(ctx, (d.tirage(9 + y) - 0.5) * 0.04, y, 0.012, clou);
      contourEncre(ctx, forme, { ep: 0.032, graine });
    }, () => {}),
  ];
};

// ---------------------------------------------------------------- Entre deux poteaux

export const pancartePoteaux: DessinPose = (d) => {
  const { fiche, graine, modele, usure } = d;
  const { l, h, hauteur: H } = fiche;
  const bois = d.nuance(d.teinte ?? '#bb8750', 1, 0.12);
  const xp = l / 2 - 0.08;
  const cy = d.surface!.ancre.y;
  const W = 1.36;
  const haut = d.surface!.hauteur + 0.12;
  const planche = rectangle(0, cy, W, haut);
  const a = travers(d, 0.018);
  const poteaux = [-1, 1].map((s) => ({ x: s * xp, y: 0.05, a: (d.tirage(42 + s) - 0.5) * 0.1 }));
  const sombre = d.nuance('#7b5236', 2, 0.12);
  return [
    objet('exterieurBas', poteaux.map((p) => ovale(p.x, h / 2 - 0.08, 0.1, 0.05)), (ctx) => {
      poteaux.forEach((p, i) => {
        herbes(ctx, ovale(p.x, h / 2 - 0.08, 0.1, 0.05), graine + i, 0.9);
        cailloux(ctx, p.x, h / 2 - 0.09, 0.08, graine + i * 9);
      });
    }, (ctx, env) => {
      for (const p of poteaux) ombreVolume(ctx, ovale(p.x, p.y, 0.05, 0.05), H, env);
      ombreEntre(ctx, rectangle(0, 0.05, W, 0.05), H * 0.45, H * 0.92, env);
      if (modele === 2) ombreSuspendue(ctx, rectangle(0, 0, l, 0.24), H, env);
    }),
    objet('exterieurHaut', [], (ctx, env) => {
      ctx.rotate(a);
      ombreContact(ctx, planche, 0.07, 0.55);
      if (modele === 1) {
        // Panneau badigeonné de clair dans un cadre à onglets.
        const fond = d.nuance(d.teinte ?? '#ecdfbd', 3, 0.05);
        remplir(ctx, planche, fond);
        for (const k of [-1, 1]) filet(ctx, [{ x: -W / 2, y: cy + k * haut * 0.17 }, { x: W / 2, y: cy + k * haut * 0.17 }], alpha(PALETTE.encreDouce, 0.4), 0.01);
        voilePeint(ctx, planche, { graine, force: 0.35, taille: 1.2 });
        petitsTraits(ctx, planche, { graine, densite: 25 + usure * 50, longueur: 0.05, desordre: 0.2, couleur: bois, opacite: 0.7 });
        ombreInterne(ctx, planche, 0.05, 0.35);
        const cadre = d.nuance(['#8c3a30', '#4a6f5a', '#4b6788'][Math.floor(d.tirage(4) * 3)]!, 5, 0.1);
        for (const s of [-1, 1]) latte(ctx, 0, cy + s * (haut / 2 - 0.022), W, 0.055, cadre, { graine: graine + s, usure, ep: 0.02, relief: 1 });
        for (const s of [-1, 1]) latte(ctx, s * (W / 2 - 0.025), cy, haut - 0.09, 0.055, cadre, { angle: Math.PI / 2, graine: graine + 4 + s, usure, ep: 0.02, relief: 1 });
      } else {
        plateau(ctx, 0, cy, W, haut, 3, melanger(bois, PALETTE.pierreGrise, usure * 0.2), { graine, usure: usure * 0.6, ep: 0.012 });
        voilePeint(ctx, planche, { graine, force: 0.25, taille: 1.4 });
        if (modele === 0 && d.tirage(6) < 0.6) lichen(ctx, planche, (d.tirage(7) < 0.5 ? -1 : 1) * W * 0.42, cy + haut * 0.4, 0.17, graine, 34);
      }
      ecrire(ctx, env, d.surface, d.texte, graine);
      contourEncre(ctx, planche, { ep: 0.032, graine });
      for (const p of poteaux) {
        const L = h - 0.14;
        ombreContact(ctx, rectangle(p.x, -0.02, 0.12, L, p.a), 0.05, 0.5);
        latte(ctx, p.x, -0.02, L, 0.125, sombre, { angle: Math.PI / 2 + p.a, graine: graine + p.x, usure, ep: 0.03, relief: 1 });
        if (modele !== 2) dans(ctx, p.x + p.a * 0.3, -h / 2 + 0.07, p.a, () => poteau(ctx, 0, 0, 0.15, eclaircir(sombre, 0.25), graine));
        for (const y of [cy - haut * 0.3, cy + haut * 0.3]) rivet(ctx, p.x, y, 0.014);
      }
      if (modele === 2) {
        const tuile = d.nuance(PALETTE.toitBardeau, 8, 0.14);
        const toit = onduler(rectangle(0, -h / 2 + 0.13, l, 0.23), 0.008, graine, 0.12);
        ombreContact(ctx, toit, 0.09, 0.55);
        bardeaux(ctx, toit, { angle: Math.PI / 2, teinte: tuile, graine, rang: 0.105, largeur: 0.13, usure });
        eclairerPan(ctx, toit, Math.PI / 2, 0.25);
        contourEncre(ctx, toit, { ep: 0.034, graine });
        latte(ctx, 0, -h / 2 + 0.035, l + 0.02, 0.07, eclaircir(tuile, 0.25), { graine: graine + 9, usure, ep: 0.024, relief: 1 });
      }
    }, () => {}),
  ];
};

// ---------------------------------------------------------------- Écriteau suspendu

/** Chaîne : maillons vus tantôt de face, tantôt de côté. */
function chaine(ctx: Ctx, a: Vec, b: Vec, metal: string): void {
  const L = Math.hypot(b.x - a.x, b.y - a.y);
  const n = Math.max(2, Math.round(L / 0.045));
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const m = ovale(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, 0.03, i % 2 ? 0.006 : 0.018, 1, 0, angle, 14);
    filet(ctx, m, PALETTE.encre, 0.024, true);
    filet(ctx, m, metal, 0.01, true);
  }
}

export const ecriteauSuspendu: DessinPose = (d) => {
  const { fiche, graine, modele, usure } = d;
  const { l, h, hauteur: H } = fiche;
  const fer = d.nuance(PALETTE.fer, 1);
  const bois = d.nuance('#8a5b39', 2, 0.13);
  const px = -l / 2 + 0.09;
  const py = -h / 2 + 0.11;
  const cx = 0.08;
  const a = travers(d, 0.035);
  const teintes = ['#5a3a28', '#e9dab4', ['#7d2f2a', '#2f5548', '#334f78'][Math.floor(d.tirage(4) * 3)]!];
  const fond = d.nuance(d.teinte ?? teintes[modele]!, 3, 0.08);
  const forme: Vec[] =
    modele === 0
      ? onduler(rectangleArrondi(cx, 0.13, 0.88, 0.46, 0.03), 0.004, graine)
      : modele === 1
        ? rectangleArrondi(cx, 0.13, 0.9, 0.48, 0.1)
        : [{ x: cx - 0.44, y: -0.12 }, ...courbe([{ x: cx + 0.44, y: -0.12 }, { x: cx + 0.44, y: 0.1 }, { x: cx + 0.3, y: 0.3 }, { x: cx, y: 0.43 }, { x: cx - 0.3, y: 0.3 }, { x: cx - 0.44, y: 0.1 }, { x: cx - 0.44, y: -0.12 }], 6).slice(0, -1)];
  const cy = modele === 2 ? 0.12 : 0.13;
  const retrait = (k: number): Vec[] => forme.map((p) => ({ x: p.x - Math.sign(p.x - cx) * Math.min(k, Math.abs(p.x - cx)), y: p.y - Math.sign(p.y - cy) * Math.min(k, Math.abs(p.y - cy)) }));
  return [
    objet('exterieurBas', [ovale(px, py, 0.13, 0.12)], (ctx) => {
      herbes(ctx, ovale(px, py, 0.13, 0.12), graine, 0.8);
      cailloux(ctx, px, py, 0.12, graine);
      cailloux(ctx, px, py + 0.02, 0.1, graine + 3);
    }, (ctx, env) => {
      ombreVolume(ctx, rectangle(px, py, 0.1, 0.1), H, env);
      ombreSuspendue(ctx, rectangle((px + 0.55) / 2, py, 0.55 - px, 0.07), H * 0.95, env);
      ombreEntre(ctx, rectangle(cx, py, 0.86, 0.05), H * 0.5, H * 0.8, env);
    }),
    objet('exterieurHaut', [], (ctx, env) => {
      // Potence : bras, jambe de force, poteau.
      latte(ctx, (px + 0.56) / 2, py, 0.58 - px, 0.09, eclaircir(bois, 0.14), { graine, usure, ep: 0.028, relief: 1 });
      tige(ctx, courbe([{ x: px, y: py + 0.2 }, { x: px + 0.09, y: py + 0.14 }, { x: px + 0.22, y: py + 0.03 }], 5), 0.028, fer, graine);
      poteau(ctx, px, py, 0.17, eclaircir(bois, 0.25), graine);
      for (const s of [-1, 1]) {
        const x = cx + s * 0.3;
        rivet(ctx, x, py, 0.017, fer);
        chaine(ctx, { x, y: py + 0.03 }, { x: x - a * 0.2, y: modele === 2 ? -0.09 : -0.07 }, eclaircir(fer, 0.4));
      }
      ctx.translate(cx, 0.13);
      ctx.rotate(a);
      ctx.translate(-cx, -0.13);
      ombreContact(ctx, forme, 0.08, 0.55);
      remplir(ctx, forme, fond);
      if (modele !== 1) veines(ctx, forme, 0.9, cy, 0.5, fond, graine);
      voilePeint(ctx, forme, { graine, force: 0.35, taille: 1 });
      if (modele === 0) {
        filet(ctx, retrait(0.045), alpha('#e0bd72', 0.8), 0.012, true);
        biseau(ctx, forme, 0.03, 1);
        for (const sx of [-1, 1]) for (const y of [-0.055, 0.315]) rivet(ctx, cx + sx * 0.4, y, 0.013, PALETTE.cuivre);
      } else if (modele === 1) {
        const bord = d.nuance(['#a23b2e', '#3c6e58', '#3d5f8c', '#b9802c'][Math.floor(d.tirage(5) * 4)]!, 6, 0.08);
        remplirAnneau(ctx, forme, retrait(0.05), bord);
        filet(ctx, retrait(0.05), PALETTE.encre, 0.014, true);
        filet(ctx, retrait(0.066), alpha(bord, 0.8), 0.009, true);
        biseau(ctx, forme, 0.026, 1);
      } else {
        remplirAnneau(ctx, forme, retrait(0.035), d.nuance(PALETTE.or, 7, 0.08));
        filet(ctx, retrait(0.035), PALETTE.encre, 0.014, true);
        biseau(ctx, forme, 0.03, 1);
        // Petite fleur peinte dans la pointe de l'écu.
        for (let i = 0; i < 5; i++) remplir(ctx, ovale(cx + Math.cos(i * 1.257 - 1.57) * 0.03, 0.32 + Math.sin(i * 1.257 - 1.57) * 0.03, 0.021, 0.021, 1, 0, 0, 10), '#ecc66a');
        remplir(ctx, ovale(cx, 0.32, 0.015, 0.015, 1, 0, 0, 8), fond);
      }
      ecrire(ctx, env, d.surface, d.texte, graine);
      contourEncre(ctx, forme, { ep: 0.034, graine });
      for (const s of [-1, 1]) rivet(ctx, cx + s * 0.3, modele === 2 ? -0.09 : -0.07, 0.016, fer);
    }, () => {}),
  ];
};

/** Bordure peinte entre deux contours. */
function remplirAnneau(ctx: Ctx, dehors: readonly Vec[], dedans: readonly Vec[], couleur: string): void {
  ctx.beginPath();
  for (const poly of [dehors, dedans]) {
    poly.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
  }
  ctx.fillStyle = couleur;
  ctx.fill('evenodd');
}

// ---------------------------------------------------------------- Ardoise

export const ardoiseChevalet: DessinPose = (d) => {
  const { fiche, graine, modele, usure } = d;
  const { h, hauteur: H } = fiche;
  const bois = d.nuance(modele === 1 ? ['#a8453a', '#4d7a63', '#4a6d96', '#c0913c'][Math.floor(d.tirage(3) * 4)]! : (d.teinte ?? '#b98a55'), 1, 0.12);
  const s = d.surface!;
  const W = s.largeur + 0.16;
  const h0 = s.hauteur + 0.16;
  const cy = s.ancre.y;
  const cadre = 0.065;
  const a = travers(d, 0.05);
  const pierre = d.nuance('#3d4650', 4, 0.08);
  /** Panneau d'ardoise dans son cadre. */
  const panneau = (ctx: Ctx, y: number, L: number, haut: number, g: number): void => {
    const f = rectangle(0, y, L, haut);
    ombreContact(ctx, f, 0.05, 0.5);
    remplir(ctx, f, pierre);
    // Craie mal effacée : nuées et coups de chiffon.
    ctx.save();
    tracer(ctx, f);
    ctx.clip();
    for (let i = 0; i < 5; i++) remplir(ctx, ovale((hacher(g, i, 1) - 0.5) * L * 0.7, y + (hacher(g, i, 2) - 0.5) * haut * 0.6, 0.13, 0.05, g + i, 0.2, -0.3), alpha('#e9ece6', 0.045 + usure * 0.05));
    ctx.restore();
    voilePeint(ctx, f, { graine: g, force: 0.3, taille: 0.9 });
    ombreInterne(ctx, f, 0.09, 0.5);
    for (const k of [-1, 1]) latte(ctx, 0, y + k * (haut / 2 - cadre / 2), L, cadre, d.nuance(bois, 20 + k, 0.07), { graine: g + k, usure, ep: 0.02, relief: 1 });
    for (const k of [-1, 1]) latte(ctx, k * (L / 2 - cadre / 2), y, haut - cadre * 2, cadre, d.nuance(bois, 23 + k, 0.07), { angle: Math.PI / 2, graine: g + 4 + k, usure, ep: 0.02, relief: 1 });
    contourEncre(ctx, f, { ep: 0.03, graine: g });
  };
  return [
    objet('exterieurBas', [], (ctx) => {
      ctx.rotate(a);
      // Pieds : deux devant sous le cadre, deux derrière qui dépassent en haut.
      const pied = eclaircir(bois, 0.05);
      for (const k of [-1, 1]) {
        const x = k * (W / 2 - 0.05);
        for (const [y0, y1, dx] of [[cy + h0 / 2 - 0.06, h / 2 - 0.02, 0.02], [cy - h0 / 2 + 0.06, -h / 2 + 0.05, 0.035]] as const) {
          ombreContact(ctx, ovale(x + k * dx, y1, 0.045, 0.03), 0.05, 0.5);
          latte(ctx, x + (k * dx) / 2, (y0 + y1) / 2, Math.abs(y1 - y0) + 0.04, 0.07, pied, { angle: Math.PI / 2 - k * 0.12 * Math.sign(y1 - y0), graine: graine + k, usure, ep: 0.026, relief: 1 });
        }
      }
    }, (ctx, env) => {
      ombreEntre(ctx, rectangle(0, -0.05, W, 0.1, a), H * 0.12, H, env);
      for (const k of [-1, 1]) ombreVolume(ctx, rectangle(k * (W / 2 - 0.05), 0.12, 0.05, 0.3, a), H * 0.2, env);
    }),
    objet('exterieurHaut', [], (ctx, env) => {
      ctx.rotate(a);
      if (modele === 2) panneau(ctx, -h / 2 + 0.17, W, 0.24, graine + 9);
      panneau(ctx, cy, W, h0, graine);
      if (modele === 2) {
        // L'autre face, qui part vers l'arrière : on n'en voit que des bouts de mots, puis les charnières.
        for (let i = 0; i < 4; i++) filet(ctx, [{ x: -0.2 + i * 0.11, y: -h / 2 + 0.17 }, { x: -0.13 + i * 0.11, y: -h / 2 + 0.163 }], alpha('#f1efe2', 0.7), 0.012);
        for (const k of [-1, 1]) bloc(ctx, rectangleArrondi(k * W * 0.3, cy - h0 / 2, 0.08, 0.05, 0.012), PALETTE.fer, graine, { ep: 0.018, biseau: 0.015 });
      } else for (const k of [-1, 1]) rivet(ctx, k * (W / 2 - cadre / 2), cy - h0 / 2 + cadre / 2, 0.014, PALETTE.cuivre);
      ecrire(ctx, env, s, d.texte, graine);
      // Bout de craie et chiffon sur le rebord.
      const bas = cy + h0 / 2 - cadre / 2;
      const x = (d.tirage(8) - 0.5) * W * 0.5;
      bosse(ctx, rectangleArrondi(x, bas, 0.075, 0.024, 0.01, 0.12), '#f6f2e4', graine, { ep: 0.012, ombre: 0.015 });
      if (d.tirage(9) < 0.6) bosse(ctx, rectangleArrondi(x > 0 ? x - 0.2 : x + 0.2, bas, 0.1, 0.05, 0.015, -0.1), d.nuance('#b8563f', 10), graine, { ep: 0.014, ombre: 0.015 });
    }, () => {}),
  ];
};

// ---------------------------------------------------------------- Pierre gravée

export const pierreGravee: DessinPose = (d) => {
  const { fiche, graine, modele, usure } = d;
  const { hauteur: H } = fiche;
  const pierre = d.nuance(d.teinte ?? [PALETTE.pierre, '#b9b5ac', eclaircir(PALETTE.pierre, 0.2)][modele]!, 1, 0.09);
  const a = travers(d, modele === 2 ? 0.05 : 0.03);
  const arrondi = (r: number, y0: number, y1: number): Vec[] => [{ x: r, y: y1 }, { x: -r, y: y1 }, ...Array.from({ length: 19 }, (_, i) => ({ x: -Math.cos((i / 18) * Math.PI) * r, y: y0 - Math.sin((i / 18) * Math.PI) * (y0 + 0.36) }))];
  const forme: Vec[] =
    modele === 0
      ? onduler(arrondi(0.42, -0.1, 0.32), 0.009, graine, 0.1)
      : modele === 1
        ? onduler([{ x: -0.37, y: 0.27 }, { x: -0.37, y: -0.2 }, { x: 0, y: -0.38 }, { x: 0.37, y: -0.2 }, { x: 0.37, y: 0.27 }], 0.005, graine, 0.1)
        : onduler(rectangleArrondi(0, 0, 0.98, 0.66, 0.05), 0.012, graine, 0.1);
  const socle = rectangle(0, 0.3, 0.94, 0.18);
  const peindre = (ctx: Ctx, env: Env): void => {
    ctx.rotate(a);
    if (modele === 1) {
      herbes(ctx, socle, graine, 0.7);
      moellon(ctx, socle, assombrir(pierre, 0.12), graine + 3, { ep: 0.032 });
    } else herbes(ctx, forme, graine, 0.65);
    ombreContact(ctx, forme, 0.06, 0.5);
    moellon(ctx, forme, pierre, graine, { ep: 0.014 });
    voilePeint(ctx, forme, { graine, force: 0.4, taille: 1.1 });
    petitsTraits(ctx, forme, { graine, densite: 60, longueur: 0.035, angle: 0.8, desordre: 1.4, opacite: 0.3 });
    biseau(ctx, forme, modele === 2 ? 0.03 : 0.045, 0.8);
    const c = { x: 0, y: modele === 2 ? 0 : -0.02 };
    const filetTaille = forme.map((p) => ({ x: c.x + (p.x - c.x) * 0.9, y: c.y + (p.y - c.y) * 0.88 }));
    filet(ctx, filetTaille.map((p) => ({ x: p.x + 0.007, y: p.y + 0.008 })), alpha(PALETTE.jour, 0.6), 0.011, true);
    filet(ctx, filetTaille, alpha(PALETTE.encreDouce, 0.6), 0.012, true);
    if (modele < 2) {
      // Motif taillé au sommet : rosace sur la borne, trèfle sur la stèle.
      const y = modele ? -0.225 : -0.215;
      const n = modele ? 3 : 6;
      for (const [dx, c1] of [[0.006, alpha(PALETTE.jour, 0.7)], [0, alpha(PALETTE.encreDouce, 0.85)]] as const) {
        for (let i = 0; i < n; i++) {
          const b = (i / n) * 6.283 - 1.571;
          filet(ctx, ovale(Math.cos(b) * 0.035 + dx, y + Math.sin(b) * 0.035 + dx, modele ? 0.028 : 0.03, modele ? 0.028 : 0.013, 1, 0, b, 14), c1, 0.011, true);
        }
        if (!modele) filet(ctx, ovale(dx, y + dx, 0.075, 0.075, 1, 0, 0, 22), c1, 0.011, true);
      }
    }
    const cote = d.tirage(5) < 0.5 ? -1 : 1;
    // Fêlure et mousse d'un côté, loin du texte.
    filet(ctx, [{ x: -cote * 0.44, y: modele === 2 ? -0.22 : 0.02 }, { x: -cote * 0.37, y: modele === 2 ? -0.24 : 0.05 }, { x: -cote * 0.35, y: modele === 2 ? -0.3 : 0.12 }], alpha(PALETTE.encre, 0.6), 0.012);
    lichen(ctx, forme, cote * (modele === 2 ? 0.44 : 0.36), 0.27, 0.13 + usure * 0.08, graine, 40 + Math.round(usure * 40));
    if (d.tirage(6) < 0.6) lichen(ctx, forme, -cote * 0.3, -0.26, 0.09, graine + 2, 16, '#c9a94c');
    ecrire(ctx, env, d.surface, d.texte, graine);
    contourEncre(ctx, forme, { ep: 0.036, graine });
  };
  const sol = modele === 2 ? forme : modele === 1 ? socle : rectangle(0, 0.2, 0.84, 0.24);
  return [objet('exterieurBas', [sol], peindre, (ctx, env) => {
    if (modele === 2) return ombreVolume(ctx, forme, 0.08, env);
    ombreVolume(ctx, sol, 0.18, env);
    ombreVolume(ctx, rectangle(0, 0.18, modele ? 0.74 : 0.84, 0.16), H, env);
  })];
};

// ---------------------------------------------------------------- Plaque

export const plaqueBronze: DessinPose = (d) => {
  const { fiche, graine, modele } = d;
  const { l, h, hauteur: H } = fiche;
  const pierre = d.nuance(modele ? PALETTE.marbre : PALETTE.pierreGrise, 1, 0.06);
  const metal = d.nuance(d.teinte ?? (modele ? '#d8ac4c' : '#b8814d'), 2, 0.08);
  const socle = rectangleArrondi(0, 0, l, h, 0.03);
  const dessus = rectangleArrondi(0, -0.01, l * 0.9, h * 0.86, 0.025);
  const x = modele ? 0.42 : 0.4;
  const y = 0.25;
  const coupe = 0.07;
  const plaque: Vec[] = modele
    ? ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).flatMap(([sx, sy]) => {
        // Coins creusés en quart de rond.
        const pts = Array.from({ length: 6 }, (_, i) => {
          const b = (i / 5) * (Math.PI / 2);
          return { x: sx * (x - coupe * Math.cos(b)), y: sy * (y - coupe * Math.sin(b)) };
        });
        return sx * sy > 0 ? pts.reverse() : pts;
      })
    : rectangleArrondi(0, 0, x * 2, y * 2, 0.02);
  const dedans = plaque.map((p) => ({ x: p.x * 0.92, y: p.y * 0.87 }));
  return [
    objet('exterieurBas', [socle], (ctx, env) => {
      herbes(ctx, socle, graine, 0.35);
      const creux = rectangleArrondi(0, 0, l * 0.84, h * 0.8, 0.02);
      if (modele) {
        moellon(ctx, socle, assombrir(pierre, 0.1), graine, { ep: 0.034 });
        // Veines du marbre.
        ctx.save();
        tracer(ctx, socle);
        ctx.clip();
        for (let i = 0; i < 5; i++) {
          const u = (hacher(graine, i, 1) - 0.5) * l;
          filet(ctx, courbe([{ x: u - 0.2, y: -h / 2 }, { x: u, y: -h * 0.2 * hacher(graine, i, 2) }, { x: u + 0.08, y: h * 0.2 }, { x: u + 0.25, y: h / 2 }], 5), alpha(PALETTE.pierreGrise, 0.55), 0.012);
        }
        ctx.restore();
      } else {
        const c = (w: number, t: number): Vec[] => rectangle(0, 0, w, t);
        remplir(ctx, socle, assombrir(PALETTE.joint, 0.4));
        cadrePierres(ctx, c(l, h), c(l * 0.8, h * 0.72), 2, pierre, graine, 0.022);
        remplir(ctx, creux, eclaircir(pierre, 0.1));
        contourEncre(ctx, socle, { ep: 0.036, graine });
      }
      bloc(ctx, dessus, eclaircir(pierre, 0.16), graine + 1, { ep: 0.02, biseau: 0.035, ombre: 0.02 });
      ombreContact(ctx, plaque, 0.05, 0.55);
      remplir(ctx, plaque, metal);
      bomber(ctx, plaque, 0.35);
      // Patine verte dans les coins, puis reflet en biais.
      for (const [sx, sy, k] of [[-1, 1, 3], [1, 1, 4], [1, -1, 5]] as const) if (!modele || k === 4) lichen(ctx, plaque, sx * x, sy * y, 0.13 * (0.5 + d.usure), graine + k, 30, '#6fa08a');
      ctx.save();
      tracer(ctx, plaque);
      ctx.clip();
      remplir(ctx, [{ x: -0.3, y: -y }, { x: -0.14, y: -y }, { x: -0.36, y: y }, { x: -0.52, y: y }], alpha('#fff3cf', 0.24));
      remplir(ctx, [{ x: 0.2, y: -y }, { x: 0.25, y: -y }, { x: 0.03, y: y }, { x: -0.02, y: y }], alpha('#fff3cf', 0.18));
      ctx.restore();
      biseau(ctx, plaque, 0.022, 1);
      filet(ctx, dedans.map((p) => ({ x: p.x + 0.006, y: p.y + 0.007 })), alpha(PALETTE.jour, 0.65), 0.01, true);
      filet(ctx, dedans, alpha(PALETTE.encre, 0.65), 0.011, true);
      if (modele) {
        // Rameaux de laurier de part et d'autre.
        for (const s of [-1, 1]) for (let i = 0; i < 5; i++) {
          const v = 0.13 - i * 0.065;
          for (const k of [-1, 1]) {
            const f = ovale(s * 0.348 + k * 0.017, v, 0.022, 0.0095, 1, 0, -1.57 + k * 0.7, 10);
            remplir(ctx, f, eclaircir(metal, 0.4));
            filet(ctx, f, alpha(PALETTE.encre, 0.75), 0.007, true);
          }
        }
      } else for (const sx of [-1, 1]) for (const sy of [-1, 1]) rivet(ctx, sx * (x - 0.035), sy * (y - 0.035), 0.018, eclaircir(metal, 0.2));
      ecrire(ctx, env, d.surface, d.texte, graine);
      contourEncre(ctx, plaque, { ep: 0.03, graine });
    }, (ctx, env) => {
      ombreVolume(ctx, socle, H * 0.35, env);
      ombreVolume(ctx, rectangle(0, 0, l * 0.88, h * 0.5), H * 0.75, env);
    }),
  ];
};

// ---------------------------------------------------------------- Banderole

interface Pan {
  a: Repere;
  b: Repere;
  longueur: number;
}

function pansDe(trace: readonly Vec[], ferme: boolean, ecart: number): { poteaux: Repere[]; pans: Pan[] } {
  const poteaux = repartir(troncons(trace, ferme), ecart, ferme);
  const pans = poteaux.flatMap((a, i) => {
    const b = poteaux[i + 1] ?? (ferme ? poteaux[0] : undefined);
    return b ? [{ a, b, longueur: Math.hypot(b.x - a.x, b.y - a.y) }] : [];
  });
  return { poteaux, pans };
}

/** Repère d'un pan : milieu de l'étoffe, x dans le sens de lecture (jamais tête en bas), y vers son ourlet. */
function repereDe(p: Pan): Repere {
  let angle = Math.atan2(p.b.y - p.a.y, p.b.x - p.a.x);
  if (Math.cos(angle) < -1e-9) angle += Math.PI;
  const d = HAUT_TOILE / 2 + 0.03;
  return { x: (p.a.x + p.b.x) / 2 - Math.sin(angle) * d, y: (p.a.y + p.b.y) / 2 + Math.cos(angle) * d, angle };
}
const HAUT_TOILE = 0.46;

/** Le texte va sur le pan le plus long ; à égalité, sur celui du milieu. */
function panDuTexte(pans: readonly Pan[]): number {
  const max = Math.max(...pans.map((p) => p.longueur));
  const longs = pans.flatMap((p, i) => (p.longueur > max - 0.05 ? [i] : []));
  return longs[Math.floor((longs.length - 1) / 2)]!;
}

/** Centre et direction du texte d'un objet tracé, dans le monde ; `null` si l'objet n'en porte pas ou si le tracé est vide. */
export function ancreTexteTrace(type: string, trace: readonly Vec[], ferme = false): (Repere & { largeur: number }) | null {
  const fiche = ficheMobilier(type);
  if (fiche?.mode !== 'trace' || !fiche.texteLibre) return null;
  const propre = trace.filter((p, i) => i === 0 || Math.hypot(p.x - trace[i - 1]!.x, p.y - trace[i - 1]!.y) > 0.01);
  const boucle = ferme && propre.length > 2;
  if (boucle && Math.hypot(propre[0]!.x - propre.at(-1)!.x, propre[0]!.y - propre.at(-1)!.y) < 0.01) propre.pop();
  if (propre.length < 2) return null;
  const { pans } = pansDe(propre, boucle, fiche.ecartPoteaux ?? 3);
  const p = pans[panDuTexte(pans)]!;
  return { ...repereDe(p), largeur: largeurTexte(p, fiche.texteLibre.largeur) };
}
const largeurTexte = (p: Pan, max: number): number => Math.max(0.05, Math.min(max, p.longueur - 0.7));

export const banderole: DessinTrace = (d): ObjetScene[] => {
  const { fiche, trace, graine, modele, ferme } = d;
  const alea = creerAlea(graine + modele * 61);
  const H = fiche.hauteur;
  const { poteaux, pans } = pansDe(trace, ferme, fiche.ecartPoteaux ?? 3);
  const elu = panDuTexte(pans);
  const teinte = varierDe(modele ? alea.choix(['#a5382d', '#35608a', '#3f7355', '#77406e']) : '#e6d8b2', alea.suivant(), alea.suivant(), 0.07);
  const bois = varierDe(PALETTE.bois, alea.suivant(), alea.suivant(), 0.12);
  const toiles = pans.map((p, i) => {
    const r = repereDe(p);
    const demi = Math.max(0.04, p.longueur / 2 - 0.2);
    const g = graine + i * 13;
    const n = Math.max(3, Math.round(demi * 6));
    // Le bas pend un peu et ondule, le haut suit la corde.
    const bord = (s: number, bombe: number): Vec[] => Array.from({ length: n + 1 }, (_, k) => {
      const u = (k / n) * 2 - 1;
      return { x: u * demi, y: s * (HAUT_TOILE / 2) + (1 - u * u) * bombe + (s > 0 ? Math.sin(u * 7 + g) * 0.008 : 0) };
    });
    const forme = [...bord(-1, 0.02), ...bord(1, 0.035).reverse()];
    return { p, r, demi, g, forme, bas: bord(1, 0.035) };
  });
  const place = (t: (typeof toiles)[number], q: Vec): Vec => ({ x: t.r.x + Math.cos(t.r.angle) * q.x - Math.sin(t.r.angle) * q.y, y: t.r.y + Math.sin(t.r.angle) * q.x + Math.cos(t.r.angle) * q.y });
  return [
    {
      couche: 'exterieurBas',
      dessiner(ctx) {
        poteaux.forEach((p, i) => {
          ombreContact(ctx, ovale(p.x, p.y, 0.15, 0.14), 0.1, 0.4);
          herbes(ctx, ovale(p.x, p.y, 0.15, 0.14), graine + i, 0.7);
          cailloux(ctx, p.x, p.y, 0.13, graine + i);
          cailloux(ctx, p.x, p.y, 0.1, graine + i + 40);
        });
      },
      dessinerOmbre(ctx, env) {
        for (const p of poteaux) ombreVolume(ctx, ovale(p.x, p.y, 0.055, 0.055, 1, 0, 0, 10), H, env);
        for (const t of toiles) {
          // Une étoffe verticale : l'ombre s'étire de l'ourlet à la corde.
          const [a, b] = [place(t, { x: -t.demi, y: -HAUT_TOILE / 2 }), place(t, { x: t.demi, y: -HAUT_TOILE / 2 })];
          const e = { x: -Math.sin(t.r.angle) * 0.03, y: Math.cos(t.r.angle) * 0.03 };
          ombreEntre(ctx, [a, b, { x: b.x + e.x, y: b.y + e.y }, { x: a.x + e.x, y: a.y + e.y }], H * 0.72, H * 0.94, env);
        }
      },
    },
    {
      couche: 'exterieurHaut',
      dessiner(ctx, env) {
        for (const [i, t] of toiles.entries()) {
          corde(ctx, [t.p.a, place(t, { x: 0, y: -HAUT_TOILE / 2 + 0.005 }), t.p.b], 0.024, '#d8bd86');
          dans(ctx, t.r.x, t.r.y, t.r.angle, () => {
            // Attaches du bas vers les poteaux.
            for (const s of [-1, 1]) filet(ctx, [{ x: s * t.demi, y: HAUT_TOILE / 2 - 0.02 }, { x: s * (t.demi + 0.17), y: -HAUT_TOILE / 2 + 0.06 }], PALETTE.encreDouce, 0.016);
            if (modele) {
              const franges = t.bas.slice(0, -1).flatMap((p, k) => {
                const q = t.bas[k + 1]!;
                const m = Math.max(1, Math.round((q.x - p.x) / 0.045));
                return Array.from({ length: m }, (_, j) => ({ x: p.x + ((q.x - p.x) * (j + 0.5)) / m, y: p.y + ((q.y - p.y) * (j + 0.5)) / m }));
              });
              for (const [c, ep] of [[PALETTE.encre, 0.036], ['#e2b84c', 0.018]] as const) for (const [k, f] of franges.entries()) filet(ctx, [f, { x: f.x + (hacher(t.g, k) - 0.5) * 0.02, y: f.y + 0.07 }], c, ep);
            }
            ombreContact(ctx, t.forme, 0.04, 0.4);
            tissu(ctx, t.forme, { graine: t.g, teinte, plis: 0.45, usure: 0.2 });
            const lisere = [-1, 1].map((s) => t.forme.slice(s < 0 ? 0 : t.bas.length, s < 0 ? t.bas.length : undefined).map((p) => ({ x: p.x * 0.985, y: p.y - s * 0.045 })));
            for (const b of lisere) filet(ctx, b, modele ? alpha('#e8c15c', 0.95) : alpha('#a8473a', 0.75), modele ? 0.02 : 0.013);
            biseau(ctx, t.forme, 0.02, 0.7);
            if (i === elu) {
              const s = d.surface!;
              const w = largeurTexte(t.p, s.largeur);
              if (w > 0.25) ecrire(ctx, env, { ...s, ancre: { x: 0, y: 0.015 }, largeur: w }, d.texte, graine);
            } else {
              // Les autres pans portent un semis de losanges.
              const m = Math.floor(t.demi / 0.22);
              for (let k = -m; k <= m; k++) {
                const f = [{ x: k * 0.22 - 0.045, y: 0.015 }, { x: k * 0.22, y: -0.055 }, { x: k * 0.22 + 0.045, y: 0.015 }, { x: k * 0.22, y: 0.085 }];
                remplir(ctx, f, k % 2 ? alpha(d.surface!.encre, 0.85) : alpha(PALETTE.or, 0.85));
                filet(ctx, f, alpha(PALETTE.encre, 0.5), 0.01, true);
              }
            }
            contourEncre(ctx, t.forme, { ep: 0.028, graine: t.g });
            for (const s of [-1, 1]) for (const v of [-1, 1]) rivet(ctx, s * (t.demi - 0.03), v * (HAUT_TOILE / 2 - 0.03), 0.013, PALETTE.cuivre);
          });
        }
        poteaux.forEach((p, i) => {
          bosse(ctx, ovale(p.x, p.y, 0.095, 0.095, graine + i, 0.03, 0, 20), eclaircir(bois, 0.12), graine + i, { ep: 0.028, volume: 0.6 });
          bosse(ctx, ovale(p.x, p.y, 0.045, 0.045, graine + i, 0.02, 0, 16), PALETTE.or, graine + i, { ep: 0.018, volume: 0.75, ombre: 0.02 });
        });
      },
    },
  ];
};
