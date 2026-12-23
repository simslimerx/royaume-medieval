import { type Action, consigne, contexte } from './actions';
import { bouton, boutonIcone, h, habillerBouton, presser } from './dom';
import { type NomIcone, icone } from './icones';
import type { NomOutil } from './outils/types';
import type { Session } from './session';

/** Les barres : heure et réglages en haut, outils sous le pouce, actions de la chose choisie. */

const OUTILS: readonly [NomOutil, NomIcone, string][] = [['regarder', 'regarder', 'Regarder'], ['batir', 'batir', 'Bâtir'], ['meubler', 'meubler', 'Meubler'], ['jardin', 'jardin', 'Jardin']];
const VITESSES: readonly [NomIcone, string][] = [['pause', 'Pause'], ['lecture', 'Temps ×1'], ['vite', 'Temps ×2'], ['vite', 'Temps ×3']];

export const texteHeure = (heure: number): string => `${Math.floor(heure)} h ${String(Math.floor((heure % 1) * 60)).padStart(2, '0')}`;

export interface Barres {
  haut: HTMLElement;
  outils: HTMLElement;
  contexte: HTMLElement;
  annonces: HTMLElement;
  /** À appeler quand quelque chose a changé. */
  rafraichir(): void;
  /** À chaque image : l'heure et la bulle, seulement si leur texte change. */
  battre(): void;
}

export function creerBarres(s: Session, o: { catalogue(): void }): Barres {
  // ── En haut
  const aiguille = h('span', 'aiguille');
  const lecture = h('span', '');
  const heure = bouton('heure', () => s.ouvrir(s.tiroir === 'menu' ? null : 'menu'), h('span', 'cadran', aiguille), lecture);
  heure.setAttribute('aria-label', 'Régler l’heure');
  const vitesse = boutonIcone('', 'lecture', '', () => s.partie.reglerVitesse((s.partie.etat.horloge.vitesse + 1) % 4));
  const annuler = boutonIcone('', 'annuler', 'Annuler', () => s.annuler());
  const refaire = boutonIcone('', 'refaire', 'Refaire', () => s.refaire());
  const aimant = boutonIcone('bascule', 'aimant', 'Aimant', () => {
    s.aimant = !s.aimant;
    s.avis(s.aimant ? 'Aimant activé : murs et meubles s’alignent.' : 'Aimant coupé : tout se place librement.');
    s.version++;
  });
  const menu = boutonIcone('bascule', 'menu', 'Menu', () => s.ouvrir(s.tiroir === 'menu' ? null : 'menu'));
  const haut = h('header', 'haut', heure, vitesse, h('span', 'espace'), annuler, refaire, aimant, menu);

  // ── Outils
  const boutons = OUTILS.map(([nom, ic, libelle]) => boutonIcone('', ic, libelle, () => {
    const tiroir = nom === 'meubler' ? 'meubles' : nom === 'jardin' ? 'jardin' : null;
    // Retoucher le même outil ouvre ou ferme son tiroir.
    if (s.outil === nom && tiroir) {
      s.prendre(null);
      s.ouvrir(s.tiroir === tiroir ? null : tiroir);
    } else s.changerOutil(nom);
  }));
  const outils = h('nav', 'outils', ...boutons, boutonIcone('', 'catalogue', 'Catalogue', o.catalogue));
  outils.setAttribute('aria-label', 'Outils');

  // ── Actions de la chose choisie
  const titre = h('p', 'titre');
  const rangee = h('div', 'rangee');
  const barreContexte = h('div', 'contexte', titre, rangee);
  let signature = '';
  let actions: Action[] = [];
  const montrerContexte = (): void => {
    const c = contexte(s);
    actions = c.actions;
    barreContexte.hidden = !actions.length;
    titre.textContent = c.titre;
    titre.hidden = !c.titre;
    const sig = actions.map((a) => `${a.id}|${a.libelle}|${a.icone}`).join();
    if (sig !== signature) {
      signature = sig;
      rangee.replaceChildren(...actions.map((a, i) => boutonIcone(a.danger ? 'danger' : '', a.icone, a.libelle, () => {
        s.arreterGeste();
        actions[i]?.faire();
        s.version++;
      })));
      rangee.scrollTo(0, 0);
    }
    actions.forEach((a, i) => {
      const b = rangee.children[i] as HTMLButtonElement;
      if (a.actif === undefined) b.removeAttribute('aria-pressed');
      else presser(b, a.actif);
    });
  };

  // ── Annonces : consigne de l'objet en main, bulle d'avis
  const texteConsigne = h('span', '');
  const quitter = bouton('quitter', () => s.prendre(null), icone('croix'));
  quitter.setAttribute('aria-label', 'Ne plus poser');
  const bandeau = h('div', 'consigne', texteConsigne, quitter);
  const bulle = h('p', 'bulle');
  bulle.setAttribute('role', 'status');
  const annonces = h('div', 'annonces', bandeau, bulle);

  let minute = -1;
  let dit: string | null = '';
  return {
    haut, outils, contexte: barreContexte, annonces,
    rafraichir() {
      OUTILS.forEach(([nom], i) => presser(boutons[i]!, s.outil === nom));
      const v = s.partie.etat.horloge.vitesse;
      habillerBouton(vitesse, ...VITESSES[v]!);
      annuler.disabled = !s.partie.peutAnnuler;
      refaire.disabled = !s.partie.peutRefaire;
      presser(aimant, s.aimant);
      presser(menu, s.tiroir === 'menu');
      bandeau.hidden = !s.main;
      if (s.main) texteConsigne.textContent = consigne(s.main);
      montrerContexte();
    },
    battre() {
      const { heure: maintenant } = s.partie.etat.horloge;
      const m = Math.floor(maintenant * 60);
      if (m !== minute) {
        minute = m;
        lecture.textContent = texteHeure(maintenant);
        aiguille.style.transform = `rotate(${(maintenant / 12) * 360}deg)`;
      }
      const texte = s.message?.texte ?? null;
      if (texte !== dit) {
        dit = texte;
        bulle.classList.toggle('visible', !!texte);
        if (texte) {
          bulle.textContent = texte;
          bulle.classList.toggle('limite', s.message!.ton === 'limite');
        }
      }
    },
  };
}
