import type { Horloge } from '../contrat';
import { ALLURES, climatDe } from '../../modele';
import type { Climat } from '../../carte/contrat';
import { type Action, consigne, consignePinceau, contexte } from './actions';
import type { Peintre } from '../../catalogue/peintre';
import type { Commandes } from './commandes';
import { indiquerSuite } from './defilement';
import { bouton, boutonIcone, h, habillerBouton, presser } from './dom';
import { iconeDuMoment } from './ciel';
import { type NomIcone, icone } from './icones';
import { lireMeteo } from './lectures';
import { type ModeDeJeu, insecables, selonMode } from './mode';
import { creerBandeauDevis } from './bandeauDevis';
import { devisDuMoment } from './devis';
import { consigneSol } from './outils/brosse';
import { estEnSerie } from './outils/poser';
import type { Onglet } from './outils/types';
import { entrees } from './tiroirs/contenus';
import { vignette } from './tiroirs/etagere';
import { marquer } from './pastilles';
import type { Session } from './session';

/** Les barres : heure et réglages en haut, outils sous le pouce, actions de la chose choisie. */

/** Onglets de Construire ; les deux derniers n'existent que sur la carte. */
const ONGLETS: readonly [Onglet, NomIcone, string][] = [['batir', 'batir', 'Bâtir'], ['meubler', 'meubler', 'Meubler'], ['jardin', 'jardin', 'Jardin'], ['terrain', 'terrain', 'Terrain']];
const ICONES_VITESSE: Readonly<Record<Horloge['vitesse'], NomIcone>> = { 0: 'pause', 1: 'lecture', 2: 'vite', 3: 'vite', 5: 'vite', 10: 'vite' };
/** Ce que le modèle annonce pour chaque vitesse : aucun chiffre écrit ici. */
export const texteVitesse = (v: Horloge['vitesse']): string => (v ? `×${String(ALLURES[v]).replace('.', ',')}` : 'Pause');

export const texteHeure = (heure: number): string => `${Math.floor(heure)} h ${String(Math.floor((heure % 1) * 60)).padStart(2, '0')}`;

const SAISONS_DITES: Record<Climat['saison'], string> = { printemps: 'Printemps', ete: 'Été', automne: 'Automne', hiver: 'Hiver' };
/** « Printemps, jour 3 » : une date passée ou à venir (une lettre, le marchand). La date du jour s'écrit avec `texteDate`. */
export const texteJour = (c: Pick<Climat, 'saison' | 'jourDeSaison'>): string => `${SAISONS_DITES[c.saison]}, jour ${c.jourDeSaison}`;

/** La date du jour, partout où elle se lit : « Automne 10, an 1 ». */
export const texteDate = (c: Pick<Climat, 'saison' | 'jourDeSaison' | 'annee'>): string => `${SAISONS_DITES[c.saison]} ${c.jourDeSaison}, an ${c.annee}`;
/** La même, pour la voix : « Automne, jour 10, année 1 ». */
export const direDate = (c: Pick<Climat, 'saison' | 'jourDeSaison' | 'annee'>): string => `${texteJour(c)}, année ${c.annee}`;

export interface Barres {
  haut: HTMLElement;
  vitesse: HTMLElement;
  /** La seule barre d'actions : principale, onglets de Construire, ou actions du moment, toujours à la même place. */
  outils: HTMLElement;
  annonces: HTMLElement;
  /** Pour la colonne et le panneau de l'ordinateur (`bureau.ts`) : les cinq modes, les onglets de Construire, le nom de la chose choisie. */
  modes(): Action[];
  onglets(): Action[];
  titre(): string;
  /** À appeler quand quelque chose a changé. */
  rafraichir(): void;
  /** À chaque image : l'heure et la bulle, seulement si leur texte change. */
  battre(): void;
}

export function creerBarres(s: Session, peintre: Peintre, commandes: Commandes, mode: () => ModeDeJeu): Barres {
  // ── En haut
  const aiguille = h('span', 'aiguille');
  const lecture = h('span', '');
  const cadran = h('span', 'cadran', aiguille);
  // Le calendrier n'existe que sur la carte.
  const date = s.surLaCarte ? h('span', 'date') : null;
  /** Bouton d'une commande : le clic et la touche font la même chose. */
  const cmd = (commande: string, ic: NomIcone, libelle: string, classe = ''): HTMLButtonElement => marquer(boutonIcone(classe, ic, libelle, () => commandes[commande]!()), commande, libelle);
  // Cinq touchers rapides sur l'heure : le panneau de mesures, pour qui sait qu'il existe.
  let touchers: number[] = [];
  const heure = marquer(bouton('heure', () => {
    commandes['heure']!();
    const t = performance.now();
    touchers = [...touchers.filter((x) => t - x < 2500), t];
    if (touchers.length < 5) return;
    touchers = [];
    s.ouvrir(null);
    commandes['diagnostic']!();
  }, cadran, date ? h('span', 'moment', lecture, date) : lecture), 'heure', s.surLaCarte ? 'Le temps qu’il fait' : 'Régler l’heure');
  heure.setAttribute('aria-label', s.surLaCarte ? 'L’heure et le temps qu’il fait' : 'Régler l’heure');
  const vitesse = marquer(boutonIcone('', 'lecture', '', () => commandes['basculerVitesse']!()), 'pause', 'Changer la vitesse du temps ; Espace : pause ou reprise');
  vitesse.classList.add('vitesse');
  const annuler = cmd('annuler', 'annuler', 'Annuler');
  const refaire = cmd('refaire', 'refaire', 'Refaire');
  const image = h('span', 'image');
  const texteConsigne = h('span', '');
  const devis = creerBandeauDevis(peintre, (choix, maisonId) => s.changerPlancher(choix, maisonId));
  const bandeau = h('div', 'consigne', image, h('div', 'dit', texteConsigne, devis.element));
  const haut = h('header', 'haut', heure, vitesse, h('div', 'espace', bandeau), annuler, refaire);

  // ── La barre : un seul étage à la fois, au même endroit et à la même taille
  const titre = h('p', 'titre');
  const rangee = h('div', 'rangee');
  indiquerSuite(rangee);
  const outils = h('nav', 'outils', titre, rangee);
  outils.setAttribute('aria-label', 'Outils');

  const passer = (id: string, libelle: string, ic: NomIcone, actif?: boolean): Action => ({ id, libelle, icone: ic, commande: id, faire: () => commandes[id]!(), ...(actif !== undefined && { actif }) });
  const retour: Action = { id: 'retour', libelle: 'Retour', icone: 'fleche', commande: 'echapper', faire: () => s.revenir() };
  const lesOnglets = (): Action[] => ONGLETS.filter(([nom]) => s.surLaCarte || nom !== 'terrain').map(([nom, ic, libelle]) => passer(`onglet.${nom}`, libelle, ic, s.onglet === nom));
  const lesModes = (): Action[] => [
    passer('outil.regarder', 'Regarder', 'regarder', s.outil === 'regarder' && !s.tiroir), ...(s.surLaCarte ? [passer('outil.agir', 'Agir', 'agir', s.outil === 'agir' && s.tiroir !== 'menu')] : []), passer('construire', 'Construire', 'construire', false),
    ...(s.surLaCarte ? [passer('royaume', 'Royaume', 'royaume')] : []), passer('menu', 'Menu', 'menu', s.tiroir === 'menu'),
  ];
  /** Sur ordinateur, le panneau a sa croix : pas de bouton Retour. */
  const reculer = (): Action[] => (s.bureau ? [] : [retour]);
  /** Ce que la barre montre en ce moment. */
  const etage = (): { cle: string; titre: string; actions: Action[] } => {
    // On trace la terre d'une famille : rien d'autre ne se fait en même temps.
    if (s.familles.trace) return { cle: 'actions', titre: '', actions: [...reculer(), ...s.familles.actions()] };
    const c = contexte(s);
    const propres = !!s.solChoisi || !!s.main || s.trace.questions.length > 0 || !!s.selection.cible || (s.outil === 'terrain' || s.outil === 'batir' ? s.actionsOutil || !!s.nature : !!s.nature);
    if (propres && c.actions.length) {
      const actions = c.actions.filter((a) => !a.second);
      if (actions.length < c.actions.length) actions.push({ id: 'plus', libelle: 'Plus', icone: 'plus', actif: s.tiroir === 'plus', faire: () => s.ouvrir(s.tiroir === 'plus' ? null : 'plus') });
      // Terminer lâche ce que l'on tient : c'est aussi Retour.
      return { cle: 'actions', titre: c.titre, actions: [...(actions.some((x) => x.id === 'terminer') ? [] : reculer()), ...actions] };
    }
    if (!s.visite) {
      return { cle: 'onglets', titre: c.titre, actions: [retour, ...lesOnglets()] };
    }
    return { cle: 'principale', titre: c.titre, actions: lesModes() };
  };
  let signature = '';
  let etageVu = '';
  let actions: Action[] = [];
  const montrerBarre = (): void => {
    const e = etage();
    ({ actions } = e);
    titre.textContent = e.titre;
    titre.hidden = !e.titre;
    const sig = actions.map((a) => `${a.id}|${a.libelle}|${a.icone}`).join();
    if (sig !== signature) {
      signature = sig;
      rangee.replaceChildren(...actions.map((a, i) => marquer(boutonIcone(a.danger ? 'danger' : a.principal ? 'terminer' : a.id === 'retour' ? 'revenir' : '', a.icone, a.libelle, () => {
        s.arreterGeste();
        actions[i]?.faire();
        s.version++;
      }), a.commande ?? (a.id === 'ecrire' ? 'valider' : a.id), a.libelle)));
      rangee.scrollTo(0, 0);
    }
    outils.dataset.etage = e.cle;
    if (e.cle !== etageVu) {
      // Un fondu bref : on voit que la barre a changé, sans que rien ne bouge autour.
      if (etageVu) rangee.animate?.([{ opacity: 0.25 }, { opacity: 1 }], { duration: 140, easing: 'ease-out' });
      etageVu = e.cle;
    }
    actions.forEach((a, i) => {
      const b = rangee.children[i] as HTMLButtonElement;
      if (a.actif === undefined) b.removeAttribute('aria-pressed');
      else presser(b, a.actif);
    });
  };

  // ── Annonces : consigne de l'objet en main, bulle d'avis
  let imageDe = '';
  let apercuVu: unknown;
  let traceVu = -1;
  const montrerMain = (): void => {
    const m = s.main;
    if (s.familles.trace) {
      const c = s.familles.consigne();
      [bandeau.hidden, image.hidden] = [false, true];
      devis.montrer(null);
      bandeau.classList.toggle('refus', c.refus);
      texteConsigne.textContent = insecables(c.texte);
      return;
    }
    apercuVu = s.guides.apercu;
    traceVu = s.trace.version;
    const d = devisDuMoment(s);
    devis.montrer(d);
    if (s.outil === 'terrain') {
      // Le pinceau : quoi peindre, puis ce que ça donnerait.
      bandeau.hidden = false;
      image.hidden = true;
      bandeau.classList.toggle('refus', !s.pinceau.vide && !s.pinceau.apercu.possible);
      texteConsigne.textContent = insecables(consignePinceau(s));
      return;
    }
    bandeau.classList.remove('refus');
    bandeau.hidden = !d && (!m || s.trace.questions.length > 0);
    if (!m) {
      image.hidden = true;
      imageDe = '';
      if (d) texteConsigne.textContent = `${d.nom}${d.duree && ` : ${d.duree}`}.`;
      return;
    }
    // En traçant, le prix de ce que l'on trace remplace la consigne, lue au premier coin.
    texteConsigne.textContent = d && m.genre === 'mur' ? `${d.nom}${d.duree && ` : ${d.duree}`}.` : selonMode(m.genre === 'sol' ? consigneSol(s.brosse, s.trace.coins) : consigne(m, s.trace.coins), mode()) + (d && m.genre === 'plan' ? ` ${d.duree[0]!.toUpperCase()}${d.duree.slice(1)}.` : '');
    const id = m.genre === 'materiau' ? m.id : m.genre === 'mur' ? (s.materiaux.mur ?? 'bois') : m.genre === 'sol' ? s.brosse.sol : m.genre === 'ouverture' ? m.style : 'type' in m ? m.type : undefined;
    const e = id && entrees.find((x) => x.id === id && (m.genre === 'mur' || m.genre === 'sol' ? x.source === m.genre : m.genre === 'materiau' ? x.source === m.source : (x.source === 'meuble') === (m.genre === 'meuble')));
    const modele = estEnSerie(m) ? m.modele : 0;
    const cle = e ? `${e.cle}/${modele}` : '';
    image.hidden = !e;
    if (cle === imageDe) return;
    imageDe = cle;
    peintre.oublier(image);
    image.replaceChildren(...(e ? [vignette(peintre, e, modele)] : []));
  };
  const bulle = h('p', 'bulle');
  bulle.setAttribute('role', 'status');
  const annonces = h('div', 'annonces', bulle);

  let minute = -1;
  let jour = '';
  let annonce = '';
  let cielVu = '';
  let zoneVue = -1;
  let solVu = -1;
  let dit: string | null = '';
  return {
    haut, vitesse, outils, annonces, modes: lesModes, onglets: lesOnglets, titre: () => titre.textContent ?? '',
    rafraichir() {
      const v = s.partie.etat.horloge.vitesse;
      // Une pause voulue par le jeu se distingue d'une pause voulue par le joueur.
      vitesse.classList.toggle('chantier', s.partie.enChantier);
      habillerBouton(vitesse, ICONES_VITESSE[v], s.partie.enChantier ? (s.surLaCarte ? 'Pause' : 'Pause chantier') : v ? texteVitesse(v) : 'Pause');
      vitesse.setAttribute('aria-label', s.partie.enChantier ? 'Temps en pause pendant la construction ; toucher pour le relancer' : v ? `Temps ${texteVitesse(v)}` : 'Pause');
      annuler.disabled = !s.peutAnnuler;
      refaire.disabled = !s.peutRefaire;
      montrerMain();
      montrerBarre();
    },
    battre() {
      const { heure: maintenant } = s.partie.etat.horloge;
      const m = Math.floor(maintenant * 60) + (s.partie.etat.horloge.jour ?? 0) * 1440;
      if (m !== minute) {
        minute = m;
        lecture.textContent = texteHeure(maintenant);
        aiguille.style.transform = `rotate(${(maintenant / 12) * 360}deg)`;
        const ciel = date ? lireMeteo(s.partie.etat) : null;
        if (date) {
          const c = climatDe(s.partie.etat);
          const dit = direDate(c);
          if (dit !== jour) {
            jour = dit;
            date.textContent = texteDate(c);
            annonce = dit;
            cielVu = '';
          }
          // Dans un pays, le cadran laisse sa place au temps qu'il fait : l'heure est déjà écrite à côté.
          const nom = ciel ? iconeDuMoment(s.partie.etat, ciel) : '';
          if (`${nom}|${ciel?.phrase ?? ''}` !== cielVu) {
            cielVu = `${nom}|${ciel?.phrase ?? ''}`;
            cadran.classList.toggle('ciel', !!nom);
            cadran.replaceChildren(nom ? icone(nom) : aiguille);
            heure.setAttribute('aria-label', `${annonce}.${ciel ? ` ${ciel.phrase} Voir le temps qu’il fait` : ''}`);
          }
        }
      }
      // Un tracé qui se ferme montre le devis de sa maison.
      if (s.vit && !s.visite && (s.guides.apercu !== apercuVu || (s.main?.genre === 'mur' && s.trace.version !== traceVu))) montrerMain();
      // Le devis suit le doigt, sans refaire les barres.
      if (s.outil === 'terrain' && s.pinceau.version !== zoneVue) {
        zoneVue = s.pinceau.version;
        montrerMain();
      }
      if (s.main?.genre === 'sol' && s.brosse.version !== solVu) {
        solVu = s.brosse.version;
        montrerMain();
      }
      const texte = s.message?.texte ?? null;
      if (texte !== dit) {
        dit = texte;
        bulle.classList.toggle('visible', !!texte);
        if (texte) {
          bulle.textContent = selonMode(texte, mode());
          bulle.classList.toggle('limite', s.message!.ton === 'limite');
        }
      }
    },
  };
}
