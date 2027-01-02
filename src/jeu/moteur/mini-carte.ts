import { COTE_CELLULE_BROUILLARD, type Carte, type Climat, EAUX, ROCHES, SOLS } from '../../carte/contrat';
import { TOITS } from '../../donnees/materiaux';
import { lieuxDecouverts } from '../../modele';
import { contientCase } from '../../modele/masque';
import { lireCouleur, melanger } from '../../rendu/palette';
import type { EtatJeu, Masque } from '../contrat';
import { aplatsDe } from './dallages';
import { contourMasque } from './limites';
import { ENCRE_MUR, mursLibres, teinteDeLoin } from './loin';

/** Couleurs de la mini-carte : celles de la carte ancienne, en aplats. */
const TEINTES: Record<(typeof SOLS)[number], string> = { plaine: '#a9bf6c', foret: '#5f8a4a', coteau: '#c2b878', humide: '#86a878', rive: '#e2cf98', montagne: '#a39a90', eau: '#5e9bb5' };
const TEINTES_EAU: Partial<Record<(typeof EAUX)[number], string>> = { ocean: '#4a83a3', riviere: '#6aa9c4', lac: '#5e9bb5' };
const TEINTES_ROCHE: Record<(typeof ROCHES)[number], string> = { granit: '#a09a96', calcaire: '#c9bfa6', ardoise: '#7f8796', gres_rouge: '#b98066' };
const PARCHEMIN = lireCouleur('#e4d4b0');

/**
 * Toute la carte en une petite image, calculée en quelques millisecondes et gardée. Le fond ne dépend que de la carte
 * et du climat ; brouillard, terrain et maisons sont reposés par-dessus quand ils changent.
 */
export class MiniCarte {
  readonly canevas: HTMLCanvasElement;
  private fond: { cle: string; image: ImageData } | null = null;
  private vu: { fond: string; decouvert: Masque; possede: Masque; maisons: unknown; enceintes: unknown; dallages: unknown; ponts: unknown } | null = null;

  constructor(
    readonly carte: Carte,
    readonly cote: number,
  ) {
    this.canevas = document.createElement('canvas');
    this.canevas.width = this.canevas.height = cote;
  }

  lire(etat: EtatJeu, c: Climat): HTMLCanvasElement {
    const { decouvert, possede } = etat.carte!;
    const v = this.vu;
    // Une mini-carte n'a pas besoin de suivre chaque heure : elle change au dixième de saison.
    const cle = [c.neige, c.poids.automne, c.poids.hiver, c.gel].map((q) => Math.round(q * 10)).join();
    if (v && v.fond === cle && v.decouvert === decouvert && v.possede === possede && v.maisons === etat.maisons && v.enceintes === etat.enceintes && v.dallages === etat.dallages && v.ponts === etat.ponts) return this.canevas;
    this.vu = { fond: cle, decouvert, possede, maisons: etat.maisons, enceintes: etat.enceintes, dallages: etat.dallages, ponts: etat.ponts };
    if (this.fond?.cle !== cle) this.fond = { cle, image: this.peindreFond(c) };
    this.poser(etat);
    return this.canevas;
  }

  private peindreFond(climat: Climat): ImageData {
    const { carte, cote } = this;
    const saison = (h: string, sol: (typeof SOLS)[number]): [number, number, number] => {
      let q = h;
      if (sol === 'foret') q = melanger(q, '#b9783a', 0.7 * climat.poids.automne);
      else if (sol !== 'eau' && sol !== 'montagne') q = melanger(q, '#b8a25c', 0.4 * climat.poids.automne);
      q = sol === 'eau' ? melanger(q, '#c8dce4', 0.7 * climat.gel) : melanger(q, '#eef1f4', (sol === 'foret' ? 0.55 : 0.85) * climat.neige);
      return lireCouleur(q) as [number, number, number];
    };
    const sols = SOLS.map((s) => saison(TEINTES[s], s));
    const eaux = EAUX.map((e) => saison(TEINTES_EAU[e] ?? TEINTES.eau, 'eau'));
    const roches = ROCHES.map((r) => saison(TEINTES_ROCHE[r], 'montagne'));
    const image = new ImageData(cote, cote);
    const pas = carte.cote / cote;
    const eau = SOLS.indexOf('eau');
    const montagne = SOLS.indexOf('montagne');
    const lire = (x: number, y: number): number => carte.relief[Math.min(carte.cote - 1, y) * carte.cote + Math.min(carte.cote - 1, x)]!;
    for (let j = 0, o = 0; j < cote; j++) {
      for (let i = 0; i < cote; i++, o += 4) {
        const [x, y] = [Math.floor((i + 0.5) * pas), Math.floor((j + 0.5) * pas)];
        const k = y * carte.cote + x;
        const s = carte.sols[k]!;
        const c = s === eau ? eaux[carte.eaux[k]!]! : s === montagne ? roches[carte.varietes[k]!]! : sols[s]!;
        // Relief : le versant tourné vers le haut-gauche s'éclaire.
        const d = Math.ceil(pas * 1.5);
        const pente = s === eau ? 0 : Math.max(-0.22, Math.min(0.22, ((lire(x + d, y + d) - lire(Math.max(0, x - d), Math.max(0, y - d))) / d) * 0.035));
        for (let q = 0; q < 3; q++) image.data[o + q] = c[q]! * (1 + pente);
        image.data[o + 3] = 255;
      }
    }
    return image;
  }

  private poser(etat: EtatJeu): void {
    const { cote, carte } = this;
    const ctx = this.canevas.getContext('2d')!;
    const { decouvert, possede } = etat.carte!;
    const image = new ImageData(new Uint8ClampedArray(this.fond!.image.data), cote, cote);
    const pixels = image.data;
    const e = cote / carte.cote;
    const c = COTE_CELLULE_BROUILLARD;
    // Part cachée, adoucie d'une cellule à l'autre.
    const n = decouvert.largeur;
    const cache = new Float32Array(n * decouvert.hauteur);
    for (let y = 0; y < decouvert.hauteur; y++) for (let x = 0; x < n; x++) cache[y * n + x] = contientCase(decouvert, x, y) ? 0 : 1;
    const lire = (x: number, y: number): number => cache[Math.max(0, Math.min(decouvert.hauteur - 1, y)) * n + Math.max(0, Math.min(n - 1, x))]!;
    for (let j = 0, o = 0; j < cote; j++) {
      const v = (j + 0.5) / e / c - 0.5;
      const b = Math.floor(v);
      const fv = v - b;
      // Les quatre cellules autour du point ne changent que tous les quelques pixels : on ne les relit pas à chacun.
      let avant = NaN;
      let [p, r, s, t] = [0, 0, 0, 0];
      for (let i = 0; i < cote; i++, o += 4) {
        const u = (i + 0.5) / e / c - 0.5;
        const a = Math.floor(u);
        if (a !== avant) {
          avant = a;
          [p, r, s, t] = [lire(a, b), lire(a + 1, b), lire(a, b + 1), lire(a + 1, b + 1)];
        }
        if (p + r + s + t === 0) continue;
        const fu = u - a;
        const m = (p * (1 - fu) + r * fu) * (1 - fv) + (s * (1 - fu) + t * fu) * fv;
        // Opaque dès le milieu d'une cellule cachée : rien ne se devine.
        const voile = Math.min(1, m * 2);
        pixels[o] = pixels[o]! * (1 - voile) + PARCHEMIN[0]! * voile;
        pixels[o + 1] = pixels[o + 1]! * (1 - voile) + PARCHEMIN[1]! * voile;
        pixels[o + 2] = pixels[o + 2]! * (1 - voile) + PARCHEMIN[2]! * voile;
      }
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.putImageData(image, 0, 0);
    // Un chemin de quatre mètres fait moins d'un pixel : on l'épaissit pour qu'il se suive.
    const sols = aplatsDe(etat.dallages ?? []);
    for (const bord of [true, false]) {
      for (const { sol, r } of sols) {
        const [x, y] = [((r.x0 + r.x1) / 2) * e, ((r.y0 + r.y1) / 2) * e];
        const [l, h] = [Math.max(1.3, (r.x1 - r.x0) * e) + (bord ? 1 : 0), Math.max(1.3, (r.y1 - r.y0) * e) + (bord ? 1 : 0)];
        ctx.fillStyle = bord ? '#6b5236' : teinteDeLoin(sol);
        ctx.fillRect(x - l / 2, y - h / 2, l, h);
      }
    }
    for (const bord of [true, false]) {
      for (const p of etat.ponts ?? []) {
        ctx.strokeStyle = bord ? '#4a3524' : teinteDeLoin(p.sol);
        ctx.lineWidth = Math.max(1.4, p.largeur * e) + (bord ? 1 : 0);
        ctx.beginPath();
        ctx.moveTo(p.a.x * e, p.a.y * e);
        ctx.lineTo(p.b.x * e, p.b.y * e);
        ctx.stroke();
      }
    }
    const traits = contourMasque(possede);
    for (const [couleur, ep] of [['rgba(40,24,18,0.75)', 3], ['#ffe49a', 1.4]] as const) {
      ctx.strokeStyle = couleur;
      ctx.lineWidth = ep;
      ctx.lineCap = 'square';
      ctx.beginPath();
      for (let i = 0; i < traits.length; i += 4) {
        ctx.moveTo(traits[i]! * e, traits[i + 1]! * e);
        ctx.lineTo(traits[i + 2]! * e, traits[i + 3]! * e);
      }
      ctx.stroke();
    }
    ctx.strokeStyle = ENCRE_MUR;
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    for (const [a, b] of mursLibres(etat)) {
      ctx.moveTo(a.x * e, a.y * e);
      ctx.lineTo(b.x * e, b.y * e);
    }
    ctx.stroke();
    for (const l of lieuxDecouverts(etat)) {
      ctx.beginPath();
      ctx.arc(l.x * e, l.y * e, 2.6, 0, 7);
      ctx.fillStyle = '#7a3f8a';
      ctx.fill();
      ctx.strokeStyle = '#fff3d2';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    for (const m of etat.maisons) {
      ctx.fillStyle = TOITS[m.toit]?.teinte ?? '#8a4b32';
      ctx.strokeStyle = '#2e1f18';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.rect(m.x * e - 1.4, m.y * e - 1.4, 3.2, 3.2);
      ctx.fill();
      ctx.stroke();
    }
  }
}
