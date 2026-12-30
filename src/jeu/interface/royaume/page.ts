import { direJour, iconeDuTemps } from '../ciel';
import { dessinerFile } from '../carteFile';
import type { Peintre } from '../../../catalogue/peintre';
import { type IdRessource, RESSOURCES } from '../../../donnees/ressources';
import { nombre as enEntier } from '../../../economie';
import { climatDe } from '../../../modele';
import type { Vec } from '../../../rendu/contrat';
import type { EtatJeu } from '../../contrat';
import { texteHeure, texteJour } from '../barre';
import { indiquerSuite } from '../defilement';
import { glisserDeCote, mouvementReduit } from '../glissement';
import { CHASSE_BRANCHEE, FAMILLES_BRANCHEES, MA_FAMILLE_BRANCHEE, METIERS_BRANCHES, NIVEAUX_BRANCHES } from '../ajouts';
import { bouton, h, presser } from '../dom';
import { icone } from '../icones';
import { insecables } from '../mode';
import { type Habitant, type LigneStock, type Manque, type NomJauge, type Ouvrage, type Rangement, type VueRoyaume, bref, joursEnMots, lireRoyaume, parRubrique } from './donnees';
import { type SourceCommerce, creerCommerce } from './commerce';
import { ARRIVEE } from './lettre';
import { creerChasse } from './chasse';
import { creerGens } from './gens';
import { creerFamilles } from './familles';
import { creerMaFamille } from './ma-famille';
import { creerChronique } from './chronique';
import { creerImpots } from './impots';
import { creerPrets } from './prets';
import { creerEstime } from './estime';
import { creerMaisons } from './maisons';
import { type EntreeBulle, creerBulle } from './bulle';
import { raisonDuPoint } from './points';
import { creerNomDePage, creerStandard } from './standard';
import { type NomIconeRoyaume, estIconeRoyaume, iconeRoyaume } from './icones';
import { MARCHAND_DESSINE, imageDe, imageRessource, portrait } from './images';
import { creerMetiers } from './metiers';
import { creerEntrepots } from './entrepots';
import type { Commande, Destination, Outils, Rubrique, SujetGens, Zoner } from './outils';
import { creerRang } from './rang';
import { type EcranRoyaume, type FicheRubrique, rubriquesRoyaume } from './rubriques';
import { type ResultatTache, ID_JOUEUR, lancerFete, lireMeteo, lireRichesse, ordonner, promisA, tableRangement, taillerOutilDeBois } from '../lectures';

/** La page Royaume, plein écran. Elle montre et ne change rien ; elle commence par ce qui manque. Où tout se range : `rubriques.ts`. */
export interface PageRoyaume {
  element: HTMLElement;
  ouvrir(etat: EtatJeu, onglet?: EcranRoyaume, sujet?: SujetGens): void;
  fermer(): void;
  /** Revient au premier onglet ; faux si on y était déjà : la page se ferme alors. */
  reculer(): boolean;
  /** À chaque image : rien si la page est fermée, sinon une lecture par seconde. */
  suivre(etat: EtatJeu, maintenant?: number): void;
}

const PAUSE = 1000;
const JAUGES: readonly [NomJauge, NomIconeRoyaume, string][] = [['repas', 'repas', 'Repas'], ['eau', 'eau', 'Eau'], ['fatigue', 'fatigue', 'Fatigue'], ['chaleur', 'chaleur', 'Chaleur']];

export function creerPageRoyaume(peintre: Peintre, o: { /** Le bouton Retour. */ ferme(): void; /** « Voir » : la page se referme et la carte va à cet endroit. */ montrer(ou: Vec): void; /** Prendre un objet en main et le poser : la page se ferme. */ poser?(type: string): void; /** Fermer la page et ouvrir le jeu là, avec une phrase s'il en faut une. */ mener?(ou: Destination, dit?: string): void; /** Fermer la page et ouvrir, sur la carte, le menu de ce groupe de bêtes. */ chasser?(groupeId: string, ou: Vec): void; /** Fermer la page, et envoyer ton personnage chez le marchand. */ versMarchand?(): void; /** « Lire » : ouvrir cette lettre, par-dessus la page. */ lire(id: string): void; /** Applique une commande de la simulation et rend sa réponse. Absent : la page ne fait que montrer. */ agir?(commande: Commande): ResultatTache; /** Choisir un coin sur la carte, puis revenir ici. */ zoner?: Zoner; /** Absent tant que la simulation n'a pas de marchand. */ commerce?: SourceCommerce; /** Les cinq rubriques du chapitre 4, et la liste des métiers ; à défaut, ce que disent les réglages. */ niveaux?: boolean; metiers?: boolean }): PageRoyaume {
  const niveaux = o.niveaux ?? NIVEAUX_BRANCHES;
  const plan = rubriquesRoyaume(niveaux, o.metiers ?? METIERS_BRANCHES, FAMILLES_BRANCHEES, MA_FAMILLE_BRANCHEE, CHASSE_BRANCHEE);
  /** Avec les niveaux, l'avoir grandit : les grands nombres s'écrivent comme dans la barre du haut. */
  const nombre = niveaux ? bref : (n: number): string => enEntier(n);
  const contenu = h('div', 'contenu');
  /** La réponse à la dernière commande. */
  const reponse = h('p', 'reponse-r');
  reponse.setAttribute('role', 'status');
  reponse.hidden = true;
  let effacer = 0;
  const date = h('span', 'date-royaume');
  const boutons = plan.map((r, i) => bouton('bi', () => toucherRubrique(i), estIconeRoyaume(r.icone) ? iconeRoyaume(r.icone) : icone(r.icone), h('span', '', r.nom)));
  const barre = h('nav', 'onglets', ...boutons);
  barre.setAttribute('aria-label', 'Rubriques du royaume');
  indiquerSuite(barre);
  /** Ce que la voix dit de chaque bouton : il ouvre une bulle ; celui de la rubrique où l'on est ramène à la carte. */
  const annoncer = (): void => boutons.forEach((b, i) => {
    const ici = i === rubriqueDe(onglet);
    if (ici) b.setAttribute('aria-label', `${plan[i]!.nom}. Revenir à la carte`);
    else b.removeAttribute('aria-label');
    if (ici || plan[i]!.ecrans.length < 2) for (const x of ['aria-haspopup', 'aria-expanded']) b.removeAttribute(x);
    else for (const [x, v] of [['aria-haspopup', 'menu'], ['aria-expanded', 'false']] as const) b.setAttribute(x, v);
  });
  const bulle = creerBulle(() => element);
  contenu.id = 'royaume-ecran';
  contenu.setAttribute('role', 'region');
  const element = h('div', 'plein royaume', h('header', '', bouton('retour', () => o.ferme(), icone('retour'), h('span', '', 'Retour')), h('h1', '', 'Royaume'), date), barre, reponse, contenu, ...bulle.elements);
  element.hidden = true;

  let onglet: EcranRoyaume = 'Aujourd’hui';
  const rubriqueDe = (e: EcranRoyaume): number => Math.max(0, plan.findIndex((r) => r.ecrans.some((x) => x.ecran === e)));
  let vue: VueRoyaume | null = null;
  let montre = '';
  let prochain = 0;
  /** « Tout montrer » : le temps de la partie, même en quittant la page. */
  let toutes = false;
  /** La ligne dépliée dans « Toi ». */
  let fileChoisie: string | null = null;
  /** Un doigt est posé : on ne remplace pas ce qu'il touche. */
  let appui = false;
  element.addEventListener('pointerdown', () => { appui = true; });
  for (const fin of ['pointerup', 'pointercancel', 'pointerleave'] as const) element.addEventListener(fin, () => { appui = false; });

  // ── Passer d'une page à sa voisine : au doigt, au clavier
  /** Là où l'on en était dans chaque écran de la rubrique ouverte. */
  const hauteurs = new Map<EcranRoyaume, number>();
  /** Jusque-là, la page glisse : on ne remplace pas ce qui bouge. */
  let glisse = 0;
  /** Toutes les pages qui existent, dans l'ordre des rubriques : après la dernière de « Mon rang » vient la première de « Gens ». */
  const pages = (): EcranRoyaume[] => plan.flatMap((r) => r.ecrans.flatMap((e) => e.ecran ?? []));
  const voisin = (sens: 1 | -1): EcranRoyaume | undefined => { const la = pages(); return la[la.indexOf(onglet) + sens]; };
  /** La rubrique ouverte a plusieurs pages : leur nom est en haut, et l'on passe à la voisine. */
  const plusieurs = (): boolean => niveaux && plan[rubriqueDe(onglet)]!.ecrans.length > 1;
  /** Le point rouge d'une page : elle a quelque chose « À faire ». */
  function pourquoi(e: EcranRoyaume): string {
    if (!dernier || !vue) return '';
    const n = rubriques[e]?.presse?.(dernier);
    return n === undefined ? raisonDuPoint(e, dernier, vue) : n ? `${n} chose${n > 1 ? 's' : ''} à faire` : '';
  }
  /** Un bouton du bas : la bulle de sa rubrique. Celui où l'on est : une bulle ouverte se referme ; sinon Royaume se ferme, et l'on se retrouve en Agir. */
  function toucherRubrique(i: number): void {
    if (i !== rubriqueDe(onglet)) return plan[i]!.ecrans.length > 1 ? choisirPage(i) : aller(premier(plan[i]!));
    if (bulle.fermer(true)) return;
    if (o.mener) o.mener('agir');
    else o.ferme();
  }
  /** Les pages de cette rubrique, dans la bulle posée sur son bouton. `rendre` : ce qui l'ouvre, quand ce n'est pas lui. */
  function choisirPage(i: number, rendre?: () => HTMLElement | undefined): void {
    bulle.basculer(boutons[i]!, plan[i]!.nom, plan[i]!.ecrans.map((e): EntreeBulle => {
      const { ecran: vers } = e;
      const raison = vers ? pourquoi(vers) : '';
      return { cle: `ecran/${vers ?? e.nom}`, nom: e.nom, dessin: estIconeRoyaume(e.icone) ? iconeRoyaume(e.icone) : icone(e.icone), ...(vers && { ici: vers === onglet, raison, aller: () => aller(vers) }) };
    }), rendre);
  }
  const page = (): HTMLElement | null => contenu.firstElementChild as HTMLElement | null;
  const animer = (el: HTMLElement, de: number, vers: number, duree: number): Animation => {
    glisse = performance.now() + duree + 40;
    return el.animate([{ transform: `translateX(${de}px)` }, { transform: `translateX(${vers}px)` }], { duration: duree, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' });
  };
  const suivreDoigt = (dx: number): void => {
    if (!mouvementReduit() && page()) page()!.style.transform = dx ? `translateX(${dx}px)` : '';
  };
  glisserDeCote(contenu, {
    // Dans un écran intérieur (salaire, travaux, avis), un geste de travers ferait perdre ce qu'on y écrit.
    permis: () => !!vue && !contenu.querySelector('.ecran-r'),
    voisin: (sens) => !!voisin(sens),
    suivre: suivreDoigt,
    revenir(dx) {
      suivreDoigt(0);
      if (!mouvementReduit() && page()) animer(page()!, dx, 0, 160);
    },
    tourner(sens, dx) {
      suivreDoigt(0);
      aller(voisin(sens)!, undefined, dx);
    },
  });
  addEventListener('keydown', (e) => {
    const sens = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (!sens || element.hidden || !niveaux || !vue || bulle.ouverte || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    // Un champ garde ses flèches ; une lettre ou une question par-dessus la page aussi.
    if ((e.target as Element | null)?.closest?.('input, select, textarea') || document.querySelector('.voile:not([hidden])')) return;
    e.preventDefault();
    const vers = voisin(sens);
    if (!vers) return;
    aller(vers, undefined, 0);
  });

  /** Où se trouve chaque chose en ce moment : les gens bougent, les boutons restent. */
  const lieux = new Map<string, Vec>();
  /** Les images déjà peintes servent d'une seconde à l'autre. */
  const images = new Map<string, HTMLCanvasElement>();
  const garder = (cle: string, faire: () => HTMLCanvasElement): HTMLCanvasElement => {
    let c = images.get(cle);
    if (!c) images.set(cle, (c = faire()));
    return c;
  };
  const dessinRes = (ou: string, id: IdRessource): HTMLCanvasElement => garder(`${ou}/${id}`, () => imageRessource(peintre, id));
  const dessinGens = (ou: string, p: Habitant): HTMLCanvasElement => garder(`${ou}/${p.id}`, () => portrait(peintre, p.id, p.nom, p.personne));

  const allerVoir = (cle: string): void => {
    const ou = lieux.get(cle);
    if (!ou) return;
    o.ferme();
    o.montrer(ou);
  };
  const std = creerStandard({ peindre: () => peindre(), voir(cle, ou) { lieux.set(cle, { x: ou.x, y: ou.y }); return () => allerVoir(cle); } });
  const voir = (cle: string, quoi: string): HTMLElement => {
    const b = bouton('voir', () => allerVoir(cle), 'Voir');
    b.dataset.cle = cle;
    b.setAttribute('aria-label', `Voir sur la carte : ${quoi}`);
    return b;
  };
  const section = (titre: string, ...corps: (HTMLElement | null)[]): HTMLElement => h('section', '', h('h2', '', titre), ...corps);
  const cadre = (classe: string, lignes: HTMLElement[]): HTMLElement => h('div', `cadre-r ${classe}`, ...lignes);
  const vide = (texte: string): HTMLElement => h('p', 'vide-r', texte);
  const jauge = (part: number, classe = ''): HTMLElement => {
    const plein = h('i', '');
    plein.style.width = `${Math.round(Math.max(0, Math.min(1, part)) * 100)}%`;
    return h('span', `jauge-r ${classe}`, plein);
  };

  const boutonLire = (id: string, titre: string, lue: boolean): HTMLElement => {
    const b = bouton('voir', () => o.lire(id), lue ? 'Relire' : 'Lire');
    b.dataset.cle = `lettre/${id}`;
    b.setAttribute('aria-label', `${lue ? 'Relire' : 'Lire'} : ${titre}`);
    return b;
  };

  // ── Morceaux partagés
  /** L'annonce d'une lettre mène à la lettre. */
  const aSavoir = (m: Manque, l: VueRoyaume['courrier'][number] | undefined): HTMLElement => {
    return l ? h('div', 'ligne-r info', iconeRoyaume('lettre'), h('p', '', m.phrase), boutonLire(l.id, l.titre, false)) : manque(m);
  };
  /** Les alertes de la richesse portent le bouton qui fait la chose. */
  const boutonRichesse = (m: Manque): HTMLElement | null => {
    if (!niveaux) return null;
    if (m.maFamille && MA_FAMILLE_BRANCHEE) { const b = bouton('voir', () => aller('Ma famille'), 'Voir'); b.dataset.cle = `famille/${m.id}`; b.setAttribute('aria-label', 'Voir ma famille'); return b; }
    const [sorte] = m.id.split(':');
    if (sorte === 'fete' && !o.agir) return null;
    const rang = sorte === 'rang' ? lireRichesse(dernier!)?.rangPropose : null;
    if (rang) return boutonLire(rang.lettreId, rang.titre, false);
    if (!['niveau', 'sous_le_seuil', 'rang', 'fete'].includes(sorte!)) return null;
    const b = sorte === 'fete' ? bouton('voir', () => void outils.agir(lancerFete, 'C’est la fête !'), 'Fêter') : bouton('voir', () => aller('Mon rang'), 'Voir');
    b.dataset.cle = `richesse/${m.id}`;
    if (sorte !== 'fete') b.setAttribute('aria-label', 'Voir mon rang');
    return b;
  };
  /** Des quantités qui manquent : droit sur le lieu, ou sur la liste s'il y en a plusieurs. */
  const boutonEntrepots = (lieux: readonly string[]): HTMLElement => {
    const b = bouton('voir', () => aller('Réserves', lieux.length === 1 ? { ecran: 'entrepot', id: lieux[0]! } : undefined), 'Voir');
    b.dataset.cle = 'manque/entrepots';
    b.setAttribute('aria-label', 'Voir les quantités à garder');
    return b;
  };
  const manque = (m: Manque): HTMLElement =>
    h('div', `ligne-r ${m.niveau}`, m.ressource ? dessinRes('manque', m.ressource) : iconeRoyaume(m.niveau === 'info' ? 'savoir' : 'alerte'), h('p', '', insecables(m.phrase)), m.entrepots ? boutonEntrepots(m.entrepots) : m.ou ? voir(`manque/${m.id}`, m.phrase) : boutonRichesse(m));
  const ouvrage = (x: Ouvrage): HTMLElement =>
    h('div', 'ligne-r ouvrage', h('div', 'texte-r', h('p', '', h('b', '', x.nom), h('span', 'doux', x.detail)), x.avancement === undefined ? null : jauge(x.avancement),
      x.manque ? h('p', 'manque-r', x.manque) : null, x.raison ? h('p', 'doux', x.raison) : null), voir(`ouvrage/${x.id}`, x.nom));
  const ligneStock = (ou: string, l: LigneStock): HTMLElement => h('div', `stock-r${l.quantite ? '' : ' aucun'}`, dessinRes(ou, l.id), h('span', '', l.nom, l.manque ? h('small', 'manque-r', `il en manque ${nombre(l.manque)}`) : l.ou ? h('small', '', l.ou) : null), h('b', '', nombre(l.quantite)));
  const habitant = (p: Habitant): HTMLElement =>
    h('div', 'ligne-r', dessinGens('resume', p), h('p', '', h('b', '', p.nom), h('span', 'doux', p.phrase)), h('span', `etat-r ${p.va}`, p.etat));
  /** L'état du toit, et le bouton pour le réparer. */
  const toitDe = (l: VueRoyaume['logements'][number]): HTMLElement | null => {
    if (!l.toit) return null;
    const r = l.reparer;
    const b = r && o.agir && r.tacheId === undefined ? bouton('plat-r', () => void outils.agir((e) => ordonner(e, ID_JOUEUR, r.demande), 'Ton personnage va s’en occuper.'), 'Réparer') : null;
    if (b) {
      b.dataset.cle = `toit/${l.id}`;
      b.disabled = !r!.possible;
    }
    return h('div', 'toit-r', h('p', 'doux', r ? `${r.phrase}${r.tacheId === undefined ? (r.raison ? ` ${r.raison}` : '') : ' La réparation est demandée.'}` : 'Son toit est en bon état.'), jauge(l.toit.etat, l.toit.etat < 0.25 ? 'mal' : l.toit.etat < 0.45 ? 'gene' : ''), b);
  };
  const logements = (v: VueRoyaume): HTMLElement =>
    v.logements.length ? cadre('', v.logements.map((l) => h('div', 'ligne-r ouvrage', icone('maison'), h('div', 'texte-r', h('p', '', h('b', '', l.nom), h('span', 'doux', l.detail)), l.avancement === undefined ? null : jauge(l.avancement), toitDe(l)), voir(`logement/${l.id}`, l.nom)))) : vide(v.vit ? 'Aucune maison pour le moment. On dort dehors.' : 'Aucune maison pour le moment.');

  // ── Les rubriques
  const dire = (texte: string, refus: boolean): void => {
    reponse.textContent = texte;
    reponse.classList.toggle('refus', refus);
    reponse.hidden = !texte;
    clearTimeout(effacer);
    if (texte) effacer = window.setTimeout(() => { reponse.hidden = true; }, 6000);
  };
  const tuile = (valeur: string, texte: string, alerte = false): HTMLElement => h('div', '', h('b', alerte ? 'manque-r' : '', valeur), h('span', '', texte));
  /** Ce qui viendra se ranger ici : en gris, sans réponse au doigt. */
  const bientot = (noms: readonly string[]): HTMLElement => section('Plus tard', cadre('', noms.map((nom) => {
    const b = bouton('ligne-r gris-r', () => {}, h('span', 'texte-r', nom));
    b.disabled = true;
    return b;
  })));
  /** Aujourd'hui et demain, en deux lignes ; rien dans un pays sans météo. */
  function leTemps(): HTMLElement | null {
    const m = dernier && lireMeteo(dernier);
    return m ? section('Le temps', cadre('', [['Aujourd’hui', m.aujourdhui] as const, ['Demain', m.demain] as const].map(([nom, j]) => h('div', 'ligne-r', icone(iconeDuTemps(j.temps)), h('p', '', h('b', '', nom), h('span', 'doux', direJour(j))))))) : null;
  }
  function aujourdhui(v: VueRoyaume): HTMLElement {
    // La lettre d'un rang a déjà sa ligne, avec « Lire ».
    const propose = niveaux ? lireRichesse(dernier!)?.rangPropose : null;
    const aLire = v.courrier.find((l) => !l.lue && l.id !== propose?.lettreId);
    const dites = propose && !aLire ? v.aSavoir.filter((m) => m.id !== 'lettre') : v.aSavoir;
    const n = v.habitants.length;
    const lues = v.courrier.filter((l) => l.lue);
    // D'abord ce qui manque, puis de quoi bâtir et manger ; jamais une ligne vide.
    const rang = (l: LigneStock): number => (l.manque ? 0 : ['bois', 'pierre', 'paille', 'planches'].includes(l.id) ? 1 : 2);
    const base = [...v.reserves].sort((x, y) => rang(x) - rang(y)).slice(0, 6);
    return h('div', '',
      h('div', v.vit ? 'resume-r' : 'resume-r trois', tuile(nombre(n), n > 1 ? 'habitants' : 'habitant'), v.vit ? tuile(nombre(v.couchages), `${v.couchages > 1 ? 'lits' : 'lit'} pour ${nombre(n)}`, v.couchages < n) : null,
        tuile(majuscule(joursEnMots(v.nourriture)), 'à manger', v.faim), tuile(nombre(v.pieces), v.pieces > 1 ? 'pièces' : 'pièce')),
      h('div', 'colonnes-r',
        h('div', '', v.file ? section('Toi', cadre('file-r', [dessinerFile((id, cle) => dessinRes(`file/${cle}`, id), v.file, { ...(o.agir && { agir: (f: Commande, dit: string) => void outils.agir(f, dit) }), voir: o.montrer, choisie: fileChoisie, choisir(c) { fileChoisie = c; peindre(); } })])) : null, section('Ce qui manque', v.manques.length ? cadre('alerte-r', v.manques.map(manque)) : cadre('', [h('div', 'ligne-r', iconeRoyaume('valide'), h('p', '', 'Rien ne manque pour le moment.'))])),
          leTemps(), dites.length ? section('À savoir', cadre('', dites.map((m) => aSavoir(m, m.id === 'lettre' ? aLire : undefined)))) : null, lues.length || v.arrivee ? section('Lettres', cadre('', [...(v.arrivee ? [{ id: ARRIVEE.id, titre: ARRIVEE.titre, date: 'Le premier jour', reste: 0 }] : []), ...lues].map((l) => h('div', 'ligne-r', iconeRoyaume('lettre'), h('p', '', h('b', '', l.titre), h('span', 'doux', l.reste ? `${l.date}. Il reste ${nombre(l.reste)} m² à choisir.` : `${l.date}.`)), boutonLire(l.id, l.titre, true))))) : null),
        h('div', '', section('Travaux en cours', v.ouvrages.length ? cadre('', v.ouvrages.map(ouvrage)) : vide(v.vit ? 'Aucun chantier, aucun champ, rien de désigné.' : 'Aucun travail demandé. Choisis un arbre, un rocher ou un buisson sur la carte.')),
          section('Réserves', base.length ? cadre('deux', base.map((l) => ligneStock('base', l))) : vide('Les réserves sont vides.'))),
        h('div', '', section('Habitants', cadre('', v.habitants.map(habitant))), section('Logements', logements(v)))));
  }
  /** Tout ce que l'on garde, meuble par meuble : ce qui s'abîme d'abord. */
  function gardees(g: NonNullable<VueRoyaume['garde']>, m: VueRoyaume['mineraux']): HTMLElement[] {
    // Les rangements des minéraux ont leur section : on ne les montre pas deux fois.
    const aPart = new Set(m?.rangements.map((r) => r.stockId));
    const lieux = g.lieux.map((l) => ({ ...l, reserves: l.reserves.filter((r) => !aPart.has(r.stockId)) })).filter((l) => l.reserves.length);
    const ranger = o.agir && g.ranger ? bouton('principal', () => void outils.agir((e) => ordonner(e, ID_JOUEUR, { genre: 'ranger' }), 'Ton personnage va tout rentrer.'), 'Tout ranger') : null;
    if (ranger) ranger.dataset.cle = 'tout-ranger';
    return [
      ...(g.perd.length ? [section('Se gâte bientôt', cadre('', g.perd.map((p) => h('div', 'ligne-r', dessinRes('perd', p.ressource), h('p', '', p.phrase)))), ranger)] : ranger ? [section('Par terre', ranger)] : []),
      ...(m ? lesMineraux(m) : []),
      ...lieux.map((l) => section(l.nom, cadre('', l.reserves.map((r) => h('div', 'ligne-r garde-r', r.principale ? dessinRes(`garde/${r.stockId}`, r.principale) : icone('reserve'),
        h('div', 'texte-r', h('p', '', h('b', '', r.nom), h('span', 'doux', r.contenu.length ? r.contenu.map((d) => `${d.nom} ${d.quantite < 1 ? 'moins de 1' : nombre(Math.floor(d.quantite))}${d.jours === undefined ? '' : `, ${d.garde}`}`).join(' · ') : 'Vide'), ((t) => (t ? h('span', 'doux', t) : null))(r.objetId === undefined && dernier ? promisA(dernier, r.stockId) : null)), r.capacite ? jauge(r.occupe / r.capacite, r.occupe >= r.capacite ? 'plein-r' : '') : null),
        h('b', 'total-garde', r.capacite ? `${nombre(Math.floor(r.occupe))}/${nombre(r.capacite)}` : nombre(Math.floor(r.occupe))), voirEn(`garde/${r.stockId}`, r.nom, r)))))),
      section('Où va quoi ?', ouRanger(m)),
    ];
  }
  /** Le parc, l'appentis, le râtelier et l'écrin : chaque sorte sur sa ligne ; puis les pierres à tailler et les filons de la mine. */
  function lesMineraux(m: NonNullable<VueRoyaume['mineraux']>): HTMLElement[] {
    return [
      ...m.rangements.map((r) => section(r.nom, cadre('mineral-r', [
        h('div', 'ligne-r', h('div', 'texte-r', h('p', '', r.contenu.length ? `${nombre(r.occupe)} sur ${nombre(r.capacite ?? r.occupe)}` : 'Rien dedans pour le moment.'), r.capacite ? jauge(r.occupe / r.capacite, r.occupe >= r.capacite ? 'plein-r' : '') : null), voirEn(`mineral/${r.id}`, r.nom, r.ou)),
        ...r.contenu.map((l) => ligneStock(`mineral/${r.id}`, l)),
      ]))),
      ...(m.pierres.length ? [section('Pierres à tailler', cadre('', m.pierres.map((p) => h('div', 'ligne-r', dessinRes('tailler', p.brute), h('p', '', h('b', '', p.nom), h('span', 'doux', `${nombre(Math.floor(p.brutes))} ${p.brutes >= 2 ? 'morceaux bruts' : 'morceau brut'}, il en faut ${nombre(p.nombre)} pour une pierre. Déjà taillées : ${nombre(Math.floor(p.finies))}.`), p.raison ? h('span', 'manque-r', p.raison) : null)))))] : []),
      ...m.etages.map((e) => section(`Filons, étage −${Math.abs(e.n)}`, cadre('', e.filons.map((f) => h('div', 'ligne-r', dessinRes(`mine/${f.id}`, f.ressource), h('div', 'texte-r', h('p', '', h('b', '', RESSOURCES[f.ressource].nom), h('span', 'doux', `Il reste ${nombre(Math.ceil(f.reste))} sur ${nombre(f.taille)}`), f.raison ? h('span', 'manque-r', f.raison) : null), jauge(f.reste / Math.max(1, f.taille)))))))),
    ];
  }
  const voirEn = (cle: string, quoi: string, ou: Vec): HTMLElement => {
    lieux.set(cle, { x: ou.x, y: ou.y });
    return voir(cle, quoi);
  };
  let table = false;
  /** Quoi se range où, et combien de temps : à déplier. */
  function ouRanger(m: VueRoyaume['mineraux']): HTMLElement {
    const b = bouton('lien-r', () => { table = !table; peindre(); }, table ? 'Replier' : 'Voir ce qui se garde, et où');
    b.dataset.cle = 'table';
    return h('div', '', b, table && m?.places.length ? cadre('places-r', m.places.map((p) => h('div', 'ligne-r', dessinRes(`place/${p.type}`, p.ressources[0]!), h('p', '', h('b', '', p.nom), h('span', 'doux', `${majuscule(p.ou)}, ${nombre(p.place)} places : ${p.ressources.map((x) => RESSOURCES[x].nom.toLowerCase()).join(', ')}.`))))) : null, table ? cadre('', tableRangement().map((l) => h('div', 'ligne-r', dessinRes('table', l.ressource), h('p', '', h('b', '', l.nom), h('span', 'doux', `${l.meubles.slice(0, 3).map((m) => `${m.nom} : ${m.garde}`).join(' · ') || 'À l’abri'} · par terre : ${l.durees.dehors.garde}`))))) : null);
  }
  /** Les cinq outils : ce qu'on a, son état, et de quoi en avoir un autre. */
  const lesOutils = (v: NonNullable<VueRoyaume['outils']>): HTMLElement => section('Outils', cadre('', v.familles.map((f) => {
    const t = f.taille;
    const b = o.agir && !f.outils.length ? bouton('plat-r', () => void outils.agir((e) => taillerOutilDeBois(e, f.outil), 'Il s’y met tout de suite.'), t.avancement === undefined ? 'Tailler en bois' : 'Il le taille') : null;
    if (b) {
      b.dataset.cle = `outil/${f.outil}`;
      b.disabled = !t.faisable || t.avancement !== undefined;
    }
    const meilleur = f.outils[0];
    return h('div', 'ligne-r', garder(`outil/${f.outil}/${meilleur?.qualite ?? 'bois'}`, () => imageDe(peintre, { genre: 'outil', outil: f.outil, qualite: meilleur?.qualite ?? 'bois', usure: 0 })),
      h('div', 'texte-r', h('p', '', h('b', '', meilleur ? f.outils.map((x) => x.nom).join(', ') : f.nom), h('span', meilleur ? 'doux' : 'manque-r', meilleur ? meilleur.phrase : insecables(f.manque ?? 'Il manque.'))), meilleur ? jauge(meilleur.etat, meilleur.etat < 0.2 ? 'mal' : meilleur.etat < 0.4 ? 'gene' : '') : null), b);
  })), ...v.commandes.map((c) => h('p', 'doux', `${c.nom} : ${c.raison ?? `${Math.round(c.avancement * 100)} % fait`}`)));
  const lesBetes = (l: VueRoyaume['betes']): HTMLElement => section('Bêtes et charrettes', cadre('', l.map((b) => h('div', 'ligne-r', icone(b.icone ?? (b.nom === 'Charrette' ? 'charrette' : 'sabot')),
    h('div', 'texte-r', h('p', '', h('b', '', b.nom), h('span', b.refus ? 'manque-r' : 'doux', b.refus ?? b.phrase)), jauge(b.part, b.nom !== 'Charrette' && b.part < 0.3 ? 'mal' : '')), voirEn(`bete/${b.id}`, b.nom, b.ou)))));
  const laMontagne = (l: VueRoyaume['filons']): HTMLElement => section('Filons connus', cadre('', l.map((f, i) => h('div', 'ligne-r', dessinRes(`filon/${i}`, f.ressource), h('p', '', h('b', '', RESSOURCES[f.ressource].nom), h('span', f.raison ? 'manque-r' : 'doux', f.raison ?? { pauvre: 'Un filon pauvre.', bon: 'Un bon filon.', riche: 'Un filon riche.' }[f.richesse])), voirEn(`filon/${i}`, 'le filon', f)))));
  const laPeche = (p: NonNullable<VueRoyaume['peche']>): HTMLElement => section('Pêche et collets', cadre('', [
    h('div', 'ligne-r', icone('poisson'), h('p', '', h('b', '', 'Ligne à pêche'), h('span', 'doux', p.raison ?? (p.ligne === undefined ? 'Il la noue avant de partir, avec du bois et de l’osier.' : `Usée à ${Math.round(p.ligne * 100)} %`))), p.berge ? voirEn('berge', 'la berge', p.berge.pied) : null),
    h('div', 'ligne-r', icone('collet'), h('p', '', h('b', '', 'Collets'), h('span', 'doux', `${p.poses} sur 6 tendus${p.prets ? `, ${p.prets} prêt${p.prets > 1 ? 's' : ''}` : ''}`)))]));
  const outillage = (v: VueRoyaume): (HTMLElement | null)[] => [v.outils ? lesOutils(v.outils) : null, v.peche ? laPeche(v.peche) : null];
  function reserves(v: VueRoyaume): HTMLElement {
    const ailleurs = v.rangements.filter((r) => !v.mineraux?.rangements.some((x) => x.stockId === r.id));
    const groupes = parRubrique(v.reserves, toutes, !!v.mineraux);
    // Sous les pastilles : on la trouve sans défiler, et ce que l'on a reste en haut.
    const bascule = bouton('lien-r tout-montrer', () => { toutes = !toutes; peindre(); }, toutes ? 'Montrer seulement ce que j’ai' : 'Tout montrer');
    bascule.dataset.cle = 'toutes';
    bascule.setAttribute('aria-expanded', String(toutes));
    const rangement = (r: Rangement): HTMLElement =>
      h('div', 'ligne-r ouvrage', h('div', 'texte-r', h('p', '', h('b', '', r.nom), h('span', 'doux', r.capacite === undefined ? (r.contenu.length ? r.contenu.map((l) => `${l.nom} ${nombre(l.quantite)}`).join(', ') : 'Vide') : `${nombre(r.occupe)} sur ${nombre(r.capacite)}${r.contenu.length ? ` : ${r.contenu.map((l) => l.nom.toLowerCase()).join(', ')}` : ', vide'}`)),
        r.capacite ? jauge(r.occupe / r.capacite, r.occupe >= r.capacite ? 'plein-r' : '') : null), voir(`rangement/${r.id}`, r.nom));
    return h('div', '',
      h('div', 'resume-r trois', tuile(majuscule(joursEnMots(v.nourriture)), 'à manger', v.faim), tuile(nombre(v.reserves.filter((l) => l.quantite).length), v.reserves.filter((l) => l.quantite).length > 1 ? 'ressources' : 'ressource'), tuile(nombre(v.pieces), v.pieces > 1 ? 'pièces' : 'pièce')), bascule,
      h('div', 'colonnes-r deux-un',
        h('div', '', ...(groupes.length ? groupes.map((g) => section(g.titre, cadre('deux', g.lignes.map((l) => ligneStock('reserve', l))))) : [vide('Les réserves sont vides.')])),
        h('div', '', entrepots.section(), ...(v.garde ? gardees(v.garde, v.mineraux) : []), ...(niveaux ? [] : [...outillage(v), v.betes.length ? lesBetes(v.betes) : null]), v.filons.length ? laMontagne(v.filons) : null, v.terreDeCote ? h('p', 'doux', `Terre de côté : de quoi combler ${nombre(v.terreDeCote)} m².`) : null, ...(v.garde ? [] : [...(v.mineraux ? lesMineraux(v.mineraux) : []), section('Où c’est rangé', ailleurs.length ? cadre('', ailleurs.map(rangement)) : vide('Aucune réserve.'))]))));
  }
  const fiche = (p: Habitant, plus: (HTMLElement | null)[]): HTMLElement =>
    h('article', 'cadre-r personne-r', h('div', 'ligne-r', dessinGens('fiche', p), h('p', '', h('b', '', p.nom), h('span', 'doux', p.metier)), h('span', `etat-r ${p.va}`, p.etat)),
      h('p', 'fait-r', h('span', '', p.phrase), voir(`gens/${p.id}`, p.nom)),
      vue?.vit ? h('div', 'jauges-r', mesure(iconeRoyaume('humeur'), 'Humeur', p.humeur), ...JAUGES.flatMap(([id, ic, nom]) => { const part = p.jauges[id]; return part === undefined ? [] : [mesure(iconeRoyaume(ic), nom, part)]; }), mesure(iconeRoyaume('sante'), 'Santé', p.sante)) : null,
      vue?.vit && p.fatigue ? h('p', 'doux', p.fatigue) : null,
      p.ordres ? h('p', 'doux', `${nombre(p.ordres)} ordre${p.ordres > 1 ? 's' : ''} à suivre${p.attend ? ', pas encore entendu' : ''}.`) : null, ...plus);
  const mesure = (ic: SVGElement | null, nom: string, part: number): HTMLElement => {
    const b = h('span', 'mesure-r', ic, h('span', '', nom), jauge(part, part < 0.25 ? 'mal' : part <= 0.5 ? 'gene' : ''));
    b.setAttribute('role', 'img');
    b.setAttribute('aria-label', `${nom} : ${Math.round(part * 100)} sur 100`);
    return b;
  };
  /** Moins, le nombre, plus ; le nombre s'écrit aussi au clavier. */
  const compteur: Outils['compteur'] = ({ cle, nom, valeur, min, max, regler }) => {
    const pas = (d: number, signe: string, dit: string): HTMLButtonElement => {
      const b = bouton('', () => regler(Math.max(min, Math.min(max, valeur + d))), signe);
      b.dataset.cle = `${cle}/${dit}`;
      b.setAttribute('aria-label', `${nom} : ${dit}`);
      b.disabled = d < 0 ? valeur <= min : valeur >= max;
      return b;
    };
    const champ = h('input');
    Object.assign(champ, { type: 'text', inputMode: 'numeric', value: String(valeur), autocomplete: 'off' });
    champ.dataset.cle = `${cle}/champ`;
    champ.setAttribute('aria-label', nom);
    champ.addEventListener('focus', () => champ.select());
    champ.addEventListener('change', () => { const n = parseInt(champ.value, 10); regler(Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : valeur); });
    champ.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') champ.blur(); });
    return h('div', 'compteur-r', pas(-1, '−', 'moins'), champ, pas(1, '+', 'plus'));
  };
  const outils: Outils = {
    std, ...(o.mener && { mener: o.mener }), dire: (texte) => dire(texte, false), aller: (vers, sujet) => aller(vers, sujet), ...(o.versMarchand && { versMarchand: o.versMarchand }), montrer(cle, ou) { lieux.set(cle, ou); allerVoir(cle); },
    nombre, lire: (id) => o.lire(id), peindre: () => peindre(), section, cadre, vide, tuile, compteur, dessinRes, peutAgir: !!o.agir, ...(o.zoner && { zoner: o.zoner }), ...(o.poser && { poser: o.poser }), quitter: () => o.ferme(),
    agir(commande, dit) {
      const r = o.agir?.(commande) ?? null;
      if (r) dire(r.ok ? (r.avis ?? dit ?? '') : r.raison, !r.ok);
      // L'état a changé : on relit à la prochaine image.
      prochain = 0;
      montre = '';
      return r;
    },
    voir(cle, quoi, ou) { lieux.set(cle, ou); return voir(cle, quoi); },
    dessinGens: (ou, p) => garder(`${ou}/${p.id}`, () => portrait(peintre, p.id, p.nom, p.personne)),
    marchand: () => garder('marchand', () => portrait(peintre, 'marchand', 'Le marchand', MARCHAND_DESSINE)),
  };
  const { rang, echelle } = creerRang(outils, () => vue?.habitants.find((p) => p.id === ID_JOUEUR));
  const entrepots = creerEntrepots(outils);
  const rubriques: Partial<Record<EcranRoyaume, Rubrique>> = { Gens: creerGens(outils, fiche, () => vue?.habitants ?? []), Commerce: creerCommerce(outils, o.commerce), 'Mon rang': rang, Échelle: echelle, Métiers: creerMetiers(outils), Familles: creerFamilles(outils), 'Ma famille': creerMaFamille(outils), Chronique: creerChronique(outils), Impôts: creerImpots(outils), Prêts: creerPrets(outils), 'Estime et réputation': creerEstime(outils), Logements: creerMaisons(outils, () => vue, FAMILLES_BRANCHEES && niveaux), Réserves: entrepots, Chasse: creerChasse(outils, (g) => garder(`gibier/${g}`, () => imageDe(peintre, { genre: 'gibier', quoi: g })), o.chasser) };
  function gens(v: VueRoyaume): HTMLElement {
    return h('div', '', rubriques.Gens!.corps(), v.passants.some((p) => !p.candidat) ? section('De passage', cadre('', v.passants.filter((p) => !p.candidat).map((p) => h('div', 'ligne-r', h('p', '', h('b', '', p.nom), h('span', 'doux', p.phrase)))))) : null);
  }
  function corps(v: VueRoyaume): HTMLElement {
    switch (onglet) {
      case 'Aujourd’hui': return aujourdhui(v);
      case 'Réserves': return entrepots.ouverte ? entrepots.corps() : reserves(v);
      case 'Gens': return gens(v);
      case 'Outils': return v.outils || v.peche ? h('div', 'colonnes-r deux-un', h('div', '', ...outillage(v))) : vide('Aucun outil à montrer pour le moment.');
      case 'Bêtes': return v.betes.length ? h('div', 'une-r', lesBetes(v.betes)) : vide('Ni bête ni charrette pour le moment. Le marchand en vend ; pour des poules, des moutons ou une vache, fais d’abord un enclos.');
      default: return rubriques[onglet]!.corps();
    }
  }
  /** Le corps, et ce qui viendra plus tard en dessous. */
  function ecran(v: VueRoyaume): HTMLElement {
    if (!niveaux) return corps(v);
    const r = plan[rubriqueDe(onglet)]!;
    const fiche = r.ecrans.find((e) => e.ecran === onglet);
    const c = corps(v);
    // Un écran intérieur a déjà son titre et sa flèche.
    const nom = fiche && plusieurs() && !c.classList.contains('ecran-r') && !c.querySelector('.ecran-r') ? creerNomDePage(fiche.nom, () => choisirPage(rubriqueDe(onglet), () => [...contenu.querySelectorAll<HTMLElement>('[data-cle]')].find((x) => x.dataset.cle === 'nom-de-page'))) : null;
    return h('div', '', nom, c, fiche?.bientot ? bientot(fiche.bientot) : null);
  }

  function peindre(): void {
    if (!vue) return;
    // Celui qui tenait le clavier le garde, même si son bouton a été refait.
    const tenait = contenu.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.cle : undefined;
    const haut = contenu.scrollTop;
    contenu.replaceChildren(ecran(vue));
    contenu.scrollTop = haut;
    // Sa ligne a disparu : le clavier reste dans la page, sur la rubrique ouverte.
    if (tenait) ([...contenu.querySelectorAll<HTMLElement>('[data-cle]')].find((x) => x.dataset.cle === tenait) ?? boutons[rubriqueDe(onglet)]!).focus({ preventScroll: true });
  }
  /** `dx` : on tourne la page, et c'est là que le doigt l'a laissée. */
  function aller(vers: EcranRoyaume, sujet?: SujetGens, dx?: number): void {
    const rangs = pages();
    const memes = vers !== onglet && rubriqueDe(vers) === rubriqueDe(onglet);
    // Entre deux pages d'une rubrique, ou quand on tourne la page.
    const sens = !vue || !(memes || dx !== undefined) ? 0 : Math.sign(rangs.indexOf(vers) - rangs.indexOf(onglet));
    // Chaque écran de la rubrique garde sa hauteur ; toucher celui où l'on est ramène en haut.
    if (vue && memes) hauteurs.set(onglet, contenu.scrollTop);
    else hauteurs.clear();
    const ancien = sens && !mouvementReduit() ? page() : null;
    const place = ancien && { haut: ancien.offsetTop - contenu.scrollTop, gauche: ancien.offsetLeft, large: ancien.offsetWidth };
    onglet = vers;
    boutons.forEach((b, i) => presser(b, i === rubriqueDe(vers)));
    annoncer();
    const actif = boutons[rubriqueDe(vers)]!;
    barre.scrollLeft = actif.offsetLeft - (barre.clientWidth - actif.offsetWidth) / 2;
    contenu.setAttribute('aria-label', plan[rubriqueDe(vers)]!.ecrans.find((e) => e.ecran === vers)?.nom ?? vers);
    std.plis.refermer();
    bulle.fermer();
    contenu.scrollTop = 0;
    dire('', false);
    rubriques[vers]?.ouvrir(sujet);
    if (dernier) rubriques[vers]?.lire(dernier);
    peindre();
    contenu.scrollTop = hauteurs.get(vers) ?? 0;
    if (!ancien || !place) return;
    // L'ancien écran sort d'un côté pendant que le nouveau entre de l'autre.
    const large = contenu.clientWidth;
    const duree = Math.max(120, 220 * (1 - Math.abs(dx ?? 0) / Math.max(1, large)));
    Object.assign(ancien.style, { position: 'absolute', margin: '0', top: `${place.haut + contenu.scrollTop}px`, left: `${place.gauche}px`, width: `${place.large}px` });
    ancien.inert = true;
    animer(page()!, sens * large + (dx ?? 0), 0, duree);
    contenu.append(ancien);
    const sortie = animer(ancien, dx ?? 0, -sens * large, duree);
    sortie.onfinish = sortie.oncancel = () => {
      ancien.remove();
      contenu.scrollLeft = 0;
    };
  }
  let dernier: EtatJeu | null = null;
  function lire(etat: EtatJeu): void {
    dernier = etat;
    const c = climatDe(etat);
    // L'Atelier n'a pas de calendrier.
    date.hidden = !etat.carte;
    date.replaceChildren(h('span', '', texteJour(c)), h('span', '', texteHeure(Math.floor(etat.horloge.heure * 6) / 6)));
    vue = lireRoyaume(etat);
    lieux.clear();
    barre.hidden = !vue;
    if (!vue) return void contenu.replaceChildren(vide(etat.carte ? 'Rien à montrer pour le moment : les réserves et les travaux n’ont pas commencé.' : 'Le royaume commence sur la carte : dans l’Atelier, il n’y a ni gens ni réserves.'));
    for (const [sorte, liste] of [['manque', [...vue.manques, ...vue.aSavoir]], ['ouvrage', vue.ouvrages], ['logement', vue.logements], ['rangement', vue.rangements], ['gens', vue.habitants]] as const) {
      for (const x of liste) if (x.ou) lieux.set(`${sorte}/${x.id}`, x.ou);
    }
    const cle = JSON.stringify([vue, rubriques[onglet]?.lire(etat)], (nom, x: unknown) => (nom === 'ou' || nom === 'personne' || nom === 'joueur' ? undefined : x));
    if (cle === montre) return;
    montre = cle;
    peindre();
  }
  return {
    element,
    ouvrir(etat, vers = 'Aujourd’hui', sujet) {
      element.hidden = false;
      appui = false;
      montre = '';
      prochain = 0;
      vue = null;
      dernier = etat;
      aller(vers, sujet);
      lire(etat);
    },
    fermer() {
      bulle.fermer();
      element.hidden = true;
      peintre.oublier(contenu);
      contenu.replaceChildren();
      images.clear();
    },
    reculer() {
      if (bulle.fermer(true)) return true;
      if (rubriques[onglet]?.reculer()) return true;
      if (onglet === 'Aujourd’hui') return false;
      aller('Aujourd’hui');
      return true;
    },
    suivre(etat, maintenant = performance.now()) {
      if (element.hidden || appui || performance.now() < glisse || maintenant < prochain) return;
      prochain = maintenant + PAUSE;
      lire(etat);
    },
  };
}

/** Une rubrique s'ouvre sur son premier écran. */
const premier = (r: FicheRubrique): EcranRoyaume => r.ecrans.find((e) => e.ecran)!.ecran!;
const majuscule = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
