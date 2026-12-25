import { Chronometre } from '../moteur/diagnostic';
import type { MoteurJeu } from '../moteur';
import { bouton, h } from './dom';
import type { Session } from './session';

/** Mesure de la fluidité, à la demande : images par seconde pendant les gestes, et pire image des cinq dernières secondes. */

const CLE = 'royaume-fluidite';
/** Un geste compte encore un peu après le lever du doigt : la carte glisse, le dessin se termine (ms). */
const SUITE = 300;
const MEMOIRE = 5000;

let active: boolean | null = null;
export function mesureFluidite(): boolean {
  if (active !== null) return active;
  try {
    active = localStorage.getItem(CLE) !== 'non';
  } catch {
    active = true;
  }
  return active;
}
function retenir(v: boolean): void {
  active = v;
  try {
    localStorage.setItem(CLE, v ? 'oui' : 'non');
  } catch {
    // Vaut au moins pour cette visite.
  }
}

/** Un mot pour qui ne lit pas les chiffres. 60 images par seconde : une toutes les 17 ms. */
export function motFluidite(ips: number, pire: number): 'Fluide' | 'Correct' | 'Saccadé' {
  return ips >= 50 && pire <= 70 ? 'Fluide' : ips >= 30 && pire <= 150 ? 'Correct' : 'Saccadé';
}

/** Suit les images et ne retient que celles des gestes. Sans écran : se teste seul. */
export class SuiviFluidite {
  private chrono = new Chronometre();
  private avant = 0;
  private finGeste = -Infinity;
  private readonly images: { t: number; ecart: number }[] = [];
  /** Dernier débit mesuré pendant un geste ; null tant qu'il n'y en a pas eu. */
  ips: number | null = null;

  /** À chaque image. `enGeste` : le doigt agit, ou la carte bouge. */
  image(t: number, enGeste: boolean): void {
    const ecart = this.avant ? t - this.avant : 0;
    this.avant = t;
    const neuf = t - this.finGeste > SUITE;
    if (enGeste) {
      // Un nouveau geste : le repos d'avant ne doit pas embellir la mesure.
      if (neuf) this.chrono = new Chronometre();
      this.finGeste = t;
    } else if (neuf) return;
    this.chrono.debut(t);
    if (ecart > 0 && ecart <= 1000) this.images.push({ t, ecart });
    const { ips } = this.chrono.lire(t);
    if (ips) this.ips = ips;
  }
  /** Image la plus lente des cinq dernières secondes, en ms. */
  pire(t: number): number {
    while (this.images.length && t - this.images[0]!.t > MEMOIRE) this.images.shift();
    return this.images.reduce((m, x) => Math.max(m, x.ecart), 0);
  }
}

export interface Fluidite {
  element: HTMLElement;
  suivre(t: number): void;
  /** Allume ou éteint la mesure ; rend le nouvel état. */
  basculer(): boolean;
}

export function creerFluidite(s: Session, moteur: MoteurJeu): Fluidite {
  const [mot, detail] = [h('b'), h('span')];
  /** Réduite à « 60 i/s », sa couleur dit l'état ; un toucher montre le détail. */
  let ouverte = false;
  const element = bouton('fluidite', () => {
    ouverte = !ouverte;
    detail.hidden = !ouverte;
    element.setAttribute('aria-expanded', String(ouverte));
  }, h('span', 'pastille-fluidite', mot, detail));
  detail.hidden = true;
  element.setAttribute('aria-label', 'Fluidité : voir le détail');
  let suivi = new SuiviFluidite();
  let vue = '';
  let prochain = 0;
  element.hidden = !mesureFluidite();
  return {
    element,
    basculer() {
      retenir(!mesureFluidite());
      suivi = new SuiviFluidite();
      prochain = 0;
      element.hidden = !mesureFluidite();
      return mesureFluidite();
    },
    suivre(t) {
      if (element.hidden) return;
      const { cx, cy, echelle } = s.camera.vue;
      const ici = `${cx},${cy},${echelle}`;
      suivi.image(t, !!s.geste || (vue !== '' && ici !== vue));
      vue = ici;
      if (t < prochain) return;
      prochain = t + 250;
      const { ips } = suivi;
      if (ips === null) {
        mot.textContent = '– i/s';
        detail.textContent = 'Bouge la carte pour mesurer';
        return;
      }
      const pire = suivi.pire(t);
      // Le moteur baisse la finesse du dessin quand l'appareil peine : le dire évite de croire l'image nette ET rapide.
      const finesse = Math.round((100 * moteur.diagnostic().densite) / Math.min(2, devicePixelRatio || 1));
      element.dataset.mot = motFluidite(ips, pire);
      mot.textContent = `${Math.round(ips)} i/s`;
      detail.textContent = `${element.dataset.mot} · pire ${pire ? `${Math.round(pire)} ms` : '–'}${finesse < 99 ? ` · finesse ${finesse} %` : ''}`;
    },
  };
}
