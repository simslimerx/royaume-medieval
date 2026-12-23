import { PIERRES } from '../../donnees/finitions';
import type { Vec } from '../contrat';
import { contourEncre, remplir, tracer } from '../encre';
import { decaler, rectangle, rectangleArrondi } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir } from '../palette';
import { biseau, bomber, ombreContact, ombreInterne } from '../volume';
import { decorTraverse, essences, matieres, metalBati, metalDe } from './finir';
import { plaid } from './objets';
import { baguette, capitons, couronneRoyale, damas, dorure, etoile, frange, galonner, gemme, gland, hermine, losanges, lys, marbre, metal, perles, profil, rinceau, velours } from './ornements';
import { type Ctx, type Plan, type PlanFiche, boule, couture, coussin, filet, fleuron, latte, leLong, lustre, objetMeuble, onduler, patine, poteau, rivet } from './outils';

/** Sièges des niveaux 5 à 9 : chaise à haut dossier, un même siège rembourré (fauteuil, canapé, fauteuil brodé), trône. Le dossier est en y négatif. */

/** Partie rembourrée : velours gonflé, passepoil. `decor` se dessine avant le volume. */
function rembourrage(ctx: Ctx, forme: readonly Vec[], teinte: string, graine: number, passepoil: string, decor?: () => void, gonfle = 0.45, ombre = 0.05): void {
  ombreContact(ctx, forme, ombre, 0.55);
  velours(ctx, forme, teinte, graine, 0.12);
  if (decor) {
    ctx.save();
    tracer(ctx, forme);
    ctx.clip();
    decor();
    ctx.restore();
  }
  bomber(ctx, forme, gonfle);
  biseau(ctx, forme, 0.04, 0.7);
  contourEncre(ctx, forme, { ep: 0.026, graine });
  filet(ctx, decaler(forme, -0.022), passepoil, 0.011, true);
}

export function chaiseHautDossier(p: Plan) {
  const { l, h, modele, graine, bati: f } = p;
  const orne = f.ornement;
  const bois = f.id === 'cire' ? p.nuance(['#7d4a2c', '#8a5632'][modele]!, 1, 0.08) : matieres(p).bois;
  const etoffe = p.nuance(p.teinte ?? ['#a4542c', '#2f6b4c'][modele]!, 3, 0.08);
  const [a, b] = [l / 2, h / 2];
  const dos = 0.13;
  const contour = rectangleArrondi(0, 0, l, h, 0.02);
  return [
    objetMeuble(p, contour, (ctx, env) => {
      const laiton = metalBati(p, env, 2);
      const usure = f.id === 'brut' ? 0.9 : 0.05;
      // Assise à cadre de bois, galette clouée.
      for (const s of [-1, 1]) latte(ctx, s * (a - 0.045), 0.04, h - 0.1, 0.07, bois, { angle: Math.PI / 2, graine: graine + s, usure, ep: 0.024 });
      latte(ctx, 0, b - 0.04, l - 0.04, 0.07, eclaircir(bois, 0.1), { graine: graine + 3, usure, ep: 0.024 });
      const assise = rectangleArrondi(0, 0.045, l - 0.13, h - 0.2, 0.04);
      rembourrage(ctx, assise, etoffe, graine, eclaircir(etoffe, 0.35), () => {
        if (modele) {
          fleuron(ctx, 0, 0.1, 0.09, 8, '#e6cf94', '#b8433a');
          fleuron(ctx, 0, 0.1, 0.05, 8, metalDe(p, env, 2), '#b8433a', 0.39);
        } else for (const s of [-1, 1]) filet(ctx, [{ x: s * 0.1, y: -0.12 }, { x: s * 0.02, y: 0.05 }, { x: s * 0.13, y: 0.2 }], alpha(assombrir(etoffe, 0.6), 0.4), 0.012);
      });
      if (modele) frange(ctx, { x: -l * 0.36, y: b - 0.075 }, { x: l * 0.36, y: b - 0.075 }, 0.03, '#e6cf94', -1);
      else leLong(decaler(assise, -0.01), 0.052, (x, y) => rivet(ctx, x, y, 0.0095, laiton));
      // Le décor de la finition court sur les trois barres du cadre ; l'étoffe n'en dépend jamais.
      if (orne >= 2 || f.peinture) {
        for (const s of [-1, 1]) decorTraverse(ctx, p, s * (a - 0.042), 0.04, h - 0.12, 0.062, laiton, Math.PI / 2);
        decorTraverse(ctx, p, 0, b - 0.04, l - 0.05, 0.062, laiton);
      }
      // Haut dossier : bandeau cintré, étoffe tendue entre deux montants à pommes.
      const bord = profil(l - 0.04, [[0, -b + dos], [0.5, -b + dos - 0.008], [1, -b + dos - 0.03]]);
      const dossier = [{ x: a - 0.02, y: -b + 0.008 }, { x: -a + 0.02, y: -b + 0.008 }, ...bord].reverse();
      ombreContact(ctx, dossier, 0.09, 0.6);
      if (orne >= 4) metal(ctx, dossier, laiton, graine, { ep: 0.028 });
      else {
        remplir(ctx, dossier, eclaircir(bois, 0.12));
        lustre(ctx, dossier, graine, f.lustre);
        biseau(ctx, dossier, 0.02, 1);
        contourEncre(ctx, dossier, { ep: 0.028, graine });
      }
      const y = -b + dos * 0.52;
      const bandeau = rectangleArrondi(0, y, l - 0.2, 0.062, 0.02);
      remplir(ctx, bandeau, etoffe);
      bomber(ctx, bandeau, 0.5);
      filet(ctx, bandeau, PALETTE.encre, 0.014, true);
      if (modele) rinceau(ctx, -l * 0.26, y, l * 0.26, y, 0.016, 7, '#e6cf94', '#e6cf94', false);
      else for (let i = 0; i < 6; i++) rivet(ctx, ((i + 0.5) / 6 - 0.5) * (l - 0.24), y, 0.0085, laiton);
      if (orne === 2 || orne === 3) etoile(ctx, 0, -b + 0.022, 0.03, 8, 0.5, laiton, assombrir(laiton, 0.4), -Math.PI / 2, 1.4);
      for (const s of [-1, 1]) {
        poteau(ctx, s * (a - 0.056), -b + 0.062, 0.108, eclaircir(bois, 0.18), graine + s, f.id !== 'brut');
        if (f.id !== 'brut') boule(ctx, s * (a - 0.056), -b + 0.062, orne >= 4 ? 0.042 : 0.03, orne === 0 ? eclaircir(bois, 0.3) : laiton, graine);
        if (f.pierres) gemme(ctx, s * (a - 0.056), -b + 0.062, 0.022, f.pierres[2]);
      }
      // Coussin plat, noué aux montants par des rubans.
      const c = p.nuance(modele ? '#c9973f' : '#34648f', 9);
      coussin(ctx, 0, -b + dos + 0.105, l * 0.52, 0.17, c, graine + 4, { angle: (p.tirage(6) - 0.5) * 0.12 });
      fleuron(ctx, 0, -b + dos + 0.105, 0.045, 6, '#f0dda8', '#b8433a');
      patine(ctx, contour, p, 0.05);
    }),
  ];
}

/** Étoffes par degré d'ornement, puis par modèle. */
const TONS: Record<number, readonly string[]> = { 2: ['#a92f2c', '#93562f', '#3f7550'], 3: ['#97203a', '#27407f', '#6b2d66'], 4: ['#efe2c4', '#2c5aa8', '#237a5c'] };

export function siegeRembourre(p: Plan) {
  const { l, h, modele, graine, finition: f } = p;
  const rang = f.ornement;
  // `rang` et `soie` : le siège lui-même. `orne` et `dore` : son bâti, selon la finition offerte.
  const soie = rang >= 4;
  const orne = p.bati.ornement;
  const dore = orne >= 4;
  const long = l > 1.4;
  const bois = p.bati.peinture || p.bati.teintes ? matieres(p).bois : p.nuance(eclaircir(p.bati.moulure, 0.1), 1, 0.07);
  const teinte = p.nuance(p.teinte ?? TONS[rang]?.[modele] ?? '#a92f2c', 3, 0.06);
  const passe = rang === 2 ? eclaircir(teinte, 0.4) : f.metal;
  const [a, b] = [l / 2, h / 2];
  const dos = h * 0.29;
  const bras = 0.155;
  const haut = -b + 0.012;
  // Silhouette : dossier en accolade, accoudoirs arrondis vers l'avant.
  const dosHaut = profil(l - 0.05, long ? [[0, haut], [0.3, haut + 0.012], [0.55, haut + 0.05], [0.8, haut + 0.035], [1, haut + 0.075]] : [[0, haut], [0.4, haut + 0.012], [0.75, haut + 0.045], [1, haut + 0.1]]);
  const contour = [...dosHaut, { x: a - 0.005, y: -b + dos * 0.75 }, { x: a, y: b - 0.1 }, { x: a - 0.03, y: b - 0.045 }, { x: -a + 0.03, y: b - 0.045 }, { x: -a, y: b - 0.1 }, { x: -a + 0.005, y: -b + dos * 0.75 }];
  return [
    objetMeuble(p, contour, (ctx, env) => {
      const orFiche = metalDe(p, env, 2);
      const or = metalBati(p, env, 2);
      const cadre = dore ? or : bois;
      // Traverse avant et pieds : ce qui dépasse sous les coussins.
      const base = rectangleArrondi(0, 0.03, l - 0.04, h - 0.1, 0.04);
      if (dore) metal(ctx, base, or, graine, { ep: 0.026 });
      else {
        remplir(ctx, base, bois);
        contourEncre(ctx, base, { ep: 0.026, graine });
      }
      for (const s of [-1, 1]) boule(ctx, s * (a - 0.075), b - 0.045, 0.045, dore ? or : eclaircir(bois, 0.15), graine);
      const y1 = b - 0.055;
      const traverse = rectangle(0, y1, l - 0.26, 0.075);
      if (dore) baguette(ctx, 0, y1, l - 0.24, 0.075, or, graine, { motif: 'feuilles' });
      else {
        latte(ctx, 0, y1, l - 0.24, 0.075, eclaircir(bois, 0.1), { graine, usure: 0, ep: 0.022 });
        if (orne === 3) {
          const [clair, , accent] = essences(p);
          const n = Math.round((l - 0.4) / 0.08);
          for (let i = 0; i <= n; i++) {
            const x = (i / n - 0.5) * (l - 0.4);
            remplir(ctx, [{ x: x - 0.032, y: y1 }, { x, y: y1 - 0.021 }, { x: x + 0.032, y: y1 }, { x, y: y1 + 0.021 }], i & 1 ? accent : clair);
          }
        } else if (orne < 2) decorTraverse(ctx, p, 0, y1, l - 0.34, 0.07, or);
        else rinceau(ctx, -l / 2 + 0.2, y1, l / 2 - 0.2, y1, 0.022, 7, eclaircir(bois, 0.45), eclaircir(bois, 0.55));
        lustre(ctx, traverse, graine, p.bati.lustre);
      }

      // Assise : un gros coussin, ou trois pour le canapé.
      const li = l - 2 * bras + 0.02;
      const [cy, ch] = [(-b + dos + b - 0.09) / 2, h - dos - 0.09 + 0.03];
      const n = long ? 3 : 1;
      ombreInterne(ctx, rectangle(0, cy, li, ch), 0.08, 0.5);
      for (let i = 0; i < n; i++) {
        const w = li / n;
        const x = (i - (n - 1) / 2) * w;
        const carreau = onduler(rectangleArrondi(x, cy, w - 0.012, ch, 0.06), 0.004, graine + i);
        rembourrage(ctx, carreau, teinte, graine + i, passe, () => {
          if (soie) broderie(ctx, p, x, cy, w * 0.86, ch * 0.86, teinte, orFiche);
          else if (rang === 3) capitons(ctx, x, cy, w - 0.08, ch - 0.07, 0.17, teinte, orFiche);
          else if (modele === 1) capitons(ctx, x, cy, w - 0.08, ch - 0.08, 0.2, teinte, assombrir(teinte, 0.4));
          else for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) filet(ctx, [{ x: x + dx * w * 0.42, y: cy + dy * ch * 0.4 }, { x: x + dx * w * 0.27, y: cy + dy * ch * 0.22 }], alpha(assombrir(teinte, 0.6), 0.5), 0.012);
        });
        if (rang === 2 && modele !== 1) boule(ctx, x, cy, 0.016, orFiche, graine);
      }

      // Dossier capitonné dans son cadre.
      const bas = profil(l - 0.1, [[0, -b + dos], [0.6, -b + dos - 0.006], [1, -b + dos - 0.02]]).reverse();
      const dossier = [...dosHaut, ...bas];
      ombreContact(ctx, dossier, 0.07, 0.6);
      if (dore) metal(ctx, dossier, or, graine + 3, { ep: 0.028 });
      else {
        remplir(ctx, dossier, cadre);
        lustre(ctx, dossier, graine, p.bati.lustre);
        contourEncre(ctx, dossier, { ep: 0.028, graine });
      }
      const toile = decaler(dossier, soie ? -0.04 : -0.03);
      rembourrage(ctx, toile, eclaircir(teinte, 0.05), graine + 5, passe, () => {
        const [y, H] = [-b + dos * 0.55, dos];
        if (soie) {
          for (const s of [-1, 1]) rinceau(ctx, s * 0.06, y, s * l * 0.38, y, 0.036, 4, modele === 0 ? '#5f8f5a' : orFiche, modele === 0 ? '#7fae6a' : eclaircir(orFiche, 0.3), false);
          fleuron(ctx, 0, y, 0.055, 8, modele === 0 ? '#c9546a' : eclaircir(orFiche, 0.3), orFiche);
        } else capitons(ctx, 0, y, l, H, long ? 0.2 : 0.17, teinte, rang === 3 ? orFiche : assombrir(teinte, 0.35));
      }, 0.3, 0.02);

      // Accoudoirs : manchette rembourrée, crosse sculptée.
      for (const s of [-1, 1]) {
        const x = s * (a - bras / 2 - 0.004);
        const [ya, yb] = [-b + dos * 0.72, b - 0.06];
        const corps = rectangleArrondi(x, (ya + yb) / 2, bras, yb - ya, 0.055);
        ombreContact(ctx, corps, 0.04, 0.5);
        if (dore) metal(ctx, corps, or, graine + s, { ep: 0.026 });
        else {
          latte(ctx, x, (ya + yb) / 2, yb - ya, bras, eclaircir(bois, 0.08), { angle: Math.PI / 2, graine: graine + 6 + s, usure: 0, ep: 0.026, arrondi: 0.055 });
          lustre(ctx, corps, graine + s, p.bati.lustre);
        }
        const manche = rectangleArrondi(x, (ya + yb) / 2 - 0.045, bras - (soie ? 0.075 : 0.065), yb - ya - 0.17, 0.045);
        rembourrage(ctx, manche, teinte, graine + 9 + s, passe, undefined, 0.45, 0.02);
        // Marqueterie offerte : filets de laiton et étoile incrustée sur la crosse.
        const incruste = orne === 3 && p.bati !== f;
        if (incruste) dorure(ctx, decaler(corps, -0.013), or, 0.012, true);
        boule(ctx, x, yb - 0.052, 0.05, dore ? or : eclaircir(bois, 0.2), graine);
        const volute = Array.from({ length: 16 }, (_, i) => ({ x: x + Math.cos(i * 0.62) * 0.036 * (1 - i / 17), y: yb - 0.052 + Math.sin(i * 0.62) * 0.036 * (1 - i / 17) }));
        if (p.bati.pierres) gemme(ctx, x, yb - 0.052, 0.027, p.bati.pierres[0], or);
        else if (incruste) etoile(ctx, x, yb - 0.052, 0.042, 8, 0.45, essences(p)[0], essences(p)[2]);
        else filet(ctx, volute, alpha(PALETTE.encre, 0.7), 0.009);
      }
      if (!long && !soie) {
        // Bourgeois : un bon coussin, et un plaid jeté sur l'accoudoir.
        coussin(ctx, -0.03, -b + dos + 0.11, 0.34, 0.25, p.nuance(['#d9a441', '#3f7a6a', '#b8433a'][modele]!, 7), graine + 12, { angle: -0.14 + p.tirage(8) * 0.2, bouton: true });
        plaid(ctx, a - bras / 2 - 0.005, 0.1, bras + 0.05, 0.3, 0.02, p.nuance(['#2f5d7c', '#a3452f', '#d9b56a'][modele]!, 8), '#f0dda8', graine);
      } else if (!long) {
        // Noble : coussin de velours à glands d'or.
        const y = -b + dos + 0.12;
        const c = p.nuance(['#8e1f33', '#e9dcc0', '#7c1c5c'][modele]!, 7);
        for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) gland(ctx, sx * 0.15, y + sy * 0.095, 0.04, Math.atan2(sy, sx), orFiche);
        coussin(ctx, 0, y, 0.34, 0.24, c, graine + 12);
        filet(ctx, rectangleArrondi(0, y, 0.27, 0.17, 0.02), orFiche, 0.014, true);
        lys(ctx, 0, y, 0.055, orFiche);
      }
      if (long) {
        const deux = ['#d9a441', '#e2cf9c', '#d9a441'][modele]!;
        for (const s of [-1, 1]) {
          const [x, y, t] = [s * (li / 2 - 0.15), -b + dos + 0.12, s * -0.32 + (p.tirage(9 + s) - 0.5) * 0.14];
          coussin(ctx, x, y, 0.33, 0.27, p.nuance(deux, 7 + s), graine + 12 + s, { angle: t });
          couture(ctx, rectangleArrondi(x, y, 0.25, 0.19, 0.02, t), teinte, true, 0.022);
          fleuron(ctx, x, y, 0.055, 8, teinte, orFiche, t);
        }
      }
      if (long) plaid(ctx, 0.03, 0.06, li / 3 - 0.06, h * 0.5, 0.04, p.nuance(['#e2cf9c', '#8e2b38', '#d9a441'][modele]!, 10), orFiche, graine);
      // Fronton sculpté au milieu du dossier.
      if (orne === 3 && p.bati !== f) for (const s of [-1, 1]) rinceau(ctx, s * 0.07, haut + 0.028, s * l * 0.34, haut + 0.05, 0.018, 4, or);
      if (orne === 3) etoile(ctx, 0, haut + 0.032, 0.038, 8, 0.5, or, assombrir(or, 0.4), -Math.PI / 2, 1.5);
      if (dore) {
        etoile(ctx, 0, haut + 0.026, 0.058, 8, 0.55, eclaircir(or, 0.2), assombrir(or, 0.35), -Math.PI / 2, 1.4);
        for (const s of [-1, 1]) {
          rinceau(ctx, s * 0.075, haut + 0.026, s * l * 0.36, haut + 0.05, 0.02, 4, eclaircir(or, 0.3));
          boule(ctx, s * (a - 0.085), -b + 0.12, 0.034, or, graine);
        }
      }
      if (p.bati.pierres) {
        gemme(ctx, 0, haut + 0.026, 0.028, p.bati.pierres[1], or);
        for (const s of [-1, 1]) {
          gemme(ctx, s * (a - 0.085), -b + 0.12, 0.023, p.bati.pierres[2], or);
          gemme(ctx, s * l * 0.2, haut + 0.032, 0.017, p.bati.pierres[0], or);
        }
      }
      patine(ctx, contour, p, 0.03);
    }),
  ];
}

/** Broderie d'un carreau de soie : roses, lys ou rinceaux, dans un cadre de fil d'or. */
function broderie(ctx: Ctx, p: PlanFiche, x: number, y: number, w: number, h: number, teinte: string, or: string): void {
  const { modele } = p;
  filet(ctx, rectangleArrondi(x, y, w - 0.06, h - 0.06, 0.05), or, 0.014, true);
  if (modele === 0) {
    for (const s of [-1, 1]) for (const t of [-1, 1]) rinceau(ctx, x + s * 0.04, y + t * 0.03, x + s * w * 0.36, y + t * h * 0.33, 0.034, 3, '#5f8f5a', '#7fae6a', false);
    for (const [u, v, r] of [[0, 0, 0.085], [-0.3, -0.26, 0.048], [0.3, -0.26, 0.048], [-0.3, 0.26, 0.048], [0.3, 0.26, 0.048]] as const) {
      fleuron(ctx, x + u * w, y + v * h, r, 7, '#b8324a', '#f3d68c');
      fleuron(ctx, x + u * w, y + v * h, r * 0.66, 7, '#e78a96', '#f3d68c', 0.45);
    }
  } else if (modele === 1) {
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) if (!((i + j) & 1) && (i || j)) lys(ctx, x + i * w * 0.17, y + j * h * 0.17, 0.028, or, false);
    lys(ctx, x, y, 0.075, or);
  } else {
    damas(ctx, rectangleArrondi(x, y, w - 0.08, h - 0.08, 0.05), 0.16, alpha(eclaircir(teinte, 0.4), 0.6), or);
    fleuron(ctx, x, y, 0.09, 8, eclaircir(or, 0.3), '#b8324a');
  }
}

/** Trône sur son estrade : deux degrés de marbre, tapis, dossier d'or rayonnant et serti. */
export function trone(p: Plan) {
  const { l, h, modele, graine, finition: f } = p;
  const teinte = p.nuance(p.teinte ?? ['#8e1a3c', '#2147ad', '#0f7a59'][modele]!, 2, 0.05);
  const pierres = f.pierres ?? [PIERRES.emeraude, PIERRES.lapis, PIERRES.diamant];
  const pierre = [pierres[0], pierres[2], '#bf2440'][modele]!;
  const [a, b] = [l / 2, h / 2];
  const contour = rectangleArrondi(0, 0, l, h, 0.03);
  // Le siège lui-même, au fond de l'estrade.
  const L = l * 0.78;
  const [y0, y1] = [-b + 0.045, b - 0.25];
  const dos = 0.27;
  const bras = 0.175;
  return [
    objetMeuble(p, contour, (ctx, env) => {
      const or = metalDe(p, env, 1);
      marbre(ctx, contour, '#e9e2d4', '#8f8a99', graine, { ep: 0.036, reflet: 0.3 });
      const degre = rectangleArrondi(0, -0.055, l - 0.14, h - 0.17, 0.02);
      ombreContact(ctx, degre, 0.05, 0.55);
      marbre(ctx, degre, '#f3ede0', '#9c94a3', graine + 1, { reflet: 0.35 });
      dorure(ctx, decaler(degre, -0.02), or, 0.014, true);
      // Tapis qui descend les degrés.
      const tapis = rectangle(0, b - 0.16, l * 0.46, 0.33);
      ombreContact(ctx, tapis, 0.03, 0.4);
      velours(ctx, tapis, teinte, graine + 2);
      galonner(ctx, 0, b - 0.16, l * 0.46, 0.33, 0.04, assombrir(teinte, 0.35), or);
      ctx.fillStyle = alpha(PALETTE.fondOmbre, 0.35);
      ctx.fillRect(-l * 0.23, b - 0.142, l * 0.46, 0.02);
      contourEncre(ctx, tapis, { ep: 0.018, graine });

      const siege = rectangleArrondi(0, (y0 + y1) / 2, L, y1 - y0, 0.05);
      ombreContact(ctx, siege, 0.1, 0.65);
      metal(ctx, siege, or, graine, { ep: 0.03 });
      // Assise de velours, bord d'hermine, passementerie.
      const li = L - 2 * bras + 0.02;
      const [cy, ch] = [(y0 + dos + y1) / 2 + 0.005, y1 - y0 - dos + 0.02];
      const carreau = onduler(rectangleArrondi(0, cy, li, ch, 0.06), 0.004, graine);
      rembourrage(ctx, carreau, teinte, graine + 3, or, () => {
        galonner(ctx, 0, cy, li - 0.05, ch - 0.05, 0.04, assombrir(teinte, 0.3), or);
        damas(ctx, rectangle(0, cy, li - 0.14, ch - 0.14), 0.13, alpha(eclaircir(teinte, 0.35), 0.45), alpha(or, 0.75));
        lys(ctx, 0, cy + 0.005, 0.095, or);
      });
      hermine(ctx, onduler(rectangleArrondi(0, y1 - 0.03, li + 0.01, 0.085, 0.03), 0.005, graine), graine, 0.07);
      for (const s of [-1, 1]) gland(ctx, s * (li / 2 - 0.02), y1 + 0.005, 0.045, Math.PI / 2, or);

      // Accoudoirs d'or à rosaces serties.
      for (const s of [-1, 1]) {
        const x = s * (L / 2 - bras / 2);
        const corps = rectangleArrondi(x, (y0 + dos * 0.6 + y1 + 0.03) / 2, bras, y1 + 0.03 - y0 - dos * 0.6, 0.05);
        ombreContact(ctx, corps, 0.04, 0.5);
        metal(ctx, corps, or, graine + s, { ep: 0.026 });
        rembourrage(ctx, rectangleArrondi(x, (y0 + dos + y1) / 2 - 0.03, bras - 0.095, y1 - y0 - dos - 0.16, 0.03), teinte, graine + 6 + s, or, undefined, 0.45, 0.02);
        const c = { x, y: y1 - 0.035 };
        const rosace = Array.from({ length: 26 }, (_, i) => ({ x: c.x + Math.cos((i / 26) * 6.283) * (i & 1 ? 0.096 : 0.082), y: c.y + Math.sin((i / 26) * 6.283) * (i & 1 ? 0.096 : 0.082) }));
        ombreContact(ctx, rosace, 0.03, 0.5);
        metal(ctx, rosace, or, graine + s, { ep: 0.016 });
        boule(ctx, c.x, c.y, 0.05, eclaircir(or, 0.25), graine);
        gemme(ctx, c.x, c.y, 0.026, pierre, or);
      }

      // Dossier : rayons d'or en éventail derrière un bandeau serti.
      const n = 13;
      for (let i = 0; i < n; i++) {
        const u = (i / (n - 1)) * 2 - 1;
        const pied = { x: u * (L / 2 - 0.02), y: y0 + dos * (0.42 + 0.3 * Math.abs(u) ** 2.2) };
        const cap = -Math.PI / 2 + u * 0.75;
        const t = i & 1 ? 0.125 : 0.18;
        const w = 0.036;
        const pointe = { x: pied.x + Math.cos(cap) * t, y: Math.max(-b + 0.015, pied.y + Math.sin(cap) * t) };
        const q = (s: number): Vec => ({ x: pied.x - Math.sin(cap) * s * w, y: pied.y + Math.cos(cap) * s * w });
        ombreContact(ctx, [q(-1), pointe, q(1)], 0.03, 0.35);
        filet(ctx, [q(-1), pointe, q(1)], PALETTE.encre, 0.017, true);
        remplir(ctx, [q(-1), pointe, pied], assombrir(or, 0.3));
        remplir(ctx, [q(1), pointe, pied], eclaircir(or, 0.25));
      }
      const bandeau = profil(L + 0.05, [[0, y0 + dos * 0.36], [0.4, y0 + dos * 0.4], [0.8, y0 + dos * 0.52], [1, y0 + dos * 0.72]]);
      const dossier = [...bandeau, { x: (L + 0.05) / 2, y: y0 + dos }, { x: -(L + 0.05) / 2, y: y0 + dos }];
      ombreContact(ctx, dossier, 0.07, 0.6);
      metal(ctx, dossier, or, graine + 8, { ep: 0.028 });
      const toile = profil(L - 0.05, [[0, y0 + dos * 0.55], [0.5, y0 + dos * 0.6], [1, y0 + dos * 0.82]]);
      rembourrage(ctx, [...toile, { x: L / 2 - 0.03, y: y0 + dos * 0.95 }, { x: -L / 2 + 0.03, y: y0 + dos * 0.95 }], teinte, graine + 9, or, () => capitons(ctx, 0, y0 + dos * 0.72, L, dos * 0.7, 0.11, teinte, or), 0.3);
      perles(ctx, bandeau.slice(2, -2).map((q) => ({ x: q.x, y: q.y + 0.018 })), 0.05, 0.011, eclaircir(or, 0.25));
      for (const s of [-1, 1]) {
        const x = s * (L / 2 - 0.01);
        boule(ctx, x, y0 + dos * 0.8, 0.052, or, graine);
        gemme(ctx, x, y0 + dos * 0.8, 0.028, pierres[2], eclaircir(or, 0.2));
        gemme(ctx, s * L * 0.26, y0 + dos * 0.32, 0.021, pierres[1], or);
      }
      couronneRoyale(ctx, 0, y0 + dos * 0.36, 0.105, eclaircir(or, 0.15), pierre);
      // Coins de l'estrade.
      for (const s of [-1, 1]) {
        etoile(ctx, s * (a - 0.075), b - 0.045, 0.034, 8, 0.5, or, assombrir(or, 0.4));
        gemme(ctx, s * (a - 0.13), b - 0.15, 0.021, pierres[0], or);
      }
      patine(ctx, contour, p, 0.02);
    }),
  ];
}
