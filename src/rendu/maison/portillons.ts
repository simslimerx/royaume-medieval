import type { ModelePorte } from '../../donnees/ouvertures';
import type { OuverturePlacee } from '../../modele/plan';
import { hacher } from '../alea';
import type { Vec } from '../contrat';
import { TRAIT, contourEncre, echelleCtx, ligneEncre, petitsTraits, polyligneEncre, remplir } from '../encre';
import { ovale, rectangle, rectangleArrondi } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir, varierDe } from '../palette';
import { planches, voilePeint } from '../textures';
import { biseau, bomber, ombreContact } from '../volume';
import type { MurTrace } from './murs';
import { estMaconne, teinteTaille } from './murs-riches';

/** Portillons des murets : battants bas et minces, vus par-dessus. Ils tournent comme les portes (`vantaux.ts`). */
type Ctx = CanvasRenderingContext2D;

/** Seuil et deux petits piliers, dans le repère du muret centré sur l'ouverture. */
export function cadrePortillon(ctx: Ctx, m: MurTrace, o: OuverturePlacee, s: ModelePorte, graine: number): void {
  const l = o.largeur;
  const e = m.epaisseur;
  const seuil = rectangle(0, 0, l + 0.04, e + 0.04);
  if (s.seuil === 'pierre') {
    remplir(ctx, seuil, varierDe(PALETTE.pierre, hacher(graine, 1), 0.5, 0.08));
    voilePeint(ctx, seuil, { graine, force: 0.35, taille: 1.1 });
    biseau(ctx, seuil, 0.03, 0.7);
    for (const k of [-0.18, 0.2]) ligneEncre(ctx, { x: k * l, y: -e / 2 }, { x: k * l, y: e / 2 }, { ep: TRAIT.detail, graine, effile: false });
    contourEncre(ctx, seuil, { ep: TRAIT.fin, graine });
  } else {
    // Terre tassée, sans bord net : on passe toujours au même endroit.
    for (const [k, a] of [[1.35, 0.35], [1, 0.6]] as const) remplir(ctx, ovale(0, 0, l * 0.5, (e * 0.5 + 0.1) * k, graine, 0.12), alpha(PALETTE.terreClaire, a));
    petitsTraits(ctx, seuil, { graine, densite: 26, longueur: 0.1, desordre: 2, ep: 0.014, couleur: PALETTE.paille, opacite: 0.7 });
  }
  for (const c of [-1, 1]) {
    const x = c * (l / 2 + s.montant * 0.2);
    const g = graine + c;
    if (s.decor === 'grille') {
      // Pilier de pierre coiffé d'une boule.
      const t = Math.max(s.montant, e + 0.08);
      const pierre = estMaconne(m.materiau.texture) ? teinteTaille(m.materiau) : PALETTE.pierreClaire;
      const pilier = rectangleArrondi(x + (c * (t - s.montant)) / 2, 0, t, t, 0.02);
      const cx = x + (c * (t - s.montant)) / 2;
      ombreContact(ctx, pilier, 0.07, 0.4);
      remplir(ctx, pilier, varierDe(eclaircir(pierre, 0.1), hacher(g, 1), 0.5, 0.06));
      biseau(ctx, pilier, t * 0.16, 1);
      contourEncre(ctx, pilier, { ep: TRAIT.moyen, graine: g });
      const boule = ovale(cx, 0, t * 0.29, t * 0.29, g, 0.02);
      ombreContact(ctx, boule, 0.03, 0.4);
      remplir(ctx, boule, eclaircir(pierre, 0.22));
      bomber(ctx, boule, 0.6);
      contourEncre(ctx, boule, { ep: TRAIT.fin, graine: g });
    } else {
      const t = s.montant;
      const ouvrage = s.decor === 'barreaux';
      const poteau = ouvrage ? rectangleArrondi(x, 0, t, t, 0.02) : ovale(x, 0, t * 0.54, t * 0.54, g, 0.07);
      ombreContact(ctx, poteau, 0.07, 0.4);
      remplir(ctx, poteau, varierDe(assombrir(s.teinte, 0.12), hacher(g, 1), hacher(g, 2), 0.1));
      biseau(ctx, poteau, t * 0.18, 1);
      const tete = ovale(x, 0, t * 0.28, t * 0.28, g, 0.04);
      remplir(ctx, tete, eclaircir(s.teinte, 0.25));
      if (ouvrage) bomber(ctx, tete, 0.6);
      contourEncre(ctx, tete, { ep: TRAIT.detail, graine: g });
      contourEncre(ctx, poteau, { ep: TRAIT.moyen * 0.9, graine: g });
    }
  }
}

/** Battant posé le long de l'axe x, gonds en (0, 0) ; le côté du jardin est vers les y positifs. */
export function battantPortillon(ctx: Ctx, L: number, s: ModelePorte, graine: number): void {
  const e = s.epaisseur;
  const px = echelleCtx(ctx);
  ombreContact(ctx, rectangle(L / 2, 0.04, L, e * 0.7), 0.08, 0.36);
  const fer = (q: readonly Vec[], teinte = s.ferrures): void => {
    remplir(ctx, q, teinte);
    biseau(ctx, q, 0.014, 1);
    contourEncre(ctx, q, { ep: TRAIT.detail, graine });
  };
  if (s.decor === 'lattes') {
    // La traverse en Z, clouée derrière : deux lisses et une écharpe en biais.
    const bois = assombrir(s.teinte, 0.18);
    for (const q of [rectangle(L / 2, e * 0.42, L * 0.96, 0.032), [{ x: L * 0.06, y: e * 0.55 }, { x: L * 0.12, y: e * 0.4 }, { x: L * 0.94, y: e * 1.05 }, { x: L * 0.88, y: e * 1.2 }], rectangle(L / 2, e * 1.12, L * 0.96, 0.03)]) {
      remplir(ctx, q, bois);
      contourEncre(ctx, q, { ep: TRAIT.detail, graine });
    }
    // Têtes des lattes, un peu de travers, avec un jour entre elles.
    const n = Math.max(4, Math.round(L / 0.125));
    for (let i = 0; i < n; i++) {
      const q = rectangle(((i + 0.5) * L) / n, (hacher(i, graine, 3) - 0.5) * 0.016, (L / n) * 0.74, e * 0.8, (hacher(i, graine, 4) - 0.5) * 0.12);
      remplir(ctx, q, varierDe(s.teinte, hacher(i, graine, 1), hacher(i, graine, 2), 0.13));
      biseau(ctx, q, 0.018, 0.9);
      contourEncre(ctx, q, { ep: TRAIT.fin * 0.85, graine: graine + i });
    }
    const loquet = rectangle(L * 0.93, -e * 0.62, 0.15, 0.036, 0.06);
    remplir(ctx, loquet, eclaircir(s.teinte, 0.3));
    contourEncre(ctx, loquet, { ep: TRAIT.detail, graine });
  } else if (s.decor === 'barreaux') {
    // Panneau plein en bas : il dépasse de chaque côté de la main courante, que portent les barreaux tournés.
    const panneau = rectangle(L / 2, 0, L, e);
    planches(ctx, panneau, { graine, teinte: assombrir(s.teinte, 0.16), largeur: e / 2, longueur: 3, usure: 0.2 });
    biseau(ctx, panneau, 0.024, 0.9);
    contourEncre(ctx, panneau, { ep: TRAIT.fin * 1.3, graine });
    const main = rectangle(L / 2, 0, L * 0.98, e * 0.34);
    remplir(ctx, main, s.teinte);
    contourEncre(ctx, main, { ep: TRAIT.detail, graine });
    const n = Math.max(3, Math.round(L / 0.15));
    for (let i = 0; i < n; i++) {
      const x = L * 0.1 + ((L * 0.8 * i) / (n - 1));
      const r = Math.min(e * 0.36, 0.05);
      const tourne = ovale(x, 0, r, r, graine + i, 0.03);
      remplir(ctx, tourne, eclaircir(varierDe(s.teinte, hacher(i, graine, 1), 0.5, 0.08), 0.3));
      bomber(ctx, tourne, 0.55);
      contourEncre(ctx, tourne, { ep: TRAIT.detail * 1.3, graine: graine + i });
    }
    for (const k of [0.025, 0.96]) fer(rectangle(L * k, 0, 0.05, e + 0.035));
    // Poignée ronde.
    fer(ovale(L * 0.9, e / 2 + 0.03, 0.03, 0.03, 2), eclaircir(s.ferrures, 0.2));
  } else {
    // Fer forgé : deux lisses, des volutes de part et d'autre, une rangée de pointes.
    const clair = eclaircir(s.ferrures, 0.42);
    const volute = (x: number, y: number, sens: number, haut: number): Vec[] =>
      Array.from({ length: 15 }, (_, i) => {
        const a = (i / 14) * 3.6 * Math.PI * 0.8;
        const r = 0.058 * (1 - i / 17);
        return { x: x + sens * (0.03 - Math.cos(a) * r), y: y + haut * (0.045 + Math.sin(a) * r * 0.8) };
      });
    const nv = Math.max(1, Math.round(L / 0.3));
    for (let i = 0; i < nv && px > 20; i++) {
      const x = ((i + 0.5) * L) / nv;
      for (const [sens, haut] of [[1, 1], [-1, 1], [1, -1], [-1, -1]] as const) {
        const v = volute(x + sens * 0.03, 0, sens, haut);
        polyligneEncre(ctx, v, { ep: 0.026, graine, tremblement: 0 });
        polyligneEncre(ctx, v, { ep: 0.01, graine, tremblement: 0, couleur: clair });
      }
    }
    fer(rectangle(L / 2, 0, L, e * 0.55));
    const n = Math.max(4, Math.round(L / 0.105));
    for (let i = 0; i < n; i++) {
      // Fer de lance, une pointe sur deux plus grande.
      const x = ((i + 0.5) * L) / n;
      const h = i & 1 ? 0.034 : 0.047;
      const pointe = [{ x: x + h * 0.72, y: 0 }, { x, y: h }, { x: x - h * 0.72, y: 0 }, { x, y: -h }];
      remplir(ctx, pointe, eclaircir(s.ferrures, 0.12));
      remplir(ctx, [pointe[1]!, pointe[2]!, pointe[3]!], clair);
      contourEncre(ctx, pointe, { ep: TRAIT.detail, graine: graine + i });
    }
  }
  const gond = ovale(0.01, 0, 0.034, 0.034, 2);
  fer(gond, s.decor === 'lattes' ? assombrir(s.teinte, 0.3) : s.ferrures);
}

/** Verrou tiré : une targette qui passe du battant dans le pilier, côté jardin. Deux battants : entre les deux. */
export function targette(ctx: Ctx, o: OuverturePlacee, s: ModelePorte, y: number, cote: number, graine: number): void {
  const x = s.vantaux === 2 ? 0 : -cote * (o.largeur / 2 - 0.05);
  const barre = rectangle(x, y, 0.24, 0.04);
  ombreContact(ctx, barre, 0.04, 0.4);
  remplir(ctx, barre, s.decor === 'lattes' ? eclaircir(s.teinte, 0.3) : eclaircir(PALETTE.fer, 0.35));
  biseau(ctx, barre, 0.014, 0.9);
  contourEncre(ctx, barre, { ep: TRAIT.fin * 0.9, graine });
  for (const k of [-0.06, 0.06]) remplir(ctx, rectangle(x + k, y, 0.022, 0.07), assombrir(PALETTE.fer, 0.3));
}
