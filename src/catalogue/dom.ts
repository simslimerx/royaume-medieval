type Enfant = Node | string | null | undefined | false;

/** Crée un élément, sa classe et son contenu ; les enfants vides sont ignorés. */
export function h<K extends keyof HTMLElementTagNameMap>(balise: K, classe = '', ...enfants: Enfant[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(balise);
  if (classe) e.className = classe;
  e.append(...enfants.filter((x): x is Node | string => !!x));
  return e;
}

export function lien(href: string, classe: string, ...enfants: Enfant[]): HTMLAnchorElement {
  const a = h('a', classe, ...enfants);
  a.href = href;
  return a;
}

/** Vers une autre page du projet : toujours un nouvel onglet, car dans un cadre isolé elle s'ouvrirait dans le cadre et resterait vide. */
export function lienPage(adresse: string, classe: string, ...enfants: Enfant[]): HTMLAnchorElement {
  const a = lien(adresse, classe, ...enfants);
  a.target = '_blank';
  a.rel = 'noopener';
  return a;
}

export function bouton(classe: string, action: () => void, ...enfants: Enfant[]): HTMLButtonElement {
  const b = h('button', classe, ...enfants);
  b.type = 'button';
  b.addEventListener('click', action);
  return b;
}

/** Petites icônes d'interface, tracées. */
const TRACES = { retour: 'M15 5l-7 7 7 7', suite: 'M9 5l7 7-7 7', croix: 'M6 6l12 12M18 6L6 18', loupe: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5L21 21', fleche: 'M4 12h15M13 6l6 6-6 6', travail: 'M12 4l8 8-3 3-8-8zM12 10l-8 8 2 2 8-8' };
export function icone(nom: keyof typeof TRACES): SVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const s = document.createElementNS(ns, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(ns, 'path');
  p.setAttribute('d', TRACES[nom]);
  s.append(p);
  return s;
}

export const pluriel = (n: number, mot: string): string => `${n} ${mot}${n > 1 ? 's' : ''}`;
