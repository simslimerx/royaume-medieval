import { ROCHES, type Roche } from '../../../carte/contrat';
import type { PlanMaison } from '../../../modele/plan';
import { HEURE_JOUR, HEURE_NUIT } from '../../../catalogue/vignette';
import { maison } from '../../../style/scenes';
import { hacher } from '../../alea';
import type { Env, Lumiere, ObjetScene, Vec } from '../../contrat';
import { envPourHeure } from '../../env';
import { creerExterieur } from '../../exterieur';
import { ajouter, polygoneEncre } from '../../encre';
import { contourDentele, courbe, ovale, rectangle, ruban } from '../../formes';
import { lumiereFlamme, lumiereOuverture } from '../../lumieres';
import { creerMaison } from '../../maison';
import { PALETTE, assombrir, eclaircir, lireCouleur, varierDe } from '../../palette';
import { dallesIrregulieres, lisiere } from '../../textures';
import { biseau, ombreContact } from '../../volume';
import { rendreScene } from '../../pipeline';
import { borner01, palier } from '../bruit';
import { type Taille, dessinerCarriere } from '../carriere';
import { C, Champs, ROCHE } from '../champs';
import { dessinerRepousse, dessinerTerrain } from '../index';
import { dessinerDeblais, dessinerEntreeMine, dessinerRails, dessinerWagonnet } from '../mine';
import { MATIERES } from '../teintes';
import { SEUIL_MINE, dessinerGaleries, lumieresGaleries, peindreCreux } from './galeries';
import { FACADE, contours, eclats, etatDemeure, pieces } from './demeure';
import { CLIMAT, HAUTEUR, LARGEUR, carteTemoin, pied } from './terrain-temoin';

export type Solution = 'carriere' | 'mine' | 'deux' | 'galeries' | 'demeure';
export interface Etat {
  solution: Solution;
  roche: Roche;
  /** 0..1 */
  avancement: number;
  nuit: boolean;
  /** 0 = la roche cache tout, 1 = elle est effacée. */
  interieur: number;
  /** Secondes, pour ce qui bouge tout seul. */
  temps: number;
  /** Pendant un geste : la roche taillée est peinte à demi-résolution. */
  brouillon: boolean;
}

type Ctx = CanvasRenderingContext2D;
const objet = (couche: ObjetScene['couche'], dessiner: ObjetScene['dessiner'], reste: Partial<ObjetScene> = {}): ObjetScene => ({ couche, dessiner, ...reste });

// ───────────── Dessins gardés d'une image à l'autre ─────────────

const reserve = new Map<string, HTMLCanvasElement>();
let echelle = 0;

/** Image de toute la scène, peinte une fois par `cle` et par taille d'écran. */
function garder(cle: string, peindre: (ctx: Ctx) => void): HTMLCanvasElement {
  let c = reserve.get(cle);
  if (c) {
    reserve.delete(cle);
    reserve.set(cle, c);
    return c;
  }
  c = document.createElement('canvas');
  c.width = Math.round(LARGEUR * echelle);
  c.height = Math.round(HAUTEUR * echelle);
  const ctx = c.getContext('2d')!;
  ctx.scale(echelle, echelle);
  peindre(ctx);
  reserve.set(cle, c);
  while (reserve.size > 28) {
    const vieux = reserve.keys().next().value!;
    reserve.get(vieux)!.width = 0;
    reserve.delete(vieux);
  }
  return c;
}
const poser = (ctx: Ctx, c: HTMLCanvasElement): void => ctx.drawImage(c, 0, 0, LARGEUR, HAUTEUR);

/** Remplace des objets immobiles par une image par couche ; leurs ombres et leurs lumières sont conservées. */
function figer(cle: string, objets: readonly ObjetScene[], opacite = 1): ObjetScene[] {
  return [...new Set(objets.map((o) => o.couche))].map((couche) => {
    const siens = objets.filter((o) => o.couche === couche);
    const peindre = (genre: 'dessiner' | 'dessinerOmbre', env: Env) => (ctx: Ctx): void =>
      poser(ctx, garder(`${cle}|${couche}|${genre}|${genre === 'dessiner' ? env.nuit.toFixed(2) : `${env.ombre.dx},${env.ombre.dy}`}`, (c) => {
        for (const o of siens) {
          c.save();
          c.globalAlpha = o.opacite ?? 1;
          o[genre]?.(c, env);
          c.restore();
        }
      }));
    return objet(couche, (ctx, env) => peindre('dessiner', env)(ctx), {
      opacite,
      ...(siens.some((o) => o.dessinerOmbre) ? { dessinerOmbre: (ctx: Ctx, env: Env) => peindre('dessinerOmbre', env)(ctx) } : {}),
      lumieres: (env) => siens.flatMap((o) => o.lumieres?.(env) ?? []).map((l) => ({ ...l, intensite: l.intensite * opacite })),
    });
  });
}

// ───────────── Décor ─────────────

const cartes = new Map(ROCHES.map((r) => [r, carteTemoin(r)]));
const tonsDe = (r: Roche) => MATIERES[ROCHE + ROCHES.indexOf(r)]![0];

const sol = (roche: Roche): ObjetScene =>
  objet('sol', (ctx) => poser(ctx, garder(`sol|${roche}`, (c) => dessinerTerrain(c, cartes.get(roche)!, 0, 0, LARGEUR, HAUTEUR, { echelle, climat: CLIMAT }))));

/** Maison du pied de la montagne, pour l'échelle : la même que dans le jeu. */
const VOISINAGE: readonly ObjetScene[] = [
  ...maison('chaumiere', 'ferme', 0.2, 22.3),
  ...creerExterieur('chene', 13.4, 27.9, 0, { modele: 0, graine: 12 }),
  ...creerExterieur('buisson', 9.4, 28.6, 0, { modele: 1, graine: 6 }),
  ...creerExterieur('buisson', 24.6, 24.4, 0, { modele: 2, graine: 9 }),
];

/** Montagne assombrie, comme coupée à mi-hauteur : la matière reste lisible, les creux ressortent. */
const rochePleine = (roche: Roche, force: number): ObjetScene =>
  objet('sol', (ctx) => {
    ctx.save();
    ctx.globalAlpha *= force;
    poser(ctx, garder(`masse|${roche}`, (c) => {
      const carte = cartes.get(roche)!;
      const ch = new Champs(carte, 0, 0, LARGEUR, HAUTEUR, 0.5);
      const [l, h] = [c.canvas.width, c.canvas.height];
      const image = c.createImageData(l, h);
      const [r, v, b] = lireCouleur(assombrir(tonsDe(roche)[0], 0.52));
      for (let j = 0; j < h; j++) {
        for (let i = 0; i < l; i++) {
          const [x, y] = [(i + 0.5) / echelle, (j + 0.5) / echelle];
          const o = (j * l + i) * 4;
          const m = ch.lire(C.montagne, x, y);
          if (m < 0.35) continue;
          const lum = 1 + ch.lire(C.jour, x, y) * 0.16;
          image.data[o] = r * lum;
          image.data[o + 1] = v * lum;
          image.data[o + 2] = b * lum;
          image.data[o + 3] = 255 * 0.78 * palier(0.42, 0.72, m);
        }
      }
      c.putImageData(image, 0, 0);
    }));
    ctx.restore();
  });

// ───────────── Les chantiers ─────────────

/** Cirque de carrière qui s'ouvre depuis le pied : un arc de cercle un peu écrasé, centré sur (cx, cy). */
function taille(cx: number, cy: number, r: number): Taille {
  return {
    front: (x, y) => r - Math.hypot((x - cx) / 1.14, y - cy),
    part: (x, y) => {
      const d = r - Math.hypot((x - cx) / 1.14, y - cy);
      return palier(-1.2, 0.2, d + 0.6) * palier(2.4, 0.2, y - pied(x) - Math.max(0, d) * 0.12);
    },
  };
}
const rayon = (avancement: number, max: number): number => max * Math.pow(avancement, 0.72);

function carriere(e: Etat, cx: number, max: number, dx: number): ObjetScene[] {
  const r = rayon(e.avancement, max);
  if (r < 0.3) return [];
  const cy = pied(cx) + 0.4;
  const zone = { x: Math.max(0, cx - r * 1.14 - 1.5), y: Math.max(0, cy - r - 1.5), x1: Math.min(LARGEUR, cx + r * 1.14 + 1.5), y1: Math.min(HAUTEUR, cy + 4) };
  const tons = tonsDe(e.roche);
  const pierre = eclaircir(tons[1], 0.22);
  const tas = 1.5 * Math.sqrt(e.avancement);
  return [
    objet('sol', (ctx) => {
      const k = e.brouillon ? 0.5 : 1;
      // Bords calés sur les pixels du dessin gardé : le raccord avec la roche est exact.
      const u = echelle * k;
      const [x0, y0] = [Math.floor(zone.x * u) / u, Math.floor(zone.y * u) / u];
      const [l, h] = [Math.ceil((zone.x1 - x0) * u), Math.ceil((zone.y1 - y0) * u)];
      const c = tampon(l, h);
      c.setTransform(u, 0, 0, u, 0, 0);
      dessinerCarriere(c, cartes.get(e.roche)!, taille(cx, cy, r), x0, y0, l / u, h / u, { echelle: u, climat: CLIMAT, gradins: 3, largeurGradin: 1.35 });
      // Le sol dégagé ne reste pas nu : passé 85 %, l'herbe le regagne depuis ses bords.
      const repousse = 0.5 * palier(0.85, 1, e.avancement);
      if (repousse > 0) {
        const t = taille(cx, cy, r);
        const FOND = 3 * 1.35 + 0.35;
        c.setTransform(u, 0, 0, u, 0, 0);
        dessinerRepousse(c, {
          part: (x, y) => t.part(x, y) * palier(FOND - 0.2, FOND + 0.3, t.front(x, y)),
          bord: (x, y) => Math.max(0, Math.min(t.front(x, y) - FOND, cy + 2.2 - y)),
        }, repousse, x0, y0, l / u, h / u, { echelle: u, climat: CLIMAT, graine: 17, terre: false, portee: 6 });
      }
      ctx.drawImage(c.canvas, 0, 0, l, h, x0, y0, l / u, h / u);
    }),
    objet('exterieurBas', (ctx) => {
      if (tas > 0.3) {
        dessinerDeblais(ctx, cx + dx, cy + 3, tas, pierre, 5);
        dessinerWagonnet(ctx, cx + dx - 1.4 - tas, cy + 2.6, 0.3, Math.min(1, e.avancement * 2), pierre, 6);
      }
    }),
  ];
}
let toile: Ctx | null = null;
function tampon(l: number, h: number): Ctx {
  toile ??= document.createElement('canvas').getContext('2d')!;
  if (toile.canvas.width < l || toile.canvas.height < h) {
    toile.canvas.width = Math.max(l, toile.canvas.width);
    toile.canvas.height = Math.max(h, toile.canvas.height);
  }
  toile.setTransform(1, 0, 0, 1, 0, 0);
  toile.clearRect(0, 0, toile.canvas.width, toile.canvas.height);
  return toile;
}

/** Petite maison neuve sur le sol dégagé : la preuve qu'on peut y bâtir. */
const PLAN_NEUF: PlanMaison = {
  id: 'neuve', x: 9.6, y: 16.1, angle: -0.05, toit: 'tuiles', graine: 9,
  pieces: [{ id: 's', contour: [{ x: 0, y: 0 }, { x: 4.8, y: 0 }, { x: 4.8, y: 3.5 }, { x: 0, y: 3.5 }], sol: 'bois', mur: 'pierre' }],
  ouvertures: [
    { id: 'p', type: 'porte', pieceId: 's', cote: 2, position: 0.4, largeur: 0.95 },
    { id: 'f', type: 'fenetre', pieceId: 's', cote: 2, position: 0.82, largeur: 0.7 },
    { id: 'g', type: 'fenetre', pieceId: 's', cote: 1, position: 0.5, largeur: 0.7 },
  ],
};
let neuve: ObjetScene[] | null = null;
function maisonNeuve(avancement: number): ObjetScene[] {
  const a = palier(0.86, 0.97, avancement);
  if (a <= 0) return [];
  neuve ??= creerMaison(PLAN_NEUF, { piecesEclairees: ['s'], cheminees: [{ x: 3.7, y: 1.1, fume: true }], meubles: { s: [{ couche: 'meuble', dessiner: () => undefined, lumieres: () => [lumiereFlamme(2.4, 1.7, 3.4, 1)] }] } });
  return figer('neuve', neuve, a);
}

/** Entrée de mine, sa voie, ses tas de déblais. `voie` : longueur de rails dehors. */
function mine(e: Etat, a: number, interieurVisible: number, ampleur = 1): ObjetScene[] {
  const creusement = borner01((a - 0.05) / 0.93) * ampleur;
  const { x, y } = SEUIL_MINE;
  const ouverte = palier(0, 0.07, a);
  if (ouverte <= 0) return [];
  const tons = tonsDe(e.roche);
  const deblai = eclaircir(tons[1], 0.08);
  const voie: Vec[] = [{ x, y: y + 1.95 }, { x: x + 0.15, y: y + 2.6 }, { x: x + 0.8, y: y + 3.4 }, { x: x + 2.2, y: y + 4 }, { x: x + 4.2, y: y + 4.3 }];
  const fin = palier(0.06, 0.2, a);
  const lampes: Vec[] = [{ x: x - 1.75, y: y + 1.35 }, { x: x + 1.75, y: y + 1.35 }];
  return [
    objet('exterieurBas', (ctx) => {
      // Trois tas qui montent l'un après l'autre : le travail se voit surtout là.
      [[x + 5.6, y + 2.6, 0], [x + 6.3, y + 5.2, 0.3], [x + 3.4, y + 6.4, 0.6]].forEach(([u, v, d], i) => dessinerDeblais(ctx, u!, v!, 1.75 * Math.sqrt(borner01((a - 0.05 - d!) / 0.38)), deblai, 11 + i * 4));
      if (fin > 0) {
        const n = Math.max(2, Math.ceil(fin * voie.length));
        dessinerRails(ctx, voie.slice(0, n), 5);
      }
      ctx.save();
      ctx.globalAlpha *= ouverte;
      dessinerEntreeMine(ctx, x, y, Math.PI / 2, { roche: e.roche, graine: 4, rails: 1.95 });
      ctx.restore();
      for (const l of lampes) {
        const p = rectangle(l.x, l.y, 0.2, 0.2);
        ctx.fillStyle = PALETTE.encre;
        ctx.beginPath();
        p.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
        ctx.fill();
        ctx.fillStyle = PALETTE.vitreEclairee;
        ctx.fillRect(l.x - 0.055, l.y - 0.055, 0.11, 0.11);
      }
      if (a > 0.12) {
        // Le wagonnet sort plein, bascule sa charge, et rentre.
        const t = (e.temps * 0.16) % 2;
        const s = borner01(t < 1 ? t * 1.25 : (2 - t) * 1.25);
        const q = s * (voie.length - 1.001);
        const i = Math.floor(q);
        const [p0, p1] = [voie[i]!, voie[i + 1]!];
        dessinerWagonnet(ctx, p0.x + (p1.x - p0.x) * (q - i), p0.y + (p1.y - p0.y) * (q - i), Math.atan2(p1.y - p0.y, p1.x - p0.x), t < 1 ? 1 : 0, deblai, 3);
      }
    }, { lumieres: () => lampes.map((l) => lumiereFlamme(l.x, l.y, 2.6, 0.9 * ouverte)) }),
    ...(interieurVisible > 0
      ? [
          rochePleine(e.roche, interieurVisible),
          objet('sol', (ctx) => {
            ctx.save();
            ctx.globalAlpha *= interieurVisible;
            dessinerGaleries(ctx, creusement, e.roche, e.temps);
            ctx.restore();
          }, { lumieres: () => lumieresGaleries(creusement, interieurVisible) }),
        ]
      : []),
  ];
}

/** Façade de la demeure : porte dans la roche, deux petites fenêtres, une cheminée qui sort du rocher. */
function demeure(e: Etat): ObjetScene[] {
  const a = palier(0, 0.04, e.avancement);
  if (a <= 0) return [];
  const { finies, creux, finition } = etatDemeure(e.avancement);
  const tons = tonsDe(e.roche);
  const vu = e.interieur;
  const cache = 1 - vu;
  const res: ObjetScene[] = [];
  if (vu > 0) {
    res.push(rochePleine(e.roche, vu));
    res.push(objet('sol', (ctx) => {
      const faits = [...contours(finies, 0.1), ...(creux ? [creux] : [])];
      if (!faits.length) return;
      ctx.save();
      ctx.globalAlpha *= vu;
      const bossele = (p: Vec[], a: number, g: number): Vec[] => contourDentele(p, a, g, 0.45);
      peindreCreux(ctx, [...contours(finies, 0.7).map((p, i) => bossele(p, 0.26, i + 3)), ...(creux ? [bossele(grossir(creux, 0.5), 0.22, finies + 3)] : [])], faits.map((p, i) => (i < finies ? p : bossele(p, 0.13, 5))), eclaircir(tons[1], 0.08), eclaircir(PALETTE.terre, 0.1));
      if (creux) eclats(creux).forEach((p, i) => dessinerDeblais(ctx, p.x, p.y, 0.24 + 0.2 * hacher(i, finies), eclaircir(tons[1], 0.1), i + 2));
      ctx.restore();
    }, { lumieres: () => (creux && finition < 1 ? [lumiereFlamme(moyenne(creux).x, moyenne(creux).y, 2.4, 0.8 * vu * (1 - finition))] : []) }));
    if (finies) res.push(...sansOmbreDehors(figer(`demeure|${finies}`, piecesDe(finies), vu), finies));
    if (finition > 0) res.push(...figer(`demeure|${finies + 1}`, piecesDe(finies + 1), vu * finition).map((o) => ({ ...o, dessinerOmbre: undefined })));
  }
  const allee = contourDentele(ruban(courbe([{ x: FACADE.x, y: FACADE.y + 0.9 }, { x: FACADE.x + 0.1, y: FACADE.y + 2 }, { x: FACADE.x + 2, y: FACADE.y + 3.2 }, { x: FACADE.x + 5.4, y: FACADE.y + 3.5 }, { x: LARGEUR + 1, y: FACADE.y + 5.2 }], 10), 1.15), 0.08, 5, 0.3);
  // Le chemin de pierres se pose avec la porte, et longe la montagne.
  res.push(...figer('allee', [objet('sol', (ctx) => {
    lisiere(ctx, allee, { graine: 4 });
    dallesIrregulieres(ctx, allee, { graine: 11, taille: 0.42 });
  })], a));
  const fenetres = [-2.3, 2.3].map((d) => ({ x: FACADE.x + d, y: FACADE.y - 0.35 }));
  const habite = finies > 1 ? 1 : 0;
  res.push(objet('exterieurBas', (ctx, env) => {
    ctx.save();
    ctx.globalAlpha *= a;
    facade(ctx, env, tons, fenetres, habite, cache);
    ctx.restore();
  }, {
    lumieres: (): Lumiere[] => (habite ? [lumiereOuverture(FACADE.x, FACADE.y + 0.3, Math.PI / 2, 1.1), ...fenetres.map((f) => lumiereOuverture(f.x, f.y + 0.4, Math.PI / 2, 0.7, 1.7))] : []),
  }));
  return res;
}
/** Les murs sont pris dans la roche : ils ne jettent d'ombre que dans les pièces. */
const sansOmbreDehors = (objets: readonly ObjetScene[], n: number): ObjetScene[] =>
  objets.map((o) => (o.dessinerOmbre && o.couche === 'mur' ? { ...o, dessinerOmbre: (ctx, env) => {
    ctx.save();
    ctx.beginPath();
    for (const p of contours(n, 0)) ajouter(ctx, p);
    ctx.clip();
    o.dessinerOmbre!(ctx, env);
    ctx.restore();
  } } : o));
const grossir = (p: readonly Vec[], m: number): Vec[] => {
  const c = moyenne(p);
  return p.map((q) => {
    const d = Math.hypot(q.x - c.x, q.y - c.y) || 1;
    return { x: q.x + ((q.x - c.x) / d) * m, y: q.y + ((q.y - c.y) / d) * m };
  });
};
const moyenne = (p: readonly Vec[]): Vec => ({ x: p.reduce((s, q) => s + q.x, 0) / p.length, y: p.reduce((s, q) => s + q.y, 0) / p.length });
const faites = new Map<number, ObjetScene[]>();
function piecesDe(n: number): ObjetScene[] {
  let p = faites.get(n);
  if (!p) faites.set(n, (p = pieces(n)));
  return p;
}

function facade(ctx: Ctx, env: Env, tons: readonly [string, string, string], fenetres: readonly Vec[], habite: number, cache: number): void {
  const bloc = (x: number, y: number, l: number, h: number, c: string, g: number): void => {
    const p = rectangle(x, y, l, h, (hacher(g, 1) - 0.5) * 0.06);
    ctx.beginPath();
    p.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
    ctx.closePath();
    ctx.fillStyle = c;
    ctx.fill();
    ctx.strokeStyle = PALETTE.encre;
    ctx.lineWidth = 0.04;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,242,204,0.28)';
    ctx.fillRect(x - l / 2 + 0.04, y - h / 2 + 0.04, l - 0.08, 0.06);
  };
  // Rochers calés au-dessus du mur : la façade est prise dans la falaise.
  if (cache > 0.01) {
    ctx.save();
    ctx.globalAlpha *= cache;
    for (let i = 0; i < 13; i++) {
      const r = 0.3 + 0.26 * hacher(i, 8);
      const p = ovale(FACADE.x - 3.5 + i * 0.58, FACADE.y - 0.62 - 0.22 * hacher(i, 9), r, r * 0.75, i + 40, 0.14, hacher(i, 7) * 6, 10);
      ombreContact(ctx, p, 0.12, 0.45);
      polygoneEncre(ctx, p, varierDe(tons[1], hacher(i, 3), 0.5, 0.12), { ep: 0.045, graine: i });
      biseau(ctx, p, 0.14, 0.9);
    }
    ctx.restore();
  }
  // Mur de façade taillé dans la roche : deux rangs de gros blocs.
  ombreContact(ctx, rectangle(FACADE.x, FACADE.y + 0.05, 7.4, 0.9), 0.3, 0.45);
  for (const [rang, y] of [[0, FACADE.y - 0.2], [1, FACADE.y + 0.2]] as const) {
    for (let i = 0; i < 10; i++) {
      const x = FACADE.x - 3.6 + i * 0.8 + (rang ? 0 : -0.2);
      if (Math.abs(x - FACADE.x) < 0.75) continue;
      bloc(x, y, 0.79, 0.4, eclaircir(tons[1], (rang ? 0.24 : 0.08) + 0.16 * hacher(i, 5, rang)), i + 3 + rang * 20);
    }
  }
  for (const f of fenetres) {
    bloc(f.x, FACADE.y + 0.12, 0.92, 0.5, PALETTE.boisFonce, 4);
    ctx.fillStyle = env.nuit > 0.5 && habite ? PALETTE.vitreEclairee : PALETTE.eauClaire;
    ctx.fillRect(f.x - 0.35, FACADE.y - 0.02, 0.7, 0.28);
    ctx.fillStyle = PALETTE.boisFonce;
    ctx.fillRect(f.x - 0.03, FACADE.y - 0.02, 0.06, 0.28);
  }
  // Tant qu'on ne voit pas l'intérieur : la porte, son linteau et deux marches.
  bloc(FACADE.x, FACADE.y + 0.62, 1.7, 0.34, eclaircir(tons[1], 0.3), 21);
  bloc(FACADE.x, FACADE.y + 0.95, 2.1, 0.34, eclaircir(tons[1], 0.4), 22);
  if (cache > 0.01) {
    ctx.globalAlpha *= cache;
    bloc(FACADE.x, FACADE.y + 0.14, 1.15, 0.36, PALETTE.bois, 8);
    bloc(FACADE.x, FACADE.y - 0.16, 1.6, 0.36, eclaircir(tons[1], 0.4), 9);
    if (habite) {
      // Souche de cheminée qui perce le rocher, au-dessus de l'âtre.
      bloc(16.5, 11.6, 0.95, 0.85, eclaircir(tons[1], 0.25), 12);
      bloc(16.5, 11.6, 0.5, 0.42, '#2a1a22', 13);
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = `rgba(240,236,232,${0.34 - i * 0.07})`;
        ctx.beginPath();
        ctx.arc(16.5 + i * 0.34, 11.3 - i * 0.62, 0.26 + i * 0.15, 0, 7);
        ctx.fill();
      }
    }
  }
}

// ───────────── Image ─────────────

export function objetsDe(e: Etat): ObjetScene[] {
  const decor = [sol(e.roche), ...figer('voisinage', VOISINAGE)];
  switch (e.solution) {
    case 'carriere': return [...decor, ...carriere(e, 12, 11.4, 7.6), ...maisonNeuve(e.avancement)];
    // Une simple entrée : derrière elle, un seul boyau et son amorce.
    case 'mine': return [...decor, ...mine(e, e.avancement, e.interieur, 0.42)];
    case 'deux': return [...decor, ...carriere(e, 6.6, 6.8, 5.2), ...mine(e, e.avancement, 0)];
    case 'galeries': return [...decor, ...mine(e, e.avancement, e.interieur)];
    case 'demeure': return [...decor, ...demeure(e)];
  }
}

/** Peint la scène sur tout le canevas, dont les proportions sont LARGEUR × HAUTEUR. */
export function peindreScene(canevas: HTMLCanvasElement, e: Etat): void {
  const k = canevas.width / LARGEUR;
  if (k !== echelle) {
    echelle = k;
    reserve.clear();
  }
  const env = envPourHeure(e.nuit ? HEURE_NUIT : HEURE_JOUR, { pxParM: k, temps: 1.3, climat: CLIMAT });
  rendreScene(canevas.getContext('2d')!, objetsDe(e), env, { cx: LARGEUR / 2, cy: HAUTEUR / 2, echelle: k, px: 0, py: 0, largeur: canevas.width, hauteur: canevas.height });
}
