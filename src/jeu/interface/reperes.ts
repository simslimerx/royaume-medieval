import type { Vec } from '../../rendu/contrat';
import { type VueCollet, collets } from './lectures';
import type { Session } from './session';

/**
 * Les repères des collets : un petit piquet à ruban, dessiné par le calque, donc par-dessus le feuillage, la neige et la nuit.
 * Trois formes, pour se lire sans les couleurs : ruban qui flotte (tendu), médaillon à tête de lapin (une prise attend), piquet penché
 * et ruban qui pend (vide, à remettre).
 */

const ENCRE = '#2a1a16';
const BOIS = '#b08a52';
const OR = '#f0b93a';
const PALE = '#d9d2c0';

/** Du pied du piquet à sa tête (px, à la taille pleine). */
const HAUTEUR = 30;
/** Au nord du collet (m) : le nœud reste visible sous le piquet. */
const RECUL = 0.3;
/** À cette distance du piquet, le doigt est pour lui (px). */
const DOIGT = 22;
/** Le contour qui l'entoure en Regarder : au moins tant de mètres, et tant de pixels. */
const ROND = { m: 0.8, px: 11 };

/** Plus petit quand on s'éloigne, sans jamais devenir illisible. */
export const tailleDuRepere = (echelle: number): number => Math.max(0.72, Math.min(1, 0.6 + echelle / 40));

const gardes = new WeakMap<object, readonly VueCollet[]>();
const AUCUN: readonly VueCollet[] = [];
/** Les collets à montrer : en Regarder et en Agir, sur le pays ; jamais par-dessus une mine. La même liste tant qu'ils n'ont pas changé. `partout` : en Construire aussi, où l'on ne fait que les toucher. */
export function collectionDeReperes(s: Session, partout = false): readonly VueCollet[] {
  const { etat } = s.partie;
  const source = etat.simulation?.peche?.collets;
  if (!source?.length || !(s.visite || partout) || !s.surLaCarte || s.etages.n !== 0 || !!s.ecriture) return AUCUN;
  let l = gardes.get(source);
  if (!l) gardes.set(source, (l = collets(etat)));
  return l;
}

/** Du doigt (px) au piquet de ce collet, du pied à la tête. */
function ecartAuRepere(s: Session, c: Vec, doigt: Vec): number {
  const q = s.camera.versEcran({ x: c.x, y: c.y - RECUL });
  const y = Math.max(q.y - HAUTEUR * tailleDuRepere(s.camera.vue.echelle), Math.min(q.y, doigt.y));
  return Math.hypot(q.x - doigt.x, y - doigt.y);
}
/** Le collet dont le repère est sous le doigt, le plus proche d'abord ; null si l'un de ces passants (m) est plus près du doigt que lui. */
export function repereSous(s: Session, doigt: Vec, passants: readonly Vec[] = [], partout = false): VueCollet | null {
  let mieux: VueCollet | null = null;
  let d = DOIGT;
  for (const c of collectionDeReperes(s, partout)) {
    const e = ecartAuRepere(s, c, doigt);
    if (e <= d) [mieux, d] = [c, e];
  }
  if (!mieux) return null;
  return passants.some((p) => { const q = s.camera.versEcran(p); return Math.hypot(q.x - doigt.x, q.y - doigt.y) < d; }) ? null : mieux;
}

/** En Regarder, un rond autour de chaque collet, assez grand pour se voir de loin. */
export function rondsDesCollets(s: Session): Vec[][] {
  if (s.outil !== 'regarder') return [];
  const r = Math.max(ROND.m, s.camera.metres(ROND.px));
  return collectionDeReperes(s).map((c) => Array.from({ length: 24 }, (_, i) => ({ x: c.x + Math.cos((i * Math.PI) / 12) * r, y: c.y + Math.sin((i * Math.PI) / 12) * r })));
}

/** Une forme cernée d'encre : d'abord le trait, puis la couleur, pour que l'herbe, la neige et la nuit la laissent lire. */
function cerner(g: CanvasRenderingContext2D, chemin: () => void, fond: string): void {
  g.beginPath();
  chemin();
  g.lineWidth = 3;
  g.strokeStyle = ENCRE;
  g.stroke();
  g.fillStyle = fond;
  g.fill();
}
function piquet(g: CanvasRenderingContext2D): void {
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(0, -HAUTEUR);
  for (const [teinte, ep] of [[ENCRE, 6], [BOIS, 3]] as const) {
    g.lineWidth = ep;
    g.strokeStyle = teinte;
    g.stroke();
  }
}
/** Le piquet d'un collet, son pied en `pied` (px). */
function dessinerRepere(g: CanvasRenderingContext2D, pied: Vec, etat: VueCollet['etat'], k: number): void {
  g.save();
  g.translate(pied.x, pied.y);
  g.scale(k, k);
  g.lineCap = g.lineJoin = 'round';
  if (etat === 'detendu') g.rotate(-0.42);
  piquet(g);
  if (etat === 'tendu') {
    cerner(g, () => {
      g.moveTo(0, -30);
      g.quadraticCurveTo(6, -34, 11, -30);
      g.quadraticCurveTo(15, -27, 20, -30);
      g.lineTo(16, -24.5);
      g.lineTo(20, -19);
      g.quadraticCurveTo(15, -16, 11, -19);
      g.quadraticCurveTo(6, -23, 0, -19);
      g.closePath();
    }, OR);
  } else if (etat === 'pris') {
    cerner(g, () => g.arc(0, -30, 12, 0, 7), OR);
    // La tête, de face : deux longues oreilles et un museau.
    g.fillStyle = ENCRE;
    for (const cote of [-1, 1]) {
      g.beginPath();
      g.ellipse(cote * 3, -34.5, 1.9, 5, cote * 0.22, 0, 7);
      g.fill();
    }
    g.beginPath();
    g.ellipse(0, -26.5, 5, 4.6, 0, 0, 7);
    g.fill();
  } else {
    // Le piquet penche, le ruban tombe droit.
    g.translate(0, -28);
    g.rotate(0.42);
    cerner(g, () => {
      g.moveTo(-3, -2);
      g.lineTo(4, -2);
      g.quadraticCurveTo(6, 7, 4, 17);
      g.lineTo(0.5, 13);
      g.lineTo(-3.5, 17);
      g.quadraticCurveTo(-2, 7, -3, -2);
      g.closePath();
    }, PALE);
  }
  g.restore();
}
/** Ceux qui se voient à l'écran. */
export function reperesVisibles(s: Session): readonly VueCollet[] {
  const l = collectionDeReperes(s);
  const { largeur, hauteur } = s.camera;
  const dedans = (c: VueCollet): boolean => { const q = s.camera.versEcran(c); return q.x > -30 && q.x < largeur + 30 && q.y > -10 && q.y < hauteur + 50; };
  return l.length ? l.filter(dedans) : l;
}
/** Une prise passe devant les autres quand ils se touchent de loin ; sinon, du nord au sud. */
export function dessinerReperes(g: CanvasRenderingContext2D, s: Session, liste: readonly VueCollet[]): void {
  const k = tailleDuRepere(s.camera.vue.echelle);
  const devant = (c: VueCollet): number => Number(c.etat === 'pris');
  for (const c of [...liste].sort((a, b) => devant(a) - devant(b) || a.y - b.y)) dessinerRepere(g, s.camera.versEcran({ x: c.x, y: c.y - RECUL }), c.etat, k);
}
