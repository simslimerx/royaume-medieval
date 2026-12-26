import { METAUX } from '../../donnees/finitions';
import type { Env, Vec } from '../contrat';
import { contourEncre, remplir, tracer } from '../encre';
import { contourDentele, courbe, decaler, ovale, rectangle, rectangleArrondi } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir } from '../palette';
import { tissu } from '../textures';
import { biseau, bomber, ombreContact, ombreInterne } from '../volume';
import { boiseries, borderFini, decorTraverse, essences, metalBati, metalDe, sertir } from './finir';
import { baguette, bouquet, couronneRoyale, dorure, etoile, gemme, losanges, lys, marbre, metal, perles, rinceau } from './ornements';
import { candelabre } from './luminaires';
import { carte, charte, coffretOuvert, compas, couronneSurCoussin, lettres, longueVue, loupe, mappemonde, pileDeLivres, porcelaine, sceptre } from './objets';
import { type Ctx, type Plan, type PlanFiche, boule, couture, ferrure, filet, latte, lustre, objetMeuble, patine, plateau, rivet } from './outils';
import { balance, bourse, encrier, feuille, livreFerme, livreOuvert, parchemin, pieces, plume } from './papeterie';
import { bougie } from './vaisselle';

/** Bureaux des niveaux 5 à 9 : un même meuble, avec ou sans gradin de casiers au fond, de plus en plus riche. On s'assoit du côté y positif. */

export function bureauRiche(p: Plan) {
  const { l, h, modele, graine, finition: f } = p;
  const rang = Math.max(1, f.ornement);
  const gradin = rang <= 2 || rang === 5 ? (rang === 5 ? 0.34 : rang === 2 ? 0.29 : 0.26) : 0;
  // Bâti : `orne` suit la finition offerte ; `rang`, la fiche, garde la forme, le gradin, la dalle, le cuir et les objets.
  const origine = p.bati === f;
  const orne = p.bati.ornement;
  const boise = boiseries(p, [1, 2], [0.07, 0.05]);
  const bois = rang < 4 && p.teinte ? p.nuance(p.teinte, 1, 0.07) : rang === 1 && origine ? p.nuance(['#b0713d', '#a8683a'][modele]!, 1, 0.07) : boise.bois;
  const moulure = rang === 1 && origine ? p.nuance(eclaircir(bois, 0.16), 2, 0.05) : boise.moulure;
  const [clair, sombre] = essences(p);
  const y0 = -h / 2;
  const bas = h / 2 - 0.045;
  const contour = rectangleArrondi(0, (y0 + bas) / 2, l, bas - y0, rang >= 3 ? 0.045 : 0.02);
  // Sous-main : la surface où l'on écrit.
  const cy = (y0 + gradin + bas) / 2;
  const [sl, sh] = [l * (rang >= 4 ? 0.52 : 0.6), bas - y0 - gradin - (rang >= 4 ? 0.26 : 0.17)];
  const cuir = p.nuance((rang >= 4 && p.teinte) || [['#8a5a36', '#7a4a34'], ['#2f6b4c', '#9c2f2c'], ['#27507a', '#8e1f33'], ['#7c1c3f', '#234f8f'], ['#2147ad', '#0f7a59']][rang - 1]![modele]!, 4, 0.05);
  return [
    objetMeuble(p, contour, (ctx, env) => {
      const orFiche = metalDe(p, env, 3);
      const or = metalBati(p, env, 3);
      // Tiroirs de façade.
      const n = 3;
      for (let i = 0; i < n; i++) {
        const [x, w] = [((i + 0.5) / n - 0.5) * (l - 0.1), (l - 0.16) / n];
        if (orne >= 4) baguette(ctx, x, bas - 0.002, w, 0.07, or, graine + i);
        else latte(ctx, x, bas - 0.002, w, 0.07, eclaircir(bois, 0.08), { graine: graine + i, usure: 0, ep: 0.022 });
        boule(ctx, x, bas + 0.03, 0.017, or, graine);
      }
      ombreContact(ctx, contour, 0.04, 0.55);
      ctx.save();
      tracer(ctx, contour);
      ctx.clip();
      plateau(ctx, 0, (y0 + bas) / 2, l + 0.06, bas - y0 + 0.06, 4, moulure, { graine: graine + 3, usure: 0 });
      ctx.restore();
      const zone = rectangle(0, (y0 + bas) / 2, l - 0.12, bas - y0 - 0.12);
      if (rang >= 4) {
        if (orne >= 4) {
          metal(ctx, contour, or, graine, { ep: 0.03, relief: 0.024 });
          perles(ctx, decaler(contour, -0.028), 0.05, 0.011, eclaircir(or, 0.2));
        } else {
          remplir(ctx, contour, bois);
          borderFini(ctx, p, contour, 0.055, or);
        }
        const [t, v] = rang === 5 ? (modele ? ['#1f7a5a', '#cfeec6'] : ['#2a4f9e', '#f0d080']) : modele ? ['#2f7a60', '#d8ecc8'] : ['#efe9dc', '#8f8a99'];
        marbre(ctx, decaler(contour, -0.055), p.nuance(t!, 5, 0.03), v!, graine, { reflet: 0.45 });
      } else {
        ctx.save();
        tracer(ctx, zone);
        ctx.clip();
        plateau(ctx, 0, (y0 + bas) / 2, l, h, 4, bois, { graine: graine + 4, usure: 0 });
        ctx.restore();
        ombreInterne(ctx, zone, 0.025, 0.45);
        // Champs marquetés de part et d'autre du cuir : le dessin de la table d'écriture.
        const champ = (s: number): void => {
          const x = s * (sl / 2 + (l / 2 - 0.1 - sl / 2) / 2);
          const w = l / 2 - 0.1 - sl / 2 - 0.05;
          if (modele) etoile(ctx, x, cy, Math.min(w, sh) * 0.48, 8, 0.42, clair, assombrir(clair, 0.45));
          else losanges(ctx, rectangle(x, cy, w, sh), w / 2, clair, sombre);
        };
        // Bordure du plateau, selon la finition offerte ; le gradin en couvre le haut.
        for (const s of [-1, 1]) {
          if (orne === 3) {
            losanges(ctx, rectangle(0, (y0 + bas) / 2 + s * ((bas - y0) / 2 - 0.05), l - 0.24, 0.06), 0.06, clair, sombre);
            losanges(ctx, rectangle(s * (l / 2 - 0.05), (y0 + bas) / 2, 0.06, bas - y0 - 0.24), 0.06, clair, sombre);
          } else if (!origine) {
            decorTraverse(ctx, p, 0, (y0 + bas) / 2 + s * ((bas - y0) / 2 - 0.035), l - 0.16, 0.062, or);
            decorTraverse(ctx, p, s * (l / 2 - 0.035), (y0 + gradin + bas) / 2, bas - y0 - gradin - 0.14, 0.062, or, Math.PI / 2);
          }
          if (rang === 3) champ(s);
        }
        if (rang === 2 && origine) {
          for (const s of [-1, 1]) rinceau(ctx, s * (l / 2 - 0.07), cy - sh * 0.45, s * (l / 2 - 0.07), cy + sh * 0.45, 0.03, 6, eclaircir(moulure, 0.4), eclaircir(moulure, 0.55));
        }
        dorure(ctx, zone, or, 0.012, true);
      }
      lustre(ctx, contour, graine, p.bati.lustre * 0.7);
      biseau(ctx, contour, 0.026, 1);
      patine(ctx, contour, p, 0.04);

      // Cuir tendu, gaufré d'or.
      const main = rectangleArrondi(0, cy, sl, sh, 0.02);
      tissu(ctx, main, { graine, teinte: cuir, plis: 0, usure: 0.05 });
      ombreInterne(ctx, main, 0.03, 0.4);
      dorure(ctx, main, orFiche, 0.013, true);
      if (rang === 1) couture(ctx, decaler(main, -0.03), eclaircir(cuir, 0.45), true, 0.022);
      else {
        filet(ctx, decaler(main, -0.03), orFiche, 0.01, true);
        for (const s of [-1, 1]) for (const t of [-1, 1]) etoile(ctx, s * (sl / 2 - 0.055), cy + t * (sh / 2 - 0.055), 0.022, 4, 0.4, orFiche, assombrir(orFiche, 0.3));
      }
      contourEncre(ctx, contour, { ep: 0.036, graine });
      if (rang >= 4) sertir(ctx, p, decaler(contour, -0.032), 0.34, 0.03, or);
      if (gradin) casiers(ctx, p, y0, gradin, bois, moulure, or, orFiche);
      ecrire(ctx, env, p, cy, sl, sh, orFiche);
      if (rang >= 4 || (orne >= 4 && !gradin)) {
        const quatre = [-1, 1].flatMap((s) => [-1, 1].map((t) => ({ x: s * (l / 2 - 0.05), y: t > 0 ? bas - 0.05 : y0 + 0.05 })));
        for (const q of quatre) {
          boule(ctx, q.x, q.y, 0.044, or, graine);
          if (p.bati.pierres) gemme(ctx, q.x, q.y, 0.024, p.bati.pierres[2], eclaircir(or, 0.2));
        }
      }
    }),
  ];
}

/** Gradin du fond : casiers remplis de rouleaux, de lettres et de registres, sous une tablette. */
function casiers(ctx: Ctx, p: Plan, y0: number, H: number, bois: string, moulure: string, or: string, orFiche: string): void {
  const { l, modele, graine, finition: f } = p;
  const rang = Math.max(1, f.ornement);
  const L = l - 0.04;
  const forme = rectangle(0, y0 + H / 2, L, H);
  ombreContact(ctx, forme, 0.07, 0.6);
  remplir(ctx, forme, assombrir(bois, 0.72));
  const n = rang === 5 ? 6 : 5;
  const w = (L - 0.06) / n;
  const ruban = ['#a5342b', '#446f94', '#4a7d5c'];
  if (rang === 2) {
    // Secrétaire : petits tiroirs de bois blond, et une tablette assez large pour la porcelaine et les livres.
    const blond = p.nuance('#cf9550', 12, 0.05);
    const m = 6;
    const lt = L / m;
    for (let i = 0; i < m; i++) {
      const x = (i + 0.5 - m / 2) * lt;
      latte(ctx, x, y0 + H * 0.82, lt - 0.012, H * 0.36, blond, { graine: graine + i, usure: 0, ep: 0.018 });
      filet(ctx, rectangle(x, y0 + H * 0.82, lt - 0.06, H * 0.36 - 0.04), alpha(assombrir(blond, 0.55), 0.8), 0.009, true);
      boule(ctx, x, y0 + H * 0.84, 0.019, METAUX.argent, graine);
    }
    const haut = rectangle(0, y0 + H * 0.31, L + 0.02, H * 0.62);
    ombreContact(ctx, haut, 0.05, 0.55);
    latte(ctx, 0, y0 + H * 0.31, L + 0.02, H * 0.62, moulure, { graine: graine + 9, usure: 0, ep: 0.026 });
    if (p.bati === f) rinceau(ctx, -L / 2 + 0.05, y0 + H * 0.53, L / 2 - 0.05, y0 + H * 0.53, 0.016, 22, eclaircir(moulure, 0.42), eclaircir(moulure, 0.55));
    else decorTraverse(ctx, p, 0, y0 + H * 0.56, L, H * 0.15, or);
    lustre(ctx, haut, graine, p.bati.lustre);
    const y = y0 + H * 0.26;
    for (const s of [-1, 1]) porcelaine(ctx, s * l * 0.42, y, 0.062, '#f1ecdf', modele ? '#b0483a' : '#3c6b9c', graine + s);
    const dos = ['#8e2f2a', '#2f5d7c', '#c9973f', '#4c7040', '#6d4a80', '#8e2f2a', '#2f5d7c'];
    dos.forEach((c, i) => livreFerme(ctx, (modele ? 1 : -1) * l * 0.18 + (i - 3) * 0.057, y, 0.053, 0.125, 0, p.nuance(c, 60 + i), graine + i));
    bouquet(ctx, (modele ? -1 : 1) * l * 0.17, y, 0.072, ['#d8513f', '#f0c04a', '#efe4d0'], METAUX.argent, graine);
    return;
  }
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5 - n / 2) * w;
    const y = y0 + H * 0.62;
    if (rang === 5 && (i === 2 || i === 3)) continue;
    if ((i + modele) % 2 === 0) for (let k = 0; k < 3; k++) parchemin(ctx, x + (k - 1) * w * 0.27, y + (k & 1 ? 0.012 : 0), H * 0.56, Math.PI / 2 + (p.tirage(20 + i * 3 + k) - 0.5) * 0.1, rang === 5 ? orFiche : ruban[(i + k) % 3]!, graine + i * 3 + k);
    else if ((i + modele) % 4 === 1) for (const [k, c] of ['#7c3b2a', '#2f5d7c', '#4c7040', '#6d4a80'].entries()) livreFerme(ctx, x + (k - 1.5) * w * 0.22, y, w * 0.2, H * 0.55, 0, p.nuance(c, 30 + k), graine + k);
    else {
      feuille(ctx, x - 0.02, y + 0.01, w * 0.62, H * 0.5, 0.05, graine + i, true);
      feuille(ctx, x + 0.025, y - 0.005, w * 0.6, H * 0.48, -0.07, graine + i + 1);
    }
  }
  ombreInterne(ctx, forme, 0.05, 0.5);
  for (let i = 0; i <= n; i++) latte(ctx, (i - n / 2) * w, y0 + H * 0.6, H * 0.78, 0.026, moulure, { angle: Math.PI / 2, graine: graine + i, usure: 0, ep: 0.014 });
  // Tablette du haut, contre le mur.
  const e = H * (rang === 5 ? 0.4 : 0.3);
  const planche = rectangle(0, y0 + e / 2, L + 0.02, e);
  ombreContact(ctx, planche, 0.05, 0.55);
  if (rang === 5) {
    baguette(ctx, 0, y0 + e / 2, L + 0.02, e, or, graine);
    for (const s of [-1, 1]) {
      rinceau(ctx, s * 0.24, y0 + e / 2, s * (L / 2 - 0.12), y0 + e / 2, 0.03, 9, eclaircir(or, 0.35));
      for (const [k, u] of [0.16, 0.29, 0.42].entries()) if (p.bati.pierres) gemme(ctx, s * u * L, y0 + e / 2, 0.026, p.bati.pierres[k % 3]!, or);
    }
    // Petite porte centrale aux armes, entre les casiers.
    const porte = rectangle(0, y0 + H * 0.66, w * 1.9, H * 0.62);
    marbre(ctx, porte, modele ? '#1f7a5a' : '#2a4f9e', eclaircir(orFiche, 0.2), graine + 5, { n: 5, ep: 0.02 });
    dorure(ctx, decaler(porte, -0.018), or, 0.013, true);
    for (const s of [-1, 1]) lys(ctx, s * w * 0.5, y0 + H * 0.68, 0.055, orFiche);
    couronneRoyale(ctx, 0, y0 + e * 0.62, 0.135, eclaircir(orFiche, 0.15), f.pierres![modele ? 1 : 0]);
    return;
  }
  latte(ctx, 0, y0 + e / 2, L + 0.02, e, moulure, { graine: graine + 9, usure: 0, ep: 0.026 });
  lustre(ctx, planche, graine, p.bati.lustre);
  if (p.bati !== f && p.bati.ornement >= 2) {
    decorTraverse(ctx, p, 0, y0 + e / 2, L - 0.02, e * 0.8, or);
    return;
  }
  ferrure(ctx, 0, y0 + e - 0.012, L - 0.04, 0.018, { couleur: or, graine });
  for (const u of [0.28, 0.34, 0.4]) rivet(ctx, u * l, y0 + e * 0.45, 0.014, or);
}

/** Ce que porte le bureau : plus abondant et plus précieux à chaque niveau, sans cacher le sous-main ni le plateau. */
function ecrire(ctx: Ctx, env: Env, p: PlanFiche, cy: number, sl: number, sh: number, or: string): void {
  const { l, modele, graine, finition: f } = p;
  const rang = Math.max(1, f.ornement);
  const eteint = { ...env, eteint: true };
  const j = (k: number): number => (p.tirage(k) - 0.5) * 0.12;
  const cote = (sl / 2 + l / 2 - 0.08) / 2;
  // Selon le modèle, la gauche et la droite échangent leurs objets.
  const s = modele ? -1 : 1;
  const ecritoire = (x: number, y: number, teinte: string, l2 = 0.3): void => {
    if (rang >= 2) {
      const socle = rectangleArrondi(x, y, 0.2, 0.11, 0.02);
      ombreContact(ctx, socle, 0.025, 0.5);
      metal(ctx, socle, teinte, graine, { ep: 0.018 });
      boule(ctx, x + 0.06, y, 0.025, eclaircir(teinte, 0.2), graine);
    }
    encrier(ctx, x - 0.035, y, 0.036, rang >= 4 ? '#27549a' : '#5f7f86', graine);
    plume(ctx, x - 0.033, y + 0.006, l2, 0.75, p.nuance(rang >= 4 ? '#ecd9a0' : '#efe8d6', 9, 0.04), graine);
  };
  const reliures = ['#8e2f2a', '#2f5d7c', '#4c7040', '#6d4a80'].map((c, i) => p.nuance(c, 40 + i));
  if (rang === 1) {
    // Négociant : ses comptes. Registre, feuilles, sceau, chandelle.
    if (modele === 0) livreOuvert(ctx, 0, cy, 0.44, 0.31, j(5), reliures[0]!, graine);
    else {
      feuille(ctx, -0.13, cy, 0.25, 0.32, j(5), graine, true);
      feuille(ctx, 0.15, cy + 0.01, 0.23, 0.3, 0.12, graine + 1);
    }
    pileDeLivres(ctx, -s * cote, cy + 0.1, 0.2, 0.25, [reliures[1]!, reliures[2]!], graine);
    bougie(ctx, -s * cote, cy - 0.15, graine);
    if (modele === 0) feuille(ctx, cote, cy - 0.05, 0.18, 0.24, 0.14, graine + 2, true);
    else {
      bourse(ctx, -cote + 0.0, cy + 0.06, 0.1, 0.25, p.nuance('#8b5a35', 8), graine);
      pieces(ctx, -cote + 0.06, cy - 0.13, 0.07, 0.04, 8, graine);
    }
    boule(ctx, s * cote, cy + 0.17, modele ? 0.001 : 0.036, '#7a4a2c', graine);
  } else if (rang === 2) {
    // Bourgeois : sa correspondance, et l'argenterie.
    if (modele === 0) {
      feuille(ctx, 0.03, cy + 0.01, 0.28, 0.35, j(5), graine, true);
      loupe(ctx, 0.29, cy - 0.06, 0.065, 1.2, METAUX.argent, graine);
    } else livreOuvert(ctx, 0.08, cy + 0.01, 0.46, 0.33, j(5), reliures[1]!, graine);
    lettres(ctx, s * cote, cy + 0.05, 0.19, 3, modele ? '#34648f' : '#a92f2c', graine);
    candelabre(ctx, eteint, -s * cote, cy + 0.1, 0.13, 3, METAUX.argent, graine);
    ecritoire(-0.34, cy - sh * 0.3, METAUX.argent, 0.26);
  } else if (rang === 3) {
    // Notable : le savant voyageur. Mappemonde, longue-vue, compas, livres reliés.
    if (modele === 0) {
      carte(ctx, -0.08, cy, sl * 0.72, sh * 0.8, j(5) * 0.4, graine, or, false);
      compas(ctx, 0.3, cy - 0.08, 0.24, 0.35, or, graine);
      longueVue(ctx, sl * 0.24, cy + sh * 0.37, 0.5, -0.12, or, graine);
    } else {
      livreOuvert(ctx, -0.06, cy - 0.04, 0.48, 0.36, j(5), reliures[3]!, graine);
      compas(ctx, 0.34, cy + 0.02, 0.26, -0.3, or, graine);
      longueVue(ctx, -sl * 0.1, cy + sh * 0.39, 0.5, 0.06, or, graine);
    }
    mappemonde(ctx, s * cote, cy - 0.13, 0.15, or, graine);
    pileDeLivres(ctx, -s * cote, cy + 0.14, 0.22, 0.28, [reliures[0]!, reliures[1]!, reliures[3]!], graine);
    ecritoire(-s * cote, cy - 0.24, or, 0.24);
    lettres(ctx, s * cote, cy + 0.2, 0.17, 2, '#27549a', graine);
  } else if (rang === 4) {
    // Noble : chartes scellées, coffret plein, chandelier d'or.
    if (modele === 0) {
      charte(ctx, 0.12, cy - 0.03, 0.36, 0.44, j(5), or, graine);
      charte(ctx, -0.3, cy - 0.04, 0.27, 0.36, -0.14, or, graine + 1);
    } else carte(ctx, 0, cy, sl * 0.88, sh * 0.86, j(5) * 0.3, graine, or, false);
    coffretOuvert(ctx, s * cote, cy + 0.15, 0.36, 0.28, '#6d3340', modele ? '#27549a' : '#8e1f33', or, ['#1f9a66', '#bf2440'], graine);
    candelabre(ctx, eteint, -s * cote, cy + 0.14, 0.18, 5, or, graine);
    ecritoire(-s * cote - 0.03, cy - 0.2, or);
    for (const [i, u] of [-0.1, 0, 0.1].entries()) {
      boule(ctx, s * cote + u, cy - 0.2, 0.04, or, graine + i);
      boule(ctx, s * cote + u, cy - 0.2, 0.024, '#a92f2c', graine + i);
    }
  } else {
    // Royal : la couronne posée, le sceptre, le coffret de joyaux, le royaume sous la main.
    if (modele === 0) {
      charte(ctx, 0.16, cy - 0.05, 0.38, 0.46, j(5), or, graine);
      charte(ctx, -0.3, cy - 0.05, 0.3, 0.4, -0.12, or, graine + 1);
    } else carte(ctx, 0, cy - 0.03, sl * 0.88, sh * 0.78, j(5) * 0.3, graine, or, true);
    sceptre(ctx, -0.02, cy + sh * 0.42, 0.78, 0.015, or, f.pierres![modele ? 1 : 0], graine);
    couronneSurCoussin(ctx, s * cote, cy + 0.17, 0.34, modele ? '#7c1c3f' : '#96246e', or, f.pierres!, graine);
    coffretOuvert(ctx, -s * cote, cy + 0.19, 0.38, 0.29, '#3a1d33', modele ? '#8e1f33' : '#7c1c3f', or, f.pierres!, graine);
    candelabre(ctx, eteint, s * cote, cy - 0.2, 0.17, 5, or, graine);
    ecritoire(-s * cote, cy - 0.17, or);
  }
}
