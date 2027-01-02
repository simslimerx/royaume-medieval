import { creerAlea } from '../alea';
import type { ObjetScene, Vec } from '../contrat';
import { TRAIT, contourEncre, ligneEncre, ovaleEncre, polygoneEncre, polyligneEncre, remplir } from '../encre';
import { ovale, polygoneRegulier, rectangle, tourner } from '../formes';
import { lumiereFlamme } from '../lumieres';
import { PALETTE, alpha, assombrir, eclaircir, varier } from '../palette';
import { planches } from '../textures';
import { biseau, bomber, ombreContact, ombreSuspendue, ombreVolume } from '../volume';
import { lanterne, ombreVolumeEntre, tige, volute } from './luminaires';
import type { DessinPose } from './registre';

/** Autres modèles de lampadaire (les deux premiers sont dans `luminaires.ts`). Même place occupée, autre allure. */

type Ctx = CanvasRenderingContext2D;

const tourne = (poly: readonly Vec[], a: number): Vec[] => poly.map((p) => tourner(p, a));

/** Dalle à plusieurs côtés, taillée en gradins. */
function socle(ctx: Ctx, R: number, gradins: readonly (readonly Vec[])[], teinte: string, graine: number): void {
  ombreContact(ctx, gradins[0]!, R * 0.6, 0.5);
  gradins.forEach((g, i) => {
    polygoneEncre(ctx, g, eclaircir(teinte, i * 0.16), { ep: i ? TRAIT.fin : TRAIT.moyen, graine: graine + i });
    biseau(ctx, g, R * 0.15, 0.9);
  });
}

/** Borne basse : quatre pierres d'angle autour d'une grosse lanterne posée dessus. */
const borne: DessinPose = ({ fiche, graine, teinte }) => {
  const alea = creerAlea(graine + 26);
  const R = fiche.rayon;
  const H = fiche.hauteur * 0.36;
  const tour = alea.entre(-0.1, 0.1);
  const pierre = varier(teinte ?? PALETTE.pierreClaire, alea, 0.08);
  const base = rectangle(0, 0, R * 2.5, R * 2.5, tour);
  const dessus = rectangle(0, 0, R * 2, R * 2, tour);
  const joints = [0, 1, 2, 3].map((i): [Vec, Vec] => [tourner({ x: R * 0.05, y: -R }, tour + (i * Math.PI) / 2), tourner({ x: R * 0.05, y: -R * 1.24 }, tour + (i * Math.PI) / 2)]);
  const mousse = Array.from({ length: 7 }, () => tourner({ x: alea.entre(0.2, 1.15) * R, y: alea.entre(0.98, 1.2) * R }, tour));
  return [
    {
      couche: 'exterieurBas',
      dessiner(ctx) {
        socle(ctx, R, [base, dessus], pierre, graine);
        for (const [a, b] of joints) ligneEncre(ctx, a, b, { ep: TRAIT.fin, graine });
        for (const m of mousse) ovaleEncre(ctx, m.x, m.y, R * 0.11, R * 0.09, PALETTE.mousse, { ep: TRAIT.detail, graine: graine + m.x * 9, irregularite: 0.2 });
      },
      dessinerOmbre: (ctx, env) => ombreVolume(ctx, base, H * 0.7, env),
    },
    {
      couche: 'exterieurHaut',
      dessiner: (ctx, env) => lanterne(ctx, env, 0, 0, R * 1.12, 4, Math.PI / 4 + tour, varier(PALETTE.fer, creerAlea(graine), 0.1), graine),
      dessinerOmbre: (ctx, env) => ombreVolumeEntre(ctx, rectangle(0, 0, R * 1.4, R * 1.4, tour), H * 0.7, H * 1.15, env),
      lumieres: () => [lumiereFlamme(0, 0, (fiche.lumiere?.rayon ?? 4) * 0.82, 1.05)],
    },
  ];
};

/** Mât de bois en T : deux bras opposés, une lanterne ronde au bout de chacun. */
const matDouble: DessinPose = ({ fiche, graine, teinte }) => {
  const alea = creerAlea(graine + 39);
  const R = fiche.rayon;
  const x = fiche.portee ?? R * 2;
  const H = fiche.hauteur;
  const bois = varier(teinte ?? PALETTE.bois, alea, 0.12);
  const fer = varier(PALETTE.fer, alea, 0.1);
  const poutre = rectangle(0, 0, x * 1.62, R * 0.46);
  const tete = polygoneRegulier(0, 0, R * 0.62, 8, 0.39);
  const terre = ovale(0, 0, R * 1.15, R * 1.05, graine, 0.1);
  const coins = [0.6, 2.4, 3.9, 5.4].map((a, i) => ({ p: rectangle(Math.cos(a) * R * 0.86, Math.sin(a) * R * 0.86, R * 0.52, R * 0.36, a), g: graine + i }));
  return [
    {
      couche: 'exterieurBas',
      dessiner(ctx) {
        ombreContact(ctx, terre, R * 0.5, 0.45);
        remplir(ctx, terre, assombrir(PALETTE.terre, 0.35));
        contourEncre(ctx, terre, { ep: TRAIT.fin, graine, couleur: PALETTE.encreDouce });
        // Coins de bois enfoncés au pied.
        for (const c of coins) {
          polygoneEncre(ctx, c.p, assombrir(bois, 0.12), { ep: TRAIT.moyen, graine: c.g });
          biseau(ctx, c.p, R * 0.1, 0.9);
        }
      },
      dessinerOmbre: (ctx, env) => ombreVolume(ctx, terre, 0.08, env),
    },
    {
      couche: 'exterieurHaut',
      dessiner(ctx, env) {
        for (const s of [-1, 1]) {
          for (const c of [-1, 1]) {
            const j = [{ x: s * R * 0.2, y: c * R * 0.62 }, { x: s * x * 0.56, y: c * R * 0.14 }];
            polyligneEncre(ctx, j, { ep: R * 0.3, graine });
            polyligneEncre(ctx, j, { ep: R * 0.17, graine, couleur: assombrir(bois, 0.22) });
          }
          lanterne(ctx, env, s * x, 0, R * 0.86, 8, 0.39, fer, graine + s * 3);
        }
        planches(ctx, poutre, { teinte: eclaircir(bois, 0.14), largeur: R * 0.5, longueur: 4, graine, usure: 0.6 });
        biseau(ctx, poutre, R * 0.1, 1);
        contourEncre(ctx, poutre, { ep: TRAIT.moyen, graine });
        for (const s of [-1, 1]) {
          // Collier de fer, puis crochet jusqu'à la lanterne.
          polygoneEncre(ctx, rectangle(s * x * 0.6, 0, R * 0.22, R * 0.56), fer, { ep: TRAIT.fin, graine: graine + s });
          tige(ctx, [{ x: s * x * 0.8, y: 0 }, { x: s * x, y: 0 }], R * 0.13, fer, graine + s);
        }
        polygoneEncre(ctx, tete, eclaircir(bois, 0.26), { ep: TRAIT.moyen, graine: graine + 4 });
        for (let i = 1; i <= 3; i++) contourEncre(ctx, ovale(0, 0, R * 0.12 * i, R * 0.12 * i, graine + i, 0.12), { ep: TRAIT.detail, couleur: alpha(PALETTE.encreDouce, 0.7) });
        biseau(ctx, tete, R * 0.13, 1);
      },
      dessinerOmbre(ctx, env) {
        ombreVolume(ctx, polygoneRegulier(0, 0, R * 0.24, 6), H, env);
        ombreSuspendue(ctx, rectangle(0, 0, x * 2, R * 0.3), H * 0.95, env);
        for (const s of [-1, 1]) ombreVolumeEntre(ctx, polygoneRegulier(s * x, 0, R * 0.7, 8), H * 0.7, H * 0.86, env);
      },
      lumieres: () => [-1, 1].map((s) => lumiereFlamme(s * x, 0, fiche.lumiere?.rayon ?? 4, 0.75)),
    },
  ];
};

const AMBRE = '#e08a2c';

/** Poteau peint et cannelé ; col de cygne de cuivre et lanterne ronde aux verres d'ambre. */
const poteauAmbre: DessinPose = ({ fiche, graine, teinte }) => {
  const alea = creerAlea(graine + 52);
  const R = fiche.rayon;
  const x = fiche.portee ?? R * 2;
  const H = fiche.hauteur;
  const peint = varier(teinte ?? PALETTE.tissuTurquoise, alea, 0.1);
  const cuivre = varier(PALETTE.cuivre, alea, 0.08);
  // Rosace sculptée à huit lobes, vue de dessus.
  const rosace = Array.from({ length: 48 }, (_, i) => {
    const a = (i / 48) * 6.283;
    const d = R * (0.68 + 0.13 * Math.abs(Math.cos(a * 4)));
    return { x: Math.cos(a) * d, y: Math.sin(a) * d };
  });
  const base = polygoneRegulier(0, 0, R * 1.22, 6, 0.2);
  const base2 = polygoneRegulier(0, 0, R * 0.98, 6, 0.2);
  const col = Array.from({ length: 11 }, (_, i) => {
    const t = i / 10;
    return { x: x * t, y: -Math.sin(t * Math.PI) * R * 0.5 };
  });
  return [
    {
      couche: 'exterieurBas',
      dessiner: (ctx) => socle(ctx, R, [base, base2], PALETTE.pierreGrise, graine),
      dessinerOmbre: (ctx, env) => ombreVolume(ctx, base, 0.25, env),
    },
    {
      couche: 'exterieurHaut',
      dessiner(ctx, env) {
        tige(ctx, volute(R * 0.4, R * 0.12, 1, x * 0.42, 1), R * 0.12, cuivre, graine + 2);
        lanterne(ctx, env, x, 0, R * 1.08, 8, 0.39, cuivre, graine, AMBRE, '#ffb347');
        tige(ctx, col, R * 0.2, cuivre, graine);
        polygoneEncre(ctx, rosace, peint, { ep: TRAIT.moyen, graine });
        bomber(ctx, rosace, 0.5);
        for (let i = 0; i < 8; i++) {
          const a = ((i + 0.5) / 8) * 6.283;
          ligneEncre(ctx, { x: Math.cos(a) * R * 0.3, y: Math.sin(a) * R * 0.3 }, { x: Math.cos(a) * R * 0.68, y: Math.sin(a) * R * 0.68 }, { ep: TRAIT.fin, graine: graine + i, couleur: assombrir(peint, 0.6) });
        }
        ovaleEncre(ctx, 0, 0, R * 0.27, R * 0.27, PALETTE.or, { ep: TRAIT.fin, graine });
        bomber(ctx, ovale(0, 0, R * 0.27, R * 0.27), 0.6);
      },
      dessinerOmbre(ctx, env) {
        ombreVolume(ctx, polygoneRegulier(0, 0, R * 0.3, 8), H, env);
        for (let i = 1; i < col.length; i++) {
          const [a, b] = [col[i - 1]!, col[i]!];
          ombreSuspendue(ctx, rectangle((a.x + b.x) / 2, (a.y + b.y) / 2, x * 0.14, R * 0.22, Math.atan2(b.y - a.y, b.x - a.x)), H * 0.95, env);
        }
        ombreVolumeEntre(ctx, polygoneRegulier(x, 0, R * 0.88, 8), H * 0.68, H * 0.86, env);
      },
      // Verre coloré : la lueur au sol tire vers le miel.
      lumieres: () => [{ ...lumiereFlamme(x, 0, fiche.lumiere?.rayon ?? 4, 1.1), couleur: '#ffb25c' }],
    },
  ];
};

/** Trois bras de fer en étoile, trois lanternes carrées autour d'une boule dorée. */
const candelabreTriple: DessinPose = ({ fiche, graine, teinte }) => {
  const alea = creerAlea(graine + 65);
  const R = fiche.rayon;
  const x = (fiche.portee ?? R * 2) * 0.95;
  const H = fiche.hauteur;
  const fer = varier(teinte ?? PALETTE.fer, alea, 0.1);
  const bras = [0, 1, 2].map((i) => Math.PI / 2 + (i * 2 * Math.PI) / 3);
  const base = ovale(0, 0, R * 1.28, R * 1.28, graine, 0.02);
  const base2 = ovale(0, 0, R * 0.95, R * 0.95, graine + 1, 0.02);
  return [
    {
      couche: 'exterieurBas',
      dessiner: (ctx) => socle(ctx, R, [base, base2], varier(PALETTE.pierre, creerAlea(graine), 0.08), graine),
      dessinerOmbre: (ctx, env) => ombreVolume(ctx, base, 0.3, env),
    },
    {
      couche: 'exterieurHaut',
      dessiner(ctx, env) {
        for (const [i, a] of bras.entries()) {
          // Volutes de part et d'autre de chaque bras.
          for (const c of [-1, 1]) tige(ctx, tourne(volute(R * 0.25, c * R * 0.08, 1, x * 0.46, c), a), R * 0.1, fer, graine + i + c);
          tige(ctx, tourne([{ x: 0, y: 0 }, { x, y: 0 }], a), R * 0.2, fer, graine + i);
          lanterne(ctx, env, Math.cos(a) * x, Math.sin(a) * x, R * 0.8, 4, a + Math.PI / 4, fer, graine + i * 5);
        }
        const noeud = polygoneRegulier(0, 0, R * 0.5, 6, Math.PI / 6);
        polygoneEncre(ctx, noeud, fer, { ep: TRAIT.moyen, graine });
        biseau(ctx, noeud, R * 0.14, 1);
        ovaleEncre(ctx, 0, 0, R * 0.26, R * 0.26, PALETTE.or, { ep: TRAIT.fin, graine });
        bomber(ctx, ovale(0, 0, R * 0.26, R * 0.26), 0.7);
      },
      dessinerOmbre(ctx, env) {
        ombreVolume(ctx, ovale(0, 0, R * 0.2, R * 0.2), H, env);
        for (const a of bras) {
          ombreSuspendue(ctx, rectangle((Math.cos(a) * x) / 2, (Math.sin(a) * x) / 2, x, R * 0.2, a), H * 0.9, env);
          ombreVolumeEntre(ctx, rectangle(Math.cos(a) * x, Math.sin(a) * x, R * 0.95, R * 0.95, a), H * 0.72, H * 0.9, env);
        }
      },
      lumieres: () => bras.map((a) => lumiereFlamme(Math.cos(a) * x, Math.sin(a) * x, (fiche.lumiere?.rayon ?? 4) * 1.12, 0.55)),
    },
  ];
};

export const REVERBERES: readonly DessinPose[] = [borne, matDouble, poteauAmbre, candelabreTriple];
