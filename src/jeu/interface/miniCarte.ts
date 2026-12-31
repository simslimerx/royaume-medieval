import { lieuxDecouverts } from '../../modele';
import { bouton, boutonIcone, h } from './dom';
import { icone } from './icones';
import { indiquerSuite } from './defilement';
import { decouvertes } from './nature';
import { marquer } from './pastilles';
import type { Session } from './session';
import type { Contenu } from './tiroirs/contenus';

/** Le tiroir Carte : un petit dessin du pays, voilé là où l'on n'est pas allé, le retour chez soi et les lieux trouvés. */

export interface MiniCarte extends Contenu {
  /** À chaque image : redessine seulement ce qui a changé. */
  suivre(): void;
}

type Boite = { x0: number; y0: number; x1: number; y1: number };

export function creerMiniCarte(s: Session, nom: string | null, image: (cote: number) => HTMLCanvasElement | null, o: { aller(b: Boite): void; maison(): void }): MiniCarte {
  const canevas = h('canvas', 'pays');
  canevas.setAttribute('role', 'img');
  canevas.setAttribute('aria-label', 'Carte du pays : touche un endroit pour le voir');
  const liste = h('div', 'liste');
  const corps = h('div', 'carte-pays', canevas, h('div', 'cote', marquer(boutonIcone('', 'maison', 'Maison', o.maison), 'cadrer.terrain', 'Revenir à la maison'), liste));
  // Debout, la liste défile ; couché, c'est tout le panneau.
  for (const el of [liste, corps]) indiquerSuite(el);
  canevas.addEventListener('click', (e) => {
    const r = canevas.getBoundingClientRect();
    const { largeur, hauteur } = s.partie.etat.terrain;
    const [x, y] = [((e.clientX - r.left) / r.width) * largeur, ((e.clientY - r.top) / r.height) * hauteur];
    o.aller({ x0: x - 12, y0: y - 12, x1: x + 12, y1: y + 12 });
  });

  let vue = '';
  /** La brume se lève pendant qu'on marche : elle change de référence, et la petite carte avec elle. */
  let brume: unknown;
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
    // Le personnage du joueur : rouge et or, comme son chapeau et son aura.
    const lui = s.promeneur.ou();
    if (lui) for (const [r, c2] of [[6.6, '#2a1a16'], [5.4, '#f0c04a'], [3.4, '#b3261c']] as const) {
      x.beginPath();
      x.arc(lui.x * e, lui.y * e, r * k, 0, 7);
      x.fillStyle = c2;
      x.fill();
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
  let sig = '?';
  return {
    titre: nom ?? 'Ton pays',
    corps,
    rafraichir() {
      const lieux = decouvertes(s.partie.etat);
      const neuve = lieux.map((l) => l.id + l.ou).join();
      if (neuve === sig) return;
      sig = neuve;
      liste.replaceChildren(...(lieux.length
        ? lieux.map((l) => bouton('ligne-lieu', () => o.aller({ x0: l.x - l.rayon, y0: l.y - l.rayon, x1: l.x + l.rayon, y1: l.y + l.rayon }), icone('lieux'), h('b', '', l.nom), h('span', 'sous', l.ou)))
        : [h('p', 'sous', 'Aucun lieu trouvé pour l’instant. Agrandis ton terrain : le brouillard recule.')]));
    },
    suivre() {
      if (s.tiroir !== 'carte') return;
      const k = Math.min(2, devicePixelRatio || 1);
      const cote = Math.round(canevas.clientWidth * k);
      const { vue: v, zone: z } = s.camera;
      // En marche, on ne redessine que s'il a bougé d'un point de cette petite image.
      const lui = s.promeneur.ou();
      const pas = cote / s.partie.etat.terrain.largeur;
      const cle = [lui && Math.round(lui.x * pas), lui && Math.round(lui.y * pas), cote, v.cx.toFixed(1), v.cy.toFixed(1), v.echelle.toFixed(2), z.x1, z.y1, s.partie.version].join();
      const decouvert = s.partie.etat.carte?.decouvert;
      if (!cote || (cle === vue && decouvert === brume)) return;
      [vue, brume] = [cle, decouvert];
      dessiner(cote, k);
    },
  };
}
