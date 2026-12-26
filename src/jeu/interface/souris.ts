import type { Vec } from '../../rendu/contrat';
import { lieu } from './cadre';
import { SEUIL_GLISSER } from './gestes';
import { peutTourner } from './commandes';
import { tournerDe } from './edition';
import type { ModeDeJeu } from './mode';
import type { Session } from './session';

/** Ce que la souris a de plus que le doigt : bouton droit, molette, survol, pointeurs adaptés. */

const TOURNER = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='24' height='24' fill='none' stroke-linecap='round'%3E%3Cg id='a' stroke='white' stroke-width='5'%3E%3Cpath d='M19 12a7 7 0 1 1-2.500-5.400M17 3v4h-4'/%3E%3C/g%3E%3Cpath d='M19 12a7 7 0 1 1-2.500-5.400M17 3v4h-4' stroke='black' stroke-width='2'/%3E%3C/svg%3E") 12 12, grab`;
const CRAN = Math.PI / 12;

export interface Molette {
  deltaX: number;
  deltaY: number;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  /** Vrai pour une roue crantée, faux pour un pavé tactile. */
  crantee: boolean;
}

/** Applique un mouvement de molette ou de pavé tactile. */
export class Rouleau {
  private reste = 0;
  constructor(private readonly s: Session) {}
  rouler(m: Molette, centre: Vec): void {
    const { s } = this;
    if (m.ctrlKey) return s.zoomerDoux(-m.deltaY * (m.crantee ? 0.0025 : 0.012), centre);
    if (m.shiftKey && !s.ecriture && peutTourner(s)) {
      const d = Math.abs(m.deltaY) > Math.abs(m.deltaX) ? m.deltaY : m.deltaX;
      // Un cran de roue, un cran d'angle ; sur un pavé, il faut glisser un peu.
      this.reste += d / (m.crantee ? Math.abs(d) || 1 : 60);
      const crans = Math.trunc(this.reste);
      this.reste -= crans;
      if (crans) tournerDe(s, crans * (m.altKey ? CRAN / 15 : CRAN));
      return;
    }
    if (m.crantee) s.zoomerDoux(-Math.max(-300, Math.min(300, m.deltaY)) * 0.0022, centre);
    else s.camera.deplacer(-m.deltaX, -m.deltaY);
  }
}

export interface Souris {
  /** Dernière position sur la carte, ou null si la souris en est sortie. */
  position(): Vec | null;
  /** À chaque image : pointeur et surlignage, seulement si quelque chose a changé. */
  suivre(): void;
  /** Vrai si ce doigt ou ce bouton est à la souris : les gestes de l'outil l'ignorent. */
  prend(e: PointerEvent): boolean;
}

export function brancherSouris(canvas: HTMLCanvasElement, s: Session, mode: () => ModeDeJeu): Souris {
  let position: Vec | null = null;
  let carte: { id: number; p: Vec; depart: Vec; droit: boolean } | null = null;
  let vu = '';
  const rouleau = new Rouleau(s);
  const prend = (e: PointerEvent): boolean => e.pointerType === 'mouse' && (e.button === 1 || e.button === 2 || (e.button === 0 && s.espaceTenue));

  canvas.addEventListener('pointerdown', (e) => {
    if (!prend(e)) return;
    e.preventDefault();
    carte = { id: e.pointerId, p: lieu(e), depart: lieu(e), droit: e.button === 2 };
    s.roulette.fermer();
    s.poseDoigt(lieu(e));
    s.espaceServie = true;
    try { canvas.setPointerCapture(e.pointerId); } catch { /* bouton déjà relâché */ }
  });
  // Le bouton du milieu lancerait le défilement automatique du navigateur.
  canvas.addEventListener('mousedown', (e) => e.button === 1 && e.preventDefault());
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    position = lieu(e);
    if (carte?.id !== e.pointerId) return;
    s.camera.deplacer(position.x - carte.p.x, position.y - carte.p.y);
    carte.p = position;
  });
  for (const nom of ['pointerup', 'pointercancel'] as const) canvas.addEventListener(nom, (e) => {
    if (carte?.id !== e.pointerId) return;
    const { droit, depart, p } = carte;
    carte = null;
    // Un clic droit sans glisser : ce qu'on peut faire ici.
    if (nom === 'pointerup' && droit && s.outil === 'agir' && Math.hypot(p.x - depart.x, p.y - depart.y) < SEUIL_GLISSER) s.derouler(depart);
  });
  canvas.addEventListener('pointerleave', () => {
    if (!carte) position = null;
  });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    if (s.roulette.ouverte) return s.roulette.tourner(Math.sign(e.deltaY));
    // Une roue avance par multiples de 120 ; un pavé tactile, de façon continue.
    const roue = (e as WheelEvent & { wheelDeltaY?: number }).wheelDeltaY ?? 0;
    const cote = (e as WheelEvent & { wheelDeltaX?: number }).wheelDeltaX ?? 0;
    const crantee = e.deltaMode !== 0 || (roue + cote !== 0 && roue % 120 === 0 && cote % 120 === 0);
    rouleau.rouler({ deltaX: e.deltaX, deltaY: e.deltaY, ctrlKey: e.ctrlKey, shiftKey: e.shiftKey, altKey: e.altKey, crantee }, lieu(e));
  }, { passive: false });

  return {
    position: () => position,
    prend,
    suivre() {
      const p = mode() === 'clavier' ? position : null;
      const { vue } = s.camera;
      const cle = `${p?.x},${p?.y},${s.version},${s.selection.version},${s.partie.version},${vue.cx},${vue.cy},${vue.echelle},${!!carte},${s.espaceTenue},${!!s.geste}`;
      if (cle === vu) return;
      vu = cle;
      const curseur = carte ? 'grabbing' : s.espaceTenue ? 'grab' : p ? s.survoler(p) : (s.survoler(null), '');
      const css = curseur === 'tourner' ? TOURNER : curseur;
      if (canvas.style.cursor !== css) canvas.style.cursor = css;
    },
  };
}
