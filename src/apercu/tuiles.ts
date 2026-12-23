import { type Carte, type Climat, COTE_BLOC_SAUVAGES, type Sauvage, sauvagesDuBloc } from '../carte';
import { EXTERIEUR } from '../donnees/exterieur';
import { PLANS } from '../donnees/plans';
import { LIEUX, ROCHERS, estRocherSauvage } from '../donnees/nature';
import type { Couche, Env, Lumiere, ObjetScene } from '../rendu/contrat';
import { envPourHeure } from '../rendu/env';
import { creerExterieur, creerTrace } from '../rendu/exterieur';
import { type Boite, boite } from '../rendu/formes';
import { creerMaison } from '../rendu/maison';
import { creerMeuble } from '../rendu/meubles';
import { creerLieu, creerRocherSauvage } from '../rendu/nature';
import { teinteOmbre } from '../rendu/pipeline';
import { dessinerPont, dessinerTerrain } from '../rendu/terrain';
import { DERNIER_SIMPLE, type DemandeTuile, type Pays, TUILE } from './messages';

/**
 * Peint une tuile de la carte : le sol, puis tout ce qui est posé dessus, avec ses ombres.
 * Même ordre que le pipeline du jeu. La couleur de l'heure n'y est pas : la page la pose par-dessus l'ensemble.
 */

type Ctx = CanvasRenderingContext2D;

const SOUS: readonly Couche[] = ['sol', 'plancher', 'tapis', 'meuble'];
const DESSUS: readonly Couche[] = ['mur', 'exterieurBas', 'exterieurHaut', 'toit'];

/** Chose posée sur la carte, dessinée autour de (0, 0), et où elle va. */
interface Pose {
  /** Même clé, même dessin. */
  cle: string;
  x: number;
  y: number;
  k: number;
  boite: Boite;
  hauteur: number;
  /** Ordre d'empilement. */
  rang: number;
  fabriquer(climat: Climat): ObjetScene[];
}

const nouvelle = (l: number, h: number): Ctx => {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(l));
  c.height = Math.max(1, Math.ceil(h));
  return c.getContext('2d', { willReadFrequently: true })!;
};

/** Réserve bornée en pixels : la plus ancienne image part la première. */
class Reserve<T> {
  private readonly m = new Map<string, { v: T; poids: number }>();
  private total = 0;
  constructor(private readonly max: number) {}
  lire(cle: string, faire: () => { v: T; poids: number }): T {
    let e = this.m.get(cle);
    if (e) this.m.delete(cle);
    else {
      e = faire();
      this.total += e.poids;
    }
    this.m.set(cle, e);
    for (const [k, q] of this.m) {
      if (this.total <= this.max || k === cle) break;
      this.total -= q.poids;
      this.m.delete(k);
    }
    return e.v;
  }
}

interface Image {
  c: HTMLCanvasElement;
  /** Coin haut-gauche et pixels par mètre. */
  x: number;
  y: number;
  e: number;
}

/** Au-delà, un dessin prêt à poser prendrait trop de mémoire : il est peint directement dans la tuile. */
const COTE_MAX = 640;
/** Dessins par type et modèle d'arbre : plus ou moins grands, ils peuplent une forêt sans qu'on les reconnaisse. */
const VARIANTES = 3;

export class PeintreCarte {
  private readonly carte: Carte;
  private readonly fixes: Pose[] = [];
  private readonly route: ObjetScene[] = [];
  private climatRoute = '';
  private readonly blocs = new Map<string, readonly Sauvage[]>();
  private readonly images = new Reserve<Image | null>(9e6);
  private readonly objets = new Reserve<ObjetScene[]>(160);
  private toile: Ctx | null = null;
  private ombres: Ctx | null = null;
  private readonly zoneRoute: Boite | null;

  constructor(private readonly pays: Omit<Pays, 'lumieres'>) {
    const { carte } = pays;
    this.carte = carte;
    for (const l of carte.lieux) {
      const r = Math.max(l.rayon, LIEUX[l.type].rayon * 0.7) * 1.45;
      this.fixes.push({ cle: l.id, x: l.x, y: l.y, k: 1, boite: { x0: -r, y0: -r, x1: r, y1: r }, hauteur: LIEUX[l.type].hauteur * 1.3, rang: -1, fabriquer: (climat) => creerLieu({ ...l, x: 0, y: 0 }, { climat }) });
    }
    this.fixes.push({ cle: 'maison', ...MAISON(carte), k: 1, boite: { x0: -1.6, y0: -1.6, x1: 11, y1: 10.4 }, hauteur: 5, rang: -1, fabriquer: () => maison() });
    const pts = pays.route?.troncons.flat() ?? [];
    this.zoneRoute = pts.length ? boite(pts) : null;
  }

  private bloc(bx: number, by: number): readonly Sauvage[] {
    const cle = `${bx},${by}`;
    let b = this.blocs.get(cle);
    if (!b) {
      if (this.blocs.size > 900) this.blocs.clear();
      this.blocs.set(cle, (b = sauvagesDuBloc(this.carte, bx, by).filter((s) => !surLaRoute(this.pays, s))));
    }
    return b;
  }

  /** Tout ce qui peut toucher la zone, ombres comprises, du fond vers l'avant. */
  private poses(z: Boite): Pose[] {
    const M = 11;
    const B = COTE_BLOC_SAUVAGES;
    const res = this.fixes.filter((p) => p.x + p.boite.x0 < z.x1 + M && p.x + p.boite.x1 > z.x0 - M && p.y + p.boite.y0 < z.y1 + M && p.y + p.boite.y1 > z.y0 - M);
    for (let by = Math.floor((z.y0 - M) / B); by * B < z.y1 + M; by++) {
      for (let bx = Math.floor((z.x0 - M) / B); bx * B < z.x1 + M; bx++) {
        for (const s of this.bloc(bx, by)) if (s.x > z.x0 - M && s.x < z.x1 + M && s.y > z.y0 - M && s.y < z.y1 + M) res.push(poseSauvage(s));
      }
    }
    return res.sort((a, b) => a.rang - b.rang || a.y - b.y || a.x - b.x);
  }

  private objetsDe(p: Pose, climat: Climat, cc: string): ObjetScene[] {
    return this.objets.lire(`${p.cle}|${cc}`, () => ({ v: p.fabriquer(climat), poids: 1 }));
  }

  /** Dessin prêt à poser d'une couche, ou de l'ombre ; null si l'objet n'a rien là. */
  private image(p: Pose, partie: Couche | 'ombre', climat: Climat, cc: string, env: Env, e: number): Image | null {
    const o = partie === 'ombre' ? env.ombre : { dx: 0, dy: 0 };
    const b = { x0: p.boite.x0 + Math.min(0, o.dx * p.hauteur), y0: p.boite.y0 + Math.min(0, o.dy * p.hauteur), x1: p.boite.x1 + Math.max(0, o.dx * p.hauteur), y1: p.boite.y1 + Math.max(0, o.dy * p.hauteur) };
    // Léger surcroît de finesse : les plus grands sujets seront un peu agrandis.
    const f = Math.min(partie === 'ombre' ? e * 0.5 : e * 1.15, COTE_MAX / Math.max(b.x1 - b.x0, b.y1 - b.y0));
    return this.images.lire(`${p.cle}|${partie}|${cc}|${e}${partie === 'ombre' ? `|${env.heure}` : ''}`, () => {
      const objets = this.objetsDe(p, climat, cc).filter((q) => (partie === 'ombre' ? q.dessinerOmbre && DESSUS.includes(q.couche) : q.couche === partie));
      if (!objets.length) return { v: null, poids: 1 };
      const c = nouvelle((b.x1 - b.x0) * f, (b.y1 - b.y0) * f);
      c.setTransform(f, 0, 0, f, -b.x0 * f, -b.y0 * f);
      peindreObjets(c, objets, { ...env, pxParM: f }, partie === 'ombre');
      return { v: { c: c.canvas, x: b.x0, y: b.y0, e: f }, poids: c.canvas.width * c.canvas.height };
    });
  }

  peindre(d: DemandeTuile): HTMLCanvasElement {
    const { e, climat } = d;
    const cote = TUILE / e;
    const [x, y] = [d.i * cote, d.j * cote];
    const ctx = (this.toile = nouvelle(TUILE, TUILE));
    ctx.setTransform(e, 0, 0, e, 0, 0);
    const simplifie = e <= DERNIER_SIMPLE;
    dessinerTerrain(ctx, this.carte, x, y, cote, cote, { echelle: e, climat, simplifie, grossissement: d.gros });
    // Le jour partout : l'heure ne change ici que les ombres.
    const env: Env = { ...envPourHeure(d.heure, { climat, pxParM: e }), nuit: 0, ambiance: '#ffffff' };
    const cc = cleClimat(climat);
    const z = { x0: x, y0: y, x1: x + cote, y1: y + cote };
    ctx.setTransform(e, 0, 0, e, -x * e, -y * e);
    if (this.zoneRoute && z.x0 < this.zoneRoute.x1 + 4 && z.x1 > this.zoneRoute.x0 - 4 && z.y0 < this.zoneRoute.y1 + 4 && z.y1 > this.zoneRoute.y0 - 4) this.peindreRoute(ctx, env, climat, cc, simplifie);
    if (simplifie) return ctx.canvas;

    const poses = this.poses(z);
    // Un dessin peint d'avance, ou l'objet lui-même s'il est trop grand pour l'échelle.
    const direct = (p: Pose): boolean => p.rang < 0 && Math.max(p.boite.x1 - p.boite.x0, p.boite.y1 - p.boite.y0) * e > COTE_MAX * 1.3;
    const poser = (c: Ctx, p: Pose, partie: Couche | 'ombre'): void => {
      if (direct(p)) {
        const objets = this.objetsDe(p, climat, cc).filter((q) => (partie === 'ombre' ? q.dessinerOmbre && DESSUS.includes(q.couche) : q.couche === partie));
        if (!objets.length) return;
        c.save();
        c.translate(p.x, p.y);
        peindreObjets(c, objets, env, partie === 'ombre');
        c.restore();
        return;
      }
      const im = this.image(p, partie, climat, cc, env, e);
      if (im) c.drawImage(im.c, p.x + im.x * p.k, p.y + im.y * p.k, (im.c.width / im.e) * p.k, (im.c.height / im.e) * p.k);
    };
    for (const couche of SOUS) for (const p of poses) if (p.rang < 0) poser(ctx, p, couche);
    if (poses.length && env.ombre.force > 0.01) {
      const r = 0.5;
      const o = (this.ombres ??= nouvelle(TUILE * r, TUILE * r));
      o.setTransform(1, 0, 0, 1, 0, 0);
      o.globalCompositeOperation = 'source-over';
      o.clearRect(0, 0, TUILE * r, TUILE * r);
      o.setTransform(e * r, 0, 0, e * r, -x * e * r, -y * e * r);
      for (const p of poses) poser(o, p, 'ombre');
      o.setTransform(1, 0, 0, 1, 0, 0);
      o.globalCompositeOperation = 'source-in';
      o.fillStyle = teinteOmbre(env);
      o.fillRect(0, 0, TUILE * r, TUILE * r);
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'multiply';
      ctx.globalAlpha = env.ombre.force;
      ctx.drawImage(o.canvas, 0, 0, TUILE, TUILE);
      ctx.restore();
    }
    for (const couche of DESSUS) for (const p of poses) poser(ctx, p, couche);
    return ctx.canvas;
  }

  private peindreRoute(ctx: Ctx, env: Env, climat: Climat, cc: string, loin: boolean): void {
    const { troncons, pont } = this.pays.route!;
    if (loin) {
      // De loin : un double trait de plume rempli de terre claire, comme sur les cartes.
      const px = 1 / env.pxParM;
      ctx.save();
      ctx.lineCap = 'butt';
      ctx.lineJoin = 'round';
      const large = Math.max(3, 3.4 * px * (env.pxParM < 2 ? 1.2 : 1.6));
      const tracer = (pts: readonly { x: number; y: number }[]): void => {
        ctx.beginPath();
        pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
        ctx.stroke();
      };
      for (const [l, c] of [[large + 2.4 * px, 'rgba(42,26,22,0.8)'], [large, '#dcc08c']] as const) {
        ctx.lineWidth = l;
        ctx.strokeStyle = c;
        for (const t of troncons) tracer(t);
      }
      if (pont) {
        ctx.lineWidth = large + 5 * px;
        ctx.strokeStyle = '#2a1a16';
        tracer([pont.a, pont.b]);
        ctx.lineWidth = large + 1.5 * px;
        ctx.strokeStyle = pont.materiau === 'bois' ? '#cb9440' : '#dccfb0';
        tracer([pont.a, pont.b]);
      }
      ctx.restore();
      return;
    }
    if (this.climatRoute !== cc) {
      this.climatRoute = cc;
      this.route.splice(0, Infinity, ...troncons.flatMap((t, i) => creerTrace('route_terre', t, { graine: 5 + i, modele: 0 })));
    }
    for (const couche of ['sol', 'plancher', 'tapis'] as const) {
      const objets = this.route.filter((o) => o.couche === couche);
      if (objets.length) peindreObjets(ctx, objets, env, false);
    }
    if (pont) dessinerPont(ctx, pont, 3, pont.materiau, { graine: 7, climat });
  }
}

function peindreObjets(c: Ctx, objets: readonly ObjetScene[], env: Env, ombre: boolean): void {
  for (const o of objets) {
    c.save();
    c.globalAlpha *= o.opacite ?? 1;
    if (ombre) {
      c.fillStyle = c.strokeStyle = '#000';
      o.dessinerOmbre!(c, env);
    } else o.dessiner(c, env);
    c.restore();
  }
}

function surLaRoute(pays: Omit<Pays, 'lumieres'>, s: Sauvage): boolean {
  const l = s.sorte === 'arbre' ? 3 : 2.6;
  const t = pays.route;
  if (!t) return false;
  const pres = (a: { x: number; y: number }, b: { x: number; y: number }, d: number): boolean => {
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const u = Math.max(0, Math.min(1, ((s.x - a.x) * dx + (s.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(s.x - a.x - dx * u, s.y - a.y - dy * u) < d;
  };
  return t.troncons.some((p) => p.some((q, i) => i > 0 && pres(p[i - 1]!, q, l))) || (!!t.pont && pres(t.pont.a, t.pont.b, 4));
}

function poseSauvage(s: Sauvage): Pose {
  // Peu de dessins différents, beaucoup d'emplois : la variante vient de la place, jamais du hasard.
  const n = Math.floor(Math.abs(Math.sin(s.x * 12.9898 + s.y * 78.233) * 43758.5453)) % VARIANTES;
  const rocher = estRocherSauvage(s.type);
  const fiche = rocher ? ROCHERS[s.type as keyof typeof ROCHERS].modeles[s.modele]! : (EXTERIEUR[s.type as keyof typeof EXTERIEUR] as { rayon: number; hauteur: number });
  const r = fiche.rayon * (rocher ? 1.45 : 1.55) + 0.3;
  return {
    cle: `${s.type}|${s.modele}|${n}`,
    x: s.x,
    y: s.y,
    k: s.echelle,
    boite: { x0: -r, y0: -r, x1: r, y1: r },
    hauteur: fiche.hauteur,
    rang: s.sorte === 'arbre' ? 1 : 0,
    fabriquer: (climat) => (rocher
      ? creerRocherSauvage({ id: `v${n}`, type: s.type, modele: s.modele, x: 0, y: 0, angle: n * 2.1, echelle: 1 }, { climat })
      : creerExterieur(s.type, 0, 0, s.sorte === 'arbre' ? n * 2.1 : 0, { modele: s.modele, graine: 31 + n * 57 })),
  };
}

/** Deux climats de même clé se dessinent pareil à l'œil. */
export const cleClimat = (c: Climat): string => [c.poids.printemps, c.poids.ete, c.poids.automne, c.poids.hiver, c.neige, c.gel].map((v) => Math.round(v * 40)).join('.');

// ───────────── La maison d'exemple ─────────────

const PLAN = PLANS.find((p) => p.id === 'maison_artisan')!;
export const MAISON = (c: Carte): { x: number; y: number } => ({ x: c.depart.x + 15.4, y: c.depart.y + 10.6 });
const maison = (): ObjetScene[] => {
  const pieces = PLAN.maison.pieces.map((p) => p.id);
  return creerMaison({ id: 'exemple', x: 0, y: 0, angle: 0, graine: 5, ...PLAN.maison }, {
    piecesEclairees: pieces,
    cheminees: [{ x: 2.8, y: 0.75, fume: true }],
    // Les sources de lumière suffisent : le toit cache le reste.
    meubles: { salle: creerMeuble('atre_pierre', 2.8, 0.54, 0, { graine: 3 }), chambre: creerMeuble('lanterne', 7.2, 2.2, 0, { graine: 4 }), atelier: creerMeuble('lanterne', 2, 6, 0, { graine: 5 }) },
  });
};

/** Lueurs de la maison, la nuit, en mètres de la carte. */
export function lueurs(c: Carte): Lumiere[] {
  const env = envPourHeure(23, { pxParM: 24 });
  const m = MAISON(c);
  return maison().flatMap((o) => (o.lumieres?.(env) ?? [])).map((l) => ({ ...l, x: l.x + m.x, y: l.y + m.y, decoupe: l.decoupe?.map((p) => ({ x: p.x + m.x, y: p.y + m.y })) }));
}
