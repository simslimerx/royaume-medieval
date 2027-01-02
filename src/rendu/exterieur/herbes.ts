import { creerAlea, hacher } from '../alea';
import type { ObjetScene, Vec } from '../contrat';
import { TRAIT } from '../encre';
import { ovale } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir, melanger, varierDe } from '../palette';
import { fleurette } from '../textures';
import { ombreContact, ombreVolume, versLumiere } from '../volume';
import { type TeintesFeuillage, teintesDepuis, ton, varierTeintes } from './feuillage';
import { type Lame, axeCourbe, cernerLames, face, lame, peindreLame, reduireLame, teintesDuMoment } from './pinceaux';
import type { DessinPose } from './registre';
import { type Etat, auMoment, etatDe, faner, fondre } from './saisons';

/** Plantes en rosette ou en touffe : fougères, herbes hautes, roseaux. */

interface Brin {
  f: Lame;
  /** 0 = couché au sol, 1 = dressé au milieu. */
  h: number;
  v: number;
  /** Tige coupée : ce qui en reste, en part de sa longueur. */
  k?: number;
}

/**
 * Touffe fauchée : les tiges, coupées net à la faux, ne gardent que leur pied. À mi-chemin, une partie seulement est coupée. Celles de
 * tête (épis, massettes, fleurs) partent les premières.
 */
function faucher(brins: readonly Brin[], part: number, graine: number): Brin[] {
  return brins.map((b, i) => {
    const u = hacher(graine, i, 97);
    if (u >= part * 1.02) return b;
    const n = b.f.axe.length - 1;
    const m = Math.max(1, Math.min(n - 1, Math.round(n * (0.3 + 0.12 * hacher(graine, i, 98)))));
    return { ...b, k: m / n, f: { ...b.f, axe: b.f.axe.slice(0, m + 1), gauche: b.f.gauche.slice(0, m + 1), droite: b.f.droite.slice(0, m + 1) } };
  });
}
/** Une coupe à la faux : le bout des tiges est pâle, et quelques brins oubliés traînent autour. */
function peindreCoupe(ctx: CanvasRenderingContext2D, brins: readonly Brin[], part: number, R: number, graine: number, clair: string, encre: string): void {
  const coupes = brins.filter((b) => b.k).map((b) => [b.f.gauche[b.f.gauche.length - 1]!, b.f.droite[b.f.droite.length - 1]!] as const);
  const restes = Array.from({ length: Math.round(9 * part) }, (_, i) => {
    const [a, d, t] = [hacher(graine, i, 93) * 6.283, R * (0.35 + 0.6 * hacher(graine, i, 94)), hacher(graine, i, 95) * 6.283];
    const l = R * (0.13 + 0.1 * hacher(graine, i, 96));
    const p = { x: Math.cos(a) * d, y: Math.sin(a) * d };
    return [p, { x: p.x + Math.cos(t) * l, y: p.y + Math.sin(t) * l }] as const;
  });
  for (const [traits, ep, c] of [[coupes, 0.04, encre], [restes, 0.03, alpha(encre, 0.6)], [coupes, 0.022, clair], [restes, 0.018, clair]] as const) {
    ctx.beginPath();
    for (const [a, b] of traits) {
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
    }
    ctx.strokeStyle = c;
    ctx.lineWidth = ep;
    ctx.stroke();
  }
}

/** Longueur d'un brin selon la saison : la plante sort de terre, s'étale, puis se dessèche et se couche. */
const taille = (t: Etat, b: Brin): number => {
  const k = fondre(t, [0.78, 1, 0.94, 0.5]);
  return k + (1 - k) * 0.7 * b.v;
};

/** Brin qui ondule au pied : son ombre reste fine, comme lui. Un quadrilatère par morceau d'axe. */
function ombreBrins(ctx: CanvasRenderingContext2D, brins: readonly Brin[], hauteur: number, env: Parameters<NonNullable<ObjetScene['dessinerOmbre']>>[1]): void {
  const { dx, dy } = env.ombre;
  const etat = etatDe(env);
  for (const b of brins) {
    const { h } = b;
    const f = etat ? reduireLame(b.f, taille(etat, b)) : b.f;
    const n = f.gauche.length - 1;
    // Le brin monte puis retombe un peu : la hauteur suit la longueur.
    const pt = (p: Vec, i: number): Vec => {
      const z = hauteur * (0.35 + 0.65 * h) * Math.sin((i / n) * (b.k ?? 1) * 2.2);
      return { x: p.x + dx * z, y: p.y + dy * z };
    };
    for (let i = 0; i < n; i++) {
      const [a, b, c, d] = [pt(f.gauche[i]!, i), pt(f.gauche[i + 1]!, i + 1), pt(f.droite[i + 1]!, i + 1), pt(f.droite[i]!, i)];
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.lineTo(c.x, c.y);
      ctx.lineTo(d.x, d.y);
      ctx.fill();
    }
  }
}

// ---------------------------------------------------------------- Fougère

const FOUGERES: readonly { teintes: TeintesFeuillage; pieds: readonly (readonly [x: number, y: number, r: number, frondes: number])[]; crosses: number }[] = [
  { teintes: { creux: '#174027', base: '#3f8a35', clair: '#a9d65a' }, pieds: [[0, 0, 1, 13]], crosses: 0 },
  { teintes: { creux: '#143f33', base: '#2f7f4c', clair: '#8ccb74' }, pieds: [[0.34, 0.26, 0.64, 10], [-0.3, -0.18, 0.72, 11]], crosses: 0 },
  { teintes: { creux: '#28481f', base: '#5f9a35', clair: '#cbe26a' }, pieds: [[0, 0, 0.98, 9]], crosses: 5 },
];

export const fougere: DessinPose = ({ fiche, graine, modele, teinte, fauchee = 0 }) => {
  const alea = creerAlea(graine + modele * 59);
  const def = FOUGERES[modele]!;
  const R = fiche.rayon * alea.entre(0.92, 1.06);
  const tour = alea.entre(0, 6.283);
  const teintes = varierTeintes(teinte ? teintesDepuis(teinte) : def.teintes, graine, 0.09);
  const poussees: Brin[] = [];
  for (const [u, v, r, nb] of def.pieds) {
    const cx = (u * Math.cos(tour) - v * Math.sin(tour)) * R;
    const cy = (u * Math.sin(tour) + v * Math.cos(tour)) * R;
    const sens = alea.chance(0.5) ? 1 : -1;
    // Une couronne de grandes frondes, puis de plus jeunes au cœur.
    for (const { n, l, h } of [{ n: nb, l: 1, h: 0 }, { n: Math.round(nb * 0.6), l: 0.58, h: 0.7 }]) {
      const depart = alea.entre(0, 6.283);
      for (let i = 0; i < n; i++) {
        const a = depart + ((i + alea.entre(-0.22, 0.22)) / n) * 6.283;
        const long = R * r * l * alea.entre(0.86, 1);
        const axe = axeCourbe(cx, cy, a, long, sens * alea.entre(0.35, 1), 8);
        // Triangle allongé de folioles, comme une plume.
        poussees.push({ f: lame(axe, long * 0.34, (t) => (t < 0.3 ? 0.4 + t * 2 : 1) * (1 - t) ** 0.6, h ? 9 : 15), h, v: alea.entre(-0.08, 0.08) });
      }
    }
  }
  const tousBrins = fauchee ? faucher(poussees, fauchee, graine) : poussees;
  const crosses = Array.from({ length: fauchee > 0.1 ? 0 : def.crosses }, (_, i) => ({ a: (i / Math.max(1, def.crosses)) * 6.283 + tour, d: R * alea.entre(0.16, 0.28), r: R * alea.entre(0.075, 0.1) }));
  return [
    {
      couche: 'exterieurBas',
      dessiner(ctx, env) {
        const L = versLumiere(ctx);
        const etat = etatDe(env);
        const brins = etat ? tousBrins.map((b) => ({ ...b, f: reduireLame(b.f, taille(etat, b)) })) : tousBrins;
        const t = teintesDuMoment(teintes, env, graine);
        const encre = assombrir(t.creux, 0.6);
        const fin = env.pxParM > 25;
        ctx.save();
        ctx.lineJoin = ctx.lineCap = 'round';
        ombreContact(ctx, ovale(0, 0, R * 0.45, R * 0.45, graine), R * 0.35, 0.45 * (etat ? 1 - 0.6 * etat.h : 1));
        cernerLames(ctx, brins.filter((b) => !b.h).map((b) => b.f), encre, TRAIT.moyen * 0.8);
        for (const b of brins) {
          const k = 0.42 + 0.2 * face(b.f.angle, L) + 0.22 * b.h + b.v;
          peindreLame(ctx, b.f, ton(t, k + 0.16), ton(t, k - 0.14), alpha(encre, 0.85), TRAIT.detail * 0.9, L, fin ? ton(t, k + 0.42) : undefined);
        }
        if (fauchee) peindreCoupe(ctx, brins, fauchee, R, graine, eclaircir(ton(t, 0.9), 0.4), encre);
        // Jeunes crosses encore enroulées.
        for (const passe of [0, 1]) {
          ctx.beginPath();
          for (const q of crosses) {
            const c = auMoment(q, etat, [1, 1, 0.4, 0], 0.3);
            if (!c) continue;
            for (let i = 0; i <= 14; i++) {
              const u = i / 14;
              const b = c.a + u * 8;
              const x = Math.cos(c.a) * c.d + Math.cos(b) * c.r * (1 - u * 0.85);
              const y = Math.sin(c.a) * c.d + Math.sin(b) * c.r * (1 - u * 0.85);
              if (i) ctx.lineTo(x, y);
              else ctx.moveTo(x, y);
            }
          }
          ctx.strokeStyle = passe ? ton(t, 0.95) : encre;
          ctx.lineWidth = passe ? TRAIT.fin * 1.3 : TRAIT.fin * 3;
          ctx.stroke();
        }
        ctx.restore();
      },
      dessinerOmbre: (ctx, env) => ombreBrins(ctx, tousBrins.filter((b) => !b.h), fiche.hauteur, env),
    },
  ];
};

// ---------------------------------------------------------------- Herbes hautes

const HERBES: readonly { teintes: TeintesFeuillage; epi?: string; fleurs?: readonly string[] }[] = [
  { teintes: { creux: '#24501f', base: '#5f9f32', clair: '#c4e264' } },
  { teintes: { creux: '#4a5a22', base: '#93a33c', clair: '#e2dc80' }, epi: '#d9b45a' },
  { teintes: { creux: '#1f4d2c', base: '#4f9443', clair: '#b3da70' }, fleurs: ['#fff4e2', '#f2cf4c', '#b9a0e0'] },
];

export const herbesHautes: DessinPose = ({ fiche, graine, modele, teinte, fauchee = 0 }) => {
  const alea = creerAlea(graine + modele * 61);
  const def = HERBES[modele]!;
  const R = fiche.rayon * alea.entre(0.92, 1.06);
  const teintes = varierTeintes(teinte ? teintesDepuis(teinte) : def.teintes, graine, 0.09);
  const nb = 46;
  const vent = alea.entre(0, 6.283);
  const poussees: Brin[] = Array.from({ length: nb }, (_, i) => {
    const h = i / nb;
    const a = i * 2.4 + alea.entre(-0.4, 0.4);
    const d = R * 0.2 * Math.sqrt(alea.suivant());
    // Les brins couchés vont loin ; ceux du milieu sont courts, vus par la pointe. Le vent les penche ensemble.
    const l = R * (0.98 - 0.55 * h) * alea.entre(0.72, 1) * (1 + 0.14 * Math.cos(a - vent)) * 0.88;
    const f = lame(axeCourbe(Math.cos(a) * d, Math.sin(a) * d, a, l, alea.entre(-0.8, 0.8), 6), R * alea.entre(0.075, 0.115), (t) => (0.65 + 0.35 * Math.sin(Math.PI * t)) * (1 - t ** 2.2));
    return { f, h, v: alea.entre(-0.14, 0.14) };
  });
  const tousBrins = fauchee ? faucher(poussees, fauchee, graine) : poussees;
  // Tiges fines portant un épi ou une petite fleur.
  const toutesTetes = def.epi || def.fleurs
    ? Array.from({ length: def.epi ? 13 : 11 }, (_, i) => {
        const a = i * 2.4 + 1 + alea.entre(-0.3, 0.3);
        const tige = axeCourbe(0, 0, a, R * alea.entre(0.42, 0.88), alea.entre(-0.5, 0.5), 5);
        const b = tige[5]!;
        const c = tige[4]!;
        const sens = Math.atan2(b.y - c.y, b.x - c.x);
        return { tige, b, epi: lame(axeCourbe(b.x, b.y, sens, R * 0.3, alea.entre(-0.4, 0.4), 4), R * 0.13, (t) => Math.sin(Math.PI * (0.2 + t * 0.75)), 5), v: alea.suivant(), w: alea.suivant() };
      })
    : [];
  const tetes = fauchee ? toutesTetes.filter((_, i) => hacher(graine, i, 92) > fauchee * 1.4) : toutesTetes;
  return [
    {
      couche: 'exterieurBas',
      dessiner(ctx, env) {
        const L = versLumiere(ctx);
        const etat = etatDe(env);
        const brins = etat ? tousBrins.map((b) => ({ ...b, f: reduireLame(b.f, taille(etat, b)) })) : tousBrins;
        const t = teintesDuMoment(teintes, env, graine);
        const encre = assombrir(t.creux, 0.6);
        ctx.save();
        ctx.lineJoin = ctx.lineCap = 'round';
        ombreContact(ctx, ovale(0, 0, R * 0.38, R * 0.38, graine), R * 0.35, 0.45 * (etat ? 1 - 0.6 * etat.h : 1));
        cernerLames(ctx, brins.map((b) => b.f), encre, TRAIT.fin * 1.1);
        for (const b of brins) {
          const k = 0.28 + 0.2 * face(b.f.angle, L) + 0.36 * b.h + b.v;
          peindreLame(ctx, b.f, ton(t, k + 0.16), ton(t, k - 0.12), alpha(encre, 0.8), TRAIT.detail * 0.8, L);
        }
        if (fauchee) peindreCoupe(ctx, brins, fauchee, R, graine, eclaircir(ton(t, 0.9), 0.4), encre);
        if (tetes.length) {
          for (const passe of [0, 1]) {
            ctx.beginPath();
            for (const q of tetes) q.tige.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
            ctx.strokeStyle = passe ? ton(t, 0.9) : encre;
            ctx.lineWidth = passe ? TRAIT.fin * 0.8 : TRAIT.fin * 1.9;
            ctx.stroke();
          }
          for (const q of tetes) {
            if (def.epi) {
              const c = varierDe(def.epi, q.v, q.w, 0.1);
              peindreLame(ctx, q.epi, eclaircir(c, 0.25), assombrir(c, 0.18), assombrir(c, 0.72), TRAIT.detail, L, assombrir(c, 0.4));
            } else {
              const c = def.fleurs![Math.floor(q.v * def.fleurs!.length)]!;
              const p = auMoment({ r: R * (0.05 + 0.02 * q.w) }, etat, [0.8, 1, 0.3, 0], q.w);
              if (p) fleurette(ctx, q.b.x, q.b.y, p.r, etat ? faner(c, etat) : c);
            }
          }
        }
        ctx.restore();
      },
      dessinerOmbre: (ctx, env) => ombreBrins(ctx, tousBrins, fiche.hauteur * 0.8, env),
    },
  ];
};

// ---------------------------------------------------------------- Roseaux

const ROSEAUX: readonly TeintesFeuillage[] = [
  { creux: '#1c4a3c', base: '#4b8f5a', clair: '#b4d88a' },
  { creux: '#38522c', base: '#7c9a4e', clair: '#d5dc92' },
];

export const roseaux: DessinPose = ({ fiche, graine, modele, teinte, fauchee = 0 }) => {
  const alea = creerAlea(graine + modele * 67);
  const R = fiche.rayon * alea.entre(0.93, 1.05);
  const teintes = varierTeintes(teinte ? teintesDepuis(teinte) : ROSEAUX[modele]!, graine, 0.08);
  // Plusieurs pieds en ligne sinueuse, comme au bord de l'eau : la touffe est plus longue que large.
  const pieds = [-0.28, -0.1, 0.1, 0.28].map((u) => ({ x: u * R, y: alea.entre(-0.14, 0.14) * R }));
  const poussees: Brin[] = Array.from({ length: 58 }, (_, i) => {
    const p = pieds[i % pieds.length]!;
    const h = i / 58;
    const a = i * 2.4 + alea.entre(-0.4, 0.4);
    const l = R * alea.entre(0.5, 0.72) * (1 - 0.35 * h) * (1 - 0.12 * Math.abs(Math.cos(a)));
    return { f: lame(axeCourbe(p.x, p.y, a, l, alea.entre(-0.35, 0.35), 5), R * alea.entre(0.06, 0.085), (t) => (1 - t ** 1.8) * 0.95 + 0.05), h, v: alea.entre(-0.14, 0.14) };
  });
  const tousBrins = fauchee ? faucher(poussees, fauchee, graine) : poussees;
  const toutesTetes = Array.from({ length: modele === 0 ? 9 : 8 }, (_, i) => {
    const p = pieds[i % pieds.length]!;
    const a = i * 2.4 + 0.6 + alea.entre(-0.3, 0.3);
    const tige = axeCourbe(p.x, p.y, a, R * alea.entre(0.16, 0.42), alea.entre(-0.2, 0.2), 4);
    const b = tige[4]!;
    const sens = a + alea.entre(-0.2, 0.2);
    return {
      tige, sens, b,
      l: R * alea.entre(0.24, 0.31),
      plumet: lame(axeCourbe(b.x, b.y, sens, R * 0.44, alea.entre(-0.7, 0.7), 5), R * 0.17, (t) => Math.sin(Math.PI * (0.16 + t * 0.8)) ** 0.8, 6),
      v: alea.suivant(), w: alea.suivant(),
    };
  });
  const tetes = fauchee ? toutesTetes.filter((_, i) => hacher(graine, i, 92) > fauchee * 1.4) : toutesTetes;
  return [
    {
      couche: 'exterieurBas',
      dessiner(ctx, env) {
        const L = versLumiere(ctx);
        const etat = etatDe(env);
        const brins = etat ? tousBrins.map((b) => ({ ...b, f: reduireLame(b.f, taille(etat, b)) })) : tousBrins;
        const t = teintesDuMoment(teintes, env, graine);
        const encre = assombrir(t.creux, 0.6);
        ctx.save();
        ctx.lineJoin = ctx.lineCap = 'round';
        ombreContact(ctx, ovale(0, 0, R * 0.55, R * 0.28, graine), R * 0.3, 0.45 * (etat ? 1 - 0.6 * etat.h : 1));
        cernerLames(ctx, brins.map((b) => b.f), encre, TRAIT.fin * 1.1);
        for (const b of brins) {
          const k = 0.26 + 0.2 * face(b.f.angle, L) + 0.36 * b.h + b.v;
          peindreLame(ctx, b.f, ton(t, k + 0.17), ton(t, k - 0.12), alpha(encre, 0.8), TRAIT.detail * 0.8, L);
        }
        if (fauchee) peindreCoupe(ctx, brins, fauchee, R, graine, eclaircir(ton(t, 0.9), 0.4), encre);
        for (const passe of [0, 1]) {
          ctx.beginPath();
          for (const q of tetes) q.tige.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
          ctx.strokeStyle = passe ? ton(t, 0.85) : encre;
          ctx.lineWidth = passe ? TRAIT.fin : TRAIT.fin * 2.2;
          ctx.stroke();
        }
        for (const q of tetes) {
          if (modele === 1) {
            const c = varierDe('#cbb08c', q.v, q.w, 0.1);
            peindreLame(ctx, q.plumet, eclaircir(c, 0.4), melanger(c, PALETTE.ombre, 0.25), assombrir(c, 0.7), TRAIT.fin * 0.8, L, assombrir(c, 0.35));
            continue;
          }
          // Massette : cylindre de velours brun, pointe sèche au bout.
          const c = varierDe('#7d4524', q.v, q.w, 0.12);
          const [ux, uy] = [Math.cos(q.sens), Math.sin(q.sens)];
          const trait = (de: number, a: number, ep: number, couleur: string, dx = 0, dy = 0): void => {
            ctx.beginPath();
            ctx.moveTo(q.b.x + ux * de + dx, q.b.y + uy * de + dy);
            ctx.lineTo(q.b.x + ux * a + dx, q.b.y + uy * a + dy);
            ctx.strokeStyle = couleur;
            ctx.lineWidth = ep;
            ctx.stroke();
          };
          const e = R * 0.09;
          trait(q.l, q.l * 1.45, TRAIT.fin * 1.8, encre);
          trait(q.l, q.l * 1.42, TRAIT.fin * 0.8, '#d8c78a');
          trait(e * 0.5, q.l, e + TRAIT.moyen * 1.1, PALETTE.encre);
          trait(e * 0.5, q.l, e, c);
          trait(e * 0.5, q.l * 0.95, e * 0.3, eclaircir(c, 0.32), L.x * e * 0.22, L.y * e * 0.22);
        }
        ctx.restore();
      },
      dessinerOmbre(ctx, env) {
        ombreVolume(ctx, ovale(0, 0, R * 0.42, R * 0.16, graine), fiche.hauteur * 0.35 * (1 - 0.75 * fauchee), env);
        ombreBrins(ctx, tousBrins, fiche.hauteur * 0.7, env);
      },
    },
  ];
};
