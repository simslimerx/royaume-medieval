import { creerAlea, hacher } from '../alea';
import type { Env, ObjetScene, Vec } from '../contrat';
import { ajouter, contourEncre, remplir, tracer } from '../encre';
import { contourDentele, courbe, ovale, ruban } from '../formes';
import { filet } from '../meubles/outils';
import { PALETTE, alpha, melanger } from '../palette';
import { ombreContact, ombreInterne } from '../volume';
import { type Ctx, type Plaque, eparpiller, fougeres, galets, gelDe, mousser, nappeEau, neigeDe, ruisselet, tacheDeSol, touffes } from './outils';
import type { DemandeLieu, DessinLieu } from './registre';
import { type DemandeRoche, type Roche, TEINTES_ROCHE, creerRoche, ombreRoche, peindreRoche } from './roche';

/** Lieux de roche et d'eau : cascade, source, grotte. */

/** Fabrique de roches d'un même lieu : même pierre, graines différentes. */
function carriere(graine: number, teinte: string, mousse: number) {
  let k = 0;
  const alea = creerAlea(graine + 0.9);
  return (x: number, y: number, rx: number, ry: number, hauteur: number, o: Partial<DemandeRoche> = {}): Roche =>
    creerRoche({ x, y, rx, ry, hauteur, angle: alea.entre(-0.35, 0.35), teinte, mousse: mousse * alea.entre(0.3, 1.4), graine: graine + ++k * 11.3, ...o });
}

const peindreToutes = (ctx: Ctx, env: Env, roches: readonly Roche[], d: DemandeLieu): void => roches.forEach((r) => peindreRoche(ctx, env, r, d.climat));

/** Rideau d'eau qui tombe de `haut` vers `bas` (lignes de gauche à droite) : fils blancs, creux bleus ; figé en partie par le gel. */
function chute(ctx: Ctx, env: Env, haut: readonly [Vec, Vec], bas: readonly [Vec, Vec], graine: number, d: DemandeLieu): void {
  const gel = gelDe(d.climat);
  const en = (u: number, v: number): Vec => {
    const e = v * v * 0.35 + v * 0.65;
    const g = { x: haut[0].x + (bas[0].x - haut[0].x) * e, y: haut[0].y + (bas[0].y - haut[0].y) * v };
    const q = { x: haut[1].x + (bas[1].x - haut[1].x) * e, y: haut[1].y + (bas[1].y - haut[1].y) * v };
    return { x: g.x + (q.x - g.x) * u, y: g.y + (q.y - g.y) * u };
  };
  const cote = (u: number): Vec[] => Array.from({ length: 7 }, (_, i) => en(u, i / 6));
  const forme = [...Array.from({ length: 9 }, (_, i) => ({ x: en(i / 8, 0).x, y: en(i / 8, 0).y + 0.05 * Math.sin(i * 2.1) })), ...cote(1), ...Array.from({ length: 9 }, (_, i) => en(1 - i / 8, 1)), ...cote(0).reverse()];
  const L = Math.hypot(haut[1].x - haut[0].x, haut[1].y - haut[0].y);
  ombreContact(ctx, forme, 0.12, 0.35);
  ctx.save();
  tracer(ctx, forme);
  ctx.clip();
  const g = ctx.createLinearGradient(0, haut[0].y, 0, bas[0].y);
  g.addColorStop(0, '#2f7f9c');
  g.addColorStop(0.22, '#a9d8dc');
  g.addColorStop(0.7, '#8cc6d2');
  g.addColorStop(1, '#eef9f7');
  ctx.fillStyle = g;
  ctx.fill();
  const n = Math.round(L * 17);
  ctx.lineCap = 'round';
  for (const [couleur, part, ep] of [[alpha('#1f6080', 0.55), 0, 0.03], [alpha('#5fa9bd', 0.7), 1, 0.05], [alpha('#fbfffd', 0.92), 2, 0.055], [alpha('#fbfffd', 0.75), 3, 0.025]] as const) {
    ctx.strokeStyle = couleur;
    ctx.lineWidth = ep;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const u = (i + hacher(i, graine, part, 1)) / n;
      const l = 0.25 + 0.5 * hacher(i, graine, part, 2);
      // Le fil glisse vers le bas, en boucle ; il ralentit avec le gel.
      const v0 = ((hacher(i, graine, part, 3) + env.temps * (0.75 - 0.6 * gel)) % 1) * 1.4 - 0.4;
      for (let k = 0; k <= 5; k++) {
        const v = Math.max(0, Math.min(1, v0 + (l * k) / 5));
        const p = en(Math.max(0.01, Math.min(0.99, u + 0.012 * Math.sin(v * 9 + i))), v);
        if (k) ctx.lineTo(p.x, p.y);
        else ctx.moveTo(p.x, p.y);
      }
    }
    ctx.stroke();
  }
  // Colonnes de glace qui descendent des bords vers le milieu.
  if (gel > 0.002) {
    for (let i = 0; i < Math.round(L * 7); i++) {
      const u = (i + 0.5) / Math.round(L * 7);
      const bord = Math.abs(u - 0.5) * 2;
      const l = Math.min(1, gel * (0.35 + 0.75 * bord) * (0.75 + 0.5 * hacher(i, graine, 4)));
      const w = 0.075;
      const [a, b, c] = [en(u - w, 0), en(u + w, 0), en(u, l)];
      const m = en(u + w * 0.8, l * 0.6);
      const m2 = en(u - w * 0.8, l * 0.6);
      ctx.beginPath();
      ajouter(ctx, [a, b, m, c, m2]);
      ctx.fillStyle = alpha(i % 2 ? '#dcecf5' : '#c0dcea', 0.9);
      ctx.fill();
      ctx.strokeStyle = alpha('#5d8fae', 0.7);
      ctx.lineWidth = 0.018;
      ctx.stroke();
      filet(ctx, [en(u - w * 0.4, 0.02), en(u - w * 0.3, l * 0.75)], alpha('#ffffff', 0.85), 0.025);
    }
  }
  // Lèvre : l'eau lisse et sombre juste avant la chute.
  ombreInterne(ctx, forme, 0.12, 0.3);
  ctx.restore();
  for (const c of [cote(0), cote(1)]) filet(ctx, c, alpha(PALETTE.encre, 0.7), 0.035);
}

/** Bouillon d'écume au pied d'une chute, entre deux points. */
function ecume(ctx: Ctx, env: Env, a: Vec, b: Vec, r: number, graine: number, d: DemandeLieu): void {
  const force = 1 - 0.75 * gelDe(d.climat);
  const n = Math.round(Math.hypot(b.x - a.x, b.y - a.y) / (r * 0.33));
  const bulles = Array.from({ length: n * 3 }, (_, i) => {
    const t = (i + hacher(i, graine, 5)) / (n * 3);
    const e = hacher(i, graine, 6);
    const pulse = 1 + 0.16 * Math.sin(env.temps * 3.1 + i * 1.9);
    return { x: a.x + (b.x - a.x) * t + (hacher(i, graine, 7) - 0.5) * r * 0.5, y: a.y + (b.y - a.y) * t + e * r * 1.15 - r * 0.15, r: r * (0.18 + 0.32 * hacher(i, graine, 8)) * (1 - e * 0.55) * pulse * (0.4 + 0.6 * force) };
  });
  const passe = (dx: number, k: number, couleur: string): void => {
    ctx.beginPath();
    for (const q of bulles) {
      ctx.moveTo(q.x + q.r * k, q.y + dx);
      ctx.arc(q.x, q.y + dx, q.r * k, 0, 7);
    }
    ctx.fillStyle = couleur;
    ctx.fill();
  };
  // Embruns, bord bleuté, blanc, éclats.
  const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 + r * 0.3 };
  const R = Math.hypot(b.x - a.x, b.y - a.y) * 0.62 + r;
  const g = ctx.createRadialGradient(m.x, m.y, R * 0.2, m.x, m.y, R);
  g.addColorStop(0, alpha('#f2fbfa', 0.55 * force));
  g.addColorStop(1, alpha('#f2fbfa', 0));
  ctx.fillStyle = g;
  ctx.fillRect(m.x - R, m.y - R, R * 2, R * 2);
  passe(r * 0.08, 1.12, alpha('#4b93ad', 0.6));
  passe(0, 1, '#d3ebee');
  passe(-r * 0.05, 0.72, '#fbfefc');
}

export const cascade: DessinLieu = (d) => {
  const { graine, climat, modele } = d;
  const alea = creerAlea(graine);
  const roc = carriere(graine, melanger(alea.choix(TEINTES_ROCHE), PALETTE.pierreGrise, 0.35), 0.7);
  const rives: { formes: Vec[]; remous: Vec[] }[] = [];
  const chutes: { haut: [Vec, Vec]; bas: [Vec, Vec] }[] = [];
  const fond: Roche[] = [];
  const devant: Roche[] = [];
  let ruisseaux: { pts: Vec[]; l: number }[];
  if (modele === 0) {
    // Falaise en travers, un seul grand saut.
    rives.push({ formes: ovale(0.1, -4.5, 1.5, 1.35, graine, 0.1), remous: [] }, { formes: ovale(0, 2.9, 3.35, 2.35, graine + 1, 0.09), remous: [{ x: -0.6, y: 1.2 }, { x: 0.7, y: 1.3 }] });
    chutes.push({ haut: [{ x: -0.95, y: -3.4 }, { x: 0.95, y: -3.5 }], bas: [{ x: -1.35, y: 1 }, { x: 1.4, y: 1.05 }] });
    ruisseaux = [{ pts: [{ x: 1.2, y: 4.6 }, { x: 1.8, y: 5.5 }, { x: 1.3, y: 6.3 }, { x: 2, y: 7.2 }], l: 0.85 }];
    fond.push(roc(0, -5.6, 1.6, 0.8, 2.6), roc(-2.1, -5, 1.25, 1.1, 3), roc(2.2, -5.1, 1.35, 1.1, 3));
    fond.push(roc(-4.3, -1.6, 1.5, 1.5, 2.2), roc(4.4, -1.7, 1.5, 1.4, 2.4));
    devant.push(roc(-2.05, -3.1, 1.15, 1.2, 3.6), roc(-3.3, -2.2, 1.35, 1.45, 3.1), roc(2.75, -2.75, 1.9, 1.6, 3.6), roc(-2.15, -0.9, 1.15, 1.25, 2.6), roc(2.3, -0.75, 1.05, 1.05, 2.6), roc(3.45, -0.5, 0.95, 0.8, 1.8), roc(-2.9, 0.45, 1, 0.75, 1.6), roc(2.65, 0.55, 0.95, 0.7, 1.4));
    devant.push(roc(-3.6, 1.3, 0.85, 0.7, 0.9), roc(3.7, 1.4, 0.8, 0.7, 0.9), roc(-3.75, 3, 0.55, 0.5, 0.6), roc(3.65, 3.3, 0.6, 0.5, 0.6), roc(-2.6, 4.75, 0.6, 0.45, 0.5), roc(2.7, 4.7, 0.45, 0.38, 0.4), roc(0.1, 5.25, 0.5, 0.35, 0.4), roc(-1.2, 3.1, 0.42, 0.34, 0.4, { mousse: 1 }), roc(1.65, 2.9, 0.33, 0.28, 0.35));
  } else {
    // Trois marches décalées, trois vasques.
    rives.push({ formes: ovale(-1.7, -4.6, 1.45, 1.1, graine, 0.1), remous: [] }, { formes: ovale(-0.75, -1.35, 1.75, 1.05, graine + 1, 0.1), remous: [{ x: -1.4, y: -2 }] }, { formes: ovale(0.6, 1.35, 1.95, 1.1, graine + 2, 0.1), remous: [{ x: 0, y: 0.7 }] }, { formes: ovale(1.3, 4.45, 2.5, 1.55, graine + 3, 0.1), remous: [{ x: 1.1, y: 3.4 }] });
    chutes.push(
      { haut: [{ x: -2.1, y: -3.8 }, { x: -0.75, y: -3.85 }], bas: [{ x: -2.15, y: -2.05 }, { x: -0.55, y: -2 }] },
      { haut: [{ x: -0.75, y: -0.6 }, { x: 0.75, y: -0.7 }], bas: [{ x: -0.7, y: 0.7 }, { x: 0.95, y: 0.7 }] },
      { haut: [{ x: 0.35, y: 2.2 }, { x: 1.9, y: 2.15 }], bas: [{ x: 0.35, y: 3.4 }, { x: 2.2, y: 3.4 }] },
    );
    ruisseaux = [{ pts: [{ x: 2.1, y: 5.6 }, { x: 2.9, y: 6.1 }, { x: 2.8, y: 6.9 }], l: 0.75 }];
    fond.push(roc(-2, -5.7, 1.4, 0.8, 2.6), roc(-3.6, -4.8, 1.1, 1, 2.8), roc(-0.1, -5.1, 1, 0.9, 2.6), roc(-4.4, -2.2, 0.9, 0.9, 1.6), roc(2.6, -3, 1, 0.9, 1.7));
    devant.push(roc(-3.1, -2.9, 1.15, 1.1, 2.7), roc(0.45, -3, 1.3, 1.05, 2.6), roc(-3.1, -1, 0.85, 0.75, 1.9), roc(1.7, -1.5, 0.95, 0.8, 1.9));
    devant.push(roc(-1.95, 0.2, 1.1, 0.75, 1.7), roc(2, -0.1, 0.95, 0.65, 1.6), roc(-1.95, 1.6, 0.75, 0.65, 1.2), roc(2.95, 1.2, 0.75, 0.7, 1.2));
    devant.push(roc(-0.75, 2.85, 1, 0.7, 1), roc(3.05, 2.75, 0.95, 0.65, 1), roc(-1.45, 4.3, 0.55, 0.5, 0.6), roc(4.05, 4.1, 0.55, 0.5, 0.6), roc(-0.6, 5.8, 0.5, 0.4, 0.45), roc(3.6, 5.6, 0.4, 0.35, 0.4), roc(0.3, 4.8, 0.32, 0.27, 0.3, { mousse: 1 }));
  }
  // Paroi sombre et mouillée derrière l'eau : aucun brin d'herbe entre la chute et ses rochers.
  const paroi = chutes.map((c, i) => contourDentele([{ x: c.haut[0].x - 0.75, y: c.haut[0].y - 0.2 }, { x: c.haut[1].x + 0.75, y: c.haut[1].y - 0.2 }, { x: c.bas[1].x + 0.8, y: c.bas[1].y - 0.1 }, { x: c.bas[0].x - 0.8, y: c.bas[0].y - 0.1 }], 0.08, graine + i, 0.3));
  const cailloux: Plaque[] = rives.slice(-1).flatMap((r) => r.formes.filter((p, i) => i % 2 === 0 && p.y > (modele === 0 ? 2.2 : 4)).map((p) => ({ x: p.x * 1.02 + alea.entre(-0.2, 0.2), y: p.y + alea.entre(-0.1, 0.25), r: alea.entre(0.06, 0.15) })));
  const plantes = [...fond, ...devant].filter((r) => Math.abs(r.x) > 2.2).map((r) => ({ x: r.x + Math.sign(r.x) * r.r * 0.9, y: r.y + r.r * 0.75, r: alea.entre(0.38, 0.62) }));
  const herbes = [...plantes.map((p) => ({ x: p.x + 0.3, y: p.y + 0.25 })), ...devant.slice(-6).map((r) => ({ x: r.x, y: r.y + r.r * 0.95 }))];
  const socle = modele === 0 ? ovale(0, -2.2, 4.8, 3.9, graine, 0.06) : ovale(-0.7, -1.4, 3.6, 4.6, graine, 0.06, -0.25);
  return [
    {
      couche: 'exterieurBas',
      dessiner(ctx, env) {
        tacheDeSol(ctx, socle, '#7a7355', graine, 0.8, climat);
        tacheDeSol(ctx, rives[rives.length - 1]!.formes.map((p) => ({ x: p.x * 1.18, y: p.y * 1.09 })), '#6d6a48', graine + 1, 0.75, climat);
        for (const r of ruisseaux) ruisselet(ctx, env, r.pts, r.l, graine, climat);
        peindreToutes(ctx, env, fond, d);
        paroi.forEach((p, i) => {
          remplir(ctx, p, '#4d4654');
          mousser(ctx, eparpiller(p, 14, graine + i).map((q) => ({ ...q, r: 0.2 })), graine + i, climat, '#56743a');
        });
        rives.forEach((r, i) => {
          ombreContact(ctx, r.formes, 0.2, 0.5);
          nappeEau(ctx, env, { forme: r.formes, graine: graine + i, remous: r.remous }, climat);
          contourEncre(ctx, r.formes, { ep: 0.045, graine: graine + i });
        });
        chutes.forEach((c, i) => {
          chute(ctx, env, c.haut, c.bas, graine + i * 5, d);
          ecume(ctx, env, c.bas[0], c.bas[1], modele === 0 ? 0.62 : 0.4, graine + i, d);
        });
        galets(ctx, cailloux, graine, PALETTE.pierreGrise, climat);
        peindreToutes(ctx, env, devant, d);
        touffes(ctx, herbes, 0.27, graine, climat);
        fougeres(ctx, plantes, graine, climat);
      },
      dessinerOmbre: (ctx, env) => [...fond, ...devant].forEach((r) => ombreRoche(ctx, env, r)),
    },
  ];
};

export const source: DessinLieu = (d) => {
  const { graine, climat, modele } = d;
  const alea = creerAlea(graine);
  const roc = carriere(graine, melanger(PALETTE.pierreClaire, PALETTE.pierreGrise, 0.45), 1);
  const vasques = modele === 0 ? [{ x: 0, y: 0, rx: 1.35, ry: 1.1 }] : [{ x: -1.15, y: -1.35, rx: 0.85, ry: 0.68 }, { x: 0.1, y: -0.05, rx: 0.95, ry: 0.75 }, { x: 0.95, y: 1.4, rx: 1.05, ry: 0.8 }];
  const eaux = vasques.map((v, i) => ovale(v.x, v.y, v.rx, v.ry, graine + i, 0.09, 0, 26));
  const derniere = vasques[vasques.length - 1]!;
  const rigole = modele === 0 ? [{ x: 0.6, y: 0.85 }, { x: 0.95, y: 1.6 }, { x: 0.55, y: 2.3 }, { x: 0.95, y: 3.4 }] : [{ x: 1.35, y: 1.95 }, { x: 1.7, y: 2.5 }, { x: 1.5, y: 3 }, { x: 1.9, y: 3.5 }];
  const pierres: Roche[] = [];
  vasques.forEach((v, i) => {
    const suivante = vasques[i + 1];
    const n = modele === 0 ? 12 : 9;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * 6.283 + alea.entre(-0.12, 0.12);
      const sortie = suivante ? Math.atan2(suivante.y - v.y, suivante.x - v.x) : 1.05;
      const entree = i ? Math.atan2(vasques[i - 1]!.y - v.y, vasques[i - 1]!.x - v.x) : -9;
      const ecart = (b: number): number => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
      if (ecart(sortie) < 0.42 || ecart(entree) < 0.62) continue;
      const r = alea.entre(0.24, 0.42);
      pierres.push(roc(v.x + Math.cos(a) * (v.rx + r * 0.62), v.y + Math.sin(a) * (v.ry + r * 0.55), r, r * 0.8, 0.35, { angle: a + 1.57 }));
    }
  });
  // Le rocher d'où sourd l'eau, au fond.
  const tete = vasques[0]!;
  const mere = [roc(tete.x - 0.75, tete.y - tete.ry - 0.62, 0.72, 0.55, 0.9), roc(tete.x + 0.8, tete.y - tete.ry - 0.55, 0.62, 0.5, 0.8), roc(tete.x, tete.y - tete.ry - 0.9, 0.75, 0.55, 1.1)];
  const bec: { haut: [Vec, Vec]; bas: [Vec, Vec] } = { haut: [{ x: tete.x - 0.17, y: tete.y - tete.ry - 0.5 }, { x: tete.x + 0.17, y: tete.y - tete.ry - 0.5 }], bas: [{ x: tete.x - 0.25, y: tete.y - tete.ry + 0.3 }, { x: tete.x + 0.25, y: tete.y - tete.ry + 0.3 }] };
  const sauts = vasques.slice(1).map((v, i): { haut: [Vec, Vec]; bas: [Vec, Vec] } => {
    const u = vasques[i]!;
    const a = Math.atan2(v.y - u.y, v.x - u.x);
    const [nx, ny] = [-Math.sin(a), Math.cos(a)];
    const p = { x: u.x + Math.cos(a) * u.rx * 0.82, y: u.y + Math.sin(a) * u.ry * 0.9 };
    const q = { x: v.x - Math.cos(a) * v.rx * 0.72, y: v.y - Math.sin(a) * v.ry * 0.8 };
    return { haut: [{ x: p.x + nx * 0.24, y: p.y + ny * 0.24 }, { x: p.x - nx * 0.24, y: p.y - ny * 0.24 }], bas: [{ x: q.x + nx * 0.32, y: q.y + ny * 0.32 }, { x: q.x - nx * 0.32, y: q.y - ny * 0.32 }] };
  });
  const plantes = pierres.filter((_, i) => i % 3 === 0).map((r) => ({ x: r.x + (r.x - derniere.x * 0.4) * 0.22, y: r.y + (r.y - derniere.y * 0.4) * 0.22, r: alea.entre(0.28, 0.45) }));
  const herbes = [...pierres, ...mere].map((r) => ({ x: r.x * 1.14 + alea.entre(-0.1, 0.1), y: r.y * 1.14 + alea.entre(0, 0.2) }));
  const cailloux = eparpiller(ruban(courbe(rigole, 5), 1.1), 22, graine).map((p, i) => ({ ...p, r: 0.04 + 0.08 * hacher(i, graine) })).filter((p) => p.y > derniere.y + derniere.ry * 0.95);
  const nenuphars = eaux.length === 1 ? [{ x: 0.55, y: -0.25, r: 0.17 }, { x: 0.78, y: 0.08, r: 0.13 }, { x: -0.7, y: 0.4, r: 0.15 }] : [{ x: 1.45, y: 1.55, r: 0.15 }, { x: 0.45, y: 1.75, r: 0.12 }];
  return [
    {
      couche: 'exterieurBas',
      dessiner(ctx, env) {
        const gel = gelDe(climat);
        vasques.forEach((v, i) => tacheDeSol(ctx, ovale(v.x, v.y, v.rx + 1.1, v.ry + 1, graine + i, 0.08), '#5f6a3a', graine + i, 0.6, climat));
        ruisselet(ctx, env, rigole, 0.44, graine, climat);
        eaux.forEach((e, i) => {
          ombreContact(ctx, e, 0.2, 0.5);
          nappeEau(ctx, env, { forme: e, graine: graine + i, remous: [i ? sauts[i - 1]!.bas[0] : bec.bas[0]] }, climat);
          contourEncre(ctx, e, { ep: 0.04, graine: graine + i });
        });
        // Nénuphars, qui s'effacent quand la glace vient.
        ctx.save();
        ctx.globalAlpha *= 1 - gel;
        nenuphars.forEach((p, i) => {
          const a = hacher(i, graine, 9) * 6.28;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.arc(p.x, p.y, p.r, a, a + 5.7);
          ctx.closePath();
          ctx.fillStyle = i % 2 ? '#5f9a45' : '#4a8a48';
          ctx.strokeStyle = PALETTE.encre;
          ctx.lineWidth = 0.028;
          ctx.stroke();
          ctx.fill();
        });
        ctx.restore();
        peindreToutes(ctx, env, mere, d);
        [bec, ...sauts].forEach((c, i) => {
          chute(ctx, env, c.haut, c.bas, graine + i, d);
          ecume(ctx, env, c.bas[0], c.bas[1], 0.2, graine + i, d);
        });
        galets(ctx, cailloux, graine, PALETTE.pierreGrise, climat);
        peindreToutes(ctx, env, pierres, d);
        touffes(ctx, herbes, 0.22, graine, climat);
        fougeres(ctx, plantes, graine, climat);
      },
      dessinerOmbre: (ctx, env) => [...mere, ...pierres].forEach((r) => ombreRoche(ctx, env, r)),
    },
  ];
};

export const grotte: DessinLieu = (d) => {
  const { graine, climat, modele } = d;
  const alea = creerAlea(graine);
  const moussue = modele === 1;
  const roc = carriere(graine, moussue ? melanger(PALETTE.pierre, PALETTE.pierreGrise, 0.6) : melanger(PALETTE.pierreGrise, '#aaa4b4', 0.4), moussue ? 1.6 : 0.5);
  const w = moussue ? 1.75 : 1.35;
  // Le massif : son front, au sud, se creuse en arche au-dessus de l'entrée.
  const front = [[w + 1.7, 0.7], [w + 0.35, 0.95], [w * 0.72, 0.1], [0, -0.35], [-w * 0.72, 0.1], [-w - 0.35, 0.95], [-w - 1.7, 0.7]] as const;
  const dos = [[-4.7, -0.9], [-4.4, -2.9], [-2.7, -4.5], [-0.4, -5], [2.2, -4.7], [4.2, -3.2], [4.8, -1]] as const;
  const massif = creerRoche({ contour: [...front, ...dos].map(([x, y]) => ({ x: x + alea.entre(-0.14, 0.14), y: y + alea.entre(-0.1, 0.1) })), rx: 4.4, ry: 2.9, hauteur: 3.2, graine: graine + 3, teinte: roc(0, 0, 1, 1, 1).teinte, plat: 0.8, mousse: moussue ? 1.2 : 0.35, lichen: 0.5 });
  const fond = [roc(-3.6, -3.9, 1.1, 0.9, 1.6), roc(3.8, -3.9, 1, 0.9, 1.5), roc(0.9, -5.2, 1.2, 0.7, 1.4)];
  // Gros blocs empilés sur le dos du massif : ils lui donnent son relief.
  const dessus = [roc(-2.55, -2.85, 1.55, 1.15, 1.2), roc(2.5, -3.05, 1.45, 1.05, 1.1), roc(0.15, -3.55, 1.5, 0.95, 1.3), roc(-3.35, -1.35, 1.05, 0.85, 0.9), roc(3.45, -1.55, 1, 0.8, 0.9), roc(-0.95, -2.2, 1.15, 0.85, 1), roc(1.25, -1.95, 1.2, 0.85, 1)];
  const flancs = [roc(-w - 1.45, 1.35, 1.35, 1, 2), roc(w + 1.5, 1.3, 1.4, 1, 2.1), roc(-w - 2.75, 0.6, 0.95, 0.85, 1.4), roc(w + 2.85, 0.5, 0.9, 0.85, 1.4), roc(-w - 0.6, 2.4, 0.62, 0.5, 0.8), roc(w + 0.75, 2.45, 0.68, 0.52, 0.8), roc(-w - 1.7, 2.7, 0.42, 0.36, 0.5), roc(w + 1.9, 2.55, 0.36, 0.32, 0.4), roc(w * 0.6, 3.7, 0.28, 0.24, 0.3), roc(-w * 0.9, 3.9, 0.22, 0.19, 0.25)];
  const seuil = contourDentele([{ x: -w, y: -1 }, { x: w, y: -1 }, { x: w * 1.02, y: 1.6 }, { x: w * 1.2, y: 3 }, { x: w * 0.8, y: 4.6 }, { x: 0.1, y: 5.3 }, { x: -w * 0.8, y: 4.5 }, { x: -w * 1.15, y: 3 }, { x: -w * 1.02, y: 1.6 }], 0.12, graine, 0.24);
  const cailloux = eparpiller(seuil, 34, graine).filter((p) => p.y > 1.4).map((p, i) => ({ ...p, r: 0.04 + 0.08 * hacher(i, graine) }));
  const lianes = Array.from({ length: moussue ? 13 : 6 }, (_, i) => {
    const x = (i / (moussue ? 12 : 5) - 0.5) * 2 * w * 0.95 + alea.entre(-0.1, 0.1);
    const y = -0.4 + 1.2 * (x / w) ** 2 * 0.8;
    return Array.from({ length: 5 }, (_, k) => ({ x: x + alea.entre(-0.07, 0.07), y: y + k * alea.entre(0.13, 0.27) }));
  });
  const mousse = moussue ? eparpiller(massif.pied, 34, graine + 5).map((p) => ({ ...p, r: alea.entre(0.16, 0.42) })) : [];
  const plantes = [...flancs.slice(0, 6), ...fond].map((r) => ({ x: r.x + Math.sign(r.x) * r.r * 0.75, y: r.y + r.r * 0.7, r: alea.entre(0.35, moussue ? 0.7 : 0.5) }));
  const herbes = [...flancs, ...fond].flatMap((r) => [{ x: r.x + r.r * 0.6, y: r.y + r.r * 0.8 }, { x: r.x - r.r * 0.8, y: r.y + r.r * 0.6 }]);
  return [
    {
      couche: 'exterieurBas',
      dessiner(ctx, env) {
        tacheDeSol(ctx, ovale(0, -1.2, 5.3, 4.3, graine, 0.06), '#6f6a4c', graine, 0.7, climat);
        tacheDeSol(ctx, ovale(0, 3.6, w + 0.9, 2.5, graine, 0.08), '#8a6b45', graine + 1, 0.8, climat);
        tacheDeSol(ctx, seuil, '#6f553f', graine + 2, 0.75, climat);
        galets(ctx, cailloux, graine, PALETTE.pierreGrise, climat);
        peindreToutes(ctx, env, fond, d);
        // La nuit de la grotte : elle monte dès l'entrée.
        ctx.save();
        ctx.beginPath();
        ajouter(ctx, [{ x: -w * 1.35, y: -1.4 }, { x: w * 1.35, y: -1.4 }, { x: w * 1.35, y: 3.1 }, { x: -w * 1.35, y: 3.1 }]);
        ctx.clip();
        const g = ctx.createRadialGradient(0, -0.7, 0.5, 0, -0.5, 3.4);
        g.addColorStop(0, '#0d0914');
        g.addColorStop(0.45, alpha('#140d1c', 0.97));
        g.addColorStop(0.7, alpha('#1b1224', 0.62));
        g.addColorStop(1, alpha('#1b1224', 0));
        ctx.fillStyle = g;
        ctx.fillRect(-w * 1.35, -1.4, w * 2.7, 4.5);
        ctx.restore();
        // Dents de pierre à demi noyées dans l'ombre.
        for (let i = 0; i < 5; i++) {
          const x = (i / 4 - 0.5) * w * 1.5;
          const s = 0.1 + 0.09 * hacher(i, graine, 3);
          const p = ovale(x, 0.95 + 0.3 * hacher(i, graine, 4), s, s * 0.8, i, 0.15, 0, 9);
          remplir(ctx, p, alpha('#4a4152', 0.55));
          contourEncre(ctx, p, { ep: 0.02, graine: i, couleur: alpha(PALETTE.encre, 0.6) });
        }
        peindreRoche(ctx, env, massif, climat);
        peindreToutes(ctx, env, dessus, d);
        ctx.save();
        ctx.globalAlpha *= 1 - neigeDe(climat);
        mousser(ctx, mousse, graine, climat);
        ctx.restore();
        peindreToutes(ctx, env, flancs, d);
        lianes.forEach((l, i) => {
          filet(ctx, courbe(l, 3), alpha(PALETTE.encre, 0.9), 0.06);
          filet(ctx, courbe(l, 3), '#4c6b2f', 0.03);
          mousser(ctx, l.map((p, k) => ({ ...p, r: 0.09 - k * 0.012 })), graine + i, climat, '#5c8a37');
        });
        touffes(ctx, herbes, 0.24, graine, climat);
        fougeres(ctx, plantes, graine, climat);
      },
      dessinerOmbre: (ctx, env) => [...fond, massif, ...flancs].forEach((r) => ombreRoche(ctx, env, r)),
    } satisfies ObjetScene,
  ];
};
