import { lieuxDecouverts } from '../../modele';
import { bouton, h } from './dom';
import { icone } from './icones';
import type { Session } from './session';

/** Mini-carte : un petit dessin du pays, voilé là où l'on n'est pas allé. On touche un endroit pour s'y rendre. */

export interface MiniCarte {
  element: HTMLElement;
  /** À chaque image : redessine seulement ce qui a changé. */
  suivre(): void;
}

export function creerMiniCarte(s: Session, image: (cote: number) => HTMLCanvasElement | null, aller: (x: number, y: number) => void): MiniCarte {
  const canevas = h('canvas', 'pays');
  canevas.setAttribute('role', 'img');
  canevas.setAttribute('aria-label', 'Carte du pays : touche un endroit pour t’y rendre');
  const fermer = bouton('fermer', () => {
    s.miniCarte = false;
    s.version++;
  }, icone('croix'));
  fermer.setAttribute('aria-label', 'Fermer la mini-carte');
  const element = h('section', 'mini-carte', h('div', 'tete', h('h2', '', 'Ton pays'), fermer), canevas);
  element.setAttribute('aria-label', 'Mini-carte');
  element.hidden = true;
  canevas.addEventListener('click', (e) => {
    const r = canevas.getBoundingClientRect();
    const { largeur, hauteur } = s.partie.etat.terrain;
    aller(((e.clientX - r.left) / r.width) * largeur, ((e.clientY - r.top) / r.height) * hauteur);
  });

  let vue = '';
  /** Le pays vient du moteur, brouillard compris ; on y pose les lieux découverts et la vue du moment. */
  const dessiner = (cote: number, k: number): void => {
    const fond = image(cote);
    if (!fond) return;
    const { etat } = s.partie;
    canevas.width = canevas.height = cote;
    const x = canevas.getContext('2d')!;
    const e = cote / etat.terrain.largeur;
    x.drawImage(fond, 0, 0, cote, cote);
    for (const l of lieuxDecouverts(etat)) {
      x.beginPath();
      x.arc(l.x * e, l.y * e, 3.4 * k, 0, 7);
      x.fillStyle = '#fff3d2';
      x.fill();
      x.lineWidth = 1.4 * k;
      x.strokeStyle = '#2a1a16';
      x.stroke();
    }
    // Ce que montre l'écran en ce moment ; jamais plus petit qu'un repère lisible.
    const { camera } = s;
    const z = camera.zone;
    const [a, b] = [camera.versMonde({ x: z.x0, y: z.y0 }), camera.versMonde({ x: z.x1, y: z.y1 })];
    const [l, t] = [Math.max(8 * k, (b.x - a.x) * e), Math.max(8 * k, (b.y - a.y) * e)];
    const [gx, gy] = [((a.x + b.x) / 2) * e - l / 2, ((a.y + b.y) / 2) * e - t / 2];
    for (const [ep, c2] of [[3.4, 'rgb(26 16 18 / 0.7)'], [1.6, '#fff3d2']] as const) {
      x.lineWidth = ep * k;
      x.strokeStyle = c2;
      x.strokeRect(gx, gy, l, t);
    }
  };
  return {
    element,
    suivre() {
      element.hidden = !s.miniCarte || !!s.ecriture;
      if (element.hidden) return;
      const k = Math.min(2, devicePixelRatio || 1);
      const cote = Math.round(canevas.clientWidth * k);
      const { vue: v, zone: z } = s.camera;
      const cle = [cote, v.cx.toFixed(1), v.cy.toFixed(1), v.echelle.toFixed(2), z.x1, z.y1, s.partie.version].join();
      if (!cote || cle === vue) return;
      vue = cle;
      dessiner(cote, k);
    },
  };
}
