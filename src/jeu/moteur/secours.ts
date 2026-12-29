import type { Vec } from '../../rendu/contrat';
import { envDuFond, envDuJeu } from './heure';
import { carteDe } from '../../modele';
import { rendreScene } from '../../rendu/pipeline';
import { guesDe } from '../../carte/gues';
import { dessinerBrouillard } from '../../rendu/terrain';
import type { Affichage, Camera, EtatJeu } from '../contrat';
import { ecranVersMonde, mondeVersEcran, seuilsVueLointaine, zoneVisible } from './camera';
import { climatPour } from '../../carte/saisons';
import { Chronometre, type Diagnostic } from './diagnostic';
import { contourMasque } from './limites';
import { MiniCarte } from './mini-carte';
import type { MoteurJeu } from './moteur';
import { couleursDuFanion, dessinerFanion, peindreSigne, signeMontre } from './guides';
import { SIGNE, faiteDe, hauteurFanion, toitDe } from './moteur';
import { cielVu, gens } from '../../simulation';
import { assombrir, voileDe } from './ciel';
import { Fouille, MONTAGNE } from './fouilles';
import { peindreTerrain } from './fouilles-dessin';
import { estCouverte, sceneReference } from './scene';

/**
 * Sans WebGL 2 (très rare en 2026) : le rendu de référence, repeint au calme, étiré pendant les gestes.
 * Le jeu reste utilisable, sans animations ni belle vitesse. Les guides sont de simples traits.
 */
export class MoteurSecours implements MoteurJeu {
  private largeur = 300;
  private hauteur = 150;
  private readonly fond = document.createElement('canvas');
  private vueFond: Camera | null = null;
  private peint = '';
  private etatPeint: EtatJeu | null = null;
  private change = 0;
  private readonly chrono = new Chronometre();
  private mini: MiniCarte | null = null;
  vueLointaine = false;
  etageMontre = 0;
  private readonly mine = new Fouille();
  toitsEnAttente(): readonly string[] {
    return [];
  }

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly ctx: CanvasRenderingContext2D,
  ) {}

  redimensionner(l: number, h: number): void {
    this.largeur = Math.max(1, l);
    this.hauteur = Math.max(1, h);
    this.canvas.width = this.fond.width = Math.round(this.largeur);
    this.canvas.height = this.fond.height = Math.round(this.hauteur);
    this.canvas.style.width = `${l}px`;
    this.canvas.style.height = `${h}px`;
    this.peint = '';
  }

  ecranVersMonde(c: Camera, p: Vec): Vec {
    return ecranVersMonde(c, this.largeur, this.hauteur, p);
  }
  mondeVersEcran(c: Camera, p: Vec): Vec {
    return mondeVersEcran(c, this.largeur, this.hauteur, p);
  }

  rendre(etat: EtatJeu, camera: Camera, affichage: Affichage): void {
    const t = performance.now();
    this.chrono.debut(t);
    const vu = affichage.apercu ?? etat;
    const { width: L, height: H } = this.canvas;
    const carte = carteDe(vu);
    const climat = climatPour((etat.horloge.jour ?? 0) + etat.horloge.heure / 24);
    this.vueLointaine = !!carte && camera.echelle < seuilsVueLointaine(L, H).loin;
    // Ce rendu lent ne montre que la couleur du ciel : ni pluie, ni flocons, ni brume.
    const q = vu.simulation?.meteo ? cielVu(vu) : null;
    const voile = q ? voileDe(q.temps, Math.round(q.force * 8) / 8) : { sombre: 0, ombre: 0 };
    // Même règle que l'autre moteur : sans le réglage des étages, ce que demande l'écran ne change rien.
    const etage = affichage.etage?.lieu === MONTAGNE && vu.simulation?.montagne?.filons ? affichage.etage : undefined;
    this.etageMontre = this.vueLointaine ? 0 : Math.max(-5, Math.min(0, etage?.n ?? 0));
    const auFond = this.etageMontre < -1;
    const cle = [voile.sombre, voile.ombre, etage?.n ?? '', carte ? [climat.neige, climat.gel, ...Object.values(climat.poids)].map((q) => q.toFixed(2)).join() : '', camera.cx, camera.cy, camera.echelle, Math.round(etat.horloge.heure * 4), affichage.toitsOuverts.join()].join('|');
    if (cle !== this.peint || vu !== this.etatPeint) {
      if (!this.change) this.change = t;
      if (!this.vueFond || t - this.change > 250) {
        const zone = zoneVisible(camera, L, H);
        const options = { echelle: camera.echelle, climat, simplifie: this.vueLointaine };
        const objets = this.vueLointaine ? [] : sceneReference(vu, (id) => (affichage.toitsOuverts.includes(id) ? 0 : 1), carte ? { carte, zone, options } : undefined, affichage.toitsOuverts.includes(MONTAGNE), etage);
        const f = this.fond.getContext('2d')!;
        f.fillStyle = '#2b2420';
        f.fillRect(0, 0, L, H);
        rendreScene(f, objets, auFond ? envDuFond({ pxParM: camera.echelle }) : assombrir(envDuJeu(etat.horloge.heure, { pxParM: camera.echelle, climat: carte ? climat : undefined }), voile), { ...camera, px: 0, py: 0, largeur: L, hauteur: H });
        if (carte) {
          const [l, h] = [zone.x1 - zone.x0, zone.y1 - zone.y0];
          f.save();
          f.setTransform(camera.echelle, 0, 0, camera.echelle, 0, 0);
          if (this.vueLointaine) {
            const fouille = new Fouille();
            fouille.suivre(vu, [], undefined);
            peindreTerrain(f, carte, guesDe(carte), zone.x0, zone.y0, l, h, options, fouille.vue);
          }
          dessinerBrouillard(f, vu.carte!.decouvert, zone.x0, zone.y0, l, h, { echelle: camera.echelle, graine: carte.graine });
          f.restore();
        }
        this.vueFond = { ...camera };
        this.peint = cle;
        this.etatPeint = vu;
        this.change = 0;
      }
    }
    const { ctx } = this;
    ctx.fillStyle = '#2b2420';
    ctx.fillRect(0, 0, L, H);
    const v = this.vueFond;
    if (v) {
      const e = camera.echelle / v.echelle;
      const coin = this.mondeVersEcran(camera, ecranVersMonde(v, L, H, { x: 0, y: 0 }));
      ctx.drawImage(this.fond, coin.x, coin.y, L * e, H * e);
    }
    if (vu.carte) {
      const t = contourMasque(vu.carte.possede);
      ctx.beginPath();
      for (let i = 0; i < t.length; i += 4) {
        const [a, b] = [this.mondeVersEcran(camera, { x: t[i]!, y: t[i + 1]! }), this.mondeVersEcran(camera, { x: t[i + 2]!, y: t[i + 3]! })];
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
      }
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#ffe49a';
      ctx.stroke();
    }
    for (const m of affichage.marques) {
      const pts = m.points.map((p) => this.mondeVersEcran(camera, p));
      ctx.beginPath();
      if (pts.length === 1) ctx.arc(pts[0]!.x, pts[0]!.y, 9, 0, 7);
      else pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      if (m.ferme) ctx.closePath();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = m.style === 'erreur' ? '#e2452f' : '#f0c04a';
      ctx.stroke();
    }
    if (etage) this.mine.suivre(vu, [], undefined, etage);
    if (vu.simulation && !this.vueLointaine) for (const g of gens(vu)) {
      if (etage && this.mine.cache(g)) continue;
      // Sous un toit fermé, seul le joueur laisse une marque, au faîte : on sait dans quelle maison il est, pas où.
      const toit = g.lieu !== 'dehors' && g.maisonId !== undefined && !affichage.toitsOuverts.includes(g.maisonId) && estCouverte(vu, g.maisonId) ? vu.maisons.find((m) => m.id === g.maisonId) : undefined;
      if (toit && !g.personne.joueur) continue;
      const p = this.mondeVersEcran(camera, toit ? faiteDe(toit, () => toitDe(toit)) : g);
      const h = hauteurFanion(camera.echelle);
      if (toit) dessinerFanion(ctx, p, h, couleursDuFanion(vu));
      const signe = signeMontre(g);
      if (!signe) continue;
      const cle = `${signe.besoin}${signe.grave}`;
      let image = this.signes.get(cle);
      if (!image) this.signes.set(cle, (image = peindreSigne(signe.besoin, signe.grave, SIGNE, 2)));
      ctx.drawImage(image, Math.round(p.x - SIGNE), Math.round(p.y - (toit ? h * 1.12 : Math.max(15, 0.85 * camera.echelle)) - 2 * SIGNE), image.width / 2, image.height / 2);
    }
    this.chrono.fin(performance.now() - t);
  }
  private readonly signes = new Map<string, HTMLCanvasElement>();

  miniCarte(etat: EtatJeu, cote = 200): HTMLCanvasElement | null {
    const carte = carteDe(etat);
    if (!carte) return null;
    if (this.mini?.carte !== carte || this.mini.cote !== cote) this.mini = new MiniCarte(carte, cote);
    return this.mini.lire(etat, climatPour((etat.horloge.jour ?? 0) + etat.horloge.heure / 24));
  }

  pret(): boolean {
    return this.change === 0 && !!this.vueFond;
  }
  diagnostic(): Diagnostic {
    return { ...this.chrono.lire(), images: 1, memoireMo: (this.fond.width * this.fond.height * 8) / 1e6, enAttente: 0, ouvriers: 0, fabricationMs: 0, retardGesteMs: 0, densite: 1, objets: 0, appels: 0, blocs: 0, blocsParImage: 0, mode: 'secours', erreurs: [] };
  }
  detruire(): void {
    this.fond.width = this.fond.height = 1;
  }
}
