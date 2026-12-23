import { MURS, type MateriauMur } from '../../donnees/materiaux';
import type { Noeud, OuverturePlacee, SegmentMur } from '../../modele/plan';
import { hacher } from '../alea';
import type { Vec } from '../contrat';
import { TRAIT, contourEncre, ligneEncre } from '../encre';
import { rectangle } from '../formes';
import { PALETTE, assombrir, eclaircir, varierDe } from '../palette';
import { blocsPierre, planches } from '../textures';
import { biseau } from '../volume';
import { chainage, contourPropre, corpsRiche, estMaconne, poteauRiche, teinteTaille } from './murs-riches';

type Ctx = CanvasRenderingContext2D;

export interface MurTrace {
  segment: SegmentMur;
  materiau: MateriauMur;
  epaisseur: number;
  longueur: number;
  angle: number;
  /** Rallonge de la face extérieure et de la face intérieure, au début et à la fin (onglet). */
  onglets: [number, number];
  /** Morceaux pleins entre les ouvertures, en mètres depuis le début. */
  pleins: [number, number][];
}

export function materiauMur(id: string): MateriauMur {
  const m = MURS[id];
  if (!m) throw new Error(`Mur inconnu : ${id}`);
  return m;
}

export function epaisseurDe(s: SegmentMur): number {
  const m = materiauMur(s.mur);
  return s.type === 'cloison' ? m.epaisseurCloison : m.epaisseur;
}

export function tracerMurs(segments: readonly SegmentMur[], noeuds: readonly Noeud[], ouvertures: readonly OuverturePlacee[]): MurTrace[] {
  const onglet = (s: SegmentMur, bout: Vec): number => {
    if (s.type === 'cloison') return 0;
    const n = noeuds.find((q) => q.murs.some((m) => m.segment === s && Math.hypot(q.p.x - bout.x, q.p.y - bout.y) < 0.1));
    const dehors = n?.murs.filter((m) => m.segment.type === 'exterieur') ?? [];
    const moi = dehors.find((m) => m.segment === s);
    const autre = dehors.find((m) => m.segment !== s);
    if (dehors.length !== 2 || !moi || !autre) return 0;
    const cos = moi.vers.x * autre.vers.x + moi.vers.y * autre.vers.y;
    // Positif quand l'angle est saillant : la face extérieure dépasse, la face intérieure rentre.
    const saillant = Math.sign(-(autre.vers.x * s.normale.x + autre.vers.y * s.normale.y));
    return (saillant * epaisseurDe(s) * Math.sqrt((1 + cos) / Math.max(0.05, 1 - cos))) / 2;
  };
  return segments.map((segment) => {
    const { a, b } = segment;
    const longueur = Math.hypot(b.x - a.x, b.y - a.y);
    const pleins: [number, number][] = [];
    let t = 0;
    for (const o of ouvertures.filter((p) => p.segment === segment).sort((x, y) => x.s - y.s)) {
      pleins.push([t, o.s - o.largeur / 2]);
      t = o.s + o.largeur / 2;
    }
    pleins.push([t, longueur]);
    return {
      segment, longueur, pleins,
      materiau: materiauMur(segment.mur),
      epaisseur: epaisseurDe(segment),
      angle: Math.atan2(b.y - a.y, b.x - a.x),
      onglets: [onglet(segment, a), onglet(segment, b)],
    };
  });
}

/** Emprise d'un morceau de mur dans son repère : x le long du mur, y négatif vers dehors. */
function morceau(m: MurTrace, [t0, t1]: [number, number]): Vec[] {
  const e = m.epaisseur / 2;
  const d = t0 <= 0 ? m.onglets[0] : 0;
  const f = t1 >= m.longueur ? m.onglets[1] : 0;
  return [{ x: t0 - d, y: -e }, { x: t1 + f, y: -e }, { x: t1 - f, y: e }, { x: t0 + d, y: e }];
}

/** Repère local d'un mur : origine à son début, x le long. */
export function dansMur(ctx: Ctx, m: Pick<MurTrace, 'segment' | 'angle'>, f: () => void): void {
  ctx.save();
  ctx.translate(m.segment.a.x, m.segment.a.y);
  ctx.rotate(m.angle);
  f();
  ctx.restore();
}

/** Emprises au sol (repère de la maison), pour les ombres. */
export function emprisesMur(m: MurTrace, avecOuvertures: boolean): Vec[][] {
  const c = Math.cos(m.angle);
  const s = Math.sin(m.angle);
  const { a } = m.segment;
  const morceaux: [number, number][] = avecOuvertures ? [[0, m.longueur]] : m.pleins;
  return morceaux.map((p) => morceau(m, p).map((q) => ({ x: a.x + q.x * c - q.y * s, y: a.y + q.x * s + q.y * c })));
}

export function dessinerMur(ctx: Ctx, m: MurTrace, graine: number): void {
  const cloison = m.segment.type === 'cloison';
  const mat = m.materiau;
  const e = m.epaisseur;
  dansMur(ctx, m, () => {
    m.pleins.forEach((plein, k) => {
      if (plein[1] - plein[0] < 0.02) return;
      const poly = morceau(m, plein);
      const g = graine + k * 7;
      ctx.save();
      ctx.translate(plein[0], -e / 2);
      const local = poly.map((p) => ({ x: p.x - plein[0], y: p.y + e / 2 }));
      const riche = corpsRiche(ctx, local, plein[1] - plein[0], e, mat, cloison, g);
      if (riche) {
        // Déjà peint, avec ses propres motifs.
      } else if (cloison) {
        planches(ctx, local, { graine: g, teinte: mat.teinteCloison, largeur: e, longueur: 1.7, usure: mat.usure });
      } else if (mat.texture === 'madriers') {
        planches(ctx, local, { graine: g, teinte: mat.teinte, largeur: e / 2, longueur: mat.longueur, usure: mat.usure });
      } else {
        blocsPierre(ctx, local, { graine: g, teinte: mat.teinte, hauteur: e, largeur: mat.longueur, usure: mat.usure });
      }
      if (contourPropre(mat, cloison)) {
        ctx.restore();
        return;
      }
      biseau(ctx, local, e * 0.24, cloison ? 0.6 : 0.75);
      ctx.restore();
      // Les deux faces ; les bouts sont cachés par un poteau ou par le montant d'une ouverture.
      ligneEncre(ctx, poly[0]!, poly[1]!, { ep: cloison ? TRAIT.moyen : TRAIT.fort, graine: g, effile: false });
      ligneEncre(ctx, poly[3]!, poly[2]!, { ep: TRAIT.moyen, graine: g + 1, effile: false });
      if (!cloison) {
        ctx.save();
        ctx.translate(plein[0], 0);
        chainage(ctx, mat, plein[1] - plein[0], [plein[0] <= 0 && Math.abs(m.onglets[0]) > 0.02, plein[1] >= m.longueur && Math.abs(m.onglets[1]) > 0.02], g);
        ctx.restore();
      }
    });
  });
}

/** Poteau carré vu du dessus : cernes du bois de bout, arêtes éclairées. */
export function dessinerPoteau(ctx: Ctx, p: Vec, angle: number, taille: number, teinte: string, graine: number, materiau?: MateriauMur): void {
  if (materiau?.poteau.style) {
    poteauRiche(ctx, p, angle, taille, materiau, graine);
    return;
  }
  const t = taille * (0.96 + 0.08 * hacher(graine, 1));
  const c = varierDe(teinte, hacher(graine, 2), hacher(graine, 3), 0.09);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(angle + (hacher(graine, 4) - 0.5) * 0.05);
  const carre = rectangle(0, 0, t, t);
  planches(ctx, carre.map((q) => ({ x: q.x, y: q.y })), { teinte: c, largeur: t * 1.2, longueur: 9, graine, usure: 0.3 });
  biseau(ctx, carre, t * 0.17, 1);
  const tete = rectangle(0, 0, t * 0.58, t * 0.58);
  ctx.fillStyle = eclaircir(c, 0.16);
  ctx.beginPath();
  tete.forEach((q) => ctx.lineTo(q.x, q.y));
  ctx.fill();
  // Cernes et fente de séchage.
  ctx.strokeStyle = assombrir(c, 0.45);
  ctx.lineWidth = TRAIT.detail;
  for (const r of [0.07, 0.15, 0.22]) {
    ctx.beginPath();
    ctx.ellipse(t * 0.03, -t * 0.02, t * r, t * r * 0.85, hacher(graine, 5) * 3, 0, 7);
    ctx.stroke();
  }
  contourEncre(ctx, tete, { ep: TRAIT.detail * 1.2, graine, couleur: assombrir(c, 0.6) });
  const cap = hacher(graine, 6) * 6.28;
  ligneEncre(ctx, { x: 0, y: 0 }, { x: Math.cos(cap) * t * 0.36, y: Math.sin(cap) * t * 0.36 }, { ep: TRAIT.detail, graine });
  contourEncre(ctx, carre, { ep: TRAIT.moyen * 1.15, graine });
  ctx.restore();
}

/** Position et taille de tous les poteaux : aux nœuds, puis le long des murs trop longs. */
export function poteaux(noeuds: readonly Noeud[], murs: readonly MurTrace[]): { p: Vec; angle: number; taille: number; teinte: string; materiau: MateriauMur }[] {
  const res = noeuds.map((n) => {
    const dehors = n.murs.filter((m) => m.segment.type === 'exterieur');
    const mat = materiauMur((dehors[0] ?? n.murs[0]!).segment.mur);
    const [u, v] = dehors.length === 2 ? dehors : n.murs;
    let angle = Math.atan2(u!.vers.y, u!.vers.x);
    if (dehors.length === 2 && v) {
      const c = Math.abs(u!.vers.x * v.vers.x + u!.vers.y * v.vers.y);
      // Angle obtus ou aigu : le poteau se place sur la bissectrice.
      if (c > 0.05 && c < 0.98) angle = Math.atan2(u!.vers.y + v.vers.y, u!.vers.x + v.vers.x);
    }
    return { p: n.p, angle, taille: dehors.length ? mat.poteau.taille : mat.poteau.taille * 0.75, teinte: mat.poteau.teinte, materiau: mat };
  });
  for (const m of murs) {
    if (m.segment.type === 'cloison') continue;
    const nb = Math.floor(m.longueur / m.materiau.poteau.ecart);
    const { taille, teinte } = m.materiau.poteau;
    for (let k = 1; k <= nb; k++) {
      const vise = (m.longueur * k) / (nb + 1);
      // Se glisser dans le plein le plus proche, loin des ouvertures.
      const places = m.pleins.filter(([a, b]) => b - a > taille * 2.6).map(([a, b]) => Math.max(a + taille * 1.3, Math.min(b - taille * 1.3, vise)));
      const s = places.sort((a, b) => Math.abs(a - vise) - Math.abs(b - vise))[0];
      if (s === undefined || Math.abs(s - vise) > 0.9 || s < 1 || s > m.longueur - 1) continue;
      res.push({ p: { x: m.segment.a.x + Math.cos(m.angle) * s, y: m.segment.a.y + Math.sin(m.angle) * s }, angle: m.angle, taille: taille * 0.9, teinte, materiau: m.materiau });
    }
  }
  return res;
}

export const teinteSeuil = (m: MateriauMur): string => (m.texture === 'blocs' ? PALETTE.pierre : estMaconne(m.texture) ? teinteTaille(m) : melangeBois);
const melangeBois = assombrir(PALETTE.boisClair, 0.12);
