import type { EntreeCatalogue } from '../../../catalogue/index';
import type { Peintre } from '../../../catalogue/peintre';
import { dessinerVignette } from '../../../catalogue/vignette';
import { indiquerSuite } from '../defilement';
import { peindreOuNeutre } from '../incidents';
import { bouton, h, presser } from '../dom';

/** Une étagère : des cartes illustrées qui défilent. On touche une carte pour la choisir, on la tire hors du tiroir pour poser. */
export interface Carte {
  cle: string;
  element: HTMLButtonElement;
  /** Dit si l'on a de quoi, sous le prix ; absent en Atelier. */
  etat?: HTMLElement;
}

/** Appelé quand une carte est tirée vers la carte du jeu. */
export type Extraire = (ev: PointerEvent, depart: { x: number; y: number }) => void;

export function carte(o: { cle: string; nom: string; sous?: string; cout?: string; dessin: HTMLElement; choisir(): void; tirer?: Extraire; /** À côté de la carte : le doigt est-il sorti du tiroir ? Dedans, il fait tourner les pages. */ sorti?(x: number): boolean }): Carte {
  const etat = o.cout === undefined ? null : h('span', 'dispo');
  const element = bouton('carte', () => {
    if (!tiree) o.choisir();
    tiree = false;
  }, o.dessin, h('b', '', o.nom), etat ? h('span', 'sous prix-carte', o.cout) : o.sous ? h('span', 'sous', o.sous) : null, etat);
  let depart: { x: number; y: number } | null = null;
  let tiree = false;
  element.addEventListener('pointerdown', (e) => {
    depart = { x: e.clientX, y: e.clientY };
    tiree = false;
  });
  const oublier = (): void => { depart = null; };
  element.addEventListener('pointercancel', oublier);
  element.addEventListener('pointerup', oublier);
  element.addEventListener('dragstart', (e) => e.preventDefault());
  element.addEventListener('pointermove', (e) => {
    if (!depart || !o.tirer) return;
    const [dx, dy] = [e.clientX - depart.x, e.clientY - depart.y];
    // Vers la carte du jeu : en haut en portrait, à gauche en paysage. L'autre sens fait défiler l'étagère.
    const couche = matchMedia('(orientation: landscape)').matches;
    const [vers, travers] = couche ? [-dx, dy] : [-dy, dx];
    if (couche && e.pointerType !== 'mouse' && o.sorti && !o.sorti(e.clientX)) return;
    if (vers < 10 || vers < Math.abs(travers)) return;
    const d = depart;
    depart = null;
    tiree = true;
    o.tirer(e, d);
  });
  return { cle: o.cle, element, ...(etat && { etat }) };
}

/** Dessin d'un élément du catalogue, peint quand il approche de l'écran. */
export function vignette(peintre: Peintre, e: EntreeCatalogue, modele = 0): HTMLCanvasElement {
  const c = h('canvas', 'vignette');
  c.setAttribute('aria-hidden', 'true');
  peintre.poser(c, (canevas, nuit) => peindreOuNeutre(canevas, `${e.nom}, modèle ${modele + 1}`, () => dessinerVignette(canevas, e, modele, nuit)), { nom: `${e.nom}, ${e.modeles[modele] ?? ''}`, cle: `${e.cle}/${modele}` });
  return c;
}

export const niveauDe = (e: EntreeCatalogue): string => (e.niveau === undefined ? '' : `Niveau ${e.niveau}`);

export function etagere(cartes: readonly Carte[]): HTMLElement {
  const e = h('div', 'etagere', ...cartes.map((c) => c.element));
  indiquerSuite(e);
  return e;
}

/** Plusieurs étagères sous des onglets. */
export function onglets(rayons: readonly { titre: string; cartes: () => readonly Carte[] }[]): { element: HTMLElement; choisir(i: number): void } {
  const pretes = new Map<number, HTMLElement>();
  const place = h('div', 'rayon');
  const boutons = rayons.map((r, i) => bouton('', () => choisir(i), r.titre));
  const barre = h('div', 'onglets', ...boutons);
  indiquerSuite(barre);
  let actif = boutons[0]!;
  // L'onglet ouvert reste au milieu, même si le tiroir change de largeur.
  const centrer = (): void => { barre.scrollLeft = actif.offsetLeft - (barre.clientWidth - actif.offsetWidth) / 2; };
  new ResizeObserver(centrer).observe(barre);
  function choisir(i: number): void {
    boutons.forEach((b, j) => presser(b, i === j));
    actif = boutons[i]!;
    centrer();
    let e = pretes.get(i);
    if (!e) pretes.set(i, (e = etagere(rayons[i]!.cartes())));
    place.replaceChildren(e);
  }
  choisir(0);
  return { element: h('div', 'avec-onglets', barre, place), choisir };
}
