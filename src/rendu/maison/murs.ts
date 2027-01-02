import { MURS, type MateriauMur } from '../../donnees/materiaux';
import type { Noeud, OuverturePlacee, SegmentMur } from '../../modele/plan';
import { hacher } from '../alea';
import type { Vec } from '../contrat';
import { TRAIT, contourEncre, ligneEncre } from '../encre';
import { rectangle } from '../formes';
import { PALETTE, assombrir, eclaircir, melanger, varierDe } from '../palette';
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
  /** Coupe du mur à son début et à sa fin. */
  bouts: [Bout, Bout];
  /** Morceaux pleins entre les ouvertures, en mètres depuis le début. */
  pleins: [number, number][];
}

export function materiauMur(id: string): MateriauMur {
  const m = MURS[id];
  if (!m) throw new Error(`Mur inconnu : ${id}`);
  return m;
}

/** Un muret est plus mince, et bien plus bas : on voit par-dessus. */
const MURET = { epaisseur: 0.6, hauteur: 0.3 };

export function epaisseurDe(s: SegmentMur): number {
  if (s.genre === 'poteaux') return 0;
  const m = materiauMur(s.mur);
  return (s.type === 'cloison' ? m.epaisseurCloison : m.epaisseur) * (s.genre === 'muret' ? MURET.epaisseur : 1);
}

/** Hauteur de l'ombre dehors (m). */
export const hauteurDe = (m: MurTrace): number => m.materiau.hauteur * (m.segment.genre === 'muret' ? MURET.hauteur : 1);

/** Une rangée de poteaux n'a rien entre ses poteaux. */
const plein = (s: SegmentMur): boolean => s.genre !== 'poteaux';
type Branche = Noeud['murs'][number];

/** Deux murs qui se touchent forment-ils un angle de moins de 60° ? */
const serre = (murs: readonly Branche[]): boolean => murs.some((a, i) => murs.slice(i + 1).some((b) => a.vers.x * b.vers.x + a.vers.y * b.vers.y > 0.5));

/**
 * Murs dont les bouts se taillent l'un sur l'autre à cette jonction, face contre face. Vide : chacun s'arrête au milieu, caché par
 * le poteau ; une cloison passe toujours sous le mur extérieur où elle s'appuie.
 */
function tailles(n: Noeud): Branche[] {
  const murs = n.murs.filter((m) => plein(m.segment));
  const dehors = murs.filter((m) => m.segment.type !== 'cloison');
  if (dehors.some((m) => m.segment.type === 'libre')) return dehors.length > 1 ? dehors : [];
  if (dehors.length === 2) return epaisseurDe(dehors[0]!.segment) !== epaisseurDe(dehors[1]!.segment) ? dehors : [];
  if (!dehors.length && (murs.length === 2 || serre(murs))) return murs;
  return [];
}

/** De combien chaque face d'un mur dépasse le milieu de la jonction (négatif : elle s'arrête avant). */
export interface Bout {
  dehors: number;
  dedans: number;
  /** Vrai coin de deux murs : il peut porter un chaînage. */
  coin: boolean;
  /** Taillé en pointe jusqu'au milieu de la jonction. */
  pointe: boolean;
}

export function tracerMurs(segments: readonly SegmentMur[], noeuds: readonly Noeud[], ouvertures: readonly OuverturePlacee[]): MurTrace[] {
  const droit = { dehors: 0, dedans: 0, coin: false, pointe: false };
  const bout = (s: SegmentMur, p: Vec, debut: boolean): Bout => {
    const n = noeuds.find((q) => q.murs.some((m) => m.segment === s && Math.hypot(q.p.x - p.x, q.p.y - p.y) < 0.1));
    const taille = n ? tailles(n) : [];
    const lui = taille.find((m) => m.segment === s);
    if (lui) {
      const h = epaisseurDe(s) / 2;
      const cap = (m: Branche): number => Math.atan2(m.vers.y, m.vers.x);
      /** Du côté `sens`, la face du mur rencontre celle du premier voisin. */
      const face = (sens: 1 | -1): number => {
        let ecart = 2 * Math.PI;
        let voisin = lui;
        for (const m of taille) {
          if (m === lui) continue;
          const d = ((cap(m) - cap(lui)) * sens + 4 * Math.PI) % (2 * Math.PI);
          if (d < ecart) [ecart, voisin] = [d, m];
        }
        const sin = Math.sin(ecart);
        // Dans le prolongement l'un de l'autre : rien à tailler.
        if (Math.abs(sin) < 0.1) return 0;
        return Math.max(-8 * h, Math.min(5 * h, -(epaisseurDe(voisin.segment) / 2 + h * Math.cos(ecart)) / sin));
      };
      const [dehors, dedans] = debut ? [face(-1), face(1)] : [face(1), face(-1)];
      return { dehors, dedans, coin: taille.length === 2 && Math.abs(dehors - dedans) > 0.04, pointe: true };
    }
    if (s.type === 'cloison') return droit;
    const exterieurs = n?.murs.filter((m) => m.segment.type === 'exterieur' && plein(m.segment)) ?? [];
    const moi = exterieurs.find((m) => m.segment === s);
    const autre = exterieurs.find((m) => m.segment !== s);
    if (exterieurs.length !== 2 || !moi || !autre) return droit;
    const cos = moi.vers.x * autre.vers.x + moi.vers.y * autre.vers.y;
    // Positif quand l'angle est saillant : la face extérieure dépasse, la face intérieure rentre.
    const saillant = Math.sign(-(autre.vers.x * s.normale.x + autre.vers.y * s.normale.y));
    const d = (saillant * epaisseurDe(s) * Math.sqrt((1 + cos) / Math.max(0.05, 1 - cos))) / 2;
    return { dehors: d, dedans: -d, coin: Math.abs(d) > 0.02, pointe: false };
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
      bouts: [bout(segment, a, true), bout(segment, b, false)],
    };
  });
}

/** Un morceau de mur dans son repère : x le long du mur, y négatif vers dehors. Ses deux faces, et son emprise. */
function morceau(m: MurTrace, [t0, t1]: [number, number]): { dehors: [Vec, Vec]; dedans: [Vec, Vec]; poly: Vec[] } {
  const e = m.epaisseur / 2;
  const [d, f] = [t0 <= 0 ? m.bouts[0] : null, t1 >= m.longueur ? m.bouts[1] : null];
  // Un bout taillé en biais ne mange jamais tout le morceau.
  const recul = (v: number): number => Math.max(-(t1 - t0) * (d && f ? 0.45 : 0.9), v);
  const en = (x: number, y: number): Vec => ({ x, y });
  const dehors: [Vec, Vec] = [en(t0 - recul(d?.dehors ?? 0), -e), en(t1 + recul(f?.dehors ?? 0), -e)];
  const dedans: [Vec, Vec] = [en(t0 - recul(d?.dedans ?? 0), e), en(t1 + recul(f?.dedans ?? 0), e)];
  return { dehors, dedans, poly: [...dehors, ...(f?.pointe ? [en(t1, 0)] : []), dedans[1], dedans[0], ...(d?.pointe ? [en(t0, 0)] : [])] };
}

/** Repère local d'un mur : origine à son début, x le long. */
export function dansMur(ctx: Ctx, m: Pick<MurTrace, 'segment' | 'angle'>, f: () => void): void {
  ctx.save();
  ctx.translate(m.segment.a.x, m.segment.a.y);
  ctx.rotate(m.angle);
  f();
  ctx.restore();
}

/** Emprises au sol (repère de la maison), pour les ombres. `debout` : ne garder que ces mètres du mur. */
export function emprisesMur(m: MurTrace, avecOuvertures: boolean, debout?: readonly { de: number; a: number }[]): Vec[][] {
  const c = Math.cos(m.angle);
  const s = Math.sin(m.angle);
  const { a } = m.segment;
  if (!plein(m.segment)) return [];
  const entiers: [number, number][] = avecOuvertures ? [[0, m.longueur]] : m.pleins;
  const morceaux = debout ? entiers.flatMap(([p, q]) => debout.map((x): [number, number] => [Math.max(p, x.de), Math.min(q, x.a)])).filter(([p, q]) => q > p + 0.02) : entiers;
  return morceaux.map((p) => morceau(m, p).poly.map((q) => ({ x: a.x + q.x * c - q.y * s, y: a.y + q.x * s + q.y * c })));
}

export function dessinerMur(ctx: Ctx, m: MurTrace, graine: number): void {
  if (!plein(m.segment)) return;
  const cloison = m.segment.type === 'cloison';
  const mat = m.materiau;
  const e = m.epaisseur;
  dansMur(ctx, m, () => {
    m.pleins.forEach((bande, k) => {
      if (bande[1] - bande[0] < 0.02) return;
      const { dehors, dedans, poly } = morceau(m, bande);
      const g = graine + k * 7;
      ctx.save();
      ctx.translate(bande[0], -e / 2);
      const local = poly.map((p) => ({ x: p.x - bande[0], y: p.y + e / 2 }));
      const riche = corpsRiche(ctx, local, bande[1] - bande[0], e, mat, cloison, g);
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
      ligneEncre(ctx, dehors[0], dehors[1], { ep: cloison ? TRAIT.moyen : TRAIT.fort, graine: g, effile: false });
      ligneEncre(ctx, dedans[0], dedans[1], { ep: m.segment.type === 'libre' ? TRAIT.fort : TRAIT.moyen, graine: g + 1, effile: false });
      if (!cloison) {
        ctx.save();
        ctx.translate(bande[0], 0);
        chainage(ctx, m.segment.genre === 'muret' ? { ...mat, teinteChainage: undefined } : mat, bande[1] - bande[0], [bande[0] <= 0 && m.bouts[0].coin, bande[1] >= m.longueur && m.bouts[1].coin], g);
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

export interface Poteau {
  p: Vec;
  angle: number;
  taille: number;
  teinte: string;
  materiau: MateriauMur;
  /** Il tient un mur qui n'est sous aucun toit. */
  libre: boolean;
  /** Il est d'une rangée de poteaux, sans mur. */
  seul: boolean;
}
/** Plus grand écart entre deux poteaux d'une rangée (m). */
const TRAVEE = 3;
/** Places des poteaux d'une rangée de cette longueur, bouts compris. */
export function positionsPoteaux(longueur: number): number[] {
  const n = Math.max(1, Math.ceil(longueur / TRAVEE - 0.02));
  return Array.from({ length: n + 1 }, (_, k) => (longueur * k) / n);
}

/** Pilier d'une halle : de pierre si le mur l'est, même là où les angles d'un mur plein sont tenus par du bois. */
function pilier(m: MateriauMur): Pick<Poteau, 'teinte' | 'materiau'> {
  if (m.poteau.style || !estMaconne(m.texture)) return { teinte: m.poteau.teinte, materiau: m };
  return { teinte: teinteTaille(m), materiau: { ...m, poteau: { ...m.poteau, style: 'bloc', teinte: teinteTaille(m) } } };
}

/** Sablière : la poutre qui court d'un poteau à l'autre sous le toit. Un trait fin : on doit voir ce qui est dessous. */
export function dessinerSabliere(ctx: Ctx, m: MurTrace, graine: number): void {
  if (plein(m.segment)) return;
  const l = 0.095;
  dansMur(ctx, m, () => {
    const q = rectangle(m.longueur / 2, 0, m.longueur, l);
    const teinte = estMaconne(m.materiau.texture) ? melanger(PALETTE.bois, PALETTE.boisFonce, 0.35) : m.materiau.poteau.teinte;
    planches(ctx, q, { graine, teinte, largeur: l, longueur: 3.2, usure: 0.3 });
    biseau(ctx, q, 0.025, 0.8);
    contourEncre(ctx, q, { ep: TRAIT.fin, graine });
  });
}

/** Poteaux : aux jonctions et aux bouts de mur, qu'ils ferment, puis le long des murs trop longs. */
export function poteaux(noeuds: readonly Noeud[], murs: readonly MurTrace[]): Poteau[] {
  const res = noeuds.map((n): Poteau => {
    const hauts = n.murs.filter((m) => m.segment.genre !== 'muret');
    const muret = !hauts.length;
    // Une rangée de poteaux qui part d'un mur ne change rien au poteau de ce mur.
    const murs = hauts.filter((m) => plein(m.segment));
    const ici = muret ? n.murs : murs.length ? murs : hauts;
    const libre = ici.some((m) => m.segment.type === 'libre');
    const dehors = ici.filter((m) => m.segment.type !== 'cloison');
    // Deux matériaux se rejoignent : le mur le plus épais donne le poteau. Là où une cloison s'appuie, c'est le premier mur.
    const maitre = libre || dehors.length === ici.length && ici.length === n.murs.length
      ? dehors.reduce((x, y) => (materiauMur(y.segment.mur).epaisseur > materiauMur(x.segment.mur).epaisseur ? y : x), dehors[0] ?? ici[0]!)
      : (dehors[0] ?? ici[0]!);
    const mat = materiauMur(maitre.segment.mur);
    const [u, v] = dehors.length === 2 ? dehors : ici;
    // Trois murs et plus : le poteau s'aligne sur celui qui traverse.
    const droit = libre && dehors.length > 2 ? dehors.find((a) => dehors.some((b) => a.vers.x * b.vers.x + a.vers.y * b.vers.y < -0.99)) : undefined;
    const base = droit ?? u!;
    let angle = Math.atan2(base.vers.y, base.vers.x);
    if (dehors.length === 2 && v) {
      const c = Math.abs(u!.vers.x * v.vers.x + u!.vers.y * v.vers.y);
      // Angle obtus ou aigu : le poteau se place sur la bissectrice.
      if (c > 0.05 && c < 0.98) angle = Math.atan2(u!.vers.y + v.vers.y, u!.vers.x + v.vers.x);
    }
    const seuls = ici.every((m) => m.segment.genre === 'poteaux');
    return { p: n.p, angle, taille: mat.poteau.taille * (muret ? 0.68 : dehors.length && !seuls ? 1 : 0.75), ...(seuls ? pilier(mat) : { teinte: mat.poteau.teinte, materiau: mat }), libre, seul: seuls };
  });
  for (const m of murs) {
    const { taille, teinte } = m.materiau.poteau;
    const en = (s: number, t: number): Poteau => ({ p: { x: m.segment.a.x + Math.cos(m.angle) * s, y: m.segment.a.y + Math.sin(m.angle) * s }, angle: m.angle, taille: t, ...(m.segment.genre === 'poteaux' ? pilier(m.materiau) : { teinte, materiau: m.materiau }), libre: m.segment.type === 'libre', seul: m.segment.genre === 'poteaux' });
    if (m.segment.genre === 'poteaux') {
      for (const s of positionsPoteaux(m.longueur).slice(1, -1)) res.push(en(s, taille * 0.75));
      continue;
    }
    if (m.segment.type === 'cloison' || m.segment.genre) continue;
    const nb = Math.floor(m.longueur / m.materiau.poteau.ecart);
    for (let k = 1; k <= nb; k++) {
      const vise = (m.longueur * k) / (nb + 1);
      // Se glisser dans le plein le plus proche, loin des ouvertures.
      const places = m.pleins.filter(([a, b]) => b - a > taille * 2.6).map(([a, b]) => Math.max(a + taille * 1.3, Math.min(b - taille * 1.3, vise)));
      const s = places.sort((a, b) => Math.abs(a - vise) - Math.abs(b - vise))[0];
      if (s === undefined || Math.abs(s - vise) > 0.9 || s < 1 || s > m.longueur - 1) continue;
      res.push(en(s, taille * 0.9));
    }
  }
  return res;
}

/** Emprise d'un poteau, pour son ombre. */
export const emprisePoteau = (p: Poteau): Vec[] => rectangle(p.p.x, p.p.y, p.taille, p.taille, p.angle);

export const teinteSeuil = (m: MateriauMur): string => (m.texture === 'blocs' ? PALETTE.pierre : estMaconne(m.texture) ? teinteTaille(m) : melangeBois);
const melangeBois = assombrir(PALETTE.boisClair, 0.12);
