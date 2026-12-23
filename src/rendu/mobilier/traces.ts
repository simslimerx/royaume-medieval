import { type Alea, creerAlea, hacher } from '../alea';
import type { Env, Lumiere, ObjetScene, Vec } from '../contrat';
import { ajouter, contourEncre, polyligneEncre, remplir } from '../encre';
import { type Repere, type Troncon, repartir, troncons } from '../exterieur/parcours';
import { ovale, polygoneRegulier, rectangle } from '../formes';
import { lumiereFlamme } from '../lumieres';
import { allumage } from '../meubles/luminaires';
import { type Ctx, filet, moellon, rivet } from '../meubles/outils';
import { PALETTE, alpha, assombrir, eclaircir, melanger, varierDe } from '../palette';
import { biseau, bomber, ombreContact, ombreSuspendue, ombreVolume } from '../volume';
import { bloc, bosse, corde, herbes, lanterne, ombreEntre, tige } from './outils';
import type { DemandeTrace, DessinTrace } from './registre';

/** Tout ce qui se tend ou se plante le long d'une ligne tracée au doigt. */

/** Paires de poteaux voisins (la dernière referme la boucle). */
function paires(poteaux: readonly Repere[], ferme: boolean): [Repere, Repere][] {
  const res: [Repere, Repere][] = [];
  poteaux.forEach((p, i) => {
    const q = poteaux[i + 1] ?? (ferme ? poteaux[0] : undefined);
    if (q) res.push([p, q]);
  });
  return res;
}

// ---------------------------------------------------------------- Cordes tendues

/** Corde qui pend un peu entre deux poteaux : vue du dessus, le vent la déporte vers le bas de l'écran. */
interface Portee {
  longueur: number;
  corde: Vec[];
  en(t: number): Repere;
}

function tendre(a: Vec, b: Vec, graine: number): Portee {
  const longueur = Math.hypot(b.x - a.x, b.y - a.y);
  const f = longueur * (0.035 + 0.03 * hacher(graine, a.x, a.y));
  const vent = { x: f * 0.45, y: f };
  const p = (t: number): Vec => {
    const k = 4 * t * (1 - t);
    return { x: a.x + (b.x - a.x) * t + vent.x * k, y: a.y + (b.y - a.y) * t + vent.y * k };
  };
  const en = (t: number): Repere => {
    const [u, v] = [p(Math.max(0, t - 0.02)), p(Math.min(1, t + 0.02))];
    return { ...p(t), angle: Math.atan2(v.y - u.y, v.x - u.x) };
  };
  return { longueur, corde: Array.from({ length: 13 }, (_, i) => p(i / 12)), en };
}

/** Mât de fête : cailloux au pied, tête tournée, boule dorée ou crochet. */
function mats(d: DemandeTrace, alea: Alea, poteaux: readonly Repere[], bague: string): { bas: ObjetScene; tetes: (ctx: Ctx) => void } {
  const bois = varierDe(PALETTE.bois, alea.suivant(), alea.suivant(), 0.12);
  const H = d.fiche.hauteur;
  return {
    bas: {
      couche: 'exterieurBas',
      dessiner(ctx) {
        for (const p of poteaux) {
          const g = d.graine + Math.round(p.x * 31 + p.y * 17);
          const rond = ovale(p.x, p.y, 0.17, 0.16, g, 0.05);
          ombreContact(ctx, rond, 0.12, 0.4);
          herbes(ctx, rond, g, 0.7);
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * 6.283 + hacher(g, i) * 0.5;
            moellon(ctx, ovale(p.x + Math.cos(a) * 0.125, p.y + Math.sin(a) * 0.12, 0.07, 0.05, g + i, 0.12, a + 1.57, 10), PALETTE.pierre, g + i, { rond: true, ep: 0.02 });
          }
        }
      },
      dessinerOmbre(ctx, env) {
        for (const p of poteaux) ombreVolume(ctx, ovale(p.x, p.y, 0.055, 0.055, 1, 0, 0, 10), H, env);
      },
    },
    tetes(ctx) {
      poteaux.forEach((p, i) => {
        const g = d.graine + i;
        bosse(ctx, ovale(p.x, p.y, 0.1, 0.1, g, 0.03, 0, 20), eclaircir(bois, 0.12), g, { ep: 0.028, volume: 0.6 });
        filet(ctx, ovale(p.x, p.y, 0.075, 0.075, 1, 0, 0, 20), bague, 0.024, true);
        bosse(ctx, ovale(p.x, p.y, 0.045, 0.045, g, 0.02, 0, 16), PALETTE.or, g, { ep: 0.018, volume: 0.75, ombre: 0.02 });
      });
    },
  };
}

const COULEURS_FANIONS = [
  ['#c23a2e', '#e8b23a', '#3f7fa6', '#f1e6c8', '#4f8f56', '#d97a34'],
  ['#b5352c', '#f3e8cc'],
  ['#3a5f9a', '#e9b843'],
] as const;

export const fanions: DessinTrace = (d) => {
  const { fiche, trace, graine, modele, ferme } = d;
  const alea = creerAlea(graine + modele * 53);
  const poteaux = repartir(troncons(trace, ferme), fiche.ecartPoteaux ?? 3, ferme);
  const H = fiche.hauteur;
  const portees = paires(poteaux, ferme).map(([a, b]) => tendre(a, b, graine));
  const teintes = COULEURS_FANIONS[modele]!;
  const [pas, base, long] = ([[0.27, 0.23, 0.29], [0.31, 0.22, 0.31], [0.24, 0.17, 0.4]] as const)[modele]!;
  let rang = Math.floor(alea.suivant() * teintes.length);
  const drapeaux = portees.flatMap((q) => {
    const n = Math.max(1, Math.floor((q.longueur - 0.24) / pas));
    return Array.from({ length: n }, (_, i) => {
      const c = q.en((0.12 + ((q.longueur - 0.24) * (i + 0.5)) / n) / q.longueur);
      // Tous tombent du même côté, celui du bas de l'écran.
      const sens = Math.cos(c.angle) >= 0 ? 1 : -1;
      const u = { x: Math.cos(c.angle), y: Math.sin(c.angle) };
      const v = { x: -u.y * sens, y: u.x * sens };
      const w = alea.entre(-0.07, 0.07);
      const L = long * alea.entre(0.9, 1.06);
      const p = (a: number, b: number): Vec => ({ x: c.x + u.x * (a * base + w * b) + v.x * b * L, y: c.y + u.y * (a * base + w * b) + v.y * b * L });
      const m = alea.entre(-0.06, 0.06);
      const forme =
        modele === 0
          ? [p(-0.5, 0), p(0.5, 0), p(0.27 + m, 0.52), p(0, 1), p(-0.27 + m, 0.52)]
          : modele === 1
            ? [p(-0.5, 0), p(0.5, 0), p(0.48 + m, 0.5), p(0.46, 1), p(0, 0.68), p(-0.46, 1), p(-0.48 + m, 0.5)]
            : [p(-0.5, 0), p(0.5, 0), p(0.36 + m * 2, 0.4), p(0.02 - m * 2, 1), p(-0.3 + m * 2, 0.45)];
      return { forme, c: varierDe(teintes[rang++ % teintes.length]!, alea.suivant(), alea.suivant(), 0.07), pli: [p(0.12 + m, 0.12), p(0.04 + m, 0.62)], ourlet: [p(-0.44, 0.1), p(0.44, 0.1)], rayure: [p(-0.42, 0.3), p(0.42, 0.3)], g: alea.entre(1, 999) };
    });
  });
  const mat = mats(d, alea, poteaux, teintes[0]);
  return [
    mat.bas,
    {
      couche: 'exterieurHaut',
      dessiner(ctx) {
        for (const q of drapeaux) {
          remplir(ctx, q.forme, q.c);
          biseau(ctx, q.forme, 0.035, 0.8);
          filet(ctx, q.pli, alpha(PALETTE.fondOmbre, 0.25), 0.03);
          if (modele === 1) filet(ctx, q.rayure, alpha(PALETTE.or, 0.9), 0.022);
          filet(ctx, q.ourlet, alpha(assombrir(q.c, 0.5), 0.6), 0.012);
          contourEncre(ctx, q.forme, { ep: 0.022, graine: q.g });
        }
        for (const q of portees) corde(ctx, q.corde, 0.02, '#d8bd86');
        mat.tetes(ctx);
      },
      dessinerOmbre(ctx, env) {
        for (const q of drapeaux) ombreSuspendue(ctx, q.forme, H * 0.93, env);
        for (const q of portees) ombreCorde(ctx, q.corde, H * 0.95, env);
      },
    },
  ];
};

function ombreCorde(ctx: Ctx, pts: readonly Vec[], h: number, env: Env): void {
  ctx.beginPath();
  ajouter(ctx, pts.map((p) => ({ x: p.x + env.ombre.dx * h, y: p.y + env.ombre.dy * h })), false);
  ctx.lineWidth = 0.035;
  ctx.stroke();
}

// ---------------------------------------------------------------- Guirlande

const PAPIERS = ['#d9503a', '#eab344', '#f0e2bc', '#5f9d84', '#d97f3c'] as const;

/** Lampion plissé vu du dessus : côtes, cercle d'ouverture, lueur au centre. */
function lampion(ctx: Ctx, env: Env, x: number, y: number, r: number, teinte: string, graine: number): void {
  const f = allumage(env);
  const forme = Array.from({ length: 40 }, (_, i) => {
    const a = (i / 40) * 6.283;
    const d = r * (0.93 + 0.07 * Math.abs(Math.cos(a * 5)));
    return { x: x + Math.cos(a) * d, y: y + Math.sin(a) * d };
  });
  ombreContact(ctx, forme, 0.04, 0.4 * (1 - f));
  remplir(ctx, forme, melanger(teinte, '#ffd98c', f * 0.55));
  if (f > 0.02) for (const k of [0.8, 0.6, 0.42]) remplir(ctx, ovale(x, y, r * k, r * k, 1, 0, 0, 22), alpha('#fff2c0', 0.3 * f));
  bomber(ctx, forme, 0.55 * (1 - f * 0.75));
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * 6.283 + 0.314;
    filet(ctx, [{ x: x + Math.cos(a) * r * 0.36, y: y + Math.sin(a) * r * 0.36 }, { x: x + Math.cos(a) * r * 0.92, y: y + Math.sin(a) * r * 0.92 }], alpha(assombrir(teinte, 0.55), 0.6), 0.011);
  }
  contourEncre(ctx, forme, { ep: 0.026, graine });
  const col = ovale(x, y, r * 0.33, r * 0.33, graine, 0.02, 0, 16);
  remplir(ctx, col, melanger('#4b3226', '#fff3c4', f));
  filet(ctx, col, PALETTE.encre, 0.016, true);
  filet(ctx, [{ x: x - r * 0.33, y }, { x: x + r * 0.33, y }], PALETTE.encre, 0.012);
}

export const guirlandeLanternes: DessinTrace = (d) => {
  const { fiche, trace, graine, modele, ferme } = d;
  const alea = creerAlea(graine + modele * 59);
  const poteaux = repartir(troncons(trace, ferme), fiche.ecartPoteaux ?? 3, ferme);
  const H = fiche.hauteur;
  const portees = paires(poteaux, ferme).map(([a, b]) => tendre(a, b, graine));
  let rang = Math.floor(alea.suivant() * PAPIERS.length);
  const lampes = portees.flatMap((q) => {
    const n = Math.max(1, Math.round(q.longueur / 1.05) - 1);
    return Array.from({ length: n }, (_, i) => ({ ...q.en((i + 1) / (n + 1)), r: (modele ? 0.135 : 0.16) * alea.entre(0.92, 1.08), c: varierDe(PAPIERS[rang++ % PAPIERS.length]!, alea.suivant(), alea.suivant(), 0.08), tour: alea.entre(0, 1.5), g: alea.entre(1, 999) }));
  });
  const cuivre = varierDe(PALETTE.cuivre, alea.suivant(), alea.suivant(), 0.1);
  const mat = mats(d, alea, poteaux, modele ? cuivre : '#c23a2e');
  const rayon = fiche.lumiere!.rayon;
  return [
    mat.bas,
    {
      couche: 'exterieurHaut',
      dessiner(ctx, env) {
        for (const q of portees) corde(ctx, q.corde, 0.022, modele ? '#8a6a4a' : '#d8bd86');
        for (const q of lampes) {
          if (modele) lanterne(ctx, env, q.x, q.y, q.r, 6, q.tour, cuivre, Math.round(q.g));
          else lampion(ctx, env, q.x, q.y, q.r, q.c, q.g);
        }
        mat.tetes(ctx);
      },
      dessinerOmbre(ctx, env) {
        for (const q of portees) ombreCorde(ctx, q.corde, H * 0.95, env);
        for (const q of lampes) ombreEntre(ctx, ovale(q.x, q.y, q.r * 0.9, q.r * 0.9, 1, 0, 0, 14), H * 0.8, H * 0.9, env);
      },
      lumieres: (): Lumiere[] => lampes.map((q) => lumiereFlamme(q.x, q.y, rayon, 0.62)),
    },
  ];
};

// ---------------------------------------------------------------- Palissade

export const palissade: DessinTrace = ({ fiche, trace, graine, modele, ferme }) => {
  const alea = creerAlea(graine + modele * 41);
  const lignes = troncons(trace, ferme);
  const W = fiche.largeur;
  const H = fiche.hauteur;
  const bois = varierDe(modele ? '#b98550' : '#a87345', alea.suivant(), alea.suivant(), 0.12);
  const pieux: { forme: Vec[]; pointe: Vec; c: string; g: number; h: number }[] = [];
  const lisses: Vec[][] = [];
  lignes.forEach((t: Troncon, k) => {
    const pas = W * (modele ? 0.78 : 0.76);
    const n = Math.max(1, Math.round(t.longueur / pas));
    const fin = k === lignes.length - 1 && !ferme ? n : n - 1;
    for (let i = 0; i <= fin; i++) {
      const s = (t.longueur * i) / n;
      const p = t.point(s, alea.entre(-0.02, 0.02));
      const a = t.angle(s);
      const r = (t.longueur / n) * 0.53 * alea.entre(0.92, 1.1);
      const forme = modele ? rectangle(p.x, p.y, r * 1.92, W * (i % 2 ? 0.62 : 0.8), a + alea.entre(-0.07, 0.07)) : ovale(p.x, p.y, r, r * alea.entre(0.97, 1.12), graine + i + k * 50, 0.04, a, 18);
      pieux.push({ forme, pointe: { x: p.x + alea.entre(-0.025, 0.025), y: p.y + alea.entre(-0.025, 0.025) }, c: varierDe(bois, alea.suivant(), alea.suivant(), 0.17), g: alea.entre(1, 999), h: H * alea.entre(0.9, 1.07) });
    }
    const m = Math.max(1, Math.round(t.longueur / 0.3));
    lisses.push(Array.from({ length: m + 1 }, (_, i) => t.point((t.longueur * i) / m, W * 0.46)));
  });
  const ligatures = lignes.flatMap((t) => {
    const n = Math.max(1, Math.round(t.longueur / 0.95));
    return Array.from({ length: n }, (_, i) => {
      const u = ((i + 0.5) / n) * t.longueur;
      return { ...t.point(u, W * 0.42), a: t.angle(u) };
    });
  });
  return [
    {
      couche: 'exterieurBas',
      dessiner(ctx) {
        for (const q of lisses) ombreContact(ctx, [...q, ...[...q].reverse()], W * 0.75, 0.38);
        lignes.forEach((t, i) => {
          const n = Math.max(1, Math.round(t.longueur / 0.4));
          const bord = [-1, 1].flatMap((s) => Array.from({ length: n + 1 }, (_, j) => t.point((t.longueur * (s < 0 ? j : n - j)) / n, s * W * 0.45)));
          herbes(ctx, bord, graine + i, 0.4);
        });
        // Lisse arrière qui tient les pieux, nouée de place en place.
        for (const q of lisses) {
          polyligneEncre(ctx, q, { ep: W * 0.36, graine });
          polyligneEncre(ctx, q, { ep: W * 0.24, graine, couleur: eclaircir(bois, 0.12), tremblement: 0.01 });
          polyligneEncre(ctx, q.map((p) => ({ x: p.x - 0.01, y: p.y - 0.016 })), { ep: W * 0.06, graine, couleur: alpha(PALETTE.jour, 0.5), tremblement: 0 });
        }
        for (const q of pieux) {
          ombreContact(ctx, q.forme, 0.035, 0.4);
          remplir(ctx, q.forme, modele ? eclaircir(q.c, 0.1) : q.c);
          biseau(ctx, q.forme, W * 0.1, 0.75);
          // Pans taillés à la hache, plus clairs vers la pointe.
          const nb = q.forme.length;
          const cote = modele ? 1 : 3;
          const ame = q.forme.map((p) => ({ x: q.pointe.x + (p.x - q.pointe.x) * 0.5, y: q.pointe.y + (p.y - q.pointe.y) * 0.5 }));
          remplir(ctx, ame, eclaircir(q.c, 0.28));
          biseau(ctx, ame, W * 0.09, 0.8);
          for (let i = 0; i < nb; i += cote) filet(ctx, [q.pointe, { x: q.pointe.x + (q.forme[i]!.x - q.pointe.x) * (modele ? 0.98 : 0.74), y: q.pointe.y + (q.forme[i]!.y - q.pointe.y) * (modele ? 0.98 : 0.74) }], alpha(PALETTE.encre, 0.45), 0.011);
          remplir(ctx, ovale(q.pointe.x, q.pointe.y, 0.018, 0.016, 1, 0, 0, 8), eclaircir(q.c, 0.75));
          contourEncre(ctx, q.forme, { ep: 0.032, graine: q.g });
        }
        for (const q of ligatures) {
          const [c, s] = [Math.cos(q.a), Math.sin(q.a)];
          for (const u of [-0.024, 0.024]) corde(ctx, [{ x: q.x + c * u - s * -0.06, y: q.y + s * u + c * -0.06 }, { x: q.x + c * u - s * 0.075, y: q.y + s * u + c * 0.075 }], 0.024);
        }
      },
      dessinerOmbre(ctx, env) {
        for (const q of pieux) ombreVolume(ctx, q.forme, q.h, env);
      },
    },
  ];
};

// ---------------------------------------------------------------- Clôture tressée

export const clotureTressee: DessinTrace = ({ fiche, trace, graine, modele, ferme }) => {
  const alea = creerAlea(graine + modele * 47);
  const lignes = troncons(trace, ferme);
  const W = fiche.largeur;
  const H = fiche.hauteur;
  const ecart = (fiche.ecartPoteaux ?? 0.5) * (modele ? 0.8 : 1);
  const osier = varierDe(modele ? '#c39a5c' : '#97683f', alea.suivant(), alea.suivant(), 0.12);
  const brinsTresses: { pts: Vec[]; c: string; ep: number; g: number; dessus: boolean }[] = [];
  const pieux: (Repere & { r: number; c: string; g: number })[] = [];
  const bouts: { a: Vec; b: Vec }[] = [];
  lignes.forEach((t, k) => {
    const n = Math.max(1, Math.round(t.longueur / ecart));
    const e = t.longueur / n;
    const amp = W * 0.3;
    // Quatre branches : deux passent à gauche d'un pieu quand les deux autres passent à droite.
    for (const [phase, dec, ton] of [[1, -0.055, 0.28], [-1, 0.055, 0.2], [1, 0.045, 0], [-1, -0.045, -0.12]] as const) {
      const m = Math.max(4, Math.round(t.longueur / (e / 7)));
      const derive = alea.entre(0, 9);
      const c = varierDe(osier, alea.suivant(), alea.suivant(), 0.12);
      brinsTresses.push({
        pts: Array.from({ length: m + 1 }, (_, i) => {
          const s = (t.longueur * i) / m;
          return t.point(s, Math.cos((s / e) * Math.PI) * amp * phase + dec + (hacher(Math.floor(s / e), derive, graine) - 0.5) * 0.02);
        }),
        c: ton >= 0 ? assombrir(c, ton) : eclaircir(c, -ton * 1.6),
        ep: W * (modele ? 0.17 : 0.2),
        g: alea.entre(1, 999),
        dessus: ton <= 0,
      });
    }
    const fin = k === lignes.length - 1 && !ferme ? n : n - 1;
    for (let i = 0; i <= fin; i++) {
      const s = t.longueur * (i / n);
      pieux.push({ ...t.point(s), angle: t.angle(s), r: W * alea.entre(0.25, 0.3), c: varierDe(modele ? '#8a5c39' : '#a97a4c', alea.suivant(), alea.suivant(), 0.14), g: alea.entre(1, 999) });
      // Bouts de branches qui dépassent du tressage.
      if (alea.chance(modele ? 0.25 : 0.55)) {
        const cote = alea.chance(0.5) ? 1 : -1;
        const s1 = Math.min(t.longueur, s + e * alea.entre(0.3, 0.7));
        bouts.push({ a: t.point(s1, cote * W * 0.3), b: t.point(Math.min(t.longueur, s1 + alea.entre(0.08, 0.16)), cote * W * alea.entre(0.6, 0.85)) });
      }
    }
  });
  const peindre = (ctx: Ctx, q: (typeof brinsTresses)[number]): void => {
    polyligneEncre(ctx, q.pts, { ep: q.ep + 0.034, graine: q.g, tremblement: 0.006 });
    polyligneEncre(ctx, q.pts, { ep: q.ep, graine: q.g, couleur: q.c, tremblement: 0.006 });
    filet(ctx, q.pts.map((p) => ({ x: p.x - q.ep * 0.13, y: p.y - q.ep * 0.2 })), alpha(PALETTE.jour, 0.45), q.ep * 0.2);
    filet(ctx, q.pts.map((p) => ({ x: p.x + q.ep * 0.18, y: p.y + q.ep * 0.24 })), alpha(PALETTE.fondOmbre, 0.35), q.ep * 0.2);
  };
  return [
    {
      couche: 'exterieurBas',
      dessiner(ctx) {
        for (const q of brinsTresses.filter((b) => b.dessus)) ombreContact(ctx, [...q.pts, ...[...q.pts].reverse()], W * 0.5, 0.3);
        lignes.forEach((t, i) => {
          const n = Math.max(1, Math.round(t.longueur / 0.35));
          herbes(ctx, [-1, 1].flatMap((s) => Array.from({ length: n + 1 }, (_, j) => t.point((t.longueur * (s < 0 ? j : n - j)) / n, s * W * 0.36))), graine + i, 0.4);
        });
        for (const { a, b } of bouts) {
          filet(ctx, [a, b], PALETTE.encre, 0.05);
          filet(ctx, [a, b], eclaircir(osier, 0.2), 0.024);
        }
        for (const q of brinsTresses) if (!q.dessus) peindre(ctx, q);
        for (const q of brinsTresses) if (q.dessus) peindre(ctx, q);
        for (const p of pieux) {
          const forme = ovale(p.x, p.y, p.r, p.r * 0.94, p.g, 0.06, p.angle, 16);
          bosse(ctx, forme, p.c, p.g, { ep: 0.03, volume: 0.6 });
          const coupe = ovale(p.x, p.y, p.r * 0.58, p.r * 0.54, p.g + 1, 0.08, p.angle, 12);
          remplir(ctx, coupe, eclaircir(p.c, 0.5));
          filet(ctx, coupe, alpha(PALETTE.encreDouce, 0.8), 0.01, true);
        }
      },
      dessinerOmbre(ctx, env) {
        // Clayonnage presque plein : une bande, dont dépassent les pieux.
        for (const t of lignes) {
          const n = Math.max(1, Math.round(t.longueur / 0.5));
          for (let i = 0; i < n; i++) {
            const [s0, s1] = [(t.longueur * i) / n, (t.longueur * (i + 1)) / n];
            ombreVolume(ctx, [t.point(s0, -W * 0.3), t.point(s1, -W * 0.3), t.point(s1, W * 0.3), t.point(s0, W * 0.3)], H * 0.85, env);
          }
        }
        for (const p of pieux) ombreVolume(ctx, ovale(p.x, p.y, p.r * 0.8, p.r * 0.8, 1, 0, 0, 10), H * 1.12, env);
      },
    },
  ];
};

// ---------------------------------------------------------------- Grille de fer

export const grilleFer: DessinTrace = ({ fiche, trace, graine, modele, ferme }) => {
  const alea = creerAlea(graine + modele * 67);
  const lignes = troncons(trace, ferme);
  const W = fiche.largeur;
  const H = fiche.hauteur;
  const pierre = eclaircir(varierDe(PALETTE.pierreClaire, alea.suivant(), alea.suivant(), 0.06), 0.06);
  const fer = varierDe('#3f3e48', alea.suivant(), alea.suivant(), 0.08);
  const piliers = repartir(lignes, fiche.ecartPoteaux ?? 2.6, ferme);
  const dalles: { forme: Vec[]; g: number }[] = [];
  const lisses: Vec[][] = [];
  const barreaux: (Repere & { grand: boolean })[] = [];
  for (const t of lignes) {
    const n = Math.max(1, Math.round(t.longueur / 0.62));
    const coupe = Array.from({ length: n + 1 }, (_, i) => (t.longueur * (i + (i && i < n ? alea.entre(-0.16, 0.16) : 0))) / n);
    for (let i = 0; i < n; i++) {
      const [a, b] = [coupe[i]! + 0.006, coupe[i + 1]! - 0.006];
      const l = W * 0.33;
      dalles.push({ forme: [t.point(a, -l), t.point((a + b) / 2, -l), t.point(b, -l), t.point(b, l), t.point((a + b) / 2, l), t.point(a, l)], g: Math.round(alea.entre(1, 9999)) });
    }
    const m = Math.max(1, Math.round(t.longueur / 0.25));
    lisses.push(Array.from({ length: m + 1 }, (_, i) => t.point((t.longueur * i) / m)));
    const nb = Math.max(1, Math.round(t.longueur / (modele ? 0.26 : 0.17)));
    for (let i = 0; i < nb; i++) {
      const s = (t.longueur * (i + 0.5)) / nb;
      const p = t.point(s);
      if (piliers.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < W * 0.66)) continue;
      barreaux.push({ ...p, angle: t.angle(s), grand: i % 2 === 0 });
    }
  }
  const cap = (p: Repere, k: number): Vec[] => (modele ? ovale(p.x, p.y, W * 0.66 * k, W * 0.66 * k, 3, 0.006, 0, 30) : rectangle(p.x, p.y, W * 1.25 * k, W * 1.25 * k, p.angle));
  return [
    {
      couche: 'exterieurBas',
      dessiner(ctx) {
        for (const q of dalles) ombreContact(ctx, q.forme, 0.13, 0.3);
        lignes.forEach((t, i) => {
          const n = Math.max(1, Math.round(t.longueur / 0.4));
          herbes(ctx, [-1, 1].flatMap((s) => Array.from({ length: n + 1 }, (_, j) => t.point((t.longueur * (s < 0 ? j : n - j)) / n, s * W * 0.38))), graine + i, 0.28);
        });
        for (const q of dalles) moellon(ctx, q.forme, pierre, q.g, { ep: 0.03 });
        // Ombre de la grille sur son muret, puis la lisse et les barreaux.
        for (const q of lisses) {
          filet(ctx, q.map((p) => ({ x: p.x + 0.035, y: p.y + 0.045 })), alpha(PALETTE.fondOmbre, 0.3), 0.075);
          tige(ctx, q, 0.055, fer, graine);
        }
        for (const p of barreaux) {
          const [c, s] = [Math.cos(p.angle), Math.sin(p.angle)];
          if (modele === 0) {
            // Fer de lance vu de haut : losange allongé en travers, pointe dorée.
            const k = p.grand ? 1 : 0.72;
            const f = ([[0.045, 0], [0, 0.125], [-0.045, 0], [0, -0.125]] as const).map(([u, v]) => ({ x: p.x + (c * u - s * v) * k, y: p.y + (s * u + c * v) * k }));
            remplir(ctx, f, p.grand ? PALETTE.or : eclaircir(fer, 0.22));
            biseau(ctx, f, 0.016, 1);
            contourEncre(ctx, f, { ep: 0.02, graine: p.x });
          } else {
            // Volutes en C, tournées tantôt d'un côté, tantôt de l'autre.
            const cote = p.grand ? 1 : -1;
            const arc = Array.from({ length: 11 }, (_, i) => {
              const a = -0.5 + (i / 10) * 4.2;
              const r = 0.105 * (1 - (i / 10) * 0.55);
              const [u, v] = [Math.cos(a) * r, cote * (0.06 + Math.sin(a) * r * 0.9)];
              return { x: p.x + c * u - s * v, y: p.y + s * u + c * v };
            });
            filet(ctx, arc, PALETTE.encre, 0.054);
            filet(ctx, arc, eclaircir(fer, 0.34), 0.024);
            rivet(ctx, p.x, p.y, 0.02, PALETTE.cuivre);
          }
        }
        piliers.forEach((p, i) => {
          const dehors = cap(p, 1);
          ombreContact(ctx, dehors, 0.09, 0.5);
          moellon(ctx, dehors, eclaircir(pierre, 0.05), graine + i * 3, { ep: 0.036 });
          const dedans = cap(p, 0.68);
          bloc(ctx, dedans, eclaircir(pierre, 0.25), graine + i, { ep: 0.022, biseau: 0.05, ombre: 0.03 });
          if (modele === 0) {
            for (let k = 0; k < 4; k++) filet(ctx, [dedans[k]!, { x: p.x, y: p.y }], alpha(PALETTE.encre, 0.65), 0.014);
            bosse(ctx, polygoneRegulier(p.x, p.y, 0.05, 4, p.angle), PALETTE.or, graine, { ep: 0.018, ombre: 0.02 });
          } else bosse(ctx, ovale(p.x, p.y, W * 0.27, W * 0.27, graine, 0.01, 0, 24), eclaircir(pierre, 0.35), graine + i, { ep: 0.026, volume: 0.75, ombre: 0.05 });
        });
      },
      dessinerOmbre(ctx, env) {
        for (const q of dalles) ombreVolume(ctx, q.forme, 0.45, env);
        for (const p of piliers) ombreVolume(ctx, cap(p, 0.92), H * 0.95, env);
        // La grille laisse passer le jour entre ses barreaux.
        for (const p of barreaux) ombreVolume(ctx, rectangle(p.x, p.y, 0.035, 0.035, p.angle), H * (p.grand ? 1 : 0.92), env);
        for (const q of lisses) for (const h of [0.86, 0.5]) ombreCorde(ctx, q, H * h, env);
      },
    },
  ];
};
