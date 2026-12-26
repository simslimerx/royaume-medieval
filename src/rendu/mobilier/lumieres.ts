import { hacher } from '../alea';
import type { Lumiere, ObjetScene, Vec } from '../contrat';
import { contourEncre, remplir, tracer } from '../encre';
import { ovale, rectangle, rectangleArrondi } from '../formes';
import { lumiereFlamme } from '../lumieres';
import { braises, buchePour, litDeFeu } from '../meubles/feux';
import { allumage } from '../meubles/luminaires';
import { type Ctx, ferrure, filet, latte, moellon, rivet, rondin } from '../meubles/outils';
import { PALETTE, alpha, assombrir, eclaircir } from '../palette';
import { biseau, bomber, ombreContact, ombreInterne, ombreSuspendue, ombreVolume } from '../volume';
import { bloc, bosse, dans, feu, herbes, lanterne, objet, ombreEntre, tige, volute } from './outils';
import type { DemandePose, DessinPose } from './registre';

/** Lumières d'extérieur : éteintes le jour, allumées avec la nuit. Rayon du halo écrit dans la fiche. */

const lueur = (d: DemandePose, x: number, y: number, intensite: number): Lumiere => lumiereFlamme(x, y, d.fiche.lumiere!.rayon, intensite);

// ---------------------------------------------------------------- Torche

/** Un peu plus grosse que nature, pour rester lisible quand on dézoome. */
const GROS = 1.25;

export const torcheJardin: DessinPose = (d) => {
  const { fiche, graine, modele } = d;
  const H = fiche.hauteur;
  const bois = d.nuance(d.teinte ?? '#8a5a36', 1, 0.14);

  const allumer = (objets: ObjetScene[], y: number): ObjetScene[] => objets.map((o, i) => (i ? { ...o, lumieres: () => [lueur(d, 0, y, 1)] } : o));

  if (modele === 0) {
    // Bâton un peu penché, calé par des cailloux : la tête huilée est vers y négatif.
    const tete = { x: (d.tirage(3) - 0.5) * 0.06, y: -0.1 };
    const pied = { x: 0, y: 0.13 };
    const a = Math.atan2(tete.y - pied.y, tete.x - pied.x);
    const cailloux = [0, 1, 2, 3].map((i) => {
      const b = 0.2 + (i / 4) * 6.283 + d.tirage(10 + i) * 0.5;
      return ovale(pied.x + Math.cos(b) * 0.09, pied.y + Math.sin(b) * 0.08, 0.06, 0.045, graine + i, 0.12, b + 1.57, 10);
    });
    return allumer([
      objet('exterieurBas', [ovale(pied.x, pied.y, 0.11, 0.1)], (ctx) => {
        ctx.scale(GROS, GROS);
        herbes(ctx, ovale(pied.x, pied.y, 0.12, 0.11), graine, 0.8);
        cailloux.forEach((p, i) => moellon(ctx, p, PALETTE.pierreGrise, graine + i, { rond: true, ep: 0.018 }));
      }, () => {}),
      objet('exterieurHaut', [], (ctx, env) => {
        ctx.scale(GROS, GROS);
        const L = 0.25;
        ombreContact(ctx, rectangle((tete.x + pied.x) / 2, (tete.y + pied.y) / 2, L, 0.05, a), 0.03, 0.4);
        rondin(ctx, (tete.x + pied.x) / 2, (tete.y + pied.y) / 2, L, 0.07, bois, { angle: a, graine });
        // Chiffon enroulé, roussi au bout.
        const chiffon = ovale(tete.x, tete.y, 0.088, 0.08, graine, 0.06, 0, 20);
        bosse(ctx, chiffon, d.nuance('#c9b083', 4, 0.1), graine, { ep: 0.024, volume: 0.6 });
        for (const k of [-0.5, 0, 0.5]) filet(ctx, [{ x: tete.x - 0.07, y: tete.y + k * 0.09 + 0.012 }, { x: tete.x + 0.07, y: tete.y + k * 0.09 - 0.015 }], alpha(PALETTE.encreDouce, 0.75), 0.011);
        const suie = ovale(tete.x, tete.y - 0.01, 0.05, 0.046, graine + 1, 0.12, 0, 14);
        remplir(ctx, suie, '#33232a');
        ombreInterne(ctx, suie, 0.02, 0.4);
        for (const [u, v] of [[-0.018, 0.005], [0.014, -0.018], [0.01, 0.014]] as const) remplir(ctx, ovale(tete.x + u, tete.y + v, 0.01, 0.008, 1, 0, 0, 7), '#7a5a4a');
        feu(ctx, env, tete.x, tete.y - 0.01, 0.092, graine);
      }, (ctx, env) => {
        ombreVolume(ctx, ovale(0, 0.03, 0.03, 0.03), H, env);
        ombreEntre(ctx, ovale(0, 0.03, 0.075, 0.075), H - 0.22, H, env);
      }),
    ], tete.y * GROS);
  }

  const fer = d.nuance(PALETTE.fer, 2);
  return allumer([
    objet('exterieurBas', [ovale(0, 0, 0.14, 0.14)], (ctx) => {
      ctx.scale(GROS, GROS);
      herbes(ctx, ovale(0, 0, 0.16, 0.16), graine, 0.8);
      bosse(ctx, ovale(0, 0, 0.15, 0.145, graine, 0.1), PALETTE.terre, graine, { ep: 0.018, volume: 0.35 });
    }, (ctx, env) => ombreVolume(ctx, ovale(0, 0, 0.04, 0.04), H, env)),
    objet('exterieurHaut', [], (ctx, env) => {
      ctx.scale(GROS, GROS);
      // Corbeille : six griffes de fer autour d'un paquet de copeaux.
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * 6.283 + d.tirage(3);
        tige(ctx, [{ x: Math.cos(a) * 0.05, y: Math.sin(a) * 0.05 }, { x: Math.cos(a) * 0.17, y: Math.sin(a) * 0.17 }], 0.02, fer, graine + i);
      }
      const fond = ovale(0, 0, 0.125, 0.125, graine, 0.02, 0, 26);
      ombreContact(ctx, fond, 0.04, 0.5);
      remplir(ctx, fond, '#3a2a2c');
      for (let i = 0; i < 6; i++) latte(ctx, (hacher(graine, i, 1) - 0.5) * 0.09, (hacher(graine, i, 2) - 0.5) * 0.09, 0.13, 0.034, d.nuance('#a2713f', 20 + i, 0.2), { angle: hacher(graine, i, 3) * 3.1, graine: graine + i, ep: 0.012 });
      feu(ctx, env, 0, 0, 0.105, graine);
      filet(ctx, fond, PALETTE.encre, 0.044, true);
      filet(ctx, fond, eclaircir(fer, 0.16), 0.022, true);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * 6.283 + d.tirage(3);
        rivet(ctx, Math.cos(a) * 0.17, Math.sin(a) * 0.17, 0.015, fer);
      }
    }, (ctx, env) => ombreEntre(ctx, ovale(0, 0, 0.13, 0.13), H - 0.25, H, env)),
  ], 0);
};

// ---------------------------------------------------------------- Brasero

export const brasero: DessinPose = (d) => {
  const { fiche, graine, modele } = d;
  const R = fiche.rayon;
  const H = fiche.hauteur;
  const fer = d.nuance(d.teinte ?? '#56535a', 1, 0.08);
  const tour = d.tirage(2) * 2;
  /** Charbon noir le jour, rouge la nuit, flammes courtes par-dessus. */
  const foyer = (ctx: Ctx, zone: readonly Vec[], r: number, nuit: number, env: Parameters<typeof feu>[1]): void => {
    remplir(ctx, zone, '#2c2027');
    if (d.feu) {
      litDeFeu(ctx, d.feu, zone, 0, 0, r * 0.95, r * 0.95, graine, 62);
      for (let i = 0; i < 4; i++) buchePour(ctx, d.feu, (hacher(graine, i, 1) - 0.5) * r * 0.6, (i - 1.5) * r * 0.32, r * 1.15, (hacher(graine, i, 2) - 0.5) * 1.1, graine + i, 0.08);
      return ombreInterne(ctx, zone, r * 0.24, 0.5);
    }
    braises(ctx, zone, 0, 0, r * 0.95, r * 0.95, graine, 62, nuit < 0.02);
    if (nuit < 0.02) {
      // Bûchettes prêtes pour le soir.
      for (let i = 0; i < 4; i++) rondin(ctx, (hacher(graine, i, 1) - 0.5) * r * 0.6, (i - 1.5) * r * 0.32, r * 1.15, 0.075, d.nuance('#76503a', 10 + i, 0.12), { angle: (hacher(graine, i, 2) - 0.5) * 1.1, graine: graine + i, brule: i % 2 === 0 });
    }
    ombreInterne(ctx, zone, r * 0.24, 0.5 * (1 - nuit * 0.7));
    feu(ctx, env, 0, 0, r * 0.72, graine);
  };
  const lumieres = (): Lumiere[] => (d.feu ? [] : [{ ...lueur(d, 0, 0, 1.3), couleur: '#ffae69' }]);

  if (modele === 0) {
    const pieds = [0, 1, 2].map((i) => tour + (i / 3) * 6.283);
    const bord = ovale(0, 0, R * 0.8, R * 0.8, graine, 0.008, 0, 40);
    return [
      objet('exterieurBas', [ovale(0, 0, R * 0.6, R * 0.6)], (ctx) => {
        for (const a of pieds) {
          const p = { x: Math.cos(a) * R * 0.97, y: Math.sin(a) * R * 0.97 };
          ombreContact(ctx, ovale(p.x, p.y, 0.05, 0.05), 0.05, 0.5);
          tige(ctx, [{ x: p.x * 0.6, y: p.y * 0.6 }, p], 0.045, fer, graine + a);
          bosse(ctx, ovale(p.x, p.y, 0.055, 0.04, graine, 0.04, a), eclaircir(fer, 0.1), graine, { ep: 0.02 });
        }
      }, (ctx, env) => pieds.forEach((a) => ombreVolume(ctx, ovale(Math.cos(a) * R * 0.8, Math.sin(a) * R * 0.8, 0.035, 0.035), H * 0.7, env))),
      {
        ...objet('exterieurHaut', [], (ctx, env) => {
          ombreContact(ctx, bord, 0.1, 0.5);
          // Deux poignées en anneau.
          for (const s of [0.5, 0.5 + Math.PI]) dans(ctx, Math.cos(tour + s) * R * 0.84, Math.sin(tour + s) * R * 0.84, 0, () => {
            const anneau = ovale(0, 0, 0.055, 0.055, 1, 0, 0, 18);
            filet(ctx, anneau, PALETTE.encre, 0.042, true);
            filet(ctx, anneau, eclaircir(fer, 0.3), 0.017, true);
          });
          bosse(ctx, bord, fer, graine, { ep: 0.034, volume: 0.7 });
          filet(ctx, ovale(0, 0, R * 0.735, R * 0.735, graine, 0.008, 0, 40), alpha(eclaircir(fer, 0.55), 0.8), 0.016, true);
          for (let i = 0; i < 12; i++) rivet(ctx, Math.cos((i / 12) * 6.283) * R * 0.735, Math.sin((i / 12) * 6.283) * R * 0.735, 0.011, fer);
          const zone = ovale(0, 0, R * 0.64, R * 0.64, graine + 1, 0.01, 0, 36);
          foyer(ctx, zone, R * 0.64, allumage(env), env);
          contourEncre(ctx, zone, { ep: 0.024, graine });
        }, (ctx, env) => ombreEntre(ctx, bord, H * 0.6, H, env)),
        lumieres,
      },
    ];
  }

  const c = R * 0.7;
  const carre = rectangleArrondi(0, 0, c * 2, c * 2, 0.03);
  const coins = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;
  return [
    objet('exterieurBas', coins.map(([x, y]) => ovale(x * R * 0.82, y * R * 0.82, 0.05, 0.05)), (ctx) => {
      for (const [x, y] of coins) {
        tige(ctx, [{ x: x * c * 0.8, y: y * c * 0.8 }, { x: x * R * 0.88, y: y * R * 0.88 }], 0.05, fer, graine + x);
        bosse(ctx, ovale(x * R * 0.88, y * R * 0.88, 0.05, 0.05, graine, 0.04), eclaircir(fer, 0.1), graine, { ep: 0.02 });
      }
    }, (ctx, env) => coins.forEach(([x, y]) => ombreVolume(ctx, ovale(x * R * 0.85, y * R * 0.85, 0.035, 0.035), H * 0.5, env))),
    {
      ...objet('exterieurHaut', [], (ctx, env) => {
        ombreContact(ctx, carre, 0.1, 0.5);
        foyer(ctx, carre, c, allumage(env), env);
        // Bandes de fer : cadre riveté, barreaux recourbés vers l'intérieur.
        for (const s of [-1, 1]) {
          ferrure(ctx, 0, s * (c - 0.03), c * 2, 0.08, { couleur: fer, graine: graine + s, rivets: 5 });
          ferrure(ctx, s * (c - 0.03), 0, c * 2, 0.08, { couleur: fer, angle: Math.PI / 2, graine: graine + 2 + s, rivets: 5 });
        }
        for (const [x, y] of coins) {
          bloc(ctx, rectangle(x * (c - 0.02), y * (c - 0.02), 0.12, 0.12, 0.78), eclaircir(fer, 0.1), graine + x, { ep: 0.022, biseau: 0.035 });
          rivet(ctx, x * (c - 0.02), y * (c - 0.02), 0.016, fer);
        }
      }, (ctx, env) => ombreEntre(ctx, carre, H * 0.35, H, env)),
      lumieres,
    },
  ];
};

// ---------------------------------------------------------------- Lanternes

export const lanterneJardin: DessinPose = (d) => {
  const { fiche, graine, modele } = d;
  const R = fiche.rayon;
  const H = fiche.hauteur;
  const lumieres = (): Lumiere[] => [lueur(d, 0, 0, 0.95)];

  if (modele === 0) {
    const pierre = ovale(0, 0.01, R, R * 0.9, graine, 0.09, 0, 22);
    const fer = d.nuance(d.teinte ?? (d.tirage(3) < 0.5 ? PALETTE.fer : PALETTE.cuivre), 1);
    const tour = Math.PI / 4 + (d.tirage(2) - 0.5) * 0.5;
    return [
      {
        ...objet('exterieurBas', [pierre], (ctx, env) => {
          herbes(ctx, pierre, graine, 0.75);
          moellon(ctx, pierre, d.nuance(PALETTE.pierre, 4, 0.12), graine, { ep: 0.03 });
          bomber(ctx, pierre, 0.25);
          lanterne(ctx, env, 0, 0, R * 0.72, 4, tour, fer, graine);
          // Anse rabattue.
          const anse = Array.from({ length: 11 }, (_, i) => ({ x: Math.cos(tour + 0.79 + (i / 10) * Math.PI) * R * 0.46, y: Math.sin(tour + 0.79 + (i / 10) * Math.PI) * R * 0.46 }));
          filet(ctx, anse, PALETTE.encre, 0.026);
          filet(ctx, anse, eclaircir(fer, 0.4), 0.01);
        }, (ctx, env) => {
          ombreVolume(ctx, pierre, 0.12, env);
          ombreVolume(ctx, rectangle(0, 0, R, R, tour - Math.PI / 4), H, env);
        }),
        lumieres,
      },
    ];
  }

  // Dé de pierre creusé de quatre fenêtres, sous un chapeau en pointe.
  const pierre = d.nuance(d.teinte ?? PALETTE.pierreGrise, 1, 0.09);
  const tour = (d.tirage(2) - 0.5) * 0.16;
  const base = rectangleArrondi(0, 0, R * 1.86, R * 1.86, 0.03, tour);
  return [
    {
      ...objet('exterieurBas', [base], (ctx, env) => {
        herbes(ctx, base, graine, 0.7);
        moellon(ctx, base, assombrir(pierre, 0.08), graine, { ep: 0.032 });
        lanterne(ctx, env, 0, 0, R * 1.06, 4, Math.PI / 4 + tour, eclaircir(pierre, 0.2), graine, 0.68);
        const cape = rectangle(0, 0, R * 1.02, R * 1.02, tour);
        biseau(ctx, cape, 0.05, 0.9);
        for (const p of cape) filet(ctx, [p, { x: 0, y: 0 }], alpha(PALETTE.encre, 0.65), 0.014);
        // Mousse sur un coin du chapeau.
        const m = cape[Math.floor(d.tirage(5) * 4)]!;
        ctx.save();
        tracer(ctx, cape);
        ctx.clip();
        for (let i = 0; i < 12; i++) remplir(ctx, ovale(m.x * (1 - hacher(graine, i) * 0.5) + (hacher(graine, i, 1) - 0.5) * 0.06, m.y * (1 - hacher(graine, i, 2) * 0.5), 0.016, 0.013, i, 0.1, 0, 8), alpha(PALETTE.mousse, 0.75));
        ctx.restore();
        bosse(ctx, ovale(0, 0, R * 0.15, R * 0.15, graine, 0.03), eclaircir(pierre, 0.32), graine, { ep: 0.02, ombre: 0.02 });
      }, (ctx, env) => {
        ombreVolume(ctx, base, 0.12, env);
        ombreVolume(ctx, rectangle(0, 0, R * 1.25, R * 1.25, tour), H * 1.2, env);
      }),
      lumieres,
    },
  ];
};

/** Lanterne tombée sur le flanc, éteinte : socle, verres entre leurs montants, chapeau et anneau. L'axe va du socle à l'anneau. */
function lanterneAuSol(d: DemandePose, cy: number, metal: string): ObjetScene {
  const { graine, modele } = d;
  const a = -0.45 + (d.tirage(21) - 0.5) * 1.1 + (d.tirage(22) < 0.5 ? Math.PI : 0);
  const w = modele ? 0.125 : 0.14;
  const verre: Vec[] = [{ x: -0.13, y: -w * 0.86 }, { x: 0.075, y: -w }, { x: 0.075, y: w }, { x: -0.13, y: w * 0.86 }];
  const socle = rectangleArrondi(-0.155, 0, 0.055, w * 2.05, 0.012);
  const chapeau: Vec[] = modele
    ? [{ x: 0.065, y: -w * 1.2 }, { x: 0.105, y: -w * 1.12 }, { x: 0.19, y: -0.04 }, { x: 0.19, y: 0.04 }, { x: 0.105, y: w * 1.12 }, { x: 0.065, y: w * 1.2 }]
    : [{ x: 0.065, y: -w * 1.18 }, { x: 0.1, y: -w * 1.05 }, { x: 0.135, y: -w * 0.5 }, { x: 0.2, y: -0.035 }, { x: 0.2, y: 0.035 }, { x: 0.135, y: w * 0.5 }, { x: 0.1, y: w * 1.05 }, { x: 0.065, y: w * 1.18 }];
  const silhouette: Vec[] = [{ x: -0.18, y: -w }, { x: 0.065, y: -w * 1.18 }, { x: 0.2, y: -0.035 }, { x: 0.2, y: 0.035 }, { x: 0.065, y: w * 1.18 }, { x: -0.18, y: w }];
  const pose = (p: Vec): Vec => ({ x: Math.cos(a) * p.x - Math.sin(a) * p.y, y: cy + Math.sin(a) * p.x + Math.cos(a) * p.y });
  return objet('exterieurBas', [], (ctx) => {
    ctx.translate(0, cy);
    ctx.rotate(a);
    ombreContact(ctx, silhouette, 0.07, 0.5);
    const anneau = ovale(0.232, 0.008, 0.038, 0.032, 1, 0, 0, 20);
    filet(ctx, anneau, PALETTE.encre, 0.032, true);
    filet(ctx, anneau, eclaircir(metal, 0.3), 0.013, true);
    // Verre éteint : gris-vert, plus clair du côté du ciel, bout de chandelle au fond.
    remplir(ctx, verre, '#7f9995');
    remplir(ctx, [{ x: -0.13, y: -w * 0.3 }, { x: 0.075, y: -w * 0.36 }, { x: 0.075, y: w * 0.36 }, { x: -0.13, y: w * 0.3 }], '#a9c3bd');
    const cire = rectangleArrondi(-0.085, 0.005, 0.085, 0.045, 0.014);
    remplir(ctx, cire, '#e9d9b0');
    filet(ctx, cire, alpha(PALETTE.encre, 0.75), 0.011, true);
    filet(ctx, [{ x: -0.044, y: 0.005 }, { x: -0.022, y: 0 }], PALETTE.encre, 0.01);
    for (const [y0, l] of [[-w * 0.16, 0.05], [w * 0.55, 0.035]] as const) remplir(ctx, [{ x: -0.03, y: y0 - 0.02 }, { x: -0.03 + l, y: y0 - 0.02 }, { x: -0.06 + l, y: y0 + 0.03 }, { x: -0.06, y: y0 + 0.03 }], alpha('#fffdf0', 0.5));
    ombreInterne(ctx, verre, 0.035, 0.4);
    const montants = modele ? [-0.96, -0.02, 0.96] : [-0.95, -0.34, 0.34, 0.95];
    for (const k of montants) {
      const t = [{ x: -0.13, y: w * 0.88 * k }, { x: 0.07, y: w * k }];
      filet(ctx, t, PALETTE.encre, 0.03);
      filet(ctx, t, eclaircir(metal, k < 0 ? 0.3 : 0.1), 0.013);
    }
    if (d.tirage(24) < 0.6) {
      // Une vitre s'est fêlée en tombant.
      const y0 = modele ? w * 0.45 : -w * 0.64;
      for (const [x, y] of [[0.05, -0.03], [0.045, 0.028], [-0.045, 0.02]] as const) filet(ctx, [{ x: -0.03, y: y0 }, { x: -0.03 + x, y: y0 + y }], alpha('#f4fbf4', 0.85), 0.007);
    }
    bloc(ctx, socle, metal, graine, { ep: 0.026, biseau: 0.018, ombre: 0.02 });
    bloc(ctx, chapeau, eclaircir(metal, 0.1), graine + 1, { ep: 0.028, biseau: 0.022, ombre: 0.025 });
    for (const s of [-1, 1]) filet(ctx, [{ x: 0.1, y: s * w * 0.5 }, { x: 0.18, y: s * 0.018 }], alpha(PALETTE.encre, 0.6), 0.011);
  }, (ctx, env) => ombreVolume(ctx, silhouette.map(pose), 0.16, env));
}

export const lanterneMurale: DessinPose = (d) => {
  const { fiche, graine, modele } = d;
  const H = fiche.hauteur;
  const y = fiche.portee ?? 0.46;
  const metal = d.nuance((modele === 0 && d.teinte) || (modele ? PALETTE.cuivre : PALETTE.fer), 1);
  const bois = d.nuance((modele === 1 && d.teinte) || '#8f5f3a', 2, 0.13);
  const r = modele ? 0.185 : 0.2;
  if (d.decroche) return [lanterneAuSol(d, y, metal)];
  return [
    {
      ...objet('exterieurHaut', [], (ctx, env) => {
        if (modele === 0) {
          ferrure(ctx, 0, 0.03, 0.26, 0.075, { couleur: metal, graine, rivets: 2 });
          for (const s of [-1, 1]) tige(ctx, volute(0.05, 0.28, s), 0.024, metal, graine + s);
          tige(ctx, [{ x: 0, y: 0.05 }, { x: 0, y: y + 0.04 }], 0.045, metal, graine);
        } else {
          latte(ctx, 0, 0.045, 0.3, 0.09, assombrir(bois, 0.1), { graine: graine + 1, ep: 0.028 });
          for (const s of [-1, 1]) latte(ctx, s * 0.065, 0.16, 0.24, 0.05, assombrir(bois, 0.18), { angle: Math.PI / 2 + s * 0.42, graine: graine + 2 + s, ep: 0.02 });
          latte(ctx, 0, y * 0.5 + 0.02, y, 0.09, eclaircir(bois, 0.14), { angle: Math.PI / 2, graine, ep: 0.028, relief: 1 });
          rivet(ctx, 0, 0.05, 0.016);
        }
        lanterne(ctx, env, 0, y, r, modele ? 4 : 6, modele ? Math.PI / 4 : 0, metal, graine);
      }, (ctx, env) => {
        ombreSuspendue(ctx, rectangle(0, y / 2, 0.06, y), H, env);
        ombreEntre(ctx, ovale(0, y, r * 0.85, r * 0.85, 1, 0, 0, 8), H - 0.5, H - 0.1, env);
      }),
      lumieres: () => [lueur(d, 0, y, 1.05)],
    },
  ];
};
