import { hacher } from '../alea';
import type { ObjetScene, Vec } from '../contrat';
import { contourEncre, ligneEncre, polyligneEncre, remplir, tracer } from '../encre';
import { HERBACE, PERSISTANT, type TeintesFeuillage } from '../exterieur/feuillage';
import { neigeSur } from '../exterieur/neige';
import { type Lame, axeCourbe, contourLame, lame, peindreLame, teintesDuMoment } from '../exterieur/pinceaux';
import { etatDe } from '../exterieur/saisons';
import { contourDentele, ovale, rectangleArrondi } from '../formes';
import { lumiereFlamme } from '../lumieres';
import { braises, buche, chaudron, flammes } from '../meubles/feux';
import { filet, moellon } from '../meubles/outils';
import { tacheDeSol } from '../nature/outils';
import { PALETTE, alpha, assombrir, eclaircir, melanger, varierDe } from '../palette';
import { ombreContact, ombreInterne, ombreVolume, versLumiere } from '../volume';
import { borner, brinsCouches, ligature, objet, part, perche, semis, v } from './outils';

/** L'abri de fortune (`hutte_branches`) et le feu de camp : le premier soir du paysan. */

/** Emprise de la hutte : 2,1 m sur 2,4 m, entrée vers +y. */
const HUTTE = { demi: 1.02, fond: -1.12, avant: 1.0, haut: 1.35 };
/** Demi-largeur au sol, plus étroite au fond. */
const large = (t: number): number => HUTTE.demi * (0.62 + 0.38 * Math.sqrt(Math.min(1, t * 1.7)));
const yDe = (t: number): number => HUTTE.fond + (HUTTE.avant - HUTTE.fond) * t;

const FEUILLES: readonly TeintesFeuillage[] = [
  { creux: '#24401f', base: '#4f8034', clair: '#9fbe58' },
  { creux: '#33401f', base: '#6e8238', clair: '#b5bb62' },
  { creux: '#41301c', base: '#8a6a3a', clair: '#c39c5c' },
];

/** Branches de sapin : elles restent vertes l'hiver, quelques-unes roussissent en séchant. */
const SAPIN: readonly TeintesFeuillage[] = [
  { creux: '#16302b', base: '#2f6048', clair: '#7ba673' },
  { creux: '#1d3a30', base: '#3f7350', clair: '#93b87a' },
  { creux: '#3a2f1c', base: '#77693a', clair: '#b3a35e' },
];

export interface OptionsHutte {
  /** Couverture, comme dans la fiche `hutte_branches` : 0 = fougères et feuillage (défaut), 1 = branches de sapin. */
  modele?: number;
  /** 1 = toit fermé (défaut), 0 = on voit la litière. */
  opaciteToit?: number;
  /** Avancement du chantier, 0..1 (défaut 1) : perches, puis branchages. */
  avancement?: number;
}

/** Hutte de branches, centrée sur (0, 0), entrée vers +y. */
export function creerHutte(graine: number, o: OptionsHutte = {}): ObjetScene[] {
  const k = borner(o.avancement ?? 1);
  const sapin = o.modele === 1;
  /** Une branche de sapin est plus étroite et finit en pointe. */
  const fin = sapin ? 0.68 : 1;
  const perches = part(0.05, 0.5, k);
  const couvert = part(0.45, 1, k);
  const opacite = borner(o.opaciteToit ?? 1);
  const sol = contourDentele([...Array.from({ length: 9 }, (_, i) => ({ x: large(i / 8), y: yDe(i / 8) })), ...Array.from({ length: 9 }, (_, i) => ({ x: -large(1 - i / 8), y: yDe(1 - i / 8) }))], 0.05, graine, 0.2);
  const n = 10;
  const chevrons = Array.from({ length: n * 2 }, (_, i) => {
    const s = i % 2 ? 1 : -1;
    const t = (Math.floor(i / 2) + 0.3 + 0.4 * hacher(graine, i, 1)) / n;
    const y = yDe(t);
    return { rang: i / (n * 2), s, pts: v([-s * (0.1 + 0.12 * hacher(graine, i, 2)), y + 0.02], [s * large(t) * 0.55, y + (hacher(graine, i, 3) - 0.5) * 0.1], [s * (large(t) + 0.06), y + (hacher(graine, i, 4) - 0.5) * 0.18]), ep: 0.05 + 0.025 * hacher(graine, i, 5) };
  });
  // Rameaux feuillus et fougères, posés du bas vers le faîte comme des tuiles.
  const palmes: { l: Lame; teinte: number; rang: number }[] = [];
  const rangs = 5;
  for (let r = 0; r < rangs; r++) {
    const u = 1.04 - r / rangs;
    const nb = 15 - Math.floor(r / 2);
    for (let i = 0; i < nb; i++) {
      for (const s of [-1, 1]) {
        const g = hacher(graine, r * 40 + i, s, 6);
        const t = (i + 0.5 + (g - 0.5) * 0.8) / nb;
        const x = s * large(t) * u * 0.66;
        const a = (s > 0 ? 0 : Math.PI) + (g - 0.5) * 0.8 + s * (0.5 - t) * -0.5;
        const l = 0.5 + 0.22 * hacher(graine, i, r, s);
        palmes.push({ rang: (r + g * 0.8) / rangs, teinte: Math.floor(hacher(graine, i, r, s + 5) * 3), l: lame(axeCourbe(x - Math.cos(a) * l * 0.35, yDe(t) - Math.sin(a) * l * 0.35, a, l, (g - 0.5) * 1.1, 5), (0.2 + 0.08 * g) * fin, (q) => (q < 0.2 ? 0.4 + q * 3 : 1) * (1 - q) ** (sapin ? 0.8 : 0.55), 5) });
      }
    }
  }
  // Le fond : un bouquet qui ferme le petit côté.
  for (let i = 0; i < 9; i++) {
    const a = -Math.PI / 2 + ((i - 4) / 4) * 1.15;
    palmes.push({ rang: 0.1 + i * 0.03, teinte: i % 3, l: lame(axeCourbe(Math.cos(a) * 0.3, HUTTE.fond + 0.3, a, 0.52, (hacher(graine, i, 8) - 0.5) * 0.8, 5), 0.22 * fin, (q) => (1 - q) ** 0.55, 5) });
  }
  const faite = v([0.02, HUTTE.fond - 0.2], [-0.02, 0], [0.03, HUTTE.avant + 0.24]);
  const bas = objet('exterieurBas', (ctx, env) => {
    tacheDeSol(ctx, ovale(0, 0.15, HUTTE.demi + 0.75, 1.75, graine, 0.08), '#8b7348', graine, 0.6, env.climat);
    remplir(ctx, sol, k > 0.4 ? '#7d6238' : '#6b5134');
    // Litière de fougères sèches et de feuilles, une couverture roulée au bout.
    ctx.save();
    tracer(ctx, sol);
    ctx.clip();
    if (k > 0.4) {
      brinsCouches(ctx, semis(620, 2, 2.1, graine, 0, -0.05), 0.26, 1.5, 1, '#b08a45', graine, 0.022);
      brinsCouches(ctx, semis(230, 1.8, 2, graine + 3, 0, -0.05), 0.22, 1.5, 1.2, '#7f8d46', graine + 3, 0.02);
      const couverture = contourDentele(v([-0.5, -0.46], [0.46, -0.52], [0.52, 0.55], [-0.46, 0.62]), 0.035, graine, 0.16);
      ombreContact(ctx, couverture, 0.09, 0.45);
      remplir(ctx, couverture, '#8c6a55');
      for (const y of [-0.3, 0.3]) filet(ctx, v([-0.4, y], [0.42, y - 0.05]), alpha('#d9c49a', 0.85), 0.045);
      for (const [x, d] of [[-0.18, 0.05], [0.14, -0.04]] as const) polyligneEncre(ctx, v([x, -0.45], [x + d, 0], [x - d, 0.4]), { ep: 0.018, graine, couleur: alpha(PALETTE.encre, 0.45), effile: true });
      contourEncre(ctx, couverture, { ep: 0.03, graine });
      const oreiller = ovale(0, -0.68, 0.3, 0.15, graine, 0.05);
      ombreContact(ctx, oreiller, 0.05, 0.4);
      remplir(ctx, oreiller, '#cbb284');
      contourEncre(ctx, oreiller, { ep: 0.026, graine });
    }
    ombreInterne(ctx, sol, 0.3, 0.5);
    ctx.restore();
    contourEncre(ctx, sol, { ep: 0.035, graine });
    chevrons.forEach((c, i) => {
      const p = c.pts[2]!;
      if (c.rang >= perches && opacite < 1) return;
      if (c.rang < perches) {
        const f = ovale(p.x, p.y, 0.045, 0.045, graine + i, 0.08, 0, 9);
        remplir(ctx, f, '#a98455');
        contourEncre(ctx, f, { ep: 0.018, graine: i });
      }
    });
  }, { emprise: 1.9, graine, neige: { epargne: () => (couvert > 0.6 ? [{ forme: sol, part: 0.12 }] : []) } });

  const toit: ObjetScene = {
    couche: 'exterieurHaut',
    opacite,
    dessiner(ctx, env) {
      const L = versLumiere(ctx);
      const s = etatDe(env);
      // L'entrée : un trou noir entre les deux pentes.
      if (couvert > 0.3) {
        const porte = v([-0.4, HUTTE.avant + 0.02], [-0.02, HUTTE.avant - 0.62], [0.4, HUTTE.avant + 0.02], [0.3, HUTTE.avant + 0.1], [-0.3, HUTTE.avant + 0.1]);
        remplir(ctx, porte, alpha('#1a1016', 0.86 * couvert));
      }
      for (const [i, c] of chevrons.entries()) if (c.rang < perches) perche(ctx, c.pts, c.ep, varierDe('#8a6640', hacher(graine, i, 11), hacher(graine, i, 12), 0.18));
      const tons = (sapin ? SAPIN : FEUILLES).map((t) => teintesDuMoment(t, env, graine, sapin ? PERSISTANT : HERBACE));
      const visibles = palmes.filter((p) => p.rang < couvert * 1.02);
      for (const p of visibles) {
        const t = tons[p.teinte]!;
        filet(ctx, contourLame(p.l).map((q) => ({ x: q.x - L.x * 0.035, y: q.y - L.y * 0.035 })), alpha(PALETTE.fondOmbre, 0.3), 0.05, true);
        const jour = Math.cos(p.l.angle) * L.x + Math.sin(p.l.angle) * L.y;
        const v0 = hacher(graine, p.rang, 13) * 0.3;
        peindreLame(ctx, p.l, melanger(t.base, t.clair, borner(0.25 + 0.35 * jour + v0)), melanger(t.creux, t.base, borner(0.55 + 0.25 * jour)), assombrir(t.creux, 0.5), 0.016, L, alpha(assombrir(t.creux, 0.2), 0.6));
      }
      if (s && s.neige > 0.004) neigeSur(ctx, visibles.map((p) => contourLame(p.l)), s.neige * 0.78, env.nuit, { graine, taille: 0.6 });
      if (perches > 0.02) perche(ctx, faite, 0.085, '#7c5936');
      if (couvert >= 0.99) {
        // Grosses branches jetées par-dessus, pour que le vent n'emporte rien.
        for (const [i, [y, d]] of ([[-0.7, 0.3], [0.1, 0.26]] as const).entries()) {
          perche(ctx, v([-large(0.5) * 0.78, y + d], [0, y - 0.03], [large(0.5) * 0.74, y + d * 0.8]), 0.045, varierDe('#77593a', hacher(graine, i, 14), 0.5, 0.14));
          ligature(ctx, 0, y - 0.03, 0.05);
        }
      }
      if (perches > 0.2) for (const y of [HUTTE.fond - 0.05, HUTTE.avant + 0.06]) ligature(ctx, 0, y, 0.055);
    },
    dessinerOmbre(ctx, env) {
      // Deux pentes : la base au sol, le faîte en haut. Elles se chevauchent un peu : sans quoi un fil clair les sépare.
      const { dx, dy } = env.ombre;
      const h = HUTTE.haut * Math.max(0.25, couvert);
      const en = (x: number, y: number, z: number): Vec => ({ x: x + dx * z, y: y + dy * z });
      if (couvert < 0.15) {
        for (const c of chevrons) if (c.rang < perches) {
          const [a, b] = [c.pts[0]!, c.pts[2]!];
          tracer(ctx, [en(b.x, b.y - 0.03, 0), en(a.x, a.y - 0.03, HUTTE.haut), en(a.x, a.y + 0.03, HUTTE.haut), en(b.x, b.y + 0.03, 0)]);
          ctx.fill();
        }
        return;
      }
      for (const s of [-1, 1]) {
        tracer(ctx, [en(s * large(0.05), HUTTE.fond, 0), en(s * large(1), HUTTE.avant, 0), en(-s * 0.04, HUTTE.avant + 0.1, h), en(-s * 0.04, HUTTE.fond, h)]);
        ctx.fill();
      }
      tracer(ctx, sol);
      ctx.fill();
    },
  };
  return opacite > 0.003 && perches > 0 ? [bas, toit] : [bas];
}

export type EtatFeu = 'eteint' | 'allume' | 'braises';
export interface OptionsFeu {
  etat?: EtatFeu;
  /** 0..1 : belle flambée ou petit feu. */
  force?: number;
  /** Marmite posée au bord des braises. */
  marmite?: boolean;
}

/** Pierres d'un feu que l'on bâtit, dans l'ordre où elles se posent : un cercle, ou le tour d'un âtre ou d'un four. */
function assise(l: number, h: number, graine: number, rond: boolean): Vec[][] {
  if (rond) {
    const r = Math.min(l, h) / 2 - 0.09;
    return Array.from({ length: 10 }, (_, i) => {
      const a = (i / 10) * Math.PI * 2 + (hacher(graine, i, 1) - 0.5) * 0.14 + graine;
      const t = 0.1 * (0.92 + 0.22 * hacher(graine, i, 2));
      return ovale(Math.cos(a) * r, Math.sin(a) * r, t * 0.88, t * 1.08, graine + i, 0.11, a);
    });
  }
  const blocs: Vec[][] = [];
  const e = 0.2;
  const rang = (n: number, bloc: (t: number, i: number) => Vec[]): void => { for (let i = 0; i < n; i++) blocs.push(bloc((i + 0.5) / n - 0.5, i)); };
  const [nl, nh] = [Math.max(3, Math.round(l / 0.32)), Math.max(1, Math.round((h - 2 * e) / 0.32))];
  // Le fond d'abord, puis les côtés ; l'ouverture du devant reste libre au milieu.
  rang(nl, (t) => rectangleArrondi(t * l, -h / 2 + e / 2, l / nl - 0.02, e, 0.04));
  for (const s of [-1, 1]) rang(nh, (t) => rectangleArrondi((s * (l - e)) / 2, t * (h - 2 * e), e, (h - 2 * e) / nh - 0.02, 0.04));
  for (const s of [-1, 1]) blocs.push(rectangleArrondi((s * (l - 0.32)) / 2, h / 2 - e / 2, 0.32, e, 0.04));
  return blocs;
}
/** Feu que l'on bâtit : la terre grattée, les pierres posées une à une (`part` 0..1), puis les bûches d'un feu de camp. `l` et `h` : la place du meuble. */
export function creerFeuEnChantier({ l, h }: { l: number; h: number }, part: number, graine: number, rond = true): ObjetScene[] {
  const p = borner(part);
  const toutes = assise(l, h, graine, rond);
  const posees = toutes.slice(0, Math.max(1, Math.ceil(toutes.length * Math.min(1, p / 0.75))));
  const fond = rond ? ovale(0, 0, l / 2 - 0.05, h / 2 - 0.05, graine, 0.06) : rectangleArrondi(0, 0, l - 0.08, h - 0.08, 0.08);
  return [objet('exterieurBas', (ctx) => {
    tacheDeSol(ctx, ovale(0, 0, l / 2 + 0.14, h / 2 + 0.12, graine, 0.1), '#5e4a38', graine, 0.55);
    remplir(ctx, fond, alpha('#4b3a2d', 0.75));
    ombreInterne(ctx, fond, 0.07, 0.4);
    if (rond && p > 0.75) for (let i = 0; i < Math.ceil((p - 0.75) * 12); i++) {
      const a = 0.4 + i * 2.09;
      buche(ctx, Math.cos(a) * 0.1, Math.sin(a) * 0.1, 0.3, a, graine + i, 0.075);
    }
    posees.forEach((f, i) => {
      ombreContact(ctx, f, 0.04, 0.5);
      moellon(ctx, f, melanger(PALETTE.pierreGrise, '#8d8378', 0.3 + 0.4 * hacher(graine, i, 3)), graine * 3 + i, { rond, ep: 0.028 });
    });
  }, { emprise: Math.hypot(l, h) / 2 + 0.3, graine, neige: { force: 0.8 }, ombre: (ctx, env) => posees.forEach((f) => ombreVolume(ctx, f, 0.13, env)) })];
}

/** Feu de camp : cercle de pierres noircies, bûches en étoile. Centré sur (0, 0). */
export function creerFeuDeCamp(graine: number, o: OptionsFeu = {}): ObjetScene[] {
  const etat = o.etat ?? 'allume';
  const force = borner(o.force ?? 0.8);
  const R = 0.46;
  const lit = ovale(0, 0, R * 0.9, R * 0.86, graine, 0.08);
  const nb = 11;
  const pierres = Array.from({ length: nb }, (_, i) => {
    const a = ((i + (hacher(graine, i, 1) - 0.5) * 0.4) / nb) * 6.283;
    const r = 0.115 + 0.04 * hacher(graine, i, 2);
    return ovale(Math.cos(a) * R, Math.sin(a) * R * 0.97, r, r * 0.8, graine + i, 0.14, a + 1.57, 11);
  });
  const chaud = etat === 'allume' ? 1 : etat === 'braises' ? 0.45 : 0;
  return [objet('exterieurBas', (ctx, env) => {
    tacheDeSol(ctx, ovale(0, 0, 1, 0.95, graine, 0.1), '#5e4a38', graine, 0.6);
    remplir(ctx, lit, '#4a4042');
    for (const [q, c] of [[0.74, '#77706f'], [0.46, '#9a9492']] as const) remplir(ctx, ovale(0.03, 0, R * q, R * q * 0.85, graine + 3, 0.16), alpha(c, 0.55));
    braises(ctx, lit, 0, 0, R * 0.6, R * 0.56, graine, 44, etat === 'eteint');
    const n = etat === 'braises' ? 3 : 5;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 + hacher(graine, 5) * 3;
      buche(ctx, Math.cos(a) * 0.16, Math.sin(a) * 0.15, etat === 'braises' ? 0.24 : 0.36, a, graine + i, 0.088);
    }
    pierres.forEach((p, i) => {
      ombreContact(ctx, p, 0.05, 0.5);
      moellon(ctx, p, melanger(PALETTE.pierreGrise, '#5a5054', 0.15 + 0.3 * hacher(graine, i, 3)), graine + i, { rond: true, ep: 0.03 });
    });
    if (chaud) {
      // Les pierres rougissent du côté du feu.
      for (const p of pierres) {
        ctx.save();
        tracer(ctx, p);
        ctx.clip();
        const g = ctx.createRadialGradient(0, 0, R * 0.6, 0, 0, R * 1.2);
        g.addColorStop(0, alpha('#ff9a45', 0.5 * chaud));
        g.addColorStop(1, alpha('#ff9a45', 0));
        ctx.fillStyle = g;
        ctx.fillRect(-1, -1, 2, 2);
        ctx.restore();
      }
    }
    if (etat === 'allume') flammes(ctx, 0, 0, 0.2 + 0.14 * force, 0.2 + 0.14 * force, graine, env.temps);
    if (o.marmite) {
      perche(ctx, v([-0.62, -0.46], [0.6, 0.34]), 0.05, '#7f5d3a');
      chaudron(ctx, 0.08, 0.02, 0.19, graine);
    }
  }, {
    emprise: 1.1, graine, neige: { force: chaud ? 0.8 : 1 },
    ombre: (ctx, env) => pierres.forEach((p) => ombreVolume(ctx, p, 0.13, env)),
    ...(chaud ? { lumieres: () => [lumiereFlamme(0, 0, etat === 'allume' ? 4 + 1.6 * force : 2, etat === 'allume' ? 0.95 + 0.3 * force : 0.6)] } : {}),
  })];
}

/** Bûche où s'asseoir près du feu. */
export function creerSiege(graine: number): ObjetScene[] {
  return [objet('exterieurBas', (ctx) => {
    ombreContact(ctx, ovale(0, 0, 0.55, 0.17), 0.12, 0.45);
    buche(ctx, 0, 0, 1.05, 0, graine, 0.3);
    ligneEncre(ctx, { x: -0.3, y: -0.03 }, { x: 0.32, y: 0.02 }, { ep: 0.02, graine, couleur: alpha(eclaircir(PALETTE.bois, 0.4), 0.8) });
  }, { emprise: 0.8, graine, ombre: (ctx, env) => ombreVolume(ctx, ovale(0, 0, 0.5, 0.14), 0.3, env) })];
}
