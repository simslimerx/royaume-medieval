import { hacher } from '../alea';
import type { Env, Vec } from '../contrat';
import { contourEncre, remplir, tracer } from '../encre';
import { ovale, rectangle, rectangleArrondi } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir, varierDe } from '../palette';
import { blocsPierre } from '../textures';
import { bomber, ombreContact, ombreInterne, versLumiere } from '../volume';
import { buchePour, flammes, litDeFeu, rangee } from './feux';
import { type Ctx, type EtatFeu, type Plan, cylindre, eclairage, ferrure, filet, latte, moellon, objetMeuble, patine, rondin, veines } from './outils';
import { ecuelle, miche, pain, pichet } from './vaisselle';

/** Fours maçonnés. Le dos est au mur (y négatif), les bouches s'ouvrent vers la pièce : c'est de là que vient la lumière. */

/** Dôme de briques vu du dessus : anneaux de plus en plus serrés vers le bord, éclairés selon leur pente. */
function dome(ctx: Ctx, x: number, y: number, R: number, teinte: string, graine: number, rangs: number): void {
  const L = versLumiere(ctx);
  const bord = ovale(x, y, R, R, graine, 0.01, 0, 56);
  ombreContact(ctx, bord, 0.08, 0.6);
  remplir(ctx, bord, assombrir(teinte, 0.62));
  const incline = (k: number): number => 0.16 + (k / rangs) * (Math.PI / 2 - 0.16);
  for (let k = 0; k < rangs; k++) {
    const [t0, t1] = [incline(k), incline(k + 1)];
    const [r0, r1] = [Math.sin(t0) * R + 0.004, Math.sin(t1) * R - 0.004];
    const n = Math.max(7, Math.round((r0 + r1) * Math.PI / 0.15));
    const tm = (t0 + t1) / 2;
    for (let i = 0; i < n; i++) {
      const jeu = 0.0055 / ((r0 + r1) / 2);
      const a0 = ((i + (k & 1) * 0.5) / n) * Math.PI * 2 + jeu;
      const a1 = a0 + (Math.PI * 2) / n - 2 * jeu;
      const am = (a0 + a1) / 2;
      const c = varierDe(teinte, hacher(graine, i, k, 1), hacher(graine, i, k, 2), 0.18);
      const eclat = Math.sin(tm) * (Math.cos(am) * L.x + Math.sin(am) * L.y) + 0.12 * Math.cos(tm);
      const pt = (a: number, r: number): Vec => ({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r });
      const brique = [pt(a0, r0), pt(am, r0), pt(a1, r0), pt(a1, r1), pt(am, r1), pt(a0, r1)];
      const face = eclat > 0 ? eclaircir(c, eclat * 0.42) : assombrir(c, -eclat * 0.5);
      remplir(ctx, brique, face);
      // Arête haute claire : chaque brique a son épaisseur.
      filet(ctx, [pt(a0, r0 + 0.007), pt(a1, r0 + 0.007)], alpha(PALETTE.jour, 0.25), 0.007);
    }
  }
  const cle = ovale(x, y, Math.sin(incline(0)) * R, Math.sin(incline(0)) * R, graine, 0.03, 0, 18);
  remplir(ctx, cle, eclaircir(teinte, 0.18));
  contourEncre(ctx, cle, { ep: 0.014, graine });
  bomber(ctx, bord, 0.42);
  contourEncre(ctx, bord, { ep: 0.032, graine });
}

/** Dôme enduit à la chaux : surface lisse et bosselée, fissures, briques à nu par endroits. */
function domeEnduit(ctx: Ctx, x: number, y: number, R: number, chaux: string, brique: string, graine: number): void {
  dome(ctx, x, y, R, brique, graine, 7);
  const peau = ovale(x, y, R * 0.93, R * 0.93, graine + 1, 0.012, 0, 56);
  ctx.save();
  tracer(ctx, peau);
  // Trous dans l'enduit, tracés à l'envers pour laisser voir la brique.
  const trous = [[2.5, 0.62, 0.16], [0.5, 0.66, 0.13], [4.2, 0.72, 0.09]].map(([a, d, t], i) =>
    ovale(x + Math.cos(a! + graine) * R * d!, y + Math.sin(a! + graine) * R * d!, R * t! * 1.5, R * t!, graine + i, 0.22, a! + graine + 1.6, 22),
  );
  for (const t of trous) {
    t.slice().reverse().forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
    ctx.closePath();
  }
  ctx.fillStyle = chaux;
  ctx.fill('evenodd');
  ctx.restore();
  bomber(ctx, peau, 0.72);
  for (const t of trous) contourEncre(ctx, t, { ep: 0.014, graine, couleur: assombrir(chaux, 0.6) });
  for (let i = 0; i < 4; i++) {
    const a = graine + i * 1.7;
    const pt = (k: number, d: number): Vec => ({ x: x + Math.cos(a + d) * R * k, y: y + Math.sin(a + d) * R * k });
    filet(ctx, [pt(0.3, 0), pt(0.48, 0.12), pt(0.62, 0.02), pt(0.8, 0.14)], alpha(PALETTE.encreDouce, 0.45), 0.009);
  }
  // Coups de taloche.
  for (let i = 0; i < 12; i++) {
    const a = hacher(graine, i, 3) * 6.28;
    const d = R * (0.2 + 0.6 * hacher(graine, i, 4));
    filet(ctx, Array.from({ length: 5 }, (_, k) => ({ x: x + Math.cos(a + k * 0.09) * d, y: y + Math.sin(a + k * 0.09) * d })), alpha(i % 2 ? PALETTE.jour : PALETTE.fondOmbre, i % 2 ? 0.45 : 0.13), 0.016);
  }
  contourEncre(ctx, peau, { ep: 0.016, graine: graine + 1, couleur: assombrir(chaux, 0.65) });
}

/** Souche de cheminée : cadre de blocs autour d'un conduit noir de suie. */
export function conduit(ctx: Ctx, x: number, y: number, l: number, h: number, teinte: string, graine: number, cuivre?: string): void {
  const forme = rectangle(x, y, l, h);
  ombreContact(ctx, forme, 0.07, 0.6);
  const e = Math.min(0.085, l * 0.24);
  // Quatre pierres taillées d'onglet.
  const dedans = rectangle(x, y, l - 2 * e, h - 2 * e);
  forme.forEach((q, i) => {
    const k = (i + 1) % 4;
    const pierre = [q, forme[k]!, dedans[k]!, dedans[i]!];
    moellon(ctx, pierre, i === 0 || i === 3 ? eclaircir(teinte, 0.14) : assombrir(teinte, 0.06), graine + 30 + i, { ep: 0.016 });
  });
  const trou = rectangleArrondi(x, y, l - 2 * e, h - 2 * e, 0.02);
  remplir(ctx, trou, '#1b1217');
  ombreInterne(ctx, trou, 0.03, 0.5);
  contourEncre(ctx, trou, { ep: 0.02, graine });
  if (cuivre) filet(ctx, rectangleArrondi(x, y, l - 2 * e + 0.03, h - 2 * e + 0.03, 0.02), cuivre, 0.016, true);
  contourEncre(ctx, forme, { ep: 0.03, graine });
}

/** Bouche : braises au ras du seuil, sous une voûte de claveaux. (x, y) = milieu du front de la voûte. */
export function bouche(ctx: Ctx, env: Env, x: number, y: number, l: number, claveau: string, graine: number, feu?: EtatFeu): void {
  const e = 0.15;
  const profond = 0.17;
  const ouverture: Vec[] = [
    { x: x - l / 2 + 0.07, y: y - 0.03 },
    { x: x + l / 2 - 0.07, y: y - 0.03 },
    ...Array.from({ length: 13 }, (_, i) => ({ x: x + Math.cos((i / 12) * Math.PI) * (l / 2 - 0.07), y: y + Math.sin((i / 12) * Math.PI) * profond })),
  ];
  remplir(ctx, ouverture, '#2a171a');
  litDeFeu(ctx, feu, ouverture, x, y + 0.045, l * 0.36, 0.1, graine, 34, env.eteint);
  if (feu === 'garni') {
    // Bouts de bûches qui sortent de la voûte.
    ctx.save();
    tracer(ctx, ouverture);
    ctx.clip();
    for (let i = 0; i < 4; i++) buchePour(ctx, feu, x + (i - 1.5) * l * 0.15, y - 0.02, 0.24, Math.PI / 2 + (hacher(graine, i, 23) - 0.5) * 0.3, graine + i, 0.075);
    ctx.restore();
  }
  if (!env.eteint && !feu) {
    flammes(ctx, x - l * 0.12, y + 0.035, l * 0.14, 0.075, graine, env.temps);
    flammes(ctx, x + l * 0.13, y + 0.03, l * 0.12, 0.065, graine + 3, env.temps + 1.7);
  }
  contourEncre(ctx, ouverture, { ep: 0.024, graine });
  // Voûte : claveaux debout, ombrés comme un demi-cylindre couché vers la pièce.
  const arc = rectangle(x, y - e / 2, l, e);
  ombreContact(ctx, arc, 0.05, 0.6);
  remplir(ctx, arc, assombrir(claveau, 0.6));
  const n = Math.round(l / 0.068);
  const bord = (i: number): number => x + Math.sin(((i / n) * 2 - 1) * 1.35) * (l / 2 / Math.sin(1.35));
  for (let i = 0; i < n; i++) {
    const [x0, x1] = [bord(i) + 0.004, bord(i + 1) - 0.004];
    remplir(ctx, [{ x: x0, y: y - e + 0.004 }, { x: x1, y: y - e + 0.004 }, { x: x1, y: y - 0.004 }, { x: x0, y: y - 0.004 }], varierDe(claveau, hacher(graine, i, 21), hacher(graine, i, 22), 0.16));
  }
  ctx.save();
  ctx.translate(x, y - e / 2);
  ctx.rotate(Math.PI / 2);
  cylindre(ctx, rectangle(0, 0, e, l), 0.75);
  ctx.restore();
  // Bord noirci par la fumée.
  for (const k of [1, 0.6]) {
    ctx.fillStyle = alpha('#1d1418', 0.28);
    ctx.beginPath();
    ctx.ellipse(x, y, l * 0.32 * k, e * 0.62 * k, 0, Math.PI, Math.PI * 2);
    ctx.fill();
  }
  contourEncre(ctx, arc, { ep: 0.026, graine });
}

/** Pelle à enfourner, la palette vers y positif. */
function pelle(ctx: Ctx, x: number, y0: number, y1: number, angle: number, bois: string, graine: number): void {
  const L = y1 - y0;
  ctx.save();
  ctx.translate(x, (y0 + y1) / 2);
  ctx.rotate(angle);
  const palette = [{ x: -0.03, y: L / 2 - 0.3 }, { x: 0.03, y: L / 2 - 0.3 }, { x: 0.1, y: L / 2 - 0.21 }, { x: 0.1, y: L / 2 - 0.02 }, { x: 0.075, y: L / 2 }, { x: -0.075, y: L / 2 }, { x: -0.1, y: L / 2 - 0.02 }, { x: -0.1, y: L / 2 - 0.21 }];
  ombreContact(ctx, rectangle(0, -0.12, 0.045, L - 0.28), 0.04, 0.5);
  latte(ctx, 0, -0.13, L - 0.28, 0.042, bois, { angle: Math.PI / 2, graine, ep: 0.02, arrondi: 0.02 });
  ombreContact(ctx, palette, 0.045, 0.5);
  remplir(ctx, palette, eclaircir(bois, 0.12));
  ctx.save();
  tracer(ctx, palette);
  ctx.clip();
  for (let k = 0; k < 6; k++) filet(ctx, [{ x: -0.08 + k * 0.032, y: L / 2 - 0.3 }, { x: -0.084 + k * 0.033, y: L / 2 }], alpha(assombrir(bois, 0.6), 0.45), 0.008);
  // Farine et bout roussi.
  remplir(ctx, ovale(0, L / 2 - 0.1, 0.06, 0.05, graine, 0.25), alpha('#fbf3df', 0.45));
  ctx.fillStyle = alpha('#2a1a16', 0.35);
  ctx.fillRect(-0.2, L / 2 - 0.022, 0.4, 0.03);
  ctx.restore();
  contourEncre(ctx, palette, { ep: 0.022, graine });
  ctx.restore();
}

/** Socle de pierre : dallage de blocs, rangée de fond, chaînage aux bords. */
function socle(ctx: Ctx, p: Plan, x0: number, x1: number, y0: number, y1: number, pierre: string): void {
  const forme = rectangle((x0 + x1) / 2, (y0 + y1) / 2, x1 - x0, y1 - y0);
  blocsPierre(ctx, forme, { graine: p.graine, teinte: pierre, largeur: 0.26, hauteur: 0.16 });
  rangee(ctx, p.graine, x0, x1, y0, y0 + 0.13, Math.round((x1 - x0) / 0.24), 3, eclaircir(pierre, 0.1));
}

export function fourPain(p: Plan) {
  const { l, h, modele, graine } = p;
  const pierre = p.nuance('#a3988a', 1, 0.07);
  const brique = p.nuance(p.teinte ?? '#b5613f', 2, 0.08);
  const [x, y] = [l / 2, h / 2];
  const front = h * 0.26;
  const R = l * 0.345;
  const cy = -y + R + 0.1;
  const lb = l * 0.5;
  const seuil = y - 0.03;
  // Socle carré, et le seuil qui avance devant la bouche.
  const contour: Vec[] = [{ x: -x, y: -y }, { x, y: -y }, { x, y: front - 0.1 }, { x: x - 0.12, y: front }, { x: lb / 2 + 0.05, y: front }, { x: lb / 2 + 0.05, y: seuil }, { x: -lb / 2 - 0.05, y: seuil }, { x: -lb / 2 - 0.05, y: front }, { x: -x + 0.12, y: front }, { x: -x, y: front - 0.1 }];
  return [
    objetMeuble(
      p,
      contour,
      (ctx, env) => {
        ctx.save();
        tracer(ctx, contour);
        ctx.clip();
        socle(ctx, p, -x, x, -y, front, pierre);
        rangee(ctx, graine, -lb / 2 - 0.05, lb / 2 + 0.05, front - 0.02, seuil, 3, 9, eclaircir(pierre, 0.22));
        ctx.restore();
        contourEncre(ctx, contour, { ep: 0.04, graine });
        if (modele) domeEnduit(ctx, 0, cy + 0.06, R, p.nuance('#e6d8bb', 3, 0.05), brique, graine);
        else dome(ctx, 0, cy + 0.06, R, brique, graine, 7);
        // La cheminée monte plus haut que le dôme : elle passe par-dessus son bord.
        conduit(ctx, 0, -y + 0.14, 0.36, 0.27, modele ? eclaircir(pierre, 0.12) : eclaircir(brique, 0.05), graine + 2);
        bouche(ctx, env, 0, front, lb, modele ? pierre : eclaircir(brique, 0.06), graine, p.feu);
        // Pain qui attend sur le seuil.
        miche(ctx, lb * 0.33, seuil - 0.075, 0.062, graine + 4);
        const manche = p.nuance('#b98a55', 5);
        if (modele) {
          // Bûches fendues à gauche, pelle à droite.
          for (const [i, bx, by] of [[0, -0.56, 0.44], [1, -0.55, 0.53], [2, -0.57, 0.625]] as const) rondin(ctx, bx * (l / 1.4), by * (h / 1.4), 0.24, 0.088, p.nuance('#80583a', 30 + i, 0.14), { graine: graine + i, angle: (p.tirage(40 + i) - 0.5) * 0.2 });
          rondin(ctx, -0.555 * (l / 1.4), 0.578 * (h / 1.4), 0.23, 0.085, '#8d6340', { graine: graine + 9, angle: 0.12 });
        } else {
          // Planche de miches à gauche.
          const [px, py] = [-x + 0.155, y - 0.17];
          ombreContact(ctx, rectangle(px, py, 0.27, 0.31), 0.04, 0.5);
          latte(ctx, px, py, 0.3, 0.27, manche, { angle: Math.PI / 2, graine: graine + 8, arrondi: 0.03 });
          miche(ctx, px - 0.05, py - 0.065, 0.072, graine + 5);
          miche(ctx, px + 0.055, py + 0.0, 0.07, graine + 6);
          miche(ctx, px - 0.045, py + 0.08, 0.068, graine + 7);
        }
        pelle(ctx, x - 0.12, -0.34 * (h / 1.4), y - 0.01, 0.02 + (p.tirage(6) - 0.5) * 0.06, manche, graine);
        patine(ctx, contour, p, 0.08);
      },
      () => [eclairage(p, 0, front + 0.2)],
    ),
  ];
}

export function fourDouble(p: Plan) {
  const { l, h, modele, graine } = p;
  const pierre = p.nuance(modele ? '#b9a98d' : '#a59a8c', 1, 0.06);
  const brique = p.nuance(p.teinte ?? '#ad5539', 2, 0.07);
  const cuivre = p.nuance(eclaircir(PALETTE.cuivre, 0.18), 3, 0.06);
  const plan = p.nuance(modele ? '#e4dac4' : '#d8cfbd', 4, 0.04);
  const [x, y] = [l / 2, h / 2];
  const contour = rectangle(0, 0, l, h - 0.02);
  const R = h * 0.33;
  const ecart = l * 0.28;
  const cy = -y + R + 0.1;
  const front = y - 0.34;
  const lb = 0.56;
  return [
    objetMeuble(
      p,
      contour,
      (ctx, env) => {
        socle(ctx, p, -x, x, -y, y - 0.3, pierre);
        // Plan de travail de pierre polie : trois dalles, chant arrondi.
        const parts = [-x, -l * 0.115, l * 0.115, x];
        const y0 = front - 0.12;
        const y1 = y - 0.012;
        for (let i = 0; i < 3; i++) {
          const [a, b] = [parts[i]! + 0.004, parts[i + 1]! - 0.004];
          const dalle = rectangleArrondi((a + b) / 2, (y0 + y1) / 2, b - a, y1 - y0, 0.02);
          moellon(ctx, dalle, plan, graine + 60 + i, { ep: 0.022 });
          veines(ctx, dalle, plan, graine + i, 6);
        }
        ferrure(ctx, 0, y - 0.024, l - 0.02, 0.03, { couleur: cuivre, graine, rivets: 14 });
        for (const s of [-1, 1]) {
          if (modele) dome(ctx, s * ecart, cy, R, p.nuance('#e2c999', 10 + s, 0.05), graine + s, 6);
          else dome(ctx, s * ecart, cy, R, brique, graine + s, 6);
          // Cerclage de cuivre au pied et à mi-hauteur du dôme.
          for (const k of [0.985, 0.72]) {
            const cercle = ovale(s * ecart, cy, R * k, R * k, graine + s, 0.01, 0, 56);
            filet(ctx, cercle, PALETTE.encre, 0.044, true);
            filet(ctx, cercle, cuivre, 0.026, true);
            filet(ctx, cercle.slice(29, 44), alpha(PALETTE.jour, 0.7), 0.011);
          }
          bouche(ctx, env, s * ecart, front, lb, modele ? pierre : eclaircir(brique, 0.08), graine + 5 + s, p.feu);
        }
        hotte(ctx, p, 0, -y + 0.31, l * 0.16, 0.6, modele ? brique : pierre, cuivre);
        // Ouvrage en cours : pâte et rouleau au milieu, pains sortis d'un côté, cruche de l'autre.
        const ym = y - 0.2;
        remplir(ctx, ovale(0, ym, 0.17, 0.1, graine, 0.2), alpha('#fdf6e4', 0.75));
        const pate = ovale(-0.03, ym - 0.03, 0.1, 0.07, graine, 0.08);
        ombreContact(ctx, pate, 0.02, 0.45);
        remplir(ctx, pate, '#f0dfb4');
        bomber(ctx, pate, 0.45);
        contourEncre(ctx, pate, { ep: 0.016, graine });
        rouleau(ctx, 0.015, ym + 0.07, 0.3, -0.08, p.nuance('#b8804a', 7), graine);
        pain(ctx, -x + 0.12, y - 0.24, 0.2, 1.2, graine + 1);
        pain(ctx, -x + 0.2, y - 0.13, 0.19, 0.5, graine + 2);
        pichet(ctx, x - 0.12, y - 0.28, 0.06, '#a5673f', graine + 3, 2.4);
        ecuelle(ctx, x - 0.13, y - 0.125, 0.075, PALETTE.boisClair, '#efe3c2', graine + 4);
        patine(ctx, contour, p, 0.07);
        contourEncre(ctx, contour, { ep: 0.04, graine });
      },
      // Deux bouches : la puissance de la fiche est partagée entre elles.
      () => [-1, 1].map((s) => eclairage(p, s * ecart, front + 0.2, 0.794)),
    ),
  ];
}

/** Grande cheminée commune entre les deux dômes : manteau en pente et conduit cerclé de cuivre. */
function hotte(ctx: Ctx, p: Plan, x: number, y: number, l: number, h: number, teinte: string, cuivre: string): void {
  const bas = rectangle(x, y, l + 0.05, h);
  const haut = rectangle(x, y - h * 0.18, l - 0.04, h * 0.5);
  ombreContact(ctx, bas, 0.06, 0.55);
  for (const [i, k] of [[0, 0.2], [1, -0.2], [2, -0.22], [3, 0.12]] as const) {
    const j = (i + 1) % 4;
    const pan = [bas[i]!, bas[j]!, haut[j]!, haut[i]!];
    remplir(ctx, pan, k > 0 ? eclaircir(teinte, k) : assombrir(teinte, -k));
    // Assises de pierre, parallèles au bord bas.
    for (const t of [0.33, 0.66]) {
      const pt = (a: Vec, b: Vec): Vec => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      filet(ctx, [pt(bas[i]!, haut[i]!), pt(bas[j]!, haut[j]!)], alpha(PALETTE.encre, 0.55), 0.012);
    }
    filet(ctx, [bas[i]!, haut[i]!], alpha(PALETTE.encre, 0.75), 0.014);
  }
  // Joints verticaux du pan de devant, le seul bien visible.
  const [yb, yh] = [bas[2]!.y, haut[2]!.y];
  for (const [k, u] of [[0, -0.12], [0, 0.22], [1, 0.05], [1, -0.27], [2, -0.1], [2, 0.18]] as const) {
    filet(ctx, [{ x: x + u * l, y: yh + ((yb - yh) * k) / 3 }, { x: x + u * l * 1.05, y: yh + ((yb - yh) * (k + 1)) / 3 }], alpha(PALETTE.encre, 0.55), 0.012);
  }
  patine(ctx, bas, p, 0.25);
  contourEncre(ctx, bas, { ep: 0.028, graine: p.graine });
  conduit(ctx, x, y - h * 0.18, l - 0.03, h * 0.52, eclaircir(teinte, 0.1), p.graine + 7, cuivre);
}

/** Rouleau à pâtisserie. */
export function rouleau(ctx: Ctx, x: number, y: number, l: number, angle: number, bois: string, graine: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  for (const s of [-1, 1]) latte(ctx, s * l * 0.42, 0, l * 0.18, 0.022, assombrir(bois, 0.2), { graine, ep: 0.014, arrondi: 0.01 });
  const corps = rectangleArrondi(0, 0, l * 0.68, 0.052, 0.014);
  ombreContact(ctx, corps, 0.025, 0.5);
  remplir(ctx, corps, bois);
  cylindre(ctx, corps, 0.7);
  contourEncre(ctx, corps, { ep: 0.016, graine });
  ctx.restore();
}
