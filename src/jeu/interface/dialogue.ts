import { bouton, h } from './dom';

/** Petites fenêtres dessinées dans la page : jamais `alert`, `confirm` ni `prompt`, refusés dans un cadre isolé. */
export interface Choix {
  texte: string;
  valeur: string;
  principal?: boolean;
}

/** Pose une question ; rend la valeur choisie, ou null si on ferme. `saisie` : un champ de texte, rendu à la place de la valeur du bouton principal. */
export function demander(racine: HTMLElement, titre: string, texte: string, choix: readonly Choix[], o: { saisie?: string; obligatoire?: boolean } = {}): Promise<string | null> {
  return new Promise((repondre) => {
    const fermer = (v: string | null): void => {
      voile.remove();
      repondre(v);
    };
    const champ = o.saisie === undefined ? null : h('input');
    if (champ) {
      Object.assign(champ, { type: 'text', value: o.saisie, maxLength: 40, autocomplete: 'off', enterKeyHint: 'done' });
      champ.setAttribute('aria-label', titre);
      champ.addEventListener('keydown', (t) => t.key === 'Enter' && fermer(champ.value));
    }
    const boite = h('div', 'dialogue', h('h2', '', titre), h('p', '', texte), champ,
      h('div', 'choix', ...choix.map((c) => bouton(c.principal ? 'principal' : '', () => fermer(champ && c.principal ? champ.value : c.valeur), c.texte))));
    boite.setAttribute('role', 'dialog');
    boite.setAttribute('aria-label', titre);
    const voile = h('div', 'voile', boite);
    if (!o.obligatoire) voile.addEventListener('click', (t) => t.target === voile && fermer(null));
    racine.append(voile);
    champ?.select();
  });
}
