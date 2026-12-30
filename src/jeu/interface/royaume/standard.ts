import type { Vec } from '../../../rendu/contrat';
import { bouton, h } from '../dom';
import { icone } from '../icones';
import { insecables } from '../mode';
import { iconeRoyaume } from './icones';

/** Le standard des pages de Royaume : titres, lignes, petits boutons, cases, rangées qui se replient. Mode d'emploi : `GUIDE.md`, « Bâtir une page au standard ». Styles : `standard.css`. */

/** `mal` : rouge ; `gene` : orange ; `fait` : brun, pour un ouvrage en cours. */
export type TonJauge = '' | 'gene' | 'mal' | 'fait';
/** Ce qui se lit à l'écran, et la phrase entière pour la voix quand l'écran en montre une plus courte. */
export type Dit = string | { court: string; entier: string };

export interface BoutonStandard {
  /** Un mot : « Réparer ». */
  texte: string;
  /** Stable d'une seconde à l'autre : le bouton garde le clavier quand la page se redessine. */
  cle: string;
  /** La phrase que lit la voix : « Réparer le toit de Maison 2 ». */
  dit: string;
  faire(): void;
  /** Clair : il montre, il ne presse pas. Sans cela, rouge. */
  clair?: boolean;
  inactif?: boolean;
  /** Il ouvre quelque chose dessous : cerclé quand c'est ouvert (« Retirer », « Renvoyer », « Salaire »). */
  ouvert?: boolean;
}
export interface LigneStandard {
  /** 28 pixels : une icône, une image ou un portrait. */
  dessin?: Element | null;
  titre: string;
  sous?: Dit;
  /** Quelque chose ne va pas : dessin et explication en rouge. */
  mal?: boolean;
  jauge?: readonly [part: number, ton?: TonJauge];
  /** Une phrase de plus, en rouge : ce qui manque pour le faire. */
  note?: string;
  boutons?: readonly (HTMLElement | null)[];
}
export interface RangeeStandard {
  /** Le nom de ce pli (`Plis`). */
  cle: string;
  titre: string;
  /** À droite : « 3 », « Rien de réglé ». */
  droite?: string;
  /** Ouverte quand on arrive sur la page. */
  dAvance?: boolean;
  dedans(): readonly HTMLElement[];
}
export interface CaseStandard {
  cle: string;
  /** Pour la voix : tout ce que la case dit, et ce que fait le toucher. */
  dit: string;
  dessin?: Element | null;
  gros: string;
  petit?: string;
  jauge?: readonly [part: number, ton?: TonJauge];
  /** Bord rouge, texte rouge. */
  mal?: boolean;
  /** On ne l'a pas, ou il manque quelque chose. */
  pale?: boolean;
  classe?: string;
  /** Ce que fait le toucher. Ni `faire` ni `detail` : la case ne se touche pas. */
  faire?(): void;
  /** Le toucher ouvre ceci dessous, une seule case à la fois. */
  detail?(): readonly HTMLElement[];
}

/** Ce qui est ouvert sur la page. Tout se referme quand on change de page. */
export interface Plis {
  ouvert(cle: string, dAvance?: boolean): boolean;
  basculer(cle: string, dAvance?: boolean): void;
  /** Dans un groupe, une seule chose à la fois. */
  choisi(groupe: string): string | null;
  /** La même encore : elle se referme. */
  choisir(groupe: string, cle: string): void;
  refermer(): void;
}
export function creerPlis(): Plis {
  const plis = new Map<string, boolean>();
  const choix = new Map<string, string>();
  const ouvert = (cle: string, dAvance = false): boolean => plis.get(cle) ?? dAvance;
  return {
    ouvert,
    basculer: (cle, dAvance) => void plis.set(cle, !ouvert(cle, dAvance)),
    choisi: (groupe) => choix.get(groupe) ?? null,
    choisir: (groupe, cle) => void (choix.get(groupe) === cle ? choix.delete(groupe) : choix.set(groupe, cle)),
    refermer() { plis.clear(); choix.clear(); },
  };
}

export interface Standard {
  readonly plis: Plis;
  /** Toute la page. Sur ordinateur, `colonnes` en met deux côte à côte ; le reste prend la largeur. */
  page(classe: string, ...corps: (HTMLElement | null)[]): HTMLElement;
  colonnes(gauche: readonly (HTMLElement | null)[], droite: readonly (HTMLElement | null)[]): HTMLElement;
  /** Un titre et son cadre ; null s'il n'y a rien dedans. */
  section(titre: string, lignes: readonly HTMLElement[]): HTMLElement | null;
  ligne(l: LigneStandard): HTMLElement;
  bouton(b: BoutonStandard): HTMLButtonElement;
  /** Le petit bouton « Voir » : la page se ferme et la carte va là. */
  voir(cle: string, quoi: string, ou: Vec): HTMLElement;
  jauge(part: number, ton?: TonJauge): HTMLElement;
  /** Une ou plusieurs rangées qui se replient, dans un même cadre. */
  rangees(l: readonly RangeeStandard[], classe?: string): HTMLElement;
  /** « À faire », dans son cadre rouge ; null s'il n'y a rien. */
  aFaire(lignes: readonly HTMLElement[], dAvance?: boolean): HTMLElement | null;
  /** De petites cases, trois par rangée au téléphone, six sur grand écran. `groupe` : le nom de cette grille, unique sur la page. */
  cases(groupe: string, l: readonly CaseStandard[], classe?: string): HTMLElement;
}

const largeur = (part: number): string => `${Math.round(Math.max(0, Math.min(1, part)) * 100)}%`;
/** Le ton d'une jauge qui se vide. */
export const tonDe = (part: number, mal = 0.25, gene = 0.45): TonJauge => (part < mal ? 'mal' : part <= gene ? 'gene' : '');

/** Court à l'écran, entier pour la voix. */
export function dire(d: Dit): (Node | string)[] {
  if (typeof d === 'string') return [insecables(d)];
  if (d.court === d.entier) return [insecables(d.court)];
  const court = h('span', '', insecables(d.court));
  court.setAttribute('aria-hidden', 'true');
  return [court, h('span', 'voix-r', d.entier)];
}

export function creerStandard(o: { peindre(): void; voir(cle: string, ou: Vec): () => void }): Standard {
  const plis = creerPlis();
  const jauge = (part: number, ton: TonJauge = ''): HTMLElement => {
    const plein = h('i', '');
    plein.style.width = largeur(part);
    return h('span', `jauge-r ${ton}`.trim(), plein);
  };
  const petit = (b: BoutonStandard): HTMLButtonElement => {
    const e = bouton(`geste-r${b.clair ? ' clair' : ''}`, b.faire, b.texte);
    e.dataset.cle = b.cle;
    e.setAttribute('aria-label', b.dit);
    e.disabled = !!b.inactif;
    if (b.ouvert !== undefined) e.setAttribute('aria-expanded', String(b.ouvert));
    return e;
  };
  const page: Standard['page'] = (classe, ...corps) => h('div', `std-r ${classe}`.trim(), ...corps);
  const rangees: Standard['rangees'] = (l, classe = '') => h('div', `cadre-r rangees-r ${classe}`.trim(), ...l.flatMap((r) => {
    const la = plis.ouvert(r.cle, r.dAvance);
    const b = bouton('rangee-r', () => { plis.basculer(r.cle, r.dAvance); o.peindre(); }, h('b', '', r.titre), h('span', '', r.droite ?? ''));
    b.dataset.cle = `rangee/${r.cle}`;
    b.setAttribute('aria-expanded', String(la));
    return [b, ...(la ? [h('div', 'dedans-std', ...r.dedans())] : [])];
  }));
  return {
    plis, jauge, bouton: petit, page, rangees,
    colonnes: (gauche, droite) => h('div', 'deux-std', h('div', '', ...gauche), h('div', '', ...droite)),
    section: (titre, lignes) => (lignes.length ? h('section', '', h('h2', '', titre), h('div', 'cadre-r', ...lignes)) : null),
    ligne: (l) => h('div', `ligne-r${l.mal ? ' mal-r' : ''}`, l.dessin ?? null,
      h('div', 'texte-r', h('p', '', h('b', '', l.titre), l.sous === undefined ? null : h('span', 'doux', ...dire(l.sous)), l.note ? h('span', 'manque-r', insecables(l.note)) : null), l.jauge ? jauge(...l.jauge) : null), ...(l.boutons ?? [])),
    voir: (cle, quoi, ou) => petit({ texte: 'Voir', cle, dit: `Voir sur la carte : ${quoi}`, clair: true, faire: o.voir(cle, ou) }),
    aFaire: (lignes, dAvance = false) => (lignes.length ? rangees([{ cle: 'a-faire', titre: 'À faire', droite: String(lignes.length), dAvance, dedans: () => lignes }], 'a-faire-r') : null),
    cases: (groupe, l, classe = '') => h('div', `cases-r ${classe}`.trim(), ...l.flatMap((c) => {
      const la = !!c.detail && plis.choisi(groupe) === c.cle;
      const dedans = [c.dessin ?? null, h('span', '', h('b', '', c.gros), c.petit ? h('em', '', c.petit) : null, c.jauge ? jauge(...c.jauge) : null)];
      const etats = `case-std${c.mal ? ' mal-r' : ''}${c.pale ? ' pale-r' : ''}${c.classe ? ` ${c.classe}` : ''}`;
      if (!c.faire && !c.detail) {
        const e = h('div', etats, ...dedans);
        e.setAttribute('role', 'img');
        e.setAttribute('aria-label', c.dit);
        return [e];
      }
      const b = bouton(etats, c.detail ? () => { plis.choisir(groupe, c.cle); o.peindre(); } : () => c.faire!(), ...dedans);
      b.dataset.cle = c.cle;
      b.setAttribute('aria-label', c.dit);
      if (c.detail) b.setAttribute('aria-expanded', String(la));
      return [b, ...(la ? [h('div', 'cadre-r detail-std', ...c.detail!())] : [])];
    })),
  };
}

/** Le nom de la page, en haut, avec son chevron : il ouvre la même bulle que le bouton du bas. */
export function creerNomDePage(nom: string, ouvrir: () => void): HTMLButtonElement {
  const b = bouton('nom-page-r', ouvrir, h('b', '', nom), icone('retour'));
  b.dataset.cle = 'nom-de-page';
  b.setAttribute('aria-label', `${nom}. Changer de page`);
  b.setAttribute('aria-haspopup', 'menu');
  return b;
}
/** Le dessin d'une alerte, au début d'une ligne. */
export const dessinAlerte = (): SVGElement => iconeRoyaume('alerte');
