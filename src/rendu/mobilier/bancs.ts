import { hacher } from '../alea';
import { contourEncre, petitsTraits, remplir } from '../encre';
import { rectangle, rectangleArrondi } from '../formes';
import { filet, latte, moellon, onduler, rivet, rondin } from '../meubles/outils';
import { PALETTE, alpha, assombrir, eclaircir, melanger } from '../palette';
import { voilePeint } from '../textures';
import { biseau, ombreContact, ombreSuspendue, ombreVolume } from '../volume';
import { herbes, objet } from './outils';
import type { DessinPose } from './registre';

export const bancJardin: DessinPose = (d) => {
  const { fiche, graine, modele, usure } = d;
  const { l, h, hauteur: H } = fiche;

  if (modele === 0) {
    // Demi-tronc fendu posé en travers de deux rondins.
    const bois = d.nuance(d.teinte ?? PALETTE.boisClair, 1, 0.13);
    const ecorce = d.nuance('#6b482e', 2, 0.1);
    const assise = onduler(rectangleArrondi(0, 0, l, h * 0.74, 0.05), 0.014, graine, 0.1);
    const pieds = [-1, 1].map((s) => ({ x: s * l * (0.33 + 0.03 * d.tirage(3 + s)), a: Math.PI / 2 + (d.tirage(6 + s) - 0.5) * 0.12 }));
    return [
      objet('exterieurBas', pieds.map((p) => rectangle(p.x, 0, h * 0.98, 0.19, p.a)), (ctx) => {
        herbes(ctx, rectangle(0, 0, l * 0.8, h * 0.95), graine, 0.35);
        pieds.forEach((p, i) => rondin(ctx, p.x, 0, h, 0.2, ecorce, { angle: p.a, graine: graine + i }));
        ombreContact(ctx, assise, 0.07, 0.6);
        remplir(ctx, assise, ecorce);
        biseau(ctx, assise, 0.03, 0.8);
        latte(ctx, 0, 0, l - 0.03, h * 0.6, bois, { graine: graine + 4, usure: 1, ep: 0.014, arrondi: 0.03, relief: 0.6 });
        // Longue fente du bois qui sèche, et chevilles.
        const v = (d.tirage(9) - 0.5) * 0.08;
        filet(ctx, [{ x: l * 0.48, y: v }, { x: l * 0.3, y: v + 0.012 }, { x: l * 0.12, y: v - 0.004 }], alpha(PALETTE.encre, 0.75), 0.016);
        for (const p of pieds) for (const s of [-1, 1]) rivet(ctx, p.x, s * h * 0.17, 0.02, PALETTE.boisFonce);
        contourEncre(ctx, assise, { ep: 0.034, graine });
      }, (ctx, env) => {
        ombreSuspendue(ctx, assise, H, env);
        for (const p of pieds) ombreVolume(ctx, rectangle(p.x, 0, h * 0.9, 0.18, p.a), H, env);
      }),
    ];
  }

  if (modele === 1) {
    const bois = d.nuance(d.teinte ?? '#a26a3c', 1, 0.14);
    const dos = rectangle(0, -h / 2 + 0.06, l, 0.1);
    const siege = rectangle(0, 0.045, l - 0.1, h - 0.13);
    return [
      objet('exterieurBas', [siege], (ctx) => {
        herbes(ctx, rectangle(0, 0, l * 0.92, h * 0.9), graine, 0.3);
        remplir(ctx, siege, assombrir(bois, 0.75));
        // Trois lames d'assise, avec le jour entre elles.
        const w = (h - 0.17) / 3;
        for (let i = 0; i < 3; i++) latte(ctx, (hacher(graine, i, 1) - 0.5) * 0.02, -h / 2 + 0.155 + w * (i + 0.5), l - 0.13, w - 0.012, d.nuance(bois, 10 + i, 0.09), { graine: graine + i, usure, ep: 0.018 });
        for (const s of [-1, 1]) for (const v of [-0.045, 0.06, 0.165]) rivet(ctx, s * l * 0.36, v, 0.011);
        ombreContact(ctx, dos, 0.09, 0.55);
        // Accoudoirs, arrondis devant, puis le dossier plus haut que tout.
        for (const s of [-1, 1]) {
          const bras = rectangleArrondi(s * (l / 2 - 0.055), 0.02, 0.1, h - 0.06, 0.045);
          ombreContact(ctx, bras, 0.05, 0.5);
          latte(ctx, s * (l / 2 - 0.055), 0.02, h - 0.06, 0.1, eclaircir(bois, 0.12), { angle: Math.PI / 2, graine: graine + 6 + s, usure, ep: 0.026, arrondi: 0.045 });
          rivet(ctx, s * (l / 2 - 0.055), h / 2 - 0.07, 0.013);
        }
        latte(ctx, 0, -h / 2 + 0.06, l, 0.1, eclaircir(bois, 0.24), { graine: graine + 9, usure, ep: 0.032, relief: 1 });
        for (const x of [-0.3, 0, 0.3]) rivet(ctx, x * l, -h / 2 + 0.06, 0.013);
      }, (ctx, env) => {
        ombreVolume(ctx, siege, H, env);
        ombreVolume(ctx, dos, H * 2.1, env);
      }),
    ];
  }

  // Dalle épaisse sur deux dés de pierre.
  const pierre = d.nuance(d.teinte ?? eclaircir(PALETTE.pierre, 0.18), 1, 0.08);
  const dalle = onduler(rectangleArrondi(0, 0, l, h * 0.84, 0.04), 0.008, graine, 0.12);
  const des = [-1, 1].map((s) => rectangle(s * l * 0.33, 0, 0.3, h));
  return [
    objet('exterieurBas', des, (ctx) => {
      herbes(ctx, rectangle(0, 0, l * 0.9, h * 0.95), graine, 0.5);
      des.forEach((f, i) => moellon(ctx, f, assombrir(pierre, 0.14), graine + i, { ep: 0.028 }));
      ombreContact(ctx, dalle, 0.07, 0.55);
      moellon(ctx, dalle, pierre, graine + 5, { ep: 0.012 });
      voilePeint(ctx, dalle, { graine, force: 0.35, taille: 1.2 });
      // Bouchardage, filet taillé près du bord, mousse dans un coin, fêlure.
      petitsTraits(ctx, dalle, { graine, densite: 70, longueur: 0.05, angle: 0.8, desordre: 1.4, opacite: 0.35 });
      const f = rectangleArrondi(0, 0, l - 0.12, h * 0.84 - 0.12, 0.03);
      filet(ctx, f.map((p) => ({ x: p.x + 0.008, y: p.y + 0.008 })), alpha(PALETTE.jour, 0.7), 0.012, true);
      filet(ctx, f, alpha(PALETTE.encreDouce, 0.65), 0.012, true);
      const s = d.tirage(4) < 0.5 ? -1 : 1;
      ctx.fillStyle = alpha(melanger(PALETTE.mousse, PALETTE.herbeFoncee, 0.3), 0.6);
      ctx.beginPath();
      for (let i = 0; i < 46; i++) {
        const u = hacher(graine, i, 7) ** 1.7;
        const v = hacher(graine, i, 8) ** 1.7;
        const r = 0.01 + 0.016 * hacher(graine, i, 9) * (0.5 + usure);
        const x = s * (l / 2 - 0.03 - u * 0.4);
        const y = h * 0.42 - 0.03 - v * 0.18;
        ctx.moveTo(x + r, y);
        ctx.arc(x, y, r, 0, 7);
      }
      ctx.fill();
      const x = -s * l * (0.1 + 0.15 * d.tirage(5));
      filet(ctx, [{ x, y: -h * 0.41 }, { x: x + 0.03, y: -h * 0.22 }, { x: x - 0.02, y: -h * 0.08 }, { x: x + 0.05, y: h * 0.06 }], alpha(PALETTE.encre, 0.7), 0.014);
      contourEncre(ctx, dalle, { ep: 0.036, graine });
    }, (ctx, env) => {
      ombreSuspendue(ctx, dalle, H, env);
      for (const f of des) ombreVolume(ctx, f, H, env);
    }),
  ];
};

