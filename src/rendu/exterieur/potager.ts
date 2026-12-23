import { type Alea, creerAlea, hacher } from '../alea';
import type { Vec } from '../contrat';
import { TRAIT, ajouter, contourEncre, polygoneEncre, remplir, tracer } from '../encre';
import { contourDentele, ovale, rectangle, rectangleArrondi } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir, melanger, varier } from '../palette';
import { blocsPierre, planches, terreBattue } from '../textures';
import { biseau, bomber, ombreContact, ombreInterne, ombreVolume, versLumiere } from '../volume';
import { feuilleLobee, gerbeLavande, paquerette, peindreFeuilleLobee, pensee } from './corolles';
import { axeCourbe, face, lame, peindreLame } from './pinceaux';
import { cernerPlanche, planterSec, rangsHiver } from './plantes-seches';
import type { DessinPose, ObjetDehors } from './registre';
import { type Etat, FEUILLES, FLORAISON, auMoment, etatDe, etatPropre, faner, hauteurPlantee, pousse, verdure } from './saisons';
import { rosette } from './vegetation';

/** Potager en rangées et bacs plantés. */

type Ctx = CanvasRenderingContext2D;
type Plant = (ctx: Ctx, L: Vec, t: Etat | null) => void;

/**
 * Légume au fil de l'année : semis au printemps, pleine taille l'été, récolté pied à pied en automne, terre nue l'hiver.
 * `presence` : taille du rang à chaque saison ; `u` : ordre de récolte.
 */
const cultiver = (x: number, y: number, u: number, plant: Plant, automne = 0.55): Plant => (ctx, L, t) => {
  if (!t) return plant(ctx, L, t);
  // Au printemps tous les pieds sont petits ; en automne il en reste moins, mais mûrs.
  const mur = pousse(t.e + t.p + t.a * automne, u);
  const k = mur * (1 - 0.62 * (t.p / Math.max(0.02, t.p + t.e + t.a)));
  if (k < 0.06) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(k, k);
  ctx.translate(-x, -y);
  plant(ctx, L, t);
  ctx.restore();
};

// ---------------------------------------------------------------- Légumes

/** Chou pommé : deux couronnes de feuilles gondolées, puis la pomme claire. */
function chou(alea: Alea, x: number, y: number, r: number, base: string): Plant {
  const c = varier(base, alea, 0.09);
  const feuilles = [{ n: 7, d: 0.55, t: 0.5, k: 0 }, { n: 5, d: 0.32, t: 0.42, k: 0.2 }].flatMap(({ n, d, t, k }) => {
    const depart = alea.entre(0, 6.283);
    return Array.from({ length: n }, (_, i) => {
      const a = depart + (i / n) * 6.283 + alea.entre(-0.12, 0.12);
      const [fx, fy] = [x + Math.cos(a) * r * d, y + Math.sin(a) * r * d];
      return { a, k, x: fx, y: fy, p: ovale(fx, fy, r * t, r * t * 0.86, alea.entre(1, 999), 0.16, a, 15), bout: r * t };
    });
  });
  const pomme = ovale(x, y, r * 0.36, r * 0.34, alea.entre(1, 999), 0.1);
  const g = alea.entre(0, 6.283);
  return (ctx, L) => {
    for (const f of feuilles) {
      const lum = face(f.a, L);
      ctx.beginPath();
      ajouter(ctx, f.p);
      ctx.strokeStyle = assombrir(c, 0.7);
      ctx.lineWidth = TRAIT.fin * 1.5;
      ctx.stroke();
      ctx.fillStyle = lum > 0 ? eclaircir(c, f.k + lum * 0.22) : assombrir(eclaircir(c, f.k), -lum * 0.26);
      ctx.fill();
      // Côte et nervures pâles.
      ctx.beginPath();
      for (const e of [-0.65, 0, 0.65]) {
        ctx.moveTo(f.x - Math.cos(f.a) * f.bout * 0.6, f.y - Math.sin(f.a) * f.bout * 0.6);
        ctx.lineTo(f.x + Math.cos(f.a + e) * f.bout * 0.75, f.y + Math.sin(f.a + e) * f.bout * 0.75);
      }
      ctx.strokeStyle = alpha(eclaircir(c, 0.65), 0.75);
      ctx.lineWidth = TRAIT.detail;
      ctx.stroke();
    }
    polygoneEncre(ctx, pomme, eclaircir(c, 0.45), { ep: TRAIT.fin });
    ctx.beginPath();
    ctx.arc(x, y, r * 0.24, g, g + 2.4);
    ctx.moveTo(x + Math.cos(g + 3) * r * 0.13, y + Math.sin(g + 3) * r * 0.13);
    ctx.arc(x, y, r * 0.13, g + 3, g + 5.4);
    ctx.strokeStyle = alpha(assombrir(c, 0.45), 0.8);
    ctx.lineWidth = TRAIT.detail;
    ctx.stroke();
  };
}

/** Carotte : fanes plumeuses, épaule orange au ras du sol. */
function carotte(alea: Alea, x: number, y: number, r: number): Plant {
  const c = varier('#57993a', alea, 0.1);
  const depart = alea.entre(0, 6.283);
  const fanes = Array.from({ length: 7 }, (_, i) => lame(axeCourbe(x, y, depart + (i / 7) * 6.283, r * alea.entre(0.85, 1.15), alea.entre(-0.6, 0.6), 5), r * 0.52, (t) => (t < 0.3 ? 0.3 + t * 2.3 : 1) * (1 - t) ** 0.6, 5));
  return (ctx, L) => {
    for (const f of fanes) {
      const k = face(f.angle, L);
      peindreLame(ctx, f, eclaircir(c, 0.2 + 0.14 * k), assombrir(c, 0.16 - 0.12 * k), assombrir(c, 0.7), TRAIT.detail, L);
    }
    ctx.beginPath();
    ctx.arc(x, y, r * 0.27, 0, 7);
    ctx.fillStyle = '#ea7f2a';
    ctx.fill();
    ctx.strokeStyle = '#6b2f18';
    ctx.lineWidth = TRAIT.fin * 0.9;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, r * 0.1, 0, 7);
    ctx.fillStyle = '#4e7a2c';
    ctx.fill();
  };
}

/** Poireau : feuilles en éventail plat, de part et d'autre du fût blanc. */
function poireau(alea: Alea, x: number, y: number, r: number): Plant {
  const c = varier('#5f9a86', alea, 0.08);
  const axe = Math.PI / 2 + alea.entre(-0.3, 0.3);
  const feuilles = Array.from({ length: 6 }, (_, i) => {
    const s = i % 2 ? 1 : -1;
    return lame(axeCourbe(x, y, axe + (s > 0 ? 0 : Math.PI) + alea.entre(-0.25, 0.25), r * (1.15 - i * 0.13), s * alea.entre(-0.7, 0.7), 5), r * 0.4, (t) => (0.8 + 0.2 * Math.sin(t * 3)) * (1 - t ** 3));
  });
  return (ctx, L) => {
    for (const f of feuilles) {
      const k = face(f.angle, L);
      peindreLame(ctx, f, eclaircir(c, 0.24 + 0.14 * k), assombrir(c, 0.16 - 0.1 * k), assombrir(c, 0.7), TRAIT.detail, L, alpha(eclaircir(c, 0.6), 0.8));
    }
    ctx.beginPath();
    ctx.arc(x, y, r * 0.2, 0, 7);
    ctx.fillStyle = '#eef0cf';
    ctx.fill();
    ctx.strokeStyle = assombrir(c, 0.6);
    ctx.lineWidth = TRAIT.fin;
    ctx.stroke();
  };
}

/** Citrouille côtelée vue du dessus, avec sa queue. */
function citrouille(alea: Alea, x: number, y: number, r: number): Plant {
  const c = varier(alea.choix(['#e8802a', '#e0702a', '#e9a33a']), alea, 0.08);
  const n = 9;
  const tour = alea.entre(0, 6.283);
  const contour = Array.from({ length: n * 5 }, (_, i) => {
    const a = tour + (i / (n * 5)) * 6.283;
    const d = r * (0.9 + 0.1 * Math.abs(Math.sin((i / 5) * Math.PI)));
    return { x: x + Math.cos(a) * d, y: y + Math.sin(a) * d * 0.94 };
  });
  return (ctx, L) => {
    ombreContact(ctx, contour, r * 0.3, 0.4);
    remplir(ctx, contour, c);
    bomber(ctx, contour, 0.75);
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const p = contour[i * 5]!;
      const b = tour + ((i + 0.35) / n) * 6.283;
      ctx.moveTo(x + Math.cos(b) * r * 0.18, y + Math.sin(b) * r * 0.18);
      ctx.quadraticCurveTo(x + Math.cos(b) * r * 0.6, y + Math.sin(b) * r * 0.6, p.x, p.y);
    }
    ctx.strokeStyle = alpha(assombrir(c, 0.55), 0.8);
    ctx.lineWidth = TRAIT.detail * 1.2;
    ctx.stroke();
    contourEncre(ctx, contour, { ep: TRAIT.fin * 1.3, graine: tour });
    peindreLame(ctx, lame(axeCourbe(x, y, tour, r * 0.42, 1, 4), r * 0.24, (t) => 1 - t * 0.35), '#a8a850', '#5f7030', PALETTE.encre, TRAIT.detail, L);
  };
}

/** Rang de courges : tige rampante, grandes feuilles à lobes, fruits et fleurs jaunes. */
function rangDeCourges(alea: Alea, xs: readonly number[], y: number, h: number): Plant[] {
  const c = '#5c9440';
  const tige = xs.map((x, i) => ({ x, y: y + (i % 2 ? 1 : -1) * h * 0.12 }));
  const dessous: Plant[] = [(ctx, _L, t) => {
    const part = t ? t.p * 0.5 + t.e + t.a * 0.9 : 1;
    if (part < 0.03) return;
    ctx.save();
    ctx.globalAlpha *= Math.min(1, part * 1.5);
    for (const [ep, k] of [[TRAIT.moyen * 1.3, assombrir(c, 0.7)], [TRAIT.fin * 1.1, eclaircir(c, 0.25)]] as const) {
      ctx.beginPath();
      tige.forEach((p, i) => (i ? ctx.quadraticCurveTo((p.x + tige[i - 1]!.x) / 2, y + (i % 2 ? 1 : -1) * h * 0.4, p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.strokeStyle = k;
      ctx.lineWidth = ep;
      ctx.stroke();
    }
    ctx.restore();
  }];
  const dessus: Plant[] = [];
  tige.forEach((p, i) => {
    for (const s of [-1, 1]) {
      const a = s * (Math.PI / 2) + alea.entre(-0.9, 0.9);
      const vert = varier(c, alea, 0.1);
      const pts = feuilleLobee(p.x + alea.entre(-0.1, 0.1) * h, p.y, h * alea.entre(0.3, 0.38), a, 0.24);
      dessous.push(cultiver(p.x, p.y, hacher(i, s, y, 829), (ctx, L, t) => {
        const k = face(a, L);
        const v = verdure(vert, t);
        peindreFeuilleLobee(ctx, pts, a, eclaircir(v, 0.16 + 0.1 * k), assombrir(v, 0.14 - 0.08 * k), assombrir(v, 0.72), L, alpha(eclaircir(v, 0.6), 0.8));
      }, 0.85));
    }
    if (i % 2 === 0) {
      const [cx, cy] = [p.x + alea.entre(0.1, 0.4) * h, p.y + alea.entre(-0.2, 0.2) * h];
      const fruit = cultiver(cx, cy, hacher(i, y, 830), citrouille(alea, cx, cy, h * alea.entre(0.25, 0.34)), 0.95);
      // Pas de citrouille avant l'été.
      dessus.push((ctx, L, t) => fruit(ctx, L, t && { ...t, p: 0, h: t.h + t.p }));
    } else {
      const [fx, fy, t] = [p.x + alea.entre(-0.3, 0.3) * h, p.y + alea.entre(-0.3, 0.3) * h, alea.entre(0, 6)];
      dessus.push((ctx, L, etat) => {
        const q = auMoment({ r: h * 0.11 }, etat, [0.4, 1, 0.1, 0], 0.4);
        if (q) pensee(ctx, fx, fy, q.r, '#f4c02f', t, L, '#e08a22');
      });
    }
  });
  return [...dessous, ...dessus];
}

export const potager: DessinPose = ({ fiche, graine, modele }) => {
  const alea = creerAlea(graine + modele * 79);
  // Le rayon va jusqu'aux coins : planche de trois sur deux.
  const l = fiche.rayon * 1.664;
  const h = fiche.rayon * 1.109;
  const planche = rectangleArrondi(0, 0, l, h, h * 0.06);
  const terre = modele === 1 ? planche : contourDentele(planche, 0.07, graine, 0.12);
  const rangs = modele === 2 ? 2 : 4;
  const pas = (h * 0.9) / rangs;
  const ligne = (n: number): number[] => Array.from({ length: n }, (_, i) => ((i + 0.5) / n - 0.5) * l * 0.93 + alea.entre(-0.08, 0.08) * (l / n));
  const plants = Array.from({ length: rangs }, (_, j): Plant[] => {
    const y = ((j + 0.5) / rangs - 0.5) * h * 0.9;
    const rang = (n: number, f: (x: number, y: number) => Plant): Plant[] => ligne(n).map((x, i) => {
      const v = y + alea.entre(-0.05, 0.05) * pas;
      return cultiver(x, v, hacher(i, j, graine, 829), f(x, v));
    });
    if (modele === 0) return rang(6, (x, v) => chou(alea, x, v, pas * alea.entre(0.42, 0.5), j % 2 ? '#8b6a9c' : '#6fa562'));
    if (modele === 2) return rangDeCourges(alea, ligne(6), y, pas);
    return j % 2 ? rang(13, (x, v) => poireau(alea, x, v, pas * 0.44)) : rang(11, (x, v) => carotte(alea, x, v, pas * 0.4));
  }).flat();
  const e = 0.12;
  const cadre = [[0, -h / 2 + e / 2, l, e], [0, h / 2 - e / 2, l, e], [-l / 2 + e / 2, 0, e, h - e * 2], [l / 2 - e / 2, 0, e, h - e * 2]] as const;
  return [
    {
      couche: 'exterieurBas',
      dessiner(ctx, env) {
        const L = versLumiere(ctx);
        const general = etatDe(env);
        const etat = general && etatPropre(general, graine);
        const brune = assombrir(PALETTE.terre, 0.22);
        ctx.save();
        ctx.lineJoin = ctx.lineCap = 'round';
        ombreContact(ctx, terre, 0.16, 0.35);
        terreBattue(ctx, terre, { graine, teinte: brune });
        // Billons : une butte claire par rang, un sillon sombre entre deux.
        ctx.save();
        tracer(ctx, terre);
        ctx.clip();
        for (let j = 0; j <= rangs; j++) {
          const y = (j / rangs - 0.5) * h * 0.9;
          const trait = (dy: number, ep: number, c: string): void => {
            ctx.beginPath();
            for (let i = 0; i <= 16; i++) {
              const x = (i / 16 - 0.5) * l;
              const v = y + dy + (hacher(i, j, graine) - 0.5) * 0.05;
              if (i) ctx.lineTo(x, v);
              else ctx.moveTo(x, v);
            }
            ctx.strokeStyle = c;
            ctx.lineWidth = ep;
            ctx.stroke();
          };
          trait(0, 0.12, alpha(assombrir(brune, 0.5), 0.4));
          trait(0, 0.05, alpha(assombrir(brune, 0.65), 0.55));
          trait(-L.y * 0.09, 0.03, alpha(eclaircir(brune, 0.4), 0.5));
        }
        ctx.restore();
        ombreInterne(ctx, terre, 0.12, 0.4);
        if (modele === 1) {
          for (const [i, [x, y, a, b]] of cadre.entries()) {
            const p = rectangle(x, y, a, b);
            planches(ctx, p, { graine: graine + i, angle: a > b ? 0 : Math.PI / 2, teinte: PALETTE.bois, largeur: e * 1.2, longueur: 1.3 });
            biseau(ctx, p, 0.03, 0.8);
            contourEncre(ctx, p, { ep: TRAIT.moyen, graine: graine + i });
          }
        }
        for (const p of plants) p(ctx, L, etat);
        ctx.restore();
      },
      surNeige(ctx, env) {
        if (modele !== 1) cernerPlanche(ctx, env, terre, graine);
        rangsHiver(ctx, env, { l: l * (modele === 1 ? 0.9 : 0.97), h: h * 0.9, rangs, modele, graine });
      },
      dessinerOmbre: (ctx, env) => ombreVolume(ctx, planche, fiche.hauteur * 0.6 * hauteurPlantee(env), env),
    },
  ];
};

// ---------------------------------------------------------------- Bacs

const varierVert = (v: number): string => melanger('#3a7a38', '#6aa03c', v);

/** Osier : brins tressés en travers du bord. */
function peindreOsier(ctx: Ctx, bord: readonly Vec[], e: number, matiere: string): void {
  remplir(ctx, bord, assombrir(matiere, 0.35));
  ctx.beginPath();
  bord.forEach((p, i) => {
    const q = bord[(i + 1) % bord.length]!;
    const long = Math.hypot(q.x - p.x, q.y - p.y);
    const k = Math.max(1, Math.round(long / 0.06));
    const [ux, uy] = [(q.x - p.x) / long, (q.y - p.y) / long];
    for (let j = 0; j < k; j++) {
      const [x, y] = [p.x + ((q.x - p.x) * j) / k, p.y + ((q.y - p.y) * j) / k];
      ctx.moveTo(x, y);
      ctx.lineTo(x + ux * 0.045 - uy * e, y + uy * 0.045 + ux * e);
    }
  });
  for (const [c, ep] of [[assombrir(matiere, 0.62), 0.045], [eclaircir(matiere, 0.25), 0.024]] as const) {
    ctx.strokeStyle = c;
    ctx.lineWidth = ep;
    ctx.stroke();
  }
}

export const bacFleurs: DessinPose = ({ fiche, graine, modele, teinte }): ObjetDehors[] => {
  const alea = creerAlea(graine + modele * 83);
  const l = fiche.rayon * 1.86;
  const h = fiche.rayon * 0.72;
  const e = h * (modele === 1 ? 0.17 : 0.12);
  const [bord, creux] =
    modele === 0
      ? [rectangle(0, 0, l, h), rectangle(0, 0, l - e * 2, h - e * 2)]
      : [rectangleArrondi(0, 0, l, h, h * (modele === 1 ? 0.12 : 0.42)), rectangleArrondi(0, 0, l - e * 2, h - e * 2, h * (modele === 1 ? 0.05 : 0.34))];
  const matiere = varier(teinte ?? [PALETTE.bois, PALETTE.pierreClaire, '#b98a4d'][modele]!, alea, 0.08);
  const nb = 8;
  const pieds = Array.from({ length: nb * 2 }, (_, i) => ({
    x: ((Math.floor(i / 2) + 0.5 + (i % 2 ? 0.22 : -0.22)) / nb - 0.5) * (l - e * 2.4),
    y: (i % 2 ? 1 : -1) * h * alea.entre(0.13, 0.22),
    g: alea.entre(1, 999), a: alea.entre(0, 6.283), v: alea.suivant(),
  }));
  const couleurs = [['#d8352f', '#e2503c', '#f3e3cf'], ['#fff6e6', '#8a78d2'], ['#e9739a', '#f3a53a', '#b04f9c']][modele]!.map((c) => varier(c, alea, 0.06));
  return [
    {
      couche: 'exterieurBas',
      dessiner(ctx, env) {
        const L = versLumiere(ctx);
        const general = etatDe(env);
        const etat = general && etatPropre(general, graine);
        ctx.save();
        ctx.lineJoin = ctx.lineCap = 'round';
        ombreContact(ctx, bord, 0.12, 0.4);
        if (modele === 0) planches(ctx, bord, { graine, teinte: matiere, largeur: h / 3, longueur: l * 1.3 });
        else if (modele === 1) blocsPierre(ctx, bord, { graine, teinte: matiere, largeur: 0.32, hauteur: h / 2.5 });
        else peindreOsier(ctx, bord, e, matiere);
        biseau(ctx, bord, 0.04, 0.8);
        // Ferrures aux deux bouts.
        if (modele === 0) for (const s of [-1, 1]) polygoneEncre(ctx, rectangle(s * l * 0.4, 0, 0.055, h), PALETTE.fer, { ep: TRAIT.fin, graine: graine + s });
        contourEncre(ctx, bord, { ep: TRAIT.moyen, graine });
        polygoneEncre(ctx, creux, assombrir(PALETTE.terre, 0.45), { ep: TRAIT.fin, graine: graine + 1 });
        ombreInterne(ctx, creux, 0.08, 0.5);
        for (const p of pieds) {
          const q = auMoment({ r: h * 0.3 }, etat, FEUILLES, (p.g * 3) % 1);
          if (q) rosette(ctx, p.x, p.y, q.r, verdure(varierVert(p.v), etat), p.g);
        }
        for (const [i, p] of pieds.entries()) {
          const q = auMoment({ r: h * (0.15 + 0.03 * p.v) }, etat, FLORAISON, (p.g * 7) % 1);
          if (!q) continue;
          const petale = (couleur: string): string => (etat ? faner(couleur, etat) : couleur);
          const c = petale(couleurs[Math.floor(i / 3) % couleurs.length]!);
          const r = q.r;
          if (modele !== 1) pensee(ctx, p.x, p.y, r, c, p.a, L, modele === 0 ? assombrir(c, 0.4) : '#f6dc6a');
          else if (i % 4 < 2) gerbeLavande(ctx, p.x, p.y, r * 1.35, petale(couleurs[1]!), p.a, L, 20);
          else paquerette(ctx, p.x, p.y, r, petale(couleurs[0]!), p.a, L);
        }
        ctx.restore();
      },
      surNeige: (ctx, env) => planterSec(ctx, env, pieds.map((p) => ({ ...p, r: h * 0.19 })), modele === 1 ? 'coussins' : 'tetes', graine),
      dessinerOmbre: (ctx, env) => ombreVolume(ctx, bord, fiche.hauteur, env),
    },
  ];
};
