import { type MateriauToit, TOITS } from '../../donnees/materiaux';
import { creerAlea, hacher } from '../alea';
import type { Env, Vec } from '../contrat';
import { TRAIT, ajouter, contourEncre, ligneEncre, petitsTraits, remplir, tracer } from '../encre';
import { aire, boite, decaler, ovale, rectangle, tourner } from '../formes';
import { neigeSur } from '../exterieur/neige';
import { etatDe } from '../exterieur/saisons';
import { PALETTE, alpha, assombrir, eclaircir, melanger, varierDe } from '../palette';
import { ardoises, bardeaux, blocsPierre, chaume, planches, tuiles } from '../textures';
import { biseau, eclairerPan, ombreContact, ombreVolume, versLumiere } from '../volume';
import type { LigneToit, Pan, Toit } from './geometrie-toit';
import { creteLauzes, creteMetal } from './textures-riches';
import { enneigerCrete, enneigerPans, ourlerNeige } from './toit-neige';
import { type Couvrir, type ToitUse, ternir, trouer, vieillir, vieuxDe } from './toit-use';
import { type ToitDuMoment, couvrirRiche, poserEpis } from './toits-riches';

type Ctx = CanvasRenderingContext2D;

export function materiauToit(id: string): MateriauToit {
  const m = TOITS[id];
  if (!m) throw new Error(`Toit inconnu : ${id}`);
  return m;
}

/** Pas des rangs et largeur des écailles, pour poser des pièces de rechange au bon endroit. */
const ECAILLE = { tuiles: [0.27, 0.22], ardoise: [0.26, 0.28], bardeaux: [0.38, 0.19] } as const;

/** Exécute `f` avec l'origine posée sur l'égout du pan : les rangs finissent pile au bord. */
function depuisEgout(ctx: Ctx, pan: Pan, retrait: number, f: (vers: (p: Vec) => Vec) => void): void {
  // Projection de l'origine sur l'égout : deux pans dans le même plan ont ainsi les mêmes rangs.
  const f0 = pan.altitude;
  // Pente 1 le plus souvent ; un pan plus ou moins raide compte ses rangs depuis le même égout.
  const n2 = f0.a * f0.a + f0.b * f0.b;
  const k = Math.abs(n2 - 1) < 1e-6 ? f0.c - retrait : (f0.c - retrait * Math.sqrt(n2)) / n2;
  const o = { x: -f0.a * k, y: -f0.b * k };
  ctx.save();
  ctx.translate(o.x, o.y);
  f((p) => ({ x: p.x - o.x, y: p.y - o.y }));
  ctx.restore();
}

function couvrir(ctx: Ctx, m: MateriauToit, poly: readonly Vec[], angle: number, graine: number, teinte: string): void {
  const o = { graine, angle, usure: m.usure, teinte };
  if (m.texture === 'chaume') chaume(ctx, poly, o);
  else if (m.texture === 'tuiles') tuiles(ctx, poly, { ...o, rang: ECAILLE.tuiles[0], largeur: ECAILLE.tuiles[1] });
  else if (m.texture === 'ardoise') ardoises(ctx, poly, { ...o, rang: ECAILLE.ardoise[0], largeur: ECAILLE.ardoise[1] });
  else bardeaux(ctx, poly, { ...o, rang: ECAILLE.bardeaux[0], largeur: ECAILLE.bardeaux[1] });
}

/** Un point au hasard dans un polygone convexe, à `marge` du bord ; null si rien ne convient. */
function pointDans(poly: readonly Vec[], alea: { entre(a: number, b: number): number }, marge: number): Vec | null {
  const b = boite(poly);
  const s = Math.sign(aire(poly));
  for (let i = 0; i < 24; i++) {
    const p = { x: alea.entre(b.x0, b.x1), y: alea.entre(b.y0, b.y1) };
    const ok = poly.every((u, k) => {
      const v = poly[(k + 1) % poly.length]!;
      const l = Math.hypot(v.x - u.x, v.y - u.y) || 1;
      return (((v.x - u.x) * (p.y - u.y) - (v.y - u.y) * (p.x - u.x)) / l) * s > marge;
    });
    if (ok) return p;
  }
  return null;
}

function decouper(ctx: Ctx, polys: readonly (readonly Vec[])[], f: () => void): void {
  ctx.save();
  ctx.beginPath();
  for (const p of polys) ajouter(ctx, p);
  ctx.clip();
  f();
  ctx.restore();
}

/** Mousse : plaques étirées dans la pente, surtout près de l'égout et dans les noues, là où l'eau reste. */
function mousse(ctx: Ctx, pan: Pan, toit: Toit, graine: number, quantite: number): void {
  const alea = creerAlea(graine);
  const surface = pan.visibles.reduce((s, p) => s + Math.abs(aire(p)), 0);
  const nb = Math.round(surface * quantite * 0.8);
  const noues = toit.lignes.filter((l) => l.type === 'noue');
  const humide = (p: Vec): number => {
    const d = noues.map((l) => {
      const t = Math.max(0, Math.min(1, ((p.x - l.a.x) * (l.b.x - l.a.x) + (p.y - l.a.y) * (l.b.y - l.a.y)) / ((l.b.x - l.a.x) ** 2 + (l.b.y - l.a.y) ** 2)));
      return Math.hypot(l.a.x + (l.b.x - l.a.x) * t - p.x, l.a.y + (l.b.y - l.a.y) * t - p.y);
    });
    return Math.min(toit.altitude(p), ...d);
  };
  const lots = [new Path2D(), new Path2D(), new Path2D()] as const;
  for (let i = 0; i < nb; i++) {
    const essais = Array.from({ length: 3 }, () => pointDans(alea.choix(pan.visibles), alea, 0.02)).filter((p) => p !== null);
    const c = essais.sort((p, q) => humide(p) - humide(q))[0];
    if (!c) continue;
    const r = alea.entre(0.08, 0.2) * (humide(c) < 0.6 ? 1.5 : 1);
    const n = Math.round(r * 110);
    for (let k = 0; k < n; k++) {
      const a = alea.entre(0, 6.283);
      const d = r * alea.suivant() ** 0.8;
      const q = alea.entre(0.014, 0.05) * (1.15 - d / r / 2);
      const e = tourner({ x: Math.cos(a) * d * 1.35, y: Math.sin(a) * d * 0.65 }, pan.angle);
      const lot = lots[k % 3]!;
      lot.moveTo(c.x + e.x + q, c.y + e.y);
      lot.arc(c.x + e.x, c.y + e.y, q, 0, 7);
    }
  }
  ctx.strokeStyle = alpha(assombrir(PALETTE.herbeFoncee, 0.5), 0.5);
  ctx.lineWidth = 0.02;
  lots.forEach((l) => ctx.stroke(l));
  [assombrir(PALETTE.mousse, 0.3), PALETTE.mousse, melanger(PALETTE.mousse, PALETTE.herbeClaire, 0.35)].forEach((c, k) => {
    ctx.fillStyle = alpha(c, 0.8);
    ctx.fill(lots[k]!);
  });
}

/** Tuiles remplacées : même forme, autre cuisson. */
function rechanges(ctx: Ctx, m: MateriauToit, pan: Pan, graine: number, retrait: number): void {
  if (m.texture !== 'tuiles' && m.texture !== 'ardoise' && m.texture !== 'bardeaux') return;
  const [rang, largeur] = ECAILLE[m.texture];
  const alea = creerAlea(graine);
  const surface = pan.visibles.reduce((s, p) => s + Math.abs(aire(p)), 0);
  const nb = Math.round((surface / 10) * m.rapiecages * 3 + alea.suivant());
  depuisEgout(ctx, pan, retrait, (vers) => {
    ctx.rotate(pan.angle);
    for (let i = 0; i < nb; i++) {
      const c = pointDans(alea.choix(pan.visibles), alea, 0.35);
      if (!c) continue;
      const q = tourner(vers(c), -pan.angle);
      const clair = alea.chance(0.5);
      const teinte = clair ? melanger(m.teinteClaire, PALETTE.toitChaume, 0.3) : assombrir(m.teinte, 0.3);
      const r0 = Math.floor(q.x / rang);
      const k0 = Math.floor(q.y / largeur);
      const n = alea.entier(1, 5);
      for (let k = n - 1; k >= 0; k--) {
        const r = r0 + (k % 2 ? 0 : 1);
        const x1 = (r + 1) * rang;
        const y0 = (k0 + Math.floor(k / 2) + (r & 1) * 0.5) * largeur;
        const x0 = x1 - rang * 1.05;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        if (m.texture === 'tuiles') {
          ctx.lineTo(x1 - rang * 0.3, y0);
          ctx.bezierCurveTo(x1 + rang * 0.06, y0, x1 + rang * 0.06, y0 + largeur, x1 - rang * 0.3, y0 + largeur);
        } else {
          ctx.lineTo(x1, y0);
          ctx.lineTo(x1, y0 + largeur);
        }
        ctx.lineTo(x0, y0 + largeur);
        ctx.closePath();
        ctx.fillStyle = varierDe(teinte, alea.suivant(), alea.suivant(), 0.1);
        ctx.fill();
        ctx.strokeStyle = alpha(assombrir(m.teinte, 0.75), 0.9);
        ctx.lineWidth = TRAIT.detail * 1.3;
        ctx.stroke();
      }
    }
  });
}

/** Rapiéçage de chaume : une botte plus fraîche, tenue par des baguettes liées ; parfois des planches clouées. */
function rapiecer(ctx: Ctx, m: MateriauToit, pans: readonly Pan[], graine: number, vieux = 0): void {
  const alea = creerAlea(graine);
  const grands = pans
    .flatMap((pan) => pan.visibles.map((poly) => ({ pan, poly, s: Math.abs(aire(poly)) })))
    .filter((v) => v.s > 1.6)
    .sort((a, b) => b.s - a.s);
  const surface = grands.reduce((s, v) => s + v.s, 0);
  const nb = Math.round((surface / 10) * m.rapiecages);
  const poses: Vec[] = [];
  for (let i = 0; i < nb * 3 && poses.length < nb && grands.length; i++) {
    const { pan, poly } = grands[i % grands.length]!;
    const c = pointDans(poly, alea, 0.55);
    if (!c || poses.some((p) => Math.hypot(p.x - c.x, p.y - c.y) < 1.5)) continue;
    const k = poses.length;
    poses.push(c);
    ctx.save();
    ctx.translate(c.x, c.y);
    if (k % 3 === 1) {
      // Trois planches de travers.
      ctx.rotate(pan.angle + alea.entre(-0.12, 0.12));
      for (let j = 0; j < 3; j++) {
        const p = rectangle(alea.entre(-0.07, 0.07), (j - 1) * 0.21, alea.entre(0.85, 1.1), 0.19, alea.entre(-0.05, 0.05));
        ombreContact(ctx, p, 0.09, 0.45);
        planches(ctx, p, { graine: graine + j, teinte: varierDe(melanger(PALETTE.bois, PALETTE.pierreGrise, 0.35), alea.suivant(), 0.5, 0.12), largeur: 0.3, longueur: 3, usure: 0.7 });
        biseau(ctx, p, 0.03, 0.8);
        contourEncre(ctx, p, { ep: TRAIT.fin * 1.3, graine: graine + j });
      }
      const barre = rectangle(-0.02, 0, 0.1, 0.72, 0.06);
      remplir(ctx, barre, assombrir(PALETTE.bois, 0.2));
      contourEncre(ctx, barre, { ep: TRAIT.fin, graine });
    } else {
      ctx.rotate(pan.angle);
      const l = alea.entre(0.85, 1.25);
      const h = alea.entre(0.75, 1.15);
      // Botte peignée vers le bas : bords irréguliers en haut et en bas, droits sur les côtés.
      const bord: Vec[] = [];
      const n = 14;
      for (let j = 0; j <= n; j++) bord.push({ x: -l / 2 + alea.entre(-0.05, 0.05), y: h / 2 - (h * j) / n });
      for (let j = 0; j <= n * 2; j++) bord.push({ x: l / 2 + alea.entre(-0.1, 0.06), y: -h / 2 + (h * j) / (n * 2) });
      ombreContact(ctx, bord.map((p) => ({ x: p.x + 0.03, y: p.y })), 0.13, 0.55);
      const fraiche = k % 3 === 0;
      chaume(ctx, bord, { graine: graine + k * 5, angle: 0, usure: 0.3, teinte: fraiche ? (vieux ? melanger(eclaircir(PALETTE.paille, 0.16), m.teinte, Math.min(0.9, vieux * 1.1)) : eclaircir(PALETTE.paille, 0.16)) : melanger(m.teinte, PALETTE.boisFonce, 0.38) });
      contourEncre(ctx, bord, { ep: TRAIT.fin * 1.2, graine: graine + k, couleur: assombrir(m.teinte, 0.72) });
      baguette(ctx, { x: -l * 0.24, y: -h / 2 - 0.05 }, { x: -l * 0.22, y: h / 2 + 0.05 }, graine + k);
      baguette(ctx, { x: l * 0.2, y: -h / 2 - 0.04 }, { x: l * 0.23, y: h / 2 + 0.06 }, graine + k + 3);
    }
    ctx.restore();
  }
}

/** Baguette de noisetier qui tient la paille, avec ses liens. */
function baguette(ctx: Ctx, a: Vec, b: Vec, graine: number): void {
  ligneEncre(ctx, a, b, { ep: 0.062, graine, effile: false, tremblement: 0.02 });
  ligneEncre(ctx, a, b, { ep: 0.034, graine, effile: false, tremblement: 0.02, couleur: PALETTE.boisClair });
  const l = Math.hypot(b.x - a.x, b.y - a.y);
  const n = Math.max(2, Math.round(l / 0.4));
  const [ux, uy] = [(b.x - a.x) / l, (b.y - a.y) / l];
  for (let i = 0; i < n; i++) {
    const t = ((i + 0.5) / n) * l;
    const p = { x: a.x + ux * t, y: a.y + uy * t };
    ligneEncre(ctx, { x: p.x - uy * 0.055, y: p.y + ux * 0.055 }, { x: p.x + uy * 0.055, y: p.y - ux * 0.055 }, { ep: 0.022, graine: graine + i });
  }
}

/** Faîtage ou arêtier, posé dans le repère de la ligne : x de 0 à l. */
function crete(ctx: Ctx, ligne: LigneToit, style: MateriauToit['faitage'], m: MateriauToit, graine: number): void {
  const { a, b, type } = ligne;
  const l = Math.hypot(b.x - a.x, b.y - a.y);
  if (l < 0.12) return;
  const faite = type === 'faitage';
  ctx.save();
  ctx.translate(a.x, a.y);
  ctx.rotate(Math.atan2(b.y - a.y, b.x - a.x));
  if (style === 'metal' || style === 'lauzes') {
    if (style === 'lauzes') creteLauzes(ctx, l, faite ? 0.42 : 0.3, [m.teinte, ...(m.teintes ?? [])], graine);
    else creteMetal(ctx, faite ? -0.05 : 0, faite ? l + 0.05 : l, faite ? 0.2 : 0.14, m.teinteFaitage ?? m.teinteClaire, faite, graine);
    ctx.restore();
    return;
  }
  const L = versLumiere(ctx);
  const large = style === 'paille' ? (faite ? 0.52 : 0.3) : style === 'pierre' ? 0.26 : style === 'planches' ? 0.24 : 0.2;
  const debut = faite ? -large * 0.3 : 0;
  const fin = faite ? l + large * 0.3 : l;
  const bande = rectangle((debut + fin) / 2, 0, fin - debut, large);
  // Ombre de la crête sur le pan opposé à la lumière.
  if (style !== 'paille' || faite) {
    ctx.fillStyle = alpha(PALETTE.fondOmbre, 0.3);
    tracer(ctx, bande.map((p) => ({ x: p.x, y: p.y - L.y * 0.075 })));
    ctx.fill();
  }
  if (style === 'pierre') {
    ctx.save();
    ctx.translate(0, -large / 2);
    blocsPierre(ctx, bande.map((p) => ({ x: p.x, y: p.y + large / 2 })), { graine, teinte: PALETTE.pierreClaire, hauteur: large, largeur: 0.4, usure: 0.5 });
    ctx.restore();
    biseau(ctx, bande, 0.06, 0.7);
    contourEncre(ctx, bande, { ep: TRAIT.moyen, graine });
  } else if (style === 'tuiles') {
    // Tuiles faîtières bombées, du bas (x = l) vers le haut.
    const pas = 0.27;
    const haut = ligne.type === 'aretier';
    const n = Math.max(1, Math.round((fin - debut) / pas));
    const p = (fin - debut) / n;
    for (let i = haut ? n - 1 : 0; haut ? i >= 0 : i < n; i += haut ? -1 : 1) {
      const x = debut + i * p;
      const c = varierDe(m.teinteFaitage ?? m.teinteClaire, hacher(i, graine, 1), hacher(i, graine, 2), 0.13);
      ctx.beginPath();
      ctx.moveTo(x - 0.03, -large * 0.42);
      ctx.lineTo(x + p * 0.8, -large / 2);
      ctx.quadraticCurveTo(x + p * 1.16, 0, x + p * 0.8, large / 2);
      ctx.lineTo(x - 0.03, large * 0.42);
      ctx.closePath();
      ctx.fillStyle = c;
      ctx.fill();
      ctx.lineWidth = TRAIT.fin * 1.15;
      ctx.strokeStyle = assombrir(m.teinte, 0.75);
      ctx.stroke();
      ctx.fillStyle = alpha(PALETTE.jour, 0.32);
      ctx.fillRect(x + 0.02, L.y * large * 0.22 - 0.018, p * 0.7, 0.036);
      ctx.fillStyle = alpha(PALETTE.fondOmbre, 0.2);
      ctx.fillRect(x + 0.02, -L.y * large * 0.32 - 0.025, p * 0.75, 0.05);
    }
  } else if (style === 'planches') {
    planches(ctx, bande, { graine, teinte: eclaircir(m.teinte, 0.1), largeur: large / 2, longueur: 1.6, usure: 0.6 });
    biseau(ctx, bande, 0.04, 0.6);
    contourEncre(ctx, bande, { ep: TRAIT.fin * 1.3, graine });
  } else if (faite) {
    // Bourrelet de paille à cheval sur le faîte, tenu par deux baguettes et des croisillons.
    const bord = (s: number): Vec[] => {
      const res: Vec[] = [];
      const n = Math.round((fin - debut) / 0.07);
      for (let i = 0; i <= n; i++) res.push({ x: debut + ((fin - debut) * i) / n, y: s * (large / 2 + (hacher(i, graine, s + 2) - 0.5) * 0.1) });
      return res;
    };
    const forme = [...bord(-1), ...bord(1).reverse()];
    const moitie = (s: number): Vec[] => [{ x: debut - 0.1, y: 0 }, { x: fin + 0.1, y: 0 }, { x: fin + 0.1, y: s * large }, { x: debut - 0.1, y: s * large }];
    decouper(ctx, [forme], () => {
      for (const s of [-1, 1]) {
        chaume(ctx, moitie(s), { graine: graine + s, angle: (s * Math.PI) / 2, teinte: eclaircir(m.teinte, 0.2), usure: 0.35 });
        eclairerPan(ctx, moitie(s), (s * Math.PI) / 2, 0.3);
      }
    });
    contourEncre(ctx, forme, { ep: TRAIT.fin * 1.3, graine, couleur: assombrir(m.teinte, 0.75) });
    for (const s of [-1, 1]) baguette(ctx, { x: debut + 0.05, y: s * large * 0.3 }, { x: fin - 0.05, y: s * large * 0.3 }, graine + s);
    const n = Math.max(2, Math.round(l / 0.36));
    for (let i = 0; i < n; i++) {
      const x = debut + ((fin - debut) * (i + 0.12)) / n;
      const x2 = debut + ((fin - debut) * (i + 0.88)) / n;
      for (const s of [-1, 1]) {
        ligneEncre(ctx, { x, y: s * large * 0.28 }, { x: x2, y: -s * large * 0.28 }, { ep: 0.045, graine: graine + i });
        ligneEncre(ctx, { x, y: s * large * 0.28 }, { x: x2, y: -s * large * 0.28 }, { ep: 0.022, graine: graine + i, couleur: PALETTE.boisClair });
      }
    }
  } else {
    // Arêtier de chaume : simple pli adouci, brins croisés.
    ctx.lineWidth = 0.02;
    for (const [k, c] of [[0, assombrir(m.teinte, 0.45)], [1, m.teinte], [2, eclaircir(m.teinteClaire, 0.18)]] as const) {
      ctx.strokeStyle = c;
      ctx.beginPath();
      for (let i = 0; i < l / 0.035; i++) {
        const h = hacher(i, graine, k);
        const x = i * 0.035;
        const s = h < 0.5 ? -1 : 1;
        ctx.moveTo(x, s * 0.02);
        ctx.quadraticCurveTo(x + 0.06, s * 0.06, x + 0.12 + h * 0.08, s * (0.08 + 0.1 * hacher(i, graine, k + 5)));
      }
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** Bord du toit : franges de paille ou encre franche. */
function bordure(ctx: Ctx, m: MateriauToit, ligne: LigneToit, dehors: Vec, face: number, graine: number): void {
  const { a, b } = ligne;
  const l = Math.hypot(b.x - a.x, b.y - a.y);
  if (m.texture !== 'chaume') {
    ligneEncre(ctx, a, b, { ep: TRAIT.fort, graine, effile: false });
    return;
  }
  const u = { x: (b.x - a.x) / l, y: (b.y - a.y) / l };
  const o = 0.12 - face * 0.24;
  const lum = (c: string): string => (o > 0 ? assombrir(c, o) : eclaircir(c, -o));
  const teintes = [assombrir(m.teinte, 0.68), lum(assombrir(m.teinte, 0.34)), lum(m.teinte), lum(eclaircir(m.teinte, 0.24))];
  teintes.forEach((c, k) => {
    ctx.strokeStyle = c;
    ctx.lineWidth = k ? 0.022 : 0.05;
    ctx.beginPath();
    for (let i = 0; i * 0.03 < l; i++) {
      const h = hacher(i, graine, k);
      if (k && h < 0.35) continue;
      const t = i * 0.03;
      const d = (k ? 0.03 : 0.05) + 0.1 * hacher(i, graine, 9);
      const biais = (hacher(i, graine, k + 20) - 0.5) * 0.1;
      const r = k ? 0.06 + 0.26 * hacher(i, graine, k + 30) : 0;
      ctx.moveTo(a.x + u.x * t - dehors.x * r, a.y + u.y * t - dehors.y * r);
      ctx.lineTo(a.x + u.x * (t + biais) + dehors.x * d, a.y + u.y * (t + biais) + dehors.y * d);
    }
    ctx.stroke();
  });
}

/** `use` : ce que l'âge et les accidents en ont fait (`lireUsure`). Absent ou null : toit neuf, sans rien de plus à calculer. */
export function dessinerToit(ctx: Ctx, toit: Toit, recu: ToitDuMoment, graine: number, use: ToitUse | null = null): void {
  const m = use ? ternir(recu, use) : recu;
  const retrait = m.texture === 'chaume' ? -0.17 : 0.045;
  ctx.lineCap = 'round';
  const visibles = toit.pans.filter((p) => p.visibles.length);
  const L = versLumiere(ctx);
  /** 1 = le pan regarde la lumière, -1 = il lui tourne le dos. */
  const face = (angle: number): number => Math.cos(angle) * L.x + Math.sin(angle) * L.y;
  // Un ton par maison, un ton par pan.
  const ton = (c: string): string => varierDe(c, hacher(graine, 1), hacher(graine, 2), 0.1);
  // Les pans d'un même plan (deux pièces alignées) sont peints comme un seul.
  const plans: Pan[][] = [];
  for (const pan of visibles) {
    const meme = plans.find(([p]) => Math.hypot(p!.altitude.a - pan.altitude.a, p!.altitude.b - pan.altitude.b, p!.altitude.c - pan.altitude.c) < 0.01);
    if (meme) meme.push(pan);
    else plans.push([pan]);
  }
  plans.forEach((groupe, i) => {
    const pan = groupe[0]!;
    const { angle } = pan;
    const f = face(angle);
    const teinte = ton(melanger(m.teinte, m.teinteClaire, Math.max(0, Math.min(1, 0.5 + f * 0.8))));
    // L'éclairage doit couvrir tous les morceaux du plan, même ceux que `calculerToit` a rangés dans un autre pan.
    const b = boite(groupe.flatMap((p) => p.visibles.flat()).map((p) => tourner(p, -angle)));
    const etendue = [{ x: b.x0, y: b.y0 }, { x: b.x1, y: b.y0 }, { x: b.x1, y: b.y1 }, { x: b.x0, y: b.y1 }].map((p) => tourner(p, angle));
    for (const poly of groupe.flatMap((p) => p.visibles)) {
      const large = decaler(poly, 0.012);
      depuisEgout(ctx, pan, retrait, (vers) => {
        const local = large.map(vers);
        const milieu = tourner(vers(pan.egout), -angle).y;
        if (!couvrirRiche(ctx, m, local, angle, graine + i * 3, teinte, milieu)) couvrir(ctx, m, local, angle, graine + i * 3, teinte);
        // Brins longs qui relient les couches de chaume entre elles.
        if (m.texture === 'chaume') {
          for (const [k, c] of [[0, assombrir(teinte, 0.3)], [1, eclaircir(teinte, 0.22)], [2, teinte]] as const) {
            petitsTraits(ctx, local, { graine: graine + k + i * 5, densite: 85, longueur: 0.42, angle, desordre: 0.09, ep: 0.019, couleur: c, opacite: 0.75 });
          }
        }
      });
      decouper(ctx, [large], () => eclairerPan(ctx, etendue, angle, f > 0 ? 0.26 : 0.5));
    }
    for (const p of groupe) {
      decouper(ctx, p.visibles, () => {
        rechanges(ctx, m, p, graine + 40 + i, retrait);
        mousse(ctx, p, toit, graine + 60 + i * 3 + p.cote, m.mousse);
      });
    }
  });
  if (m.texture === 'chaume') rapiecer(ctx, m, visibles, graine + 80, vieuxDe(use));
  /** Une pièce posée sur le toit : même matière et même lumière que le pan, rangs alignés sur les siens. */
  const poser: Couvrir = (pan, poly, teinte) => {
    depuisEgout(ctx, pan, retrait, (vers) => {
      const local = poly.map(vers);
      if (!couvrirRiche(ctx, m, local, pan.angle, graine + 7, teinte, tourner(vers(pan.egout), -pan.angle).y)) couvrir(ctx, m, local, pan.angle, graine + 7, teinte);
    });
    eclairerPan(ctx, poly, pan.angle, face(pan.angle) > 0 ? 0.2 : 0.42);
  };
  if (use) vieillir(ctx, toit, use, m, poser, graine);
  const hiver = m.hiver && m.hiver.neige > 0.002 ? m.hiver : null;
  if (hiver) enneigerPans(ctx, plans, toit.lignes.filter((l) => l.type === 'faitage' || l.type === 'aretier'), hiver, graine);
  if (use) trouer(ctx, use, m, poser, hiver);

  // Bords d'abord, puis les noues en creux, puis arêtiers et faîtages par-dessus.
  const bords = toit.lignes.filter((l) => l.type === 'egout' || l.type === 'rive');
  bords.forEach((ligne, i) => {
    const l = Math.hypot(ligne.b.x - ligne.a.x, ligne.b.y - ligne.a.y);
    const milieu = { x: (ligne.a.x + ligne.b.x) / 2, y: (ligne.a.y + ligne.b.y) / 2 };
    let n = { x: (ligne.b.y - ligne.a.y) / l, y: -(ligne.b.x - ligne.a.x) / l };
    if (toit.altitude({ x: milieu.x + n.x * 0.05, y: milieu.y + n.y * 0.05 }) > 0.01) n = { x: -n.x, y: -n.y };
    bordure(ctx, m, ligne, n, face(Math.atan2(n.y, n.x)), graine + i);
    if (hiver) ourlerNeige(ctx, ligne, n, hiver, graine + i);
  });
  toit.lignes.filter((l) => l.type === 'noue').forEach((n, i) => {
    ctx.strokeStyle = alpha(PALETTE.fondOmbre, 0.1);
    for (const w of [0.55, 0.38, 0.24, 0.13]) {
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(n.a.x, n.a.y);
      ctx.lineTo(n.b.x, n.b.y);
      ctx.stroke();
    }
    ligneEncre(ctx, n.a, n.b, { ep: TRAIT.fort, graine: graine + i, effile: false });
  });
  // L'arêtier part du haut : on oriente chaque ligne vers le bas.
  const versLeBas = (l: LigneToit): LigneToit => (toit.altitude(l.a) >= toit.altitude(l.b) ? l : { ...l, a: l.b, b: l.a });
  for (const [type, style, k] of [['aretier', m.aretier, 100], ['faitage', m.faitage, 200]] as const) {
    toit.lignes.filter((l) => l.type === type).forEach((l, i) => {
      crete(ctx, type === 'aretier' ? versLeBas(l) : l, style, m, graine + k + i);
      if (hiver) enneigerCrete(ctx, l, type === 'faitage', style === 'paille', hiver, graine + k + i);
    });
  }
  if (m.epis) poserEpis(ctx, toit, m.epis, graine);
}

/** Ombre du toit : le volume sous l'égout, puis chaque pan projeté à sa vraie hauteur. */
export function ombreToit(ctx: Ctx, toit: Toit, hauteurMur: number, env: Env): void {
  for (const e of toit.emprises) ombreVolume(ctx, e, hauteurMur, env);
  for (const pan of toit.pans) {
    const f = pan.altitude;
    tracer(ctx, pan.poly.map((p) => {
      const h = hauteurMur + (f.a * p.x + f.b * p.y + f.c) * 0.85;
      return { x: p.x + env.ombre.dx * h, y: p.y + env.ombre.dy * h };
    }));
    ctx.fill();
  }
}

/** Souche de cheminée en pierre, avec son ombre sur le toit et, si le feu brûle, un filet de fumée. */
export function dessinerCheminee(ctx: Ctx, env: Env, p: Vec, angle: number, graine: number): void {
  const souche = rectangle(p.x, p.y, 0.86, 0.66, angle);
  const h = 0.95;
  ctx.save();
  ctx.fillStyle = alpha(PALETTE.fondOmbre, 0.42 * env.ombre.force);
  const fin = souche.map((q) => ({ x: q.x + env.ombre.dx * h, y: q.y + env.ombre.dy * h }));
  ctx.beginPath();
  souche.forEach((q, i) => {
    const j = (i + 1) % 4;
    // Tous les côtés dans le même sens : l'ombre reste d'un seul ton.
    const quad = [q, souche[j]!, fin[j]!, fin[i]!];
    ajouter(ctx, aire(quad) > 0 ? quad : quad.reverse());
  });
  ajouter(ctx, fin);
  ctx.fill('nonzero');
  ctx.translate(p.x, p.y);
  ctx.rotate(angle);
  // Solin sombre au pied, couronne, conduit.
  const pied = rectangle(0, 0, 0.86, 0.66);
  const saison = etatDe(env);
  if (saison) fondreAutour(ctx, saison.neige, graine);
  ombreContact(ctx, pied, 0.12, 0.5);
  ctx.save();
  ctx.translate(-0.43, -0.33);
  blocsPierre(ctx, pied.map((q) => ({ x: q.x + 0.43, y: q.y + 0.33 })), { graine, teinte: PALETTE.pierre, hauteur: 0.22, largeur: 0.32, usure: 0.6 });
  ctx.restore();
  biseau(ctx, pied, 0.09, 0.9);
  contourEncre(ctx, pied, { ep: TRAIT.moyen * 1.2, graine });
  const trou = rectangle(0, 0, 0.46, 0.28);
  remplir(ctx, trou, assombrir(PALETTE.fondOmbre, 0.2));
  contourEncre(ctx, trou, { ep: TRAIT.moyen, graine: graine + 1 });
  const etat = etatDe(env);
  // La couronne blanchit, sauf au bord du conduit, que la fumée tient au chaud.
  if (etat) neigeSur(ctx, [rectangle(0, 0, 0.82, 0.62), rectangle(0, 0, 0.54, 0.36)], etat.neige * 0.8, env.nuit, { graine, taille: 0.45, regle: 'evenodd' });
  ctx.restore();
}

/** Neige fondue autour de la souche : une auréole mouillée, déchirée, où le toit se devine. */
function fondreAutour(ctx: Ctx, neige: number, graine: number): void {
  if (neige <= 0.004) return;
  for (const [k, a] of [[0.8, 0.3], [0.66, 0.4]] as const) {
    const bord = ovale(0, 0, k, k * 0.88, graine + k * 9, 0.22, 0, 40).map((p, i) => {
      const e = 0.86 + 0.28 * hacher(i, graine, 907);
      return { x: p.x * e, y: p.y * e };
    });
    remplir(ctx, bord, alpha('#5f5254', a * neige));
  }
}

/** Fumée légère, emportée vers le haut à droite. */
export function dessinerFumee(ctx: Ctx, env: Env, p: Vec, graine: number): void {
  const n = 11;
  const etat = etatDe(env);
  // Blanche sur blanc, elle ne se verrait plus : l'hiver elle tire vers le gris bleu.
  const teinte = etat ? melanger(PALETTE.tissuCreme, '#8f93ab', 0.75 * etat.neige) : PALETTE.tissuCreme;
  for (let i = 0; i < n; i++) {
    const t = (i + ((env.temps * 0.35) % 1)) / n;
    const x = p.x + t * 1.5 + Math.sin(t * 7 + graine) * 0.16 * (0.3 + t);
    const y = p.y - t * 1.35 + Math.cos(t * 6 + graine) * 0.12 * t;
    const r = 0.1 + t * 0.34;
    const a = 0.5 * (1 - t) ** 1.2 * Math.min(1, t * 9 + 0.3);
    for (const k of [1, 0.7, 0.42]) {
      ctx.fillStyle = alpha(teinte, a * 0.62);
      tracer(ctx, ovale(x - r * (1 - k) * 0.3, y - r * (1 - k) * 0.3, r * k, r * k * 0.86, graine + i, 0.1));
      ctx.fill();
    }
  }
}

