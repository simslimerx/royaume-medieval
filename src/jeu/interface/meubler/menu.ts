import type { EntreeCatalogue } from '../../../catalogue/index';
import type { Peintre } from '../../../catalogue/peintre';
import type { EtatJeu } from '../../contrat';
import { MEUBLES } from '../../../donnees/meubles';
import { coutCourt } from '../devis';
import { bouton, h, presser } from '../dom';
import { type NomIcone, icone } from '../icones';
import { imageRessource } from '../royaume/images';
import { type Amelioration, type Dispo, LIBRE, type Version, type VueSorte, compter, direPose, lireMeublePose, lireSorte, ouverture, premiereVue, vit } from './donnees';
import { type Choix, type EvenementsMeubler, RELIRE, type SourceMeubler, image } from './outils';
import { type Boite, placer } from './place';
import { niveauDeFiche, niveauDuJoueur } from '../tiroirs/offre';
import { niveauDe } from '../tiroirs/etagere';
import { insecables } from '../mode';
import { type LectureMeuble, lireMeuble } from './lecture';
import { corpsInfos } from './panneau';
import { entreeDehors, entreeMeuble, type Sorte, recetteBatir, sorte, utiliteBatir } from './rubriques';

/** Le petit menu compact : les versions d'une sorte de meuble, ou ce que l'on peut faire d'un meuble déjà posé. Un seul à la fois. */
export interface MenuMeubler {
  /** À placer une fois dans l'écran du jeu, au-dessus du tiroir. */
  element: HTMLElement;
  readonly ouvert: boolean;
  /** Les versions d'une sorte (« lit »), près de la carte touchée. Toucher la même carte referme. */
  versions(sorteId: string, ancre: Ancre, emploi?: Emploi): void;
  /** Le menu d'un meuble posé, près du doigt. */
  pose(meubleId: string, ancre: Ancre): void;
  /** Retour, Échap : revient d'un pas, ou referme. Faux s'il n'y avait rien d'ouvert. */
  reculer(): boolean;
  fermer(): void;
  /** À appeler à chaque image : relit ce que l'on a, et referme si le meuble n'est plus là. */
  suivre(temps: number): void;
  /** À appeler quand l'écran change de taille. */
  replacer(): void;
  /** La partie qu'il lit. */
  etat(): EtatJeu;
}
export type Ancre = HTMLElement | { x: number; y: number };
/** Ce que devient une version de Bâtir : elle change un sol, un mur, un toit ou une porte au lieu de venir en main. */
export interface Emploi {
  /** Celle que porte déjà ce qui est choisi. */
  courant(): string | null | undefined;
  prendre(e: EntreeCatalogue): void;
  /** Un outil, et non une chose déjà bâtie : toucher la carte prend aussitôt la version qu'elle montre, et le menu ne sert plus qu'à en changer. */
  direct?: true;
  /** Ce travail-là ne coûte rien et se fait aussitôt, quoi que l'on ait en réserve. */
  gratuit?(): boolean;
}
/** Ce que ce tiroir propose de cette sorte. Un travail gratuit est possible, même si le prix de la matière dit le contraire. */
export function lirePour(etat: EtatJeu, s: Sorte, emploi?: Emploi): VueSorte {
  const vue = lireSorte(etat, s);
  if (!emploi?.gratuit?.()) return vue;
  const versions = vue.versions.map((v): Version => (v.acquis ? v : { ...v, dispo: LIBRE, caravane: false }));
  return { ...vue, versions, meilleur: versions[vue.versions.indexOf(vue.meilleur)]! };
}

const MENUS = new WeakMap<Peintre, MenuMeubler>();
/** Le petit menu du jeu qui dessine avec ce peintre : il n'y en a qu'un. */
export const menuDe = (peintre: Peintre): MenuMeubler | undefined => MENUS.get(peintre);

type Page = { genre: 'versions'; sorteId: string } | { genre: 'details'; sorteId: string } | { genre: 'infos'; type: string; dehors?: true; /** Le meuble posé dont on parle. */ id?: string } | { genre: 'pose' | 'remplacer' | 'modeles' | 'ameliorer'; id: string };
interface Ligne {
  cle: string;
  nom: string;
  /** En petit, à droite : « 7 choix ». */
  note?: string;
  /** En petit, sous le nom : ce que coûte un mètre. */
  sous?: string;
  dispo?: Dispo;
  image?: { entree: EntreeCatalogue; modele?: number };
  icone?: NomIcone;
  courante?: boolean;
  /** La ligne du niveau de richesse du joueur. */
  repere?: boolean;
  /** Ouvre une autre page du menu. */
  suite?: boolean;
  /** Ouvre le petit « i » de cette version, sans la prendre. */
  infos?(): void;
  /** Rien à faire : `note` dit pourquoi. */
  inactive?: boolean;
  faire(): void;
}
interface Contenu {
  titre: string;
  /** Montre la ligne du titre ; sinon il n'est que dit, car la carte touchée le porte déjà. */
  tete: boolean;
  lignes: Ligne[];
  /** La ligne que l'on voit d'abord, au milieu de la fenêtre. */
  ouvre?: number;
  /** Des gestes simples, côte à côte sur une seule rangée. */
  gestes?: Ligne[];
  /** Ouvre la fiche du meuble, depuis le titre. */
  details?(): void;
  /** Les modèles de la version courante. */
  modeles?: { entree: EntreeCatalogue; choisi: number | null; prendre(modele: number): void };
  /** À quoi cela sert, ce qu'il faut : une chose par ligne. */
  infos?: [string, string][];
  /** Le panneau « i » d'un meuble. */
  meuble?: { lecture: LectureMeuble; plus: string[] };
  corps?: Amelioration & { entree: EntreeCatalogue; modele: number; faire(): void };
}

const LIGNE = 40;
/** Au-delà, la liste défile. */
const LIGNES_MAX = 5;
/** Rayon laissé libre autour du doigt (px). */
const DOIGT = 26;

export function creerMenuMeubler(peintre: Peintre, source: SourceMeubler, ev: EvenementsMeubler): MenuMeubler {
  const nom = h('b', '');
  const retour = bouton('retour-menu', () => void reculer(), icone('retour'));
  retour.setAttribute('aria-label', 'Revenir');
  let details: (() => void) | undefined;
  const info = bouton('info-menu', () => details?.(), h('i', '', 'i'));
  info.setAttribute('aria-label', 'Détails');
  info.dataset.cle = 'details';
  // Le panneau « i » se referme aussi par sa croix, comme les tiroirs.
  const croix = bouton('info-menu', () => fermer(), icone('croix'));
  croix.setAttribute('aria-label', 'Fermer');
  const tete = h('div', 'tete-crans', retour, nom, info, croix);
  const fenetre = h('div', 'fenetre-crans');
  const pied = h('div', 'pied-menu');
  // D'autres lignes au-dessus, au-dessous : un fondu et une petite flèche.
  const plusHaut = h('i', 'suite-menu haut-menu', icone('retour'));
  const plusBas = h('i', 'suite-menu bas-menu', icone('retour'));
  const element = h('div', 'petit-menu', tete, fenetre, pied, plusHaut, plusBas);
  element.setAttribute('role', 'dialog');
  element.hidden = true;

  let pages: Page[] = [];
  /** Où l'on en était dans chaque page quittée : on la retrouve en revenant. */
  let defils: number[] = [];
  let ancre: Ancre = { x: 0, y: 0 };
  let reprise: { defil: number; cle: string } | null = null;
  let signature = '';
  let lu = 0;
  let emploi: Emploi | undefined;
  /** Le dernier modèle choisi de chaque type : on le retrouve en rouvrant. */
  const gardes = new Map<string, number>();
  const page = (): Page | undefined => pages[pages.length - 1];

  // ───────────── Ce que montre chaque page ─────────────
  /** Une version plus riche que le joueur n'est pas à son niveau, même si c'est la plus simple. */
  const aSaPortee = (v: Version): boolean => (v.entree.niveau ?? 1) <= (source.niveau?.() ?? 1);
  /** Avec les trente niveaux, la liste s'ouvre à celui du joueur, sans jamais l'écrire : il ne se lit que dans Royaume. */
  const reperer = (l: readonly Version[]): { ligne: number; dit(v: Version): boolean } => {
    const trente = niveauDuJoueur(source.etat());
    return trente === null ? { ligne: ouverture(l, Math.max(1, Math.min(9, source.niveau?.() ?? 1))), dit: aSaPortee } : { ligne: ouverture(l, trente, (v) => niveauDeFiche(v.entree)), dit: () => false };
  };
  /** Sans « le m² », dit une fois en tête : la ligne tient alors en entier. */
  const prixCourt = (e: EntreeCatalogue): string => coutCourt(e, source.etat()).replace(/ le (mètre|m²)$/, '') || 'Gratuit';
  /** Une matière ou un modèle de Bâtir : le prix sous chaque nom, et « Détails » en tête. */
  function versionsBatir(sorteId: string, pour: Emploi): Contenu | null {
    const s = sorte(sorteId);
    if (!s) return null;
    const { courant, prendre } = pour;
    const { versions: l } = lirePour(source.etat(), s, pour);
    const gratuit = !!pour.gratuit?.();
    const la = courant();
    const { ligne: ouvre } = reperer(l);
    const unite = vit(source.etat()) && !gratuit && s.batir !== 'ouverture' ? ` · prix ${s.batir === 'mur' ? 'au mètre' : 'au m²'}` : '';
    return {
      ouvre, titre: `${s.nom}${unite}`, tete: true, details: () => aller({ genre: 'details', sorteId }),
      lignes: l.map((v) => ({ cle: v.type, nom: v.entree.nom, ...(vit(source.etat()) && { sous: gratuit ? 'Gratuit' : prixCourt(v.entree) }), dispo: v.dispo, image: { entree: v.entree }, courante: v.type === la, inactive: !!v.acquis && v.type !== la, faire: () => {
        fermer();
        prendre(v.entree);
      } })),
    };
  }
  function detailsBatir(sorteId: string): Contenu | null {
    const s = sorte(sorteId);
    if (!s?.batir) return null;
    const etat = source.etat();
    const vue = lirePour(etat, s, emploi);
    const { entree, dispo, type } = vue.versions.find((v) => v.type === emploi?.courant()) ?? vue.meilleur;
    return { titre: entree.nom, tete: true, lignes: [], infos: [
      ['À quoi cela sert', utiliteBatir(s.batir, type)],
      ...(vit(etat) ? [['Ce qu’il faut', emploi?.gratuit?.() ? 'Rien : ce sol se peint aussitôt.' : recetteBatir(s.batir, type)], ['En ce moment', dispo.raison ?? dispo.texte]] satisfies [string, string][] : []),
      ...(niveauDuJoueur(etat) === null ? [['Richesse', niveauDe(entree)]] satisfies [string, string][] : []),
    ] };
  }
  function versions(sorteId: string): Contenu | null {
    if (emploi) return versionsBatir(sorteId, emploi);
    const s = sorte(sorteId);
    if (!s) return null;
    const vue = lireSorte(source.etat(), s);
    const tenu = source.main?.() ?? null;
    const main = tenu && !!tenu.dehors === !!s.dehors ? tenu : null;
    const courante = vue.versions.find((v) => v.type === main?.type) ?? vue.meilleur;
    const prendre = (x: Choix): void => {
      fermer();
      ev.choisi(x);
    };
    const choix = (type: string): Choix => ({ type, ...(s.dehors && { dehors: true as const }), ...(gardes.has(type) && { modele: gardes.get(type)! }) });
    const { entree } = courante;
    const { ligne: ouvre, dit } = reperer(vue.versions);
    return {
      ouvre,
      titre: `${s.nom}, ${compter(s, vue.versions.length)}`, tete: false,
      lignes: vue.versions.map((v, i) => ({ cle: v.type, repere: i === ouvre && dit(v), nom: v.entree.nom, dispo: v.dispo, image: { entree: v.entree, modele: gardes.get(v.type) }, courante: v === courante, inactive: !!v.acquis, infos: () => aller({ genre: 'infos', type: v.type, ...(s.dehors && { dehors: true as const }) }), faire: () => prendre(choix(v.type)) })),
      ...(entree.modeles.length > 1 && !courante.acquis && { modeles: { entree, choisi: (main?.type === entree.id ? main.modele : undefined) ?? gardes.get(entree.id) ?? null, prendre: (modele: number) => {
        gardes.set(entree.id, modele);
        prendre({ type: entree.id, modele, ...(s.dehors && { dehors: true as const }) });
      } } }),
    };
  }
  function pose(id: string): Contenu | null {
    const v = lireMeublePose(source.etat(), id);
    if (!v) return null;
    const { amelioration: a, entree } = v;
    const faire = (quoi: 'deplacer' | 'couleur' | 'enlever') => (): void => {
      fermer();
      ev[quoi]({ meubleId: id });
    };
    const ouvrir = (genre: 'remplacer' | 'modeles' | 'ameliorer') => (): void => aller({ genre, id });
    const rien = (): void => {};
    return {
      titre: entree.nom, tete: true, details: () => aller({ genre: 'infos', type: entree.id, id }),
      lignes: [
        ...(a === null ? [] : typeof a === 'string' ? [{ cle: 'ameliorer', nom: 'Améliorer', note: a, icone: 'monter' as const, inactive: true, faire: rien }]
          : [{ cle: 'ameliorer', nom: 'Améliorer', dispo: a.dispo, icone: 'monter' as const, suite: true, faire: ouvrir('ameliorer') }]),
        ...(v.plusRiches.length ? [{ cle: 'remplacer', nom: 'Remplacer', note: `${v.plusRiches.length} choix`, icone: 'commerce' as const, suite: true, faire: ouvrir('remplacer') }]
          : v.sorte.melange || v.tues ? [] : [{ cle: 'remplacer', nom: 'Remplacer', note: 'Le plus riche', icone: 'commerce' as const, inactive: true, faire: rien }]),
        ...(v.meuble.type === 'tapis' ? [{ cle: 'couleur', nom: 'Couleur', icone: 'teinte' as const, faire: faire('couleur') }] : []),
      ],
      gestes: [
        ...(entree.modeles.length > 1 ? [{ cle: 'modeles', nom: 'Modèle', icone: 'modele' as const, faire: ouvrir('modeles') }] : []),
        { cle: 'deplacer', nom: 'Déplacer', icone: 'main', faire: faire('deplacer') },
        // Le menu reste ouvert : on tourne souvent plusieurs fois.
        ...(source.accroche?.(id) ? [] : [{ cle: 'tourner', nom: 'Tourner', icone: 'tourner' as const, faire: () => ev.tourner({ meubleId: id }) }]),
        { cle: 'enlever', nom: 'Enlever', icone: 'supprimer', faire: faire('enlever') },
      ],
    };
  }
  function infos({ type, dehors, id }: Extract<Page, { genre: 'infos' }>): Contenu | null {
    const e = dehors ? entreeDehors(type) : entreeMeuble(type);
    const v = id === undefined ? null : lireMeublePose(source.etat(), id);
    if (!e || (id !== undefined && !v)) return null;
    return { titre: e.nom, tete: true, lignes: [], meuble: { lecture: lireMeuble(source.etat(), e), plus: v ? direPose(v) : [] } };
  }
  function lire(p: Page): Contenu | null {
    if (p.genre === 'infos') return infos(p);
    if (p.genre === 'versions') return versions(p.sorteId);
    if (p.genre === 'details') return detailsBatir(p.sorteId);
    if (p.genre === 'pose') return pose(p.id);
    const v = lireMeublePose(source.etat(), p.id);
    if (!v) return null;
    const { entree, meuble } = v;
    if (p.genre === 'modeles') return {
      // Reste ouvert : on compare les modèles sur place.
      titre: entree.modeles[meuble.modele] ?? entree.nom, tete: true, lignes: [], modeles: { entree, choisi: meuble.modele, prendre: (modele) => {
        ev.modele({ meubleId: p.id, modele });
        relire(true);
      } },
    };
    if (p.genre === 'remplacer') {
      if (!v.plusRiches.length) return null;
      const repere = reperer(v.plusRiches);
      // Sur la version juste au-dessus de celle que l'on a.
      return {
        ouvre: 0,
        titre: 'Plus riche', tete: true,
        lignes: v.plusRiches.map((x, i) => ({ cle: x.type, repere: i === repere.ligne && repere.dit(x), nom: x.entree.nom, dispo: x.dispo, image: { entree: x.entree }, infos: () => aller({ genre: 'infos', type: x.type }), faire: () => {
          fermer();
          ev.remplacer({ meubleId: p.id, type: x.type });
        } })),
      };
    }
    const a = v.amelioration;
    if (!a || typeof a === 'string') return null;
    return { titre: a.nom, tete: true, lignes: [], corps: { ...a, entree, modele: meuble.modele, faire: () => {
      fermer();
      ev.ameliorer({ meubleId: p.id, vers: a.vers });
    } } };
  }

  // ───────────── Dessin ─────────────
  function ligne(l: Ligne): HTMLElement {
    const b = bouton('cran', () => { if (!l.inactive) l.faire(); },
      l.image ? image(peintre, l.image.entree, l.image.modele) : icone(l.icone ?? 'loupe'),
      h('b', '', l.nom, l.sous ? h('small', 'cout-cran', l.sous) : null, l.repere ? h('small', '', 'ton niveau') : null), l.dispo ? h('span', `etat-cran ${l.dispo.ton}`, l.dispo.mot) : l.note ? h('span', 'etat-cran', l.note) : null,
      l.suite ? icone('retour') : null);
    b.dataset.cle = l.cle;
    b.classList.toggle('vise', !!l.courante);
    if (l.courante) b.setAttribute('aria-current', 'true');
    if (l.inactive) b.setAttribute('aria-disabled', 'true');
    if (l.dispo) {
      b.title = l.dispo.raison ?? l.dispo.texte;
      b.setAttribute('aria-label', `${l.nom} : ${l.sous ? `${l.sous}, ` : ''}${l.dispo.texte}${l.repere ? ', ton niveau' : ''}`);
    }
    if (!l.infos) return b;
    // À côté de la ligne, et non dedans : le toucher ne prend pas le meuble.
    const i = bouton('info-menu info-cran', l.infos, h('i', '', 'i'));
    i.setAttribute('aria-label', `À quoi sert : ${l.nom}`);
    i.dataset.cle = `infos/${l.cle}`;
    return h('div', 'rang-cran', b, i);
  }
  function geste(l: Ligne): HTMLElement {
    const b = bouton('action-meuble', l.faire, icone(l.icone!), h('span', '', l.nom));
    b.dataset.cle = l.cle;
    return b;
  }
  function panneau(c: NonNullable<Contenu['corps']>): HTMLElement {
    const fiche = MEUBLES[c.entree.id]!;
    // Les meubles simples n'ont pas encore de dessin par finition : deux images pareilles tromperaient.
    const visible = !!fiche.finition || fiche.amelioration === 'garniture';
    return h('div', 'corps-ameliorer',
      h('div', 'avant-apres', image(peintre, c.entree, c.modele, visible ? c.de : undefined), ...(visible ? [icone('fleche'), image(peintre, c.entree, c.modele, c.vers)] : []), h('p', '', h('span', c.dispo.ton, c.dispo.texte), h('span', 'doux', c.atout))),
      c.prix.length ? h('ul', 'prix-menu', ...c.prix.map((p) => {
        const l = h('li', p.manque ? 'manque' : '', imageRessource(peintre, p.ressource), h('b', '', p.compte), h('span', '', p.nom));
        l.setAttribute('aria-label', p.dit);
        l.title = p.dit;
        return l;
      })) : null);
  }
  function valider(c: NonNullable<Contenu['corps']>): HTMLElement {
    const oui = bouton('principal', c.faire, 'Améliorer');
    oui.dataset.cle = 'oui';
    oui.disabled = !c.permis;
    return oui;
  }
  function rangeeModeles(m: NonNullable<Contenu['modeles']>): Node[] {
    const { entree, choisi } = m;
    return [...(pages.length > 1 ? [] : [h('span', '', entree.nom)]), ...entree.modeles.map((n, i) => {
      const b = bouton('un-modele', () => m.prendre(i), image(peintre, entree, i));
      b.setAttribute('aria-label', n);
      b.title = n;
      b.dataset.cle = `modele/${i}`;
      presser(b, i === choisi);
      return b;
    })];
  }
  /** Redessine si quelque chose a changé, sans perdre ni la place ni la ligne au clavier. */
  function relire(force = false): void {
    const p = page();
    if (!p) return;
    const c = lire(p);
    if (!c) return void (pages.length > 1 ? reculer() : fermer());
    const neuve = JSON.stringify([p, c.titre, c.gestes?.map((g) => g.cle), c.lignes.map((l) => [l.cle, l.nom, l.note, l.sous, l.dispo, l.courante, l.repere, l.inactive, l.image?.modele]), c.infos, c.meuble, c.modeles && [c.modeles.entree.id, c.modeles.choisi], c.corps && [c.corps.dispo, c.corps.prix, c.corps.vers, c.corps.atout]]);
    if (neuve === signature) return;
    const memePage = signature.startsWith(JSON.stringify([p]).slice(0, -1));
    signature = neuve;
    const [defil, avait] = [fenetre.scrollTop, element.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.cle : null];
    peintre.oublier(element);
    nom.textContent = c.titre;
    tete.hidden = !c.tete;
    details = c.details;
    info.hidden = !details;
    croix.hidden = !c.meuble;
    element.setAttribute('aria-label', c.titre);
    retour.hidden = pages.length < 2;
    fenetre.replaceChildren(...(c.corps ? [panneau(c.corps)] : c.meuble ? [corpsInfos(peintre, c.meuble.lecture, c.meuble.plus)] : c.infos ? [h('div', 'infos-menu', ...c.infos.map(([n, dit]) => h('p', '', h('span', '', n), h('b', '', insecables(dit)))))] : [...c.lignes.map(ligne), ...(c.gestes ? [h('div', 'actions-meuble', ...c.gestes.map(geste))] : [])]));
    element.classList.toggle('choix-modele', pages.length > 1 && !!c.modeles);
    element.classList.toggle('large', !!emploi || !!c.meuble || c.lignes.some((l) => l.infos));
    fenetre.hidden = !fenetre.childElementCount;
    pied.replaceChildren(...(c.corps ? [valider(c.corps)] : c.modeles ? rangeeModeles(c.modeles) : []));
    pied.hidden = !c.modeles && !c.corps;
    replacer();
    if (memePage) {
      fenetre.scrollTop = defil;
      if (avait) viser(avait);
    } else {
      const vues = Math.round(fenetre.clientHeight / LIGNE);
      const haut = premiereVue(c.ouvre ?? 0, c.lignes.length, vues);
      fenetre.scrollTop = haut * LIGNE;
      // Au clavier, on part de la version en main si on la voit, sinon de la ligne d'ouverture.
      const main = c.lignes.findIndex((l) => l.courante);
      viser(c.lignes[main >= haut && main < haut + vues ? main : c.ouvre ?? 0]?.cle);
      if (reprise) {
        fenetre.scrollTop = reprise.defil;
        viser(reprise.cle);
        reprise = null;
      }
    }
    if (force) lu = 0;
    montrerSuite();
  }
  const boutons = (): HTMLButtonElement[] => [...element.querySelectorAll('button')].filter((b) => !b.hidden && !b.disabled);
  function viser(cle: string | undefined): void {
    const l = boutons();
    (l.find((b) => cle !== undefined && b.dataset.cle === cle) ?? l.find((b) => b !== retour && b !== info && b !== croix) ?? l[0])?.focus({ preventScroll: true });
  }
  function montrerSuite(): void {
    const [vu, tout, haut] = [fenetre.clientHeight, fenetre.scrollHeight, fenetre.scrollTop];
    plusHaut.hidden = haut < 4;
    plusBas.hidden = haut + vu > tout - 4;
    plusHaut.style.top = `${fenetre.offsetTop}px`;
    plusBas.style.top = `${fenetre.offsetTop + vu - plusBas.offsetHeight}px`;
  }
  fenetre.addEventListener('scroll', montrerSuite, { passive: true });

  function boiteAncre(): Boite {
    if (!(ancre instanceof HTMLElement)) return { x0: ancre.x - DOIGT, y0: ancre.y - DOIGT, x1: ancre.x + DOIGT, y1: ancre.y + DOIGT };
    const r = ancre.getBoundingClientRect();
    // En paysage, le tiroir est sur le côté : on se range à côté de lui, pas par-dessus ses cartes.
    const t = matchMedia('(orientation: landscape)').matches ? ancre.closest('.tiroir')?.getBoundingClientRect() : undefined;
    return { x0: (t ?? r).left, y0: r.top, x1: (t ?? r).right, y1: r.bottom };
  }
  function replacer(): void {
    const cadre = element.offsetParent?.getBoundingClientRect();
    if (element.hidden || !cadre) return;
    fenetre.style.maxHeight = '';
    const nb = fenetre.querySelectorAll('.cran').length;
    if (nb && !fenetre.querySelector('.actions-meuble')) fenetre.style.maxHeight = `${Math.min(nb, LIGNES_MAX) * LIGNE}px`;
    const p = placer(boiteAncre(), source.libre?.() ?? { x0: cadre.left, y0: cadre.top, x1: cadre.right, y1: cadre.bottom }, element.offsetWidth, element.offsetHeight);
    if (p.hauteur < element.offsetHeight) {
      const reste = Math.max(LIGNE, fenetre.offsetHeight - (element.offsetHeight - p.hauteur));
      // Des lignes entières.
      fenetre.style.maxHeight = `${nb ? Math.floor(reste / LIGNE) * LIGNE : reste}px`;
    }
    element.style.left = `${Math.round(p.x - cadre.left)}px`;
    element.style.top = `${Math.round(p.y - cadre.top)}px`;
    montrerSuite();
  }

  // ───────────── Ouvrir, revenir, fermer ─────────────
  let avantLui: Element | null = null;
  const dehors = (e: Event): void => {
    const ou = e.target as Node;
    // La carte qui l'a ouvert le referme elle-même.
    if (!element.contains(ou) && !(ancre instanceof HTMLElement && ancre.contains(ou))) fermer(false);
  };
  function ouvrir(p: Page, a: Ancre, e?: Emploi): void {
    const meme = pages.length > 0 && JSON.stringify(pages[0]) === JSON.stringify(p) && a === ancre && (pages.length === 1 || !!e);
    if (meme) return void fermer();
    emploi = e;
    if (element.hidden) avantLui = document.activeElement;
    [pages, defils] = [[p], []];
    ancre = a;
    signature = '';
    element.hidden = false;
    document.addEventListener('pointerdown', dehors, true);
    relire();
  }
  function aller(p: Page): void {
    defils = [...defils, fenetre.scrollTop];
    pages = [...pages, p];
    relire();
  }
  function reculer(): boolean {
    if (!pages.length) return false;
    if (pages.length === 1) fermer();
    else {
      const quittee = page()!;
      reprise = quittee.genre === 'infos' && quittee.id === undefined ? { defil: defils.at(-1) ?? 0, cle: `infos/${quittee.type}` } : null;
      [pages, defils] = [pages.slice(0, -1), defils.slice(0, -1)];
      relire();
    }
    return true;
  }
  function fermer(rendre = true): void {
    if (element.hidden) return;
    pages = [];
    signature = '';
    document.removeEventListener('pointerdown', dehors, true);
    const dedans = element.contains(document.activeElement);
    element.hidden = true;
    peintre.oublier(element);
    fenetre.replaceChildren();
    pied.replaceChildren();
    if (rendre && dedans && avantLui instanceof HTMLElement && avantLui.isConnected) avantLui.focus({ preventScroll: true });
    avantLui = null;
  }
  element.addEventListener('keydown', (e) => {
    const pas = { ArrowDown: 1, ArrowUp: -1, ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (e.key === 'Escape') reculer();
    else if (pas) {
      // De haut en bas, d'une ligne à l'autre ; de côté, on passe aussi par les « i ».
      const vertical = e.key === 'ArrowDown' || e.key === 'ArrowUp';
      const l = boutons().filter((b) => !vertical || !b.matches('.info-cran'));
      const ici = document.activeElement as HTMLButtonElement;
      const i = l.indexOf(vertical && ici.matches('.info-cran') ? (ici.previousElementSibling as HTMLButtonElement) : ici);
      l[(i + pas + l.length) % l.length]?.focus();
    } else return;
    e.preventDefault();
    e.stopPropagation();
  });
  element.addEventListener('contextmenu', (e) => e.preventDefault());

  const menu: MenuMeubler = {
    element, reculer, replacer, etat: () => source.etat(),
    get ouvert() { return !element.hidden; },
    versions: (sorteId, a, e) => ouvrir({ genre: 'versions', sorteId }, a, e),
    pose: (id, a) => ouvrir({ genre: 'pose', id }, a),
    fermer: () => fermer(),
    suivre(temps) {
      if (element.hidden || temps - lu < RELIRE) return;
      lu = temps;
      relire();
    },
  };
  MENUS.set(peintre, menu);
  return menu;
}
