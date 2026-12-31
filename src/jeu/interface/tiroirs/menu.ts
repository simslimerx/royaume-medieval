import type { Peintre } from '../../../catalogue/peintre';
import { climatDe } from '../../../modele';
import { VITESSES } from '../../../modele/horloge';
import { choixApparence } from '../apparence';
import { direDate, texteDate, texteHeure, texteVitesse } from '../barre';
import { dire } from '../royaume/standard';
import { choixCiel } from '../ciel';
import { bouton, h, presser } from '../dom';
import { type NomIcone, icone } from '../icones';
import { marquer } from '../pastilles';
import { creerStandard } from '../royaume/standard';
import type { Session } from '../session';
import type { Contenu } from './contenus';
import { sectionTriche } from './triche';

/** « Le temps », dans l'Atelier seulement : dans un pays, l'heure passe toute seule et la vitesse se règle en haut. */
function sectionTemps(s: Session, reglage: (titre: string, choix: HTMLElement, sous?: HTMLElement) => HTMLElement): { lignes: HTMLElement[]; rafraichir(): void } {
  const curseur = h('input', 'curseur');
  Object.assign(curseur, { type: 'range', min: '0', max: '24', step: '0.25' });
  curseur.setAttribute('aria-label', 'Heure du jour');
  const lecture = h('output', 'lecture');
  const dire = (): void => {
    const { heure } = s.partie.etat.horloge;
    lecture.textContent = texteHeure(heure);
    if (document.activeElement !== curseur || Math.abs(Number(curseur.value) - heure) > 0.3) curseur.value = String(heure);
  };
  curseur.addEventListener('input', () => {
    s.partie.reglerHeure(Math.min(23.99, Number(curseur.value)));
    dire();
  });
  // Au lâcher du curseur, on enregistre tout de suite.
  curseur.addEventListener('change', () => s.partie.finir());
  const vitesses = VITESSES.map((v) => marquer(bouton('', () => s.partie.reglerVitesse(v), texteVitesse(v)), v ? `vitesse.${v}` : 'pause', v ? `Le temps ${texteVitesse(v)}` : 'Pause'));
  const choix = h('div', 'segments', ...vitesses);
  choix.setAttribute('role', 'group');
  choix.setAttribute('aria-label', 'Vitesse du temps');
  const note = h('span', 'doux', 'En pause pendant que tu construis');
  return {
    lignes: [reglage('Heure du jour', h('div', 'heure-m', lecture, curseur)), reglage('Vitesse', choix, note)],
    rafraichir() {
      dire();
      note.hidden = !s.partie.enChantier;
      vitesses.forEach((b, i) => presser(b, s.partie.etat.horloge.vitesse === VITESSES[i]));
    },
  };
}

/** Le Menu, en lignes : les mêmes cadres et les mêmes petits boutons que dans Royaume. Dans un pays, la date, « Pluie et neige » et la triche ; dans l'Atelier, « Le temps », le catalogue et le terrain neuf. */
export function tiroirMenu(s: Session, o: { nouveau(): void; aide(): void; emporter(): void; accueil(): void; catalogue(): void }, peintre: Peintre): Contenu {
  const pays = s.surLaCarte;
  const std = creerStandard({ peindre() {}, voir: () => () => {} });
  const petit = (cle: string, texte: string, dit: string, faire: () => void): HTMLButtonElement => std.bouton({ cle: `menu/${cle}`, texte, dit, faire, clair: true });
  const ligne = (dessin: NomIcone, titre: string, sous: string, b: HTMLButtonElement): HTMLElement => std.ligne({ dessin: icone(dessin), titre, sous, boutons: [b] });
  /** Un réglage : son nom, une phrase s'il le faut, et ses boutons dessous. */
  const reglage = (titre: string, choix: HTMLElement, sous?: HTMLElement): HTMLElement => h('div', 'reglage-m', h('b', '', titre), sous ?? null, choix);

  const date = pays ? h('p', 'calendrier') : null;
  const temps = pays ? null : sectionTemps(s, reglage);
  const apparence = choixApparence();
  const ciel = pays && s.partie.etat.simulation?.meteo ? choixCiel() : null;
  const pluie = ciel && reglage('Pluie et neige', ciel.element, h('span', 'doux', 'Si le jeu ralentit, choisis Légères ou Coupées'));
  pluie?.classList.add('reglage-ciel');
  const toits = marquer(petit('toits', 'Ouvrir', 'Ouvrir les toits', () => s.basculerTousToits()), 'voirToit', 'Ouvrir ou fermer les toits');
  const triche = pays ? sectionTriche(s, peintre) : null;
  const corps = h('div', 'menu menu-std std-r hors-r', date,
    temps && std.section('Le temps', temps.lignes),
    std.section('Ta partie', [
      ...(pays ? [] : [
        ligne('catalogue', 'Catalogue', 'Tout ce que tu peux poser', marquer(petit('catalogue', 'Ouvrir', 'Ouvrir le catalogue', o.catalogue), 'catalogue', 'Catalogue')),
        ligne('nouveau', 'Nouveau terrain', 'Vide celui-ci, tes plans restent', petit('nouveau', 'Vider', 'Vider ce terrain pour en commencer un nouveau', o.nouveau)),
        ligne('accueil', 'Mes pays', 'Ton terrain t’attendra', petit('pays', 'Ouvrir', 'Voir mes pays', o.accueil)),
      ]),
      ligne('dupliquer', 'Sauvegarder', 'Une copie, pour un autre appareil', petit('sauvegarder', 'Copier', 'Sauvegarder : faire une copie de ta partie', o.emporter)),
      ...(pays ? [ligne('accueil', 'Changer de pays', 'Celui-ci t’attendra', petit('pays', 'Changer', 'Changer de pays', o.accueil))] : []),
      ligne('aide', 'Aide', 'Tous les gestes, par sujet', marquer(petit('aide', 'Ouvrir', 'Ouvrir l’Aide', o.aide), 'aide', 'Aide')),
    ]),
    std.section('À l’écran', [reglage('Apparence', apparence.element), ...(pluie ? [pluie] : []), ligne('toit', 'Les toits', 'Pour voir dans les maisons', toits)]),
    triche?.element ?? null);
  let dite = '';
  return {
    titre: 'Menu',
    corps,
    rafraichir() {
      if (date) {
        const c = climatDe(s.partie.etat);
        const texte = texteDate(c);
        if (texte !== dite) date.replaceChildren(...dire({ court: (dite = texte), entier: direDate(c) }));
      }
      temps?.rafraichir();
      apparence.rafraichir();
      ciel?.rafraichir();
      triche?.rafraichir();
      const mot = s.tousOuverts ? 'Fermer' : 'Ouvrir';
      if (toits.textContent === mot) return;
      toits.textContent = mot;
      toits.setAttribute('aria-label', `${mot} les toits`);
    },
  };
}
