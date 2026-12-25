import type { Peintre } from '../../catalogue/peintre';
import { bouton, h } from './dom';
import { insecables } from './mode';
import { type Cran, HAUTEUR } from './roulette';
import { imageRessource } from './royaume/images';
import type { Session } from './session';

/** Dessine la barre roulante d'Agir (`roulette.ts`) : la tête, les actions qui défilent, celle du milieu en grand. */
export function creerRouleau(s: Session, peintre: Peintre): { element: HTMLElement; suivre(): void } {
  const r = s.roulette;
  const titre = h('b', '');
  const sous = h('span', '');
  const liste = h('div', 'crans');
  liste.setAttribute('role', 'listbox');
  const fenetre = h('div', 'fenetre-crans', h('i', 'milieu'), liste);
  const curseur = h('i', 'curseur-crans');
  const element = h('div', 'roulette', h('p', 'tete-crans', titre, sous), fenetre, curseur);
  element.hidden = true;
  let vu = -1;
  let signature = '';
  let lignes: { b: HTMLButtonElement; nom: HTMLElement; detail: HTMLElement; part: HTMLElement; jauge: HTMLElement }[] = [];
  // Restée ouverte, elle se touche et se tire directement.
  let tire: { id: number; y: number; depuis: number; bouge: boolean } | null = null;
  fenetre.addEventListener('pointerdown', (e) => { tire = { id: e.pointerId, y: e.clientY, depuis: r.position, bouge: false }; });
  fenetre.addEventListener('pointermove', (e) => {
    if (tire?.id !== e.pointerId) return;
    if (!tire.bouge && Math.abs(e.clientY - tire.y) < 8) return;
    if (!tire.bouge) {
      tire.bouge = true;
      try { fenetre.setPointerCapture(e.pointerId); } catch { /* doigt déjà levé */ }
    }
    r.tirer(tire.depuis, e.clientY - tire.y);
  });
  let vientDeTirer = false;
  for (const nom of ['pointerup', 'pointercancel'] as const) fenetre.addEventListener(nom, () => {
    vientDeTirer = !!tire?.bouge;
    if (tire?.bouge) r.poserCran();
    tire = null;
  });
  element.addEventListener('wheel', (e) => {
    e.preventDefault();
    r.tourner(Math.sign(e.deltaY));
  }, { passive: false });
  element.addEventListener('contextmenu', (e) => e.preventDefault());

  const faire = (c: Cran): HTMLElement => {
    const nom = h('b', '');
    const detail = h('span', '');
    const part = h('i', '');
    const jauge = h('span', 'jauge-recolte', part);
    const b = bouton('cran', () => {
      if (vientDeTirer) return void (vientDeTirer = false);
      r.lancer(c.id);
    }, c.donne ? imageRessource(peintre, c.donne) : null, h('span', 'mots-cran', nom, detail, jauge));
    b.setAttribute('role', 'option');
    b.dataset.cran = c.id;
    lignes.push({ b, nom, detail, part, jauge });
    return b;
  };
  return {
    element,
    suivre() {
      if (r.version === vu) return;
      vu = r.version;
      element.hidden = !r.ouverte;
      if (!r.ouverte) {
        signature = '';
        return;
      }
      const { place, crans, index } = r;
      titre.textContent = r.titre;
      sous.textContent = insecables(r.dehors ? 'Lève le doigt : rien ne se fera.' : r.sous);
      const sig = crans.map((c) => `${c.id}|${c.donne ?? ''}`).join();
      if (sig !== signature) {
        signature = sig;
        peintre.oublier(liste);
        lignes = [];
        liste.replaceChildren(...crans.map(faire));
      }
      crans.forEach((c, i) => {
        const x = lignes[i]!;
        x.nom.textContent = c.nom;
        x.detail.textContent = insecables(c.detail);
        x.b.dataset.sorte = c.sorte;
        x.b.classList.toggle('vise', i === index);
        x.b.setAttribute('aria-selected', String(i === index));
        x.jauge.hidden = c.avancement === undefined || i !== index;
        x.part.style.width = `${Math.round((c.avancement ?? 0) * 100)}%`;
      });
      Object.assign(element.style, { left: `${place.x}px`, top: `${place.y}px`, width: `${place.l}px`, height: `${place.h}px` });
      element.classList.toggle('dehors', r.dehors);
      // La ligne visée s'arrête au milieu ; les autres, plus basses, défilent autour.
      liste.style.transform = `translateY(${place.autour * HAUTEUR.autre - r.position * HAUTEUR.autre}px)`;
      liste.style.transitionDuration = r.position === index ? '' : '0s';
      const part = 1 / crans.length;
      Object.assign(curseur.style, { height: `${part * 100 * 0.8}%`, top: `${(r.position * part + part * 0.1) * 100 * 0.8 + 18}%` });
      curseur.hidden = crans.length < 2;
    },
  };
}
