import { indiquerSuite } from './defilement';
import type { Peintre } from '../../catalogue/peintre';
import { ignorerLeClicDuDoigtLeve } from './construire/rebond';
import { bouton, h } from './dom';
import { icone } from './icones';
import { insecables, nouer } from './mode';
import type { QuestionCarte } from './questionCarte';
import { iconeRoyaume } from './royaume/icones';
import { cleTenue, rendreLeClavier } from './tenirClavier';

/**
 * La petite carte de quelqu'un, posée sur le pays : une famille, une rencontre, une maison laissée. Une seule forme pour toutes (264 pixels) : un
 * portrait, un nom, une ligne dessous ; puis des morceaux choisis ici. Aucune règle du jeu : chaque carte dit ce qu'elle montre.
 */
export type Ton = 'bon' | 'mal' | '';
type Enfant = Node | string;
/** Un bouton d'une carte. `dit` : la phrase entière, pour la voix. `cle` : unique et stable, elle rend le clavier au bouton quand la carte se redessine. */
export interface GesteCarte { nom: string; cle: string; dit: string; faire: () => void; inactif?: boolean }
export interface VueCarte {
  /** Tout ce qui se lit : rien ne se redessine tant que cela ne change pas. */
  cle: string;
  nom: string;
  sous: string;
  /** La phrase entière du jeu, pour la voix. */
  dit?: string;
  /** Même `cle` : on garde l'image. */
  portrait: { cle: string; dessiner: () => Element };
  /** « i » : absent, pas de bouton ; sinon, ouvert ou non. */
  details?: boolean;
  /** Le nom se touche (la plume) : on l'écrit là. Absent : il se lit, et c'est tout. */
  nommer?: { dit: string; ouvert: boolean; faire: () => void } | undefined;
  corps: () => (HTMLElement | null)[];
}

const nommer = (b: HTMLButtonElement, cle: string, dit: string): HTMLButtonElement => { b.dataset['cle'] = cle; b.setAttribute('aria-label', insecables(dit)); return b; };
const acte = (g: GesteCarte, classe = ''): HTMLButtonElement => { const b = nommer(bouton(classe, g.faire, g.nom), g.cle, g.dit); b.disabled = !!g.inactif; return b; };

/** Encadré de rouge : ce qu'ils demandent, une ligne en gras, une ligne dessous, deux boutons. Sans bouton : une annonce. */
export function encadre(titre: string, sous: readonly Enfant[], dit: string, gestes?: readonly [GesteCarte, GesteCarte], /** Entre la phrase et les boutons : un compteur. */ milieu?: HTMLElement): HTMLElement {
  const e = h('div', 'encadre-gens', h('b', '', nouer(titre)), h('span', '', ...sous.map((x) => (typeof x === 'string' ? nouer(x) : x))), milieu ?? null, gestes ? h('div', '', acte(gestes[0]), acte(gestes[1], 'fort')) : null);
  e.setAttribute('role', 'group');
  e.setAttribute('aria-label', insecables(dit));
  return e;
}
/** « Demander Oui », dans le même cadre, à la place de ce qui l'a posée. */
export const demanderDans = (q: QuestionCarte, non: () => void, oui: () => void): HTMLElement => {
  const dit = `${q.titre} ${q.dit ?? q.texte}`;
  return encadre(q.titre, [q.texte], dit, [{ nom: q.non ?? 'Non', cle: 'question/non', dit: `${q.non ?? 'Non'}. ${q.titre}`, faire: non }, { nom: q.oui ?? 'Oui', cle: 'question/oui', dit: `${q.oui ?? 'Oui'}. ${dit}`, faire: oui }]);
};
export const jauge = (part: number, ton: Ton | 'gene' = ''): HTMLElement => {
  const i = h('i', '');
  i.style.width = `${Math.round(Math.max(0, Math.min(1, part)) * 100)}%`;
  return h('span', `jauge-recolte ${ton}`.trim(), i);
};
/** Une image, un mot en gras, ce qui l'explique à droite (ou dessous, s'il est long), une jauge ; un bouton au bout, et l'explication passe dessous. */
export function rangee(image: Element, mot: string, cause = '', o: { ton?: Ton; jauge?: HTMLElement; geste?: GesteCarte | undefined; dit?: string } = {}): HTMLElement {
  const p = h('p', '', h('b', o.ton ?? '', nouer(mot)), cause ? h('span', '', nouer(cause)) : null);
  if (o.dit) { p.setAttribute('role', 'img'); p.setAttribute('aria-label', insecables(o.dit)); }
  return h('div', `rangee-gens${o.geste ? ' avec-geste' : ''}`, image, h('div', '', p, o.jauge ?? null), o.geste ? acte(o.geste, 'fort') : null);
}
export interface CaseCarte { image: Element; gros: string; petit: string; dit: string; ton?: Ton }
/** Des renseignements côte à côte : une icône, un chiffre, un mot. Elles ne se touchent pas. */
export function cases(l: readonly CaseCarte[]): HTMLElement {
  const e = h('div', 'cases-gens', ...l.map((c) => {
    const x = h('div', c.ton ?? '', c.image, h('b', '', nouer(c.gros)), h('em', '', c.petit));
    x.setAttribute('role', 'img');
    x.setAttribute('aria-label', insecables(c.dit));
    return x;
  }));
  e.style.gridTemplateColumns = `repeat(${l.length}, 1fr)`;
  return e;
}
/** Des boutons, une icône et un mot ; `mot` : ce que donne le geste, ou combien attendre. `refus` : pâle, mais il se touche encore, pour lire pourquoi. */
export interface BoutonCarte extends GesteCarte { image: Element; mot?: string; ton?: 'mal' | 'fort'; refus?: boolean; ouvert?: boolean }
export const gestes = (l: readonly BoutonCarte[]): HTMLElement => h('div', 'gestes-gens', ...l.map((g) => {
  const b = nommer(bouton([g.ton, g.refus && 'refus'].filter(Boolean).join(' '), g.faire, g.image, h('b', '', g.nom), g.mot ? h('em', '', nouer(g.mot)) : null), g.cle, g.dit);
  b.disabled = !!g.inactif;
  if (g.refus) b.setAttribute('aria-disabled', 'true');
  if (g.ouvert !== undefined) b.setAttribute('aria-expanded', String(g.ouvert));
  return b;
}));
export type LigneCarte = readonly [nom: string, valeur: string, ton?: Ton];
export interface PliCarte { cle: string; titre: string; droite?: string; lignes: readonly LigneCarte[] }
/** Des rangées repliées, une seule ouverte à la fois. */
export const plis = (l: readonly PliCarte[], ouvert: string | null, choisir: (cle: string | null) => void): HTMLElement => h('div', 'plis-gens', ...l.flatMap((p) => {
  const la = p.cle === ouvert;
  const b = nommer(bouton('', () => choisir(la ? null : p.cle), h('b', '', p.titre), h('span', '', p.droite ?? ''), icone('deplier')), `pli/${p.cle}`, p.droite ? `${p.titre} : ${p.droite}` : p.titre);
  b.setAttribute('aria-expanded', String(la));
  return [b, ...(la ? [h('div', 'pli-gens', ...p.lignes.map(([nom, valeur, ton]) => h('p', '', h('span', '', nouer(nom)), h('b', ton ?? '', nouer(valeur)))))] : [])];
}));
export const phrase = (texte: string, ton: Ton = ''): HTMLElement => { const p = h('p', `phrase-gens ${ton}`.trim(), insecables(texte)); p.setAttribute('role', 'status'); return p; };

/** Une question vient de se poser sous le doigt : un double toucher n'y répond pas. */
const LAISSER_LIRE = 350;
export interface CarteGens {
  element: HTMLElement;
  /** À chaque image. `lire` rend null quand il n'y a plus rien à montrer : la carte se ferme. */
  suivre(maintenant: number, la: boolean, lire: () => VueCarte | null): void;
  /** Redessiner sans attendre la prochaine lecture ; `haut` : depuis le haut. */
  refaire(haut?: boolean): void;
  /** La question dans son cadre : elle se laisse lire avant qu'on y réponde. */
  question(q: QuestionCarte, non: () => void, oui: () => void): HTMLElement;
}
export function creerCarteGens(classe: string, peintre: Peintre, o: { fermer: () => void; details?: () => void; /** Entre le nom et le corps : les champs où l'on écrit. */ champs?: HTMLElement }): CarteGens {
  const [image, nom, sous] = [h('span', 'image-gens'), h('b', ''), h('span', '')];
  const nomPlume = h('span', '');
  let toucherNom = (): void => {};
  const plume = nommer(bouton('titre-lieu', () => toucherNom(), nomPlume, icone('plume')), 'nom', 'Changer leur nom');
  plume.hidden = true;
  const infos = nommer(bouton('infos-gens', () => o.details?.(), iconeRoyaume('savoir')), 'infos', 'En savoir plus');
  // Pas de croix : on touche à côté, Échap, ou le retour du téléphone. La voix, elle, garde un bouton.
  const fermer = nommer(bouton('voix-r fermer-voix', () => o.fermer()), 'fermer', 'Fermer');
  const corps = h('div', 'corps-gens');
  indiquerSuite(corps);
  // Sur un très petit écran, il reste peu de place à côté : toucher le portrait la ferme aussi. Pas le nom : on l'écrira là.
  const ferme = h('div', 'portrait-tete', image);
  ferme.addEventListener('click', () => o.fermer());
  const element = h('div', `carte-gens ${classe}`, h('div', 'tete-gens', ferme, h('p', '', nom, plume, sous), infos), o.champs ?? null, corps, fermer);
  element.hidden = true;
  element.setAttribute('role', 'dialog');
  // Elle paraît souvent sous le doigt qui l'appelle : le même toucher ne doit pas tomber sur le portrait, qui la refermerait.
  const parait = ignorerLeClicDuDoigtLeve(element);
  let [vu, vuImage, prochain, heure, appui] = ['', '', 0, 0, false];
  /** La question à l'écran, depuis quand, et si elle vient d'être redessinée. */
  let [posee, depuis, encore] = ['', 0, false];
  element.addEventListener('pointerdown', () => { appui = true; });
  for (const fin of ['pointerup', 'pointercancel', 'pointerleave'] as const) element.addEventListener(fin, () => { appui = false; });
  const refaire = (haut = false): void => { [vu, prochain] = ['', 0]; if (haut) corps.scrollTop = 0; };
  return {
    element,
    refaire,
    question(q, non, oui) {
      if (posee !== q.titre) [posee, depuis] = [q.titre, heure];
      encore = true;
      return demanderDans(q, () => { non(); refaire(); }, () => { if (heure - depuis >= LAISSER_LIRE) { oui(); refaire(); } });
    },
    suivre(maintenant, la, lire) {
      heure = maintenant;
      if (element.hidden === la) { if (la) parait(); element.hidden = !la; vuImage = posee = ''; refaire(true); }
      if (!la || maintenant < prochain || appui) return;
      prochain = maintenant + 500;
      const v = lire();
      if (!v) return o.fermer();
      if (v.cle === vu) return;
      vu = v.cle;
      nom.textContent = nomPlume.textContent = insecables(v.nom);
      [nom.hidden, plume.hidden] = [!!v.nommer, !v.nommer];
      if (v.nommer) {
        toucherNom = v.nommer.faire;
        plume.setAttribute('aria-label', insecables(v.nommer.dit));
        plume.setAttribute('aria-expanded', String(v.nommer.ouvert));
      }
      sous.textContent = nouer(v.sous);
      element.setAttribute('aria-label', insecables(v.dit ? `${v.nom}. ${v.dit}` : v.nom));
      infos.hidden = v.details === undefined;
      infos.setAttribute('aria-pressed', String(!!v.details));
      if (v.portrait.cle !== vuImage) { vuImage = v.portrait.cle; peintre.oublier(image); image.replaceChildren(v.portrait.dessiner()); }
      const cle = cleTenue(corps);
      encore = false;
      const avant = posee;
      const l = v.corps().filter((x): x is HTMLElement => !!x);
      if (!encore) posee = '';
      corps.replaceChildren(...l);
      // Une question qui vient de se poser se voit, même sous une longue liste, téléphone couché.
      if (posee && posee !== avant) l.find((x) => x.className === 'encadre-gens')?.scrollIntoView?.({ block: 'nearest' });
      rendreLeClavier(corps, cle);
    },
  };
}
