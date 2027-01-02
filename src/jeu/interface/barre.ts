import { enSerie } from './outils/types';
import type { Horloge } from '../contrat';
import { ALLURES, climatDe } from '../../modele';
import type { Climat } from '../../carte/contrat';
import { type Action, barreOutil, consigne, consignePinceau, contexte } from './actions';
import type { Commandes } from './commandes';
import { indiquerSuite } from './defilement';
import { bouton, boutonIcone, h, habillerBouton, presser } from './dom';
import { iconeDuMoment } from './ciel';
import { type NomIcone, icone } from './icones';
import { lireMeteo } from './lectures';
import { type ModeDeJeu, insecables, selonMode } from './mode';
import { aDireDuDevis, creerBandeauDevis } from './bandeauDevis';
import { devisDuMoment } from './devis';
import { consigneSol } from './outils/brosse';
import { marquer } from './pastilles';
import type { Session } from './session';
import { tenir } from './tenir';

/** Les barres : heure et réglages en haut, outils sous le pouce, actions de la chose choisie. */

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
  /** La seule barre d'actions : celle de tous les jours, ou les actions de l'ouvrage en cours, toujours à la même place. */
  outils: HTMLElement;
  annonces: HTMLElement;
  /** Les cinq modes, pour la colonne de l'ordinateur (`bureau.ts`). */
  modes(): Action[];
  /** À appeler quand quelque chose a changé. */
  rafraichir(): void;
  /** À chaque image : l'heure et la bulle, seulement si leur texte change. */
  battre(): void;
}

export function creerBarres(s: Session, commandes: Commandes, mode: () => ModeDeJeu): Barres {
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
  const vitesse = marquer(boutonIcone('', 'lecture', '', () => commandes['basculerVitesse']!()), 'pause', 'Changer la vitesse ; tenir : pause');
  tenir(vitesse, () => { commandes['arreterTemps']!(); s.vibrer(10); }, () => !!s.partie.etat.horloge.vitesse);
  vitesse.classList.add('vitesse');
  const annuler = cmd('annuler', 'annuler', 'Annuler');
  const refaire = cmd('refaire', 'refaire', 'Refaire');
  const texteConsigne = h('span', '');
  const devis = creerBandeauDevis((choix, maisonId) => s.changerPlancher(choix, maisonId));
  const bandeau = h('div', 'consigne', h('div', 'dit', texteConsigne, devis.element));
  const haut = h('header', 'haut', heure, vitesse, h('div', 'espace', bandeau), annuler, refaire);

  // ── La barre : un seul étage à la fois, au même endroit et à la même taille
  const titre = h('p', 'titre');
  const rangee = h('div', 'rangee');
  indiquerSuite(rangee);
  const outils = h('nav', 'outils', titre, rangee);
  outils.setAttribute('aria-label', 'Outils');

  const passer = (id: string, libelle: string, ic: NomIcone, actif?: boolean): Action => ({ id, libelle, icone: ic, commande: id, faire: () => commandes[id]!(), ...(actif !== undefined && { actif }) });
  const retour: Action = { id: 'retour', libelle: 'Retour', icone: 'croix', commande: 'echapper', faire: () => s.revenir() };
  const lesModes = (): Action[] => [
    passer('outil.regarder', 'Regarder', 'regarder', s.outil === 'regarder' && !s.tiroir), ...(s.surLaCarte ? [passer('outil.agir', 'Agir', 'agir', s.outil === 'agir' && s.tiroir !== 'menu')] : []),
    passer('construire', 'Construire', 'construire', !s.visite && s.tiroir !== 'menu' && s.tiroir !== 'carte'),
    ...(s.surLaCarte ? [passer('royaume', 'Royaume', 'royaume')] : []), passer('menu', 'Menu', 'menu', s.tiroir === 'menu'),
  ];
  /** Ce que la barre montre en ce moment : la barre de tous les jours, ou ce qui se fait de l'ouvrage en cours. */
  const etage = (): { cle: string; titre: string; actions: Action[] } => {
    // On trace la terre d'une famille, ou la zone commune : rien d'autre ne se fait en même temps.
    if (s.familles.trace) return { cle: 'actions', titre: '', actions: [retour, ...s.familles.actions()] };
    const ouvrage = barreOutil(s);
    if (ouvrage) return { cle: 'actions', titre: contexte(s).titre, actions: ouvrage };
    return { cle: 'principale', titre: '', actions: lesModes() };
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
      rangee.replaceChildren(...actions.map((a, i) => marquer(boutonIcone(a.danger ? 'danger' : a.principal ? 'terminer' : a.id === 'retour' || a.id === 'annuler-ouvrage' ? 'revenir' : '', a.icone, a.libelle, () => {
        s.arreterGeste();
        const la = actions[i];
        if (la && !la.inactif) la.faire();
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
      b.disabled = !!a.inactif;
      b.classList.toggle('eteint', !!a.eteint);
      if (a.eteint) b.setAttribute('aria-disabled', 'true'); else b.removeAttribute('aria-disabled');
      if (a.dit) b.setAttribute('aria-label', `${a.dit}, ${a.libelle}`);
    });
  };

  // ── Annonces : consigne de l'objet en main, bulle d'avis
  let apercuVu: unknown;
  let traceVu = -1;
  /** Le bandeau dit quoi faire, et ce que la ligne du prix, en bas, ne dit pas. */
  const montrerMain = (): void => {
    const m = s.main;
    bandeau.classList.remove('refus');
    if (s.familles.trace) {
      const c = s.familles.consigne();
      bandeau.hidden = false;
      devis.montrer(null);
      bandeau.classList.toggle('refus', c.refus);
      texteConsigne.textContent = insecables(c.texte);
      texteConsigne.hidden = false;
      return;
    }
    apercuVu = s.guides.apercu;
    traceVu = s.trace.version;
    const d = devisDuMoment(s);
    devis.montrer(d);
    // Le pinceau : quoi peindre, puis ce que ça donnerait.
    if (s.outil === 'terrain') bandeau.classList.toggle('refus', !s.pinceau.vide && !s.pinceau.apercu.possible);
    const texte = s.nommer.consigne() ?? (s.outil === 'terrain' ? consignePinceau(s) : m && !s.trace.questions.length ? (m.genre === 'sol' ? consigneSol(s.brosse, s.trace.coins) : enSerie(m) && !s.placement && s.construire.entame ? 'Touche une autre place, ou Terminer.' : consigne(m, s.trace.coins)) : !m && !s.tiroir && !s.construire.retouche && d?.duree ? `${d.nom} : ${d.duree}.` : '');
    // En traçant, le temps qu'il faut remplace la consigne, lue au premier coin.
    texteConsigne.textContent = insecables(selonMode(d && m?.genre === 'mur' && d.duree ? `${d.nom} : ${d.duree}.` : texte, mode()) + (d && m?.genre === 'plan' && d.duree ? ` ${d.duree[0]!.toUpperCase()}${d.duree.slice(1)}.` : ''));
    texteConsigne.hidden = !texteConsigne.textContent;
    bandeau.hidden = texteConsigne.hidden && !aDireDuDevis(d);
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
    haut, vitesse, outils, annonces, modes: lesModes,
    rafraichir() {
      const v = s.partie.etat.horloge.vitesse;
      // Une pause voulue par le jeu se distingue d'une pause voulue par le joueur.
      vitesse.classList.toggle('chantier', s.partie.enChantier);
      habillerBouton(vitesse, ICONES_VITESSE[v], s.partie.enChantier ? (s.surLaCarte ? 'Pause' : 'Pause chantier') : v ? texteVitesse(v) : 'Pause');
      vitesse.setAttribute('aria-label', s.partie.enChantier ? 'Temps en pause pendant la construction ; toucher pour le relancer' : v ? `Vitesse ${texteVitesse(v)}. Tenir pour mettre en pause` : `En pause. Toucher pour reprendre à ${texteVitesse(s.partie.vitesseAvantPause)}`);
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
          bulle.classList.toggle('devant', !!s.message!.devant);
        }
      }
    },
  };
}
