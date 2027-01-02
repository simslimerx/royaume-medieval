import { creerAlea } from '../alea';
import type { Env, ObjetScene, Vec } from '../contrat';
import { TRAIT, contourEncre, ovaleEncre, polygoneEncre, polyligneEncre, remplir } from '../encre';
import { ovale, polygoneRegulier, rectangle } from '../formes';
import { lumiereFlamme } from '../lumieres';
import { PALETTE, alpha, assombrir, eclaircir, melanger, varierDe } from '../palette';
import { planches } from '../textures';
import { biseau, bomber, ombreContact, ombreSuspendue, ombreVolume, versLumiere } from '../volume';
import type { DessinPose } from './registre';
import { REVERBERES } from './reverberes';

type Ctx = CanvasRenderingContext2D;

const VERRE = '#a9c3bd';

/**
 * Lanterne vue du dessus : vitres inclinées en couronne, montants de fer, chapeau et anneau.
 * Le jour on voit le verre et ses reflets ; la nuit les vitres brillent.
 */
export function lanterne(ctx: Ctx, env: Env, x: number, y: number, r: number, cotes: number, angle: number, metal: string, graine: number, verre: string = VERRE, allume: string = PALETTE.vitreEclairee): void {
  const L = versLumiere(ctx);
  const dehors = polygoneRegulier(x, y, r, cotes, angle);
  const chapeau = polygoneRegulier(x, y, r * 0.5, cotes, angle);
  ombreContact(ctx, dehors, r * 0.35, 0.3 * (1 - env.nuit));
  for (let i = 0; i < cotes; i++) {
    const j = (i + 1) % cotes;
    const vitre = [dehors[i]!, dehors[j]!, chapeau[j]!, chapeau[i]!];
    const m = angle + ((i + 0.5) / cotes) * 6.283;
    const face = Math.cos(m) * L.x + Math.sin(m) * L.y;
    const jour = face > 0 ? eclaircir(verre, face * 0.55) : assombrir(verre, -face * 0.4);
    remplir(ctx, vitre, melanger(jour, face > 0.3 ? melanger(allume, '#fffbe8', 0.55) : allume, env.nuit));
    // Reflet en biais dans le verre.
    const p = (u: number, v: number): Vec => {
      const a = { x: vitre[0]!.x + (vitre[1]!.x - vitre[0]!.x) * u, y: vitre[0]!.y + (vitre[1]!.y - vitre[0]!.y) * u };
      const b = { x: vitre[3]!.x + (vitre[2]!.x - vitre[3]!.x) * u, y: vitre[3]!.y + (vitre[2]!.y - vitre[3]!.y) * u };
      return { x: a.x + (b.x - a.x) * v, y: a.y + (b.y - a.y) * v };
    };
    remplir(ctx, [p(0.28, 0.15), p(0.42, 0.15), p(0.56, 0.85), p(0.42, 0.85)], alpha('#fffdf0', 0.55 * (1 - env.nuit * 0.6)));
  }
  dehors.forEach((p, i) => polyligneEncre(ctx, [p, chapeau[i]!], { ep: r * 0.16, graine: graine + i, couleur: assombrir(metal, 0.35) }));
  contourEncre(ctx, dehors, { ep: TRAIT.moyen, graine });
  polygoneEncre(ctx, chapeau, metal, { ep: TRAIT.fin * 1.3, graine: graine + 1 });
  biseau(ctx, chapeau, r * 0.12, 1);
  ovaleEncre(ctx, x, y, r * 0.17, r * 0.17, eclaircir(metal, 0.35), { ep: TRAIT.fin, graine: graine + 2 });
}

/** Tige de fer ou poutre ronde : un trait d'encre, puis la matière, puis un filet de lumière. */
export function tige(ctx: Ctx, pts: readonly Vec[], ep: number, couleur: string, graine: number): void {
  const L = versLumiere(ctx);
  polyligneEncre(ctx, pts, { ep: ep + TRAIT.moyen * 1.3, graine });
  polyligneEncre(ctx, pts, { ep, graine, couleur, tremblement: 0 });
  polyligneEncre(ctx, pts.map((p) => ({ x: p.x + L.x * ep * 0.22, y: p.y + L.y * ep * 0.22 })), { ep: ep * 0.24, graine, couleur: eclaircir(couleur, 0.45), tremblement: 0 });
}

/** Volute : la tige avance puis s'enroule sur elle-même. */
export function volute(x0: number, y0: number, sens: number, l: number, cote: number): Vec[] {
  return Array.from({ length: 17 }, (_, i) => {
    const t = i / 16;
    const a = Math.PI * (1 - t * 1.75);
    const r = l * 0.5 * (1 - t * 0.55);
    return { x: x0 + sens * (l * 0.5 + Math.cos(a) * r), y: y0 + cote * Math.sin(a) * r * 0.8 };
  });
}

export const lampadaire: DessinPose = (d) => {
  const autre = REVERBERES[d.modele - 2];
  if (autre) return autre(d);
  const { fiche, graine, modele, teinte } = d;
  const alea = creerAlea(graine + modele * 13);
  const R = fiche.rayon;
  const portee = fiche.portee ?? R * 2;
  const H = fiche.hauteur;
  const rayonLueur = fiche.lumiere?.rayon ?? 4;
  const h1 = alea.suivant();
  const h2 = alea.suivant();
  const tour = alea.entre(-0.12, 0.12);
  const fer = varierDe(modele === 1 && teinte ? teinte : PALETTE.fer, h1, h2, 0.1);

  if (modele === 0) {
    const bois = varierDe(teinte ?? PALETTE.bois, h1, h2, 0.14);
    const x = portee;
    const poteau = rectangle(0, 0, R * 0.92, R * 0.92, tour);
    const bras = rectangle(portee * 0.16, 0, portee * 1.0, R * 0.42, 0);
    const pierres = Array.from({ length: 7 }, (_, i) => {
      const a = (i / 7) * 6.283 + alea.entre(-0.12, 0.12);
      const d = R * 0.86;
      return { p: ovale(Math.cos(a) * d, Math.sin(a) * d, R * 0.46, R * 0.32, graine + i, 0.16, a + Math.PI / 2, 9), c: varierDe(PALETTE.pierre, alea.suivant(), alea.suivant(), 0.13) };
    });
    const pied: ObjetScene = {
      couche: 'exterieurBas',
      dessiner(ctx) {
        ombreContact(ctx, ovale(0, 0, R * 1.2, R * 1.2), R * 0.7, 0.5);
        // Pierres qui calent le poteau.
        remplir(ctx, ovale(0, 0, R, R), assombrir(PALETTE.terre, 0.4));
        pierres.forEach(({ p, c }, i) => {
          polygoneEncre(ctx, p, c, { ep: TRAIT.moyen, graine: i });
          biseau(ctx, p, R * 0.14, 0.9);
        });
      },
      dessinerOmbre: (ctx, env) => ombreVolume(ctx, ovale(0, 0, R * 1.2, R * 1.2), 0.15, env),
    };
    const haut: ObjetScene = {
      couche: 'exterieurHaut',
      dessiner(ctx, env) {
        // Jambes de force sous la potence.
        for (const s of [-1, 1]) {
          const j = [{ x: R * 0.2, y: s * R * 0.5 }, { x: portee * 0.5, y: s * R * 0.1 }];
          polyligneEncre(ctx, j, { ep: R * 0.34, graine });
          polyligneEncre(ctx, j, { ep: R * 0.2, graine, couleur: assombrir(bois, 0.25) });
        }
        lanterne(ctx, env, x, 0, R * 1.06, 4, Math.PI / 4 + tour, fer, graine);
        // Crochet de fer entre le bout du bras et l'anneau de la lanterne.
        tige(ctx, [{ x: portee * 0.6, y: 0 }, { x, y: 0 }], R * 0.14, fer, graine + 6);
        planches(ctx, bras, { teinte: eclaircir(bois, 0.12), largeur: R * 0.4, longueur: 3, graine, usure: 0.6 });
        biseau(ctx, bras, R * 0.09, 1);
        contourEncre(ctx, bras, { ep: TRAIT.moyen, graine });
        // Poteau : bois de bout, avec ses cernes.
        remplir(ctx, poteau, eclaircir(bois, 0.24));
        for (let i = 1; i <= 3; i++) contourEncre(ctx, ovale(0.01, 0.01, R * 0.1 * i, R * 0.1 * i, graine + i, 0.12), { ep: TRAIT.detail, couleur: alpha(PALETTE.encreDouce, 0.7) });
        biseau(ctx, poteau, R * 0.14, 1);
        contourEncre(ctx, poteau, { ep: TRAIT.moyen * 1.15, graine: graine + 4 });
        ovaleEncre(ctx, x, 0, R * 0.13, R * 0.13, PALETTE.or, { ep: TRAIT.fin, graine });
      },
      dessinerOmbre(ctx, env) {
        ombreVolume(ctx, rectangle(0, 0, R * 0.42, R * 0.42), H, env);
        ombreSuspendue(ctx, rectangle(portee * 0.36, 0, portee * 1.42, R * 0.3), H * 0.94, env);
        ombreVolumeEntre(ctx, polygoneRegulier(x, 0, R * 0.9, 4, Math.PI / 4), H * 0.68, H * 0.85, env);
      },
      lumieres: () => [lumiereFlamme(x, 0, rayonLueur, 1.15)],
    };
    return [pied, haut];
  }

  const x = portee * 0.92;
  const socle = polygoneRegulier(0, 0, R * 1.25, 8, tour);
  const socle2 = polygoneRegulier(0, 0, R * 0.86, 8, tour);
  const pied: ObjetScene = {
    couche: 'exterieurBas',
    dessiner(ctx) {
      ombreContact(ctx, socle, R * 0.6, 0.5);
      polygoneEncre(ctx, socle, varierDe(PALETTE.pierre, h2, h1, 0.08), { ep: TRAIT.moyen, graine });
      biseau(ctx, socle, R * 0.18, 0.9);
      polygoneEncre(ctx, socle2, varierDe(PALETTE.pierreClaire, h1, h2, 0.06), { ep: TRAIT.fin, graine: graine + 1 });
      biseau(ctx, socle2, R * 0.14, 0.8);
    },
    dessinerOmbre: (ctx, env) => ombreVolume(ctx, socle, 0.3, env),
  };
  const haut: ObjetScene = {
    couche: 'exterieurHaut',
    dessiner(ctx, env) {
      for (const s of [-1, 1]) {
        for (const c of [-1, 1]) tige(ctx, volute(s * R * 0.2, c * R * 0.1, s, portee * 0.5, c), R * 0.13, fer, graine + s + c);
        tige(ctx, [{ x: 0, y: 0 }, { x: s * x, y: 0 }], R * 0.24, fer, graine + s);
        lanterne(ctx, env, s * x, 0, R * 0.78, 6, tour * s, fer, graine + s * 5);
      }
      const noeud = ovale(0, 0, R * 0.44, R * 0.44, graine, 0.03);
      polygoneEncre(ctx, noeud, fer, { ep: TRAIT.moyen, graine });
      bomber(ctx, noeud, 0.8);
      ovaleEncre(ctx, 0, 0, R * 0.18, R * 0.18, PALETTE.or, { ep: TRAIT.fin, graine });
    },
    dessinerOmbre(ctx, env) {
      ombreVolume(ctx, ovale(0, 0, R * 0.2, R * 0.2), H, env);
      ombreSuspendue(ctx, rectangle(0, 0, x * 2, R * 0.24), H * 0.9, env);
      for (const s of [-1, 1]) ombreVolumeEntre(ctx, polygoneRegulier(s * x, 0, R * 0.66, 6), H * 0.72, H * 0.9, env);
    },
    lumieres: () => [-1, 1].map((s) => lumiereFlamme(s * x, 0, rayonLueur, 0.72)),
  };
  return [pied, haut];
};

/** Ombre d'un volume suspendu entre deux hauteurs. */
export function ombreVolumeEntre(ctx: Ctx, poly: readonly Vec[], bas: number, haut: number, env: Env): void {
  const { dx, dy } = env.ombre;
  ombreVolume(ctx, poly.map((p) => ({ x: p.x + dx * bas, y: p.y + dy * bas })), haut - bas, env);
}
