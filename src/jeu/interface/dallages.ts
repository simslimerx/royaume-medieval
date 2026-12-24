import { SOLS } from '../../donnees/materiaux';
import { SANS_SOL, batis, boiteDallage, climatDe, contourCible, contourMaison, contoursMonde, segmentsMur, versMonde } from '../../modele';
import type { ObjetScene, Vec } from '../../rendu/contrat';
import { envPourHeure } from '../../rendu/env';
import { creerDallages } from '../../rendu/exterieur/dallages';
import type { Boite } from '../../rendu/formes';
import { COTE_DALLE, type Dallage, type EtatJeu } from '../contrat';

/**
 * Le sol peint dehors (`etat.dallages`), dessiné par l'interface en attendant que le moteur le fasse. Le vrai dessin est gardé en
 * carreaux, refaits un peu à chaque image ; un aplat les remplace le temps qu'ils soient prêts. Comme ce calque est au-dessus de la
 * scène, on y découpe la place des maisons, des objets et des meubles : ils restent devant.
 */

/** Côté d'un carreau (px), nombre gardé, et temps accordé par image (ms). */
const COTE = 512;
const GARDES = 60;
const TEMPS = 7;
/** Débord du dessin autour de ses cases (m) : bordure et brins d'herbe. */
const DEBORD = 0.6;

const touche = (a: Boite, b: Boite): boolean => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;

/** Ce que contient un morceau de grille, bords compris : le carreau ne se refait que si cela change. */
function signer(dallages: readonly Dallage[], z: Boite): string {
  const [x0, y0, x1, y1] = [z.x0, z.y0, z.x1, z.y1].map((v, i) => Math.floor(v / COTE_DALLE) + (i < 2 ? -3 : 3)) as [number, number, number, number];
  return dallages.map((d) => {
    let r = '';
    for (let y = Math.max(0, y0); y <= y1; y++) {
      const l = d.cases.lignes[y];
      for (let i = 0; l && i < l.length; i += 2) if (l[i + 1]! > x0 && l[i]! < x1) r += `${y}:${Math.max(x0, l[i]!)}-${Math.min(x1, l[i + 1]!)} `;
    }
    return r && `${d.sol}=${r}`;
  }).join('');
}

export interface VueDallages {
  versEcran(p: Vec): Vec;
  /** Pixels CSS par mètre, et pixels d'écran par pixel CSS. */
  echelle: number;
  finesse: number;
  /** Ce qu'on voit, dans le monde. */
  fenetre: Boite;
  toitsOuverts: readonly string[];
  /** 0 le jour, 1 la nuit noire. */
  nuit: number;
}

export class PeintreDallages {
  private readonly carreaux = new Map<string, { image: HTMLCanvasElement; signature: string }>();
  private scene: { de: readonly Dallage[]; objets: ObjetScene[] } | null = null;
  /** Il reste des carreaux à faire : il faut repasser à l'image suivante. */
  enAttente = false;

  private faire(etat: EtatJeu, dallages: readonly Dallage[], z: Boite, ppm: number): HTMLCanvasElement {
    if (this.scene?.de !== dallages) this.scene = { de: dallages, objets: creerDallages(dallages) };
    const image = document.createElement('canvas');
    image.width = image.height = COTE;
    const g = image.getContext('2d')!;
    g.setTransform(ppm, 0, 0, ppm, -z.x0 * ppm, -z.y0 * ppm);
    const env = envPourHeure(13, { pxParM: ppm, ...(etat.carte && { climat: climatDe(etat) }) });
    for (const o of this.scene.objets) o.dessiner(g, env);
    return image;
  }

  /** Peint les sols visibles sur une toile vide. */
  peindre(g: CanvasRenderingContext2D, etat: EtatJeu, v: VueDallages): void {
    this.enAttente = false;
    const dallages = etat.dallages ?? [];
    const f = v.fenetre;
    const zones = dallages.flatMap((d) => {
      const b = boiteDallage(d);
      return b ? [{ x0: b.x0 - DEBORD, y0: b.y0 - DEBORD, x1: b.x1 + DEBORD, y1: b.y1 + DEBORD }] : [];
    }).filter((b) => touche(b, f));
    if (!zones.length) return;
    // Une échelle par doublement : zoomer ne refait pas tout à chaque cran.
    const ppm = 2 ** Math.max(1, Math.min(7, Math.ceil(Math.log2(v.echelle * v.finesse) - 0.2)));
    const pas = COTE / ppm;
    const c = etat.carte ? climatDe(etat) : null;
    const saison = c ? [...Object.values(c.poids), c.neige].map((x) => Math.round(x * 12)).join() : '';
    const debut = performance.now();
    for (let y = Math.floor(f.y0 / pas); y * pas < f.y1; y++) for (let x = Math.floor(f.x0 / pas); x * pas < f.x1; x++) {
      const z = { x0: x * pas, y0: y * pas, x1: (x + 1) * pas, y1: (y + 1) * pas };
      const contenu = zones.some((b) => touche(b, z)) && signer(dallages, z);
      if (!contenu) continue;
      const cle = `${ppm}/${x}/${y}`;
      const signature = `${saison}|${contenu}`;
      let k = this.carreaux.get(cle);
      this.carreaux.delete(cle);
      if (k?.signature !== signature && performance.now() - debut < TEMPS) k = { image: this.faire(etat, dallages, z, ppm), signature };
      if (k) this.carreaux.set(cle, k);
      if (k?.signature === signature) {
        const [a, b] = [v.versEcran({ x: z.x0, y: z.y0 }), v.versEcran({ x: z.x1, y: z.y1 })];
        g.drawImage(k.image, a.x, a.y, b.x - a.x, b.y - a.y);
      } else {
        this.enAttente = true;
        aplat(g, dallages, z, v.versEcran);
      }
    }
    for (const cle of this.carreaux.keys()) {
      if (this.carreaux.size <= GARDES) break;
      this.carreaux.delete(cle);
    }
    if (v.nuit > 0.02) {
      const [a, b] = [v.versEcran({ x: f.x0, y: f.y0 }), v.versEcran({ x: f.x1, y: f.y1 })];
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = `rgba(14,18,44,${0.62 * v.nuit})`;
      g.fillRect(a.x, a.y, b.x - a.x, b.y - a.y);
      g.globalCompositeOperation = 'source-over';
    }
    decouper(g, etat, zones, v);
  }
}

function aplat(g: CanvasRenderingContext2D, dallages: readonly Dallage[], z: Boite, versEcran: (p: Vec) => Vec): void {
  for (const d of dallages) {
    g.fillStyle = SOLS[d.sol]?.teinte ?? '#aaa';
    g.beginPath();
    for (let y = Math.max(0, Math.floor(z.y0 / COTE_DALLE)); y * COTE_DALLE < z.y1; y++) {
      const l = d.cases.lignes[y];
      for (let i = 0; l && i < l.length; i += 2) {
        const [x0, x1] = [Math.max(z.x0, l[i]! * COTE_DALLE), Math.min(z.x1, l[i + 1]! * COTE_DALLE)];
        if (x1 <= x0) continue;
        const [a, b] = [versEcran({ x: x0, y: y * COTE_DALLE }), versEcran({ x: x1, y: (y + 1) * COTE_DALLE })];
        g.rect(a.x, a.y, b.x - a.x, b.y - a.y + 0.5);
      }
    }
    g.fill();
  }
}

/** Efface la place de ce qui se trouve sur le sol. Un toit fermé déborde des murs. */
function decouper(g: CanvasRenderingContext2D, etat: EtatJeu, zones: readonly Boite[], v: VueDallages): void {
  const pres = (p: Vec, m: number): boolean => zones.some((z) => p.x > z.x0 - m && p.x < z.x1 + m && p.y > z.y0 - m && p.y < z.y1 + m);
  const enlever = (points: readonly Vec[] | undefined, bord = 0): void => {
    if (!points?.length) return;
    g.beginPath();
    points.map(v.versEcran).forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
    g.closePath();
    g.fill();
    if (!bord) return;
    g.lineWidth = 2 * bord * v.echelle;
    g.lineJoin = 'miter';
    g.stroke();
  };
  g.save();
  g.setLineDash([]);
  g.globalCompositeOperation = 'destination-out';
  g.fillStyle = g.strokeStyle = '#000';
  for (const m of batis(etat)) {
    const coins = (m.coins ?? []).map((c) => versMonde(m, c));
    if (![...coins, ...contoursMonde(m).flat()].some((p) => pres(p, 30))) continue;
    if (m.pieces.length && !v.toitsOuverts.includes(m.id)) {
      for (const c of contourMaison(m)) enlever(c, 0.45);
      continue;
    }
    for (const x of segmentsMur(m)) if (x.genre !== 'poteaux') enlever([versMonde(m, x.a), versMonde(m, x.b)], 0.17);
    // Toit ouvert : le sol peint se voit sous une halle, entre ses poteaux.
    contoursMonde(m).forEach((c, i) => { if (m.pieces[i]!.sol !== SANS_SOL) enlever(c, 0.2); });
    // Le sol d'une maison rouverte attend, sous son voile gris.
    for (const x of m.souvenirs ?? []) enlever(x.contour.map((p) => versMonde(m, p)));
    for (const p of coins) {
      enlever([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => ({ x: p.x + x! * 0.22, y: p.y + y! * 0.22 })));
    }
  }
  for (const e of etat.exterieurs) if (pres(e, 8)) enlever(contourCible(etat, { genre: 'exterieur', exterieurId: e.id })?.points);
  for (const t of etat.traces) if (t.trace.some((p) => pres(p, 3))) enlever(contourCible(etat, { genre: 'trace', traceId: t.id })?.points);
  for (const m of etat.meubles) if (m.maisonId === null && pres(m, 3)) enlever(contourCible(etat, { genre: 'meuble', meubleId: m.id })?.points);
  g.restore();
}
