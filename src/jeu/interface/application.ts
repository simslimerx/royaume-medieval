import { type Moment, habiller, momentAffiche } from '../../catalogue/moment';
import { apparence } from './apparence';
import { type Peintre, creerPeintre } from '../../catalogue/peintre';
import { type PlanTout, batiDe, etatInitial, maisonDe } from '../../modele';
import { envPourHeure } from '../../rendu/env';
import type { EtatJeu } from '../contrat';
import { type MoteurJeu, creerMoteur } from '../moteur';
import { type Aide, creerAide, schemaDeuxDoigts } from './aide';
import { creerBarres } from './barre';
import { MODES, creerBureau, reglerBureau, tenirACote } from './bureau';
import { creerCalque } from './calque';
import { type Boucle, lancerBoucle } from './boucle';
import { type VueCatalogue, creerCatalogue } from './catalogue';
import { creerCommandes } from './commandes';
import { tenirDansLaVue } from './cadre';
import { copierPartie } from './copie';
import { demander, fermerDialogue } from './dialogue';
import { bouton, boutonIcone, h } from './dom';
import { raccourcisDe } from './clavier';
import { Clavier } from './ecouteClavier';
import { creerEcriture } from './ecriture';
import { ecarteesDe } from './ecartees';
import { ecrireRecents, ecrireToits, ecrireTrace, lireRecents, lireToits, lireTrace } from './toits';
import { creerFluidite } from './fluidite';
import { incidents, noterIncident } from './incidents';
import { Gestes, brancher } from './gestes';
import type { Partie } from './magasin';
import { creerMiniCarte } from './miniCarte';
import { estChampTexte, insecables, suivreMode } from './mode';
import { apprendre, etiqueterTout, lireDisposition, marquer } from './pastilles';
import { creerPastille } from './pastille';
import { depiler, empiler } from './retour';
import { creerFicheCiel } from './ciel';
import { direLesListes, echanger, lireCommerce, lireLettre, nourritureApres } from './lectures';
import { type EcranRoyaume, type PageRoyaume, type SujetGens, type VueLettre, creerBande, creerPageRoyaume, creerVueLettre } from './royaume';
import { type NomTiroir, Session } from './session';
import { maisonEnPieces } from './caravane';
import { creerRouleau } from './rouleau';
import { PART } from './roulette';
import { creerSelecteur } from './etages';
import { creerNiveaux } from './niveaux-maison';
import { ESSAIS } from './ajouts';
import { creerCarteFile } from './carteFile';
import { creerCarteFamille } from './carteFamille';
import { creerCarteRencontre } from './carteRencontre';
import { creerQuestionLieu } from './questionLieu';
import { creerQuestionTerrain } from './questionCarte';
import { estDeFamille } from '../../simulation';
import { barreOutil } from './actions';
import { menerVers } from './construire/aFaire';
import { creerPetitMenu } from './construire/petitMenu';
import { garderDuRebond, garderLesTouchersDeLaCarte } from './construire/rebond';
import { MAISON } from './construire/sections';
import { creerTiroirConstruire } from './construire/tiroir';
import { creerVueLigne } from './construire/vueLigne';
import { enMain } from './outils/main';
import { tiroirMeuble } from './tiroirs/meuble';
import { creerOrdres } from './ordres';
import { creerDebuts } from './debuts';
import { creerVie } from './vie';
import { brancherSouris } from './souris';
import { type Contenu, tiroirBattants, tiroirPortail, tiroirTeintes } from './tiroirs/contenus';
import { tiroirMenu } from './tiroirs/menu';
import { tiroirAtelier } from './tiroirs/atelier';
import { tiroirRecolte } from './tiroirs/recolte';
import { creerTiroir } from './tiroirs/tiroir';
import { suivreLeClavier } from './tenirClavier';
import { phrasesDArrivee } from './manques';

/** Assemble la page du jeu : la carte, les barres, les tiroirs, et tout ce qui les relie. */
/** Hors de Construire, Annuler reste proposé tant de temps après un geste (ms). */
const ANNULER_ENCORE = 10_000;

export interface Application {
  session: Session;
  moteur: MoteurJeu;
  boucle: Boucle;
  /** Bandeau qui reste jusqu'à ce qu'on le ferme. */
  annoncer(texte: string): void;
  /** Enregistre, retire tout de la page et rend la mémoire. */
  detruire(): void;
}

/** Ce qui se passe hors de la partie. */
export interface Dehors {
  /** Nom du pays, ou null en Atelier. */
  nom: string | null;
  /** Ce qui distingue cette partie des autres dans ce navigateur, pour y retrouver ses toits ouverts. */
  cle: string;
  /** Retour à l'écran de départ. */
  accueil(): void;
}

/** Part de la carte qu'un tiroir peut couvrir. */
const PART_TIROIR = 0.395;
/** Le menu, lui, se lit en entier : la carte n'a pas à rester visible derrière. */
const PART_MENU = 0.66;
/** La fenêtre d'un atelier en paysage : sa largeur (px). Debout et sur ordinateur, sa hauteur suit la règle de toutes les fenêtres (`PART`). */
const LARGE_ATELIER = 360;
/** Le tiroir de Construire, au téléphone : deux rangées de cases, ou quatre lignes et le prix (px) ; jamais plus de tant de la carte. */
const HAUT_LISTE = 430;
const HAUT_CONSTRUIRE = 334;
const PART_CONSTRUIRE = 0.66;
/** Vrai si ce conseil a déjà été montré, et retient qu'il l'est. Sans stockage, il revient à chaque visite. */
function dejaVu(cle: string): boolean {
  try {
    if (localStorage.getItem(cle)) return true;
    localStorage.setItem(cle, 'vu');
  } catch {
    // Rien à retenir ici.
  }
  return false;
}
/** La vitesse à reprendre après la pause, pour cette partie : un réglage de cet appareil, pas la partie elle-même. */
function garderLaVitesse(partie: Partie, cle: string): void {
  const ou = `royaume-vitesse-avant-pause/${cle}`;
  try { partie.retenirVitesse(Number(localStorage.getItem(ou))); } catch { /* sans stockage, elle reprendra à ×1 */ }
  partie.pauseRetenue = (v) => { try { localStorage.setItem(ou, String(v)); } catch { /* idem */ } };
}
const PAYSAGE = '(orientation: landscape)';
/** Le thème bascule un peu avant la nuit noire, pour ne jamais éblouir ; deux seuils évitent les va-et-vient. */
const NUIT_ON = 0.55;
const NUIT_OFF = 0.45;
/** Pixels par mètre, au moins, pour ce qu'on demande à voir depuis la page Royaume. */
const ECHELLE_VOIR = 26;
/** Pixels par mètre où une pancarte se lit bien. */
const ECHELLE_LECTURE = 72;

export function creerApplication(racine: HTMLElement, partie: Partie, enPanne: (e: unknown) => void, dehors: Dehors): Application {
  /** Coupe d'un coup tout ce que cette partie écoute hors de ses propres éléments. */
  const coupure = new AbortController();
  const { signal } = coupure;
  tenirDansLaVue(racine, signal);
  const s = new Session(partie);
  const canvas = h('canvas', 'scene');
  canvas.setAttribute('aria-label', 'Carte du terrain');
  const nuitDe = (): number => envPourHeure(s.partie.etat.horloge.heure).nuit;
  const voulu = (nuit: boolean): Moment => { const a = apparence(); return a === 'heure' ? (nuit ? 'nuit' : 'jour') : a; };
  habiller(voulu(nuitDe() > 0.5));
  const peintre: Peintre = creerPeintre(momentAffiche() === 'nuit', noterIncident);

  const mouvementReduit = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (mouvementReduit) s.rebondir = () => {};
  s.vibrer = (ms) => {
    try {
      navigator.vibrate?.(ms);
    } catch {
      // Refusé dans ce cadre : le retour visuel suffit.
    }
  };

  /** Amène la carte sur cet endroit ; quelqu'un qui y est sous terre se montre à son étage, et l'écran le suit. */
  const voir = (ou: { x: number; y: number }): void => {
    // Le panneau des débuts couvrirait ce que l'on montre.
    premiersPas?.replier();
    s.ancre = ou;
    s.camera.approcher({ x0: ou.x - 3, y0: ou.y - 3, x1: ou.x + 3, y1: ou.y + 3 }, ECHELLE_VOIR);
    s.recolte.montrerEtage(ou);
    s.version++;
  };

  // ── Vues plein écran, construites à la première ouverture
  let vueCatalogue: VueCatalogue | null = null;
  let aide: Aide | null = null;
  const ouvrirCatalogue = (): void => {
    if (vueCatalogue && !vueCatalogue.element.hidden) return fermerCatalogue();
    s.arreterGeste();
    s.ouvrir(null);
    vueCatalogue ??= creerCatalogue(peintre, {
      ferme: fermerCatalogue, etat: () => partie.etat,
      poser(e, modele) {
        fermerCatalogue();
        const m = enMain(e, modele);
        if (m.genre === 'sol') s.prendreSol(e.id);
        else s.placer(m);
      },
    });
    if (!vueCatalogue.element.isConnected) racine.append(vueCatalogue.element);
    vueCatalogue.ouvrir();
    empiler(coucheCatalogue);
  };
  const coucheCatalogue = {
    reculer: () => {
      if (vueCatalogue?.reculer()) return false;
      vueCatalogue?.fermer();
      return true;
    },
  };
  const fermerCatalogue = (): void => {
    vueCatalogue?.fermer();
    s.version++;
    depiler(coucheCatalogue);
    canvas.focus({ preventScroll: true });
  };
  const coucheAide = {
    reculer: () => {
      aide!.element.hidden = true;
      return true;
    },
  };
  const fermerAide = (): void => {
    aide!.element.hidden = true;
    s.version++;
    depiler(coucheAide);
    canvas.focus({ preventScroll: true });
  };
  const ouvrirAide = (touches = false): void => {
    if (aide && !aide.element.hidden) return fermerAide();
    s.ouvrir(null);
    aide ??= creerAide(fermerAide, () => partie.stockagePerdu, s.surLaCarte);
    if (!aide.element.isConnected) racine.append(aide.element);
    aide.ouvrir(touches);
    empiler(coucheAide);
  };

  /** Le royaume, en page entière : le temps continue derrière. */
  let pageRoyaume: PageRoyaume | null = null;
  const coucheRoyaume = {
    reculer: () => {
      if (pageRoyaume!.reculer()) return false;
      refermer();
      return true;
    },
  };
  /** Une seule fin, que l'on touche Retour, Échap, un lien de la page ou le bouton du téléphone. */
  const refermer = (): void => {
    pageRoyaume?.fermer();
    // Il attendait devant l'étal pendant que l'on choisissait : il reprend ce qu'il faisait.
    s.recolte.lacherLEtal();
    s.version++;
  };
  const fermerRoyaume = (): void => {
    refermer();
    depiler(coucheRoyaume);
    canvas.focus({ preventScroll: true });
  };
  /** « Donne à chacun ses travaux : Royaume, Gens » : il y va, le bandeau ne couvre pas la page. */
  let listesDites: Element | null = null;
  const ouvrirRoyaume = (onglet?: EcranRoyaume, sujet?: SujetGens): void => {
    if (!s.surLaCarte) return;
    listesDites?.remove();
    s.nommer.oublier();
    if (pageRoyaume && !pageRoyaume.element.hidden) return fermerRoyaume();
    bande?.basculer(false);
    s.arreterGeste();
    // Sur ordinateur, la carte reste là, à côté : on n'y bâtit pas pendant que l'on lit Royaume.
    if (s.bureau && !s.visite) s.quitterConstruire();
    s.ouvrir(null);
    pageRoyaume ??= creerPageRoyaume(peintre, {
      ferme: fermerRoyaume,
      montrer: voir,
      chasser(gibierId, ou) {
        fermerRoyaume();
        // Là où elles se promènent en ce moment, pas au milieu de leur domaine.
        const la = s.gibierVu(gibierId);
        voir(la[0] ?? ou);
        s.changerOutil('agir');
        s.recolte.ouvrirMenu({ gibierId });
      },
      placer(familleId) {
        fermerRoyaume();
        s.familles.ouvrir(familleId);
        s.familles.choisirOu();
      },
      lire: ouvrirLettre,
      agir(commande) {
        return partie.ordonner(commande);
      },
      zoner(travaux, depuis, rendre) {
        fermerRoyaume();
        s.dictee.choisirZone(travaux, depuis, (z) => {
          ouvrirRoyaume('Gens');
          rendre(z);
        });
      },
      zones() {
        fermerRoyaume();
        s.dictee.voirLesZones(() => ouvrirRoyaume('Gens'));
      },
      poser(type) {
        fermerRoyaume();
        s.placer({ genre: 'exterieur', type, modele: 0 });
      },
      planter(cle) {
        fermerRoyaume();
        s.nommer.planter(cle);
      },
      regarder(cle, ou) {
        fermerRoyaume();
        s.changerOutil('regarder');
        voir(ou);
        const b = s.nommer.cadre(cle);
        if (b) s.camera.approcher(b, ECHELLE_VOIR);
      },
      versMarchand() {
        fermerRoyaume();
        s.changerOutil('agir');
        s.recolte.allerAuMarchand();
      },
      famille(id, ou) {
        fermerRoyaume();
        voir(ou);
        s.familles.ouvrir(id);
      },
      mener(ou, dit, type) {
        fermerRoyaume();
        if (ou === 'agir') s.changerOutil('agir');
        else menerVers(s, ou, type);
        if (dit) s.avis(dit);
      },
      commerce: { lire: lireCommerce, echanger, nourriture: nourritureApres },
    });
    if (!pageRoyaume.element.isConnected) racine.append(pageRoyaume.element);
    pageRoyaume.ouvrir(s.partie.monde, onglet, sujet);
    empiler(coucheRoyaume);
    s.recolte.tenirALEtal(true);
  };

  s.ouvrirRoyaume = ouvrirRoyaume;
  s.pageOuverte = () => !!pageRoyaume && !pageRoyaume.element.hidden;
  s.commerceOuvert = () => s.pageOuverte() && pageRoyaume!.ecran() === 'Commerce';

  /** Une lettre ouverte, par-dessus tout le reste. */
  let vueLettre: VueLettre | null = null;
  const coucheLettre = {
    reculer: () => {
      vueLettre!.fermer();
      apresRecit?.();
      apresRecit = null;
      return true;
    },
  };
  /** À faire une fois le récit de l'arrivée refermé. */
  let apresRecit: (() => void) | null = null;
  const fermerLettre = (): void => {
    vueLettre?.fermer();
    depiler(coucheLettre);
    apresRecit?.();
    apresRecit = null;
    canvas.focus({ preventScroll: true });
  };
  const parchemin = (): VueLettre => {
    s.arreterGeste();
    s.ouvrir(null);
    vueLettre ??= creerVueLettre({
      lue: (x) => partie.vivre(lireLettre(partie.etat, x)),
      choisirTerrain() {
        if (pageRoyaume && !pageRoyaume.element.hidden) fermerRoyaume();
        s.prendreTerre('agrandir');
        s.avis('Peins la terre que tu veux, à côté de la tienne : ton bon la paie.', 'info', true);
      },
      // « J'accepte », « Plus tard » : la lettre du rang se répond sur le parchemin.
      repondre: (commande, dit) => s.repondre(commande, dit),
      ferme: fermerLettre,
    });
    // Toujours la dernière posée : elle s'ouvre aussi depuis la page Royaume.
    racine.append(vueLettre.element);
    return vueLettre;
  };
  function ouvrirLettre(id: string): void {
    if (parchemin().ouvrir(partie.monde, id)) empiler(coucheLettre);
  }

  // ── Le temps qu'il fait, sous l'heure
  const coucheCiel = { reculer: () => { ficheCiel?.fermer(); return true; } };
  const ficheCiel = s.surLaCarte ? creerFicheCiel(() => partie.monde, (oui) => (oui ? empiler(coucheCiel) : depiler(coucheCiel)), (ordre, dit) => {
    s.sansTrace(() => { if (s.recolte.appliquer(ordre(partie.etat)) && !s.message) s.avis(dit, 'info', true); });
  }) : null;
  if (ficheCiel) racine.addEventListener('pointerdown', (e) => { if (ficheCiel.ouverte() && !(e.target as Element).closest('.fiche-ciel, .heure')) ficheCiel.fermer(); }, { capture: true, signal });

  // ── Commandes : les boutons, le clavier et la souris passent tous par elles
  const gestes = new Gestes(s);
  /** La question « Oui » que l'on a sous les yeux, hors de Construire et des petits menus : ses deux boutons. Cachée ou sortie de l'écran en défilant, elle n'attend rien. */
  const questionVue = (): { oui: HTMLElement; non: HTMLElement | null; dUn: Element | null } | null => {
    const vu = (sel: string, dans: ParentNode = racine): HTMLElement | null => [...dans.querySelectorAll<HTMLElement>(sel)].find((e) => { const q = e.getBoundingClientRect(); return !!q.width && e.contains(document.elementFromPoint(q.x + q.width / 2, q.y + q.height / 2)); }) ?? null;
    const voile = vu('.voile .dialogue');
    if (voile) { const oui = vu('.principal', voile); return oui && { oui, non: null, dUn: null }; }
    const page = vu('.royaume');
    if (!page) { const oui = vu('[data-cle="question/oui"]'); return oui && { oui, non: vu('[data-cle="question/non"]'), dUn: null }; }
    const oui = vu('.question-std [data-cle^="oui/"]', page);
    // Retoucher le bouton qui a posé la question, c'est répondre non.
    const non = oui && [...page.querySelectorAll<HTMLElement>('[data-cle]')].find((e) => `oui/${e.dataset.cle}` === oui.dataset.cle);
    return oui && { oui, non: non ?? null, dUn: non ?? null };
  };
  const souris = brancherSouris(canvas, s, () => detecteur.mode);
  const ordinaires = creerCommandes(s, {
    catalogue: ouvrirCatalogue,
    // La touche demande les touches ; le bouton du Menu, les sujets.
    aide: () => ouvrirAide(true),
    royaume: () => ouvrirRoyaume(),
    diagnostic: () => { if (ESSAIS) diagnostic.hidden = !diagnostic.hidden; },
    heure() {
      // Dans un pays, l'heure se lit : elle ne se règle pas.
      if (s.surLaCarte) return ficheCiel?.basculer();
      s.ouvrir(s.tiroir === 'menu' ? null : 'menu');
      // Le curseur prend les flèches dès que le menu est en place.
      if (s.tiroir === 'menu' && detecteur.mode === 'clavier') requestAnimationFrame(() => requestAnimationFrame(() => racine.querySelector<HTMLElement>('.curseur')?.focus({ preventScroll: true })));
    },
    pointeur: souris.position,
    fermerCouche() {
      if (vueLettre && !vueLettre.element.hidden) {
        fermerLettre();
        return true;
      }
      if (fermerDialogue()) return true;
      if (ficheCiel?.ouverte()) return ficheCiel.fermer(), true;
      if (bande && !bande.tiroir.hidden) return bande.basculer(false), true;
      // La fenêtre d'une chose, ouverte sur la carte à côté de Royaume.
      if (s.bureau && s.panneau) return s.revenir();
      if (aide && !aide.element.hidden) {
        fermerAide();
        return true;
      }
      if (pageRoyaume && !pageRoyaume.element.hidden) {
        if (!pageRoyaume.reculer()) fermerRoyaume();
        return true;
      }
      if (!vueCatalogue || vueCatalogue.element.hidden) return false;
      if (!vueCatalogue.reculer()) fermerCatalogue();
      return true;
    },
    abandonnerGeste: () => gestes.abandonner(),
    vitesseChangee: () => { if (!s.message && !dejaVu('royaume-conseil-pause')) s.avis('Tiens ce bouton pour mettre le temps en pause.'); },
    repondre(oui) {
      if (s.lireAchat()) return s.repondreAchat(oui), true;
      const q = questionVue();
      const b = oui ? q?.oui : q?.non;
      b?.click();
      return !!b;
    },
    alerte: () => {
      s.recolte.remontrer();
      if (!s.recolte.grave) return s.avis('Aucune alerte en ce moment.');
      fermerPages();
      s.sansTrace(allerAlerte);
    },
  });
  // Retrouver son personnage, c'est aussi passer à l'étage où il est.
  /** Un panneau est ouvert à côté de la colonne : la touche d'un mode fait comme son bouton. */
  const auPanneau = Object.fromEntries([...MODES].map((id) => [id, () => (s.bureau && pages().length ? bureau.choisir(id) : ordinaires[id]!())]));
  const commandes: typeof ordinaires = { ...ordinaires, ...auPanneau, moi: () => { ordinaires['moi']!(); s.etages.suivre(); },
    // Rien à fermer ni à quitter : Échap écarte l'alerte, avant d'ouvrir le Menu.
    echapper: () => { if (s.peutRevenir || racine.querySelector('.voile:not([hidden]), .plein:not([hidden])') || !vie?.ecarter()) ordinaires['echapper']!(); } };
  const detecteur = suivreMode((m) => {
    etiqueterTout(racine, m);
    s.souris = m === 'clavier';
    s.bureau = reglerBureau(m);
    s.version++;
  }, signal);
  etiqueterTout(racine, detecteur.mode);
  s.souris = detecteur.mode === 'clavier';
  s.bureau = reglerBureau(detecteur.mode);
  void lireDisposition().then(() => etiqueterTout(racine, detecteur.mode));

  const barres = creerBarres(s, commandes, () => detecteur.mode);
  // Heure et ressources sur une seule ligne.
  const bande = s.surLaCarte ? creerBande(peintre, { ouvrir: () => ouvrirRoyaume('Réserves'), change: (oui) => {
    if (!oui) return depiler(coucheRes);
    ficheCiel?.fermer();
    empiler(coucheRes);
  } }) : null;
  const coucheRes = { reculer: () => { bande?.basculer(false); return true; } };
  // Toucher ailleurs referme le tiroir des réserves.
  if (bande) racine.addEventListener('pointerdown', (e) => { if (!bande.tiroir.hidden && !(e.target as Element).closest('.tiroir-res, .bande-res')) bande.basculer(false); }, { capture: true, signal });
  if (bande) barres.vitesse.after(bande.element);
  const poser = (type: string, onglet: 'jardin' | 'meubler') => (): void => {
    s.placer({ genre: onglet === 'jardin' ? 'exterieur' : 'meuble', type, modele: 0 });
  };
  // Sur la carte, on arrive avec son baluchon : un abri, de l'eau, un feu, de quoi manger, dans cet ordre.
  const premiersPas = s.surLaCarte ? creerDebuts(s, { abri: poser('hutte_branches', 'jardin'), puits: poser('puits_fortune', 'jardin'), lit: () => s.prendreLit(), feu: () => s.prendreFoyer(), champ: () => s.choisirChamp(), tracer: () => s.prendreMur(), maison: () => s.prendreMaison() }) : null;
  // Ses jauges, ses débuts, l'alerte grave, la lettre qui attend : une seule rangée.
  /** Va voir ce qui presse : l'endroit, la famille ou les réserves. */
  const allerAlerte = (): void => {
    const { aPoser } = s.recolte;
    if (aPoser) return s.prendreFoyer(aPoser.type, aPoser.maisonId);
    const lieux = s.recolte.grave?.entrepots;
    if (lieux) return ouvrirRoyaume('Réserves', lieux.length === 1 ? { ecran: 'entrepot', id: lieux[0]! } : undefined);
    const ou = s.recolte.grave?.ou;
    if (!ou) return ouvrirRoyaume();
    voir(ou);
    if (s.recolte.grave?.familleId) s.familles.ouvrir(s.recolte.grave.familleId);
  };
  const vie = s.surLaCarte ? creerVie(s, { entre: premiersPas?.pastille ?? null, alerte: allerAlerte, lettre: ouvrirLettre, visiteur(personneId, ou) {
    if (personneId.startsWith('ma-famille/')) return ouvrirRoyaume('Ma famille');
    // On va lui répondre : sa réponse ne doit pas buter sur un tracé.
    s.sansTrace(() => {});
    if (estDeFamille(personneId)) {
      s.ancre = ou;
      s.familles.ouvrir(personneId);
      s.camera.approcher({ x0: ou.x - 4, y0: ou.y - 4, x1: ou.x + 4, y1: ou.y + 4 }, ECHELLE_VOIR);
      return;
    }
    s.changerOutil('agir');
    s.recolte.recevoir(personneId);
    s.ancre = ou;
    s.camera.approcher({ x0: ou.x - 3, y0: ou.y - 3, x1: ou.x + 3, y1: ou.y + 3 }, ECHELLE_VOIR);
  } }) : null;
  if (vie) barres.annonces.prepend(vie.messages);
  s.recolte.ecartees = ecarteesDe(dehors.cle);
  garderLaVitesse(partie, dehors.cle);
  const rouleau = creerRouleau(s, peintre);
  const carteFile = creerCarteFile(s, peintre, { voir(ou) {
    s.montrerFile(false);
    voir(ou);
  } });
  const carteFamille = creerCarteFamille(s, peintre);
  const carteRencontre = creerCarteRencontre(s, peintre);
  const questionTerrain = creerQuestionTerrain(s);
  const questionLieu = creerQuestionLieu(s);
  const ordres = creerOrdres(s);
  barres.annonces.prepend(ordres.element);
  // Fermer le tiroir de Construire, c'est retourner agir ; un réglage, revenir à ce que l'on faisait.
  const tiroir = creerTiroir(() => (s.tiroir === 'construire' ? s.quitterConstruire() : s.ouvrir(null)));

  // On trace avec ce que porte la caravane : murs de bois, plancher, toit de chaume.
  if (maisonEnPieces(partie.etat)) s.materiaux = { mur: 'bois', toit: 'chaume' };

  // ── Invitation sur un terrain vide
  const invite = premiersPas?.panneau
    ?? h('div', 'invite', h('p', '', 'Trace tes murs de coin en coin : quand ils se referment, c’est une maison.'), bouton('principal', () => s.prendreMur(), 'Tracer des murs'), bouton('principal', () => s.ouvrirCase(MAISON), 'Poser une maison toute faite'));
  if (!s.surLaCarte && partie.vide && !dejaVu('royaume-conseil-terrain')) invite.append(h('p', 'conseil si-doigt', 'Écarte deux doigts pour zoomer.'), h('p', 'conseil si-clavier', 'Tourne la molette pour zoomer.'));

  // ── Diagnostic du moteur
  const diagnostic = h('pre', 'diagnostic');
  diagnostic.hidden = location.hash !== '#diagnostic';

  const ligne = creerVueLigne(s, peintre, () => detecteur.mode);
  const petitMenu = creerPetitMenu(s);
  const bas = h('div', 'bas', tiroir.element, h('div', 'pied-jeu', ligne.element, barres.outils));
  // ── Sur ordinateur : la colonne des cinq boutons, et les panneaux à sa gauche
  const pages = (): HTMLElement[] => [aide?.element, vueCatalogue?.element, pageRoyaume?.element].filter((e): e is HTMLElement => !!e && !e.hidden);
  const fermerPages = (): void => {
    if (aide && !aide.element.hidden) fermerAide();
    if (vueCatalogue && !vueCatalogue.element.hidden) fermerCatalogue();
    if (pageRoyaume && !pageRoyaume.element.hidden) fermerRoyaume();
  };
  const bureau = creerBureau(s, commandes, barres, bas, { page: () => pages()[0] ?? null, fermerPages });
  const aCote = tenirACote(s, [carteFamille.element, carteRencontre.element]);
  const ecriture = creerEcriture(s);
  // ── Se repérer dans un pays : chez soi, et la mini-carte
  const allerVers = (b: { x0: number; y0: number; x1: number; y1: number }): void => {
    s.camera.recadrer(b, { marge: 8, echelleMax: 30 });
    // Au doigt, le tiroir couvre une partie de ce qu'on va voir ; à la souris, il y a la place.
    if (detecteur.mode === 'doigt') s.ouvrir(null);
  };
  const miniCarte = s.surLaCarte ? creerMiniCarte(s, dehors.nom, (cote) => moteur.miniCarte(s.partie.etat, cote), {
    aller: allerVers,
    maison() {
      if (detecteur.mode === 'doigt') s.ouvrir(null);
      cadrerApres = true;
      s.version++;
    },
  }) : null;
  // Toucher la carte replie le panneau de départ : on est là pour l'explorer.
  if (premiersPas) canvas.addEventListener('pointerdown', premiersPas.replier);

  const calque = creerCalque(s, mouvementReduit);
  racine.append(canvas, calque.element, barres.haut, ...(ficheCiel ? [ficheCiel.element] : []), ...(vie ? [vie.rangee] : []), barres.annonces, ...(bande ? [bande.tiroir] : []), invite, petitMenu.element, bas, diagnostic, ecriture.element, carteFile.element, carteFamille.element, questionTerrain.element, questionLieu.element, carteRencontre.element, rouleau.element);
  etiqueterTout(racine, detecteur.mode);

  const moteur = creerMoteur(canvas);
  s.premiereFois = (cle) => !dejaVu(`royaume-conseil-${cle}`);
  s.gibierSous = (p, tolerance) => moteur.gibierSous?.(p, tolerance) ?? null;
  s.gibierVu = (id) => moteur.gibierVu?.(s.partie.etat, id) ?? [];
  const prise = brancher(canvas, gestes, souris.prend);
  const fluidite = creerFluidite(s, moteur);
  racine.insertBefore(fluidite.element, bas);
  const pastille = s.surLaCarte ? creerPastille(s, (cote) => moteur.miniCarte(s.partie.etat, cote), () => commandes['carte']!()) : null;
  if (pastille) racine.insertBefore(pastille.element, calque.element.nextSibling);
  const selecteur = s.surLaCarte ? creerSelecteur(s) : null;
  if (selecteur) racine.insertBefore(selecteur.element, bas);
  const niveaux = s.partie.reel.simulation?.demeures ? creerNiveaux(s) : null;
  if (niveaux) racine.insertBefore(niveaux.element, bas);
  // Le personnage est sorti de l'écran : un petit bouton, au coin de la carte, y ramène.
  const moi = s.promeneur.present ? marquer(boutonIcone('moi', 'moi', 'Moi', () => commandes['moi']!()), 'moi', 'Retrouver mon personnage') : null;
  if (moi) {
    moi.hidden = true;
    racine.insertBefore(moi, bas);
    const unefois = (cle: string, texte: string) => (): string | null => (dejaVu(cle) ? null : texte);
    s.promeneur.conseils.regarder = unefois('royaume-conseil-agir', 'Touche Agir pour commander ton personnage.');
    s.promeneur.conseils.agir = unefois('royaume-conseil-ordres', 'Touche le sol pour l’y envoyer. Tiens le doigt sur un arbre pour choisir quoi faire.');
    s.promeneur.conseilFin = unefois('royaume-conseil-tenir-le-sol', 'Désormais, un toucher ne dérange plus ce que tu lui as demandé : tiens le doigt sur le sol pour l’envoyer.');
  }

  // ── Un meuble à la place d'un autre : que faire de l'ancien ?
  s.demanderAncien = ({ meubleId, ...x }) => void demander(racine, 'Et l’ancien ?', s.vit ? 'Démonté, il rend la moitié de ses matériaux. Gardé, il se pousse à côté et tu le tires où tu veux.' : 'Gardé, il se pousse à côté et tu le tires où tu veux.', [{ texte: s.vit ? 'Le démonter' : 'L’enlever', valeur: 'demonter' }, { texte: 'Le garder ailleurs', valeur: 'garder', principal: true }]).then((v) => {
    if (v) s.remplacerMeuble(meubleId, x, v === 'garder');
  });

  // ── Tiroirs
  const contenus = new Map<NomTiroir, Contenu>();
  /** La fenêtre d'un atelier tient la place d'une fiche ; créée au premier. */
  let atelier: ReturnType<typeof tiroirAtelier> | null = null;
  const ateliers = (): boolean => s.tiroir === 'recolte' && s.recolte.atelier !== null;
  const creerContenu = (nom: NomTiroir): Contenu => {
    switch (nom) {
      case 'construire': return creerTiroirConstruire(s, peintre, { tirer: prise.reprendre, supprimerPlan: (p) => void supprimerPlan(p) });
      case 'meuble': return tiroirMeuble(s, peintre);
      case 'teinte': return tiroirTeintes(s);
      case 'battants': return tiroirBattants(s);
      case 'portail': return tiroirPortail(s);
      case 'menu': return tiroirMenu(s, { nouveau: () => void nouveauTerrain(), aide: () => ouvrirAide(), emporter, accueil: dehors.accueil, catalogue: ouvrirCatalogue }, peintre);
      case 'carte': return miniCarte!;
      case 'recolte': return tiroirRecolte(s, peintre);
    }
  };
  for (const id of lireToits(dehors.cle)) if (maisonDe(partie.etat, id)) s.toits.add(id);
  s.toitsChanges = (ouvre) => {
    ecrireToits(dehors.cle, s.toits);
    // Une chose à la fois : d'abord comment modifier, puis, au toit suivant, les portes.
    if (ouvre && !dejaVu('royaume-conseil-modifier')) s.avis('Appui long pour modifier.');
    else if (ouvre && !dejaVu('royaume-conseil-porte')) s.avis('Touche une porte pour l’ouvrir.');
  };
  s.recolte.apprendre = () => [1, 2, 3].some((n) => !dejaVu(`royaume-conseil-tenir-${n}`));
  s.porteTouchee = () => void dejaVu('royaume-conseil-porte');
  s.construire.recents = lireRecents(dehors.cle);
  s.construire.retenir = (l) => ecrireRecents(dehors.cle, l);
  s.garderPlan = (id) => void enregistrerPlan(id);
  s.annoncer = (titre, texte, oui, suite) => void demander(racine, titre, texte, [{ texte: oui, valeur: 'oui', principal: true }], { obligatoire: true }).then(suite);
  s.confirmer = (titre, texte, oui, suite) => void demander(racine, titre, texte, [{ texte: 'Garder', valeur: '' }, { texte: oui, valeur: 'oui', principal: true }]).then((v) => { if (v === 'oui') suite(); });
  // Copier, rien d'autre : reprendre une partie copiée se fait depuis l'accueil, jamais au milieu de celle-ci.
  const emporter = (): void => {
    s.ouvrir(null);
    void copierPartie(racine, partie);
  };

  async function enregistrerPlan(maisonId: string): Promise<void> {
    let n = 1;
    while (s.partie.plans.some((p) => p.nom === `Ma maison ${n}`)) n++;
    const parDefaut = `Ma maison ${n}`;
    const saisi = await demander(racine, 'Garder ce plan', maisonDe(s.partie.etat, maisonId) ? 'Donne un nom à cette maison. Tu pourras la reposer ailleurs, avec ses meubles.' : 'Donne un nom à cet enclos. Tu pourras le reposer ailleurs.', [{ texte: 'Annuler', valeur: '' }, { texte: 'Garder', valeur: 'oui', principal: true }], { saisie: parDefaut });
    if (saisi === null) return;
    const nom = saisi.trim() || parDefaut;
    const refus = batiDe(s.partie.etat, maisonId) ? s.partie.enregistrerPlan(maisonId, nom) : 'Cette maison n’existe plus.';
    if (refus) return s.avis(refus, 'limite');
    s.avis(`« ${nom} » est dans tes plans.`);
    s.ouvrirCase(MAISON, `plan/${s.partie.plans.at(-1)?.id ?? ''}`);
  }
  async function supprimerPlan(p: PlanTout): Promise<void> {
    if ((await demander(racine, 'Supprimer ce plan ?', `« ${p.nom} » disparaîtra de tes plans. Les maisons déjà posées restent.`, [{ texte: 'Annuler', valeur: '' }, { texte: 'Supprimer', valeur: 'oui', principal: true }])) === 'oui') s.partie.supprimerPlan(p.id);
  }
  async function nouveauTerrain(): Promise<void> {
    if ((await demander(racine, 'Nouveau terrain ?', 'Le terrain sera vidé. Tes plans gardés restent, et Annuler fera revenir ce terrain tant que la page est ouverte.', [{ texte: 'Garder mon terrain', valeur: '' }, { texte: 'Tout vider', valeur: 'oui', principal: true }])) !== 'oui') return;
    s.changerOutil('regarder');
    const { terrain, compteur } = s.partie.etat;
    const neuf: EtatJeu = etatInitial(terrain.graine + 1);
    s.partie.valider(compteur === undefined ? neuf : { ...neuf, compteur });
    s.selection.choisir(null);
    s.changerOutil('regarder');
    cadrerApres = true;
  }

  // ── Mise en place
  const zone = (e: Element): DOMRect => e.getBoundingClientRect();
  let taille = '';
  let montrerApres = false;
  /** Tout le terrain, une fois les tiroirs refermés et leur place rendue à la carte. */
  let cadrerApres = false;
  let placeBarre = 0;
  /** À l'ouverture d'un pays, on voit son personnage : ni hors de l'écran, ni derrière le panneau de départ. */
  let arrivee = true;
  let hautAtelier = 0;
  const mesurer = (): void => {
    const [l, haut] = [racine.clientWidth, racine.clientHeight];
    const paysage = matchMedia(PAYSAGE).matches;
    const dpr = devicePixelRatio;
    const cle = `${l}x${haut}@${dpr}`;
    const place = (e: HTMLElement): number => (e.hidden ? 0 : paysage ? zone(e).width : zone(e).height);
    // En paysage, un tiroir ouvert prend la place de la barre : on retient la place qu'elle occupe, pour que la carte ne saute pas.
    const b = s.bureau ? bureau.place(l) : null;
    if (b) placeBarre = b.colonne;
    else if (barres.outils.offsetParent) placeBarre = paysage ? l - zone(barres.outils).left : haut - zone(barres.outils).top;
    // La carte des zones prend tout l'écran : la barre du bas n'y est pas.
    const fixe = s.dictee.carteOuverte ? 0 : placeBarre;
    // Le clavier du téléphone couvre le bas de la page : pendant une recherche, le tiroir se pose au-dessus de lui.
    const v = window.visualViewport;
    const touches = s.cherche && v ? Math.max(0, Math.round(haut - v.height - v.offsetTop)) : 0;
    racine.style.setProperty('--clavier', `${touches}px`);
    racine.classList.toggle('au-clavier', touches > 80);
    const m = { haut: zone(barres.haut).bottom, bas: paysage ? 0 : fixe, gauche: 0, droite: paysage ? fixe : 0 };
    s.camera.flottant = s.bureau;
    if (cle !== taille) {
      const premiere = !taille;
      taille = cle;
      moteur.redimensionner(l, haut, dpr);
      s.camera.tailler(l, haut, m);
      // Au départ, tout le terrain est visible, quel que soit l'écran.
      if (premiere) s.camera.recadrerTerrain(false);
    } else s.camera.marges = m;
    // Les annonces passent sous le bandeau de ce qu'on a en main, aussi haut soit-il.
    const dit = barres.haut.querySelector<HTMLElement>('.consigne');
    racine.style.setProperty('--sous-consigne', `${dit?.offsetParent ? Math.ceil(zone(dit).bottom) + 8 : 0}px`);
    // Et sous les jauges et leur message, qui peut être ouvert en entier.
    const sous = vie ? Math.max(0, ...[...vie.rangee.children].filter((e) => (e as HTMLElement).offsetParent).map((e) => zone(e).bottom)) : 0;
    racine.style.setProperty('--sous-rangee', `${sous ? Math.ceil(sous) + 6 : 0}px`);
    // Le tiroir ne couvre jamais plus de 40 % de ce qui reste entre les barres ; ses images s'y ajustent.
    const carte = paysage ? l : haut - m.haut - fixe;
    const fenetre = ateliers() ? (paysage ? LARGE_ATELIER : Math.min(carte, haut * PART)) : 0;
    racine.style.setProperty('--tiroir-max', `${fenetre ? Math.floor(fenetre) : s.tiroir === 'construire' && !paysage ? Math.floor(Math.min(s.construire.liste ? HAUT_LISTE : HAUT_CONSTRUIRE, (haut - m.haut - fixe) * PART_CONSTRUIRE)) : Math.floor(carte * (s.tiroir === 'menu' && !paysage ? PART_MENU : PART_TIROIR))}px`);
    const variable = Math.max(0, (b ? b.panneau : place(tiroir.element)) - (paysage ? fixe : 0));
    s.camera.masque = { haut: 0, gauche: 0, bas: paysage ? 0 : variable, droite: paysage ? variable : 0 };
    // Les annonces restent au-dessus de la partie visible de la carte.
    racine.style.setProperty('--bas', `${fixe + (paysage ? 0 : variable)}px`);
    racine.style.setProperty('--cote', `${b ? b.panneau : paysage ? fixe + variable : 0}px`);
    if (s.ecriture) {
      const e = ecriture.masque(haut);
      s.camera.masque = { ...s.camera.masque, haut: Math.max(0, e.haut - m.haut), bas: Math.max(0, e.bas - m.bas) };
      const b = s.boiteDe(s.selection.cible);
      // Assez près pour lire ce qu'on écrit, entre le champ et le clavier.
      // La bulle du texte a besoin de place au-dessus de la pancarte.
      if (b) s.camera.approcher({ ...b, y0: b.y0 - 0.9 }, ECHELLE_LECTURE);
    }
    // La fenêtre d'un atelier grandit quand on déplie une chose : il doit rester en vue.
    if (ateliers() && !paysage && variable > hautAtelier + 1) montrerApres = true;
    hautAtelier = ateliers() ? variable : 0;
    s.camera.recaler();
    // Pas avant que les barres soient remplies : leur place compte.
    if (arrivee && vue !== -1) {
      arrivee = false;
      const lui = s.promeneur.ou();
      const place = { ...s.camera.zone };
      if (!invite.hidden) {
        const r = zone(invite);
        if (paysage) place.x1 = Math.min(place.x1, r.left);
        else place.y1 = Math.min(place.y1, r.top);
      }
      if (lui) s.camera.degager(lui, place);
    }
    if (cadrerApres) {
      cadrerApres = false;
      s.camera.recadrerTerrain();
    }
    if (montrerApres) {
      montrerApres = false;
      // Au téléphone, il reste peu de place au-dessus d'un atelier : pas sous la bulle qui vient de se dire.
      s.montrerSelection(ateliers() && !paysage ? sous + 66 : 0);
    }
  };

  let vueAvantEcriture: typeof s.camera.vue | null = null;
  /** Première fois avec l'outil Mur : comment tracer, et comment bouger la carte. */
  let indiquee = false;
  const indiquerMur = (): void => {
    if (indiquee) return;
    indiquee = true;
    if (dejaVu('royaume-indication-mur')) return;
    const schemaDoigts = schemaDeuxDoigts();
    schemaDoigts.classList.add('si-doigt');
    // Elle ne prend aucun toucher : un coin posé dessous l'est quand même, et la referme.
    const carteIndication = h('div', 'indication', schemaDoigts, h('p', 'si-doigt', h('b', '', 'Touche chaque coin, l’un après l’autre.'), h('b', '', 'Deux doigts déplacent la carte.')), h('p', 'si-clavier', h('b', '', 'Clique sur chaque coin, l’un après l’autre.'), h('b', '', 'Glisser avec le bouton droit déplace la carte.')));
    racine.append(carteIndication);
    canvas.addEventListener('pointerdown', () => carteIndication.remove(), { once: true });
  };
  let tiroirVu: NomTiroir | null = null;
  const coucheBarre = {
    reculer: () => {
      interrompre();
      s.revenir();
      return !s.peutRevenir;
    },
  };
  // Annuler et Refaire défont la construction : ils n'ont leur place qu'en Construire. Juste après un geste, Annuler reste un moment.
  let batis = partie.gestes;
  let annulerJusqua = 0;
  /** Un tracé pas encore bâti ne s'enregistre pas : si la page se ferme là, on le dira en revenant. */
  let enTrace = false;
  const montrerAnnuler = (): void => {
    const la = performance.now();
    if (partie.gestes !== batis) {
      batis = partie.gestes;
      annulerJusqua = Infinity;
    }
    // Le temps compte à partir du retour en Regarder ou en Agir.
    if (s.visite && annulerJusqua === Infinity) annulerJusqua = la + ANNULER_ENCORE;
    const encore = la < annulerJusqua && s.peutAnnuler && !s.peutRefaire;
    const cachees = s.visite && (s.surLaCarte ? !encore : !s.peutAnnuler && !s.peutRefaire);
    barres.haut.classList.toggle('sans-annuler', cachees);
    barres.haut.classList.toggle('annuler-seul', s.visite && s.surLaCarte && encore);
    if (!s.visite && annulerJusqua !== Infinity) annulerJusqua = 0;
  };
  const rafraichir = (): void => {
    s.bureau = reglerBureau(detecteur.mode);
    // Un seul panneau à la fois : ce qui s'ouvre sur la carte remplace la page.
    if (s.bureau && (s.tiroir || s.familles.trace || (!s.visite && pageRoyaume && !pageRoyaume.element.hidden))) fermerPages();
    if (partie.enTrace !== enTrace) ecrireTrace(dehors.cle, (enTrace = partie.enTrace) ? ['oui'] : []);
    racine.dataset.outil = s.outil;
    if (s.main?.genre === 'mur') indiquerMur();
    else racine.querySelector('.indication')?.remove();
    barres.rafraichir();
    barres.haut.classList.toggle('avec-bande', !!bande && !bande.element.hidden);
    montrerAnnuler();
    if (s.ecriture && !vueAvantEcriture) vueAvantEcriture = { ...s.camera.vue };
    ecriture.rafraichir();
    racine.classList.toggle('ecrit', !!s.ecriture);
    if (!s.ecriture && vueAvantEcriture) {
      s.camera.rejoindre(vueAvantEcriture);
      vueAvantEcriture = null;
    }
    // Un tiroir lié à une chose se referme avec elle.
    const c = s.selection.cible;
    if ((s.tiroir === 'teinte' && c?.genre !== 'meuble') || (s.tiroir === 'meuble' && c?.genre !== 'meuble' && c?.genre !== 'exterieur' && c?.genre !== 'trace') || (s.tiroir === 'battants' && !(c && 'maisonId' in c)) || (s.tiroir === 'portail' && !s.selection.portail)) s.tiroir = null;
    // Ce que l'on changeait n'est plus là.
    if (s.construire.liste?.change && !c && !s.hautChoisi) s.construire.reculer();
    let contenu: Contenu | null = null;
    if (s.tiroir) {
      if (ateliers()) contenu = atelier ??= tiroirAtelier(s, peintre, { babillard: poser('babillard', 'jardin'), ranger: () => s.ouvrirConstruire('ranger') });
      else contenus.set(s.tiroir, (contenu = contenus.get(s.tiroir) ?? creerContenu(s.tiroir)));
      contenu.rafraichir();
    }
    // La loupe : dans le tiroir de Construire. Ouvrir autre chose la range.
    if (s.tiroir !== 'construire' || s.construire.liste) s.cherche = false;
    racine.classList.toggle('cherche', s.cherche);
    racine.dataset.tiroir = ateliers() ? 'atelier' : s.tiroir ?? '';
    racine.classList.toggle('construit', s.tiroir === 'construire');
    tiroir.montrer(contenu);
    if (s.tiroir !== tiroirVu) {
      montrerApres = !!s.tiroir && !['menu', 'carte'].includes(s.tiroir);
      tiroirVu = s.tiroir;
    }
    // Le retour du téléphone recule d'un cran, comme le bouton.
    if (s.peutRevenir) empiler(coucheBarre);
    else depiler(coucheBarre);
    vie?.rafraichir();
    ordres.rafraichir();
    // Pendant que l'on place, peint, trace ou déplace, la petite carte laisse voir ce que l'on fait.
    if (pastille) pastille.element.hidden = s.tiroir === 'carte' || !!s.familles.trace || !!barreOutil(s) || !ligne.element.hidden;
    if (premiersPas) premiersPas.rafraichir(!s.familles.trace && !s.tiroir && !s.main && !s.ecriture && !s.dictee.enCours);
    else invite.hidden = !partie.vide || s.outil !== 'regarder' || !!s.tiroir || !!s.main;
    // Le panneau de départ occupe ce coin de l'écran.
    if (moi) moi.hidden = !!s.familles.trace || !(s.promeneur.horsDeVue || s.etages.luiAilleurs) || !s.visite || (!!s.tiroir && !s.bureau) || !!s.ecriture || (!invite.hidden && !s.bureau);
    bureau.rafraichir();
    mesurer();
  };

  let vue = -1;
  let vueSelection = -1;
  let prochainDiagnostic = 0;
  const interfaceAJour = (): void => {
    if (bande) {
      const cachee = bande.element.hidden;
      bande.suivre(s.partie.monde);
      if (bande.element.hidden !== cachee) s.version++;
      pageRoyaume?.suivre(s.partie.monde);
    }
    if (s.version !== vue || s.selection.version !== vueSelection) {
      vue = s.version;
      vueSelection = s.selection.version;
      rafraichir();
    }
    barres.battre();
    if (annulerJusqua && annulerJusqua !== Infinity && performance.now() >= annulerJusqua) {
      annulerJusqua = 0;
      montrerAnnuler();
      mesurer();
    }
    miniCarte?.suivre();
    pastille?.suivre(performance.now());
    vie?.suivre(performance.now());
    rouleau.suivre();
    selecteur?.suivre();
    niveaux?.suivre();
    ficheCiel?.suivre(performance.now());
    fluidite.suivre(performance.now());
    carteFile.suivre(performance.now());
    carteFamille.suivre(performance.now());
    carteRencontre.suivre(performance.now());
    aCote();
    questionTerrain.suivre();
    questionLieu.suivre();
    petitMenu.suivre();
    ligne.suivre();
    if (s.tiroir === 'construire') contenus.get('construire')?.rafraichir();
    souris.suivre();
    if (s.tiroir === 'menu') contenus.get('menu')?.rafraichir();
    if (ateliers()) atelier?.suivre(performance.now());
    else atelier?.fermee();
    const nuit = nuitDe();
    const moment = momentAffiche();
    // Le choix du joueur passe avant l'heure ; entre les deux seuils, rien ne bouge.
    const cible = voulu(nuit > NUIT_ON || (nuit >= NUIT_OFF && moment === 'nuit'));
    if (cible !== moment) {
      habiller(cible);
      peintre.changerNuit(cible === 'nuit');
    }
    const t = performance.now();
    if (!diagnostic.hidden && t > prochainDiagnostic) {
      prochainDiagnostic = t + 500;
      const d = moteur.diagnostic();
      const c = boucle.cout();
      diagnostic.textContent = [
        `${d.ips.toFixed(0)} images/s, pire écart ${d.ecartPire.toFixed(0)} ms`, `moteur ${d.msMoyen.toFixed(1)} ms, interface ${c.moyen.toFixed(2)} ms`, `densité ${d.densite.toFixed(2)}, ${d.memoireMo.toFixed(0)} Mo, ${d.mode}`,
        `${d.objets} objets, ${d.enAttente} en attente`, `retard du geste ${d.retardGesteMs.toFixed(0)} ms`, ...[...d.erreurs, ...incidents].slice(0, 4),
      ].join('\n');
    }
  };

  // ── Interruptions : tout geste se termine proprement
  const interrompre = (): void => gestes.interrompre();
  addEventListener('blur', interrompre, { signal });
  matchMedia(PAYSAGE).addEventListener('change', () => {
    interrompre();
    montrerApres = true;
    s.version++;
  }, { signal });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) return;
    interrompre();
    s.quitterPage();
  }, { signal });
  addEventListener('pagehide', () => {
    interrompre();
    s.quitterPage();
  }, { signal });
  window.visualViewport?.addEventListener('resize', () => { if (s.ecriture || s.cherche) s.version++; }, { signal });
  window.visualViewport?.addEventListener('scroll', () => { if (s.ecriture || s.cherche) s.version++; }, { signal });
  const observateur = new ResizeObserver(() => { s.version++; });
  observateur.observe(racine);

  garderDuRebond(racine, { signal });
  garderLesTouchersDeLaCarte(canvas, { signal });
  // ── Le navigateur ne zoome pas et ne défile pas la page
  for (const nom of ['gesturestart', 'gesturechange', 'dblclick']) racine.addEventListener(nom, (e) => e.preventDefault(), { signal });
  racine.addEventListener('touchmove', (e) => {
    if (e.touches.length > 1 && e.cancelable) e.preventDefault();
  }, { passive: false, signal });

  // ── Clavier
  const clavier = new Clavier(s, commandes);
  const choix: Readonly<Record<string, () => void>> = { 'choix.precedent': () => s.roulette.tourner(-1), 'choix.suivant': () => s.roulette.tourner(1), 'choix.faire': () => s.roulette.valider(), 'choix.fermer': () => s.roulette.fermer() };
  suivreLeClavier(signal);
  // Le prix que l'on paie est celui qu'on lisait en appuyant (`construire.appuyer`).
  addEventListener('pointerdown', (e) => { if (e.isPrimary) s.construire.appuyer(); }, { capture: true, passive: true, signal });
  addEventListener('keydown', (e) => { if (!e.repeat) s.construire.appuyer(); }, { capture: true, passive: true, signal });
  addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    const cible = e.target as HTMLElement | null;
    if (apprendre(e)) etiqueterTout(racine, detecteur.mode);
    const [champ, couche] = [estChampTexte(cible) || !!s.ecriture, !!racine.querySelector('.voile:not([hidden]), .plein:not([hidden])')];
    // Entrée gardée enfoncée n'appuie qu'une fois : le navigateur, lui, rappuierait sur le bouton, et paierait dix fois.
    if (e.key === 'Enter' && e.repeat && !champ) return e.preventDefault();
    if (s.roulette.ouverte && !couche && !champ) {
      const [r] = raccourcisDe(e, s.outil, true, 'petitMenu');
      if (r) {
        if (!e.repeat || r.repete) choix[r.commande]!();
        return e.preventDefault();
      }
    }
    if (e.key === 'Enter' && couche && !champ && !e.defaultPrevented) {
      // La question est la dernière chose lue : Entrée y répond, même si le clavier est resté sur le bouton qui l'a posée.
      const q = questionVue();
      const surUnAutre = !!cible?.closest?.('button, a[href]') && cible.closest('[data-cle]') !== q?.dUn;
      if (q && !surUnAutre) return q.oui.click(), e.preventDefault();
    }
    const pris = clavier.appuyer(e, {
      champ,
      commande: cible?.matches?.('input[type="range"]') ? 'curseur' : cible?.closest?.('button, a[href]') ? 'bouton' : null,
      couche,
      panneau: s.bureau && !racine.querySelector('.voile:not([hidden])'),
      texte: !!getSelection()?.toString(),
      // Derrière Royaume, le temps continue : Espace l'arrête et le relance là aussi.
      tempsQuiCourt: !racine.querySelector('.voile:not([hidden]), .plein:not([hidden]):not(.royaume)'),
    });
    if (pris) e.preventDefault();
  }, { signal });
  addEventListener('keyup', (e) => clavier.relacher(e.code), { signal });
  addEventListener('blur', () => clavier.toutRelacher(), { signal });
  // Un bouton cliqué ne garde pas le clavier : Espace et Entrée restent au jeu. Atteint avec Tab, il le garde.
  racine.addEventListener('click', (e) => {
    if (e.detail > 0) (e.target as Element).closest<HTMLElement>('button')?.blur();
  }, { signal });
  canvas.tabIndex = 0;
  canvas.addEventListener('pointerdown', () => canvas.focus({ preventScroll: true }));

  const annoncer = (texte: string, suite?: { mot: string; faire(): void }): void => {
    const bandeau = h('div', 'bandeau', h('p', '', insecables(texte)),
      // La partie ne sera pas gardée : la façon de l'emporter est là, sous la main.
      partie.stockagePerdu && bouton('', () => void copierPartie(racine, partie), 'Copier ma partie'), suite && bouton('', () => { bandeau.remove(); suite.faire(); }, suite.mot), bouton('', () => bandeau.remove(), 'D’accord'));
    racine.append(bandeau);
  };

  // Un pays tout neuf commence par dire pourquoi l'on est là ; le temps attend qu'on ait lu.
  if (partie.neuve && partie.etat.simulation?.caravane) {
    partie.suspendre();
    parchemin().raconter('Décharger ma caravane', phrasesDArrivee(partie.etat));
    empiler(coucheLettre);
    apresRecit = () => {
      partie.reprendre();
      arrivee = true;
      s.version++;
    };
  } else if (partie.caravaneRecue) s.avis('Une charrette t’attend près de toi : elle porte une maison en pièces, à monter où tu veux.', 'info', true);
  // Un bandeau, et non une bulle : elle passerait pendant que le pays paraît.
  if (lireTrace(dehors.cle).length) annoncer('Tu avais un tracé en cours, sans « Bâtir » : il n’a pas été gardé.');
  ecrireTrace(dehors.cle, []);
  // Une partie d'avant : ses employés fabriquaient sans qu'on le demande.
  const listes = direLesListes(partie.etat);
  if (listes) { annoncer(listes, { mot: 'Voir mes gens', faire: () => ouvrirRoyaume('Gens') }); listesDites = racine.lastElementChild; }

  // La colonne d'abord : sa place compte dans le premier cadrage.
  bureau.rafraichir();
  mesurer();
  const boucle = lancerBoucle(s, moteur, interfaceAJour, enPanne, calque.dessiner);
  if (moteur.diagnostic().mode === 'secours') annoncer('Ce navigateur dessine le jeu au ralenti : la carte se met à jour quand le doigt s’arrête. Tout le reste marche.');
  return {
    session: s, moteur, boucle, annoncer,
    detruire() {
      s.quitterPage();
      boucle.arreter();
      coupure.abort();
      observateur.disconnect();
      fermerDialogue();
      if (aide) depiler(coucheAide);
      depiler(coucheCatalogue);
      depiler(coucheBarre);
      depiler(coucheRoyaume);
      depiler(coucheLettre);
      moteur.detruire();
      racine.replaceChildren();
      racine.removeAttribute('style');
      reglerBureau(null);
      delete racine.dataset.outil;
      delete racine.dataset.tiroir;
      racine.classList.remove('ecrit');
    },
  };
}
