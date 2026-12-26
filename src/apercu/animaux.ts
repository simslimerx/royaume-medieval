import { type AnimalSauvage, type Carte, type Climat, COTE_BLOC_SAUVAGES, type Sauvage, animauxDuBloc, sauvagesDuBloc } from '../carte';
import { EXTERIEUR } from '../donnees/exterieur';
import { ANIMAUX } from '../donnees/nature';
import { graineTexte } from '../rendu/alea';
import { envPourHeure } from '../rendu/env';
import { dessinerAnimal, ombreAnimal, positionAnimal } from '../rendu/nature';

import { pleineNuit } from './heure';

type Ctx = CanvasRenderingContext2D;

/** Un individu : son image, refaite dix fois par seconde au plus, et où la poser. */
interface Bete {
  c: Ctx;
  x: number;
  y: number;
  /** Côté de l'image, en mètres. */
  cote: number;
  alpha: number;
  enVol: boolean;
}

/** À partir de cette échelle (px d'écran par mètre), on voit vivre les animaux. */
export const Z_ANIMAUX = 7;
/** Au-delà, on ne garde que les plus proches du centre. */
const MAX = 16;

/** Troupeaux de la carte, animés par-dessus les tuiles. Ils disparaissent en passant sous les arbres. */
export class Faune {
  private readonly blocs = new Map<string, { animaux: readonly AnimalSauvage[]; arbres: readonly Sauvage[] }>();
  private betes = new Map<string, Bete>();

  constructor(private readonly carte: Carte) {}

  private bloc(bx: number, by: number): { animaux: readonly AnimalSauvage[]; arbres: readonly Sauvage[] } {
    const cle = `${bx},${by}`;
    let b = this.blocs.get(cle);
    if (!b) this.blocs.set(cle, (b = { animaux: animauxDuBloc(this.carte, bx, by), arbres: sauvagesDuBloc(this.carte, bx, by).filter((s) => s.sorte === 'arbre') }));
    return b;
  }

  /** Part visible d'un animal au sol : 0 sous un houppier. */
  private visible(x: number, y: number): number {
    const B = COTE_BLOC_SAUVAGES;
    let v = 1;
    for (let by = Math.floor((y - 5) / B); by * B < y + 5; by++) {
      for (let bx = Math.floor((x - 5) / B); bx * B < x + 5; bx++) {
        for (const a of this.bloc(bx, by).arbres) {
          const r = EXTERIEUR[a.type as 'chene'].rayon * a.echelle;
          v = Math.min(v, Math.max(0, (Math.hypot(a.x - x, a.y - y) - r * 0.72) / (r * 0.35)));
        }
      }
    }
    return v;
  }

  /** Refait les images des animaux de la zone. `e` : pixels de canevas par mètre. Rend vrai s'il y en a dans les parages. */
  animer(z: { x0: number; y0: number; x1: number; y1: number }, e: number, temps: number, climat: Climat, heure: number): boolean {
    const env = { ...envPourHeure(heure, { climat, pxParM: e }), nuit: 0 };
    const B = COTE_BLOC_SAUVAGES;
    const [cx, cy] = [(z.x0 + z.x1) / 2, (z.y0 + z.y1) / 2];
    let parages = false;
    const vus: { id: string; a: AnimalSauvage; i: number; d: number; p: ReturnType<typeof positionAnimal> }[] = [];
    for (let by = Math.floor((z.y0 - 20) / B); by * B < z.y1 + 20; by++) {
      for (let bx = Math.floor((z.x0 - 20) / B); bx * B < z.x1 + 20; bx++) {
        for (const a of this.bloc(bx, by).animaux) {
          if (a.x + a.domaine < z.x0 || a.x - a.domaine > z.x1 || a.y + a.domaine < z.y0 || a.y - a.domaine > z.y1) continue;
          // Sous la glace, plus de poissons.
          if (a.espece === 'poisson' && climat.gel > 0.6) continue;
          parages = true;
          for (let i = 0; i < a.nombre; i++) {
            const p = positionAnimal(a, i, temps);
            if (p.x > z.x0 - 2 && p.x < z.x1 + 2 && p.y > z.y0 - 2 && p.y < z.y1 + 2) vus.push({ id: `${a.id}:${i}`, a, i, d: Math.hypot(p.x - cx, p.y - cy), p });
          }
        }
      }
    }
    vus.sort((p, q) => p.d - q.d);
    const suite = new Map<string, Bete>();
    for (const { id, a, i, p } of vus.slice(0, MAX)) {
      const fiche = ANIMAUX[a.espece];
      const enVol = p.pose.altitude > 0.6;
      const alpha = enVol || a.espece === 'poisson' || a.espece === 'canard' ? 1 : this.visible(p.x, p.y);
      if (alpha <= 0) continue;
      const cote = fiche.longueur * 2.4 + 0.6 + p.pose.altitude * 2;
      const n = Math.ceil(cote * e);
      const b = this.betes.get(id) ?? { c: document.createElement('canvas').getContext('2d')!, x: 0, y: 0, cote: 0, alpha: 1, enVol: false };
      if (b.c.canvas.width !== n) b.c.canvas.width = b.c.canvas.height = n;
      const c = b.c;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, n, n);
      c.setTransform(e, 0, 0, e, n / 2, n / 2);
      c.rotate(p.angle);
      const o = { graine: graineTexte(a.id) + i * 7, climat };
      // L'ombre est donnée dans le repère de l'animal, comme le fait `placer`.
      const [co, si] = [Math.cos(p.angle), Math.sin(p.angle)];
      const local = { ...env, ombre: { ...env.ombre, dx: env.ombre.dx * co + env.ombre.dy * si, dy: env.ombre.dy * co - env.ombre.dx * si } };
      if (a.espece !== 'poisson') {
        c.save();
        c.globalAlpha = 0.42 * env.ombre.force;
        c.fillStyle = c.strokeStyle = '#33264a';
        ombreAnimal(c, a.espece, p.pose, local, o);
        c.restore();
      }
      c.save();
      dessinerAnimal(c, a.espece, p.pose, local, o);
      c.restore();
      if (pleineNuit(heure)) {
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.globalCompositeOperation = 'source-atop';
        c.fillStyle = 'rgba(48,50,92,0.62)';
        c.fillRect(0, 0, n, n);
        c.globalCompositeOperation = 'source-over';
      }
      Object.assign(b, { x: p.x, y: p.y, cote, alpha, enVol });
      suite.set(id, b);
    }
    this.betes = suite;
    return parages;
  }

  /** Pose les dernières images : assez léger pour suivre un geste. */
  poser(ctx: Ctx, versX: (x: number) => number, versY: (y: number) => number, s: number): void {
    for (const enVol of [false, true]) {
      for (const b of this.betes.values()) {
        if (b.enVol !== enVol) continue;
        const l = b.cote * s;
        ctx.globalAlpha = b.alpha;
        ctx.drawImage(b.c.canvas, versX(b.x) - l / 2, versY(b.y) - l / 2, l, l);
      }
    }
    ctx.globalAlpha = 1;
  }

  vider(): void {
    this.betes.clear();
  }
}
