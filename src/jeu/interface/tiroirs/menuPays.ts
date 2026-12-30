import type { Peintre } from '../../../catalogue/peintre';
import { climatDe } from '../../../modele';
import { choixApparence } from '../apparence';
import { texteJour } from '../barre';
import { choixCiel } from '../ciel';
import { h } from '../dom';
import { icone } from '../icones';
import { marquer } from '../pastilles';
import { creerStandard } from '../royaume/standard';
import type { Session } from '../session';
import type { Contenu } from './contenus';
import { sectionTriche } from './triche';

/** Le Menu d'un pays : « Ta partie », « À l'écran », puis « Triche », repliée. Les mêmes cadres et les mêmes lignes que dans Royaume. Celui de l'Atelier est dans `menu.ts`. */
export function menuDuPays(s: Session, o: { aide(): void; emporter(): void; accueil(): void }, peintre: Peintre): Contenu {
  const std = creerStandard({ peindre() {}, voir: () => () => {} });
  const { ligne } = std;
  const petit = (cle: string, texte: string, dit: string, faire: () => void): HTMLButtonElement => std.bouton({ cle: `menu/${cle}`, texte, dit, faire, clair: true });
  /** Un réglage : son nom, une phrase s'il le faut, et ses trois boutons dessous. */
  const reglage = (classe: string, titre: string, sous: string | null, choix: HTMLElement): HTMLElement => h('div', `reglage-m ${classe}`.trim(), h('b', '', titre), sous ? h('span', 'doux', sous) : null, choix);

  const date = h('p', 'calendrier');
  const apparence = choixApparence();
  const ciel = s.partie.etat.simulation?.meteo ? choixCiel() : null;
  const toits = marquer(petit('toits', 'Ouvrir', 'Ouvrir les toits', () => s.basculerTousToits()), 'voirToit', 'Ouvrir ou fermer les toits');
  const triche = sectionTriche(s, peintre);
  const corps = h('div', 'menu menu-pays std-r hors-r', date,
    std.section('Ta partie', [
      ligne({ dessin: icone('dupliquer'), titre: 'Sauvegarder', sous: 'Une copie, pour un autre appareil', boutons: [petit('sauvegarder', 'Copier', 'Sauvegarder : faire une copie de ta partie', o.emporter)] }),
      ligne({ dessin: icone('accueil'), titre: 'Changer de pays', sous: 'Celui-ci t’attendra', boutons: [petit('pays', 'Changer', 'Changer de pays', o.accueil)] }),
      ligne({ dessin: icone('aide'), titre: 'Aide', sous: 'Tous les gestes, par sujet', boutons: [marquer(petit('aide', 'Ouvrir', 'Ouvrir l’Aide', o.aide), 'aide', 'Aide')] }),
    ]),
    std.section('À l’écran', [
      reglage('', 'Apparence', null, apparence.element),
      ...(ciel ? [reglage('reglage-ciel', 'Pluie et neige', 'Si le jeu ralentit, choisis Légères ou Coupées', ciel.element)] : []),
      ligne({ dessin: icone('toit'), titre: 'Les toits', sous: 'Pour voir dans les maisons', boutons: [toits] }),
    ]),
    triche?.element ?? null);
  let dite = '';
  return {
    titre: 'Menu',
    corps,
    rafraichir() {
      const c = climatDe(s.partie.etat);
      const texte = `${texteJour(c)}, année ${c.annee}`;
      if (texte !== dite) date.textContent = dite = texte;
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
