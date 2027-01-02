import { type Alea, creerAlea } from '../alea';
import type { ObjetScene, Vec } from '../contrat';
import { TRAIT, polygoneEncre, tracer } from '../encre';
import { contourDentele, ovale } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir, melanger, varierDe } from '../palette';
import { terreBattue } from '../textures';
import { biseau, ombreContact, ombreInterne, ombreVolume, versLumiere } from '../volume';
import { CADUC, type Dome, type TeintesFeuillage, creerFeuillage, ombreFeuillage, peindreFeuillage, teintesDepuis, varierTeintes } from './feuillage';
import { type EspeceFleur, peindreFleur } from './fleurs';
import { feuillesMortes } from './feuilles-mortes';
import { type PortSec, cernerPlanche, planterSec } from './plantes-seches';
import type { DessinPose } from './registre';
import { FEUILLES, FLORAISON, auMoment, etatDe, etatPropre, faner, hauteurPlantee, verdure } from './saisons';

type Ctx = CanvasRenderingContext2D;

// ---------------------------------------------------------------- Buissons

const BUISSONS: readonly { domes: readonly (readonly [number, number, number, number])[]; teintes: TeintesFeuillage }[] = [
  { domes: [[0, 0, 0.88, 0]], teintes: { creux: '#17402a', base: '#3f7f2e', clair: '#a2cb4c' } },
  { domes: [[0.4, 0.2, 0.56, 0], [-0.42, 0.24, 0.5, 0.1], [-0.02, -0.3, 0.58, 0.3]], teintes: { creux: '#123d36', base: '#2b7450', clair: '#7fc07a' } },
  { domes: [[0.26, 0.14, 0.66, 0], [-0.34, -0.1, 0.6, 0.2]], teintes: { creux: '#1c4429', base: '#3d7a30', clair: '#93bf4c' } },
];
const ROSES = ['#e2607c', '#f3e6d4', '#d8485a', '#e98fb4'] as const;

export const buisson: DessinPose = ({ fiche, graine, modele, teinte }) => {
  const alea = creerAlea(graine + modele * 31);
  const R = fiche.rayon * alea.entre(0.88, 1.1);
  const tour = alea.entre(0, 6.283);
  const def = BUISSONS[modele]!;
  const domes: Dome[] = def.domes.map(([x, y, r, h]) => {
    const a = Math.atan2(y, x) + tour;
    const d = Math.hypot(x, y) * R * alea.entre(0.85, 1.15);
    return { x: Math.cos(a) * d, y: Math.sin(a) * d, r: r * R * alea.entre(0.92, 1.08), h };
  });
  const f = creerFeuillage(domes, graine, { dent: 0.085, festons: 26, cycle: CADUC });
  const tapis = feuillesMortes(R, graine, CADUC, def.teintes);
  const teintes = varierTeintes(teinte && modele !== 2 ? teintesDepuis(teinte) : def.teintes, graine);
  const rose = teinte ?? alea.choix(ROSES);
  const fleurs =
    modele === 2
      ? semer(alea, 11, 0.19, () => {
          const d = alea.choix(domes);
          const a = alea.entre(0, 6.283);
          const q = Math.sqrt(alea.suivant()) * d.r * 0.92;
          return { x: d.x + Math.cos(a) * q, y: d.y + Math.sin(a) * q };
        }).map((p) => ({ ...p, r: alea.entre(0.06, 0.12), g: alea.entre(0, 999) }))
      : [];
  return [
    {
      couche: 'exterieurBas',
      dessiner(ctx, env) {
        tapis(ctx, env);
        const general = etatDe(env);
        const etat = general && etatPropre(general, graine);
        ombreContact(ctx, ovale(0, 0, R * 0.85, R * 0.85, graine), 0.25, 0.35 * (etat ? 1 - 0.75 * etat.h : 1));
        peindreFeuillage(ctx, env, f, teintes, { ep: TRAIT.fort * 0.8 });
        for (const q of fleurs) {
          const p = auMoment(q, etat, [0.55, 1, 0.3, 0], (q.g * 3) % 1);
          if (!p) continue;
          const c = varierDe(rose, p.g % 1, (p.g * 7) % 1, 0.1);
          peindreFleur(ctx, 'rose', p.x, p.y, p.r, etat ? faner(c, etat) : c, p.g);
        }
      },
      dessinerOmbre: (ctx, env) => ombreFeuillage(ctx, f, 0, fiche.hauteur * 0.85, env),
    },
  ];
};

/** Points au hasard, écartés d'au moins `ecart`. */
export function semer(alea: Alea, nb: number, ecart: number, tirer: () => Vec): Vec[] {
  const res: Vec[] = [];
  for (let i = 0; i < nb * 12 && res.length < nb; i++) {
    const p = tirer();
    if (res.every((q) => Math.hypot(p.x - q.x, p.y - q.y) > ecart)) res.push(p);
  }
  return res;
}

// ---------------------------------------------------------------- Massif de fleurs

/** Compositions : espèce, couleur, part. Les espèces poussent par taches, comme dans un vrai massif. */
const COMPOSITIONS: readonly (readonly { espece: EspeceFleur; couleurs: readonly string[]; r: number }[])[] = [
  [
    { espece: 'rose', couleurs: ['#cf3f52', '#e0607a'], r: 0.105 },
    { espece: 'marguerite', couleurs: ['#f7f0df', '#fff7e6'], r: 0.1 },
    { espece: 'lavande', couleurs: ['#7a68c8', '#9383da'], r: 0.15 },
    { espece: 'souci', couleurs: ['#f0b32e', '#e98d2a'], r: 0.085 },
  ],
  [
    { espece: 'pavot', couleurs: ['#d8412f', '#e65a3a'], r: 0.12 },
    { espece: 'lavande', couleurs: ['#6f72cc', '#8d86dc'], r: 0.16 },
    { espece: 'marguerite', couleurs: ['#f7f0df', '#f4dbe6'], r: 0.1 },
    { espece: 'souci', couleurs: ['#f5cf45', '#efb233'], r: 0.085 },
  ],
];

export const massifFleurs: DessinPose = ({ fiche, graine, modele, teinte }) => {
  const alea = creerAlea(graine + modele * 53);
  const R = fiche.rayon;
  // Rond, ou plate-bande allongée et un peu cambrée.
  const [rx, ry] = modele === 0 ? [R * 0.92, R * 0.86] : [R, R * 0.58];
  const cambre = alea.entre(0.12, 0.25) * (alea.chance(0.5) ? 1 : -1);
  const plier = (p: Vec): Vec => (modele === 0 ? p : { x: p.x, y: p.y + cambre * R * ((p.x / R) ** 2 - 0.4) });
  const bord = ovale(0, 0, rx, ry, graine, 0.07, 0, 40).map(plier);
  const terre = modele === 0 ? bord : contourDentele(bord, 0.05, graine, 0.1);
  const compo = COMPOSITIONS[modele]!;
  const coeurs = compo.map((_, i) => {
    const a = (i / compo.length) * 6.283 + graine + alea.entre(-0.4, 0.4);
    return modele === 0 ? { x: Math.cos(a) * rx * 0.5, y: Math.sin(a) * ry * 0.5 } : { x: ((i + 0.5) / compo.length - 0.5) * rx * 2, y: alea.entre(-0.3, 0.3) * ry };
  });
  const dedans = (k: number) => (): Vec => {
    const a = alea.entre(0, 6.283);
    const d = Math.sqrt(alea.suivant()) * k;
    return plier({ x: Math.cos(a) * d * rx, y: Math.sin(a) * d * ry });
  };
  const plants = semer(alea, 95, 0.148, dedans(0.88)).map((p) => {
    const proches = coeurs.map((c, i) => ({ i, d: Math.hypot(p.x - c.x, p.y - c.y) + alea.entre(0, 0.22) })).sort((u, v) => u.d - v.d);
    const e = compo[proches[0]!.i]!;
    const c = teinte && e.espece !== 'souci' && alea.chance(0.5) ? teinte : alea.choix(e.couleurs);
    return { ...p, espece: e.espece, r: e.r * alea.entre(0.85, 1.2), g: alea.entre(1, 999), couleur: varierDe(c, alea.suivant(), alea.suivant(), 0.07), feuille: varierDe(alea.choix(['#3f7f34', '#2f6f42', '#5d9438']), alea.suivant(), alea.suivant(), 0.1), dx: alea.entre(-0.03, 0.03), dy: alea.entre(-0.03, 0.03) };
  });
  const nbGalets = Math.round((rx + ry) * 10.2);
  const galets =
    modele === 0
      ? Array.from({ length: nbGalets }, (_, i) => {
          const a = ((i + alea.entre(-0.12, 0.12)) / nbGalets) * 6.283;
          return { p: ovale(Math.cos(a) * rx * 1.02, Math.sin(a) * ry * 1.02, 0.17 * alea.entre(0.85, 1.12), 0.115 * alea.entre(0.85, 1.2), graine + i, 0.17, Math.atan2(Math.cos(a) * ry, -Math.sin(a) * rx), 11), c: varierDe(alea.choix([PALETTE.pierreClaire, PALETTE.pierre, PALETTE.pierreGrise]), alea.suivant(), alea.suivant(), 0.1), g: i };
        })
      : [];
  return [
    {
      couche: 'exterieurBas',
      dessiner(ctx, env) {
        const general = etatDe(env);
        const etat = general && etatPropre(general, graine);
        ombreContact(ctx, terre, 0.16, 0.35);
        terreBattue(ctx, terre, { graine, teinte: assombrir(PALETTE.terre, 0.32) });
        ombreInterne(ctx, terre, 0.18, 0.5);
        for (const { p, c, g } of galets) {
          polygoneEncre(ctx, p, c, { ep: TRAIT.moyen, graine: g });
          biseau(ctx, p, 0.045, 0.9);
        }
        // Tout le feuillage d'abord, puis les fleurs : elles restent lisibles.
        if (etat) {
          for (const p of plants) {
            const q = auMoment(p, etat, FEUILLES, (p.g * 3) % 1);
            if (q) rosette(ctx, q.x, q.y, q.r * 1.55, verdure(q.feuille, etat), q.g);
          }
          for (const p of plants) {
            const q = auMoment(p, etat, FLORAISON, (p.g * 7) % 1);
            if (q) peindreFleur(ctx, q.espece, q.x + q.dx, q.y + q.dy, q.r, faner(q.couleur, etat), q.g);
          }
          return;
        }
        for (const q of plants) rosette(ctx, q.x, q.y, q.r * 1.55, q.feuille, q.g);
        for (const q of plants) peindreFleur(ctx, q.espece, q.x + q.dx, q.y + q.dy, q.r, q.couleur, q.g);
      },
      surNeige(ctx, env) {
        cernerPlanche(ctx, env, terre, graine);
        const de = (sec: PortSec, especes: readonly EspeceFleur[]): void => planterSec(ctx, env, plants.filter((q) => especes.includes(q.espece)), sec, graine);
        de('coussins', ['lavande']);
        de('epines', ['rose']);
        de('tetes', ['marguerite', 'souci', 'pavot']);
      },
      dessinerOmbre: (ctx, env) => ombreVolume(ctx, bord, fiche.hauteur * 0.7 * hauteurPlantee(env), env),
    },
  ];
};

/** Feuilles pointues disposées en étoile, une moitié claire et une moitié sombre. */
export function rosette(ctx: Ctx, x: number, y: number, r: number, couleur: string, graine: number): void {
  const L = versLumiere(ctx);
  const n = 6 + (Math.floor(graine) % 3);
  ctx.save();
  ctx.translate(x, y);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = assombrir(couleur, 0.72);
  ctx.lineWidth = TRAIT.fin * 1.1;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283 + graine;
    const l = r * (0.75 + 0.35 * ((graine * (i + 3)) % 1));
    const face = Math.cos(a) * L.x + Math.sin(a) * L.y;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const p = (u: number, v: number): Vec => ({ x: c * u * l - s * v * r, y: s * u * l + c * v * r });
    const [p0, g1, bout, d1] = [p(0, 0), p(0.5, 0.27), p(1, 0), p(0.5, -0.27)];
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.quadraticCurveTo(g1.x, g1.y, bout.x, bout.y);
    ctx.quadraticCurveTo(d1.x, d1.y, p0.x, p0.y);
    ctx.fillStyle = face > 0 ? eclaircir(couleur, 0.12 + face * 0.25) : melanger(couleur, assombrir(couleur, 0.5), -face * 0.8);
    ctx.stroke();
    ctx.fill();
    ctx.save();
    ctx.lineWidth = TRAIT.detail * 0.8;
    ctx.strokeStyle = alpha(assombrir(couleur, 0.6), 0.6);
    tracer(ctx, [p(0.1, 0), p(0.85, 0)], false);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}
