import type { Vec } from '../../rendu/contrat';
import { lieu } from './cadre';

/**
 * Reconnaissance des gestes : toucher, toucher long, glisser, deux doigts. Ne sait rien du jeu ni de la page ;
 * reçoit des positions de doigts (pixels CSS) et appelle un écouteur. `brancher` relie le tout à un élément.
 */

/** Au-delà, un doigt posé ne « touche » plus : il glisse (px). */
export const SEUIL_GLISSER = 8;
export const DUREE_LONG = 480;
const DUREE_DOUBLE = 320;
const ECART_DOUBLE = 34;

export interface DeuxDoigts {
  /** Milieu des deux doigts, et celui de l'image précédente. */
  centre: Vec;
  avant: Vec;
  /** Écart des doigts : rapport avec l'image précédente. */
  facteur: number;
  /** Angle parcouru depuis le début du geste (radians, sans saut). */
  angle: number;
}

export interface EcouteurGestes {
  /** Un premier doigt se pose : on ne sait pas encore ce qu'il fera. */
  poseDoigt?(p: Vec): void;
  toucher(p: Vec, o: { double: boolean }): void;
  /** Doigt resté posé sans bouger. Il peut ensuite glisser : `glisserDebut` reçoit alors `long`. */
  toucherLong(p: Vec): void;
  /** `depart` : où le doigt s'est posé. `suite` : il reste d'un geste à deux doigts. */
  glisserDebut(depart: Vec, p: Vec, o: { long: boolean; suite: boolean }): void;
  glisser(p: Vec): void;
  glisserFin(p: Vec): void;
  /** Le geste à un doigt s'arrête sans lever : un deuxième doigt arrive, ou le système reprend la main. */
  glisserCoupe(cause: 'deuxieme' | 'systeme' | 'abandon'): void;
  deuxDebut(centre: Vec, doigts: readonly Vec[]): void;
  deux(g: DeuxDoigts): void;
  deuxFin(): void;
}

type Phase = 'repos' | 'pose' | 'long' | 'glisse' | 'deux' | 'reste' | 'mort';

const normaliser = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

export class Gestes {
  private phase: Phase = 'repos';
  private readonly doigts = new Map<number, Vec>();
  private depart: Vec = { x: 0, y: 0 };
  private minuteur: ReturnType<typeof setTimeout> | null = null;
  private dernier: { p: Vec; t: number } | null = null;
  private paire = { centre: { x: 0, y: 0 }, ecart: 1, brut: 0, angle: 0 };

  constructor(
    private readonly e: EcouteurGestes,
    private readonly maintenant: () => number = () => performance.now(),
  ) {}

  /** Un geste est-il en cours ? */
  get actif(): boolean {
    return this.doigts.size > 0;
  }

  poser(id: number, x: number, y: number): void {
    // Au-delà de deux doigts, on ignore : une paume posée ne doit rien changer.
    if (this.doigts.size >= 2 && !this.doigts.has(id)) return;
    this.doigts.set(id, { x, y });
    if (this.doigts.size === 1) {
      this.phase = 'pose';
      this.depart = { x, y };
      this.e.poseDoigt?.({ x, y });
      this.attendreLong();
      return;
    }
    this.oublierLong();
    if (this.phase === 'glisse') this.e.glisserCoupe('deuxieme');
    this.phase = 'deux';
    this.dernier = null;
    this.mesurer(true);
    this.e.deuxDebut(this.paire.centre, [...this.doigts.values()].map((d) => ({ ...d })));
  }

  /** Reprend un doigt déjà en train de glisser ailleurs (un objet tiré hors d'un tiroir). */
  adopter(id: number, depart: Vec, p: Vec): void {
    this.interrompre();
    this.doigts.set(id, { ...p });
    this.depart = depart;
    this.phase = 'glisse';
    this.e.glisserDebut(depart, p, { long: false, suite: false });
    this.e.glisser(p);
  }

  bouger(id: number, x: number, y: number): void {
    const d = this.doigts.get(id);
    if (!d || (d.x === x && d.y === y)) return;
    d.x = x;
    d.y = y;
    const p = { x, y };
    if (this.phase === 'glisse') return this.e.glisser(p);
    if (this.phase === 'deux') {
      const avant = this.paire.centre;
      const ecart = this.paire.ecart;
      this.mesurer(false);
      return this.e.deux({ centre: this.paire.centre, avant, facteur: this.paire.ecart / ecart, angle: this.paire.angle });
    }
    if (this.phase !== 'pose' && this.phase !== 'long' && this.phase !== 'reste') return;
    if (Math.hypot(x - this.depart.x, y - this.depart.y) < SEUIL_GLISSER) return;
    const long = this.phase === 'long';
    const suite = this.phase === 'reste';
    this.oublierLong();
    this.phase = 'glisse';
    this.dernier = null;
    this.e.glisserDebut(this.depart, p, { long, suite });
    this.e.glisser(p);
  }

  lever(id: number, x?: number, y?: number): void {
    const d = this.doigts.get(id);
    if (!d) return;
    if (x !== undefined && y !== undefined) this.bouger(id, x, y);
    this.doigts.delete(id);
    this.oublierLong();
    const { phase } = this;
    if (phase === 'deux') {
      // L'autre doigt est encore posé : il pourra continuer à déplacer la carte, rien d'autre.
      this.phase = 'reste';
      this.depart = { ...[...this.doigts.values()][0]! };
      return this.e.deuxFin();
    }
    this.phase = 'repos';
    if (phase === 'glisse') return this.e.glisserFin(d);
    if (phase !== 'pose') return;
    const t = this.maintenant();
    const double = !!this.dernier && t - this.dernier.t < DUREE_DOUBLE && Math.hypot(d.x - this.dernier.p.x, d.y - this.dernier.p.y) < ECART_DOUBLE;
    this.dernier = double ? null : { p: { ...d }, t };
    this.e.toucher({ ...d }, { double });
  }

  /** Doigt repris par le système (`pointercancel`). */
  perdre(id: number): void {
    if (this.doigts.has(id)) this.interrompre();
  }

  /** Le joueur renonce (Échap) : rien n'est gardé. Faux si rien n'était en cours. */
  abandonner(): boolean {
    const { phase } = this;
    if (phase === 'glisse') {
      this.phase = 'mort';
      this.e.glisserCoupe('abandon');
    }
    const enCours = phase === 'glisse';
    if (enCours) this.interrompre();
    return enCours;
  }

  /** Coupe net tout geste : perte de focus, rotation de l'écran… Les doigts encore posés ne comptent plus. */
  interrompre(): void {
    const { phase } = this;
    this.doigts.clear();
    this.oublierLong();
    this.phase = 'repos';
    if (phase === 'glisse') this.e.glisserCoupe('systeme');
    if (phase === 'deux') this.e.deuxFin();
  }

  private attendreLong(): void {
    this.oublierLong();
    this.minuteur = setTimeout(() => {
      this.minuteur = null;
      if (this.phase !== 'pose') return;
      this.phase = 'long';
      this.dernier = null;
      this.e.toucherLong({ ...this.depart });
    }, DUREE_LONG);
  }

  private oublierLong(): void {
    if (this.minuteur) clearTimeout(this.minuteur);
    this.minuteur = null;
  }

  private mesurer(debut: boolean): void {
    const [a, b] = [...this.doigts.values()] as [Vec, Vec];
    const brut = Math.atan2(b.y - a.y, b.x - a.x);
    this.paire = {
      centre: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      ecart: Math.max(12, Math.hypot(b.x - a.x, b.y - a.y)),
      brut,
      angle: debut ? 0 : this.paire.angle + normaliser(brut - this.paire.brut),
    };
  }
}

/** Relie les événements `pointer*` d'un élément. Renvoie de quoi reprendre un doigt posé ailleurs. */
export function brancher(el: HTMLElement, gestes: Gestes, ignorer: (ev: PointerEvent) => boolean = () => false): { reprendre(ev: PointerEvent, depart: Vec): void } {
  const saisir = (ev: PointerEvent): void => {
    try {
      el.setPointerCapture(ev.pointerId);
    } catch {
      // Doigt déjà levé : `pointerup` suivra.
    }
  };
  el.addEventListener('pointerdown', (ev) => {
    if (ignorer(ev) || (ev.pointerType === 'mouse' && ev.button !== 0)) return;
    ev.preventDefault();
    saisir(ev);
    const p = lieu(ev);
    gestes.poser(ev.pointerId, p.x, p.y);
  });
  el.addEventListener('pointermove', (ev) => {
    const p = lieu(ev);
    gestes.bouger(ev.pointerId, p.x, p.y);
  });
  el.addEventListener('pointerup', (ev) => {
    const p = lieu(ev);
    gestes.lever(ev.pointerId, p.x, p.y);
  });
  el.addEventListener('pointercancel', (ev) => gestes.perdre(ev.pointerId));
  el.addEventListener('contextmenu', (ev) => ev.preventDefault());
  return {
    reprendre(ev, depart) {
      saisir(ev);
      gestes.adopter(ev.pointerId, lieu({ clientX: depart.x, clientY: depart.y }), lieu(ev));
    },
  };
}
