import { enBureau } from '../bureau';
import { bouton, h } from '../dom';
import { entrerDans, revenirA } from '../tenirClavier';

/** La bulle des boutons du bas : les pages d'une rubrique, posées au-dessus de son bouton (à sa gauche quand la barre est sur le côté). Rien ne change tant qu'on n'a pas choisi. */

export interface EntreeBulle {
  cle: string;
  nom: string;
  dessin: Element;
  /** La page où l'on est. */
  ici?: boolean;
  /** Pourquoi un point rouge ; absent ou vide : pas de point. */
  raison?: string;
  /** Absent : pas encore dans le jeu, en gris. */
  aller?(): void;
}
export interface Bulle {
  /** À mettre dans la page, l'un après l'autre. */
  readonly elements: readonly HTMLElement[];
  readonly ouverte: boolean;
  /** Sur ce bouton ; le même encore : elle se referme. `rendre` : à qui revient le clavier, si ce n'est pas lui qui l'a ouverte. */
  basculer(b: HTMLButtonElement, nom: string, entrees: readonly EntreeBulle[], rendre?: () => HTMLElement | undefined): void;
  /** Faux si elle l'était déjà. `rendre` : le clavier revient à ce qui l'avait ouverte. */
  fermer(rendre?: boolean): boolean;
}
/** Entre la bulle et le bouton : la place de la pointe. */
const ECART = 10;
const BORD = 8;

export function creerBulle(hote: () => HTMLElement): Bulle {
  let sur: HTMLButtonElement | null = null;
  let origine: (() => HTMLElement | undefined) | undefined;
  /** Par-dessus la page, sans se voir : toucher à côté referme la bulle, et rien d'autre. */
  const voile = h('div', 'voile-bulle');
  voile.hidden = true;
  const pointe = h('i', 'pointe-bulle');
  const boite = h('div', 'bulle-r');
  boite.hidden = true;
  boite.setAttribute('role', 'menu');

  const fermer = (rendre = false): boolean => {
    if (!sur) return false;
    const b = sur;
    sur = null;
    if (b.getAttribute('aria-haspopup')) b.setAttribute('aria-expanded', 'false');
    voile.hidden = boite.hidden = true;
    boite.replaceChildren();
    if (rendre) revenirA(origine?.() ?? b);
    return true;
  };
  function placer(): void {
    if (!sur) return;
    const [q, z] = [hote().getBoundingClientRect(), sur.getBoundingClientRect()];
    // Le panneau de l'ordinateur a un bord : on se place en dedans.
    const r = { left: q.left + hote().clientLeft, top: q.top + hote().clientTop, width: q.width, height: q.height };
    const [l, haut] = [boite.offsetWidth, boite.offsetHeight];
    const borner = (v: number, max: number): number => Math.max(BORD, Math.min(max - BORD, v));
    const [cx, cy] = [z.left - r.left + z.width / 2, z.top - r.top + z.height / 2];
    // Comme les styles : la barre est sur le côté dès que l'écran est plus large que haut.
    const cote = !enBureau() && r.width > r.height;
    // Sur ordinateur, les rubriques sont en haut du panneau : la bulle s'ouvre dessous.
    const dessous = enBureau();
    boite.classList.toggle('dessous', dessous);
    const x = cote ? z.left - r.left - l - ECART : borner(cx - l / 2, r.width - l);
    const y = cote ? borner(cy - haut / 2, r.height - haut) : dessous ? z.bottom - r.top + ECART : z.top - r.top - haut - ECART;
    boite.style.left = `${x}px`;
    boite.style.top = `${y}px`;
    pointe.style.left = `${cote ? l - 8 : cx - x - 7}px`;
    pointe.style.top = `${cote ? cy - y - 7 : dessous ? -8 : haut - 8}px`;
  }
  voile.addEventListener('click', () => fermer(true));
  boite.addEventListener('keydown', (e) => {
    const l = [...boite.querySelectorAll<HTMLButtonElement>('button')].filter((b) => !b.disabled);
    const i = l.indexOf(document.activeElement as HTMLButtonElement);
    const vers = { ArrowDown: i + 1, ArrowUp: i < 0 ? -1 : i - 1, Home: 0, End: -1 }[e.key];
    if (vers === undefined) return;
    e.preventDefault();
    e.stopPropagation();
    l.at(vers % l.length)?.focus({ preventScroll: true });
  });
  addEventListener('resize', () => fermer());

  return {
    elements: [voile, boite],
    get ouverte() { return !!sur; },
    fermer,
    basculer(b, nom, entrees, rendre) {
      if (sur === b) return void fermer(true);
      fermer();
      sur = b;
      origine = rendre;
      if (b.getAttribute('aria-haspopup')) b.setAttribute('aria-expanded', 'true');
      const lignes = entrees.map((x) => {
        const e = bouton('', () => { fermer(true); x.aller?.(); }, x.dessin, h('span', '', x.nom), x.raison ? h('i', 'point-r') : null);
        e.dataset.cle = x.cle;
        e.disabled = !x.aller;
        e.setAttribute('role', 'menuitem');
        if (x.raison) e.setAttribute('aria-label', `${x.nom}. ${x.raison}`);
        if (x.ici) e.setAttribute('aria-current', 'page');
        return e;
      });
      boite.setAttribute('aria-label', nom);
      boite.replaceChildren(pointe, ...lignes);
      voile.hidden = boite.hidden = false;
      placer();
      entrerDans(boite, lignes.find((_, i) => entrees[i]!.ici) ?? lignes[0]);
    },
  };
}
