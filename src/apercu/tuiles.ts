import { type Carte, type Climat, COTE_BLOC_SAUVAGES, type Sauvage, sauvagesDuBloc } from '../carte';
import { EXTERIEUR } from '../donnees/exterieur';
import { ficheMobilier } from '../donnees/mobilier';
import { MEUBLES } from '../donnees/meubles';
import { LIEUX, ROCHERS, estRocherSauvage } from '../donnees/nature';
import type { Couche, Env, Lumiere, ObjetScene, Vec } from '../rendu/contrat';
import { envPourHeure } from '../rendu/env';
import { creerExterieur, creerTrace } from '../rendu/exterieur';
import { type Boite, boite, tourner } from '../rendu/formes';
import { creerMaison } from '../rendu/maison';
import type { MaisonVillage, Village } from './village';
import { creerMeuble } from '../rendu/meubles';
import { creerLieu, creerRocherSauvage } from '../rendu/nature';
import { teinteOmbre } from '../rendu/pipeline';
import { dessinerPont, dessinerTerrain } from '../rendu/terrain';
import { NUIT, poserHeure } from './heure';
import { CARREAU, DERNIER_SIMPLE, type DemandeTuile, type Pays, TUILE } from './messages';

/**
 * Peint une tuile de la carte : le sol, puis tout ce qui est posé dessus, avec ses ombres.
 * Même ordre que le pipeline du jeu. La couleur de l'heure n'y est pas : la page la pose par-dessus l'ensemble.
 */

type Ctx = CanvasRenderingContext2D;
/** Une couche du dessin, ou l'une de ses deux ombres : celle des meubles sur leur plancher, celle de tout le reste. */
type Partie = Couche | 'ombre' | 'ombre-dedans';

const SOUS: readonly Couche[] = ['sol', 'plancher', 'tapis'];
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
  /** Ordre d'empilement : sous 0, un objet unique du village ou de la carte ; 0 et plus, la nature sauvage. */
  rang: number;
  /** Seulement quand les toits sont fermés, ou ouverts. */
  toits?: 'fermes' | 'ouverts';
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
  dejaLa(cle: string): T | undefined {
    return this.m.get(cle)?.v;
  }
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

/** Petits brouillons réutilisés : créer un canevas coûte cher. Les grands, non : en lire un copie toute sa surface. */
const brouillons = new Map<string, Ctx>();
function brouillon(nom: string, l: number, h: number): Ctx {
  let c = brouillons.get(nom);
  if (!c || c.canvas.width < l || c.canvas.height < h) brouillons.set(nom, (c = nouvelle(Math.max(l, c?.canvas.width ?? 256), Math.max(h, c?.canvas.height ?? 256))));
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalAlpha = 1;
  c.globalCompositeOperation = 'source-over';
  c.clearRect(0, 0, l, h);
  return c;
}

/**
 * Image d'un dessin sans le vide qui l'entoure : un arbre n'emplit que la moitié de sa boîte, et la mémoire d'un
 * téléphone compte. Les bords se cherchent sur une réduction au quart, bien plus vite lue.
 */
function rogner(c: Ctx, l: number, h: number, x: number, y: number, e: number): Image | null {
  const Q = 4;
  const [ql, qh] = [Math.ceil(l / Q), Math.ceil(h / Q)];
  const q = brouillon('quart', ql, qh);
  q.drawImage(c.canvas, 0, 0, l, h, 0, 0, l / Q, h / Q);
  const d = q.getImageData(0, 0, ql, qh).data;
  let [x0, y0, x1, y1] = [ql, qh, -1, -1];
  for (let b = 0; b < qh; b++) {
    for (let a = 0; a < ql; a++) {
      if (!d[(b * ql + a) * 4 + 3]) continue;
      if (a < x0) x0 = a;
      if (a > x1) x1 = a;
      if (b < y0) y0 = b;
      y1 = b;
    }
  }
  if (x1 < 0) return null;
  [x0, y0, x1, y1] = [Math.max(0, (x0 - 1) * Q), Math.max(0, (y0 - 1) * Q), Math.min(l, (x1 + 2) * Q), Math.min(h, (y1 + 2) * Q)];
  const n = nouvelle(x1 - x0, y1 - y0);
  n.drawImage(c.canvas, -x0, -y0);
  return { c: n.canvas, x: x + x0 / e, y: y + y0 / e, e };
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
/** Même borne pour les arbres et les rochers, dont il faut garder beaucoup d'exemplaires. */
const COTE_SAUVAGE = 440;
/** Dessins par type et modèle d'arbre : plus ou moins grands, ils peuplent une forêt sans qu'on les reconnaisse. */
const VARIANTES = 3;

export class PeintreCarte {
  private readonly carte: Carte;
  private readonly fixes: Pose[] = [];
  private route: { b: Boite; objets: ObjetScene[] }[] = [];
  private readonly rues = new Reserve<HTMLCanvasElement>(7);
  private climatRoute = '';
  private readonly blocs = new Map<string, readonly Sauvage[]>();
  private readonly images = new Reserve<Image | null>(12e6);
  private readonly objets = new Reserve<ObjetScene[]>(900);
  private toile: Ctx | null = null;
  private ombres: Ctx | null = null;
  private readonly zoneRoute: Boite | null;

  constructor(private readonly pays: Pays) {
    const { carte } = pays;
    this.carte = carte;
    for (const l of carte.lieux) {
      const r = Math.max(l.rayon, LIEUX[l.type].rayon * 0.7) * 1.45;
      this.fixes.push({ cle: l.id, x: l.x, y: l.y, k: 1, boite: { x0: -r, y0: -r, x1: r, y1: r }, hauteur: LIEUX[l.type].hauteur * 1.3, rang: -1, fabriquer: (climat) => creerLieu({ ...l, x: 0, y: 0 }, { climat }) });
    }
    this.fixes.push(...posesVillage(pays.village));
    const pts = [...(pays.route?.troncons.flat() ?? []), ...pays.village.traces.flatMap((t) => t.trace)];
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
  private poses(z: Boite, ouverts: boolean): Pose[] {
    const M = 11;
    const B = COTE_BLOC_SAUVAGES;
    const res = this.fixes.filter((p) => p.toits !== (ouverts ? 'fermes' : 'ouverts') && p.x + p.boite.x0 < z.x1 + M && p.x + p.boite.x1 > z.x0 - M && p.y + p.boite.y0 < z.y1 + M && p.y + p.boite.y1 > z.y0 - M);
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

  /** Image déjà faite deux fois plus finement : réduite de moitié, elle convient aussi. */
  private plusFine(debut: string, e: number): Image | null | undefined {
    return this.images.dejaLa(`${debut}|${e * 2}`);
  }

  /** Dessin prêt à poser d'une couche, ou de l'ombre ; null si l'objet n'a rien là. */
  private image(p: Pose, partie: Partie, climat: Climat, cc: string, env: Env, e: number): Image | null {
    const o = estOmbre(partie) ? env.ombre : { dx: 0, dy: 0 };
    const b = { x0: p.boite.x0 + Math.min(0, o.dx * p.hauteur), y0: p.boite.y0 + Math.min(0, o.dy * p.hauteur), x1: p.boite.x1 + Math.max(0, o.dx * p.hauteur), y1: p.boite.y1 + Math.max(0, o.dy * p.hauteur) };
    // Léger surcroît de finesse : les plus grands sujets seront un peu agrandis.
    const f = Math.min(estOmbre(partie) ? e * 0.5 : e * 1.15, (p.rang < 0 ? COTE_MAX : COTE_SAUVAGE) / Math.max(b.x1 - b.x0, b.y1 - b.y0));
    const debut = `${p.cle}|${partie}${estOmbre(partie) ? env.heure : ''}|${cc}`;
    const fine = this.plusFine(debut, e);
    if (fine !== undefined) return fine;
    return this.images.lire(`${debut}|${e}`, () => {
      const objets = this.objetsDe(p, climat, cc).filter((q) => choisir(q, partie));
      if (!objets.length) return { v: null, poids: 1 };
      const [l, h] = [Math.ceil((b.x1 - b.x0) * f), Math.ceil((b.y1 - b.y0) * f)];
      const c = nouvelle(l, h);
      c.setTransform(f, 0, 0, f, -b.x0 * f, -b.y0 * f);
      peindreObjets(c, objets, { ...env, pxParM: f }, estOmbre(partie));
      c.setTransform(1, 0, 0, 1, 0, 0);
      const im = rogner(c, l, h, b.x0, b.y0, f);
      return { v: im, poids: im ? im.c.width * im.c.height : 1 };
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
    // L'heure ne change ici que les ombres, et ce qui s'allume la nuit ; la teinte de la nuit se pose sur toute l'image.
    const plein = envPourHeure(d.heure, { climat, pxParM: e });
    const nuit = plein.nuit > 0.5 ? 1 : 0;
    const env: Env = { ...plein, nuit, ambiance: '#ffffff' };
    const cc = `${cleClimat(climat)}${nuit ? 'n' : ''}`;
    const z = { x0: x, y0: y, x1: x + cote, y1: y + cote };
    ctx.setTransform(e, 0, 0, e, -x * e, -y * e);
    if (this.zoneRoute && z.x0 < this.zoneRoute.x1 + 4 && z.x1 > this.zoneRoute.x0 - 4 && z.y0 < this.zoneRoute.y1 + 4 && z.y1 > this.zoneRoute.y0 - 4) this.peindreRoute(ctx, env, climat, cc, simplifie, d.i, d.j);
    if (simplifie) {
      toitsDeLoin(ctx, this.pays.village, e, d.gros, climat.neige);
      return this.finir(ctx, d);
    }

    const poses = this.poses(z, d.ouverts);
    // Un dessin peint d'avance, ou l'objet lui-même s'il est trop grand pour l'échelle.
    const direct = (p: Pose): boolean => p.rang < 0 && Math.max(p.boite.x1 - p.boite.x0, p.boite.y1 - p.boite.y0) * e > COTE_MAX * 1.3;
    const poser = (c: Ctx, p: Pose, partie: Partie): void => {
      if (direct(p)) {
        const objets = this.objetsDe(p, climat, cc).filter((q) => choisir(q, partie));
        if (!objets.length) return;
        c.save();
        c.translate(p.x, p.y);
        peindreObjets(c, objets, env, estOmbre(partie));
        c.restore();
        return;
      }
      const im = this.image(p, partie, climat, cc, env, e);
      if (im) c.drawImage(im.c, p.x + im.x * p.k, p.y + im.y * p.k, (im.c.width / im.e) * p.k, (im.c.height / im.e) * p.k);
    };
    /** Ombre d'un arbre, d'un buisson, d'un rocher : son image, glissée du pied au sommet. Le calque ne retient que la forme. */
    const silhouette = (o: Ctx, p: Pose): void => {
      const [dx, dy] = [env.ombre.dx * p.hauteur * p.k, env.ombre.dy * p.hauteur * p.k];
      const pas = Math.max(2, Math.min(9, Math.ceil(Math.hypot(dx, dy) / (0.35 * (p.boite.x1 - p.boite.x0) * p.k)) + 1));
      for (const couche of DESSUS) {
        const im = this.image(p, couche, climat, cc, env, e);
        if (!im) continue;
        const [l, h] = [(im.c.width / im.e) * p.k, (im.c.height / im.e) * p.k];
        for (let q = 0; q < pas; q++) {
          // Une couronne ne touche pas le sol, et se resserre vers la cime.
          const t = couche === 'exterieurHaut' ? 0.3 + (0.7 * q) / (pas - 1) : q / (pas - 1);
          const r = 1 - 0.35 * t * t;
          o.drawImage(im.c, p.x + im.x * p.k + dx * t + (l * (1 - r)) / 2, p.y + im.y * p.k + dy * t + (h * (1 - r)) / 2, l * r, h * r);
        }
      }
    };
    for (const couche of SOUS) for (const p of poses) if (p.rang < 0) poser(ctx, p, couche);
    const interieurs = d.ouverts ? poses.filter((p) => p.toits === 'ouverts') : [];
    if (interieurs.length) {
      this.poserOmbres(ctx, env, x, y, (o) => { for (const p of interieurs) poser(o, p, 'ombre-dedans'); });
      for (const p of interieurs) poser(ctx, p, 'meuble');
    }
    if (poses.length && env.ombre.force > 0.01) {
      this.poserOmbres(ctx, env, x, y, (o) => {
        for (const p of poses) {
          if (p.rang < 0) poser(o, p, 'ombre');
          else silhouette(o, p);
        }
      });
    }
    for (const couche of DESSUS) for (const p of poses) poser(ctx, p, couche);
    return this.finir(ctx, d);
  }

  /** Pose la nuit et ses lumières sur la tuile. Aux autres heures, la page teinte toute l'image elle-même. */
  private finir(ctx: Ctx, d: DemandeTuile): HTMLCanvasElement {
    if (d.heure === NUIT) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      poserHeure(ctx, NUIT, d.ouverts ? this.pays.lumieres.ouverts : this.pays.lumieres.fermes, (x) => x * d.e - d.i * TUILE, (y) => y * d.e - d.j * TUILE, d.e, 1);
    }
    return ctx.canvas;
  }

  /** Toutes les ombres d'un étage dans un calque, posé une seule fois : deux ombres qui se croisent n'assombrissent pas deux fois. */
  private poserOmbres(ctx: Ctx, env: Env, x: number, y: number, dessiner: (o: Ctx) => void): void {
    const e = env.pxParM;
    const n = TUILE / 2;
    const o = (this.ombres ??= nouvelle(n, n));
    o.setTransform(1, 0, 0, 1, 0, 0);
    o.globalCompositeOperation = 'source-over';
    o.clearRect(0, 0, n, n);
    o.setTransform(e / 2, 0, 0, e / 2, (-x * e) / 2, (-y * e) / 2);
    dessiner(o);
    o.setTransform(1, 0, 0, 1, 0, 0);
    o.globalCompositeOperation = 'source-in';
    o.fillStyle = teinteOmbre(env);
    o.fillRect(0, 0, n, n);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = env.ombre.force * (1 - 0.35 * (env.climat?.neige ?? 0));
    ctx.drawImage(o.canvas, 0, 0, TUILE, TUILE);
    ctx.restore();
  }

  private peindreRoute(ctx: Ctx, env: Env, climat: Climat, cc: string, loin: boolean, i: number, j: number): void {
    const { troncons, pont } = this.pays.route ?? { troncons: [], pont: null };
    const rues = this.pays.village.traces.filter((t) => t.type.startsWith('route_'));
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
        for (const t of [...rues.map((q) => q.trace), ...troncons]) tracer(t);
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
    // Une route se peint d'un bout à l'autre : on la garde par grands carreaux au lieu de la refaire à chaque tuile.
    const G = CARREAU;
    const cote = TUILE / env.pxParM;
    const [gi, gj] = [Math.floor(i / G), Math.floor(j / G)];
    const carreau = this.rues.lire(`${env.pxParM}|${gi}|${gj}|${cc}`, () => {
      const c = nouvelle(TUILE * G, TUILE * G);
      const e = env.pxParM;
      c.setTransform(e, 0, 0, e, -gi * G * TUILE, -gj * G * TUILE);
      this.peindreRues(c, env, climat, cc, { x0: gi * G * cote, y0: gj * G * cote, x1: (gi + 1) * G * cote, y1: (gj + 1) * G * cote });
      return { v: c.canvas, poids: 1 };
    });
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(carreau, (i - gi * G) * TUILE, (j - gj * G) * TUILE, TUILE, TUILE, 0, 0, TUILE, TUILE);
    ctx.restore();
  }

  private peindreRues(ctx: Ctx, env: Env, climat: Climat, cc: string, z: Boite): void {
    const { troncons, pont } = this.pays.route ?? { troncons: [], pont: null };
    const rues = this.pays.village.traces.filter((t) => t.type.startsWith('route_'));
    if (this.climatRoute !== cc) {
      this.climatRoute = cc;
      this.route = [...troncons.map((trace, i) => ({ type: 'route_terre', trace, graine: 5 + i, modele: 0 })), ...rues].flatMap((t) => morceaux(t.trace).map((trace) => ({ ...t, trace }))).map((t) => ({ b: boite(t.trace), objets: creerTrace(t.type, t.trace, { graine: t.graine, modele: t.modele }) }));
    }
    const ici = this.route.filter(({ b }) => b.x0 - 4 < z.x1 && b.x1 + 4 > z.x0 && b.y0 - 4 < z.y1 && b.y1 + 4 > z.y0).flatMap((r) => r.objets);
    for (const couche of ['sol', 'plancher', 'tapis'] as const) {
      const objets = ici.filter((o) => o.couche === couche);
      if (objets.length) peindreObjets(ctx, objets, env, false);
    }
    if (pont) dessinerPont(ctx, pont, 3, pont.materiau, { graine: 7, climat });
  }
}

const estOmbre = (p: Partie): boolean => p === 'ombre' || p === 'ombre-dedans';
const choisir = (q: ObjetScene, p: Partie): boolean => (p === 'ombre' ? !!q.dessinerOmbre && DESSUS.includes(q.couche) : p === 'ombre-dedans' ? !!q.dessinerOmbre && !DESSUS.includes(q.couche) : q.couche === p);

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

/** Coupe un long tracé tous les 14 m : le dessin des routes se fond d'un morceau à l'autre, et on ne peint que les morceaux utiles. */
function morceaux(trace: readonly Vec[]): Vec[][] {
  const res: Vec[][] = [];
  let m: Vec[] = [];
  let l = 0;
  for (const [i, p] of trace.entries()) {
    if (i) l += Math.hypot(p.x - trace[i - 1]!.x, p.y - trace[i - 1]!.y);
    m.push(p);
    if (l > 14 && i < trace.length - 1) {
      res.push(m);
      [m, l] = [[p], 0];
    }
  }
  if (m.length > 1) res.push(m);
  return res;
}

function surLaRoute(pays: Pays, s: Sauvage): boolean {
  const l = s.sorte === 'arbre' ? 3 : 2.6;
  const rayon = s.sorte === 'arbre' ? 2.6 : 1.4;
  if (pays.village.pris.some((q) => Math.hypot(q.x - s.x, q.y - s.y) < q.r + rayon)) return true;
  const troncons = [...(pays.route?.troncons ?? []), ...pays.village.traces.map((t) => t.trace)];
  const pont = pays.route?.pont;
  const pres = (a: { x: number; y: number }, b: { x: number; y: number }, d: number): boolean => {
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const u = Math.max(0, Math.min(1, ((s.x - a.x) * dx + (s.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(s.x - a.x - dx * u, s.y - a.y - dy * u) < d;
  };
  return troncons.some((p) => p.some((q, i) => i > 0 && pres(p[i - 1]!, q, l))) || (!!pont && pres(pont.a, pont.b, 4));
}

function poseSauvage(s: Sauvage): Pose {
  // Peu de dessins différents, beaucoup d'emplois : la variante vient de la place, jamais du hasard.
  const n = Math.floor(Math.abs(Math.sin(s.x * 12.9898 + s.y * 78.233) * 43758.5453)) % (s.sorte === 'arbre' ? VARIANTES : 2);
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

// ───────────── Le village ─────────────

const autour = (pts: readonly { x: number; y: number }[], m: number): Boite => {
  const b = boite(pts);
  return { x0: b.x0 - m, y0: b.y0 - m, x1: b.x1 + m, y1: b.y1 + m };
};

function objetsMaison(m: MaisonVillage, ouverts: boolean): ObjetScene[] {
  const { plan } = m;
  const cheminees = m.meubles.filter((q) => /^(atre_pierre|four_|fourneau|grande_cheminee)/.test(q.type)).map((q) => ({ x: q.x - Math.sin(q.angle) * 0.2, y: q.y + Math.cos(q.angle) * 0.2, fume: true }));
  return creerMaison({ ...plan, x: 0, y: 0 }, { opaciteToit: ouverts ? 0 : 1, piecesEclairees: plan.pieces.map((p) => p.id), cheminees });
}

/** Chaque meuble et chaque objet est une image à part, comme dans le jeu : une chaise ne se dessine qu'une fois. */
function posesVillage(v: Village): Pose[] {
  const res: Pose[] = [];
  for (const m of v.maisons) {
    const { plan } = m;
    const b = autour(plan.pieces.flatMap((p) => p.contour.map((q) => tourner(q, plan.angle))), 1.9);
    for (const ouverts of [false, true]) res.push({ cle: `${plan.id}${ouverts ? 'o' : 'f'}`, x: plan.x, y: plan.y, k: 1, boite: b, hauteur: 4, rang: -2, toits: ouverts ? 'ouverts' : 'fermes', fabriquer: () => objetsMaison(m, ouverts) });
    for (const [i, q] of m.meubles.entries()) {
      const p = tourner(q, plan.angle);
      const f = MEUBLES[q.type]!;
      const r = Math.hypot(q.l ?? f.l, q.h ?? f.h) / 2 + 0.45;
      const angle = plan.angle + q.angle;
      res.push({ cle: `${plan.id}m${i}`, x: plan.x + p.x, y: plan.y + p.y, k: 1, boite: { x0: -r, y0: -r, x1: r, y1: r }, hauteur: Math.min(1, f.hauteur), rang: -1.5, toits: 'ouverts', fabriquer: () => creerMeuble(q.type, 0, 0, angle, q) });
    }
  }
  for (const [i, o] of v.objets.entries()) {
    const f = (ficheMobilier(o.type) ?? EXTERIEUR[o.type as keyof typeof EXTERIEUR]) as { rayon?: number; l?: number; h?: number; hauteur: number; portee?: number };
    const r = Math.max((f.rayon ?? 1) * 1.6, Math.hypot(f.l ?? 0, f.h ?? 0) / 2, f.portee ?? 0) + 0.5;
    res.push({ cle: `o${i}`, x: o.x, y: o.y, k: 1, boite: { x0: -r, y0: -r, x1: r, y1: r }, hauteur: f.hauteur, rang: -1, fabriquer: () => creerExterieur(o.type, 0, 0, o.angle, { modele: o.modele, graine: o.graine, texte: o.texte }) });
  }
  for (const [i, t] of v.traces.entries()) {
    if (t.type.startsWith('route_')) continue;
    const o = t.trace[0]!;
    const local = t.trace.map((p) => ({ x: p.x - o.x, y: p.y - o.y }));
    res.push({ cle: `t${i}`, x: o.x, y: o.y, k: 1, boite: autour(local, 0.9), hauteur: 2.6, rang: -1, fabriquer: () => creerTrace(t.type, local, { modele: t.modele, graine: t.graine, ferme: t.ferme, texte: t.texte }) });
  }
  return res;
}

/** De loin, une maison n'est plus qu'un toit de quelques traits. */
function toitsDeLoin(ctx: Ctx, v: Village, e: number, gros: number, neige: number): void {
  const px = gros / e;
  ctx.save();
  ctx.lineJoin = 'round';
  for (const m of v.maisons) {
    const pts = m.plan.pieces.map((p) => p.contour.map((q) => {
      const r = tourner(q, m.plan.angle);
      return { x: m.plan.x + r.x, y: m.plan.y + r.y };
    }));
    const chemin = (): void => {
      ctx.beginPath();
      for (const p of pts) {
        p.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
        ctx.closePath();
      }
    };
    chemin();
    ctx.strokeStyle = '#2a1a16';
    ctx.lineWidth = 2.4 * px;
    ctx.stroke();
    ctx.fillStyle = TOITS_DE_LOIN[m.plan.toit] ?? '#b04a32';
    ctx.fill();
    ctx.fillStyle = `rgba(244,243,238,${0.75 * neige})`;
    ctx.fill();
    // Un versant à l'ombre : la moitié droite de chaque pièce.
    ctx.fillStyle = 'rgba(34,20,42,0.26)';
    for (const p of pts) {
      const n = p.length;
      const milieu = { x: (p[0]!.x + p[1]!.x) / 2, y: (p[0]!.y + p[1]!.y) / 2 };
      const [a, b] = [p[Math.floor(n / 2)]!, p[(Math.floor(n / 2) + 1) % n]!];
      ctx.beginPath();
      ctx.moveTo(milieu.x, milieu.y);
      for (let i = 1; i <= Math.floor(n / 2); i++) ctx.lineTo(p[i]!.x, p[i]!.y);
      ctx.lineTo((a.x + b.x) / 2, (a.y + b.y) / 2);
      ctx.fill();
    }
  }
  ctx.restore();
}
const TOITS_DE_LOIN: Record<string, string> = { chaume: '#c9a55f', bardeaux: '#94704f', tuiles: '#b9543a', tuiles_brunes: '#94602f', ardoise: '#5f7388', lauzes: '#8f877d', plomb: '#8b97a5', cuivre: '#6fa995', tuiles_vernissees: '#3f7d58', toit_dore: '#d0a03c' };

/** Lumières du village, la nuit, en mètres de la carte : toits fermés, puis ouverts. */
export function lueurs(v: Village): Pays['lumieres'] {
  const env = envPourHeure(23, { pxParM: 24 });
  const deMaisons = (ouverts: boolean): Lumiere[] => v.maisons.flatMap((m) => {
    const meubles: Record<string, ObjetScene[]> = {};
    for (const q of m.meubles) if (MEUBLES[q.type]!.lumiere) (meubles[q.pieceId] ??= []).push(...creerMeuble(q.type, q.x, q.y, q.angle, q));
    return creerMaison(m.plan, { opaciteToit: ouverts ? 0 : 1, piecesEclairees: m.plan.pieces.map((p) => p.id), meubles }).flatMap((o) => o.lumieres?.(env) ?? []);
  });
  const dehors = [...v.objets.flatMap((o) => creerExterieur(o.type, o.x, o.y, o.angle, { modele: o.modele, graine: o.graine, texte: o.texte })), ...v.traces.filter((t) => !t.type.startsWith('route_')).flatMap((t) => creerTrace(t.type, t.trace, { modele: t.modele, graine: t.graine }))].flatMap((o) => o.lumieres?.(env) ?? []);
  const propres = (l: Lumiere[]): Lumiere[] => l.filter((q) => q.intensite > 0.01).map(({ x, y, rayon, couleur, intensite, scintille, decoupe, remplit }) => ({ x, y, rayon, couleur, intensite, scintille, decoupe, remplit }));
  return { fermes: propres([...deMaisons(false), ...dehors]), ouverts: propres([...deMaisons(true), ...dehors]) };
}
