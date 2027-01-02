import type { Ouverture, Piece, PlanMaison } from './modele/plan';
import { contoursExterieurs, segmentsMur } from './modele/plan';
import { PLANS } from './donnees/plans';
import { climatPour } from './carte/saisons';
import type { Env, ObjetScene, Vec } from './rendu/contrat';
import { contourEncre, ligneEncre, polygoneEncre, TRAIT } from './rendu/encre';
import { envPourHeure } from './rendu/env';
import { hacher } from './rendu/alea';
import { aire, boite, decaler, ovale, rectangle } from './rendu/formes';
import { creerMaison } from './rendu/maison';
import { dessinerPoteau } from './rendu/maison/murs';
import { dessinerSol } from './rendu/maison/sols';
import { materiauToit } from './rendu/maison/toit';
import { creerMeuble } from './rendu/meubles';
import { PALETTE, assombrir, eclaircir } from './rendu/palette';
import { creerPersonnage } from './rendu/personnages';
import { rendreScene } from './rendu/pipeline';
import { dessinerNeuf } from './meubles-neufs';
import { type Forme, dessinerEchelle, dessinerEscalier, dessinerModeleEchelle } from './escaliers-dessin';
import { ardoises, chaume, paille, planches, tuiles } from './rendu/textures';
import { biseau, bomber, eclairerPan, ombreContact, ombreInterne, ombreVolume } from './rendu/volume';

/** MAQUETTE SEULEMENT. Les étages d'une maison, peints avec les pinceaux du jeu, chacun sur son image. Rien ici n'est une règle. */
type Ctx = CanvasRenderingContext2D;
export const PX = 56;
const MARGE = 2.6;
const ETE = { ...envPourHeure(13), pxParM: PX };
const HIVER = { ...envPourHeure(13, { climat: climatPour(43) }), pxParM: PX };
/** La saison de ce que l'on peint : `batir` la choisit. */
export let env: Env = ETE;
const [HAUT, GAUCHE, BAS] = [0, -Math.PI / 2, Math.PI];
type Pose = [type: string, x: number, y: number, angle: number, plus?: { modele?: number; l?: number; h?: number }];
export interface Gout { taille: 'petit' | 'grand' | 'sans'; mur: string; sol: string; monte: 'echelle' | 'escalier'; echelle: number; /** La trappe rabattue sur le trou du plancher. */ trappe: boolean; /** La grande salle vidée, avec un seul escalier au milieu. */ essai: boolean | 'echelles' | 'neufs' | 'coffres'; /** Les coffres : combien de pièces, couvercles levés, ou tout par terre. */ or: number; ouvert: boolean; parTerre: boolean; /** Bouteilles dans le casier à vin que l'on regarde ; -1 : la cave garde les siens. */ bouteilles: number; /** Celui des cinq modèles que l'on regarde de près ; -1 : les cinq. */ modele: number; forme: Forme; double: boolean; niveau: number; /** Ce que l'on met au grenier. */ usage: 'grain' | 'dormir' | 'foin'; tuiles: 'bon' | 'vieilli' | 'troue'; /** Le sous-sol : jusqu'où, ses murs, ce qu'on y met. */ fosse: 'maison' | 'chantier' | 'jardin' | 'terre'; fini: 'mixte' | 'terre' | 'bois' | 'pierre'; reserve: 'vin' | 'vivres' | 'tresor'; /** Posées par le joueur, le long du toit ; aucune : le jeu met les siennes. */ lucarnes: readonly { x: number; nord: boolean }[]; /** Hausse du premier étage et du grenier (%) ; le double au deuxième. */ hausse: number; /** La chaumière a son grenier, sans étage. */ /** Le pays est sous la neige. */ hiver: boolean; /** L'âtre du bas brûle. */ feu: boolean; chaumiere: boolean; /** Un deuxième sous-sol. */ profond: boolean; /** Le sous-sol peint sans ses lanternes : le noir se pose par-dessus, à chaque instant. */ noir: boolean; /** Un âtre au sous-sol, contre le mur du fond de la réserve. */ foyer: boolean; /** L'escalier du jardin au balcon. */ dehors: 'non' | 'droit' | 'tournant' }
export const GOUT: Gout = { taille: 'petit', mur: 'colombages', sol: 'bois', monte: 'echelle', echelle: 2, trappe: false, essai: false, modele: -1, forme: 'droit', double: false, niveau: 3, usage: 'grain', tuiles: 'bon', fosse: 'jardin', fini: 'mixte', reserve: 'vin', lucarnes: [], hausse: 10, hiver: false, feu: true, chaumiere: false, profond: false, or: 1500, ouvert: true, parTerre: false, bouteilles: -1, noir: false, foyer: false, dehors: 'non' };
export const LUCARNES_DU_JEU: Gout['lucarnes'] = [{ x: 5.1, nord: false }, { x: 7.2, nord: false }, { x: 4.6, nord: true }];
export interface Image { c: HTMLCanvasElement; x: number; y: number; l: number; h: number }
export interface Batie { id: string; type: string; centre: Vec; /** Ce que l'on voit à chaque étage ; absent : elle n'a pas cet étage. */ vues: Map<number, Image>; /** Toit fermé : lucarnes, étage plus petit, balcon. */ ferme: Image; /** Le toit entier, pour qui n'a pas l'étage regardé. */ toit: Image }

const v = (...p: [number, number][]): Vec[] => p.map(([x, y]) => ({ x, y }));
const chemin = (c: Ctx, p: readonly Vec[]): void => { p.forEach((q, i) => (i ? c.lineTo(q.x, q.y) : c.moveTo(q.x, q.y))); c.closePath(); };
const dansContour = (p: readonly Vec[], x: number, y: number): boolean => { let d = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i]!.y > y !== p[j]!.y > y && x < ((p[j]!.x - p[i]!.x) * (y - p[i]!.y)) / (p[j]!.y - p[i]!.y) + p[i]!.x) d = !d; return d; };
type Cadre = ReturnType<typeof boite>;
function image(b: Cadre, m: number, peindre: (c: Ctx) => void): Image {
  const [x, y, l, h] = [b.x0 - m, b.y0 - m, b.x1 - b.x0 + 2 * m, b.y1 - b.y0 + 2 * m];
  const c = document.createElement('canvas');
  c.width = Math.ceil(l * PX); c.height = Math.ceil(h * PX);
  const ctx = c.getContext('2d')!;
  ctx.setTransform(PX, 0, 0, PX, -x * PX, -y * PX);
  ctx.lineJoin = ctx.lineCap = 'round';
  peindre(ctx);
  return { c, x, y, l, h };
}
const contourDe = (p: Pick<PlanMaison, 'x' | 'y' | 'pieces' | 'ouvertures'>): Vec[] => contoursExterieurs(segmentsMur(p as PlanMaison)).reduce((a, b) => (Math.abs(aire(b)) > Math.abs(aire(a)) ? b : a)).map((q) => ({ x: q.x + p.x, y: q.y + p.y }));
/** Peint des objets du jeu, découpés au pied des murs (ou à l'égout). */
function scene(c: Ctx, objets: readonly ObjetScene[], bord: readonly Vec[]): void {
  const t = c.getTransform();
  const [l, h] = [c.canvas.width, c.canvas.height];
  c.save(); c.beginPath(); chemin(c, bord); c.clip();
  rendreScene(c, objets, env, { cx: (l / 2 - t.e) / PX, cy: (h / 2 - t.f) / PX, echelle: PX, px: 0, py: 0, largeur: l, hauteur: h });
  c.restore();
}

/** L'ombre portée du jeu, qui se mélange à la scène : ici elle se pose d'un seul voile. */
function ombre(c: Ctx, poly: readonly Vec[], hauteur: number): void {
  const t = document.createElement('canvas'); t.width = c.canvas.width; t.height = c.canvas.height;
  const k = t.getContext('2d')!; k.setTransform(c.getTransform()); k.fillStyle = env === HIVER ? '#4a5a96' : '#1a1030';
  ombreVolume(k, poly, hauteur, env);
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 0.45; c.drawImage(t, 0, 0); c.restore();
}

/** Un escalier de bois vu de dessus : les marches s'éclaircissent vers le haut. `angle` : vers où l'on monte. */
function escalier(c: Ctx, x: number, y: number, angle: number, trou: boolean): void {
  const [L, W, n] = [2.3, 0.95, 9];
  c.save(); c.translate(x, y); c.rotate(angle);
  const tout = rectangle(0, 0, L, W);
  ombreContact(c, tout, 0.16, 0.5);
  for (let i = 0; i < n; i++) {
    const t = trou ? 1 - i / n : i / n;
    const m = rectangle(-L / 2 + ((i + 0.5) * L) / n, 0, L / n, W);
    planches(c, m, { angle: Math.PI / 2, teinte: trou ? assombrir(PALETTE.bois, 0.15 + 0.6 * (1 - i / n)) : eclaircir(PALETTE.bois, 0.05 + 0.25 * t), largeur: 0.3, longueur: 3, graine: i + 4 });
    if (!trou || i > 2) biseau(c, m, 0.05, 0.8);
    contourEncre(c, m, { ep: TRAIT.fin, graine: i });
  }
  if (trou) ombreInterne(c, tout, 0.25, 0.7);
  for (const s of [-1, 1]) {
    const r = rectangle(0, s * (W / 2), L + 0.1, 0.12);
    planches(c, r, { angle: 0, teinte: PALETTE.boisClair, largeur: 0.14, longueur: 4, graine: 9 + s });
    biseau(c, r, 0.035, 0.9); contourEncre(c, r, { ep: TRAIT.moyen, graine: s + 3 });
  }
  c.restore();
}

/** Une lucarne : deux petits pans de la même couverture que le toit, leur ombre, et sa fenêtre. */
export function lucarne(c: Ctx, x: number, y: number, nord: boolean, toit: string, graine: number): void {
  const m = materiauToit(toit);
  const pan: typeof tuiles = m.texture === 'ardoise' ? ardoises : m.texture === 'chaume' ? chaume : tuiles;
  c.save(); c.translate(x, y);
  const s = nord ? -1 : 1;
  const q = (...p: [number, number][]): Vec[] => { const r = v(...p).map((a) => ({ x: a.x, y: a.y * s })); return nord ? r.reverse() : r; };
  const entier = q([0, -0.95], [0.62, -0.35], [0.62, 0.5], [-0.62, 0.5], [-0.62, -0.35]);
  ombre(c, entier, 0.75);
  const face = q([-0.48, 0.42], [0.48, 0.42], [0.48, 0.78], [-0.48, 0.78]);
  planches(c, face, { angle: 0, teinte: PALETTE.boisClair, largeur: 0.18, longueur: 2, graine });
  contourEncre(c, face, { ep: TRAIT.moyen, graine });
  const vitre = q([-0.27, 0.54], [0.27, 0.54], [0.27, 0.71], [-0.27, 0.71]);
  polygoneEncre(c, vitre, PALETTE.vitreEclairee, { ep: TRAIT.moyen, graine: graine + 1 });
  ligneEncre(c, { x: 0, y: 0.54 * s }, { x: 0, y: 0.71 * s }, { ep: TRAIT.fin, graine });
  for (const [p, a] of [[q([0, -0.95], [0, 0.5], [-0.62, 0.5], [-0.62, -0.35]), Math.PI], [q([0, -0.95], [0.62, -0.35], [0.62, 0.5], [0, 0.5]), 0]] as const) {
    pan(c, p, { angle: a, teinte: m.teinte, graine: graine + Math.round(a), rang: 0.17, largeur: 0.16, usure: m.usure });
    eclairerPan(c, p, a, 0.5);
    if (env === HIVER) {
      // La neige tient en haut du pan et laisse voir les tuiles au bord, comme sur le grand toit.
      c.save(); c.beginPath(); chemin(c, p); c.clip();
      const cote = a ? -1 : 1;
      for (const [d, teinte] of [[0.03, '#8fa3cd'], [0, a ? '#f6f9fe' : '#cfdbf1']] as const) { c.fillStyle = teinte; c.beginPath(); for (let u = 0; u < 9; u++) { const q = ovale(cote * (0.1 + 0.28 * hacher(graine, u, 1)) + d, (-0.72 + u * 0.14 + 0.05 * hacher(graine, u, 2)) * s + d, 0.2 + 0.09 * hacher(graine, u, 3), 0.15, graine + u, 0.25, 0, 16); q.forEach((z, w) => (w ? c.lineTo(z.x, z.y) : c.moveTo(z.x, z.y))); c.closePath(); } c.fill(); }
      c.restore();
    }
    contourEncre(c, p, { ep: TRAIT.moyen, graine: graine + 2 });
  }
  const faite = rectangle(0, -0.2 * s, 0.13, 1.45);
  planches(c, faite, { angle: Math.PI / 2, teinte: m.texture === 'ardoise' ? PALETTE.pierreClaire : m.teinteClaire, largeur: 0.14, longueur: 0.3, graine });
  biseau(c, faite, 0.04, 0.9); contourEncre(c, faite, { ep: TRAIT.fin, graine });
  c.restore();
}

/** Le balcon : plancher, poteaux qui le portent, balustrade sur les côtés libres. */
const BALCON = { x0: 4.15, y0: 4.6, x1: 8.9, y1: 6.9 };
export function balustrade(c: Ctx, a: Vec, b: Vec, graine: number): void {
  const [L, angle] = [Math.hypot(b.x - a.x, b.y - a.y), Math.atan2(b.y - a.y, b.x - a.x)];
  c.save(); c.translate((a.x + b.x) / 2, (a.y + b.y) / 2); c.rotate(angle);
  const r = rectangle(0, 0, L, 0.13);
  ombre(c, rectangle(0, 0, L, 0.1), 0.7);
  for (let x = -L / 2 + 0.24; x < L / 2 - 0.1; x += 0.24) { const f = rectangle(x, 0, 0.085, 0.24); planches(c, f, { angle: Math.PI / 2, teinte: PALETTE.bois, largeur: 0.1, longueur: 1, graine: graine + Math.round(x * 9) }); contourEncre(c, f, { ep: TRAIT.detail, graine }); }
  planches(c, r, { angle: 0, teinte: PALETTE.boisClair, largeur: 0.15, longueur: 3, graine });
  biseau(c, r, 0.04, 0.9); contourEncre(c, r, { ep: TRAIT.moyen, graine });
  c.restore();
}
/** L'escalier du dehors : droit, il arrive par le devant du balcon ; en coin, par le côté. La barrière s'ouvre là où il arrive. */
function escalierDehors(c: Ctx, o: Vec, g: Gout): void {
  if (g.dehors === 'non') return;
  const droit = g.dehors === 'droit';
  const [x, y] = droit ? [o.x + 8, o.y + BALCON.y1 + 1.42] : [o.x + BALCON.x1 + 1.08, o.y + 6.3];
  ombre(c, droit ? rectangle(x, y - 0.5, 1, 1.9) : rectangle(x, y - 0.6, 2.1, 0.95), 1.1);
  dessinerEscalier(c, x, y, { forme: g.dehors, double: false, niveau: g.niveau, miroir: !droit });
}
/** La neige posée à plat : épaisse au bord, balayée au milieu, là où l'on passe. */
function neigeAPlat(c: Ctx, z: readonly Vec[]): void {
  const b = boite(z);
  const t = document.createElement('canvas'); t.width = c.canvas.width; t.height = c.canvas.height;
  const k = t.getContext('2d')!; k.setTransform(c.getTransform()); k.beginPath(); chemin(k, z); k.clip();
  k.fillStyle = '#eff4fc'; k.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
  for (let i = 0; i < 40; i++) { const [x, y] = [b.x0 + hacher(i, 3) * (b.x1 - b.x0), b.y0 + hacher(i, 7) * (b.y1 - b.y0)]; const g = k.createRadialGradient(x, y, 0, x, y, 0.5); g.addColorStop(0, i % 2 ? '#ffffffcc' : '#b9c9e888'); g.addColorStop(1, '#ffffff00'); k.fillStyle = g; k.fillRect(x - 0.5, y - 0.5, 1, 1); }
  k.globalCompositeOperation = 'destination-out'; k.fillStyle = '#000';
  for (let i = 0; i < 11; i++) { const u = i / 10; const q = ovale(b.x0 + 0.5 + u * (b.x1 - b.x0 - 1), (b.y0 + b.y1) / 2 + Math.sin(i * 2.1) * 0.22, 0.46, 0.34 + 0.16 * hacher(i, 2), i, 0.22, 0, 20); k.beginPath(); chemin(k, q); k.fill(); }
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 0.95; c.drawImage(t, 0, 0); c.restore();
}
function balcon(c: Ctx, o: Vec, g: Gout): void {
  const { x0, y0, x1, y1 } = BALCON;
  const sol = v([x0, y0], [x1, y0], [x1, y1], [x0, y1]).map((p) => ({ x: p.x + o.x, y: p.y + o.y }));
  ombre(c, sol, 2.4);
  dessinerSol(c, { id: 'balcon', contour: sol, sol: 'bois', mur: '' } as Piece, sol, 77, env);
  if (g.hiver) neigeAPlat(c, sol);
  contourEncre(c, sol, { ep: TRAIT.moyen, graine: 5 });
  const [e, f] = [{ x: sol[1]!.x, y: sol[1]!.y }, sol[2]!];
  if (g.dehors === 'tournant') { balustrade(c, e, { x: e.x, y: o.y + 5.2 }, 11); balustrade(c, { x: e.x, y: o.y + 6.3 }, f, 12); } else balustrade(c, e, f, 11);
  if (g.dehors === 'droit') { balustrade(c, f, { x: o.x + 8.55, y: f.y }, 21); balustrade(c, { x: o.x + 7.45, y: f.y }, sol[3]!, 22); } else balustrade(c, f, sol[3]!, 21);
  for (const p of [e, f, sol[3]!, { x: (f.x + sol[3]!.x) / 2, y: f.y }]) dessinerPoteau(c, p, 0, 0.3, PALETTE.bois, Math.round(p.x * 7 + p.y));
}
/** Vu d'en bas : on passe dessous, à l'ombre, entre les poteaux. */
function sousBalcon(c: Ctx, o: Vec): void {
  const { x0, y0, x1, y1 } = BALCON;
  const z = v([x0, y0], [x1, y0], [x1, y1], [x0, y1]).map((p) => ({ x: p.x + o.x, y: p.y + o.y }));
  c.save(); c.globalAlpha = 0.5; c.fillStyle = PALETTE.ombre; c.filter = 'blur(3px)'; c.beginPath(); chemin(c, z.map((p) => ({ x: p.x + 0.15, y: p.y + 0.2 }))); c.fill(); c.restore();
  contourEncre(c, z, { ep: TRAIT.fin, graine: 5, });
  for (const p of [z[1]!, z[2]!, z[3]!, { x: (z[2]!.x + z[3]!.x) / 2, y: z[2]!.y }]) dessinerPoteau(c, p, 0, 0.3, PALETTE.bois, Math.round(p.x * 7 + p.y));
  scene(c, [creerPersonnage({ graine: 31, role: 'berger' }, { x: o.x + 6.4, y: o.y + 5.8, angle: 0.4, pose: 'attendre' }, 'meuble')], z);
}

interface Niveau { pieces: Piece[]; ouvertures: Ouverture[]; meubles: Pose[]; gens?: [number, number, number, 'tisserande' | 'boulanger'][]; grenier?: true; cave?: true }
const fen = (id: string, pieceId: string, cote: number, position: number): Ouverture => ({ id, type: 'fenetre', pieceId, cote, position, largeur: 0.9, style: 'fenetre_croisillons' });
const porte = (id: string, pieceId: string, cote: number, position: number): Ouverture => ({ id, type: 'porte', pieceId, cote, position, largeur: 0.9, style: 'porte_planches' });
/** L'échelle garde sa place d'un étage à l'autre ; chaque escalier a la sienne. */
const ECHELLE = { x: 4.75, y: 1.15 };
const VOLEES: Record<number, [x: number, y: number, angle: number]> = { [-2]: [1.5, 1.2, 0], [-1]: [3.2, 3.85, 0], 0: [4.85, 1.55, -Math.PI / 2], 1: [1.5, 3.85, Math.PI] };

/** Une image à part, avec le moyen d'y peindre des objets du jeu découpés à un bord. */
export const batirImage = (b: Cadre, marge: number, peindre: (c: Ctx, scene: (objets: readonly ObjetScene[], bord: readonly Vec[]) => void) => void): Image => { env = ETE; return image(b, marge, (c) => peindre(c, (objets, bord) => scene(c, objets, bord))); };

/** Ce qui arrête la lumière au premier sous-sol, en mètres dans le repère de la maison : les murs, et le milieu de chaque porte ouverte. */
export interface Murs { murs: [Vec, Vec][]; portes: Vec[] }
export let mursSousSol: Murs = { murs: [], portes: [] };

export function batir(plan: PlanMaison, type: string, g: Gout = GOUT): Batie {
  env = g.hiver ? HIVER : ETE;
  const artisan = type === 'maison_artisan';
  const tour = type === 'tour_octogonale';
  const o = { x: plan.x, y: plan.y };
  const contour = contourDe(plan);
  const b = boite(contour);
  const egout = decaler(contour, 0.5);
  const { coins: _c, murs: _m, salles: _s, souvenirs: _v, dalles: _d, ...nu } = plan;
  const base = PLANS.find((p) => p.id === type)!;
  const [salle, chambre, atelier] = [v([0, 0], [5.5, 0], [5.5, 4.5], [0, 4.5]), v([5.5, 0], [8, 0], [9, 1], [9, 4.5], [5.5, 4.5]), v([0, 4.5], [4, 4.5], [4, 7], [3, 8], [1, 8], [0, 7])];
  const haut = g.taille === 'sans' ? [] : [[0, salle], [1, chambre], ...(g.taille === 'grand' ? [[2, atelier] as const] : [])] as const;
  const pieces = (sol: string, mur: string): Piece[] => haut.map(([i, q]) => ({ id: `p${i}`, contour: q as Vec[], sol, mur }));
  const grand = g.taille === 'grand';
  const passages = [porte('a', 'p1', 4, 0.3), ...(grand ? [porte('b', 'p2', 0, 0.72)] : [])];
  const niveaux = new Map<number, Niveau>();
  const bas = (): Niveau => ({ pieces: plan.pieces.map(({ id, contour: q, sol, mur }) => ({ id, contour: q, sol, mur })), ouvertures: plan.ouvertures, meubles: base.meubles.map((m): Pose => [m.type, m.x, m.y, m.angle, { modele: m.modele, ...(m.l && { l: m.l }), ...(m.h && { h: m.h }) }]) });
  niveaux.set(0, artisan && g.essai ? { ...bas(), meubles: [...(g.essai === 'echelles' || g.essai === 'neufs' || g.essai === 'coffres' ? [] : [['coffre', 0.5, 0.9, GAUCHE], ['plante_pot', 0.5, 3.9, 0]] as Pose[]), ...bas().meubles.filter((m) => !dansContour(salle, m[1], m[2]))] } : bas());
  if (artisan && haut.length) {
    niveaux.set(1, {
      pieces: pieces(g.sol, g.mur), ouvertures: [...passages, fen('f1', 'p0', 0, 0.17), fen('f2', 'p0', 0, 0.6), fen('f3', 'p0', 3, 0.4), fen('f4', 'p1', 2, 0.4), fen('f5', 'p1', 0, 0.5), porte('balcon', 'p1', 3, 0.5)],
      meubles: [['lit_bois', 1.1, 1.4, HAUT], ['tapis', 2.7, 2.2, 0], ['coffre', 0.55, 3.1, GAUCHE], ['lit_planches', 6.3, 1.25, HAUT], ['lit_planches', 7.6, 1.25, HAUT], ['tapis', 7.1, 2.9, 0, { modele: 1 }], ...(grand ? [['table_bois', 2, 6, 0], ['chaise', 2, 6.75, BAS], ['etagere', 0.45, 5.9, GAUCHE]] as Pose[] : [])], gens: [[2.9, 2.2, 1.1, 'tisserande']],
    });
    const affaires: Record<Gout['usage'], Pose[]> = {
      grain: [['sacs_grain', 0.9, 1.1, 0], ['sacs_grain', 1.9, 1.1, 0.2], ['sacs_grain', 2.9, 1.1, 0.1], ['sacs_grain', 1, 2.1, 0.1], ['sechoir_herbes', 2.7, 2.7, 0], ['coffre_grain', 1.2, 3.5, BAS], ['caisse', 6.3, 1.2, 0], ['caisse', 7.1, 1.2, 0], ['panier', 8.2, 2.7, 0], ['jarre', 6.4, 3.6, 0], ['sacs_grain', 7.4, 3.5, 0]],
      dormir: [['paillasse', 1, 1.6, 0], ['paillasse', 2.3, 1.6, 0.05], ['lit_planches', 3.5, 1.65, 0], ['tapis', 2.6, 3.3, 0], ['coffre', 0.9, 3.6, GAUCHE], ['bougie', 4, 3.2, 0], ['paillasse', 6.4, 1.6, 0], ['paillasse', 7.6, 1.7, 0], ['coffre', 7, 3.7, BAS], ['tabouret', 8.2, 3, 0]],
      foin: [['panier', 4.6, 3.4, 0], ['coffre', 8.1, 3.4, -GAUCHE]],
    };
    niveaux.set(2, { grenier: true, pieces: pieces('bois', 'bois'), ouvertures: passages, meubles: affaires[g.usage] });
  }
  const seul = type === 'chaumiere_simple' && g.chaumiere;
  if (seul) niveaux.set(2, { grenier: true, pieces: plan.pieces.map(({ id, contour: q }) => ({ id, contour: q, sol: 'bois', mur: 'bois' })), ouvertures: [], meubles: [['sacs_grain', 0.9, 1.1, 0], ['sacs_grain', 1.8, 1.1, 0.2], ['paillasse', 1, 2.7, 0], ['panier', 2.6, 2.9, 0], ['sechoir_herbes', 2.8, 1.5, 0]] });
  if (tour) niveaux.set(1, { pieces: plan.pieces.map(({ id, contour: q }) => ({ id, contour: q, sol: 'bois', mur: 'pierre' })), ouvertures: plan.ouvertures.filter((x) => x.type === 'fenetre'), meubles: [['lit_bois', 1.5, 2.5, HAUT], ['tapis', 2.9, 3.4, 0, { l: 1.6, h: 1.1 }], ['coffre', 2.6, 4.55, BAS]] });
  if (artisan) {
    const rect = (x0: number, y0: number, x1: number, y1: number): Vec[] => v([x0, y0], [x1, y0], [x1, y1], [x0, y1]);
    const habit = (roche: boolean): { sol: string; mur: string } => (g.fini === 'pierre' || (g.fini === 'mixte' && roche) ? { sol: 'pierre', mur: 'pierre' } : g.fini === 'bois' ? { sol: 'bois', mur: 'bois' } : { sol: 'terre_battue', mur: g.fini === 'terre' ? 'torchis' : 'pierre' });
    const loin = g.fosse !== 'maison';
    const seule = g.fosse === 'chantier';
    const tout = g.fosse === 'terre';
    const coin: Record<Gout['reserve'], Pose[]> = {
      vin: [['casier_vin', 1, 0.5, HAUT], ['casier_vin', 2.3, 0.5, HAUT], ['casier_vin', 3.6, 0.5, HAUT], ['tonneau', 0.7, 3.8, 0], ['tonneau', 1.5, 3.8, 0, { modele: 1 }], ['tonneau', 2.3, 3.8, 0], ['table_ronde', 1.9, 2.2, 0], ['tabouret', 1.05, 2.3, 0], ['tabouret', 2.7, 2.1, 0], ['lanterne', 1.9, 2.2, 0], ['tonneau', 6.3, 0.8, 0], ['tonneau', 7.1, 0.8, 0, { modele: 1 }], ['tonneau', 8.3, 2, 0], ['lanterne', 7.4, 2.6, 0]],
      vivres: [['cellier', 1.4, 0.52, HAUT], ['saloir', 3.3, 0.75, 0], ['jarre', 0.6, 2, 0], ['jarre', 0.6, 2.6, 0], ['jarre', 0.6, 3.2, 0], ['caisse', 1.2, 3.9, 0], ['caisse', 2, 3.9, 0], ['sacs_grain', 3, 3.8, 0], ['lanterne', 2.4, 2.3, 0], ['garde_manger', 6.6, 0.55, HAUT], ['panier', 7.7, 0.8, 0], ['panier', 8.2, 1.4, 0], ['lanterne', 7.4, 2.6, 0]],
      tresor: [['coffre_fort', 1, 0.6, HAUT], ['coffre_cloute', 2.4, 0.55, HAUT], ['coffre_serrure', 3.5, 0.55, HAUT], ['tapis', 2, 2.3, 0], ['lanterne', 2, 2.3, 0], ['coffre', 0.5, 3.4, GAUCHE], ['armoire', 6.7, 0.55, HAUT], ['lanterne', 7.4, 2.6, 0]],
    };
    niveaux.set(-1, {
      cave: true,
      pieces: [{ id: 'c0', contour: salle, ...habit(true) }, { id: 'c1', contour: chambre, ...habit(true) }, { id: 'c2', contour: rect(0, 4.5, 4, 8), ...habit(false) },
        ...(loin ? [{ id: 'c3', contour: rect(4, 4.5, 9, seule ? 8.5 : 9.5), ...(seule ? { sol: 'bois', mur: 'pierre' } : habit(false)) }, ...(seule ? [] : [{ id: 'c4', contour: rect(4, 9.5, 9, 14), ...habit(false) }])] : []),
        ...(tout ? [{ id: 'c5', contour: rect(9, 4.5, 14, 9.5), ...habit(false) }, { id: 'c6', contour: rect(9, 9.5, 14, 14), ...habit(false) }, { id: 'c7', contour: rect(-1, 9.5, 4, 14), ...habit(false) }] : [])],
      ouvertures: [porte('a', 'c1', 4, 0.3), porte('b', 'c2', 0, 0.3), ...(loin ? [porte('c', 'c3', 0, 0.75), ...(seule ? [] : [porte('d', 'c4', 0, 0.5)])] : []), ...(tout ? [porte('e', 'c5', 3, 0.5), porte('f', 'c6', 0, 0.5), porte('g', 'c7', 1, 0.5)] : [])],
      meubles: [...coin[g.reserve].filter((m) => g.bouteilles < 0 || !['casier_vin', 'table_ronde', 'tabouret'].includes(m[0])), ...(g.foyer ? [['atre_pierre', 2.1, 7.45, BAS]] as Pose[] : []), ['tonneau', 0.8, 5.4, 0], ['tonneau', 0.8, 6.3, 0], ['lanterne', 2.4, 6.4, 0], ...(seule ? [] : [['sacs_grain', 4.9, 8.7, 0], ['sacs_grain', 5.9, 8.7, 0.2], ['caisse', 8.3, 8.6, 0]] as Pose[]), ['lanterne', 6.5, 6.9, 0], ['jarre', 4.7, 13.3, 0], ['jarre', 5.3, 13.3, 0], ['lanterne', 6.5, 11.6, 0], ['coffre', 8.5, 12, -GAUCHE], ['lanterne', 11.5, 7, 0], ['lanterne', 11.5, 11.7, 0], ['lanterne', 1.5, 11.7, 0], ['caisse', 13, 5.3, 0], ['tonneau', 13.1, 13.2, 0]], gens: [[3.4, 2.6, -2.6, 'boulanger']],
    });
  }

  if (artisan && g.profond) niveaux.set(-2, { cave: true, pieces: [{ id: 'd0', contour: salle, sol: 'pierre', mur: 'pierre' }, { id: 'd1', contour: chambre, sol: 'pierre', mur: 'pierre' }], ouvertures: [porte('a', 'd1', 4, 0.3)], meubles: [['tonneau', 0.8, 0.9, 0], ['tonneau', 1.65, 0.9, 0, { modele: 1 }], ['tonneau', 2.5, 0.9, 0], ['coffre_fort', 1, 3.9, BAS], ['coffre_cloute', 2.5, 3.95, BAS], ['lanterne', 2.1, 2.5, 0], ['caisse', 6.4, 0.9, 0], ['caisse', 7.2, 0.9, 0], ['jarre', 8.3, 2, 0], ['jarre', 8.3, 2.7, 0], ['lanterne', 7, 2.9, 0]] });

  const monter = (c: Ctx, n: number): void => {
    if (artisan && g.essai === 'coffres') return;
    if (artisan && g.essai === 'neufs') { if (n === 0) { if (g.modele < 0) for (let i = 0; i < 8; i++) dessinerNeuf(c, i, o.x + 0.85 + (i % 4) * 1.25, o.y + (i < 4 ? 1.25 : 3.35), [0.72, 0.68, 0.62, 0.56, 0.72, 0.5, 0.8, 0.66][i]!); else dessinerNeuf(c, g.modele, o.x + 2.75, o.y + 2.3, 1.45); } return; }
    if (artisan && g.essai) { if (n === 0 && g.essai === 'echelles') { for (const i of g.modele < 0 ? [0, 1, 2, 3, 4] : [g.modele]) dessinerModeleEchelle(c, o.x + (g.modele < 0 ? 0.72 + i * 1.02 : 2.75), o.y + 2.35, i, g.echelle, g.modele < 0 ? 0.92 : 1.7); } else if (n === 0) dessinerEscalier(c, o.x + 2.75, o.y + 2.35, { forme: g.forme, double: g.double, niveau: g.niveau }); return; }
    const [dessus, dessous] = [[...niveaux.keys()].some((x) => x > n), [...niveaux.keys()].some((x) => x < n)];
    const e = artisan ? ECHELLE : tour ? { x: 3.9, y: 2.1 } : { x: 4.15, y: 2.2 };
    if (!artisan || g.monte === 'echelle') {
      if (dessous || dessus) dessinerEchelle(c, o.x + e.x, o.y + e.y, { niveau: g.echelle, dessous, dessus, fermee: g.trappe });
      return;
    }
    if (dessous) { const q = VOLEES[n - 1]!; escalier(c, o.x + q[0], o.y + q[1], q[2], true); }
    if (dessus) { const q = VOLEES[n]!; escalier(c, o.x + q[0], o.y + q[1], q[2], false); }
  };
  const maison = (n: Niveau, toit: number, graine: number, avecMeubles = true): [ObjetScene[], Vec[]] => {
    const p = { ...nu, graine: plan.graine + graine, pieces: n.pieces, ouvertures: n.ouvertures } as PlanMaison;
    const meubles: Record<string, ObjetScene[]> = {};
    if (avecMeubles) n.meubles.forEach(([t, x, y, a, q], i) => { const d = n.pieces.find((z) => dansContour(z.contour, x, y)); if (d) (meubles[d.id] ??= []).push(...creerMeuble(t, x, y, a, { modele: 0, graine: i * 7 + 3, ...(!g.feu && /atre|foyer/.test(t) && { feu: 'vide' as const }), ...q })); });
    return [[...creerMaison(p, { opaciteToit: toit, ...(toit === 1 && g.tuiles !== 'bon' && { etatToit: { palier: g.tuiles, trous: g.tuiles === 'troue' ? 3 : 0 } }), piecesEclairees: n.pieces.map((q) => q.id), meubles }), ...(avecMeubles ? (n.gens ?? []).map(([x, y, angle, role], i) => creerPersonnage({ graine: 12 + i * 9, role }, { x: x + o.x, y: y + o.y, angle, pose: 'attendre' }, 'meuble')) : [])], contourDe(p)];
  };
  const toitEntier = (c: Ctx): void => scene(c, creerMaison(plan, { opaciteToit: 1 }), egout);
  const petit = artisan && g.taille === 'petit';
  const avecBalcon = artisan && g.taille !== 'sans';
  const vues = new Map<number, Image>();
  const cave = artisan && niveaux.get(-1);
  if (cave) mursSousSol = {
    murs: cave.pieces.flatMap((q) => q.contour.map((p, i): [Vec, Vec] => [p, q.contour[(i + 1) % q.contour.length]!])),
    portes: cave.ouvertures.map((d) => { const q = cave.pieces.find((x) => x.id === d.pieceId)!.contour; const [a, b] = [q[d.cote]!, q[(d.cote + 1) % q.length]!]; return { x: a.x + (b.x - a.x) * d.position, y: a.y + (b.y - a.y) * d.position }; }),
  };
  for (const [n, niveau] of niveaux) {
    const cadre = niveau.cave ? { x0: o.x - 1, y0: o.y, x1: o.x + 14, y1: o.y + 14 } : b;
    vues.set(n, image(cadre, MARGE, (c) => {
      const [objets, tour2] = maison(niveau, 0, n * 31);
      // Plus bas que l'étage regardé : le toit de la partie plus basse, et le balcon.
      if (n > 0) { if (petit) toitEntier(c); if (avecBalcon) { balcon(c, o, g); escalierDehors(c, o, g); } ombre(c, tour2, n > 1 ? 2.6 : 1.3); }
      if (niveau.cave) { const terre = decaler(tour2, 0.5); ombreContact(c, terre, 0.3, 0.8); polygoneEncre(c, terre, '#3d2a1c', { ep: TRAIT.fort, graine: 8 }); ombreInterne(c, terre, 0.4, 0.8); }
      const bord = decaler(tour2, 0.16);
      scene(c, objets, bord);
      if (niveau.grenier && g.usage === 'foin') for (const [x, y, l, h, k] of [[1.5, 1.5, 1.25, 0.95, 3], [2.7, 2.9, 1.3, 0.9, 8], [1.1, 3.1, 0.8, 0.8, 12], [7.1, 1.8, 1.1, 1.05, 17]] as const) {
        const tas = ovale(o.x + x, o.y + y, l, h, k, 0.13, 0, 26);
        ombre(c, tas, 0.35); ombreContact(c, tas, 0.2, 0.5);
        paille(c, tas, { graine: k, teinte: PALETTE.toitChaume, desordre: 0.9 }); bomber(c, tas, 0.5); contourEncre(c, tas, { ep: TRAIT.moyen, graine: k });
      }
      if (niveau.grenier && g.tuiles !== 'bon') for (const [x, y, R, k] of g.tuiles === 'troue' ? [[1.55, 1.5, 0.95, 4], [7.1, 2.5, 0.8, 9]] as const : [[3.9, 2.5, 0.75, 4]] as const) {
        // L'eau sous le trou : une tache sombre, une flaque, et le jour qui tombe du toit.
        const [q, e] = [{ x: o.x + x, y: o.y + y }, g.tuiles === 'troue'];
        c.save(); c.globalAlpha = 0.5; c.fillStyle = '#2b2018'; c.filter = 'blur(2px)'; c.beginPath(); chemin(c, ovale(q.x, q.y, R * 1.2, R, k, 0.16, 0, 30)); c.fill(); c.restore();
        if (!e) continue;
        c.save(); c.globalAlpha = 0.72; polygoneEncre(c, ovale(q.x + 0.1, q.y + 0.12, R * 0.62, R * 0.42, k + 1, 0.16, 0, 26), '#7d9aa8', { ep: TRAIT.fin, graine: k }); c.restore();
        const jour = c.createRadialGradient(q.x, q.y, 0, q.x, q.y, R * 1.25); jour.addColorStop(0, '#fff6d8b8'); jour.addColorStop(0.6, '#fff0c055'); jour.addColorStop(1, '#fff0c000');
        c.fillStyle = jour; c.fillRect(q.x - 2, q.y - 2, 4, 4);
      }
      if (niveau.grenier) {
        c.save(); c.beginPath(); chemin(c, bord); c.clip();
        // La pente du toit : on ne tient debout qu'au milieu. Les chevrons portent le toit que l'on a ôté.
        ombreInterne(c, tour2, 1.15, 0.75);
        const z = boite(tour2);
        for (let x = z.x0 + 0.75, i = 0; x < z.x1; x += 1.3, i++) for (const y of [z.y0 + 0.45, z.y1 - 0.45]) { const s = rectangle(x, y, 0.16, 0.95); ombreContact(c, s, 0.06, 0.4); planches(c, s, { angle: Math.PI / 2, teinte: PALETTE.bois, largeur: 0.2, longueur: 3, graine: i }); biseau(c, s, 0.04, 0.8); contourEncre(c, s, { ep: TRAIT.fin, graine: i }); }
        c.restore();
      }
      if (niveau.cave) {
        c.save(); c.beginPath(); chemin(c, bord); c.clip();
        // Les étais : des poteaux qui tiennent le plafond de chaque grande pièce creusée hors de la maison.
        for (const q of niveau.pieces.slice(3)) { if (g.fosse === 'chantier') break; const z = boite(q.contour); for (const [x, y] of [[z.x0 + 1.5, z.y0 + 1.4], [z.x1 - 1.5, z.y0 + 1.4], [z.x0 + 1.5, z.y1 - 1.4], [z.x1 - 1.5, z.y1 - 1.4]] as const) { const e = { x: o.x + x, y: o.y + y }; ombreContact(c, rectangle(e.x, e.y, 0.3, 0.3), 0.18, 0.6); dessinerPoteau(c, e, 0, 0.3, g.fini === 'pierre' ? PALETTE.pierre : PALETTE.bois, Math.round(x * 9 + y)); } }
        // La nuit de sous terre, percée par les lanternes.
        if (!g.noir) {
        const nuit = document.createElement('canvas'); nuit.width = c.canvas.width; nuit.height = c.canvas.height;
        const k = nuit.getContext('2d')!; k.fillStyle = '#0d0814'; k.globalAlpha = 0.62; k.fillRect(0, 0, nuit.width, nuit.height); k.globalAlpha = 1; k.setTransform(c.getTransform());
        const feux = niveau.meubles.filter((m) => m[0] === 'lanterne' && niveau.pieces.some((q) => dansContour(q.contour, m[1], m[2])));
        k.globalCompositeOperation = 'destination-out';
        for (const [, x, y] of feux) { const l = k.createRadialGradient(o.x + x, o.y + y, 0.2, o.x + x, o.y + y, 3.1); l.addColorStop(0, '#000'); l.addColorStop(0.45, '#000a'); l.addColorStop(1, '#0000'); k.fillStyle = l; k.fillRect(o.x + x - 3.2, o.y + y - 3.2, 6.4, 6.4); }
        c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(nuit, 0, 0); c.restore();
        c.globalCompositeOperation = 'soft-light';
        for (const [, x, y] of feux) { const l = c.createRadialGradient(o.x + x, o.y + y, 0, o.x + x, o.y + y, 2.4); l.addColorStop(0, PALETTE.lumiereChaude); l.addColorStop(1, '#ffc67e00'); c.fillStyle = l; c.fillRect(o.x + x - 2.5, o.y + y - 2.5, 5, 5); }
        }
        c.restore();
        if (g.fosse === 'terre') {
          // La borne : au-delà, c'est la terre d'une famille.
          c.save(); c.strokeStyle = '#e0563a'; c.lineWidth = 0.13; c.setLineDash([0.45, 0.32]); c.beginPath(); c.moveTo(o.x + 14.75, o.y + 1); c.lineTo(o.x + 14.75, o.y + 15); c.stroke(); c.restore();
        }
      }
      monter(c, n);
      // Tout au fond, rien autour des murs : noir.
      if (n < -1) { c.save(); c.globalCompositeOperation = 'destination-in'; c.fillStyle = '#000'; c.beginPath(); chemin(c, decaler(tour2, 0.24)); c.fill(); c.restore(); }
      if (n === 0 && avecBalcon) { sousBalcon(c, o); escalierDehors(c, o, g); }
    }));
  }
  const ferme = image(b, MARGE, (c) => {
    if (avecBalcon) { balcon(c, o, g); escalierDehors(c, o, g); }
    if (petit || avecBalcon) toitEntier(c);
    if (petit) {
      const n = niveaux.get(1)!;
      const [objets, t] = maison(n, 1, 0, false);
      const bord = decaler(t, 0.5);
      // L'ombre de l'étage sur le toit d'à côté, plus bas.
      c.save(); c.beginPath(); chemin(c, egout); c.clip(); ombre(c, bord, 1.6); c.restore();
      scene(c, objets, bord);
    }
    if (avecBalcon) (g.lucarnes.length ? g.lucarnes : LUCARNES_DU_JEU).forEach((q, k) => lucarne(c, o.x + q.x, o.y + (q.nord ? 0.95 : 3.55), q.nord, plan.toit, 3 + k * 5));
    if (seul) lucarne(c, o.x + 2.5, o.y + 3.05, false, plan.toit, 7);
    if (tour) lucarne(c, o.x + 2.6, o.y + 4.15, false, plan.toit, 5);
  });
  return { id: plan.id, type, centre: { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 }, vues, ferme, toit: image(b, MARGE, toitEntier) };
}
