import { bouton, h } from './dom';

/** Une rangée qui se replie, hors de Royaume (le Menu, l'Aide) : même habit que `std.rangees`, mais ses éléments restent les mêmes, dépliés ou non. */
export interface Depliant {
  /** La rangée, puis ce qu'elle ouvre : à mettre l'une après l'autre dans un cadre `rangees-r`. */
  elements: readonly [HTMLButtonElement, HTMLElement];
  readonly ouvert: boolean;
  ouvrir(oui: boolean): void;
  /** À droite : « 8 », « Éteinte ». */
  droite(texte: string): void;
}
/** `dedans` n'est appelé qu'à la première ouverture. */
export function creerDepliant(o: { titre: string; droite?: string; dessin?: SVGElement; dedans(): readonly HTMLElement[] }): Depliant {
  const droite = h('span', '', o.droite ?? '');
  const corps = h('div', 'dedans-std');
  corps.hidden = true;
  let rempli = false;
  const ouvrir = (oui: boolean): void => {
    if (oui && !rempli) {
      rempli = true;
      corps.append(...o.dedans());
    }
    corps.hidden = !oui;
    b.setAttribute('aria-expanded', String(oui));
  };
  const b = bouton('rangee-r', () => ouvrir(!!corps.hidden), o.dessin ?? null, h('b', '', o.titre), droite);
  b.setAttribute('aria-expanded', 'false');
  return { elements: [b, corps], get ouvert() { return !corps.hidden; }, ouvrir, droite: (texte) => { if (droite.textContent !== texte) droite.textContent = texte; } };
}
