import { type Alea, creerAlea, hacher } from '../alea';
import type { ObjetScene, Vec } from '../contrat';
import { TRAIT, ajouter, contourEncre, ligneEncre, polygoneEncre, remplir } from '../encre';
import { boite, ovale, rectangle, tourner } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir, melanger, varierDe } from '../palette';
import { fleurette } from '../textures';
import { biseau, ombreContact, ombreSuspendue, ombreVolume } from '../volume';
import { type Cycle, type Feuillage, HERBACE, PERSISTANT, type TeintesFeuillage, type Touffe, creerTouffe, ombreFeuillage, peindreFeuillage, unFeston, varierTeintes } from './feuillage';
import { type Troncon, repartir, troncons } from './parcours';
import type { DessinTrace } from './registre';
import { auMoment, etatCourant, etatDe, etatPropre, verdure } from './saisons';
import { semer } from './vegetation';

type Ctx = CanvasRenderingContext2D;

/** Brins d'herbe au pied d'un objet. */
interface Brin extends Vec {
  a: number;
  l: number;
  clair: boolean;
}

function brinsAutour(alea: Alea, x: number, y: number, r: number, nb: number): Brin[] {
  return Array.from({ length: nb }, () => {
    const a = alea.entre(0, 6.283);
    return { x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, a: a + alea.entre(-0.5, 0.5), l: alea.entre(0.06, 0.15), clair: alea.chance(0.5) };
  });
}

function peindreBrins(ctx: Ctx, brins: readonly Brin[]): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineWidth = 0.026;
  for (const clair of [false, true]) {
    ctx.strokeStyle = verdure(clair ? melanger(PALETTE.herbe, PALETTE.herbeClaire, 0.5) : assombrir(PALETTE.herbeFoncee, 0.15), etatCourant());
    ctx.beginPath();
    for (const b of brins) {
      if (b.clair !== clair) continue;
      ctx.moveTo(b.x, b.y);
      ctx.quadraticCurveTo(b.x + Math.cos(b.a) * b.l * 0.6, b.y + Math.sin(b.a) * b.l * 0.6, b.x + Math.cos(b.a + 0.5) * b.l, b.y + Math.sin(b.a + 0.5) * b.l);
    }
    ctx.stroke();
  }
  ctx.restore();
}

// ---------------------------------------------------------------- Clôture de piquets

/** Planche fendue vue du dessus : bords irréguliers, veines, arête claire. */
interface Latte {
  p: Vec[];
  a: Vec;
  b: Vec;
  c: string;
  g: number;
}

function latte(a: Vec, b: Vec, ep: number, couleur: string, alea: Alea): Latte {
  const l = Math.hypot(b.x - a.x, b.y - a.y);
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  // Une latte courte n'a que des coins un peu de travers ; une longue lisse ondule.
  const n = Math.max(1, Math.min(5, Math.round(l / 0.25)));
  const bord = (s: number): Vec[] => Array.from({ length: n + 1 }, (_, i) => ({ x: (i / n) * l, y: s * ep * 0.5 * alea.entre(0.78, 1.15) }));
  const p = [...bord(-1), ...bord(1).reverse()].map((q) => {
    const r = tourner(q, angle);
    return { x: a.x + r.x, y: a.y + r.y };
  });
  return { p, a, b, c: varierDe(couleur, alea.suivant(), alea.suivant(), 0.16), g: alea.entre(1, 999) };
}

function peindreLatte(ctx: Ctx, q: Latte, ep: number): void {
  remplir(ctx, q.p, q.c);
  biseau(ctx, q.p, ep * 0.3, 1);
  const dx = q.b.x - q.a.x;
  const dy = q.b.y - q.a.y;
  const l = Math.hypot(dx, dy);
  for (let i = 0; i < 3; i++) {
    const t0 = hacher(q.g, i, 1) * 0.6;
    const t1 = t0 + 0.2 + hacher(q.g, i, 2) * 0.2;
    const d = (hacher(q.g, i, 3) - 0.5) * ep * 0.6;
    const v = (t: number): Vec => ({ x: q.a.x + dx * t - (dy / l) * d, y: q.a.y + dy * t + (dx / l) * d });
    ligneEncre(ctx, v(t0), v(t1), { ep: TRAIT.detail, graine: q.g + i, couleur: alpha(PALETTE.encreDouce, 0.65) });
  }
  contourEncre(ctx, q.p, { ep: TRAIT.moyen * 0.85, graine: q.g });
}

/** Ôte des piquets et des lattes, et laisse pendre des lisses. Modifie les listes ; rend les piquets partis. */
function abimer<P extends Vec>(poteaux: P[], lisses: Latte[], piquets: Latte[], graine: number, palier: number): P[] {
  const milieu = poteaux.length >> 1;
  const part = palier > 2 ? 0.26 : 0.1;
  const cedent = poteaux.map((_, i) => i > 0 && i < poteaux.length - 1 && hacher(graine, i, 771) < part);
  // Au moins un : c'est lui qui se voit de loin.
  const partis = poteaux.filter((_, i) => (cedent.includes(true) ? cedent[i] : poteaux.length > 2 && i === milieu));
  poteaux.splice(0, poteaux.length, ...poteaux.filter((p) => !partis.includes(p)));
  piquets.splice(0, piquets.length, ...piquets.filter((_, i) => hacher(graine, i, 772) > part * 0.8));
  lisses.forEach((q, i) => {
    if (hacher(graine, i, 773) > part * 1.3) return;
    // Déclouée d'un bout : elle pend de l'autre.
    const a = (hacher(graine, i, 774) - 0.5) * (palier > 2 ? 0.34 : 0.2);
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const tour = (p: Vec): Vec => ({ x: q.a.x + (p.x - q.a.x) * c - (p.y - q.a.y) * s, y: q.a.y + (p.x - q.a.x) * s + (p.y - q.a.y) * c });
    lisses[i] = { ...q, p: q.p.map(tour), b: tour(q.b) };
  });
  return partis;
}

/** Épaisseur d'une latte, en part de la largeur de la clôture. */
const EP_LATTE = 0.5;

export const cloturePiquets: DessinTrace = ({ fiche, trace, graine, modele, ferme, palier = 0 }) => {
  const alea = creerAlea(graine + modele * 71);
  const lignes = troncons(trace, ferme);
  const W = fiche.largeur;
  const H = fiche.hauteur;
  const poteaux = repartir(lignes, fiche.ecartPoteaux ?? 1.2, ferme).map((p) => {
    const l = W * alea.entre(0.82, 1);
    const a = p.angle + alea.entre(-0.14, 0.14);
    const rond = modele === 1;
    return {
      ...p,
      forme: rond ? ovale(p.x, p.y, l * 0.52, l * 0.5, graine + p.x, 0.07, a) : rectangle(p.x, p.y, l, l * 0.94, a),
      ame: rond ? ovale(p.x, p.y, l * 0.3, l * 0.28, graine + p.y, 0.12, a) : rectangle(p.x, p.y, l * 0.5, l * 0.46, a),
      c: varierDe(modele === 0 ? PALETTE.bois : PALETTE.boisClair, alea.suivant(), alea.suivant(), 0.13),
      g: alea.entre(1, 999),
      h: H * alea.entre(0.96, 1.08),
    };
  });
  const paires = poteaux.map((p, i) => [p, poteaux[i + 1] ?? (ferme ? poteaux[0] : undefined)] as const).filter((q) => q[1]);
  const epLisse = W * (modele === 0 ? 0.42 : 0.4);
  // Modèle 0 : deux lisses, une de chaque côté des piquets. Modèle 1 : des lattes clouées sur la face d'une lisse.
  const lisses: Latte[] = [];
  const piquets: Latte[] = [];
  for (const [p, q] of paires) {
    const l = Math.hypot(q!.x - p.x, q!.y - p.y);
    const u = { x: (q!.x - p.x) / l, y: (q!.y - p.y) / l };
    for (const cote of modele === 0 ? [-1, 1] : [1]) {
      const d = (): number => cote * W * ((modele === 0 ? 0.36 : 0.2) + alea.entre(-0.07, 0.07));
      const [d0, d1] = [d(), d()];
      const [e0, e1] = [alea.entre(0.02, 0.12), alea.entre(0.02, 0.12)];
      lisses.push(
        latte(
          { x: p.x - u.x * e0 - u.y * d0, y: p.y - u.y * e0 + u.x * d0 },
          { x: q!.x + u.x * e1 - u.y * d1, y: q!.y + u.y * e1 + u.x * d1 },
          epLisse,
          modele === 0 ? PALETTE.boisClair : PALETTE.bois,
          alea,
        ),
      );
    }
    if (modele === 1) {
      const n = Math.max(1, Math.round(l / (W * 1.02)));
      for (let i = 1; i < n; i++) {
        const s = (l * i) / n + alea.entre(-0.015, 0.015);
        const d = -W * (0.2 + alea.entre(-0.04, 0.04));
        const c = { x: p.x + u.x * s - u.y * d, y: p.y + u.y * s + u.x * d };
        const m = W * 0.39 * alea.entre(0.85, 1.05);
        const t = alea.entre(-0.1, 0.1);
        piquets.push(latte({ x: c.x - (u.x + u.y * t) * m, y: c.y - (u.y - u.x * t) * m }, { x: c.x + (u.x + u.y * t) * m, y: c.y + (u.y - u.x * t) * m }, W * EP_LATTE, eclaircir(PALETTE.boisClair, 0.2), alea));
      }
    }
  }
  const brins = poteaux.flatMap((p) => brinsAutour(alea, p.x, p.y, W * 0.5, 9));
  const partis = palier > 1 ? abimer(poteaux, lisses, piquets, graine, palier) : [];
  return [
    {
      couche: 'exterieurBas',
      dessiner(ctx) {
        // Un piquet pourri a cédé : il en reste le trou et un chicot.
        for (const p of partis) {
          remplir(ctx, ovale(p.x, p.y, W * 0.5, W * 0.4, p.g, 0.14), alpha(assombrir(PALETTE.terre, 0.35), 0.8));
          remplir(ctx, ovale(p.x, p.y, W * 0.2, W * 0.16, p.g, 0.2), assombrir(p.c, 0.4));
        }
        for (const p of poteaux) ombreContact(ctx, p.forme, W * 0.6, 0.45);
        peindreBrins(ctx, brins);
        for (const q of lisses) peindreLatte(ctx, q, epLisse);
        for (const q of piquets) peindreLatte(ctx, q, W * EP_LATTE);
        for (const p of poteaux) {
          // Tête de piquet taillée en pointe : quatre pans et un bout clair.
          polygoneEncre(ctx, p.forme, p.c, { ep: TRAIT.moyen, graine: p.g });
          biseau(ctx, p.forme, W * 0.26, 1.15);
          remplir(ctx, p.ame, eclaircir(p.c, 0.42));
          if (modele === 0) p.forme.forEach((s, i) => ligneEncre(ctx, s, p.ame[i]!, { ep: TRAIT.detail, graine: p.g + i, couleur: alpha(PALETTE.encre, 0.7) }));
          contourEncre(ctx, p.ame, { ep: TRAIT.detail, graine: p.g, couleur: alpha(PALETTE.encreDouce, 0.8) });
        }
      },
      dessinerOmbre(ctx, env) {
        // L'ombre laisse passer le jour entre les lisses et entre les piquets.
        lisses.forEach((q, i) => ombreSuspendue(ctx, q.p, H * (modele === 1 || i % 2 ? 0.82 : 0.42), env));
        for (const q of piquets) ombreVolume(ctx, q.p, H * 0.92, env);
        for (const p of poteaux) ombreVolume(ctx, p.forme, p.h, env);
      },
    },
  ];
};

// ---------------------------------------------------------------- Muret de pierre

interface Pierre {
  p: Vec[];
  c: string;
  g: number;
  fissure?: [Vec, Vec, Vec];
}

/** Pierre à peu près carrée entre s0 et s1 le long du tronçon, et d0 et d1 en travers. */
function pierreCourbe(t: Troncon, s0: number, s1: number, d0: number, d1: number, jeu: number, couleur: string, alea: Alea): Pierre {
  const coupe = Math.min(s1 - s0, d1 - d0) * alea.entre(0.16, 0.28);
  const j = (): number => alea.entre(-1, 1) * jeu;
  const m = (s0 + s1) / 2;
  const coins: [number, number][] = [
    [s0 + coupe, d0], [m, d0 - jeu * 0.4], [s1 - coupe, d0], [s1, d0 + coupe], [s1, d1 - coupe], [s1 - coupe, d1], [m, d1 + jeu * 0.4], [s0 + coupe, d1], [s0, d1 - coupe], [s0, d0 + coupe],
  ];
  const pierre: Pierre = {
    p: coins.map(([s, d]) => t.point(s + j(), d + j())),
    c: alea.chance(0.1) ? melanger(couleur, PALETTE.mousse, 0.24) : varierDe(couleur, alea.suivant(), alea.suivant(), 0.13),
    g: alea.entre(1, 999),
  };
  if (alea.chance(0.28)) {
    const s = s0 + (s1 - s0) * alea.entre(0.3, 0.7);
    const l = d1 - d0;
    pierre.fissure = [t.point(s, d0 + l * 0.06), t.point(s + l * alea.entre(-0.15, 0.15), d0 + l * 0.3), t.point(s + l * alea.entre(-0.2, 0.2), d0 + l * 0.52)];
  }
  return pierre;
}

export const muretPierre: DessinTrace = ({ fiche, trace, graine, modele, ferme }) => {
  const alea = creerAlea(graine + modele * 37);
  const lignes = troncons(trace, ferme);
  const W = fiche.largeur;
  const H = fiche.hauteur;
  const base = eclaircir(PALETTE.pierreClaire, 0.08);
  const pierres: Pierre[] = [];
  const piliers: Pierre[] = [];
  const bouts = repartir(lignes, Infinity, ferme);
  for (const t of lignes) {
    if (modele === 0) {
      // Deux rangs de moellons décalés, coupés parfois par une longue pierre en travers.
      for (let s = W * 0.12; s < t.longueur - W * 0.12; ) {
        const reste = t.longueur - W * 0.12 - s;
        if (alea.chance(0.22) || reste < W * 0.8) {
          const l = Math.min(reste, W * alea.entre(0.45, 0.75));
          pierres.push(pierreCourbe(t, s, s + l, -W * 0.52, W * 0.52, 0.022, base, alea));
          s += l;
          continue;
        }
        const l = Math.min(reste, W * alea.entre(1.3, 2.4));
        const partage = W * alea.entre(-0.13, 0.13);
        for (const [d0, d1] of [[-W * 0.5, partage], [partage, W * 0.5]] as const) {
          const n = Math.max(1, Math.round(l / (W * alea.entre(0.6, 0.95))));
          const coupes = Array.from({ length: n + 1 }, (_, i) => s + (l * (i + (i > 0 && i < n ? alea.entre(-0.2, 0.2) : 0))) / n);
          for (let i = 0; i < n; i++) pierres.push(pierreCourbe(t, coupes[i]!, coupes[i + 1]!, d0 - alea.entre(0, 0.03), d1 + alea.entre(0, 0.03), 0.02, base, alea));
        }
        s += l;
      }
    } else {
      const n = Math.max(1, Math.round(t.longueur / (W * 1.15)));
      for (let i = 0; i < n; i++) pierres.push(pierreCourbe(t, (t.longueur * i) / n, (t.longueur * (i + 1)) / n, -W * 0.44, W * 0.44, 0.012, base, alea));
    }
  }
  // Aux coins et aux bouts : une grosse pierre, ou un pilier carré.
  const boucle = ferme && lignes.length === 1;
  for (const b of boucle ? [] : bouts) {
    const cote = W * (modele === 0 ? 1.12 : 1.36);
    const p = modele === 0 ? ovale(b.x, b.y, cote * 0.52, cote * 0.5, graine + b.x, 0.09, b.angle, 20) : rectangle(b.x, b.y, cote, cote, b.angle);
    piliers.push({ p, c: varierDe(eclaircir(base, 0.12), alea.suivant(), alea.suivant(), 0.08), g: alea.entre(1, 999) });
  }
  const tout = [...pierres, ...piliers];
  const brins: Brin[] = [];
  for (const t of lignes) {
    for (let s = 0; s < t.longueur; s += 0.07) {
      if (hacher(Math.floor(s / 0.6), graine, 5) < 0.45) continue;
      const cote = alea.chance(0.5) ? 1 : -1;
      const p = t.point(s, cote * W * 0.5);
      brins.push({ ...p, a: t.angle(s) + cote * (Math.PI / 2) + alea.entre(-0.8, 0.8), l: alea.entre(0.07, 0.16), clair: alea.chance(0.5) });
    }
  }
  return [
    {
      couche: 'exterieurBas',
      dessiner(ctx) {
        ctx.save();
        ctx.lineJoin = 'round';
        // Ombre de pied douce, puis contour d'encre commun et joints sombres.
        ctx.beginPath();
        for (const q of tout) ajouter(ctx, q.p);
        ctx.strokeStyle = alpha(PALETTE.fondOmbre, 0.09);
        for (const l of [0.1, 0.18, 0.27, 0.38]) {
          ctx.lineWidth = l;
          ctx.stroke();
        }
        ctx.restore();
        peindreBrins(ctx, brins);
        ctx.save();
        ctx.lineJoin = 'round';
        ctx.beginPath();
        for (const q of tout) ajouter(ctx, q.p);
        ctx.strokeStyle = PALETTE.encre;
        ctx.lineWidth = TRAIT.fort * 1.45;
        ctx.stroke();
        ctx.fillStyle = assombrir(PALETTE.joint, 0.45);
        ctx.fill();
        ctx.restore();
        for (const q of pierres) peindrePierre(ctx, q, W);
        for (const q of piliers) {
          ombreContact(ctx, q.p, 0.07, 0.5);
          peindrePierre(ctx, q, W * 1.3);
          if (modele === 1) {
            // Chapeau en pointe de diamant : quatre pans autour d'un dessus plat.
            const b = boite(q.p);
            const c = { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 };
            const dessus = q.p.map((p) => ({ x: c.x + (p.x - c.x) * 0.5, y: c.y + (p.y - c.y) * 0.5 }));
            biseau(ctx, q.p, W * 0.34, 0.8);
            polygoneEncre(ctx, dessus, eclaircir(q.c, 0.2), { ep: TRAIT.fin, graine: q.g });
            q.p.forEach((p, i) => ligneEncre(ctx, p, dessus[i]!, { ep: TRAIT.fin, graine: q.g + i }));
          }
          contourEncre(ctx, q.p, { ep: TRAIT.moyen * 1.2, graine: q.g });
        }
      },
      dessinerOmbre(ctx, env) {
        for (const q of tout) ombreVolume(ctx, q.p, H, env);
      },
    },
  ];
};

function peindrePierre(ctx: Ctx, q: Pierre, W: number): void {
  remplir(ctx, q.p, q.c);
  biseau(ctx, q.p, W * 0.1, 0.95);
  // Quelques éclats et grains.
  ctx.save();
  ctx.fillStyle = alpha(assombrir(q.c, 0.45), 0.4);
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const a = q.p[Math.floor(hacher(q.g, i, 1) * q.p.length)]!;
    const b = q.p[Math.floor(hacher(q.g, i, 2) * q.p.length)]!;
    const t = 0.3 + 0.4 * hacher(q.g, i, 3);
    const x = a.x + (b.x - a.x) * t;
    const y = a.y + (b.y - a.y) * t;
    const r = 0.006 + 0.01 * hacher(q.g, i, 4);
    ctx.moveTo(x + r, y);
    ctx.arc(x, y, r, 0, 7);
  }
  ctx.fill();
  ctx.restore();
  if (q.fissure) {
    ligneEncre(ctx, q.fissure[0], q.fissure[1], { ep: TRAIT.detail, couleur: PALETTE.encreDouce, graine: q.g });
    ligneEncre(ctx, q.fissure[1], q.fissure[2], { ep: TRAIT.detail, couleur: PALETTE.encreDouce, graine: q.g + 1 });
  }
  contourEncre(ctx, q.p, { ep: TRAIT.fin, graine: q.g, couleur: alpha(PALETTE.encre, 0.75) });
}

// ---------------------------------------------------------------- Haie

const HAIES: readonly TeintesFeuillage[] = [
  { creux: '#16391f', base: '#3c7430', clair: '#a5c652' },
  { creux: '#1d4128', base: '#4d8236', clair: '#a9cb5a' },
];

/** Haie libre : elle s'éclaircit l'hiver, mais reste une haie. */
const HAIE_VIVE: Cycle = { ...HERBACE, densite: [0.95, 1, 0.88, 0.6] };

export const haie: DessinTrace = ({ fiche, trace, graine, modele, ferme }): ObjetScene[] => {
  const alea = creerAlea(graine + modele * 19);
  const lignes = troncons(trace, ferme);
  const W = fiche.largeur;
  const taillee = modele === 0;
  const dent = W * 0.095;
  const fond: Touffe[] = [];
  const touffes: Touffe[] = [];
  const festons: Vec[][] = [];
  const fleurs: (Vec & { r: number; g: number })[] = [];
  for (const t of lignes) {
    const ajoutee = (s: number, d: number, r: number, h: number): void => {
      const p = t.point(s, d);
      const a = t.angle(s);
      const n = (d / W) * 2.1;
      (h < 0 ? fond : touffes).push(creerTouffe(p.x, p.y, r, h, -Math.sin(a) * n + alea.entre(-0.2, 0.2), Math.cos(a) * n + alea.entre(-0.2, 0.2), dent, alea.entre(1, 9999)));
    };
    // Corps continu, puis petites touffes en travers, plus hautes au milieu.
    for (let s = 0; s <= t.longueur + 0.01; s += W * (taillee ? 0.28 : 0.36)) {
      ajoutee(Math.min(s, t.longueur), taillee ? 0 : alea.entre(-0.07, 0.07) * W, W * (taillee ? 0.5 : alea.entre(0.44, 0.62)), -0.5);
    }
    const pas = W * (taillee ? 0.2 : 0.27);
    for (let s = -W * 0.28; s <= t.longueur + W * 0.28; s += pas) {
      for (const [d, h] of [[-0.33, 0.1], [0.33, 0.1], [0, 0.6]] as const) {
        ajoutee(s + alea.entre(-0.3, 0.3) * pas, W * (d + alea.entre(-0.07, 0.07)), W * alea.entre(0.18, taillee ? 0.24 : 0.3), h + alea.entre(0, 0.35));
      }
      festons.push(unFeston(alea, t.point(s, alea.entre(-0.4, 0.4) * W).x, t.point(s, 0).y + alea.entre(-0.3, 0.3) * W, dent));
    }
    if (!taillee) {
      const nb = Math.round(t.longueur * 4);
      for (const p of semer(alea, nb, 0.17, () => t.point(alea.entre(0, t.longueur), alea.entre(-0.42, 0.42) * W))) fleurs.push({ ...p, r: alea.entre(0.032, 0.05), g: alea.entre(1, 999) });
    }
  }
  const f: Feuillage = { graine, rayon: W, fond, masses: [{ touffes: touffes.sort((a, b) => a.h - b.h) }], branches: [], festons, dent, cycle: taillee ? PERSISTANT : HAIE_VIVE };
  const teintes = varierTeintes(HAIES[modele]!, graine);
  const petale = alea.choix(['#f6ecdc', '#f0b8cc', '#f4e39a']);
  return [
    {
      couche: 'exterieurBas',
      dessiner(ctx, env) {
        peindreFeuillage(ctx, env, f, teintes, { ep: TRAIT.fort * 0.85 });
        const general = etatDe(env);
        const etat = general && etatPropre(general, graine);
        for (const q of fleurs) {
          const p = auMoment(q, etat, [1, 1, 0.1, 0], (q.g * 3) % 1);
          if (p) fleurette(ctx, p.x, p.y, p.r, varierDe(petale, p.g % 1, (p.g * 7) % 1, 0.06));
        }
      },
      dessinerOmbre: (ctx, env) => ombreFeuillage(ctx, f, 0, fiche.hauteur * 0.85, env, 0),
    },
  ];
};
