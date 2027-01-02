import { raccourcisDe } from '../clavier';
import type { Peintre } from '../../../catalogue/peintre';
import type { IdRessource } from '../../../donnees/ressources';
import { nombre as enEntier } from '../../../economie';
import { climatDe } from '../../../modele';
import type { Vec } from '../../../rendu/contrat';
import type { EtatJeu } from '../../contrat';
import { direDate, texteDate, texteHeure } from '../barre';
import { indiquerSuite } from '../defilement';
import { glisserDeCote, mouvementReduit } from '../glissement';
import { CHASSE_BRANCHEE, FAMILLES_BRANCHEES, MA_FAMILLE_BRANCHEE, METIERS_BRANCHES, NIVEAUX_BRANCHES } from '../ajouts';
import { bouton, h, presser } from '../dom';
import { icone } from '../icones';
import { insecables } from '../mode';
import { type Habitant, type NomJauge, type VueRoyaume, bref, lireRoyaume } from './donnees';
import { type SourceCommerce, creerCommerce } from './commerce';
import { creerChasse } from './chasse';
import { creerGens } from './gens';
import { creerFamilles } from './familles';
import { creerMaFamille } from './ma-famille';
import { creerChronique } from './chronique';
import { creerImpots } from './impots';
import { creerPrets } from './prets';
import { creerEstime } from './estime';
import { creerAujourdhui } from './aujourdhui';
import { creerReserves } from './reserves';
import { creerLieux } from './lieux';
import { creerMaisons } from './maisons';
import { creerEquipement } from './page-equipement';
import { creerBetes } from './betes';
import { type EntreeBulle, creerBulle } from './bulle';
import { creerNomDePage, creerStandard, dire as direCourt } from './standard';
import { type NomIconeRoyaume, estIconeRoyaume, iconeRoyaume } from './icones';
import { MARCHAND_DESSINE, imageDe, imageMeuble, imageRessource, portrait } from './images';
import { creerMetiers } from './metiers';
import { creerEntrepots } from './entrepots';
import type { Commande, Destination, Outils, Rubrique, SujetGens, Zoner } from './outils';
import { creerNiveaux } from './niveaux';
import { creerRang } from './rang';
import { type EcranRoyaume, type FicheRubrique, rubriquesRoyaume } from './rubriques';
import { type ResultatTache, ID_JOUEUR, taillerOutilDeBois } from '../lectures';
import { cleTenue, rendreLeClavier } from '../tenirClavier';

/** La page Royaume, plein écran. Elle montre et ne change rien ; elle commence par ce qui manque. Où tout se range : `rubriques.ts`. */
export interface PageRoyaume {
  element: HTMLElement;
  ouvrir(etat: EtatJeu, onglet?: EcranRoyaume, sujet?: SujetGens): void;
  fermer(): void;
  /** Celui qu'elle montre. */
  ecran(): EcranRoyaume;
  /** Revient au premier onglet ; faux si on y était déjà : la page se ferme alors. */
  reculer(): boolean;
  /** À chaque image : rien si la page est fermée, sinon une lecture par seconde. */
  suivre(etat: EtatJeu, maintenant?: number): void;
}

const PAUSE = 1000;
const JAUGES: readonly [NomJauge, NomIconeRoyaume, string][] = [['repas', 'repas', 'Repas'], ['eau', 'eau', 'Eau'], ['fatigue', 'fatigue', 'Fatigue'], ['chaleur', 'chaleur', 'Chaleur']];

export function creerPageRoyaume(peintre: Peintre, o: { /** Le bouton Retour. */ ferme(): void; /** « Voir » : la page se referme et la carte va à cet endroit. */ montrer(ou: Vec): void; /** La carte des zones de ses employés : la page se ferme, et revient ensuite. */ zones?(): void; /** Prendre un objet en main et le poser : la page se ferme. */ poser?(type: string): void; /** Poser une pancarte pour ce lieu ; le montrer en Regarder : la page se ferme. */ planter?(cle: string): void; regarder?(cle: string, ou: Vec): void; /** Fermer la page, aller chez cette famille et ouvrir sa petite carte. */ famille?(id: string, ou: Vec): void; /** Fermer la page et ouvrir le jeu là, avec une phrase s'il en faut une. */ mener?(ou: Destination, dit?: string, type?: string): void; /** Fermer la page et choisir, sur la carte, où vivra cette famille. */ placer?(familleId: string): void; /** Fermer la page et ouvrir, sur la carte, le menu de ce groupe de bêtes. */ chasser?(groupeId: string, ou: Vec): void; /** Fermer la page, et envoyer ton personnage chez le marchand. */ versMarchand?(): void; /** « Lire » : ouvrir cette lettre, par-dessus la page. */ lire(id: string): void; /** Applique une commande de la simulation et rend sa réponse. Absent : la page ne fait que montrer. */ agir?(commande: Commande): ResultatTache; /** Choisir un coin sur la carte, puis revenir ici. */ zoner?: Zoner; /** Absent tant que la simulation n'a pas de marchand. */ commerce?: SourceCommerce; /** Les cinq rubriques du chapitre 4, et la liste des métiers ; à défaut, ce que disent les réglages. */ niveaux?: boolean; metiers?: boolean }): PageRoyaume {
  const niveaux = o.niveaux ?? NIVEAUX_BRANCHES;
  const plan = rubriquesRoyaume(niveaux, o.metiers ?? METIERS_BRANCHES, FAMILLES_BRANCHEES, MA_FAMILLE_BRANCHEE, CHASSE_BRANCHEE);
  /** Avec les niveaux, l'avoir grandit : les grands nombres s'écrivent comme dans la barre du haut. */
  const nombre = niveaux ? bref : (n: number): string => enEntier(n);
  const contenu = h('div', 'contenu');
  indiquerSuite(contenu);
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
    const n = dernier && vue ? rubriques[e]?.presse?.(dernier) : 0;
    return n ? `${n} chose${n > 1 ? 's' : ''} à faire` : '';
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
    if (element.hidden || !niveaux || !vue || bulle.ouverte || e.defaultPrevented || e.shiftKey) return;
    const [r] = raccourcisDe(e, 'regarder', true, 'royaume');
    if (!r) return;
    const sens = r.commande === 'royaume.precedente' ? -1 : 1;
    // Un champ garde ses flèches ; une lettre ou une question par-dessus la page aussi.
    if ((e.target as Element | null)?.closest?.('input, select, textarea') || document.querySelector('.voile:not([hidden])')) return;
    e.preventDefault();
    const vers = voisin(sens);
    if (!vers) return;
    aller(vers, undefined, 0);
  });

  /** Où se trouve chaque chose en ce moment : les gens bougent, les boutons restent. */
  // Jamais vidé tant que la page est ouverte : quand rien n'a changé, elle n'est pas redessinée, et ses « Voir » doivent encore mener quelque part.
  const lieux = new Map<string, Vec>();
  /** Les images déjà peintes servent d'une seconde à l'autre. */
  const images = new Map<string, HTMLCanvasElement>();
  const garder = (cle: string, faire: () => HTMLCanvasElement): HTMLCanvasElement => {
    let c = images.get(cle);
    if (!c) images.set(cle, (c = faire()));
    return c;
  };
  const dessinRes = (ou: string, id: IdRessource): HTMLCanvasElement => garder(`${ou}/${id}`, () => imageRessource(peintre, id));
  /** Il change d'habit pendant que la page est ouverte : son portrait aussi. */
  const dessinGens: Outils['dessinGens'] = (ou, p) => garder(`${ou}/${p.id}/${JSON.stringify(p.personne.porte ?? null)}`, () => portrait(peintre, p.id, p.nom, p.personne));

  const allerVoir = (cle: string): void => {
    const ou = lieux.get(cle);
    if (!ou) return;
    o.ferme();
    o.montrer(ou);
  };
  const std = creerStandard({ peindre: () => peindre(), voir(cle, ou) { lieux.set(cle, { x: ou.x, y: ou.y }); return () => allerVoir(cle); } });
  // Toucher ailleurs que sur la question ou son bouton l'annule. Après le geste du bouton touché, qui a pu en ouvrir une autre.
  element.addEventListener('click', (e) => {
    const cible = e.target as Element | null;
    if (cible?.closest?.('.question-std')) return;
    std.oublierQuestion(cible?.closest?.<HTMLElement>('[data-cle]')?.dataset.cle);
    // Ouverte tout en bas de l'écran, elle se cacherait dessous : on la fait venir.
    contenu.querySelector('.question-std')?.scrollIntoView?.({ block: 'nearest' });
  });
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

  // ── Morceaux partagés

  // ── Les rubriques
  /** `voix` : elle ne se lit qu'à la voix. */
  const dire = (texte: string, refus: boolean, voix = false): void => {
    reponse.textContent = texte;
    reponse.classList.toggle('voix-r', voix);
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
  const voirEn = (cle: string, quoi: string, ou: Vec): HTMLElement => {
    lieux.set(cle, { x: ou.x, y: ou.y });
    return voir(cle, quoi);
  };
  // Niveaux éteints (`#eteins=niveaux`), tout est encore dans « Réserves » : `outillage`, `lesBetes`. Allumés, `page-equipement.ts` et `betes.ts`.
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
  const laPeche = (p: NonNullable<VueRoyaume['peche']>): HTMLElement => section('Pêche et collets', cadre('', [
    h('div', 'ligne-r', icone('poisson'), h('p', '', h('b', '', 'Ligne à pêche'), h('span', 'doux', p.raison ?? (p.ligne === undefined ? 'Il la noue avant de partir, avec du bois et de l’osier.' : `Usée à ${Math.round(p.ligne * 100)} %`))), p.berge ? voirEn('berge', 'la berge', p.berge.pied) : null),
    h('div', 'ligne-r', icone('collet'), h('p', '', h('b', '', 'Collets'), h('span', 'doux', `${p.poses} sur 6 tendus${p.prets ? `, ${p.prets} prêt${p.prets > 1 ? 's' : ''}` : ''}`)))]));
  const outillage = (v: VueRoyaume): (HTMLElement | null)[] => [v.outils ? lesOutils(v.outils) : null, v.peche ? laPeche(v.peche) : null];
  const jaugesDe = (p: Habitant): HTMLElement | null =>
    (vue?.vit ? h('div', 'jauges-r', mesure(iconeRoyaume('humeur'), 'Humeur', p.humeur), ...JAUGES.flatMap(([id, ic, nom]) => { const part = p.jauges[id]; return part === undefined ? [] : [mesure(iconeRoyaume(ic), nom, part, id === 'fatigue' ? p.fatigue : undefined)]; }), mesure(iconeRoyaume('sante'), 'Santé', p.sante)) : null);
  const mesure = (ic: SVGElement | null, nom: string, part: number, dit?: string): HTMLElement => {
    const b = h('span', 'mesure-r', ic, h('span', '', nom), jauge(part, part < 0.25 ? 'mal' : part <= 0.5 ? 'gene' : ''));
    b.setAttribute('role', 'img');
    b.setAttribute('aria-label', `${nom} : ${Math.round(part * 100)} sur 100${dit ? `. ${dit}` : ''}`);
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
  const passer = (commande: Commande, dit?: string, surPlace = false): ResultatTache | null => {
    const r = o.agir?.(commande) ?? null;
    const texte = r && (r.ok ? (r.avis ?? dit ?? '') : r.raison);
    if (r) dire(texte!, !r.ok, surPlace && r.ok && !/ bras /.test(texte!));
    // L'état a changé : on relit à la prochaine image.
    prochain = 0;
    montre = '';
    return r;
  };
  const outils: Outils = {
    std, ...(o.mener && { mener: o.mener }), dire: (texte) => dire(texte, false), aller: (vers, sujet) => aller(vers, sujet), ...(o.versMarchand && { versMarchand: o.versMarchand }), ...(o.famille && { famille: o.famille }), montrer(cle, ou) { lieux.set(cle, ou); allerVoir(cle); },
    nombre, lire: (id) => o.lire(id), peindre: () => peindre(), section, cadre, vide, tuile, compteur, dessinRes, peutAgir: !!o.agir, ...(o.zoner && { zoner: o.zoner }), ...(o.zones && { zones: o.zones }), ...(o.poser && { poser: o.poser }), ...(o.placer && { placer: o.placer }), ...(o.planter && { planter: o.planter }), ...(o.regarder && { regarder: o.regarder }), quitter: () => o.ferme(),
    agir: (commande, dit) => passer(commande, dit),
    agirSurPlace: (commande) => passer(commande, undefined, true),
    voir(cle, quoi, ou) { lieux.set(cle, ou); return voir(cle, quoi); },
    dessinMeuble(ou, x) { const cle = `${ou}/${x.type}/${x.modele}/${x.finition}`; const c = images.get(cle) ?? imageMeuble(peintre, x.type, x.modele, x.finition); if (c) images.set(cle, c); return c; },
    dessinGens,
    marchand: () => garder('marchand', () => portrait(peintre, 'marchand', 'Le marchand', MARCHAND_DESSINE)),
  };
  const joueur = (): Habitant | undefined => vue?.habitants.find((p) => p.id === ID_JOUEUR);
  const entrepots = creerEntrepots(outils);
  const rubriques: Partial<Record<EcranRoyaume, Rubrique>> = { 'Aujourd’hui': creerAujourdhui(outils, () => vue, niveaux), Gens: creerGens(outils, { jauges: jaugesDe, habitants: () => vue?.habitants ?? [], passants: () => vue?.passants ?? [], outil: (ou, outil, qualite) => garder(`outil/${ou}/${outil}/${qualite}`, () => imageDe(peintre, { genre: 'outil', outil, qualite, usure: 0 })) }), Commerce: creerCommerce(outils, o.commerce), 'Mon rang': creerRang(outils, joueur), Lieux: creerLieux(outils), Échelle: creerNiveaux(outils, joueur), Métiers: creerMetiers(outils), Familles: creerFamilles(outils), 'Ma famille': creerMaFamille(outils), Chronique: creerChronique(outils), Impôts: creerImpots(outils), Prêts: creerPrets(outils), 'Estime et réputation': creerEstime(outils), Logements: creerMaisons(outils, () => vue, FAMILLES_BRANCHEES && niveaux), Réserves: creerReserves(outils, () => vue, entrepots), Équipement: creerEquipement(outils, (ou, outil, qualite) => garder(`outil/${ou}/${outil}/${qualite}`, () => imageDe(peintre, { genre: 'outil', outil, qualite, usure: 0 }))), Bêtes: creerBetes(outils), Chasse: creerChasse(outils, (g) => garder(`gibier/${g}`, () => imageDe(peintre, { genre: 'gibier', quoi: g })), o.chasser) };
  function corps(v: VueRoyaume): HTMLElement {
    switch (onglet) {
      case 'Réserves': return niveaux || entrepots.ouverte ? rubriques.Réserves!.corps() : h('div', '', rubriques.Réserves!.corps(), ...outillage(v), v.betes.length ? lesBetes(v.betes) : null);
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
    // Qui navigue au clavier le garde, même si son bouton a été refait.
    const tenait = cleTenue(contenu);
    const haut = contenu.scrollTop;
    const corps = ecran(vue);
    contenu.replaceChildren(corps);
    // Là où l'on s'habille, rien ne bouge sous le doigt : si la page raccourcit, on lui laisse assez de bas pour rester où l'on est.
    if (contenu.querySelector('.places-porte')) {
      // Une page plus courte que l'écran ne dit pas sa hauteur : on l'allonge d'abord assez, puis on ôte ce qui est en trop.
      const assez = haut + contenu.clientHeight;
      corps.style.paddingBottom = `${assez}px`;
      const manque = assez - (contenu.scrollHeight - contenu.clientHeight - haut);
      corps.style.paddingBottom = manque > 0 ? `${Math.ceil(manque)}px` : '';
    }
    contenu.scrollTop = haut;
    // Sa ligne a disparu : le clavier reste dans la page, sur la rubrique ouverte.
    rendreLeClavier(contenu, tenait, boutons[rubriqueDe(onglet)]);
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
    date.replaceChildren(h('span', '', ...direCourt({ court: texteDate(c), entier: direDate(c) })), h('span', '', texteHeure(Math.floor(etat.horloge.heure * 6) / 6)));
    vue = lireRoyaume(etat);
    barre.hidden = !vue;
    if (!vue) return void contenu.replaceChildren(vide(etat.carte ? 'Rien à montrer pour le moment : les réserves et les travaux n’ont pas commencé.' : 'Le royaume commence sur la carte : dans l’Atelier, il n’y a ni gens ni réserves.'));
    for (const [sorte, liste] of [['manque', [...vue.manques, ...vue.aSavoir]], ['ouvrage', [...vue.ouvrages, ...vue.champs.murs, ...vue.champs.poussent]], ['logement', vue.logements], ['rangement', vue.rangements], ['gens', vue.habitants]] as const) {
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
    ecran: () => onglet,
    fermer() {
      bulle.fermer();
      element.hidden = true;
      peintre.oublier(contenu);
      contenu.replaceChildren();
      images.clear();
      lieux.clear();
    },
    reculer() {
      if (bulle.fermer(true) || std.oublierQuestion()) return true;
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
