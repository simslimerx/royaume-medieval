import { hacher } from '../alea';
import type { Env, Vec } from '../contrat';
import { contourEncre, polyligneEncre, remplir, tracer } from '../encre';
import { ovale, polygoneRegulier, rectangle, rectangleArrondi } from '../formes';
import { ferrure, filet, latte, moellon, onduler, poteau, rivet, rondin } from '../meubles/outils';
import { eau } from '../meubles/tonnellerie';
import { PALETTE, alpha, assombrir, eclaircir, melanger } from '../palette';
import { bardeaux, voilePeint } from '../textures';
import { eclairerPan, ombreContact, ombreInterne, ombreSuspendue, ombreVolume, versLumiere } from '../volume';
import { type Ctx, anneauPierres, bloc, bosse, cadrePierres, corde, dans, glace, herbes, membre, objet, ombreEntre, seau, tige } from './outils';
import type { DemandePose, DessinPose } from './registre';

/** Puits, abreuvoirs, fontaines. */

/** Colonne sombre et eau loin au fond, dans un trou de rayon `r` ; `carrure` 6 = presque carré. */
export function fondDePuits(ctx: Ctx, r: number, graine: number, paroi: string, carrure = 2): void {
  const bord = carrure === 2 ? ovale(0, 0, r, r, graine, 0.01, 0, 48) : rectangle(0, 0, r * 2, r * 2);
  remplir(ctx, bord, assombrir(paroi, 0.66));
  ctx.save();
  tracer(ctx, bord);
  ctx.clip();
  // Assises de la paroi, qui se perdent dans le noir.
  for (const k of [0.94, 0.87]) filet(ctx, bord.map((p) => ({ x: p.x * k, y: p.y * k })), alpha(eclaircir(paroi, 0.1), 0.35), 0.02, true);
  dans(ctx, 0, 0, 0, () => {
    eau(ctx, 0, 0, r * 0.8, r * 0.8, graine, carrure);
    glace(ctx, carrure === 2 ? ovale(0, 0, r * 0.8, r * 0.8, 1, 0) : rectangle(0, 0, r * 1.6, r * 1.6), graine);
    remplir(ctx, carrure === 2 ? ovale(0, 0, r * 0.82, r * 0.82, 1, 0) : rectangle(0, 0, r * 1.62, r * 1.62), alpha('#0d1030', 0.34));
  });
  ombreInterne(ctx, bord, r * 0.42, 0.7);
  ctx.restore();
}

/** Treuil au-dessus du trou : rouleau, corde enroulée, manivelle. `L` : écart entre les poteaux. */
function treuil(ctx: Ctx, d: DemandePose, L: number, ep: number, bois: string): void {
  const { graine } = d;
  ombreContact(ctx, rectangle(0, 0, L, ep), 0.05, 0.6);
  rondin(ctx, 0, 0, L, ep, eclaircir(bois, 0.12), { graine });
  const x0 = (d.tirage(11) - 0.5) * 0.3;
  for (let i = -3; i <= 3; i++) corde(ctx, [{ x: x0 + i * 0.033 - 0.006, y: -ep * 0.54 }, { x: x0 + i * 0.033 + 0.006, y: ep * 0.54 }], 0.022);
  const s = d.tirage(12) < 0.5 ? -1 : 1;
  const xm = s * (L / 2 + 0.05);
  const fer = d.nuance(PALETTE.fer, 13);
  tige(ctx, [{ x: s * L * 0.46, y: 0 }, { x: xm, y: 0 }, { x: xm + s * 0.015, y: 0.2 }], 0.03, fer, graine);
  const poignee = rectangleArrondi(xm + s * 0.015, 0.22, 0.06, 0.13, 0.025);
  bloc(ctx, poignee, eclaircir(bois, 0.3), graine, { ep: 0.018, biseau: 0.02 });
}

export const puits: DessinPose = (d) => {
  const { fiche, graine, modele, usure } = d;
  const R = fiche.rayon;
  const H = fiche.hauteur;
  const pierre = d.nuance((modele !== 2 && d.teinte) || eclaircir(PALETTE.pierre, 0.1), 1, 0.09);
  const bois = d.nuance((modele === 2 && d.teinte) || '#8f5f3a', 2, 0.13);
  const sx = d.tirage(5) < 0.5 ? -1 : 1;

  if (modele === 2) {
    const c = R - 0.1;
    const carre = rectangle(0, 0, R * 1.86, R * 1.86);
    const poteaux = [-1, 1].map((s) => ({ x: s * (R - 0.11), y: 0 }));
    return [
      objet('exterieurBas', [carre], (ctx) => {
        herbes(ctx, carre, graine, 0.45);
        remplir(ctx, carre, assombrir(bois, 0.6));
        fondDePuits(ctx, R - 0.26, graine, '#7a583c', 6);
        contourEncre(ctx, rectangle(0, 0, (R - 0.26) * 2, (R - 0.26) * 2), { ep: 0.024, graine });
        // Rondins croisés aux angles, deux par deux, comme une cabane.
        for (const s of [-1, 1]) {
          ombreContact(ctx, rectangle(0, s * c, R * 2, 0.2), 0.05, 0.5);
          rondin(ctx, 0, s * c, R * 2, 0.2, d.nuance(bois, 20 + s, 0.12), { graine: graine + s });
        }
        for (const s of [-1, 1]) {
          ombreContact(ctx, rectangle(s * c, 0, 0.2, R * 2), 0.05, 0.55);
          rondin(ctx, s * c, 0, R * 2, 0.2, d.nuance(eclaircir(bois, 0.08), 24 + s, 0.12), { angle: Math.PI / 2, graine: graine + 5 + s });
        }
        seau(ctx, sx * R * 0.52, R * 0.74, 0.145, eclaircir(bois, 0.2), graine + 3);
      }, (ctx, env) => ombreVolume(ctx, carre, H * 0.8, env)),
      objet('exterieurHaut', [], (ctx) => {
        treuil(ctx, d, (R - 0.11) * 2, 0.14, bois);
        for (const p of poteaux) poteau(ctx, p.x, p.y, 0.17, eclaircir(bois, 0.25), graine + p.x, true);
      }, (ctx, env) => {
        for (const p of poteaux) ombreVolume(ctx, ovale(p.x, p.y, 0.085, 0.085), 1.5, env);
        ombreSuspendue(ctx, rectangle(0, 0, R * 1.8, 0.14), 1.4, env);
      }),
    ];
  }

  const rond = ovale(0, 0, R, R, graine, 0.01, 0, 48);
  const poteaux = [-1, 1].map((s) => ({ x: s * R * 0.8, y: 0 }));
  const pied = objet('exterieurBas', [rond], (ctx) => {
    herbes(ctx, rond, graine, 0.45);
    remplir(ctx, rond, assombrir(PALETTE.joint, 0.5));
    fondDePuits(ctx, R * 0.62, graine, pierre);
    anneauPierres(ctx, R * 0.6, R * 0.985, 13 + Math.floor(d.tirage(6) * 3), pierre, graine);
    voilePeint(ctx, rond, { graine, force: 0.22, taille: 1.6 });
    contourEncre(ctx, ovale(0, 0, R * 0.6, R * 0.6, graine, 0.01, 0, 40), { ep: 0.03, graine });
    contourEncre(ctx, rond, { ep: 0.04, graine });
    seau(ctx, sx * R * 0.46, R * 0.68, 0.15, eclaircir(bois, 0.18), graine + 3);
  }, (ctx, env) => ombreVolume(ctx, rond, H, env));

  if (modele === 0) {
    return [
      pied,
      objet('exterieurHaut', [], (ctx) => {
        treuil(ctx, d, R * 1.6, 0.17, bois);
        for (const p of poteaux) {
          // Poteau de bois, contrefiche en travers de la margelle.
          latte(ctx, p.x, 0, 0.42, 0.1, d.nuance(bois, 30, 0.08), { angle: Math.PI / 2, graine: graine + p.x, usure, ep: 0.024 });
          poteau(ctx, p.x, 0, 0.2, eclaircir(bois, 0.26), graine + p.x);
        }
        // Corde qui plonge vers l'eau.
        corde(ctx, [{ x: 0.02, y: 0.08 }, { x: 0.03, y: 0.19 }], 0.024);
      }, (ctx, env) => {
        for (const p of poteaux) ombreVolume(ctx, rectangle(p.x, p.y, 0.18, 0.18), 1.6, env);
        ombreSuspendue(ctx, rectangle(0, 0, R * 1.7, 0.16), 1.5, env);
      }),
    ];
  }

  const demi = R * 0.44;
  const X = R * 1.08;
  const pans = [-1, 1].map((s) => {
    const n = 10;
    const bas = Array.from({ length: n + 1 }, (_, i) => ({ x: X - (2 * X * i) / n, y: s * (demi + (hacher(graine, i, s, 8) - 0.5) * 0.035) }));
    return { s, forme: [{ x: -X, y: 0 }, { x: X, y: 0 }, ...bas] };
  });
  const tuile = d.nuance(PALETTE.toitBardeau, 7, 0.14);
  return [
    pied,
    objet('exterieurHaut', [], (ctx) => {
      for (const { s, forme } of pans) {
        ombreContact(ctx, forme, 0.05, 0.5);
        bardeaux(ctx, forme, { angle: (s * Math.PI) / 2, teinte: tuile, graine: graine + s, rang: 0.15, largeur: 0.13, usure });
        eclairerPan(ctx, forme, (s * Math.PI) / 2, 0.45);
        contourEncre(ctx, forme, { ep: 0.034, graine: graine + s });
      }
      // Faîtière : planche clouée, un peu plus longue que le toit.
      ombreContact(ctx, rectangle(0, 0, X * 2, 0.1), 0.03, 0.4);
      latte(ctx, 0, 0, X * 2 + 0.08, 0.1, eclaircir(tuile, 0.22), { graine: graine + 6, usure, ep: 0.026, relief: 1 });
      for (const k of [-0.42, 0, 0.42]) rivet(ctx, k * X * 2, 0, 0.012);
    }, (ctx, env) => {
      ombreSuspendue(ctx, rectangle(0, 0, X * 2, demi * 2), 1.9, env);
      for (const p of poteaux) ombreVolume(ctx, rectangle(p.x, p.y, 0.15, 0.15), 1.9, env);
    }),
  ];
};

export const abreuvoir: DessinPose = (d) => {
  const { fiche, graine, modele, usure } = d;
  const { l, h, hauteur: H } = fiche;
  const plein = rectangle(0, 0, l, h);
  const ombre = (ctx: Ctx, env: Env): void => ombreVolume(ctx, plein, H, env);

  if (modele === 0) {
    const bois = d.nuance(d.teinte ?? '#94623a', 1, 0.13);
    return [
      objet('exterieurBas', [plein], (ctx) => {
        herbes(ctx, plein, graine, 0.4);
        // Traverses qui dépassent dessous.
        for (const s of [-1, 1]) latte(ctx, s * l * 0.36, 0, h + 0.1, 0.14, assombrir(bois, 0.2), { angle: Math.PI / 2, graine: graine + s, usure, ep: 0.028 });
        const caisse = rectangle(0, 0, l - 0.04, h - 0.06);
        ombreContact(ctx, caisse, 0.05, 0.5);
        remplir(ctx, caisse, assombrir(bois, 0.5));
        eau(ctx, 0, 0, l / 2 - 0.1, h / 2 - 0.11, graine, 9);
        glace(ctx, rectangle(0, 0, l - 0.2, h - 0.22), graine);
        for (const s of [-1, 1]) latte(ctx, 0, s * (h / 2 - 0.075), l - 0.04, 0.095, d.nuance(eclaircir(bois, 0.14), 12 + s, 0.1), { graine: graine + 4 + s, usure, ep: 0.026, relief: 1 });
        for (const s of [-1, 1]) latte(ctx, s * (l / 2 - 0.08), 0, h - 0.15, 0.1, d.nuance(eclaircir(bois, 0.2), 15 + s, 0.1), { angle: Math.PI / 2, graine: graine + 8 + s, usure, ep: 0.026, relief: 1 });
        for (const x of [-0.27, 0.27]) for (const s of [-1, 1]) ferrure(ctx, x * l, s * (h / 2 - 0.075), 0.06, 0.12, { graine: graine + x, rivets: 1 });
        contourEncre(ctx, caisse, { ep: 0.034, graine });
      }, ombre),
    ];
  }

  if (modele === 1) {
    const pierre = d.nuance(d.teinte ?? eclaircir(PALETTE.pierre, 0.05), 1, 0.09);
    const bord = onduler(rectangleArrondi(0, 0, l, h, 0.09), 0.012, graine, 0.14);
    return [
      objet('exterieurBas', [bord], (ctx) => {
        herbes(ctx, bord, graine, 0.55);
        moellon(ctx, bord, pierre, graine, { ep: 0.02 });
        voilePeint(ctx, bord, { graine, force: 0.35, taille: 1.3 });
        // Le bloc est creusé d'un trait : arête usée, coups de ciseau.
        const creux = rectangleArrondi(0, 0, l - 0.21, h - 0.2, 0.1);
        remplir(ctx, rectangleArrondi(0, 0, l - 0.17, h - 0.16, 0.12), assombrir(pierre, 0.28));
        eau(ctx, 0, 0, l / 2 - 0.115, h / 2 - 0.11, graine, 6);
        glace(ctx, creux, graine);
        contourEncre(ctx, creux, { ep: 0.022, graine });
        for (let i = 0; i < 26; i++) {
          const x = (hacher(graine, i, 21) - 0.5) * (l - 0.2);
          const y = (i % 2 ? 1 : -1) * (h / 2 - 0.05);
          filet(ctx, [{ x, y: y - 0.02 }, { x: x + 0.025, y: y + 0.018 }], alpha(PALETTE.encreDouce, 0.45), 0.01);
        }
        ctx.fillStyle = alpha(melanger(PALETTE.mousse, PALETTE.herbeFoncee, 0.35), 0.6);
        ctx.beginPath();
        for (let i = 0; i < 70; i++) {
          const k = hacher(graine, i, 22);
          const x = (((Math.floor(i / 24) + d.tirage(8)) / 3) % 1 - 0.5) * (l - 0.2) + (k - 0.5) * 0.34;
          const y = h / 2 - 0.02 - 0.07 * hacher(graine, i, 23);
          const r = 0.008 + 0.014 * hacher(graine, i, 24);
          ctx.moveTo(x + r, y);
          ctx.arc(x, y, r, 0, 7);
        }
        ctx.fill();
        contourEncre(ctx, bord, { ep: 0.036, graine });
      }, ombre),
    ];
  }

  const ecorce = d.nuance(d.teinte ?? '#6f4b30', 1, 0.12);
  const forme = onduler(rectangleArrondi(0, 0, l, h * 0.94, 0.12), 0.03, graine, 0.16);
  return [
    objet('exterieurBas', [forme], (ctx) => {
      herbes(ctx, forme, graine, 0.5);
      for (const s of [-1, 1]) rondin(ctx, s * l * 0.3, 0, h + 0.12, 0.13, assombrir(ecorce, 0.1), { angle: Math.PI / 2 + s * 0.05, graine: graine + s });
      ombreContact(ctx, forme, 0.05, 0.5);
      rondin(ctx, 0, 0, l, h * 0.94, ecorce, { graine });
      // Bois mis à nu autour du creux, avec les coups d'herminette.
      const aubier = onduler(rectangleArrondi(0, -0.01, l - 0.2, h * 0.62, 0.15), 0.014, graine + 2, 0.1);
      remplir(ctx, aubier, eclaircir(PALETTE.boisClair, 0.24));
      filet(ctx, aubier, alpha(PALETTE.encre, 0.7), 0.016, true);
      eau(ctx, 0, -0.01, l / 2 - 0.15, h * 0.245, graine, 4);
      glace(ctx, rectangleArrondi(0, -0.01, l - 0.3, h * 0.49, h * 0.2), graine);
      for (let i = 0; i < 30; i++) {
        const a = (i / 30) * 6.283;
        const p = (k: number): Vec => ({ x: Math.sign(Math.cos(a)) * Math.min(Math.abs(Math.cos(a)) * 1.2, 1) * (l / 2 - 0.115) * k, y: -0.01 + Math.sign(Math.sin(a)) * Math.min(Math.abs(Math.sin(a)) * 1.6, 1) * h * 0.29 });
        filet(ctx, [p(1), p(0.985)], alpha(PALETTE.encreDouce, 0.4), 0.01);
      }
    }, (ctx, env) => ombreVolume(ctx, forme, H, env)),
  ];
};

// ---------------------------------------------------------------- Fontaine

/** Eau d'un grand bassin : fond de pavés deviné, ondes concentriques brisées, éclats de ciel. */
function bassin(ctx: Ctx, r: number, graine: number): void {
  const bord = ovale(0, 0, r, r, graine, 0.004, 0, 48);
  remplir(ctx, bord, '#2f789c');
  for (const [k, a] of [[0.9, 0.35], [0.74, 0.35], [0.55, 0.3]] as const) remplir(ctx, ovale(r * 0.06, r * 0.08, r * k, r * k, graine + k * 10, 0.05, 0, 40), alpha('#5fb4c8', a));
  for (const [couleur, decal, ep] of [[alpha(PALETTE.eau, 0.5), 0.02, 0.018], [alpha('#d8f3ea', 0.7), 0, 0.015]] as const) {
    ctx.strokeStyle = couleur;
    ctx.lineWidth = ep;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let c = 0; c < 4; c++) {
      for (let m = 0; m < 5; m++) {
        const a0 = ((m + hacher(graine, c, m, 83)) / 5) * 6.283;
        const long = 0.35 + 0.5 * hacher(graine, c, m, 84);
        for (let i = 0; i <= 8; i++) {
          const a = a0 + (long * i) / 8;
          const q = r * (0.55 + c * 0.115) + Math.sin(i * 1.4 + m) * 0.012;
          const [x, y] = [Math.cos(a) * q + decal, Math.sin(a) * q + decal];
          if (i) ctx.lineTo(x, y);
          else ctx.moveTo(x, y);
        }
      }
    }
    ctx.stroke();
  }
  ombreInterne(ctx, bord, 0.14, 0.45);
  const L = versLumiere(ctx);
  const al = Math.atan2(-L.y, -L.x);
  for (const [da, long, ep] of [[0.1, 0.3, 0.034], [0.62, 0.09, 0.028]] as const) {
    polyligneEncre(ctx, Array.from({ length: 11 }, (_, i) => ({ x: Math.cos(al + da + (i / 5 - 1) * long) * r * 0.88, y: Math.sin(al + da + (i / 5 - 1) * long) * r * 0.88 })), { ep, couleur: alpha('#f4fbea', 0.85), graine, effile: true });
  }
}

/** Ondes en couronne autour de `n` chutes, et écume là où l'eau tombe. */
function ruissellement(ctx: Ctx, r0: number, r1: number, n: number, graine: number, tour: number): void {
  const L = 0.16;
  for (let i = 0; i < n; i++) {
    const a = tour + (i / n) * 6.283;
    dans(ctx, 0, 0, a, () => {
      // Nappe qui déborde : ruban clair, filets d'eau, bord d'encre bleue.
      const nappe = [{ x: r0 - 0.03, y: -0.045 }, { x: r1, y: -0.07 }, { x: r1 + 0.02, y: 0 }, { x: r1, y: 0.07 }, { x: r0 - 0.03, y: 0.045 }];
      remplir(ctx, nappe, alpha('#bfe6ea', 0.85));
      for (const v of [-0.6, -0.1, 0.45]) filet(ctx, [{ x: r0, y: v * 0.05 }, { x: r1, y: v * 0.085 }], '#f6fdf6', 0.014);
      filet(ctx, [nappe[0]!, nappe[1]!], alpha('#1f4a68', 0.8), 0.014);
      filet(ctx, [nappe[4]!, nappe[3]!], alpha('#1f4a68', 0.8), 0.014);
      for (const [k, al] of [[1, 0.75], [1.7, 0.45], [2.5, 0.25]] as const) filet(ctx, Array.from({ length: 13 }, (_, j) => ({ x: r1 + Math.cos(-1.9 + (j / 12) * 3.8) * L * 0.4 * k, y: Math.sin(-1.9 + (j / 12) * 3.8) * L * 0.62 * k })), alpha('#e4f7f0', al), 0.014);
      ctx.fillStyle = '#f7fdf8';
      ctx.beginPath();
      for (let j = 0; j < 9; j++) {
        const x = r1 + (hacher(graine, i, j, 1) - 0.35) * 0.09;
        const y = (hacher(graine, i, j, 2) - 0.5) * 0.2;
        const r = 0.01 + 0.016 * hacher(graine, i, j, 3);
        ctx.moveTo(x + r, y);
        ctx.arc(x, y, r, 0, 7);
      }
      ctx.fill();
    });
  }
}

export const fontaine: DessinPose = (d) => {
  const { fiche, graine, modele } = d;
  const R = fiche.rayon;
  const H = fiche.hauteur;
  const pierre = d.nuance(d.teinte ?? eclaircir(PALETTE.pierreClaire, 0.06), 1, 0.07);

  if (modele === 0) {
    const bord = ovale(0, 0, R, R, graine, 0.006, 0, 64);
    const vasque = ovale(0, 0, 0.44, 0.44, graine, 0.01, 0, 40);
    return [
      objet('exterieurBas', [bord], (ctx) => {
        herbes(ctx, bord, graine, 0.18);
        remplir(ctx, bord, assombrir(PALETTE.joint, 0.45));
        bassin(ctx, R * 0.8, graine);
        glace(ctx, ovale(0, 0, R * 0.8, R * 0.8, graine, 0.004, 0, 48), graine);
        anneauPierres(ctx, R * 0.93, R * 0.99, 22, assombrir(pierre, 0.16), graine + 40, { ep: 0.018, saillie: 0.01 });
        anneauPierres(ctx, R * 0.79, R * 0.945, 16, pierre, graine, { saillie: 0.012 });
        contourEncre(ctx, bord, { ep: 0.042, graine });
      }, (ctx, env) => ombreVolume(ctx, bord, H, env)),
      objet('exterieurHaut', [], (ctx) => {
        ombreContact(ctx, vasque, 0.12, 0.5);
        ruissellement(ctx, 0.4, 0.64, 6, graine, d.tirage(5));
        bosse(ctx, vasque, pierre, graine, { ep: 0.032, volume: 0.45 });
        // Godrons taillés sur la lèvre de la vasque.
        for (let i = 0; i < 24; i++) {
          const a = (i / 24) * 6.283;
          filet(ctx, [{ x: Math.cos(a) * 0.35, y: Math.sin(a) * 0.35 }, { x: Math.cos(a) * 0.425, y: Math.sin(a) * 0.425 }], alpha(PALETTE.encreDouce, 0.55), 0.012);
        }
        eau(ctx, 0, 0, 0.33, 0.33, graine + 2);
        glace(ctx, ovale(0, 0, 0.33, 0.33, 1, 0), graine + 2);
        // Bouton central d'où l'eau jaillit.
        ruissellement(ctx, 0.08, 0.17, 5, graine + 3, d.tirage(6) + 0.4);
        bosse(ctx, ovale(0, 0, 0.115, 0.115, graine, 0.02), pierre, graine + 1, { ep: 0.022 });
        const jet = Array.from({ length: 14 }, (_, i) => {
          const a = (i / 14) * 6.283;
          const r = i % 2 ? 0.045 : 0.075;
          return { x: Math.cos(a) * r, y: Math.sin(a) * r };
        });
        remplir(ctx, jet, '#f4fcf8');
        filet(ctx, jet, alpha('#3b7f9a', 0.7), 0.01, true);
      }, (ctx, env) => ombreEntre(ctx, vasque, H, H + 0.55, env)),
    ];
  }

  const t = Math.PI / 8;
  const oct = (r: number): Vec[] => polygoneRegulier(0, 0, r, 8, t);
  const marche = oct(R * 1.03);
  const socle = oct(0.45);
  const bronze = d.nuance('#86b39c', 2, 0.08);
  return [
    objet('exterieurBas', [marche], (ctx) => {
      herbes(ctx, marche, graine, 0.18);
      cadrePierres(ctx, marche, oct(R * 0.93), 2, assombrir(pierre, 0.13), graine + 30, 0.018);
      remplir(ctx, oct(R * 0.94), assombrir(PALETTE.joint, 0.4));
      ctx.save();
      tracer(ctx, oct(R * 0.8));
      ctx.clip();
      bassin(ctx, R * 0.8, graine);
      glace(ctx, oct(R * 0.8), graine);
      ctx.restore();
      ombreInterne(ctx, oct(R * 0.8), 0.16, 0.45);
      cadrePierres(ctx, oct(R * 0.955), oct(R * 0.775), 1, pierre, graine, 0.026);
      contourEncre(ctx, oct(R * 0.775), { ep: 0.026, graine });
      contourEncre(ctx, marche, { ep: 0.042, graine });
    }, (ctx, env) => ombreVolume(ctx, marche, H, env)),
    objet('exterieurHaut', [], (ctx) => {
      ombreContact(ctx, socle, 0.12, 0.55);
      ruissellement(ctx, 0.42, 0.62, 4, graine, 0);
      bloc(ctx, socle, pierre, graine, { ep: 0.032, biseau: 0.07 });
      bloc(ctx, oct(0.35), eclaircir(pierre, 0.12), graine + 1, { ep: 0.02, biseau: 0.03, ombre: 0.03 });
      // Mascarons d'où l'eau sort.
      for (let i = 0; i < 4; i++) dans(ctx, 0, 0, (i / 4) * 6.283, () => bosse(ctx, ovale(0.4, 0, 0.045, 0.06, i, 0.04), '#b98d3f', i, { ep: 0.016, ombre: 0.02 }));
      porteuseEau(ctx, bronze, graine);
    }, (ctx, env) => {
      ombreEntre(ctx, socle, H * 0.5, 1, env);
      ombreEntre(ctx, ovale(0, 0, 0.17, 0.13), 1, 2.1, env);
    }),
  ];
};

/** Petite statue de bronze verdi : une porteuse d'eau, cruche sur l'épaule. */
function porteuseEau(ctx: Ctx, bronze: string, graine: number): void {
  dans(ctx, 0, 0, 0.3, () => {
    ctx.scale(1.28, 1.28);
    const robe = Array.from({ length: 28 }, (_, i) => {
      const a = (i / 28) * 6.283;
      const r = 0.235 + (i % 4 < 2 ? 0.014 : -0.01);
      return { x: Math.cos(a) * r, y: Math.sin(a) * r * 0.92 };
    });
    bosse(ctx, robe, assombrir(bronze, 0.12), graine, { ep: 0.022, volume: 0.6 });
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * 6.283 + 0.1;
      filet(ctx, [{ x: Math.cos(a) * 0.11, y: Math.sin(a) * 0.1 }, { x: Math.cos(a) * 0.215, y: Math.sin(a) * 0.195 }], alpha(assombrir(bronze, 0.7), 0.5), 0.009);
    }
    for (const s of [-1, 1]) membre(ctx, [{ x: s * 0.12, y: -0.01 }, { x: s * 0.165, y: 0.07 }, { x: 0.075 + s * 0.045, y: 0.14 }], 0.05, eclaircir(bronze, 0.22));
    bosse(ctx, ovale(0, -0.02, 0.16, 0.085, graine, 0.02), bronze, graine + 1, { ep: 0.018, ombre: 0.03 });
    bosse(ctx, ovale(-0.02, -0.03, 0.078, 0.086, graine, 0.03), eclaircir(bronze, 0.2), graine + 2, { ep: 0.018, ombre: 0.03 });
    bosse(ctx, ovale(-0.02, -0.085, 0.045, 0.04, graine, 0.03), eclaircir(bronze, 0.1), graine + 4, { ep: 0.014, ombre: 0.02 });
    // Cruche inclinée devant elle.
    bosse(ctx, ovale(0.08, 0.15, 0.075, 0.06, graine, 0.03, 0.6), '#c8964a', graine + 3, { ep: 0.018, ombre: 0.03 });
    remplir(ctx, ovale(0.125, 0.18, 0.026, 0.034, 1, 0.02, 0.6), PALETTE.encre);
  });
}
