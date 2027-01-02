import { contourEncre, remplir } from '../encre';
import { rectangle, rectangleArrondi } from '../formes';
import { bloc } from '../mobilier/outils';
import { PALETTE, alpha, assombrir, eclaircir } from '../palette';
import { ombreContact, ombreInterne } from '../volume';
import { boiseries, decorTraverse, metalBati } from './finir';
import { type Plan, boule, combien, latte, objetMeuble, patine, plateau, poteau } from './outils';
import { encrier, feuille, livreFerme, livreOuvert, parchemin, plume } from './papeterie';
import { RELIURES, livre } from './rangements';
import { bougie } from './vaisselle';

/**
 * Les livres : le pupitre où le copiste écrit, et la bibliothèque qui les garde. `stock.etape` du pupitre : 0 rien dessus, 1 on y apporte ou l'on y écrit ;
 * `stock.part` : où l'on en est, 0..1. Sans cela (catalogue, Construire), on le montre au travail. La bibliothèque suit `plein`.
 */
export function pupitreCopiste(p: Plan) {
  const { l, h, modele, graine } = p;
  const etape = p.stock?.['etape'] ?? 2;
  const part = p.stock?.['part'] ?? 0.7;
  const bois = p.nuance(p.teinte ?? ['#8f5a31', '#6d4028'][modele]!, 1, 0.08);
  const contour = rectangleArrondi(0, 0, l, h, 0.02);
  return [
    objetMeuble(p, contour, (ctx) => {
      for (const x of [-1, 1]) for (const y of [-1, 1]) poteau(ctx, x * (l / 2 - 0.05), y * (h / 2 - 0.05), 0.09, assombrir(bois, 0.3), graine + x * 3 + y);
      plateau(ctx, 0, 0, l, h, 4, bois, { graine, usure: p.usure * 0.5 });
      // Le lutrin penché, au milieu : clair en haut, sombre vers celui qui écrit.
      const [lx, ly, lw, lh] = [0.02, 0.07, 0.56, 0.44];
      const pente = rectangle(lx, ly, lw, lh);
      ombreContact(ctx, pente, 0.05, 0.6);
      plateau(ctx, lx, ly, lw, lh, 3, eclaircir(bois, 0.12), { graine: graine + 4, usure: 0.2 });
      const g = ctx.createLinearGradient(0, ly - lh / 2, 0, ly + lh / 2);
      g.addColorStop(0, alpha(PALETTE.jour, 0.32));
      g.addColorStop(0.5, alpha(PALETTE.jour, 0));
      g.addColorStop(1, alpha(PALETTE.fondOmbre, 0.36));
      remplir(ctx, pente, g);
      latte(ctx, lx, ly + lh / 2 - 0.012, lw + 0.03, 0.045, eclaircir(bois, 0.24), { graine: graine + 6, ep: 0.02 });
      contourEncre(ctx, pente, { ep: 0.022, graine });
      if (etape) {
        // Une page après l'autre : d'abord la feuille seule, puis le livre qui s'épaissit.
        if (part < 0.5) feuille(ctx, lx, ly - 0.02, 0.26, 0.32, -0.03, graine);
        else livreOuvert(ctx, lx, ly - 0.02, 0.46, 0.32, 0.02, p.nuance(['#8c2f2a', '#2f5d7c'][modele]!, 5), graine);
        // Les feuilles déjà écrites sèchent à gauche.
        for (let i = 0; i < Math.ceil(part * 3); i++) feuille(ctx, -l / 2 + 0.15, 0.12 - i * 0.05, 0.17, 0.22, -0.18 + i * 0.16, graine + 7 + i);
        // La couverture de cuir attend à droite.
        livreFerme(ctx, l / 2 - 0.14, 0.16, 0.17, 0.23, 0.06, p.nuance(['#8c2f2a', '#2f5d7c'][modele]!, 5), graine + 12);
      }
      // Au fond : les peaux roulées, les encres noire, rouge et bleue, la plume et la chandelle.
      for (const [i, x, a] of [[0, -0.44, 0.05], [1, -0.4, -0.08]] as const) parchemin(ctx, x, -h / 2 + 0.09 + i * 0.065, 0.24, a, ['#a5342b', '#446f94'][i]!, graine + i);
      for (const [i, x, c] of [[0, 0.3, '#5f7f86'], [1, 0.4, '#a5442b'], [2, 0.5, '#3f5f9a']] as const) encrier(ctx, x, -h / 2 + 0.1, 0.038, c, graine + i);
      plume(ctx, 0.29, -h / 2 + 0.11, 0.3, 2.7, p.nuance('#efe8d6', 7, 0.05), graine);
      bougie(ctx, -0.12, -h / 2 + 0.09, graine);
      patine(ctx, contour, p, 0.1);
      contourEncre(ctx, contour, { ep: 0.034, graine });
    }),
  ];
}

/** Deux colonnes de rayons serrés entre des joues tournées, sous une corniche ; les livres y viennent un par un, de gauche à droite. */
export function bibliotheque(p: Plan) {
  const { l, h, modele, graine } = p;
  const { bois, moulure } = boiseries(p, [1, 2], [0.08, 0.08]);
  const contour = rectangle(0, 0, l, h);
  const e = 0.06;
  return [
    objetMeuble(p, contour, (ctx, env) => {
      const metal = metalBati(p, env, 9);
      remplir(ctx, contour, assombrir(bois, 0.5));
      const n = combien(p, 24);
      let vu = 0;
      for (const cote of [-1, 1]) {
        const [x0, x1] = cote < 0 ? [-l / 2 + e, -e / 2] : [e / 2, l / 2 - e];
        const L = x1 - x0;
        plateau(ctx, (x0 + x1) / 2, e / 2, L, h - e, 2, assombrir(bois, 0.28), { graine: graine + cote });
        const pas = L / 12;
        for (let i = 0; i < 12 && vu < n; i++, vu++) {
          const t = p.tirage(300 + vu);
          livre(ctx, x0 + i * pas, pas * (0.82 + 0.16 * p.tirage(340 + vu)), 0.2 + 0.09 * t, h / 2 - 0.04, 0, p.nuance(RELIURES[Math.floor(t * 97) % RELIURES.length]!, 380 + vu, 0.14), graine * 40 + vu);
        }
        ombreInterne(ctx, rectangle((x0 + x1) / 2, e / 2, L, h - e), 0.07, 0.45);
      }
      // Corniche au mur, joues et montant du milieu.
      latte(ctx, 0, -h / 2 + e / 2, l, e, moulure, { graine: graine + 1, ep: 0.024 });
      for (const x of [-l / 2 + e / 2, 0, l / 2 - e / 2]) latte(ctx, x, 0, h, e, eclaircir(moulure, 0.06), { angle: Math.PI / 2, graine: graine + 3 + x, ep: 0.024 });
      for (const x of [-l / 2 + e / 2, 0, l / 2 - e / 2]) boule(ctx, x, h / 2 - 0.035, 0.022, metal, graine);
      if (p.bati.ornement > 0) decorTraverse(ctx, p, 0, -h / 2 + e / 2, l - 0.1, 0.05, metal);
      if (modele) bloc(ctx, rectangleArrondi(0, -h / 2 + 0.07, 0.2, 0.09, 0.02), '#a5342b', graine, { ep: 0.016 });
      patine(ctx, contour, p, 0.1);
      contourEncre(ctx, contour, { ep: 0.034, graine });
    }),
  ];
}
