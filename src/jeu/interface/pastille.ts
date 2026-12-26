import { bouton, h } from './dom';
import { marquer } from './pastilles';
import type { Session } from './session';

/** La petite carte ronde, au coin de l'écran : les environs du personnage. La toucher ouvre la grande carte du pays. */
export interface Pastille {
  element: HTMLButtonElement;
  /** À chaque image : ne redessine que si quelque chose a bougé, et pas plus de deux fois par seconde. */
  suivre(maintenant: number): void;
}

/** Côté du dessin du pays demandé au moteur (px) : assez fin pour en montrer un morceau. */
const COTE_PAYS = 256;
/** Largeur de pays montrée : cette part, et au moins tant de mètres. */
const PART = 0.4;
const MINI_M = 130;
const PAUSE = 500;

export function creerPastille(s: Session, image: (cote: number) => HTMLCanvasElement | null, ouvrir: () => void): Pastille {
  const canevas = h('canvas', '');
  const element = marquer(bouton('petite-carte', ouvrir, canevas), 'carte', 'Carte du pays');
  element.setAttribute('aria-label', 'Ouvrir la carte du pays');
  let vue = '';
  let brume: unknown;
  let prochain = 0;
  return {
    element,
    suivre(maintenant) {
      if (element.hidden || maintenant < prochain) return;
      prochain = maintenant + PAUSE;
      const cote = Math.round(canevas.clientWidth * Math.min(2, devicePixelRatio || 1));
      if (!cote) return;
      const { etat } = s.partie;
      const { largeur } = etat.terrain;
      const { cx, cy } = s.camera.vue;
      const lui = s.promeneur.ou();
      const c = lui ?? { x: cx, y: cy };
      const montre = Math.min(largeur, Math.max(MINI_M, largeur * PART));
      const e = cote / montre;
      const cle = [Math.round(c.x * e), Math.round(c.y * e), cote, s.partie.version].join();
      const decouvert = etat.carte?.decouvert;
      if (cle === vue && decouvert === brume) return;
      const fond = image(COTE_PAYS);
      if (!fond) return;
      [vue, brume] = [cle, decouvert];
      canevas.width = canevas.height = cote;
      const x = canevas.getContext('2d')!;
      x.fillStyle = '#2c3a40';
      x.fillRect(0, 0, cote, cote);
      const grand = largeur * e;
      x.imageSmoothingQuality = 'high';
      x.drawImage(fond, cote / 2 - c.x * e, cote / 2 - c.y * e, grand, grand);
      // Le personnage, au milieu : rouge et or, comme sur la grande carte.
      const k = cote / 64;
      for (const [r, teinte] of lui ? ([[6, '#2a1a16'], [4.900, '#f0c04a'], [3, '#b3261c']] as const) : []) {
        x.beginPath();
        x.arc(cote / 2, cote / 2, r * k, 0, 7);
        x.fillStyle = teinte;
        x.fill();
      }
    },
  };
}
