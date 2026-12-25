import type { Peintre } from '../../catalogue/peintre';
import { bouton, h } from './dom';
import { icone } from './icones';
import { insecables } from './mode';
import { type Cran, LIGNE } from './roulette';
import { imageRessource } from './royaume/images';
import type { Session } from './session';

/** Dessine le petit menu d'Agir (`roulette.ts`) : un titre mince, puis une ligne par action, son icône à gauche. */
export function creerRouleau(s: Session, peintre: Peintre): { element: HTMLElement; suivre(): void } {
  const r = s.roulette;
  const titre = h('b', '');
  const sous = h('span', '');
  const tete = h('p', 'tete-crans', titre, sous);
  const liste = h('div', 'crans');
  liste.setAttribute('role', 'menu');
  const fenetre = h('div', 'fenetre-crans', liste);
  const curseur = h('i', 'curseur-crans');
  const element = h('div', 'roulette', tete, fenetre, curseur);
  element.hidden = true;
  const crayon = h('canvas').getContext('2d');
  if (crayon) r.mesurer = (texte, petit) => {
    crayon.font = `${petit ? '400 12px' : '600 15px'} ${getComputedStyle(element).fontFamily || 'sans-serif'}`;
    return crayon.measureText(texte).width;
  };
  let vu = -1;
  let signature = '';
  /** Les lignes viennent de changer sous le doigt : ce toucher-là visait l'ancienne. */
  let changee = -Infinity;
  let lignes: { b: HTMLButtonElement; nom: HTMLElement; detail: HTMLElement; part: HTMLElement; jauge: HTMLElement }[] = [];
  // Trop long et resté ouvert, il se tire directement.
  let tire: { id: number; y: number; depuis: number; bouge: boolean } | null = null;
  fenetre.addEventListener('pointerdown', (e) => { tire = { id: e.pointerId, y: e.clientY, depuis: r.defil, bouge: false }; });
  fenetre.addEventListener('pointermove', (e) => {
    if (tire?.id !== e.pointerId || (!tire.bouge && Math.abs(e.clientY - tire.y) < 8)) return;
    if (!tire.bouge) {
      tire.bouge = true;
      try { fenetre.setPointerCapture(e.pointerId); } catch { /* doigt déjà levé */ }
    }
    r.tirer(tire.depuis, e.clientY - tire.y);
  });
  let vientDeTirer = false;
  for (const nom of ['pointerup', 'pointercancel'] as const) fenetre.addEventListener(nom, () => {
    vientDeTirer = !!tire?.bouge && r.crans.length > r.place.lignes;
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
      if (performance.now() - changee > 350) r.lancer(c.id);
    }, c.donne ? imageRessource(peintre, c.donne) : icone(c.icone), h('span', 'mots-cran', nom, detail), jauge);
    b.setAttribute('role', 'menuitem');
    b.dataset.cran = c.id;
    // La souris vise en passant.
    b.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && r.visee?.id !== c.id) r.viserId(c.id); });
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
      sous.textContent = insecables(r.sous);
      tete.style.height = `${place.tete}px`;
      const sig = crans.map((c) => `${c.id}|${c.donne ?? ''}`).join();
      if (sig !== signature) {
        if (signature) changee = performance.now();
        signature = sig;
        peintre.oublier(liste);
        lignes = [];
        liste.replaceChildren(...crans.map(faire));
      }
      crans.forEach((c, i) => {
        const x = lignes[i]!;
        x.nom.textContent = c.nom;
        x.detail.textContent = insecables(c.detail);
        // L'effet se lit sur la ligne visée ; un refus dit toujours pourquoi.
        x.detail.hidden = !c.detail || (i !== index && c.sorte !== 'refusee');
        x.b.dataset.sorte = c.sorte;
        x.b.classList.toggle('vise', i === index);
        x.jauge.hidden = c.avancement === undefined;
        x.part.style.width = `${Math.round((c.avancement ?? 0) * 100)}%`;
      });
      Object.assign(element.style, { left: `${place.x}px`, top: `${place.y}px`, width: `${place.l}px`, height: `${place.h}px` });
      element.classList.toggle('dehors', r.dehors);
      liste.style.transform = `translateY(${-r.defil}px)`;
      const total = crans.length * LIGNE;
      const vue = place.lignes * LIGNE;
      curseur.hidden = total <= vue;
      Object.assign(curseur.style, { height: `${(vue * vue) / total - 6}px`, top: `${place.tete + 3 + (r.defil * vue) / total}px` });
    },
  };
}
