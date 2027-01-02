import type { ObjetScene, Vec } from '../contrat';
import { MOBILIER, type MobilierPose } from '../../donnees/mobilier';
import { objet, perche } from '../chantiers/outils';
import { garnirCase } from '../chantiers/recoltes';
import { contourEncre, remplir } from '../encre';
import { rectangle } from '../formes';
import { latte, moellon, objetMeuble, onduler, type Plan, poteau } from '../meubles/outils';
import { tacheDeSol } from '../nature/outils';
import { PALETTE, alpha, assombrir, eclaircir } from '../palette';
import { ardoises, bardeaux, carreaux, chaume, tuiles } from '../textures';
import { biseau, eclairerPan, ombreContact, ombreInterne, ombreSuspendue, ombreVolume } from '../volume';
import { type Ctx, dans, herbes } from './outils';
import type { DemandePose, DessinPose } from './registre';

/**
 * Les rangements à cases : l'aire de dépôt et ses versions couvertes, dehors ; les casiers, dans une maison ou une halle. Une case montre le tas de ce qu'elle garde.
 * `stock` : « <case>/<ressource> » vers une quantité. Absent : quelques tas d'exemple, pour le catalogue ; `plein` à 0 : rien.
 */
/** Pour le catalogue : la part de chaque case. */
const EXEMPLE: Readonly<Record<string, number>> = { '0/bois': 1, '1/planches': 0.75, '2/pierre': 1, '4/paille': 0.875, '5/argile': 0.5, '6/legumes': 0.75, '8/fruits': 0.375 };

interface Case { x: number; y: number }
/** Chaque case de `l` sur `h` mètres, garnie bord à bord quand elle est pleine. `par` : ce qu'elle garde alors. */
function garnir(ctx: Ctx, stock: Readonly<Record<string, number>>, cases: readonly Case[], par: number, l: number, h: number, graine: number): void {
  for (const [cle, q] of Object.entries(stock)) {
    const [i, r] = cle.split('/') as [string, string];
    const c = cases[Number(i)];
    if (c && r && q > 0) dans(ctx, c.x, c.y, 0, () => garnirCase(ctx, r, q / par, l, h, graine + Number(i) * 3));
  }
}
const contenu = (d: { stock?: Readonly<Record<string, number>>; plein?: number }, par: number): Readonly<Record<string, number>> => d.stock ?? (d.plein === 0 ? {} : Object.fromEntries(Object.entries(EXEMPLE).map(([k, q]) => [k, q * par])));
const v = (...p: (readonly [number, number])[]): Vec[] => p.map(([x, y]) => ({ x, y }));

type Matiere = 'piquets' | 'poteaux' | 'massif' | 'pierre' | 'marbre';
const PIERRES = { pierre: ['#a79a84', '#8f8a86'], marbre: ['#ebe5da', '#c9d6c8'] } as const;
/** Une cloison d'un point à l'autre, dans la matière du palier. */
function cloison(ctx: Ctx, m: Matiere, modele: number, x: number, y: number, L: number, a: number, ep: number, bois: string, graine: number): void {
  const forme = rectangle(x, y, L, ep, a);
  if (m === 'pierre' || m === 'marbre') {
    const teinte = PIERRES[m][modele % 2]!;
    ombreContact(ctx, forme, 0.09, 0.5);
    remplir(ctx, forme, assombrir(teinte, 0.4));
    const n = Math.max(2, Math.round(L / (m === 'marbre' ? 0.62 : 0.34)));
    for (let i = 0; i < n; i++) {
      const t = -L / 2 + ((i + 0.5) * L) / n;
      const bloc = rectangle(x + Math.cos(a) * t, y + Math.sin(a) * t, L / n - 0.018, ep - 0.01, a);
      if (m === 'marbre') { remplir(ctx, bloc, i % 2 ? teinte : eclaircir(teinte, 0.2)); biseau(ctx, bloc, 0.03, 0.4); }
      else moellon(ctx, onduler(bloc, 0.008, graine + i, 0.1), teinte, graine + i, { ep: 0.018 });
    }
    contourEncre(ctx, forme, { ep: 0.026, graine });
    return;
  }
  ombreContact(ctx, forme, 0.06, 0.45);
  if (m === 'piquets' && modele) perche(ctx, v([x - (Math.cos(a) * L) / 2, y - (Math.sin(a) * L) / 2], [x + 0.01, y + 0.012], [x + (Math.cos(a) * L) / 2, y + (Math.sin(a) * L) / 2]), ep * 0.85, bois);
  else latte(ctx, x, y, L, ep, bois, { angle: a, graine, ep: 0.026, usure: m === 'massif' ? 0.3 : 0.6, relief: 1 });
}

const MATIERES: Readonly<Record<string, Matiere>> = { aire_depot: 'piquets', aire_couverte: 'poteaux', depot_bois: 'massif', depot_pierre: 'pierre', depot_marbre: 'marbre' };
const COLONNES = 5;
/** Largeur de chaque pan du toit, de part et d'autre du faîte (m) : large, au choix du créateur. */
const PAN = 0.72;

/** Deux rangées de cinq cases. Le toit est au milieu, un pan sur chaque rangée ; au-delà, seulement ses chevrons : on voit toujours ce qu'il y a dedans. */
export const depot: (type: string) => DessinPose = (type) => (d) => {
  if (d.atelier !== 'ameliorer') return dessiner(type, d);
  const { atelier: _atelier, avance = 0.5, contenu: vers, ...tel } = d;
  const fiche = vers !== undefined && vers in MATIERES ? (MOBILIER as Readonly<Record<string, unknown>>)[vers] as MobilierPose : null;
  // L'ancien reste entier, avec ce qu'il garde ; le nouveau monte par-dessus.
  return [...dessiner(type, tel), ...(fiche ? dessiner(vers!, { ...tel, fiche, atelier: 'chantier', avance }, true) : [])];
};
/** `dessus` : seulement ce que l'on bâtit, sur un rangement qui sert toujours. Les poteaux d'abord, puis les cloisons, puis le toit. */
function dessiner(type: string, d: DemandePose, dessus = false): ObjetScene[] {
  const m = MATIERES[type]!;
  const { fiche, graine, modele } = d;
  const { l, h, hauteur } = fiche;
  const chantier = d.atelier === 'chantier' ? Math.max(0.08, Math.min(1, d.avance ?? 0.5)) : null;
  const fait = chantier ?? 1;
  const couvert = m !== 'piquets';
  const [X, Y] = [l / 2 - 0.14, h / 2 - 0.14];
  const haut = -Y;
  const [w, prof] = [(2 * X) / COLONNES, (Y - haut) / 2];
  const bois = d.nuance(m === 'massif' ? (modele ? '#7a4f30' : '#93643c') : modele ? '#8a6540' : '#a5794c', 1, 0.1);
  const [ep, fin] = m === 'piquets' ? [0.09, 0.07] : m === 'poteaux' ? [0.1, 0.08] : m === 'massif' ? [0.18, 0.13] : [0.2, 0.14];
  const cases: Case[] = Array.from({ length: COLONNES * 2 }, (_, i) => ({ x: -X + w * ((i % COLONNES) + 0.5), y: haut + prof * (Math.floor(i / COLONNES) + 0.5) }));
  const aire = onduler(rectangle(0, 0, l + 0.06, h + 0.06), 0.05, graine, 0.3);
  // Le devant reste ouvert : on y passe les bras chargés.
  const barres: [number, number, number, number, number][] = [
    [0, haut, X * 2 + ep, 0, ep], [-X, (haut + Y) / 2, Y - haut + ep, Math.PI / 2, ep], [X, (haut + Y) / 2, Y - haut + ep, Math.PI / 2, ep],
    [0, haut + prof, X * 2, 0, fin], ...Array.from({ length: COLONNES - 1 }, (_, i): [number, number, number, number, number] => [-X + w * (i + 1), (haut + Y) / 2, Y - haut, Math.PI / 2, fin]),
  ];
  const poteaux = Array.from({ length: COLONNES + 1 }, (_, i) => -X + w * i).flatMap((x) => (couvert ? [{ x, y: -Y }, { x, y: Y }] : [{ x, y: haut }, { x, y: haut + prof }, { x, y: Y }]));
  const posees = barres.slice(0, Math.ceil(barres.length * (dessus ? Math.max(0, Math.min(1, (fait - 0.25) * 2)) : Math.min(1, fait * 1.4))));
  const debout = poteaux.slice(0, Math.ceil(poteaux.length * Math.min(1, fait * 2)));
  const pierre = m === 'pierre' || m === 'marbre';
  const teintePierre = pierre ? PIERRES[m][modele % 2]! : '';
  const par = fiche.capacite!.quantite / fiche.capacite!.cases!;
  const stock = chantier === null ? contenu(d, par) : (d.stock ?? {});
  const monter = (ctx: Ctx, garni?: () => void): void => {
    for (const [i, [x, y, L, a, e]] of posees.entries()) cloison(ctx, m, modele, x, y, L, a, e, d.nuance(bois, 20 + i, 0.1), graine + i * 7);
    garni?.();
    for (const [i, p] of debout.entries()) {
      if (pierre) { const f = rectangle(p.x, p.y, 0.24, 0.24); ombreContact(ctx, f, 0.05, 0.5); remplir(ctx, f, eclaircir(teintePierre, 0.1)); biseau(ctx, f, 0.05, 0.55); contourEncre(ctx, f, { ep: 0.026, graine: graine + i }); }
      else poteau(ctx, p.x, p.y, m === 'massif' ? 0.2 : m === 'poteaux' ? 0.15 : 0.11, eclaircir(bois, 0.2), graine + i, m !== 'massif' && !!modele);
    }
    // Ce qui attend d'être posé.
    if (dessus) for (let i = 0; i < Math.ceil((1 - fait) * 3); i++) latte(ctx, -0.5 + i * 0.09, Y + 0.24 + i * 0.11, 2.2, 0.1, d.nuance('#c79b61', 60 + i, 0.12), { angle: 0.02 * (i - 1), graine: graine + i, ep: 0.024 });
    else if (chantier !== null) for (let i = 0; i < Math.ceil((1 - chantier) * 5); i++) latte(ctx, 0.2 + i * 0.04, Y - 0.75 + i * 0.13, 1.7, 0.11, d.nuance('#c79b61', 60 + i, 0.12), { angle: 0.03 * (i - 2), graine: graine + i, ep: 0.024 });
  };
  const bas = objet('exterieurBas', (ctx, env) => {
    if (dessus) return monter(ctx);
    if (!((env.climat?.neige ?? 0) > 0.3)) herbes(ctx, aire, graine, 0.35);
    tacheDeSol(ctx, aire, '#80664a', graine, pierre ? 0.5 : 0.85, env.climat);
    if (pierre && chantier === null) {
      const sol = rectangle(0, (haut + Y) / 2, X * 2, Y - haut);
      carreaux(ctx, sol, { taille: m === 'marbre' ? 0.27 : 0.36, teinte: m === 'marbre' ? '#e6dfd2' : '#b3a68f', ...(m === 'marbre' && { teinte2: modele ? '#8fa79a' : '#b9968a' }), graine });
      ombreInterne(ctx, sol, 0.16, 0.3);
    } else for (const c of cases) remplir(ctx, onduler(rectangle(c.x, c.y, w * 0.8, prof * 0.8), 0.04, graine + c.x, 0.2), alpha('#5e4832', 0.24));
    // Ce que l'on garde se serre vers le bord, hors du toit.
    const recul = couvert ? PAN : 0;
    const vus = cases.map((c) => ({ x: c.x, y: c.y + (Math.sign(c.y - haut - prof) * recul) / 2 }));
    monter(ctx, () => garnir(ctx, stock, vus, par, (w - fin) * 0.89, (prof - fin - recul) * 0.89, graine));
  }, {
    emprise: { x0: -l / 2 - 0.4, y0: -h / 2 - 0.4, x1: l / 2 + 0.4, y1: h / 2 + 0.4 }, graine, neige: { force: 0.8 },
    ombre: (ctx, env) => {
      for (const [x, y, L, a, e] of posees) ombreVolume(ctx, rectangle(x, y, L, e, a), m === 'piquets' ? 0.4 : 0.6, env);
      for (const p of debout) ombreVolume(ctx, rectangle(p.x, p.y, 0.14, 0.14), couvert ? hauteur * 0.9 : hauteur, env);
    },
  });
  const pose = couvert ? (chantier === null ? 1 : Math.max(0, (chantier - 0.6) * 2.5)) : 0;
  if (pose <= 0.02) return [bas];
  const large = (l + 0.12) * pose;
  const x0 = -(l + 0.12) / 2;
  // Le pan du fond, puis celui de devant : ils descendent chacun vers sa rangée.
  const pans = [{ pan: rectangle(x0 + large / 2, -PAN / 2, large, PAN), angle: -Math.PI / 2 }, { pan: rectangle(x0 + large / 2, PAN / 2, large, PAN), angle: Math.PI / 2 }];
  const tout = rectangle(x0 + large / 2, 0, large, PAN * 2);
  const charpente = d.nuance(pierre ? '#7b5a3f' : bois, 50, 0.1);
  return [bas, objet('exterieurHaut', (ctx) => {
    // Les chevrons, à claire-voie au-dessus des cases, posés sur les deux sablières ; puis le toit, et son faîte.
    for (let i = 0; i <= COLONNES; i++) { const x = -X + w * i; if (x < x0 + large) perche(ctx, v([x, -Y - 0.05], [x + 0.01, 0], [x, Y + 0.05]), m === 'massif' ? 0.1 : 0.07, d.nuance(charpente, 40 + i, 0.1)); }
    if (pose === 1) for (const y of [-Y, Y]) perche(ctx, v([-X - 0.1, y], [0, y + 0.012], [X + 0.1, y]), m === 'massif' ? 0.12 : 0.08, charpente);
    ombreContact(ctx, tout, 0.1, 0.55);
    for (const { pan, angle } of pans) {
      const o = { angle, graine: graine + (angle > 0 ? 9 : 0), usure: d.usure };
      if (m === 'poteaux' && !modele) chaume(ctx, pan, { ...o, teinte: d.nuance(PALETTE.toitChaume, 8, 0.1) });
      else if (m === 'poteaux' || m === 'massif') bardeaux(ctx, pan, { ...o, teinte: d.nuance(PALETTE.toitBardeau, 8, 0.12), rang: 0.16, largeur: 0.15 });
      else if (modele) ardoises(ctx, pan, { ...o, rang: 0.15, largeur: 0.16 });
      else tuiles(ctx, pan, { ...o, rang: 0.16, largeur: 0.15 });
      eclairerPan(ctx, pan, angle, 0.3);
    }
    contourEncre(ctx, tout, { ep: 0.036, graine });
    // Le faîte : une botte de paille, une planche, des tuiles rondes ; doré sur le marbre.
    const teinteFaite = m === 'poteaux' && !modele ? eclaircir(PALETTE.toitChaume, 0.14) : m === 'poteaux' || m === 'massif' ? eclaircir(PALETTE.toitBardeau, 0.12) : assombrir(modele ? PALETTE.toitArdoise : PALETTE.toitRouge, 0.1);
    const faite = rectangle(x0 + large / 2, 0, large + 0.04, 0.13);
    ombreContact(ctx, faite, 0.05, 0.5);
    if (m === 'poteaux' && !modele) { remplir(ctx, faite, teinteFaite); for (let x = x0 + 0.3; x < x0 + large - 0.1; x += 0.42) latte(ctx, x, 0, 0.2, 0.05, bois, { angle: Math.PI / 2 + 0.25, graine: graine + x * 10, ep: 0.018 }); contourEncre(ctx, faite, { ep: 0.026, graine }); }
    else latte(ctx, x0 + large / 2, 0, large + 0.04, 0.13, teinteFaite, { graine: graine + 77, ep: 0.026, relief: 1 });
    if (m === 'marbre' && pose === 1) for (const x of [-0.5, 0, 0.5]) { const f = rectangle(x * l * 0.94, 0, 0.26, 0.2); remplir(ctx, f, '#d9b45a'); biseau(ctx, f, 0.04, 0.6); contourEncre(ctx, f, { ep: 0.022, graine }); }
  }, { emprise: { x0: -l / 2 - 0.4, y0: -h / 2 - 0.4, x1: l / 2 + 0.4, y1: h / 2 + 0.4 }, graine, neige: { force: 0.9 }, ombre: (ctx, env) => ombreSuspendue(ctx, tout, hauteur, env) })];
}

/** Les casiers d'intérieur : des cases d'un mètre, ouvertes au-dessus, que l'on aligne le long d'un mur. */
export const casiers = (m: 'bois' | 'pierre' | 'marbre') => (p: Plan): ObjetScene[] => {
  const n = Math.max(1, Math.round(p.l));
  const w = p.l / n;
  const cases: Case[] = Array.from({ length: n }, (_, i) => ({ x: -p.l / 2 + w * (i + 0.5), y: 0.02 }));
  const bois = p.nuance(p.teinte ?? (p.modele ? '#7f5838' : '#a87b4d'), 1, 0.1);
  const ep = m === 'bois' ? 0.08 : 0.11;
  const k = p.modele % 2;
  /** Les cloisons, le fond, puis le devant ; `part` : ce qui en est monté. */
  const monter = (ctx: Ctx, mat: 'bois' | 'pierre' | 'marbre', part = 1): void => {
    const matiere: Matiere = mat === 'bois' ? 'massif' : mat;
    const e = mat === 'bois' ? 0.08 : 0.11;
    const poses = [
      ...Array.from({ length: n + 1 }, (_, i) => () => cloison(ctx, matiere, k, Math.max(-p.l / 2 + e / 2 + 0.01, Math.min(p.l / 2 - e / 2 - 0.01, -p.l / 2 + w * i)), 0, p.h - 0.04, Math.PI / 2, e, p.nuance(eclaircir(bois, 0.14), 30 + i, 0.06), p.graine + i * 5)),
      () => cloison(ctx, matiere, k, 0, -p.h / 2 + e / 2 + 0.01, p.l - 0.02, 0, e, bois, p.graine + 60),
      // Le devant est plus bas : on y plonge les bras.
      () => cloison(ctx, matiere, k, 0, p.h / 2 - e * 0.35 - 0.01, p.l - 0.02, 0, e * 0.7, eclaircir(bois, 0.12), p.graine + 61),
    ];
    for (const poser of poses.slice(0, Math.ceil(poses.length * part))) poser();
    if (mat === 'marbre' && part === 1) for (const c of cases) { const f = rectangle(c.x, p.h / 2 - e * 0.35 - 0.01, 0.16, 0.05); remplir(ctx, f, '#d9b45a'); contourEncre(ctx, f, { ep: 0.014, graine: p.graine }); }
  };
  const par = p.fiche.capacite && 'quantite' in p.fiche.capacite ? p.fiche.capacite.quantite / n : 1;
  const stock = Object.fromEntries(Object.entries(contenu(p, par)).filter(([k]) => Number(k.split('/')[0]) < n));
  const forme = rectangle(0, 0, p.l - 0.02, p.h - 0.02);
  return [objetMeuble(p, forme, (ctx, env) => {
    if (m === 'bois') {
      remplir(ctx, forme, assombrir(bois, 0.45));
      for (let i = 0; i < n * 4; i++) latte(ctx, -p.l / 2 + (w / 4) * (i + 0.5), 0, p.h - 0.06, w / 4 - 0.012, p.nuance(assombrir(bois, 0.42), 10 + i, 0.08), { angle: Math.PI / 2, graine: p.graine + i, ep: 0.014, usure: p.usure });
    } else carreaux(ctx, forme, { taille: 0.25, teinte: assombrir(PIERRES[m][p.modele % 2]!, 0.14), graine: p.graine });
    ombreInterne(ctx, forme, 0.2, 0.5);
    garnir(ctx, stock, cases, par, (w - ep) * 0.9, (p.h - ep * 1.7) * 0.9, p.graine);
    monter(ctx, m);
    // Le palier suivant monte sur l'ancien, qui sert toujours.
    const vers = p.travaux?.vers;
    if (vers !== undefined) monter(ctx, vers.endsWith('marbre') ? 'marbre' : vers.endsWith('pierre') ? 'pierre' : 'bois', Math.min(0.99, p.travaux!.avance));
  })];
};
