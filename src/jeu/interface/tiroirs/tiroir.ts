import { enBureau } from '../bureau';
import { indiquerSuite } from '../defilement';
import { bouton, h } from '../dom';
import { icone } from '../icones';

/** Un tiroir : monte du bas en portrait, vient du côté en paysage (feuille de style). Se referme d'un geste sur sa poignée. */
export interface Tiroir {
  element: HTMLElement;
  /** Montre ce contenu, ou referme. */
  montrer(contenu: { titre: string; corps: HTMLElement } | null, loupe?: boolean): void;
}

/** `chercher` : ce que fait la loupe, à côté de la croix ; elle ne paraît que si `montrer` la demande. */
export function creerTiroir(fermer: () => void, chercher: () => void): Tiroir {
  const titre = h('h2');
  const croix = bouton('fermer', fermer, icone('croix'));
  croix.setAttribute('aria-label', 'Fermer');
  const loupe = bouton('loupe', chercher, icone('loupe'));
  loupe.setAttribute('aria-label', 'Chercher');
  const tete = h('div', 'tete', h('span', 'prise'), titre, loupe, croix);
  const place = h('div', 'place');
  indiquerSuite(place);
  const element = h('section', 'tiroir', tete, place);
  element.hidden = true;

  let depart: { x: number; y: number } | null = null;
  tete.addEventListener('pointerdown', (e) => {
    // Sur ordinateur, le panneau est posé à côté de la colonne : il se ferme par sa croix, il ne se tire pas.
    if (enBureau() || (e.target as Element).closest('button')) return;
    depart = { x: e.clientX, y: e.clientY };
    try { tete.setPointerCapture(e.pointerId); } catch { /* doigt déjà levé */ }
  });
  const paysage = (): boolean => matchMedia('(orientation: landscape)').matches;
  const tire = (e: PointerEvent): number => (depart ? Math.max(0, paysage() ? e.clientX - depart.x : e.clientY - depart.y) : 0);
  tete.addEventListener('pointermove', (e) => {
    if (depart) element.style.transform = paysage() ? `translateX(${tire(e)}px)` : `translateY(${tire(e)}px)`;
  });
  tete.addEventListener('pointerup', (e) => {
    const d = tire(e);
    depart = null;
    element.style.transform = '';
    if (d > 36) fermer();
  });
  tete.addEventListener('pointercancel', () => {
    depart = null;
    element.style.transform = '';
  });

  return {
    element,
    montrer(contenu, avecLoupe = false) {
      element.hidden = !contenu;
      loupe.hidden = !avecLoupe;
      element.classList.toggle('cherchable', avecLoupe);
      if (!contenu) return;
      titre.textContent = contenu.titre;
      if (place.firstElementChild !== contenu.corps) {
        // Un tiroir gardé retrouve sa place de défilement.
        const ancien = place.firstElementChild;
        for (const x of ancien?.querySelectorAll<HTMLElement>('.etagere, .onglets') ?? []) x.dataset.gauche = `${x.scrollLeft},${x.scrollTop}`;
        place.replaceChildren(contenu.corps);
        for (const x of contenu.corps.querySelectorAll<HTMLElement>('.etagere, .onglets')) {
          const [g, t] = (x.dataset.gauche ?? '0,0').split(',').map(Number);
          x.scrollTo(g ?? 0, t ?? 0);
        }
      }
    },
  };
}
