import { bouton, h } from './dom';
import { entrerDans } from './tenirClavier';

/** Petites fenêtres dessinées dans la page : jamais `alert`, `confirm` ni `prompt`, refusés dans un cadre isolé. */
export interface Choix {
  texte: string;
  valeur: string;
  principal?: boolean;
  danger?: boolean;
}

let fermerDessus: (() => void) | null = null;
/** Ce qu'Échap doit appeler pour fermer la fenêtre du dessus. */
export const fermerAvec = (f: (() => void) | null): void => { fermerDessus = f; };
/** Échap : referme la question ouverte, sauf si elle attend vraiment une réponse. Vrai s'il y en avait une. */
export function fermerDialogue(): boolean {
  if (!document.querySelector('.voile:not([hidden])')) return false;
  fermerDessus?.();
  return true;
}

/** Pose une question ; rend la valeur choisie, ou null si on ferme ou renonce (valeur vide). `saisie` : un champ de texte, rendu à la place de la valeur du bouton principal. */
export function demander(racine: HTMLElement, titre: string, texte: string, choix: readonly Choix[], o: { saisie?: string; longueur?: number; obligatoire?: boolean; colonne?: boolean } = {}): Promise<string | null> {
  return new Promise((repondre) => {
    const fermer = (v: string | null): void => {
      voile.remove();
      fermerDessus = null;
      repondre(v);
    };
    const champ = o.saisie === undefined ? null : h('input');
    if (champ) {
      Object.assign(champ, { type: 'text', value: o.saisie, maxLength: o.longueur ?? 40, autocomplete: 'off', enterKeyHint: 'done' });
      champ.setAttribute('aria-label', titre);
      champ.addEventListener('keydown', (t) => {
        if (t.key === 'Enter') fermer(champ.value);
        else if (t.key === 'Escape') fermer(null);
      });
    }
    const boite = h('div', 'dialogue', h('h2', '', titre), h('p', '', texte), champ,
      h('div', o.colonne ? 'choix colonne' : 'choix', ...choix.map((c) => bouton(c.principal ? 'principal' : c.danger ? 'danger' : '', () => fermer(champ && c.principal ? champ.value : c.valeur || null), c.texte))));
    boite.setAttribute('role', 'dialog');
    boite.setAttribute('aria-label', titre);
    const voile = h('div', 'voile', boite);
    if (!o.obligatoire) voile.addEventListener('click', (t) => t.target === voile && fermer(null));
    racine.append(voile);
    fermerDessus = o.obligatoire ? null : () => fermer(null);
    if (champ) champ.select();
    else entrerDans(boite, voile.querySelector<HTMLElement>('.principal'), true);
  });
}
