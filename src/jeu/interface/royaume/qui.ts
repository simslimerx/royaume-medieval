import { bouton, h } from '../dom';
import { icone } from '../icones';
import type { Outils } from './outils';
import { insecables } from '../mode';
import { type Dit, dire } from './standard';

/** Ce que partagent les pages de la rubrique Gens : une ligne par personne qui ouvre sa fiche dessous, la rangée de boutons d'une fiche, un nom à écrire, le haut d'une page intérieure. Styles : `gens.css`. */

export interface LigneQui {
  /** Le groupe de plis : une seule fiche ouverte à la fois. */
  groupe: string;
  id: string;
  dessin: Element | null;
  nom: string;
  sous: Dit;
  /** Un chiffre à droite, aligné d'une ligne à l'autre : « Libre 81 % ». */
  droite?: string;
  mal?: boolean;
  /** Une pastille rouge à côté du nom ; ce qu'elle dit, pour la voix. */
  pastille?: string;
  fiche(): readonly (HTMLElement | null)[];
}
export interface Qui {
  /** La ligne, et sa fiche si elle est ouverte. */
  ligne(l: LigneQui): HTMLElement[];
  /** Une rangée de petits boutons, de même largeur. */
  gestes(...b: (HTMLElement | null)[]): HTMLElement;
  /** Salaire, Dort… : le mot à gauche, sa valeur à droite ; en rouge si `mal`. */
  faits(l: readonly (readonly [mot: string, valeur: string, mal?: boolean] | null)[]): HTMLElement;
  /** Le haut d'une page intérieure : une flèche et son nom ramènent à la liste. */
  dedans(o: { cle: string; titre: string; dit: string; retour(): void }, ...corps: (HTMLElement | null)[]): HTMLElement;
  /** Un nom à écrire, « Au hasard » s'il y en a, « Garder ». `invite` : dans le champ vide ; `avis` : ce que le jeu dit de ce que l'on écrit. */
  nommer(o: { cle: string; dit: string; actuel: string; max: number; invite?: string; hasard?(): string; avis?(v: string): string; garder(v: string): void }): HTMLElement;
  /** Oublie ce qui était tapé sans être gardé. */
  oublier(): void;
  /** Redessine après `faire` sans que ce qu'on touche ne bouge sous le doigt : une fiche se referme parfois au-dessus. */
  surPlace(cle: string, faire: () => void): void;
  /** Amène cette ligne sous les yeux, une fois la page dessinée. */
  amener(cle: string): void;
}

const trouver = (cle: string): HTMLElement | undefined => [...(document.querySelectorAll?.<HTMLElement>('.royaume [data-cle]') ?? [])].find((x) => x.dataset.cle === cle);

export function creerQui(o: Outils): Qui {
  const { std } = o;
  /** Ce qui est tapé dans un champ, tant qu'on n'a pas gardé. */
  const saisies = new Map<string, string>();
  const surPlace = (cle: string, faire: () => void): void => {
    const avant = trouver(cle)?.getBoundingClientRect().top;
    faire();
    o.peindre();
    const apres = trouver(cle);
    const page = apres?.closest('.contenu');
    if (page && avant !== undefined) page.scrollTop += apres!.getBoundingClientRect().top - avant;
  };
  return {
    surPlace,
    ligne(l) {
      const la = std.plis.choisi(l.groupe) === l.id;
      const cle = `${l.groupe}/${l.id}`;
      const b = bouton(`rangee-r qui-std${l.mal ? ' mal-r' : ''}`, () => surPlace(cle, () => std.plis.choisir(l.groupe, l.id)), l.dessin, h('span', '', h('b', '', l.nom, l.pastille ? h('i', 'rouge-std') : null, l.pastille ? h('span', 'voix-r', ` ${l.pastille}`) : null), h('em', '', ...dire(l.sous))), l.droite === undefined ? null : h('strong', 'part-std', l.droite));
      b.dataset.cle = cle;
      b.setAttribute('aria-expanded', String(la));
      return [b, ...(la ? [h('div', 'fiche-std', ...l.fiche())] : [])];
    },
    gestes: (...b) => h('div', 'gestes-std', ...b),
    faits: (l) => h('dl', 'faits-std', ...l.flatMap((x) => (x ? [h('dt', '', x[0]), h('dd', x[2] ? 'manque-r' : '', x[1])] : []))),
    dedans(p, ...corps) {
      const b = bouton('retour-r', p.retour, icone('retour'), h('span', '', p.titre));
      b.dataset.cle = p.cle;
      b.setAttribute('aria-label', p.dit);
      return std.page('ecran-r gens-r', b, ...corps);
    },
    nommer(p) {
      const champ = h('input', 'nom-r');
      Object.assign(champ, { type: 'text', value: saisies.get(p.cle) ?? p.actuel, maxLength: p.max, autocomplete: 'off', enterKeyHint: 'done' });
      champ.dataset.cle = `nom/${p.cle}`;
      champ.setAttribute('aria-label', p.dit);
      const fini = (): void => { const v = champ.value; saisies.delete(p.cle); p.garder(v); };
      if (p.invite) champ.placeholder = p.invite;
      const avis = p.avis ? h('p', 'doux mot-std') : null;
      avis?.setAttribute('role', 'status');
      const direAvis = (): void => { if (avis) { const t = champ.value === p.actuel ? '' : p.avis!(champ.value); avis.textContent = insecables(t); avis.hidden = !t; } };
      direAvis();
      champ.addEventListener('input', () => { saisies.set(p.cle, champ.value); direAvis(); });
      champ.addEventListener('keydown', (t) => { t.stopPropagation(); if (t.key === 'Enter') { champ.blur(); fini(); } });
      const { hasard } = p;
      const l = h('div', 'nommer-std', h('span', 'saisie-std', champ),
        hasard ? std.bouton({ texte: 'Au hasard', cle: `hasard/${p.cle}`, dit: `${p.dit} : au hasard`, clair: true, faire() { champ.value = hasard(); saisies.set(p.cle, champ.value); direAvis(); } }) : null,
        std.bouton({ texte: 'Garder', cle: `garder/${p.cle}`, dit: `Garder : ${p.dit.toLowerCase()}`, faire: fini }));
      return avis ? h('div', '', l, avis) : l;
    },
    oublier: () => saisies.clear(),
    amener: (cle) => void requestAnimationFrame(() => trouver(cle)?.scrollIntoView({ block: 'start' })),
  };
}
