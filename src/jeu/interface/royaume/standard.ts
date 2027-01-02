import { nombre } from '../../../economie';
import type { Vec } from '../../../rendu/contrat';
import { type Enjeu, direCout, fautDemander } from '../demander';
import { bouton, h } from '../dom';
import { icone } from '../icones';
import { insecables } from '../mode';
import { iconeRoyaume } from './icones';

/** Le standard des pages de Royaume : titres, lignes, petits boutons, cases, rangées qui se replient. Mode d'emploi : `GUIDE.md`, « Bâtir une page au standard ». Styles : `standard.css`. */

/** `mal` : rouge ; `gene` : orange ; `fait` : brun, pour un ouvrage en cours. */
export type TonJauge = '' | 'gene' | 'mal' | 'fait';
/** Ce qui se lit à l'écran, et la phrase entière pour la voix quand l'écran en montre une plus courte. */
export type Dit = string | { court: string; entier: string };

/** Ce que l'on a et, s'il en manque, ce qu'il faut en tout. La seule façon de dire un manque, dans tout le jeu. */
export interface Quantite { a: number; faut?: number }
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
/** Un geste qui demande « Oui » dessous, s'il le faut (`demander.ts`). */
export interface QuestionStandard extends Enjeu {
  /** Le bouton tel qu'il serait sans question ; `faire` est le geste lui-même. */
  bouton: BoutonStandard;
  /** « Acheter le cheval ? » */
  question: string;
  /** Ce qui arrivera, après le prix : « Il pose ce qu'il porte et s'en va ». */
  sous?: string;
  /** On peut demander, mais pas encore dire « Oui » : il est gris, et la page dit pourquoi dessous. */
  empeche?: boolean;
}
export interface LigneStandard {
  /** 28 pixels : une icône, une image ou un portrait. */
  dessin?: Element | null;
  titre?: string;
  /** À la place du titre : une phrase entière, sans gras. */
  phrase?: Dit;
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
  /** 28 pixels, avant le titre. */
  dessin?: Element;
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
  gros?: string;
  /** Une quantité, à la place de `gros` : « 9 », ou « 9 / 21 » et sa barre rouge quand il en manque (`Quantite`). */
  quantite?: Quantite;
  petit?: string;
  /** Un petit nombre sur le coin, en rouge : combien on en a pris. */
  pastille?: string;
  /** Un petit dessin posé sur le coin : la coche de ce que l'on porte. */
  coin?: Element;
  jauge?: readonly [part: number, ton?: TonJauge];
  /** Bord rouge, texte rouge. */
  mal?: boolean;
  /** On ne l'a pas, ou il manque quelque chose. */
  pale?: boolean;
  classe?: string;
  /** Une case que l'on coche : prise, ou non. Avec `faire`. */
  prise?: boolean;
  /** Ce que fait le toucher. Ni `faire` ni `detail` : la case ne se touche pas. */
  faire?(): void;
  /** Le toucher ouvre ceci dessous, une seule case à la fois. */
  detail?(): readonly HTMLElement[];
  /** Déjà ouvert dessous : la question d'un `demanderOui` que le toucher a posée. Vide : rien. */
  dessous?: readonly HTMLElement[];
  /** Avec `faire` : ce qu'elle ouvre est ailleurs dans la page, ouvert ou non. */
  ouverte?: boolean;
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
  /**
   * Le bouton, et la question à mettre juste dessous (vide tant qu'on ne l'a pas touché). Dès cent pièces ou sans retour, le toucher ouvre la question, et « Oui » le fait ; sinon, le premier toucher suffit.
   * Une seule question à la fois ; retoucher le bouton, toucher ailleurs ou revenir en arrière l'annule.
   */
  demanderOui(q: QuestionStandard): { bouton: HTMLButtonElement; question: HTMLElement[] };
  /** On a touché ce bouton (sa clé), ou à côté : une question ouverte par un autre se referme. Vrai : il y en avait une. */
  oublierQuestion(cle?: string): boolean;
  /** Le petit bouton « Voir » : la page se ferme et la carte va là. */
  voir(cle: string, quoi: string, ou: Vec): HTMLElement;
  jauge(part: number, ton?: TonJauge): HTMLElement;
  /** « 9 / 21 » et sa barre rouge, au bout d'une ligne ou dans une liste ; assez, ou rien à demander : le nombre seul. `nom` : pour la voix, « Planches : 9 sur 21, il en manque 12 ». */
  quantite(nom: string, q: Quantite): HTMLElement;
  /** Ce qu'ouvre d'abord une case où il en manque : « Il en manque 12 » / « Pour tes chantiers, il en faut 21 ». Null : il n'en manque pas. */
  manque(q: Quantite, pour: string, boutons?: readonly (HTMLElement | null)[]): HTMLElement | null;
  /** Une ou plusieurs rangées qui se replient, dans un même cadre. `avant` : des lignes toujours visibles, au-dessus. */
  rangees(l: readonly RangeeStandard[], classe?: string, avant?: readonly HTMLElement[]): HTMLElement;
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

/** Combien il en manque ; 0 : assez, ou rien à demander. */
export const manqueDe = (q: Quantite): number => Math.max(0, (q.faut ?? 0) - q.a);
/** Pour la voix : « Planches : 9 sur 21, il en manque 12 ». */
export const direQuantite = (nom: string, q: Quantite): string => (manqueDe(q) ? `${nom} : ${nombre(q.a)} sur ${nombre(q.faut!)}, il en manque ${nombre(manqueDe(q))}` : `${nom} : ${nombre(q.a)}`);
/** Dès dix mille, « 12 k » : le nombre exact est pour la voix. */
const abrege = (n: number): string => (n < 10_000 ? nombre(n) : `${nombre(Math.floor(n / 1000))}\u00a0k`);
/** « 9 / 21 » : ce qu'il faut est en rouge, un peu plus petit. Jamais coupé en deux lignes. */
const compte = (q: Quantite): HTMLElement => (manqueDe(q) ? h('b', 'compte-std', abrege(q.a), h('small', '', `\u00a0/\u00a0${abrege(q.faut!)}`)) : h('b', '', nombre(q.a)));

/** Le groupe de la seule question ouverte sur la page (`Plis`). */
export const QUESTION = 'demander-oui';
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
  const rangees: Standard['rangees'] = (l, classe = '', avant = []) => h('div', `cadre-r rangees-r ${classe}`.trim(), ...avant, ...l.flatMap((r) => {
    const la = plis.ouvert(r.cle, r.dAvance);
    const b = bouton('rangee-r', () => { plis.basculer(r.cle, r.dAvance); o.peindre(); }, r.dessin ?? null, h('b', '', r.titre), h('span', '', r.droite ?? ''));
    b.dataset.cle = `rangee/${r.cle}`;
    b.setAttribute('aria-expanded', String(la));
    return [b, ...(la ? [h('div', 'dedans-std', ...r.dedans())] : [])];
  }));
  /** La part que l'on a : on la voit toujours un peu. */
  const barreRouge = (q: Quantite): HTMLElement => jauge(Math.max(0.04, q.a / q.faut!), 'mal');
  const ligne: Standard['ligne'] = (l) => h('div', `ligne-r${l.mal ? ' mal-r' : ''}`, l.dessin ?? null,
    h('div', 'texte-r', h('p', '', l.titre === undefined ? null : h('b', '', l.titre), ...(l.phrase === undefined ? [] : dire(l.phrase)), l.sous === undefined ? null : h('span', 'doux', ...dire(l.sous)), l.note ? h('span', 'manque-r', insecables(l.note)) : null), l.jauge ? jauge(...l.jauge) : null), ...(l.boutons ?? []));
  return {
    quantite(nom, q) {
      const e = h('span', 'quantite-std', compte(q), manqueDe(q) ? barreRouge(q) : null);
      e.setAttribute('role', 'img');
      e.setAttribute('aria-label', direQuantite(nom, q));
      return e;
    },
    manque: (q, pour, boutons = []) => (manqueDe(q) ? ligne({ titre: `Il en manque ${nombre(manqueDe(q))}`, sous: `${pour}, il en faut ${nombre(q.faut!)}`, mal: true, boutons }) : null),
    plis, jauge, ligne, bouton: petit, page, rangees,
    colonnes: (gauche, droite) => h('div', 'deux-std', h('div', '', ...gauche), h('div', '', ...droite)),
    section: (titre, lignes) => (lignes.length ? h('section', '', h('h2', '', titre), h('div', 'cadre-r', ...lignes)) : null),
    demanderOui({ bouton: b, question, sous, empeche, ...enjeu }) {
      if (!fautDemander(enjeu)) return { bouton: petit(b), question: [] };
      const la = !b.inactif && plis.choisi(QUESTION) === b.cle;
      const suite = [direCout(enjeu.cout), sous].filter(Boolean).join('. ');
      const oui = (): HTMLElement => {
        const l = ligne({ titre: question, ...(suite && { sous: suite }), boutons: [petit({ texte: 'Oui', cle: `oui/${b.cle}`, inactif: !!empeche, dit: `Oui. ${[question, suite].filter(Boolean).join(' ')}`, faire() { plis.choisir(QUESTION, b.cle); o.peindre(); b.faire(); } })] });
        l.classList.add('question-std');
        return l;
      };
      return { bouton: petit({ ...b, ouvert: la, faire() { plis.choisir(QUESTION, b.cle); o.peindre(); } }), question: la ? [oui()] : [] };
    },
    oublierQuestion(cle) {
      const la = plis.choisi(QUESTION);
      if (la === null || la === cle) return false;
      plis.choisir(QUESTION, la);
      o.peindre();
      return true;
    },
    voir: (cle, quoi, ou) => petit({ texte: 'Voir', cle, dit: `Voir sur la carte : ${quoi}`, clair: true, faire: o.voir(cle, ou) }),
    aFaire: (lignes, dAvance = false) => (lignes.length ? rangees([{ cle: 'a-faire', titre: 'À faire', droite: String(lignes.length), dAvance, dedans: () => lignes }], 'a-faire-r') : null),
    cases: (groupe, l, classe = '') => h('div', `cases-std ${classe}`.trim(), ...l.flatMap((c) => {
      const la = !!c.detail && plis.choisi(groupe) === c.cle;
      const q = c.quantite;
      const manque = !!q && manqueDe(q) > 0;
      const dedans = [c.dessin ?? null, h('span', '', q ? compte(q) : h('b', '', c.gros ?? ''), c.petit ? h('em', '', c.petit) : null, manque ? barreRouge(q) : c.jauge ? jauge(...c.jauge) : null), c.pastille ? h('i', 'pastille-r', c.pastille) : null, c.coin ?? null];
      // « 200 / 540 » tient dans une case ; à quatre chiffres, elle garde sa taille et le texte rapetisse.
      const etats = `case-std${manque ? ` manque-std${Math.max(q.a, q.faut!) > 999 ? ' serre-std' : ''}` : ''}${c.mal ? ' mal-r' : ''}${c.pale ? ' pale-r' : ''}${c.classe ? ` ${c.classe}` : ''}`;
      if (!c.faire && !c.detail) {
        const e = h('div', etats, ...dedans);
        e.setAttribute('role', 'img');
        e.setAttribute('aria-label', c.dit);
        return [e];
      }
      const b = bouton(etats, c.detail ? () => { plis.choisir(groupe, c.cle); o.peindre(); } : () => c.faire!(), ...dedans);
      b.dataset.cle = c.cle;
      b.setAttribute('aria-label', c.dit);
      if (c.detail || c.dessous || c.ouverte !== undefined) b.setAttribute('aria-expanded', String(la || !!c.dessous?.length || !!c.ouverte));
      if (c.prise !== undefined) b.setAttribute('aria-pressed', String(c.prise));
      const dessous = la ? c.detail!() : (c.dessous ?? []);
      return [b, ...(dessous.length ? [h('div', 'cadre-r detail-std', ...dessous)] : [])];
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
